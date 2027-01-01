/* 또래픽 방문 행동 기록 → Firebase Firestore (정적 사이트용)
   - 보안 규칙상 '생성'만 가능하고, 읽기는 관리자(사장님 구글 계정)만 가능
   - 개발 환경(file://, localhost), 자동화 브라우저, 관리자 본인 방문, 봇·속도 점검 UA, ?internal=1 로 표시한 브라우저는 기록하지 않음 (MHpN)
   - 이름을 숨긴 봇을 거르려고, 사람이 실제로 움직인(마우스·터치·스크롤·키보드) 뒤에만 기록을 보냄
   - 홈 밖 페이지는 tp-ads.js 가 이 파일을 불러오고, 여기서 방문을 기록함 */
(() => {
  'use strict';
  if (window.TP_LOG) return;
  const C = window.TP_FB || { apiKey: 'AIzaSyArEhBIccZ5ebCM0bHHK3ZbIucaUZY17Qs', projectId: 'ttorae-d2663', appId: '1:1020922050683:web:64c2b731118f9905fb8ade' };
  const V = '10.12.2';
  let ready = null;
  const init = () => ready || (ready = (async () => {
    const [{ initializeApp, getApps }, fl] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore-lite.js`),
    ]);
    const app = getApps()[0] || initializeApp(C);
    return { db: fl.getFirestore(app), fl };
  })().catch(e => { console.warn('[tp] 기록 모듈 로드 실패', e); return null; }));
  const device = () => /iPad|Tablet/i.test(navigator.userAgent) ? 'tablet' : /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop';
  const str = (v, n) => String(v).slice(0, n);
  const BOT = /bot|crawl|spider|slurp|lighthouse|pagespeed|headless|inspectiontool|gtmetrix|pingdom|uptime|yeti|google(?!app)|daumoa|externalhit|kakaotalk-scrap|phantom|puppeteer|playwright/i;
  try { if (/[?&]internal=1(&|$)/.test(location.search)) localStorage.setItem('tp_owner', '1'); } catch { /* 무시 */ } // 점검·내 폰 등은 주소 끝에 ?internal=1 한 번 열면 이후 통계 제외
  const skip = () => BOT.test(navigator.userAgent) || location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) || navigator.webdriver || localStorage.getItem('tp_owner') === '1';

  // 사람이 움직이기 전의 기록은 모아 두고, 끝까지 움직임이 없으면 버림
  let human = false, waiting = [];
  const SIGNS = ['pointermove', 'pointerdown', 'touchstart', 'wheel', 'keydown'];
  const moved = (e) => {
    if (!e.isTrusted) return;
    SIGNS.forEach((t) => removeEventListener(t, moved, true));
    human = true;
    const list = waiting; waiting = [];
    window.TP_LOG(list);
  };
  SIGNS.forEach((t) => addEventListener(t, moved, { capture: true, passive: true }));

  window.TP_LOG = async (events) => {
    if (skip() || !events || !events.length) return;
    if (!human) { waiting = waiting.concat(events).slice(0, 100); return; }
    const x = await init();
    if (!x) return;
    const { db, fl } = x;
    const col = fl.collection(db, 'events');
    for (const e of events) {
      const d = { t: e.type, ts: fl.serverTimestamp(), d: device() };
      if (e.productId) d.p = Math.round(+e.productId) || 0;
      if (e.source) d.s = str(e.source, 20);
      if (e.category) d.c = str(e.category, 20);
      if (e.age && e.age !== 'all') d.a = str(e.age, 4);
      if (e.query) d.q = str(e.query, 80);
      if (e.resultCount !== undefined && e.resultCount !== null) d.n = Math.round(+e.resultCount) || 0;
      if (e.slot) d.slot = str(e.slot, 30);
      if (e.sid) d.sid = str(e.sid, 40);
      if (e.referrer || e.from) d.ref = str((e.from ? 'from=' + e.from + ' ' : '') + (e.referrer || ''), 200).trim();
      fl.addDoc(col, d).catch(() => { /* 규칙 위반·네트워크 오류는 무시 */ });
    }
  };

  // 홈은 app.js 가 기록함
  if (!document.getElementById('catViewport')) {
    try {
      const sid = sessionStorage.getItem('tp_sid') || Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem('tp_sid', sid);
      const utm = ((/[?&]utm_source=([^&#]+)/.exec(location.search) || [])[1] || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 30); // 챗GPT 등은 링크에 utm_source 를 붙여 보냄
      const e = { sid, from: sessionStorage.getItem('tp_from') || utm, referrer: document.referrer };
      // 스폰서 상품 페이지: 어느 광고인지와 '구매하러 가기' 클릭도 남김 (어드민 스폰서 성과 보고서)
      const ad = document.querySelector && document.querySelector('meta[name="tp-sponsor-end"]') && (/\/guide\/([a-z0-9-]+)\.html$/.exec(location.pathname) || [])[1];
      window.TP_LOG([{ type: 'pageview', ...e, ...(ad ? { slot: 'sp:' + ad } : {}) }]);
      if (ad) document.addEventListener('click', (ev) => { const a = ev.target.closest('a.sp-buy, a[rel~="sponsored"]'); if (a) window.TP_LOG([{ type: 'ad_click', ...e, slot: 'sp:' + ad + ':p' + (a.dataset.i || 0) }]); });
    } catch { /* 저장소를 막은 브라우저는 기록하지 않음 */ }
  }
})();
