/* SAEMA-I 플랜: Free(항상 무료) · Pro 기능은 로그인한 계정마다 '매월 3회' 체험
   - 계정은 lib/auth.js(이 브라우저의 체험용 계정). 체험 횟수는 계정별·달별(한국 시간 기준)로 세고, 매월 1일에 3회로 다시 채워져요.
   - Pro 기능(AI 분석·워터마크 없는 PDF·Word·Excel)은 'Pro 체험 중'일 때만 열리고, 성공할 때마다 이번 달 체험이 1회씩 줄어요.
   - Free 상태에서 Pro 기능을 누르면 안내 창이 뜨고, [Pro 체험 시작]을 누르면 같은 기능을 바로 이어서 실행해요.
   - 이번 달 3회를 다 쓰면 자동으로 Free로 돌아가요. Free 기능은 계속 쓸 수 있어요.
   - 횟수는 이 브라우저(localStorage)에만 저장해요. 브라우저 데이터를 지우거나 새 계정을 만들면 되돌아가므로, 실제 유료화에는 서버 로그인과 서버 집계가 필요해요.
   - 쓰는 법: const t = SAEMA_PLAN.guard('기능 이름', 다시실행함수); if (!t) return; … 성공하면 t.done(); (null이면 안내 창이 이미 떴어요) */
