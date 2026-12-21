// 브라우저 → Vercel Blob 직접 업로드용 토큰 발급 (4.5MB 함수 본문 제한 회피)
import { handleUpload } from '@vercel/blob/client';
import { ownerOf, ASSET_RE, sameSite } from './_owner.js';

const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'application/octet-stream']; // octet-stream: DWG·DXF 도면 원본

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'POST 요청만 지원합니다.' });
  }
  if (!sameSite(req)) return res.status(403).json({ error: '허용되지 않은 요청입니다.' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const owner = ownerOf(clientPayload);
        const m = /^a\/(.+)$/.exec(pathname || '');
        if (!owner || !m || !ASSET_RE.test(m[1]) || !m[1].startsWith(owner + '_')) throw new Error('허용되지 않은 업로드입니다.');
        return {
          allowedContentTypes: TYPES,
          maximumSizeInBytes: 50 * 1024 * 1024,
          addRandomSuffix: false,
          allowOverwrite: false,
          cacheControlMaxAge: 3600, // 삭제한 도면이 1시간 안에 캐시에서도 사라지도록
        };
      },
      onUploadCompleted: async () => {},
    });
    return res.status(200).json(json);
  } catch (e) {
    return res.status(400).json({ error: (e && e.message) || '업로드를 준비하지 못했습니다.' });
  }
}
