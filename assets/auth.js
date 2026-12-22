// 로그인 · 가입 화면 (계정 저장은 lib/auth.js: 이 브라우저에만 저장되는 체험용 계정)
(function () {
  const A = window.SAEMA_AUTH;
  const tabs = document.querySelectorAll('[data-auth-tab]');
  const panels = { login: document.getElementById('panelLogin'), signup: document.getElementById('panelSignup'), reset: document.getElementById('panelReset') };
  const statusBox = document.getElementById('authStatus');
  const params = new URLSearchParams(location.search);
  const next = A ? A.safeNext(params.get('next')) : 'app.html';

  // 이미 로그인한 상태라면 바로 워크스페이스로
  if (A && A.user() && params.get('switch') !== '1') { location.replace(next); return; }

  function showStatus(type, msg) {
    if (!statusBox) return;
    statusBox.className = 'notice notice-' + type; statusBox.textContent = msg; statusBox.classList.remove('hidden');
  }
  function switchTab(mode) {
    if (!panels[mode]) mode = 'login';
    tabs.forEach((b) => { const on = b.dataset.authTab === mode; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
    Object.entries(panels).forEach(([k, el]) => { if (el) el.classList.toggle('hidden', k !== mode); });
    if (statusBox) statusBox.classList.add('hidden');
  }
  tabs.forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.authTab)));
  document.querySelectorAll('[data-switch-auth]').forEach((el) => el.addEventListener('click', (e) => { e.preventDefault(); switchTab(el.dataset.switchAuth); }));
  document.querySelectorAll('[data-pw-toggle]').forEach((btn) => btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.pwToggle); if (!input) return;
    const show = input.type === 'password'; input.type = show ? 'text' : 'password'; btn.textContent = show ? '숨김' : '보기'; btn.setAttribute('aria-pressed', String(show));
  }));
  const busy = (form, on) => { const b = form.querySelector('button[type=submit]'); if (b) { b.disabled = on; b.dataset.t = b.dataset.t || b.textContent; b.textContent = on ? '확인 중…' : b.dataset.t; } };
  const go = () => setTimeout(() => { location.href = next; }, 500);

  if (!A) showStatus('warn', '계정 기능을 불러오지 못했어요. 새로고침해 주세요.');

  const loginForm = document.getElementById('loginForm');
  if (loginForm) loginForm.addEventListener('submit', async (e) => {
    e.preventDefault(); if (!A) return;
    const email = loginForm.elements.email.value.trim(), pw = loginForm.elements.password.value;
    if (!email || !pw) { showStatus('warn', '아이디(이메일)와 비밀번호를 입력해 주세요.'); return; }
    busy(loginForm, true); const r = await A.login(email, pw); busy(loginForm, false);
    if (!r.ok) { showStatus('warn', r.msg); loginForm.elements.password.value = ''; loginForm.elements.password.focus(); return; }
    showStatus('ok', r.user.name + '님, 워크스페이스로 이동합니다…'); go();
  });

  const signupForm = document.getElementById('signupForm');
  if (signupForm) signupForm.addEventListener('submit', async (e) => {
    e.preventDefault(); if (!A) return;
    const f = signupForm.elements;
    if (!f.agreeTerms.checked || !f.agreePrivacy.checked) { showStatus('warn', '필수 약관(이용약관 및 개인정보처리방침)에 동의해 주세요.'); return; }
    busy(signupForm, true); const r = await A.signup({ name: f.name.value, email: f.email.value, password: f.password.value, role: f.role.value }); busy(signupForm, false);
    if (!r.ok) { showStatus('warn', r.msg); if (r.code === 'EXISTS') switchTab('login'); return; }
    showStatus('ok', r.user.name + '님 가입이 끝났어요. 이번 달 Pro 체험 3회가 열렸어요. 워크스페이스로 이동합니다…'); go();
  });

  const resetForm = document.getElementById('resetForm');
  if (resetForm) resetForm.addEventListener('submit', (e) => { e.preventDefault(); showStatus('info', '서버 로그인을 연결하면 메일로 재설정할 수 있어요. 지금은 다른 이메일로 새로 가입해 주세요.'); });

  const mode = params.get('mode');
  switchTab(mode === 'signup' || mode === 'reset' ? mode : 'login');
})();
