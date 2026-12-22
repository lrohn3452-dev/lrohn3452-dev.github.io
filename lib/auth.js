/* SAEMA-I 계정 (이 브라우저에 저장되는 체험용 계정)
   - 서버가 없는 정적 사이트라서 계정과 로그인 상태가 이 브라우저(localStorage)에만 저장돼요.
     비밀번호는 PBKDF2로 해시해서 저장하지만, 서버 인증이 아니므로 '보안 인증'은 아니에요.
     같은 브라우저를 쓰는 사람은 계정 목록을 볼 수 있고, 브라우저 데이터를 지우면 계정도 사라져요.
   - 실제 서비스에서는 서버 로그인(이메일·소셜)과 서버 쪽 체험 횟수 집계로 바꿔야 해요.
   - 예전 공용 아이디·비밀번호(앱의 기존 로그인)도 그대로 쓸 수 있어요. 값은 코드에 해시(SHA-256)로만 들어 있고, 맞으면 그 아이디로 로그인돼요.
   - 사용: SAEMA_AUTH.user() → {email, name, role} 또는 null / signup / login / logout / safeNext
     (email 칸에는 이메일 또는 기존 아이디가 들어가요) */
(function () {
  'use strict';
  const UK = 'saema-users-v1', SK = 'saema-auth-v1';
  const LEGACY = '590c783dce35634a13f99f7b25482678536c9a39cf153f1bb83554aa0362e5d1';   // SHA-256('아이디:비밀번호') — 예전 공용 로그인과 같은 값
  let memUsers = null, memSess = null, fails = 0, lockUntil = 0;

  const lget = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const lset = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } };
  const ldel = (k) => { try { localStorage.removeItem(k); } catch (_) { /* 무시 */ } };
  const b64e = (u8) => btoa(String.fromCharCode.apply(null, u8));
  const b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const norm = (e) => String(e || '').trim().toLowerCase();
  const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/;

  function users() {
    try { const j = JSON.parse(lget(UK) || 'null'); if (j && typeof j === 'object') return j; } catch (_) { /* 무시 */ }
    return memUsers || {};
  }
  function saveUsers(u) { memUsers = u; return lset(UK, JSON.stringify(u)); }
  function session() {
    try { const j = JSON.parse(lget(SK) || 'null'); if (j && j.email) return j; } catch (_) { /* 무시 */ }
    return memSess;
  }
  function user() {
    const s = session(); if (!s) return null;
    return { email: s.email, name: s.name || s.email.split('@')[0], role: s.role || '' };
  }
  async function hash(pw, saltB64) {
    if (!(window.crypto && crypto.subtle)) throw new Error('NO_CRYPTO');
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: b64d(saltB64), iterations: 120000, hash: 'SHA-256' }, key, 256);
    return b64e(new Uint8Array(bits));
  }
  function start(u) {
    memSess = { email: u.email, name: u.name, role: u.role || '', at: Date.now() };
    lset(SK, JSON.stringify(memSess));
    try { window.dispatchEvent(new CustomEvent('saema:auth')); } catch (_) { /* 무시 */ }
  }
  const fail = (code, msg) => ({ ok: false, code, msg });
  async function legacyOk(idRaw, pw) {
    try {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(idRaw || '').trim() + ':' + pw));
      return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('') === LEGACY;
    } catch (_) { return false; }
  }

  async function signup(o) {
    const name = String(o && o.name || '').trim().slice(0, 40), email = norm(o && o.email), pw = String(o && o.password || '');
    if (!name) return fail('NAME', '이름을 입력해 주세요.');
    if (!EMAIL.test(email) || email.length > 120) return fail('EMAIL', '이메일 주소를 확인해 주세요.');
    if (pw.length < 8) return fail('PW', '비밀번호는 8자 이상으로 해 주세요.');
    const all = users();
    if (all[email]) return fail('EXISTS', '이미 가입된 이메일이에요. 로그인해 주세요.');
    try {
      const salt = b64e(crypto.getRandomValues(new Uint8Array(16)));
      all[email] = { name, email, role: String(o.role || '').slice(0, 20), salt, hash: await hash(pw, salt), createdAt: Date.now() };
    } catch (e) { return fail('CRYPTO', '이 브라우저에서는 계정을 만들 수 없어요. 최신 브라우저에서 https 주소로 열어 주세요.'); }
    if (!saveUsers(all)) return fail('STORE', '이 브라우저에 계정을 저장하지 못했어요. 시크릿 모드나 저장 공간 설정을 확인해 주세요.');
    start(all[email]);
    return { ok: true, user: user() };
  }
  async function login(emailRaw, password) {
    const wait = lockUntil - Date.now();
    if (wait > 0) return fail('LOCK', '시도가 너무 많아요. ' + Math.ceil(wait / 1000) + '초 뒤에 다시 해 주세요.');
    const email = norm(emailRaw), u = users()[email];
    let ok = false;
    try { ok = !!u && (await hash(String(password || ''), u.salt)) === u.hash; } catch (e) { /* 계정 확인 실패: 기존 아이디도 확인해 봐요 */ }
    if (ok) { fails = 0; start(u); return { ok: true, user: user() }; }
    // 예전 공용 아이디·비밀번호
    if (await legacyOk(emailRaw, String(password || ''))) {
      const id = String(emailRaw).trim().slice(0, 60);
      fails = 0; start({ email: id, name: id, role: '기존 계정' });
      return { ok: true, user: user(), legacy: true };
    }
    fails += 1; if (fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; }
    return fail('BAD', '아이디(이메일) 또는 비밀번호가 맞지 않아요. 이 브라우저에서 가입한 계정이나 기존 아이디로 로그인할 수 있어요.');
  }
  function logout() { memSess = null; ldel(SK); try { window.dispatchEvent(new CustomEvent('saema:auth')); } catch (_) { /* 무시 */ } }
  // 로그인 뒤 이동할 곳: 같은 사이트의 app.html(과 #해시)만 허용
  function safeNext(raw) {
    const s = String(raw || '');
    return /^app\.html(#[\w-]{0,40})?$/.test(s) ? s : 'app.html';
  }
  window.addEventListener('storage', (e) => { if (e.key === SK || e.key === UK) { try { window.dispatchEvent(new CustomEvent('saema:auth')); } catch (_) { /* 무시 */ } } });
  window.SAEMA_AUTH = { user, signup, login, logout, safeNext, count: () => Object.keys(users()).length };
})();
