// 자동 수집을 허용하는 쇼핑몰의 상품 페이지 읽기(순수 함수). 테스트: test/track-page.test.mjs

// 2026-12-11 robots.txt 와 상품 페이지에서 가격이 읽히는 것을 확인한 곳만. 막힌 곳은 넣지 않음
const SHOPS = [
    { host: 'danawa.com', at: 'prod.danawa.com', id: (u) => u.pathname === '/info/' && u.searchParams.get('pcode'), url: (id) => `https://prod.danawa.com/info/?pcode=${id}` },
    { host: '29cm.co.kr', at: 'www.29cm.co.kr', id: (u) => u.pathname.match(/^\/products\/(\d+)/)?.[1], url: (id) => `https://www.29cm.co.kr/products/${id}` },
    { host: 'daisomall.co.kr', at: 'www.daisomall.co.kr', id: (u) => u.pathname.startsWith('/pd/pdr/') && u.searchParams.get('pdNo'), url: (id) => `https://www.daisomall.co.kr/pd/pdr/SCR_PDR_0001?pdNo=${id}` },
];

export function parsePage(text) {
    let u;
    try { u = new URL(text); } catch { return null; }
    const shop = u.protocol === 'https:' && SHOPS.find((s) => s.at === u.hostname);
    const id = shop && shop.id(u);
    return id && /^\w+$/.test(id) ? { host: shop.host, id, url: shop.url(id) } : null;
}

export function robotsAllows(txt, path, bot = 'ttoraepick') {
    const groups = {};
    let names = [], open = false;
    for (const raw of txt.split(/\r?\n/)) {
        const m = raw.replace(/#.*/, '').trim().match(/^([\w-]+)\s*:\s*(.*)$/);
        if (!m) continue;
        const k = m[1].toLowerCase();
        if (k === 'user-agent') { if (!open) names = []; open = true; names.push(m[2].toLowerCase()); for (const n of names) groups[n] ||= []; continue; }
        if (k !== 'allow' && k !== 'disallow') continue;
        open = false;
        if (m[2]) for (const n of names) groups[n].push([k === 'allow', m[2]]);
    }
    const hit = (p) => new RegExp('^' + p.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$')).test(path);
    const best = (groups[bot] || groups['*'] || []).filter(([, p]) => hit(p)).sort((a, b) => b[1].length - a[1].length || b[0] - a[0])[0];
    return !best || best[0];
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
const dec = (s) => String(s || '').replace(/&(amp|lt|gt|quot|#39);/g, (_, k) => ENT[k]);
const text = (s) => dec(s).replace(/\s+/g, ' ').trim().slice(0, 200);
const flat = (x) => (Array.isArray(x) ? x.flatMap(flat) : x && typeof x === 'object' ? [x, ...flat(x['@graph'])] : []);

export function readProduct(html) {
    const meta = (k) => { const tag = html.match(new RegExp(`<meta[^>]+["']${k}["'][^>]*>`, 'i'))?.[0]; return tag?.match(/content=["']([^"']*)/i)?.[1]; };
    for (const [, json] of html.matchAll(/<script[^>]+ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
        let data;
        try { data = JSON.parse(json); } catch { continue; }
        for (const p of flat(data).filter((x) => [].concat(x['@type']).includes('Product'))) {
            const o = flat(p.offers)[0] || {};
            const price = Math.round(Number(String(o.price ?? o.lowPrice ?? '').replace(/,/g, '')));
            if (!(price > 0) || (o.priceCurrency && o.priceCurrency !== 'KRW')) continue;
            const image = dec(meta('og:image') || [].concat(p.image)[0]);
            return { name: text(p.name || meta('og:title')), price, image: /^https:\/\//.test(image) ? image : null };
        }
    }
    return null;
}
