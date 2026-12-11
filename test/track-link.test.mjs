// 쿠팡 링크 해석·상품 매칭 테스트. 실행: node --test test/track-link.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import { parseLink, findItem, kstDay } from '../worker/link.mjs';

const LINK = 'https://www.coupang.com/vp/products/9579567496?itemId=28594619801&vendorItemId=95538397473&q=%EB%8D%94%ED%81%B4%EB%9E%98%EC%8A%A4&rank=2';
const hit = (p, i, v, price) => ({ price, url: `https://link.coupang.com/re/AFFSDP?lptag=A&pageKey=${p}&itemId=${i}&vendorItemId=${v}` });
const WANT = { productId: '1', itemId: '2', vendorItemId: '3' };

test('쿠팡 링크에서 번호와 검색어를 뽑는다', () => {
    assert.deepStrictEqual(parseLink(LINK), { productId: '9579567496', itemId: '28594619801', vendorItemId: '95538397473', q: '더클래스' });
});
test('모바일 링크도 읽고 없는 값은 빈 문자열로 둔다', () => {
    assert.deepStrictEqual(parseLink('https://m.coupang.com/vm/products/12'), { productId: '12', itemId: '', vendorItemId: '', q: '' });
});
test('쿠팡 상품 링크가 아니면 null', () => {
    for (const u of ['x', '', null, 'https://www.coupang.com/', 'https://coupang.com.evil.kr/vp/products/1', 'https://smartstore.naver.com/a/products/1']) assert.strictEqual(parseLink(u), null);
});
test('같은 상품의 다른 옵션은 고르지 않는다', () => {
    assert.strictEqual(findItem([hit(1, 9, 9, 100), hit(1, 2, 3, 200)], WANT).price, 200);
    assert.strictEqual(findItem([hit(1, 9, 9, 100)], WANT), null);
});
test('옵션 번호가 없는 링크는 후보가 하나일 때만 고른다', () => {
    const w = { productId: '1', itemId: '', vendorItemId: '' };
    assert.strictEqual(findItem([hit(1, 2, 3, 200), hit(5, 5, 5, 1)], w).price, 200);
    assert.strictEqual(findItem([hit(1, 2, 3, 200), hit(1, 9, 9, 100)], w), null);
});
test('가격이 없거나 주소가 깨진 검색 결과는 건너뛴다', () => {
    assert.strictEqual(findItem([hit(1, 2, 3, null), { price: 1, url: '' }], WANT), null);
});
test('날짜는 한국 시간 기준', () => {
    assert.strictEqual(kstDay(new Date('2026-12-11T15:30:00Z')), '2026-12-12');
});
