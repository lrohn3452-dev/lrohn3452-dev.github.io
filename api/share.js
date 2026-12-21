// QR 공유 문서 저장소 (Vercel Blob)
//  GET    /api/share?id=xxx        공유 문서 열기 (누구나, QR을 찍은 사람)
//  GET    /api/share?mine=1        내가 만든 목록 (x-owner 필요)
//  PUT    /api/share?id=xxx        만들기/수정 (x-owner 필요, 본인 것만 수정)
//  DELETE /api/share?id=xxx        삭제 (본인 것만, 딸린 이미지도 함께 삭제)
//  DELETE /api/share?asset=yyy     업로드한 파일 하나 삭제 (본인 것만)
import { put, head, list, del } from '@vercel/blob';
import { ownerOf, ID_RE, ASSET_RE, sameSite } from './_owner.js';

const docPath = id => `d/${id}.json`;
const markPath = (owner, id) => `o/${owner}/${id}`;

async function readDoc(id) {
  let meta;
  try { meta = await head(docPath(id)); } catch { return null; }
  const r = await fetch(meta.url + '?v=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) return null;
  return r.json();
}

const publicDoc = d => { if (!d) return null; const { owner, ...rest } = d; return rest; };

function assetsOf(d) {
  return [...(d.pages || []).map(p => p && p.asset), d.orig && d.orig.asset, d.cad && d.cad.asset].filter(a => typeof a === 'string' && ASSET_RE.test(a));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  return null;
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (!sameSite(req)) return res.status(403).json({ error: '허용되지 않은 요청입니다.' });
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).json({ error: '서버에 저장소가 연결되지 않았습니다.' });

  const owner = ownerOf(req.headers['x-owner']);
  const id = String(req.query.id || '');

  try {
    if (req.method === 'GET') {
      if (req.query.mine) {
        if (!owner) return res.status(401).json({ error: '소유자 정보가 없습니다.' });
        const { blobs } = await list({ prefix: `o/${owner}/`, limit: 300 });
        const ids = blobs.map(b => b.pathname.split('/').pop()).filter(x => ID_RE.test(x));
        const docs = (await Promise.all(ids.map(x => readDoc(x).catch(() => null))))
          .filter(d => d && d.owner === owner).map(publicDoc)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        return res.status(200).json({ docs });
      }
      if (!ID_RE.test(id)) return res.status(400).json({ error: '잘못된 주소입니다.' });
      const d = await readDoc(id);
      return res.status(200).json({ doc: publicDoc(d), mine: !!(d && owner && d.owner === owner) });
    }

    if (!owner) return res.status(401).json({ error: '소유자 정보가 없습니다.' });

    if (req.method === 'PUT') {
      if (!ID_RE.test(id)) return res.status(400).json({ error: '잘못된 주소입니다.' });
      const body = await readBody(req);
      if (!body || typeof body !== 'object' || body.id !== id) return res.status(400).json({ error: '저장할 내용이 올바르지 않습니다.' });
      const text = JSON.stringify(body);
      if (text.length > 400_000) return res.status(413).json({ error: '저장할 내용이 너무 큽니다.' });
      const prev = await readDoc(id);
      if (prev && prev.owner !== owner) return res.status(403).json({ error: '다른 사람이 만든 QR은 수정할 수 없습니다.' });
      const bad = assetsOf(body).find(a => !a.startsWith(owner + '_'));
      if (bad) return res.status(400).json({ error: '내가 올린 파일만 담을 수 있습니다.' });
      await put(docPath(id), JSON.stringify({ ...body, owner }), {
        access: 'public', addRandomSuffix: false, allowOverwrite: true,
        contentType: 'application/json; charset=utf-8', cacheControlMaxAge: 60,
      });
      if (!prev) await put(markPath(owner, id), '1', { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: 'text/plain' });
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'DELETE') {
      if (req.query.asset) {
        const a = String(req.query.asset);
        if (!ASSET_RE.test(a) || !a.startsWith(owner + '_')) return res.status(403).json({ error: '삭제할 수 없는 파일입니다.' });
        await del(`a/${a}`).catch(() => {});
        return res.status(200).json({ ok: true });
      }
      if (!ID_RE.test(id)) return res.status(400).json({ error: '잘못된 주소입니다.' });
      const prev = await readDoc(id);
      if (!prev) return res.status(200).json({ ok: true });
      if (prev.owner !== owner) return res.status(403).json({ error: '다른 사람이 만든 QR은 삭제할 수 없습니다.' });
      await del([docPath(id), markPath(owner, id), ...assetsOf(prev).map(a => `a/${a}`)]);
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'GET, PUT, DELETE');
    return res.status(405).json({ error: '지원하지 않는 요청입니다.' });
  } catch (e) {
    console.error('share error', e);
    return res.status(500).json({ error: '저장소 처리 중 오류가 발생했습니다.' });
  }
}
