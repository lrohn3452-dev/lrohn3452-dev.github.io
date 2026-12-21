// VoltMate CAD 읽기 v2: DXF(자체 파서) · DWG(libredwg 변환) → 공통 원시 구조 → 화면용 모델
// 원시 개체 t: line poly arc ellipse spline insert text fill hatch  (각도 라디안, ocs=-1이면 x 반전)
// 색: color = ACI(0 블록따름, 256 레이어따름, 1~255), tc = 트루컬러 RGB 정수(있으면 우선)

const TAU = Math.PI * 2;
export class CadError extends Error {}

/* ---------- 문자 정리 ---------- */
const unesc = s => String(s ?? '').replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const pct = s => s.replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[uUoOkK]/g, '').replace(/%%%/g, '%');
// MTEXT 서식 코드 제거
export function cleanMText(s) {
  let t = unesc(s);
  t = t.replace(/\\[Pp]/g, '\n').replace(/\\~/g, ' ')
    .replace(/\\S([^;]*?)[\^#/]([^;]*?);/g, '$1/$2')
    .replace(/\\[ACcFfHhQqTtWwp][^;\\]*;/g, '')
    .replace(/\\[LlOoKkNX]/g, '')
    .replace(/\\\\/g, '\u0001').replace(/\\([{}])/g, '\u0002$1')
    .replace(/[{}]/g, '')
    .replace(/\u0001/g, '\\').replace(/\u0002/g, '');
  return pct(t).trim();
}
const cleanText = s => pct(unesc(s)).trim();

/* ---------- DXF ---------- */
function decodeDxf(bytes) {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 200000)));
  if (head.startsWith('AutoCAD Binary DXF')) throw new CadError('이진(binary) DXF는 아직 지원하지 않아요. CAD에서 ASCII DXF로 저장해서 올려 주세요.');
  const ver = (/\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*(AC\d{4})/.exec(head) || [])[1] || '';
  const cp = ((/\$DWGCODEPAGE\s*\r?\n\s*3\s*\r?\n\s*(\S+)/.exec(head) || [])[1] || '').toUpperCase();
  if (ver >= 'AC1021') return new TextDecoder('utf-8').decode(bytes); // 2007 이후는 UTF-8
  const map = { ANSI_949: 'euc-kr', ANSI_932: 'shift_jis', ANSI_936: 'gbk', ANSI_950: 'big5', ANSI_1252: 'windows-1252', ANSI_1251: 'windows-1251', ANSI_1250: 'windows-1250' };
  if (map[cp]) return new TextDecoder(map[cp]).decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('euc-kr').decode(bytes); }
}

