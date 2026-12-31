/* 카테고리 광고 칸 (2026-12-31)
   - 카테고리 탭 맨 위, 순위 목록 위에 테두리로 묶은 칸 하나. 순위에는 광고 제품을 섞지 않음
   - 데이터: guide/slots.json (build-content.js 가 게시 기간 안의 스폰서 글 중 '광고 칸 카테고리'를 넣은 것만 만듦)
   - 화면에서도 한국 날짜로 기간을 한 번 더 확인 (빌드 사이에 종료일이 지나도 바로 숨김)
   - 운영 기준: docs/11_스폰서_콘텐츠_운영.md */
(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const won = n => (n ? Number(n).toLocaleString('ko-KR') + '원' : '');
  const live = (s, d = today()) => !!s && d >= s.start && d <= s.end;
  /** slot: { slug, cat, advertiser, title, teaser, items:[{name, price, image}], start, end }  base: 사이트 뿌리까지 경로 ('' 또는 '../') */
  function html(s, base = '') {
    if (!live(s)) return '';
    const href = base + 'guide/' + encodeURIComponent(s.slug) + '.html';
    const items = (s.items || []).slice(0, 3);
    return `<aside class="sp-slot" aria-label="광고: ${esc(s.advertiser)} 기획전" data-sp="${esc(s.slug)}">
  <div class="sp-top"><span class="sp-badge">광고</span><span class="sp-by">${esc(s.advertiser)} 제공 · 또래픽 순위와 무관</span></div>
  <a class="sp-main" href="${href}" rel="sponsored"><b class="sp-title">${esc(s.title)}</b>${s.teaser ? `<span class="sp-teaser">${esc(s.teaser)}</span>` : ''}</a>
  ${items.length ? `<ul class="sp-items">${items.map(it => `<li><a href="${href}" rel="sponsored">${it.image ? `<img src="${esc(it.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" width="160" height="160">` : '<span class="sp-noimg" aria-hidden="true">🎁</span>'}<span class="sp-name">${esc(it.name)}</span>${it.price ? `<b class="sp-price">${esc(won(it.price))}</b>` : ''}</a></li>`).join('')}</ul>` : ''}
  <a class="sp-go" href="${href}" rel="sponsored">기획전 보기 ›</a>
</aside>`;
  }
  window.TPSlot = { html, live, today };
})();
