// 쿠팡 링크 해석과 검색 결과 매칭(순수 함수). 테스트: test/track-link.test.mjs

export function parseLink(text) {
    let u;
    try { u = new URL(String(text).trim()); } catch { return null; }
    const m = /^(www|m)\.coupang\.com$/.test(u.hostname) && u.pathname.match(/^\/v[pm]\/products\/(\d+)/);
    if (!m) return null;
    const get = (k) => u.searchParams.get(k) || '';
    return { productId: m[1], itemId: get('itemId'), vendorItemId: get('vendorItemId'), q: get('q').trim().slice(0, 100) };
}

const PARAM = { productId: 'pageKey', itemId: 'itemId', vendorItemId: 'vendorItemId' };
export function idsOf(url) {
    let s;
    try { s = new URL(url).searchParams; } catch { return null; }
    return Object.fromEntries(Object.entries(PARAM).map(([k, p]) => [k, s.get(p) || '']));
}

// 같은 상품도 옵션마다 가격이 달라서, 링크에 있는 번호는 모두 같아야 함. 옵션 번호가 없으면 후보가 하나일 때만
export function findItem(items, want) {
    const hits = items.filter((x) => {
        const ids = idsOf(x.url);
        return x.price > 0 && ids && Object.keys(PARAM).every((k) => !want[k] || want[k] === ids[k]);
    });
    return hits.length === 1 || (hits.length && want.vendorItemId) ? hits[0] : null;
}

export const kstDay = (d = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(d);
