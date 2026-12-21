// VoltMate CAD 읽기: DXF(자체 파서) · DWG(libredwg 변환) → 공통 모델 → 레이어별 선분
// 공통 원시 구조: { units, layers:{name:{color,off}}, blocks:{name:{base:[x,y],ents:[]}}, ents:[] }
// 원시 개체: line{pts} poly{pts:[[x,y,bulge]],closed} arc{c,r,a0,a1} ellipse{c,major,ratio,a0,a1}
//           spline{pts} insert{name,p,sx,sy,rot,cols,rows,cs,rs}  (각도는 라디안, ocs=-1이면 x 반전)

const TAU = Math.PI * 2;

/* ---------- DXF ---------- */
function decodeDxf(bytes) {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 200000)));
  if (head.startsWith('AutoCAD Binary DXF')) throw new CadError('이진(binary) DXF는 아직 지원하지 않아요. CAD에서 ASCII DXF로 저장해서 올려 주세요.');
  const ver = (/\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*(AC\d{4})/.exec(head) || [])[1] || '';
  const cp = ((/\$DWGCODEPAGE\s*\r?\n\s*3\s*\r?\n\s*(\S+)/.exec(head) || [])[1] || '').toUpperCase();
  // 2007(AC1021) 이후는 UTF-8, 그 전은 도면 코드페이지
  if (ver >= 'AC1021') return new TextDecoder('utf-8').decode(bytes);
  const map = { ANSI_949: 'euc-kr', ANSI_932: 'shift_jis', ANSI_936: 'gbk', ANSI_950: 'big5', ANSI_1252: 'windows-1252', ANSI_1251: 'windows-1251', ANSI_1250: 'windows-1250' };
  if (map[cp]) return new TextDecoder(map[cp]).decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('euc-kr').decode(bytes); }
}
// \U+XXXX 이스케이프 풀기
const unesc = s => s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

