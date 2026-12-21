// VoltMate CAD 3D 보기: DWG/DXF를 브라우저에서 읽어 레이어별 높이로 세워 보여 줌
// 사용: import('/lib/cad3d.js').then(m => m.mountCad3d(el))
import { parseDxf, fromDwgDatabase, flatten, CadError } from './cad-parse.js';

const TYPES = [
  { id: 'wall', label: '벽', color: '#8f9aa5' },
  { id: 'light', label: '전등 배선', color: '#e8901a', h: 2.5, wire: true },
  { id: 'outlet', label: '전열 배선', color: '#d6453a', h: 0.3, wire: true },
  { id: 'motor', label: '동력 배선', color: '#8e44ad', h: 2.5, wire: true },
  { id: 'comm', label: '통신·약전', color: '#2c7fd6', h: 2.5, wire: true },
  { id: 'device', label: '기구·심볼', color: '#12937c', h: 1.2 },
  { id: 'other', label: '기타 선', color: '#aab3bc', h: 0 },
  { id: 'hide', label: '숨김' },
];
const TYPE = Object.fromEntries(TYPES.map(t => [t.id, t]));
const UNITS = { 1: ['inch', 0.0254], 2: ['feet', 0.3048], 4: ['mm', 0.001], 5: ['cm', 0.01], 6: ['m', 1] };
const MAX_MB = 50;

// 레이어 이름으로 종류 추정 (회사마다 이름이 달라 사용자가 고칠 수 있게 함)
export function guessType(name) {
  const n = String(name).toUpperCase();
  if (/DIM|TEXT|TXT|HATCH|CENTER|CEN-|DEFPOINTS|TITLE|FRAME|NOTE|ANNO|VIEWPORT|치수|문자|글자|해치|중심선|도곽|표제|범례/.test(n)) return 'hide';
  if (/WALL|A-WAL|COLU|벽|기둥|조적|칸막이/.test(n)) return 'wall';
  if (/TEL|COMM|DATA|LAN|CCTV|FIRE|ALARM|TV|INTERCOM|SECU|EMERG-COM|통신|약전|소방|방송|인터폰|보안|감지|비상방송/.test(n)) return 'comm';
  if (/LIGHT|LAMP|LIGT|E-LT|LTG|전등|조명|등기구|유도등/.test(n)) return 'light';
  if (/MOTOR|동력|POW-3|3P|PUMP|펌프|E-PW/.test(n)) return 'motor';
  if (/OUTLET|CONC|RECEP|SOCKET|POWER|POW|전열|콘센트/.test(n)) return 'outlet';
  if (/SYM|SYMB|DEVICE|FIXT|EQUIP|PANEL|PNL|기구|심볼|분전|기기/.test(n)) return 'device';
  return 'other';
}

