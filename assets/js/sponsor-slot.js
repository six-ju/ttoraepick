/* 카테고리 광고 카드 + 상품 패널 + 소개 페이지 조각 (2026-12-31)
   - 카드: 카테고리 탭 순위 목록 위에 홈 기획전 카드와 같은 모양으로 3장까지. '광고' 배지와 노란 테두리. 순위에는 광고 상품을 섞지 않음
   - 순서: Premium(·단건) → Standard → Basic, 같은 등급끼리는 방문마다 섞음
   - Basic·Standard(direct): 카드 → 오른쪽 상품 목록 패널, 상품 → 광고주 구매 링크로 바로 (sponsored)
   - Premium: 카드 → 소개 페이지 guide/{주소}.html (소개·요약·사진 + 상품 카드)
   - 데이터: guide/slots.json (build-content.js). 화면에서도 한국 날짜로 기간을 한 번 더 확인
   - 같은 파일을 build-content.js(소개 페이지)와 어드민 미리보기도 씀
   - 운영 기준: docs/11_스폰서_콘텐츠_운영.md */
(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const won = n => (n ? Number(n).toLocaleString('ko-KR') + '원' : '');
  const live = (s, d = today()) => !!s && d >= s.start && d <= s.end;
  const img = (src, base) => (src ? (src.startsWith('/') ? base + src.slice(1) : src) : '');
  const OUT = 'sponsored nofollow noopener" target="_blank';
  const memoOf = it => it.memo || it.note || '';
  const lines = v => (Array.isArray(v) ? v : String(v ?? '').split(/\r?\n/)).map(t => String(t).trim()).filter(Boolean);
  // ---------- 가격 근거와 검색 준비 점수 (2027-01-02). 빌드와 어드민 미리보기가 같은 규칙을 씀 ----------
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const num = v => Math.max(0, Math.round(Number(String(v ?? '').replace(/[^0-9]/g, '')) || 0));
  const plus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const md = d => `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일`;
  const COMPARE_DAYS = 7; // 비교한 날부터 이 기간만 '가장 낮은 가격' 문구를 씀
  /** 비교한 판매처: '판매처 | 가격' 한 줄에 하나 */
  const others = v => lines(v).map(l => { const [name, price] = l.split('|').map(t => (t || '').trim()); return { name: (name || '').slice(0, 30), price: num(price) }; }).filter(o => o.name && o.price).slice(0, 10);
  const dealOn = (it, d) => num(it.deal_off) > 0 && num(it.deal_off) < num(it.price) && DAY.test(it.deal_until || '') && d <= it.deal_until;
  const compareOn = (it, d) => DAY.test(it.checked || '') && it.checked <= d && d <= plus(it.checked, COMPARE_DAYS) && others(it.others).length >= 2;
  /** 가격 문구. 근거가 있을 때만 { text, until }, 없으면 null (근거 없는 '최저가' 는 쓰지 않음) */
  function claim(it, d = today()) {
    const price = num(it && it.price); if (!price) return null;
    const on = dealOn(it, d), last = on ? price - num(it.deal_off) : price, out = [], until = [];
    if (on) { out.push(`또래픽 링크로 사면 ${won(num(it.deal_off))} 할인된 ${won(last)} (${md(it.deal_until)}까지${it.deal_code ? `, 쿠폰 ${it.deal_code}` : ''})`); until.push(it.deal_until); }
    if (compareOn(it, d)) { const o = others(it.others); if (last < Math.min(...o.map(x => x.price))) { out.push(`${md(it.checked)}에 확인한 판매처 ${o.length + 1}곳 중 가장 낮은 가격`); until.push(plus(it.checked, COMPARE_DAYS)); } }
    return out.length ? { text: out.join(' · '), until: until.sort()[0] } : null;
  }
  /** 질문과 답: '질문 | 답' 한 줄에 하나 */
  const faqs = (v, max = 10) => lines(v).map(l => { const i = l.indexOf('|'); return i < 1 ? null : { q: l.slice(0, i).trim(), a: l.slice(i + 1).trim() }; }).filter(x => x && x.q && x.a).slice(0, max);
  /** 검색 준비 점수 10점. 필수(need)를 다 채우고 7점 이상이면 검색에 올림, 아니면 noindex */
  function ready(x, d = today()) {
    const its = x.items || [], all = f => its.length > 0 && its.every(f);
    const list = [
      ['요약 30자 이상', String(x.description || '').trim().length >= 30],
      ['소개 150자 이상', (String(x.intro || '') + String(x.body || '')).replace(/\s+/g, ' ').trim().length >= 150, true],
      ['모든 상품의 가격', all(i => num(i.price) > 0), true],
      ['가격 확인한 날', all(i => DAY.test(i.checked || '') && i.checked <= d), true],
      ['모든 상품의 사진', all(i => !!i.image)],
      ['모델명·규격', all(i => !!String(i.model || '').trim())],
      ['고를 때 볼 점 2개', lines(x.points).length >= 2],
      ['주의할 점 1개', lines(x.cautions).length >= 1],
      ['질문과 답 2개', faqs(x.faq).length >= 2],
      ['가격 근거 (할인 또는 판매처 비교)', its.some(i => claim(i, d) || compareOn(i, d))],
    ].map(([label, ok, need]) => ({ label, ok: !!ok, need: !!need }));
    const score = list.filter(c => c.ok).length;
    return { score, list, index: score >= 7 && list.every(c => c.ok || !c.need) };
  }
  /** 검색 제목: 상품이 하나면 상품명을 넣음 */
  const headline = x => { const it = (x.items || []).length === 1 ? x.items[0].name : ''; return it && !String(x.title).includes(it) ? `${it}: ${x.title}` : x.title; };
  /** 요약을 비워 두면 입력한 사실로 만든 설명 */
  const summary = (x, d = today()) => x.description || (x.items || []).slice(0, 3).map(i => `${i.name}${num(i.price) ? ' ' + won(num(i.price)) : ''}`).join(', ') + ((x.items || []).length === 1 && claim(x.items[0], d) ? '. ' + claim(x.items[0], d).text : '');
  /** 가격 표 (확인한 날·근거가 있는 상품이 있을 때) */
  function facts(items, d) {
    if (!items.some(i => i.checked || i.model || claim(i, d))) return '';
    const cmp = items.filter(i => compareOn(i, d));
    return `<h2>가격과 규격</h2><div class="sp-tbl"><table><thead><tr><th>상품</th><th>모델·규격</th><th>가격</th><th>확인한 날</th></tr></thead><tbody>${items.map(i => `<tr><td>${esc(i.name)}</td><td>${esc(i.model || '-')}</td><td>${esc(won(num(i.price)) || '-')}</td><td>${DAY.test(i.checked || '') ? esc(i.checked) : '-'}</td></tr>`).join('')}</tbody></table></div>` +
      items.map(i => { const c = claim(i, d); return c ? `<p><b>${esc(i.name)}</b>: ${esc(c.text)}</p>` : ''; }).join('') +
      cmp.map(i => `<h3>${esc(i.name)} 판매처별 가격 (${esc(md(i.checked))} 확인, 배송비 포함)</h3><div class="sp-tbl"><table><tbody><tr><td>이 페이지의 구매 링크</td><td>${esc(won(num(i.price) - (dealOn(i, d) ? num(i.deal_off) : 0)))}</td></tr>${others(i.others).map(o => `<tr><td>${esc(o.name)}</td><td>${esc(won(o.price))}</td></tr>`).join('')}</tbody></table></div>`).join('') +
      '<p class="sp-foot">가격은 확인한 날 기준이라 지금과 다를 수 있어요. 사기 전에 판매 페이지에서 한 번 더 확인하세요.</p>';
  }
  /** 카드. s: { slug, cat, tier, direct, advertiser, title, teaser, items:[{name, price, image, url, memo}], start, end }  base: 사이트 뿌리까지 경로 */
  function html(s, base = '') {
    if (!live(s)) return '';
    const href = base + 'guide/' + encodeURIComponent(s.slug) + '.html';
    const thumbs = (s.items || []).filter(it => it.image).slice(0, 5).map(it => `<img src="${esc(img(it.image, base))}" alt="" loading="lazy" referrerpolicy="no-referrer" width="52" height="52">`).join('');
    const inner = `<span class="sp-top"><span class="sp-badge">광고</span><span class="sp-by">${esc(s.advertiser)} 제공 · 또래픽 순위와 무관</span></span><b class="sp-title">${esc(s.title)}</b>${s.teaser ? `<span class="sp-teaser">${esc(s.teaser)}</span>` : ''}${thumbs ? `<span class="sp-thumbs">${thumbs}</span>` : ''}`;
    return `<aside class="sp-slot" aria-label="광고: ${esc(s.advertiser)}" data-sp="${esc(s.slug)}">${s.direct ? `<button type="button" class="sp-card" data-sp-open="${esc(s.slug)}">${inner}</button>` : `<a class="sp-card" href="${href}" rel="sponsored">${inner}</a>`}</aside>`;
  }
  /** Basic·Standard: 카드를 누르면 열리는 상품 목록 (홈 오른쪽 패널) */
  function panel(s, base = '') {
    const rows = (s.items || []).map((it, i) => `<a class="dl-item sp-row" href="${esc(it.url || '#')}" rel="${OUT}" data-i="${i + 1}">${it.image ? `<img src="${esc(img(it.image, base))}" alt="" referrerpolicy="no-referrer" loading="lazy">` : '<span class="sp-noimg" aria-hidden="true">🎁</span>'}<div><div class="s">${esc(s.advertiser)}${memoOf(it) ? ' · ' + esc(memoOf(it)) : ''}</div><div class="t">${esc(it.name)}</div>${it.claim && it.claim_until >= today() ? `<div class="s"><b>${esc(it.claim)}</b></div>` : ''}${it.price ? `<div class="p">${esc(won(it.price))}</div>` : ''}</div><span class="sp-go" aria-hidden="true">↗</span></a>`).join('');
    return `<div class="sp-panel" data-sp="${esc(s.slug)}"><div style="padding:8px 10px 14px"><span class="sp-top"><span class="sp-badge">광고</span><span class="sp-by">${esc(s.advertiser)} 제공</span></span><b style="font-size:18px;display:block">${esc(s.title)}</b>${s.teaser ? `<div class="s" style="color:var(--ink3);font-size:13px">${esc(s.teaser)}</div>` : ''}</div>${rows}<p class="sp-foot">상품을 누르면 ${esc(s.advertiser)} 판매 페이지가 새 창으로 열려요. 광고 링크예요.${s.slug ? ` <a href="${base}guide/${encodeURIComponent(s.slug)}.html" rel="sponsored" style="text-decoration:underline">상품 정보 자세히 보기</a>` : ''}</p></div>`;
  }
  /** 상품 페이지의 정해진 칸 (모든 등급. 대표 사진·사진·추가 본문은 Premium 만): 대표 사진, 요약, 가격 표, 소개, 사진, 상품 카드, 고를 때 볼 점, 주의할 점, 질문과 답 */
  function page(x, base = '../', d = today()) {
    const out = [], items = (x.items || []).slice(0, 10), photos = lines(x.photos).slice(0, 6);
    if (x.hero) out.push(`<figure class="sp-hero"><img src="${esc(img(x.hero, base))}" alt="${esc(x.title || '')}" referrerpolicy="no-referrer"></figure>`);
    if (x.description) out.push(`<p class="sp-sum"><b>요약</b> ${esc(x.description)}</p>`);
    const fx = facts(items, d); if (fx) out.push(fx);
    if (x.intro) out.push(`<p class="sp-intro">${esc(x.intro).replace(/\n/g, '<br>')}</p>`);
    if (photos.length) out.push(`<div class="sp-photos">${photos.map(p => `<img src="${esc(img(p, base))}" alt="" loading="lazy" referrerpolicy="no-referrer">`).join('')}</div>`);
    if (items.length) out.push(`<h2>소개하는 상품</h2><div class="sp-cards">${items.map((it, i) => `<div class="sp-card2">${it.image ? `<img src="${esc(img(it.image, base))}" alt="${esc(it.name)}" loading="lazy" referrerpolicy="no-referrer">` : '<span class="sp-noimg" aria-hidden="true">🎁</span>'}<b class="sp-cname">${esc(it.name)}</b>${it.price ? `<span class="sp-cprice">${esc(won(it.price))}</span>` : ''}${memoOf(it) ? `<span class="sp-cnote">${esc(memoOf(it))}</span>` : ''}${it.intro ? `<span class="sp-cintro">${esc(it.intro)}</span>` : ''}${it.url ? `<a class="sp-buy" href="${esc(it.url)}" rel="${OUT}" data-i="${i + 1}">구매하러 가기 ›</a>` : ''}</div>`).join('')}</div>`);
    const pts = lines(x.points), cau = lines(x.cautions);
    if (pts.length) out.push(`<h2>고를 때 볼 점</h2><ul>${pts.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`);
    if (cau.length) out.push(`<h2>주의할 점</h2><ul>${cau.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`);
    const qa = faqs(x.faq);
    if (qa.length) out.push(`<h2>자주 묻는 질문</h2>${qa.map(f => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}`);
    return out.join('\n');
  }
  const PAGE_CSS = '.sp-tbl{overflow-x:auto;margin:8px 0 12px}.sp-tbl table{width:100%}.sp-foot{font-size:13px;color:var(--ink3,#6b7180)}.sp-hero{margin:0 0 14px}.sp-hero img{width:100%;max-height:420px;object-fit:cover;border-radius:16px;background:var(--soft,#f3f4f8)}.sp-sum{background:var(--soft,#f3f4f8);border-radius:12px;padding:10px 14px}.sp-intro{font-size:17px;line-height:1.7}.sp-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin:12px 0}.sp-photos img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:12px;background:var(--soft,#f3f4f8)}.sp-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:14px;margin:12px 0 20px}.sp-card2{display:flex;flex-direction:column;gap:6px;border:1px solid var(--line,#e6e8ef);border-radius:14px;padding:12px}.sp-card2 img,.sp-card2 .sp-noimg{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;background:var(--soft,#f3f4f8);display:grid;place-items:center;font-size:40px}.sp-cname{font-weight:700;line-height:1.4}.sp-cprice{font-weight:800}.sp-cnote{font-size:13px;color:var(--ink3,#6b7180)}.sp-cintro{font-size:14px;line-height:1.55}.sp-buy{margin-top:auto;display:block;text-align:center;padding:9px 10px;border-radius:10px;background:#ff8a3d;color:#fff!important;font-weight:700;text-decoration:none}';
  /** 카테고리 광고 순서: 등급(rank) 높은 것이 위, 같은 등급끼리는 부를 때마다 섞음 (방문마다 비슷하게 노출). 3개까지 */
  function order(list, rnd = Math.random) {
    const by = new Map();
    for (const s of list || []) { const r = +s.rank || 0; if (!by.has(r)) by.set(r, []); by.get(r).push(s); }
    return [...by.keys()].sort((a, b) => b - a).flatMap(r => { const g = by.get(r).slice(); for (let i = g.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [g[i], g[j]] = [g[j], g[i]]; } return g; }).slice(0, 3);
  }
  /** 한 카테고리의 광고 카드 묶음 (이미 order 로 정렬된 목록) */
  const many = (list, base = '') => { const h = (list || []).map(s => html(s, base)).join(''); return h ? `<div class="sp-slots">${h}</div>` : ''; };
  // ---------- 유입 경로와 성과 집계 (2027-01-02). 어드민 스폰서 화면과 성과 보고서가 씀 ----------
  // [이름, 종류, 주소 규칙]. 구글·네이버는 검색 결과와 AI 답변의 주소가 같아서 둘을 나눌 수 없음
  const CHANNELS = [
    ['챗GPT', 'ai', /(^|\.)(chatgpt\.com|chat\.openai\.com)$/], ['퍼플렉시티', 'ai', /(^|\.)perplexity\.ai$|^perplexity$/], ['제미나이', 'ai', /^gemini\.google\.com$/], ['클로드', 'ai', /(^|\.)claude\.ai$/], ['코파일럿', 'ai', /^copilot\.(microsoft\.com|com)$/], ['뤼튼', 'ai', /(^|\.)wrtn\.ai$/],
    ['구글 검색 (AI 답변 포함)', 'search', /^(www\.)?google\.[a-z.]+$|^com\.google\.android\.googlequicksearchbox$/], ['네이버 검색 (AI 브리핑 포함)', 'search', /^(m\.)?search\.naver\.com$/], ['다음 검색', 'search', /^(m\.)?search\.daum\.net$/], ['빙 검색', 'search', /(^|\.)bing\.com$/],
    ['네이버 블로그·카페 등', 'site', /(^|\.)naver\.com$/], ['또래픽 안에서', 'inside', /(^|\.)ttorae\.com$/],
  ];
  /** 기록의 ref ('from=값 https://...') → { name, kind }. kind: ai 챗봇형 AI, search 검색, inside 사이트 안, site 다른 사이트, direct 알 수 없음 */
  function channelOf(ref) {
    const r = String(ref || ''), from = (/^from=(\S+)/.exec(r) || [])[1] || '', host = ((/https?:\/\/([^/\s:]+)/.exec(r) || /android-app:\/\/([^/\s]+)/.exec(r) || [])[1] || '').toLowerCase();
    for (const h of [from.toLowerCase(), host]) { const c = h && CHANNELS.find(x => x[2].test(h)); if (c && !(h === from && c[1] === 'inside')) return { name: c[0], kind: c[1] }; }
    if (host) return { name: host, kind: 'site' };
    return from ? { name: '링크 표시: ' + from, kind: 'site' } : { name: '직접 입력·알 수 없음', kind: 'direct' };
  }
  /** 기록 [{t, slot, ref}] → 광고별 { impressions, clicks, card, items, visits, buys, ch: { 경로: {kind, visits, buys} } }
   *  slot: sp:주소 (카드), sp:주소:1 (상품 목록의 1번 상품), sp:주소:p1 (상품 페이지의 구매 버튼). 상품 페이지 방문은 t=pageview */
  function stats(list) {
    const m = {};
    for (const e of list || []) {
      const s = String(e.slot || ''); if (!s.startsWith('sp:')) continue;
      const [, slug, item] = s.split(':'), r = m[slug] = m[slug] || { impressions: 0, clicks: 0, card: 0, items: {}, visits: 0, buys: 0, ch: {} };
      const ch = () => { const c = channelOf(e.ref); return r.ch[c.name] = r.ch[c.name] || { kind: c.kind, visits: 0, buys: 0 }; };
      if (e.t === 'ad_impression') r.impressions++;
      else if (e.t === 'pageview') { r.visits++; ch().visits++; }
      else if (e.t === 'ad_click' && /^p\d+$/.test(item || '')) { r.buys++; ch().buys++; }
      else if (e.t === 'ad_click') { r.clicks++; if (item) r.items[item] = (r.items[item] || 0) + 1; else r.card++; }
    }
    return m;
  }
  const api = { channelOf, stats, claim, others, faqs, ready, headline, summary, num, html, many, order, panel, page, live, today, PAGE_CSS };
  if (typeof window !== 'undefined') window.TPSlot = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