export function parseDxf(bytes) {
  const text = decodeDxf(bytes);
  const lines = text.split(/\r?\n/);
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const c = parseInt(lines[i], 10);
    if (Number.isNaN(c)) { i -= 1; continue; } // 줄 어긋남 보정
    pairs.push([c, lines[i + 1]]);
  }
  if (!pairs.some(p => p[0] === 0 && p[1].trim() === 'SECTION')) throw new CadError('DXF 형식이 아니거나 손상된 파일이에요.');
  const raw = { units: 0, layers: {}, blocks: {}, ents: [] };
  let i = 0;
  const N = pairs.length;
  // 0 코드 단위로 개체 하나 읽기
  function readEnt() {
    const type = pairs[i][1].trim(); const g = []; i++;
    while (i < N && pairs[i][0] !== 0) { g.push(pairs[i]); i++; }
    return { type, g };
  }
  while (i < N) {
    const [c, v] = pairs[i];
    if (c === 0 && v.trim() === 'SECTION') {
      const name = (pairs[i + 1] || [])[1]?.trim(); i += 2;
      if (name === 'HEADER') {
        while (i < N && !(pairs[i][0] === 0 && pairs[i][1].trim() === 'ENDSEC')) {
          if (pairs[i][0] === 9 && pairs[i][1].trim() === '$INSUNITS') raw.units = parseInt(pairs[i + 1][1], 10) || 0;
          i++;
        }
      } else if (name === 'TABLES') {
        while (i < N && !(pairs[i][0] === 0 && pairs[i][1].trim() === 'ENDSEC')) {
          if (pairs[i][0] === 0 && pairs[i][1].trim() === 'LAYER') {
            const e = readEnt(); let nm = null, col = 7, fl = 0;
            for (const [k, s] of e.g) { if (k === 2) nm = unesc(s.trim()); else if (k === 62) col = parseInt(s, 10); else if (k === 70) fl = parseInt(s, 10); }
            if (nm != null) raw.layers[nm] = { color: Math.abs(col) || 7, off: col < 0 || (fl & 1) === 1 };
          } else i++;
        }
      } else if (name === 'BLOCKS') {
        let cur = null;
        while (i < N && !(pairs[i][0] === 0 && pairs[i][1].trim() === 'ENDSEC')) {
          if (pairs[i][0] !== 0) { i++; continue; }
          const t = pairs[i][1].trim();
          if (t === 'BLOCK') { const e = readEnt(); const nm = unesc(gs(e.g, 2) || gs(e.g, 3) || ''); cur = { base: [gn(e.g, 10), gn(e.g, 20)], ents: [] }; raw.blocks[nm] = cur; }
          else if (t === 'ENDBLK') { readEnt(); cur = null; }
          else readEntity(cur ? cur.ents : []);
        }
      } else if (name === 'ENTITIES') {
        while (i < N && !(pairs[i][0] === 0 && pairs[i][1].trim() === 'ENDSEC')) {
          if (pairs[i][0] !== 0) { i++; continue; }
          readEntity(raw.ents);
        }
      } else {
        while (i < N && !(pairs[i][0] === 0 && pairs[i][1].trim() === 'ENDSEC')) i++;
      }
      i++;
    } else i++;
  }
  return raw;

  function readEntity(out) {
    const e = readEnt(); const g = e.g;
    if (gi(g, 67) === 1) { if (e.type === 'POLYLINE') skipSeq(); return; } // 종이 공간은 제외
    const layer = unesc(gs(g, 8) ?? '0'); const color = gi(g, 62);
    const ocs = gn(g, 230, 1) < 0 ? -1 : 1;
    switch (e.type) {
      case 'LINE': out.push({ t: 'line', layer, color, pts: [[gn(g, 10), gn(g, 20)], [gn(g, 11), gn(g, 21)]] }); break;
      case 'LWPOLYLINE': {
        const pts = []; let last = null;
        for (const [k, s] of g) {
          if (k === 10) { last = [parseFloat(s), 0, 0]; pts.push(last); }
          else if (k === 20 && last) last[1] = parseFloat(s);
          else if (k === 42 && last) last[2] = parseFloat(s) || 0;
        }
        out.push({ t: 'poly', layer, color, ocs, closed: (gi(g, 70) & 1) === 1, pts }); break;
      }
      case 'POLYLINE': {
        const fl = gi(g, 70); const pts = [];
        while (i < N && pairs[i][0] === 0 && pairs[i][1].trim() === 'VERTEX') {
          const v = readEnt(); if (gi(v.g, 70) & 16) continue; // 스플라인 조정점 제외
          pts.push([gn(v.g, 10), gn(v.g, 20), gn(v.g, 42)]);
        }
        if (i < N && pairs[i][0] === 0 && pairs[i][1].trim() === 'SEQEND') readEnt();
        if (fl & 64 || fl & 16) break; // 폴리페이스·메쉬는 생략
        out.push({ t: 'poly', layer, color, ocs: fl & 8 ? 1 : ocs, closed: (fl & 1) === 1, pts }); break;
      }
      case 'ARC': out.push({ t: 'arc', layer, color, ocs, c: [gn(g, 10), gn(g, 20)], r: gn(g, 40), a0: gn(g, 50) * Math.PI / 180, a1: gn(g, 51) * Math.PI / 180 }); break;
      case 'CIRCLE': out.push({ t: 'arc', layer, color, ocs, c: [gn(g, 10), gn(g, 20)], r: gn(g, 40), a0: 0, a1: TAU }); break;
      case 'ELLIPSE': out.push({ t: 'ellipse', layer, color, ocs, c: [gn(g, 10), gn(g, 20)], major: [gn(g, 11), gn(g, 21)], ratio: gn(g, 40, 1), a0: gn(g, 41, 0), a1: gn(g, 42, TAU) }); break;
      case 'SPLINE': {
        const ctrl = [], fit = [], knots = []; const w = [];
        let lc = null, lf = null;
        for (const [k, s] of g) {
          if (k === 10) { lc = [parseFloat(s), 0]; ctrl.push(lc); } else if (k === 20 && lc) lc[1] = parseFloat(s);
          else if (k === 11) { lf = [parseFloat(s), 0]; fit.push(lf); } else if (k === 21 && lf) lf[1] = parseFloat(s);
          else if (k === 40) knots.push(parseFloat(s)); else if (k === 41) w.push(parseFloat(s));
        }
        out.push({ t: 'spline', layer, color, pts: splinePts(ctrl, fit, knots, gi(g, 71) || 3, w) }); break;
      }
      case 'INSERT': out.push({ t: 'insert', layer, color, ocs, name: unesc(gs(g, 2) || ''), p: [gn(g, 10), gn(g, 20)], sx: gn(g, 41, 1), sy: gn(g, 42, 1), rot: gn(g, 50) * Math.PI / 180, cols: gi(g, 70) || 1, rows: gi(g, 71) || 1, cs: gn(g, 44), rs: gn(g, 45) }); break;
      default: break;
    }
  }
  function skipSeq() { while (i < N && !(pairs[i][0] === 0 && pairs[i][1].trim() === 'SEQEND')) i++; if (i < N) readEnt(); }
}
function gs(g, k) { for (const p of g) if (p[0] === k) return p[1].trim(); return null; }
function gn(g, k, d = 0) { const s = gs(g, k); const n = s == null ? NaN : parseFloat(s); return Number.isFinite(n) ? n : d; }
function gi(g, k) { const s = gs(g, k); return s == null ? 0 : (parseInt(s, 10) || 0); }

