/* 정적 빌드용 API 어댑터: 서버 없이 window.TP_DATA 로 /api/* 를 브라우저에서 처리 (GitHub Pages 배포용)
   서버 버전과 같은 응답 형태를 돌려줌. 클릭 추적은 localStorage 에만 남김. */
(() => {
  'use strict';
  window.TP_STATIC = true;
  const D = window.TP_DATA;
  // 연령별 조각 모드(2026-11-24, yStl): data/core.js(메타·키워드) + data/p_<연령>.json. D.shards 가 없으면 예전처럼 catalog.js 전체를 씀.
  const SH = D.shards || null;
  // 쿠팡 연령 순위는 '연령별 인기 검색어로 검색된 상품'이라 엉뚱한 상품이 섞임(노스페이스패딩 → 일반 점퍼).
  // 검색어 글자가 상품명·브랜드에 차례로 나오지 않으면 연령 순위만 지움(상품은 남김)
  // shortcut: 글자 비교라 '립밤 → 립테라피' 같은 동의어도 순위가 빠짐. 수집 쪽에서 검증하게 되면 제거
  const matchesKw = p => { const t = ((p.brand || '') + p.title).toLowerCase(); let i = -1; return [...p.keyword.toLowerCase().replace(/s/g, '')].every(c => (i = t.indexOf(c, i + 1)) >= 0); };
  const dropBadAges = list => { for (const p of list) if (p.source === 'coupang' && p.keyword && !matchesKw(p)) p.ages = {}; return list; };
  const ALL = SH ? [] : dropBadAges(D.products); // shaped + go(구매 링크)
  const byId = new Map(ALL.map(p => [p.id, p]));
  // 광고 차단 프로그램이 ads-partners.coupang.com 이미지를 막는 브라우저에서는 그 이미지를 쓰는 상품을 목록에서 뺀다
  // (안 빼면 'NO IMAGE' 카드가 순위에 섞여 보임). 공유 링크·찜(ids, 상세)은 그대로 찾을 수 있게 byId는 전체 유지.
  const AD_IMG = /^https?:\/\/ads-partners\.coupang\.com\//;
  let P = ALL, blockedState = null, probeP = null;
  const rebuildP = () => { P = blockedState ? ALL.filter(p => !AD_IMG.test(p.image || '')) : ALL; };
  const startProbe = () => {
    if (probeP) return;
    const sample = ALL.find(p => AD_IMG.test(p.image || ''));
    if (!sample) { if (!SH) probeP = Promise.resolve(); return; } // 조각 모드는 조각이 더 들어오면 다시 찾음
    const apply = blocked => { blockedState = blocked; rebuildP(); };
    let saved = null; try { saved = sessionStorage.getItem('tp_adimg'); } catch { /* 무시 */ }
    if (saved) { apply(saved === 'blocked'); probeP = Promise.resolve(); return; }
    const save = v => { try { sessionStorage.setItem('tp_adimg', v); } catch { /* 무시 */ } };
    // HEAD + no-cors: 응답이 오면(상태 무관) 막히지 않은 것, 바로 실패하면 차단된 것
    const probe = window.fetch(sample.image, { method: 'HEAD', mode: 'no-cors', credentials: 'omit', cache: 'no-store' })
      .then(() => { apply(false); save('ok'); }, () => { apply(true); save('blocked'); });
    probeP = Promise.race([probe, new Promise(r => setTimeout(r, 1500))]);
  };
  const imgProbe = { then: (f, r) => { startProbe(); return (probeP || Promise.resolve()).then(f, r); } };
  const BASE = (document.querySelector('script[src*="catalog.js"], script[src*="core.js"]')?.src) || location.origin + '/data/catalog.js';
  const shardP = {}; let noneDone = false;
  const mergeShard = list => { for (const p of list) if (!byId.has(p.id)) { byId.set(p.id, p); ALL.push(p); } ALL.sort((a, b) => a.o - b.o); D.products = ALL; rebuildP(); }; // o = 원래 순서(점수순) 번호, 같은 값끼리 정렬 순서가 예전과 같게
  const loadShard = k => (shardP[k] ||= (async () => {
    const url = new URL('p_' + k + '.json', BASE).href;
    let r = await origFetch(url); if (!r.ok) r = await origFetch(url, { cache: 'reload' });
    if (!r.ok) throw new Error('shard ' + k);
    mergeShard(dropBadAges(await r.json())); if (k === 'none') noneDone = true;
  })().catch(e => { delete shardP[k]; throw e; }));
  const ensure = ks => Promise.all(ks.map(loadShard));
  const ensureAll = () => (SH ? ensure(Object.keys(SH)) : Promise.resolve());
  startProbe();
  const PH_URL = new URL('price.json', BASE);
  // 가격 이력: 무료 data/price.json(최근 30회) + 긴 기록 data/price-long.json(최근 120회, 2026-12-15 구독 준비)
  //  긴 기록은 plan.open(지금은 모두 무료)이거나 구독 확인 함수 window.TP_ENTITLED('price_long') 가 true 일 때만 받음
  const PL_URL = new URL('price-long.json', BASE);
  const PLAN = (D.meta && D.meta.plan) || { open: true, features: [] };
  const entitled = f => PLAN.open || !!(window.TP_ENTITLED && window.TP_ENTITLED(f));
  const getJson = u => origFetch(u).then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  let phP; const loadPH = () => (phP ||= Promise.all([getJson(PH_URL.href), loadPL()]).then(([a, b]) => { for (const id in b) if (a[id]) a[id] = b[id].concat(a[id]); return a; }));
  // 상품 하나의 가격 기록: 작은 조각(data/h/<번호 % 64>.json). 긴 기록이 유료로 바뀌면(plan.open=false) 구독자만 따로 받아 이어 붙임. 상품에 손이 닿을 때 미리 받음
  const hP = {}; let plP;
  const loadH = id => (hP[id % 64] ||= getJson(new URL('h/' + (id % 64) + '.json', BASE).href));
  const loadPL = () => (plP ||= entitled('price_long') ? getJson(PL_URL.href) : Promise.resolve({}));
  const historyOf = id => Promise.all([loadH(id), PLAN.open ? {} : loadPL()]).then(([a, b]) => (a[id] ? (b[id] || []).concat(a[id]) : []));
  window.TP_WARM = id => { historyOf(id); };
  const statsOf = h => { const v = pricesOf(h); if (v.length < 2) return null; const lo = Math.min(...v); return { n: v.length, first: h[0].at, min: lo, minAt: (h.filter(x => x.price === lo).pop() || {}).at, max: Math.max(...v), avg: Math.round(v.reduce((s, x) => s + x, 0) / v.length), open: PLAN.open }; };
  const minRank = p => { const v = Object.values(p.ages || {}); return v.length ? Math.min(...v) : null; };
  // 그 연령에서 '유독' 높은 정도. 낮을수록 먼저. 순위 없는 연령은 순위권(30위) 밖으로 봄
  const AGES = ['10', '20', '30', '40', '50', '60'];
  const ageKey = (p, age) => 2 * p.ages[age] - AGES.filter(a => a !== age).reduce((s, a) => s + (p.ages[a] || 31), 0) / 5;
  const SAME_KW = 5; // 같은 검색어로 잡힌 상품은 하나 나올 때마다 이만큼 뒤로
  // 가격 이력: 14번(약 2주) 이상 쌓인 상품만 판단
  const pricesOf = h => (h || []).map(x => x.price).filter(Boolean);
  // 지금이 기록 중 최저면 최고가보다 몇 % 내렸는지, 아니면 0. 60% 넘게 내린 건 옵션이 바뀐 것으로 봄
  const lowDrop = (p, h) => {
    const v = pricesOf(h), mn = Math.min(...v), d = Math.round((1 - mn / Math.max(...v)) * 100);
    return v.length >= 14 && p.price === mn && v[v.length - 1] === mn && d >= 5 && d <= 60 ? d : 0;
  };
  const verdict = (p, h) => {
    const v = pricesOf(h).sort((a, b) => a - b);
    if (v.length < 14 || !p.price) return null;
    const drop = lowDrop(p, h), over = Math.round((p.price / v[v.length >> 1] - 1) * 100);
    return drop ? { level: 'low', pct: drop } : { level: over >= 5 ? 'high' : 'normal', pct: over };
  };
  // 붙여넣은 쇼핑몰 링크 → 또래픽 상품 id. 쿠팡은 옵션(vendorItemId)까지 같아야 같은 가격
  function findLink(text) {
    let u; try { u = new URL(text); } catch { return null; }
    const no = (u.pathname.match(/\/products\/(\d+)/) || [])[1], v = u.searchParams.get('vendorItemId');
    if (!no) return null;
    const hit = /(^|\.)coupang\.com$/.test(u.hostname) ? v && ALL.find(p => p.source === 'coupang' && (p.go || '').includes('pageKey=' + no + '&') && new URL(p.go).searchParams.get('vendorItemId') === v)
      : /(^|\.)naver\.com$/.test(u.hostname) ? ALL.find(p => p.source === 'naver' && (p.go || '').endsWith('/products/' + no)) : null;
    return hit ? hit.id : null;
  }
  const SORT = {
    popular: (a, b) => (b.pinned - a.pinned) || (b.score - a.score),
    score: (a, b) => b.score - a.score,
    price_asc: (a, b) => (a.price ?? 1e12) - (b.price ?? 1e12),
    price_desc: (a, b) => (b.price ?? -1) - (a.price ?? -1),
    discount: (a, b) => (b.discountRate || 0) - (a.discountRate || 0) || b.score - a.score,
    review: (a, b) => (b.reviewCount || 0) - (a.reviewCount || 0),
    rating: (a, b) => (b.rating || 0) - (a.rating || 0) || (b.reviewCount || 0) - (a.reviewCount || 0),
    new: (a, b) => b.id - a.id,
  };
  function products(q, ph) {
    if (q.get('ids')) { const blocked = blockedState === true; const items = q.get('ids').split(',').map(Number).map(i => byId.get(i)).filter(Boolean).map(p => (blocked && AD_IMG.test(p.image || '') ? { ...p, image: null } : p)); return { items, total: items.length }; }
    const age = q.get('age'), cat = q.get('category'), src = q.get('source'), brand = q.get('brand'), text = (q.get('q') || '').trim(), sort = q.get('sort') || 'popular';
    let list = P.filter(p => (!cat || cat === 'all' || p.category === cat) && (!src || src === 'all' || src.split(',').includes(p.source)) && (!brand || brand.split('|').includes(p.brand)));
    if (text) {
      // 검색 별칭(2026-11-17, Dgod): 붙여 쓴 검색어를 'A또는B' + 'C또는D' 조건으로 풀어서 찾음. 일반 검색어는 그대로.
      // 12/10 HvHE: ai안경 등 추가. 12/10 VTZk: 송년회(파티·보드게임)·크리스마스케이크 추가. 별칭 단어는 상품 제목·브랜드에서만 찾음(수집 키워드 'ai안경'에 엉뚱한 상품이 섞여 있어서).
      const ALIAS = { '누빔코트': ['누빔|누비|퀼팅|퀄팅', '코트|패딩|점퍼|자켓|재킷|아우터'], '누빔자켓': ['누빔|누비|퀼팅|퀄팅', '자켓|재킷|점퍼|패딩'], '치이카와인형': ['치이카와|먼작귀', '인형'], 'ai안경': ['ai|스마트|메타', '안경|글라스|글래스'], 'ai글래스': ['ai|스마트|메타', '안경|글라스|글래스'], 'ai글라스': ['ai|스마트|메타', '안경|글라스|글래스'], '스마트안경': ['ai|스마트|메타', '안경|글라스|글래스'], '스마트글래스': ['ai|스마트|메타', '안경|글라스|글래스'], '스마트글라스': ['ai|스마트|메타', '안경|글라스|글래스'], '송년회': ['홈파티|홈 파티|파티용품|파티 용품|파티용|가족파티|파티 목걸이|보드게임|보드 게임|와인잔|샴페인'], '크리스마스케이크': ['크리스마스|성탄', '케이크|케익|토퍼'] };
      const terms = text.toLowerCase().split(/\s+/).flatMap(t => ALIAS[t] ? ALIAS[t].map(v => [v, 1]) : [[t, 0]]);
      list = list.filter(p => terms.every(([t, a]) => t.split('|').some(v => (a ? [p.title, p.brand] : [p.title, p.brand, p.keyword, p.mall]).some(f => (f || '').toLowerCase().includes(v)))));
    }
    const min = +q.get('min') || 0, max = +q.get('max') || Infinity;
    if (min || max < Infinity) list = list.filter(p => p.price && p.price >= min && p.price <= max);
    const ageOk = age && age !== 'all';
    if (ageOk) list = list.filter(p => p.ages[age] || !Object.keys(p.ages).length).map(p => ({ ...p, ageRank: p.ages[age] || null }));
    else list = list.map(p => ({ ...p, ageRank: minRank(p) }));
    if (sort === 'popular') {
      // 쇼핑몰별 순위 교차 배치 (서버 ROW_NUMBER 로직과 동일)
      const ar = p => ageOk ? p._ak : 0;
      if (ageOk) {
        list.forEach(p => { p._ak = p.ageRank ? ageKey(p, age) : 999; });
        const seen = {};
        list.filter(p => p.ageRank && p.keyword).sort((a, b) => a._ak - b._ak || b.score - a.score).forEach(p => { const n = seen[p.keyword] || 0; seen[p.keyword] = n + 1; p._ak += n * SAME_KW; });
      }
      const groups = {};
      list.forEach(p => (groups[p.source] ||= []).push(p));
      Object.values(groups).forEach(g => g.sort((a, b) => (b.pinned - a.pinned) || ar(a) - ar(b) || b.score - a.score).forEach((p, i) => { p._sr = i; }));
      list.sort((a, b) => (ageOk ? (a.ageRank == null) - (b.ageRank == null) : 0) || (b.pinned - a.pinned) || a._sr - b._sr || ar(a) - ar(b) || b.score - a.score);
    } else if (sort === 'low') {
      list.forEach(p => { p.lowDrop = lowDrop(p, ph[p.id]); });
      list = list.filter(p => p.lowDrop).sort((a, b) => (ageOk ? (a.ageRank == null) - (b.ageRank == null) : 0) || b.lowDrop - a.lowDrop);
    } else list.sort(SORT[sort] || SORT.popular);
    const off = +q.get('offset') || 0, lim = Math.min(+q.get('limit') || 24, 60);
    return { items: list.slice(off, off + lim), total: list.length };
  }
  // 조각 모드: 연령 인기순 첫 화면은 그 연령 조각만으로 답하고(순위 있는 상품이 충분할 때), 나머지는 잠시 뒤 백그라운드로 받음
  async function productsX(q) {
    const ph = q.get('sort') === 'low' ? await loadPH() : {};
    if (!SH) return products(q, ph);
    const age = q.get('age'), ageOk = age && age !== 'all', cat = q.get('category'), src = q.get('source'), text = (q.get('q') || '').trim();
    const fast = !q.get('ids') && ageOk && SH[age] != null && (q.get('sort') || 'popular') === 'popular' && !text && !q.get('min') && !q.get('max') && !q.get('brand') && !(src && src.includes(',')) && !D.nonePinned;
    if (fast) {
      await ensure([age]); startProbe(); if (probeP) await probeP;
      const r = products(q), need = (+q.get('offset') || 0) + Math.min(+q.get('limit') || 24, 60);
      if (noneDone) return r;
      if (r.total >= need && r.items.every(p => p.ageRank)) { // 순위 없는 상품은 전체를 받아야 순서가 맞음
        setTimeout(() => ensureAll().catch(() => {}), 2500);
        const key = (cat && cat !== 'all' ? cat : '') + '|' + (src && src !== 'all' ? src : '');
        return { items: r.items, total: r.total + ((D.noneCnt || {})[key] || 0) - (blockedState ? (D.noneAd || {})[key] || 0 : 0) };
      }
    }
    await ensureAll(); startProbe(); if (probeP) await probeP;
    return products(q, ph);
  }
  function detail(id, ph = {}) {
    const p = byId.get(id);
    if (!p) return null;
    const related = P.filter(x => x.category === p.category && x.id !== p.id).sort((a, b) => ((b.brand === p.brand) - (a.brand === p.brand)) || b.score - a.score).slice(0, 8);
    const priceHistory = ph[id] || p.priceHistory || [];
    return { ...p, priceHistory, verdict: verdict(p, priceHistory), priceStats: entitled('price_stats') ? statsOf(priceHistory) : null, related };
  }
  function brands(q) {
    const cat = q.get('category'), src = q.get('source'), m = new Map();
    P.forEach(p => { if (p.brand && (!cat || cat === 'all' || p.category === cat) && (!src || p.source === src)) m.set(p.brand, (m.get(p.brand) || 0) + 1); });
    return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 300);
  }
  function keywords(q) {
    const age = q.get('age'), cat = q.get('category'), lim = +q.get('limit') || 10, agg = new Map();
    D.keywords.rows.forEach(r => { if ((!age || r.age === age) && (!cat || cat === 'all' || r.category === cat)) { const a = agg.get(r.keyword) || { keyword: r.keyword, category: r.category, rank: r.rank, w: 0 }; a.w += 21 - r.rank; a.rank = Math.min(a.rank, r.rank); agg.set(r.keyword, a); } });
    return { date: D.keywords.date, items: [...agg.values()].sort((a, b) => b.w - a.w || a.rank - b.rank).slice(0, lim) };
  }
  function suggest(q) {
    const t = (q.get('q') || '').trim().toLowerCase();
    if (!t) return [];
    const kw = [...new Set(D.keywords.rows.map(r => r.keyword).filter(k => k.toLowerCase().includes(t)))].slice(0, 4).map(v => ({ v, t: 'keyword' }));
    const br = brands(new URLSearchParams()).filter(b => b.name.toLowerCase().includes(t)).slice(0, 4).map(b => ({ v: b.name, t: 'brand', n: b.count }));
    const pr = P.filter(p => p.title.toLowerCase().includes(t)).sort((a, b) => b.score - a.score).slice(0, 5).map(p => ({ id: p.id, v: p.title, t: 'product', img: p.image, price: p.price }));
    return [...kw, ...br, ...pr];
  }
  const ok = body => Promise.resolve(new Response(JSON.stringify(body), { status: body === null ? 404 : 200, headers: { 'Content-Type': 'application/json' } }));
  const origFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (!url.startsWith('/api/')) return origFetch(input, init);
    return imgProbe.then(() => route(url));
  };
  const route = url => {
    const u = new URL(url, 'http://x'), q = u.searchParams, path = u.pathname;
    if (path === '/api/meta') return ok(D.meta);
    if (path === '/api/products') return productsX(q).then(ok);
    if (path === '/api/products/link') return ensureAll().then(() => ok({ id: findLink(q.get('u') || '') }));
    const m = path.match(/^\/api\/products\/(\d+)$/); if (m) return Promise.all([ensureAll(), historyOf(+m[1])]).then(([, h]) => ok(detail(+m[1], { [m[1]]: h })));
    const hm = path.match(/^\/api\/history\/(\d+)$/); if (hm) return historyOf(+hm[1]).then(h => { const p = byId.get(+hm[1]); return ok(p ? { priceHistory: h, verdict: verdict(p, h), priceStats: entitled('price_stats') ? statsOf(h) : null } : null); });
    if (path === '/api/brands') return ensureAll().then(() => ok(brands(q)));
    if (path === '/api/sources' && SH) { const c = q.get('category'); const k = c && c !== 'all' ? c : '', ad = blockedState ? (D.srcAd || {})[k] || {} : {}; return ok(Object.entries((D.srcCnt || {})[k] || {}).map(([code, count]) => ({ code, count: count - (ad[code] || 0) })).filter(x => x.count > 0)); }
    if (path === '/api/sources') { const cat = q.get('category'), m = {}; P.forEach(p => { if (!cat || cat === 'all' || p.category === cat) m[p.source] = (m[p.source] || 0) + 1; }); return ok(Object.entries(m).map(([code, count]) => ({ code, count }))); }
    if (path === '/api/keywords') return ok(keywords(q));
    if (path === '/api/suggest') return ensureAll().then(() => ok(suggest(q)));
    if (path === '/api/events') return ok({ ok: true });
    return ok(null);
  };
  const origBeacon = navigator.sendBeacon?.bind(navigator);
  if (origBeacon) navigator.sendBeacon = (url, data) => (String(url).startsWith('/api/') ? true : origBeacon(url, data));
})();
