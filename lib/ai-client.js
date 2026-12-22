// 화면에서 AI를 부르는 공통 길: ① 서버(/api/ai, /api/risk) → ② 서버가 없거나 키가 없을 때 Claude 직접 호출(지원되는 화면에서만)
// - 일시 장애(붐빔·연결 끊김·답 읽기 실패)는 한 번 자동으로 다시 시도합니다.
// - 실패는 코드로 돌려주고 explain()이 사람이 읽는 안내 문장으로 바꿔 줍니다. (원시 "서버 오류 404" 같은 문구는 쓰지 않음)
const URLS = { drawing: '/api/ai', risk: '/api/risk' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- ① 서버 호출 ----
async function viaServer(kind, payload) {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 70000);
  let r;
  try { r = await fetch(URLS[kind], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: ctl.signal }); }
  catch (e) { return { ok: false, code: ctl.signal.aborted ? 'AI_TIMEOUT' : 'NETWORK' }; }
  finally { clearTimeout(tm); }
  let j = null;
  if (/json/i.test(r.headers.get('content-type') || '')) { try { j = await r.json(); } catch (e) { j = null; } }
  if (r.ok) return j ? { ok: true, data: j } : { ok: false, code: 'NO_SERVER' };     // 200인데 JSON이 아니면 정적 호스트가 대신 답한 것
  if (j && j.code === 'NO_KEY') return { ok: false, code: 'NO_KEY' };
  if (j && j.code) return { ok: false, code: j.code, message: j.error };
  if (j && j.error) return { ok: false, code: r.status === 403 ? 'FORBIDDEN' : 'BAD_INPUT', message: j.error };
  if (r.status === 502 || r.status === 503 || r.status === 504 || r.status === 500) return { ok: false, code: r.status === 504 ? 'AI_TIMEOUT' : 'AI_BUSY' };
  return { ok: false, code: 'NO_SERVER' };                                              // 404·405·501 등: 서버 함수가 없는 곳
}

// ---- ② Claude 직접 호출 (artifact 보기 화면의 sample 기능. 없으면 null) ----
// 이 앱은 자체 window.claude(저장소 연결용)를 둘 수 있어요. 거기에 sample이 없으면 바깥 창(artifact 보기 화면)의 것을 차례로 찾아 봅니다.
async function useSample() {
  for (const get of [() => window, () => window.parent, () => window.top]) {
    try {
      const w = get(), c = w && w.claude;
      if (c && typeof c.use === 'function') {
        const s = await Promise.race([c.use('sample'), sleep(8000).then(() => null)]);
        if (typeof s === 'function') return { fn: s, win: w };
      }
    } catch (e) { /* 지원 안 함·다른 출처: 다음 후보로 */ }
  }
  return null;
}
async function viaClaude(kind, payload) {
  const h = await useSample();
  if (!h) return { ok: false, code: 'NO_SAMPLE' };
  const S = await import('./ai-shared.js');
  const input = kind === 'drawing' ? S.drawingInput(payload) : S.riskInput(payload);
  if (!input) return { ok: false, code: 'BAD_INPUT', message: kind === 'risk' ? '작업 설명을 조금 더 적어 주세요.' : '계산 결과가 없어요.' };
  const sys = kind === 'drawing' ? S.DRAWING_SYSTEM : S.RISK_SYSTEM, user = kind === 'drawing' ? S.drawingUser(input) : S.riskUser(input);
  try {
    // 안쪽 iframe에서 만든 옵션 객체는 바깥 창의 sample이 '일반 객체'로 보지 않아 거절하므로, 바깥 창의 Object로 만들어 넘깁니다.
    const q = sys + '\n\n' + user; let res;
    const ask = async () => {
      try { const o = new h.win.Object(); o.cache = false; return await h.fn(q, o); }
      catch (e) { if (e && e.code === 'invalid_request') return await h.fn(q); throw e; }
    };
    // 허용 창을 안 누르면 계속 기다리게 되므로 3분에서 끊습니다.
    res = await Promise.race([ask(), sleep(180000).then(() => { throw { code: 'timeout' }; })]);
    const j = S.parseJson(res && res.text);
    if (!j) return { ok: false, code: 'AI_FAIL' };
    return { ok: true, data: kind === 'drawing' ? S.cleanDrawing(j, 'Claude') : S.cleanRisk(j, 'Claude'), via: 'claude' };
  } catch (e) {
    const c = e && e.code;
    if (c === 'not_granted') return { ok: false, code: 'DENIED' };
    if (c === 'rate_limited') return { ok: false, code: 'AI_BUSY' };
    if (c === 'timeout') return { ok: false, code: 'AI_TIMEOUT' };
    return { ok: false, code: 'AI_FAIL' };
  }
}

