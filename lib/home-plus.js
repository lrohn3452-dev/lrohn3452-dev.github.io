/* 시작하기 화면 편의기능
   - AI 연결 상태 표시: 서버가 키를 갖고 있는지(GET /api/ai), 서버가 없으면 Claude 직접 분석이 되는지 확인
   - 이어서 하기: 이 브라우저에 저장된 가장 최근 위험성 평가
   - 단축키: Ctrl+K(⌘K)는 어디서나 검색으로, '/'는 입력 중이 아닐 때 검색으로 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const onHome = () => (location.hash || '#home') === '#home';

  /* ---- AI 연결 상태 ---- */
  let aiAt = 0;
  function setAi(state, text, title) {
    const c = $('hmAi'); if (!c) return;
    c.dataset.s = state; c.lastElementChild.textContent = text; c.title = title || '';
  }
  async function claudeDirect() {
    for (const get of [() => window, () => window.parent, () => window.top]) {
      try {
        const w = get();
        if (w && w.claude && typeof w.claude.use === 'function') {
          const s = await Promise.race([w.claude.use('sample'), new Promise((r) => setTimeout(() => r(null), 5000))]);
          if (typeof s === 'function') return true;
        }
      } catch (_) { /* 다른 출처 */ }
    }
    return false;
  }
  async function checkAi(force) {
    if (!$('hmAi')) return;
    if (!force && Date.now() - aiAt < 60000) return;
    aiAt = Date.now();
    let j = null;
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch('/api/ai', { method: 'GET', signal: ctl.signal, cache: 'no-store' }); clearTimeout(t);
      if (r.ok && /json/i.test(r.headers.get('content-type') || '')) j = await r.json();
    } catch (_) { j = null; }
    if (j && j.ready) setAi('ok', 'AI 분석 연결됨', '서버에 AI 키가 설정돼 있어요. AI 도면 분석과 위험성 평가의 \'AI로 더 찾기\'가 동작해요.');
    else if (j) setAi('warn', 'AI 키 미설정 — 계산 엔진 결과만 표시', '관리자가 Vercel 환경변수에 ANTHROPIC_API_KEY(또는 OPENAI_API_KEY, GEMINI_API_KEY)를 넣고 다시 배포하면 AI 분석이 켜져요.');
    else if (await claudeDirect()) setAi('ok', 'Claude 직접 분석 가능 (이 화면)', '이 화면에는 AI 서버가 없어서, AI 버튼을 누르면 Claude에게 직접 물어봐요. 처음에 뜨는 허용(Allow) 창을 눌러야 시작돼요.');
    else setAi('off', 'AI 서버 없음 — 배포 사이트에서 사용', '이 주소에는 AI 서버 함수가 없어요. 배포된 사이트에서는 키만 설정하면 동작해요. 계산 엔진 결과는 그대로 쓸 수 있어요.');
  }

  /* ---- 이어서 하기 ---- */
  function ago(t) {
    const m = Math.floor((Date.now() - t) / 60000);
    if (m < 1) return '방금 전'; if (m < 60) return m + '분 전';
    const h = Math.floor(m / 60); if (h < 24) return h + '시간 전';
    const d = Math.floor(h / 24); if (d < 7) return d + '일 전';
    const x = new Date(t); return (x.getMonth() + 1) + '월 ' + x.getDate() + '일';
  }
  document.addEventListener('click', (e) => {   // 이어서 하기: 해당 평가를 열어 두고 위험성 평가 화면으로 이동
    const a = e.target.closest('[data-rkopen-id]'); if (!a) return;
    const R = window.SAEMA_RISK; if (R && R.open) R.open(a.getAttribute('data-rkopen-id'));
  });
  async function renderContinue() {
    const ul = $('hmContinue'); if (!ul) return;
    const R = window.SAEMA_RISK;
    const list = R && R.recent ? await R.recent(2) : [];
    if (!list.length) {
      ul.innerHTML = '<li class="rc-empty">아직 시작한 위험성 평가가 없어요. 현장 사진을 올리고 위험한 곳에 표시하면 평가표가 만들어져요.</li><li><a class="hm-cont-act" href="#risk">새 위험성 평가 시작하기 →</a></li>';
      return;
    }
    const m = list[0];
    ul.innerHTML = '<li><a href="#risk" data-rkopen-id="' + esc(m.id) + '"><span class="rc-code">위험성 평가</span><b>' + esc(m.site || '(현장명 없음)') + '</b><small>' + esc(m.work || '작업명 없음') + ' · 위험요인 ' + m.n + '건 · 사진 ' + m.photos + '장</small><time>' + esc(ago(m.updatedAt)) + '</time></a></li>'
      + '<li><a class="hm-cont-act" href="#risk" data-rkopen-id="' + esc(m.id) + '">이어서 수정하기 →</a></li>';
  }

  /* ---- 단축키 ---- */
  function focusSearch() {
    const go = () => { const q = $('hq'); if (q) { q.focus(); q.select(); } };
    if (!onHome()) { location.hash = '#home'; setTimeout(go, 160); } else go();
  }
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); focusSearch(); return; }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const t = e.target, tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      if (document.getElementById('gate') && !document.getElementById('gate').hidden) return;
      e.preventDefault(); focusSearch();
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.activeElement && document.activeElement.id === 'hq') { document.activeElement.value = ''; document.activeElement.dispatchEvent(new Event('input')); document.activeElement.blur(); } });

  function refresh() { if (!onHome()) return; checkAi(false); renderContinue(); }
  window.addEventListener('hashchange', refresh);
  window.addEventListener('saema:consent', refresh);
  window.addEventListener('pageshow', refresh);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(refresh, 300)); else setTimeout(refresh, 300);
  setTimeout(refresh, 1500); // risk.js 저장소가 준비된 뒤 한 번 더
})();