let styleDone = false;
function injectStyle() {
  if (styleDone) return; styleDone = true;
  const s = document.createElement('style');
  s.textContent = `
.cad-wrap{display:grid;gap:16px}
.cad-warn{display:flex;gap:12px;align-items:flex-start;background:#fff5ec;border:1px solid #f3d3b6;border-radius:10px;padding:14px 18px;font-size:12.5px;color:#7a4b2a;line-height:1.7}
.cad-warn b{color:#9a4f1c}
.cad-top{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,.55fr);gap:16px;align-items:stretch}
.cad-opts{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px}
.cad-opts label{display:block;font-size:11.5px;color:#5d6b78;font-weight:600;margin-bottom:5px}
.cad-opts select,.cad-opts input{width:100%;height:38px;padding:0 10px;font:inherit;font-size:13px}
.cad-viewcard{padding:0;overflow:hidden}
.cad-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px 14px;border-bottom:1px solid #eef0f2}
.cad-bar .cad-title{font-weight:700;font-size:13px;margin-right:auto;color:#33414e}
.cad-view{position:relative;height:520px;background:#f4f6f8;touch-action:none}
.cad-view canvas{display:block;width:100%;height:100%;outline:none}
.cad-empty{position:absolute;inset:0;display:grid;place-items:center;text-align:center;color:#94a0ab;font-size:12.5px;padding:20px}
.cad-empty[hidden],.cad-search[hidden]{display:none}
.cad-info{padding:12px 16px;font-size:12.5px;color:#4b5966;border-top:1px solid #eef0f2;min-height:44px;line-height:1.7}
.cad-info b{color:#24313d}
.cad-legend{display:flex;flex-wrap:wrap;gap:6px 14px;padding:0 16px 12px;font-size:11.5px;color:#66737f}
.cad-legend i{display:inline-block;width:12px;height:3px;border-radius:2px;margin-right:5px;vertical-align:middle}
.cad-grid2{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px;align-items:start}
.cad-tablewrap{max-height:460px;overflow:auto;border:1px solid #eef0f2;border-radius:8px}
.cad-table{width:100%;border-collapse:collapse;font-size:12.5px}
.cad-table th{position:sticky;top:0;background:#f8f9fb;text-align:left;font-weight:600;color:#5d6b78;padding:8px;border-bottom:1px solid #e9edf0;white-space:nowrap}
.cad-table td{padding:6px 8px;border-bottom:1px solid #f1f3f5;vertical-align:middle}
.cad-table td.nm{max-width:220px;word-break:break-all}
.cad-table td.nm small{display:block;color:#98a3ad;font-size:11px}
.cad-table select{height:32px;font:inherit;font-size:12px;padding:0 6px;max-width:120px}
.cad-table input[type=number]{width:70px;height:32px;font:inherit;font-size:12px;padding:0 6px}
.cad-dot{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.cad-sum td.num,.cad-sum th.num{text-align:right;font-variant-numeric:tabular-nums}
.cad-sum tfoot td{font-weight:700;border-top:1px solid #e3e7eb}
.cad-search{width:100%;height:36px;padding:0 10px;margin-bottom:10px;font:inherit;font-size:12.5px}
@media(max-width:1100px){.cad-top,.cad-grid2{grid-template-columns:1fr}}
@media(max-width:720px){.cad-view{height:380px}.cad-opts{grid-template-columns:1fr}}
`;
  document.head.appendChild(s);
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 1) => Number(n).toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });

