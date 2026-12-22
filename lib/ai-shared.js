// AI 공통 규칙: 서버(api/ai.js·api/risk.js)와 화면(lib/ai-client.js, 서버가 없는 미리보기에서 Claude를 직접 부를 때)이 같은 지시문·정리 규칙을 씁니다.
// 화면 코드가 아니라 순수 함수만 둡니다(Node·브라우저 둘 다 읽을 수 있게).

export const DRAWING_SYSTEM = `너는 한국 전기설비 도면을 검토하는 보조 엔지니어다. 한국어로 짧고 분명하게 쓴다.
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

export const RISK_SYSTEM = `너는 한국 전기공사·전기설비 현장의 위험성평가를 돕는 보조 안전 엔지니어다. 한국어로 짧고 분명하게 쓴다.
규칙:
1) 입력의 base(규칙 엔진이 이미 찾은 위험요인)는 바꾸거나 반복하지 않는다. base에 없는 위험요인 중 description에 근거가 있는 것만 extra로 추가한다.
2) description에 없는 사실을 지어내지 않는다. 근거가 없으면 extra를 비우고, 확인이 필요한 정보는 questions에 적는다.
3) 법령은 확실히 아는 이름·조항 번호만 law에 쓰고, 확신이 없으면 빈 문자열로 둔다. 조문을 길게 인용하지 않는다.
4) 감소대책은 현장에서 실행할 수 있는 행동으로 쓴다. 최종 판단은 안전관리자·전기기술자가 한다는 전제를 지킨다(문장마다 반복하지는 않는다).
반드시 아래 JSON 하나만 출력한다(코드블록 금지):
{"summary":"추가로 눈여겨볼 점을 1~2문장으로","extra":[{"level":"위험|주의|확인","category":"짧은 분류","hazard":"위험요인","measure":"감소대책","ppe":"보호구 또는 빈 문자열","law":"법령 근거 또는 빈 문자열"}],"questions":["작업 설명에 없어 확인이 필요한 것"],"tbm":["TBM에서 추가로 전달할 한 줄"]}
extra는 최대 4개, questions는 최대 4개, tbm은 최대 3개.`;

export function slimDrawing(d) {
  if (!d || typeof d !== 'object') return null;
  const K = ['name', 'kind', 'kw', 'amp', 'Pin', 'I', 'In', 'A', 'vd', 'vdLim', 'src', 'state', 'page', 'start', 'L'];
  const rows = (Array.isArray(d.rows) ? d.rows.slice(0, 80) : []).map(r => Object.fromEntries(K.filter(k => r[k] != null && r[k] !== '').map(k => [k, r[k]])));
  const x = d.x || {};
  return { kw: d.kw, x: { d: x.d, pf: x.pf, m: x.m, need: x.need, std: x.std }, op: d.op, decl: d.decl || null, tr: d.tr || null, pages: d.pages || null, rows };
}

export function cleanDrawing(j, model) {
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

export function cleanRisk(j, model) {
  const str = (v, n = 300) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
  const lv = v => ['위험', '주의', '확인'].includes(v) ? v : '확인';
  const list = (a, n, m) => (Array.isArray(a) ? a : []).slice(0, n).map(x => str(x, m)).filter(Boolean);
  return {
    model: str(model, 60),
    summary: str(j.summary, 400),
    extra: (Array.isArray(j.extra) ? j.extra : []).slice(0, 4).map(f => ({
      level: lv(f && f.level), category: str(f && f.category, 40) || '추가 확인', hazard: str(f && f.hazard, 220),
      measure: str(f && f.measure, 300), ppe: str(f && f.ppe, 160), law: str(f && f.law, 120),
    })).filter(f => f.hazard && f.measure),
    questions: list(j.questions, 4, 160),
    tbm: list(j.tbm, 3, 200),
  };
}

// 요청 본문 → AI에 보낼 입력 (서버·화면 공통). 쓸 수 없으면 null
export function drawingInput(body) {
  const b = body && typeof body === 'object' ? body : {};
  const engine = slimDrawing(b.data);
  if (!engine || !Array.isArray(engine.rows) || !engine.rows.length) return null;
  return { file: String(b.file || '').slice(0, 120), text: String(b.text || '').slice(0, 8000), engine, local: b.local || null };
}
export const drawingUser = input => '아래는 전기 도면에서 앱 계산 엔진이 뽑은 회로별 계산 결과(engine)다. 도면 원문은 주지 않는다. 규칙대로 검토해 JSON으로 답하라.\n' + JSON.stringify(input);

export function riskInput(b) {
  b = b && typeof b === 'object' ? b : {};
  const s = (v, n) => String(v == null ? '' : v).slice(0, n);
  const input = {
    site: s(b.siteName, 80), work: s(b.workType, 120), voltage: s(b.voltage, 60), workers: Math.max(0, Math.min(500, Number(b.workerCount) || 0)),
    description: s(b.description, 4000),
    base: (Array.isArray(b.base) ? b.base : []).slice(0, 12).map(f => ({ category: s(f && f.category, 40), level: s(f && f.level, 8), hazard: s(f && f.hazard, 160) })),
  };
  return input.description.trim().length < 8 ? null : input;
}
export const riskUser = input => '아래 작업 정보를 보고 규칙대로 JSON으로 답하라.\n' + JSON.stringify(input);

// 모델 답에서 코드블록·앞뒤 설명을 걷어내고 JSON을 읽습니다. 답이 중간에 잘렸으면 읽을 수 있는 앞부분만 살려 닫습니다.
export function parseJson(s) {
  s = String(s || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(s); } catch { }
  const a = s.indexOf('{'); if (a < 0) return null;
  const b = s.lastIndexOf('}');
  if (b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch { } }
  return repairJson(s.slice(a));
}

export function repairJson(s) {
  for (let n = 0; n < 60 && s; n++) {
    const st = [], commas = []; let inStr = false, esc = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{' || c === '[') st.push(c === '{' ? '}' : ']');
      else if (c === '}' || c === ']') st.pop();
      else if (c === ',') commas.push(i);
    }
    let t = s; if (inStr) t += esc ? '\\"' : '"';          // 문자열 중간에서 끊김
    t = t.replace(/,\s*$/, '') + st.reverse().join('');
    try { const j = JSON.parse(t); if (j && typeof j === 'object') return j; } catch { }
    if (!commas.length) return null;
    s = s.slice(0, commas[commas.length - 1]);           // 마지막 불완전한 항목을 버리고 다시
  }
  return null;
}