const RETRY = new Set(['AI_BUSY', 'AI_FAIL', 'NETWORK']);
// kind: 'drawing' | 'risk'. 돌려주는 값: { ok:true, data, via } 또는 { ok:false, code, message? }
export async function askAi(kind, payload, opts = {}) {
  const say = t => { try { opts.onStatus && opts.onStatus(t); } catch (e) { /* 무시 */ } };
  let r = await viaServer(kind, payload);
  if (!r.ok && RETRY.has(r.code) && !(r.code === 'NETWORK' && navigator.onLine === false)) {
    say('잠깐 막혀서 한 번 더 시도하는 중이에요…'); await sleep(2200);
    r = await viaServer(kind, payload);
  }
  if (r.ok) return { ok: true, data: r.data, via: 'server' };
  if (r.code === 'NO_SERVER' || r.code === 'NO_KEY') {
    say('서버가 없는 화면이라 Claude에게 직접 물어보는 중이에요. 화면에 "Give this artifact access?" 창이 뜨면 Allow(허용)를 눌러 주세요.');
    const d = await viaClaude(kind, payload);
    if (d.ok) return d;
    if (d.code === 'DENIED' || d.code === 'AI_BUSY' || d.code === 'AI_FAIL' || d.code === 'BAD_INPUT') return d;
  }
  return r;
}

// 실패 코드 → 안내 문장, 그리고 다시 눌러 볼 만한 실패인지
export function explain(r) {
  const m = r && r.message, c = r && r.code;
  const T = {
    NO_SERVER: '이 화면에는 AI 서버가 연결돼 있지 않아요. 배포 사이트에서는 서버 키만 넣으면 바로 동작해요.',
    NETWORK: (typeof navigator !== 'undefined' && navigator.onLine === false) ? '인터넷 연결이 끊겨 있어요. 연결을 확인한 뒤 다시 눌러 주세요.' : '서버에 연결하지 못했어요. 잠시 뒤 다시 눌러 주세요.',
    AI_BUSY: 'AI 서버가 잠시 붐벼요. 잠시 뒤 다시 눌러 주세요.',
    AI_TIMEOUT: 'AI 응답이 늦어져 중단했어요. 다시 눌러 주세요.',
    AI_FAIL: 'AI 답변을 읽지 못했어요. 다시 눌러 주세요.',
    AI_AUTH: '서버에 넣은 AI 키가 거절됐어요. 관리자가 키를 확인해야 해요.',
    AI_MODEL: '설정된 AI 모델을 찾지 못했어요. 관리자가 모델 이름을 확인해야 해요.',
    AI_BILLING: 'AI 사용 한도나 크레딧이 부족해요. 관리자가 확인해야 해요.',
    DENIED: 'Claude 사용을 허용하지 않아 AI 분석을 건너뛰었어요. 다시 누르면 허용을 다시 물어봐요.',
    FORBIDDEN: '이 주소에서는 AI를 쓸 수 없어요. 배포 사이트에서 열어 주세요.',
    SHORT: '작업 설명을 조금 더 적어 주세요.',
  };
  return (c === 'BAD_INPUT' || c === 'SHORT') && m ? m : (T[c] || (m && /[가-힣]/.test(m) ? m : T.AI_FAIL));
}
