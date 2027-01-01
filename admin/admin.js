/* 또래픽 어드민 SPA (vanilla JS, 의존성 없음). 해시 라우팅: #/dashboard ... */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => Number(n || 0).toLocaleString('ko-KR');
  const won = n => '₩' + num(Math.round(n || 0));
  const pct = (a, b) => (b ? (a / b * 100) : 0).toFixed(1) + '%';
  const STATIC = window.TP_ADMIN_STATIC || null; // 정적 데모 빌드에서 주입
  const S = { days: 30, demo: false, me: null, meta: null }; // 2026-11-02 사장님 지시: 데모 데이터 전부 끔
  const AGE = { 10: '10대', 20: '20대', 30: '30대', 40: '40대', 50: '50대', 60: '60대+', all: '미지정' };
  const SRC = { coupang: ['쿠팡', '#E52528'], naver: ['네이버', '#03C75A'], daiso: ['다이소', '#D6001C'], musinsa: ['무신사', '#555'], oliveyoung: ['올리브영', '#84b520'] };
  const CAT = { food: '식품', health: '건강', life: '생활용품', beauty: '뷰티', fashion: '패션의류', acc: '패션잡화', digital: '디지털/가전', living: '가구/인테리어', sports: '스포츠/레저', baby: '출산/육아' };
  const PRIO = { urgent: ['긴급', 'bad'], high: ['높음', 'warn'], normal: ['보통', 'info'], low: ['낮음', ''] };
  // 그래프 색: 포인트 1색 + 회색 3단계 (2027-01-01)
  const PAL = { main: '#ff4a5c', g1: '#6b7287', g2: '#a3a9ba', g3: '#d0d4de' };
  const STATUS = { todo: '할 일', doing: '진행 중', review: '검토', done: '완료', hold: '보류' };

  // ---------- API ----------
  async function api(method, url, body) {
    if (STATIC) {
      if (method !== 'GET') {
        if (STATIC.__write) { try { return await STATIC.__write(method, url, body || {}); } catch (e) { toast(e.message); throw e; } }
        toast('정적 데모에서는 저장되지 않습니다 (서버 실행 시 동작)'); throw new Error('static');
      }
      const key = url.split('?')[0], idm = key.match(/\/(\d+)$/);
      const d = STATIC[key] ?? (idm ? STATIC[key.replace(/\/\d+$/, '/:id')] : undefined);
      if (d === undefined) throw new Error('데모 데이터 없음: ' + key);
      return typeof d === 'function' ? d(new URLSearchParams(url.split('?')[1] || ''), idm ? +idm[1] : null) : JSON.parse(JSON.stringify(d));
    }
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'ttorae-admin' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && !url.endsWith('/login')) { showLogin(); throw new Error('로그인 필요'); }
    if (!r.ok) throw new Error(j.error || r.status);
    return j;
  }
  const GET = u => api('GET', u), POST = (u, b) => api('POST', u, b), PATCH = (u, b) => api('PATCH', u, b), PUT = (u, b) => api('PUT', u, b), DEL = u => api('DELETE', u);
  const rq = () => `days=${S.days}${S.demo ? '' : '&demo=0'}`;
  const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); };
  const can = p => S.me && (S.me.perms.includes('*') || S.me.perms.includes(p) || S.me.perms.includes(p + '.write'));
  const canW = p => S.me && (S.me.perms.includes('*') || S.me.perms.includes(p + '.write'));

  // ---------- 차트 ----------
  const chart = {
    line(el, labels, series, { h = 240, area = false, fmt = num } = {}) {
      const W = 800, H = h, pl = 44, pr = 12, pt = 12, pb = 26;
      const all = series.flatMap(s => s.values), mx = Math.max(1, ...all) * 1.1;
      const x = i => pl + (labels.length < 2 ? 0 : i / (labels.length - 1) * (W - pl - pr)), y = v => pt + (1 - v / mx) * (H - pt - pb);
      const grid = [0, .25, .5, .75, 1].map(f => `<line class="ax" x1="${pl}" x2="${W - pr}" y1="${y(mx * f)}" y2="${y(mx * f)}" stroke-dasharray="${f ? '3 4' : ''}"/><text x="${pl - 8}" y="${y(mx * f) + 4}" text-anchor="end">${fmt(Math.round(mx * f))}</text>`).join('');
      const step = Math.ceil(labels.length / 8);
      const xl = labels.map((l, i) => i % step === 0 || i === labels.length - 1 ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(String(l).slice(5))}</text>` : '').join('');
      const paths = series.map((s, si) => {
        const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
        const gid = 'g' + Math.random().toString(36).slice(2, 7);
        return `${area ? `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".22"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs><path d="${d} L${x(s.values.length - 1)} ${y(0)} L${x(0)} ${y(0)}Z" fill="url(#${gid})"/>` : ''}
          <path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      }).join('');
      el.innerHTML = `<div class="chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${h}px">${grid}${xl}${paths}<line class="hov" x1="0" x2="0" y1="${pt}" y2="${H - pb}" stroke="var(--ink3)" stroke-dasharray="3 3" opacity="0"/></svg><div class="tip"></div></div>
        <div class="legend">${series.map(s => `<span><i class="dot" style="background:${s.color}"></i>${esc(s.name)} <b>${fmt(s.values.reduce((a, b) => a + b, 0))}</b></span>`).join('')}</div>`;
      const svg = $('svg', el), tip = $('.tip', el), hov = $('.hov', el);
      svg.addEventListener('mousemove', e => {
        const r = svg.getBoundingClientRect(), rx = (e.clientX - r.left) / r.width * W;
        const i = Math.max(0, Math.min(labels.length - 1, Math.round((rx - pl) / (W - pl - pr) * (labels.length - 1))));
        hov.setAttribute('x1', x(i)); hov.setAttribute('x2', x(i)); hov.setAttribute('opacity', 1);
        tip.innerHTML = `<b>${esc(labels[i])}</b><br>${series.map(s => `<span style="color:${s.color}">●</span> ${esc(s.name)} ${fmt(s.values[i])}`).join('<br>')}`;
        tip.style.left = (x(i) / W * r.width) + 'px'; tip.style.top = '30px'; tip.style.opacity = 1;
      });
      svg.addEventListener('mouseleave', () => { tip.style.opacity = 0; hov.setAttribute('opacity', 0); });
    },
    bars(el, labels, series, { h = 220, stacked = true, fmt = num } = {}) {
      const W = 800, H = h, pl = 50, pr = 8, pt = 10, pb = 26;
      const tot = labels.map((_, i) => stacked ? series.reduce((s, x) => s + (x.values[i] || 0), 0) : Math.max(...series.map(x => x.values[i] || 0)));
      const mx = Math.max(1, ...tot) * 1.1, bw = (W - pl - pr) / labels.length;
      const y = v => (v / mx) * (H - pt - pb);
      let bars = '';
      labels.forEach((l, i) => {
        let acc = 0;
        series.forEach(s => { const v = s.values[i] || 0, hh = y(v); bars += `<rect x="${pl + i * bw + bw * .18}" y="${H - pb - acc - hh}" width="${bw * .64}" height="${Math.max(0, hh)}" rx="2" fill="${s.color}"><title>${esc(l)} ${esc(s.name)} ${fmt(v)}</title></rect>`; acc += hh; });
      });
      const grid = [0, .5, 1].map(f => `<line class="ax" x1="${pl}" x2="${W - pr}" y1="${H - pb - y(mx * f)}" y2="${H - pb - y(mx * f)}" stroke-dasharray="3 4"/><text x="${pl - 8}" y="${H - pb - y(mx * f) + 4}" text-anchor="end">${fmt(Math.round(mx * f))}</text>`).join('');
      const step = Math.ceil(labels.length / 10);
      const xl = labels.map((l, i) => i % step === 0 ? `<text x="${pl + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle">${esc(String(l).length > 7 ? String(l).slice(5) : l)}</text>` : '').join('');
      el.innerHTML = `<div class="chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${h}px">${grid}<g>${bars}</g>${xl}</svg></div>
        <div class="legend">${series.map(s => `<span><i class="dot" style="background:${s.color}"></i>${esc(s.name)} <b>${fmt(s.values.reduce((a, b) => a + b, 0))}</b></span>`).join('')}</div>`;
    },
    // 비율은 도넛 대신 가로 막대로: 길이로 비교가 바로 됨. 가장 큰 항목만 포인트색 (2027-01-01)
    donut(el, items, { fmt = num } = {}) {
      const tot = items.reduce((s, x) => s + x.value, 0) || 1, list = items.slice().sort((a, b) => b.value - a.value), mx = Math.max(1, ...list.map(i => i.value));
      el.innerHTML = list.map((it, i) => `<div class="dist-row"><span>${esc(it.label)}</span><div class="prog" style="height:8px"><i style="width:${it.value / mx * 100}%;background:${i ? PAL.g2 : PAL.main}"></i></div><span class="n">${fmt(it.value)}</span><span class="pc">${pct(it.value, tot)}</span></div>`).join('') || '<div class="empty">데이터 없음</div>';
    },
    hbars(el, items, { fmt = num } = {}) {
      const mx = Math.max(1, ...items.map(i => i.value));
      el.innerHTML = items.map(i => `<div class="hbar"><span>${esc(i.label)}</span><div class="tr"><div class="fl" style="width:${i.value / mx * 100}%;${i.color ? 'background:' + i.color : ''}"></div></div><span class="n">${fmt(i.value)}</span></div>`).join('') || '<div class="empty">데이터 없음</div>';
    },
    heat(el, rows) {
      const m = Array.from({ length: 7 }, () => Array(24).fill(0)); rows.forEach(r => { m[r.dow][r.h] = r.n; });
      const mx = Math.max(1, ...m.flat()), D = ['일', '월', '화', '수', '목', '금', '토'];
      el.innerHTML = `<div class="heat"><span></span>${Array.from({ length: 24 }, (_, h) => `<span style="text-align:center">${h % 3 ? '' : h}</span>`).join('')}${m.map((r, d) => `<span>${D[d]}</span>${r.map((v, h) => `<i style="opacity:${(.06 + v / mx * .94).toFixed(2)}" title="${D[d]} ${h}시: ${v}"></i>`).join('')}`).join('')}</div>`;
    },
    spark(values, color = PAL.main) {
      if (!values.length) return '';
      const mx = Math.max(1, ...values), W = 90, H = 34;
      const d = values.map((v, i) => `${i ? 'L' : 'M'}${(i / Math.max(1, values.length - 1) * W).toFixed(1)} ${(H - 2 - v / mx * (H - 4)).toFixed(1)}`).join(' ');
      return `<svg class="spk" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`;
    },
    // 생키(흐름) 다이어그램: 단계마다 어디로 가고 어디서 빠지는지 굵기로 보여줌 (2026-12-15, 퍼널 막대 대체)
    // nodes: [{ id, label, col, color }], links: [{ from, to, value, color? }]. 노드 크기 = 들어오는 값과 나가는 값 중 큰 쪽
    sankey(el, nodes, links, { h = 260, fmt = num } = {}) {
      const W = el.clientWidth || 700, NW = 12, GAP = 14, LW = Math.min(110, W * .2);
      const val = n => Math.max(links.filter(l => l.to === n.id).reduce((s, l) => s + l.value, 0), links.filter(l => l.from === n.id).reduce((s, l) => s + l.value, 0));
      const cols = [...new Set(nodes.map(n => n.col))].sort((a, b) => a - b);
      const tot = c => nodes.filter(n => n.col === c).reduce((s, n) => s + val(n), 0);
      const k = Math.min(...cols.map(c => (h - (GAP + 30) * (nodes.filter(n => n.col === c).length - 1)) / Math.max(1, tot(c))));
      const cx = c => cols.length < 2 ? 0 : cols.indexOf(c) / (cols.length - 1) * (W - NW - LW);
      const P = {};
      cols.forEach(c => { let y = 0; nodes.filter(n => n.col === c).forEach(n => { P[n.id] = { x: cx(c), y, h: Math.max(2, val(n) * k), o: 0, i: 0, n }; y += Math.max(P[n.id].h, 30) + GAP; }); }); // 작은 노드도 이름 두 줄이 겹치지 않게 최소 30px 자리
      const band = links.filter(l => l.value > 0).map(l => {
        const a = P[l.from], b = P[l.to], t = Math.max(1, l.value * k), y0 = a.y + a.o + t / 2, y1 = b.y + b.i + t / 2, x0 = a.x + NW, x1 = b.x, m = (x0 + x1) / 2;
        a.o += t; b.i += t;
        return `<path d="M${x0} ${y0}C${m} ${y0} ${m} ${y1} ${x1} ${y1}" fill="none" stroke="${l.color || a.n.color}" stroke-opacity=".28" stroke-width="${t}"><title>${esc(a.n.label)} → ${esc(b.n.label)}: ${fmt(l.value)}</title></path>`;
      }).join('');
      const box = Object.values(P).map(p => { const tx = p.x + NW + 8;
        return `<rect x="${p.x}" y="${p.y}" width="${NW}" height="${p.h}" rx="3" fill="${p.n.color}"/><text x="${tx}" y="${p.y + p.h / 2 - 2}" style="font-size:13px;font-weight:700;fill:var(--ink)">${esc(p.n.label)}</text><text x="${tx}" y="${p.y + p.h / 2 + 13}" style="font-size:12px;fill:var(--ink3)">${fmt(val(p.n))}</text>`; }).join('');
      const H = Math.max(h, ...Object.values(P).map(p => p.y + Math.max(p.h, 30)));
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H + 4}" style="width:100%;height:${H + 4}px;overflow:visible">${band}${box}</svg>`;
    },
    // 2×2 매트릭스: x = 노출(조회 수), y = 전환(이동률). 기준선은 x 중앙값, y 전체 평균 → 네 칸에 이름을 붙여 할 일을 바로 보이게 (2026-12-15)
    matrix(el, items, { h = 300, xName = '조회 수', yName = '이동률', q = ['숨은 보석: 노출 늘리기', '효자: 지금처럼', '정리 후보', '구경만: 가격·상품 점검'] } = {}) {
      const it = items.filter(i => i.x > 0);
      if (!it.length) { el.innerHTML = '<div class="empty">데이터 없음</div>'; return; }
      const W = el.clientWidth || 600, H = h, p = 30, xs = it.map(i => i.x).sort((a, b) => a - b), xm = xs[xs.length >> 1];
      const ym = it.reduce((s, i) => s + i.y * i.x, 0) / Math.max(1, it.reduce((s, i) => s + i.x, 0));
      const lx = v => Math.log10(v + 1), mxX = lx(Math.max(...xs)) || 1, mxY = Math.max(ym * 2, ...it.map(i => i.y)) || 1;
      const X = v => p + 12 + lx(v) / mxX * (W - p * 2 - 84), Y = v => H - p - 10 - v / (mxY * 1.12) * (H - p * 2 - 20); // 오른쪽에 이름 자리 남김
      const qx = X(xm), qy = Y(ym), lab = (t, x, y, a) => `<text x="${x}" y="${y}" text-anchor="${a}" style="font-size:12px;font-weight:700;fill:var(--ink3);opacity:.75">${esc(t)}</text>`;
      const dots = it.map(i => { const x = X(i.x), y = Y(i.y), good = i.x >= xm, hi = i.y >= ym, c = hi && good ? PAL.main : hi ? PAL.g1 : good ? PAL.g2 : PAL.g3;
        return `<g><circle cx="${x}" cy="${y}" r="7" fill="${c}" fill-opacity=".85"><title>${esc(i.label)}: ${xName} ${num(i.x)} · ${yName} ${(i.y * 100).toFixed(1)}%</title></circle><text x="${x + 10}" y="${y + 4}" style="font-size:12px;fill:var(--ink)">${esc(i.label)}</text></g>`; }).join('');
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px;overflow:visible">
        <rect x="${p}" y="${p}" width="${W - p * 2}" height="${H - p * 2}" fill="none" stroke="var(--line)"/>
        <line x1="${qx}" x2="${qx}" y1="${p}" y2="${H - p}" stroke="var(--line)" stroke-dasharray="4 4"/><line x1="${p}" x2="${W - p}" y1="${qy}" y2="${qy}" stroke="var(--line)" stroke-dasharray="4 4"/>
        ${lab(q[0], p, p - 8, 'start')}${lab(q[1], W - p, p - 8, 'end')}${lab(q[2], p, H - p + 18, 'start')}${lab(q[3], W - p, H - p + 18, 'end')}
        ${dots}
        </svg><p class="muted" style="font-size:12px;margin:8px 0 0">→ ${esc(xName)}(로그 눈금, 세로 점선 = 중앙값 ${num(xm)}) · ↑ ${esc(yName)}(가로 점선 = 평균 ${(ym * 100).toFixed(1)}%) · 점에 마우스를 올리면 수치</p>`;
    },
  };
  const fillDays = (rows, key = 'd') => { const out = []; const map = new Map(rows.map(r => [r[key], r])); for (let i = S.days - 1; i >= 0; i--) { const d = new Date(Date.now() + 9 * 3600e3 - i * 864e5).toISOString().slice(0, 10); out.push(map.get(d) || { [key]: d }); } return out; };

  // ---------- 라우팅 (2027-01-02 새 틀: 위 메뉴 6개 + 화면마다 탭) ----------
  const PAGES = [
    { id: 'dashboard', t: '홈', perm: 'dashboard' },
    { id: 'analytics', t: '분석', perm: 'analytics' },
    { id: 'products', t: '상품', perm: 'products' },
    { id: 'curations', t: '상품', perm: 'curations' },
    { id: 'keywords', t: '상품', perm: 'keywords' },
    { id: 'sponsors', t: '스폰서', perm: 'revenue' },
    { id: 'spslots', t: '스폰서', perm: 'revenue' },
    { id: 'sprate', t: '스폰서', perm: 'revenue' },
    { id: 'sponsor', t: '스폰서', perm: 'revenue' },
    { id: 'revenue', t: '수익', perm: 'revenue' },
    { id: 'ads', t: '수익', perm: 'ads' },
    { id: 'adinsight', t: '수익', perm: 'ads' },
    { id: 'collectors', t: '운영', perm: 'collectors' },
    { id: 'tasks', t: '운영', perm: 'tasks' },
    { id: 'logs', t: '운영', perm: 'logs' },
    { id: 'org', t: '설정', perm: 'dashboard' },
    { id: 'settings', t: '설정', perm: 'settings' },
  ];
  // [메뉴 이름, [[화면, 탭 이름], ...]]. 설정은 오른쪽 위 내 메뉴에서 들어감
  const MENU = [
    ['홈', [['dashboard', '오늘']]],
    ['분석', [['analytics', '검색·유입']]],
    ['상품', [['products', '상품 목록'], ['curations', '기획전'], ['keywords', '연령별 키워드']]],
    ['스폰서', [['sponsors', '진행 현황'], ['spslots', '구좌 현황'], ['sprate', '가격표']]],
    ['수익', [['revenue', '제휴 수익'], ['ads', '광고 자리'], ['adinsight', '애드핏 정산']]],
    ['운영', [['collectors', '데이터 수집'], ['tasks', '업무 보드'], ['logs', '감사 로그']]],
    ['설정', [['org', '계정'], ['settings', '사이트']], 'acct'],
  ];
  const SUB = {
    dashboard: '', analytics: '어디서 들어와서 뭘 보고 나갔는지', products: '노출·숨김, 직접 등록, 수집 결과 가져오기', curations: '연령별로 묶어 홈에 보여주는 상품 모음', keywords: '네이버 데이터랩 연령별 인기 검색어',
    sponsors: '광고 문의부터 입금, 게시, 끝날 때까지', spslots: '카테고리마다 칸 수를 정해 두고 파는 자리', sprate: '광고주에게 보여줄 가격과 규칙', sponsor: '',
    revenue: '쿠팡 파트너스 같은 제휴 수익', ads: '사이트 안 광고 자리', adinsight: '애드핏 정산과 광고 성과', collectors: '하루 2번 자동 업데이트 (오전 6시 40분, 오후 5시 40분)', tasks: '할 일과 진행 상황', logs: '누가 언제 뭘 바꿨는지', org: '어드민에 들어올 수 있는 사람', settings: '사이트 이름, 연락처, 점검 모드',
  };
  const DAYS_PAGES = ['dashboard', 'analytics'];
  const menuOf = id => MENU.find(m => m[1].some(t => t[0] === (id === 'sponsor' ? 'sponsors' : id))) || MENU[0];
  const ORDER = MENU.flatMap(m => m[1].map(t => t[0]));
  const NAV_BADGE = {}; // 메뉴 옆 숫자 (스폰서: 입금 대기·문의)
  const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** 밑줄을 고른 칸 아래로 미끄러뜨림. 같은 묶음 안에서만 움직이고, 처음엔 그 자리에 바로 */
  const slidePos = {};
  function slide(box, key, anim) {
    const on = box && box.querySelector('[aria-current=page], .on'), bar = box && box.querySelector('.bar');
    if (!bar) return;
    if (!on) { bar.style.width = '0'; return; }
    const to = [on.offsetLeft, on.offsetWidth, on.offsetTop + on.offsetHeight - 3], from = slidePos[key];
    bar.style.transition = 'none'; bar.style.top = to[2] + 'px';
    if (anim && from && motion()) { bar.style.transform = `translateX(${from[0]}px)`; bar.style.width = from[1] + 'px'; bar.getBoundingClientRect(); bar.style.transition = ''; }
    const put = () => { bar.style.transform = `translateX(${to[0]}px)`; bar.style.width = to[1] + 'px'; };
    anim && motion() ? requestAnimationFrame(put) : put();
    slidePos[key] = to;
  }
  function renderNav(cur) {
    $('#nav').innerHTML = MENU.filter(m => !m[2] && m[1].some(t => can((PAGES.find(p => p.id === t[0]) || {}).perm))).map(([name, tabs]) => {
      const first = tabs.find(t => can((PAGES.find(p => p.id === t[0]) || {}).perm));
      return `<a href="#/${first[0]}" ${cur === name ? 'aria-current="page"' : ''}>${name}${NAV_BADGE[name] ? `<span class="cnt">${NAV_BADGE[name]}</span>` : ''}</a>`;
    }).join('') + '<span class="bar"></span>';
  }
  /** 제목 띠. 화면이 나중에 setHero 로 단추·제목을 바꿀 수 있음 */
  function renderHero(pg, menu) {
    const tabs = menu[1].filter(t => can((PAGES.find(p => p.id === t[0]) || {}).perm)), curTab = pg.id === 'sponsor' ? '' : pg.id;
    const days = DAYS_PAGES.includes(pg.id) ? `<div class="seg dk" id="rangeSeg" role="group" aria-label="기간">${[7, 30, 90].map(n => `<button type="button" data-days="${n}" class="${S.days === n ? 'on' : ''}">${n}일</button>`).join('')}</div>` : '';
    $('#hero').className = 'hero' + (pg.id === 'dashboard' ? ' big' : '');
    $('#hero').innerHTML = `<div class="in"><div class="hrow"><div class="t"><h1 id="pageTitle">${esc(pg.id === 'dashboard' ? hello() : menu[0])}</h1><p id="heroSub">${esc(pg.id === 'dashboard' ? kdayLong() : SUB[pg.id] || '')}</p></div><div class="acts" id="heroActs">${days}</div></div><div id="heroExtra"></div><div id="heroKpis"></div>
      ${tabs.length > 1 && pg.id !== 'sponsor' ? `<nav class="tabs" id="tabs" aria-label="${esc(menu[0])} 탭">${tabs.map(([id, t]) => `<a href="#/${id}" class="${id === curTab ? 'on' : ''}" ${id === curTab ? 'aria-current="page"' : ''}>${esc(t)}</a>`).join('')}<span class="bar"></span></nav>` : ''}</div>`;
  }
  const setHero = ({ title, sub, acts, extra, tabs } = {}) => {
    if (title != null) $('#pageTitle').textContent = title;
    if (sub != null) $('#heroSub').textContent = sub;
    if (acts != null) $('#heroActs').innerHTML = acts;
    if (extra != null) $('#heroExtra').innerHTML = extra;
    if (tabs != null) { const old = $('#tabs'); old && old.remove(); $('#hero .in').insertAdjacentHTML('beforeend', tabs); }
  };
  const hello = () => S.me && S.me.name ? `${S.me.name}님, 오늘 현황이에요` : '오늘 현황';
  const kdayLong = () => { const t = new Date(Date.now() + 9 * 3600e3); return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일 ${'일월화수목금토'[t.getUTCDay()]}요일`; };
  /** 화면 맨 위 숫자 칸(.kpis)은 짙은 띠로 올림. 첫 카드 안에 있으면 그 카드 제목 설명을 띠 설명으로 */
  function liftKpis(v) {
    const first = v.firstElementChild; if (!first) return;
    const k = first.matches('.kpis') ? first : first.matches('.card') && first.querySelector(':scope > .kpis');
    if (!k) return;
    if (k !== first) { const sub = first.querySelector(':scope > h3 .sub'); if (sub && !$('#heroSub').textContent) $('#heroSub').textContent = sub.textContent; if ([...first.children].every(c => c === k || c.matches('h3'))) first.remove(); }
    $('#heroKpis').innerHTML = ''; $('#heroKpis').appendChild(k);
  }
  let liveTimer = null, prevPage = null;
  const RO_NOTE = { products: '상품 등록·수정·삭제·가져오기', curations: '기획전 추가·수정·삭제 (엔진 config/curations.json 으로 대신 관리해요)', collectors: '수집기 실행·켜기/끄기 (엔진이 하루 2번 자동 실행해요)', ads: '광고 자리 저장', settings: '사이트 설정 저장·비밀번호 변경·데모 데이터 삭제', org: '직원 추가·권한 변경' };
  async function route() {
    clearInterval(liveTimer);
    const m = location.hash.match(/^#\/(\w+)(?:\/([\w-]+))?/) || [];
    const pg = PAGES.find(p => p.id === (m[1] || 'dashboard') && can(p.perm)) || PAGES[0], menu = menuOf(pg.id);
    const sameMenu = prevPage && menuOf(prevPage) === menu;
    renderNav(menu[0]); slide($('#nav'), 'nav', !!prevPage);
    renderHero(pg, menu); slide($('#tabs'), 'tabs:' + menu[0], sameMenu);
    $('#avMenu').hidden = true; $('#avBtn').setAttribute('aria-expanded', 'false');
    const st = $('#stage'), d = ORDER.indexOf(pg.id === 'sponsor' ? 'sponsors' : pg.id) - ORDER.indexOf(prevPage === 'sponsor' ? 'sponsors' : prevPage);
    st.classList.remove('in-r', 'in-l', 'in-f'); void st.offsetWidth;
    if (motion()) st.classList.add(!prevPage || pg.id === 'sponsor' || prevPage === 'sponsor' || !d ? 'in-f' : d > 0 ? 'in-r' : 'in-l');
    prevPage = pg.id;
    const v = $('#view');
    v.innerHTML = '<div class="grid g4"><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div></div><div class="skel" style="height:300px"></div>';
    try { await VIEWS[pg.id](v, m[2] || ''); liftKpis(v); if (pg.id === 'dashboard') sponsorCard(v); } catch (e) { if (e.message !== 'static') v.innerHTML = `<div class="card empty">${/quota|exhausted/i.test(e.message) ? '오늘 Firebase 무료 읽기 한도(하루 5만 건)를 다 썼고, 이 기기에 받아 둔 기록도 없어요. 한국 시간 오후 5시쯤 다시 채워져요.' : esc(e.message)}</div>`; }
    if (STATIC && STATIC.__stale) v.insertAdjacentHTML('afterbegin', `<div class="card note-ro">${esc(STATIC.__stale)}</div>`);
    if (STATIC && STATIC.__fb && RO_NOTE[pg.id]) v.insertAdjacentHTML('afterbegin', `<div class="card note-ro"><b>조회만 가능해요</b> · 정적 사이트에서는 ${RO_NOTE[pg.id]} 기능이 막혀 있어요. 필요하면 업무 보드에 적어 주세요.</div>`);
    if (pg.id !== 'sponsor') scrollTo({ top: 0 });
  }
  addEventListener('hashchange', route);
  addEventListener('resize', () => { slide($('#nav'), 'nav', false); slide($('#tabs'), 'tabs', false); });

  // ---------- 화면들 ----------
  const delta = (c, p) => { if (!p) return c ? '<span class="d up">▲ 신규</span>' : '<span class="d flat">-</span>'; const r = (c - p) / p * 100; return `<span class="d ${r > 0.5 ? 'up' : r < -0.5 ? 'down' : 'flat'}">${r > 0 ? '▲' : r < 0 ? '▼' : ''} ${Math.abs(r).toFixed(1)}% <span class="muted" style="font-weight:500">이전 ${S.days}일 대비</span></span>`; };
  const VIEWS = {};
  // 카카오 애드핏 실적 카드 (대시보드·광고 화면 공용). 데이터는 어제까지(애드핏은 당일 데이터 미제공), 30분 캐시
  async function renderAdfit(el, days = 30) {
    if (!el) return;
    let d;
    try { d = await GET('/api/admin/adfit?days=' + days); } catch (e) { d = { error: 'fail', message: e.message }; }
    if (!el.isConnected) return;
    if (d.error) {
      el.innerHTML = `<h3>카카오 애드핏</h3><p class="muted" style="margin:0">${d.error === 'no_key' ? '애드핏 리포트 API 키가 아직 없어요. 애드핏 고객센터(카카오톡 채널)에 <b>리포트 API 권한</b>을 요청하면 <b>관리 &gt; API 키 관리</b> 메뉴가 생기고, 키를 발급해 주시면 여기에 바로 수익·노출·클릭이 나와요.' : d.error === 'forbidden' ? '사장님 계정 확인에 실패했어요. 다시 로그인해 주세요.' : '애드핏 데이터를 가져오지 못했어요: ' + esc(d.message || d.error)}</p>`;
      return;
    }
    const rows = d.rows || [], sum = k => rows.reduce((s, r) => s + (+r[k] || 0), 0);
    const byDay = {}; rows.forEach(r => { const x = byDay[r.d] ||= { profit: 0, imp: 0, clicks: 0 }; x.profit += +r.profit || 0; x.imp += +r.vimp || +r.imp || 0; x.clicks += +r.clicks || 0; });
    const dates = Object.keys(byDay).sort(), last = dates[dates.length - 1], y = byDay[last] || { profit: 0, imp: 0, clicks: 0 };
    const last7 = dates.slice(-7).reduce((s, k) => s + byDay[k].profit, 0);
    const byUnit = {}; rows.forEach(r => { const u = byUnit[r.unit] ||= { name: r.unitName, media: r.media, profit: 0, imp: 0, clicks: 0, req: 0 }; u.profit += +r.profit || 0; u.imp += +r.vimp || +r.imp || 0; u.clicks += +r.clicks || 0; u.req += +r.req || 0; });
    const imp = sum('vimp') || sum('imp'), clk = sum('clicks');
    el.innerHTML = `<h3>카카오 애드핏 <span class="sub">${esc(d.from)} ~ ${esc(d.to)} · ${d.cached ? '30분 캐시' : '방금 조회'}</span></h3>
      <div class="grid g4 kpis" style="margin-bottom:12px">
        <div class="card kpi"><div class="lb">어제 적립금 (${esc(last || '-')})</div><div class="v">${won(y.profit)}</div><span class="muted">노출 ${num(y.imp)} · 클릭 ${num(y.clicks)}</span></div>
        <div class="card kpi"><div class="lb">최근 7일 적립금</div><div class="v">${won(last7)}</div></div>
        <div class="card kpi"><div class="lb">${days}일 적립금</div><div class="v">${won(sum('profit'))}</div>${dates.length > 1 ? chart.spark(dates.map(k => byDay[k].profit), '#ff4a5c') : ''}</div>
        <div class="card kpi"><div class="lb">${days}일 노출 / 클릭</div><div class="v">${num(imp)} / ${num(clk)}</div><span class="muted">CTR ${imp ? (clk / imp * 100).toFixed(2) : '0.00'}%</span></div>
      </div>
      <div class="tbl-wrap"><table><thead><tr><th>광고단위</th><th>매체</th><th class="num">요청</th><th class="num">노출</th><th class="num">클릭</th><th class="num">적립금</th></tr></thead><tbody>
      ${Object.entries(byUnit).sort((a, b) => b[1].profit - a[1].profit || b[1].imp - a[1].imp).map(([id, u]) => `<tr><td><b>${esc(u.name || id)}</b><br><code>${esc(id)}</code></td><td>${esc(u.media || '')}</td><td class="num">${num(u.req)}</td><td class="num">${num(u.imp)}</td><td class="num">${num(u.clicks)}</td><td class="num"><b>${won(u.profit)}</b></td></tr>`).join('') || '<tr><td colspan="6" class="empty">아직 실적이 없어요 (매체 심사 중이거나 노출 전)</td></tr>'}
      </tbody></table></div>`;
  }

  // 광고 분석: AI가 애드핏 화면(보고서)을 직접 보고 정리해 Firestore admin/main/adinsight/latest 에 저장한 내용을 보여줌
  // 애드핏 정산 일정 (운영정책 6.2·6.3): 매월 1일~말일 예상 적립금 → 익월 20일 확정, 확정 5만원 이상이면 매월 21일~말일 지급 요청, 다음 달 20일 입금
  function settleHtml(s) {
    if (!s) return '<div class="card" style="margin-bottom:16px"><h3>애드핏 정산</h3><p class="muted" style="margin:0">아직 수집 전이에요. 매일 오전 11시에 애드핏에서 가져와요.</p></div>';
    const MIN = 50000, p = s.pay || {}, k = new Date(Date.now() + 9 * 3600e3), Y = k.getUTCFullYear(), M = k.getUTCMonth(), D = k.getUTCDate();
    const ymd = (y, m, d) => { const t = new Date(Date.UTC(y, m, d)); return `${t.getUTCFullYear()}.${t.getUTCMonth() + 1}.${t.getUTCDate()}`; };
    const ymKey = (y, m) => { const t = new Date(Date.UTC(y, m, 1)); return t.toISOString().slice(0, 7); };
    const mp = Object.fromEntries((s.months || []).map(x => [x.m, x.profit]));
    const cM = D <= 20 ? M : M + 1, srcM = cM - 1; // 다음 확정일(20일)과 그때 확정되는 달
    const toConfirm = mp[ymKey(Y, srcM)] || 0, after = (p.reserve || 0) + toConfirm;
    const days = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate(), rate = D > 1 ? (s.thisMonth || 0) / (D - 1) * 30 : 0; // 이번 달 일평균으로 한 달 추정
    let reqM, how;
    if ((p.requestable || 0) >= MIN) { reqM = M; how = '이미 5만원 이상 확정'; }
    else if (after >= MIN) { reqM = cM; how = `${ymd(Y, cM, 20)} 확정 후 ${won(after)} 예상`; }
    else if (rate > 0) { const n = Math.ceil((MIN - after) / rate); reqM = cM + n; how = `월 ${won(Math.round(rate))} 정도 쌓인다고 보면`; }
    const open = p.period && (p.requestable || 0) >= MIN && !p.requested;
    const daily = (s.daily || []).filter(x => x.profit != null), last = daily.slice(-14);
    if (last.length > 1) setTimeout(() => { const el = $('#cSettle'); if (el) chart.bars(el, last.map(x => x.d.slice(5)), [{ name: '적립금', color: '#ff4a5c', values: last.map(x => x.profit) }], { h: 300, fmt: won }); }); // innerHTML 넣은 뒤 그림. 폭을 줄이고 높이를 키워 비율 맞춤
    return `<div class="card" style="margin-bottom:16px"><h3>애드핏 정산 <span class="sub">${esc((s.updated_at || '').replace('T', ' '))} 수집 · 매일 11시</span></h3>
      ${open ? '<a class="btn primary" href="https://adfit.kakao.com/payout" target="_blank" rel="noopener" style="display:block;text-align:center;padding:16px;margin-bottom:12px;font-weight:700">지금 지급 신청 가능해요 (' + won(p.requestable) + ') → 애드핏에서 신청하기</a>' : ''}
      <div class="grid g4 kpis" style="margin-bottom:12px">
        <div class="card kpi"><div class="lb">확정 적립금</div><div class="v">${won(p.reserve || 0)}</div><span class="muted">신청 가능 ${won(p.requestable || 0)} · 최소 ${won(MIN)}</span></div>
        <div class="card kpi"><div class="lb">미확정 예상 적립금</div><div class="v">${won(p.expected || 0)}</div><span class="muted">다음 확정 ${ymd(Y, cM, 20)} (${(srcM % 12 + 12) % 12 + 1}월분 ${won(toConfirm)})</span></div>
        <div class="card kpi"><div class="lb">어제 적립금 (${esc(s.yesterday?.d || '-')})</div><div class="v">${won(s.yesterday?.profit || 0)}</div><span class="muted">이번 달 ${won(s.thisMonth || 0)}</span></div>
        <div class="card kpi ${open ? 'accent' : ''}"><div class="lb">지급 신청 가능일</div><div class="v" style="font-size:20px">${open ? '지금 (~' + ymd(Y, M + 1, 0) + ')' : reqM != null ? ymd(Y, reqM, 21) + ' ~ ' + ymd(Y, reqM + 1, 0) : '-'}</div><span class="muted">${p.requested ? '이번 달 지급 요청함' : how || '수익이 더 쌓여야 계산돼요'}${reqM != null ? ' · 입금 ' + ymd(Y, reqM + 1, 20) + '경' : ''}</span></div>
      </div>
      ${last.length > 1 ? '<div class="muted" style="margin-bottom:4px">최근 14일 일별 적립금</div><div id="cSettle" style="max-width:560px"></div>' : ''}
      <div class="tbl-wrap" style="margin-top:8px"><table><thead><tr><th>월</th><th class="num">적립금</th><th class="num">광고 요청</th><th class="num">실제 보임</th><th class="num">클릭</th><th>확정</th></tr></thead><tbody>
        ${(s.months || []).slice().reverse().map(x => { const [yy, mm] = x.m.split('-').map(Number); const cd = new Date(Date.UTC(yy, mm, 20)); return `<tr><td>${esc(x.m)}</td><td class="num">${won(x.profit)}</td><td class="num">${num(x.req)}</td><td class="num">${num(x.view)}</td><td class="num">${num(x.click)}</td><td>${cd <= k ? '확정됨' : ymd(yy, mm, 20) + ' 확정 예정'}</td></tr>`; }).join('')}
      </tbody></table></div>
      <p class="muted" style="margin:8px 0 0">정산 규칙: 매달 1일~말일 적립금이 다음 달 20일에 확정 → 확정 적립금 5만원 이상이면 매월 21일~말일 애드핏 '지급' 메뉴에서 신청 → 다음 달 20일 입금(개인은 원천징수 후). 정책 위반이 의심되면 확정이 늦어지거나 차감될 수 있어요.</p>
      <a href="https://adfit.kakao.com/payout" target="_blank" rel="noopener">애드핏 지급 화면 열기 ↗</a></div>`;
  }
  VIEWS.adinsight = async v => {
    const d = await GET('/api/admin/adinsight');
    if (d && !d.summary) { v.innerHTML = settleHtml(d.settle); return; }
    if (!d) { v.innerHTML = '<div class="card empty">아직 분석이 없어요. AI에게 "애드핏 분석 갱신"을 요청하세요.</div>'; return; }
    const s = d.summary || {}, pc = (a, b) => b ? (a / b * 100).toFixed(1) + '%' : '-';
    const lv = { danger: '<span class="tag bad">위험</span>', warn: '<span class="tag warn">주의</span>', good: '<span class="tag ok">좋음</span>', info: '<span class="tag">참고</span>' };
    v.innerHTML = settleHtml(d.settle) + `<p class="muted" style="margin:0 0 12px">애드핏 ${esc(d.period?.from || '')} ~ ${esc(d.period?.to || '')} · 분석 ${esc((d.updated_at || '').replace('T', ' ').slice(0, 16))}</p>
      <div class="grid g4 kpis">
        <div class="card kpi"><div class="lb">적립금</div><div class="v">${won(s.profit || 0)}</div><span class="muted">eCPM ${num(s.view ? Math.round(s.profit / s.view * 1000) : 0)}원</span></div>
        <div class="card kpi"><div class="lb">광고 요청 / 실제 보임</div><div class="v">${num(s.req)} / ${num(s.view)}</div><span class="muted">보임률 ${pc(s.view, s.imp)}</span></div>
        <div class="card kpi"><div class="lb">클릭 / CTR</div><div class="v">${num(s.click)} / ${pc(s.click, s.view)}</div><span class="muted">보통 0.1~1%</span></div>
        <div class="card kpi"><div class="lb">사이트 페이지뷰 (사장님 제외)</div><div class="v">${num(d.site?.pageviews)}</div><span class="muted">페이지당 광고 요청 ${d.site?.pageviews ? (s.req / d.site.pageviews).toFixed(1) : '-'}회</span></div>
      </div>
      <div class="card" style="margin-top:16px"><h3>핵심 진단</h3>${(d.findings || []).map(f => `<div style="margin:8px 0"><b>${lv[f.lv] || ''} ${esc(f.t)}</b><div class="muted" style="margin-top:4px;white-space:pre-line">${esc(f.b)}</div></div>`).join('')}</div>
      <div class="card" style="margin-top:16px"><h3>클릭·수익을 늘리려면 (정책 안에서)</h3><ol style="margin:0;padding-left:20px">${(d.actions || []).map(a => `<li style="margin:8px 0"><b>${esc(a.t)}</b><div class="muted" style="white-space:pre-line">${esc(a.b)}</div></li>`).join('')}</ol></div>
      <div class="card" style="margin-top:16px"><h3>광고 자리별 성과</h3><div class="tbl-wrap"><table><thead><tr><th>광고 자리</th><th class="num">요청</th><th class="num">노출</th><th class="num">실제 보임</th><th class="num">보임률</th><th class="num">클릭</th><th class="num">CTR</th><th class="num">적립금</th></tr></thead><tbody>
        ${(d.units || []).map(u => `<tr><td><b>${esc(u.name)}</b>${u.note ? `<br><span class="muted">${esc(u.note)}</span>` : ''}</td><td class="num">${num(u.req)}</td><td class="num">${num(u.imp)}</td><td class="num">${num(u.view)}</td><td class="num">${pc(u.view, u.imp)}</td><td class="num">${num(u.click)}</td><td class="num">${pc(u.click, u.view)}</td><td class="num">${won(u.profit)}</td></tr>`).join('')}
      </tbody></table></div></div>
      <div class="card" style="margin-top:16px"><h3>일별</h3><div class="tbl-wrap"><table><thead><tr><th>날짜</th><th class="num">사이트 PV</th><th class="num">광고 요청</th><th class="num">실제 보임</th><th class="num">클릭</th><th class="num">적립금</th></tr></thead><tbody>
        ${(d.daily || []).map(x => `<tr><td>${esc(x.d)}</td><td class="num">${x.pv == null ? '-' : num(x.pv)}</td><td class="num">${num(x.req)}</td><td class="num">${num(x.view)}</td><td class="num">${num(x.click)}</td><td class="num">${won(x.profit)}</td></tr>`).join('')}
      </tbody></table></div></div>`;
  };

  VIEWS.dashboard = async v => {
    const d = await GET('/api/admin/dashboard?' + rq());
    const c = d.cur, p = d.prev;
    const days = fillDays(d.daily);
    const revTotal = (c.commission || 0), prevRev = (p.commission || 0);
    const kpis = [
      ['방문자 (세션)', c.visitors, p.visitors, days.map(x => x.visitors || 0)],
      ['페이지뷰', c.pageviews, p.pageviews, days.map(x => x.pageviews || 0)],
      ['상품 상세 조회', c.views, p.views, days.map(x => x.views || 0)],
      ['구매 이동 (아웃링크)', c.clicks, p.clicks, days.map(x => x.clicks || 0)],
      ['구매 전환율 (이동/조회)', null, null, null, pct(c.clicks, c.views), pct(p.clicks, p.views)],
      ['찜', c.wishes, p.wishes, days.map(x => x.wishes || 0)],
      ['검색', c.searches, p.searches, days.map(x => x.searches || 0)],
      ['수익 합계 (제휴+광고)', revTotal, prevRev, null, won(revTotal)],
    ];
    const ap = d.coupangApproval, apPct = Math.min(100, ap.gmv / ap.goal * 100);
    $('#banner').hidden = !(d.demoCount && S.demo);
    $('#banner').innerHTML = `데모(가상) 데이터 ${num(d.demoCount)}건이 포함되어 있습니다. 실제 운영 데이터만 보려면 상단 <b>데모 포함</b>을 끄세요. 설정 &gt; 데모 데이터 삭제로 지울 수 있습니다.`;
    const t = d.today, y = d.yesterday;
    v.innerHTML = `
      <div class="card" style="margin-bottom:16px"><h3>오늘 <span class="sub">한국 시간 0시부터 · 봇 제외 · 어제 같은 시각과 비교 (어제 하루 방문자 ${num(d.yesterdayAll.visitors)}명)</span></h3>
        <div class="grid g4 kpis">${[['오늘 방문자', t.visitors, y.visitors], ['오늘 페이지뷰', t.pageviews, y.pageviews], ['오늘 상품 조회', t.views, y.views], ['오늘 구매 이동', t.clicks, y.clicks]].map(([lb, a, b], i) => `<div class="card kpi ${i ? '' : 'accent'}"><div class="lb">${lb}</div><div class="v">${num(a)}</div>${delta(a, b).replace(`이전 ${S.days}일 대비`, '어제 이때 대비')}</div>`).join('')}</div></div>
      <div class="grid g4 kpis">${kpis.map(([lb, cv, pv, sp, txt, ptxt], i) => `<div class="card kpi ${i === 7 ? 'accent' : ''}"><div class="lb">${lb}</div><div class="v">${txt || num(cv)}</div>${txt && ptxt ? `<span class="d flat">이전 ${ptxt}</span>` : delta(cv, pv)}${sp ? chart.spark(sp, i === 7 ? PAL.main : PAL.g2) : ''}</div>`).join('')}</div>
      
      <div class="grid g21">
        <div class="card"><h3>일별 트래픽 <span class="sub">KST 기준</span></h3><div id="cTraffic"></div></div>
        <div class="card"><h3>쇼핑몰별 구매 이동</h3><div id="cSource"></div></div>
      </div>
      <div class="grid g21">
        <div class="card"><h3>일별 수익 <span class="sub">쿠팡 파트너스 + AdSense</span></h3><div id="cRev"></div></div>
        <div class="card"><h3>쿠팡 파트너스 최종 승인</h3>
          <p class="muted" style="margin:0 0 8px">누적 판매액 ${won(ap.gmv)} / ${won(ap.goal)} 달성 시 최종 승인 → Open API 키 발급</p>
          <div class="prog"><i style="width:${apPct}%"></i></div><p style="margin:8px 0 16px;font-weight:700;font-size:20px">${apPct.toFixed(1)}%</p>
          <h3 style="margin-top:8px">카탈로그</h3>
          <div class="list">
            <div class="li">전체 상품<span class="sp"></span><b>${num(d.catalog.total)}</b></div>
            <div class="li">노출 중<span class="sp"></span><b>${num(d.catalog.active)}</b></div>
            <div class="li">제휴 링크 보유<span class="sp"></span><b>${num(d.catalog.affiliate)}</b><span class="muted">${pct(d.catalog.affiliate, d.catalog.total)}</span></div>
            <div class="li">3일 이상 미갱신<span class="sp"></span><b class="${d.catalog.stale ? 'tag warn' : ''}">${num(d.catalog.stale)}</b></div>
            <div class="li">키워드 기준일<span class="sp"></span><b>${esc(d.keywordDate || '-')}</b></div>
          </div></div>
      </div>
      <div class="grid g3">
        <div class="card"><h3>연령별 조회 / 이동</h3><div id="cAge"></div></div>
        <div class="card"><h3>카테고리별 구매 이동</h3><div id="cCat"></div></div>
        <div class="card"><h3>기기</h3><div id="cDev"></div></div>
      </div>
      <div class="grid g2">
        <div class="card"><h3>방문 흐름 <span class="sub">세션 기준 · 굵기 = 사람 수</span></h3><div id="cFlow"></div><p class="muted" id="cFlowNote" style="font-size:12px;margin:8px 0 0"></p></div>
        <div class="card"><h3>카테고리 2×2 <span class="sub">조회 많을수록 → · 이동률 높을수록 ↑</span></h3><div id="cMatrix"></div></div>
      </div>
      <div class="grid g21">
        <div class="card"><h3>TOP 상품 <span class="sub">구매 이동순</span></h3><div class="tbl-wrap"><table><thead><tr><th></th><th>상품</th><th>쇼핑몰</th><th class="num">조회</th><th class="num">이동</th><th class="num">CTR</th><th class="num">찜</th></tr></thead><tbody>
          ${d.topProducts.map(t => `<tr class="clickable" data-pid="${t.id}"><td><img class="pimg" src="${esc(t.image)}" referrerpolicy="no-referrer" alt=""></td><td><span class="ptitle">${esc(t.title)}</span><span class="muted">${esc(t.brand || '')} · ${won(t.price)}</span></td><td>${srcTag(t.source)}${t.aff ? ' <span class="tag ok">제휴</span>' : ''}</td><td class="num">${num(t.views)}</td><td class="num"><b>${num(t.clicks)}</b></td><td class="num">${pct(t.clicks, t.views)}</td><td class="num">${num(t.wishes)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">아직 데이터가 없습니다</td></tr>'}
        </tbody></table></div></div>
        <div class="card"><h3>인기 검색어</h3><div class="list">${d.topSearches.map((s, i) => `<div class="li"><b style="width:20px">${i + 1}</b>${esc(s.k)}<span class="sp"></span>${s.zero ? `<span class="tag warn">결과없음 ${s.zero}</span>` : ''}<b>${num(s.n)}</b></div>`).join('') || '<div class="empty">검색 기록 없음</div>'}</div>
          <h3 style="margin-top:16px">결과 없는 검색어 <span class="sub">MD 상품 보강 필요</span></h3><div class="row">${d.zeroSearches.map(z => `<span class="tag warn">${esc(z.k)} · ${z.n}</span>`).join('') || '<span class="muted">없음</span>'}</div></div>
      </div>
      <div class="grid g3">
        <div class="card"><h3>시간대별 반응 <span class="sub">조회+이동, KST</span></h3><div id="cHeat"></div></div>
        <div class="card"><h3>수집기 상태</h3><div class="list">${d.jobs.map(j => `<div class="li">${statusTag(j.last_status, j.enabled)}<span>${esc(j.name)}</span><span class="sp"></span><span class="muted">${ago(j.last_run_at)}</span></div>`).join('')}</div></div>
        <div class="card"><h3>우선 처리 업무 <a class="sub" href="#/tasks">보드 열기 →</a></h3><div class="list">${d.urgentTasks.map(t => `<div class="li"><i class="dot" style="background:${t.color}"></i><span style="flex:1">${esc(t.title)}</span><span class="tag ${PRIO[t.priority][1]}">${PRIO[t.priority][0]}</span></div>`).join('')}</div>
          <h3 style="margin-top:16px">실시간 <span class="sub" id="liveN"></span></h3><div class="live list" id="live"></div></div>
      </div>`;
    
    chart.line($('#cTraffic'), days.map(x => x.d), [
      { name: '방문자', color: PAL.g1, values: days.map(x => x.visitors || 0) },
      { name: '페이지뷰', color: PAL.g3, values: days.map(x => x.pageviews || 0) },
      { name: '상품 조회', color: PAL.g2, values: days.map(x => x.views || 0) },
      { name: '구매 이동', color: PAL.main, values: days.map(x => x.clicks || 0) },
    ]);
    chart.donut($('#cSource'), d.bySource.map(s => ({ label: s.name || s.k, value: s.clicks })));
    const rv = fillDays(Object.values(d.revDaily.reduce((m, r) => { (m[r.d] ||= { d: r.d })[r.channel] = r.commission; return m; }, {})));
    chart.bars($('#cRev'), rv.map(x => x.d), [{ name: '쿠팡 파트너스', color: PAL.main, values: rv.map(x => x.coupang || 0) }, { name: 'AdSense', color: PAL.g2, values: rv.map(x => x.adsense || 0) }, { name: '기타 제휴', color: PAL.g3, values: rv.map(x => Object.entries(x).filter(([k]) => !['d', 'coupang', 'adsense'].includes(k)).reduce((s, [, v]) => s + v, 0)) }], { fmt: won });
    chart.hbars($('#cAge'), ['10', '20', '30', '40', '50', '60', 'all'].map(a => { const r = d.byAge.find(x => x.k === a) || {}; return { label: AGE[a], value: r.views || 0 }; }));
    $('#cAge').insertAdjacentHTML('beforeend', `<p class="muted" style="font-size:12px;margin:8px 0 0">이동률: ${d.byAge.filter(x => x.k !== 'all').map(x => `${AGE[x.k]} ${pct(x.clicks, x.views)}`).join(' · ')}</p>`);
    chart.hbars($('#cCat'), d.byCategory.map(x => ({ label: x.name || x.k, value: x.clicks })));
    const f = d.funnel;
    // 생키: 방문 → 상품 조회 / 바로 나감 → 구매 이동 / 조회만 → 쇼핑몰. 쇼핑몰 몫은 이동 건수 비율로 나눔
    const s1 = f.s1 || 0, s2 = Math.min(f.s2 || 0, s1), s3 = Math.min(f.s3 || 0, s2), srcTot = d.bySource.reduce((s, x) => s + x.clicks, 0) || 1;
    const srcTop = d.bySource.slice(0, 4), srcEtc = d.bySource.slice(4).reduce((s, x) => s + x.clicks, 0);
    const shops = [...srcTop.map(x => ({ id: 'm_' + x.k, label: x.name || x.k, color: PAL.g2, v: x.clicks })), ...(srcEtc ? [{ id: 'm_etc', label: '기타', color: PAL.g3, v: srcEtc }] : [])];
    chart.sankey($('#cFlow'), [
      { id: 'v', label: '방문', col: 0, color: PAL.g1 },
      { id: 'p', label: '상품 조회', col: 1, color: PAL.g2 }, { id: 'x1', label: '바로 나감', col: 1, color: PAL.g3 },
      { id: 'c', label: '구매 이동', col: 2, color: PAL.main }, { id: 'x2', label: '조회만', col: 2, color: PAL.g3 },
      ...shops.map(m => ({ ...m, col: 3 })),
    ], [
      { from: 'v', to: 'p', value: s2 }, { from: 'v', to: 'x1', value: s1 - s2 },
      { from: 'p', to: 'c', value: s3 }, { from: 'p', to: 'x2', value: s2 - s3 },
      ...shops.map(m => ({ from: 'c', to: m.id, value: Math.round(s3 * m.v / srcTot) })),
    ]);
    $('#cFlowNote').textContent = `방문 ${num(s1)} → 상품 조회 ${pct(s2, s1)} → 구매 이동 ${pct(s3, s2)} (방문 대비 ${pct(s3, s1)}). 쇼핑몰 몫은 이동 건수 비율로 나눈 값이에요.`;
    chart.matrix($('#cMatrix'), d.byCategory.map(x => ({ label: x.name || x.k, x: x.views || 0, y: x.views ? x.clicks / x.views : 0 })));
    chart.donut($('#cDev'), d.byDevice.map(x => ({ label: { mobile: '모바일', desktop: 'PC', tablet: '태블릿' }[x.k] || x.k || '기타', value: x.sessions })));
    chart.heat($('#cHeat'), d.heat);
    $$('[data-pid]', v).forEach(tr => tr.onclick = () => openProduct(+tr.dataset.pid));
    const live = async () => {
      try {
        const l = await GET('/api/admin/live');
        $('#liveN') && ($('#liveN').textContent = `최근 5분 ${l.last5min}명`);
        const L = { pageview: '방문', age: '연령변경', view: '조회', click: '구매이동', wish: '찜', search: '검색', ad_impression: '광고노출', share: '공유', unwish: '찜해제', ad_click: '광고클릭' };
        $('#live') && ($('#live').innerHTML = l.events.slice(0, 14).map(e => `<div class="li"><span class="tag ${e.type === 'click' ? 'ok' : e.type === 'search' ? 'info' : ''}">${L[e.type] || e.type}</span><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(e.title || e.query || '')}</span><span class="muted">${e.age ? AGE[e.age] : ''}</span></div>`).join(''));
      } catch { /* */ }
    };
    live(); if (!STATIC) liveTimer = setInterval(live, 10000);
  };

  // 분석 › 검색·유입 (2027-01-02): 구글·네이버 검색, 챗GPT 같은 AI 답변, 스레드 같은 SNS에서 얼마나 들어와 뭘 했는지
  const AN = { mode: 'site' };
  const KIND = [['search', '검색'], ['ai', 'AI 답변'], ['sns', 'SNS·블로그'], ['site', '다른 사이트'], ['inside', '또래픽 안에서'], ['direct', '직접·알 수 없음']];
  VIEWS.analytics = async v => {
    const d = await GET('/api/admin/dashboard?' + rq()), ch = d.byChannel, c = d.cur;
    const sumK = k => (ch || []).filter(x => x.kind === k).reduce((t, x) => t + x.sessions, 0), allS = (ch || []).reduce((t, x) => t + x.sessions, 0);
    const col = { site: ['views', '상품 조회'], sp: ['sp', '스폰서 글 방문'], ad: ['ad', '광고 클릭'] }[AN.mode];
    const aiTop = (ch || []).filter(x => x.kind === 'ai'), aiBuy = aiTop.reduce((t, x) => t + x.clicks, 0);
    const inflow = ch ? `<div class="grid g4 kpis">
        <div class="card kpi"><div class="lb">방문 (세션)</div><div class="v">${num(c.visitors)}</div>${delta(c.visitors, d.prev.visitors)}</div>
        <div class="card kpi"><div class="lb">검색에서</div><div class="v">${num(sumK('search'))}</div><span class="d flat">방문의 ${pct(sumK('search'), allS)}</span></div>
        <div class="card kpi"><div class="lb">AI 답변에서</div><div class="v">${num(sumK('ai'))}</div><span class="d flat">${aiTop.slice(0, 2).map(x => esc(x.k) + ' ' + num(x.sessions)).join(' · ') || '아직 없음'}</span></div>
        <div class="card kpi"><div class="lb">구매 이동률</div><div class="v">${pct(c.clicks, c.views)}</div><span class="d flat">상품 조회 중 쇼핑몰로 간 비율</span></div>
      </div>
      <div class="grid g2">
        <div class="card"><h3>어디서 들어왔나 <span class="sub">방문 ${num(allS)} · 최근 ${S.days}일</span></h3><div id="anKind"></div>
          ${sumK('ai') ? `<p style="margin:16px 0 0;padding:16px 20px;border-radius:12px;background:color-mix(in srgb, var(--brand) 8%, var(--panel))"><b style="color:var(--brand);font-size:20px">${num(sumK('ai'))}번</b> AI 답변의 링크로 들어왔고, 그중 ${num(aiBuy)}번 쇼핑몰로 갔어요.</p>` : ''}</div>
        <div class="card"><h3>검색 · AI 답변 자세히</h3><div id="anDetail"></div></div>
      </div>
      <div class="card"><h3>출처별로 뭘 했나 <span class="seg" role="group" aria-label="무엇을 볼지" style="margin-left:auto">${[['site', '사이트'], ['sp', '스폰서 글'], ['ad', '광고 칸']].map(([k, t]) => `<button type="button" data-anm="${k}" class="${AN.mode === k ? 'on' : ''}">${t}</button>`).join('')}</span></h3>
        <div class="tbl-wrap"><table><thead><tr><th>출처</th><th class="num">방문</th><th class="num">${col[1]}</th><th class="num">구매 이동</th></tr></thead><tbody class="st">
        ${KIND.map(([k, t]) => { const rows = ch.filter(x => x.kind === k); return rows.length ? `<tr><td colspan="4" style="font-size:12px;font-weight:700;color:var(--ink3);padding-top:20px;border-bottom:0">${t}</td></tr>` + rows.map((x, i) => `<tr style="--i:${i}"><td>${esc(x.k)}</td><td class="num">${num(x.sessions)}</td><td class="num"><b>${num(x[col[0]])}</b></td><td class="num">${num(x.clicks)}</td></tr>`).join('') : ''; }).join('') || '<tr><td colspan="4" class="muted">이 기간엔 방문 기록이 없어요</td></tr>'}
        </tbody></table></div>
        <p class="muted" style="font-size:12px;margin:8px 0 0">나누는 기준: 링크의 ?from= 표시(스레드 th, 인스타 ig 등)를 먼저 보고, 없으면 들어오기 직전 주소로 판단해요. 챗GPT는 링크에 utm_source=chatgpt.com 을 붙여서 잡혀요. 구글·네이버는 일반 검색과 AI 답변의 주소가 같아서 나눌 수 없어요. 앱 안에서 연 링크는 주소를 안 넘겨서 '직접·알 수 없음'으로 빠질 수 있어요.</p></div>`
      : '<div class="card empty">이 서버에서는 유입 경로를 아직 못 나눠요. 실제 사이트 어드민에서 보여요.</div>';
    v.innerHTML = inflow + `<div class="grid g2">
      <div class="card"><h3>검색어 TOP</h3><div class="tbl-wrap"><table><thead><tr><th>#</th><th>검색어</th><th class="num">검색수</th><th class="num">평균 결과</th><th class="num">결과 0</th></tr></thead><tbody>${d.topSearches.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.k)}</td><td class="num">${num(s.n)}</td><td class="num">${s.avg_results}</td><td class="num">${s.zero ? `<span class="tag warn">${s.zero}</span>` : 0}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="card"><h3>연령 x 행동</h3><div class="tbl-wrap"><table><thead><tr><th>연령</th><th class="num">방문</th><th class="num">조회</th><th class="num">이동</th><th class="num">이동률</th></tr></thead><tbody>${d.byAge.map(a => `<tr><td>${AGE[a.k]}</td><td class="num">${num(a.pageviews)}</td><td class="num">${num(a.views)}</td><td class="num">${num(a.clicks)}</td><td class="num"><b>${pct(a.clicks, a.views)}</b></td></tr>`).join('')}</tbody></table></div></div>
      <div class="card"><h3>카테고리 x 행동</h3><div class="tbl-wrap"><table><thead><tr><th>카테고리</th><th class="num">조회</th><th class="num">이동</th><th class="num">이동률</th></tr></thead><tbody>${d.byCategory.map(a => `<tr><td>${esc(a.icon || '')} ${esc(a.name || a.k)}</td><td class="num">${num(a.views)}</td><td class="num">${num(a.clicks)}</td><td class="num"><b>${pct(a.clicks, a.views)}</b></td></tr>`).join('')}</tbody></table></div></div>
      <div class="card"><h3>시간대 히트맵</h3><div id="h2"></div><h3 style="margin-top:20px">기기별</h3><div class="tbl-wrap"><table><thead><tr><th>기기</th><th class="num">세션</th><th class="num">이동</th></tr></thead><tbody>${d.byDevice.map(x => `<tr><td>${esc(x.k)}</td><td class="num">${num(x.sessions)}</td><td class="num">${num(x.clicks)}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="card"><h3>유입 출처 (링크 ?from=)</h3><div class="tbl-wrap"><table><thead><tr><th>출처</th><th class="num">세션</th><th class="num">방문</th><th class="num">조회</th><th class="num">구매이동</th></tr></thead><tbody>${(d.byFrom || []).map(x => `<tr><td>${esc(({ blog: '블로그', th: '스레드', ig: '인스타', yt: '유튜브' })[x.k] || x.k)}</td><td class="num">${num(x.sessions)}</td><td class="num">${num(x.pageviews)}</td><td class="num">${num(x.views)}</td><td class="num"><b>${num(x.clicks)}</b></td></tr>`).join('') || '<tr><td colspan="5" class="muted">아직 출처 표시 링크로 들어온 방문이 없어요 (11/11부터 기록)</td></tr>'}</tbody></table></div></div>
    </div>`;
    chart.heat($('#h2'), d.heat);
    if (ch) {
      chart.donut($('#anKind'), KIND.map(([k, t]) => ({ label: t, value: sumK(k) })).filter(x => x.value));
      chart.donut($('#anDetail'), ch.filter(x => x.kind === 'ai' || x.kind === 'search').map(x => ({ label: x.k.replace(/ \(.+\)$/, ''), value: x.sessions })));
      $$('[data-anm]', v).forEach(b => b.onclick = () => { AN.mode = b.dataset.anm; const y = scrollY; VIEWS.analytics(v).then(() => { liftKpis(v); scrollTo(0, y); }); });
    }
  };

  // 상품
  const PS = { q: '', source: '', category: '', age: '', status: '', sort: 'score', offset: 0, sel: new Set() };
  VIEWS.products = async v => {
    const u = new URLSearchParams({ limit: 50, offset: PS.offset, sort: PS.sort });
    ['q', 'source', 'category', 'age', 'status'].forEach(k => PS[k] && u.set(k, PS[k]));
    const d = await GET('/api/admin/products?' + u);
    const w = canW('products');
    v.innerHTML = `<div class="card"><div class="toolbar">
        <input type="search" id="pq" placeholder="상품명·브랜드·키워드" value="${esc(PS.q)}">
        <select id="psrc"><option value="">전체 쇼핑몰</option>${Object.entries(SRC).map(([k, [n]]) => `<option value="${k}" ${PS.source === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <select id="pcat"><option value="">전체 카테고리</option>${Object.entries(CAT).map(([k, n]) => `<option value="${k}" ${PS.category === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <select id="page_"><option value="">전체 연령</option>${['10', '20', '30', '40', '50', '60'].map(a => `<option value="${a}" ${PS.age === a ? 'selected' : ''}>${AGE[a]}</option>`).join('')}</select>
        <select id="pst"><option value="">전체 상태</option><option value="active" ${PS.status === 'active' ? 'selected' : ''}>노출</option><option value="hidden" ${PS.status === 'hidden' ? 'selected' : ''}>숨김</option><option value="soldout" ${PS.status === 'soldout' ? 'selected' : ''}>품절</option></select>
        <select id="psort">${[['score', '점수순'], ['popular', '연령 순위순'], ['price_asc', '낮은 가격'], ['review', '리뷰순'], ['new', '최신 등록']].map(([k, n]) => `<option value="${k}" ${PS.sort === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <span class="sp"></span>
        ${w ? `<button class="btn" id="pimport">JSON 가져오기</button><input type="file" id="pfile" accept=".json" hidden><button class="btn" id="padd">＋ 상품 등록</button>` : ''}
        ${can('export') ? `<a class="btn" href="/api/admin/export/products.csv">CSV</a>` : ''}
      </div>
      ${w ? `<div class="row" style="margin:12px 0 0" id="bulk"><span class="muted"><b id="selN">0</b>개 선택</span><button class="btn sm" data-b="show">노출</button><button class="btn sm" data-b="hide">숨김</button><button class="btn sm" data-b="pin">상단 고정</button><button class="btn sm" data-b="unpin">고정 해제</button><button class="btn sm danger" data-b="delete">삭제</button></div>` : ''}
      <div class="tbl-wrap" style="margin-top:12px"><table><thead><tr>${w ? '<th><input type="checkbox" id="pall"></th>' : ''}<th></th><th>상품 (${num(d.total)}개)</th><th>쇼핑몰</th><th>카테고리</th><th class="num">가격</th><th>연령 순위</th><th class="num">점수</th><th class="num">30일 조회/이동</th><th>링크</th><th>상태</th></tr></thead><tbody>
      ${d.items.map(p => `<tr>${w ? `<td><input type="checkbox" data-sel="${p.id}" ${PS.sel.has(p.id) ? 'checked' : ''}></td>` : ''}<td><img class="pimg" src="${esc(p.image)}" alt="" referrerpolicy="no-referrer" loading="lazy"></td>
        <td class="clickable" data-pid="${p.id}"><span class="ptitle">${p.pinned ? '<span class="tag">고정</span> ' : ''}${esc(p.title)}</span><span class="muted">${esc(p.brand || '-')}${p.keyword ? ' · #' + esc(p.keyword) : ''}</span></td>
        <td>${srcTag(p.source)}</td><td>${CAT[p.category] || p.category}</td><td class="num">${num(p.price)}</td>
        <td>${Object.entries(p.ages || {}).map(([a, r]) => `<span class="tag">${AGE[a]} ${r}</span>`).join(' ') || '<span class="muted">-</span>'}</td>
        <td class="num">${(p.score || 0).toFixed(1)}</td><td class="num">${num(p.stats.views)} / <b>${num(p.stats.clicks)}</b></td>
        <td>${p.affiliateUrl ? '<span class="tag ok">제휴</span>' : '<span class="tag">원본</span>'}</td>
        <td><span class="tag ${p.status === 'active' ? 'ok' : p.status === 'hidden' ? 'bad' : 'warn'}">${{ active: '노출', hidden: '숨김', soldout: '품절' }[p.status]}</span></td></tr>`).join('')}
      </tbody></table></div>
      <div class="row" style="margin-top:12px;justify-content:center"><button class="btn" id="pprev" ${PS.offset ? '' : 'disabled'}>← 이전</button><span class="muted">${PS.offset + 1}-${Math.min(PS.offset + 50, d.total)} / ${num(d.total)}</span><button class="btn" id="pnext" ${PS.offset + 50 < d.total ? '' : 'disabled'}>다음 →</button></div></div>`;
    const re = () => { PS.offset = 0; VIEWS.products(v); };
    let qt; $('#pq').oninput = e => { clearTimeout(qt); qt = setTimeout(() => { PS.q = e.target.value; re(); }, 350); };
    [['#psrc', 'source'], ['#pcat', 'category'], ['#page_', 'age'], ['#pst', 'status'], ['#psort', 'sort']].forEach(([s, k]) => { $(s).onchange = e => { PS[k] = e.target.value; re(); }; });
    $('#pprev').onclick = () => { PS.offset = Math.max(0, PS.offset - 50); VIEWS.products(v); };
    $('#pnext').onclick = () => { PS.offset += 50; VIEWS.products(v); };
    $$('[data-pid]', v).forEach(td => td.onclick = () => openProduct(+td.dataset.pid));
    if (w) {
      const upd = () => { $('#selN').textContent = PS.sel.size; };
      $$('[data-sel]', v).forEach(cb => cb.onchange = () => { cb.checked ? PS.sel.add(+cb.dataset.sel) : PS.sel.delete(+cb.dataset.sel); upd(); });
      $('#pall').onchange = e => { $$('[data-sel]', v).forEach(cb => { cb.checked = e.target.checked; e.target.checked ? PS.sel.add(+cb.dataset.sel) : PS.sel.delete(+cb.dataset.sel); }); upd(); };
      upd();
      $$('[data-b]', v).forEach(b => b.onclick = async () => {
        if (!PS.sel.size) return toast('상품을 선택하세요');
        if (b.dataset.b === 'delete' && !confirm(`${PS.sel.size}개 상품을 삭제할까요?`)) return;
        const r = await POST('/api/admin/products/bulk', { ids: [...PS.sel], action: b.dataset.b }); PS.sel.clear(); toast(`${r.n}개 처리됨`); VIEWS.products(v);
      });
      $('#pimport').onclick = () => $('#pfile').click();
      $('#pfile').onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        try { const r = await POST('/api/admin/import', JSON.parse(await f.text())); toast(`가져오기: 신규 ${r.inserted} · 갱신 ${r.updated} · 제외 ${r.skipped}`); VIEWS.products(v); } catch (er) { toast('가져오기 실패: ' + er.message); }
      };
      $('#padd').onclick = () => productForm(null, () => VIEWS.products(v));
    }
  };
  async function openProduct(id) {
    const p = await GET('/api/admin/products/' + id);
    productForm(p, () => location.hash === '#/products' && VIEWS.products($('#view')));
  }
  function productForm(p, done) {
    const w = canW('products'), isNew = !p;
    p = p || { source: 'coupang', category: 'food', ages: {}, status: 'active' };
    openDrawer(`<h2>${isNew ? '상품 등록' : '상품 상세'}</h2>
      ${p.image ? `<img src="${esc(p.image)}" referrerpolicy="no-referrer" style="width:140px;height:140px;object-fit:cover;border-radius:12px;margin-bottom:12px" alt="">` : ''}
      ${!isNew ? `<div class="row" style="margin-bottom:12px">${srcTag(p.source)}<span class="tag">ID ${p.id}</span><span class="tag">점수 ${(p.score || 0).toFixed(1)}</span><a class="btn sm" href="${esc(p.productUrl)}" target="_blank" rel="noopener">원본 ↗</a>${p.affiliateUrl ? `<a class="btn sm" href="${esc(p.affiliateUrl)}" target="_blank" rel="noopener">제휴 링크 ↗</a>` : ''}</div>` : ''}
      ${!isNew && p.daily?.length ? '<div id="pdaily" style="margin-bottom:16px"></div>' : ''}
      <form class="form" id="pform">
        ${isNew ? `<label>쇼핑몰<select name="source">${Object.entries(SRC).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}</select></label>` : ''}
        <label class="full">상품명<input name="title" value="${esc(p.title)}" required></label>
        <label>브랜드/회사<input name="brand" value="${esc(p.brand)}"></label>
        <label>카테고리<select name="category">${Object.entries(CAT).map(([k, n]) => `<option value="${k}" ${p.category === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>판매가<input name="price" type="number" value="${p.price ?? ''}"></label>
        <label>정가<input name="originalPrice" type="number" value="${p.originalPrice ?? ''}"></label>
        <label class="full">상품 URL<input name="productUrl" value="${esc(p.productUrl)}" placeholder="https://"></label>
        <label class="full">제휴 링크 (쿠팡 파트너스 등)<input name="affiliateUrl" value="${esc(p.affiliateUrl)}" placeholder="https://link.coupang.com/a/..."></label>
        <label class="full">이미지 URL<input name="image" value="${esc(p.image)}"></label>
        <label>키워드<input name="keyword" value="${esc(p.keyword)}"></label>
        <label>상태<select name="status">${[['active', '노출'], ['hidden', '숨김'], ['soldout', '품절']].map(([k, n]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="full">연령별 순위 (JSON, 예: {"20":1,"30":4})<input name="ages" value='${esc(JSON.stringify(p.ages || {}))}'></label>
        <label class="full">MD 메모<textarea name="memo" rows="3">${esc(p.memo)}</textarea></label>
        <label class="row" style="flex-direction:row"><span class="switch"><input type="checkbox" name="pinned" ${p.pinned ? 'checked' : ''}><span></span></span> 상단 고정</label>
        ${w ? `<div class="full row"><button class="btn primary" type="submit">${isNew ? '등록' : '저장'}</button><button class="btn" type="button" data-close>닫기</button></div>` : ''}
      </form>`);
    if (!isNew && p.daily?.length) { const dd = p.daily; chart.line($('#pdaily'), dd.map(x => x.d), [{ name: '조회', color: PAL.g2, values: dd.map(x => x.views) }, { name: '이동', color: PAL.main, values: dd.map(x => x.clicks) }], { h: 140 }); }
    $('#pform').onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      let ages; try { ages = JSON.parse(f.ages || '{}'); } catch { return toast('연령 JSON 형식 오류'); }
      const body = { ...f, ages, pinned: !!f.pinned, price: f.price ? +f.price : null, originalPrice: f.originalPrice ? +f.originalPrice : null };
      try {
        if (isNew) await POST('/api/admin/products', { ...body, imageUrl: f.image }); else await PATCH('/api/admin/products/' + p.id, body);
        toast('저장했습니다'); closeDrawer(); done && done();
      } catch (er) { toast('실패: ' + er.message); }
    };
  }

  VIEWS.keywords = async v => {
    const d = await GET('/api/admin/keywords?top=10');
    const ages = ['10', '20', '30', '40', '50', '60'];
    const by = {}; d.rows.forEach(r => { ((by[r.category] ||= {})[r.age] ||= []).push(r); });
    v.innerHTML = `<div class="card"><h3>네이버 데이터랩 연령별 인기 검색어 TOP10 <span class="sub">기준일 ${esc(d.date || '-')} · <b style="color:var(--brand)">빨간색</b> = 상품 매칭됨</span></h3>
      <div class="tbl-wrap"><table class="kwm"><thead><tr><th>카테고리</th>${ages.map(a => `<th>${AGE[a]}</th>`).join('')}</tr></thead><tbody>
      ${Object.entries(CAT).map(([c, n]) => `<tr><td><b>${n}</b></td>${ages.map(a => `<td><ol>${(by[c]?.[a] || []).map(k => `<li class="${k.products ? 'has' : ''}" title="상품 ${k.products}개">${esc(k.keyword)}</li>`).join('')}</ol></td>`).join('')}</tr>`).join('')}
      </tbody></table></div></div>`;
  };

  VIEWS.curations = async v => {
    const list = await GET('/api/admin/curations');
    const w = canW('curations');
    v.innerHTML = `<div class="card"><h3>기획전 <span class="sub">홈 상단 카드로 노출</span>${w ? '<button class="btn sm primary" id="cnew" style="margin-left:8px">＋ 새 기획전</button>' : ''}</h3>
      <div class="tbl-wrap"><table><thead><tr><th>제목</th><th>연령</th><th class="num">상품 수</th><th>상태</th><th></th></tr></thead><tbody>
      ${list.map(c => `<tr><td><b>${esc(c.title)}</b><br><span class="muted">${esc(c.subtitle || '')}</span></td><td>${c.age ? AGE[c.age] : '전체'}</td><td class="num">${c.productIds.length}</td><td>${c.active ? '<span class="tag ok">노출</span>' : '<span class="tag">중지</span>'}</td><td>${w ? `<button class="btn sm" data-ced="${c.id}">편집</button> <button class="btn sm danger" data-cdel="${c.id}">삭제</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">기획전이 없습니다. 연령별 테마(예: 20대 자취 필수템)로 만들어 보세요.</td></tr>'}
      </tbody></table></div></div>`;
    const form = c => {
      c = c || { title: '', subtitle: '', age: '', productIds: [], active: 1 };
      openDrawer(`<h2>${c.id ? '기획전 편집' : '새 기획전'}</h2><form class="form" id="cform">
        <label class="full">제목<input name="title" value="${esc(c.title)}" required></label>
        <label class="full">부제<input name="subtitle" value="${esc(c.subtitle)}"></label>
        <label>대상 연령<select name="age"><option value="">전체</option>${['10', '20', '30', '40', '50', '60'].map(a => `<option value="${a}" ${c.age === a ? 'selected' : ''}>${AGE[a]}</option>`).join('')}</select></label>
        <label class="row" style="flex-direction:row;align-items:center"><span class="switch"><input type="checkbox" name="active" ${c.active ? 'checked' : ''}><span></span></span> 노출</label>
        <label class="full">상품 ID (쉼표 구분)<input name="ids" id="cids" value="${c.productIds.join(',')}"></label>
        <div class="full"><input type="search" id="cfind" placeholder="상품 검색해서 추가" style="width:100%"><div class="list" id="cres"></div></div>
        <div class="full row"><button class="btn primary">저장</button></div></form>`);
      let t; $('#cfind').oninput = e => { clearTimeout(t); t = setTimeout(async () => {
        const r = await GET('/api/admin/products?limit=8&q=' + encodeURIComponent(e.target.value));
        $('#cres').innerHTML = r.items.map(p => `<div class="li"><img class="pimg" src="${esc(p.image)}" referrerpolicy="no-referrer" alt=""><span style="flex:1">${esc(p.title)}</span><button type="button" class="btn sm" data-add="${p.id}">추가</button></div>`).join('');
        $$('[data-add]').forEach(b => b.onclick = () => { const ids = $('#cids').value.split(',').filter(Boolean); if (!ids.includes(b.dataset.add)) ids.push(b.dataset.add); $('#cids').value = ids.join(','); toast('추가됨'); });
      }, 300); };
      $('#cform').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); await POST('/api/admin/curations', { id: c.id, title: f.title, subtitle: f.subtitle, age: f.age || null, active: !!f.active, productIds: f.ids.split(',').map(Number).filter(Boolean) }); toast('저장'); closeDrawer(); VIEWS.curations(v); };
    };
    if (w) {
      $('#cnew').onclick = () => form();
      $$('[data-ced]').forEach(b => b.onclick = () => form(list.find(c => c.id === +b.dataset.ced)));
      $$('[data-cdel]').forEach(b => b.onclick = async () => { if (confirm('삭제할까요?')) { await DEL('/api/admin/curations/' + b.dataset.cdel); VIEWS.curations(v); } });
    }
  };

  VIEWS.collectors = async v => {
    const d = await GET('/api/admin/collectors');
    const w = canW('collectors');
    v.innerHTML = `<div class="grid g3">
        <div class="card"><h3>API 연결</h3><div class="list">
          <div class="li">네이버 검색 API${d.env.naverApi ? '<span class="sp"></span><span class="tag ok">연결됨</span>' : '<span class="sp"></span><span class="tag warn">키 없음</span>'}</div>
          <div class="li">쿠팡 파트너스 Open API${d.env.coupangApi ? '<span class="sp"></span><span class="tag ok">연결됨</span>' : '<span class="sp"></span><span class="tag warn">최종승인 후</span>'}</div>
          <div class="li">자동 스케줄러<span class="sp"></span>${d.env.scheduler ? '<span class="tag ok">동작</span>' : '<span class="tag">꺼짐</span>'}</div></div>
          <p class="muted" style="font-size:12px">키는 서버 <code>.env</code> 에만 저장합니다 (화면·DB에 저장하지 않음).</p></div>
        <div class="card" style="grid-column:span 2"><h3>수집 파이프라인</h3>
          <pre style="margin:0;white-space:pre-wrap">① 네이버 데이터랩 → 연령(10~60) x 9분야 인기 키워드 TOP20
② 키워드 → 쿠팡 파트너스 API / 네이버쇼핑 API 상품 매칭 (제휴 링크 자동 생성)
③ 네이버 BEST(연령·성별 많이 본) · 무신사(연령 밴드) · 다이소/올리브영(판매 랭킹) 직접 수집
④ 정규화 → 중복 병합(쇼핑몰+상품ID) → 가격 이력 → 종합 점수(외부순위 35 · 리뷰 20 · 별점 10 · 내부반응 25 · 할인 5 · 신선도 5)
⑤ 1시간마다 점수 재계산, 실패 시 이 화면에 에러 표시</pre></div></div>
      <div class="card"><h3>수집 잡 ${d.running ? `<span class="tag info">실행 중: ${esc(d.running)}</span>` : ''}</h3><div class="tbl-wrap"><table><thead><tr><th>잡</th><th>상태</th><th>마지막 실행</th><th>주기(분)</th><th>활성</th><th></th></tr></thead><tbody>
      ${d.jobs.map(j => `<tr><td><b>${esc(j.name)}</b><br><span class="muted" style="font-size:12px">${esc(j.description || '')}</span>${j.last_message ? `<br><span style="font-size:12px;color:${j.last_status === 'error' ? 'var(--bad)' : 'var(--ink2)'}">${esc(j.last_message)}</span>` : ''}</td>
        <td>${statusTag(j.last_status, j.enabled)}</td><td class="muted">${ago(j.last_run_at)}</td>
        <td><input type="number" value="${j.interval_min}" data-int="${j.code}" style="width:80px" ${w ? '' : 'disabled'}></td>
        <td><label class="switch"><input type="checkbox" data-en="${j.code}" ${j.enabled ? 'checked' : ''} ${w ? '' : 'disabled'}><span></span></label></td>
        <td>${w ? `<button class="btn sm" data-run="${j.code}">실행</button> <button class="btn sm" data-cfg="${j.code}">설정</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div></div>
      <div class="card"><h3>실행 이력</h3><div class="tbl-wrap"><table><thead><tr><th>시작</th><th>잡</th><th>상태</th><th class="num">건수</th><th>메시지</th><th>실행자</th></tr></thead><tbody>
      ${d.runs.map(r => `<tr><td class="muted">${esc((r.started_at || '').replace('T', ' ').slice(0, 16))}</td><td>${esc(r.job_code)}</td><td>${statusTag(r.status, 1)}</td><td class="num">${num(r.items)}</td><td style="font-size:12px;max-width:420px">${esc(r.message)}</td><td class="muted">${esc(r.triggered_by)}</td></tr>`).join('')}
      </tbody></table></div></div>`;
    if (!w) return;
    $$('[data-run]', v).forEach(b => b.onclick = async () => { b.disabled = true; b.textContent = '실행 중…'; try { const r = await POST(`/api/admin/collectors/${b.dataset.run}/run`); toast(`${r.status}: ${r.message || ''}`); } catch (e) { toast(e.message); } VIEWS.collectors(v); });
    $$('[data-en]', v).forEach(c => c.onchange = async () => { await PATCH('/api/admin/collectors/' + c.dataset.en, { enabled: c.checked }); toast('변경됨'); });
    $$('[data-int]', v).forEach(i => i.onchange = async () => { await PATCH('/api/admin/collectors/' + i.dataset.int, { interval_min: +i.value }); toast('주기 변경됨'); });
    $$('[data-cfg]', v).forEach(b => b.onclick = () => {
      const j = d.jobs.find(x => x.code === b.dataset.cfg);
      openDrawer(`<h2>${esc(j.name)} 설정</h2><p class="muted">JSON. 예: {"maxKeywords":10,"delayMs":6500,"perAgeCat":3,"period":"W","perCategory":15}</p><textarea id="cfgT" rows="10" style="width:100%">${esc(JSON.stringify(JSON.parse(j.config || '{}'), null, 2))}</textarea><div class="row" style="margin-top:12px"><button class="btn primary" id="cfgS">저장</button></div>`);
      $('#cfgS').onclick = async () => { try { await PATCH('/api/admin/collectors/' + j.code, { config: $('#cfgT').value }); toast('저장'); closeDrawer(); } catch (e) { toast(e.message); } };
    });
  };

  VIEWS.revenue = async v => {
    const d = await GET('/api/admin/revenue?' + rq());
    const ch = Object.fromEntries(d.byChannel.map(c => [c.channel, c]));
    const tot = d.byChannel.reduce((s, c) => s + c.commission, 0);
    const months = [...new Set(d.monthly.map(m => m.m))];
    const w = canW('revenue');
    v.innerHTML = `<div class="grid g4 kpis">
        <div class="card kpi accent"><div class="lb">기간 수익 합계</div><div class="v">${won(tot)}</div><span class="d">최근 ${S.days}일</span></div>
        <div class="card kpi"><div class="lb">쿠팡 파트너스</div><div class="v">${won(ch.coupang?.commission)}</div><span class="d flat">주문 ${num(ch.coupang?.orders)} · 판매액 ${won(ch.coupang?.gmv)}</span></div>
        <div class="card kpi"><div class="lb">AdSense</div><div class="v">${won(ch.adsense?.commission)}</div><span class="d flat">광고 수익</span></div>
        <div class="card kpi"><div class="lb">쿠팡 최종승인 진행</div><div class="v">${(Math.min(100, d.approval.gmv / d.approval.goal * 100)).toFixed(1)}%</div><div class="prog"><i style="width:${Math.min(100, d.approval.gmv / d.approval.goal * 100)}%"></i></div></div>
      </div>
      <div class="grid g21"><div class="card"><h3>월별 수익</h3><div id="rm"></div></div>
        <div class="card"><h3>쇼핑몰별 아웃링크 (우리 측 집계)</h3><div id="ro"></div><p class="muted" style="font-size:12px">제휴사 리포트 클릭 수와 비교해 누락·봇 클릭을 점검하세요.</p></div></div>
      <div class="card"><h3>일별 수익 내역 ${w ? '<button class="btn sm primary" id="radd" style="margin-left:8px">＋ 입력 / CSV 붙여넣기</button>' : ''}</h3><div class="tbl-wrap"><table><thead><tr><th>날짜</th><th>채널</th><th class="num">클릭</th><th class="num">주문</th><th class="num">판매액</th><th class="num">수익</th><th>출처</th><th></th></tr></thead><tbody>
      ${d.rows.slice(0, 120).map(r => `<tr><td>${r.date}</td><td>${esc(r.channel)}</td><td class="num">${num(r.clicks)}</td><td class="num">${num(r.orders)}</td><td class="num">${won(r.gmv)}</td><td class="num"><b>${won(r.commission)}</b></td><td>${r.is_demo ? '<span class="tag warn">데모</span>' : `<span class="tag">${esc(r.imported_from || '')}</span>`}</td><td>${w ? `<button class="btn sm danger" data-rdel="${r.id}">삭제</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div></div>`;
    const chans = [...new Set(d.monthly.map(m => m.channel))], col = { coupang: PAL.main, adsense: PAL.g2 };
    chart.bars($('#rm'), months, chans.map(c => ({ name: c, color: col[c] || PAL.g3, values: months.map(m => d.monthly.find(x => x.m === m && x.channel === c)?.commission || 0) })), { fmt: won });
    const ob = {}; d.outClicks.forEach(o => { ob[o.source] = (ob[o.source] || 0) + o.n; });
    chart.hbars($('#ro'), Object.entries(ob).map(([k, n]) => ({ label: SRC[k]?.[0] || k, value: n })));
    if (!w) return;
    $$('[data-rdel]', v).forEach(b => b.onclick = async () => { await DEL('/api/admin/revenue/' + b.dataset.rdel); VIEWS.revenue(v); });
    $('#radd').onclick = () => {
      openDrawer(`<h2>수익 입력</h2><form class="form" id="rf"><label>날짜<input name="date" type="date" required value="${new Date().toISOString().slice(0, 10)}"></label><label>채널<select name="channel"><option value="coupang">쿠팡 파트너스</option><option value="adsense">AdSense</option><option value="naver">네이버 쇼핑커넥트</option><option value="linkprice">링크프라이스</option></select></label>
        <label>클릭<input name="clicks" type="number" value="0"></label><label>주문<input name="orders" type="number" value="0"></label><label>판매액<input name="gmv" type="number" value="0"></label><label>수익<input name="commission" type="number" value="0"></label>
        <div class="full row"><button class="btn primary">저장</button></div></form>
        <h2 style="margin-top:24px">CSV 붙여넣기</h2><p class="muted">형식: <code>date,channel,clicks,orders,gmv,commission</code> (쿠팡 파트너스 리포트 엑셀에서 복사)</p><textarea id="rcsv" rows="8" style="width:100%" placeholder="2026-10-30,coupang,120,4,98000,2940"></textarea><button class="btn primary" id="rcsvS" style="margin-top:8px">가져오기</button>`);
      $('#rf').onsubmit = async e => { e.preventDefault(); await POST('/api/admin/revenue', Object.fromEntries(new FormData(e.target))); toast('저장'); closeDrawer(); VIEWS.revenue(v); };
      $('#rcsvS').onclick = async () => {
        const rows = $('#rcsv').value.trim().split(/\r?\n/).map(l => l.split(/[,\t]/).map(s => s.trim())).filter(c => /^\d{4}-\d{2}-\d{2}$/.test(c[0])).map(([date, channel, clicks, orders, gmv, commission]) => ({ date, channel, clicks, orders, gmv: String(gmv).replace(/[^0-9]/g, ''), commission: String(commission).replace(/[^0-9]/g, ''), imported_from: 'csv' }));
        const r = await POST('/api/admin/revenue', { rows }); toast(`${r.n}행 반영`); closeDrawer(); VIEWS.revenue(v);
      };
    };
  };

  // ---------- 스폰서(제휴) (2026-12-31) ----------
  // 계약·금액·입금은 사장님만 보는 칸에, '게시 승인'한 글만 공개 칸에 저장 → 하루 2번(오전 7시·오후 6시 전후) 빌드가 기간 안에만 글을 올리고 끝나면 내림
  // 운영 기준: docs/11_스폰서_콘텐츠_운영.md
  const SP_STAGE = { review: '문의', quote: '견적 보냄', confirmed: '계약 · 입금 대기', waiting: '대기 (자리 나면 게시)', publish: '게시 승인', stopped: '중단' };
  const SP_CHECKS = [['brand', '광고주 브랜드와 소개할 제품'], ['budget', '예산 범위'], ['guide', '콘텐츠 가이드 (주제·꼭 넣을 내용·금지 표현·분량·이미지)'], ['facts', '사실 관계 문구 확인 주체 (사전 심의 품목이면 심의 완료 문구)'], ['dates', '희망 발행일과 마감일'], ['links', '넣을 링크 주소와 개수 (최대 3개)'], ['others', '다른 브랜드와 함께 소개 가능 여부'], ['reuse', '2차 활용 계획'], ['report', '결과 보고 필요 여부'], ['contract', '계약 방식 (계약서·발주서·메일)'], ['payment', '지급 방식 (세금계산서·원천징수·지급 시점)']];
  const SP_TEMPLATE = `안녕하세요 {담당자}님,

또래픽 운영자입니다. 제휴 콘텐츠 문의 주셔서 감사합니다. 또래픽은 아래 기준에 맞는 경우 제휴 콘텐츠를 진행하고 있어, 기준과 확인이 필요한 사항을 함께 정리해 드립니다.

[또래픽 제휴 콘텐츠 기준]
1. 게시 형태: 해당 카테고리 탭 위쪽에 [광고] 표시가 된 기획전 카드 1장으로 노출하고, 카드에서 소개 페이지(또는 상품 목록)로 연결합니다. 순위 목록 안에는 넣지 않습니다.
2. 광고 표기: 글 제목 앞에 [광고]를 붙이고, 본문 첫머리에 경제적 이해관계 표기 문구를 넣습니다.
3. 링크: 제품 링크는 모두 rel="sponsored nofollow"(광고 링크)로 처리합니다.
4. 작성: 주신 가이드를 바탕으로 또래픽이 직접 작성합니다. 발행 전 검토 2회와 발행 후 수정 1회가 포함됩니다.
5. 내용 확인: 제품의 효능, 성능 등 사실 관계 문구는 귀사에서 확인해 주신 표현만 사용합니다. 사전 심의가 필요한 품목이라면 심의를 마친 문구로 받겠습니다.
6. 게시 기간: 스폰서 글은 발행일로부터 6개월, 추천 띠와 상품 칸은 한 달 단위입니다. 기간이 끝나면 광고 카드를 내리고, 글 주소는 안내 페이지로 남깁니다.
7. 제작 기간: 가이드와 자료를 받은 뒤 영업일 기준 5일 안팎입니다.
8. 비용 지급: 입금을 확인한 뒤 게시합니다. 게시 전에 취소하시면 전액 돌려드립니다.

[광고 상품과 가격] (부가세 별도)
- 스폰서 글: 40만원 (원고를 주시면 25만원). 또래픽이 비교 글을 쓰고 6개월 게시합니다.
- 추천 띠: 월 2만원 (런칭가, 정가 4만원). 카테고리 탭 위 카드에 상품 3개.
- 상품 칸: 월 1만원 (런칭가, 정가 2만원). 카테고리 탭 위 카드에 상품 1개.
- 추천 띠와 상품 칸은 3개월 이상 한 번에 결제하시면 한 달을 빼 드립니다.

[확인 부탁드릴 사항]
1. 광고주 브랜드명과 소개할 제품(품목, 개수)
2. 이번 캠페인에서 생각하시는 예산 범위
3. 콘텐츠 가이드(주제, 꼭 들어갈 내용, 쓰면 안 되는 표현, 분량, 이미지 제공 여부)
4. 희망 발행일과 마감일
5. 본문에 넣을 링크 주소와 개수
6. 다른 브랜드 제품과 함께 소개해도 되는지 여부
7. 콘텐츠 2차 활용 계획 여부
8. 게시 후 결과 보고(조회수, 클릭 수) 필요 여부
9. 진행 방식(계약서, 발주서, 메일 확인 중 어느 쪽인지)
10. 지급 방식(세금계산서 필요 여부, 원천징수 비율)

위 내용을 받아 보고 맞는 상품과 견적을 정리해 드리겠습니다.

감사합니다.
또래픽 운영자 드림`;
  const kday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const spLeft = s => Math.round((Date.parse(s.end + 'T00:00:00Z') - Date.parse(kday() + 'T00:00:00Z')) / 864e5);
  /** [표시 이름, 태그 색, 정렬 순서] */
  function spStatus(s) {
    if (s.stage === 'stopped') return ['중단', '', 6];
    if (s.stage === 'waiting') return ['대기', 'warn', 2];
    if (s.stage !== 'publish') return [SP_STAGE[s.stage] || '검토 중', '', s.stage === 'confirmed' ? 2 : 3];
    if (!s.pub_slug) return ['게시 정보 부족', 'bad', 0];
    const t = kday();
    if (t < s.start) return ['게시 예약', '', 1];
    if (t > s.end) return ['종료', '', 5];
    return spLeft(s) <= 7 ? ['종료 임박', 'warn', 0] : ['게시 중', 'ok', 0];
  }
  const addMonths = (d, n) => { const t = new Date(d + 'T00:00:00Z'); const day = t.getUTCDate(); t.setUTCMonth(t.getUTCMonth() + n); if (t.getUTCDate() !== day) t.setUTCDate(0); return t.toISOString().slice(0, 10); };
  const linkCount = b => (String(b || "").match(/https?:\/\//g) || []).length;
  // 광고 상품 (2027-01-02 다시 짬, 시안 3): 예전 Basic·Standard·Premium 자리를 그대로 쓰고 이름·가격만 바꿈. [이름, 상품 수, 소개 페이지를 만드는지, 설명, 등급]. server/lib/sponsored.js TIERS 와 같음
  // 카테고리 칸 순서: 스폰서 글 → 추천 띠 → 상품 칸, 같은 등급은 방문마다 섞임
  const SP_TIER = { basic: ['상품 칸', 1, false, '상품 1개, 누르면 광고주 링크로 바로 · 노출·클릭 보고', 1], standard: ['추천 띠', 3, false, '상품 3개, 오른쪽 상품 목록 → 광고주 링크 · 상품별 클릭 보고', 2], premium: ['스폰서 글', 10, true, '또래픽이 쓰는 비교 글 (소개·사진·요약 + 상품 10개) · 칸 맨 위', 3], '': ['스폰서 글 (예전 단건)', 10, true, '', 3] };
  const SP_CAP = { 1: 3, 2: 1, 3: 2 }; // 등급별 자리: 상품 칸 카테고리당 3, 추천 띠 카테고리당 1, 스폰서 글 한 달에 새 글 2편 (server/lib/sponsored.js TIERS.cap)
  const spRank = t => (SP_TIER[t || ''] || SP_TIER[''])[4];
  // 가격표 (2027-01-02 준호 확인). 런칭가 = 지금 받는 값, 정가 = 월 방문 1,000명 넘으면
  const SP_RATE = {
    premium: { now: 400000, list: 400000, alt: 250000, unit: '1편 · 6개월 게시', limit: '한 달 2편', inc: ['또래픽이 비교 글 작성 (원고를 주면 ₩250,000)', '제목 앞 [광고], 첫 줄에 광고 고지', '6개월 게시, 발행 전 검토 2번', '끝나도 주소는 남기고 검색 노출만 내림', '카테고리 탭 맨 위 카드 + 검색용 상품 페이지'], give: '광고주가 줄 것: 주제, 상품 주소(10개까지), 꼭 넣을 내용 3~4줄, 못 쓰는 표현' },
    standard: { now: 20000, list: 40000, unit: '한 달', limit: '카테고리당 1칸', inc: ['카테고리 탭 위 카드에 상품 3개', '카드 옆 [광고] 표시', '상품별 노출·클릭 매달 보고', '순위 목록은 안 건드림'], give: '광고주가 줄 것: 카드 제목, 상품 주소 3개' },
    basic: { now: 10000, list: 20000, unit: '한 달', limit: '카테고리당 3칸', inc: ['카테고리 탭 위 카드에 상품 1개', '누르면 광고주 링크로 바로', '노출·클릭 매달 보고'], give: '광고주가 줄 것: 상품 주소 1개, 사진, 가격' },
  };
  const SP_RULES = [['결제', '입금이 확인되면 게시해요. 부가세는 따로예요.'], ['묶음', '추천 띠·상품 칸은 3개월 이상 한 번에 내면 한 달을 빼 줘요.'], ['취소', '게시 전에는 전액, 게시 뒤에는 남은 달만큼 돌려줘요.'], ['가격 오름', '월 방문이 1,000명을 넘으면 정가, 3,000명을 넘으면 정가의 2배예요. 계약한 광고주는 그 기간 동안 원래 값이에요.'], ['안 받는 것', '건강기능식품, 의약품, 도박, 대출. 순위 목록 자리는 팔지 않아요.'], ['표시', '제목 앞 [광고], 글 첫 줄에 광고 고지, 링크는 모두 sponsored 표시예요.']];
  const spPrice = (tier, months, writing) => { const r = SP_RATE[tier] || SP_RATE.premium; if (!SP_RATE[tier] || tier === 'premium') return writing === 'theirs' ? r.alt : r.now; return r.now * Math.max(1, months - (months >= 3 ? 1 : 0)); };
  // 진행 단계 (목록 위 다섯 칸): 문의 → 견적 보냄 → 입금 대기 → 게시 중 → 끝남
  const SP_PIPE = [['ask', '문의'], ['quote', '견적 보냄'], ['pay', '입금 대기'], ['live', '게시 중'], ['end', '끝남']];
  const spPipe = s => s.stage === 'stopped' ? 'end' : s.stage === 'publish' ? (s.end && kday() > s.end ? 'end' : 'live') : ['confirmed', 'waiting'].includes(s.stage) ? 'pay' : s.stage === 'quote' ? 'quote' : 'ask';
  function spNext(s) {
    const p = spPipe(s), st = spStatus(s)[0];
    if (p === 'ask') return '견적 보내기';
    if (p === 'quote') return '답 오면 계약 확정';
    if (p === 'pay') return s.stage === 'waiting' ? '자리 나면 게시 승인' : s.paid ? '소재 채우고 게시 승인' : '입금 확인';
    if (p === 'live') return st === '게시 정보 부족' ? '소재 채우기' : st === '게시 예약' ? `${s.start} 시작` : !s.paid ? '입금 확인' : st === '종료 임박' ? `연장 제안 (D-${spLeft(s)})` : `게시 중 · D-${spLeft(s)}`;
    return s.stage === 'stopped' ? '중단함' : '끝남';
  }
  /** 같은 자리를 쓰는 다른 광고 (게시 승인·견적·입금 대기 포함). 스폰서 글은 시작한 달 기준, 나머지는 같은 카테고리·겹치는 기간 */
  const spTaken = (l, b, id) => { const rk = spRank(b.tier); return l.filter(x => x.id !== id && spRank(x.tier) === rk && !['stopped', 'review'].includes(x.stage) && x.start && x.end && !(x.stage === 'publish' && x.end < kday())
    && (rk === 3 ? String(x.start).slice(0, 7) === String(b.start).slice(0, 7) : x.slot === b.slot && x.start <= b.end && b.start <= x.end)); };
  const SP_IMG = /^(https:\/\/[^\s"'<>]{4,490}|\/assets\/sponsor\/[\w./-]{1,200})$/;
  const spImg = u => { u = String(u || '').trim(); return SP_IMG.test(u) && !u.includes('..') ? u : ''; };
  /** 상품: 배열 [{name, price, image, url, intro, memo}] 또는 예전 '이름 | 가격 | 사진 | 구매주소 | 설명' 줄 글 */
  const spItems = (v, max = 10) => (Array.isArray(v) ? v : String(v || '').split(/\r?\n/).filter(l => l.trim()).map(l => { const [name, price, image, url, memo] = l.split('|').map(t => t.trim()); return { name, price, image, url, memo }; }))
    .map(x => ({ name: String(x.name || '').trim().slice(0, 60), price: +String(x.price || '').replace(/[^0-9]/g, '') || 0, image: spImg(x.image), url: /^https:\/\/\S{4,990}$/.test(String(x.url || '').trim()) ? String(x.url).trim() : '', intro: String(x.intro || '').trim().slice(0, 300), memo: String(x.memo || x.note || '').trim().slice(0, 80),
      model: String(x.model || '').trim().slice(0, 80), checked: String(x.checked || ''), deal_off: +String(x.deal_off || '').replace(/[^0-9]/g, '') || 0, deal_until: String(x.deal_until || ''), deal_code: String(x.deal_code || '').trim().slice(0, 30), others: String(x.others || '').slice(0, 1000) }))
    .filter(x => x.name).slice(0, max);
  /** 기획전 주소: 처음 저장할 때 계약 정보 + 무작위 값을 SHA-256 으로 섞어 'sp-' + 10자리 코드. 있는 주소와 겹치면 다시 만듦. 한 번 정하면 안 바뀜 */
  async function spNewSlug(b, taken) {
    for (let i = 0; i < 8; i++) {
      const rnd = Array.from(crypto.getRandomValues(new Uint8Array(16))).join('.');
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode([b.advertiser, b.agency, b.contact_email, b.start, b.amount, Date.now(), rnd].join('|')));
      const slug = 'sp-' + Array.from(new Uint8Array(buf)).map(x => x.toString(36)).join('').slice(0, 10);
      if (/^sp-[a-z0-9]{10}$/.test(slug) && !taken.has(slug)) return slug;
    }
    throw new Error('주소를 만들지 못했어요. 한 번 더 저장해 주세요');
  }
  const spEnd = (start, m) => { const t = new Date(addMonths(start, m) + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); }; // 1개월: 1/10 → 2/9 (이날까지)
  const spFrame = (body, css, h = 360) => `<iframe sandbox="allow-same-origin" style="width:100%;border:1px solid var(--line);border-radius:12px;background:#fff;height:${h}px" srcdoc="${esc(`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"><link rel="stylesheet" href="${css}"><style>body{padding:14px;font-family:Pretendard Variable,sans-serif}</style></head><body>${body}</body></html>`)}"></iframe>`;

  /** 스폰서 추가: 5단계 창 (상품 → 광고주 → 기간·금액 → 카드 내용 → 확인). 저장하면 견적 보냄 단계로 만들고 상세 화면의 소재 탭으로 */
  function spWizard(l, pre = {}) {
    const W = { step: 0, tier: pre.tier || 'premium', slot: pre.slot || '', start: pre.start || kday(), months: 1, writing: 'ours', advertiser: '', agency: '', contact_name: '', contact_email: '', title: '', teaser: '', amount: null, stage: 'quote' };
    const names = ['상품', '광고주', '기간·금액', '카드 내용', '확인'];
    const months = () => W.tier === 'premium' ? 6 : W.months, end = () => spEnd(W.start, months()), price = () => spPrice(W.tier, months(), W.writing);
    const left = tier => { const b = { tier, slot: W.slot, start: W.start, end: spEnd(W.start, tier === 'premium' ? 6 : W.months) }, cap = SP_CAP[spRank(tier)];
      if (tier !== 'premium' && !W.slot) return `카테고리마다 ${cap}칸`;
      const n = cap - spTaken(l, b).length; return tier === 'premium' ? `${+W.start.slice(5, 7)}월 ${Math.max(0, n)}편 남음` : `${CAT[W.slot]} ${Math.max(0, n)}칸 남음`; };
    const full = () => spTaken(l, { tier: W.tier, slot: W.slot, start: W.start, end: end() }).length >= SP_CAP[spRank(W.tier)];
    const lab = (t, inner, hint = '') => `<label>${t}${inner}${hint ? `<small class="muted" style="font-weight:400">${hint}</small>` : ''}</label>`;
    const body = () => {
      if (W.step === 0) return `<div class="wiz-pick">${['premium', 'standard', 'basic'].map(k => `<label><input type="radio" name="wt" value="${k}" ${W.tier === k ? 'checked' : ''}><b>${SP_TIER[k][0]}</b><span class="pr">${won(SP_RATE[k].now)} <span class="muted" style="font-weight:400">/ ${SP_RATE[k].unit}</span></span><small>${esc(SP_RATE[k].inc[0])} · ${esc(left(k))}</small></label>`).join('')}</div>
        ${lab('카테고리 *', `<select id="wSlot"><option value="">고르기</option>${Object.entries(CAT).map(([k, t]) => `<option value="${k}" ${W.slot === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`, '광고 카드가 보일 카테고리 탭')}`;
      if (W.step === 1) return `${lab('광고주 *', `<input id="wAdv" maxlength="60" value="${esc(W.advertiser)}" placeholder="브랜드명">`, "광고에 'OO 제공'으로 보여요")}${lab('대행사', `<input id="wAg" value="${esc(W.agency)}">`)}<div class="row2">${lab('담당자', `<input id="wCn" value="${esc(W.contact_name)}">`)}${lab('담당자 메일', `<input id="wCe" type="email" value="${esc(W.contact_email)}">`)}</div>`;
      if (W.step === 2) return `<div class="row2">${lab('시작일 *', `<input id="wStart" type="date" value="${esc(W.start)}">`)}${W.tier === 'premium' ? lab('종료일', `<input disabled value="${end()}">`, '스폰서 글은 6개월') : lab('기간', `<select id="wMon">${[1, 3, 6, 12].map(n => `<option value="${n}" ${W.months === n ? 'selected' : ''}>${n}개월${n >= 3 ? ' (한 달 무료)' : ''}</option>`).join('')}</select>`, `종료일 ${end()}`)}</div>
        ${W.tier === 'premium' ? lab('원고', `<select id="wWr"><option value="ours" ${W.writing === 'ours' ? 'selected' : ''}>또래픽이 작성 (${won(SP_RATE.premium.now)})</option><option value="theirs" ${W.writing === 'theirs' ? 'selected' : ''}>원고 받음 (${won(SP_RATE.premium.alt)})</option></select>`) : ''}
        ${lab('금액 (원)', `<input id="wAmt" type="number" min="0" step="1000" value="${W.amount ?? price()}">`, `가격표대로면 ${won(price())} · 부가세 별도. 다르게 받으면 고쳐요`)}
        ${full() ? `<p class="err">이 자리는 이미 꽉 찼어요 (${esc(left(W.tier))}). 날짜나 카테고리를 바꾸거나, 그대로 저장하고 자리가 나면 게시하세요.</p>` : ''}`;
      if (W.step === 3) return `${lab('카드 제목 *', `<input id="wTitle" maxlength="120" value="${esc(W.title)}" placeholder="예: 겨울 가습기 비교">`, '사이트에서는 앞에 [광고]가 붙어요')}${lab('카드 부제 (80자)', `<input id="wTeaser" maxlength="80" value="${esc(W.teaser)}" placeholder="예: 초음파·가열식 7개 비교">`)}<p class="muted" style="font-size:13px;margin:0">상품·사진·소개는 저장한 뒤 상세 화면의 소재 탭에서 채워요. 바로 미리보기가 보여요.</p>`;
      return `<div class="kv2">${[['상품', SP_TIER[W.tier][0] + ' · ' + (CAT[W.slot] || '')], ['광고주', W.advertiser + (W.agency ? ' · ' + W.agency : '')], ['카드 제목', '[광고] ' + W.title], ['기간', `${W.start} ~ ${end()}`], ['금액', won(W.amount ?? price()) + ' (부가세 별도)']].map(([a, b]) => `<div><span>${a}</span><span>${esc(b)}</span></div>`).join('')}</div>
        ${lab('저장할 단계', `<select id="wStage"><option value="quote" ${W.stage === 'quote' ? 'selected' : ''}>견적 보냄 (답 기다림)</option><option value="review" ${W.stage === 'review' ? 'selected' : ''}>문의 (아직 견적 전)</option><option value="confirmed" ${W.stage === 'confirmed' ? 'selected' : ''}>계약함 · 입금 기다림</option></select>`)}
        <label class="aido" style="flex-direction:row;align-items:center;gap:8px;font-weight:500"><input type="checkbox" id="wOk"> 건강기능식품·의약품·도박·대출이 아니고, [광고] 표시를 광고주가 알고 있어요</label>`;
    };
    openDrawer(`<h2 style="margin:0 0 16px">스폰서 추가</h2><div class="wiz-steps" id="wSteps"></div><div id="wBody"></div><p class="err" id="wErr"></p><div class="wiz-foot"><span class="l" id="wN"></span><button type="button" class="btn" id="wPrev">이전</button><button type="button" class="btn primary" id="wNext">다음</button></div>`, { modal: true });
    const paint = back => {
      $('#wSteps').innerHTML = names.map((n, i) => `<span class="${i === W.step ? 'on' : i < W.step ? 'dn' : ''}">${n}</span>`).join('');
      $('#wBody').innerHTML = `<div class="wiz-body ${back ? 'back' : ''}">${body()}</div>`; $('#wErr').textContent = '';
      $('#wPrev').style.visibility = W.step ? 'visible' : 'hidden'; $('#wNext').textContent = W.step === 4 ? '저장하고 소재 채우기' : '다음'; $('#wN').textContent = `${W.step + 1} / 5`;
      $$('#wBody input[name=wt]').forEach(x => x.onchange = () => { W.tier = x.value; W.amount = null; paint(); });
      $('#wSlot') && ($('#wSlot').onchange = e => { W.slot = e.target.value; paint(); });
      ['#wMon', '#wWr', '#wStart'].forEach(id => $(id) && ($(id).onchange = e => { if (id === '#wMon') W.months = +e.target.value; if (id === '#wWr') W.writing = e.target.value; if (id === '#wStart') W.start = e.target.value; W.amount = null; paint(); }));
      $('#wAmt') && ($('#wAmt').oninput = e => { W.amount = e.target.value === '' ? null : +e.target.value; });
    };
    const need = (ok, msg) => { if (!ok) $('#wErr').textContent = msg; return ok; };
    $('#wPrev').onclick = () => { if (W.step) { W.step--; paint(true); } };
    $('#wNext').onclick = async () => {
      if (W.step === 0 && !need(W.slot, '카테고리를 골라 주세요')) return;
      if (W.step === 1) { W.advertiser = $('#wAdv').value.trim(); W.agency = $('#wAg').value.trim(); W.contact_name = $('#wCn').value.trim(); W.contact_email = $('#wCe').value.trim(); if (!need(W.advertiser, '광고주를 넣어 주세요')) return; }
      if (W.step === 2 && !need(/^\d{4}-\d{2}-\d{2}$/.test(W.start), '시작일을 넣어 주세요')) return;
      if (W.step === 3) { W.title = $('#wTitle').value.trim(); W.teaser = $('#wTeaser').value.trim(); if (!need(W.title, '카드 제목을 넣어 주세요')) return; }
      if (W.step < 4) { W.step++; paint(); return; }
      W.stage = $('#wStage').value;
      if (!need($('#wOk').checked, '확인 칸을 체크해 주세요')) return;
      const b = { advertiser: W.advertiser, agency: W.agency, contact_name: W.contact_name, contact_email: W.contact_email, tier: W.tier, slot: W.slot, start: W.start, end: end(), months: String(months()), writing: W.writing, amount: W.amount ?? price(), title: W.title, teaser: W.teaser, stage: W.stage, paid: false, checks: {}, items: [] };
      $('#wNext').disabled = true;
      try {
        b.slug = await spNewSlug(b, new Set(l.map(x => x.slug).filter(Boolean)));
        const r = await POST('/api/admin/sponsors', b);
        SPF.tab = 'm'; SPF.stage = spPipe(b); toast('추가했어요. 소재를 채우면 미리보기가 바로 보여요');
        $('#drawer').hidden = true; location.replace(r && r.id ? '#/sponsor/' + r.id : '#/sponsors'); // 창을 연 기록 자리를 상세 화면으로 바꿈 (뒤로 가기가 꼬이지 않게)
      } catch (err) { $('#wNext').disabled = false; $('#wErr').textContent = '저장 실패: ' + err.message; }
    };
    paint();
  }
  async function sponsorCard(v) { // 대시보드 맨 위 한 줄 (게시 중·예약·미입금이 있을 때만)
    let l; try { l = await GET('/api/admin/sponsors'); } catch { return; }
    if (!v.isConnected) return;
    const live = l.filter(s => ['게시 중', '종료 임박'].includes(spStatus(s)[0])), soon = live.map(spLeft).sort((a, b) => a - b)[0];
    const unpaid = l.filter(s => !['stopped', 'review', 'quote'].includes(s.stage) && !s.paid).reduce((t, s) => t + (+s.amount || 0), 0);
    const plan = l.filter(s => spStatus(s)[0] === '게시 예약').length;
    if (!live.length && !plan && !unpaid) return;
    v.insertAdjacentHTML('afterbegin', `<a class="card" href="#/sponsors" style="display:block;margin-bottom:16px;text-decoration:none;border-left:2px solid var(--brand)"><b>스폰서</b> · 게시 중 ${live.length}건${live.length ? ` · 가장 빠른 종료 D-${soon}` : ''}${plan ? ` · 게시 예약 ${plan}건` : ''} · 미입금 ${won(unpaid)}</a>`);
  }

  // 스폰서 화면 네 개 (2027-01-02 시안 3): 진행 현황(목록) · 상세(#/sponsor/아이디) · 구좌 현황 · 가격표. 데이터 읽기와 추가/수정 폼은 같이 씀
  const SPF = { stage: '' };
  VIEWS.sponsors = v => spView(v, 'list');
  VIEWS.sponsor = (v, id) => spView(v, 'detail', id);
  VIEWS.spslots = v => spView(v, 'slots');
  VIEWS.sprate = v => spView(v, 'rate');
  const spView = async (v, mode, arg) => {
    const [l, ss] = await Promise.all([GET('/api/admin/sponsors'), mode === 'list' || mode === 'detail' ? GET('/api/admin/sponsor-stats?days=90').catch(e => ({ stats: {}, err: e.message })) : { stats: {} }]), w = canW('revenue');
    const spSt = x => (ss.stats || {})[x.slug] || { impressions: 0, clicks: 0, card: 0, items: {} };
    l.sort((a, b) => spStatus(a)[2] - spStatus(b)[2] || String(a.end || '9').localeCompare(String(b.end || '9')));
    const st = l.map(spStatus), live = l.filter((s, i) => ['게시 중', '종료 임박'].includes(st[i][0]));
    const unpaid = l.filter(s => s.stage !== 'stopped' && s.stage !== 'review' && s.stage !== 'quote' && !s.paid).reduce((t, s) => t + (+s.amount || 0), 0);
    const year = kday().slice(0, 4), paidY = l.filter(s => s.paid && String(s.paid_at || '').startsWith(year)).reduce((t, s) => t + (+s.amount || 0), 0);
    const soon = live.map(spLeft).sort((a, b) => a - b)[0];
    const dupSlug = new Set(l.map(s => s.slug).filter((x, i, a) => x && a.indexOf(x) !== i));
    const bucket = k => l.filter(s => spPipe(s) === k), sumB = k => bucket(k).reduce((t, s) => t + (+s.amount || 0), 0);
    NAV_BADGE['스폰서'] = bucket('pay').length + bucket('ask').length || ''; renderNav('스폰서'); slide($('#nav'), 'nav', false);
    const tierName = s => (SP_TIER[s.tier || ''] || SP_TIER[''])[0];
    const copyTpl = async () => {
      try { await navigator.clipboard.writeText(SP_TEMPLATE); toast('회신 양식을 복사했어요. {담당자}만 바꿔서 쓰세요'); }
      catch { openDrawer(`<h2>회신 양식</h2><p class="muted">복사가 막혀 있어요. 아래를 직접 복사하세요.</p><textarea rows="24" style="width:100%">${esc(SP_TEMPLATE)}</textarea>`); }
    };
    const spShow = (host, h) => host ? (host.innerHTML = h) : openDrawer(h, { modal: true });
    const heroActs = `<button type="button" class="btn" id="spTpl">견적 회신 양식 복사</button>${w ? '<button type="button" class="btn primary" id="spAdd">스폰서 추가</button>' : ''}`;
    // 스폰서 추가/수정 새 창 (2026-12-31, 피그마 '또래픽 어드민 스폰서 화면' v2): ①계약 ②광고 상품·노출 ③상품 ④소개 페이지 ⑤미리보기·게시
    const open = (s0, host) => {
      const s = s0 ? { ...s0 } : { stage: 'review', checks: {}, tier: 'basic', months: '1' };
      if (!s.tier) s.tier = 'premium'; // 예전 단건 기획전 → Premium
      const ck = s.checks || {}, dis = w ? '' : ' disabled';
      let items = spItems(s.items).map(x => ({ ...x, price: x.price || '', deal_off: x.deal_off || '' }));
      if (!items.length) items = [{ name: '', price: '', image: '', url: '', intro: '', memo: '', model: '', checked: '', deal_off: '', deal_until: '', deal_code: '', others: '' }];
      const sec = (n, title, desc, inner, cls = '') => `<section class="card sp-sec ${cls}" style="margin:0 0 16px;padding:16px 20px"><div style="display:flex;gap:8px;align-items:center;margin-bottom:12px"><b style="width:28px;height:28px;border-radius:50%;background:var(--ink);color:var(--panel);display:grid;place-items:center;font-size:13px">${n}</b><div><b style="font-size:14px">${title}</b><div class="muted" style="font-size:12px">${desc}</div></div></div><div class="form" style="margin:0">${inner}</div></section>`;
      const sel = (name, opts, v) => `<select name="${name}"${dis}>${opts.map(([k, t]) => `<option value="${k}"${String(v ?? '') === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
      const months = s.months || (s.start && s.end ? '' : '1');
      const tierCard = k => `<label class="sp-tier" style="display:block;padding:12px 16px;border-radius:12px;border:${s.tier === k ? '2px solid var(--brand)' : '1px solid var(--line)'};cursor:pointer"><input type="radio" name="tier" value="${k}"${s.tier === k ? ' checked' : ''}${dis} style="margin-right:8px"><b>${SP_TIER[k][0]}</b> <span class="muted">· 상품 ${SP_TIER[k][1]}개까지</span><div class="muted" style="font-size:12px;margin-top:4px">${SP_TIER[k][3]}</div></label>`;
      spShow(host, `<h2 class="sp-h" style="margin:0 0 4px">${s.id ? '스폰서 수정' : '스폰서 추가'}</h2>
        <div class="row sp-jump" style="gap:8px;margin:0 0 16px;flex-wrap:wrap">${['① 계약', '② 광고 상품·노출', '③ 상품', '④ 검색용 페이지', '⑤ 미리보기·게시'].map((t, i) => `<a class="btn sm" href="#sps${i + 1}" data-jump="sps${i + 1}">${t}</a>`).join('')}</div>
        <form id="spf" style="display:block">
        <div id="sps1">${sec(1, '계약', '누구랑, 얼마에, 몇 개월 하기로 했는지. 사장님만 보여요', `
          <label>광고주 * <span class="muted">(광고에 'OO 제공'으로 보여요)</span><input name="advertiser" maxlength="60" value="${esc(s.advertiser)}" placeholder="브랜드명"${dis}></label>
          <label>대행사<input name="agency" value="${esc(s.agency)}"${dis}></label>
          <label>담당자<input name="contact_name" value="${esc(s.contact_name)}"${dis}></label>
          <label>담당자 메일<input name="contact_email" type="email" value="${esc(s.contact_email)}"${dis}></label>
          <label>단계${sel('stage', Object.entries(SP_STAGE), s.stage)}</label>
          <label>원고${sel('writing', [['ours', '또래픽이 작성'], ['theirs', '원고 받음']], s.writing === 'theirs' ? 'theirs' : 'ours')}</label>
          <label>금액 (원)<input name="amount" type="number" min="0" step="1000" value="${esc(s.amount || '')}"${dis}></label>
          <label>지급 방식<input name="pay_method" value="${esc(s.pay_method)}" placeholder="예: 발행 후 7일, 세금계산서"${dis}></label>
          <label>입금일<input name="paid_at" type="date" value="${esc(s.paid_at)}"${dis}></label>
          <label>입금 여부${sel('paid', [['', '입금 전'], ['1', '입금 받음']], s.paid ? '1' : '')}</label>
          <label>광고 노출 개월${sel('months', [['1', '1개월'], ['3', '3개월'], ['6', '6개월'], ['12', '12개월'], ['', '직접 (종료일 입력)']], months)}</label>
          <label>시작일 *<input name="start" type="date" value="${esc(s.start)}"${dis}></label>
          <label>종료일 <span class="muted">(이날까지 보이고 다음 날 자동으로 내려가요)</span><input name="end" type="date" value="${esc(s.end)}"${dis}></label>
          <details class="full"><summary class="muted" style="cursor:pointer">문의 확인 체크 (회신 양식의 확인 요청) · ${SP_CHECKS.filter(([k]) => ck[k]).length} / ${SP_CHECKS.length}</summary>${SP_CHECKS.map(([k, t]) => `<label class="aido full"><input type="checkbox" name="ck_${k}"${ck[k] ? ' checked' : ''}${dis}> ${esc(t)}</label>`).join('')}</details>`)}</div>
        <div id="sps2">${sec(2, '광고 상품과 노출', '카테고리 탭 순위 위에 기획전 카드 모양으로 들어가요', `
          <div class="full" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px">${tierCard('basic')}${tierCard('standard')}${tierCard('premium')}</div>
          <label>카테고리 *<select name="slot"${dis}><option value="">고르기</option>${Object.entries(CAT).map(([k, t]) => `<option value="${k}"${s.slot === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
          <label>카드 제목 *<input name="title" maxlength="120" value="${esc(s.title)}" placeholder="예: 부모님 설 건강 선물"${dis}></label>
          <label class="full">카드 부제 (80자)<input name="teaser" maxlength="80" value="${esc(s.teaser)}" placeholder="예: 50대가 많이 찾는 건강 선물 세트"${dis}></label>
          <div class="full" style="background:var(--chip);border-radius:8px;padding:8px 12px"><b style="font-size:12px">기획전 주소 (자동 생성, 고칠 수 없음)</b>
            <div class="row" style="gap:8px;margin-top:8px"><input readonly id="spLink" value="${s.slug ? 'https://ttorae.com/guide/' + esc(s.slug) + '.html' : '저장하면 자동으로 만들어져요'}" style="flex:1">${s.slug ? '<button type="button" class="btn sm" id="spCopy">복사</button>' : ''}</div>
            <div class="muted" style="font-size:12px;margin-top:8px">처음 저장할 때 계약 정보와 무작위 값을 섞어 알아볼 수 없는 코드로 만들고, 겹치면 다시 만들어요. 한 번 정해지면 안 바뀌어서 광고주에게 보낸 링크가 안 깨져요. 모든 등급에 이 주소로 검색용 상품 페이지가 생겨요.</div></div>`)}</div>
        <div id="sps3">${sec(3, '상품', '＋ 상품 추가로 늘려요. ↑↓로 순서를 바꿔요', `<div class="full" id="spItems"></div>${w ? '<button type="button" class="btn full" id="spAddItem" style="border-style:dashed;justify-content:center">＋ 상품 추가</button>' : ''}`)}</div>
        <div id="sps4">${sec(4, '검색용 상품 페이지', '모든 등급에 만들어져요. 구글·네이버·AI 검색이 읽는 페이지예요. 흐린 칸은 Premium 만 써요', `
          <label class="full sp-high">대표 이미지 주소 (https 또는 /assets/sponsor/파일)<input name="hero" value="${esc(s.hero)}" placeholder="https://브랜드.com/대표사진.jpg (가로로 긴 사진)"${dis}></label>
          <label class="full">요약 (페이지 위쪽 한 줄, 검색 결과 설명)<input name="description" maxlength="300" value="${esc(s.description)}" placeholder="예: 60대 부모님께 드리기 좋은 홍삼 스틱이에요. 하루 섭취량과 한 달 비용을 정리했어요. (30~80자)"${dis}></label>
          <label class="full">소개 (150자 이상. 실제로 확인한 내용, 누구에게 맞는지)<textarea name="intro" rows="4" maxlength="1200" style="width:100%" placeholder="무엇인지 → 누구에게 맞는지 → 직접 확인한 점 순서로 3~5문장. 예: 물 없이 바로 먹는 스틱형 홍삼이에요. 알약을 삼키기 어려운 분에게 맞아요. 한 상자에 30개라 한 달 분량이에요."${dis}>${esc(s.intro)}</textarea></label>
          <label class="full sp-high">사진 (한 줄에 주소 하나, 6장까지. 소개 아래에 들어가요)<textarea name="photos" rows="3" style="width:100%" placeholder="https://브랜드.com/사진1.jpg&#10;https://브랜드.com/사진2.jpg"${dis}>${esc(s.photos)}</textarea></label>
          <label class="full">고를 때 볼 점 (한 줄에 하나)<textarea name="points" rows="3" style="width:100%" placeholder="하루에 몇 포 먹는지&#10;한 포에 든 홍삼 농축액 양"${dis}>${esc(s.points)}</textarea></label>
          <label class="full">주의할 점 (한 줄에 하나)<textarea name="cautions" rows="2" style="width:100%" placeholder="약을 드시는 분은 먼저 의사와 상의하세요"${dis}>${esc(s.cautions)}</textarea></label>
          <label class="full">질문과 답 (한 줄에 '질문 | 답'. 실제로 받은 질문만. Basic 3개, Standard 5개, Premium 10개)<textarea name="faq" rows="3" maxlength="2000" style="width:100%" placeholder="선물 포장이 되나요? | 네, 쇼핑백을 함께 보내드려요&#10;유통기한은요? | 만든 날부터 24개월이에요"${dis}>${esc(s.faq)}</textarea></label>
          <details class="full sp-high"><summary class="muted" style="cursor:pointer">추가 본문 (선택, 마크다운)</summary><textarea name="body" rows="8" style="width:100%"${dis}>${esc(s.body)}</textarea><div class="muted" style="font-size:12px">## 소제목, - 목록, **굵게**, [글자](주소). 바깥 링크는 자동으로 광고 링크(sponsored)</div></details>`)}</div>
        <div id="sps5">${sec(5, '미리보기하고 게시', '저장하지 않아도 입력한 대로 바뀌어요. 실제 사이트에는 안 나가요', `<div class="full" id="spPrev"></div><div class="full" id="spCheck"></div><label class="full">메모 (사장님만)<textarea name="memo" rows="2" style="width:100%"${dis}>${esc(s.memo)}</textarea></label>`)}</div>
        <p class="err" id="spErr"></p>
        ${w ? `<div class="sp-foot-bar" style="position:sticky;bottom:-22px;background:var(--panel);border-top:1px solid var(--line);margin:0 -24px -24px;padding:12px 24px;display:flex;gap:8px;align-items:center">${s.id ? '<button type="button" class="btn danger" id="spDel">삭제</button>' : ''}<span style="flex:1"></span><button type="button" class="btn" data-close>취소</button><button class="btn" data-save="keep">저장</button><button class="btn primary" data-save="publish">게시 승인하고 저장</button></div>` : ''}
        </form>`);
      const f = $('#spf');
      $$('[data-jump]').forEach(a => a.onclick = e => { e.preventDefault(); $('#' + a.dataset.jump).scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      $('#spCopy') && ($('#spCopy').onclick = () => navigator.clipboard.writeText($('#spLink').value).then(() => toast('주소를 복사했어요')));
      const tier = () => SP_TIER[(f.querySelector('[name=tier]:checked') || {}).value || 'basic'];
      const readItems = () => $$('#spItems .sp-item').map(r => Object.fromEntries($$('[data-k]', r).map(n => [n.dataset.k, n.value])));
      const drawItems = () => {
        const max = tier()[1];
        $('#spItems').innerHTML = items.map((it, i) => { const im = spImg(it.image); return `<div class="sp-item" style="display:grid;grid-template-columns:96px 1fr auto;gap:12px;padding:12px;border:1px solid var(--line);border-radius:12px;margin:0 0 8px${i >= max ? ';opacity:.45' : ''}">
          <div><div class="muted" style="font-size:12px;font-weight:700;margin-bottom:8px">${i + 1}번${i >= max ? ' (넘침)' : ''}</div><div class="sp-thumb" style="width:96px;height:96px;border-radius:8px;background:var(--chip) center/cover no-repeat${im ? `;background-image:url('${esc(im)}')` : ''};display:grid;place-items:center;font-size:12px;color:var(--ink3)">${im ? '' : '이미지 주소<br>넣으면 보여요'}</div></div>
          <div class="form" style="margin:0">
            <label>상품명 *<input data-k="name" value="${esc(it.name)}" placeholder="예: 브랜드A 홍삼 스틱 30포"${dis}></label>
            <label>가격 (원)<input data-k="price" type="number" min="0" step="100" value="${esc(it.price)}" placeholder="39000 (숫자만, 할인 전 판매가)"${dis}></label>
            <label class="full">구매 링크 * (https, Basic·Standard 는 상품을 누르면 여기로 바로 가요)<input data-k="url" value="${esc(it.url)}" placeholder="https://"${dis}></label>
            <label class="full">이미지 주소 (https 또는 /assets/sponsor/파일)<input data-k="image" value="${esc(it.image)}" placeholder="https://브랜드.com/상품.jpg (정사각형)"${dis}></label>
            <label class="full">소개<textarea data-k="intro" rows="2" style="width:100%" placeholder="이 상품만의 특징 1~2문장"${dis}>${esc(it.intro)}</textarea></label>
            <label class="full">요약 메모 (목록·카드에 한 줄)<input data-k="memo" maxlength="80" value="${esc(it.memo)}" placeholder="예: 물 없이 먹는 한 달 분량"${dis}></label>
            <label>모델명·규격<input data-k="model" maxlength="80" value="${esc(it.model)}" placeholder="예: A-100, 60정 2병"${dis}></label>
            <label>가격 확인한 날<input data-k="checked" type="date" value="${esc(it.checked)}"${dis}></label>
            <details class="full"${it.deal_off || it.others ? ' open' : ''}><summary class="muted" style="cursor:pointer">할인·가격 비교 (받은 것이 있을 때만)</summary><div class="form" style="margin:8px 0 0">
              <label>또래픽 링크 할인 금액 (원)<input data-k="deal_off" type="number" min="0" step="100" value="${esc(it.deal_off)}" placeholder="3000 (깎아 주는 금액)"${dis}></label>
              <label>할인 마지막 날<input data-k="deal_until" type="date" value="${esc(it.deal_until)}"${dis}></label>
              <label>쿠폰 코드<input data-k="deal_code" maxlength="30" value="${esc(it.deal_code)}" placeholder="예: TTORAE3000 (없으면 비워요)"${dis}></label>
              <label class="full">다른 판매처 가격 (한 줄에 '판매처 | 가격', 2곳 이상, 모두 배송비 포함 같은 상품)<textarea data-k="others" rows="3" style="width:100%" placeholder="쿠팡 | 39000&#10;네이버쇼핑 | 38500"${dis}>${esc(it.others)}</textarea></label>
            </div></details>
            <div class="muted full" style="font-size:12px" data-claim></div>
          </div>
          ${w ? `<div style="display:flex;flex-direction:column;gap:8px"><button type="button" class="btn sm" data-mv="-1" data-i="${i}" aria-label="위로">↑</button><button type="button" class="btn sm" data-mv="1" data-i="${i}" aria-label="아래로">↓</button><button type="button" class="btn sm danger" data-rm="${i}">삭제</button></div>` : '<span></span>'}
        </div>`; }).join('');
        $('#spAddItem') && ($('#spAddItem').textContent = `＋ 상품 추가 (${items.length} / ${max})`);
      };
      const read = () => {
        const b = Object.fromEntries([...new FormData(f)].filter(([k]) => !k.startsWith('ck_')));
        b.paid = b.paid === '1'; b.amount = +b.amount || 0; b.items = spItems(readItems(), 10);
        b.checks = Object.fromEntries(SP_CHECKS.map(([k]) => [k, !!(f['ck_' + k] && f['ck_' + k].checked)]));
        return b;
      };
      const spOver = (b, id) => spTaken(l, b, id).filter(x => x.stage === 'publish'); // 게시 승인한 것만 자리를 막음 (견적·입금 대기는 구좌 현황에만 표시)
      const capOf = b => SP_CAP[spRank(b.tier)], placeOf = b => spRank(b.tier) === 3 ? `${String(b.start).slice(5, 7)}월 스폰서 글` : `${CAT[b.slot] || b.slot} ${(SP_TIER[b.tier] || SP_TIER[''])[0]}`;
      const pageOf = b => { // 사이트에 실제로 나가는 칸만 (server/lib/sponsored.js TIERS)
        const t = SP_TIER[b.tier] || SP_TIER.basic, n = { 1: 3, 3: 5 }[t[1]] || 10;
        return { ...b, items: b.items.slice(0, t[1]), ...(t[2] ? {} : { body: '', hero: '', photos: '' }), faq: String(b.faq || '').split(/\r?\n/).filter(x => x.trim()).slice(0, n).join('\n') };
      };
      const check = b => {
        const t = SP_TIER[b.tier] || SP_TIER.basic, out = [];
        const miss = [['advertiser', '광고주'], ['start', '시작일'], ['end', '종료일'], ['slot', '카테고리'], ['title', '카드 제목']].filter(([k]) => !String(b[k] || '').trim()).map(x => x[1]);
        if (!b.items.length) miss.push('상품 1개 이상');
        if (!t[2] && b.items.some(x => !x.url)) miss.push('상품마다 구매 링크(https)');
        if (t[2] && !String(b.intro || '').trim() && !String(b.body || '').trim()) miss.push('소개');
        if (miss.length) out.push(['bad', '게시 승인하려면 필요해요: ' + miss.join(', ')]); else out.push(['ok', '필수 칸 다 채움']);
        if (readItems().filter(x => String(x.name || '').trim()).length > t[1]) out.push(['bad', `${t[0]}은 상품 ${t[1]}개까지예요`]);
        if (b.start && b.end && b.end < b.start) out.push(['bad', '종료일이 시작일보다 빨라요']);
        const over = b.slot && b.start && b.end ? spOver(b, s.id) : [];
        if (over.length >= capOf(b)) out.push(['bad', `${placeOf(b)} 자리가 이 기간에 꽉 찼어요 (${over.length}/${capOf(b)}, 마감). 대기로 저장해 두세요`]);
        else if (b.slot && b.start && b.end) out.push(['ok', `같은 기간 ${placeOf(b)} ${over.length}/${capOf(b)}, 게시 가능`]);
        if (window.TPSlot && b.items.length) { // 검색 준비 점수: 부족해도 광고는 게시되고, 검색에만 안 올림
          const rd = window.TPSlot.ready(pageOf(b)), no = rd.list.filter(c => !c.ok).map(c => c.label + (c.need ? ' (필수)' : ''));
          out.push([rd.index ? 'ok' : 'warn', `검색 준비 ${rd.score}/10 · ${rd.index ? '검색 공개 대상이에요' : '아직 검색에 안 올라가요 (광고 카드는 게시돼요)'}${no.length ? '. 빠진 칸: ' + no.join(', ') : ''}`]);
        }
        if (b.stage !== 'review' && !b.paid) out.push(['warn', '입금 전이에요 (게시는 가능)']);
        return out;
      };
      const preview = () => {
        const b = read(), t = SP_TIER[b.tier] || SP_TIER.basic, d = window.TPSlot ? window.TPSlot.today() : '';
        $$('.sp-high', f).forEach(n => { n.style.opacity = t[2] ? '' : '.45'; });
        const x = { ...b, slug: s.slug || 'preview', advertiser: b.advertiser || '(광고주)', title: b.title || '(카드 제목)', items: b.items.slice(0, t[1]), start: d, end: d, direct: !t[2] };
        if (window.TPSlot) {
          const T = window.TPSlot, px = pageOf(x), its = px.items.map(i => { const c = T.claim(i); return c ? { ...i, claim: c.text, claim_until: c.until } : i; });
          const note = t[2] ? `이 글은 ${esc(x.advertiser)}로부터 원고료를 받아 작성한 광고입니다.` : `이 페이지는 ${esc(x.advertiser)}로부터 광고비를 받고 올린 광고입니다.`;
          const pg = `<main class="art"><p style="background:#fff7e6;border:1px solid #ffd591;border-radius:12px;padding:10px 14px;font-size:14px"><b>광고</b> ${note}</p><h1>[광고] ${esc(T.headline(px))}</h1><style>${T.PAGE_CSS}</style>${T.page(px, '/')}${String(px.body || '').trim() ? '<p style="color:#888">(추가 본문은 저장하면 사이트에서 마크다운으로 보여요)</p>' : ''}</main>`;
          const box = (title, html, css, h) => `<b style="font-size:13px;display:block;margin-top:8px">${title}</b>${spFrame(html, css, h)}`;
          $('#spPrev').innerHTML = box(`카테고리 탭 카드 ${b.slot ? '· ' + esc(CAT[b.slot] || '') : ''}`, T.html(x, '/'), '/assets/css/app.css', 190)
            + (t[2] ? '' : box('카드를 누르면: 오른쪽 상품 목록', T.panel({ ...x, items: its }, '/'), '/assets/css/app.css', 300))
            + box(t[2] ? '카드를 누르면: 상품 페이지 (검색에도 이 페이지가 나와요)' : '검색용 상품 페이지', pg, '/assets/css/site.css', 420);
          $$('#spItems .sp-item').forEach((r, i) => {
            const el = r.querySelector('[data-claim]'), c = T.claim(spItems([readItems()[i]])[0]);
            if (el) el.textContent = c ? '사이트 문구: ' + c.text : '가격 문구는 근거가 있을 때만 나와요. 할인은 금액과 마지막 날, 비교는 확인한 날(7일 안)과 판매처 2곳 이상이 필요해요';
          });
        }
        $('#spCheck').innerHTML = check(b).map(([c, m]) => `<div style="font-size:12px;font-weight:600;color:var(--${c === 'ok' ? 'ok' : c === 'warn' ? 'warn' : 'bad'})">${c === 'ok' ? '✓' : '!'} ${esc(m)}</div>`).join('');
      };
      drawItems(); preview();
      let pT; const later = () => { clearTimeout(pT); pT = setTimeout(preview, 250); };
      f.addEventListener('input', e => { if (e.target.closest('.sp-item')) { items = readItems(); if (e.target.dataset.k === 'image') { const r = e.target.closest('.sp-item'), box = r.querySelector('.sp-thumb'), im = spImg(e.target.value); if (box) { box.style.backgroundImage = im ? `url('${im.replace(/'/g, '')}')` : ''; box.innerHTML = im ? '' : '이미지 주소<br>넣으면 보여요'; } } } later(); });
      f.addEventListener('change', e => {
        if (e.target.name === 'tier') { $$('.sp-tier', f).forEach(c => { c.style.border = c.querySelector('input').checked ? '2px solid var(--brand)' : '1px solid var(--line)'; }); items = readItems(); drawItems(); }
        if ((e.target.name === 'months' || e.target.name === 'start') && f.months.value && f.start.value) f.end.value = spEnd(f.start.value, +f.months.value);
        if (e.target.name === 'end') f.months.value = '';
        preview();
      });
      if (!w) return;
      $('#spAddItem').onclick = () => { items = readItems(); if (items.length >= tier()[1]) { $('#spErr').textContent = `${tier()[0]}은 상품 ${tier()[1]}개까지예요`; return; } items.push({ name: '', price: '', image: '', url: '', intro: '', memo: '', model: '', checked: '', deal_off: '', deal_until: '', deal_code: '', others: '' }); drawItems(); preview(); };
      $('#spItems').addEventListener('click', e => {
        const mv = e.target.closest('[data-mv]'), rm = e.target.closest('[data-rm]'); if (!mv && !rm) return;
        items = readItems();
        if (rm) { items.splice(+rm.dataset.rm, 1); if (!items.length) items.push({ name: '', price: '', image: '', url: '', intro: '', memo: '', model: '', checked: '', deal_off: '', deal_until: '', deal_code: '', others: '' }); }
        if (mv) { const i = +mv.dataset.i, j = i + +mv.dataset.mv; if (j >= 0 && j < items.length) [items[i], items[j]] = [items[j], items[i]]; }
        drawItems(); preview();
      });
      let how = 'keep';
      $$('[data-save]', f).forEach(bt => bt.onclick = () => { how = bt.dataset.save; });
      f.onsubmit = async e => {
        e.preventDefault();
        const b = read(); if (how === 'publish') b.stage = 'publish';
        const t = SP_TIER[b.tier] || SP_TIER.basic, errs = [];
        if (readItems().filter(x => String(x.name || '').trim()).length > t[1]) errs.push(`${t[0]}은 상품 ${t[1]}개까지예요`);
        if (b.start && b.end && b.end < b.start) errs.push('종료일이 시작일보다 빨라요');
        if (b.stage === 'publish' && b.slot && b.start && b.end && spOver(b, s.id).length >= capOf(b)) { // 칸 마감 → 대기로 저장할지 묻기
          if (!confirm(`${placeOf(b)} 자리가 이 기간에 ${capOf(b)}개로 꽉 찼어요. 대기로 저장할까요? 자리가 나면 다시 열어서 게시 승인하면 돼요.`)) return;
          b.stage = 'waiting';
        }
        if (b.stage === 'publish') for (const [c, m] of check(b)) if (c === 'bad') errs.push(m);
        if (b.paid && !b.paid_at) b.paid_at = kday();
        if (errs.length) { $('#spErr').textContent = errs.join(' · '); $('#spErr').scrollIntoView({ block: 'center' }); return; }
        try {
          b.slug = s.slug || await spNewSlug(b, new Set(l.map(x => x.slug).filter(Boolean))); // 한 번 정한 주소는 그대로
          if (b.stage === 'publish' && s.stage !== 'publish' && !confirm(`'${b.title}'을(를) ${b.start}~${b.end}에 게시하도록 승인할까요? 다음 자동 업데이트부터 반영돼요.`)) return;
          s.id ? await PATCH('/api/admin/sponsors/' + s.id, b) : await POST('/api/admin/sponsors', b);
          if (b.paid && b.amount) { // 제휴 수익 화면에도 한 줄 (같은 날 들어온 스폰서 입금은 합쳐서)
            const all = (await GET('/api/admin/sponsors')).filter(x => x.paid && x.paid_at === b.paid_at);
            await POST('/api/admin/revenue', { date: b.paid_at, channel: 'sponsor', commission: all.reduce((tt, x) => tt + (+x.amount || 0), 0), imported_from: 'sponsor' }).catch(() => {});
          }
          toast('저장했어요'); if (!host) closeDrawer(); route();
        } catch (err) { $('#spErr').textContent = '저장 실패: ' + err.message + (/permission|권한/i.test(err.message) ? ' (Firestore 보안 규칙에 sponsored 칸이 아직 없어요. docs/11_스폰서_콘텐츠_운영.md 참고)' : ''); }
      };
      $('#spDel') && ($('#spDel').onclick = async () => { if (!confirm('이 스폰서를 지울까요? 게시 중이면 다음 업데이트에 광고가 빠져요.')) return; await DEL('/api/admin/sponsors/' + s.id); if (!host) closeDrawer(); location.hash = '#/sponsors'; });
    };
    // 성과 보고서 (2027-01-02): 또래픽이 센 숫자 + 서치콘솔에서 볼 곳. 광고주에게 보낼 글도 복사
    const report = (s, host) => {
      const r = { impressions: 0, clicks: 0, items: {}, visits: 0, buys: 0, ch: {}, ...spSt(s) }, url = `https://ttorae.com/guide/${s.slug}.html`, e = encodeURIComponent(url), P = 'https://search.google.com/search-console/', R = 'resource_id=sc-domain%3Attorae.com';
      const rows = Object.entries(r.ch).sort((a, b) => b[1].visits - a[1].visits), sumK = k => rows.filter(([, c]) => c.kind === k).reduce((t, [, c]) => t + c.visits, 0);
      const go = Object.values(r.items).reduce((t, n) => t + n, 0) + r.buys, KIND = { ai: '챗봇형 AI', search: '검색', inside: '또래픽', site: '다른 사이트', direct: '알 수 없음' };
      const pages = s.items && window.TPSlot ? window.TPSlot.ready({ ...s, items: spItems(s.items) }) : null;
      const kpi = (t, n, d) => `<div class="card kpi"><div class="lb">${t}</div><div class="v">${num(n)}</div><span class="d flat">${d}</span></div>`;
      const text = [`[또래픽 광고 성과] ${s.advertiser} · ${s.title}`, `기간: ${s.start} ~ ${s.end} (${kday()}까지 집계, 최근 90일)`, `광고 카드 노출 ${num(r.impressions)}회, 카드·상품 클릭 ${num(r.clicks)}회`, `상품 페이지 방문 ${num(r.visits)}회 (검색 ${num(sumK('search'))}, 챗봇형 AI ${num(sumK('ai'))})`, `광고주 판매 페이지로 이동 ${num(go)}회`, ...(rows.length ? ['', '들어온 곳', ...rows.map(([n, c]) => `- ${n}: 방문 ${num(c.visits)}, 구매 클릭 ${num(c.buys)}`)] : []), '', url].join('\n');
      spShow(host, `${host ? '' : `<h2 style="margin:0 0 4px">광고 성과</h2><p class="muted" style="margin:0 0 16px">${esc(s.advertiser)} · ${esc(s.title)} · 최근 90일</p>`}
        <div class="grid g4 kpis">${kpi('광고 카드 노출', r.impressions, '홈에서 카드가 보인 횟수')}${kpi('카드·상품 클릭', r.clicks, `클릭률 ${r.impressions ? (r.clicks / r.impressions * 100).toFixed(1) : '0'}%`)}${kpi('상품 페이지 방문', r.visits, `검색 ${num(sumK('search'))} · AI ${num(sumK('ai'))}`)}${kpi('판매 페이지로 이동', go, '상품·구매 버튼을 누른 횟수')}</div>
        <div class="card"><h3>어디에서 들어왔나 (상품 페이지)</h3><div class="tbl-wrap"><table><thead><tr><th>들어온 곳</th><th>종류</th><th class="num">방문</th><th class="num">구매 클릭</th></tr></thead><tbody>${rows.map(([n, c]) => `<tr><td>${esc(n)}</td><td>${KIND[c.kind] || ''}</td><td class="num">${num(c.visits)}</td><td class="num">${num(c.buys)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">아직 상품 페이지에 들어온 기록이 없어요</td></tr>'}</tbody></table></div>
          <p class="muted" style="font-size:12px;margin:8px 0 0">사람이 실제로 움직인 방문만 세요. 구글·네이버는 일반 검색과 AI 답변에서 온 방문을 구분해 주지 않아요. AI 앱이 출처를 숨기면 '알 수 없음'으로 잡혀요.</p></div>
        <div class="card"><h3>구글이 가져가서 보여줬나</h3><p class="muted" style="margin:0 0 8px">방문하지 않았어도 검색 결과에 보인 횟수예요. 서치콘솔에서 이 광고만 걸러서 열려요.${pages && !pages.index ? ` <b>지금은 검색 준비 ${pages.score}/10 이라 검색에 안 올라가요.</b>` : ''}</p>
          <div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn sm" href="${P}performance/search-analytics?${R}&page=!${e}" target="_blank" rel="noopener">검색 노출·순위</a><a class="btn sm" href="${P}performance/search-analytics/ai?${R}&page=!${e}" target="_blank" rel="noopener">구글 AI 답변 노출</a><a class="btn sm" href="${P}inspect?${R}&id=${e}" target="_blank" rel="noopener">가져간 날·색인 요청</a></div></div>
        <div class="card"><h3>광고주에게 보낼 글</h3><textarea rows="12" style="width:100%" readonly id="spRepT">${esc(text)}</textarea><button type="button" class="btn sm" id="spRepC" style="margin-top:8px">복사</button></div>`);
      $('#spRepC').onclick = () => navigator.clipboard.writeText(text).then(() => toast('성과 글을 복사했어요'), () => $('#spRepT').select());
    };
    // ---------- 화면별 ----------
    const bindHero = () => { $('#spTpl') && ($('#spTpl').onclick = copyTpl); $('#spAdd') && ($('#spAdd').onclick = () => spWizard(l, {})); };
    if (mode === 'list') {
      if (!SPF.stage) SPF.stage = bucket('pay').length ? 'pay' : bucket('ask').length ? 'ask' : bucket('quote').length ? 'quote' : 'live';
      const rows = l.filter(s => spPipe(s) === SPF.stage);
      setHero({ acts: heroActs });
      v.innerHTML = `<div class="grid g4 kpis">
          <div class="card kpi"><div class="lb">게시 중</div><div class="v">${live.length}건</div><span class="d flat">${live.length ? `가장 빠른 종료 D-${soon}` : '지금 올라간 광고 없음'}</span></div>
          <div class="card kpi"><div class="lb">입금 대기</div><div class="v">${won(unpaid)}</div><span class="d flat">계약했는데 아직 안 들어온 돈</span></div>
          <div class="card kpi"><div class="lb">견적 보냄</div><div class="v">${won(sumB('quote'))}</div><span class="d flat">${bucket('quote').length}건 답 기다림</span></div>
          <div class="card kpi"><div class="lb">${year}년 입금 합계</div><div class="v">${won(paidY)}</div></div>
        </div>
        <div class="pipe" role="group" aria-label="단계">${SP_PIPE.map(([k, t]) => `<button type="button" data-pipe="${k}" aria-pressed="${SPF.stage === k}"><small>${t}</small><strong>${bucket(k).length}</strong><em>${sumB(k) ? won(sumB(k)) : '-'}</em></button>`).join('')}</div>
        ${ss.err ? `<p class="err">노출·방문 숫자를 못 불러왔어요: ${/quota/i.test(ss.err) ? '오늘 Firebase 무료 읽기 한도를 다 썼어요. 한국 시간 오후 4~5시에 다시 채워져요' : esc(ss.err)}</p>` : ''}
        <div class="card"><h3>${SP_PIPE.find(x => x[0] === SPF.stage)[1]} <span class="sub">${rows.length}건 · 줄을 누르면 상세 화면</span></h3>
        <div class="tbl-wrap"><table><thead><tr><th>광고주</th><th>상품</th><th class="hm">기간</th><th class="num hm" title="최근 90일, 카드가 화면에 보인 횟수 / 카드·상품을 누른 횟수">노출 · 클릭</th><th class="num">금액</th><th>다음 할 일</th></tr></thead><tbody class="st">
        ${rows.map((s, i) => `<tr class="click" style="--i:${i}" data-spopen="${esc(s.id)}"><td><b>${esc(s.advertiser || '(광고주 미정)')}</b><br><span class="muted">${esc(s.title || s.agency || '')}</span>${dupSlug.has(s.slug) ? ' <span class="tag bad">주소 중복</span>' : ''}</td>
          <td>${esc(tierName(s))}${s.slot ? `<br><span class="muted">${esc(CAT[s.slot] || s.slot)}</span>` : ''}</td>
          <td class="hm">${s.start && s.end ? `${esc(s.start)} ~ ${esc(s.end)}` : '<span class="muted">정하는 중</span>'}</td>
          <td class="num hm">${(r => r.impressions || r.clicks ? `${num(r.impressions)} · ${num(r.clicks)}` : '<span class="muted">-</span>')(spSt(s))}</td>
          <td class="num">${s.amount ? won(s.amount) : '-'}${s.amount && !s.paid && spPipe(s) !== 'ask' && spPipe(s) !== 'quote' && s.stage !== 'stopped' ? '<br><span class="tag warn">미입금</span>' : ''}</td>
          <td>${esc(spNext(s))}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">이 단계엔 없어요.${SPF.stage === 'ask' ? ' 제휴 문의가 오면 스폰서 추가로 기록해 두세요.' : ''}</td></tr>`}
        </tbody></table></div></div>
        <p class="muted" style="font-size:13px;margin:0">단계는 문의 → 견적 보냄 → 입금 대기 → 게시 중 → 끝남. 게시 승인한 광고는 다음 자동 업데이트(오전 7시·오후 6시 전후)에 사이트에 올라가고, 종료일 다음 업데이트에 자동으로 내려가요. 금액·연락처는 사장님만 볼 수 있어요.</p>`;
      bindHero();
      $$('[data-pipe]', v).forEach(b => b.onclick = () => { SPF.stage = b.dataset.pipe; const y = scrollY; spView(v, 'list').then(() => { liftKpis(v); scrollTo(0, y); }); });
      $$('[data-spopen]', v).forEach(r => r.onclick = () => { location.hash = '#/sponsor/' + r.dataset.spopen; });
      return;
    }
    if (mode === 'detail') {
      const s = l.find(x => x.id === arg);
      if (!s) { v.innerHTML = '<div class="card empty">이 스폰서를 못 찾았어요. 지워졌을 수 있어요. <a href="#/sponsors">목록으로</a></div>'; return; }
      const p = spPipe(s), si = SP_PIPE.findIndex(x => x[0] === p), r = spRank(s.tier);
      const next = p === 'ask' ? ['quote', '견적 보냈어요'] : p === 'quote' ? ['confirmed', '계약했어요 · 입금 기다림'] : p === 'pay' ? (s.paid ? ['publish', '게시 승인'] : ['paid', '입금 확인']) : p === 'live' ? (!s.paid ? ['paid', '입금 확인'] : ['stopped', '지금 내리기']) : null;
      const tab = SPF.tab || 'c';
      setHero({ title: s.advertiser || '(광고주 미정)', sub: `${tierName(s)}${s.slot ? ' · ' + (CAT[s.slot] || s.slot) : ''} · ${s.title || '제목 정하는 중'}`,
        acts: `<a class="btn" href="#/sponsors">← 목록</a>${w && next ? `<button type="button" class="btn ${next[0] === 'stopped' ? '' : 'primary'}" id="spNext">${next[1]}</button>` : ''}`,
        extra: `<div class="stepper">${SP_PIPE.map(([k, t], i) => `<span class="${i === si ? 'on' : i < si ? 'dn' : ''}">${i < si ? '✓ ' : ''}${t}</span>`).join('')}</div>`,
        tabs: `<nav class="tabs" id="tabs" aria-label="스폰서 상세">${[['c', '계약'], ['m', '소재·미리보기'], ['r', '성과'], ['l', '기록']].map(([k, t]) => `<button type="button" data-sptab="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('')}<span class="bar"></span></nav>` });
      slide($('#tabs'), 'sptab', false);
      const log = [[s.created_at, '기록 시작'], [s.paid_at, `입금 확인 · ${won(s.amount)}`], [s.start, s.stage === 'publish' ? '게시 시작' : '시작 예정일'], [s.end, s.end && s.end < kday() ? '게시 끝남' : '종료 예정일'], [s.updated_at, `마지막 수정 · ${SP_STAGE[s.stage] || s.stage}`]].filter(x => x[0]).map(([d, t]) => [String(d).slice(0, 10), t]).sort((a, b) => a[0].localeCompare(b[0]));
      v.innerHTML = `<div class="sp-page" data-tab="${tab}"><div id="spHost"></div><div class="sp-tabpane r" id="spRep"></div>
        <div class="sp-tabpane l"><div class="card"><h3>기록 <span class="sub">저장된 날짜로 만든 기록이에요</span></h3><div class="timeline st">${log.map(([d, t], i) => `<div class="${d <= kday() ? 'on' : ''}" style="--i:${i}"><b>${esc(t)}</b><small>${esc(d)}</small></div>`).join('')}</div></div></div></div>`;
      open(s, $('#spHost')); s.slug ? report(s, $('#spRep')) : ($('#spRep').innerHTML = '<div class="card empty">아직 주소가 없어서 숫자가 없어요. 저장하면 주소가 생기고, 게시되면 노출·클릭이 매일 쌓여요.</div>');
      $$('[data-sptab]').forEach(b => b.onclick = () => { SPF.tab = b.dataset.sptab; $('.sp-page').dataset.tab = SPF.tab; $$('[data-sptab]').forEach(x => x.classList.toggle('on', x === b)); slide($('#tabs'), 'sptab', true); });
      $('#spNext') && ($('#spNext').onclick = async () => {
        const to = next[0];
        if (to === 'publish') { SPF.tab = 'm'; $('.sp-page').dataset.tab = 'm'; $$('[data-sptab]').forEach(x => x.classList.toggle('on', x.dataset.sptab === 'm')); slide($('#tabs'), 'sptab', true); const b = $('[data-save=publish]'); b && b.click(); return; }
        if (to === 'paid') {
          openDrawer(`<h2>입금 확인</h2><form class="form" id="spPaid"><label>받은 금액 (원)<input name="amount" type="number" min="0" step="1000" required value="${esc(s.amount || spPrice(s.tier, +s.months || 1, s.writing))}"></label><label>입금일<input name="paid_at" type="date" required value="${kday()}"></label><div class="full row"><button class="btn primary">입금 확인</button></div></form>`);
          $('#spPaid').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), b = { paid: true, paid_at: f.paid_at, amount: +f.amount || 0, stage: s.stage === 'review' || s.stage === 'quote' ? 'confirmed' : s.stage };
            await PATCH('/api/admin/sponsors/' + s.id, b);
            const all = (await GET('/api/admin/sponsors')).filter(x => x.paid && x.paid_at === b.paid_at); // 제휴 수익에도 한 줄 (같은 날 스폰서 입금은 합쳐서)
            await POST('/api/admin/revenue', { date: b.paid_at, channel: 'sponsor', commission: all.reduce((t, x) => t + (+x.amount || 0), 0), imported_from: 'sponsor' }).catch(() => {});
            closeDrawer(); toast('입금을 확인했어요'); route(); };
          return;
        }
        if (to === 'stopped' && !confirm('지금 내릴까요? 다음 자동 업데이트에 사이트에서 빠져요. 남은 기간 돈은 규칙대로 돌려줘야 해요.')) return;
        await PATCH('/api/admin/sponsors/' + s.id, { stage: to }); toast(`${SP_STAGE[to]}(으)로 옮겼어요`); route();
      });
      return;
    }
    if (mode === 'slots') {
      const t = kday(), mons = [0, 1, 2].map(n => addMonths(t.slice(0, 8) + '01', n).slice(0, 7));
      const active = l.filter(s => !['stopped', 'review'].includes(s.stage) && s.start && s.end && !(s.stage === 'publish' && s.end < t));
      const inMon = (s, m) => s.start.slice(0, 7) <= m && m <= s.end.slice(0, 7);
      const cell = (s, tier, cat, m) => s ? `<div class="slot ${s.stage === 'publish' ? 'used' : 'hold'}" title="${esc(s.advertiser)} · ${esc(SP_STAGE[s.stage] || '')}">${esc(s.advertiser || '?')}</div>` : (w ? `<button type="button" class="slot free" data-slotadd="${tier}" data-cat="${cat || ''}" data-mon="${m}">+ 비어 있음</button>` : '<div class="slot free">비어 있음</div>');
      const cells = (tier, cat, m, n) => { const got = active.filter(s => (s.tier || 'premium') === tier && (cat ? s.slot === cat : true) && (tier === 'premium' ? s.start.slice(0, 7) === m : inMon(s, m))); return Array.from({ length: n }, (_, i) => cell(got[i], tier, cat, m)); };
      const head = (n, label) => `<tr><th></th>${mons.map((m, i) => `<th colspan="${n}" class="${i ? 'hm' : ''}">${+m.slice(5)}월${label ? ' ' + label : ''}</th>`).join('')}</tr>`;
      setHero({ acts: heroActs });
      v.innerHTML = `<div class="card"><h3>상품 칸 <span class="sub">카테고리당 3칸 · 달마다 · ${won(SP_RATE.basic.now)}/월</span></h3>
          <table class="slots">${head(3)}<tbody class="st">${Object.entries(CAT).map(([k, n], i) => `<tr style="--i:${i}"><td class="cat">${esc(n)}</td>${mons.map((m, j) => cells('basic', k, m, 3).map(c => `<td class="${j ? 'hm' : ''}">${c}</td>`).join('')).join('')}</tr>`).join('')}</tbody></table></div>
        <div class="grid g2">
          <div class="card"><h3>추천 띠 <span class="sub">카테고리당 1칸 · ${won(SP_RATE.standard.now)}/월</span></h3><table class="slots">${head(1)}<tbody class="st">${Object.entries(CAT).map(([k, n], i) => `<tr style="--i:${i}"><td class="cat">${esc(n)}</td>${mons.map((m, j) => `<td class="${j ? 'hm' : ''}">${cells('standard', k, m, 1)[0]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
          <div class="card"><h3>스폰서 글 <span class="sub">한 달에 새 글 2편까지 · 시작한 달 기준</span></h3><table class="slots">${head(2)}<tbody><tr><td class="cat">전체</td>${mons.map((m, j) => cells('premium', '', m, 2).map(c => `<td class="${j ? 'hm' : ''}">${c}</td>`).join('')).join('')}</tr></tbody></table>
            <p class="muted" style="font-size:13px">글이 너무 많으면 사이트가 광고판처럼 보여서 한 달 2편으로 묶어요.</p></div>
        </div>
        <p class="muted" style="font-size:13px;margin:0"><span class="slot used lg">검은 칸</span> 게시 승인, <span class="slot hold lg">분홍 칸</span> 견적·입금 대기로 잡아 둔 자리예요. 빈 칸을 누르면 그 자리로 스폰서 추가 창이 열려요.</p>`;
      bindHero();
      $$('[data-slotadd]', v).forEach(b => b.onclick = () => spWizard(l, { tier: b.dataset.slotadd, slot: b.dataset.cat, start: b.dataset.mon === t.slice(0, 7) ? t : b.dataset.mon + '-01' }));
      return;
    }
    if (mode === 'rate') {
      const guide = ['[또래픽 광고 안내]', ...['premium', 'standard', 'basic'].map(k => { const r = SP_RATE[k]; return `\n${SP_TIER[k][0]} · ${won(r.now)} / ${r.unit}${r.list !== r.now ? ` (런칭가, 정가 ${won(r.list)})` : ''} · ${r.limit}\n${r.inc.map(x => '- ' + x).join('\n')}\n${r.give}`; }), '', ...SP_RULES.map(([a, b]) => `${a}: ${b}`)].join('\n');
      setHero({ acts: `<button type="button" class="btn" id="spGuide">광고주용 안내 복사</button>` });
      v.innerHTML = `<div class="rate st">${['premium', 'standard', 'basic'].map((k, i) => { const r = SP_RATE[k]; return `<div class="prod ${k === 'premium' ? 'main' : ''}" style="--i:${i}"><div class="row" style="gap:8px">${k === 'premium' ? '<span class="tag">주력</span>' : ''}<span class="muted">${esc(r.limit)}</span></div><h4>${esc(SP_TIER[k][0])}</h4><div class="pr"><strong>${won(r.now)}</strong><span class="muted">/ ${esc(r.unit)}</span>${r.list !== r.now ? `<s>${won(r.list)}</s><span class="tag warn">런칭가</span>` : ''}</div><ul>${r.inc.map(x => `<li>${esc(x)}</li>`).join('')}</ul><div class="give">${esc(r.give)}</div></div>`; }).join('')}</div>
        <div class="grid g2">
          <div class="card"><h3>규칙</h3><div class="kv2 st">${SP_RULES.map(([a, b], i) => `<div style="--i:${i}"><span>${esc(a)}</span><span>${esc(b)}</span></div>`).join('')}</div></div>
          <div class="card"><h3>왜 이 가격인지</h3><div class="kv2">${[['지금 트래픽', '노출 1,000번당 가격(CPM)으로 치면 한 달 몇천 원이라, 노출이 아니라 칸·글 단위 정액으로 팔아요.'], ['스폰서 글', '글을 써 주고 6개월 남는 값이라 노출과 따로 봐요. 원고를 받으면 제작비만큼 빼요.'], ['칸·띠', '지금 숫자로는 비싸게 못 받아서 런칭가로 반값이에요. 방문이 늘면 정한 기준대로 올려요.'], ['칸 수 제한', '자리를 정해 두면 가격을 지키기 쉽고 사이트도 안 어지러워요.']].map(([a, b]) => `<div><span>${a}</span><span>${b}</span></div>`).join('')}</div>
            <p class="muted" style="font-size:12px">가격은 어드민 코드(SP_RATE)에 들어 있어요. 바꾸려면 업무 보드에 적어 주세요.</p></div>
        </div>`;
      $('#spGuide').onclick = () => navigator.clipboard.writeText(guide).then(() => toast('광고주용 안내를 복사했어요'), () => openDrawer(`<h2>광고주용 안내</h2><textarea rows="24" style="width:100%">${esc(guide)}</textarea>`));
      return;
    }
  };

  VIEWS.ads = async v => {
    const d = await GET('/api/admin/ads?' + rq());
    const w = canW('ads'), st = Object.fromEntries(d.stats.map(s => [s.slot, s]));
    const rev = d.adsenseRevenue.reduce((s, r) => s + r.commission, 0), impr = d.stats.reduce((s, x) => s + x.impressions, 0);
    v.innerHTML = `<div class="grid g4 kpis">
        <div class="card kpi"><div class="lb">AdSense 상태</div><div class="v" style="font-size:20px">${d.enabled && d.client ? '<span class="tag ok" style="font-size:14px">게재 중</span>' : '<span class="tag warn" style="font-size:14px">미설정</span>'}</div><span class="muted">${esc(d.client || '게시자 ID 없음')}</span></div>
        <div class="card kpi"><div class="lb">광고 노출 (자체 집계)</div><div class="v">${num(impr)}</div></div>
        <div class="card kpi"><div class="lb">광고 수익</div><div class="v">${won(rev)}</div></div>
        <div class="card kpi"><div class="lb">페이지 RPM (추정)</div><div class="v">${won(impr ? rev / impr * 1000 : 0)}</div></div></div>
      <div class="card"><h3>AdSense 연결</h3><form class="form" id="adf"><label>게시자 ID (ca-pub-...)<input name="adsense_client" value="${esc(d.client)}" placeholder="ca-pub-0000000000000000" ${w ? '' : 'disabled'}></label>
        <label class="row" style="flex-direction:row;align-items:center;margin-top:20px"><span class="switch"><input type="checkbox" name="adsense_enabled" ${d.enabled ? 'checked' : ''} ${w ? '' : 'disabled'}><span></span></span> 광고 게재</label>
        ${w ? '<div class="full row"><button class="btn primary">저장</button><a class="btn" href="/ads.txt" target="_blank">ads.txt 확인 ↗</a></div>' : ''}</form>
        <p class="muted" style="font-size:12px">게시자 ID를 저장하면 <code>/ads.txt</code> 가 자동 생성되고, 모든 페이지에 AdSense 스크립트가 삽입됩니다. 쿠팡 파트너스 고지 문구는 광고와 별도로 상시 노출됩니다.</p></div>
      <div class="card"><h3>광고 슬롯</h3><div class="tbl-wrap"><table><thead><tr><th>슬롯</th><th>위치</th><th>형식</th><th>AdSense 광고 단위 ID</th><th>N개마다</th><th class="num">노출</th><th class="num">클릭</th><th>활성</th><th></th></tr></thead><tbody>
      ${d.slots.map(s => `<tr data-slot="${s.code}"><td><b>${esc(s.name)}</b><br><code>${s.code}</code></td><td>${esc(s.placement)}</td><td><select data-k="format" ${w ? '' : 'disabled'}>${['auto', 'horizontal', 'rectangle', 'fluid'].map(f => `<option ${s.format === f ? 'selected' : ''}>${f}</option>`).join('')}</select></td>
        <td><input data-k="adsense_slot" value="${esc(s.adsense_slot)}" placeholder="1234567890" style="width:130px" ${w ? '' : 'disabled'}></td><td><input data-k="every_n" type="number" value="${s.every_n}" style="width:64px" ${w ? '' : 'disabled'}></td>
        <td class="num">${num(st[s.code]?.impressions)}</td><td class="num">${num(st[s.code]?.clicks)}</td><td><label class="switch"><input type="checkbox" data-k="enabled" ${s.enabled ? 'checked' : ''} ${w ? '' : 'disabled'}><span></span></label></td><td>${w ? '<button class="btn sm" data-save>저장</button>' : ''}</td></tr>`).join('')}
      </tbody></table></div></div>
      `;
    
    if (!w) return;
    $('#adf').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); try { await PUT('/api/admin/settings', { adsense_client: f.get('adsense_client'), adsense_enabled: !!f.get('adsense_enabled') }); toast('저장'); } catch (er) { toast(er.message); } };
    $$('[data-save]', v).forEach(b => b.onclick = async () => {
      const tr = b.closest('tr'), s = d.slots.find(x => x.code === tr.dataset.slot), g = k => $(`[data-k="${k}"]`, tr);
      await PUT('/api/admin/ads/' + s.code, { ...s, format: g('format').value, adsense_slot: g('adsense_slot').value, every_n: +g('every_n').value, enabled: g('enabled').checked }); toast('슬롯 저장');
    });
  };

  VIEWS.org = async v => {
    const d = await GET('/api/admin/org');
    const w = S.me.perms.includes('*');
    const ts = {}; d.taskStats.forEach(t => { (ts[t.department] ||= {})[t.status] = t.n; });
    const roleL = Object.fromEntries(d.roles.map(r => [r.code, r.label]));
    const allPerms = ['dashboard', 'analytics', 'products', 'keywords', 'curations', 'collectors', 'revenue', 'ads', 'tasks', 'settings', 'logs', 'export'];
    v.innerHTML = `<div class="card"><h3>조직도</h3><div class="orgchart"><div class="oc-top">대표 (PO · 경영총괄)</div><div class="oc-line"></div>
        <div class="oc-row">${d.departments.filter(x => x.code !== 'exec').map(x => `<div class="oc-node" style="--c:${x.color}">${esc(x.name)}<small>${d.staff.filter(s => s.department === x.code).length}명 · 업무 ${Object.values(ts[x.code] || {}).reduce((a, b) => a + b, 0)}</small></div>`).join('')}</div></div></div>
      <div class="grid g4">${d.departments.map(x => `<div class="card dept" style="--c:${x.color}"><h3>${esc(x.name)}</h3><p style="margin:0 0 8px;font-size:13px">${esc(x.mission)}</p><p class="muted" style="font-size:12px;margin:0 0 8px">KPI: ${esc(x.kpi)}</p>
        ${d.staff.filter(s => s.department === x.code).map(s => `<div class="mem ${s.active ? '' : 'off'}"><span class="av">${esc(s.name.slice(0, 1))}</span><span style="flex:1">${esc(s.title || s.name)}<br><span class="muted" style="font-size:12px">${esc(roleL[s.role])}${s.active ? '' : ' · 채용 예정(TO)'}</span></span></div>`).join('')}
        <div class="row" style="margin-top:8px">${Object.entries(STATUS).map(([k, n]) => `<span class="tag">${n} ${ts[x.code]?.[k] || 0}</span>`).join('')}</div></div>`).join('')}</div>
      <div class="card"><h3>직원 계정 ${w ? '<button class="btn sm primary" id="snew" style="margin-left:8px">＋ 계정 발급</button>' : ''}<span class="sub">비활성 계정 = 채용 예정 TO (로그인 불가)</span></h3><div class="tbl-wrap"><table><thead><tr><th>이름</th><th>이메일</th><th>부서</th><th>직무</th><th>역할(권한)</th><th>최근 로그인</th><th>활성</th><th></th></tr></thead><tbody>
      ${d.staff.map(s => `<tr data-sid="${s.id}"><td><b>${esc(s.name)}</b></td><td class="muted">${esc(s.email)}</td><td>${esc(d.departments.find(x => x.code === s.department)?.name || '-')}</td><td>${esc(s.title || '')}</td>
        <td>${w && s.role !== 'owner' ? `<select data-role>${d.roles.filter(r => r.code !== 'owner').map(r => `<option value="${r.code}" ${s.role === r.code ? 'selected' : ''}>${r.label}</option>`).join('')}</select>` : `<span class="tag">${esc(roleL[s.role])}</span>`}</td>
        <td class="muted">${ago(s.last_login_at)}</td><td><label class="switch"><input type="checkbox" data-act ${s.active ? 'checked' : ''} ${w && s.role !== 'owner' ? '' : 'disabled'}><span></span></label></td><td>${w && s.role !== 'owner' ? '<button class="btn sm" data-reset>비번 재발급</button>' : ''}</td></tr>`).join('')}
      </tbody></table></div></div>
      <div class="card"><h3>역할별 권한 매트릭스</h3><div class="tbl-wrap"><table class="perm"><thead><tr><th>역할</th>${allPerms.map(p => `<th>${p}</th>`).join('')}</tr></thead><tbody>
      ${d.roles.map(r => `<tr><td>${esc(r.label)}</td>${allPerms.map(p => { const all = r.perms.includes('*'); const wr = all || r.perms.includes(p + '.write'); const rd = wr || r.perms.includes(p); return `<td>${wr ? '쓰기' : rd ? '보기' : '·'}</td>`; }).join('')}</tr>`).join('')}
      </tbody></table></div><p class="muted" style="font-size:12px">읽기+쓰기 · 읽기 · 직원 계정 발급/권한 변경은 대표·총괄 관리자만 가능</p></div>`;
    if (!w) return;
    $('#snew').onclick = () => {
      openDrawer(`<h2>직원 계정 발급</h2><form class="form" id="sf"><label>이름<input name="name" required></label><label>이메일<input name="email" type="email" required></label>
        <label>부서<select name="department">${d.departments.map(x => `<option value="${x.code}">${esc(x.name)}</option>`).join('')}</select></label><label>직무<input name="title" placeholder="예: 연령별 큐레이터"></label>
        <label class="full">역할<select name="role">${d.roles.filter(r => r.code !== 'owner').map(r => `<option value="${r.code}">${r.label}</option>`).join('')}</select></label><div class="full row"><button class="btn primary">발급</button></div></form><div id="sres"></div>`);
      $('#sf').onsubmit = async e => { e.preventDefault(); try { const r = await POST('/api/admin/staff', Object.fromEntries(new FormData(e.target))); $('#sres').innerHTML = `<div class="card" style="margin-top:16px"><b>임시 비밀번호</b> (한 번만 표시): <code>${esc(r.tempPassword)}</code><p class="muted">첫 로그인 시 변경하도록 안내하세요.</p></div>`; VIEWS.org(v); } catch (er) { toast(er.message); } };
    };
    $$('tr[data-sid]', v).forEach(tr => {
      const id = tr.dataset.sid;
      $('[data-role]', tr) && ($('[data-role]', tr).onchange = async e => { await PATCH('/api/admin/staff/' + id, { role: e.target.value }); toast('권한 변경'); });
      $('[data-act]', tr).onchange = async e => { await PATCH('/api/admin/staff/' + id, { active: e.target.checked }); toast(e.target.checked ? '활성화 (비번 재발급 필요)' : '비활성화'); };
      $('[data-reset]', tr) && ($('[data-reset]', tr).onclick = async () => { const r = await PATCH('/api/admin/staff/' + id, { resetPassword: true }); openDrawer(`<h2>임시 비밀번호</h2><p>한 번만 표시됩니다: <code>${esc(r.tempPassword)}</code></p>`); });
    });
  };

  // ---------- 피드백 (2026-11-03: 사장님 ↔ AI) ----------
  //  업무별: task.comments = [{at, by:'owner'|'ai', msg, done}]  (사장님 글은 AI가 반영하면 done=true)
  //  전체:   admin/main/feedback 컬렉션 {msg, by, at, done, reply, reply_at}
  const fbTime = s => { if (!s) return ''; const d = new Date(s); return isNaN(d) ? String(s) : d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }); };
  const fbOpen = t => (t.comments || []).filter(c => c.by === 'owner' && !c.done).length;
  const fbThread = list => (list || []).length ? `<ul class="fbt">${list.map(c => `<li class="${c.by === 'ai' ? 'ai' : 'me'}"><b>${c.by === 'ai' ? 'AI' : '사장님'}</b> <span class="muted">${esc(fbTime(c.at))}${c.by === 'owner' ? (c.done ? ' · 반영됨' : ' · 반영 대기') : ''}</span><p>${esc(c.msg)}</p></li>`).join('')}</ul>` : '<p class="muted" style="font-size:12px;margin:8px 0">아직 피드백이 없어요.</p>';
  // ---------- 업무 보드 (2026-11-02: AI 운영 연동 / 2026-11-03: 피드백) ----------
  //  필드: title, body, department, priority, status, start_date, due_date, assignee_id
  //        ai_do(사장님이 AI에게 지시), ai_rec(AI 추천 업무), ai_state(queued|working|needs_input|done), ai_note(AI 최근 메모),
  //        ai_log([{at,msg}]), related([id]), parent_id, triaged_at(AI가 부서·기간 정리한 시각), created_by(owner|ai),
  //        comments([{at, by:'owner'|'ai', msg, done}]) ← 사장님 피드백과 AI 답변
  const AIST = { queued: ['대기', 'info'], working: ['AI 진행중', 'warn'], needs_input: ['확인 필요', 'bad'], done: ['AI 완료', 'ok'] };
  const PRANK = { urgent: 0, high: 1, normal: 2, low: 3 };
  VIEWS.tasks = async v => {
    const [list, org, gfb] = await Promise.all([GET('/api/admin/tasks'), GET('/api/admin/org'), GET('/api/admin/feedback').catch(() => [])]);
    const w = canW('tasks');
    const byId = Object.fromEntries(list.map(t => [String(t.id), t]));
    const card = t => {
      const ai = AIST[t.ai_state];
      const rel = (t.related || []).filter(id => byId[id]);
      const body = t.body || '', note = t.ai_note || '';
      const fo = fbOpen(t), fn = (t.comments || []).length;
      return `<div class="tk${t.ai_rec ? ' airec' : ''}" draggable="${w}" data-tid="${t.id}" data-dept="${t.department || ''}" style="--c:${t.color || 'var(--line)'}">
        ${t.ai_rec ? '<span class="tag ai">AI 추천</span>' : ''}<b>${esc(t.title)}</b>
        <div class="row"><span class="tag ${PRIO[t.priority]?.[1] || ''}">${PRIO[t.priority]?.[0] || '보통'}</span><span class="tag">${esc(t.dept || '부서 미정')}</span>${t.assignee ? `<span class="tag info">${esc(t.assignee)}</span>` : ''}${t.start_date || t.due_date ? `<span class="tag">${esc(t.start_date || '')}~${esc(t.due_date || '')}</span>` : ''}${ai ? `<span class="tag ${ai[1]}">${ai[0]}</span>` : ''}${rel.length ? `<span class="tag" title="${esc(rel.map(id => byId[id].title).join(' / '))}">연관 ${rel.length}</span>` : ''}${fo ? `<span class="tag warn">피드백 반영 대기 ${fo}</span>` : fn ? `<span class="tag">${fn}</span>` : ''}${!t.triaged_at && t.status !== 'done' && t.status !== 'hold' ? '<span class="tag">AI 정리 대기</span>' : ''}</div>
        ${body ? `<p>${esc(body.length > 140 ? body.slice(0, 140) + '…' : body)}</p>` : ''}
        ${note ? `<p class="ainote">${esc(note.length > 160 ? note.slice(0, 160) + '…' : note)}</p>` : ''}
        <div class="tk-act">${w && t.status !== 'done' ? `<label class="aido" title="체크하면 AI가 다음 확인 시간에 이 업무를 진행해요"><input type="checkbox" data-aido="${t.id}" ${t.ai_do ? 'checked' : ''}> AI에게 맡기기</label>` : '<span></span>'}${w ? `<button type="button" class="btn sm fbbtn" data-fb="${t.id}">피드백</button>` : ''}</div>
      </div>`;
    };
    const gOpen = gfb.filter(f => f.by === 'owner' && !f.done).length;
    const holdL = list.filter(t => t.status === 'hold').sort((a, b) => (PRANK[a.priority] ?? 2) - (PRANK[b.priority] ?? 2));
    v.innerHTML = `<div class="card"><div class="toolbar"><select id="tdept"><option value="">전체 부서</option>${org.departments.map(x => `<option value="${x.code}">${esc(x.name)}</option>`).join('')}</select>
      <select id="tai"><option value="">전체 업무</option><option value="rec">AI 추천만</option><option value="do">AI에게 맡긴 것</option><option value="need">확인 필요</option><option value="fb">피드백 반영 대기</option></select>
      <span class="sp"></span>${w ? `<button class="btn" id="gfbBtn">AI에게 전체 피드백${gOpen ? ` <span class="tag warn">${gOpen}</span>` : ''}</button><button class="btn primary" id="tnew">＋ 업무 추가</button>` : ''}</div>
      <p class="muted" style="font-size:12px;margin:8px 4px 0">업무를 추가해두면 AI가 확인 시간(매일 12:40 · 16:40 · 21:40)에 부서·기간·우선순위·연관 업무를 정리해요. <b>AI에게 맡기기</b>를 체크하면 다음 확인 시간에 AI가 진행해요. 카드의 <b>피드백</b>에 적어두시면 AI가 다음 확인 때 읽고 반영한 뒤 답을 달아요. <b>AI 추천</b>은 AI가 제안한 업무예요. 당장 안 할 업무는 아래 <b>보류</b>로 끌어다 두면 할 일 목록에서 빠져요. (AI 확인은 사장님 PC의 Aside가 켜져 있을 때만 돌아요)</p></div>
      <div class="kanban">${Object.entries(STATUS).filter(([k]) => k !== 'hold').map(([k, n]) => `<div class="col" data-col="${k}"><h4>${n}<span class="muted">${list.filter(t => t.status === k).length}</span></h4>${list.filter(t => t.status === k).sort((a, b) => (PRANK[a.priority] ?? 2) - (PRANK[b.priority] ?? 2)).map(card).join('')}</div>`).join('')}</div>
      <details class="col holdbox" data-col="hold" ${localStorage.getItem('tp_hold_open') === '1' ? 'open' : ''}><summary>보류 <span class="tag">${holdL.length}</span><span class="muted">당장은 안 하지만 나중에 다시 볼 업무예요. 카드를 여기로 끌어다 놓으면 보류돼요 (눌러서 펼치기).</span></summary><div class="holdgrid">${holdL.map(card).join('') || '<p class="muted" style="font-size:12px;margin:0">보류된 업무가 없어요.</p>'}</div></details>`;
    const hb = $('.holdbox', v); if (hb) hb.ontoggle = () => localStorage.setItem('tp_hold_open', hb.open ? '1' : '0');
    const applyFilter = () => { const dp = $('#tdept').value, ai = $('#tai').value; $$('.tk', v).forEach(el => { const t = byId[el.dataset.tid]; el.hidden = !!((dp && el.dataset.dept !== dp) || (ai === 'rec' && !t.ai_rec) || (ai === 'do' && !t.ai_do) || (ai === 'need' && t.ai_state !== 'needs_input') || (ai === 'fb' && !fbOpen(t))); }); };
    $('#tdept').onchange = applyFilter; $('#tai').onchange = applyFilter;
    if (!w) return;
    $$('input[data-aido]', v).forEach(cb => {
      cb.onclick = e => e.stopPropagation();
      cb.onchange = async e => { const on = e.target.checked; await PATCH('/api/admin/tasks/' + e.target.dataset.aido, on ? { ai_do: true, ai_state: 'queued' } : { ai_do: false, ai_state: '' }); toast(on ? 'AI에게 맡겼어요 (다음 확인 시간에 진행)' : 'AI 지시 취소'); VIEWS.tasks(v); };
    });
    $$('[data-fb]', v).forEach(b => { b.onclick = e => { e.stopPropagation(); taskForm(byId[b.dataset.fb], true); }; });
    let drag = null;
    $$('.tk', v).forEach(t => { t.ondragstart = () => { drag = t; t.classList.add('dragging'); }; t.ondragend = () => t.classList.remove('dragging'); t.ondblclick = () => taskForm(byId[t.dataset.tid]); });
    $$('.col', v).forEach(c => {
      c.ondragover = e => { e.preventDefault(); c.classList.add('over'); };
      c.ondragleave = () => c.classList.remove('over');
      c.ondrop = async e => { e.preventDefault(); c.classList.remove('over'); if (!drag) return; c.appendChild(drag); await PATCH('/api/admin/tasks/' + drag.dataset.tid, { status: c.dataset.col }); toast(`→ ${STATUS[c.dataset.col]}`); VIEWS.tasks(v); };
    });
    // 전체 피드백 (특정 업무가 아닌 운영 전반)
    $('#gfbBtn').onclick = () => {
      openDrawer(`<h2>AI에게 전체 피드백</h2><p class="muted" style="font-size:13px">업무 하나가 아니라 운영 전반에 대한 의견·지시를 남겨주세요. AI가 다음 확인 시간에 읽고 반영한 뒤 답을 달아요.</p>
        <form class="form" id="gff"><label class="full">내용<textarea name="msg" rows="4" required placeholder="예: 앞으로 블로그 글은 저녁 8시에 올리는 걸로 맞춰줘"></textarea></label><div class="full row"><button class="btn primary">남기기</button></div></form>
        <div class="fbg">${gfb.length ? gfb.slice(0, 40).map(f => `<div class="fbg-i"><div><b>사장님</b> <span class="muted">${esc(fbTime(f.at))} · ${f.done ? '반영됨' : '반영 대기'}</span></div><p>${esc(f.msg)}</p>${f.reply ? `<div class="fbg-r"><b>AI</b> <span class="muted">${esc(fbTime(f.reply_at))}</span><p>${esc(f.reply)}</p></div>` : ''}</div>`).join('') : '<p class="muted">아직 남긴 피드백이 없어요.</p>'}</div>`);
      $('#gff').onsubmit = async e => { e.preventDefault(); const msg = new FormData(e.target).get('msg').trim(); if (!msg) return; await POST('/api/admin/feedback', { msg }); toast('남겼어요 (다음 확인 시간에 반영)'); closeDrawer(); VIEWS.tasks(v); };
    };
    const taskForm = (t, focusFb) => {
      t = t || { title: '', body: '', department: '', priority: 'normal', status: 'todo' };
      const rel = (t.related || []).filter(id => byId[id]);
      const log = (t.ai_log || []).slice(-12).reverse();
      openDrawer(`<h2>${t.id ? '업무 편집' : '업무 추가'}${t.ai_rec ? ' <span class="tag ai">AI 추천</span>' : ''}</h2>
        ${t.id ? `<div class="fbbox" id="fbbox"><b style="font-size:13px">피드백</b> <span class="muted" style="font-size:12px">적어두시면 AI가 다음 확인 때 읽고 반영한 뒤 답을 달아요</span>${fbThread(t.comments)}
          <form id="fbf" class="fbf"><textarea name="msg" rows="3" required placeholder="AI에게 이 업무에 대한 피드백·지시를 남겨주세요"></textarea><button class="btn primary">남기기</button></form></div>` : ''}
        <form class="form" id="tf"><label class="full">제목<input name="title" value="${esc(t.title)}" required></label>
        <label>부서<select name="department"><option value="">AI가 정해줘</option>${org.departments.map(x => `<option value="${x.code}" ${t.department === x.code ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <label>담당자<select name="assignee_id"><option value="">미지정</option>${org.staff.filter(s => s.active).map(s => `<option value="${s.id}" ${t.assignee_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
        <label>우선순위<select name="priority">${Object.entries(PRIO).map(([k, [n]]) => `<option value="${k}" ${t.priority === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>상태<select name="status">${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>시작일<input type="date" name="start_date" value="${esc(t.start_date || '')}"></label>
        <label>마감일<input type="date" name="due_date" value="${esc(t.due_date || '')}"></label>
        <label class="full">내용<textarea name="body" rows="5" placeholder="대충 적어두면 AI가 부서·기간·우선순위를 정리해요">${esc(t.body || '')}</textarea></label>
        <label class="full aido"><input type="checkbox" name="ai_do" ${t.ai_do ? 'checked' : ''}> AI에게 맡기기 (다음 확인 시간에 AI가 진행)</label>
        ${rel.length ? `<div class="full"><b style="font-size:12px">연관 업무</b><ul style="margin:4px 0 0;padding-left:16px;font-size:12px">${rel.map(id => `<li>${esc(byId[id].title)} <span class="muted">(${STATUS[byId[id].status] || ''})</span></li>`).join('')}</ul></div>` : ''}
        ${t.ai_note || log.length ? `<div class="full ailog"><b style="font-size:12px">AI 메모</b>${t.ai_note ? `<p>${esc(t.ai_note)}</p>` : ''}${log.length ? `<ul>${log.map(x => `<li><span class="muted">${esc(fbTime(x.at))}</span> ${esc(x.msg)}</li>`).join('')}</ul>` : ''}</div>` : ''}
        <div class="full row"><button class="btn primary">저장</button><button type="button" class="btn" data-close>닫기</button>${t.id ? '<button type="button" class="btn danger" id="tdel">삭제</button>' : ''}</div></form>`);
      if (focusFb && $('#fbbox')) { $('#fbbox').scrollIntoView({ block: 'start' }); $('#fbf textarea').focus(); }
      $('#fbf') && ($('#fbf').onsubmit = async e => {
        e.preventDefault(); const msg = new FormData(e.target).get('msg').trim(); if (!msg) return;
        await PATCH('/api/admin/tasks/' + t.id, { comments: [...(t.comments || []), { at: new Date().toISOString(), by: 'owner', msg, done: false }] });
        toast('피드백 남겼어요 (다음 확인 시간에 AI가 반영)'); closeDrawer(); VIEWS.tasks(v);
      });
      $('#tf').onsubmit = async e => {
        e.preventDefault(); const fd = new FormData(e.target); const f = Object.fromEntries(fd);
        f.assignee_id = f.assignee_id ? +f.assignee_id : null; f.ai_do = fd.has('ai_do');
        if (f.ai_do && !t.ai_do) f.ai_state = 'queued';
        if (!f.ai_do && t.ai_do && t.ai_state === 'queued') f.ai_state = '';
        if (!t.id) f.created_by = 'owner';
        t.id ? await PATCH('/api/admin/tasks/' + t.id, f) : await POST('/api/admin/tasks', f); closeDrawer(); VIEWS.tasks(v);
      };
      $('#tdel') && ($('#tdel').onclick = async () => { if (!confirm('이 업무를 삭제할까요?')) return; await DEL('/api/admin/tasks/' + t.id); closeDrawer(); VIEWS.tasks(v); });
    };
    $('#tnew').onclick = () => taskForm();
  };

  VIEWS.settings = async v => {
    const d = await GET('/api/admin/settings');
    const s = d.settings;
    const L = { site_name: '사이트 이름', site_tagline: '슬로건', site_url: '사이트 URL (sitemap/OG)', disclosure: '제휴 고지 문구 (필수)', price_notice: '가격 안내 문구', coupang_sub_id: '쿠팡 파트너스 subId', contact_email: '문의 이메일', ga_measurement_id: 'GA4 측정 ID' };
    v.innerHTML = `<div class="grid g21"><div class="card"><h3>사이트 설정</h3><form class="form" id="sf">${Object.entries(L).map(([k, l]) => `<label class="${['disclosure', 'price_notice'].includes(k) ? 'full' : ''}">${l}<input name="${k}" value="${esc(s[k])}"></label>`).join('')}
        <label class="row" style="flex-direction:row;align-items:center"><span class="switch"><input type="checkbox" name="maintenance" ${s.maintenance ? 'checked' : ''}><span></span></span> 점검 모드 (공개 페이지 503)</label>
        <div class="full row"><button class="btn primary">저장</button></div></form></div>
      <div class="card"><h3>시스템</h3><div class="list">${Object.entries(d.system).map(([k, val]) => `<div class="li">${k}<span class="sp"></span><code>${esc(String(val))}</code></div>`).join('')}</div>
        <h3 style="margin-top:20px">데모 데이터</h3><p class="muted" style="font-size:13px">대시보드 시연용 가상 트래픽/수익 데이터를 삭제합니다. 실제 운영 데이터는 유지됩니다.</p><button class="btn danger" id="purge">데모 데이터 삭제</button>
        <h3 style="margin-top:20px">내 비밀번호 변경</h3><form class="form" id="pwf"><label class="full">현재 비밀번호<input type="password" name="current" required></label><label class="full">새 비밀번호 (10자 이상)<input type="password" name="next" required minlength="10"></label><div class="full"><button class="btn">변경</button></div></form></div></div>`;
    if (STATIC && STATIC.__fb) { $$('#sf input, #sf button, #purge, #pwf input, #pwf button', v).forEach(x => { x.disabled = true; x.title = '정적 사이트에서는 지원하지 않는 기능이에요'; }); } $('#sf').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); f.maintenance = !!f.maintenance; try { await PUT('/api/admin/settings', f); toast('저장했습니다'); } catch (er) { toast(er.message); } };
    $('#purge').onclick = async () => { if (!confirm('데모 데이터를 모두 삭제할까요?')) return; const r = await POST('/api/admin/demo/purge'); toast(`이벤트 ${num(r.events)} · 수익 ${num(r.revenue)}건 삭제`); };
    $('#pwf').onsubmit = async e => { e.preventDefault(); try { await POST('/api/admin/password', Object.fromEntries(new FormData(e.target))); toast('비밀번호 변경됨'); e.target.reset(); } catch (er) { toast(er.message); } };
  };

  // ---------- 감사 로그 (2026-11-03: 한눈에 보기 + 클릭하면 상세) ----------
  const LOG_ACT = {
    task_create: '업무 추가', task_update: '업무 수정', task_delete: '업무 삭제',
    ai_task_create: 'AI 추천 업무 추가', ai_task_update: 'AI 업무 정리', ai_task_note: 'AI 메모', ai_task_comment: 'AI 답변',
    feedback_create: '전체 피드백', feedback_update: '피드백 처리', revenue_upsert: '수익 입력', revenue_delete: '수익 삭제',
    login: '로그인', logout: '로그아웃',
  };
  const LOG_FIELD = { title: '제목', body: '내용', department: '부서', status: '상태', priority: '우선순위', start_date: '시작일', due_date: '마감일', assignee_id: '담당자', ai_do: 'AI에게 맡기기', ai_rec: 'AI 추천', ai_state: 'AI 상태', ai_note: 'AI 메모', ai_log: 'AI 기록', related: '연관 업무', parent_id: '상위 업무', triaged_at: 'AI 정리', created_by: '작성', comments: '피드백', msg: '내용', done: '반영', reply: 'AI 답변' };
  const LOG_SKIP = ['updated_at', 'created_at', 'ai_log'];
  const logParse = s => { if (s && typeof s === 'object') return s; try { const j = JSON.parse(s); return j && typeof j === 'object' ? j : null; } catch { return null; } };
  const logVal = (k, v, deptName) => {
    if (v === true) return '켬'; if (v === false) return '끔'; if (v === '' || v == null) return '비움';
    if (k === 'status') return STATUS[v] || v; if (k === 'priority') return PRIO[v]?.[0] || v; if (k === 'department') return deptName(v);
    if (k === 'ai_state') return (AIST[v] || [v])[0];
    if (k === 'related') return Array.isArray(v) ? `${v.length}개` : v;
    if (k === 'comments') return Array.isArray(v) ? `${v.length}개 (마지막: ${String(v[v.length - 1]?.msg || '').slice(0, 30)})` : v;
    if (k === 'triaged_at') return '완료';
    const s = typeof v === 'string' ? v : JSON.stringify(v); return s.length > 40 ? s.slice(0, 40) + '…' : s;
  };
  VIEWS.logs = async v => {
    const [list, tasks, org] = await Promise.all([GET('/api/admin/logs?limit=200'), GET('/api/admin/tasks').catch(() => []), GET('/api/admin/org').catch(() => ({ departments: [] }))]);
    const tname = Object.fromEntries(tasks.map(t => [String(t.id), t.title]));
    const dname = c => (org.departments || []).find(d => d.code === c)?.name || c;
    const who = l => String(l.action || '').startsWith('ai_') ? 'AI' : esc(l.name || '-');
    const summary = l => {
      const d = logParse(l.detail);
      if (!d) return esc(String(l.detail || '').slice(0, 90)) + (String(l.detail || '').length > 90 ? '…' : '');
      const ks = Object.keys(d).filter(k => !LOG_SKIP.includes(k));
      if (!ks.length) return '<span class="muted">세부 변경 없음</span>';
      return ks.slice(0, 4).map(k => `<span class="lg-kv"><b>${esc(LOG_FIELD[k] || k)}</b> ${esc(logVal(k, d[k], dname))}</span>`).join(' ') + (ks.length > 4 ? ` <span class="muted">외 ${ks.length - 4}개</span>` : '');
    };
    v.innerHTML = `<div class="card"><h3>감사 로그 <span class="sub">누가 · 언제 · 무엇을 · 행을 누르면 상세</span></h3><div class="tbl-wrap"><table class="logtbl"><thead><tr><th>시간</th><th>누가</th><th>무엇을</th><th>대상</th><th>내용</th></tr></thead><tbody>
      ${list.map((l, i) => `<tr data-li="${i}" class="clk"><td class="muted" style="white-space:nowrap">${esc(fbTime(l.created_at))}</td><td style="white-space:nowrap">${who(l)}</td><td><span class="tag">${esc(LOG_ACT[l.action] || l.action)}</span></td><td style="max-width:220px">${esc(tname[l.target] || l.target || '-')}</td><td style="font-size:12px;max-width:420px">${summary(l)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">기록 없음</td></tr>'}
      </tbody></table></div></div>`;
    $$('tr[data-li]', v).forEach(tr => tr.onclick = () => {
      const l = list[+tr.dataset.li], d = logParse(l.detail);
      const rows = d ? Object.entries(d).filter(([k]) => k !== 'ai_log').map(([k, val]) => `<tr><th>${esc(LOG_FIELD[k] || k)}</th><td>${k === 'comments' && Array.isArray(val) ? val.map(c => `<div>${c.by === 'ai' ? 'AI' : '나'} · ${esc(c.msg)}</div>`).join('') : esc(typeof val === 'string' ? (['status', 'priority', 'department', 'ai_state'].includes(k) ? logVal(k, val, dname) : val) : typeof val === 'boolean' ? (val ? '켬' : '끔') : JSON.stringify(val))}</td></tr>`).join('') : `<tr><th>내용</th><td>${esc(l.detail || '')}</td></tr>`;
      openDrawer(`<h2>${esc(LOG_ACT[l.action] || l.action)}</h2>
        <table class="kv"><tr><th>시간</th><td>${esc(fbTime(l.created_at))} <span class="muted">(${esc(l.created_at || '')})</span></td></tr><tr><th>누가</th><td>${who(l)}${String(l.action || '').startsWith('ai_') ? ` <span class="muted">(${esc(l.name || '')} 계정으로 실행)</span>` : ''}</td></tr><tr><th>대상</th><td>${esc(tname[l.target] || '')} <span class="muted">${esc(l.target || '')}</span></td></tr>${l.ip ? `<tr><th>IP</th><td>${esc(l.ip)}</td></tr>` : ''}</table>
        <h3 style="margin:16px 0 8px;font-size:14px">상세</h3><table class="kv">${rows}</table>
        ${d ? `<details style="margin-top:12px"><summary class="muted" style="cursor:pointer;font-size:12px">원본 데이터(JSON) 보기</summary><pre class="rawjson">${esc(JSON.stringify(d, null, 2))}</pre></details>` : ''}
        <div class="row" style="margin-top:16px"><button class="btn" data-close>닫기</button></div>`);
    });
  };

  // ---------- 공통 ----------
  const srcTag = s => `<span class="tag">${esc((SRC[s] || [s])[0])}</span>`;
  const statusTag = (s, en) => !en ? '<span class="tag">꺼짐</span>' : s === 'success' ? '<span class="tag ok">정상</span>' : s === 'error' ? '<span class="tag bad">오류</span>' : s === 'running' ? '<span class="tag info">실행중</span>' : '<span class="tag">대기</span>';
  function ago(t) {
    if (!t) return '-';
    const d = new Date(String(t).includes('T') ? t : t.replace(' ', 'T') + 'Z'), m = (Date.now() - d) / 60e3;
    return m < 1 ? '방금' : m < 60 ? `${Math.round(m)}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`;
  }
  // 모바일 개선 (2026-11-03): 팝업에 ✕ 닫기 버튼, 뒤로가기로 닫기
  function openDrawer(html, opt = {}) { $('#drawer').classList.toggle('modal', !!opt.modal); $('#drawerPanel').innerHTML = '<button type="button" class="dr-x" data-close aria-label="닫기">✕</button>' + html; if ($('#drawer').hidden) { $('#drawer').hidden = false; try { history.pushState({ tpDrawer: 1 }, ''); } catch {} } }
  function closeDrawer() { if ($('#drawer').hidden) return; $('#drawer').hidden = true; if (history.state && history.state.tpDrawer) history.back(); }
  addEventListener('popstate', () => { if (!$('#drawer').hidden) $('#drawer').hidden = true; });
  $('#drawer').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeDrawer(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') { closeDrawer(); $('#avMenu').hidden = true; } });
  // 기간 (홈·분석 제목 띠 오른쪽)
  $('#hero').addEventListener('click', e => { const b = e.target.closest('#rangeSeg [data-days]'); if (!b) return; S.days = +b.dataset.days; route(); });
  // 내 메뉴: 계정·사이트 설정·어두운 화면·로그아웃
  $('#avBtn').onclick = e => { e.stopPropagation(); const m = $('#avMenu'); m.hidden = !m.hidden; $('#avBtn').setAttribute('aria-expanded', String(!m.hidden)); };
  document.addEventListener('click', e => { if (!e.target.closest('#avMenu')) $('#avMenu').hidden = true; });
  $('#avMenu').addEventListener('click', async e => {
    if (e.target.closest('[data-theme-t]')) { const n = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = n; localStorage.setItem('tp_admin_theme', n); $('#avMenu').hidden = true; }
    if (e.target.closest('#logout')) { await POST('/api/admin/logout'); location.reload(); }
  });

  function showLogin() { $('#app').hidden = true; $('#login').hidden = false; }
  $('#loginForm').onsubmit = async e => {
    e.preventDefault();
    $('#loginErr').textContent = '';
    try {
      const r = await POST('/api/admin/login', Object.fromEntries(new FormData(e.target)));
      await start();
      if (r.mustChangePw) { location.hash = '#/settings'; toast('임시 비밀번호입니다. 비밀번호를 변경하세요'); }
    } catch (er) { $('#loginErr').textContent = er.message; }
  };
  async function start() {
    S.me = await GET('/api/admin/me');
    $('#login').hidden = true; $('#app').hidden = false;
    $('#avBtn').textContent = S.me.name.slice(0, 1);
    $('#avMenu').innerHTML = `<small><b>${esc(S.me.name)}</b>${esc(S.me.roleLabel)}${STATIC && !STATIC.__fb ? ' · 정적 데모' : ''}</small>${can('dashboard') ? '<a href="#/org">계정</a>' : ''}${can('settings') ? '<a href="#/settings">사이트 설정</a>' : ''}<button type="button" data-theme-t>어두운 화면 켜기·끄기</button>${STATIC && !STATIC.__fb ? '' : '<button type="button" id="logout">로그아웃</button>'}`;
    route();
  }
  start().catch(() => showLogin());
})();