export function parseDxf(bytes) {
  const lines = decodeDxf(bytes).split(/\r?\n/);
  const P = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const c = parseInt(lines[i], 10);
    if (Number.isNaN(c)) { i -= 1; continue; }
    P.push([c, lines[i + 1]]);
  }
  if (!P.some(p => p[0] === 0 && p[1].trim() === 'SECTION')) throw new CadError('DXF 형식이 아니거나 손상된 파일이에요.');
  const raw = { units: 0, layers: {}, blocks: {}, ents: [] };
  const N = P.length; let i = 0;
  const at = (k, v) => i < N && P[i][0] === k && P[i][1].trim() === v;
  const readEnt = () => { const type = P[i][1].trim(); const g = []; i++; while (i < N && P[i][0] !== 0) { g.push(P[i]); i++; } return { type, g }; };

  while (i < N) {
    if (!at(0, 'SECTION')) { i++; continue; }
    const name = (P[i + 1] || [])[1]?.trim(); i += 2;
    const endSec = () => at(0, 'ENDSEC') || at(0, 'EOF');
    if (name === 'HEADER') {
      while (i < N && !endSec()) { if (P[i][0] === 9 && P[i][1].trim() === '$INSUNITS' && P[i + 1]) raw.units = parseInt(P[i + 1][1], 10) || 0; i++; }
    } else if (name === 'TABLES') {
      while (i < N && !endSec()) {
        if (at(0, 'LAYER')) {
          const e = readEnt(); const nm = gs(e.g, 2); if (nm == null) continue;
          const col = gi(e.g, 62) || 7, fl = gi(e.g, 70), tc = gs(e.g, 420);
          raw.layers[unesc(nm)] = { color: Math.abs(col) || 7, tc: tc != null ? parseInt(tc, 10) : undefined, off: col < 0 || (fl & 1) === 1 };
        } else i++;
      }
    } else if (name === 'BLOCKS') {
      let cur = null;
      while (i < N && !endSec()) {
        if (P[i][0] !== 0) { i++; continue; }
        const t = P[i][1].trim();
        if (t === 'BLOCK') { const e = readEnt(); cur = { base: [gn(e.g, 10), gn(e.g, 20)], ents: [] }; raw.blocks[unesc(gs(e.g, 2) || gs(e.g, 3) || '')] = cur; }
        else if (t === 'ENDBLK') { readEnt(); cur = null; }
        else readEntity(cur ? cur.ents : []);
      }
    } else if (name === 'ENTITIES') {
      while (i < N && !endSec()) { if (P[i][0] !== 0) { i++; continue; } readEntity(raw.ents); }
    } else {
      while (i < N && !endSec()) i++;
    }
    i++;
  }
  return raw;

  function readEntity(out) {
    const e = readEnt(), g = e.g, type = e.type;
    const paper = gi(g, 67) === 1;
    let attrs = null;
    if (type === 'POLYLINE') { // VERTEX … SEQEND
      const vs = [];
      while (i < N && at(0, 'VERTEX')) { const v = readEnt(); if (gi(v.g, 70) & 16) continue; vs.push([gn(v.g, 10), gn(v.g, 20), gn(v.g, 42)]); }
      if (at(0, 'SEQEND')) readEnt();
      const fl = gi(g, 70);
      if (paper || fl & 64 || fl & 16) return;
      out.push({ t: 'poly', ...base(g), ocs: fl & 8 ? 1 : ocsOf(g), closed: (fl & 1) === 1, pts: vs });
      return;
    }
    if (type === 'INSERT' && gi(g, 66) === 1) {
      attrs = [];
      while (i < N && at(0, 'ATTRIB')) { const a = readEnt(); attrs.push(textOf(a.g, 'ATTRIB')); }
      if (at(0, 'SEQEND')) readEnt();
    }
    if (paper) return;
    const b = base(g), ocs = ocsOf(g);
    switch (type) {
      case 'LINE': out.push({ t: 'line', ...b, pts: [[gn(g, 10), gn(g, 20)], [gn(g, 11), gn(g, 21)]] }); break;
      case 'LWPOLYLINE': {
        const pts = []; let last = null;
        for (const [k, s] of g) {
          if (k === 10) { last = [parseFloat(s), 0, 0]; pts.push(last); }
          else if (k === 20 && last) last[1] = parseFloat(s);
          else if (k === 42 && last) last[2] = parseFloat(s) || 0;
        }
        out.push({ t: 'poly', ...b, ocs, closed: (gi(g, 70) & 1) === 1, pts }); break;
      }
      case 'ARC': out.push({ t: 'arc', ...b, ocs, c: [gn(g, 10), gn(g, 20)], r: gn(g, 40), a0: rad(gn(g, 50)), a1: rad(gn(g, 51)) }); break;
      case 'CIRCLE': out.push({ t: 'arc', ...b, ocs, circle: true, c: [gn(g, 10), gn(g, 20)], r: gn(g, 40), a0: 0, a1: TAU }); break;
      case 'ELLIPSE': out.push({ t: 'ellipse', ...b, ocs, c: [gn(g, 10), gn(g, 20)], major: [gn(g, 11), gn(g, 21)], ratio: gn(g, 40, 1), a0: gn(g, 41, 0), a1: gn(g, 42, TAU) }); break;
      case 'SPLINE': {
        const ctrl = [], fit = [], knots = [], w = []; let lc = null, lf = null;
        for (const [k, s] of g) {
          if (k === 10) { lc = [parseFloat(s), 0]; ctrl.push(lc); } else if (k === 20 && lc) lc[1] = parseFloat(s);
          else if (k === 11) { lf = [parseFloat(s), 0]; fit.push(lf); } else if (k === 21 && lf) lf[1] = parseFloat(s);
          else if (k === 40) knots.push(parseFloat(s)); else if (k === 41) w.push(parseFloat(s));
        }
        out.push({ t: 'spline', ...b, pts: splinePts(ctrl, fit, knots, gi(g, 71) || 3, w) }); break;
      }
      case 'INSERT': out.push({ t: 'insert', ...b, ocs, name: unesc(gs(g, 2) || ''), p: [gn(g, 10), gn(g, 20)], sx: gn(g, 41, 1), sy: gn(g, 42, 1), rot: rad(gn(g, 50)), cols: gi(g, 70) || 1, rows: gi(g, 71) || 1, cs: gn(g, 44), rs: gn(g, 45), attrs: attrs || [] }); break;
      case 'DIMENSION': { const bn = gs(g, 2); if (bn) out.push({ t: 'insert', ...b, ocs: 1, dim: true, name: unesc(bn), p: [0, 0], sx: 1, sy: 1, rot: 0, cols: 1, rows: 1, cs: 0, rs: 0, attrs: [], zeroBase: true }); break; }
      case 'TEXT': { const tx = textOf(g, 'TEXT'); if (tx.str) out.push({ t: 'text', ...b, ocs, ...tx }); break; }
      case 'MTEXT': {
        let s = ''; for (const [k, v] of g) if (k === 3) s += v; s += gs(g, 1) ?? '';
        let rot = rad(gn(g, 50)); const dx = gs(g, 11); if (dx != null) rot = Math.atan2(gn(g, 21), gn(g, 11));
        const str = cleanMText(s); if (str) out.push({ t: 'text', ...b, ocs, mtext: true, p: [gn(g, 10), gn(g, 20)], h: gn(g, 40, 1), rot, str, attach: gi(g, 71) || 1, wf: 1 });
        break;
      }
      case 'SOLID': case 'TRACE': {
        const c = [[gn(g, 10), gn(g, 20)], [gn(g, 11), gn(g, 21)], [gn(g, 12), gn(g, 22)], [gn(g, 13, gn(g, 12)), gn(g, 23, gn(g, 22))]];
        out.push({ t: 'fill', ...b, ocs, pts: [c[0], c[1], c[3], c[2]] }); break;
      }
      case 'HATCH': { const h = hatchOf(g); if (h && h.loops.length) out.push({ t: 'hatch', ...b, ocs, ...h }); break; }
      default: break;
    }
  }
}
const rad = d => d * Math.PI / 180;
function gs(g, k) { for (const p of g) if (p[0] === k) return p[1].trim(); return null; }
function gn(g, k, d = 0) { const s = gs(g, k); const n = s == null ? NaN : parseFloat(s); return Number.isFinite(n) ? n : d; }
function gi(g, k) { const s = gs(g, k); return s == null ? 0 : (parseInt(s, 10) || 0); }
function base(g) { const c = gs(g, 62), tc = gs(g, 420); return { layer: unesc(gs(g, 8) ?? '0'), color: c == null ? 256 : (parseInt(c, 10) || 0), tc: tc != null ? parseInt(tc, 10) : undefined }; }
function ocsOf(g) { return gn(g, 230, 1) < 0 ? -1 : 1; }
// TEXT·ATTRIB 공통
function textOf(g, kind) {
  const ha = gi(g, 72), va = kind === 'ATTRIB' ? gi(g, 74) : gi(g, 73);
  const useAlign = (ha === 1 || ha === 2 || ha === 4 || (va && !ha)) && gs(g, 11) != null;
  return {
    layer: unesc(gs(g, 8) ?? '0'), color: gs(g, 62) == null ? 256 : gi(g, 62), tag: gs(g, 2) || '', invisible: kind === 'ATTRIB' && (gi(g, 70) & 1) === 1,
    p: useAlign ? [gn(g, 11), gn(g, 21)] : [gn(g, 10), gn(g, 20)], h: gn(g, 40, 1), rot: rad(gn(g, 50)), wf: gn(g, 41, 1) || 1,
    str: cleanText(gs(g, 1) ?? ''), ha, va,
  };
}
// HATCH 경계 읽기 (선·호·타원·스플라인 모서리, 폴리라인 경계)
function hatchOf(g) {
  let i = g.findIndex(p => p[0] === 91); if (i < 0) return null;
  const solid = gi(g.slice(0, i), 70) === 1;
  const nPaths = parseInt(g[i][1], 10) || 0; i++;
  const num = () => parseFloat(g[i++][1]);
  const take = k => (i < g.length && g[i][0] === k ? num() : null);
  const loops = [];
  for (let p = 0; p < nPaths && i < g.length; p++) {
    while (i < g.length && g[i][0] !== 92) i++; if (i >= g.length) break;
    const flag = parseInt(g[i][1], 10); i++;
    if (flag & 2) {
      let hasB = 0;
      while (i < g.length && g[i][0] !== 93) { if (g[i][0] === 72) hasB = +g[i][1]; i++; }
      const nv = parseInt(g[i][1], 10); i++;
      const vs = [];
      for (let v = 0; v < nv && i < g.length; v++) { const x = take(10) ?? 0, y = take(20) ?? 0; const b = hasB ? (take(42) ?? 0) : 0; vs.push([x, y, b]); }
      loops.push(bulgePts(vs, true));
    } else {
      while (i < g.length && g[i][0] !== 93) i++;
      const ne = parseInt(g[i][1], 10); i++;
      const pts = [];
      for (let e = 0; e < ne && i < g.length; e++) {
        const et = take(72);
        if (et === 1) { const a = [take(10), take(20)], b = [take(11), take(21)]; pts.push(a, b); }
        else if (et === 2) { const c = [take(10), take(20)], r = take(40), s = take(50), en = take(51), ccw = take(73); pts.push(...edgeArc(c, r, rad(s), rad(en), ccw !== 0)); }
        else if (et === 3) { const c = [take(10), take(20)], m = [take(11), take(21)], ratio = take(40), s = take(50), en = take(51), ccw = take(73); pts.push(...edgeEll(c, m, ratio, rad(s), rad(en), ccw !== 0)); }
        else if (et === 4) {
          const deg = take(94); const rat = take(73); take(74); const nk = take(95) | 0, nc = take(96) | 0;
          const knots = [], ctrl = [], w = [];
          for (let k = 0; k < nk; k++) knots.push(take(40));
          for (let k = 0; k < nc; k++) { ctrl.push([take(10), take(20)]); if (rat) w.push(take(42) ?? 1); }
          const nf = take(97) | 0; const fit = []; for (let k = 0; k < nf; k++) fit.push([take(11), take(21)]);
          if (i < g.length && g[i][0] === 12) { take(12); take(22); take(13); take(23); }
          pts.push(...splinePts(ctrl, fit, knots, deg || 3, w));
        } else break;
      }
      if (pts.length > 1) loops.push(pts);
    }
    if (i < g.length && g[i][0] === 97) { const n = parseInt(g[i][1], 10) || 0; i++; for (let k = 0; k < n && i < g.length && g[i][0] === 330; k++) i++; }
  }
  return { loops, solid };
}
function edgeArc(c, r, a0, a1, ccw) {
  if (!ccw) { const t = a0; a0 = -a1; a1 = -t; }
  const p = arcPts(c, r, a0, a1); return ccw ? p : p.reverse();
}
function edgeEll(c, m, ratio, a0, a1, ccw) {
  if (!ccw) { const t = a0; a0 = -a1; a1 = -t; }
  const p = ellPts({ c, major: m, ratio, a0, a1 }); return ccw ? p : p.reverse();
}

