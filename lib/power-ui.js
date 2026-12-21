// SAEMA-I 전력 계산 · AI 분석: 도면에서 찾은 부하 → 전기 공식 도우미 엔진(팀원 새마 A)으로 계산
import * as E from './saema-engine.js?v=3';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 1) => Number(n || 0).toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });
const SYML = { light: '조명', outlet: '콘센트', switch: '스위치', panel: '분전반·수배전반', ctrl: 'MCC·제어반', motor: '전동기·펌프', inst: '계장 기기', ground: '접지', comm: '통신·약전', fire: '소방', other: '기타 기구' };
const IE3 = [[0.75, .825], [1.1, .841], [1.5, .853], [2.2, .867], [3, .877], [4, .886], [5.5, .896], [7.5, .904], [11, .914], [15, .921], [18.5, .926], [22, .930], [30, .936], [37, .939], [45, .942], [55, .946], [75, .950], [90, .952], [110, .954], [132, .956], [160, .958], [200, .960]];
const ie3Of = kw => (IE3.find(x => x[0] >= kw) || IE3[IE3.length - 1])[1];
/* 차단기·전선 값의 출처: dwg 도면 · user 직접 입력 · auto 앱 추천 */
const given = s => s === 'dwg' || s === 'user';
const srcOf = r => !r.dwg && r.brkSrc == null ? (r.brk !== 'auto' && r.wire !== 'auto' ? 'full' : 'none') : given(r.brkSrc) && given(r.wireSrc) ? 'full' : given(r.brkSrc) || given(r.wireSrc) ? 'part' : 'none';
const SRCT = { dwg: '도면값', user: '직접 입력', auto: '앱 추천' };
const BRKS = E.BIG.filter(b => b <= 800);

/* CAD·PDF 글자 → 줄
   1) 같은 높이 글자를 한 줄로 묶음
   2) 부하표(머리글 행: 회로·부하명·부하(VA)·차단기·전선 …)는 칸 위치로 읽음: 단위 없는 숫자 칸에 머리글 단위(VA·kW 등)를 붙이고, R·S·T 상 칸 숫자는 뺌
   3) 표 밖 글자는 간격이 넓으면 다른 영역으로 나눔 (단선결선도 옆 집계표 글자가 섞이지 않게)
   4) 범례·특기 사항·부하 집계·일반 사항 상자 안 글자는 부하가 아니므로 뺌
   5) 부하 글자 바로 아래 줄의 차단기·전선 글자를 이어 붙이고, 상자 안에 세로로 쌓인 이름 + 용량을 한 줄로 합침
   6) 부하 글자 왼쪽 옆의 M(전동기) 기호를 보면 '전동기'를 붙임 */
