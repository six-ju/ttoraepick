// 별점·할인율·선물 예산 글(guide/)에 쓰는 숫자 계산. 실행: node scripts/article-stats.js
const fs = require('fs');

const pct = (n, d) => Math.round(n / d * 1000) / 10;
const q = (a, f) => a[Math.floor((a.length - 1) * f)];
const price = JSON.parse(fs.readFileSync('data/price.json', 'utf8'));
// 여러 파일에 든 같은 상품은 한 번만
const P = [...new Map(fs.readdirSync('data').filter((f) => /^p_/.test(f)).flatMap((f) => JSON.parse(fs.readFileSync('data/' + f, 'utf8'))).map((p) => [p.id, p])).values()].filter((p) => p.source === 'naver');
const share = (r, f) => pct(r.filter(f).length, r.length);

const rated = P.filter((p) => p.rating > 0 && p.reviewCount > 0);
const star = (name, r) => console.log('별점', name, r.length, { 평균: +(r.reduce((n, p) => n + p.rating, 0) / r.length).toFixed(2), '5.0': share(r, (p) => p.rating >= 5), '4.9+': share(r, (p) => p.rating >= 4.9), '4.7+': share(r, (p) => p.rating >= 4.7), '4.5미만': share(r, (p) => p.rating < 4.5) });
star('전체', rated);
for (const [a, b] of [[1, 100], [100, 1000], [1000, 10000], [10000, 1e9]]) star('리뷰 ' + a, rated.filter((p) => p.reviewCount >= a && p.reviewCount < b));
for (const c of new Set(rated.map((p) => p.category))) star(c, rated.filter((p) => p.category === c));

const disc = P.map((p) => ({ p, h: (price[p.id] || []).map((x) => x.price).filter((x) => x > 0) })).filter((r) => r.h.length >= 25 && r.p.discountRate > 0 && r.p.originalPrice > 0);
for (const [a, b] of [[1, 101], [10, 30], [30, 50], [50, 101], [30, 101]]) {
    const r = disc.filter((x) => x.p.discountRate >= a && x.p.discountRate < b);
    console.log('할인', a, r.length, { 변동1미만: r.filter((x) => Math.max(...x.h) / Math.min(...x.h) < 1.01).length, 정가근처: r.filter((x) => Math.max(...x.h) >= x.p.originalPrice * 0.95).length, 더쌌던적: r.filter((x) => Math.min(...x.h) < x.h[x.h.length - 1] * 0.95).length });
}
console.log('할인율 표시 비율', P.length, share(P, (p) => p.discountRate > 0));

for (const a of ['10', '20', '30', '40', '50']) {
    const r = P.filter((p) => p.ages?.[a] && p.price > 0).map((p) => p.price).sort((x, y) => x - y);
    console.log(a + '대', r.length, [0.25, 0.5, 0.75].map((f) => q(r, f)), [1e4, 3e4, 5e4, 1e5].map((m) => pct(r.filter((x) => x <= m).length, r.length)), ['food', 'beauty', 'health', 'acc', 'fashion'].map((c) => c + ' ' + q(P.filter((p) => p.ages?.[a] && p.category === c).map((p) => p.price).sort((x, y) => x - y), 0.5)).join(', '));
}