(function () {
  'use strict';
  const KEY = 'saema-plan-v2', MAX = 3;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DEMO = /[?&]demo=1\b/.test(location.search);   // app.html?demo=1 에서만 '초기화(시연용)' 버튼 표시
  let mem = null;

  // 시계: 한국 시간 기준 '이번 달' (시험용으로 window.__saemaNow 함수를 두면 그 시각을 써요)
  const now = () => (typeof window.__saemaNow === 'function' ? window.__saemaNow() : new Date());
  const monthKey = () => now().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' }).slice(0, 7);
  const monthNo = () => Number(monthKey().slice(5, 7));
  const nextNo = () => (monthNo() % 12) + 1;
  const me = () => { try { return window.SAEMA_AUTH ? window.SAEMA_AUTH.user() : null; } catch (_) { return null; } };

  function loadAll() {
    try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && typeof j === 'object' && j.users && typeof j.users === 'object') return j; } catch (_) { /* 저장소 사용 불가 */ }
    return mem || { users: {} };
  }
  function saveAll(a) { mem = a; try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (_) { /* 메모리에만 */ } }
  // 이 계정의 이번 달 기록 (없으면 만들어요)
  function rec(all, email, mk) {
    const u = (all.users[email] = all.users[email] && typeof all.users[email] === 'object' ? all.users[email] : { plan: 'free', months: {} });
    u.months = u.months && typeof u.months === 'object' ? u.months : {};
    const m = (u.months[mk] = u.months[mk] && typeof u.months[mk] === 'object' ? u.months[mk] : { used: 0, log: [] });
    m.used = Math.max(0, Math.min(MAX, m.used | 0));
    m.log = (Array.isArray(m.log) ? m.log : []).slice(-MAX).map((x) => ({ f: String(x && x.f || '').slice(0, 40), at: Number(x && x.at) || 0 }));
    return { u, m };
  }
  function status() {
    const user = me(), mk = monthKey();
    if (!user) return { guest: true, user: null, plan: 'free', active: false, max: MAX, used: 0, left: 0, log: [], month: mk, monthNo: monthNo(), nextNo: nextNo() };
    const { u, m } = rec(loadAll(), user.email, mk);
    const left = MAX - m.used, plan = u.plan === 'pro' && left > 0 ? 'pro' : 'free';
    return { guest: false, user, plan, active: plan === 'pro', max: MAX, used: m.used, left, log: m.log, month: mk, monthNo: monthNo(), nextNo: nextNo() };
  }
  const pad = (n) => String(n).padStart(2, '0');
  const when = (t) => { const d = new Date(t); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const dots = (left) => '<span class="pl-dots" aria-hidden="true">' + [0, 1, 2].map((i) => '<i class="' + (i < left ? 'on' : '') + '"></i>').join('') + '</span>';

  /* ---- 알림 ---- */
  let tt = 0;
  function toast(t) {
    let el = $('plToast');
    if (!el) { el = document.createElement('div'); el.id = 'plToast'; el.className = 'pl-toast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
    el.textContent = t; el.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('show'), 4200);
  }

  /* ---- 플랜 전환 (Free ⇄ Pro 체험) ---- */
  function setPlan(p) {
    const user = me(); if (!user) { loginModal('Pro 체험'); return false; }
    const all = loadAll(), { u, m } = rec(all, user.email, monthKey());
    if (p === 'pro') {
      if (m.used >= MAX) { paywall('Pro 체험'); return false; }
      if (u.plan !== 'pro') { u.plan = 'pro'; saveAll(all); toast('Pro 체험을 시작했어요. ' + monthNo() + '월 남은 체험 ' + (MAX - m.used) + '회 · PRO 표시 기능을 쓸 때마다 1회씩 줄어요.'); emit(); }
      return true;
    }
    if (u.plan !== 'free') { u.plan = 'free'; saveAll(all); toast('Free 플랜으로 보고 있어요. ' + monthNo() + '월 남은 Pro 체험은 ' + (MAX - m.used) + '회예요.'); emit(); }
    return true;
  }

  /* ---- 업그레이드 안내 창 (Pro 기능을 Free에서 눌렀거나, 체험을 다 썼을 때) ---- */
  let back = null, pending = null;
  function closeModal() { const m = $('plModal'); if (m) m.hidden = true; document.removeEventListener('keydown', onKey, true); pending = null; if (back && back.focus) { try { back.focus(); } catch (_) { /* 무시 */ } } back = null; }
  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); closeModal(); } }
  function loginModal(label) {
    let m = $('plModal');
    if (!m) { m = makeModal(); }
    pending = null;
    const next = 'login.html?next=' + encodeURIComponent('app.html' + location.hash);
    m.innerHTML = '<div class="pl-modal-box"><div class="pl-modal-head"><h3 id="plModalT">로그인하면 매월 3회 체험할 수 있어요</h3><button type="button" class="pl-ghost sm" data-pl-close>닫기</button></div>'
      + '<p>‘' + esc(label || 'Pro 기능') + '’은 로그인한 계정에서 체험할 수 있어요. 가입하면 이번 달 체험 ' + MAX + '회가 바로 열리고, 매월 1일에 다시 채워져요.</p>'
      + '<div class="pl-modal-foot"><a class="pl-btn pri" style="max-width:240px" href="' + next + '">로그인 · 가입하기</a><button type="button" class="pl-ghost" data-pl-close>닫기</button></div></div>';
    back = document.activeElement; m.hidden = false; document.addEventListener('keydown', onKey, true);
    const b = m.querySelector('.pl-btn'); if (b) b.focus();
  }
  function makeModal() {
    const m = document.createElement('div'); m.id = 'plModal'; m.className = 'pl-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'plModalT'); m.hidden = true;
    document.body.appendChild(m);
    m.addEventListener('click', (e) => {
      if (e.target === m || e.target.closest('[data-pl-close]')) { closeModal(); return; }
      if (e.target.closest('[data-pl-go]')) {
        const run = pending; pending = null;
        if (setPlan('pro')) { closeModal(); if (typeof run === 'function') setTimeout(run, 80); }
      }
    });
    return m;
  }
  function paywall(label, retry) {
    const s = status(), ended = s.left <= 0;
    if (s.guest) { loginModal(label); return; }
    const m = $('plModal') || makeModal();
    pending = typeof retry === 'function' ? retry : null;
    const what = esc(label || 'Pro 기능');
    m.innerHTML = '<div class="pl-modal-box"><div class="pl-modal-head"><h3 id="plModalT">' + (ended ? s.monthNo + '월 Pro 체험 ' + MAX + '회를 모두 사용했어요' : '더 많은 AI 분석과 워터마크 없는 출력이 필요하신가요?') + '</h3><button type="button" class="pl-ghost sm" data-pl-close>닫기</button></div>'
      + '<p>' + (ended
        ? '‘' + what + '’은 Pro 기능이라 이번 달에는 더 열 수 없어요. ' + s.nextNo + '월 1일에 체험 ' + MAX + '회가 다시 채워져요. 계산·점검·위험성 평가 작성 같은 Free 기능은 계속 쓸 수 있어요.'
        : '‘' + what + '’은 Pro 기능이에요. 체험을 시작하면 이번 달 ' + MAX + '회까지 써 볼 수 있고, 지금 누른 기능도 바로 이어서 실행해요.') + '</p>'
      + '<div class="pl-modal-cols">'
      + '<div class="warm"><b>Pro (₩29,000/월)</b><small>AI 분석 · 워터마크 없는 PDF · Word · Excel</small><div class="pl-meter sm">' + dots(s.left) + '<span>' + s.monthNo + '월 체험 ' + s.left + '/' + MAX + '회 남음</span></div>'
      + (ended ? '<a class="pl-btn" href="#plans" data-pl-close>플랜 비교 보기</a>' : '<button type="button" class="pl-btn pri" data-pl-go>Pro 체험 시작' + (retry ? ' · 바로 실행' : '') + '</button>') + '</div>'
      + '<div><b>Team B2B (₩99,000/월~)</b><small>다중 현장 · 로고/결재선 · 법령 알림</small><div class="pl-meter sm"><span>체험판 없음 · 견적 안내</span></div><a class="pl-btn dark" href="#plans" data-pl-close data-pl-b2b>도입 견적 문의</a></div>'
      + '</div><div class="pl-modal-foot"><a href="#plans" data-pl-close>전체 요금제 · 건당 크레딧 · ROI 계산기 보기 →</a><button type="button" class="pl-ghost" data-pl-close>Free로 계속 쓰기</button></div></div>';
    back = document.activeElement; m.hidden = false; document.addEventListener('keydown', onKey, true);
    const b = m.querySelector('.pl-btn.pri') || m.querySelector('.pl-btn'); if (b) b.focus();
  }

  /* ---- 사용 ---- */
  function consume(label) {
    const user = me(); if (!user) return;
    const all = loadAll(), { u, m } = rec(all, user.email, monthKey()); if (m.used >= MAX) return;
    m.used += 1; m.log.push({ f: String(label || 'Pro 기능').slice(0, 40), at: now().getTime() }); m.log = m.log.slice(-MAX);
    const left = MAX - m.used;
    if (left <= 0) u.plan = 'free';   // 이번 달 체험을 다 쓰면 Free로 돌아가요
    saveAll(all);
    toast(left > 0 ? 'Pro 체험 1회를 사용했어요 · ' + monthNo() + '월 남은 체험 ' + left + '회' : monthNo() + '월 Pro 체험 ' + MAX + '회를 모두 사용했어요. Free 플랜으로 돌아왔어요. ' + nextNo() + '월 1일에 다시 채워져요.');
    emit();
  }
  function guard(label, retry) {
    const s = status();
    if (s.guest) { loginModal(label); return null; }
    if (s.left <= 0) { paywall(label); return null; }
    if (!s.active) { paywall(label, retry); return null; }
    let fin = false;
    return { label, done() { if (fin) return; fin = true; consume(label); }, cancel() { fin = true; } };
  }
  let resetArm = 0;
  function reset() {   // 시연용(?demo=1): 이 계정의 이번 달만 3회로 되돌려요
    const user = me(); if (!user) return;
    const all = loadAll(), { u, m } = rec(all, user.email, monthKey()); m.used = 0; m.log = []; u.plan = 'free'; saveAll(all);
    toast(monthNo() + '월 체험 횟수를 ' + MAX + '회로 되돌렸어요.'); emit();
  }

  /* ---- 화면 표시 ---- */
  function pill() {
    let p = $('planPill'); if (p) return p;
    const sb = document.querySelector('.side-bottom'); if (!sb || !sb.parentNode) return null;
    p = document.createElement('div'); p.id = 'planPill'; p.className = 'plan-pill';
    sb.parentNode.insertBefore(p, sb); return p;
  }
  function chip() {
    let c = $('plChip'); if (c) return c;
    const t = document.querySelector('.topbar .top-status'); if (!t || !t.parentNode) return null;
    c = document.createElement('a'); c.id = 'plChip'; c.className = 'pl-chip'; c.href = '#plans';
    t.parentNode.insertBefore(c, t); return c;
  }
  function seg(s) {
    return '<div class="pl-seg" role="group" aria-label="플랜 보기 전환"><button type="button" data-pl-set="free" aria-pressed="' + (!s.active) + '" class="' + (!s.active ? 'on' : '') + '">Free</button>'
      + '<button type="button" data-pl-set="pro" aria-pressed="' + s.active + '" class="' + (s.active ? 'on' : '') + '"' + (s.left <= 0 ? ' disabled' : '') + '>Pro 체험</button></div>';
  }
  const initial = (n) => (String(n || '?').trim().charAt(0) || '?').toUpperCase();
  const planName = (s) => (s.guest ? '로그인 전' : s.active ? 'Pro 체험 중' : 'Free 플랜');
  function render() {
    const s = status(), used = s.used, pct = Math.round(used / MAX * 100), mo = s.monthNo + '월';
    document.querySelectorAll('[data-pl-left]').forEach((e) => { e.textContent = String(s.left); });
    document.querySelectorAll('[data-pl-max]').forEach((e) => { e.textContent = String(MAX); });
    document.querySelectorAll('[data-pl-month]').forEach((e) => { e.textContent = mo; });
    document.querySelectorAll('[data-pl-next]').forEach((e) => { e.textContent = s.nextNo + '월'; });
    document.querySelectorAll('[data-pl-proleft]').forEach((e) => { e.textContent = s.guest ? '로그인 필요' : s.left > 0 ? '체험 ' + s.left + '회 남음' : '체험 끝'; e.classList.toggle('out', s.guest || s.left <= 0); });
    // 사이드바: 계정 + 이번 달 사용량 카드
    const p = pill();
    if (p) {
      p.className = 'plan-pill' + (s.active ? ' pro' : '');
      if (s.guest) {
        p.innerHTML = '<div class="pp-top"><b>로그인 전</b></div><small>로그인하면 매월 Pro 체험 ' + MAX + '회가 열려요.</small>'
          + '<a class="pp-btn" href="login.html?next=' + encodeURIComponent('app.html' + location.hash) + '">로그인 · 가입</a>';
      } else {
        p.innerHTML = '<div class="pp-user"><span class="pp-av" aria-hidden="true">' + esc(initial(s.user.name)) + '</span><div><b>' + esc(s.user.name) + '</b><small>' + esc(s.user.email) + '</small></div></div>'
          + '<div class="pp-top"><b>' + planName(s) + '</b><a href="#plans">플랜 안내</a></div>'
          + '<div class="pl-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + MAX + '" aria-valuenow="' + used + '" aria-label="' + mo + ' Pro 체험 사용량"><span style="width:' + pct + '%"></span></div>'
          + '<small>' + mo + ' 체험 ' + used + ' / ' + MAX + '회 사용' + (s.left > 0 ? ' · ' + s.left + '회 남음' : ' · ' + s.nextNo + '월 1일에 다시 채워져요') + '</small>'
          + (s.left <= 0 ? '<a class="pp-btn" href="#plans">플랜 안내 보기</a>' : s.active ? '<button type="button" class="pp-btn ghost" data-pl-set="free">Free로 보기</button>' : '<button type="button" class="pp-btn" data-pl-set="pro">Pro 전환 · 체험 ' + s.left + '회</button>') + '<button type="button" class="pp-out" data-pl-logout>로그아웃</button>';
      }
    }
    // 상단 칩
    const c = chip();
    if (c) { c.dataset.s = s.guest ? 'out' : s.active ? 'pro' : s.left > 0 ? 'free' : 'out'; c.innerHTML = s.guest ? '로그인하면 월 ' + MAX + '회 체험' : '<span class="pc-a">' + planName(s) + ' · </span>' + mo + (s.left > 0 ? ' 체험 ' + s.left + '회 남음' : ' 체험 끝'); }
    // 시작하기 칩
    const hc = $('hmPlan'); if (hc) { hc.dataset.s = !s.guest && s.left > 0 ? 'ok' : 'warn'; hc.lastElementChild.textContent = s.guest ? '로그인하면 매월 Pro 체험 ' + MAX + '회' : planName(s) + ' · ' + mo + ' Pro 체험 ' + s.left + '/' + MAX + '회 남음'; }
    // 요금제 화면
    const free = document.querySelector('#plans .pl-card.free .pl-now'); if (free) free.hidden = s.active;
    const pb = document.querySelector('#plans .pl-card.pick .pl-badge'); if (pb) pb.textContent = s.guest ? '로그인 후 월 ' + MAX + '회' : s.active ? '체험 중' : s.left > 0 ? '월 ' + MAX + '회 무료 체험' : mo + ' 체험 끝';
    const tryBtn = $('plTry'); if (tryBtn) tryBtn.textContent = s.guest ? '로그인하고 체험하기' : s.left <= 0 ? mo + ' 체험을 모두 사용했어요' : s.active ? 'Pro 체험 중 · ' + s.left + '회 남음' : 'Pro ' + MAX + '회 체험 시작';
    const mini = $('plTrialMini'); if (mini) mini.innerHTML = dots(s.left) + '<span>' + (s.guest ? '로그인하면 월 ' + MAX + '회 체험' : s.left > 0 ? mo + ' 체험 ' + s.left + '/' + MAX + '회 남음' : mo + ' 체험을 모두 사용했어요') + '</span>';
    const box = $('plTrialBox');
    if (box) {
      box.innerHTML = '<div class="pl-boxhead"><div><span class="pl-tag">매월 Pro ' + MAX + '회 체험</span><h3>Pro 기능을 매월 ' + MAX + '번까지 써 볼 수 있어요</h3></div>' + (s.guest ? '' : seg(s)) + '</div>'
        + '<p>결제 연동 전이라 Pro 기능을 체험판으로 열어 두었어요. 로그인한 계정마다 한 달에 ' + MAX + '번까지, <b>Pro 체험 중</b>일 때 화면의 <b class="pro-tag">PRO</b> 표시 기능을 쓸 때마다 1회씩 줄어요. 성공하지 못한 시도는 줄지 않고, ' + MAX + '회를 다 쓰면 자동으로 Free로 돌아가요. 체험 횟수는 매월 1일(한국 시간)에 ' + MAX + '회로 다시 채워져요.</p>'
        + '<div class="pl-meter"><div class="pl-meter-top">' + dots(s.left) + '<strong>' + (s.guest ? '로그인하면 이번 달 체험 ' + MAX + '회가 열려요' : planName(s) + ' · ' + mo + ' 남은 체험 ' + s.left + '/' + MAX + '회') + '</strong></div><div class="pl-bar wide" aria-hidden="true"><span style="width:' + pct + '%"></span></div></div>'
        + '<ul class="pl-used">' + (s.log.length ? s.log.map((x, i) => '<li><span>' + (i + 1) + '회</span><b>' + esc(x.f) + '</b><time>' + esc(x.at ? when(x.at) : '') + '</time></li>').join('') : '<li class="none">' + (s.guest ? '로그인 후 사용 기록이 여기에 쌓여요.' : mo + '에 사용한 체험이 아직 없어요.') + '</li>') + '</ul>'
        + '<div class="pl-tryrow"><a class="pl-btn pri" href="#drawing">AI 도면 분석 체험</a><a class="pl-btn" href="#risk">위험성 평가에서 체험</a></div>'
        + '<p class="pl-fine">체험 횟수는 계정별로 이 브라우저에만 저장돼요.' + (DEMO && !s.guest ? ' <button type="button" class="pl-link" data-pl-reset>이번 달 체험 횟수 초기화 (시연용)</button>' : '') + '</p>';
    }
  }
  function emit() { render(); try { window.dispatchEvent(new CustomEvent('saema:plan')); } catch (_) { /* 무시 */ } }

  document.addEventListener('click', (e) => {
    const sw = e.target.closest('[data-pl-set]');
    if (sw) { e.preventDefault(); if (!sw.disabled) setPlan(sw.dataset.plSet === 'pro' ? 'pro' : 'free'); return; }
    const lo = e.target.closest('[data-pl-logout]');
    if (lo) { e.preventDefault(); try { window.SAEMA_AUTH.logout(); } catch (_) { /* 무시 */ } location.href = 'index.html'; return; }
    const b = e.target.closest('[data-pl-reset]'); if (!b) return;
    if (Date.now() - resetArm < 3500) { resetArm = 0; reset(); } else { resetArm = Date.now(); b.textContent = '한 번 더 누르면 초기화돼요'; setTimeout(() => { if (b.isConnected && resetArm) { b.textContent = '이번 달 체험 횟수 초기화 (시연용)'; resetArm = 0; } }, 3600); }
  });
  // 요금제 카드의 'Pro 체험 시작': 체험을 켜고 같은 화면의 체험 현황으로 이동 (#해시 라우팅과 섞이지 않게 직접 스크롤)
  document.addEventListener('click', (e) => {
    const g = e.target.closest('#plTry'); if (!g) return; e.preventDefault(); e.stopPropagation();
    if (status().left > 0) setPlan('pro'); else paywall('Pro 체험');
    const t = $('plTrialBox'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, true);
  // 안내 창의 '도입 견적 문의'는 요금제 화면의 견적 폼으로 이동
  document.addEventListener('click', (e) => { if (!e.target.closest('[data-pl-b2b]')) return; setTimeout(() => { const f = $('plB2b'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 250); });
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === 'saema-auth-v1') emit(); });
  window.addEventListener('saema:auth', () => emit());

  window.SAEMA_PLAN = { MAX, monthKey, status, guard, paywall, setPlan, reset, onChange: (fn) => window.addEventListener('saema:plan', fn) };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render); else render();
  setTimeout(render, 400); // 늦게 그려지는 칩(시작하기)용
})();
