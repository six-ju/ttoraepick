// 또래픽 가격 추적·상품 투표 Worker. 배포: cd worker && npx wrangler deploy
import { DurableObject } from 'cloudflare:workers';
import { parseLink, findItem, idsOf, kstDay, splitText, suggest } from './link.mjs';
import { parsePage, robotsAllows, readProduct } from './page.mjs';
import { addPoint, view } from './hist.mjs';
import { readVote, readId } from './vote.mjs';

const ORIGINS = ['https://ttorae.com', 'https://www.ttorae.com', 'http://localhost:4173'];
const UA = 'ttoraepick-price-bot (+https://ttorae.com)';
// shortcut: 새벽 6시간 동안 10분마다 6개씩 하루 216개. 쿠팡 API 한도를 확인한 뒤 늘릴 것
const MAX_ITEMS = 200;
const PER_RUN = 6;
const MAX_FAILS = 7;

const no = (reason, extra) => ({ ok: false, reason, ...extra });
const SORT = {
    new: (a, b) => b.id - a.id,
    drop: (a, b) => a.price / a.first - b.price / b.first || b.id - a.id,
    low: (a, b) => a.price / a.max - b.price / b.max || b.id - a.id,
};

async function readPage(url) {
    const get = (u) => fetch(u, { headers: { 'User-Agent': UA }, redirect: 'manual', signal: AbortSignal.timeout(10000) });
    const { origin, pathname, search } = new URL(url);
    const robots = await get(origin + '/robots.txt');
    if (!robots.ok || !robotsAllows(await robots.text(), pathname + search)) return null;
    const page = await get(url);
    return page.ok ? readProduct(await page.text()) : null;
}

export class Tracker extends DurableObject {
    constructor(ctx, env) {
        super(ctx, env);
        this.sql = ctx.storage.sql;
        this.sql.exec(`CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY AUTOINCREMENT, product_id TEXT, item_id TEXT, vendor_id TEXT,
            url TEXT, name TEXT, image TEXT, query TEXT, status TEXT DEFAULT 'on', reason TEXT, fails INTEGER DEFAULT 0,
            checked TEXT, added TEXT, UNIQUE (product_id, item_id, vendor_id))`);
        this.sql.exec('CREATE TABLE IF NOT EXISTS votes (product INTEGER, voter TEXT, age TEXT, up INTEGER, PRIMARY KEY (product, voter)) WITHOUT ROWID');
        if (!this.rows("SELECT 1 FROM pragma_table_info('items') WHERE name = 'hist'").length) ctx.storage.transactionSync(() => this.migrate());
    }

    // 첫 버전(prices 표)에서 옮김. 원본 표는 지우지 않음
    migrate() {
        this.sql.exec("ALTER TABLE items ADD COLUMN host TEXT DEFAULT 'coupang.com'");
        this.sql.exec("ALTER TABLE items ADD COLUMN hist TEXT DEFAULT '[]'");
        if (!this.rows("SELECT 1 FROM sqlite_master WHERE name = 'prices'").length) return;
        for (const { id } of this.rows('SELECT id FROM items')) {
            const hist = this.rows('SELECT day, price FROM prices WHERE item_id = ? ORDER BY day', id).reduce((h, r) => addPoint(h, r.day, r.price), []);
            this.sql.exec('UPDATE items SET hist = ? WHERE id = ?', JSON.stringify(hist), id);
        }
    }

    rows(q, ...args) { return this.sql.exec(q, ...args).toArray(); }

    list(sort) {
        const all = this.rows('SELECT * FROM items').map(view);
        const items = sort === 'low' ? all.filter((x) => x.price <= x.min && x.max > x.min) : all;
        return { total: all.length, items: items.sort(SORT[sort] || SORT.new).slice(0, 100) };
    }

    votes(id) { return this.rows('SELECT age, SUM(up) up, COUNT(*) n FROM votes WHERE product = ? GROUP BY age ORDER BY age', id); }

    // 같은 사람이 다시 누르면 바꾼다. shortcut: 브라우저 저장소를 지우면 또 투표할 수 있음, 조작이 보이면 로그인 투표로 바꿀 것
    vote({ id, voter, age, up }) {
        this.sql.exec('INSERT INTO votes VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET age = excluded.age, up = excluded.up', id, voter, age, up);
        return this.votes(id);
    }

    byIds(w) {
        return this.rows('SELECT * FROM items WHERE product_id = ? AND item_id = ? AND vendor_id = ?', w.productId, w.itemId, w.vendorItemId)[0];
    }

    async search(q) {
        const r = await this.env.SEARCH.fetch('https://ttorae-search/search?store=coupang&q=' + encodeURIComponent(q), { headers: { Origin: ORIGINS[0] } });
        if (!r.ok) throw new Error('검색 API 응답 ' + r.status);
        const items = (await r.json()).stores?.coupang?.items;
        if (!items) throw new Error('검색 API 응답 형식이 달라요');
        return items;
    }

    insert(ids, host, { url, name, image, query, price }) {
        const old = this.byIds(ids);
        if (old) return { ok: true, existed: true, item: view(old) };
        if (this.rows('SELECT COUNT(*) n FROM items')[0].n >= MAX_ITEMS) return no('추적할 수 있는 상품이 가득 찼어요.');
        const day = kstDay();
        const row = this.rows('INSERT INTO items (product_id, item_id, vendor_id, host, url, name, image, query, checked, added, hist) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *',
            ids.productId, ids.itemId, ids.vendorItemId, host, url, name, image || null, query, day, new Date().toISOString(), JSON.stringify([[day, price]]))[0];
        return { ok: true, existed: false, item: view(row) };
    }

