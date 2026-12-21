// SAEMA-I PDF 도면 읽기: PDF의 선·채움·글자(벡터)를 CAD 원시 구조로 바꿔요.
// - CAD에서 내보낸 PDF는 레이어(선택적 콘텐츠, OCG)가 남아 있으면 그 이름을 레이어로 써요.
// - 레이어가 없으면 선 색깔별로 레이어를 나눠요.
// - "분전반", "MCC", "전동기"처럼 기호 이름으로 보이는 짧은 글자는 그 자리에 전기 기호로 세워요.
// - 좌표: PDF 1pt = 25.4/72 mm(종이) × 축척 → 실제 mm
import { classifyWords, CadError } from './cad-parse.js?v=4';

const MAX_PTS = 1200000;

const hex6 = rgb => ((rgb[0] & 255) << 16) | ((rgb[1] & 255) << 8) | (rgb[2] & 255);
function rgbOf(args) {
  if (!args || !args.length) return null;
  if (typeof args[0] === 'string') { const m = /^#?([0-9a-f]{6})$/i.exec(args[0]); return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : null; }
  if (args.length >= 3) return [+args[0] | 0, +args[1] | 0, +args[2] | 0];
  return null;
}
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const isWhite = c => c != null && ((c >> 16) & 255) > 245 && ((c >> 8) & 255) > 245 && (c & 255) > 245;
const colName = c => '#' + c.toString(16).padStart(6, '0').toUpperCase();

export async function parsePdf(pdf, { page = 1, scale = 100 } = {}) {
  const lib = window.pdfjsLib;
  if (!lib || !lib.OPS) throw new CadError('PDF 읽기 도구를 불러오지 못했어요. 새로고침해 주세요.');
  const OPS = lib.OPS;
  const pg = await pdf.getPage(Math.min(Math.max(1, page | 0), pdf.numPages));
  const k = 25.4 / 72 * (scale > 0 ? scale : 1);
  const [ops, tc, occ] = await Promise.all([
    pg.getOperatorList(),
    pg.getTextContent().catch(() => ({ items: [] })),
    pdf.getOptionalContentConfig().catch(() => null),
  ]);

  const raw = { units: 4, layers: {}, blocks: {}, ents: [], pdf: { page: pg.pageNumber, pages: pdf.numPages, scale } };
  const layerOf = (name, tc0) => { if (!raw.layers[name]) raw.layers[name] = { color: 7, tc: tc0, off: false }; return name; };

  let ctm = [1, 0, 0, 1, 0, 0];
  let gs = { stroke: 0, fill: 0 };
  const stack = [];
  const oc = []; // 선택적 콘텐츠(레이어) 이름 스택
  let subs = []; // 현재 경로: [[x,y],...] 배열들
  let nPts = 0, truncated = false, nPath = 0;
  const ocName = () => { for (let i = oc.length - 1; i >= 0; i--) if (oc[i]) return oc[i]; return null; };
  const ap = (x, y) => [(ctm[0] * x + ctm[2] * y + ctm[4]) * k, (ctm[1] * x + ctm[3] * y + ctm[5]) * k];

  function buildPath(pathOps, coords) {
    let j = 0, cur = null, sub = null, start = null;
    const push = p => { if (!sub) { sub = [cur || p]; subs.push(sub); } sub.push(p); cur = p; };
    const bez = (p0, p1, p2, p3) => { for (let s = 1; s <= 8; s++) { const t = s / 8, u = 1 - t; push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]); } };
    for (const op of pathOps) {
      switch (op) {
        case OPS.moveTo: cur = ap(coords[j], coords[j + 1]); j += 2; sub = null; start = cur; break;
        case OPS.lineTo: push(ap(coords[j], coords[j + 1])); j += 2; break;
        case OPS.curveTo: { const p0 = cur || ap(coords[j], coords[j + 1]); bez(p0, ap(coords[j], coords[j + 1]), ap(coords[j + 2], coords[j + 3]), ap(coords[j + 4], coords[j + 5])); j += 6; break; }
        case OPS.curveTo2: { const p0 = cur || ap(coords[j], coords[j + 1]); bez(p0, p0, ap(coords[j], coords[j + 1]), ap(coords[j + 2], coords[j + 3])); j += 4; break; }
        case OPS.curveTo3: { const p0 = cur || ap(coords[j], coords[j + 1]), p3 = ap(coords[j + 2], coords[j + 3]); bez(p0, ap(coords[j], coords[j + 1]), p3, p3); j += 4; break; }
        case OPS.closePath: if (sub && start) { push(start); } sub = null; cur = start; break;
        case OPS.rectangle: {
          const x = coords[j], y = coords[j + 1], w = coords[j + 2], h = coords[j + 3]; j += 4;
          const r = [ap(x, y), ap(x + w, y), ap(x + w, y + h), ap(x, y + h)]; r.push(r[0]); subs.push(r); sub = null; cur = start = r[0];
          break;
        }
        default: break;
      }
    }
  }
  function paint(doStroke, doFill) {
    if (truncated) { subs = []; return; }
    const lay = ocName();
    if (doStroke && !isWhite(gs.stroke)) {
      const L = layerOf(lay || ('선 색 ' + colName(gs.stroke)), lay ? undefined : gs.stroke);
      for (const s of subs) {
        if (s.length < 2) continue;
        raw.ents.push({ t: s.length === 2 ? 'line' : 'poly', closed: false, layer: L, color: undefined, tc: gs.stroke, pts: s });
        nPts += s.length; nPath++;
      }
    }
    if (doFill && !isWhite(gs.fill)) {
      const L = layerOf(lay || ('채움 색 ' + colName(gs.fill)), lay ? undefined : gs.fill);
      const loops = subs.filter(s => s.length >= 3);
      if (loops.length) { raw.ents.push({ t: 'hatch', layer: L, color: undefined, tc: gs.fill, solid: true, loops }); nPts += loops.reduce((a, s) => a + s.length, 0); }
    }
    if (nPts > MAX_PTS) truncated = true;
    subs = [];
  }

  const fn = ops.fnArray, args = ops.argsArray;
  for (let i = 0; i < fn.length; i++) {
    const f = fn[i], a = args[i];
    switch (f) {
      case OPS.save: stack.push({ ctm, gs: { ...gs } }); break;
      case OPS.restore: { const s = stack.pop(); if (s) { ctm = s.ctm; gs = s.gs; } break; }
      case OPS.transform: ctm = mul(ctm, a); break;
      case OPS.paintFormXObjectBegin: stack.push({ ctm, gs: { ...gs } }); if (a && a[0] && a[0].length === 6) ctm = mul(ctm, a[0]); break;
      case OPS.paintFormXObjectEnd: { const s = stack.pop(); if (s) { ctm = s.ctm; gs = s.gs; } break; }
      case OPS.setStrokeRGBColor: { const c = rgbOf(a); if (c) gs.stroke = hex6(c); break; }
      case OPS.setFillRGBColor: { const c = rgbOf(a); if (c) gs.fill = hex6(c); break; }
      case OPS.constructPath: buildPath(a[0], a[1]); break;
      case OPS.stroke: case OPS.closeStroke: paint(true, false); break;
      case OPS.fill: case OPS.eoFill: paint(false, true); break;
      case OPS.fillStroke: case OPS.eoFillStroke: case OPS.closeFillStroke: case OPS.closeEOFillStroke: paint(true, true); break;
      case OPS.endPath: subs = []; break;
      case OPS.beginMarkedContentProps: {
        let name = null;
        const tag = a && a[0], props = a && a[1];
        if (tag === 'OC' && props && occ) {
          const ids = props.type === 'OCG' ? [props.id] : (props.ids || []);
          for (const id of ids) { const g = id && occ.getGroup && occ.getGroup(id); if (g && g.name) { name = String(g.name).slice(0, 80); if (!raw.layers[name]) raw.layers[name] = { color: 7, off: g.visible === false }; break; } }
        }
        oc.push(name); break;
      }
      case OPS.beginMarkedContent: oc.push(null); break;
      case OPS.endMarkedContent: oc.pop(); break;
      default: break;
    }
  }

  // 글자: 기호 이름으로 보이는 짧은 글자는 그 자리에 기호(블록)로, 나머지는 글자 레이어로
  const TEXT_L = layerOf('PDF 글자 (문자)', 0x26323d);
  const SYM_L = layerOf('전기 기호 (PDF)', 0x12937c);
  // 길이·전압·전력·전선 규격 같은 수치 표기는 기호가 아님 ("25m"의 m이 모터 M으로 잡히는 문제)
  const MEASURE = /^[\d.,]+\s*(?:m|mm|cm|km|A|V|kV|kW|kVA|MVA|HP|Hz|AF|AT|%)$|㎟|mm\s*[²2]|\bSQ\b|\d\s*C\s*[×xX*]|\d+\s*AF\s*\/|\d+\s*φ/i;
  let nSym = 0, nText = 0;
  for (const it of tc.items || []) {
    const str = (it.str || '').replace(/\s+/g, ' ').trim();
    if (!str || !it.transform) continue;
    const t = it.transform;
    const p = [t[4] * k, t[5] * k], h = Math.max(Math.hypot(t[2], t[3]), 0.1) * k, rot = Math.atan2(t[1], t[0]);
    const te = { t: 'text', layer: TEXT_L, color: undefined, tc: 0x26323d, p, h, rot, str, ha: 0, va: 0, wf: 1 };
    const cls = str.length <= 12 && !/^[\d.,\s\-~()]+$/.test(str) && !MEASURE.test(str) ? classifyWords([str]) : null;
    if (cls && nSym < 3000) {
      const name = 'PDF_SYM_' + (++nSym);
      raw.blocks[name] = { base: [0, 0], ents: [{ ...te, layer: '0', p: [0, 0], rot: 0 }] };
      raw.ents.push({ t: 'insert', layer: SYM_L, color: undefined, tc: 0x12937c, ocs: 1, name, p, sx: 1, sy: 1, rot, cols: 1, rows: 1, cs: 0, rs: 0, attrs: [] });
    } else { raw.ents.push(te); nText++; }
  }
  if (!nPath && !nText && !nSym) throw new CadError('이 PDF에서 선이나 글자를 찾지 못했어요. 스캔한 그림 PDF는 2D·3D로 볼 수 없어요. CAD에서 PDF로 바로 내보낸 파일이나 DWG·DXF를 올려 주세요.');
  if (!nPath) throw new CadError('이 PDF는 선이 없는 그림(스캔) 도면이라 2D·3D로 볼 수 없어요. 텍스트 분석과 QR 페이지 이미지는 그대로 쓸 수 있어요.');
  raw.pdfInfo = { page: pg.pageNumber, pages: pdf.numPages, scale, paths: nPath, texts: nText, syms: nSym, ocg: Object.keys(raw.layers).some(n => !/^(선 색|채움 색|PDF 글자|전기 기호 \(PDF\))/.test(n)), truncated };
  return raw;
}
