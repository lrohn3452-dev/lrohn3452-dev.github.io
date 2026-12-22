// 위험성 평가 AI 보강: 화면의 규칙 기반 결과에 "작업 설명에서 더 보이는 위험요인"을 덧붙입니다. (키는 Vercel 환경변수에만 둡니다)
// - 키가 없으면 503 NO_KEY → 화면은 규칙 기반 결과만 보여 줍니다.
// - 규칙 엔진이 찾은 항목은 바꾸지 않고, 설명에 근거가 있는 추가 항목만 받습니다.
import { pickProvider, parseJson, failure } from './_llm.js';
import { sameSite } from './_owner.js';
import { RISK_SYSTEM, riskInput, riskUser, cleanRisk } from '../lib/ai-shared.js';

export const clean = cleanRisk;


export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'POST 요청만 지원합니다.' }); }
  if (!sameSite(req)) return res.status(403).json({ error: '허용되지 않은 요청입니다.' });

  const P = pickProvider(RISK_SYSTEM);
  if (!P) return res.status(503).json({ error: 'AI 키가 서버에 설정되지 않았습니다.', code: 'NO_KEY' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
  if (!b || typeof b !== 'object') return res.status(400).json({ error: '요청 형식이 올바르지 않습니다.' });

  const input = riskInput(b);
  if (!input) return res.status(400).json({ error: '작업 설명을 조금 더 적어 주세요.', code: 'SHORT' });

  try {
    const raw = await P.call(riskUser(input));
    const j = parseJson(raw);
    if (!j) { console.error('[ai] unreadable', String(raw).length, 'chars'); throw Object.assign(new Error('unreadable'), { code: 'AI_FAIL' }); }
    return res.status(200).json(cleanRisk(j, P.model));
  } catch (e) {
    const f = failure(e);
    return res.status(f.status).json(f.body);
  }
}