/* ---------- 스플라인 근사 (de Boor) ---------- */
function splinePts(ctrl, fit, knots, deg, w) {
  if (fit.length >= 2 && ctrl.length < 2) return fit;
  const n = ctrl.length;
  if (n < 2) return fit;
  if (knots.length !== n + deg + 1 || deg < 1) return ctrl;
  const out = []; const t0 = knots[deg], t1 = knots[n]; const steps = Math.min(200, Math.max(12, n * 6));
  for (let s = 0; s <= steps; s++) {
    const t = t0 + (t1 - t0) * s / steps;
    let k = deg; while (k < n - 1 && t >= knots[k + 1]) k++;
    const d = []; for (let j = 0; j <= deg; j++) { const p = ctrl[k - deg + j]; const ww = w[k - deg + j] || 1; d.push([p[0] * ww, p[1] * ww, ww]); }
    for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) {
      const a = (t - knots[k - deg + j]) / ((knots[k + 1 + j - r] - knots[k - deg + j]) || 1);
      d[j] = [(1 - a) * d[j - 1][0] + a * d[j][0], (1 - a) * d[j - 1][1] + a * d[j][1], (1 - a) * d[j - 1][2] + a * d[j][2]];
    }
    out.push([d[deg][0] / d[deg][2], d[deg][1] / d[deg][2]]);
  }
  return out;
}