/* ---------- 스플라인 근사 (de Boor) ---------- */
function splinePts(ctrl, fit, knots, deg, w) {
  if (fit.length >= 2 && ctrl.length < 2) return fit;
  const n = ctrl.length;
  if (n < 2) return fit;
  if (knots.length !== n + deg + 1 || deg < 1) return ctrl;
  const out = []; const t0 = knots[deg], t1 = knots[n]; const steps = Math.min(400, Math.max(16, n * 8));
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
  for (const l of (db.tables?.LAYER?.entries || [])) raw.layers[l.name] = { color: Math.abs(l.colorIndex || 7) || 7, off: !!(l.off || l.frozen) || (l.colorIndex < 0) };
  let model = null;
  for (const b of (db.tables?.BLOCK_RECORD?.entries || [])) {
    const ents = (b.entities || []).map(conv).filter(Boolean);
    if (/^\*model_space$/i.test(b.name)) model = ents;
    else if (!/^\*paper_space/i.test(b.name)) raw.blocks[b.name] = { base: [b.basePoint?.x || 0, b.basePoint?.y || 0], ents };
  }
  raw.ents = model && model.length ? model : (db.entities || []).filter(e => !e.isInPaperSpace).map(conv).filter(Boolean);
  return raw;
}
function conv(e) {
  const layer = e.layer ?? '0'; const color = e.colorIndex || 0;
  const ocs = e.extrusionDirection && e.extrusionDirection.z < 0 ? -1 : 1;
  const P = p => [p?.x || 0, p?.y || 0];
  switch (e.type) {
    case 'LINE': return { t: 'line', layer, color, pts: [P(e.startPoint), P(e.endPoint)] };
    case 'LWPOLYLINE': return { t: 'poly', layer, color, ocs, closed: !!((e.flag & 1) || (e.flag & 512)), pts: (e.vertices || []).map(v => [v.x, v.y, v.bulge || 0]) };
    case 'POLYLINE2D': case 'POLYLINE3D':
      return { t: 'poly', layer, color, ocs: e.type === 'POLYLINE3D' ? 1 : ocs, closed: (e.flag & 1) === 1, pts: (e.vertices || []).filter(v => !(v.flag & 16)).map(v => [v.x, v.y, v.bulge || 0]) };
    case 'ARC': return { t: 'arc', layer, color, ocs, c: P(e.center), r: e.radius, a0: e.startAngle, a1: e.endAngle };
    case 'CIRCLE': return { t: 'arc', layer, color, ocs, c: P(e.center), r: e.radius, a0: 0, a1: TAU };
    case 'ELLIPSE': return { t: 'ellipse', layer, color, ocs, c: P(e.center), major: P(e.majorAxisEndPoint), ratio: e.axisRatio || 1, a0: e.startAngle || 0, a1: e.endAngle || TAU };
    case 'SPLINE': return { t: 'spline', layer, color, pts: splinePts((e.controlPoints || []).map(P), (e.fitPoints || []).map(P), e.knots || [], e.degree || 3, e.weights || []) };
    case 'INSERT': return { t: 'insert', layer, color, ocs, name: e.name, p: P(e.insertionPoint), sx: e.xScale || 1, sy: e.yScale || 1, rot: e.rotation || 0, cols: e.columnCount || 1, rows: e.rowCount || 1, cs: e.columnSpacing || 0, rs: e.rowSpacing || 0 };
    default: return null;
  }
}

