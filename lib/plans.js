/* 구독 플랜 화면: 결제 주기 전환 · ROI 계산(브라우저 안에서 계산) · B2B 문의(/api/inquiry로 전송) */
(function () {
  const $ = id => document.getElementById(id);
  const won = n => '₩' + Math.round(n).toLocaleString('ko-KR');
  const bill = document.querySelector('#plans .pl-bill');
  if (!bill) return;
  let yearly = false;

  function roi() {
    const f = $('plRoi'), out = $('plRoiOut');
    if (!f || !out) return;
    const sites = Math.max(1, Number(f.elements.sites.value) || 1);
    const docs = Math.max(1, Number(f.elements.docs.value) || 1);
    const wage = Math.max(10000, Number(f.elements.wage.value) || 35000);
    const hours = Math.round(sites * docs * 0.75 * 10) / 10;   // 보고서·위험성평가·TBM 1세트당 45분 단축 가정
    const saved = Math.round(hours * wage);
    const plan = sites <= 2 ? (yearly ? 23200 : 29000) : (yearly ? 79200 : 99000);
    const pct = Math.round((saved - plan) / plan * 100);
    out.innerHTML = '<div class="pl-out"><h4>월 예상 절감 효과 (' + (yearly ? '연 결제 기준' : '월 결제 기준') + ')</h4><div class="g">' +
      '<div><span>월 절감 서류작업 시간</span><strong>' + hours + '시간</strong></div>' +
      '<div><span>인건비 환산 절감액</span><strong>' + won(saved) + '</strong></div>' +
      '<div><span>권장 플랜 비용</span><strong>' + won(plan) + ' / 월</strong></div>' +
      '<div><span>예상 투자 대비 효과(ROI)</span><strong>' + (pct > 0 ? '+' : '') + pct + '%</strong></div></div>' +
      '<p class="n">※ 보고서·위험성평가·TBM 1세트당 평균 45분 단축을 가정한 참고용 시뮬레이션입니다.</p></div>';
  }

  function setBilling(mode) {
    yearly = mode === 'yearly';
    bill.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.billing === mode));
    $('plProPrice').textContent = yearly ? '₩23,200' : '₩29,000';
    $('plTeamPrice').textContent = yearly ? '₩79,200' : '₩99,000';
    $('plProNote').textContent = yearly ? '연 결제 20% 할인 (₩278,400/년)' : '언제든 해지 가능 · 부가세 별도';
    $('plTeamNote').textContent = yearly ? '연 결제 20% 할인 (현장 5개·팀원 5명 기본)' : '현장 5개·팀원 5명 기본 · 부가세 별도';
    roi();
  }
  bill.addEventListener('click', e => { const b = e.target.closest('button[data-billing]'); if (b) setBilling(b.dataset.billing); });

  const rf = $('plRoi');
  if (rf) { rf.addEventListener('input', roi); rf.addEventListener('submit', e => { e.preventDefault(); roi(); }); }

  // 카드 안의 링크는 카드 선택 동작과 분리 (기존 카드 선택 핸들러는 그대로 유지)
  const go = $('plB2bGo');
  if (go) go.addEventListener('click', e => { e.preventDefault(); const t = $('plB2b'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });

  // B2B 문의: 서버(/api/inquiry)가 운영자 웹훅으로 전달. 서버 설정이 없거나 실패하면 브라우저에 저장하고 복사해서 보낼 수 있게 함
  const bf = $('plB2bForm'), msg = $('plB2bMsg');
  function say(cls, text, copyText) {
    msg.className = 'pl-msg' + (cls ? ' ' + cls : ''); msg.innerHTML = ''; msg.append(document.createTextNode(text));
    if (copyText) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost'; b.textContent = '문의 내용 복사';
      b.addEventListener('click', () => { try { navigator.clipboard.writeText(copyText).then(() => { b.textContent = '복사했습니다'; }, () => { b.textContent = '복사하지 못했습니다'; }); } catch (_) { b.textContent = '복사하지 못했습니다'; } });
      msg.append(b);
    }
    msg.hidden = false;
  }
  if (bf && msg) bf.addEventListener('submit', async e => {
    e.preventDefault();
    const v = bf.elements, company = v.company.value.trim(), email = v.email.value.trim();
    if (!company || !email) { say('warn', '회사명과 담당자 이메일을 입력해 주세요.'); return; }
    const data = { company, email, size: v.size.value, message: v.message.value.trim() };
    const text = ['[SAEMA-I 도입 견적 문의]', '회사명: ' + company, '담당자 이메일: ' + email, '예상 현장 수: ' + data.size, '요청 사항: ' + (data.message || '-')].join('\n');
    const btn = bf.querySelector('button[type=submit]'); btn.disabled = true; say('', '문의를 보내는 중…');
    try {
      const r = await fetch('/api/inquiry', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { say('', company + ' 도입 문의가 접수되었습니다. 입력하신 이메일로 연락드릴게요.'); bf.reset(); btn.disabled = false; return; }
      if (r.status === 400 || r.status === 429) { say('warn', j.error || '문의를 보내지 못했습니다. 입력 내용을 확인해 주세요.'); btn.disabled = false; return; }
      throw new Error(j.code || String(r.status));
    } catch (_) {
      try { const k = 'saema_b2b_inquiries', a = JSON.parse(localStorage.getItem(k) || '[]'); a.unshift(Object.assign({ at: new Date().toISOString() }, data)); localStorage.setItem(k, JSON.stringify(a.slice(0, 20))); } catch (__) {}
      say('warn', '지금은 문의를 자동으로 전달하지 못했어요. 문의 내용을 이 브라우저에 저장해 두었으니 복사해서 담당자에게 보내 주세요.', text);
      btn.disabled = false;
    }
  });

  setBilling('monthly');
})();
