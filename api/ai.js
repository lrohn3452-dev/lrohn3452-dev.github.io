// AI 도면 분석·절감 제안 중계 (키는 Vercel 환경변수에만 둡니다)
// - ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY 중 설정된 것을 순서대로 씁니다. AI_MODEL로 모델을 바꿀 수 있어요.
// - 원칙(기획서 5장): AI는 해석·설명·점검만 하고, 수치는 앱 계산 엔진 값을 그대로 씁니다. 근거 없는 수치를 만들지 않습니다.
// - 키가 없으면 503 NO_KEY → 화면은 앱 규칙 분석만 보여 줍니다.
// - 지시문과 결과 정리 규칙은 lib/ai-shared.js (화면의 직접 호출 경로와 공용)
import { pickProvider, parseJson, failure } from './_llm.js';
import { sameSite } from './_owner.js';
import { DRAWING_SYSTEM, drawingInput, drawingUser, cleanDrawing } from '../lib/ai-shared.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  // GET: 화면의 '연결 상태' 표시용. 키가 있는지만 알려 주고 키·모델 이름은 내보내지 않습니다.
  if (req.method === 'GET') { if (!sameSite(req)) return res.status(403).json({ error: '허용되지 않은 요청입니다.' }); return res.status(200).json({ ready: !!pickProvider(DRAWING_SYSTEM) }); }
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'POST 요청만 지원합니다.' }); }
  if (!sameSite(req)) return res.status(403).json({ error: '허용되지 않은 요청입니다.' });

  const P = pickProvider(DRAWING_SYSTEM);
  if (!P) return res.status(503).json({ error: 'AI 키가 서버에 설정되지 않았습니다.', code: 'NO_KEY' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  if (!body || typeof body !== 'object') return res.status(400).json({ error: '요청 형식이 올바르지 않습니다.' });

  // 화면(ai-board.js)은 도면 글자·파일 이름을 보내지 않고 계산 결과만 보냅니다.
  const input = drawingInput(body);
  if (!input) return res.status(400).json({ error: '계산 결과가 없습니다.' });

  try {
    const raw = await P.call(drawingUser(input));
    const j = parseJson(raw);
    if (!j) { console.error('[ai] unreadable', String(raw).length, 'chars'); throw Object.assign(new Error('unreadable'), { code: 'AI_FAIL' }); }
    return res.status(200).json(cleanDrawing(j, P.model));
  } catch (e) {
    const f = failure(e);
    return res.status(f.status).json(f.body);
  }
}