    async add(input, typed) {
        const { url, name: shared } = splitText(input);
        const page = parsePage(url);
        if (page) {
            const ids = { productId: page.host + ':' + page.id, itemId: '', vendorItemId: '' };
            const old = this.byIds(ids);
            if (old) return { ok: true, existed: true, item: view(old) };
            const p = await readPage(page.url);
            return p ? this.insert(ids, page.host, { ...p, url: page.url, query: '' }) : no('이 페이지에서 가격을 읽지 못했어요.', { manual: true });
        }
        const want = parseLink(url);
        if (!want) return no(/^https?:/.test(url) ? '이 쇼핑몰은 서버가 자동으로 확인할 수 없어요. 아래에서 직접 등록해 주세요.' : '상품 페이지 주소를 넣어 주세요.', { manual: /^https?:/.test(url) });
        const old = want.productId && this.byIds(want);
        if (old) return { ok: true, existed: true, item: view(old) };
        const q = String(typed || '').trim().slice(0, 100) || shared || want.q;
        if (!q) return no('쿠팡은 서버가 상품 페이지를 여는 것을 막아서 주소만으로는 이름을 알 수 없어요. 상품명을 적어 주세요.', { need: 'name' });
        const short = q.split(/\s+/).slice(0, 3).join(' ');
        let items = [];
        for (const query of new Set([q, short])) {
            items = [...items, ...await this.search(query)];
            const hit = findItem(items, want);
            if (hit) return this.insert(idsOf(hit.url), 'coupang.com', { url: hit.url, name: hit.title, image: hit.image, query, price: hit.price });
        }
        const unique = [...new Map(items.map((x) => [JSON.stringify(idsOf(x.url)), x])).values()];
        const candidates = suggest(unique, q, want).map((c) => ({ ...c, q: items.indexOf(unique.find((x) => x.url === c.url)) < 10 ? q : short }));
        return no(candidates.length ? '정확히 같은 옵션을 찾지 못했어요. 아래에서 골라 주세요.' : '쿠팡 검색에 나오지 않는 상품이에요. 상품명을 바꿔 다시 찾아보세요.', { need: 'name', candidates });
    }

    async check(it) {
        if (it.host !== 'coupang.com') return readPage(it.url).catch((err) => { console.error(it.url, err); return null; });
        const want = { productId: it.product_id, itemId: it.item_id, vendorItemId: it.vendor_id };
        // 검색 API 오류는 여기서 던져서 실패 횟수에 넣지 않고 다음 실행 때 다시 시도
        return findItem(await this.search(it.query), want) || findItem(await this.search(it.name), want);
    }

    // 오늘 아직 확인하지 않은 상품을 오래된 순으로 조금씩 확인
    async refresh() {
        const today = kstDay();
        for (const it of this.rows("SELECT * FROM items WHERE status <> 'stopped' AND checked < ? ORDER BY checked, id LIMIT ?", today, PER_RUN)) {
            const hit = await this.check(it);
            if (hit) {
                this.sql.exec("UPDATE items SET checked = ?, fails = 0, status = 'on', hist = ?, url = ?, image = ? WHERE id = ?", today, JSON.stringify(addPoint(JSON.parse(it.hist), today, hit.price)), hit.url || it.url, hit.image || it.image, it.id);
            } else {
                const stop = it.fails + 1 >= MAX_FAILS;
                this.sql.exec('UPDATE items SET checked = ?, fails = fails + 1, status = ?, reason = ? WHERE id = ?', today, stop ? 'stopped' : 'retry', stop ? `${MAX_FAILS}일 동안 가격을 찾지 못했어요` : null, it.id);
            }
        }
    }
}

const tracker = (env) => env.TRACKER.get(env.TRACKER.idFromName('main'));

async function route(req, env) {
    const u = new URL(req.url);
    const key = `${req.method} ${u.pathname}`;
    if (key === 'GET /track/list') return [200, await tracker(env).list(u.searchParams.get('sort'))];
    if (key === 'GET /vote') {
        const id = readId(u.searchParams.get('id'));
        return id ? [200, await tracker(env).votes(id)] : [400, no('상품 번호가 잘못됐어요.')];
    }
    const isVote = key === 'POST /vote';
    if (!isVote && key !== 'POST /track/check') return [404, { error: 'not found' }];
    if (!ORIGINS.includes(req.headers.get('Origin'))) return [403, no('또래픽에서만 쓸 수 있어요.')];
    const { success } = await (isVote ? env.VOTE_LIMIT : env.LIMIT).limit({ key: req.headers.get('CF-Connecting-IP') || '' });
    if (!success) return [429, no('너무 자주 요청했어요. 1분 뒤에 다시 시도해 주세요.')];
    let body;
    try { body = await req.json(); } catch { return [400, no('요청 형식이 잘못됐어요.')]; }
    if (isVote) {
        const v = readVote(body);
        return v ? [200, await tracker(env).vote(v)] : [400, no('투표 내용이 잘못됐어요.')];
    }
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
