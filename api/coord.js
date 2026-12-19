// 주소정보누리집 좌표제공 검색 API 중계 (선택 기능, 승인키는 환경변수 JUSO_COORD_KEY)
// 응답 좌표(UTM-K, GRS80)를 지도에서 쓰는 위도·경도(WGS84)로 바꿔서 돌려줍니다.
const API = 'https://business.juso.go.kr/addrlink/addrCoordApi.do';
const RULES = {
  admCd: /^\d{10}$/,
  rnMgtSn: /^\d{12}$/,
  udrtYn: /^[01]$/,
  buldMnnm: /^\d{1,5}$/,
  buldSlno: /^\d{1,5}$/,
};

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'GET 요청만 지원합니다.' });
  }
  if (!sameSite(req)) return res.status(403).json({ error: '허용되지 않은 요청입니다.' });

  const key = process.env.JUSO_COORD_KEY;
  if (!key) return res.status(503).json({ error: '서버에 JUSO_COORD_KEY가 설정되지 않았습니다.', code: 'NO_KEY' });

  const params = {};
  for (const [name, re] of Object.entries(RULES)) {
    const v = String(req.query[name] ?? (name === 'buldSlno' ? '0' : ''));
    if (!re.test(v)) return res.status(400).json({ error: `${name} 값이 올바르지 않습니다.` });
    params[name] = v;
  }

  const url = API + '?' + new URLSearchParams({ confmKey: key, resultType: 'json', ...params });

  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const { results } = await r.json();
    const common = (results && results.common) || {};
    if (common.errorCode !== '0') {
      return res.status(502).json({ error: common.errorMessage || '좌표 API 오류가 발생했습니다.', code: common.errorCode });
    }
    const j = (results.juso || [])[0];
    const x = j && Number(j.entX);
    const y = j && Number(j.entY);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return res.status(404).json({ error: '이 주소의 좌표를 찾지 못했습니다.' });
    const { lat, lng } = utmkToWgs84(x, y);
    res.setHeader('Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=2592000');
    return res.status(200).json({ lat: +lat.toFixed(6), lng: +lng.toFixed(6), bd: (j && j.bdNm) || '' });
  } catch (e) {
    return res.status(504).json({ error: '좌표 API에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' });
  }
}

// UTM-K(EPSG:5179) → WGS84. GRS80 타원체, 원점 38N 127.5E, 축척 0.9996, 가산값 1,000,000 / 2,000,000.
// GRS80과 WGS84의 차이는 수 mm 수준이라 지도 표시에는 무시합니다.
export function utmkToWgs84(x, y) {
  const a = 6378137;
  const f = 1 / 298.257222101;
  const e2 = 2 * f - f * f;
  const ep2 = e2 / (1 - e2);
  const k0 = 0.9996;
  const lat0 = (38 * Math.PI) / 180;
  const lon0 = (127.5 * Math.PI) / 180;
  const FE = 1000000;
  const FN = 2000000;
  const e4 = e2 * e2;
  const e6 = e4 * e2;
  const meridian = (p) =>
    a *
    ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * p -
      ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * p) +
      ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * p) -
      ((35 * e6) / 3072) * Math.sin(6 * p));
  const M = meridian(lat0) + (y - FN) / k0;
  const mu = M / (a * (1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const sin1 = Math.sin(p1);
  const cos1 = Math.cos(p1);
  const tan1 = Math.tan(p1);
  const C1 = ep2 * cos1 * cos1;
  const T1 = tan1 * tan1;
  const N1 = a / Math.sqrt(1 - e2 * sin1 * sin1);
  const R1 = (a * (1 - e2)) / Math.pow(1 - e2 * sin1 * sin1, 1.5);
  const D = (x - FE) / (N1 * k0);
  const lat =
    p1 -
    ((N1 * tan1) / R1) *
      ((D * D) / 2 -
        ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4) / 24 +
        ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6) / 720);
  const lon =
    lon0 +
    (D -
      ((1 + 2 * T1 + C1) * D ** 3) / 6 +
      ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5) / 120) /
      cos1;
  return { lat: (lat * 180) / Math.PI, lng: (lon * 180) / Math.PI };
}

function sameSite(req) {
  const from = req.headers.origin || req.headers.referer;
  if (!from) return true;
  try {
    return new URL(from).host === req.headers.host;
  } catch {
    return false;
  }
}
