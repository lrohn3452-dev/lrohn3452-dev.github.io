/* SAEMA-I AI 도면 분석 대시보드
   - 도면을 올리면 power-ui.js가 보내는 'saema:power' 이벤트(앱 계산 엔진 결과)로 즉시 한눈에 보기 화면을 그림
   - 사용자가 'AI 분석' 버튼을 누를 때만 /api/ai 로 보냄. 보내는 것은 계산 결과(회로 이름·용량·전류·차단기·전선·판정)뿐이고,
     도면 글자·파일 이름·이미지는 보내지 않음 (도면 원본은 브라우저 밖으로 나가지 않음)
   - 원칙(기획서 5장): 수치는 계산 엔진 값만 씀. AI는 해석·설명·점검만. AI 키가 없으면 엔진 결과만 보여 주고 그 사실을 표시 */
import { askAi, explain } from './ai-client.js?v=2';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 1) => n == null || !isFinite(n) ? '–' : Number((+n).toFixed(d)).toLocaleString('ko-KR');
const KIND = { motor: ['전동기', '#d67b42'], light: ['조명', '#e8b04a'], general: ['일반·전열', '#5b8db8'] };

// Pro 체험(lib/plan.js): AI 분석은 Pro 기능이라 체험 횟수를 씁니다. plan.js가 없으면 제한 없이 동작
const proLeft = () => { const P = window.SAEMA_PLAN; if (!P) return ''; const s = P.status(); return s.left > 0 ? ` · PRO ${s.active ? '체험 중 ' : '체험 '}${s.left}회 남음` : ' · PRO'; };
const aiLabel = () => (ai ? 'AI 분석 다시 하기' : 'AI 분석 하기') + proLeft();
let box, S = null, ai = null, aiState = 'idle', aiWhy = '', aiNote = '', lastSig = '', noKey = false;

window.addEventListener('saema:plan', () => { if (aiState === 'locked' && window.SAEMA_PLAN && window.SAEMA_PLAN.status().left > 0) aiState = 'idle'; if (box && aiState !== 'busy') refreshAi(); });

