// 또래픽 가격 추적 Worker. 배포: cd worker && npx wrangler deploy
import { DurableObject } from 'cloudflare:workers';
import { parseLink, findItem, idsOf, kstDay } from './link.mjs';

const ORIGINS = ['https://ttorae.com', 'https://www.ttorae.com', 'http://localhost:4173'];
// shortcut: 30분마다 5개씩 하루 240개까지 확인 가능. 쿠팡 API 한도를 확인한 뒤 늘릴 것
const MAX_ITEMS = 200;
const PER_RUN = 5;
const MAX_FAILS = 7;

const no = (reason, extra) => ({ ok: false, reason, ...extra });
const NEED_NAME = { need: 'name' };
const LIST = `SELECT i.id, i.url, 'coupang.com' host, i.name, i.image, i.status, i.reason, i.added,
    (SELECT price FROM prices WHERE item_id = i.id ORDER BY day DESC LIMIT 1) price,
    (SELECT price FROM prices WHERE item_id = i.id ORDER BY day LIMIT 1) first,
    MIN(p.price) min, MAX(p.price) max
    FROM items i JOIN prices p ON p.item_id = i.id GROUP BY i.id`;
const ORDER = {
    new: 'ORDER BY id DESC',
    drop: 'ORDER BY (price - first) * 1.0 / first, id DESC',
    low: 'WHERE price <= min AND max > min ORDER BY price * 1.0 / max, id DESC',
};

export class Tracker extends DurableObject {
    constructor(ctx, env) {
        super(ctx, env);
        this.sql = ctx.storage.sql;
        this.sql.exec(`
            CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY AUTOINCREMENT, product_id TEXT, item_id TEXT, vendor_id TEXT,
                url TEXT, name TEXT, image TEXT, query TEXT, status TEXT DEFAULT 'on', reason TEXT, fails INTEGER DEFAULT 0,
                checked TEXT, added TEXT, UNIQUE (product_id, item_id, vendor_id));
            CREATE TABLE IF NOT EXISTS prices (item_id INTEGER, day TEXT, price INTEGER, PRIMARY KEY (item_id, day));`);
    }

    rows(q, ...args) { return this.sql.exec(q, ...args).toArray(); }

    list(sort) {
        return { total: this.rows('SELECT COUNT(*) n FROM items')[0].n, items: this.rows(`SELECT * FROM (${LIST}) ${ORDER[sort] || ORDER.new} LIMIT 100`) };
    }

    history(id) {
        return { history: this.rows('SELECT day, price FROM prices WHERE item_id = ? ORDER BY day', id).map((r) => [r.day, r.price]) };
    }

    byIds(w) {
        return this.rows('SELECT id FROM items WHERE product_id = ? AND item_id = ? AND vendor_id = ?', w.productId, w.itemId, w.vendorItemId)[0]?.id;
    }

    item(id) { return this.rows(`SELECT * FROM (${LIST}) WHERE id = ?`, id)[0]; }

    async search(q, want) {
        const r = await this.env.SEARCH.fetch('https://ttorae-search/search?store=coupang&q=' + encodeURIComponent(q), { headers: { Origin: ORIGINS[0] } });
        if (!r.ok) throw new Error('검색 API 응답 ' + r.status);
        const items = (await r.json()).stores?.coupang?.items;
        if (!items) throw new Error('검색 API 응답 형식이 달라요');
        return findItem(items, want);
    }

    savePrice(id, price) {
        this.sql.exec('INSERT INTO prices VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET price = excluded.price', id, kstDay(), price);
    }

