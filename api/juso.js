// 주소정보누리집 도로명주소 검색 API 중계 (승인키는 Vercel 환경변수 JUSO_KEY에 보관)
const API = 'https://business.juso.go.kr/addrlink/addrLinkApi.do';
// 주소 API가 거부하는 특수문자와 SQL 예약어를 미리 걸러 냅니다.
const BAD_CHARS = /[%=><\[\]]/g;
const SQL_WORDS = /\b(OR|SELECT|INSERT|DELETE|UPDATE|CREATE|DROP|EXEC|UNION|FETCH|DECLARE|TRUNCATE)\b/gi;

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'GET 요청만 지원합니다.' });
  }
  if (!sameSite(req)) return res.status(403).json({ error: '허용되지 않은 요청입니다.' });

  const key = process.env.JUSO_KEY;
  if (!key) return res.status(503).json({ error: '서버에 JUSO_KEY가 설정되지 않았습니다.', code: 'NO_KEY' });

  const q = String(req.query.q || '')
    .replace(BAD_CHARS, ' ')
    .replace(SQL_WORDS, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  if (q.length < 2) return res.status(400).json({ error: '검색어를 2자 이상 입력하세요.' });
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), 50);

  const url = API + '?' + new URLSearchParams({
    confmKey: key,
    currentPage: String(page),
    countPerPage: '10',
    keyword: q,
    resultType: 'json',
    addInfoYn: 'Y',
  });

  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const { results } = await r.json();
    const common = (results && results.common) || {};
    if (common.errorCode !== '0') {
      return res.status(502).json({ error: common.errorMessage || '주소 API 오류가 발생했습니다.', code: common.errorCode });
    }
    const items = (results.juso || []).map((j) => ({
      road: j.roadAddrPart1,
      ref: (j.roadAddrPart2 || '').trim(),
      jibun: j.jibunAddr,
      zip: j.zipNo,
      si: j.siNm,
      sgg: j.sggNm,
      emd: j.emdNm,
      hemd: j.hemdNm || '',
      bd: j.bdNm || '',
      admCd: j.admCd,
      rnMgtSn: j.rnMgtSn,
      udrtYn: j.udrtYn,
      buldMnnm: j.buldMnnm,
      buldSlno: j.buldSlno,
    }));
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json({ total: Number(common.totalCount) || 0, page, items });
  } catch (e) {
    return res.status(504).json({ error: '주소 API에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' });
  }
}

// 다른 사이트에서 이 중계 주소를 가져다 쓰는 것을 줄이기 위한 간단한 확인입니다.
function sameSite(req) {
  const from = req.headers.origin || req.headers.referer;
  if (!from) return true;
  try {
    return new URL(from).host === req.headers.host;
  } catch {
    return false;
  }
}
