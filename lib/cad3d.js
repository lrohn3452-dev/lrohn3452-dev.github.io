// SAEMA-I CAD 도면 보기 v3: 2D 평면 도면(기본) + 3D 참고 보기 · DWG/DXF/PDF(벡터)
// 모드: full(단독) · embed(도면 분석 화면 안, 업로드 칸 없음) · view(QR 열람, 3D 위주)
// 사용: import('/lib/cad3d.js').then(m => m.mountCad3d(el))
import { parseDxf, fromDwgDatabase, flatten, CadError, guessLayer, cssColor } from './cad-parse.js?v=4';

const CATS = [
  { id: 'light', label: '전등 배선', color: '#e8901a', elec: true, h: 'ceil' },
  { id: 'power', label: '전열 배선', color: '#d6453a', elec: true, h: 0.3 },
  { id: 'motor', label: '동력·제어 배선', color: '#8e44ad', elec: true, h: 'ceil' },
  { id: 'tray', label: '케이블 트레이', color: '#7a5c2e', elec: true, h: 'ceil' },
  { id: 'inst', label: '계장·신호', color: '#0f8fa3', elec: true, h: 'ceil' },
  { id: 'ground', label: '접지', color: '#3f8f2f', elec: true, h: 0 },
  { id: 'comm', label: '통신·약전', color: '#2c7fd6', elec: true, h: 0.3 },
  { id: 'fire', label: '소방', color: '#d63384', elec: true, h: 'ceil' },
  { id: 'elec', label: '전기 기타', color: '#12937c', elec: true, h: 'ceil' },
  { id: 'wall', label: '벽' },
  { id: 'opening', label: '문·창' },
  { id: 'arch', label: '건축·기타' },
  { id: 'anno', label: '치수·문자' },
];
let autoWall = false;
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));
const SYMS = [
  { id: 'light', label: '조명', color: '#e8901a', h: 'ceil' },
  { id: 'outlet', label: '콘센트', color: '#d6453a', h: 0.3 },
  { id: 'switch', label: '스위치', color: '#1f9d55', h: 1.2 },
  { id: 'panel', label: '분전반·수배전반', color: '#5a3fc0', h: 1.5 },
  { id: 'ctrl', label: 'MCC·제어반', color: '#7b3fa0', h: 1.0 },
  { id: 'motor', label: '전동기·펌프', color: '#8e44ad', h: 0.5 },
  { id: 'inst', label: '계장 기기', color: '#0f8fa3', h: 1.2 },
  { id: 'ground', label: '접지', color: '#3f8f2f', h: 0 },
  { id: 'comm', label: '통신·약전', color: '#2c7fd6', h: 0.3 },
  { id: 'fire', label: '소방', color: '#d63384', h: 'ceil' },
  { id: 'other', label: '기타 기구', color: '#5f6b78', h: null },
];
const SYM = Object.fromEntries(SYMS.map(c => [c.id, c]));
const UNITS = { 1: ['inch', 0.0254], 2: ['feet', 0.3048], 4: ['mm', 0.001], 5: ['cm', 0.01], 6: ['m', 1] };
const KIND = { line: '선', poly: '폴리선', arc: '호', circle: '원', ellipse: '타원', spline: '스플라인', text: '글자', fill: '채움', hatch: '해치', insert: '블록', dim: '치수' };
const WIRE = new Set(['line', 'poly', 'arc', 'spline', 'ellipse']);
const FONT = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","Pretendard",sans-serif';
const MAX_MB = 50;

// 예전 버전 호환: 레이어 이름으로 분류 추정
export function guessType(name) { return guessLayer(name); }

function symIcon(id, c, z = 16) {
  const s = `stroke="${c}" stroke-width="1.6" fill="none"`;
  const body = {
    light: `<circle cx="8" cy="8" r="6" ${s}/><path d="M3.8 3.8l8.4 8.4M12.2 3.8l-8.4 8.4" ${s}/>`,
    outlet: `<circle cx="8" cy="8" r="6" ${s}/><path d="M6 5v6M10 5v6" ${s}/>`,
    switch: `<circle cx="8" cy="8" r="4.5" fill="${c}"/>`,
    panel: `<rect x="1.5" y="4.5" width="13" height="7" ${s}/><path d="M1.5 11.5h13v-7z" fill="${c}"/>`,
    comm: `<path d="M8 2.5L14 13H2z" ${s}/>`,
    fire: `<path d="M8 2l5.2 3v6L8 14l-5.2-3V5z" ${s}/><circle cx="8" cy="8" r="1.8" fill="${c}"/>`,
    ctrl: `<rect x="3" y="1.5" width="10" height="13" ${s}/><path d="M5.5 5h5M5.5 8h5M5.5 11h5" ${s}/>`,
    motor: `<circle cx="8" cy="8" r="6" ${s}/><path d="M5 11V5l3 4 3-4v6" ${s}/>`,
    inst: `<circle cx="8" cy="8" r="6" ${s}/><path d="M2 8h12" ${s}/>`,
    ground: `<path d="M8 2v6M3 8h10M5 11h6M7 14h2" ${s}/>`,
    other: `<rect x="3" y="3" width="10" height="10" ${s}/>`,
  }[id];
  return `<svg width="${z}" height="${z}" viewBox="0 0 16 16" aria-hidden="true">${body}</svg>`;
}