    async add(url, name) {
        const want = parseLink(url);
        if (!want) return no('쿠팡 상품 페이지 주소만 추적할 수 있어요.');
        const old = this.byIds(want);
        if (old) return { ok: true, existed: true, item: this.item(old) };
        const q = String(name || '').trim().slice(0, 100) || want.q;
        if (!q) return no('링크에 검색어가 없어요. 상품명을 적어 주세요.', NEED_NAME);
        const hit = await this.search(q, want);
        if (!hit) return no('쿠팡 검색 결과에서 이 옵션을 찾지 못했어요. 상품명을 더 정확히 적어 주세요.', NEED_NAME);
        const ids = idsOf(hit.url);
        const same = this.byIds(ids);
        if (same) return { ok: true, existed: true, item: this.item(same) };
        if (this.rows('SELECT COUNT(*) n FROM items')[0].n >= MAX_ITEMS) return no('추적할 수 있는 상품이 가득 찼어요.');
        const { id } = this.rows(`INSERT INTO items (product_id, item_id, vendor_id, url, name, image, query, checked, added) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
            ids.productId, ids.itemId, ids.vendorItemId, hit.url, hit.title, hit.image || null, q, kstDay(), new Date().toISOString())[0];
        this.savePrice(id, hit.price);
        return { ok: true, existed: false, item: this.item(id) };
    }

    // 오늘 아직 확인하지 않은 상품을 오래된 순으로 조금씩 확인
    async refresh() {
        const today = kstDay();
        for (const it of this.rows(`SELECT * FROM items WHERE status <> 'stopped' AND checked < ? ORDER BY checked, id LIMIT ?`, today, PER_RUN)) {
            const want = { productId: it.product_id, itemId: it.item_id, vendorItemId: it.vendor_id };
            // 검색 API 오류는 여기서 던져서 실패 횟수에 넣지 않고 다음 실행 때 다시 시도
            const hit = await this.search(it.query, want) || await this.search(it.name, want);
            if (hit) {
                this.savePrice(it.id, hit.price);
                this.sql.exec(`UPDATE items SET checked = ?, fails = 0, status = 'on', url = ? WHERE id = ?`, today, hit.url, it.id);
            } else {
                const stop = it.fails + 1 >= MAX_FAILS;
                this.sql.exec('UPDATE items SET checked = ?, fails = fails + 1, status = ?, reason = ? WHERE id = ?', today, stop ? 'stopped' : 'retry', stop ? `${MAX_FAILS}일 동안 쿠팡 검색에서 찾지 못했어요` : null, it.id);
            }
        }
    }
}

const tracker = (env) => env.TRACKER.get(env.TRACKER.idFromName('main'));

async function route(req, env) {
    const u = new URL(req.url);
    const key = `${req.method} ${u.pathname}`;
    if (key === 'GET /track/list') return [200, await tracker(env).list(u.searchParams.get('sort'))];
    if (key === 'GET /track/item') return [200, await tracker(env).history(Number(u.searchParams.get('id')) || 0)];
    if (key !== 'POST /track/check') return [404, { error: 'not found' }];
    if (!ORIGINS.includes(req.headers.get('Origin'))) return [403, no('또래픽에서만 쓸 수 있어요.')];
    const { success } = await env.LIMIT.limit({ key: req.headers.get('CF-Connecting-IP') || '' });
    if (!success) return [429, no('너무 자주 요청했어요. 1분 뒤에 다시 시도해 주세요.')];
    let body;
    try { body = await req.json(); } catch { return [400, no('요청 형식이 잘못됐어요.')]; }
    return [200, await tracker(env).add(body?.url, body?.name)];
}

export default {
    async fetch(req, env) {
        const origin = req.headers.get('Origin');
        const headers = { 'Content-Type': 'application/json; charset=utf-8', Vary: 'Origin', 'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0], 'Access-Control-Allow-Headers': 'Content-Type' };
        if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
        try {
            const [status, body] = await route(req, env);
            return new Response(JSON.stringify(body), { status, headers });
        } catch (err) {
            console.error(err);
            return new Response(JSON.stringify(no('가격 확인 서버에 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.')), { status: 502, headers });
        }
    },
    async scheduled(event, env) { await tracker(env).refresh(); },
};
