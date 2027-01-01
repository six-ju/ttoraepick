/* 또래픽 관리자 (정적 사이트용): 구글 로그인 + Firestore
   - 로그인: Firebase Auth (Google). 사장님 계정(owner)만 통과, 그 외 계정은 즉시 로그아웃
   - 데이터: 방문 행동(events)·업무·수익은 Firestore (보안 규칙으로 owner 만 읽기/쓰기)
             상품·키워드는 공개 카탈로그(../data/catalog.js), 조직·수집기 정보는 admin-meta.js
   - admin.js 의 API 호출(/api/admin/*)을 이 파일이 브라우저 안에서 처리 */
(() => {
  'use strict';
  const C = window.TP_FB, OWNER_H = window.TP_OWNER_H, META = window.TP_ADMIN_META || {}, DATA = window.TP_DATA || { products: [], meta: { sources: [], categories: [] }, keywords: { rows: [] } };
  const V = '10.12.2';
  let FB = null;
  const fb = () => FB || (FB = (async () => {
    const [appM, authM, fl] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore-lite.js`),
    ]);
    const app = appM.getApps()[0] || appM.initializeApp(C);
    const auth = authM.getAuth(app);
    const db = fl.getFirestore(app);
    const user = await new Promise(res => { const un = authM.onAuthStateChanged(auth, u => { un(); res(u); }); });
    return { app, auth, authM, db, fl, user };
  })());
  // 사장님 이메일은 코드에 적지 않고 SHA-256 해시로만 비교 (실제 권한 검사는 Firestore 보안 규칙이 서버에서 수행)
  const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const isOwner = async u => !!(u && u.email && u.emailVerified && (await sha(u.email.trim().toLowerCase())) === OWNER_H);

  // ---------- 로그인 화면: 구글 버튼 ----------
  function setupLogin() {
    const form = document.getElementById('loginForm');
    if (!form || form.dataset.fb) return;
    form.dataset.fb = 1;
    form.innerHTML = `<div class="lg-logo"><img src="../assets/favicon.svg" alt=""> 또래픽 <span>ADMIN</span></div>
      <h1>운영 콘솔</h1><p class="hint" style="text-align:left;margin:-4px 0 8px">사장님 구글 계정으로만 들어올 수 있어요.</p>
      <button type="button" class="btn lg" id="gLogin" style="gap:8px"><svg width="20" height="20" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Google 계정으로 로그인</button>
      <p class="err" id="loginErr"></p>
      <p class="hint">허용되지 않은 계정은 자동으로 로그아웃됩니다. 이 화면은 검색엔진에 노출되지 않아요.</p>`;
    document.getElementById('gLogin').onclick = async () => {
      const err = document.getElementById('loginErr'); err.textContent = '';
      try {
        const { auth, authM } = await fb();
        const cred = await authM.signInWithPopup(auth, new authM.GoogleAuthProvider());
        if (!(await isOwner(cred.user))) { await authM.signOut(auth); err.textContent = '허용되지 않은 계정이에요 (' + (cred.user.email || '') + ')'; return; }
        localStorage.setItem('tp_owner', '1'); // 사장님 본인 방문은 통계에서 제외
        location.reload();
      } catch (e) { err.textContent = '로그인 실패: ' + (e.code || e.message); }
    };
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', setupLogin) : setupLogin();

  // ---------- 데이터 ----------
  const P = DATA.products, byId = new Map(P.map(p => [p.id, p]));
  const SRC = Object.fromEntries((DATA.meta.sources || []).map(s => [s.code, s]));
  const CAT = Object.fromEntries((DATA.meta.categories || []).map(c => [c.slug, c]));
  const kst = d => new Date(d.getTime() + 9 * 3600e3);
  const ymd = d => kst(d).toISOString().slice(0, 10);
  // 방문 기록 읽기 (2027-01-02 고침): 예전엔 어드민을 열 때마다 최근 60~180일 기록을 통째로(최대 3만 건) 읽어서
  // Firestore 무료 읽기 한도(하루 5만 건)를 몇 번 만에 넘겼음. 이제 한 번 받은 기록은 이 기기(IndexedDB)에 두고,
  // 다음부터는 마지막 기록 뒤에 새로 생긴 것만 읽음 (5분에 한 번). 한도를 넘겨도 받아 둔 기록으로 화면을 보여 줌
  const IDB = (mode, v, key = 'events') => new Promise(res => {
    try {
      const r = indexedDB.open('tp-admin', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onerror = () => res(null);
      r.onsuccess = () => { const tx = r.result.transaction('kv', mode === 'put' ? 'readwrite' : 'readonly'), st = tx.objectStore('kv'); const q = mode === 'put' ? st.put(v, key) : st.get(key); q.onsuccess = () => res(mode === 'put' ? true : q.result || null); q.onerror = () => res(null); };
    } catch { res(null); }
  });
  const KEEP = 400 * 864e5, FRESH = 5 * 60e3, OVERLAP = 10 * 60e3;
  const READS = window.TP_READS = { n: 0 }; // 이 창에서 Firestore 에서 읽은 문서 수 (확인용)
  const isQuota = e => /resource-exhausted|quota|429/i.test(String((e && (e.code || e.message)) || ''));
  let evCache = null, evFresh = 0, evLock = Promise.resolve();
  async function evRange(from, to) {
    const { db, fl } = await fb();
    const w = [fl.where('ts', '>=', fl.Timestamp.fromMillis(from))]; if (to) w.push(fl.where('ts', '<', fl.Timestamp.fromMillis(to)));
    const snap = await fl.getDocs(fl.query(fl.collection(db, 'events'), ...w, fl.orderBy('ts', 'desc'), fl.limit(30000)));
    READS.n += snap.size || 1;
    return snap.docs.map(d => { const x = d.data(); return { ...x, id: d.id, t: x.t === 'pageview' && /age-switch$/.test(x.ref || '') ? 'age' : x.t, ts: x.ts ? x.ts.toMillis() : Date.now() }; }); // 홈에서 연령만 바꾼 것은 방문이 아님
  }
  function events(sinceMs) {
    const run = evLock.then(async () => {
      const now = Date.now();
      if (!evCache) { const c = await IDB('get'); evCache = c && c.owner === OWNER_H && Array.isArray(c.list) && c.v === 1 ? c : { v: 1, owner: OWNER_H, since: now, list: [] }; }
      let changed = false;
      try {
        if (evCache.since > sinceMs) { evCache.list = evCache.list.concat(await evRange(sinceMs, evCache.since)); evCache.since = sinceMs; changed = true; }
        if (now - evFresh > FRESH) {
          const last = evCache.list.reduce((m, e) => Math.max(m, e.ts), 0), fresh = await evRange(last ? last - OVERLAP : evCache.since), ids = new Set(fresh.map(e => e.id));
          evCache.list = evCache.list.filter(e => !ids.has(e.id)).concat(fresh); evFresh = now; changed = true;
        }
        window.TP_ADMIN_STATIC.__stale = '';
      } catch (e) {
        if (!isQuota(e) || !evCache.list.length) throw e;
        const last = new Date(evCache.list.reduce((m, x) => Math.max(m, x.ts), 0) + 9 * 3600e3).toISOString().slice(5, 16).replace('-', '/').replace('T', ' ');
        window.TP_ADMIN_STATIC.__stale = `오늘 Firebase 무료 읽기 한도를 다 써서 이 기기에 받아 둔 기록(${last}까지)으로 보여 줘요. 한국 시간 오후 5시쯤 한도가 다시 채워져요.`;
      }
      if (changed) { evCache.list = evCache.list.filter(e => e.ts >= now - KEEP).sort((a, b) => b.ts - a.ts); evCache.since = Math.max(evCache.since, now - KEEP); IDB('put', evCache); }
      return evCache.list.filter(e => e.ts >= sinceMs);
    });
    evLock = run.catch(() => {});
    return run;
  }
  // 작은 칸(업무·수익·스폰서 등): 1분 안에 다시 부르면 안 읽고, 한도를 넘기면 이 기기에 받아 둔 값으로 (2027-01-02)
  const colMem = {};
  async function col(name) {
    const m = colMem[name]; if (m && Date.now() - m.at < 60e3) return JSON.parse(JSON.stringify(m.list));
    try {
      const { db, fl } = await fb();
      const snap = await fl.getDocs(fl.collection(db, 'admin', 'main', name));
      READS.n += snap.size || 1;
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      colMem[name] = { at: Date.now(), list }; IDB('put', { owner: OWNER_H, list: JSON.parse(JSON.stringify(list)) }, 'col:' + name);
      return list;
    } catch (e) {
      const c = m || await IDB('get', null, 'col:' + name);
      if (!isQuota(e) || !c || (c.owner && c.owner !== OWNER_H)) throw e;
      window.TP_ADMIN_STATIC.__stale = window.TP_ADMIN_STATIC.__stale || '오늘 Firebase 무료 읽기 한도를 다 써서 이 기기에 받아 둔 값으로 보여 줘요. 한국 시간 오후 5시쯤 한도가 다시 채워져요.';
      return JSON.parse(JSON.stringify(c.list));
    }
  }

  // ---------- AI(Aside) 운영 연동 (2026-11-02) ----------
  // 사장님 구글 로그인 상태의 브라우저에서만 동작 (Firestore 보안 규칙이 owner 만 허용).
  // await TP_AI.ready() → true 면 사용 가능. list() / add(task) / update(id, patch) / note(id, msg, state) / departments()
  window.TP_AI = {
    async ready() { try { const { user } = await fb(); return await isOwner(user); } catch { return false; } },
    async list() { return await tasksList(); },
    departments() { return (META.org?.departments || []).map(d => ({ code: d.code, name: d.name })); },
    async add(t) { const { db, fl } = await fb(); const now = new Date().toISOString(); const r = await fl.addDoc(fl.collection(db, 'admin', 'main', 'tasks'), { title: t.title, body: t.body || '', department: t.department || '', priority: t.priority || 'normal', status: t.status || 'todo', start_date: t.start_date || '', due_date: t.due_date || '', ai_do: !!t.ai_do, ai_rec: !!t.ai_rec, ai_state: t.ai_state || '', ai_note: t.ai_note || '', ai_log: t.ai_note ? [{ at: now, msg: t.ai_note }] : [], related: t.related || [], parent_id: t.parent_id || '', triaged_at: t.triaged_at || now, created_by: t.created_by || 'ai', created_at: now }); audit('ai_task_create', r.id, t.title); return r.id; },
    async update(id, patch) { const { db, fl } = await fb(); const upd = {}; ['title', 'body', 'department', 'status', 'priority', 'due_date', 'start_date', 'assignee_id', 'ai_do', 'ai_rec', 'ai_state', 'ai_note', 'ai_log', 'related', 'parent_id', 'triaged_at', 'created_by', 'comments'].forEach(k => { if (k in patch) upd[k] = patch[k] ?? ''; }); upd.updated_at = new Date().toISOString(); await fl.updateDoc(fl.doc(db, 'admin', 'main', 'tasks', String(id)), upd); audit('ai_task_update', id, upd); return true; },
    // 피드백 (2026-11-03): 업무 카드 comments + 전체 피드백(admin/main/feedback)
    async comment(id, msg, resolve = true) { const { db, fl } = await fb(); const ref = fl.doc(db, 'admin', 'main', 'tasks', String(id)); const cur = (await fl.getDoc(ref)).data() || {}; const now = new Date().toISOString(); const cs = (cur.comments || []).map(c => resolve && c.by === 'owner' && !c.done ? { ...c, done: true, done_at: now } : c); cs.push({ at: now, by: 'ai', msg }); await fl.updateDoc(ref, { comments: cs, updated_at: now }); audit('ai_task_comment', id, msg); return true; },
    async feedbackList() { return (await col('feedback')).sort((a, b) => (a.at < b.at ? 1 : -1)); },
    async feedbackReply(id, reply) { const { db, fl } = await fb(); const now = new Date().toISOString(); await fl.updateDoc(fl.doc(db, 'admin', 'main', 'feedback', String(id)), { reply, reply_at: now, done: true }); audit('feedback_update', id, reply); return true; },
    async note(id, msg, state) { const { db, fl } = await fb(); const ref = fl.doc(db, 'admin', 'main', 'tasks', String(id)); const cur = (await fl.getDoc(ref)).data() || {}; const now = new Date().toISOString(); const log = [...(cur.ai_log || []), { at: now, msg }].slice(-30); const upd = { ai_note: msg, ai_log: log, updated_at: now }; if (state !== undefined) upd.ai_state = state; await fl.updateDoc(ref, upd); audit('ai_task_note', id, msg); return true; },
  };
  async function tasksList() {
    let list = await col('tasks');
    if (!list.length && (META.tasks || []).length) { // 최초 1회: 기본 런칭 업무를 Firestore 로 옮김
      const { db, fl } = await fb();
      for (const t of META.tasks) await fl.setDoc(fl.doc(db, 'admin', 'main', 'tasks', String(t.id)), { title: t.title, body: t.body || '', department: t.department || '', priority: t.priority || 'normal', status: t.status || 'todo', due_date: t.due_date || '', created_at: new Date().toISOString() });
      list = await col('tasks');
    }
    const D = Object.fromEntries((META.org?.departments || []).map(d => [d.code, d]));
    return list.map(t => ({ ...t, id: t.id, dept: D[t.department]?.name, color: D[t.department]?.color }));
  }
  const cnt = (arr, f) => arr.reduce((n, x) => n + (f(x) ? 1 : 0), 0);
  const uniq = (arr, f) => new Set(arr.filter(f).map(x => x.sid).filter(Boolean)).size;
  function kpi(list) {
    return { visitors: uniq(list, e => e.t === 'pageview'), pageviews: cnt(list, e => e.t === 'pageview'), views: cnt(list, e => e.t === 'view'), clicks: cnt(list, e => e.t === 'click'), wishes: cnt(list, e => e.t === 'wish'), searches: cnt(list, e => e.t === 'search'), ad_impr: cnt(list, e => e.t === 'ad_impression'), ad_clicks: cnt(list, e => e.t === 'ad_click') };
  }
  function revSum(rows) {
    const s = { commission: 0, orders: 0, gmv: 0, adsense: 0, affiliate: 0 };
    rows.forEach(r => { s.commission += +r.commission || 0; s.orders += +r.orders || 0; s.gmv += +r.gmv || 0; if (r.channel === 'adsense') s.adsense += +r.commission || 0; else s.affiliate += +r.commission || 0; });
    return s;
  }
  const groupBy = (arr, key) => arr.reduce((m, x) => { const k = key(x); (m[k] ||= []).push(x); return m; }, {});

  async function dashboard(q) {
    const days = Math.min(Math.max(+q.get('days') || 30, 1), 365), now = Date.now(), from = now - days * 864e5, prevFrom = from - days * 864e5;
    const all = await events(prevFrom), cur = all.filter(e => e.ts >= from), prev = all.filter(e => e.ts < from);
    const revenue = await col('revenue');
    const day0 = Date.parse(ymd(new Date()) + 'T00:00:00+09:00');
    const fromD = ymd(new Date(from)), prevD = ymd(new Date(prevFrom));
    const daily = Object.entries(groupBy(cur, e => ymd(new Date(e.ts)))).map(([d, l]) => ({ d, visitors: uniq(l, e => e.t === 'pageview'), pageviews: cnt(l, e => e.t === 'pageview'), views: cnt(l, e => e.t === 'view'), clicks: cnt(l, e => e.t === 'click'), wishes: cnt(l, e => e.t === 'wish'), searches: cnt(l, e => e.t === 'search') })).sort((a, b) => a.d < b.d ? -1 : 1);
    const clicks = cur.filter(e => e.t === 'click'), views = cur.filter(e => e.t === 'view');
    const bySource = Object.entries(groupBy(clicks, e => e.s || 'etc')).map(([k, l]) => ({ k, name: SRC[k]?.name || k, color: SRC[k]?.color || '#999', clicks: l.length })).sort((a, b) => b.clicks - a.clicks);
    const byAge = Object.entries(groupBy(cur, e => e.a || 'all')).map(([k, l]) => ({ k, clicks: cnt(l, e => e.t === 'click'), views: cnt(l, e => e.t === 'view'), pageviews: cnt(l, e => e.t === 'pageview' || e.t === 'age') })).sort((a, b) => a.k < b.k ? -1 : 1);
    const byCategory = Object.entries(groupBy(cur.filter(e => e.c), e => e.c)).map(([k, l]) => ({ k, name: CAT[k]?.name || k, icon: CAT[k]?.icon || '', clicks: cnt(l, e => e.t === 'click'), views: cnt(l, e => e.t === 'view') })).sort((a, b) => b.clicks - a.clicks);
    const byDevice = Object.entries(groupBy(cur, e => e.d || 'etc')).map(([k, l]) => ({ k, sessions: new Set(l.map(e => e.sid)).size, clicks: cnt(l, e => e.t === 'click') }));
    const heatM = {}; cur.filter(e => e.t === 'click' || e.t === 'view').forEach(e => { const t = kst(new Date(e.ts)); const k = t.getUTCDay() + '_' + t.getUTCHours(); heatM[k] = (heatM[k] || 0) + 1; });
    const heat = Object.entries(heatM).map(([k, n]) => { const [dow, h] = k.split('_').map(Number); return { dow, h, n }; });
    const topProducts = Object.entries(groupBy(cur.filter(e => e.p), e => e.p)).map(([id, l]) => { const p = byId.get(+id) || {}; return { id: +id, title: p.title || '(삭제된 상품 ' + id + ')', source: p.source, brand: p.brand, price: p.price, image: p.image, aff: /link\.coupang\.com/.test(p.go || ''), views: cnt(l, e => e.t === 'view'), clicks: cnt(l, e => e.t === 'click'), wishes: cnt(l, e => e.t === 'wish') }; }).sort((a, b) => b.clicks - a.clicks || b.views - a.views).slice(0, 10);
    const srch = cur.filter(e => e.t === 'search' && e.q);
    const sFrom = {}; cur.forEach(e => { const f = (/^from=(\S+)/.exec(e.ref || '') || [])[1]; if (f && e.sid) sFrom[e.sid] = f; });
    const byFrom = Object.entries(groupBy(cur.filter(e => sFrom[e.sid]), e => sFrom[e.sid])).map(([k, l]) => ({ k, sessions: new Set(l.map(e => e.sid)).size, pageviews: cnt(l, e => e.t === 'pageview'), views: cnt(l, e => e.t === 'view'), clicks: cnt(l, e => e.t === 'click') })).sort((a, b) => b.sessions - a.sessions);
    // 유입 경로 (2027-01-02): 방문마다 첫 기록의 ref → 검색·AI 답변·SNS 등 (sponsor-slot.js channelOf + 링크 ?from= 표시)
    const FROM_SNS = { th: '스레드', ig: '인스타그램', blog: '블로그', yt: '유튜브' }, chOf = window.TPSlot && window.TPSlot.channelOf, sCh = {};
    const chName = ref => { const c = chOf(ref || ''), f = (/^from=(\S+)/.exec(ref || '') || [])[1] || '', h = ((/https?:\/\/([^/\s:]+)/.exec(ref || '') || [])[1] || '').toLowerCase();
      if (FROM_SNS[f] && c.kind !== 'ai' && c.kind !== 'search') return { name: FROM_SNS[f], kind: 'sns' };
      if (/(^|\.)threads\.(net|com)$/.test(h)) return { name: '스레드', kind: 'sns' }; if (/(^|\.)instagram\.com$/.test(h)) return { name: '인스타그램', kind: 'sns' };
      if (c.name === '네이버 블로그·카페 등') return { name: c.name, kind: 'sns' }; return c; };
    if (chOf) cur.filter(e => (e.t === 'pageview') && e.sid).sort((a, b) => a.ts - b.ts).forEach(e => { if (!sCh[e.sid]) sCh[e.sid] = chName(e.ref); });
    const byChannel = chOf ? Object.entries(groupBy(cur.filter(e => sCh[e.sid]), e => sCh[e.sid].name)).map(([k, l]) => ({ k, kind: sCh[l[0].sid].kind, sessions: new Set(l.map(e => e.sid)).size, views: cnt(l, e => e.t === 'view'), clicks: cnt(l, e => e.t === 'click'), sp: cnt(l, e => e.t === 'pageview' && /^sp:/.test(e.slot || '')), ad: cnt(l, e => e.t === 'ad_click') })).sort((a, b) => b.sessions - a.sessions) : null;
    const topSearches = Object.entries(groupBy(srch, e => e.q)).map(([k, l]) => ({ k, n: l.length, avg_results: +(l.reduce((s, e) => s + (e.n || 0), 0) / l.length).toFixed(1), zero: cnt(l, e => !e.n) })).sort((a, b) => b.n - a.n).slice(0, 12);
    const zeroSearches = topSearches.filter(s => s.zero).map(s => ({ k: s.k, n: s.zero })).slice(0, 8);
    const tasks = await tasksList();
    const prio = { urgent: 0, high: 1, normal: 2, low: 3 };
    return {
      // 오늘(한국 시간 0시부터)과, 어제 같은 시각까지
      today: kpi(all.filter(e => e.ts >= day0)), yesterday: kpi(all.filter(e => e.ts >= day0 - 864e5 && e.ts < now - 864e5)), yesterdayAll: kpi(all.filter(e => e.ts >= day0 - 864e5 && e.ts < day0)),
      range: { days, from: new Date(from).toISOString() },
      cur: { ...kpi(cur), ...revSum(revenue.filter(r => r.date >= fromD)) }, prev: { ...kpi(prev), ...revSum(revenue.filter(r => r.date >= prevD && r.date < fromD)) },
      daily, revDaily: revenue.filter(r => r.date >= fromD).map(r => ({ d: r.date, channel: r.channel, commission: +r.commission || 0, orders: +r.orders || 0, gmv: +r.gmv || 0, clicks: +r.clicks || 0 })),
      bySource, byAge, byCategory, byDevice, heat, topProducts, topSearches, zeroSearches, byFrom, byChannel,
      funnel: { s1: uniq(cur, e => e.t === 'pageview'), s2: uniq(cur, e => e.t === 'view'), s3: uniq(cur, e => e.t === 'click') },
      catalog: { total: P.length, active: P.length, hidden: 0, affiliate: cnt(P, p => /link\.coupang\.com/.test(p.go || '')), stale: 0, noimg: cnt(P, p => !p.image) },
      bySourceCatalog: Object.values(SRC).map(s => ({ k: s.code, name: s.name, color: s.color, n: cnt(P, p => p.source === s.code) })),
      jobs: (META.collectors?.jobs || []).map(j => ({ code: j.code, name: j.name, enabled: j.enabled, last_run_at: j.last_run_at, last_status: j.last_status, last_message: j.last_message, interval_min: j.interval_min })),
      tasks: Object.entries(groupBy(tasks, t => t.status)).map(([status, l]) => ({ status, n: l.length })),
      urgentTasks: tasks.filter(t => t.status !== 'done' && t.status !== 'hold').sort((a, b) => (prio[a.priority] ?? 2) - (prio[b.priority] ?? 2)).slice(0, 6),
      coupangApproval: { gmv: revenue.filter(r => r.channel === 'coupang').reduce((s, r) => s + (+r.gmv || 0), 0), goal: 150000 },
      demoCount: 0, keywordDate: DATA.keywords?.date,
    };
  }
  async function productStats(sinceMs) {
    const l = await events(sinceMs), m = new Map();
    l.forEach(e => { if (!e.p) return; const s = m.get(e.p) || { views: 0, clicks: 0, wishes: 0 }; if (e.t === 'view') s.views++; else if (e.t === 'click') s.clicks++; else if (e.t === 'wish') s.wishes++; m.set(e.p, s); });
    return m;
  }
  const full = p => ({ ...p, status: 'active', productUrl: p.go, affiliateUrl: /link\.coupang\.com/.test(p.go || '') ? p.go : null, score: p.score || 0, pinned: !!p.pinned });
  const SORT = { score: (a, b) => b.score - a.score, popular: (a, b) => Math.min(99, ...Object.values(a.ages || {})) - Math.min(99, ...Object.values(b.ages || {})) || b.score - a.score, price_asc: (a, b) => (a.price ?? 1e12) - (b.price ?? 1e12), review: (a, b) => (b.reviewCount || 0) - (a.reviewCount || 0), new: (a, b) => b.id - a.id };

  // ---------- 스폰서(제휴) 저장 규칙 (2026-12-31) ----------
  const SP_FIELDS = ['advertiser', 'agency', 'contact_name', 'contact_email', 'product', 'stage', 'amount', 'writing', 'pay_method', 'paid', 'paid_at', 'start', 'end', 'slug', 'title', 'description', 'body', 'memo', 'checks', 'slot', 'teaser', 'items', 'tier', 'intro', 'points', 'cautions', 'hero', 'photos', 'months', 'faq'];
  // 상품은 배열 [{name, price, image, url, intro, memo}] (예전 건은 줄 글). 10개까지
  const spItemsPick = v => (Array.isArray(v) ? v.slice(0, 10).map(o => Object.fromEntries(['name', 'price', 'image', 'url', 'intro', 'memo', 'model', 'checked', 'deal_off', 'deal_until', 'deal_code', 'others'].map(k => [k, String(o && o[k] != null ? o[k] : '').slice(0, k === 'intro' ? 300 : k === 'url' || k === 'others' ? 1000 : 200)]))) : String(v ?? '').slice(0, 2000));
  const spPick = b => Object.fromEntries(SP_FIELDS.filter(k => k in b).map(k => [k, k === 'amount' ? Math.max(0, Math.round(+b[k] || 0)) : k === 'paid' ? !!b[k] : k === 'checks' ? (b[k] && typeof b[k] === 'object' ? b[k] : {}) : k === 'items' ? spItemsPick(b[k]) : String(b[k] ?? '').slice(0, k === 'body' ? 60000 : ['intro', 'points', 'cautions', 'photos', 'faq'].includes(k) ? 2000 : 500)]));
  const SP_SLUG = /^[a-z0-9][a-z0-9-]{2,59}$/, SP_DAY = /^\d{4}-\d{2}-\d{2}$/;
  /** 게시 승인 + 필요한 칸이 다 있으면 공개 칸에 복사, 아니면 공개 칸에서 지움. 주소를 바꾸면 예전 주소 공개 칸도 지움 */
  async function spMirror(db, fl, id, x, prev = {}) {
    const ok = x.stage === 'publish' && SP_SLUG.test(x.slug || '') && x.title && x.advertiser && SP_DAY.test(x.start || '') && SP_DAY.test(x.end || '') && x.end >= x.start && (['basic', 'standard'].includes(x.tier) ? !!x.slot && (Array.isArray(x.items) ? x.items.length > 0 : !!String(x.items || '').trim()) : !!(String(x.body || '').trim() || String(x.intro || '').trim()));
    const old = prev.pub_slug || x.pub_slug || '';
    if (old && (!ok || old !== x.slug)) await fl.deleteDoc(fl.doc(db, 'sponsored', old));
    if (ok) await fl.setDoc(fl.doc(db, 'sponsored', x.slug), { title: x.title, description: x.description || '', advertiser: x.advertiser, start: x.start, end: x.end, body: x.body, slot: x.slot || '', teaser: x.teaser || '', items: x.items || '', tier: x.tier || '', intro: x.intro || '', points: x.points || '', cautions: x.cautions || '', hero: x.hero || '', photos: x.photos || '', faq: x.faq || '', updated: x.updated_at.slice(0, 10) });
    const pub = ok ? x.slug : '';
    if (pub !== (x.pub_slug || '')) await fl.updateDoc(fl.doc(db, 'admin', 'main', 'sponsors', id), { pub_slug: pub });
  }

  async function audit(action, target, detail) {
    try { const { db, fl, auth } = await fb(); await fl.addDoc(fl.collection(db, 'admin', 'main', 'logs'), { action, target: String(target ?? ''), detail: typeof detail === 'string' ? detail : JSON.stringify(detail ?? ''), name: auth.currentUser?.displayName || '', email: auth.currentUser?.email || '', created_at: new Date().toISOString() }); } catch { /* 무시 */ }
  }

  window.TP_ADMIN_STATIC = {
    __fb: true,
    '/api/admin/me': async () => {
      const { user } = await fb();
      if (!(await isOwner(user))) throw new Error('로그인 필요');
      localStorage.setItem('tp_owner', '1');
      return { id: 1, email: user.email, name: user.displayName || '대표', role: 'owner', roleLabel: '대표(오너) · 구글 로그인', perms: ['dashboard', 'analytics', 'products', 'keywords', 'curations', 'collectors', 'revenue.write', 'ads', 'tasks.write', 'settings', 'logs'] }; // 정적 사이트: 업무·수익만 저장 가능, 나머지는 조회 전용 (2026-11-13 7XAA)
    },
    '/api/admin/dashboard': q => dashboard(q),
    '/api/admin/adinsight': async () => { const l = await col('adinsight'), a = l.find(d => d.id === 'latest'), s = l.find(d => d.id === 'settle'); return a || s ? { ...(a || {}), settle: s || null } : null; }, // AI가 애드핏 화면을 보고 정리한 분석 + 매일 11시 정산 수집 (owner 전용)
    // 카카오 애드핏 리포트: 구글 로그인 토큰을 Cloudflare Worker로 보내서 서버가 사장님 확인 후 애드핏 API 조회 (API 키는 서버에만)
    '/api/admin/adfit': async q => {
      const { auth } = await fb();
      if (!auth.currentUser) throw new Error('로그인 필요');
      const tok = await auth.currentUser.getIdToken();
      const base = (window.TP_SEARCH || 'https://ttorae-search.ttorae.workers.dev').replace(/\/$/, '');
      const r = await fetch(base + '/adfit/report?days=' + (Math.min(90, +q.get('days') || 30)), { headers: { Authorization: 'Bearer ' + tok } });
      return r.json();
    },
    '/api/admin/live': async () => { const l = await events(Date.now() - 864e5); return { last5min: new Set(l.filter(e => e.ts > Date.now() - 5 * 60e3).map(e => e.sid)).size, events: l.slice(0, 30).map((e, i) => ({ id: i, type: e.t, age: e.a, query: e.q, device: e.d, created_at: new Date(e.ts).toISOString(), title: byId.get(e.p)?.title, source: e.s })) }; },
    '/api/admin/products': async q => {
      const st = await productStats(Date.now() - 30 * 864e5);
      const t = (q.get('q') || '').toLowerCase();
      let l = P.filter(p => (!t || ((p.title + ' ' + (p.brand || '') + ' ' + (p.keyword || '')).toLowerCase().includes(t))) && (!q.get('source') || p.source === q.get('source')) && (!q.get('category') || p.category === q.get('category')) && (!q.get('age') || (p.ages || {})[q.get('age')]) && (!q.get('status') || q.get('status') === 'active'));
      l = l.slice().sort(SORT[q.get('sort')] || SORT.score);
      const off = +q.get('offset') || 0, lim = +q.get('limit') || 50;
      return { items: l.slice(off, off + lim).map(p => ({ ...full(p), stats: st.get(p.id) || { views: 0, clicks: 0, wishes: 0 } })), total: l.length };
    },
    '/api/admin/products/:id': async (q, id) => {
      const p = byId.get(id); if (!p) throw new Error('상품 없음');
      const l = (await events(Date.now() - 30 * 864e5)).filter(e => e.p === id);
      const daily = Object.entries(groupBy(l, e => ymd(new Date(e.ts)))).map(([d, x]) => ({ d, views: cnt(x, e => e.t === 'view'), clicks: cnt(x, e => e.t === 'click') })).sort((a, b) => a.d < b.d ? -1 : 1);
      const ph = await fetch(new URL('price.json', document.querySelector('script[src*="catalog.js"]')?.src || location.origin + '/data/catalog.js').href).then(r => r.json()).catch(() => ({})); // 가격 이력 분리(2026-11-19)
      return { ...full(p), priceHistory: ph[id] || p.priceHistory || [], daily };
    },
    '/api/admin/keywords': async () => { const kwN = {}; P.forEach(p => { if (p.keyword) kwN[p.keyword] = (kwN[p.keyword] || 0) + 1; }); const rows = (DATA.keywords?.rows || []).filter(r => r.rank <= 10).map(r => ({ ...r, products: kwN[r.keyword] || 0 })); return { date: DATA.keywords?.date, dates: [DATA.keywords?.date], rows }; },
    '/api/admin/curations': async () => (DATA.meta.curations || []).map(c => ({ ...c, active: 1 })),
    '/api/admin/collectors': async () => META.collectors || { jobs: [], runs: [], env: {} },
    '/api/admin/revenue': async q => {
      const days = +q.get('days') || 30, fromD = ymd(new Date(Date.now() - days * 864e5));
      const rows = (await col('revenue')).sort((a, b) => a.date < b.date ? 1 : -1);
      const inR = rows.filter(r => r.date >= fromD);
      const byChannel = Object.entries(groupBy(inR, r => r.channel)).map(([channel, l]) => ({ channel, clicks: l.reduce((s, r) => s + (+r.clicks || 0), 0), orders: l.reduce((s, r) => s + (+r.orders || 0), 0), gmv: l.reduce((s, r) => s + (+r.gmv || 0), 0), commission: l.reduce((s, r) => s + (+r.commission || 0), 0) }));
      const monthly = Object.entries(groupBy(rows, r => r.date.slice(0, 7) + '|' + r.channel)).map(([k, l]) => { const [m, channel] = k.split('|'); return { m, channel, commission: l.reduce((s, r) => s + (+r.commission || 0), 0), gmv: l.reduce((s, r) => s + (+r.gmv || 0), 0) }; }).sort((a, b) => a.m < b.m ? -1 : 1);
      const cl = (await events(Date.now() - days * 864e5)).filter(e => e.t === 'click');
      const outClicks = Object.entries(groupBy(cl, e => ymd(new Date(e.ts)) + '|' + (e.s || 'etc'))).map(([k, l]) => { const [d, source] = k.split('|'); return { d, source, n: l.length }; });
      return { rows: inR.map(r => ({ ...r, is_demo: 0 })), byChannel, monthly, outClicks, approval: { gmv: rows.filter(r => r.channel === 'coupang').reduce((s, r) => s + (+r.gmv || 0), 0), goal: 150000 } };
    },
    '/api/admin/ads': async q => {
      const days = +q.get('days') || 30, l = (await events(Date.now() - days * 864e5)).filter(e => (e.t === 'ad_impression' || e.t === 'ad_click') && !String(e.slot || '').startsWith('sp:')); // sp: = 스폰서 광고, 스폰서 화면에서 따로 셈
      const stats = Object.entries(groupBy(l, e => e.slot || 'etc')).map(([slot, x]) => ({ slot, impressions: cnt(x, e => e.t === 'ad_impression'), clicks: cnt(x, e => e.t === 'ad_click') }));
      const rev = (await col('revenue')).filter(r => r.channel === 'adsense').map(r => ({ date: r.date, commission: +r.commission || 0 }));
      return { ...(META.ads || {}), stats, adsenseRevenue: rev };
    },
    '/api/admin/org': async () => META.org || { roles: [], departments: [], staff: [], taskStats: [] },
    '/api/admin/tasks': () => tasksList(),
    '/api/admin/sponsor-stats': async q => { // 스폰서 광고별 노출·클릭 (slot = 'sp:' + 주소 [+ ':' + 상품 순번])
      const days = Math.min(400, +q.get('days') || 90), since = Date.now() - days * 864e5;
      // 스폰서 기록(slot 이 'sp:' 로 시작)만 읽음. 전체 기록을 읽으면 Firestore 무료 읽기 한도(하루 5만 건)를 금방 넘김 (2027-01-02)
      // 2027-01-02: 따로 읽지 않고 이 기기에 받아 둔 방문 기록에서 스폰서 것만 골라 셈 (읽기 한도 절약)
      const m = window.TPSlot.stats((await events(since)).filter(e => /^sp:/.test(e.slot || ''))); // 카드 노출·클릭, 상품 페이지 방문·구매 클릭, 유입 경로
      return { days, stats: m };
    },
    '/api/admin/sponsors': async () => (await col('sponsors')).sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))), // 스폰서(제휴) 계약·게시 관리 (owner 전용, 2026-12-31)
    '/api/admin/feedback': async () => (await col('feedback')).sort((a, b) => (a.at < b.at ? 1 : -1)),
    '/api/admin/settings': async () => META.settings || { settings: {}, system: {} },
    '/api/admin/logs': async () => { const { db, fl } = await fb(); const snap = await fl.getDocs(fl.query(fl.collection(db, 'admin', 'main', 'logs'), fl.orderBy('created_at', 'desc'), fl.limit(200))); READS.n += snap.size || 1; return snap.docs.map(d => ({ id: d.id, ...d.data() })); }, // 최근 200건만 읽음 (2027-01-02)
    // 쓰기: 업무·수익만 지원 (나머지는 서버 버전 기능)
    __write: async (method, url, body) => {
      const { db, fl, auth, authM } = await fb();
      const m = url.split('?')[0];
      if (m === '/api/admin/logout') { await authM.signOut(auth); localStorage.removeItem('tp_owner'); return { ok: true }; }
      if (m === '/api/admin/feedback' && method === 'POST') { const r = await fl.addDoc(fl.collection(db, 'admin', 'main', 'feedback'), { msg: String(body.msg || '').slice(0, 4000), by: 'owner', at: new Date().toISOString(), done: false, reply: '' }); audit('feedback_create', r.id, body.msg); return { ok: true, id: r.id }; }
      if (m === '/api/admin/tasks' && method === 'POST') { const r = await fl.addDoc(fl.collection(db, 'admin', 'main', 'tasks'), { title: body.title, body: body.body || '', department: body.department || '', priority: body.priority || 'normal', status: body.status || 'todo', due_date: body.due_date || '', start_date: body.start_date || '', assignee_id: body.assignee_id ?? null, ai_do: !!body.ai_do, ai_rec: !!body.ai_rec, ai_state: body.ai_do ? 'queued' : (body.ai_state || ''), ai_note: body.ai_note || '', related: Array.isArray(body.related) ? body.related : [], parent_id: body.parent_id || '', triaged_at: body.triaged_at || '', created_by: body.created_by || 'owner', created_at: new Date().toISOString() }); audit('task_create', r.id, body.title); return { ok: true, id: r.id }; }
      let mm = m.match(/^\/api\/admin\/tasks\/([^/]+)$/);
      if (mm && method === 'PATCH') { const upd = {}; ['title', 'body', 'department', 'status', 'priority', 'due_date', 'start_date', 'assignee_id', 'ai_do', 'ai_rec', 'ai_state', 'ai_note', 'ai_log', 'related', 'parent_id', 'triaged_at', 'created_by', 'comments'].forEach(k => { if (k in body) upd[k] = body[k] ?? ''; }); upd.updated_at = new Date().toISOString(); await fl.updateDoc(fl.doc(db, 'admin', 'main', 'tasks', mm[1]), upd); audit('task_update', mm[1], upd); return { ok: true }; }
      if (mm && method === 'DELETE') { await fl.deleteDoc(fl.doc(db, 'admin', 'main', 'tasks', mm[1])); audit('task_delete', mm[1]); return { ok: true }; }
      if (m === '/api/admin/adinsight/settle' && method === 'POST') { await fl.setDoc(fl.doc(db, 'admin', 'main', 'adinsight', 'settle'), body); return { ok: true }; }
      if (m === '/api/admin/adinsight' && method === 'POST') { await fl.setDoc(fl.doc(db, 'admin', 'main', 'adinsight', 'latest'), body); return { ok: true }; }
      if (m === '/api/admin/revenue' && method === 'POST') {
        const rows = Array.isArray(body.rows) ? body.rows : [body]; let n = 0;
        for (const x of rows) { if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date || '') || !x.channel) continue; await fl.setDoc(fl.doc(db, 'admin', 'main', 'revenue', x.date + '_' + x.channel), { date: x.date, channel: String(x.channel), clicks: +x.clicks || 0, orders: +x.orders || 0, gmv: +x.gmv || 0, commission: +x.commission || 0, imported_from: x.imported_from || 'manual' }); n++; }
        audit('revenue_upsert', n); return { ok: true, n };
      }
      mm = m.match(/^\/api\/admin\/revenue\/([^/]+)$/);
      if (mm && method === 'DELETE') { await fl.deleteDoc(fl.doc(db, 'admin', 'main', 'revenue', mm[1])); audit('revenue_delete', mm[1]); return { ok: true }; }
      // 스폰서(제휴): 계약·금액·연락처는 admin/main/sponsors (owner 전용). '게시 승인'한 글의 공개 칸(제목·본문·기간·광고주)만
      // sponsored/{slug} 에 복사 → 하루 2번 빌드가 읽어 기간 안에만 사이트에 올림 (server/scripts/fetch-sponsored.js)
      if (m === '/api/admin/sponsors' && method === 'POST') {
        const now = new Date().toISOString(), x = { stage: 'review', ...spPick(body), created_at: now, updated_at: now };
        const r = await fl.addDoc(fl.collection(db, 'admin', 'main', 'sponsors'), x);
        await spMirror(db, fl, r.id, x); audit('sponsor_create', r.id, x.advertiser); return { ok: true, id: r.id };
      }
      mm = m.match(/^\/api\/admin\/sponsors\/([^/]+)$/);
      if (mm && method === 'PATCH') {
        const ref = fl.doc(db, 'admin', 'main', 'sponsors', mm[1]), cur = (await fl.getDoc(ref)).data() || {};
        const x = { ...cur, ...spPick(body), updated_at: new Date().toISOString() };
        await fl.setDoc(ref, x); await spMirror(db, fl, mm[1], x, cur); audit('sponsor_update', mm[1], x.stage); return { ok: true };
      }
      if (mm && method === 'DELETE') {
        const ref = fl.doc(db, 'admin', 'main', 'sponsors', mm[1]), cur = (await fl.getDoc(ref)).data() || {};
        if (cur.pub_slug) await fl.deleteDoc(fl.doc(db, 'sponsored', cur.pub_slug));
        await fl.deleteDoc(ref); audit('sponsor_delete', mm[1]); return { ok: true };
      }
      throw new Error('정적 사이트에서는 지원하지 않는 기능이에요 (업무·피드백·수익만 저장 가능)');
    },
  };
})();