/* ---------- DWG (libredwg DwgDatabase → 원시 구조) ---------- */
export function fromDwgDatabase(db) {
  const raw = { units: (db.header && db.header.INSUNITS) || 0, layers: {}, blocks: {}, ents: [] };
  for (const l of (db.tables?.LAYER?.entries || [])) {
    const ci = l.colorIndex ?? 7;
    raw.layers[l.name] = { color: Math.abs(ci) || 7, tc: trueColor(l.color, ci), off: !!(l.off || l.frozen) || ci < 0 };
  }
  let model = null;
  for (const b of (db.tables?.BLOCK_RECORD?.entries || [])) {
    const ents = (b.entities || []).map(conv).filter(Boolean);
    if (/^\*model_space$/i.test(b.name)) model = ents;
    else if (!/^\*paper_space/i.test(b.name)) raw.blocks[b.name] = { base: [b.basePoint?.x || 0, b.basePoint?.y || 0], ents };
  }
  raw.ents = model && model.length ? model : (db.entities || []).filter(e => !e.isInPaperSpace).map(conv).filter(Boolean);
  return raw;
}
// libredwg의 color는 트루컬러일 때만 의미 있게 씀 (ACI와 다를 때)
function trueColor(c, ci) { return (typeof c === 'number' && c > 0 && c <= 0xffffff && (ci == null || ci === 256 || ci === 0 || ci > 255)) ? c : undefined; }
function conv(e) {
  const ci = e.colorIndex ?? 256;
  const b = { layer: e.layer ?? '0', color: ci, tc: trueColor(e.color, ci) };
  if (e.isVisible === false) return null;
  const ocs = e.extrusionDirection && e.extrusionDirection.z < 0 ? -1 : 1;
  const P = p => [p?.x || 0, p?.y || 0];
  switch (e.type) {
    case 'LINE': return { t: 'line', ...b, pts: [P(e.startPoint), P(e.endPoint)] };
    case 'LWPOLYLINE': return { t: 'poly', ...b, ocs, closed: !!((e.flag & 1) || (e.flag & 512)), pts: (e.vertices || []).map(v => [v.x, v.y, v.bulge || 0]) };
    case 'POLYLINE2D': case 'POLYLINE3D':
      if (e.flag & 64 || e.flag & 16) return null;
      return { t: 'poly', ...b, ocs: e.type === 'POLYLINE3D' ? 1 : ocs, closed: (e.flag & 1) === 1, pts: (e.vertices || []).filter(v => !(v.flag & 16)).map(v => [v.x, v.y, v.bulge || 0]) };
    case 'ARC': return { t: 'arc', ...b, ocs, c: P(e.center), r: e.radius, a0: e.startAngle, a1: e.endAngle };
    case 'CIRCLE': return { t: 'arc', ...b, ocs, circle: true, c: P(e.center), r: e.radius, a0: 0, a1: TAU };
    case 'ELLIPSE': return { t: 'ellipse', ...b, ocs, c: P(e.center), major: P(e.majorAxisEndPoint), ratio: e.axisRatio || 1, a0: e.startAngle || 0, a1: e.endAngle || TAU };
    case 'SPLINE': return { t: 'spline', ...b, pts: splinePts((e.controlPoints || []).map(P), (e.fitPoints || []).map(P), e.knots || [], e.degree || 3, e.weights || []) };
    case 'INSERT': return {
      t: 'insert', ...b, ocs, name: e.name, p: P(e.insertionPoint), sx: e.xScale || 1, sy: e.yScale || 1, rot: e.rotation || 0, cols: e.columnCount || 1, rows: e.rowCount || 1, cs: e.columnSpacing || 0, rs: e.rowSpacing || 0,
      attrs: (e.attribs || []).map(a => dwgText(a.text || {}, { layer: a.layer ?? b.layer, color: a.colorIndex ?? 256, tag: a.tag || a.attrTag || '', invisible: !!(a.flags & 1) })).filter(Boolean),
    };
    case 'DIMENSION': return e.name ? { t: 'insert', ...b, ocs: 1, dim: true, name: e.name, p: [0, 0], sx: 1, sy: 1, rot: 0, cols: 1, rows: 1, cs: 0, rs: 0, attrs: [], zeroBase: true } : null;
    case 'TEXT': { const t = dwgText(e, b); return t && t.str ? { t: 'text', ...t, ocs } : null; }
    case 'MTEXT': {
      const str = cleanMText(e.text || ''); if (!str) return null;
      const rot = e.direction && (e.direction.x || e.direction.y) ? Math.atan2(e.direction.y, e.direction.x) : (e.rotation || 0);
      return { t: 'text', ...b, ocs, mtext: true, p: P(e.insertionPoint), h: e.textHeight || 1, rot, str, attach: e.attachmentPoint || 1, wf: 1 };
    }
    case 'SOLID': case 'TRACE': { const c4 = e.corner4 || e.corner3; return { t: 'fill', ...b, ocs, pts: [P(e.corner1), P(e.corner2), P(c4), P(e.corner3)] }; }
    case 'HATCH': {
      const loops = [];
      for (const bp of (e.boundaryPaths || [])) {
        if (bp.vertices) loops.push(bulgePts(bp.vertices.map(v => [v.x, v.y, bp.hasBulge ? (v.bulge || 0) : 0]), true));
        else if (bp.edges) {
          const pts = [];
          for (const ed of bp.edges) {
            if (ed.type === 1) pts.push(P(ed.start), P(ed.end));
            else if (ed.type === 2) pts.push(...edgeArc(P(ed.center), ed.radius, ed.startAngle, ed.endAngle, ed.isCCW !== false));
            else if (ed.type === 3) pts.push(...edgeEll(P(ed.center), P(ed.end), ed.lengthOfMinorAxis, ed.startAngle, ed.endAngle, ed.isCCW !== false));
            else if (ed.type === 4) pts.push(...splinePts((ed.controlPoints || []).map(P), (ed.fitDatum || []).map(P), ed.knots || [], ed.degree || 3, (ed.controlPoints || []).map(c => c.weight || 1)));
          }
          if (pts.length > 1) loops.push(pts);
        }
      }
      return loops.length ? { t: 'hatch', ...b, ocs, loops, solid: e.solidFill === 1 } : null;
    }
    default: return null;
  }
}
function dwgText(t, b) {
  const str = cleanText(t.text || ''); if (!str) return null;
  const ha = t.halign || 0, va = t.valign || 0;
  const p = (ha === 1 || ha === 2 || ha === 4 || (va && !ha)) && t.endPoint && (t.endPoint.x || t.endPoint.y) ? [t.endPoint.x, t.endPoint.y] : [t.startPoint?.x || 0, t.startPoint?.y || 0];
  return { ...b, p, h: t.textHeight || 1, rot: t.rotation || 0, wf: t.xScale || 1, str, ha, va };
}