/* ---------- 펼치기: 블록 전개 + 선분화 ---------- */
// 결과: { units, layers:[{name,color,off,seg:Float64Array(x1,y1,x2,y2…), segEnt:Int32Array, ents:[{start,count,len}], marks:[[x,y,blockName]]}], segTotal, truncated }
export function flatten(raw, { maxSeg = 300000 } = {}) {
  const L = new Map();
  const layer = nm => {
    let o = L.get(nm);
    if (!o) { const d = raw.layers[nm] || { color: 7, off: false }; o = { name: nm, color: d.color, off: d.off, seg: [], segEnt: [], ents: [], marks: [] }; L.set(nm, o); }
    return o;
  };
  Object.keys(raw.layers).forEach(layer);
  let segTotal = 0, truncated = false;
  const I = [1, 0, 0, 1, 0, 0]; // 2D 아핀 [a,b,c,d,e,f] : x'=a x + c y + e, y'=b x + d y + f
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

  function addPath(lo, m, pts, closed) {
    if (truncated || pts.length < 2) return;
    const id = lo.ents.length; const start = lo.seg.length / 4; let len = 0;
    let prev = ap(m, pts[0][0], pts[0][1]);
    const n = closed ? pts.length + 1 : pts.length;
    for (let k = 1; k < n; k++) {
      const q = pts[k % pts.length]; const cur = ap(m, q[0], q[1]);
      if (!Number.isFinite(cur[0]) || !Number.isFinite(cur[1])) { prev = cur; continue; }
      const dx = cur[0] - prev[0], dy = cur[1] - prev[1];
      if (dx || dy) { lo.seg.push(prev[0], prev[1], cur[0], cur[1]); lo.segEnt.push(id); len += Math.hypot(dx, dy); segTotal++; }
      prev = cur;
      if (segTotal >= maxSeg) { truncated = true; break; }
    }
    const count = lo.seg.length / 4 - start;
    if (count) lo.ents.push({ start, count, len });
  }
  const ocsM = (m, ocs) => (ocs === -1 ? mul(m, [-1, 0, 0, 1, 0, 0]) : m);

  function walk(ents, m, inheritLayer, depth) {
    for (const e of ents) {
      if (truncated) return;
      const nm = (inheritLayer && e.layer === '0') ? inheritLayer : e.layer;
      const lo = layer(nm);
      switch (e.t) {
        case 'line': addPath(lo, m, e.pts, false); break;
        case 'poly': addPath(lo, ocsM(m, e.ocs), bulgePts(e.pts, e.closed), false); break;
        case 'spline': addPath(lo, m, e.pts, false); break;
        case 'arc': if (e.r > 0) addPath(lo, ocsM(m, e.ocs), arcPts(e.c, e.r, e.a0, e.a1), false); break;
        case 'ellipse': addPath(lo, ocsM(m, e.ocs), ellPts(e), false); break;
        case 'insert': {
          const b = raw.blocks[e.name];
          const mo = ocsM(m, e.ocs);
          for (let r = 0; r < Math.min(e.rows, 50); r++) for (let c = 0; c < Math.min(e.cols, 50); c++) {
            const cos = Math.cos(e.rot), sin = Math.sin(e.rot);
            const ox = e.p[0] + c * e.cs * cos - r * e.rs * sin, oy = e.p[1] + c * e.cs * sin + r * e.rs * cos;
            const wp = ap(mo, ox, oy);
            if (depth === 0) lo.marks.push([wp[0], wp[1], e.name]); // 모델 공간에 놓인 기구만 표시
            if (b && depth < 8) {
              const local = [cos * e.sx, sin * e.sx, -sin * e.sy, cos * e.sy, ox, oy];
              const base = [1, 0, 0, 1, -b.base[0], -b.base[1]];
              walk(b.ents, mul(mo, mul(local, base)), nm, depth + 1);
            }
          }
          break;
        }
        default: break;
      }
    }
  }
  walk(raw.ents, I, null, 0);
  const layers = [...L.values()].filter(l => l.seg.length || l.marks.length).map(l => ({
    name: l.name, color: l.color, off: l.off, seg: Float64Array.from(l.seg), segEnt: Int32Array.from(l.segEnt), ents: l.ents, marks: l.marks,
  }));
  return { units: raw.units, layers, segTotal, truncated };
}
function arcPts(c, r, a0, a1) {
  let sweep = a1 - a0; while (sweep <= 0) sweep += TAU; if (sweep > TAU) sweep = TAU;
  const n = Math.max(6, Math.min(72, Math.ceil(sweep / (Math.PI / 24))));
  const out = []; for (let k = 0; k <= n; k++) { const a = a0 + sweep * k / n; out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
  return out;
}
function ellPts(e) {
  const mx = e.major[0], my = e.major[1]; const ma = Math.hypot(mx, my), mi = ma * e.ratio, rot = Math.atan2(my, mx);
  let sweep = e.a1 - e.a0; while (sweep <= 0) sweep += TAU; if (sweep > TAU) sweep = TAU;
  const n = Math.max(12, Math.min(96, Math.ceil(sweep / (Math.PI / 24)))); const out = [];
  for (let k = 0; k <= n; k++) { const t = e.a0 + sweep * k / n; const x = ma * Math.cos(t), y = mi * Math.sin(t); out.push([e.c[0] + x * Math.cos(rot) - y * Math.sin(rot), e.c[1] + x * Math.sin(rot) + y * Math.cos(rot)]); }
  return out;
}
// 볼록(bulge) 정점을 호로 풀기
function bulgePts(pts, closed) {
  const out = []; const n = pts.length; const maxStep = n > 300 ? 4 : 24; // 정점이 많으면 호를 거칠게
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

export class CadError extends Error {}
