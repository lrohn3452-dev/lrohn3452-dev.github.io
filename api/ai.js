// AI 도면 분석·절감 제안 중계 (키는 Vercel 환경변수에만 둡니다)
// - ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY 중 설정된 것을 순서대로 씁니다. AI_MODEL로 모델을 바꿀 수 있어요.
// - 원칙(기획서 5장): AI는 해석·설명·점검만 하고, 수치는 앱 계산 엔진 값을 그대로 씁니다. 근거 없는 수치를 만들지 않습니다.
// - 키가 없으면 503 NO_KEY → 화면은 앱 규칙 분석만 보여 줍니다.

const SYSTEM = `너는 한국 전기설비 도면을 검토하는 보조 엔지니어다. 한국어로 짧고 분명하게 쓴다.
규칙:
1) 수치 계산은 하지 않는다. 입력 JSON의 engine 값(부하 합계, 전류, 차단기, 전선, 전압강하, 판정)을 그대로 인용한다.
2) 도면 글자(text)에 없는 값을 지어내지 않는다. 모르면 missing에 "무엇을 확인해야 하는지" 적는다.
3) 적합/부적합 판정은 engine.rows[].state와 src(도면값 full/part/none)를 따른다. src가 none인 회로를 적합이라고 말하지 않는다.
4) 근거 기준은 KEC 조항 번호나 IEC 번호까지만 쓰고 원문을 길게 인용하지 않는다.
5) 최종 판단은 전기기술자가 한다는 전제를 지킨다(문장마다 반복하지는 않는다).
반드시 아래 JSON 하나만 출력한다(코드블록 금지):
{"summary":"도면 전체를 2~3문장으로 요약","drawing":{"kind":"단선결선도|부하표|평면 배선도|기타","system":"예: 3상4선 380/220V 또는 미확인","panels":["분전반 이름"],"notes":"도면 성격 한 줄"},
"findings":[{"level":"위험|주의|확인","title":"짧은 제목","detail":"무엇이 왜 문제인지, engine 수치 인용","target":"회로/분전반 이름 또는 빈 문자열","ref":"KEC 조항 등 또는 빈 문자열"}],
"missing":["도면에 없어 확인이 필요한 값"],
"items":[{"title":"절감 방안","priority":"높음|보통|낮음","kwh":null,"why":"근거","how":"실행 방법"}],
"caution":"한 줄 주의사항"}
findings는 중요한 순서로 최대 8개, items는 최대 4개. items의 kwh는 입력 local.items에 같은 항목 값이 있을 때만 그 값을 쓰고 아니면 null.`;

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'POST 요청만 지원합니다.' }); }
  if (!sameSite(req)) return res.status(403).json({ error: '허용되지 않은 요청입니다.' });

  const P = pickProvider();
  if (!P) return res.status(503).json({ error: 'AI 키가 서버에 설정되지 않았습니다.', code: 'NO_KEY' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  if (!body || typeof body !== 'object') return res.status(400).json({ error: '요청 형식이 올바르지 않습니다.' });

  const input = {
    file: String(body.file || '').slice(0, 120),
    text: String(body.text || '').slice(0, 8000),
    engine: slim(body.data),
    local: body.local || null,
  };
  if (!input.engine || !Array.isArray(input.engine.rows)) return res.status(400).json({ error: '계산 결과가 없습니다.' });
  const user = '아래는 전기 도면에서 앱 계산 엔진이 뽑은 회로별 계산 결과(engine)다. 도면 원문은 주지 않는다. 규칙대로 검토해 JSON으로 답하라.\n' + JSON.stringify(input);

  try {
    const raw = await P.call(user);
    const j = parseJson(raw);
    if (!j) throw new Error('AI 응답을 읽지 못했습니다.');
    return res.status(200).json(clean(j, P.model));
    // 참고: 화면(ai-board.js)은 도면 글자·파일 이름을 보내지 않고 계산 결과만 보냄
  } catch (e) {
    return res.status(502).json({ error: String(e && e.message || e).slice(0, 200), code: 'AI_FAIL' });
  }
}

function pickProvider() {
  const env = process.env, m = env.AI_MODEL;
  if (env.ANTHROPIC_API_KEY) {
    const model = m || 'claude-sonnet-4-5';
    return { model, call: u => post('https://api.anthropic.com/v1/messages', { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      { model, max_tokens: 2500, system: SYSTEM, messages: [{ role: 'user', content: u }] }).then(j => (j.content || []).map(c => c.text || '').join('')) };
  }
  if (env.OPENAI_API_KEY) {
    const model = m || 'gpt-4o-mini';
    return { model, call: u => post('https://api.openai.com/v1/chat/completions', { authorization: 'Bearer ' + env.OPENAI_API_KEY },
      { model, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: u }] }).then(j => j.choices?.[0]?.message?.content || '') };
  }
  if (env.GEMINI_API_KEY) {
    const model = m || 'gemini-3.5-flash';
    const one = (md, u, ms) => post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(md)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`, {},
      { systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: u }] }], generationConfig: { responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'low' } } }, ms).then(j => (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join(''));
    const P = { model, call: async u => { try { return await one(model, u, 32000); } catch (e) { // 혼잡·시간 초과면 가벼운 모델로 한 번 더
      if (!/ 503| 429|timeout|aborted/i.test(String(e.message))) throw e; P.model = env.AI_FALLBACK || 'gemini-flash-lite-latest'; return one(P.model, u, 22000); } } };
    return P;
  }
  return null;
}

async function post(url, headers, payload, ms = 55000) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(payload), signal: AbortSignal.timeout(ms) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('AI 서버 오류 ' + r.status + (j.error?.message ? ': ' + j.error.message : ''));
  return j;
}

function slim(d) {
  if (!d || typeof d !== 'object') return null;
  const K = ['name', 'kind', 'kw', 'amp', 'Pin', 'I', 'In', 'A', 'vd', 'vdLim', 'src', 'state', 'page', 'start', 'L'];
  const rows = (Array.isArray(d.rows) ? d.rows.slice(0, 80) : []).map(r => Object.fromEntries(K.filter(k => r[k] != null && r[k] !== '').map(k => [k, r[k]])));
  const x = d.x || {};
  return { kw: d.kw, x: { d: x.d, pf: x.pf, m: x.m, need: x.need, std: x.std }, op: d.op, decl: d.decl || null, tr: d.tr || null, pages: d.pages || null, rows };
}

function parseJson(s) {
  s = String(s || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(s); } catch { }
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch { } }
  return null;
}

function clean(j, model) {
  const str = (v, n = 400) => String(v == null ? '' : v).slice(0, n);
  const lv = v => ['위험', '주의', '확인'].includes(v) ? v : '확인';
  const pr = v => ['높음', '보통', '낮음'].includes(v) ? v : '보통';
  const d = j.drawing || {};
  return {
    model,
    summary: str(j.summary, 600),
    drawing: { kind: str(d.kind, 40), system: str(d.system, 60), panels: (Array.isArray(d.panels) ? d.panels : []).slice(0, 12).map(x => str(x, 40)), notes: str(d.notes, 200) },
    findings: (Array.isArray(j.findings) ? j.findings : []).slice(0, 8).map(f => ({ level: lv(f.level), title: str(f.title, 80), detail: str(f.detail, 400), target: str(f.target, 60), ref: str(f.ref, 60) })),
    missing: (Array.isArray(j.missing) ? j.missing : []).slice(0, 8).map(x => str(x, 160)),
    items: (Array.isArray(j.items) ? j.items : []).slice(0, 4).map(i => ({ title: str(i.title, 80), priority: pr(i.priority), kwh: typeof i.kwh === 'number' && isFinite(i.kwh) ? i.kwh : null, why: str(i.why, 400), how: str(i.how, 300) })),
    caution: str(j.caution, 200),
  };
}

function sameSite(req) {
  const from = req.headers.origin || req.headers.referer;
  if (!from) return true;
  try { return new URL(from).host === req.headers.host; } catch { return false; }
}