let styleDone = false;
function injectStyle() {
  if (styleDone) return; styleDone = true;
  const s = document.createElement('style');
  s.textContent = `
.cad-wrap{display:grid;gap:16px}
.cad-mode-embed [data-k=upcard],.cad-mode-view [data-k=upcard],.cad-mode-view .cad-top,.cad-mode-view .cad-grid2{display:none!important}
.cad-mode-embed .cad-top{grid-template-columns:1fr}
.cad-mode-view .cad-warn{font-size:12px;padding:10px 14px}
.cad-warn{display:flex;gap:12px;align-items:flex-start;background:#fff5ec;border:1px solid #f3d3b6;border-radius:10px;padding:14px 18px;font-size:12.5px;color:#7a4b2a;line-height:1.7}
.cad-warn b{color:#9a4f1c}
.cad-top{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,.55fr);gap:16px;align-items:stretch}
.cad-opts{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px}
.cad-opts label{display:block;font-size:11.5px;color:#5d6b78;font-weight:600;margin-bottom:5px}
.cad-opts select,.cad-opts input{width:100%;height:38px;padding:0 10px;font:inherit;font-size:13px}
.cad-viewcard{padding:0;overflow:hidden;container-type:inline-size}
.cad-tabs{display:flex;gap:2px;padding:10px 14px 0;border-bottom:1px solid #e9edf0}
.cad-tab{appearance:none;border:0;background:none;padding:10px 14px;font:inherit;font-size:13px;font-weight:600;color:#7a8794;border-bottom:2px solid transparent;margin-bottom:-1px;cursor:pointer}
.cad-tab[aria-selected=true]{color:#1f2d3a;border-bottom-color:#1f2d3a}
.cad-tab:disabled{cursor:default;opacity:.55}
.cad-bar{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center;padding:10px 14px;border-bottom:1px solid #eef0f2;font-size:12.5px;color:#4b5966}
.cad-bar [hidden]{display:none!important}
.cad-seg{display:inline-flex;border:1px solid #d9dfe4;border-radius:8px;overflow:hidden}
.cad-seg button{appearance:none;border:0;background:#fff;padding:6px 10px;font:inherit;font-size:12px;color:#5d6b78;cursor:pointer}
.cad-seg button[aria-pressed=true]{background:#1f2d3a;color:#fff}
.cad-chk{display:inline-flex;align-items:center;gap:6px;cursor:pointer;user-select:none;white-space:nowrap}
.cad-wrap input[type=checkbox]{appearance:auto;-webkit-appearance:checkbox;width:16px;height:16px;min-width:16px;margin:0;padding:0;flex:none;accent-color:#1f2d3a;box-shadow:none}
.cad-bar .small-button[aria-pressed=true]{background:#1f2d3a;color:#fff;border-color:#1f2d3a}
.cad-bar .grow{flex:1}
.cad-stage{display:grid;grid-template-columns:minmax(0,1fr) 250px}
.cad-view{position:relative;height:560px;background:#fbfcfd;touch-action:none;overflow:hidden}
.cad-view canvas{display:block;width:100%;height:100%;outline:none}
.cad-view .cad-c2{cursor:grab}.cad-view .cad-c2.measure{cursor:crosshair}
.cad-v3{position:absolute;inset:0}
.cad-v3[hidden],.cad-c2[hidden]{display:none}
.cad-labels{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.cad-labels span{position:absolute;transform:translate(-50%,-150%);background:#fff;color:#1f2a35;border:1.5px solid;border-radius:7px;padding:3px 8px 3px 18px;font-size:11.5px;font-weight:700;white-space:nowrap;box-shadow:0 2px 8px rgba(120,70,30,.12)}.cad-labels span::before{content:'';position:absolute;left:7px;top:50%;width:6px;height:6px;margin-top:-3px;border-radius:50%;background:var(--dot,#12b0d2)}
[data-k=v3]{background:#fff}
.cad-empty{position:absolute;inset:0;display:grid;place-items:center;text-align:center;color:#94a0ab;font-size:12.5px;padding:20px;pointer-events:none}
.cad-empty[hidden]{display:none}
.cad-leg{border-left:1px solid #eef0f2;padding:14px 16px;font-size:12px;color:#4b5966;overflow:auto;max-height:560px;background:#fff}
.cad-leg h4{margin:0 0 8px;font-size:11.5px;color:#7a8794;font-weight:700;letter-spacing:.02em}
.cad-leg ul{list-style:none;margin:0 0 14px;padding:0;display:grid;gap:6px}
.cad-leg li{display:grid;grid-template-columns:18px 1fr auto;gap:8px;align-items:center}
.cad-leg li small{color:#8a96a2;font-variant-numeric:tabular-nums;white-space:nowrap}
.cad-leg .ln{display:block;width:16px;height:3px;border-radius:2px}
.cad-leg .ln.gray{background:#b5bec7}
.cad-leg p{margin:0 0 10px;line-height:1.6;color:#7a8794;font-size:11.5px}
.cad-leg .note{background:#f5f7f9;border-radius:8px;padding:8px 10px;color:#5d6b78}
.cad-flag{padding:9px 16px;font-size:12px;color:#8a5a14;background:#fff8e8;border-bottom:1px solid #f4e3bd}
.cad-flag[hidden]{display:none}
.cad-flag button{appearance:none;border:0;background:none;color:#1f5fbf;font:inherit;font-size:12px;cursor:pointer;padding:0 0 0 8px;text-decoration:underline}
.cad-info{padding:12px 16px;font-size:12.5px;color:#4b5966;border-top:1px solid #eef0f2;min-height:44px;line-height:1.7}
.cad-info b{color:#24313d}
.cad-info .k{color:#8a96a2;margin-right:4px}
.cad-info .sep{color:#cfd6dc;margin:0 8px}
.cad-grid2{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px;align-items:start}
.cad-lbtns{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}
.cad-tablewrap{max-height:460px;overflow:auto;border:1px solid #eef0f2;border-radius:8px}
.cad-table{width:100%;border-collapse:collapse;font-size:12.5px}
.cad-table th{position:sticky;top:0;background:#f8f9fb;text-align:left;font-weight:600;color:#5d6b78;padding:8px;border-bottom:1px solid #e9edf0;white-space:nowrap;z-index:1}
.cad-table td{padding:6px 8px;border-bottom:1px solid #f1f3f5;vertical-align:middle}
.cad-table td.nm{max-width:220px;word-break:break-all}
.cad-table td.nm small{display:block;color:#98a3ad;font-size:11px}
.cad-table select{height:32px;font:inherit;font-size:12px;padding:0 6px;max-width:120px}
.cad-table input[type=number]{width:72px;height:32px;font:inherit;font-size:12px;padding:0 6px}
.cad-dot{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px;border:1px solid rgba(0,0,0,.08)}
.cad-sum td.num,.cad-sum th.num{text-align:right;font-variant-numeric:tabular-nums}
.cad-sum tfoot td{font-weight:700;border-top:1px solid #e3e7eb}
.cad-search{width:100%;height:36px;padding:0 10px;margin-bottom:10px;font:inherit;font-size:12.5px}
.cad-search[hidden]{display:none}
@media(max-width:1100px){.cad-top,.cad-grid2{grid-template-columns:1fr}}
@container (max-width:700px){.cad-stage{grid-template-columns:1fr}.cad-leg{border-left:0;border-top:1px solid #eef0f2;max-height:none}.cad-view{height:420px}}
@media(max-width:720px){.cad-view{height:420px}.cad-opts{grid-template-columns:1fr}}
`;
  document.head.appendChild(s);
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 1) => Number(n).toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });
const tick = () => new Promise(r => setTimeout(r, 30));
const VER = { AC1012: 'R13', AC1014: 'R14', AC1015: '2000', AC1018: '2004', AC1021: '2007', AC1024: '2010', AC1027: '2013', AC1032: '2018' };
const verName = v => (VER[v] ? `AutoCAD ${VER[v]} 형식` : v);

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
<div class="cad-wrap cad-mode-${opts.mode || 'full'}">
 <div class="cad-warn" role="note"><span class="info-icon">!</span><div><b>도면 기준 추정 위치입니다.</b> 실제 매립 위치는 시공 오차가 있을 수 있으니 작업 전 탐지기로 확인하고, 최종 판단은 전기기술자가 합니다. 3D 높이는 도면에 없어서 규칙으로 정한 가정값이에요.</div></div>
 <div class="cad-top">
  <div class="card" data-k="upcard"><div class="card-heading"><div><p class="overline">01 / CAD FILE</p><h3>CAD 도면 올리기</h3><p>DWG 또는 DXF 파일을 올리면 평면 도면으로 보여 주고, 전기 기호와 배선을 찾아 정리해요. 3D는 참고용으로 볼 수 있어요.</p></div><span class="outline-icon">▦</span></div>
   <label class="dropzone" data-k="drop"><span class="upload-symbol">↑</span><b>파일을 여기에 놓거나 <span>파일 선택</span></b><small>DWG, DXF, PDF · 최대 ${MAX_MB}MB</small><input type="file" data-k="file" accept=".dwg,.dxf,.pdf,application/pdf,application/acad,image/vnd.dwg,image/vnd.dxf"></label>
   <p class="draw-status" data-k="status" role="status" aria-live="polite">파일을 올리면 여기에서 진행 상태를 볼 수 있어요.</p>
   <p class="privacy-note">도면 파일은 이 브라우저 안에서 읽어요. QR코드에 3D 도면을 담을 때만 원본 파일이 저장소에 올라가요. DWG를 처음 열 때 읽기 도구(약 8MB)를 한 번 내려받아요.</p>
  </div>
  <div class="card"><div class="card-heading"><div><p class="overline">02 / SETTINGS</p><h3>기본 설정</h3><p>도면 단위와 층고를 맞춰 주세요. 바꾸면 바로 반영돼요.</p></div></div>
   <div class="cad-opts">
    <div><label for="cad-unit">도면 단위</label><select id="cad-unit" data-k="unit"><option value="4">mm</option><option value="5">cm</option><option value="6">m</option><option value="1">inch</option><option value="2">feet</option></select></div>
    <div><label for="cad-floor">층고 (m)</label><input id="cad-floor" data-k="floor" type="number" min="1" max="30" step="0.1" value="6"></div>
    <div><label for="cad-ceil">천장·트레이 배선 높이 (m)</label><input id="cad-ceil" data-k="ceil" type="number" min="0.5" max="30" step="0.1" value="5"></div>
    <div data-k="pdfScaleBox" hidden><label for="cad-pscale">PDF 도면 축척 (1:N)</label><input id="cad-pscale" data-k="pscale" type="number" min="1" max="5000" step="1" value="100"></div>
    <div data-k="pdfPageBox" hidden><label for="cad-ppage">PDF 페이지</label><select id="cad-ppage" data-k="ppage"></select></div>
   </div>
   <p class="hint" data-k="unitHint" style="margin-top:10px">도면에 단위 정보가 없으면 크기로 추정해요.</p>
  </div>
 </div>
 <div class="card cad-viewcard">
  <div class="cad-tabs" role="tablist">
   <button type="button" class="cad-tab" role="tab" data-tab="2d" aria-selected="true">2D 도면</button>
   <button type="button" class="cad-tab" role="tab" data-tab="3d" aria-selected="false" disabled>3D 보기 (참고)</button>
  </div>
  <div class="cad-bar">
   <span class="cad-seg" data-only="2d"><button type="button" data-k="mElec" aria-pressed="true">전기 강조</button><button type="button" data-k="mOrig" aria-pressed="false">원본 색</button></span>
   <label class="cad-chk"><input type="checkbox" data-k="labels" checked> 기호 이름 표시</label>
   <label class="cad-chk" data-only="3d" hidden><input type="checkbox" data-k="drops"> 입상선 표시</label>
   <span class="grow"></span>
   <button type="button" class="small-button" data-k="measure" data-only="2d" aria-pressed="false" disabled>거리 재기</button>
   <button type="button" class="small-button" data-k="fit" disabled>화면 맞춤</button>
  </div>
  <div class="cad-flag" data-k="flag" hidden></div>
  <div class="cad-stage">
   <div class="cad-view" data-k="view">
    <canvas class="cad-c2" data-k="c2" tabindex="0" aria-label="2D 도면"></canvas>
    <div class="cad-v3" data-k="v3" hidden></div>
    <div class="cad-labels" data-k="lab3" hidden></div>
    <div class="cad-empty" data-k="empty">도면을 올리면 여기에 평면 도면으로 표시돼요.<br>드래그로 이동, 휠이나 두 손가락으로 확대해요.</div>
   </div>
   <aside class="cad-leg" data-k="legend" aria-label="범례"><h4>범례</h4><p>도면을 올리면 찾은 전기 기호와 배선 종류가 여기에 나와요.</p></aside>
  </div>
  <div class="cad-info" data-k="info">선, 기호, 글자를 누르면 레이어와 종류, 길이가 여기에 나와요.</div>
 </div>
 <div class="cad-grid2">
  <div class="card"><div class="card-heading"><div><p class="overline">03 / LAYERS</p><h3>레이어</h3><p>레이어 이름으로 분류를 추정했어요. 회사마다 이름이 달라서 틀릴 수 있으니 확인하고 고쳐 주세요.</p></div></div>
   <div class="cad-lbtns"><button type="button" class="small-button" data-k="onlyE" disabled>전기 레이어만</button><button type="button" class="small-button" data-k="allOn" disabled>모두 켜기</button></div>
   <input type="search" class="cad-search" data-k="search" placeholder="레이어 이름 찾기" hidden>
   <div class="cad-tablewrap"><table class="cad-table"><thead><tr><th>표시</th><th>레이어</th><th>분류</th><th>3D 높이 (m)</th></tr></thead><tbody data-k="layers"><tr><td colspan="4" class="hint" style="padding:14px">도면을 올리면 레이어 목록이 나와요.</td></tr></tbody></table></div>
  </div>
  <div class="card"><div class="card-heading"><div><p class="overline">04 / SUMMARY</p><h3>배선 길이 합계</h3><p>켜 둔 전기 레이어에 그려진 배선 선 길이를 더한 값이에요. 기호 안의 선은 빼요.</p></div></div>
   <div data-k="sum"><p class="hint">도면을 올리면 계산돼요.</p></div>
   <p class="privacy-note">도면에 그려진 선 길이 기준이에요. 수직 입상·하강, 박스 안 여유분, 할증은 포함하지 않았어요. 물량 산출에 쓸 때는 따로 더해 주세요.</p>
  </div>
 </div>