/* ---------- 기호(블록) 분류 ---------- */
export const SYM_ORDER = ['fire', 'inst', 'ctrl', 'panel', 'ground', 'motor', 'comm', 'switch', 'outlet', 'light'];
const SYM_RULES = {
  fire: { long: ['SMOKE', 'HEAT', 'DETECT', 'SPRINK', 'ALARM', 'FIRE'], short: ['DET', 'SD', 'HD', 'FD'], ko: ['감지기', '소방', '발신기', '경종', '표시등', '수신기'] },
  inst: { long: ['TRANSMIT', 'GAUGE', 'ANALYZ', 'FLOWMETER', 'SENSOR'], short: ['TT', 'PT', 'FT', 'PIT', 'TIT', 'FIT', 'LIT', 'AT', 'TE', 'PS', 'TS', 'FS', 'LS'], ko: ['계장', '계측', '센서', '전송기', '유량계', '압력계', '온도계', '레벨계'] },
  ctrl: { long: ['CONTROL', 'PLC', 'STARTER', 'INVERTER'], short: ['MCC', 'LCP', 'CP', 'LOP', 'RIO', 'VFD', 'INV', 'CB'], ko: ['제어반', '조작반', '현장조작', '기동반', '인버터', '시퀀스'] },
  panel: { long: ['PANEL', 'SWITCHBOARD', 'SWITCHGEAR', 'TRANSFORMER'], short: ['PNL', 'DB', 'LP', 'PP', 'EPS', 'SWGR', 'HV', 'LV', 'TR', 'MTR-PNL'], ko: ['분전반', '배전반', '분전함', '수배전반', '변압기', '고압반', '저압반'] },
  ground: { long: ['GROUND', 'EARTH'], short: ['GND', 'GD', 'E'], ko: ['접지'] },
  motor: { long: ['MOTOR', 'PUMP', 'FAN', 'BLOWER', 'COMPRESS', 'CONVEY', 'AGITAT', 'HOIST', 'CRANE'], short: ['M', 'IM', 'MOT', 'MTR', 'P', 'CV'], ko: ['전동기', '모터', '펌프', '송풍기', '블로워', '압축기', '컨베이어', '교반기', '호이스트', '크레인'] },
  comm: { long: ['PHONE', 'DATA', 'CCTV', 'INTERCOM', 'SPEAKER', 'TELE'], short: ['TEL', 'TV', 'LAN', 'CATV', 'SPK', 'TP'], ko: ['통신', '전화', '인터폰', '방송', '스피커', '약전', '안테나'] },
  switch: { long: ['SWITCH'], short: ['SW', 'S', '3W', 'DIM'], ko: ['스위치', '점멸기', '텀블러'] },
  outlet: { long: ['OUTLET', 'RECEP', 'SOCKET', 'CONCENT'], short: ['CONC', 'CON', 'REC', 'OT', 'OL'], ko: ['콘센트', '전열'] },
  light: { long: ['LAMP', 'LIGHT', 'DOWNLIGHT', 'FLUOR', 'LUMIN', 'PENDANT', 'BRACKET'], short: ['LT', 'FL', 'DL', 'LED', 'EL', 'LTG'], ko: ['등', '조명', '다운라이트', '형광등', '전구', '센서등', '유도등'] },
};
const tokensOf = s => String(s).toUpperCase().split(/[^A-Z가-힣]+/).filter(Boolean);
export function classifyWords(words) {
  for (const w0 of words) {
    if (!w0) continue;
    const w = String(w0).toUpperCase(), toks = tokensOf(w);
    for (const id of SYM_ORDER) {
      const r = SYM_RULES[id];
      if (r.ko.some(k => (k.length === 1 ? toks.includes(k) || toks.some(t => t.endsWith(k) && t.length <= 3) : w.includes(k)))) return id;
      if (r.long.some(k => w.includes(k))) return id;
      if (r.short.some(k => toks.includes(k))) return id;
    }
  }
  return null;
}

