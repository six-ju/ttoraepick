// 연령별 순위 테스트. 실행: node --test test/age-rank.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '../assets/js/static-api.js'), 'utf8');
const item = (id, source, ages, extra = {}) => ({ id, o: id, source, ages, category: 'food', title: '상품' + id, brand: null, keyword: null, pinned: 0, score: 50, ...extra });

// 브라우저 대신 최소 window 로 static-api.js 를 그대로 실행하고 /api/products 응답을 받는다
function load({ products = [], shards = null }) {
    const window = { TP_DATA: { products: shards ? [] : products, shards: shards && Object.fromEntries(Object.keys(shards).map(k => [k, 1])), keywords: { rows: [] } } };
    const requested = [];
    window.fetch = async url => { requested.push(url); return new Response(JSON.stringify(shards[url.match(/p_(\w+)\.json/)[1]])); };
    vm.runInNewContext(SRC, { window, document: { querySelector: () => null }, location: { origin: 'http://x' }, navigator: {}, URL, URLSearchParams, Response, setTimeout: () => {} });
    return { requested, get: async q => (await window.fetch('/api/products?' + q)).json() };
}
const ids = r => r.items.map(p => p.id);

test('같은 1위라도 그 연령에서만 높은 상품이 먼저 나온다', async () => {
    const api = load({ products: [item(1, 'naver', { 10: 1, 20: 1, 30: 1, 40: 1, 50: 1 }, { score: 99 }), item(2, 'naver', { 10: 1 })] });
    assert.deepStrictEqual(ids(await api.get('age=10')), [2, 1]);
});

test('그 연령 전용이어도 순위가 한참 낮으면 높은 순위를 앞서지 못한다', async () => {
    const api = load({ products: [item(1, 'naver', { 10: 29 }), item(2, 'naver', { 10: 2, 20: 4, 30: 6 })] });
    assert.deepStrictEqual(ids(await api.get('age=10')), [2, 1]);
});

test('검색어가 상품명과 맞지 않는 쿠팡 상품은 연령 순위를 주지 않는다', async () => {
    const all = { 10: 1, 20: 1, 30: 1, 40: 1, 50: 1, 60: 1 };
    const api = load({ products: [item(1, 'coupang', all, { title: '닭가슴살', keyword: '노스페이스패딩' }), item(2, 'coupang', { ...all, 10: 9 }, { title: '블랙 경량 후드 패딩', keyword: '경량패딩' })] });
    const r = await api.get('age=10');
    assert.deepStrictEqual(ids(r), [2, 1]);
    assert.strictEqual(r.items[1].ageRank, null);
});

test('검색어는 브랜드·대소문자·띄어쓰기를 무시하고 맞춘다', async () => {
    const api = load({ products: [item(1, 'coupang', { 10: 1 }, { title: '겨울 다운', brand: 'K2', keyword: 'k2다운' })] });
    assert.strictEqual((await api.get('age=10')).items[0].ageRank, 1);
});

test('같은 검색어 상품이 연달아 나오지 않는다', async () => {
    const pad = { 10: 2, 20: 2, 30: 2, 40: 2, 50: 2, 60: 2 };
    const p = id => item(id, 'coupang', { ...pad, 10: 1 }, { title: '경량패딩', keyword: '경량패딩', score: 90 });
    const api = load({ products: [p(1), p(2), item(3, 'coupang', pad, { title: '비데', keyword: '비데' })] });
    assert.deepStrictEqual(ids(await api.get('age=10')), [1, 3, 2]);
});

test('전체 연령과 다른 정렬의 순서는 그대로다', async () => {
    const api = load({ products: [item(1, 'naver', { 10: 1 }, { score: 10, price: 100 }), item(2, 'naver', { 10: 1, 20: 1 }, { score: 90, price: 200 })] });
    assert.deepStrictEqual(ids(await api.get('age=all')), [2, 1]);
    assert.deepStrictEqual(ids(await api.get('age=10&sort=price_desc')), [2, 1]);
});

test('순위가 빠진 상품이 첫 화면에 섞이면 전체 조각을 받아 페이지 순서를 맞춘다', async () => {
    const api = load({ shards: { 10: [item(1, 'coupang', { 10: 1 }, { title: '닭가슴살', keyword: '패딩', score: 1 })], none: [item(2, 'coupang', {}, { score: 80 })] } });
    assert.deepStrictEqual(ids(await api.get('age=10&limit=1')), [2]);
    assert.ok(api.requested.some(u => u.includes('p_none')));
});
