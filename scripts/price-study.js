// 가격 기록 분석 글(guide/price-study.html)에 쓰는 숫자 계산. 실행: node scripts/price-study.js
const fs = require('fs');

const DAY = 864e5;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };
const pct = (n, d) => (d ? Math.round(n / d * 1000) / 10 : null);

// 하루 10% 이상 내린 뒤, 7일 안에 내리기 전 가격의 95% 이상으로 돌아왔는지. 7일을 다 관찰하지 못하면 제외
function drops(h) {
    const out = [];
    for (let i = 1; i < h.length; i++) {
        const [a, b] = [h[i - 1], h[i]];
        if (Date.parse(b.at) - Date.parse(a.at) !== DAY || b.price > a.price * 0.9) continue;
        const after = h.filter((x) => Date.parse(x.at) > Date.parse(b.at) && Date.parse(x.at) <= Date.parse(b.at) + 7 * DAY);
        if (after.length < 7) continue;
        const back = after.findIndex((x) => x.price >= a.price * 0.95);
        out.push(back < 0 ? null : back + 1);
    }
    return out;
}

// 기간 중 최고가 대비 최저가 폭. 절반 넘게 변하면 옵션이 바뀐 기록일 수 있어 뺌
const swing = (h) => { const p = h.map((x) => x.price); return 1 - Math.min(...p) / Math.max(...p); };

function study(rows) {
    const sw = rows.map((r) => swing(r.h));
    const d = rows.flatMap((r) => drops(r.h));
    const back = d.filter((x) => x !== null);
    return { n: rows.length, changed: pct(sw.filter((x) => x >= 0.01).length, sw.length), over10: pct(sw.filter((x) => x >= 0.1).length, sw.length), swing: pct(median(sw.filter((x) => x >= 0.01)) || 0, 1), drops: d.length, back: pct(back.length, d.length), back1: pct(back.filter((x) => x === 1).length, d.length), back3: pct(back.filter((x) => x <= 3).length, d.length) };
}

module.exports = { drops, swing, median };

if (require.main === module) {
    const price = JSON.parse(fs.readFileSync('data/price.json', 'utf8'));
    const info = new Map(fs.readdirSync('data').filter((f) => /^p_/.test(f)).flatMap((f) => JSON.parse(fs.readFileSync('data/' + f, 'utf8'))).map((p) => [String(p.id), p]));
    const all = Object.entries(price).map(([id, h]) => ({ id, p: info.get(id), h: h.filter((x) => x.price > 0) })).filter((r) => r.p && r.h.length >= 25);
    const rows = all.filter((r) => swing(r.h) <= 0.5);
    const days = rows.flatMap((r) => r.h.map((x) => x.at)).sort();
    console.log('기간', days[0], days[days.length - 1], '| 기록', rows.reduce((n, r) => n + r.h.length, 0), '| 제외', all.length - rows.length);
    console.log('전체', JSON.stringify(study(rows)));
    for (const k of ['source', 'category']) for (const v of new Set(rows.map((r) => r.p[k]))) console.log(k, v, JSON.stringify(study(rows.filter((r) => r.p[k] === v))));
    const bands = [[0, 1e4], [1e4, 3e4], [3e4, 1e5], [1e5, 1e9]];
    for (const [a, b] of bands) console.log('가격', a, JSON.stringify(study(rows.filter((r) => { const m = median(r.h.map((x) => x.price)); return m >= a && m < b; }))));
    // 쿠팡 요일별: 어제보다 1% 넘게 내린·오른 비율
    const w = Array.from({ length: 7 }, () => [0, 0, 0]);
    for (const r of rows.filter((x) => x.p.source === 'coupang')) for (let i = 1; i < r.h.length; i++) { if (Date.parse(r.h[i].at) - Date.parse(r.h[i - 1].at) !== DAY) continue; const c = r.h[i].price / r.h[i - 1].price, k = w[new Date(r.h[i].at).getUTCDay()]; k[0]++; if (c < 0.99) k[1]++; if (c > 1.01) k[2]++; }
    w.forEach((k, i) => console.log('쿠팡', '일월화수목금토'[i], k[0], pct(k[1], k[0]), pct(k[2], k[0])));
    // 지금 가격이 기간 최저가와 5% 넘게 차이 나는 비율
    const gap = rows.map((r) => 1 - Math.min(...r.h.map((x) => x.price)) / r.h[r.h.length - 1].price);
    console.log('지금 최저가보다 5%+ 비쌈', pct(gap.filter((x) => x > 0.05).length, gap.length));
}