/* ---------- 레이어 분류 ---------- */
export const ELEC_CATS = new Set(['light', 'power', 'motor', 'tray', 'inst', 'ground', 'comm', 'fire', 'elec']);
export function guessLayer(name) {
  const n = String(name).toUpperCase(), toks = tokensOf(n);
  const has = re => re.test(n);
  if (has(/DIM|TEXT|TXT|ANNO|NOTE|TITLE|FRAME|DEFPOINTS|치수|문자|글자|도곽|표제|범례|해치|HATCH/)) return 'anno';
  if (has(/TRAY|LADDER|트레이|덕트|DUCT|RACK|피트|PIT/) && !has(/DOOR|WIND/)) return 'tray';
  if (has(/INST|계장|계측|I&C|SIGNAL|신호/)) return 'inst';
  if (has(/GROUND|EARTH|GND|접지/)) return 'ground';
  const elecWord = has(/전기|전등|조명|전열|콘센트|통신|약전|소방|동력|스위치|분전|감지|제어|MCC|전동기|모터/);
  const isE = /^E[-_ ]/.test(n) || /^ELEC/.test(n) || elecWord;
  if (isE) {
    if (has(/FIRE|ALARM|SMOKE|DETECT|소방|감지|발신/) || toks.includes('FA')) return 'fire';
    if (has(/TEL|COMM|DATA|LAN|CCTV|INTERCOM|통신|약전|방송|인터폰/) || toks.includes('TV')) return 'comm';
    if (has(/MOTOR|동력|PUMP|MCC|전동기|모터|CONTROL|제어|PLC/) || toks.includes('PW')) return 'motor';
    if (has(/LIGHT|LAMP|LTG|전등|조명|SWITCH|스위치|점멸/) || toks.includes('LT') || toks.includes('SW')) return 'light';
    if (has(/POWER|OUTLET|CONC|RECEP|전열|콘센트/) || toks.includes('POW') || toks.includes('P')) return 'power';
    return 'elec';
  }
  if (has(/WALL|A-WAL|COLU|벽|기둥|조적/)) return 'wall';
  if (has(/DOOR|WIND|OPEN|문|창호|창문|창/) || toks.includes('DR') || toks.includes('WD')) return 'opening';
  return 'arch';
}