export function mountBoard(target) {
  box = target; if (!box) return;
  injectStyle();
  window.addEventListener('saema:power', e => { S = e.detail; draw(); schedule(); });
  box.addEventListener('click', e => {
    if (e.target.closest('[data-ab=ai]')) runAi(true);
    if (e.target.closest('[data-ab=rep]')) report();
    const j = e.target.closest('[data-ab=jump]'); if (j) { const c = document.getElementById('powerCard'); c && c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
}

function rowsOf() { return (S && S.rows || []).filter(r => r.state === 'ok' || r.state === 'bad' || r.state === 'range'); }

function checks() {
  const out = [], R = rowsOf();
  R.forEach(r => {
    if (r.state === 'bad') out.push({ level: '위험', title: `${r.name}: 도면 차단기·전선이 부하에 맞지 않아요`, detail: `부하전류 ${fmt(r.I)}A${r.In ? `, 차단기 ${r.In}A` : ''}${r.A ? `, 전선 ${r.A}sq` : ''} 기준으로 보호 조건(KEC 212.4.1)을 만족하지 않아요.` });
    else if (r.state === 'range') out.push({ level: '주의', title: `${r.name}: 계산 범위를 벗어났어요`, detail: '표준 차단기·전선 범위를 넘는 부하예요. 설계값을 따로 확인하세요.' });
    if (r.vd != null && r.vdLim != null && r.vd > r.vdLim) out.push({ level: '주의', title: `${r.name}: 전압강하 ${fmt(r.vd, 2)}%`, detail: `비교 기준 ${r.vdLim}%를 넘어요(KEC 232.3.9). 전선 굵기나 길이를 확인하세요.` });
  });
  const none = R.filter(r => r.src === 'none').length, part = R.filter(r => r.src === 'part').length;
  if (none) out.push({ level: '확인', title: `도면에 차단기·전선이 없는 회로 ${none}개`, detail: '이 회로들은 앱 추천값만 있어 적합 여부를 판정하지 않았어요. 부하표나 단선도에서 값을 확인하세요.' });
  if (part) out.push({ level: '확인', title: `차단기나 전선 중 하나만 적힌 회로 ${part}개`, detail: '적힌 값만 검토했어요. 빠진 값을 확인하세요.' });
  if (S && S.decl && S.decl.off > 15) out.push({ level: '주의', title: `도면 합계(${fmt(S.decl.kw)}kW)와 찾은 부하가 ${fmt(S.decl.off, 0)}% 달라요`, detail: '빠진 부하나 중복을 원본에서 확인하세요.' });
  if (S && S.tr && S.x && S.x.need && S.x.need > S.tr) out.push({ level: '위험', title: `필요 용량 ${fmt(S.x.need)}kVA > 도면 변압기 ${S.tr}kVA`, detail: '수용률·여유율 가정을 확인하고 변압기 용량을 검토하세요.' });
  return out;
}

function draw() {
  const R = rowsOf();
  box.hidden = !R.length; if (!R.length) return;
  const by = {}; R.forEach(r => { const k = KIND[r.kind] ? r.kind : 'general'; by[k] = (by[k] || 0) + (r.Pin || 0); });
  const kw = S.kw || 0, ok = S.ok || 0, bad = S.bad || 0, unrev = S.unrev || 0;
  const top = [...R].sort((a, b) => (b.Pin || 0) - (a.Pin || 0)).slice(0, 8), maxP = Math.max(...top.map(r => r.Pin || 0), 1);
  const C = checks(), cnt = l => C.filter(c => c.level === l).length;
  const x = S.x || {};
  const trTile = S.tr ? `<b>${fmt(x.need)}<small> / ${S.tr} kVA</small></b><small class="${x.need > S.tr ? 'ab-bad' : 'ab-ok'}">${x.need > S.tr ? '도면 변압기보다 큼' : `도면 변압기의 ${fmt(x.need / S.tr * 100, 0)}% 사용`}</small>`
    : (S.decl && /저압/.test(S.decl.label || ''))
      ? `<b>해당 없음</b><small>저압 수전(${esc(S.decl.label)} ${fmt(S.decl.kw)}kW) · 한전 변압기에서 받아요. 부하 기준 참고 ${fmt(x.need)}kVA</small>`
      : `<b>${x.std ? x.std + '<small> kVA</small>' : '–'}</b><small>필요 ${fmt(x.need)}kVA · 도면에 변압기 없음, 자가 변압기를 둔다면 이 용량 (참고)</small>`;
  box.innerHTML = `<div class="card-heading"><div><p class="overline">AI SUMMARY</p><h3>AI 도면 분석 · 한눈에 보기</h3><p>${esc(S.file || '올린 도면')}${S.pages && S.pages.length ? ` · ${S.pages.join('·')}쪽` : ''} · 수치는 앱 계산 엔진, 해석은 AI가 맡아요.</p></div><span class="outline-icon">✦</span></div>
<div class="ab-kpi">
  <div><span>총 부하 (입력 전력)</span><b>${fmt(kw)}<small> kW</small></b><small>${R.length}개 회로 · 합계·분전반 줄 제외</small></div>
  <div><span>도면 검토 결과</span><b><em class="ab-ok">${ok}</em> 적합 · <em class="ab-bad">${bad}</em> 부적합</b><small>도면 값이 없어 판정 못 한 회로 ${unrev}개</small></div>
  <div><span>변압기 용량</span>${trTile}</div>
  <div><span>도면 합계와 비교</span>${S.decl ? `<b>${fmt(S.decl.off, 0)}<small> % 차이</small></b><small class="${S.decl.off > 15 ? 'ab-bad' : 'ab-ok'}">${esc(S.decl.label)} ${fmt(S.decl.kw)}kW${S.decl.page ? ` (${S.decl.page}쪽)` : ''}</small>` : '<b>–</b><small>도면에 합계 줄이 없어요</small>'}</div>
  <div><span>점검 필요</span><b><em class="ab-bad">${cnt('위험')}</em> 위험 · <em class="ab-warn">${cnt('주의')}</em> 주의</b><small>확인 ${cnt('확인')}건</small></div>
</div>
<div class="ab-charts">
  <div class="ab-panel"><h4>부하 구성</h4>${donut(by, kw)}</div>
  <div class="ab-panel"><h4>큰 부하 순 (입력 kW)</h4><div class="ab-bars">${top.map(r => `<div class="ab-bar"><span title="${esc(r.name)}">${esc(r.name)}</span><i><b style="width:${Math.max(2, (r.Pin || 0) / maxP * 100)}%;background:${(KIND[r.kind] || KIND.general)[1]}"></b></i><em>${fmt(r.Pin)}</em><s class="ab-st ${r.state === 'bad' ? 'bad' : r.src === 'none' ? 'none' : r.src === 'part' ? 'part' : 'ok'}">${r.state === 'bad' ? '부적합' : r.state === 'range' ? '범위 밖' : r.src === 'none' ? '값 없음' : r.src === 'part' ? '일부' : '적합'}</s></div>`).join('')}</div></div>
  <div class="ab-panel"><h4>점검 필요 항목</h4>${C.length ? `<ul class="ab-list">${C.slice(0, 7).map(c => `<li class="lv-${c.level}"><span>${c.level}</span><div><b>${esc(c.title)}</b><p>${esc(c.detail)}</p></div></li>`).join('')}</ul>` : '<p class="hint">엔진 기준으로 걸리는 항목이 없어요.</p>'}</div>
</div>
<div class="ab-ai">${aiHtml()}</div>
<div class="ab-actions"><button type="button" class="btn" data-ab="ai"${aiState === 'busy' ? ' disabled' : ''}>${aiLabel()}</button><button type="button" class="btn ghost" data-ab="rep">분석 보고서 만들기 (PDF)</button><button type="button" class="btn ghost" data-ab="jump">회로별 상세 보기 ↓</button></div>
<p class="ab-foot">AI 분석 결과는 실제와 다를 수 있으니 참고만 하세요. 적합·부적합은 도면에 적힌 차단기·전선으로만 판정하고, 최종 판단은 전기기술자가 해요.</p>`;
}

function donut(by, total) {
  const keys = Object.keys(by).filter(k => by[k] > 0); if (!total) return '<p class="hint">부하 없음</p>';
  let a = -Math.PI / 2; const r = 52, cx = 64, cy = 64, sw = 20;
  const arcs = keys.map(k => { const v = by[k] / total, a2 = a + v * Math.PI * 2, large = v > 0.5 ? 1 : 0;
    const p = v >= 0.999 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${KIND[k][1]}" stroke-width="${sw}"/>` : `<path d="M${cx + r * Math.cos(a)} ${cy + r * Math.sin(a)} A${r} ${r} 0 ${large} 1 ${cx + r * Math.cos(a2)} ${cy + r * Math.sin(a2)}" fill="none" stroke="${KIND[k][1]}" stroke-width="${sw}"/>`; a = a2; return p; }).join('');
  return `<div class="ab-donut"><svg viewBox="0 0 128 128" width="128" height="128" role="img" aria-label="부하 구성">${arcs}<text x="64" y="62" text-anchor="middle" class="ab-dt">${fmt(total)}</text><text x="64" y="78" text-anchor="middle" class="ab-ds">kW</text></svg><ul>${keys.map(k => `<li><i style="background:${KIND[k][1]}"></i>${KIND[k][0]}<b>${fmt(by[k])} kW</b><small>${fmt(by[k] / total * 100, 0)}%</small></li>`).join('')}</ul></div>`;
}

function aiHtml() {
  if (aiState === 'busy') return `<div class="ab-aihead"><span class="ab-tag busy">AI 분석 중</span><span class="hint">${esc(aiNote || '계산 결과를 AI가 검토하고 있어요 (10~30초)…')}</span></div>`;
  if (aiState === 'locked') return `<div class="ab-aihead"><span class="ab-tag off">PRO 체험 끝</span><span class="hint">AI 분석은 Pro 기능이고, 체험 3회를 모두 사용했어요. <a href="#plans">플랜 보기 →</a> 위 결과는 앱 계산 엔진 결과라 계속 무료로 쓸 수 있어요.</span></div>`;
  if (aiState === 'nokey') return `<div class="ab-aihead"><span class="ab-tag off">AI 연결 전</span><span class="hint">서버에 AI 키가 아직 설정되지 않았어요. 위 결과는 앱 계산 엔진으로 만든 거예요. 관리자가 Vercel 환경변수에 ANTHROPIC_API_KEY(또는 OPENAI·GEMINI 키)를 넣고 다시 배포하면 도면 성격 파악, 점검 의견, 누락값 확인, 절감 방안이 여기에 나와요.</span></div>`;
  if (aiState === 'fail') return `<div class="ab-aihead"><span class="ab-tag off">AI 분석 실패</span><span class="hint">${esc(aiWhy)} 위 결과는 앱 계산 엔진 결과라 그대로 쓸 수 있어요.</span></div>`;
  if (!ai) return `<div class="ab-aihead"><span class="ab-tag off">AI 분석 대기</span><span class="hint"><b class="pro-tag">PRO</b> ${esc(proLeft().replace(' · ', ''))} · 'AI 분석 하기'를 누르면 위 계산 결과(회로 이름·용량·전류·차단기·전선·판정)만 AI로 보내 검토해요. 도면 원본·글자·파일 이름은 보내지 않아요.</span></div>`;
  const d = ai.drawing || {};
  return `<div class="ab-aihead"><span class="ab-tag on">AI 분석${ai.model ? ' · ' + esc(ai.model) : ''}</span>${d.kind ? `<span class="ab-chip">${esc(d.kind)}</span>` : ''}${d.system ? `<span class="ab-chip">${esc(d.system)}</span>` : ''}${(d.panels || []).map(p => `<span class="ab-chip">${esc(p)}</span>`).join('')}</div>
<p class="ab-sum">${esc(ai.summary)}</p>
<div class="ab-aigrid">
  <div><h4>AI 점검 의견</h4>${(ai.findings || []).length ? `<ul class="ab-list">${ai.findings.map(f => `<li class="lv-${f.level}"><span>${f.level}</span><div><b>${esc(f.title)}</b><p>${esc(f.detail)}${f.ref ? ` <em>${esc(f.ref)}</em>` : ''}</p></div></li>`).join('')}</ul>` : '<p class="hint">특별한 의견이 없어요.</p>'}</div>
  <div><h4>도면에서 확인할 값</h4>${(ai.missing || []).length ? `<ul class="ab-miss">${ai.missing.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : '<p class="hint">없음</p>'}
  ${(ai.items || []).length ? `<h4>절감 · 개선 방안</h4><ul class="ab-miss">${ai.items.map(i => `<li><b>${esc(i.title)}</b> <span class="ab-pri">${esc(i.priority)}</span>${i.kwh ? ` · 연 ${fmt(i.kwh, 0)}kWh` : ''}<br><small>${esc(i.why)}</small></li>`).join('')}</ul>` : ''}</div>
</div>${ai.caution ? `<p class="hint">${esc(ai.caution)}</p>` : ''}`;
}

function sig() { return S ? JSON.stringify([S.file, Math.round((S.kw || 0) * 10), rowsOf().map(r => [r.name, r.In, r.A, r.state])]) : ''; }
// 자동 전송 안 함: 계산이 바뀌면 이전 AI 결과만 지우고 버튼을 기다림
function schedule() { const s = sig(); if (s === lastSig) return; lastSig = ''; if (aiState !== 'busy') { ai = null; aiState = noKey ? 'nokey' : 'idle'; } refreshAi(); }
function refreshAi() { const a = box && box.querySelector('.ab-ai'); if (a) a.innerHTML = aiHtml(); const b = box && box.querySelector('[data-ab=ai]'); if (b) { b.disabled = aiState === 'busy'; b.textContent = aiLabel(); } }

async function runAi(force) {
  if (!S || !rowsOf().length || aiState === 'busy') return;
  const tk = window.SAEMA_PLAN ? window.SAEMA_PLAN.guard('AI 도면 분석', runAi) : { done() {}, cancel() {} };
  if (!tk) { if (window.SAEMA_PLAN.status().left <= 0) { aiState = 'locked'; refreshAi(); } return; }   // 안내 창이 이미 떴음 (Free면 [Pro 체험 시작]으로 이어서 실행)
  lastSig = sig();
  aiState = 'busy'; ai = null; refreshAi();
  // 계산 결과만 보냄 (파일 이름·도면 글자 제외)
  const { file, wires, syms, ...calc } = S;
  aiNote = '';
  const res = await askAi('drawing', { mode: 'drawing', data: calc }, { onStatus: t => { aiNote = t; refreshAi(); } });
  aiNote = '';
  if (res.ok) { ai = res.data; aiState = 'done'; tk.done(); }
  else if (res.code === 'NO_KEY') { noKey = true; aiState = 'nokey'; }
  else { aiState = 'fail'; aiWhy = explain(res); }
  refreshAi();
}

function report() {
  if (!S || !window.SAEMA || !window.SAEMA.record) return;
  const R = rowsOf(), x = S.x || {}, C = checks();
  const rec = window.SAEMA.record({
    sec: 'drawingAi', code: 'DWG-AI', name: '도면 분석',
    inputs: [['도면 파일', S.file || '-'], ['읽은 쪽', S.pages && S.pages.length ? S.pages.join(', ') + '쪽' : '-'], ['회로 수', R.length + '개'], ['수용률 · 역률 · 여유율', `${x.d}% · ${x.pf} · ${x.m}%`]],
    formula: ['부하 입력전력 = 출력 ÷ 효율 (전동기), 그 외 표기 kW', '부하전류 I = P ÷ (k × V × cosθ)', '보호 조건 I_B ≤ I_n ≤ I_Z (KEC 212.4.1)', '필요 kVA = Σ입력전력 × 수용률 ÷ 역률 × (1 + 여유율)'],
    steps: R.slice(0, 40).map(r => `${r.name}: ${fmt(r.Pin, 2)}kW → ${fmt(r.I, 2)}A, 차단기 ${r.In || '-'}A, 전선 ${r.A || '-'}sq, ${r.state === 'bad' ? '부적합' : r.src === 'none' ? '도면 값 없음(판정 안 함)' : r.src === 'part' ? '일부 검토' : '적합'}`),
    results: [['총 부하', fmt(S.kw, 2) + ' kW'], ['도면 검토', `적합 ${S.ok} · 부적합 ${S.bad} · 값 없음 ${S.unrev}`], ['필요 변압기 용량', fmt(x.need, 1) + ' kVA' + (S.tr ? ` (도면 ${S.tr} kVA)` : '')]].concat(S.decl ? [['도면 합계 비교', `${fmt(S.decl.kw)} kW, 차이 ${fmt(S.decl.off, 0)}%`]] : []),
    basis: C.map(c => `[${c.level}] ${c.title}`).concat(ai && ai.summary ? ['AI 요약: ' + ai.summary] : []).concat(['KEC 212.4.1 과부하 보호, KEC 232.3.9 전압강하, IEC 60364-5-52 허용전류']),
    cautions: ['AI 분석 결과는 실제와 다를 수 있으니 참고만 하세요.', '계산 결과는 검토를 위한 참고자료예요. 실제 설비 선정·시공 전에는 자격 있는 담당자가 최종 검토·승인해야 해요.']
  });
  if (rec && window.SAEMA.report) window.SAEMA.report(rec.id);
}

function injectStyle() {
  if (document.getElementById('ab-style')) return;
  const s = document.createElement('style'); s.id = 'ab-style';
  s.textContent = `#aiBoard{border:1px solid #f0d3bd;background:linear-gradient(180deg,#fffaf6,#fff 140px)}
.ab-kpi{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:14px 0}
.ab-kpi>div{background:#fff;border:1px solid #ece4dc;border-radius:12px;padding:12px 14px;display:grid;gap:4px;min-width:0}
.ab-kpi span{font-size:12px;color:#7b8691}.ab-kpi b{font-size:22px;color:#263341;letter-spacing:-.02em}.ab-kpi b small{font-size:12px;color:#7b8691;font-weight:600}.ab-kpi>div>small{font-size:11.5px;color:#8b949c}
.ab-ok{color:#2f8f5b!important;font-style:normal}.ab-bad{color:#c4442f!important;font-style:normal}.ab-warn{color:#c98a12!important;font-style:normal}
.ab-charts{display:grid;grid-template-columns:1fr 1.3fr 1.4fr;gap:10px}
.ab-panel{background:#fff;border:1px solid #ece4dc;border-radius:12px;padding:14px;min-width:0}.ab-panel h4,.ab-aigrid h4{margin:0 0 10px;font-size:13px;color:#3d4a56}
.ab-donut{display:flex;gap:14px;align-items:center;flex-wrap:wrap}.ab-donut ul{list-style:none;margin:0;padding:0;display:grid;gap:6px;font-size:12.5px}.ab-donut li{display:flex;align-items:center;gap:6px}.ab-donut li i{width:10px;height:10px;border-radius:3px}.ab-donut li b{margin-left:4px}.ab-donut li small{color:#8b949c}
.ab-dt{font:700 17px sans-serif;fill:#263341}.ab-ds{font:600 10px sans-serif;fill:#8b949c}
.ab-bars{display:grid;gap:7px}.ab-bar{display:grid;grid-template-columns:minmax(0,96px) 1fr 44px 52px;gap:8px;align-items:center;font-size:12px}.ab-bar span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#3d4a56}.ab-bar i{height:10px;background:#f3eee9;border-radius:6px;overflow:hidden}.ab-bar i b{display:block;height:100%;border-radius:6px}.ab-bar em{font-style:normal;text-align:right;font-weight:700;color:#263341}
.ab-st{text-decoration:none;font-size:11px;text-align:center;border-radius:6px;padding:2px 0}.ab-st.ok{background:#e6f4ec;color:#2f8f5b}.ab-st.bad{background:#fbe5e0;color:#c4442f}.ab-st.none{background:#eef1f4;color:#7b8691}.ab-st.part{background:#fdf2dc;color:#a8720a}
.ab-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}.ab-list li{display:grid;grid-template-columns:40px 1fr;gap:8px;align-items:start}.ab-list li>span{font-size:11px;font-weight:700;text-align:center;border-radius:6px;padding:3px 0}.ab-list b{font-size:12.5px;color:#263341}.ab-list p{margin:2px 0 0;font-size:12px;color:#6b7782;line-height:1.5}.ab-list em{font-style:normal;color:#a85f33}
.lv-위험>span{background:#fbe5e0;color:#c4442f}.lv-주의>span{background:#fdf2dc;color:#a8720a}.lv-확인>span{background:#eef1f4;color:#5b6772}
.ab-ai{margin-top:12px;background:#fff;border:1px dashed #e4ad84;border-radius:12px;padding:14px}.ab-ai:empty{display:none}
.ab-aihead{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.ab-tag{font-size:12px;font-weight:700;border-radius:999px;padding:4px 10px}.ab-tag.on{background:#d67b42;color:#fff}.ab-tag.busy{background:#fbe3d0;color:#9a4b1f}.ab-tag.off{background:#eef1f4;color:#5b6772}.ab-chip{font-size:11.5px;background:#f6efe9;color:#7a5a44;border-radius:999px;padding:3px 9px}
.ab-sum{font-size:14px;line-height:1.65;color:#263341;margin:10px 0}.ab-aigrid{display:grid;grid-template-columns:1.2fr 1fr;gap:16px}.ab-miss{margin:0 0 12px;padding-left:18px;font-size:12.5px;line-height:1.6;color:#3d4a56}.ab-pri{font-size:11px;background:#fbe3d0;color:#9a4b1f;border-radius:5px;padding:1px 6px}
.ab-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.ab-foot{font-size:11.5px;color:#8b949c;margin:10px 0 0}
@media(max-width:1100px){.ab-kpi{grid-template-columns:repeat(3,minmax(0,1fr))}.ab-charts{grid-template-columns:1fr 1fr}.ab-charts>div:last-child{grid-column:1/-1}}
@media(max-width:700px){.ab-kpi{grid-template-columns:1fr 1fr}.ab-charts,.ab-aigrid{grid-template-columns:1fr}.ab-charts>div:last-child{grid-column:auto}}`;
  document.head.appendChild(s);
}
