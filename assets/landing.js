// Public landing page interactive trial calculator + law status strip
(function () {
  // 예전 공유 링크(#d-…)는 워크스페이스에서 열려요
  if (/^#d-/.test(location.hash)) { location.replace('app.html' + location.hash); return; }
  // 로그인한 상태면 상단 버튼을 바꿔요
  try {
    const u = window.SAEMA_AUTH && window.SAEMA_AUTH.user(), box = document.getElementById('navActions');
    if (u && box) box.innerHTML = '<span class="small muted" style="font-weight:700;">' + String(u.name || u.email).replace(/[<>&"]/g, '') + '님</span><a class="btn btn-accent btn-sm" href="app.html">워크스페이스 열기</a>';
  } catch (_) { /* 무시 */ }

  const form = document.getElementById('trialForm');
  const out = document.getElementById('trialOutput');
  const sampleBtn = document.getElementById('trialSampleBtn');
  const lawStrip = document.getElementById('lawStrip');

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderResult(res) {
    if (!out) return;
    const warnHtml = res.warnings.length
      ? `<div class="notice notice-warn" style="margin-top:12px;"><span>⚠️</span><div>${res.warnings.map(escapeHtml).join('<br>')}</div></div>`
      : `<div class="notice notice-ok" style="margin-top:12px;"><span>✓</span><div>선택된 전선(${res.cableMm2}㎟) 기준 전압강하 ${res.dropPct}%로 허용치(${res.maxDropPct}%) 이내입니다.</div></div>`;

    out.innerHTML = `
      <div class="result-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
          <h3 style="margin:0;">산출 결과 (${escapeHtml(res.phase)} ${res.voltage}V · ${res.powerKw}kW)</h3>
          <span class="pill pill-accent">KEC 근거 포함</span>
        </div>
        <div class="result-grid">
          <div class="result-kpi"><span>부하 전류 / 설계전류(×1.25)</span><strong>${res.currentA}A / ${res.designCurrentA}A</strong></div>
          <div class="result-kpi"><span>권장 차단기 정격</span><strong>${res.breakerA}A</strong></div>
          <div class="result-kpi"><span>권장 전선 굵기 (참고 허용전류)</span><strong>${res.cableMm2}㎟ (${res.cableAmpacity}A)</strong></div>
          <div class="result-kpi"><span>전압강하 / 권장 보호도체</span><strong>${res.dropV}V (${res.dropPct}%) · PE ${res.groundMm2}㎟</strong></div>
        </div>
        ${warnHtml}
        <div class="result-note">
          <strong>적용 근거:</strong> ${res.refs.map(escapeHtml).join(' · ')}<br>
          <span class="xs" style="opacity:0.9;">${escapeHtml(res.disclaimer)}</span>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px;">
          <a class="btn btn-accent btn-sm" href="login.html?next=app.html%23risk">이 조건으로 위험성 평가 작성 →</a>
        </div>
      </div>
    `;
  }

  function runCalc() {
    if (!form || !window.SAEMA_KEC) return;
    const data = Object.fromEntries(new FormData(form).entries());
    const res = window.SAEMA_KEC.calcElectrical(data);
    renderResult(res);
  }

  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      runCalc();
    });
    form.addEventListener('input', runCalc);
    runCalc();
  }

  if (sampleBtn && form) {
    sampleBtn.addEventListener('click', () => {
      form.elements.phase.value = '3';
      form.elements.voltage.value = '380';
      form.elements.powerKw.value = '45';
      form.elements.powerFactor.value = '0.85';
      form.elements.lengthM.value = '85';
      form.elements.maxDropPct.value = '3';
      runCalc();
    });
  }

  // Load law status strip (falls back gracefully when opened statically)
  async function loadLaws() {
    if (!lawStrip) return;
    const fallback = [
      { title: '한국전기설비규정(KEC)', meta: '공고 제2025-227호 · 시행 2026-01-05', tag: '실시간 연동' },
      { title: '전기설비기술기준', meta: '고시 제2025-18호 · 시행 2025-10-01', tag: '실시간 연동' },
      { title: '산업안전보건법', meta: '감전·활선·밀폐·작업계획서 기준', tag: 'AI 체크 포함' },
      { title: '중대재해처벌법', meta: '안전보건 확보의무·이행 증빙 아카이빙', tag: 'AI 체크 포함' },
    ];
    let items = fallback;
    try {
      const r = await fetch('/api/law', { headers: { Accept: 'application/json' } });
      if (r.ok) {
        const json = await r.json();
        if (Array.isArray(json.items) && json.items.length) {
          items = json.items.map((it) => ({
            title: it.title || it.name,
            meta: [it.notice, it.effectiveDate ? `시행 ${it.effectiveDate}` : it.scope].filter(Boolean).join(' · '),
            tag: it.live ? '법제처 연동' : 'AI 체크 포함',
          }));
        }
      }
    } catch (_) {
      // Static preview fallback
    }
    lawStrip.innerHTML = items.slice(0, 4).map((it) => `
      <div class="law-chip">
        <span class="pill pill-info" style="margin-bottom:8px;">${escapeHtml(it.tag)}</span>
        <strong>${escapeHtml(it.title)}</strong>
        <span>${escapeHtml(it.meta)}</span>
      </div>
    `).join('');
  }

  loadLaws();
})();