export function mountCad3d(root, opts = {}) {
  injectStyle();
  const base = (opts.libBase || '/lib/').replace(/\/?$/, '/');
  const U = Object.assign({
    three: base + 'three/three.module.min.js',
    orbit: base + 'three/OrbitControls.js',
    dwgGlue: base + 'libredwg/wasm/libredwg-web.js',
    dwgDist: base + 'libredwg/dist/libredwg-web.js',
    dwgWasm: base + 'libredwg/wasm/libredwg-web.wasm',
  }, opts.urls || {});

  root.innerHTML = `
<div class="cad-wrap">
 <div class="cad-warn" role="note"><span class="info-icon">!</span><div><b>도면 기준 추정 위치입니다.</b> 실제 매립 위치는 시공 오차가 있을 수 있으니 작업 전 탐지기로 확인하고, 최종 판단은 전기기술자가 합니다. 높이는 레이어마다 정한 가정값이에요.</div></div>
 <div class="cad-top">
  <div class="card"><div class="card-heading"><div><p class="overline">01 / CAD FILE</p><h3>CAD 도면 올리기</h3><p>DWG 또는 DXF 파일을 올리면 레이어별로 높이를 줘서 3D로 세워 보여 줘요.</p></div><span class="outline-icon">▦</span></div>
   <label class="dropzone" data-k="drop"><span class="upload-symbol">↑</span><b>파일을 여기에 놓거나 <span>파일 선택</span></b><small>DWG, DXF · 최대 ${MAX_MB}MB</small><input type="file" data-k="file" accept=".dwg,.dxf,application/acad,image/vnd.dwg,image/vnd.dxf"></label>
   <p class="draw-status" data-k="status" role="status" aria-live="polite">파일을 올리면 여기에서 진행 상태를 볼 수 있어요.</p>
   <p class="privacy-note">도면 파일은 이 브라우저 안에서만 읽고, 서버로 보내지 않아요. DWG를 처음 열 때 읽기 도구(약 8MB)를 한 번 내려받아요.</p>
  </div>
  <div class="card"><div class="card-heading"><div><p class="overline">02 / SETTINGS</p><h3>기본 설정</h3><p>도면 단위와 층고를 맞춰 주세요. 바꾸면 바로 반영돼요.</p></div></div>
   <div class="cad-opts">
    <div><label for="cad-unit">도면 단위</label><select id="cad-unit" data-k="unit"><option value="4">mm</option><option value="5">cm</option><option value="6">m</option><option value="1">inch</option><option value="2">feet</option></select></div>
    <div><label for="cad-floor">층고 (m)</label><input id="cad-floor" data-k="floor" type="number" min="1" max="30" step="0.1" value="2.7"></div>
   </div>
   <p class="hint" data-k="unitHint" style="margin-top:10px">도면에 단위 정보가 없으면 mm로 봐요.</p>
  </div>
 </div>
 <div class="card cad-viewcard">
  <div class="cad-bar"><span class="cad-title" data-k="title">3D 보기</span>
   <button type="button" class="small-button" data-k="mode" disabled>2D 평면 보기</button>
   <button type="button" class="small-button" data-k="fit" disabled>화면 맞춤</button></div>
  <div class="cad-view" data-k="view"><div class="cad-empty" data-k="empty">도면을 올리면 여기에 3D로 표시돼요.<br>드래그로 돌리고, 휠로 확대, 오른쪽 버튼(두 손가락)으로 이동해요.</div></div>
  <div class="cad-legend">${TYPES.filter(t => t.color).map(t => `<span><i style="background:${t.color}"></i>${t.label}</span>`).join('')}</div>
  <div class="cad-info" data-k="info">선이나 기구를 누르면 레이어, 종류, 높이, 길이가 여기에 나와요.</div>
 </div>
 <div class="cad-grid2">
  <div class="card"><div class="card-heading"><div><p class="overline">03 / LAYERS</p><h3>레이어 설정</h3><p>레이어 이름으로 종류를 추정했어요. 회사마다 이름이 달라서 틀릴 수 있으니 확인하고 고쳐 주세요.</p></div></div>
   <input type="search" class="cad-search" data-k="search" placeholder="레이어 이름 찾기" hidden>
   <div class="cad-tablewrap"><table class="cad-table"><thead><tr><th>표시</th><th>레이어</th><th>종류</th><th>높이 (m)</th></tr></thead><tbody data-k="layers"><tr><td colspan="4" class="hint" style="padding:14px">도면을 올리면 레이어 목록이 나와요.</td></tr></tbody></table></div>
  </div>
  <div class="card"><div class="card-heading"><div><p class="overline">04 / SUMMARY</p><h3>배선 길이 합계</h3><p>화면에 켜 둔 배선 레이어의 도면 선 길이를 더한 값이에요.</p></div></div>
   <div data-k="sum"><p class="hint">도면을 올리면 계산돼요.</p></div>
   <p class="privacy-note">도면에 그려진 선 길이 기준이에요. 수직 입상·하강, 박스 안 여유분, 할증은 포함하지 않았어요. 물량 산출에 쓸 때는 따로 더해 주세요.</p>
  </div>
 </div>
</div>`;
  const $ = k => root.querySelector(`[data-k="${k}"]`);
  const say = (m, err) => { const s = $('status'); s.textContent = m; s.classList.toggle('error', !!err); };

  let THREE = null, Orbit = null, dwgP = null;
  let renderer = null, scene = null, cam = null, ctl = null, mode3d = true, grid = null, hl = null;
  let flat = null, rows = [], unit = 4, floorH = 2.7, ctr = [0, 0], span = 10, busy = false, fileName = '';
  const needs = { r: false };

  async function loadThree() {
    if (THREE) return;
    THREE = await import(U.three);
    Orbit = (await import(U.orbit)).OrbitControls;
  }
  function loadDwg() {
    if (!dwgP) {
      dwgP = (async () => {
        const glue = await import(U.dwgGlue);
        const createModule = glue.default || glue.createModule;
        const inst = await createModule({ locateFile: () => U.dwgWasm });
        const m = await import(U.dwgDist);
        return { lib: m.LibreDwg.createByWasmInstance(inst), FT: m.Dwg_File_Type };
      })();
      dwgP.catch(() => { dwgP = null; });
    }
    return dwgP;
  }

  /* ---------- 파일 읽기 ---------- */
  const fileInput = $('file'), drop = $('drop');
  fileInput.addEventListener('change', () => { const f = fileInput.files[0]; if (f) open(f); fileInput.value = ''; });
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('dragging'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('dragging'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) open(f); });

  async function open(f) {
    if (busy) return;
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (!['dwg', 'dxf'].includes(ext)) { say('DWG나 DXF 파일만 올릴 수 있어요.', true); return; }
    if (f.size > MAX_MB * 1048576) { say(`파일이 너무 커요 (${fmt(f.size / 1048576)}MB). ${MAX_MB}MB 이하로 올려 주세요.`, true); return; }
    busy = true; fileName = f.name;
    try {
      say('3D 도구를 준비하는 중…');
      await loadThree();
      const bytes = new Uint8Array(await f.arrayBuffer());
      let raw;
      if (ext === 'dwg' || String.fromCharCode(...bytes.subarray(0, 4)) === 'AC10') {
        const ver = String.fromCharCode(...bytes.subarray(0, 6));
        if (!/^AC10\d\d$/.test(ver)) throw new CadError('DWG 파일이 아니거나 손상된 파일이에요. CAD에서 DXF로 저장해서 올려 주세요.');
        say('DWG 읽기 도구를 불러오는 중… (처음 한 번만, 약 8MB)');
        const { lib, FT } = await loadDwg();
        say('DWG 파일을 읽는 중…'); await tick();
        let ptr;
        try { ptr = lib.dwg_read_data(bytes.buffer, FT.DWG); } catch (e) { ptr = null; }
        if (!ptr) throw new CadError(`이 DWG(${verName(ver)})는 읽지 못했어요. CAD에서 DXF로 저장해서 올려 주세요.`);
        try { raw = fromDwgDatabase(lib.convert(ptr)); } finally { try { lib.dwg_free(ptr); } catch (e) { /* 무시 */ } }
      } else {
        say('DXF 파일을 읽는 중…'); await tick();
        raw = parseDxf(bytes);
      }
      say('선을 정리하는 중…'); await tick();
      flat = flatten(raw);
      if (!flat.layers.length) throw new CadError(ext === 'dwg'
        ? '이 DWG에서 그릴 수 있는 선을 찾지 못했어요. 파일이 손상됐거나 읽기 어려운 버전일 수 있어요. CAD에서 DXF로 저장해서 올려 주세요.'
        : '도면에서 그릴 수 있는 선을 찾지 못했어요. 모델 공간에 그려진 도면인지 확인해 주세요.');
      unit = UNITS[flat.units] ? flat.units : 4;
      $('unit').value = String(unit);
      $('unitHint').textContent = UNITS[flat.units] ? `도면에 적힌 단위(${UNITS[flat.units][0]})를 썼어요. 크기가 이상하면 바꿔 주세요.` : '도면에 단위 정보가 없어서 mm로 봤어요. 크기가 이상하면 바꿔 주세요.';
      if (renderer) clearScene(); // 이전 도면 지우기 (rows를 바꾸기 전에)
      rows = flat.layers.map(L => {
        const type = guessType(L.name);
        return { L, type, h: TYPE[type].h ?? 0, on: !L.off && type !== 'hide' };
      }).sort((a, b) => order(a) - order(b) || a.L.name.localeCompare(b.L.name, 'ko'));
      computeCenter();
      buildScene();
      renderLayers(); renderSum();
      const nEnt = flat.layers.reduce((s, L) => s + L.ents.length, 0), nMark = flat.layers.reduce((s, L) => s + L.marks.length, 0);
      say(`${f.name} · 레이어 ${flat.layers.length}개 · 선 ${fmt(nEnt, 0)}개 · 기구 ${fmt(nMark, 0)}개를 읽었어요.` + (flat.truncated ? ' 도면이 커서 선 30만 개까지만 표시했어요.' : ''), false);
      $('title').textContent = f.name;
    } catch (e) {
      console.error(e);
      say(e instanceof CadError ? e.message : '도면을 읽지 못했어요. 파일이 손상됐거나 지원하지 않는 형식일 수 있어요. CAD에서 DXF로 저장해서 올려 주세요.', true);
    } finally { busy = false; }
  }
  const order = r => ['light', 'outlet', 'motor', 'comm', 'device', 'wall', 'other', 'hide'].indexOf(r.type);
  const tick = () => new Promise(r => setTimeout(r, 30));
  const verName = v => ({ AC1012: 'R13', AC1014: 'R14', AC1015: '2000', AC1018: '2004', AC1021: '2007', AC1024: '2010', AC1027: '2013', AC1032: '2018' }[v] || v);

  // 중심과 크기: 전체 범위를 쓰되, 멀리 떨어진 잡선 때문에 지나치게 크면 1~99% 분위 범위를 씀
  function computeCenter() {
    const xs = [], ys = []; let X0 = Infinity, X1 = -Infinity, Y0 = Infinity, Y1 = -Infinity;
    const add = (x, y) => { if (x < X0) X0 = x; if (x > X1) X1 = x; if (y < Y0) Y0 = y; if (y > Y1) Y1 = y; };
    for (const L of flat.layers) {
      const s = L.seg, step = Math.max(4, Math.floor(s.length / 4 / 4000) * 4);
      for (let i = 0; i < s.length; i += 4) { add(s[i], s[i + 1]); add(s[i + 2], s[i + 3]); }
      for (let i = 0; i < s.length; i += step) { xs.push(s[i], s[i + 2]); ys.push(s[i + 1], s[i + 3]); }
      for (const m of L.marks) add(m[0], m[1]);
      for (const m of L.marks.slice(0, 2000)) { xs.push(m[0]); ys.push(m[1]); }
    }
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
    const q = (a, p) => a[Math.min(a.length - 1, Math.max(0, Math.floor(a.length * p)))];
    const x0 = q(xs, 0.01), x1 = q(xs, 0.99), y0 = q(ys, 0.01), y1 = q(ys, 0.99);
    const pSpan = Math.max(x1 - x0, y1 - y0), fSpan = Math.max(X1 - X0, Y1 - Y0);
    if (fSpan > 0 && fSpan <= pSpan * 20) { ctr = [(X0 + X1) / 2, (Y0 + Y1) / 2]; span = fSpan; }
    else { ctr = [(x0 + x1) / 2, (y0 + y1) / 2]; span = pSpan || 1; }
  }

  /* ---------- 3D 장면 ---------- */
  function ensureRenderer() {
    if (renderer) return;
    const view = $('view');
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0xf4f6f8);
    view.appendChild(renderer.domElement);
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute('aria-label', 'CAD 도면 3D 보기');
    scene = new THREE.Scene();
    new ResizeObserver(resize).observe(view);
    let down = null;
    renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    renderer.domElement.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) pick(e); down = null; });
  }
  function resize() {
    if (!renderer) return;
    const v = $('view'), w = v.clientWidth || 600, h = v.clientHeight || 400;
    renderer.setSize(w, h, false);
    if (cam) { if (cam.isPerspectiveCamera) cam.aspect = w / h; else { const a = w / h; const hh = (cam.top - cam.bottom) / 2; cam.left = -hh * a; cam.right = hh * a; } cam.updateProjectionMatrix(); }
    req();
  }
  function req() { if (needs.r) return; needs.r = true; requestAnimationFrame(() => { needs.r = false; if (renderer && cam) renderer.render(scene, cam); }); }
  const M = () => UNITS[unit][1]; // 도면 단위 → m

  function disposeObj(o) { if (!o) return; scene.remove(o); o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); }
  function clearScene() {
    for (const r of rows) { disposeObj(r.line); disposeObj(r.wall); disposeObj(r.mark); r.line = r.wall = r.mark = null; }
    disposeObj(grid); grid = null; disposeObj(hl); hl = null;
  }

  function buildScene() {
    ensureRenderer();
    $('empty').hidden = true; $('mode').disabled = false; $('fit').disabled = false;
    clearScene();
    const m = M(), cx = ctr[0], cy = ctr[1];
    for (const r of rows) {
      const s = r.L.seg, n = s.length / 4;
      if (n) {
        const pos = new Float32Array(n * 6);
        for (let i = 0, j = 0; i < s.length; i += 4, j += 6) {
          pos[j] = (s[i] - cx) * m; pos[j + 1] = 0; pos[j + 2] = -(s[i + 1] - cy) * m;
          pos[j + 3] = (s[i + 2] - cx) * m; pos[j + 4] = 0; pos[j + 5] = -(s[i + 3] - cy) * m;
        }
        r.pos = pos;
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        r.line = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x888888 }));
        r.line.userData.row = r; scene.add(r.line);
      }
      if (r.L.marks.length) {
        const cnt = Math.min(r.L.marks.length, 20000);
        const sz = Math.min(0.4, Math.max(0.08, span * m * 0.004));
        const im = new THREE.InstancedMesh(new THREE.BoxGeometry(sz, sz, sz), new THREE.MeshBasicMaterial({ color: 0x888888 }), cnt);
        const mt = new THREE.Matrix4();
        for (let i = 0; i < cnt; i++) { const k = r.L.marks[i]; mt.makeTranslation((k[0] - cx) * m, sz / 2, -(k[1] - cy) * m); im.setMatrixAt(i, mt); }
        im.instanceMatrix.needsUpdate = true; im.userData.row = r; r.mark = im; scene.add(im);
      }
    }
    const size = span * m;
    const step = size > 300 ? 10 : 1, gs = Math.min(Math.ceil(size * 1.3 / step) * step, step * 300);
    grid = new THREE.GridHelper(gs, Math.max(2, Math.round(gs / step)), 0xc9d1d8, 0xe2e7eb); grid.position.y = -0.01; scene.add(grid);
    rows.forEach(applyRow);
    setCamera(mode3d); 
  }
  // 종류·높이·표시 상태를 장면에 반영
  function applyRow(r) {
    const t = TYPE[r.type], show = r.on && r.type !== 'hide';
    const col = new THREE.Color(t.color || '#999');
    if (r.line) {
      r.line.visible = show; r.line.material.color = col;
      r.line.position.y = r.type === 'wall' ? 0 : r.h;
      r.line.material.opacity = r.type === 'other' ? 0.7 : 1; r.line.material.transparent = r.type === 'other';
    }
    if (r.mark) { r.mark.visible = show; r.mark.material.color = col; r.mark.position.y = r.type === 'wall' ? 0 : r.h; }
    if (r.type === 'wall' && r.pos && !r.wall) r.wall = makeWall(r.pos);
    if (r.wall) { r.wall.visible = show && r.type === 'wall'; r.wall.scale.y = floorH; r.wall.children[0].position.y = 1; }
    req();
  }
  // 벽: 선분마다 높이 1짜리 면을 세우고 scale.y로 층고 맞춤
  function makeWall(pos) {
    const n = pos.length / 6, v = new Float32Array(n * 18);
    for (let i = 0; i < n; i++) {
      const a = i * 6, o = i * 18, x1 = pos[a], z1 = pos[a + 2], x2 = pos[a + 3], z2 = pos[a + 5];
      v.set([x1, 0, z1, x2, 0, z2, x2, 1, z2, x1, 0, z1, x2, 1, z2, x1, 1, z1], o);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(v, 3));
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xc3cad1, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const top = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: 0x9aa4ae })); // 벽 윗선
    top.scale.y = 1; mesh.add(top);
    scene.add(mesh); return mesh;
  }

  function setCamera(is3d) {
    mode3d = is3d;
    const v = $('view'), w = v.clientWidth || 600, h = v.clientHeight || 400, size = Math.max(span * M(), 1);
    if (ctl) ctl.dispose();
    if (is3d) {
      cam = new THREE.PerspectiveCamera(45, w / h, size / 2000, size * 50);
      cam.position.set(size * 0.55, size * 0.7, size * 0.85);
    } else {
      const hh = size * 0.6, a = w / h;
      cam = new THREE.OrthographicCamera(-hh * a, hh * a, hh, -hh, -size * 20, size * 20);
      cam.up.set(0, 0, -1); cam.position.set(0, size * 5, 0);
    }
    ctl = new Orbit(cam, renderer.domElement);
    ctl.target.set(0, is3d ? 0.8 : 0, 0);
    ctl.enableRotate = is3d; ctl.screenSpacePanning = true; ctl.zoomToCursor = true;
    ctl.addEventListener('change', req);
    cam.lookAt(ctl.target); ctl.update();
    $('mode').textContent = is3d ? '2D 평면 보기' : '3D 보기';
    resize();
  }
  $('mode').addEventListener('click', () => setCamera(!mode3d));
  $('fit').addEventListener('click', () => setCamera(mode3d));

  /* ---------- 선택 ---------- */
  function pick(e) {
    if (!flat || !cam) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(p, cam);
    const wpp = cam.isPerspectiveCamera ? cam.position.distanceTo(ctl.target) * 2 * Math.tan(cam.fov * Math.PI / 360) / rect.height : (cam.top - cam.bottom) / cam.zoom / rect.height;
    rc.params.Line.threshold = wpp * 6;
    const objs = rows.filter(r => r.on && r.type !== 'hide').flatMap(r => [r.line, r.mark]).filter(o => o && o.visible);
    const hit = rc.intersectObjects(objs, false)[0];
    disposeObj(hl); hl = null;
    if (!hit) { $('info').textContent = '선택된 것이 없어요. 선이나 기구를 눌러 보세요.'; req(); return; }
    const r = hit.object.userData.row, t = TYPE[r.type], m = M();
    const hTxt = r.type === 'wall' ? `벽 높이 ${fmt(floorH)} m (층고)` : `높이 ${fmt(r.h, 2)} m`;
    const layerLen = r.L.ents.reduce((s, x) => s + x.len, 0) * m;
    if (hit.object.isInstancedMesh) {
      const k = r.L.marks[hit.instanceId];
      $('info').innerHTML = `<b>기구·블록</b> ${esc(k[2] || '이름 없음')} · 레이어 <b>${esc(r.L.name)}</b> · ${t.label} · ${hTxt}`;
    } else {
      const seg = Math.floor(hit.index / 2), ent = r.L.ents[r.L.segEnt[seg]];
      if (ent) {
        const sub = r.pos.subarray(ent.start * 6, (ent.start + ent.count) * 6);
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(sub, 3));
        hl = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffd400, depthTest: false }));
        hl.position.y = r.type === 'wall' ? 0 : r.h; hl.renderOrder = 10; scene.add(hl);
      }
      $('info').innerHTML = `레이어 <b>${esc(r.L.name)}</b> · ${t.label} · ${hTxt} · 이 선 길이 <b>${fmt((ent ? ent.len : 0) * m, 2)} m</b> · 레이어 전체 ${fmt(layerLen)} m`;
    }
    req();
  }

  /* ---------- 레이어 표 ---------- */
  const tbody = $('layers');
  function renderLayers() {
    const q = ($('search').value || '').trim().toLowerCase();
    $('search').hidden = rows.length <= 12;
    tbody.innerHTML = rows.map((r, i) => {
      if (q && !r.L.name.toLowerCase().includes(q)) return '';
      const t = TYPE[r.type], fixed = r.type === 'wall' || r.type === 'hide';
      return `<tr data-i="${i}"><td><input type="checkbox" data-f="on" ${r.on ? 'checked' : ''} ${r.type === 'hide' ? 'disabled' : ''} aria-label="${esc(r.L.name)} 표시"></td>
<td class="nm"><span class="cad-dot" style="background:${t.color || '#d5dade'}"></span>${esc(r.L.name)}<small>선 ${fmt(r.L.ents.length, 0)}개${r.L.marks.length ? ` · 기구 ${fmt(r.L.marks.length, 0)}개` : ''}${r.L.off ? ' · CAD에서 꺼진 레이어' : ''}</small></td>
<td><select data-f="type" aria-label="${esc(r.L.name)} 종류">${TYPES.map(o => `<option value="${o.id}" ${o.id === r.type ? 'selected' : ''}>${o.label}</option>`).join('')}</select></td>
<td>${fixed ? `<span class="hint">${r.type === 'wall' ? '층고' : '-'}</span>` : `<input type="number" data-f="h" min="0" max="50" step="0.1" value="${r.h}" aria-label="${esc(r.L.name)} 높이">`}</td></tr>`;
    }).join('');
  }
  tbody.addEventListener('change', e => {
    const tr = e.target.closest('tr[data-i]'); if (!tr) return;
    const r = rows[+tr.dataset.i], f = e.target.dataset.f;
    if (f === 'on') r.on = e.target.checked;
    else if (f === 'type') { r.type = e.target.value; if (TYPE[r.type].h != null) r.h = TYPE[r.type].h; r.on = r.type !== 'hide'; renderLayers(); }
    else if (f === 'h') { const v = parseFloat(e.target.value); if (Number.isFinite(v) && v >= 0 && v <= 50) r.h = v; }
    applyRow(r); renderSum();
  });
  $('search').addEventListener('input', renderLayers);
  $('unit').addEventListener('change', () => { unit = +$('unit').value; if (flat) { buildScene(); renderSum(); } });
  $('floor').addEventListener('change', () => { const v = parseFloat($('floor').value); if (Number.isFinite(v) && v >= 1 && v <= 30) { floorH = v; rows.forEach(r => { if (r.wall) applyRow(r); }); } });

  /* ---------- 합계 ---------- */
  function renderSum() {
    const m = M(), wires = rows.filter(r => TYPE[r.type].wire && r.on);
    const byType = {};
    const body = wires.map(r => { const len = r.L.ents.reduce((s, x) => s + x.len, 0) * m; byType[r.type] = (byType[r.type] || 0) + len; return `<tr><td>${esc(r.L.name)}</td><td>${TYPE[r.type].label}</td><td class="num">${fmt(len)} m</td></tr>`; }).join('');
    const total = Object.values(byType).reduce((a, b) => a + b, 0);
    const counts = {};
    rows.filter(r => r.on && r.type !== 'hide').forEach(r => r.L.marks.forEach(k => { const nm = k[2] || '이름 없음'; counts[nm] = (counts[nm] || 0) + 1; }));
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 12);
    $('sum').innerHTML = (wires.length ? `<table class="cad-table cad-sum"><thead><tr><th>레이어</th><th>종류</th><th class="num">선 길이</th></tr></thead><tbody>${body}</tbody>
<tfoot>${Object.entries(byType).map(([k, v]) => `<tr><td colspan="2">${TYPE[k].label} 합계</td><td class="num">${fmt(v)} m</td></tr>`).join('')}<tr><td colspan="2">전체</td><td class="num">${fmt(total)} m</td></tr></tfoot></table>`
      : '<p class="hint">배선 종류(전등·전열·동력·통신)로 정한 레이어가 없어요. 왼쪽 표에서 종류를 골라 주세요.</p>')
      + (top.length ? `<p class="hint" style="margin:14px 0 6px;font-weight:600;color:#4b5966">기구·블록 개수 (화면에 켜 둔 레이어)</p><table class="cad-table cad-sum"><tbody>${top.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${fmt(v, 0)}개</td></tr>`).join('')}</tbody></table>` : '');
  }

  return {
    open, // 테스트·외부 연결용
    destroy() { if (renderer) { clearScene(); ctl && ctl.dispose(); renderer.dispose(); renderer.domElement.remove(); renderer = null; } root.innerHTML = ''; },
    _state: () => ({ flat, rows, unit, span, ctr, mode3d }),
  };
}