const HANGUL = /[\u3131-\uD79D\u4E00-\u9FFF]/;
const wOf = t => (t.w > 0 ? t.w : [...t.str].reduce((s, c) => s + (HANGUL.test(c) ? 1 : 0.6), 0) * (t.h || 1));
const LOADU = /\d\s*(?:kW|㎾|kVA|HP|마력|VA|W)(?![A-Za-z])/i;
const SPECU = /(\d+\s*AF\s*\/\s*\d+\s*AT|\d+\s*AT(?![A-Za-z])|MCCB|ELB|ELCB|MCB|\d(?:\.\d+)?\s*(?:㎟|mm²|mm2|sq)(?![A-Za-z]))/i;
const HEADW = /^(?:범\s*례|LEGEND|부하\s*집계|특기\s*사항|일반\s*사항|NOTES?(?![A-Za-z])|간선\s*선정\s*검토|분전반\s*사양)/i;
const HDRCELL = /^(?:회\s*로|NO\.?|번\s*호|부\s*하\s*명\s*칭?|부\s*하\s*명|명\s*칭|기\s*기\s*명|설\s*비\s*명|부\s*하|용\s*량.*|부\s*하\s*\(.*\)|정\s*격.*|상|전\s*압.*|차\s*단\s*기|MCCB|전\s*선|케\s*이\s*블|CABLE|길\s*이.*|비\s*고|기\s*동.*|R|S|T|kW|kVA|VA|HP|A)$/i;
const UNITHDR = t => { const m = t.replace(/\s+/g, '').match(/(?:부하|용량|정격|설비)?\(?(kVA|VA|kW|W|HP)\)?$/i); return m && /(부하|용량|정격|설비|\()/.test(t) ? m[1] : null; };
const isNum = s => /^[\d,]+(?:\.\d+)?$/.test(s.trim());
/* 엑셀·한글에서 만든 PDF는 여러 칸이 한 글자 덩어리로 오므로 단어로 나누고 위치를 글자 폭 비율로 추정 */
const cw = c => (HANGUL.test(c) ? 1 : c === ' ' ? 0.35 : 0.6);
function splitWords(t) {
  if (!/\s/.test(t.str)) return [t];
  const chars = [...t.str], tot = chars.reduce((a, c) => a + cw(c), 0) || 1, k = (t.w || tot * t.h) / tot, out = [];
  let x = t.x, cur = '', x0 = t.x;
  for (const c of chars) { if (c === ' ') { if (cur) out.push({ ...t, str: cur, x: x0, w: x - x0 }); cur = ''; x += cw(c) * k; x0 = x; continue; } cur += c; x += cw(c) * k; }
  if (cur) out.push({ ...t, str: cur, x: x0, w: x - x0 });
  return out;
}
const isSpecOnly = s => SPECU.test(s) && !LOADU.test(s);
const onlyUnits = s => !s.replace(/[\d.,\s]+(?:kW|㎾|kVA|HP|마력|VA|W)(?![A-Za-z])/gi, '').replace(/[\s:()|,~-]/g, '');

export function groupLines(items) {
  const vert = items.filter(t => t.str && Math.abs(Math.cos(t.rot || 0)) < 0.2 && SPECU.test(t.str));   // 단선결선도 세로 글자 (간선 전선 규격)
  const list = items.filter(t => t.str && Math.abs(Math.sin(t.rot || 0)) < 0.2)
    .map(t => ({ ...t, str: String(t.str).replace(/\s+/g, ' ').trim(), h: t.h || 1 })).filter(t => t.str).map(t => ({ ...t, w: wOf(t) }));
  list.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = []; let cur = null;
  for (const t of list) {
    if (!cur || Math.abs(cur.y - t.y) > Math.max(cur.h, t.h) * 0.6) { cur = { y: t.y, h: t.h, items: [] }; rows.push(cur); }
    cur.items.push(t); cur.h = Math.max(cur.h, t.h);
  }
  rows.forEach(r => r.items.sort((a, b) => a.x - b.x));
  /* 글꼴 때문에 한 글자씩 따로 저장된 PDF('회','로')는 빈틈 없이 붙은 글자를 한 단어로 합침 (띄어쓰기 자리는 그대로 둠) */
  rows.forEach(r => { const out = []; for (const t of r.items) { const p = out[out.length - 1]; if (p && t.x >= p.x && t.x - (p.x + p.w) < Math.min(p.h, t.h) * 0.15 && Math.abs(p.h - t.h) < 0.3 * Math.max(p.h, t.h)) out[out.length - 1] = { ...p, str: p.str + t.str, w: Math.max(p.w, t.x + t.w - p.x) }; else out.push(t); } r.items = out; });

  // 표: 머리글 행 찾기 → 칸 가운데 위치, 단위 칸, 상(R·S·T) 칸
  const used = new Set(), tableLines = [];
  for (let ri = 0; ri < rows.length; ri++) {
    const r = rows[ri], words = r.items.flatMap(t => (HDRCELL.test(t.str) || UNITHDR(t.str) ? [t] : splitWords(t))), hdr = [];
    for (const t of words) {   // '용량' + '(kW)'처럼 단위가 따로 온 머리글은 앞 칸에 붙임
      const u = t.str.match(/^\((kVA|VA|kW|W|HP)\)$/i);
      if (u && hdr.length) { const h = hdr[hdr.length - 1]; hdr[hdr.length - 1] = { ...h, str: h.str + t.str, w: t.x + t.w - h.x }; continue; }
      if (HDRCELL.test(t.str)) hdr.push(t);
    }
    const hasName = hdr.some(t => /(부\s*하\s*명|명\s*칭|기\s*기\s*명|설\s*비\s*명)/.test(t.str));
    const hasSpec = hdr.some(t => /(차\s*단\s*기|MCCB|전\s*선|케\s*이\s*블|CABLE|용\s*량|부\s*하\s*\(|kW|kVA|VA)/i.test(t.str));
    if (hdr.length < 3 || !hasName || !hasSpec || used.has(r)) continue;
    const cols = hdr.map(t => ({ c: t.x + t.w / 2, str: t.str.replace(/\s+/g, ''), unit: UNITHDR(t.str), phase: /^[RST]$/i.test(t.str) }));
    const h = r.h, x0 = Math.min(...hdr.map(t => t.x)) - 4 * h, x1 = Math.max(...hdr.map(t => t.x + t.w)) + 30 * h;
    const near = t => { const c = t.x + t.w / 2; return cols.reduce((b, k) => (Math.abs(k.c - c) < Math.abs(b.c - c) ? k : b), cols[0]); };
    used.add(r); r.items = r.items.filter(t => t.x < x0 || t.x > x1);
    let lastY = r.y, step = null;
    for (let rj = ri + 1; rj < rows.length; rj++) {
      const q = rows[rj], inT = q.items.filter(t => t.x >= x0 && t.x <= x1).flatMap(splitWords);
      const dy = lastY - q.y;
      if (!inT.length) { if (dy > (step || 4 * h) * 2.5) break; continue; }
      if (dy > (step ? step * 2.5 : 8 * h)) break;
      if (step == null) step = dy;
      // 칸 나누기: 글자 조각 순서대로 두고, 부하(VA·kW) 칸과 R·S·T 칸에 해당하는 숫자만 머리글 위치로 판단
      const hasUnit = cols.some(k => k.unit) && inT.some(t => near(t).unit && isNum(t.str));
      const neut = v => (hasUnit ? v.replace(/(\d)\s*(kW|㎾|kVA|VA|HP|W)(?![A-Za-z])/gi, '$1($2)') : v);   // 비고의 '40W×10', '진열장 1kW'는 회로 부하가 아님
      const cells = [];
      // 간격이 좁은 글자 조각(단어마다 따로 오는 PDF)은 한 칸으로 묶음
      const chunks = [];
      for (const t of q.items.filter(t => t.x >= x0 && t.x <= x1)) {
        const c = chunks[chunks.length - 1];
        if (c && t.x - (c.x + c.w) < 0.8 * Math.max(t.h, c.h)) { c.str += ' ' + t.str; c.w = t.x + t.w - c.x; }
        else chunks.push({ ...t });
      }
      for (const it of chunks) {
        let buf = [];
        const flushBuf = () => { if (buf.length) cells.push(neut(buf.join(' '))); buf = []; };
        for (const w of splitWords(it)) {
          const k = isNum(w.str) ? near(w) : null;
          if (k && k.phase) { flushBuf(); continue; }                       // R·S·T 칸 숫자 = 부하 칸 반복
          if (k && k.unit) { flushBuf(); cells.push(w.str.replace(/,/g, '') + k.unit); continue; }
          buf.push(w.str);
        }
        flushBuf();
      }
      const line = cells.join(' | ').replace(/(\d)\s*\|\s*(㎟|mm²|mm2|sq)/gi, '$1$2');
      if (HEADW.test(inT[0].str)) break;                  // 표 아래 다른 상자 제목이면 표 끝
      q.items = q.items.filter(t => t.x < x0 || t.x > x1);
      if (cells.length) tableLines.push(line);
      lastY = q.y;
      if (/(합\s*계|소\s*계|총\s*계|TOTAL)/i.test(line.replace(/\s*\|\s*/g, ''))) break;   // 합계 행 = 표 끝
    }
  }

  // 표 밖 글자: 영역 나누기 (간격 8글자 이상이면 다른 영역, 단 같은 줄의 차단기·전선만 있는 조각은 부하 조각에 붙임)
  const segs = [];
  for (const r of rows) {
    let seg = null; const rowSegs = [];
    for (const t of r.items) {
      const gap = seg ? (t.x - seg.x1) / Math.max(t.h, 1) : 0;
      if (seg && gap > 8) { rowSegs.push(seg); seg = null; }
      if (!seg) seg = { x0: t.x, x1: t.x + t.w, y: r.y, h: t.h, parts: [t.str], motor: t.sym === 'motor' };
      else { seg.parts.push((gap > 2 ? '| ' : '') + t.str); seg.x1 = Math.max(seg.x1, t.x + t.w); seg.h = Math.max(seg.h, t.h); if (t.sym === 'motor') seg.motor = true; }
    }
    if (seg) rowSegs.push(seg);
    rowSegs.forEach(s => { s.text = s.parts.join(' ').replace(/\s+/g, ' ').trim(); });
    for (let i = 0; i < rowSegs.length; i++) {
      const s = rowSegs[i];
      if (LOADU.test(s.text)) for (let j = i + 1; j < rowSegs.length && isSpecOnly(rowSegs[j].text) && !/[가-힣]{2}/.test(rowSegs[j].text.replace(/(누전|차단기|배선용)/g, '')); j++) { s.text += ' | ' + rowSegs[j].text; s.x1 = rowSegs[j].x1; rowSegs[j].gone = true; }
    }
    segs.push(...rowSegs.filter(s => !s.gone));
  }
  // 범례·특기 사항·집계 상자 빼기
  const drop = new Set();
  for (const H of segs.filter(s => HEADW.test(s.text))) {
    drop.add(H); let lastY = H.y;
    const below = segs.filter(s => s !== H && s.y < H.y && s.x0 >= H.x0 - 2 * H.h && s.x0 <= H.x0 + 15 * H.h).sort((a, b) => b.y - a.y);
    for (const s of below) { if (lastY - s.y > 3.5 * Math.max(H.h, s.h)) break; drop.add(s); lastY = s.y; }
  }
  const live = segs.filter(s => !drop.has(s));
  // 전동기 기호(M) 위치
  const mot = list.filter(t => t.sym === 'motor' || /^(M|IM)$/.test(t.str));
  const out = [], seen = new Set(), taken = new Set();
  for (const s of live) {
    if (taken.has(s)) continue;
    let text = s.text;
    if (LOADU.test(text)) {
      // 상자 안에 세로로 쌓인 이름 (용량만 적힌 줄일 때)
      if (onlyUnits(text)) {
        const cx = (s.x0 + s.x1) / 2, up = live.filter(u => u !== s && !taken.has(u) && u.y > s.y && u.y - s.y <= 4.5 * Math.max(s.h, u.h) && Math.abs((u.x0 + u.x1) / 2 - cx) <= Math.max(u.x1 - u.x0, s.x1 - s.x0) / 2 + 2 * s.h && !LOADU.test(u.text) && !SPECU.test(u.text)).sort((a, b) => a.y - b.y).slice(0, 2);
        if (up.length) { up.forEach(u => taken.add(u)); text = up.reverse().map(u => u.text).join(' ') + ' ' + text; }
        // 단선결선도: 상자 위 같은 세로줄의 분기 차단기 글자와 세로로 쓴 전선 글자를 이 상자(간선)에 붙임
        if (!SPECU.test(text)) {
          const top = Math.max(s.y, ...up.map(u => u.y)), cx2 = (Math.min(s.x0, ...up.map(u => u.x0)) + Math.max(s.x1, ...up.map(u => u.x1))) / 2, lim = 45 * s.h;
          const brk = live.filter(u => u !== s && !taken.has(u) && u.y > top && u.y - top <= lim && isSpecOnly(u.text) && Math.abs((u.x0 + u.x1) / 2 - cx2) <= (u.x1 - u.x0) / 2 + 3 * s.h)
            .sort((a, b) => a.y - b.y)[0];
          const cab = vert.filter(v => v.y > top && v.y - top <= lim && Math.abs(v.x - cx2) <= 4 * s.h && (!brk || v.y < brk.y)).sort((a, b) => a.y - b.y)[0];
          if (brk) { taken.add(brk); text += ' | ' + brk.text; }
          if (cab) text += ' | ' + cab.str;
        }
      }
      // 바로 아래 줄의 차단기·전선
      if (!SPECU.test(text)) {
        const dn = live.find(u => u !== s && !taken.has(u) && u.y < s.y && s.y - u.y <= 2.6 * Math.max(s.h, u.h) && Math.abs(u.x0 - s.x0) <= 3 * s.h && isSpecOnly(u.text));
        if (dn) { taken.add(dn); text += ' | ' + dn.text; }
      }
      // 왼쪽 옆 전동기 기호
      const isMotor = s.motor || mot.some(m => m.x + (m.w || m.h) <= s.x0 + s.h && s.x0 - (m.x + (m.w || m.h)) <= 6 * s.h && Math.abs(m.y - s.y) <= 2 * s.h);
      if (isMotor && !/(모터|전동기|MOTOR)/i.test(text)) text += ' 전동기';
    }
    if (text && !seen.has(text)) { seen.add(text); out.push(text); }
  }
  for (const t of tableLines) if (!seen.has(t)) { seen.add(t); out.push(t); }
  return out;
}

export function mountPower(root, opts = {}) {
  injectStyle();
  let rows = [], extra = { wires: [], syms: {}, feeders: [], totals: [], tr: null, pages: [], useFeeders: false }, src = '', note = '';
  const ENV0 = { sup: 'lv', ins: 'pvc', temp: 30, grp: 1, meth: 'B1' }, env = { ...ENV0 };
  const X = { d: 70, pf: 0.9, m: 20, ph: 3 }, op = { hours: 10, days: 300, price: '' };
  let tab = 'calc', aiBusy = false, aiOut = null;

  root.innerHTML = `
<div class="pw">
 <div class="pw-tabs" role="tablist"><button type="button" role="tab" data-pt="calc" aria-selected="true">전력 계산</button><button type="button" role="tab" data-pt="ai" aria-selected="false">AI 분석</button></div>
 <div data-p="calc">
  <p class="draw-status" data-k="msg" role="status"></p>
  <div class="pw-sum" data-k="sum"></div>
  <div data-k="fixes"></div>
  <details class="pw-env"><summary>현장 조건 · 변압기 조건 (눌러서 바꾸기)</summary>
   <div class="pw-grid">
    <label>수전 방식<select data-e="sup"><option value="lv">저압 수전</option><option value="hv">고압 이상 수전</option></select></label>
    <label>절연체<select data-e="ins"><option value="pvc">PVC 70℃ (IV·VV)</option><option value="xlpe">XLPE 90℃ (CV·F-CV)</option></select></label>
    <label>주위온도 (℃)<select data-e="temp">${[30, 35, 40, 45, 50, 55, 60].map(t => `<option>${t}</option>`).join('')}</select></label>
    <label>다회선 집합 수<select data-e="grp">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(t => `<option>${t}</option>`).join('')}</select></label>
    <label>기본 포설 방식<select data-e="meth"><option value="B1">전선관 (B1)</option><option value="C">벽 고정 (C)</option><option value="E">케이블 트레이 (E)</option></select></label>
    <label>수용률 (%)<input type="number" data-x="d" min="1" max="100" value="70"></label>
    <label>종합 역률<input type="number" data-x="pf" min="0.5" max="1" step="0.01" value="0.9"></label>
    <label>여유율 (%)<input type="number" data-x="m" min="0" max="100" value="20"></label>
    <label>하루 가동 시간 (h)<input type="number" data-o="hours" min="1" max="24" value="10"></label>
    <label>연간 가동일 (일)<input type="number" data-o="days" min="1" max="366" value="300"></label>
   </div>
   <p class="hint" data-k="envtxt"></p>
  </details>
  <div class="pw-tablewrap"><table class="pw-table"><thead><tr><th>회로 (도면 글자)</th><th>종류</th><th class="n">kW</th><th>전압</th><th>기동</th><th class="n">길이 m</th><th class="n">전류</th><th>차단기</th><th>전선</th><th class="n">전압강하</th><th>판정</th><th></th></tr></thead><tbody data-k="rows"></tbody></table></div>
  <div class="btns pw-btns"><button type="button" class="small-button" data-a="add">회로 추가</button><button type="button" class="small-button" data-a="reparse">도면 글자로 다시 찾기</button><button type="button" class="small-button" data-a="csv">부품 목록 CSV</button></div>
  <div data-k="dwg"></div>
  <details class="pw-bom"><summary>판넬 부품 목록 (BOM) · 회로 계산 결과로 뽑음</summary><div data-k="bom"></div></details>
  <p class="privacy-note">적합·부적합은 도면에 적힌 차단기·전선으로만 판정해요(KEC 212.4.1·232.3.9·231.3.1, IEC 60364-5-52). 도면에 없는 값(길이·역률·효율·기동 방식)은 가정값이라 회로마다 회색 메모로 적었어요. 최종 판단은 전기기술자가 해요.</p>
 </div>
 <div data-p="ai" hidden>
  <div class="pw-warn" role="note"><b>AI 분석 결과는 참고용이에요.</b> 도면에서 읽은 글자와 가정값(가동 시간, 역률, 효율 등)을 바탕으로 자동으로 만든 결과라 실제 설비·사용 패턴과 다를 수 있어요. 절감량은 추정치이고, 적용 전에 실측 자료와 제조사 자료로 전기기술자가 확인해 주세요.</div>
  <div class="pw-grid pw-aiopt">
   <label>하루 가동 시간 (h)<input type="number" data-o="hours" min="1" max="24" value="10"></label>
   <label>연간 가동일 (일)<input type="number" data-o="days" min="1" max="366" value="300"></label>
   <label>전기 단가 (원/kWh, 선택)<input type="number" data-o="price" min="0" step="1" placeholder="비우면 kWh로만 표시"></label>
  </div>
  <button type="button" class="btn" data-a="ai" style="margin-top:12px">AI로 전력 절감 분석하기</button>
  <p class="draw-status" data-k="aimsg" role="status"></p>
  <div data-k="aiout"></div>
 </div>
</div>`;
  const $ = k => root.querySelector(`[data-k="${k}"]`);
  const say = (k, m, bad) => { const n = $(k); n.textContent = m || ''; n.classList.toggle('error', !!bad); };

  root.querySelectorAll('[data-pt]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.pt; root.querySelectorAll('[data-pt]').forEach(x => x.setAttribute('aria-selected', String(x === b))); root.querySelectorAll('[data-p]').forEach(p => { p.hidden = p.dataset.p !== tab; }); }));
  root.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.e) { env[t.dataset.e] = t.dataset.e === 'temp' || t.dataset.e === 'grp' ? +t.value : t.value; if (t.dataset.e === 'meth') rows.forEach(r => { r.meth = env.meth; }); render(); }
    else if (t.dataset.x) { X[t.dataset.x] = +t.value; render(); }
    else if (t.dataset.o) { op[t.dataset.o] = t.value === '' ? '' : +t.value; root.querySelectorAll(`[data-o="${t.dataset.o}"]`).forEach(n => { if (n !== t) n.value = t.value; }); render(); }
    else if (t.dataset.f) {
      const r = rows[+t.closest('tr').dataset.i]; if (!r) return; const f = t.dataset.f; let v = t.value;
      if (['val', 'L'].includes(f)) v = v === '' ? '' : +v;
      if (f === 'kind') { r.kind = v === 'motor' ? 'motor' : 'gen'; r.use = v === 'light' ? 'light' : 'other'; if (r.kind === 'motor') { r.sys = '3p3w'; r.V = 380; r.pf = 0.85; r.mode = 'P'; } if (v === 'light') r.pf = 1; }
      else if (f === 'sys') { r.sys = v; r.V = v === '1p2w' ? 220 : 380; }
      else { r[f] = v; if (f === 'brk') r.brkSrc = v === 'auto' ? 'auto' : 'user'; if (f === 'wire') r.wireSrc = v === 'auto' ? 'auto' : 'user'; }
      r.dwgNote = (r.dwgNote || '').replace(/(^|, )직접 수정함$/, '') + (r.dwgNote ? ', ' : '') + '직접 수정함';
      render();
    }
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'del') { rows.splice(+b.closest('tr').dataset.i, 1); render(); }
    else if (a === 'add') { rows.push(E.newRow({ name: '새 회로', val: '', meth: env.meth, dwgNote: '직접 추가' })); render(); }
    else if (a === 'reparse') { opts.reparse && opts.reparse(); }
    else if (a === 'csv') { const B = bom(); const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`; const csv = '\ufeff' + [['품목', '규격', '참고 규격(카탈로그 확인)', '수량', '단위'], ...[...B.items, ...B.wires].map(x => [x.k, x.spec, x.ref || '', x.n, x.u || '개'])].map(r => r.map(q).join(',')).join('\r\n'); const u = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), l = document.createElement('a'); l.href = u; l.download = 'SAEMA-I_부품목록.csv'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); }
    else if (a === 'ai') analyze();
  });

  const reviewAll = () => { E.setEnv({ ins: env.ins, temp: env.temp, grp: env.grp }); return rows.map(r => E.review(r, env.sup)); };
  const bom = () => { E.setEnv({ ins: env.ins, temp: env.temp, grp: env.grp }); return E.bomData(rows, env.sup); };

  function render() {
    const R = reviewAll();
    const kw = R.reduce((s, x, i) => s + (rows[i].feeder ? 0 : x.P || 0), 0), S = rows.map(srcOf);
    const ok = R.filter((x, i) => x.state === 'ok' && S[i] === 'full').length, bad = R.filter(x => x.state === 'bad' || x.state === 'range').length;
    const unrev = R.filter((x, i) => x.state === 'ok' && S[i] !== 'full').length;
    const tl = (extra.totals || []).filter(t => t.kw), lp = extra.loadPages || [];
    const decl = (tl.filter(t => lp.includes(t.page) || (!lp.length && !t.page)).sort((a, b) => b.kw - a.kw)[0]) || null;
    const off = decl ? Math.abs(kw - decl.kw) / decl.kw : 0;
    const x = E.xfmr(kw, X.d, X.pf, X.m, X.ph), daily = kw * X.d / 100 * (op.hours || 0), year = daily * (op.days || 0);
    $('sum').innerHTML = rows.length ? `<div><span>부하 합계 (입력 전력)</span><b>${fmt(kw, 1)}<small>kW</small></b><small>합계·분전반 줄은 빼고 셌어요</small></div>
${decl ? `<div><span>도면 합계 줄과 비교 (${esc(decl.label)}${decl.page ? ', ' + decl.page + '쪽' : ''})</span><b>${fmt(decl.kw, 1)}<small>kW</small></b><small class="${off > 0.15 ? 'pw-badtxt' : ''}">찾은 부하와 차이 ${fmt(off * 100, 0)}%${off > 0.15 ? ' · 빠진 부하나 중복을 확인하세요' : ''}</small></div>` : ''}
<div><span>도면 검토 (도면에 적힌 차단기·전선 기준)</span><b><em class="ok">${ok}</em> 적합 · <em class="bad">${bad}</em> 부적합</b><small>${unrev ? `도면 값이 없어 검토 못 한 회로 ${unrev}개 (앱 추천값만 표시)` : '모든 회로를 도면 값으로 검토했어요'}</small></div>
<div><span>예상 전력량 (수용률 ${X.d}% · ${op.hours}h)</span><b>${fmt(daily, 0)}<small>kWh/일</small></b><small>연 ${fmt(year, 0)} kWh${op.price ? ` · 약 ${fmt(year * op.price / 10000, 0)}만 원` : ''}</small></div>
${extra.tr ? `<div><span>도면 변압기 · 부하 기준 필요 용량</span><b>${extra.tr}<small>kVA</small></b><small>${x ? `필요 약 ${fmt(x.need, 1)}kVA → ${x.need <= extra.tr ? '도면 변압기 용량 이내' : '도면 변압기보다 큼, 확인 필요'}` : ''}</small></div>` : env.sup === 'lv' && kw > 0 ? `<div><span>최대 수요 (저압 수전)</span><b>${fmt(kw * X.d / 100 / (X.pf || 0.9), 1)}<small>kVA</small></b><small>수전 전류 약 ${fmt(kw * X.d / 100 / (X.pf || 0.9) * 1000 / (Math.sqrt(3) * 380), 1)}A · 저압 수전이라 변압기는 한전 설비예요 (고압 수전이면 위 조건에서 바꾸기)</small></div>` : `<div><span>변압기 참고 용량 (도면에 변압기 없음)</span><b>${x && x.std ? x.std + '<small>kVA</small>' : x ? '2,000kVA 초과' : '–'}</b><small>${x && x.std ? `필요 ${fmt(x.need, 1)}kVA · 기존 수전 설비가 있으면 새로 둘 필요는 없어요` : ''}</small></div>`}` : '';
    /* 단락전류: 도면의 변압기 용량·%Z로 2차 단자 단락전류를 구해 차단기 차단용량(kA)과 비교 (전원측 임피던스 0, 보수적) */
    const SC = extra.sc, KAS = [5, 10, 14, 18, 25, 35, 42, 50, 65, 85, 100, 150];
    const isc = SC ? SC.tr * 1000 / (Math.sqrt(3) * 380) / (SC.z / 100) / 1000 : null, scBad = SC && SC.kA ? isc > SC.kA : false;
    if (SC && rows.length) $('sum').insertAdjacentHTML('beforeend', `<div><span>단락전류 (변압기 ${fmt(SC.tr, 0)}kVA · %Z ${SC.z}%)</span><b>${fmt(isc, 1)}<small>kA</small></b><small class="${scBad ? 'pw-badtxt' : ''}">${SC.kA ? `도면 차단용량 ${SC.kA}kA → ${scBad ? `부족, ${KAS.find(k => k >= isc) || '더 큰'}kA 이상 필요` : '충분'}` : '도면에 차단용량(kA)이 없어 비교 못 함'}</small></div>`);
    /* 고칠 곳: 부적합 회로와 단락전류 문제를 맨 위에 모아 '무엇을 어떻게' 한 줄로 */
    const FX = R.map((y, i) => ({ y, r: rows[i] })).filter(o => o.y.state === 'bad' || o.y.state === 'range').map(o => ({ name: o.r.name, why: (o.y.fix && o.y.fix.length ? o.y.fix.join(' ') : o.y.msg || '값을 확인하세요') }));
    if (scBad) FX.unshift({ name: `차단용량 (변압기 ${fmt(SC.tr, 0)}kVA)`, why: `단락전류 약 ${fmt(isc, 1)}kA가 도면 차단용량 ${SC.kA}kA보다 큽니다. 사고 때 차단기가 전류를 끊지 못하고 파손될 수 있어요. 차단용량 ${KAS.find(k => k >= isc) || '더 큰'}kA 이상 차단기로 바꾸세요.` });
    $('fixes').innerHTML = rows.length ? (FX.length ? `<div class="pw-fixes"><h4>고칠 곳 ${FX.length}건</h4><ol>${FX.map(f => `<li><b>${esc(f.name)}</b><span>${esc(f.why)}</span></li>`).join('')}</ol><p class="hint">아래 표에서 차단기·전선 칸을 고친 값으로 바꾸면 바로 다시 판정해요.</p></div>` : `<div class="pw-fixes ok"><h4>고칠 곳 없음</h4><p class="hint">도면에 적힌 차단기·전선이 모두 기준 안에 있어요. 최종 판단은 전기기술자가 해요.</p></div>`) : '';
    const DV = E.getDesignVd();
    $('envtxt').textContent = '허용전류 보정: ' + E.envTxt(E.getEnv()) + (DV.feeder || DV.branch ? ` · 도면 전압강하 기준 간선 ${DV.feeder ?? '-'}% · 분기 ${DV.branch ?? '-'}%` : '') + ' · 변압기 = 부하 합계 × 수용률 ÷ 역률 × (1 + 여유율)';
    root.querySelectorAll('[data-e]').forEach(n => { n.value = String(env[n.dataset.e]); });
    $('rows').innerHTML = rows.length ? rows.map((r, i) => {
      const y = R[i], st = y.state, mot = r.kind === 'motor', kind = mot ? 'motor' : r.use === 'light' ? 'light' : 'gen';
      const sc = S[i];
      const badge = st === 'bad' ? '<span class="pw-bad">✕ 부적합</span>' : st === 'range' ? '<span class="pw-bad">범위 밖</span>' : st !== 'ok' ? '<span class="hint">값 필요</span>' : sc === 'none' ? '<span class="pw-sug">도면 값 없음</span>' : sc === 'part' ? '<span class="pw-sug">일부만 검토</span>' : '<span class="pw-ok">✓ 적합</span><small>도면값 검토</small>';
      const srcNote = st === 'ok' && sc === 'none' ? '도면에 이 회로의 차단기·전선이 없어 앱 추천값만 보여 줘요. 도면 검토가 아니에요. 차단기·전선 칸에서 도면 값을 고르면 그 값으로 판정해요.' : st === 'ok' && sc === 'part' ? `도면에 ${given(r.brkSrc) ? '전선' : '차단기'}이 없어 그 값은 앱 추천값이에요. ${given(r.brkSrc) ? '차단기' : '전선'}만 도면 값으로 확인했어요.` : '';
      const notes = [r.page ? `도면 ${r.page}쪽` : '', srcNote, r.dwgNote ? '가정·메모: ' + r.dwgNote : '', ...(y.fix || []), y.msg || '', mot && y.parts ? '부품: ' + y.parts.map(p => p.k + ' ' + p.spec).join(', ') + (y.ovl ? ', ' + y.ovl : '') : ''].filter(Boolean);
      return `<tr data-i="${i}" class="${st}"><td><input data-f="name" value="${esc(r.name)}" aria-label="회로 이름"></td>
<td><select data-f="kind"><option value="motor"${kind === 'motor' ? ' selected' : ''}>모터</option><option value="gen"${kind === 'gen' ? ' selected' : ''}>일반</option><option value="light"${kind === 'light' ? ' selected' : ''}>조명</option></select></td>
<td><input type="number" class="n" data-f="val" value="${r.mode === 'A' ? '' : esc(r.val)}" placeholder="${r.mode === 'A' ? esc(r.val) + 'A' : ''}" step="0.1" min="0" aria-label="용량 kW"></td>
<td><select data-f="sys"${mot ? ' disabled' : ''}><option value="3p3w"${r.sys === '3p3w' ? ' selected' : ''}>3상 380V</option><option value="3p4w"${r.sys === '3p4w' ? ' selected' : ''}>3상4선 380/220V</option><option value="1p2w"${r.sys === '1p2w' ? ' selected' : ''}>단상 220V</option></select></td>
<td>${mot ? `<select data-f="start"><option value="dol"${r.start === 'dol' ? ' selected' : ''}>직입</option><option value="yd"${r.start === 'yd' ? ' selected' : ''}>Y-Δ</option><option value="inv"${r.start === 'inv' ? ' selected' : ''}>인버터</option></select>` : '<span class="hint">-</span>'}</td>
<td><input type="number" class="n" data-f="L" value="${esc(r.L)}" min="1" step="1" aria-label="길이"></td>
<td class="n">${y.I ? fmt(y.I, 1) + 'A' : '–'}${mot && y.Ist ? `<small>기동 약 ${fmt(y.Ist, 0)}A</small>` : ''}</td>
<td><select data-f="brk" aria-label="차단기"><option value="auto"${r.brk === 'auto' ? ' selected' : ''}>${r.brk === 'auto' && y.In ? '추천 ' + y.In + 'A' : '앱 추천'}</option>${(r.brk !== 'auto' && +r.brk > 0 && !BRKS.includes(+r.brk) ? [...BRKS, +r.brk].sort((a, b) => a - b) : BRKS).map(b => `<option value="${b}"${String(r.brk) === String(b) ? ' selected' : ''}>${b}A</option>`).join('')}</select><small class="pw-src ${r.brkSrc || 'auto'}">${SRCT[r.brkSrc] || (r.dwg ? '앱 추천' : '자동')}</small></td><td><select data-f="wire" aria-label="전선"><option value="auto"${r.wire === 'auto' ? ' selected' : ''}>${r.wire === 'auto' && y.A ? '추천 ' + y.A + '㎟' : '앱 추천'}</option>${(r.wire !== 'auto' && +r.wire > 0 && !E.SIZES.includes(+r.wire) ? [...E.SIZES, +r.wire].sort((a, b) => a - b) : E.SIZES).map(s => `<option value="${s}"${String(r.wire) === String(s) ? ' selected' : ''}>${s}㎟</option>`).join('')}</select><small class="pw-src ${r.wireSrc || 'auto'}">${(SRCT[r.wireSrc] || (r.dwg ? '앱 추천' : '자동')) + (y.yd ? ' · ×2조' : '')}</small></td>
<td class="n">${y.p != null && y.A ? fmt(y.p, 2) + '%' : '–'}${y.lim != null && y.A ? `<small>허용 ${fmt(y.lim, 1)}%</small>` : ''}</td>
<td>${badge}</td><td><button type="button" class="pw-x" data-a="del" aria-label="삭제">×</button></td></tr>${notes.length ? `<tr class="pw-note"><td colspan="12">${notes.map(esc).join(' · ')}</td></tr>` : ''}`;
    }).join('') : '<tr><td colspan="12" class="hint" style="padding:14px">도면 글자에서 kW·HP·kVA·A가 적힌 부하를 찾지 못했어요. 회로 추가로 직접 넣을 수 있어요.</td></tr>';
    // 도면 정보 (기호·배선)
    const sy = Object.entries(extra.syms || {}).filter(([, n]) => n);
    const motorSym = extra.syms && extra.syms.motor || 0, motorRows = rows.filter(r => r.kind === 'motor').length;
    const fd = extra.feeders || [], tt = extra.totals || [];
    $('dwg').innerHTML = sy.length || (extra.wires || []).length || fd.length || tt.length || extra.useFeeders ? `<div class="pw-dwg">${extra.useFeeders ? `<p class="pw-badtxt">하위 부하표를 찾지 못해 분전반·동력반 용량으로 계산했어요. 부하표가 있는 쪽이 글자로 그려졌는지 확인하세요.</p>` : ''}${fd.length ? `<p><b>분전반 · 간선 (부하 합계에서 뺌)</b> ${fd.map(f => `${esc(f.name)}${f.kw ? ' ' + fmt(f.kw, 1) + 'kW' : ''}${f.page ? ` (${f.page}쪽)` : ''}`).join(' · ')}<br><span class="hint">하위 부하표와 겹치므로 두 번 세지 않았어요. 분류가 틀렸으면 회로 추가로 넣어 주세요.</span></p>` : ''}${tt.length ? `<p><b>도면에 적힌 합계 줄 (부하로 세지 않음)</b> ${tt.map(t => `${esc(t.label)} ${t.kw ? fmt(t.kw, 1) + 'kW' : fmt(t.kva, 1) + 'kVA'}${t.page ? ` (${t.page}쪽)` : ''}`).join(' · ')}</p>` : ''}${sy.length ? `<p><b>도면 전기 기호</b> ${sy.map(([k, n]) => `${SYML[k] || k} ${n}개`).join(' · ')}</p>` : ''}
${(extra.wires || []).length ? `<p><b>도면 배선 길이</b> ${extra.wires.map(w => `${esc(w.label)}(${esc(w.layer)}) ${fmt(w.m, 1)}m`).join(' · ')}</p>` : ''}
${motorSym > motorRows ? `<p class="hint">용량이 안 적힌 전동기 기호 ${motorSym - motorRows}개는 계산에 넣지 못했어요. 회로 추가로 kW를 넣어 주세요.</p>` : ''}</div>` : '';
    // BOM
    const B = bom();
    $('bom').innerHTML = B.items.length || B.wires.length ? `<div class="pw-tablewrap"><table class="pw-table pw-bomt"><thead><tr><th>품목</th><th>규격</th><th>참고 규격</th><th class="n">수량</th></tr></thead><tbody>${[...B.items, ...B.wires].map(x => `<tr><td>${esc(x.k)}</td><td>${esc(x.spec)}</td><td class="hint">${esc(x.ref || '')}</td><td class="n">${x.n} ${x.u || '개'}</td></tr>`).join('')}</tbody></table></div><p class="hint">전선 길이 = 편도 길이 × 도체 수 × 1.1(여유). 참고 규격은 LS일렉트릭 계열 예시이며 실제 모델은 카탈로그로 확인하세요.</p>` : '<p class="hint">판정된 회로가 없어요.</p>';
    if (opts.onChange) opts.onChange(summary());
    // AI 분석 대시보드(ai-board.js)에 최신 계산 결과 알림
    try { const SM = summary(); SM.rows = (SM.rows || []).map((r, i) => rows[i] && rows[i].feeder ? { ...r, state: 'feeder', feeder: true } : r);  /* 분전반 간선은 하위 부하와 겹치므로 대시보드의 부하 구성·큰 부하 순위에서 뺌 */
    window.dispatchEvent(new CustomEvent('saema:power', { detail: { ...SM, decl: decl ? { label: decl.label, kw: decl.kw, page: decl.page || null, off: +(off * 100).toFixed(1) } : null, tr: extra.tr || null, pages: extra.pages || [], nFeeders: (extra.feeders || []).length, nTotals: (extra.totals || []).length, ok, bad, unrev } })); } catch (e) { }
  }

  function summary() {
    const R = reviewAll(), kw = R.reduce((s, x, i) => s + (rows[i].feeder ? 0 : x.P || 0), 0);
    return {
      file: src, env: { ...env }, x: { ...X, ...(E.xfmr(kw, X.d, X.pf, X.m, X.ph) || {}) }, op: { ...op }, kw,
      rows: rows.map((r, i) => ({ name: r.name, kind: r.kind === 'motor' ? 'motor' : r.use === 'light' ? 'light' : 'general', kw: r.mode === 'A' ? null : +r.val || null, amp: r.mode === 'A' ? +r.val : null, sys: r.sys, V: r.V, start: r.kind === 'motor' ? r.start : null, pf: r.pf, eff: r.kind === 'motor' ? r.eff : null, L: r.L, assumed: r.dwgNote || '',
        I: R[i].I ? +R[i].I.toFixed(2) : null, Pin: R[i].P ? +R[i].P.toFixed(2) : null, In: R[i].In || null, A: R[i].A || null, vd: R[i].p != null ? +R[i].p.toFixed(2) : null, vdLim: R[i].lim ?? null, src: srcOf(r), brkSrc: r.brkSrc || null, wireSrc: r.wireSrc || null, page: r.page || null, state: R[i].state, Ist: R[i].Ist ? Math.round(R[i].Ist) : null, Iw: R[i].Iw || null, nc: R[i].nc || null })),
      syms: extra.syms, wires: extra.wires,
    };
  }

  /* ---------- 앱 규칙 절감 분석 (AI 키가 없을 때 · AI에도 근거로 함께 보냄) ---------- */
  function localAdvice(S) {
    const H = (S.op.hours || 10) * (S.op.days || 300), lf = (S.x.d || 70) / 100, items = [];
    const rows = S.rows.filter(r => r.state === 'ok' || r.state === 'bad');
    // 1) 인버터
    const vf = rows.filter(r => r.kind === 'motor' && r.start !== 'inv' && /(팬|FAN|송풍|배기|급기|블로|BLOWER|펌프|PUMP|냉각탑|쿨링|압축기|컴프|COMP)/i.test(r.name));
    if (vf.length) { const k = vf.map(r => ({ r, s: (r.Pin || 0) * H * lf * (/(압축|컴프|COMP)/i.test(r.name) ? 0.15 : 0.2) })); const sum = k.reduce((a, b) => a + b.s, 0);
      items.push({ title: '팬·펌프·압축기에 인버터 적용', priority: '높음', kwh: sum, why: `${vf.map(r => `${r.name}(${r.kw}kW, ${E.STN[r.start]})`).join(', ')}은 유량이 바뀌는 부하예요. 팬·펌프는 회전수를 20% 낮추면 동력이 약 절반(회전수의 세제곱)으로 줄어요.`, how: `연 ${fmt(H * lf, 0)}시간(가동 ${S.op.hours}h × ${S.op.days}일 × 부하율 ${Math.round(lf * 100)}%) 기준, 팬·펌프 20%·압축기 15% 절감을 가정했어요. 실제 효과는 유량 변동 폭에 따라 달라요.` }); }
    // 2) 고효율 전동기
    const lowEff = rows.filter(r => r.kind === 'motor' && r.kw && r.eff && r.eff < ie3Of(r.kw) - 0.005);
    if (lowEff.length) { const sum = lowEff.reduce((a, r) => a + r.kw * (1 / r.eff - 1 / ie3Of(r.kw)) * H * lf, 0);
      items.push({ title: '고효율(IE3 이상) 전동기로 교체 검토', priority: sum > 2000 ? '보통' : '낮음', kwh: sum, why: `도면에 효율이 없어 ${Math.round(lowEff[0].eff * 100)}%로 가정했어요. IE3(IEC 60034-30-1, 4극) 효율과 비교한 차이예요.`, how: lowEff.slice(0, 6).map(r => `${r.name} ${r.kw}kW: ${Math.round(r.eff * 1000) / 10}% → ${Math.round(ie3Of(r.kw) * 1000) / 10}%`).join(', ') + '. 명판 효율을 넣으면 더 정확해져요.' }); }
    // 3) 선로 손실 · 전압강하
    let lossAll = 0; const thick = [];
    for (const r of rows) { if (!r.A || !r.I || !r.L) continue; const Iw = r.Iw || r.I, n = r.nc || (r.sys === '1p2w' ? 2 : 3); const loss = (A) => n * Iw * Iw * (r.L / (58 * A)) / 1000; const l0 = loss(r.A); lossAll += l0;
      if (r.vd > 2) { const next = E.SIZES.find(s => s > r.A); if (next) thick.push({ r, next, s: (l0 - loss(next)) * H * lf * lf }); } }
    if (thick.length) { const sum = thick.reduce((a, b) => a + b.s, 0);
      items.push({ title: '전압강하 큰 회로의 전선 굵기 올리기', priority: '보통', kwh: sum, why: `전압강하 2%를 넘는 회로는 전선에서 열로 버려지는 전력이 커요 (손실 = 도체 수 × I² × R).`, how: thick.map(x => `${x.r.name}: ${x.r.A}㎟(강하 ${x.r.vd}%) → ${x.next}㎟`).join(', ') + `. 손실은 부하율의 제곱(${Math.round(lf * lf * 100)}%)으로 계산했어요.` }); }
    // 4) 역률 개선
    const P = rows.reduce((a, r) => a + (r.Pin || 0), 0), Q = rows.reduce((a, r) => a + (r.Pin || 0) * Math.tan(Math.acos(Math.min(1, r.pf || 1))), 0);
    if (P > 0) { const pf = P / Math.hypot(P, Q); if (pf < 0.95) { const qc = P * lf * (Q / P - Math.tan(Math.acos(0.95))); const s = lossAll * H * lf * lf * (1 - (pf / 0.95) ** 2);
      items.push({ title: '역률 개선용 콘덴서 설치', priority: pf < 0.9 ? '높음' : '보통', kwh: s, why: `회로 역률로 계산한 종합 역률이 약 ${fmt(pf, 2)}예요. 역률이 낮으면 같은 일을 해도 전류가 커져 선로 손실과 변압기 부담이 늘어요.`, how: `0.95로 올리려면 약 ${fmt(qc, 1)}kvar (Qc = P × (tanθ₁ − tanθ₂), 수용률 반영). 절감량은 선로 손실 감소분만 넣었고, 한전 역률 요금 할인·할증은 계약 조건으로 따로 확인하세요.` }); } }
    // 5) 조명
    const lights = rows.filter(r => r.kind === 'light' && !/LED/i.test(r.name));
    if (lights.length) { const sum = lights.reduce((a, r) => a + (r.Pin || 0) * H * 0.4, 0);
      items.push({ title: '조명을 LED·센서 제어로 바꾸기', priority: '보통', kwh: sum, why: `${lights.map(r => r.name).join(', ')}에 LED 표기가 없어요.`, how: '기존 형광등·메탈할라이드 대비 40% 절감을 가정했어요. 이미 LED면 이 항목은 빼세요.' }); }
    // 6) 기동 방식 (최대수요)
    const big = rows.filter(r => r.kind === 'motor' && r.start === 'dol' && (r.kw || 0) >= 11);
    if (big.length) items.push({ title: '큰 모터 직입 기동 바꾸기 (최대수요 낮추기)', priority: '보통', kwh: null, why: `${big.map(r => `${r.name} ${r.kw}kW(기동 약 ${r.Ist}A)`).join(', ')}은 직입이라 기동 순간 전류가 정격의 6~7배예요.`, how: 'Y-Δ·소프트스타터·인버터 기동과 동시 기동 피하기로 순간 최대수요와 전압 강하를 줄일 수 있어요. 계약전력·기본요금 영향은 한전 계약 조건으로 확인하세요.' });
    // 7) 변압기 부하율
    if (S.x && S.x.std) { const use = S.kw * lf / (S.x.pf || 0.9) / S.x.std; if (use < 0.35) items.push({ title: '변압기 용량이 부하보다 많이 큼', priority: '낮음', kwh: null, why: `계산 부하가 권장 표준 용량 ${S.x.std}kVA의 약 ${Math.round(use * 100)}%예요.`, how: '변압기는 부하가 없어도 철손(무부하 손실)이 계속 생겨요. 증설 계획이 없으면 용량을 줄이거나 고효율 변압기를 검토하세요.' }); }
    items.sort((a, b) => (b.kwh || 0) - (a.kwh || 0));
    const total = items.reduce((a, b) => a + (b.kwh || 0), 0), base = P * H * lf;
    return { summary: rows.length ? `부하 ${rows.length}개, 입력 전력 합계 ${fmt(P, 1)}kW, 연간 사용량 추정 ${fmt(base, 0)}kWh 기준으로 절감 방향 ${items.length}가지를 찾았어요. 모두 적용하면 연 ${fmt(total, 0)}kWh(약 ${base ? Math.round(total / base * 100) : 0}%) 줄일 수 있다고 추정돼요.` : '판정된 부하가 없어 분석할 수 없어요.', items, total, base };
  }

  async function analyze() {
    if (aiBusy) return;
    const S = summary();
    if (!S.rows.some(r => r.state === 'ok' || r.state === 'bad')) { say('aimsg', '먼저 전력 계산 탭에 부하가 있어야 해요. 도면을 올리거나 회로를 추가해 주세요.', true); return; }
    aiBusy = true; const btn = root.querySelector('[data-a=ai]'); btn.disabled = true; say('aimsg', 'AI가 도면 부하와 계산 결과를 분석하는 중… (10~20초)');
    const local = localAdvice(S);
    try {
      const r = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: { ...S, file: undefined, wires: undefined, syms: undefined }, local: { summary: local.summary, items: local.items.map(i => ({ ...i, kwh: i.kwh == null ? null : Math.round(i.kwh) })) } }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.items) throw Object.assign(new Error(j.error || 'AI 응답 오류'), { code: j.code });
      aiOut = { ...j, by: 'ai' }; say('aimsg', '');
    } catch (e) {
      aiOut = { ...local, by: 'local', why: e.code === 'NO_KEY' ? 'AI 키가 아직 연결되지 않아 앱 규칙으로 계산한 절감 분석을 보여 줘요.' : 'AI 분석에 실패해서 앱 규칙으로 계산한 절감 분석을 대신 보여 줘요. (' + (e.message || '') + ')' };
      say('aimsg', '');
    } finally { aiBusy = false; btn.disabled = false; renderAi(); }
  }
  function renderAi() {
    if (!aiOut) { $('aiout').innerHTML = ''; return; }
    const price = +op.price || 0, kwhTxt = v => v == null ? '절감량 계산 안 함' : `연 ${fmt(v, 0)} kWh${price ? ` · 약 ${fmt(v * price / 10000, 0)}만 원` : ''}`;
    $('aiout').innerHTML = `<div class="pw-aihead"><span class="pw-tag ${aiOut.by}">${aiOut.by === 'ai' ? 'AI 분석' + (aiOut.model ? ' · ' + esc(aiOut.model) : '') : '앱 규칙 분석'}</span>${aiOut.why ? `<span class="hint">${esc(aiOut.why)}</span>` : ''}</div>
<p class="pw-aisum">${esc(aiOut.summary || '')}</p>
${(aiOut.items || []).map((it, i) => `<div class="pw-item"><div class="pw-ih"><b>${i + 1}. ${esc(it.title)}</b><span class="pw-pri p-${esc(it.priority || '보통')}">${esc(it.priority || '보통')}</span></div><p class="pw-kwh">${kwhTxt(it.kwh ?? it.kwh_year ?? null)}</p><p>${esc(it.why || '')}</p>${it.how ? `<p class="hint">${esc(it.how)}</p>` : ''}</div>`).join('')}
${aiOut.caution ? `<p class="hint">${esc(aiOut.caution)}</p>` : ''}
<div class="pw-warn" style="margin-top:12px">AI 분석 결과이므로 실제와 다를 수 있어요. 참고용으로만 쓰고, 설비 변경 전에는 실측과 전기기술자 검토를 거쳐 주세요.</div>`;
  }

  return {
    setLines(lines, info = {}) {
      src = info.name || ''; extra = { wires: info.wires || [], syms: info.syms || {} };
      /* 머리글·일반 사항(포설·수전 방식·전압강하 기준)은 걸러지기 전 전체 글자에서 읽음 */
      const head = info.raw || lines.join('\n');
      Object.assign(env, ENV0);   // 앞 도면의 온도·회로 수·트레이 조건이 남지 않게 기본값부터 다시
      root.querySelectorAll('[data-e]').forEach(n => { n.value = String(env[n.dataset.e]); });
      const H = E.dwgHead(head); E.setHead(H); if (H.ins) env.ins = H.ins; if (H.temp) env.temp = Math.min(60, Math.max(30, Math.ceil(H.temp / 5) * 5)); if (H.grp) env.grp = Math.min(9, H.grp); if (H.tray) env.meth = 'E'; if (H.sup) env.sup = H.sup;
      E.setDesignVd(H.vdF, H.vdB);
      const p = E.splitParsed(E.parseText(lines.join('\n')));
      /* 같은 부하가 여러 장(단선결선도·평면도·부하표)에 적힌 경우 하나만: 기호(EHP-1 등)나 이름 + 용량이 같으면 차단기·전선 정보가 많은 쪽을 남김 */
      const keyOf = n => (n.tag || String(n.name).replace(/\s+/g, '')) + '|' + (n.kw || '') + '|' + (n.amp || ''), score = n => (n.brk ? 2 : 0) + (n.wire ? 2 : 0) + (n.L ? 1 : 0) + (n.volt ? 1 : 0) + (n.motor ? 1 : 0);
      const dedupe = list => { const out = []; for (const n0 of list) { const n = { ...n0 }, j = out.findIndex(k => keyOf(k) === keyOf(n)); if (j < 0) { out.push(n); continue; } const o = out[j], keep = score(n) > score(o) ? n : o, other = keep === n ? o : n; if (other.page && other.page !== keep.page) keep.as = [...(keep.as || []), `${other.page}쪽에도 같은 부하가 있어 한 번만 셈`]; out[j] = keep; } return out; };
      let loads = dedupe(p.loads), feeders = dedupe(p.feeders || []);
      /* 도면 집계에 "P-1 동력 : 17.35 kW (역률 0.85 → 20.41 kVA)"처럼 kW·역률이 함께 적혀 있으면 kVA를 0.9로 가정하지 않고 그 값을 씀 */
      for (const l of head.split(/\n/)) {
        const m = l.match(/([A-Z]{1,4}\d{0,2}-\d{1,3})[^\n]*?(\d+(?:\.\d+)?)\s*kW[^\n]*?역률\s*(0\.\d+)[^\n]*?(\d+(?:\.\d+)?)\s*kVA/i); if (!m) continue;
        for (const n of [...loads, ...feeders]) if (n.tag === m[1] && n.kva != null && Math.abs(n.kva - +m[4]) < 0.01) { n.kw = +m[2]; n.pf = +m[3]; n.as = (n.as || []).filter(a => !/kVA × 역률/.test(a)); n.as.unshift(`도면 집계: ${m[2]}kW, 역률 ${m[3]} (${m[4]}kVA)`); }
      }
      /* 하위 부하표가 없으면 분전반·간선 용량을 부하로 씀 */
      const useF = !loads.length && feeders.some(n => n.kw || n.amp);
      if (useF) { loads = feeders.map(n => ({ ...n, feeder: false, light: false, as: (n.as || []).filter(a => !/^분전반 간선/.test(a)) })); feeders = []; }
      extra.feeders = feeders; extra.totals = (p.totals || []).length ? p.totals : (info.raw ? E.splitParsed(E.parseText(info.raw)).totals || [] : []);  /* 합계 줄이 집계 상자 안에 있어 걸러졌으면 전체 글자에서 다시 찾음 */ extra.tr = H.tr || null; extra.sc = H.tr && H.z ? { tr: H.tr, z: H.z, kA: H.kA || null } : null; extra.useFeeders = useF;
      { const cnt = {}; loads.forEach(n => { if (n.page) cnt[n.page] = (cnt[n.page] || 0) + 1; }); extra.loadPages = Object.keys(cnt).map(Number); }  /* 부하가 있는 모든 쪽의 합계 줄과 비교 (단선결선도 1쪽 + 부하표 4쪽) */
      extra.pages = [...new Set([...loads, ...feeders, ...(p.totals || [])].map(n => n.page).filter(Boolean))].sort((a, b) => a - b);
      rows = loads.slice(0, 200).map(n => { const r = E.toRow(n); if (!r.meth || r.meth === 'B1') r.meth = env.meth; return r; });
      extra.truncated = loads.length > 200;
      /* 간선도 도면에 차단기·전선이 적혀 있으면 판정함 (부하 합계에는 넣지 않음) */
      for (const n of feeders) if ((n.kw || n.amp) && (n.brk || n.wire)) { const r = E.toRow(n); r.feeder = true; if (!r.meth || r.meth === 'B1') r.meth = env.meth; rows.push(r); }
      aiOut = null; renderAi();
      const lr = rows.filter(r => !r.feeder), fr = rows.length - lr.length, m = lr.filter(r => r.kind === 'motor').length, l = lr.filter(r => r.use === 'light').length;
      const pg = extra.pages.length ? ` (${extra.pages.join('·')}쪽)` : '', nf = extra.feeders.length, nt = extra.totals.length;
      say('msg', rows.length ? `${info.from || '도면 글자'}${pg}에서 부하 ${lr.length}개를 찾았어요 (모터 ${m} · 조명 ${l} · 일반 ${lr.length - m - l}).${nf ? ` 분전반·간선 ${nf}줄은 하위 부하와 겹쳐 합계에서 뺐어요${fr ? `(도면에 차단기·전선이 적힌 ${fr}줄은 따로 판정)` : ''}.` : ''}${nt ? ` 합계 줄 ${nt}개는 부하로 세지 않았어요.` : ''}${extra.truncated ? ' 200개 넘는 부하는 표에 넣지 않았어요.' : ''} 틀린 값은 표에서 바로 고치세요.` : `${info.from || '도면 글자'}에서 kW·HP·kVA·A가 적힌 부하를 찾지 못했어요. 부하표가 있는 도면이면 글자로 그려졌는지 확인하거나, 회로 추가로 직접 넣어 주세요.`);
      render();
    },
    summary, render, clear() { rows = []; extra = { wires: [], syms: {}, feeders: [], totals: [], tr: null, pages: [], useFeeders: false }; aiOut = null; E.setDesignVd(null, null); Object.assign(env, ENV0); E.setHead({}); renderAi(); render(); say('msg', ''); },
  };
}

let styled = false;
function injectStyle() {
  if (styled) return; styled = true;
  const s = document.createElement('style');
  s.textContent = `
.pw-tabs{display:flex;gap:2px;border-bottom:1px solid #e9edf0;margin:4px 0 14px}
.pw-tabs button{appearance:none;border:0;background:none;padding:10px 14px;font:inherit;font-size:13.5px;font-weight:700;color:#7a8794;border-bottom:2px solid transparent;margin-bottom:-1px;cursor:pointer}
.pw-tabs button[aria-selected=true]{color:#1f2d3a;border-bottom-color:#d9824b}
.pw-fixes{border:1px solid #e8b4b4;background:#fff6f6;border-radius:12px;padding:14px 18px;margin:0 0 12px}.pw-fixes.ok{border-color:#b9dcc5;background:#f4fbf6}.pw-fixes h4{margin:0 0 8px;font-size:15px;color:#b23a3a}.pw-fixes.ok h4{color:#1f8a4c}.pw-fixes ol{margin:0;padding-left:20px;display:grid;gap:6px}.pw-fixes li b{display:block;font-size:13.5px;color:#1f2d3a}.pw-fixes li span{font-size:13px;color:#4b5763}
.pw-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:10px 0 12px}
.pw-sum>div{background:#f7f8fa;border:1px solid #e6eaee;border-radius:10px;padding:12px 14px;display:grid;gap:3px}
.pw-sum span{font-size:11.5px;color:#6b7884;font-weight:600}.pw-sum b{font-size:20px;color:#1f2d3a}.pw-sum b small{font-size:12px;margin-left:3px;color:#6b7884}.pw-sum>div>small{font-size:11.5px;color:#6b7884}
.pw-sug{color:#9a6a1c;font-weight:700}.pw-badtxt{color:#c43d3d!important}.pw-src{font-size:10.5px!important}.pw-src.dwg{color:#1f8a4c!important}.pw-src.user{color:#2c62b8!important}.pw-src.auto{color:#9a6a1c!important}
.pw-sum em{font-style:normal}.pw-sum .ok,.pw-ok{color:#1f8a4c}.pw-sum .bad,.pw-bad{color:#c43d3d}
.pw-env,.pw-bom{border:1px solid #e6eaee;border-radius:10px;padding:10px 14px;margin:10px 0;font-size:13px}
.pw-env summary,.pw-bom summary{cursor:pointer;font-weight:700;color:#3d4a56}
.pw-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:10px}
.pw-grid label{display:grid;gap:5px;font-size:11.5px;color:#5d6b78;font-weight:600}
.pw-grid select,.pw-grid input{height:36px;padding:0 8px;font:inherit;font-size:13px}
.pw-tablewrap{overflow:auto;border:1px solid #e6eaee;border-radius:10px;margin-top:8px}
.pw-table{width:100%;border-collapse:collapse;font-size:12.5px;min-width:980px}
.pw-table th{background:#f4f6f8;text-align:left;padding:8px;font-size:11.5px;color:#5d6b78;white-space:nowrap}
.pw-table td{padding:6px 8px;border-top:1px solid #eef0f2;vertical-align:middle}
.pw-table .n{text-align:right}.pw-table td small{display:block;color:#7a8794;font-size:11px}
.pw-table input,.pw-table select{height:32px;padding:0 6px;font:inherit;font-size:12.5px;width:100%;min-width:60px}
.pw-table td:first-child input{min-width:150px}
.pw-table tr.bad td,.pw-table tr.range td{background:#fff6f5}
.pw-note td{font-size:11.5px;color:#6b7884;background:#fafbfc;border-top:0!important;padding-top:0}
.pw-x{border:0;background:none;font-size:18px;color:#9aa6b1;cursor:pointer}
.pw-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.pw-dwg{margin-top:12px;font-size:12.5px;color:#3d4a56;line-height:1.7}
.pw-warn{background:#fff5ec;border:1px solid #f3d3b6;border-radius:10px;padding:12px 16px;font-size:12.5px;color:#7a4b2a;line-height:1.7}
.pw-warn b{color:#9a4f1c}
.pw-aihead{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:16px}
.pw-tag{font-size:11.5px;font-weight:700;padding:4px 10px;border-radius:99px;background:#eaf2ff;color:#2c62b8}.pw-tag.local{background:#eef0f2;color:#4b5966}
.pw-aisum{font-size:14px;font-weight:600;color:#1f2d3a;margin:10px 0}
.pw-item{border:1px solid #e6eaee;border-radius:10px;padding:12px 16px;margin:8px 0;font-size:13px;line-height:1.7}
.pw-ih{display:flex;justify-content:space-between;gap:10px;align-items:center}
.pw-kwh{font-weight:700;color:#1f8a4c;margin:2px 0 4px}
.pw-pri{font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:#eef0f2;color:#4b5966;white-space:nowrap}.pw-pri.p-높음{background:#ffe9e2;color:#b5461f}
`;
  document.head.appendChild(s);
}
