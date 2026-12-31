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
    const rows = (s.items || []).map((it, i) => `<a class="dl-item sp-row" href="${esc(it.url || '#')}" rel="${OUT}" data-i="${i + 1}">${it.image ? `<img src="${esc(img(it.image, base))}" alt="" referrerpolicy="no-referrer" loading="lazy">` : '<span class="sp-noimg" aria-hidden="true">🎁</span>'}<div><div class="s">${esc(s.advertiser)}${memoOf(it) ? ' · ' + esc(memoOf(it)) : ''}</div><div class="t">${esc(it.name)}</div>${it.price ? `<div class="p">${esc(won(it.price))}</div>` : ''}</div><span class="sp-go" aria-hidden="true">↗</span></a>`).join('');
    return `<div class="sp-panel" data-sp="${esc(s.slug)}"><div style="padding:8px 10px 14px"><span class="sp-top"><span class="sp-badge">광고</span><span class="sp-by">${esc(s.advertiser)} 제공</span></span><b style="font-size:18px;display:block">${esc(s.title)}</b>${s.teaser ? `<div class="s" style="color:var(--ink3);font-size:13px">${esc(s.teaser)}</div>` : ''}</div>${rows}<p class="sp-foot">상품을 누르면 ${esc(s.advertiser)} 판매 페이지가 새 창으로 열려요. 광고 링크예요.</p></div>`;
  }
  /** Premium 소개 페이지의 정해진 칸: 대표 사진, 요약, 소개, 사진, 상품 카드, 고를 때 볼 점, 주의할 점 (추가 본문은 이 뒤에 붙음) */
  function page(x, base = '../') {
    const out = [], items = (x.items || []).slice(0, 10), photos = lines(x.photos).slice(0, 6);
    if (x.hero) out.push(`<figure class="sp-hero"><img src="${esc(img(x.hero, base))}" alt="${esc(x.title || '')}" referrerpolicy="no-referrer"></figure>`);
    if (x.description) out.push(`<p class="sp-sum"><b>요약</b> ${esc(x.description)}</p>`);
    if (x.intro) out.push(`<p class="sp-intro">${esc(x.intro).replace(/\n/g, '<br>')}</p>`);
    if (photos.length) out.push(`<div class="sp-photos">${photos.map(p => `<img src="${esc(img(p, base))}" alt="" loading="lazy" referrerpolicy="no-referrer">`).join('')}</div>`);
    if (items.length) out.push(`<h2>소개하는 상품</h2><div class="sp-cards">${items.map(it => `<div class="sp-card2">${it.image ? `<img src="${esc(img(it.image, base))}" alt="${esc(it.name)}" loading="lazy" referrerpolicy="no-referrer">` : '<span class="sp-noimg" aria-hidden="true">🎁</span>'}<b class="sp-cname">${esc(it.name)}</b>${it.price ? `<span class="sp-cprice">${esc(won(it.price))}</span>` : ''}${memoOf(it) ? `<span class="sp-cnote">${esc(memoOf(it))}</span>` : ''}${it.intro ? `<span class="sp-cintro">${esc(it.intro)}</span>` : ''}${it.url ? `<a class="sp-buy" href="${esc(it.url)}" rel="${OUT}">구매하러 가기 ›</a>` : ''}</div>`).join('')}</div>`);
    const pts = lines(x.points), cau = lines(x.cautions);
    if (pts.length) out.push(`<h2>고를 때 볼 점</h2><ul>${pts.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`);
    if (cau.length) out.push(`<h2>주의할 점</h2><ul>${cau.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`);
    return out.join('\n');
  }
  const PAGE_CSS = '.sp-hero{margin:0 0 14px}.sp-hero img{width:100%;max-height:420px;object-fit:cover;border-radius:16px;background:var(--soft,#f3f4f8)}.sp-sum{background:var(--soft,#f3f4f8);border-radius:12px;padding:10px 14px}.sp-intro{font-size:17px;line-height:1.7}.sp-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin:12px 0}.sp-photos img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:12px;background:var(--soft,#f3f4f8)}.sp-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:14px;margin:12px 0 20px}.sp-card2{display:flex;flex-direction:column;gap:6px;border:1px solid var(--line,#e6e8ef);border-radius:14px;padding:12px}.sp-card2 img,.sp-card2 .sp-noimg{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;background:var(--soft,#f3f4f8);display:grid;place-items:center;font-size:40px}.sp-cname{font-weight:700;line-height:1.4}.sp-cprice{font-weight:800}.sp-cnote{font-size:13px;color:var(--ink3,#6b7180)}.sp-cintro{font-size:14px;line-height:1.55}.sp-buy{margin-top:auto;display:block;text-align:center;padding:9px 10px;border-radius:10px;background:#ff8a3d;color:#fff!important;font-weight:700;text-decoration:none}';
  /** 카테고리 광고 순서: 등급(rank) 높은 것이 위, 같은 등급끼리는 부를 때마다 섞음 (방문마다 비슷하게 노출). 3개까지 */
  function order(list, rnd = Math.random) {
    const by = new Map();
    for (const s of list || []) { const r = +s.rank || 0; if (!by.has(r)) by.set(r, []); by.get(r).push(s); }
    return [...by.keys()].sort((a, b) => b - a).flatMap(r => { const g = by.get(r).slice(); for (let i = g.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [g[i], g[j]] = [g[j], g[i]]; } return g; }).slice(0, 3);
  }
  /** 한 카테고리의 광고 카드 묶음 (이미 order 로 정렬된 목록) */
  const many = (list, base = '') => { const h = (list || []).map(s => html(s, base)).join(''); return h ? `<div class="sp-slots">${h}</div>` : ''; };
  const api = { html, many, order, panel, page, live, today, PAGE_CSS };
  if (typeof window !== 'undefined') window.TPSlot = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
