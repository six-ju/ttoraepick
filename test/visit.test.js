// 방문 기록(fb-log.js)과 가격 분석 계산 테스트. 실행: node --test test/visit.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { drops, swing } = require('../scripts/price-study.js');

const SRC = fs.readFileSync(path.join(__dirname, '../assets/js/fb-log.js'), 'utf8').replace(/import\(/g, 'fakeImport(');
const HUMAN = 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/143.0 Safari/537.36';
function open({ ua = HUMAN, home = false, owner = false } = {}) {
    const sent = [], on = {};
    const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
    const localStorage = store();
    if (owner) localStorage.setItem('tp_owner', '1');
    const g = {
        navigator: { userAgent: ua }, location: { search: '', protocol: 'https:', hostname: 'ttorae.com' }, localStorage, sessionStorage: store(), console,
        document: { getElementById: () => (home ? {} : null), referrer: '' },
        addEventListener: (t, f) => { (on[t] ||= new Set()).add(f); }, removeEventListener: (t, f) => on[t]?.delete(f),
        fakeImport: async () => ({ initializeApp: () => ({}), getApps: () => [], getFirestore: () => ({}), collection: () => ({}), serverTimestamp: () => 0, addDoc: async (c, d) => { sent.push(d); } }),
    };
    g.window = g;
    vm.runInNewContext(SRC, g);
    return { g, sent, act: async (isTrusted = true) => { for (const f of [...(on.pointermove || [])]) f({ isTrusted }); await new Promise((r) => setTimeout(r, 10)); } };
}

test('움직임이 없으면 보내지 않고, 사람이 움직이면 모아 둔 방문을 한 번만 보낸다', async () => {
    const p = open();
    await p.act(false);
    assert.strictEqual(p.sent.length, 0);
    await p.act(); await p.act();
    assert.deepStrictEqual(p.sent.map((d) => d.t), ['pageview']);
    assert.ok(p.sent[0].sid);
});
test('홈은 app.js 가 기록하므로 중복해서 기록하지 않는다', async () => {
    const p = open({ home: true });
    await p.act();
    assert.strictEqual(p.sent.length, 0);
    await p.g.TP_LOG([{ type: 'view', productId: 3 }]);
    assert.strictEqual(p.sent[0].p, 3);
});
test('봇과 사장님은 움직여도 기록하지 않는다', async () => {
    for (const o of [{ ua: 'Mozilla/5.0 (compatible; Yeti/1.1)' }, { ua: 'Mediapartners-Google' }, { ua: HUMAN + ' GoogleOther' }, { owner: true }]) { const p = open(o); await p.act(); assert.strictEqual(p.sent.length, 0); }
});
test('네이버·카카오·다음·구글 앱으로 보는 사람은 봇이 아니다', async () => {
    for (const x of ['NAVER(inapp; search; 1300)', 'KAKAOTALK 25.1', 'DaumApps/7.0', 'GSA/300.0', 'GoogleApp/15.0']) { const p = open({ ua: HUMAN + ' ' + x }); await p.act(); assert.strictEqual(p.sent.length, 1, x); }
});
const days = (...ps) => ps.map((price, i) => ({ at: new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10), price }));
test('가격 분석: 며칠 만에 되돌아왔는지, 안 돌아왔는지, 7일을 못 채웠는지', () => {
    assert.deepStrictEqual(drops(days(100, 80, 80, 96, 96, 96, 96, 96, 96)), [2]);
    assert.deepStrictEqual(drops(days(100, 80, 80, 80, 80, 80, 80, 80, 80)), [null]);
    assert.deepStrictEqual(drops(days(100, 80, 80)), []);
    assert.strictEqual(swing(days(100, 50)), 0.5);
});
