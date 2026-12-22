// B2B 도입 문의 접수: 입력을 검사한 뒤 운영자가 정한 웹훅(Slack·Discord 등)으로 전달합니다.
// - 웹훅 주소는 Vercel 환경변수 INQUIRY_WEBHOOK_URL에만 둡니다 (https만 허용). 없으면 503 NO_WEBHOOK → 화면은 문의 내용을 복사하게 안내합니다.
// - 문의 내용(이메일 포함)은 서버에 저장하지 않고 웹훅으로만 보냅니다.
import { sameSite } from './_owner.js';

const hits = new Map(); // 같은 인스턴스 안에서의 간단한 연타 방지 (IP당 10분에 5건)

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'POST 요청만 지원합니다.' }); }
  if (!sameSite(req)) return res.status(403).json({ error: '허용되지 않은 요청입니다.' });

  const hook = process.env.INQUIRY_WEBHOOK_URL || '';
  let u = null; try { u = new URL(hook); } catch { }
  if (!u || u.protocol !== 'https:') return res.status(503).json({ error: '문의 접수 주소가 서버에 설정되지 않았습니다.', code: 'NO_WEBHOOK' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
  if (!b || typeof b !== 'object') return res.status(400).json({ error: '요청 형식이 올바르지 않습니다.' });
  if (b.website) return res.status(200).json({ ok: true }); // 숨은 칸이 채워지면 자동 입력으로 보고 조용히 버림

  const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
  const company = clean(b.company, 80), email = clean(b.email, 120), size = clean(b.size, 20), message = clean(b.message, 1500);
  if (!company) return res.status(400).json({ error: '회사명을 입력해 주세요.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: '담당자 이메일을 확인해 주세요.' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown', now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 600000);
  if (arr.length >= 5) return res.status(429).json({ error: '문의가 너무 많습니다. 잠시 뒤 다시 시도해 주세요.' });
  arr.push(now); hits.set(ip, arr); if (hits.size > 500) hits.clear();

  const text = ['[SAEMA-I 도입 견적 문의]', '회사명: ' + company, '담당자 이메일: ' + email, '예상 현장 수: ' + (size || '-'), '요청 사항: ' + (message || '-')].join('\n');
  try {
    // Slack은 text, Discord는 content를 읽는다 (서로의 필드는 무시)
    const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, content: text.slice(0, 1900) }), signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error('webhook ' + r.status);
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(502).json({ error: '문의를 전달하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', code: 'HOOK_FAIL' });
  }
}
