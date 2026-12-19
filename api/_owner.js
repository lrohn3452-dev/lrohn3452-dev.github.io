// 공유 기능 공통: 소유자 확인과 같은 사이트 요청 검사
import { createHash } from 'node:crypto';

// 브라우저가 보관하는 64자리 비밀값 → 해시 앞 16자를 소유자 표시로 씁니다.
export function ownerOf(secret) {
  const s = String(secret || '');
  if (!/^[a-f0-9]{64}$/.test(s)) return null;
  return createHash('sha256').update(s).digest('hex').slice(0, 16);
}

export const ID_RE = /^[a-z0-9]{6,24}$/;          // 공유 문서 id
export const ASSET_RE = /^[a-f0-9]{16}_[a-z0-9]{16,32}$/; // 업로드 파일 id (소유자 16자 + 무작위)

export function sameSite(req) {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const src = req.headers.origin || req.headers.referer;
  if (!src) return true; // 같은 출처 GET은 Origin이 없을 수 있음
  try { return new URL(src).host === host; } catch { return false; }
}
