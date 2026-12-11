// 로컬 확인용 가짜 검색 Worker. 실행: cd worker && npx wrangler dev -c wrangler.jsonc -c test/mock.jsonc --test-scheduled
const hit = (title, price, i, v) => ({ title, price, image: null, url: `https://link.coupang.com/re/AFFSDP?pageKey=9579567496&itemId=${i}&vendorItemId=${v}` });
export default {
    fetch(req) {
        if (req.headers.get('Origin') !== 'https://ttorae.com') return new Response('{}', { status: 403 });
        const q = new URL(req.url).searchParams.get('q');
        if (q === '오류') return new Response('{}', { status: 500 });
        const items = q.includes('더클래스') ? [hit('더클래스 세정 티슈 2팩', 18400, 29074337595, 96000407200), hit('더클래스 세정 티슈', 10900, 28594619801, 95538397473)] : [];
        return Response.json({ stores: { coupang: { items } } });
    },
};
