// 최저가 정렬·가격 범위·가격 판단 테스트. 실행: node --test test/price.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '../assets/js/static-api.js'), 'utf8');
const item = (id, price, extra = {}) => ({ id, o: id, source: 'naver', ages: {}, category: 'food', title: '상품' + id, brand: null, keyword: null, pinned: 0, score: 50, price, ...extra });
const hist = (...prices) => prices.map((price, i) => ({ at: '2026-12-' + String(i + 1).padStart(2, '0'), price }));
const days = (n, price) => Array(n).fill(price);

function load(products, ph) {
    const window = { TP_DATA: { products, keywords: { rows: [] } }, fetch: async () => new Response(JSON.stringify(ph)) };
    vm.runInNewContext(SRC, { window, document: { querySelector: () => null }, location: { origin: 'http://x' }, navigator: {}, URL, URLSearchParams, Response, setTimeout: () => {} });
    return async p => (await window.fetch('/api/products' + p)).json();
}

test('최저가 정렬은 지금이 기록 중 최저인 상품만 많이 내린 순으로 준다', async () => {
    const get = load([item(1, 90), item(2, 70), item(3, 100), item(4, 50)], { 1: hist(...days(13, 100), 90), 2: hist(...days(13, 100), 70), 3: hist(...days(13, 90), 100), 4: hist(100, 50) });
    const r = await get('?sort=low');
    assert.deepStrictEqual(r.items.map(p => [p.id, p.lowDrop]), [[2, 30], [1, 10]]);
});
test('옵션이 바뀐 것처럼 급락한 가격은 최저가로 보지 않는다', async () => {
    assert.strictEqual((await load([item(1, 30)], { 1: hist(...days(13, 100), 30) })('?sort=low')).total, 0);
});
test('지금 가격이 마지막 기록과 다르면 최저가로 보지 않는다', async () => {
    assert.strictEqual((await load([item(1, 120)], { 1: hist(...days(13, 100), 90) })('?sort=low')).total, 0);
});
test('연령을 고르면 그 연령 순위가 있는 상품이 먼저 나온다', async () => {
    const h = p => hist(...days(13, 100), p);
    const r = await load([item(1, 70), item(2, 90, { ages: { 20: 5 } })], { 1: h(70), 2: h(90) })('?sort=low&age=20');
    assert.deepStrictEqual(r.items.map(p => p.id), [2, 1]);
});
test('가격 범위로 거르고 가격 없는 상품은 뺀다', async () => {
    const r = await load([item(1, 9000), item(2, 10000), item(3, 30000), item(4, null)], {})('?min=10000&max=30000');
    assert.deepStrictEqual(r.items.map(p => p.id), [2, 3]);
});
for (const [name, prices, now, want] of [
    ['최저', [...days(13, 100), 80], 80, 'low'],
    ['평소보다 비쌈', [...days(13, 100), 120], 120, 'high'],
    ['평소 수준', [...days(13, 100), 101], 101, 'normal'],
    ['변동 없음', days(14, 100), 100, 'normal'],
    ['기록 부족', [100, 80], 80, null],
]) test('가격 판단: ' + name, async () => {
    const r = await load([item(1, now)], { 1: hist(...prices) })('/1');
    assert.strictEqual(r.verdict?.level ?? null, want);
});
test('붙여넣은 링크가 또래픽 상품이면 찾아 준다', async () => {
    const products = [item(1, 1, { source: 'coupang', go: 'https://link.coupang.com/re/A?pageKey=10&itemId=20&vendorItemId=30' }), item(2, 1, { go: 'https://smartstore.naver.com/main/products/555' })];
    const find = async u => (await load(products, {})('/link?u=' + encodeURIComponent(u))).id;
    assert.strictEqual(await find('https://www.coupang.com/vp/products/10?itemId=20&vendorItemId=30&q=a'), 1);
    assert.strictEqual(await find('https://www.coupang.com/vp/products/10?itemId=20&vendorItemId=31'), null);
    assert.strictEqual(await find('https://www.coupang.com/vp/products/10'), null);
    assert.strictEqual(await find('https://smartstore.naver.com/abc/products/555?x=1'), 2);
    assert.strictEqual(await find('https://example.com/products/555'), null);
});