/* ---------- 펼치기: 블록 전개 + 색 결정 + 선분화 ---------- */
// 결과
//  layers:[{name,color,tc,off}]  paths:[{L,col,ent,pts:Float64Array,sym,top,kind}]  fills:[{L,col,ent,pts,solid}]
//  texts:[{L,col,ent,x,y,h,rot,str,ha,va,wf,mtext,attach,sym}]  ents:[{L,kind,len,block,bb,top}]  syms:[{ent,L,x,y,rot,block,cls,words}]
export function flatten(raw, { maxPts = 1500000 } = {}) {
  const layers = [], LI = new Map();
  const li = nm => {
    let k = LI.get(nm);
    if (k == null) { const d = raw.layers[nm] || { color: 7, off: false }; k = layers.length; layers.push({ name: nm, color: d.color || 7, tc: d.tc, off: !!d.off }); LI.set(nm, k); }
    return k;
  };
  Object.keys(raw.layers).forEach(li);
  const paths = [], fills = [], texts = [], ents = [], syms = [];
  let nPts = 0, truncated = false;
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const ocsM = (m, ocs) => (ocs === -1 ? mul(m, [-1, 0, 0, 1, 0, 0]) : m);
  // 색: 트루컬러면 0x1000000|rgb, 아니면 ACI
  const colOf = (e, L, blockCol) => {
    if (e.tc != null && e.color !== 0 && e.color !== 256) return 0x1000000 | e.tc;
    if (e.tc != null && e.color === undefined) return 0x1000000 | e.tc;
    if (e.color === 0) return blockCol ?? 7;
    if (e.color === 256 || e.color == null) { const l = layers[L]; return l.tc != null ? (0x1000000 | l.tc) : l.color; }
    return Math.abs(e.color) || 7;
  };
  const bbAdd = (ent, x, y) => { const b = ents[ent].bb; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; };
  function addPath(ent, L, col, m, pts, kind, sym, top) {
    if (truncated || pts.length < 2) return 0;
    const a = new Float64Array(pts.length * 2); let len = 0, px = 0, py = 0, k = 0;
    for (let j = 0; j < pts.length; j++) {
      const q = ap(m, pts[j][0], pts[j][1]);
      if (!Number.isFinite(q[0]) || !Number.isFinite(q[1])) continue;
      if (k) len += Math.hypot(q[0] - px, q[1] - py);
      a[k * 2] = q[0]; a[k * 2 + 1] = q[1]; px = q[0]; py = q[1]; k++; bbAdd(ent, q[0], q[1]);
    }
    if (k < 2) return 0;
    paths.push({ L, col, ent, pts: k === pts.length ? a : a.slice(0, k * 2), sym, top, kind });
    nPts += k; if (nPts > maxPts) truncated = true;
    return len;
  }
  function addText(ent, L, col, m, t, sym) {
    const q = ap(m, t.p[0], t.p[1]);
    const sx = Math.hypot(m[0], m[1]), sy = Math.hypot(m[2], m[3]), det = m[0] * m[3] - m[1] * m[2];
    const dx = Math.cos(t.rot), dy = Math.sin(t.rot);
    let rot = Math.atan2(m[1] * dx + m[3] * dy, m[0] * dx + m[2] * dy);
    if (det < 0 && Math.cos(rot) < -0.01) rot += Math.PI; // 대칭 블록 글자도 읽히는 방향 유지
    texts.push({ L, col, ent, x: q[0], y: q[1], h: t.h * sy, rot, str: t.str, ha: t.ha || 0, va: t.va || 0, wf: (t.wf || 1) * (sx / (sy || 1)), mtext: !!t.mtext, attach: t.attach || 1, sym });
    bbAdd(ent, q[0], q[1]); bbAdd(ent, q[0] + t.h * sy * t.str.length * 0.8 * Math.cos(rot), q[1] + t.h * sy * Math.sin(rot) * t.str.length * 0.8);
  }
  const newEnt = (L, kind, extra = {}) => { ents.push({ L, kind, len: 0, bb: [Infinity, Infinity, -Infinity, -Infinity], ...extra }); return ents.length - 1; };
  // 블록 안 글자 모으기 (분류용, 짧은 것만)
  const btCache = new Map();
  const blockWords = (name, depth = 0) => {
    if (btCache.has(name)) return btCache.get(name);
    const b = raw.blocks[name]; const w = [];
    if (b && depth < 3) for (const e of b.ents) { if (e.t === 'text' && e.str.length <= 12) w.push(e.str); if (e.t === 'insert') w.push(e.name); }
    btCache.set(name, w); return w;
  };

  function walk(list, m, inh, depth, owner, sym, blockCol) {
    for (const e of list) {
      if (truncated) return;
      const lname = inh && e.layer === '0' ? inh : e.layer;
      const L = li(lname); const col = colOf(e, L, blockCol);
      const top = depth === 0;
      const ent = top ? newEnt(L, e.t === 'arc' && e.circle ? 'circle' : e.t) : owner;
      const mm = e.ocs === -1 ? ocsM(m, -1) : m;
      let len = 0;
      switch (e.t) {
        case 'line': len = addPath(ent, L, col, m, e.pts, 'line', sym, top); break;
        case 'poly': len = addPath(ent, L, col, mm, bulgePts(e.pts, e.closed), 'poly', sym, top); break;
        case 'spline': len = addPath(ent, L, col, m, e.pts, 'spline', sym, top); break;
        case 'arc': if (e.r > 0) len = addPath(ent, L, col, mm, arcPts(e.c, e.r, e.a0, e.a1), e.circle ? 'circle' : 'arc', sym, top); break;
        case 'ellipse': len = addPath(ent, L, col, mm, ellPts(e), 'ellipse', sym, top); break;
        case 'text': if (!e.invisible) addText(ent, L, col, mm, e, sym); if (top) ents[ent].str = e.str; break;
        case 'fill': { const a = e.pts.map(p => ap(mm, p[0], p[1])); fills.push({ L, col, ent, pts: a, solid: true }); a.forEach(q => bbAdd(ent, q[0], q[1])); break; }
        case 'hatch':
          for (const lp of e.loops) {
            addPath(ent, L, col, mm, lp.length > 2 ? lp.concat([lp[0]]) : lp, 'hatch', sym, false);
            if (e.solid) fills.push({ L, col, ent, pts: lp.map(p => ap(mm, p[0], p[1])), solid: true });
          }
          break;
        case 'insert': {
          const b = raw.blocks[e.name];
          const mo = mm; const cos = Math.cos(e.rot), sin = Math.sin(e.rot);
          const words = e.dim ? [] : [e.name, ...(e.attrs || []).map(a => a.str), ...blockWords(e.name)];
          const cls = e.dim ? null : classifyWords(words);
          for (let r = 0; r < Math.min(e.rows, 50); r++) for (let c = 0; c < Math.min(e.cols, 50); c++) {
            const ox = e.p[0] + c * e.cs * cos - r * e.rs * sin, oy = e.p[1] + c * e.cs * sin + r * e.rs * cos;
            const wp = ap(mo, ox, oy);
            let ent2 = ent, sym2 = sym;
            if (!e.dim && sym < 0 && (cls || (top && ELEC_CATS.has(guessLayer(lname))))) {
              if (!top || r || c) { ent2 = newEnt(L, 'insert', { nested: true }); }
              ents[ent2].kind = 'insert'; ents[ent2].block = e.name;
              const local = [cos * e.sx, sin * e.sx, -sin * e.sy, cos * e.sy, ox, oy];
              const tm = mul(mo, local);
              syms.push({ ent: ent2, L, x: wp[0], y: wp[1], rot: Math.atan2(tm[1], tm[0]), block: e.name, cls: cls || 'other', named: !!cls, words: words.filter(Boolean).slice(0, 6), top });
              sym2 = syms.length - 1; ents[ent2].sym = sym2; bbAdd(ent2, wp[0], wp[1]);
            } else if (e.dim && top) { ents[ent].kind = 'dim'; ents[ent].block = e.name; }
            else if (top) { ents[ent].kind = 'insert'; ents[ent].block = e.name; }
            for (const a of (e.attrs || [])) if (!a.invisible && a.str) addText(ent2, li(inh && a.layer === '0' ? lname : (a.layer || lname)), colOf(a, L, col), mo, a, sym2);
            if (b && depth < 10) {
              const local = [cos * e.sx, sin * e.sx, -sin * e.sy, cos * e.sy, ox, oy];
              const bs = e.zeroBase ? [1, 0, 0, 1, 0, 0] : [1, 0, 0, 1, -b.base[0], -b.base[1]];
              walk(b.ents, mul(mo, mul(local, bs)), lname, depth + 1, ent2, sym2, col);
            }
          }
          break;
        }
        default: break;
      }
      if (len) ents[ent].len += len;
    }
  }
  walk(raw.ents, [1, 0, 0, 1, 0, 0], null, 0, -1, -1, 7);

  // 범위·이상치: 최상위 개체 중심의 중앙값에서 너무 먼 것(중앙 거리의 50배 초과)은 맞춤에서 제외
  const tops = ents.map((e, i) => i).filter(i => isFinite(ents[i].bb[0]) && !ents[i].nested);
  const cxs = tops.map(i => (ents[i].bb[0] + ents[i].bb[2]) / 2).sort((a, b) => a - b), cys = tops.map(i => (ents[i].bb[1] + ents[i].bb[3]) / 2).sort((a, b) => a - b);
  const med = a => a.length ? a[a.length >> 1] : 0;
  const mx = med(cxs), my = med(cys);
  const dists = tops.map(i => Math.hypot((ents[i].bb[0] + ents[i].bb[2]) / 2 - mx, (ents[i].bb[1] + ents[i].bb[3]) / 2 - my));
  const dm = med([...dists].sort((a, b) => a - b)) || 1;
  const bulk = [Infinity, Infinity, -Infinity, -Infinity], full = [Infinity, Infinity, -Infinity, -Infinity]; let outliers = 0;
  tops.forEach((i, k) => {
    const b = ents[i].bb; full[0] = Math.min(full[0], b[0]); full[1] = Math.min(full[1], b[1]); full[2] = Math.max(full[2], b[2]); full[3] = Math.max(full[3], b[3]);
    if (dists[k] > dm * 50 && dists[k] > 1e-9) { ents[i].outlier = true; outliers++; return; }
    bulk[0] = Math.min(bulk[0], b[0]); bulk[1] = Math.min(bulk[1], b[1]); bulk[2] = Math.max(bulk[2], b[2]); bulk[3] = Math.max(bulk[3], b[3]);
  });
  if (!isFinite(bulk[0])) bulk.splice(0, 4, ...full);
  // 단위: $INSUNITS가 없으면 크기로 추정 (건물 평면이 2000 넘으면 mm)
  let units = raw.units, unitsGuessed = false;
  if (![1, 2, 4, 5, 6].includes(units)) {
    const W = Math.max(bulk[2] - bulk[0], bulk[3] - bulk[1]);
    units = W > 2000 ? 4 : W > 200 ? 5 : 6; unitsGuessed = true;
  }
  return { units, unitsGuessed, layers, paths, fills, texts, ents, syms, bulk, full, outliers, truncated, nPts };
}