</div>`;
  const $ = k => root.querySelector(`[data-k="${k}"]`);
  const say = (m, err) => { const s = $('status'); s.textContent = m; s.classList.toggle('error', !!err); if (opts.onSay) try { opts.onSay(m, !!err); } catch (e) { /* 무시 */ } };

  /* ---------- 상태 ---------- */
  let flat = null, rows = [], plen = null, org = [0, 0], unit = 4, floorH = 6, ceilH = 5, ceilAuto = true;
  let tab = '2d', mode = 'elec', showLabels = true, showDrops = false, measuring = false, busy = false, fileName = '';
  let srcKind = '', srcFile = null, pdfDoc = null, pdfPage = 1, pdfScale = 100, pendingState = null;
  const VIEW = opts.mode === 'view';
  let batches = [], fillB = [], sel = null, selPaths = [];
  let cx = 0, cy = 0, sc = 1, W = 0, H = 0, dpr = 1, need2 = false;
  let mA = null, mB = null, hoverP = null, snapP = null;
  let THREE = null, Orbit = null, dwgP = null, renderer = null, scene = null, cam = null, ctl = null, grp = null, dirty3 = true, need3 = false, pick3 = [], labels3 = [];
  const f = () => UNITS[unit][1];
  const view = $('view'), cv = $('c2'), v3 = $('v3'), lab3 = $('lab3');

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
  fileInput.addEventListener('change', () => { const fl = fileInput.files[0]; if (fl) open(fl); fileInput.value = ''; });
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('dragging'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('dragging'); }));
  drop.addEventListener('drop', e => { const fl = e.dataTransfer && e.dataTransfer.files[0]; if (fl) open(fl); });

  async function open(file, state) {
    if (busy) return false;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!['dwg', 'dxf', 'pdf'].includes(ext)) { say('DWG, DXF, PDF 파일만 2D·3D로 볼 수 있어요.', true); return false; }
    if (file.size > MAX_MB * 1048576) { say(`파일이 너무 커요 (${fmt(file.size / 1048576)}MB). ${MAX_MB}MB 이하로 올려 주세요.`, true); return false; }
    busy = true; fileName = file.name; pendingState = state || null; let ok = false;
    if (ext !== 'pdf') { pdfDoc = null; }
    $('pdfScaleBox').hidden = $('pdfPageBox').hidden = ext !== 'pdf';
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let raw;
      if (ext === 'pdf') {
        if (!opts.getPdf) throw new CadError('PDF 읽기 도구가 연결되지 않았어요.');
        say('PDF 도면의 선과 글자를 읽는 중…'); await tick();
        pdfDoc = await opts.getPdf(bytes.slice());
        pdfPage = pendingState && pendingState.pdfPage ? Math.min(pendingState.pdfPage, pdfDoc.numPages) : 1;
        pdfScale = pendingState && pendingState.pdfScale ? pendingState.pdfScale : 100;
        $('pscale').value = pdfScale;
        $('ppage').innerHTML = Array.from({ length: pdfDoc.numPages }, (_, i) => `<option value="${i + 1}">${i + 1} / ${pdfDoc.numPages} 페이지</option>`).join(''); $('ppage').value = String(pdfPage);
        const { parsePdf } = await import('./cad-pdf.js?v=3');
        raw = await parsePdf(pdfDoc, { page: pdfPage, scale: pdfScale });
      } else if (ext === 'dwg' || String.fromCharCode(...bytes.subarray(0, 4)) === 'AC10') {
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
      say('도면을 정리하는 중…'); await tick();
      const fl = flatten(raw);
      if (!fl.paths.length && !fl.texts.length && !fl.fills.length) throw new CadError(ext === 'dwg'
        ? '이 DWG에서 그릴 수 있는 선을 찾지 못했어요. 파일이 손상됐거나 읽기 어려운 버전일 수 있어요. CAD에서 DXF로 저장해서 올려 주세요.'
        : '도면에서 그릴 수 있는 선을 찾지 못했어요. 모델 공간에 그려진 도면인지 확인해 주세요.');
      srcKind = ext; srcFile = file;
      load(fl);
      if (pendingState) applyState(pendingState); pendingState = null;
      if (VIEW) setTab('3d');
      const nE = rows.filter(r => r.n && CAT[r.cat].elec).length, nS = fl.syms.filter(s => s.eff !== 'none').length;
      const pi = raw.pdfInfo;
      say(`${fileName}${pi ? ` · ${pi.page}/${pi.pages}페이지 · 축척 1:${pi.scale}${pi.ocg ? ' · PDF 레이어 사용' : ' · 레이어 정보가 없어 선 색깔로 나눴어요'}` : ''} · 레이어 ${rows.filter(r => r.n).length}개 (전기 ${nE}개) · 전기 기호 ${nS}개를 찾았어요.${fl.truncated || (pi && pi.truncated) ? ' 도면이 매우 커서 일부만 그렸어요.' : ''}`);
      ok = true;
      if (opts.onLoad) try { opts.onLoad(api); } catch (e) { console.error(e); }
    } catch (e) {
      console.error(e);
      say(e instanceof CadError ? e.message : ext === 'pdf' ? 'PDF 도면을 읽는 중 문제가 생겼어요. CAD에서 PDF로 바로 내보낸 파일인지 확인해 주세요.' : '도면을 읽는 중 문제가 생겼어요. CAD에서 DXF(ASCII)로 저장해서 다시 올려 주세요.', true);
      if (opts.onFail) try { opts.onFail(e); } catch (e2) { /* 무시 */ }
    } finally { busy = false; }
    return ok;
  }
  async function reparsePdf() {
    if (!pdfDoc || busy || !srcFile) return;
    const keep = getState();
    const pp = +$('ppage').value || 1, ps = Math.max(1, +$('pscale').value || 100);
    await open(srcFile, { ...keep, pdfPage: pp, pdfScale: ps, layers: [] });
  }
  $('ppage').addEventListener('change', reparsePdf);
  $('pscale').addEventListener('change', reparsePdf);

  /* ---------- 보기 설정 저장·복원 (QR 공유용) ---------- */
  function getState() {
    return { v: 1, unit, floorH, ceilH, ceilAuto, showDrops, showLabels, pdfPage, pdfScale,
      layers: rows.slice(0, 3000).map(r => [r.name, r.cat, r.vis ? 1 : 0, r.h == null ? null : r.h]) };
  }
  function applyState(s) {
    if (!s || !flat) return;
    if (UNITS[s.unit]) { unit = +s.unit; $('unit').value = String(unit); }
    if (s.floorH > 0) { floorH = +s.floorH; $('floor').value = floorH; }
    if (s.ceilH > 0) { ceilH = +s.ceilH; $('ceil').value = ceilH; }
    ceilAuto = s.ceilAuto !== false;
    if (typeof s.showDrops === 'boolean') { showDrops = s.showDrops; $('drops').checked = showDrops; }
    if (typeof s.showLabels === 'boolean') { showLabels = s.showLabels; $('labels').checked = showLabels; }
    const by = new Map((s.layers || []).map(a => [a[0], a]));
    rows.forEach(r => { const a = by.get(r.name); if (!a) return; if (CAT[a[1]]) r.cat = a[1]; r.vis = !!a[2]; r.h = a[3] == null ? null : +a[3]; });
    classify(); renderSum(); renderLegend();
  }
  function textItems() {
    if (!flat) return [];
    const k = f();
    return flat.texts.filter(t => rows[t.L] && rows[t.L].vis && t.str).map(t => ({ x: t.x * k, y: t.y * k, h: (t.h || 1) * k, rot: t.rot || 0, str: t.str, layer: rows[t.L].name, sym: t.sym >= 0 ? (flat.syms[t.sym].eff || flat.syms[t.sym].cls) : null }));
  }
  function symCounts() {
    const c = {}; if (!flat) return c;
    for (const s of flat.syms) if (s.eff && s.eff !== 'none' && rows[s.L].vis) c[s.eff] = (c[s.eff] || 0) + 1;
    return c;
  }
  function wireTotals() {
    if (!flat) return [];
    const by = wireLens(), k = f();
    return [...by.entries()].filter(([L]) => rows[L].vis).map(([L, len]) => ({ layer: rows[L].name, cat: rows[L].cat, label: CAT[rows[L].cat].label, m: len * k }));
  }
  async function snapshot2d() {
    if (!flat) return null;
    const prev = tab; if (tab !== '2d') setTab('2d');
    fit(flat.bulk); draw2();
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    if (prev !== '2d') setTab(prev);
    return blob ? { blob, w: cv.width, h: cv.height } : null;
  }

  function load(fl) {
    flat = fl; sel = null; selPaths = []; mA = mB = null; dirty3 = true; build3d.fitted = false;
    org = [(fl.bulk[0] + fl.bulk[2]) / 2, (fl.bulk[1] + fl.bulk[3]) / 2];
    const cnt = new Array(fl.layers.length).fill(0);
    for (const e of fl.ents) if (!e.nested) cnt[e.L]++;
    rows = fl.layers.map((l, i) => ({ name: l.name, cat: guessLayer(l.name), vis: !l.off, h: null, n: cnt[i], col: l.tc != null ? (0x1000000 | l.tc) : l.color }));
    // 배선 길이용: 경로마다 길이
    plen = new Float64Array(fl.paths.length);
    fl.paths.forEach((p, i) => { const a = p.pts; let s = 0; for (let j = 2; j < a.length; j += 2) s += Math.hypot(a[j] - a[j - 2], a[j + 1] - a[j - 1]); plen[i] = s; });
    unit = UNITS[fl.units] ? fl.units : 4; $('unit').value = String(unit);
    const w = (fl.bulk[2] - fl.bulk[0]), h = (fl.bulk[3] - fl.bulk[1]);
    $('unitHint').textContent = fl.unitsGuessed
      ? `도면에 단위 정보가 없어서 크기(가로 ${fmt(w, 0)} × 세로 ${fmt(h, 0)})를 보고 ${UNITS[unit][0]}로 추정했어요. 크기가 이상하면 바꿔 주세요.`
      : `도면에 적힌 단위(${UNITS[unit][0]})를 썼어요. 크기가 이상하면 바꿔 주세요.`;
    showLabels = fl.syms.length <= 400; $('labels').checked = showLabels;
    $('empty').hidden = true;
    ['fit', 'measure', 'onlyE', 'allOn'].forEach(k => { $(k).disabled = false; });
    root.querySelector('[data-tab="3d"]').disabled = false;
    renderFlag();
    classify();
    // 전기 레이어·기호가 하나도 없으면 회색뿐이라 원본 색으로 시작
    setMode(rows.some((r, i) => r.n && isE(i)) || fl.syms.some(s => s.eff !== 'none') ? 'elec' : 'orig');
    setTab('2d');
    resize(); fit(fl.bulk);
    info(null);
  }

  /* ---------- 분류·높이 ---------- */
  const isE = L => !!CAT[rows[L].cat].elec;
  const catH = c => (CAT[c].h === 'ceil' ? ceilH : (CAT[c].h || 0));
  const layerH = L => (isE(L) ? (rows[L].h ?? catH(rows[L].cat)) : 0);
  const symH = s => { const d = SYM[s.eff]; if (!d) return 0; if (d.h === 'ceil') return ceilH; if (d.h == null) return layerH(s.L); return d.h; };
  function effOf(s) {
    const c = rows[s.L].cat;
    if (c === 'wall' || c === 'opening' || c === 'anno') return 'none';
    if (s.cls !== 'other') return s.cls;
    return CAT[c].elec ? 'other' : 'none';
  }
  function classify() {
    snapIdx = null;
    for (const s of flat.syms) s.eff = effOf(s);
    buildBatches();
    renderLayers(); renderSum(); renderLegend();
    dirty3 = true; if (tab === '3d') build3d();
    req2();
  }
  function buildBatches() {
    const m = new Map(), fm = new Map(), ox = org[0], oy = org[1];
    flat.paths.forEach(p => {
      const eff = p.sym >= 0 ? flat.syms[p.sym].eff : 'none', hatch = p.kind === 'hatch';
      const k = `${p.L}|${p.col}|${eff}|${hatch ? 1 : 0}`;
      let b = m.get(k); if (!b) { b = { L: p.L, col: p.col, eff, hatch, path: new Path2D() }; m.set(k, b); }
      const a = p.pts; b.path.moveTo(a[0] - ox, a[1] - oy);
      for (let j = 2; j < a.length; j += 2) b.path.lineTo(a[j] - ox, a[j + 1] - oy);
    });
    flat.fills.forEach(fi => {
      const eff = fi.ent >= 0 && flat.ents[fi.ent].sym != null ? flat.syms[flat.ents[fi.ent].sym].eff : 'none';
      const k = `${fi.L}|${fi.col}|${eff}`;
      let b = fm.get(k); if (!b) { b = { L: fi.L, col: fi.col, eff, path: new Path2D() }; fm.set(k, b); }
      fi.pts.forEach((q, j) => (j ? b.path.lineTo(q[0] - ox, q[1] - oy) : b.path.moveTo(q[0] - ox, q[1] - oy))); b.path.closePath();
    });
    const rank = b => (b.eff !== 'none' ? 2 : isE(b.L) ? 1 : 0);
    batches = [...m.values()].sort((a, b) => rank(a) - rank(b));
    fillB = [...fm.values()].sort((a, b) => rank(a) - rank(b));
  }

  /* ---------- 2D 그리기 ---------- */
  function resize() {
    const r = view.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    if (renderer) { renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); req3(); }
    if (fitPending && flat && W > 20 && H > 20) { fitPending = false; fit(flat.bulk); }
    req2();
  }
  new ResizeObserver(() => resize()).observe(view);
  let fitPending = false;
  function fit(bb) {
    if (W <= 20 || H <= 20) { fitPending = true; return; }
    const bw = Math.max(bb[2] - bb[0], 1e-6), bh = Math.max(bb[3] - bb[1], 1e-6);
    sc = Math.min(W / bw, H / bh) * 0.9; cx = (bb[0] + bb[2]) / 2; cy = (bb[1] + bb[3]) / 2; req2();
  }
  function req2() { if (need2) return; need2 = true; requestAnimationFrame(draw2); }
  const toS = (x, y) => [W / 2 + (x - cx) * sc, H / 2 - (y - cy) * sc];
  const toW = (X, Y) => [cx + (X - W / 2) / sc, cy - (Y - H / 2) / sc];
  function stroke(b) {
    if (mode === 'orig') return [cssColor(b.col), 1];
    if (b.eff !== 'none') return [SYM[b.eff].color, 1.5];
    const c = rows[b.L].cat;
    if (CAT[c].elec) return [CAT[c].color, b.hatch ? 1 : 1.8];
    return [c === 'wall' ? '#8995a1' : c === 'opening' ? '#aab4be' : '#bcc4cc', 1];
  }
  function textColor(t) {
    if (mode === 'orig') return cssColor(t.col);
    if (t.sym >= 0 && flat.syms[t.sym].eff !== 'none') return SYM[flat.syms[t.sym].eff].color;
    const c = rows[t.L].cat; return CAT[c].elec ? CAT[c].color : '#8b96a1';
  }
  function draw2() {
    need2 = false;
    const ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#fbfcfd'; ctx.fillRect(0, 0, cv.width, cv.height);
    if (!flat || tab !== '2d') return;
    ctx.setTransform(dpr * sc, 0, 0, -dpr * sc, dpr * (W / 2 - (cx - org[0]) * sc), dpr * (H / 2 + (cy - org[1]) * sc));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const b of fillB) {
      if (!rows[b.L].vis) continue;
      const el = b.eff !== 'none' || isE(b.L);
      ctx.fillStyle = mode === 'orig' ? cssColor(b.col) : b.eff !== 'none' ? SYM[b.eff].color : el ? CAT[rows[b.L].cat].color : '#c3cad1';
      ctx.globalAlpha = mode === 'orig' ? 0.85 : el ? 0.85 : 0.35;
      ctx.fill(b.path, 'evenodd');
    }
    ctx.globalAlpha = 1;
    for (const b of batches) {
      if (!rows[b.L].vis) continue;
      const [c, w] = stroke(b); ctx.strokeStyle = c; ctx.lineWidth = w / sc; ctx.stroke(b.path);
    }
    if (selPaths.length) {
      ctx.strokeStyle = 'rgba(10,132,255,.9)'; ctx.lineWidth = 3.2 / sc; ctx.beginPath();
      for (const p of selPaths) { const a = p.pts; ctx.moveTo(a[0] - org[0], a[1] - org[1]); for (let j = 2; j < a.length; j += 2) ctx.lineTo(a[j] - org[0], a[j + 1] - org[1]); }
      ctx.stroke();
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawTexts(ctx);
    if (sel && sel.text) { const r = textBox(sel.text); if (r) { ctx.strokeStyle = 'rgba(10,132,255,.9)'; ctx.lineWidth = 2; ctx.beginPath(); r.forEach((q, i) => { const s = toS(q[0], q[1]); i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]); }); ctx.closePath(); ctx.stroke(); } }
    if (showLabels) drawBadges(ctx);
    drawMeasure(ctx);
  }
  function drawTexts(ctx) {
    let n = 0;
    for (const t of flat.texts) {
      if (!rows[t.L].vis) continue;
      const sh = t.h * sc; if (sh < 2.5) continue;
      const [X, Y] = toS(t.x, t.y), R = sh * (t.str.length * 1.2 + 4);
      if (X < -R || X > W + R || Y < -R || Y > H + R) continue;
      if (++n > 8000) break;
      ctx.save(); ctx.translate(X, Y); ctx.rotate(-t.rot); if (t.wf && t.wf !== 1) ctx.scale(t.wf, 1);
      ctx.font = `${sh * 1.15}px ${FONT}`; ctx.fillStyle = textColor(t);
      if (t.mtext || t.str.includes('\n')) {
        const ls = t.str.split('\n'), a = (t.attach || 1) - 1, col = a % 3, row = Math.floor(a / 3), lh = sh * 1.67, tot = lh * (ls.length - 1) + sh;
        ctx.textAlign = ['left', 'center', 'right'][col]; ctx.textBaseline = 'top';
        const y0 = row === 0 ? 0 : row === 1 ? -tot / 2 : -tot;
        ls.forEach((s, i) => ctx.fillText(s, 0, y0 + i * lh - sh * 0.12));
      } else {
        ctx.textAlign = t.ha === 1 || t.ha === 4 ? 'center' : t.ha === 2 ? 'right' : 'left';
        ctx.textBaseline = t.ha === 4 || t.va === 2 ? 'middle' : t.va === 3 ? 'top' : t.va === 1 ? 'bottom' : 'alphabetic';
        ctx.fillText(t.str, 0, 0);
      }
      ctx.restore();
    }
  }
  function drawBadges(ctx) {
    ctx.font = `600 11px ${FONT}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    let n = 0; const placed = [];
    const hitR = (x, y, w) => placed.some(r => x < r[0] + r[2] + 2 && x + w + 2 > r[0] && y < r[1] + 18 && y + 18 > r[1]);
    for (const s of flat.syms) {
      if (s.eff === 'none' || !rows[s.L].vis) continue;
      const b = flat.ents[s.ent].bb; const [X0, Y0] = toS(b[0], b[3]), [X1, Y1] = toS(b[2], b[1]);
      if (X1 < -60 || X0 > W + 60 || Y1 < -30 || Y0 > H + 30) continue;
      if (++n > 500) break;
      const d = SYM[s.eff], tw = ctx.measureText(d.label).width + 10;
      // 기호 네 모서리 중 겹치지 않는 곳에 붙임, 다 겹치면 생략
      const cand = [[X1 + 2, Y0 - 18], [X1 + 2, Y1 + 2], [X0 - tw - 2, Y0 - 18], [X0 - tw - 2, Y1 + 2]].filter(([x, y]) => !hitR(x, y, tw));
      const spot = cand.find(([x, y]) => x >= 0 && x + tw <= W && y >= 0 && y + 16 <= H) || cand[0];
      if (!spot) continue;
      const [x, y] = spot; placed.push([x, y, tw]);
      ctx.fillStyle = 'rgba(255,255,255,.93)'; ctx.strokeStyle = d.color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, tw, 16, 5) : ctx.rect(x, y, tw, 16); ctx.fill(); ctx.stroke();
      ctx.fillStyle = d.color; ctx.fillText(d.label, x + 5, y + 8.5);
    }
  }
  function drawMeasure(ctx) {
    if (!measuring) return;
    const pt = q => toS(q[0], q[1]);
    if (snapP) { const [X, Y] = pt(snapP); ctx.strokeStyle = '#0a84ff'; ctx.lineWidth = 1.5; ctx.strokeRect(X - 5, Y - 5, 10, 10); }
    const a = mA, b = mB || (mA ? (snapP || hoverP) : null);
    if (!a) return;
    const [X1, Y1] = pt(a); ctx.fillStyle = '#0a84ff'; ctx.beginPath(); ctx.arc(X1, Y1, 3.5, 0, 7); ctx.fill();
    if (!b) return;
    const [X2, Y2] = pt(b);
    ctx.strokeStyle = '#0a84ff'; ctx.lineWidth = 1.6; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(X1, Y1); ctx.lineTo(X2, Y2); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(X2, Y2, 3.5, 0, 7); ctx.fill();
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) * f(), lab = `${fmt(d, 2)} m`;
    ctx.font = `700 12px ${FONT}`; const tw = ctx.measureText(lab).width + 14, mx = (X1 + X2) / 2 - tw / 2, my = (Y1 + Y2) / 2 - 24;
    ctx.fillStyle = '#0a84ff'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(mx, my, tw, 20, 6) : ctx.rect(mx, my, tw, 20); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(lab, mx + 7, my + 10.5);
  }

  /* ---------- 2D 선택·측정 ---------- */
  function segD(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy;
    let t = l ? ((px - x1) * dx + (py - y1) * dy) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
  }
  const charW = s => { let w = 0; for (const ch of s) w += ch.charCodeAt(0) > 0x2e80 ? 1.05 : 0.62; return w; };
  function textBox(t) { // 대략적인 글자 영역 (월드 좌표 4점)
    const ls = t.str.split('\n'), w = t.h * (t.wf || 1) * Math.max(...ls.map(charW)), n = ls.length;
    let x0, y0, y1;
    if (t.mtext || n > 1) {
      const a = (t.attach || 1) - 1, col = a % 3, row = Math.floor(a / 3), tot = t.h * (1 + 1.67 * (n - 1));
      x0 = col === 0 ? 0 : col === 1 ? -w / 2 : -w; y1 = row === 0 ? 0 : row === 1 ? tot / 2 : tot; y0 = y1 - tot;
    } else {
      x0 = t.ha === 1 || t.ha === 4 ? -w / 2 : t.ha === 2 ? -w : 0;
      [y0, y1] = t.ha === 4 || t.va === 2 ? [-0.7 * t.h, 0.7 * t.h] : t.va === 3 ? [-1.2 * t.h, 0.2 * t.h] : [-0.25 * t.h, 1.15 * t.h];
    }
    const c = Math.cos(t.rot), s = Math.sin(t.rot);
    return [[x0, y0], [x0 + w, y0], [x0 + w, y1], [x0, y1]].map(([u, v]) => [t.x + u * c - v * s, t.y + u * s + v * c]);
  }
  function inPoly(x, y, P) { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) r = !r; } return r; }
  function pick2(X, Y) {
    const [wx, wy] = toW(X, Y), tol = 7 / sc, E = flat.ents;
    let best = null, ba = Infinity;
    for (const s of flat.syms) {
      if (s.eff === 'none' || !rows[s.L].vis) continue;
      const b = E[s.ent].bb;
      if (wx >= b[0] - tol && wx <= b[2] + tol && wy >= b[1] - tol && wy <= b[3] + tol) { const a = (b[2] - b[0]) * (b[3] - b[1]); if (a < ba) { ba = a; best = { sym: s }; } }
    }
    if (best) return best;
    let bd = tol, bp = null;
    for (const p of flat.paths) {
      if (!rows[p.L].vis) continue;
      const b = E[p.ent].bb; if (wx < b[0] - bd || wx > b[2] + bd || wy < b[1] - bd || wy > b[3] + bd) continue;
      const a = p.pts;
      for (let j = 2; j < a.length; j += 2) { const d = segD(wx, wy, a[j - 2], a[j - 1], a[j], a[j + 1]); if (d < bd) { bd = d; bp = p; } }
    }
    if (bp) return { ent: bp.ent };
    for (const t of flat.texts) { if (rows[t.L].vis && t.h * sc >= 2.5 && inPoly(wx, wy, textBox(t))) return { text: t }; }
    for (const fi of flat.fills) { if (rows[fi.L].vis && inPoly(wx, wy, fi.pts)) return { ent: fi.ent }; }
    return null;
  }
  // 스냅용 끝점 격자 (켜 둔 레이어 기준, 바뀌면 다시 만듦)
  let snapIdx = null;
  function buildSnap() {
    const xs = [], ys = [], b = flat.bulk, cell = Math.max(b[2] - b[0], b[3] - b[1], 1e-6) / 256, grid = new Map();
    const add = (x, y) => { const k = Math.floor(x / cell) + ',' + Math.floor(y / cell); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(xs.length); xs.push(x); ys.push(y); };
    for (const p of flat.paths) {
      if (!rows[p.L].vis || (p.ent >= 0 && flat.ents[p.ent].outlier)) continue;
      const a = p.pts, n = a.length;
      if (p.kind === 'line' || p.kind === 'poly' || p.kind === 'hatch') for (let j = 0; j < n; j += 2) add(a[j], a[j + 1]);
      else { add(a[0], a[1]); add(a[n - 2], a[n - 1]); }
    }
    for (const s of flat.syms) if (s.eff !== 'none' && rows[s.L].vis) add(s.x, s.y);
    snapIdx = { xs, ys, cell, grid };
  }
  function snap(X, Y) {
    if (!snapIdx) buildSnap();
    const [wx, wy] = toW(X, Y), tol = 10 / sc, { xs, ys, cell, grid } = snapIdx;
    const gx0 = Math.floor((wx - tol) / cell), gx1 = Math.floor((wx + tol) / cell), gy0 = Math.floor((wy - tol) / cell), gy1 = Math.floor((wy + tol) / cell);
    if ((gx1 - gx0 + 1) * (gy1 - gy0 + 1) > 4000) return null; // 너무 멀리서 보면 스냅 안 함
    let bd = tol, bp = null;
    for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
      const a = grid.get(gx + ',' + gy); if (!a) continue;
      for (const i of a) { const d = Math.hypot(xs[i] - wx, ys[i] - wy); if (d < bd) { bd = d; bp = [xs[i], ys[i]]; } }
    }
    return bp;
  }

  /* ---------- 정보 ---------- */
  const row = (k, v) => `<span class="k">${k}</span><b>${v}</b>`;
  function hText(L) { return isE(L) ? `${fmt(layerH(L), 1)} m (가정)` : '바닥 (0 m)'; }
  function info(hit) {
    sel = hit; selPaths = [];
    const el = $('info');
    if (!hit) { el.innerHTML = measuring ? '두 점을 차례로 누르면 거리를 재요. 선 끝점 가까이 가면 자동으로 붙어요. <b>Esc</b>로 다시 시작.' : '선, 기호, 글자를 누르면 레이어와 종류, 길이가 여기에 나와요.'; req2(); return; }
    const sep = '<span class="sep">|</span>', parts = [];
    if (hit.sym) {
      const s = hit.sym, d = SYM[s.eff];
      const words = s.words.filter(w => w && w !== s.block).slice(0, 3);
      parts.push(`<span class="cad-dot" style="background:${d.color}"></span>${row('기호', d.label)}`, row('블록', esc(s.block)), row('레이어', esc(rows[s.L].name)), row('분류', CAT[rows[s.L].cat].label), row('3D 높이', `${fmt(symH(s), 1)} m (가정)`));
      if (words.length) parts.push(row('글자', esc(words.join(', '))));
      if (!s.named) parts.push('<span class="k">블록 이름으로 종류를 알 수 없어 기타로 분류했어요</span>');
      selPaths = flat.paths.filter(p => p.ent === s.ent);
    } else if (hit.ent != null) {
      const e = flat.ents[hit.ent], L = e.L;
      parts.push(row('종류', e.kind === 'insert' ? `블록 (${esc(e.block || '')})` : e.kind === 'dim' ? '치수' : KIND[e.kind] || e.kind), row('레이어', esc(rows[L].name)), row('분류', CAT[rows[L].cat].label));
      if (WIRE.has(e.kind) || e.kind === 'circle') parts.push(row(e.kind === 'circle' ? '둘레' : '길이', `${fmt(e.len * f(), 2)} m`));
      if (isE(L)) parts.push(row('3D 높이', hText(L)));
      if (e.outlier) parts.push('<span class="k">원점에서 멀리 떨어진 요소</span>');
      selPaths = flat.paths.filter(p => p.ent === hit.ent);
    } else if (hit.text) {
      const t = hit.text;
      parts.push(row('글자', esc(t.str.replace(/\n/g, ' / '))), row('레이어', esc(rows[t.L].name)), row('분류', CAT[rows[t.L].cat].label), row('글자 높이', `${fmt(t.h * f() * 1000, 0)} mm`));
      if (t.sym >= 0 && flat.syms[t.sym].eff !== 'none') parts.push(row('속한 기호', SYM[flat.syms[t.sym].eff].label));
    } else if (hit.html) { el.innerHTML = hit.html; sel = null; req2(); return; }
    el.innerHTML = parts.join(sep);
    req2();
  }

  /* ---------- 2D 조작 ---------- */
  const ptrs = new Map(); let drag = null, pinch = null;
  const rel = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => {
    if (!flat) return;
    cv.setPointerCapture(e.pointerId); const p = rel(e); ptrs.set(e.pointerId, p);
    if (ptrs.size === 1) drag = { x: p[0], y: p[1], cx, cy, moved: false };
    else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()]; const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, w: toW(mid[0], mid[1]), s: sc }; if (drag) drag.moved = true;
    }
  });
  cv.addEventListener('pointermove', e => {
    if (!flat) return;
    const p = rel(e);
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, p);
    if (ptrs.size === 2 && pinch) {
      const [a, b] = [...ptrs.values()], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      sc = pinch.s * (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1) / pinch.d;
      cx = pinch.w[0] - (mid[0] - W / 2) / sc; cy = pinch.w[1] + (mid[1] - H / 2) / sc; req2(); return;
    }
    if (ptrs.size === 1 && drag) {
      const dx = p[0] - drag.x, dy = p[1] - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 4) { drag.moved = true; cv.style.cursor = 'grabbing'; }
      if (drag.moved) { cx = drag.cx - dx / sc; cy = drag.cy + dy / sc; req2(); return; }
    }
    if (measuring && ptrs.size === 0) { hoverP = toW(p[0], p[1]); snapP = snap(p[0], p[1]); req2(); }
  });
  const endPtr = e => {
    if (!ptrs.has(e.pointerId)) return;
    const p = rel(e); ptrs.delete(e.pointerId); cv.style.cursor = '';
    if (ptrs.size < 2) pinch = null;
    if (ptrs.size === 0 && drag) { const d = drag; drag = null; if (!d.moved && e.type === 'pointerup') click2(p[0], p[1]); }
  };
  cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
  cv.addEventListener('wheel', e => {
    if (!flat) return; e.preventDefault();
    const [X, Y] = rel(e), w = toW(X, Y), k = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
    sc *= k; cx = w[0] - (X - W / 2) / sc; cy = w[1] + (Y - H / 2) / sc; req2();
  }, { passive: false });
  cv.addEventListener('keydown', e => { if (e.key === 'Escape' && measuring) { mA = mB = null; info(null); } });
  function click2(X, Y) {
    if (measuring) {
      const q = snap(X, Y) || toW(X, Y);
      if (!mA || mB) { mA = q; mB = null; info({ html: '두 번째 점을 눌러 주세요.' }); }
      else {
        mB = q; const dx = (mB[0] - mA[0]) * f(), dy = (mB[1] - mA[1]) * f();
        info({ html: `${row('거리', `${fmt(Math.hypot(dx, dy), 2)} m`)}<span class="sep">|</span>${row('가로', `${fmt(Math.abs(dx), 2)} m`)}<span class="sep">|</span>${row('세로', `${fmt(Math.abs(dy), 2)} m`)}<span class="sep">|</span><span class="k">다시 누르면 새로 재요</span>` });
      }
      req2(); return;
    }
    info(pick2(X, Y));
  }

  /* ---------- 탭·툴바 ---------- */
  function setTab(t) {
    tab = t;
    root.querySelectorAll('.cad-tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    root.querySelectorAll('[data-only]').forEach(el => { el.hidden = el.dataset.only !== t; });
    cv.hidden = t !== '2d'; v3.hidden = t !== '3d'; lab3.hidden = t !== '3d' || !showLabels;
    if (t === '3d' && measuring) setMeasure(false);
    renderLegend(); info(null);
    if (t === '2d') req2(); else show3d();
  }
  root.querySelectorAll('.cad-tab').forEach(b => b.addEventListener('click', () => { if (!b.disabled && flat) setTab(b.dataset.tab); }));
  function setMode(m) { mode = m; $('mElec').setAttribute('aria-pressed', String(m === 'elec')); $('mOrig').setAttribute('aria-pressed', String(m === 'orig')); renderLegend(); req2(); }
  $('mElec').addEventListener('click', () => setMode('elec'));
  $('mOrig').addEventListener('click', () => setMode('orig'));
  $('labels').addEventListener('change', e => { showLabels = e.target.checked; lab3.hidden = tab !== '3d' || !showLabels; req2(); req3(); });
  $('drops').addEventListener('change', e => { showDrops = e.target.checked; dirty3 = true; build3d(); });
  function setMeasure(on) { measuring = on; mA = mB = snapP = hoverP = null; $('measure').setAttribute('aria-pressed', String(on)); cv.classList.toggle('measure', on); info(null); }
  $('measure').addEventListener('click', () => setMeasure(!measuring));
  $('fit').addEventListener('click', () => { if (!flat) return; if (tab === '2d') fit(flat.bulk); else fit3(); });
  $('unit').addEventListener('change', e => { unit = +e.target.value; renderSum(); renderLegend(); dirty3 = true; build3d(); info(null); });
  $('floor').addEventListener('change', e => { floorH = Math.max(1, +e.target.value || 6); if (ceilAuto) { ceilH = Math.max(0.5, +(floorH > 4 ? floorH - 1 : floorH - 0.2).toFixed(2)); $('ceil').value = ceilH; } renderLayers(); renderLegend(); dirty3 = true; build3d(); });
  $('ceil').addEventListener('change', e => { ceilAuto = false; ceilH = Math.max(0.5, +e.target.value || floorH - 0.2); renderLayers(); renderLegend(); dirty3 = true; build3d(); });

  function renderFlag() {
    const el = $('flag');
    if (!flat.outliers) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `도면 원점에서 멀리 떨어진 요소 ${flat.outliers}개가 있어요. 화면 맞춤에서는 뺐어요.<button type="button" data-a="list">목록</button><button type="button" data-a="full">전체 범위 보기</button>`;
    el.querySelector('[data-a=list]').addEventListener('click', () => {
      const L = flat.ents.filter(e => e.outlier).slice(0, 20).map(e => `${KIND[e.kind] || e.kind}${e.block ? ' ' + esc(e.block) : ''} · ${esc(rows[e.L].name)} · (${fmt(e.bb[0], 0)}, ${fmt(e.bb[1], 0)})`);
      info({ html: `<b>멀리 떨어진 요소</b><br>${L.join('<br>')}${flat.outliers > 20 ? '<br>…' : ''}` });
    });
    el.querySelector('[data-a=full]').addEventListener('click', () => { if (tab !== '2d') setTab('2d'); fit(flat.full); });
  }

  /* ---------- 레이어 표 ---------- */
  const tbody = $('layers'), search = $('search');
  function renderLayers() {
    if (!flat) return;
    const q = search.value.trim().toLowerCase();
    const list = rows.map((r, i) => i).filter(i => rows[i].n > 0)
      .sort((a, b) => (isE(b) - isE(a)) || rows[a].name.localeCompare(rows[b].name, 'ko'));
    search.hidden = list.length <= 12;
    tbody.innerHTML = list.filter(i => !q || rows[i].name.toLowerCase().includes(q)).map(i => {
      const r = rows[i], e = isE(i), dc = mode === 'orig' || !e ? cssColor(r.col) : CAT[r.cat].color;
      return `<tr data-i="${i}"><td><input type="checkbox" data-f="vis" ${r.vis ? 'checked' : ''} aria-label="${esc(r.name)} 표시"></td>
<td class="nm"><span class="cad-dot" style="background:${dc}"></span>${esc(r.name)}<small>개체 ${r.n.toLocaleString('ko-KR')}개</small></td>
<td><select data-f="cat" aria-label="${esc(r.name)} 분류">${CATS.map(c => `<option value="${c.id}" ${c.id === r.cat ? 'selected' : ''}>${c.label}</option>`).join('')}</select></td>
<td>${e ? `<input type="number" data-f="h" step="0.1" min="0" max="30" value="${r.h ?? ''}" placeholder="${fmt(catH(r.cat), 1)}" aria-label="${esc(r.name)} 높이">` : '<span class="hint">바닥</span>'}</td></tr>`;
    }).join('') || '<tr><td colspan="4" class="hint" style="padding:14px">맞는 레이어가 없어요.</td></tr>';
  }
  search.addEventListener('input', renderLayers);
  tbody.addEventListener('change', e => {
    const tr = e.target.closest('tr[data-i]'); if (!tr) return;
    const i = +tr.dataset.i, fld = e.target.dataset.f;
    if (fld === 'vis') { rows[i].vis = e.target.checked; snapIdx = null; renderSum(); renderLegend(); dirty3 = true; build3d(); req2(); }
    else if (fld === 'cat') { rows[i].cat = e.target.value; rows[i].h = null; classify(); }
    else if (fld === 'h') { const v = e.target.value.trim(); rows[i].h = v === '' ? null : Math.max(0, +v); renderLegend(); dirty3 = true; build3d(); }
  });
  $('onlyE').addEventListener('click', () => { snapIdx = null; rows.forEach((r, i) => { r.vis = isE(i); }); renderLayers(); renderSum(); renderLegend(); dirty3 = true; build3d(); req2(); });
  $('allOn').addEventListener('click', () => { snapIdx = null; rows.forEach(r => { r.vis = true; }); renderLayers(); renderSum(); renderLegend(); dirty3 = true; build3d(); req2(); });

  /* ---------- 배선 길이 합계 ---------- */
  function wireLens() {
    const by = new Map();
    flat.paths.forEach((p, i) => { if (p.sym >= 0 || !WIRE.has(p.kind) || !isE(p.L)) return; by.set(p.L, (by.get(p.L) || 0) + plen[i]); });
    return by;
  }
  function renderSum() {
    if (!flat) return;
    const by = wireLens(), list = [...by.entries()].filter(([L]) => rows[L].vis).sort((a, b) => b[1] - a[1]);
    if (!list.length) { $('sum').innerHTML = '<p class="hint">켜 둔 전기 레이어에 배선 선이 없어요. 레이어 분류를 확인해 주세요.</p>'; return; }
    let tot = 0; const byCat = new Map();
    const tr = list.map(([L, len]) => { const m = len * f(); tot += m; byCat.set(rows[L].cat, (byCat.get(rows[L].cat) || 0) + m); return `<tr><td class="nm"><span class="cad-dot" style="background:${CAT[rows[L].cat].color}"></span>${esc(rows[L].name)}</td><td>${CAT[rows[L].cat].label}</td><td class="num">${fmt(m, 1)} m</td></tr>`; }).join('');
    const cats = CATS.filter(c => byCat.has(c.id)).map(c => `${c.label} ${fmt(byCat.get(c.id), 1)} m`).join(' · ');
    $('sum').innerHTML = `<div class="cad-tablewrap"><table class="cad-table cad-sum"><thead><tr><th>레이어</th><th>분류</th><th class="num">길이</th></tr></thead><tbody>${tr}</tbody><tfoot><tr><td colspan="2">합계</td><td class="num">${fmt(tot, 1)} m</td></tr></tfoot></table></div><p class="hint" style="margin-top:8px">${cats}</p>`;
  }

  /* ---------- 범례 ---------- */
  function renderLegend() {
    const el = $('legend');
    if (!flat) return;
    const by = wireLens(), cats = CATS.filter(c => c.elec && [...by.keys()].some(L => rows[L].vis && rows[L].cat === c.id));
    const cnt = {}; for (const s of flat.syms) if (s.eff !== 'none' && rows[s.L].vis) cnt[s.eff] = (cnt[s.eff] || 0) + 1;
    const syms = SYMS.filter(d => cnt[d.id]);
    const hTxt = h => (h === 'ceil' ? `천장 ${fmt(ceilH, 1)} m` : h == null ? '레이어 높이' : `${fmt(h, 1)} m`);
    const catHt = c => { const L = rows.findIndex(r => r.cat === c.id && r.h != null); return L >= 0 ? '레이어별' : hTxt(c.h); };
    let h = '';
    h += `<h4>전기 기호 ${syms.reduce((a, d) => a + cnt[d.id], 0)}개</h4>`;
    h += syms.length ? `<ul>${syms.map(d => `<li>${symIcon(d.id, d.color)}<span>${d.label} <b>${cnt[d.id]}</b></span><small>${hTxt(d.h)}</small></li>`).join('')}</ul>` : '<p>블록 이름으로 찾은 전기 기호가 없어요.</p>';
    h += '<h4>배선 (색 = 종류)</h4>';
    if (tab === '2d' && mode === 'orig') h += '<p>원본 색 보기 중이라 선 색은 도면 그대로예요. 전기 강조로 바꾸면 아래 색으로 보여요.</p>';
    h += cats.length ? `<ul>${cats.map(c => `<li><span class="ln" style="background:${c.color}"></span><span>${c.label}</span><small>${catHt(c)}</small></li>`).join('')}</ul>` : '<p>전기 레이어로 분류된 배선이 없어요.</p>';
    h += `<ul><li><span class="ln gray"></span><span>${tab === '3d' ? '건축·기타 (바닥에 평면으로)' : '건축·기타 (벽, 문, 창, 치수)'}</span><small></small></li></ul>`;
    h += `<p class="note">오른쪽 숫자는 3D 높이예요. 높이는 도면에 없어서 규칙으로 정한 값이에요. 레이어 표에서 바꿀 수 있어요.</p>`;
    if (tab === '3d') h += `<p>${autoWall ? "'벽' 레이어가 없어서 건축 선(직선)을 벽으로 세웠어요. 높이 " + fmt(Math.min(floorH, ceilH || floorH), 1) + ' m(천장 높이). 레이어 표에서 분류를 바꾸면 고칠 수 있어요.' : "벽은 '벽' 레이어만 두께 0.2 m, 높이 " + fmt(Math.min(floorH, ceilH || floorH), 1) + ' m(천장 높이)로 세웠어요.'}${showDrops ? ' 입상선은 배선 끝이 기호에서 0.3 m 안에 있을 때만 그려요.' : ''}</p>`;
    el.innerHTML = h;
  }

  /* ---------- 3D (참고) ---------- */
  async function show3d() {
    try {
      if (!THREE) { info({ html: '3D 도구를 불러오는 중…' }); await loadThree(); }
      if (!renderer) init3();
      if (dirty3) build3d(true);
      resize(); req3(); info(null);
    } catch (e) { console.error(e); info({ html: '3D 보기를 불러오지 못했어요. 2D 도면은 그대로 쓸 수 있어요.' }); }
  }
  function init3() {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0xffffff, 0); // 배경은 v3의 밝은 그라데이션(CSS)
    v3.appendChild(renderer.domElement);
    scene = new THREE.Scene();
    cam = new THREE.PerspectiveCamera(45, 1, 0.05, 5000);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xf1e4d8, 1.9));
    const dl = new THREE.DirectionalLight(0xffffff, 1.4); dl.position.set(-3, 8, 5); scene.add(dl);
    const dl2 = new THREE.DirectionalLight(0xfff1e6, 0.6); dl2.position.set(6, 4, -5); scene.add(dl2);
    ctl = new Orbit(cam, renderer.domElement); ctl.enableDamping = true; ctl.dampingFactor = 0.12; ctl.screenSpacePanning = true;
    ctl.addEventListener('change', req3);
    let down = null;
    renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    renderer.domElement.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) click3(e); down = null; });
  }
  function req3() {
    if (need3 || !renderer || tab !== '3d') return; need3 = true;
    requestAnimationFrame(() => { need3 = false; const moving = ctl.update(); renderer.render(scene, cam); placeLabels(); if (moving) req3(); });
  }
  function dispose(o) { o.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => m.dispose()); }); }
  let span3 = 10;
  function build3d(force) {
    if (!renderer || !flat || (tab !== '3d' && !force)) return;
    dirty3 = false;
    if (grp) { scene.remove(grp); dispose(grp); }
    grp = new THREE.Group(); scene.add(grp); pick3 = [];
    const k = f(), ox = org[0], oy = org[1];
    const X = x => (x - ox) * k, Z = y => -(y - oy) * k;
    span3 = Math.max(flat.bulk[2] - flat.bulk[0], flat.bulk[3] - flat.bulk[1]) * k || 10;
    const gArch = [], gWall = [], wallQ = [], wallTop = [], wire = new Map(), ends = [];
    // '벽' 레이어가 없으면 건축 레이어의 직선(블록·해치 제외, 0.3 m 이상)을 벽으로 세움
    autoWall = !flat.paths.some(p => rows[p.L].vis && rows[p.L].cat === 'wall');
    flat.paths.forEach((p, pi) => {
      const r = rows[p.L]; if (!r.vis || p.ent >= 0 && flat.ents[p.ent].outlier) return;
      if (p.sym >= 0 && flat.syms[p.sym].eff !== 'none') return; // 기호는 3D 모양으로
      const a = p.pts, cat = r.cat;
      if (CAT[cat].elec) {
        if (p.kind === 'hatch') return;
        const h = layerH(p.L); let w = wire.get(cat); if (!w) { w = { seg: [], rib: [], own: [] }; wire.set(cat, w); }
        const rw = Math.min(0.06, Math.max(0.012, span3 * 0.0016)) / 2;
        for (let j = 2; j < a.length; j += 2) {
          const x1 = X(a[j - 2]), z1 = Z(a[j - 1]), x2 = X(a[j]), z2 = Z(a[j + 1]);
          w.seg.push(x1, h, z1, x2, h, z2); w.own.push(pi);
          const L = Math.hypot(x2 - x1, z2 - z1) || 1, nx = -(z2 - z1) / L * rw, nz = (x2 - x1) / L * rw;
          w.rib.push(x1 + nx, h, z1 + nz, x2 + nx, h, z2 + nz, x2 - nx, h, z2 - nz, x1 + nx, h, z1 + nz, x2 - nx, h, z2 - nz, x1 - nx, h, z1 - nz);
        }
        if (WIRE.has(p.kind)) ends.push([a[0], a[1], h, cat], [a[a.length - 2], a[a.length - 1], h, cat]);
        return;
      }
      if (cat === 'anno') return;
      const asWall = cat === 'wall' || autoWall && cat === 'arch' && p.sym < 0 && (p.kind === 'line' || p.kind === 'poly');
      const dst = asWall ? gWall : gArch;
      for (let j = 2; j < a.length; j += 2) {
        const x1 = X(a[j - 2]), z1 = Z(a[j - 1]), x2 = X(a[j]), z2 = Z(a[j + 1]);
        dst.push(x1, 0.002, z1, x2, 0.002, z2);
        if (asWall && (cat === 'wall' ? (x1 !== x2 || z1 !== z2) : Math.hypot(x2 - x1, z2 - z1) >= 0.3)) {
          wallQ.push(x1, 0, z1, x2, 0, z2, x2, floorH, z2, x1, 0, z1, x2, floorH, z2, x1, floorH, z1);
          wallTop.push(x1, floorH, z1, x2, floorH, z2);
        }
      }
    });
    const lines = (arr, color, opacity = 1) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const o = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity })); grp.add(o); return o;
    };
    // 바닥 기준면
    const gs = Math.ceil(span3 * 1.6), grid = new THREE.GridHelper(gs, Math.min(80, Math.max(8, Math.round(gs))), 0xcfd5da, 0xe3e7ea); grid.position.y = -0.17; grid.material.transparent = true; grid.material.opacity = 1; grp.add(grid);
    { const fl = new THREE.Mesh(new THREE.PlaneGeometry(gs, gs), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); fl.rotation.x = -Math.PI / 2; fl.position.y = -0.18; grp.add(fl); }
    if (gArch.length) lines(gArch, 0xaab4be);
    if (gWall.length && !wallTop.length) lines(gWall, 0xd67b42, 0.95);
    if (wallTop.length) {
      // 벽: 두께 0.2 m 상자 (반투명) + 청록 모서리선
      const T = autoWall ? 0.12 : 0.2, Hh = Math.min(floorH, ceilH || floorH), segs = []; // 천장 높이까지만 세워 조명이 벽 윗선에 맞게
      for (let j = 0; j < wallTop.length; j += 6) { const x1 = wallTop[j], z1 = wallTop[j + 2], x2 = wallTop[j + 3], z2 = wallTop[j + 5], L = Math.hypot(x2 - x1, z2 - z1); if (L >= 0.05) segs.push([x1, z1, x2, z2, L]); }
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xf3a46c, emissive: 0xe9894e, emissiveIntensity: 0.12, transparent: true, opacity: autoWall ? 0.1 : 0.15, roughness: 0.4, metalness: 0, depthWrite: false }), segs.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3(), edges = [];
      let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
      segs.forEach(([x1, z1, x2, z2, L], i) => {
        const ux = (x2 - x1) / L, uz = (z2 - z1) / L;
        pos.set((x1 + x2) / 2, Hh / 2, (z1 + z2) / 2); q.setFromAxisAngle(up, -Math.atan2(uz, ux)); sc.set(L + T, Hh, T); m.compose(pos, q, sc); im.setMatrixAt(i, m);
        const nx = -uz * T / 2, nz = ux * T / 2, ex = ux * T / 2, ez = uz * T / 2;
        const c = [[x1 - ex + nx, z1 - ez + nz], [x2 + ex + nx, z2 + ez + nz], [x2 + ex - nx, z2 + ez - nz], [x1 - ex - nx, z1 - ez - nz]];
        for (const y of [0, Hh]) for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4]; edges.push(a[0], y, a[1], b[0], y, b[1]); }
        for (const a of c) { if (!autoWall) edges.push(a[0], 0, a[1], a[0], Hh, a[1]); bx0 = Math.min(bx0, a[0]); bx1 = Math.max(bx1, a[0]); bz0 = Math.min(bz0, a[1]); bz1 = Math.max(bz1, a[1]); }
      });
      grp.add(im); lines(edges, 0xd67b42, autoWall ? 0.3 : 0.5);
      // 바닥판: 건물 둘레보다 조금 넓게, 두께 0.15 m
      if (isFinite(bx0)) {
        const pad = 0.6, sw = bx1 - bx0 + pad * 2, sd = bz1 - bz0 + pad * 2, slab = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.15, sd), new THREE.MeshStandardMaterial({ color: 0xfffaf6, roughness: 0.7 }));
        slab.position.set((bx0 + bx1) / 2, -0.08, (bz0 + bz1) / 2); grp.add(slab);
        const sx0 = bx0 - pad, sx1 = bx1 + pad, sz0 = bz0 - pad, sz1 = bz1 + pad, se = [];
        for (const y of [0, -0.15]) se.push(sx0, y, sz0, sx1, y, sz0, sx1, y, sz0, sx1, y, sz1, sx1, y, sz1, sx0, y, sz1, sx0, y, sz1, sx0, y, sz0);
        for (const [x, z] of [[sx0, sz0], [sx1, sz0], [sx1, sz1], [sx0, sz1]]) se.push(x, 0, z, x, -0.15, z);
        lines(se, 0xe7b48d, 0.8);
      }
    }
    for (const [cat, w] of wire) {
      const col = new THREE.Color(CAT[cat].color);
      const o = lines(w.seg, col); o.userData.own = w.own; pick3.push(o);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(w.rib, 3));
      grp.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })));
    }
    // 기호: 종류별 모양
    const ks = Math.min(8, Math.max(1, span3 / 25));
    const geo = {
      light: () => new THREE.CylinderGeometry(0.17, 0.17, 0.04, 24),
      outlet: () => new THREE.BoxGeometry(0.12, 0.12, 0.06),
      switch: () => new THREE.BoxGeometry(0.08, 0.12, 0.04),
      panel: () => new THREE.BoxGeometry(0.6, 0.75, 0.15),
      comm: () => new THREE.OctahedronGeometry(0.08),
      fire: () => new THREE.CylinderGeometry(0.08, 0.12, 0.06, 20),
      ctrl: () => new THREE.BoxGeometry(0.8, 1.9, 0.5),
      motor: () => new THREE.CylinderGeometry(0.22, 0.22, 0.5, 20),
      inst: () => new THREE.SphereGeometry(0.1, 16, 12),
      ground: () => new THREE.ConeGeometry(0.1, 0.2, 12),
      other: () => new THREE.SphereGeometry(0.07, 16, 12),
    };
    const groups = {}; for (const s of flat.syms) if (s.eff !== 'none' && rows[s.L].vis && !flat.ents[s.ent].outlier) (groups[s.eff] = groups[s.eff] || []).push(s);
    labels3 = []; lab3.innerHTML = '';
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sv = new THREE.Vector3(ks, ks, ks);
    for (const id in groups) {
      const list = groups[id], d = SYM[id];
      const rad = id === 'panel' || id === 'ctrl' ? 0.34 : id === 'motor' ? 0.28 : 0.21;
      const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(rad, 24, 16), new THREE.MeshStandardMaterial({ color: d.color, emissive: d.color, emissiveIntensity: 0.28, roughness: 0.35, metalness: 0.05 }), list.length);
      const stem = [];
      list.forEach((s, i) => {
        const b = flat.ents[s.ent].bb, px = (b[0] + b[2]) / 2, py = (b[1] + b[3]) / 2;
        let h = symH(s); if (id === 'light' || id === 'fire') h -= 0.03 * ks;
        v.set(X(px), h, Z(py)); q.setFromAxisAngle(up, s.rot); m4.compose(v, q, sv); mesh.setMatrixAt(i, m4);
        if (h > 0.05) stem.push(X(px), 0, Z(py), X(px), h, Z(py));
        if (labels3.length < 400) { const sp = document.createElement('span'); sp.textContent = d.label; sp.style.borderColor = d.color; sp.style.setProperty('--dot', d.color); lab3.appendChild(sp); labels3.push({ el: sp, p: new THREE.Vector3(X(px), h, Z(py)) }); }
      });
      mesh.userData.syms = list; grp.add(mesh); pick3.push(mesh);
      if (stem.length) lines(stem, new THREE.Color(d.color), 0.55);
    }
    // 입상선: 배선 끝이 기호에서 0.3 m 안일 때만
    if (showDrops) {
      const cell = 1 / k, hash = new Map();
      ends.forEach((e, i) => { const key = `${Math.floor(e[0] / cell)},${Math.floor(e[1] / cell)}`; (hash.get(key) || hash.set(key, []).get(key)).push(i); });
      const drop = new Map(), lim = 0.3 / k;
      for (const id in groups) {
        if (id === 'light' || id === 'fire') continue;
        for (const s of groups[id]) {
          const b = flat.ents[s.ent].bb, hs = symH(s), px = (b[0] + b[2]) / 2, py = (b[1] + b[3]) / 2, done = new Set();
          const gx0 = Math.floor((b[0] - lim) / cell), gx1 = Math.floor((b[2] + lim) / cell), gy0 = Math.floor((b[1] - lim) / cell), gy1 = Math.floor((b[3] + lim) / cell);
          for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) for (const i of (hash.get(`${gx},${gy}`) || [])) {
            const e = ends[i], dx = Math.max(b[0] - e[0], 0, e[0] - b[2]), dy = Math.max(b[1] - e[1], 0, e[1] - b[3]);
            if (Math.hypot(dx, dy) > lim || Math.abs(e[2] - hs) < 0.05 || done.has(e[2])) continue;
            done.add(e[2]); const arr = drop.get(e[3]) || drop.set(e[3], []).get(e[3]);
            arr.push(X(px), e[2], Z(py), X(px), hs, Z(py));
          }
        }
      }
      for (const [cat, arr] of drop) lines(arr, new THREE.Color(CAT[cat].color));
    }
    lab3.hidden = tab !== '3d' || !showLabels;
    if (!build3d.fitted) { fit3(); build3d.fitted = true; }
    renderLegend(); req3();
  }
  function fit3() {
    if (!cam) return;
    cam.near = Math.max(0.01, span3 / 2000); cam.far = span3 * 60; cam.updateProjectionMatrix();
    const k = f(), bw = (flat.bulk[2] - flat.bulk[0]) * k, bh = (flat.bulk[3] - flat.bulk[1]) * k;
    const r = Math.hypot(bw, bh, floorH) / 2, fov = cam.fov * Math.PI / 360, asp = Math.min(1, W / H || 1);
    const dist = r / Math.sin(fov) / asp * 0.82, d = new THREE.Vector3(-0.42, 0.75, 0.8).normalize().multiplyScalar(dist);
    cam.position.set(d.x, d.y + floorH * 0.25, d.z); ctl.target.set(0, floorH * 0.25, 0); ctl.update(); req3();
  }
  function placeLabels() {
    if (lab3.hidden || !labels3.length) return;
    const v = new THREE.Vector3(), placed = [];
    // 카메라에 가까운 것부터, 겹치는 이름표는 숨김
    const order = labels3.map(l => { v.copy(l.p).project(cam); return { l, x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, z: v.z }; }).sort((a, b) => a.z - b.z);
    for (const o of order) {
      const w = o.l.el.textContent.length * 12 + 14, x0 = o.x - w / 2, y0 = o.y - 26;
      const off = o.z > 1 || o.x < -20 || o.x > W + 20 || o.y < -20 || o.y > H + 20;
      if (off || placed.some(r => x0 < r[0] + r[2] && x0 + w > r[0] && y0 < r[1] + 20 && y0 + 20 > r[1])) { o.l.el.style.display = 'none'; continue; }
      placed.push([x0, y0, w]);
      o.l.el.style.display = ''; o.l.el.style.left = `${o.x}px`; o.l.el.style.top = `${o.y}px`;
    }
  }
  function click3(e) {
    const r = renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster(); ray.params.Line.threshold = Math.max(0.03, span3 * 0.004);
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), cam);
    const hit = ray.intersectObjects(pick3, false)[0];
    if (!hit) { info(null); return; }
    if (hit.object.isInstancedMesh) { info({ sym: hit.object.userData.syms[hit.instanceId] }); return; }
    const p = flat.paths[hit.object.userData.own[Math.floor(hit.index / 2)]]; info({ ent: p.ent });
  }

  // 테스트·연동용
  const api = { open, getState, applyState, textItems, symCounts, wireTotals, snapshot2d, has: () => !!flat, kind: () => srcKind, file: () => srcFile, name: () => fileName,
    get state() { return { flat, rows, tab, mode, unit, ceilH, floorH }; }, setTab, setMode, setMeasure, fit: () => fit(flat.bulk), pick2, click2, toS, toW, info, say };
  return api;
}
