// 현행 KEC·전기설비기술기준 개정 정보 (출처: 법제처 국가법령정보센터)
// - LAW_OC 환경변수가 있으면 국가법령정보 공동활용 Open API(행정규칙 목록)를 먼저 씁니다.
//   (이 API는 호출 서버의 IP·도메인 등록이 필요합니다)
// - 없거나 실패하면 국가법령정보센터 공개 페이지의 [시행 …] [공고 제…호] 머리말을 읽습니다.
// - 결과는 Vercel CDN에 10분 캐시합니다. ?fresh= 를 붙이면 캐시 없이 바로 법제처에서 읽습니다.

const RULES = [
  { key: 'kec', name: '한국전기설비규정', admRulId: 62165 },
  { key: 'tech', name: '전기설비기술기준', admRulId: 31581 },
];
const PAGE = id => `https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulId=${id}&efYd=0`;
const ymd = s => { const m = String(s || '').match(/(\d{4})\D*(\d{1,2})\D*(\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null; };

async function get(url, ms = 7000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { signal: ac.signal, headers: { 'User-Agent': 'VoltMate/1.0 (+https://voltmate-one.vercel.app)' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}

async function viaApi(rule, oc) {
  const u = 'https://www.law.go.kr/DRF/lawSearch.do?' + new URLSearchParams({ OC: oc, target: 'admrul', type: 'JSON', query: rule.name, display: '20', sort: 'efdes' });
  const j = JSON.parse(await get(u));
  const list = [].concat((j.AdmRulSearch && j.AdmRulSearch.admrul) || []);
  const hit = list.find(x => x['행정규칙명'] === rule.name && x['현행연혁구분'] !== '연혁') || list.find(x => x['행정규칙명'] === rule.name);
  if (!hit) throw new Error(j.msg || j.result || 'no result');
  return {
    kind: hit['행정규칙종류'] || null,
    number: hit['발령번호'] ? `제${hit['발령번호']}호` : null,
    org: hit['소관부처명'] || null,
    issued: ymd(hit['발령일자']),
    effective: ymd(hit['시행일자']),
    change: hit['제개정구분명'] || null,
    via: 'api',
  };
}

async function viaPage(rule) {
  const html = await get(PAGE(rule.admRulId));
  // 예: [시행 2026. 1. 5.] [기후에너지환경부공고 제2025-227호, 2026. 1. 5., 일부개정]
  const m = html.match(/\[시행\s*([^\]]+)\]\s*\[([^\]]+)\]/);
  if (!m) throw new Error('header not found');
  const parts = m[2].split(',').map(s => s.trim());
  const a = parts[0].match(/^(.*?)(공고|고시|훈령|예규)\s*(제[\d\-]+호)/);
  return {
    kind: a ? a[2] : null,
    number: a ? a[3] : null,
    org: a ? a[1].trim() : null,
    issued: ymd(parts[1]),
    effective: ymd(m[1]),
    change: parts[2] || null,
    via: 'page',
  };
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'GET 요청만 지원합니다.' }); }
  const oc = process.env.LAW_OC;
  const items = await Promise.all(RULES.map(async rule => {
    let info = null, err = null;
    if (oc) { try { info = await viaApi(rule, oc); } catch (e) { err = e; } }
    if (!info) { try { info = await viaPage(rule); } catch (e) { err = e; } }
    return { key: rule.key, name: rule.name, url: PAGE(rule.admRulId), ...(info || { error: '불러오지 못했습니다.' }) };
  }));
  const ok = items.some(x => x.number);
  res.setHeader('Cache-Control', ok && !req.query.fresh ? 'public, s-maxage=600, stale-while-revalidate=3600' : 'no-store');
  return res.status(ok ? 200 : 502).json({ source: '법제처 국가법령정보센터 (www.law.go.kr)', checkedAt: new Date().toISOString(), items });
}
