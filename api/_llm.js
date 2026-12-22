// AI 호출 공통: 서버에 설정된 키(ANTHROPIC / OPENAI / GEMINI) 중 하나로 JSON 응답을 받습니다. 키는 환경변수에만 둡니다.
// - 일시 장애(429·5xx·연결 끊김)는 시간이 남으면 한 번 더 시도합니다. 응답이 중간에 잘려도 읽을 수 있는 만큼 복구합니다.
// - 실패는 코드(AI_BUSY·AI_TIMEOUT·AI_AUTH·AI_MODEL·AI_BILLING·AI_FAIL)로 구분해 화면이 알맞은 안내를 보여 줍니다.
export function pickProvider(SYSTEM) {
  const env = process.env, m = env.AI_MODEL;
  const maxTok = Math.max(1024, Math.min(8000, Number(env.AI_MAX_TOKENS) || 4096));
  if (env.ANTHROPIC_API_KEY) {
    const model = m || 'claude-sonnet-4-5';
    return { model, call: u => post('https://api.anthropic.com/v1/messages', { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      { model, max_tokens: maxTok, system: SYSTEM, messages: [{ role: 'user', content: u }] }).then(j => (j.content || []).map(c => c.text || '').join('')) };
  }
  if (env.OPENAI_API_KEY) {
    const model = m || 'gpt-4o-mini';
    return { model, call: u => post('https://api.openai.com/v1/chat/completions', { authorization: 'Bearer ' + env.OPENAI_API_KEY },
      { model, max_tokens: maxTok, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: u }] }).then(j => j.choices?.[0]?.message?.content || '') };
  }
  if (env.GEMINI_API_KEY) {
    const model = m || 'gemini-3.5-flash';
    const one = (md, u, ms) => post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(md)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`, {},
      { systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: u }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: maxTok, thinkingConfig: { thinkingLevel: 'low' } } }, ms, false)
      .then(j => (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join(''));
    const P = { model, call: async u => { try { return await one(model, u, 30000); } catch (e) {
      if (!['AI_BUSY', 'AI_TIMEOUT', 'AI_MODEL'].includes(e.code)) throw e; P.model = env.AI_FALLBACK || 'gemini-flash-lite-latest'; return one(P.model, u, 22000); } } };
    return P;
  }
  return null;
}

const wait = ms => new Promise(r => setTimeout(r, ms));
function fail(code, msg, status) { const e = new Error(msg); e.code = code; e.upstream = status || 0; return e; }

// 상태 코드·오류 이름을 화면용 코드로 바꿈
function classify(status, msg, err) {
  if (err) return fail(/Timeout|Abort/i.test(err.name + ' ' + err.message) ? 'AI_TIMEOUT' : 'AI_BUSY', String(err.message || err), 0);
  if (status === 401 || status === 403) return fail('AI_AUTH', msg, status);
  if (status === 404) return fail('AI_MODEL', msg, status);
  if (status === 400 && /credit|billing|quota|balance/i.test(msg)) return fail('AI_BILLING', msg, status);
  if (status === 429 || status === 408 || status >= 500) return fail('AI_BUSY', msg, status);
  return fail('AI_FAIL', msg, status);
}

// retry=true: 일시 장애면 한 번 더. 함수 제한(60초) 안에서 끝나도록 남은 시간만큼만 기다림
export async function post(url, headers, payload, ms = 42000, retry = true) {
  const t0 = Date.now();
  for (let n = 0; ; n++) {
    const left = n ? Math.max(6000, 54000 - (Date.now() - t0)) : ms;
    let e;
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(payload), signal: AbortSignal.timeout(left) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) return j;
      e = classify(r.status, (j.error && (j.error.message || j.error)) || ('HTTP ' + r.status));
    } catch (err) { e = classify(0, '', err); }
    console.error('[ai]', e.code, e.upstream, String(e.message).slice(0, 160));
    const quick = Date.now() - t0 < 25000;
    if (!(retry && n === 0 && quick && (e.code === 'AI_BUSY' || e.code === 'AI_TIMEOUT'))) throw e;
    await wait(900);
  }
}

// 오류 → 화면에 보낼 응답
export function failure(e) {
  const code = (e && e.code) || 'AI_FAIL';
  const MSG = {
    AI_BUSY: 'AI 서버가 잠시 붐벼요. 잠시 뒤 다시 눌러 주세요.',
    AI_TIMEOUT: 'AI 응답이 늦어져 중단했어요. 다시 눌러 주세요.',
    AI_AUTH: '서버에 넣은 AI 키가 거절됐어요. 관리자가 키를 확인해야 해요.',
    AI_MODEL: '설정된 AI 모델을 찾지 못했어요. 관리자가 모델 이름(AI_MODEL)을 확인해야 해요.',
    AI_BILLING: 'AI 사용 한도나 크레딧이 부족해요. 관리자가 결제·한도를 확인해야 해요.',
    AI_FAIL: 'AI 답변을 읽지 못했어요. 다시 눌러 주세요.',
  };
  return { status: code === 'AI_TIMEOUT' ? 504 : 502, body: { error: MSG[code] || MSG.AI_FAIL, code: MSG[code] ? code : 'AI_FAIL' } };
}

// JSON 읽기·복구는 화면의 직접 호출 경로와 같이 쓰도록 lib/ai-shared.js에 둡니다.
export { parseJson, repairJson } from '../lib/ai-shared.js';
