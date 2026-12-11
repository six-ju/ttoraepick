// 쿠팡 링크 해석과 검색 결과 매칭(순수 함수). 테스트: test/track-link.test.mjs

export function parseLink(text) {
    let u;
    try { u = new URL(String(text).trim()); } catch { return null; }
    const p = u.searchParams;
    const get = (k) => p.get(k) || '';
    // 검색 결과의 파트너스 링크(/re/)와 앱 공유 링크(/a/, 상품 번호가 없음)
    if (u.hostname === 'link.coupang.com') return { productId: get('pageKey'), itemId: get('itemId'), vendorItemId: get('vendorItemId'), q: '' };
    const m = /^(www|m)\.coupang\.com$/.test(u.hostname) && u.pathname.match(/^\/v[pm]\/products\/(\d+)/);
    if (!m) return null;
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
    if (!want.productId) return null;
    const hits = items.filter((x) => {
        const ids = idsOf(x.url);
        return x.price > 0 && ids && Object.keys(PARAM).every((k) => !want[k] || want[k] === ids[k]);
    });
    return hits.length === 1 || (hits.length && want.vendorItemId) ? hits[0] : null;
}

// 공유 문구("[쿠팡] 상품명 https://...")에서 주소와 상품명을 나눔
export function splitText(text) {
    const s = String(text || '').slice(0, 2000);
    const url = s.match(/https?:\/\/\S+/)?.[0] || '';
    return { url, name: s.replace(url, ' ').replace(/\[[^\]]*\]|쿠팡을 추천합니다!?/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) };
}

// 정확히 같은 옵션이 없을 때 고를 후보. 쿠팡은 결과가 없으면 무관한 인기 상품을 주므로 단어가 하나도 안 겹치면 뺌
export function suggest(items, q, want) {
    const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    const same = (x) => !!want.productId && idsOf(x.url)?.productId === want.productId;
    return items.filter((x) => x.price > 0 && words.some((w) => x.title.toLowerCase().includes(w)))
        .map((x) => ({ name: x.title, price: x.price, image: x.image || null, url: x.url, same: same(x) }))
        .sort((a, b) => b.same - a.same).slice(0, 5);
}

export const kstDay = (d = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(d);
