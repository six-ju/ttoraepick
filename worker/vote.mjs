// 상품 투표 값 확인
const AGES = ['10', '20', '30', '40', '50', '60'];
const isId = (n) => Number.isSafeInteger(n) && n > 0;

// 올바른 투표면 저장할 값, 아니면 null
export const readVote = (b) => (isId(b?.id) && AGES.includes(b.age) && typeof b.up === 'boolean' && /^[0-9a-f-]{36}$/.test(b.voter)
    ? { id: b.id, age: b.age, up: b.up ? 1 : 0, voter: b.voter } : null);

export const readId = (s) => (isId(Number(s)) ? Number(s) : null);