/* ---------- 곡선 근사 ---------- */
function arcPts(c, r, a0, a1) {
  let sweep = a1 - a0; while (sweep <= 0) sweep += TAU; if (sweep > TAU) sweep = TAU;
  const n = Math.max(8, Math.min(96, Math.ceil(sweep / (Math.PI / 36))));
  const out = []; for (let k = 0; k <= n; k++) { const a = a0 + sweep * k / n; out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
  return out;
}
function ellPts(e) {
  const mx = e.major[0], my = e.major[1]; const ma = Math.hypot(mx, my), mi = ma * e.ratio, rot = Math.atan2(my, mx);
  let sweep = e.a1 - e.a0; while (sweep <= 0) sweep += TAU; if (sweep > TAU) sweep = TAU;
  const n = Math.max(12, Math.min(96, Math.ceil(sweep / (Math.PI / 36)))); const out = [];
  for (let k = 0; k <= n; k++) { const t = e.a0 + sweep * k / n; const x = ma * Math.cos(t), y = mi * Math.sin(t); out.push([e.c[0] + x * Math.cos(rot) - y * Math.sin(rot), e.c[1] + x * Math.sin(rot) + y * Math.cos(rot)]); }
  return out;
}
function bulgePts(pts, closed) {
  const out = []; const n = pts.length; const maxStep = n > 300 ? 4 : 24;
  for (let k = 0; k < n; k++) {
    const p = pts[k]; out.push([p[0], p[1]]);
    const q = pts[(k + 1) % n]; const b = p[2] || 0;
    if (!b || (!closed && k === n - 1)) continue;
    const dx = q[0] - p[0], dy = q[1] - p[1], chord = Math.hypot(dx, dy); if (!chord) continue;
    const ang = 4 * Math.atan(b), r = chord / (2 * Math.sin(ang / 2));
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, h = r * Math.cos(ang / 2);
    const cx = mx - h * dy / chord, cy = my + h * dx / chord;
    const a0 = Math.atan2(p[1] - cy, p[0] - cx); const steps = Math.max(2, Math.min(maxStep, Math.ceil(Math.abs(ang) / (Math.PI / 18))));
    const R = Math.abs(r);
    for (let s = 1; s < steps; s++) { const a = a0 + ang * s / steps; out.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); }
  }
  if (closed && n > 2) out.push([pts[0][0], pts[0][1]]);
  return out;
}

/* ---------- ACI 색표 ---------- */
const ACI = (() => {
  const t = new Array(256);
  const base = { 1: [255, 0, 0], 2: [255, 255, 0], 3: [0, 255, 0], 4: [0, 255, 255], 5: [0, 0, 255], 6: [255, 0, 255], 7: [255, 255, 255], 8: [128, 128, 128], 9: [192, 192, 192] };
  for (const k in base) t[k] = base[k];
  const vals = [255, 204, 153, 127, 76];
  for (let i = 10; i < 250; i++) {
    const hue = Math.floor((i - 10) / 10) * 15, v = (i - 10) % 10, val = vals[v >> 1], sat = v % 2 ? 0.5 : 1;
    const h6 = hue / 60, c = val * sat, x = c * (1 - Math.abs((h6 % 2) - 1)), m = val - c;
    const [r, g, b] = h6 < 1 ? [c, x, 0] : h6 < 2 ? [x, c, 0] : h6 < 3 ? [0, c, x] : h6 < 4 ? [0, x, c] : h6 < 5 ? [x, 0, c] : [c, 0, x];
    t[i] = [Math.round(r + m), Math.round(g + m), Math.round(b + m)];
  }
  [51, 91, 132, 173, 214, 255].forEach((g, k) => { t[250 + k] = [g, g, g]; });
  t[0] = [0, 0, 0];
  return t;
})();
// 밝은 배경에서 보이도록: 7(흰/검)은 진하게, 너무 밝은 색은 어둡게
export function cssColor(col) {
  let rgb;
  if (col & 0x1000000) { const v = col & 0xffffff; rgb = [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }
  else rgb = ACI[col] || ACI[7];
  if (col === 7 || col === 255 || (rgb[0] > 240 && rgb[1] > 240 && rgb[2] > 240)) return '#26323d';
  const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  const k = lum > 0.7 ? 0.62 / lum : 1;
  return `rgb(${Math.round(rgb[0] * k)},${Math.round(rgb[1] * k)},${Math.round(rgb[2] * k)})`;
}
