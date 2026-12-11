// 상품 투표 값 확인 테스트. 실행: node --test test/vote.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import { readVote, readId } from '../worker/vote.mjs';

const OK = { id: 7, age: '20', up: true, voter: '123e4567-e89b-42d3-a456-426614174000' };
test('올바른 투표만 저장할 값으로 바꾼다', () => {
    assert.deepStrictEqual(readVote({ ...OK, x: 1 }), { id: 7, age: '20', up: 1, voter: OK.voter });
    for (const bad of [null, 'x', { ...OK, id: '7' }, { ...OK, id: 0 }, { ...OK, id: 1.5 }, { ...OK, age: 'all' }, { ...OK, age: 20 }, { ...OK, up: 1 }, { ...OK, voter: 'a' }, { ...OK, voter: undefined }]) assert.strictEqual(readVote(bad), null);
});
test('상품 번호는 양의 정수만 받는다', () => {
    assert.strictEqual(readId('12'), 12);
    for (const s of [null, '', 'a', '-1', '1.2', '1e99']) assert.strictEqual(readId(s), null);
});
