// 허용된 쇼핑몰 페이지 읽기·가격 기록 테스트. 실행: node --test test/track-page.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import { parsePage, robotsAllows, readProduct } from '../worker/page.mjs';
import { addPoint, view } from '../worker/hist.mjs';
import { parseLink, splitText, suggest } from '../worker/link.mjs';

test('자동 확인되는 쇼핑몰 주소만 정리해서 돌려준다', () => {
    assert.deepStrictEqual(parsePage('https://prod.danawa.com/info/?pcode=123&utm_source=a'), { host: 'danawa.com', id: '123', url: 'https://prod.danawa.com/info/?pcode=123' });
    assert.strictEqual(parsePage('https://www.29cm.co.kr/products/22088?x=1').url, 'https://www.29cm.co.kr/products/22088');
    assert.strictEqual(parsePage('https://www.daisomall.co.kr/pd/pdr/SCR_PDR_0001?pdNo=1076059').id, '1076059');
    for (const u of ['x', 'http://prod.danawa.com/info/?pcode=1', 'https://prod.danawa.com/info/', 'https://prod.danawa.com.evil.kr/info/?pcode=1', 'https://smartstore.naver.com/a/products/1']) assert.strictEqual(parsePage(u), null);
});
test('robots.txt: 전용 그룹이 있으면 그것만, 없으면 * 를 따른다', () => {
    assert.strictEqual(robotsAllows('User-agent: *\nDisallow: /', '/a'), false);
    assert.strictEqual(robotsAllows('User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /api/', '/info/'), true);
    assert.strictEqual(robotsAllows('User-agent: ttoraepick\nDisallow: /\n\nUser-agent: *\nAllow: /', '/a'), false);
    assert.strictEqual(robotsAllows('', '/a'), true);
});
test('robots.txt: 더 긴 규칙이 이기고 * 와 $ 를 읽는다', () => {
    const t = 'User-agent: *\nDisallow: /\nAllow: /pd/pdr/ # 상품\nDisallow: /pd/*.json$';
    assert.strictEqual(robotsAllows(t, '/pd/pdr/X'), true);
    assert.strictEqual(robotsAllows(t, '/ms/'), false);
    assert.strictEqual(robotsAllows('User-agent: *\nDisallow: /*.json$', '/a.json?x'), true);
});
const ld = (o) => `<meta property="og:image" content="https://i/x.jpg"><script type="application/ld+json">${JSON.stringify(o)}</script>`;
test('구조화 데이터에서 이름·가격·사진을 읽는다', () => {
    assert.deepStrictEqual(readProduct(ld({ '@type': 'Product', name: '컵 &amp; 뚜껑', offers: { price: '5,000', priceCurrency: 'KRW' } })), { name: '컵 & 뚜껑', price: 5000, image: 'https://i/x.jpg' });
    assert.strictEqual(readProduct(ld({ '@graph': [{ '@type': ['Product'], name: 'a', offers: [{ '@type': 'AggregateOffer', lowPrice: 41800 }] }] })).price, 41800);
});
test('가격이 없거나 원화가 아니면 null', () => {
    assert.strictEqual(readProduct('<html></html>'), null);
    assert.strictEqual(readProduct('<script type="application/ld+json">{깨짐</script>'), null);
    assert.strictEqual(readProduct(ld({ '@type': 'Product', name: 'a', offers: { price: 5, priceCurrency: 'USD' } })), null);
});
test('가격 기록은 바뀐 날만 남긴다', () => {
    let h = addPoint([], '2026-12-11', 100);
    h = addPoint(h, '2026-12-12', 100);
    h = addPoint(h, '2026-12-13', 90);
    h = addPoint(h, '2026-12-13', 80);
    assert.deepStrictEqual(h, [['2026-12-11', 100], ['2026-12-13', 80]]);
});
test('목록 항목에 처음·지금·최저·최고 가격이 붙는다', () => {
    const v = view({ id: 1, hist: '[["2026-12-11",100],["2026-12-12",80],["2026-12-13",90]]' });
    assert.deepStrictEqual([v.first, v.price, v.min, v.max], [100, 90, 80, 100]);
});
test('공유 문구에서 주소와 상품명을 나눈다', () => {
    assert.deepStrictEqual(splitText('[쿠팡] 더클래스 세정 티슈 https://link.coupang.com/a/abc'), { url: 'https://link.coupang.com/a/abc', name: '더클래스 세정 티슈' });
    assert.deepStrictEqual(splitText('https://a.kr/1'), { url: 'https://a.kr/1', name: '' });
});
test('검색 결과로 받은 파트너스 링크와 앱 공유 링크도 쿠팡으로 읽는다', () => {
    assert.strictEqual(parseLink('https://link.coupang.com/re/AFFSDP?pageKey=1&itemId=2&vendorItemId=3').vendorItemId, '3');
    assert.deepStrictEqual(parseLink('https://link.coupang.com/a/abc'), { productId: '', itemId: '', vendorItemId: '', q: '' });
});
test('후보는 같은 상품 먼저, 검색어와 무관한 결과는 뺀다', () => {
    const it = (title, p) => ({ title, price: 1, url: `https://link.coupang.com/re/A?pageKey=${p}&itemId=1&vendorItemId=1` });
    assert.deepStrictEqual(suggest([it('섬유 세제', 9), it('세정 티슈', 5), it('더클래스 티슈 3팩', 1)], '더클래스 티슈', { productId: '1' }).map((x) => x.name), ['더클래스 티슈 3팩', '세정 티슈']);
});
