/* SAEMA-I 공통 기능 (기획서 기준)
   - 계산 근거 카드: 적용 공식 → 단계별 계산 과정 → 입력값 요약 → 기준·주의사항 → 보고서(PDF)·엑셀(CSV)
   - 계산 기록·보고서 보관함 (이 브라우저에 저장)
   - 추가 계산기: CAL-008 역률 개선, CAL-009 단락전류, CAL-010 전동기 전류, CAL-011 전력 손실, CAL-012 부하 집계
   - 계산기 모음, 시작 화면 통합 검색·최근 계산
   수치 계산은 이 파일과 index.html의 계산식으로만 하고, AI가 수치를 만들지 않습니다. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const ENGINE = 'SAEMA-I 계산 엔진 v1.1 (2026.12)';
  const RKEY = 'saema-records-v1', MKEY = 'saema-meta-v1';
  const f = (n, d = 2) => Number((+n).toFixed(d)).toLocaleString('ko-KR');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const val = id => { const e = $(id); if (!e) return null; const v = parseFloat(e.value); return isFinite(v) ? v : null; };
  const say = t => { if (typeof toast === 'function') toast(t); };
  const SQ = (typeof W !== 'undefined' ? W.map(w => w[0]) : [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50]);
  const RHO = { cu: 0.0178, al: 0.0282 }, ALPHA = { cu: 0.00393, al: 0.00403 }; // Ω·mm²/m (20℃), 온도계수
  const MAT = { cu: '구리(Cu)', al: '알루미늄(Al)' };

  /* ---------- 계산기 목록 (기획서 CAL-001~012) ---------- */
  const CALCS = [
    { code: 'CAL-001~003', name: '전력 · 전류 · 전압', h: '#power', cat: '기본 계산', d: '전압·전류·역률 중 아는 값으로 유효전력, 피상전력, 부하전류, 전압을 구해요.', k: '전력 전류 전압 와트 kw 암페어 피상 옴 저항 임피던스' },
    { code: 'CAL-004', name: '전압강하', h: '#drop', cat: '배선 · 보호', d: '선로 길이와 전선 굵기로 전압강하(V)와 강하율(%)을 확인해요.', k: '전압강하 강하율 선로 길이 kec 232.3.9' },
    { code: 'CAL-005·006', name: '전선 · 차단기', h: '#wire', cat: '배선 · 보호', d: 'KEC 212.4.1 기준으로 차단기 정격과 전선 굵기를 골라요. 온도·집합 보정, 전동기 회로 포함.', k: '전선 굵기 sq 차단기 mccb 허용전류 kec 212.4.1 누전' },
    { code: 'CAL-009', name: '단락전류', h: '#short', cat: '배선 · 보호', d: '변압기 %Z와 선로 길이로 3상 단락전류를 추정해 차단용량 검토에 써요.', k: '단락 단락전류 차단용량 ka %z 임피던스 변압기' },
    { code: 'CAL-010', name: '전동기 전류', h: '#motor', cat: '설비 용량', d: '전동기 출력·효율·역률로 정격전류와 기동전류(참고)를 구해요.', k: '전동기 모터 정격전류 기동전류 효율 hp kw' },
    { code: 'CAL-012', name: '부하 집계', h: '#load', cat: '설비 용량', d: '설비별 용량·수량·수용률로 총부하와 수요부하를 집계해요.', k: '부하 집계 수용률 수요부하 총부하 설비' },
    { code: 'CAL-007', name: '변압기 · 발전기', h: '#xfmr', cat: '설비 용량', d: '부하 합계·수용률·여유율로 필요 kVA와 표준 용량 후보를 구해요.', k: '변압기 발전기 kva 용량 표준 수용률 여유율' },
    { code: 'CAL-008', name: '역률 개선', h: '#pfc', cat: '전력 품질 · 효율', d: '기존·목표 역률과 유효전력으로 필요한 콘덴서 용량(kvar)을 구해요.', k: '역률 개선 콘덴서 kvar 진상 cos' },
    { code: 'CAL-011', name: '전력 손실', h: '#loss', cat: '전력 품질 · 효율', d: '전류·선로 길이·전선 규격으로 선로 손실전력(W)을 구해요.', k: '전력 손실 선로 손실 i2r 저항 발열' }
  ];
  const PAGES = [
    { name: 'AI 도면 분석', h: '#drawing', d: '도면을 올리면 부하·차단기·전선을 AI가 검토해 한눈에 보여 주고 2D·3D, 전력 계산까지 이어서 해요.', k: '도면 분석 pdf dwg dxf ocr 3d 2d ai cad 인공지능' },
    { name: '현장 위치 · QR', h: '#drawing', d: '도면 위치를 지도에 등록하고 휴대폰으로 여는 QR코드를 만들어요.', k: '현장 위치 지도 qr 등록 주소' },
    { name: '위험성 평가', h: '#risk', d: '현장 사진에 위험을 표시하고 조치 내용을 적으면 공통 양식 평가표로 만들어요.', k: '위험성 평가 위험성평가 사진 조치 평가표 산업안전보건법 감소대책 tbm 아차사고 jsa' },
    { name: '구독 플랜', h: '#plans', d: '사용 규모에 맞는 요금제와 도입 문의예요.', k: '구독 플랜 요금 가격 도입 문의 견적' },
    { name: '계산 기록 · 보고서', h: '#reports', d: '저장된 계산을 보고서(PDF)·엑셀(CSV)로 내보내고 검토 상태를 관리해요.', k: '보고서 기록 이력 pdf 엑셀 csv 승인 검토' },
    { name: '적용 법령 · 기준', h: '#law', d: 'KEC·전기설비기술기준 현행 개정본과 프로그램에서 쓰는 조항이에요.', k: '법령 기준 kec 전기설비기술기준 고시 공고 조항 iec' },
    { name: '안전 점검', h: '#safety', d: '작업 전부터 마무리까지 단계별 점검표예요.', k: '안전 점검 체크리스트 loto 정전 작업' },
    { name: '설비 사양 찾기', h: '#lookup', d: '자주 쓰는 산업 설비의 예상 전류와 기동전류 예시값이에요.', k: '설비 사양 펌프 송풍기 컨베이어 압축기 히터' },
    { name: '공식과 용어', h: '#ref', d: '현장에서 자주 쓰는 공식과 기본 용어예요.', k: '공식 용어 옴의 법칙 사전' },
  ];

  /* ---------- 공통 주의사항 (기획서 13장) ---------- */
  const CAUTION = {
    wire: '전류만으로 전선 굵기를 확정하지 않아요. 허용전류, 전압강하, 포설조건, 주위온도, 단락 시 열적 내량, 보호장치 협조를 함께 검토해야 해요.',
    breaker: '차단기는 정격전류 외에 차단용량, 과부하·단락 보호, 보호협조와 계통 조건을 확인해야 해요.',
    short: '단락전류는 전원측 임피던스, 변압기 특성, 선로 임피던스와 계통 구성을 반영해야 해요.',
    final: '계산 결과는 검토를 위한 참고자료예요. 실제 설비 선정·시공·운전 전에는 최신 법령·기술기준과 현장 조건을 확인하고 자격 있는 담당자가 최종 검토·승인해야 해요.'
  };

  /* ---------- 기록 저장 ---------- */
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
  const records = () => load(RKEY, []);
  const meta = () => load(MKEY, { company: '', project: '', author: '', reviewer: '' });
  const lawNow = () => { const e = $('kecNow'); return e && e.textContent.trim() ? e.textContent.trim() : '법제처 국가법령정보센터에서 현행 개정본 확인 필요'; };
  const stamp = d => { const x = new Date(d); const p = n => String(n).padStart(2, '0'); return `${x.getFullYear()}.${p(x.getMonth() + 1)}.${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`; };

  function record(r) {
    const list = records(), sig = JSON.stringify([r.code, r.inputs, r.results]);
    const m = meta();
    const rec = Object.assign({ id: 'R' + Date.now().toString(36).toUpperCase(), at: Date.now(), status: '작성', facility: '', company: m.company, project: m.project, author: m.author, reviewer: m.reviewer, engine: ENGINE, law: lawNow(), sig }, r);
    if (list[0] && list[0].sig === sig) { rec.id = list[0].id; rec.status = list[0].status; rec.facility = list[0].facility; list[0] = rec; }
    else list.unshift(rec);
    store(RKEY, list.slice(0, 60));
    basis(rec);
    renderRecent(); renderReports(); renderLogs();
    return rec;
  }
  function update(id, patch) {
    const list = records(), r = list.find(x => x.id === id); if (!r) return;
    Object.assign(r, patch); store(RKEY, list);
    const m = meta(); ['company', 'project', 'author', 'reviewer'].forEach(k => { if (k in patch && patch[k]) m[k] = patch[k]; }); store(MKEY, m);
    renderRecent(); renderReports(); renderLogs();
  }

  /* ---------- 계산 근거 카드 ---------- */
  function basis(r) {
    const box = $('basis-' + r.sec); if (!box) return;
    box.hidden = false;
    box.innerHTML = `<div class="basis-head"><div><p class="overline">${esc(r.code)} · 계산 근거</p><h3>${esc(r.name)} 계산 과정</h3></div><span class="basis-time">${stamp(r.at)} 기록됨</span></div>
    <div class="basis-grid">
      <div><h4>적용 공식</h4><ul class="b-formula">${r.formula.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <h4>단계별 계산 과정</h4><ol class="b-steps">${r.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>
      <div><h4>입력값 요약</h4><table class="b-table">${r.inputs.map(x => `<tr><th>${esc(x[0])}</th><td>${esc(x[1])}</td></tr>`).join('')}</table>
      <h4>최종 결과</h4><table class="b-table res">${r.results.map(x => `<tr><th>${esc(x[0])}</th><td>${esc(x[1])}</td></tr>`).join('')}</table></div>
    </div>
    <h4>기준 · 주의사항</h4><ul class="b-notes">${r.basis.map(x => `<li>${esc(x)}</li>`).join('')}${(r.cautions || []).map(x => `<li class="warn">${esc(x)}</li>`).join('')}</ul>
    <div class="b-actions"><button type="button" class="btn" data-rep="${r.id}">보고서 만들기 (PDF)</button><button type="button" class="btn ghost" data-csv="${r.id}">엑셀(CSV) 저장</button><a class="btn ghost b-link" href="#reports">계산 기록 보기</a></div>`;
  }
  function clearBasis(sec) { const b = $('basis-' + sec); if (b) { b.hidden = true; b.innerHTML = ''; } }

  /* ---------- 보고서 (새 창 → PDF 저장·인쇄) ---------- */
  function report(id) {
    const r = records().find(x => x.id === id); if (!r) return say('기록을 찾지 못했어요');
    const w = window.open('', '_blank'); if (!w) return say('팝업이 막혀 있어요. 팝업을 허용해 주세요');
    const ed = (k, v, ph) => `<span class="ed" contenteditable="true" data-k="${k}" data-ph="${esc(ph)}">${esc(v)}</span>`;
    const tbl = rows => `<table>${rows.map(x => `<tr><th>${esc(x[0])}</th><td>${esc(x[1])}</td></tr>`).join('')}</table>`;
    w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>계산 보고서 ${esc(r.id)} - ${esc(r.name)}</title>
<style>
body{font-family:'Noto Sans KR','Malgun Gothic',sans-serif;color:#1d2731;margin:0;background:#eef1f4}
.page{max-width:780px;margin:24px auto;background:#fff;padding:44px 52px;box-shadow:0 4px 24px #0001}
.bar{position:sticky;top:0;background:#263341;color:#fff;padding:10px 16px;display:flex;gap:14px;align-items:center;font-size:13px}
.bar button{min-height:44px;padding:0 18px;border:0;border-radius:8px;background:#e9894e;color:#fff;font:700 14px inherit;font-family:inherit;cursor:pointer}
h1{font-size:22px;margin:0 0 4px}.sub{color:#7b8691;font-size:12px;margin:0 0 20px}
h2{font-size:14px;margin:22px 0 8px;padding-bottom:5px;border-bottom:2px solid #263341}
table{width:100%;border-collapse:collapse;font-size:12.5px}th,td{border:1px solid #d6dde3;padding:7px 9px;text-align:left;vertical-align:top}th{background:#f5f7f9;width:34%;font-weight:600}
ol,ul{margin:0;padding-left:20px;font-size:12.5px;line-height:1.8}
.meta th{width:16%}.ed{display:inline-block;min-width:140px;outline:none;border-bottom:1px dashed #e9894e}.ed:empty:before{content:attr(data-ph);color:#b3bcc4}
.foot{margin-top:24px;font-size:11px;color:#6b7782;line-height:1.7;border-top:1px solid #d6dde3;padding-top:10px}
.sign{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:20px}.sign div{border:1px solid #d6dde3;height:70px;font-size:11px;padding:6px;color:#7b8691}
@media print{body{background:#fff}.bar{display:none}.page{box-shadow:none;margin:0;padding:0}.ed{border:0}.ed:empty:before{content:''}}
</style></head><body>
<div class="bar"><button onclick="print()">PDF로 저장 · 인쇄</button><span>점선 칸은 눌러서 바로 고칠 수 있어요. 고친 내용은 계산 기록에도 저장돼요.</span></div>
<div class="page">
<h1>전기 계산 보고서</h1><p class="sub">${esc(r.code)} ${esc(r.name)} · 문서번호 ${esc(r.id)} · ${esc(r.engine)}</p>
<table class="meta">
<tr><th>회사</th><td>${ed('company', r.company, '회사명')}</td><th>프로젝트(현장)</th><td>${ed('project', r.project, '현장명')}</td></tr>
<tr><th>설비명</th><td>${ed('facility', r.facility, '설비명')}</td><th>계산 종류</th><td>${esc(r.code)} ${esc(r.name)}</td></tr>
<tr><th>작성자</th><td>${ed('author', r.author, '작성자')}</td><th>작성일</th><td>${stamp(r.at)}</td></tr>
<tr><th>검토자</th><td>${ed('reviewer', r.reviewer, '검토자')}</td><th>상태</th><td>${esc(r.status)}</td></tr>
</table>
<h2>1. 입력 조건</h2>${tbl(r.inputs)}
<h2>2. 적용 공식</h2><ul>${r.formula.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
<h2>3. 계산 과정</h2><ol>${r.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
<h2>4. 최종 결과</h2>${tbl(r.results)}
<h2>5. 적용 기준 및 개정 정보</h2><ul>${r.basis.map(x => `<li>${esc(x)}</li>`).join('')}<li>${esc(r.law)}</li></ul>
${(r.cautions || []).length ? `<h2>6. 주의사항</h2><ul>${r.cautions.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
<div class="sign"><div>작성</div><div>검토</div><div>승인</div></div>
<p class="foot">${esc(CAUTION.final)}<br>이 보고서의 값은 화면에 표시된 계산 결과와 같은 기록(${esc(r.id)})에서 만들어졌어요.</p>
</div>
<script>document.querySelectorAll('.ed').forEach(function(e){e.addEventListener('blur',function(){try{var p={};p[e.dataset.k]=e.textContent.trim();opener&&opener.SAEMA&&opener.SAEMA.update(${JSON.stringify(r.id)},p)}catch(x){}})});<\/script>
</body></html>`);
    w.document.close();
  }

  /* ---------- 엑셀(CSV) ---------- */
  function csvOf(list) {
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const rows = [];
    list.forEach((r, i) => {
      if (i) rows.push([]);
      rows.push(['문서번호', r.id], ['계산 종류', r.code + ' ' + r.name], ['작성일', stamp(r.at)], ['상태', r.status], ['회사', r.company], ['프로젝트', r.project], ['설비명', r.facility], ['작성자', r.author], ['검토자', r.reviewer]);
      rows.push(['[입력 조건]']); r.inputs.forEach(x => rows.push(x));
      rows.push(['[적용 공식]']); r.formula.forEach(x => rows.push(['', x]));
      rows.push(['[계산 과정]']); r.steps.forEach((x, j) => rows.push([j + 1, x]));
      rows.push(['[최종 결과]']); r.results.forEach(x => rows.push(x));
      rows.push(['[적용 기준]']); r.basis.forEach(x => rows.push(['', x])); rows.push(['', r.law]);
      rows.push(['계산 엔진', r.engine]);
    });
    return '\uFEFF' + rows.map(r => r.map(q).join(',')).join('\r\n');
  }
  function download(name, text) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csv(id) {
    const r = records().find(x => x.id === id); if (!r) return;
    const d = new Date(r.at), p = n => String(n).padStart(2, '0');
    download(`SAEMA-I_${r.code}_${r.name.replace(/[\s·]+/g, '')}_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.csv`, csvOf([r]));
  }

  document.addEventListener('click', e => {
    const a = e.target.closest('[data-rep],[data-csv],[data-del]'); if (!a) return;
    if (a.dataset.rep) report(a.dataset.rep);
    else if (a.dataset.csv) csv(a.dataset.csv);
    else if (a.dataset.del && confirm('이 계산 기록을 지울까요?')) { store(RKEY, records().filter(x => x.id !== a.dataset.del)); renderRecent(); renderReports(); renderLogs(); }
  });

  /* ---------- 시작 화면: 통합 검색 · 최근 계산 ---------- */
  function searchItems(q) {
    q = q.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!q) return [];
    const all = CALCS.map(c => ({ t: c.name, s: c.code, d: c.d, h: c.h, k: c.k })).concat(PAGES.map(p => ({ t: p.name, s: '', d: p.d, h: p.h, k: p.k })));
    const words = q.split(' ');
    return all.filter(x => { const hay = (x.t + ' ' + x.s + ' ' + x.d + ' ' + x.k).toLowerCase().replace(/\s·\s/g, ' '); return words.every(w => hay.includes(w) || hay.replace(/\s/g, '').includes(w)); }).slice(0, 8);
  }
  /* 내 자료 검색: 현장명·회사명으로 내가 등록한 자료(계산 기록·위험성 평가·QR 등록 장소·업체)를 찾아요.
     각 기능이 window.SAEMA_SEARCH.add(q => [{ t, s, d, h, go }]) 로 등록해요(동기 또는 Promise). */
  const mySources = [];
  window.SAEMA_SEARCH = { add(fn) { if (typeof fn === 'function') mySources.push(fn); } };
  const hayOf = (arr) => arr.filter(Boolean).join(' ').toLowerCase();
  const matchAll = (q, hay) => { const flat = hay.replace(/\s+/g, ''); return q.split(/\s+/).filter(Boolean).every(w => hay.includes(w) || flat.includes(w)); };
  window.SAEMA_SEARCH.match = (q, arr) => matchAll(String(q || '').trim().toLowerCase(), hayOf(arr));
  window.SAEMA_SEARCH.add(q => records().filter(r => matchAll(q.toLowerCase(), hayOf([r.project, r.company, r.facility, r.name, r.author, r.code]))).slice(0, 4)
    .map(r => ({ t: r.name + (r.project ? ' · ' + r.project : ''), s: '계산 기록', d: [r.company, r.facility, r.results && r.results[0] ? r.results[0][0] + ' ' + r.results[0][1] : '', stamp(r.at)].filter(Boolean).join(' · '), h: '#reports' })));
  function bindSearch(inputId, listId) {
    const inp = $(inputId), ul = $(listId); if (!inp || !ul) return;
    let seq = 0, mine = [];
    const li = x => `<li><a href="${x.h}"${x.go ? ` data-go="${x.gi}"` : ''}><b>${esc(x.t)}</b>${x.s ? `<span class="hq-code">${esc(x.s)}</span>` : ''}<small>${esc(x.d)}</small></a></li>`;
    const draw = async () => {
      const q = inp.value.trim(), res = searchItems(inp.value), my = ++seq;
      ul.hidden = !q;
      const paint = () => {
        const sec = mine.length ? `<li class="hq-sec">내 자료 · ‘${esc(q)}’ 관련 현장·회사 자료 ${mine.length}건</li>${mine.map(li).join('')}` : '';
        ul.innerHTML = (res.length || mine.length) ? sec + (res.length && mine.length ? '<li class="hq-sec">기능</li>' : '') + res.map(x => `<li><a href="${x.h}"><b>${esc(x.t)}</b>${x.s ? `<span class="hq-code">${esc(x.s)}</span>` : ''}<small>${esc(x.d)}</small></a></li>`).join('') : `<li class="hq-none">'${esc(q)}'에 맞는 항목이 없어요. 계산기 이름이나 기준 번호, 현장명·회사명으로 찾아보세요.</li>`;
      };
      if (!q) { mine = []; return; }
      paint();
      // 느린 출처(서버 목록 등) 하나가 전체를 붙잡지 않도록, 먼저 온 것부터 채우고 출처마다 2.5초까지만 기다려요.
      const parts = new Array(mySources.length).fill(null);
      mySources.forEach((fn, i) => {
        const run = Promise.resolve().then(() => fn(q)).catch(() => []);
        Promise.race([run, new Promise(r => setTimeout(() => r([]), 2500))]).then(r => {
          if (my !== seq) return;
          parts[i] = Array.isArray(r) ? r : [];
          mine = [].concat(...parts.filter(Boolean)).slice(0, 10).map((x, k) => ({ ...x, gi: k }));
          paint();
        });
      });
    };
    inp.addEventListener('input', draw);
    const go = a => { const x = a && a.dataset.go != null ? mine[+a.dataset.go] : null; if (x && x.go) setTimeout(() => { try { x.go(); } catch (e) { } }, 60); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { const a = ul.querySelector('a'); if (a) { location.hash = a.getAttribute('href'); go(a); inp.value = ''; draw(); } } });
    ul.addEventListener('click', e => { const a = e.target.closest('a'); if (a) { go(a); inp.value = ''; draw(); } });
  }
  function renderRecent() {
    const box = $('homeRecent'); if (!box) return;
    const list = records().slice(0, 5);
    box.innerHTML = list.length ? list.map(r => `<li><a href="${(CALCS.find(c => c.code === r.code) || { h: '#reports' }).h}"><span class="rc-code">${esc(r.code)}</span><b>${esc(r.name)}</b><small>${esc(r.results[0] ? r.results[0][0] + ' ' + r.results[0][1] : '')}</small><time>${stamp(r.at)}</time></a></li>`).join('')
      : '<li class="rc-empty">아직 계산 기록이 없어요. 계산기를 쓰면 여기에 자동으로 쌓이고, 보고서로 내보낼 수 있어요.</li>';
  }

  /* ---------- 계산기 모음 ---------- */
  function renderHub() {
    const box = $('calcHub'); if (!box) return;
    const q = ($('hubQ') && $('hubQ').value || '').trim().toLowerCase();
    const cats = [...new Set(CALCS.map(c => c.cat))];
    const hit = c => !q || (c.name + c.code + c.d + c.k).toLowerCase().includes(q.replace(/\s/g, '')) || (c.name + ' ' + c.d + ' ' + c.k).toLowerCase().includes(q);
    box.innerHTML = cats.map(cat => { const cs = CALCS.filter(c => c.cat === cat && hit(c)); return cs.length ? `<div class="hub-cat"><h3>${cat}</h3><div class="hub-grid">${cs.map(c => `<a class="hub-card" href="${c.h}"><span class="hub-code">${c.code}</span><b>${c.name}</b><p>${c.d}</p><span class="quick-arrow">↗</span></a>`).join('')}</div></div>` : ''; }).join('') || '<p class="hint">찾는 계산기가 없어요.</p>';
  }

  /* ---------- 계산 기록 · 보고서 보관함 ---------- */
  function renderReports() {
    const box = $('repList'); if (!box) return;
    const list = records();
    $('repCount') && ($('repCount').textContent = list.length ? `${list.length}건` : '');
    box.innerHTML = list.length ? `<table class="rep-table"><thead><tr><th>작성일</th><th>계산</th><th>주요 결과</th><th>현장 · 설비</th><th>상태</th><th>내보내기</th></tr></thead><tbody>${list.map(r => `<tr>
      <td>${stamp(r.at)}<small>${esc(r.id)}</small></td><td><span class="rc-code">${esc(r.code)}</span> ${esc(r.name)}</td>
      <td>${(r.results || []).slice(0, 2).map(x => `${esc(x[0])} <b>${esc(x[1])}</b>`).join('<br>')}</td>
      <td><input class="rep-in" data-id="${r.id}" data-k="project" value="${esc(r.project)}" placeholder="현장명" aria-label="현장명"><input class="rep-in" data-id="${r.id}" data-k="facility" value="${esc(r.facility)}" placeholder="설비명" aria-label="설비명"></td>
      <td><select class="rep-st" data-id="${r.id}" aria-label="상태">${['작성', '검토 중', '승인'].map(s => `<option${s === r.status ? ' selected' : ''}>${s}</option>`).join('')}</select></td>
      <td class="rep-act"><div class="rep-act-row"><button type="button" class="small-button" data-rep="${r.id}">보고서</button><button type="button" class="small-button" data-csv="${r.id}">CSV</button><button type="button" class="small-button del" data-del="${r.id}">삭제</button></div></td></tr>`).join('')}</tbody></table>`
      : '<div class="analysis-empty"><div class="empty-icon">▤</div><b>아직 계산 기록이 없어요</b><p>계산기에서 계산하면 입력 조건·공식·계산 과정이 함께 저장돼요.<br><a href="#calc">계산기 모음 열기 →</a></p></div>';
  }
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.classList.contains('rep-st')) update(t.dataset.id, { status: t.value });
    if (t.classList.contains('rep-in')) update(t.dataset.id, { [t.dataset.k]: t.value.trim() });
  });

  /* ---------- 기존 계산기에 계산 근거 연결 ---------- */
  const dash = id => !$(id) || $(id).textContent.trim() === '–';
  function hookOld() {
    // CAL-001~003 전력·전류·전압
    $('pGo') && $('pGo').addEventListener('click', () => {
      if (!$('pMsg').classList.contains('ok') || typeof last === 'undefined' || !last) return clearBasis('power');
      const L = last, three = L.phase == 3, k = three ? '√3' : '1', kv = three ? Math.sqrt(3) : 1, pf = val('pF');
      const given = [['방식', three ? '3상' : '단상'], ['역률 cosθ', String(pf)]];
      if (val('pW') !== null) given.push(['입력 소비전력', f(val('pW')) + ' ' + ($('pU').value === '1000' ? 'kW' : 'W')]);
      if (val('pV') !== null) given.push(['입력 전압', f(val('pV')) + ' V']);
      if (val('pI') !== null) given.push(['입력 전류', f(val('pI')) + ' A']);
      if (val('pR') !== null) given.push(['입력 등가 임피던스', f(val('pR')) + ' Ω']);
      record({
        sec: 'power', code: 'CAL-001~003', name: '전력 · 전류 · 전압', inputs: given,
        formula: [`유효전력 P = k × V × I × cosθ (k: 단상 1, 3상 √3)`, `피상전력 S = k × V × I`, `부하전류 I = P ÷ (k × V × cosθ)`, `등가 임피던스 Z = V ÷ (k × I)`],
        steps: [`k = ${k}`, `I = ${f(L.P)} W ÷ (${k} × ${f(L.V)} V × ${pf}) = ${f(L.I)} A`, `P = ${k} × ${f(L.V)} V × ${f(L.I)} A × ${pf} = ${f(L.P)} W`, `S = ${k} × ${f(L.V)} V × ${f(L.I)} A = ${f(L.S / 1000)} kVA`, `Z = ${f(L.V)} V ÷ (${k} × ${f(L.I)} A) = ${f(L.R)} Ω`],
        results: [['부하전류', f(L.I) + ' A'], ['유효전력', L.P >= 1000 ? f(L.P / 1000) + ' kW' : f(L.P) + ' W'], ['전압', f(L.V) + ' V'], ['피상전력', f(L.S / 1000) + ' kVA'], ['등가 임피던스', f(L.R) + ' Ω']],
        basis: ['단상 또는 평형 3상 가정. 저항 입력은 등가 임피던스예요.'], cautions: ['전동기·용접기는 명판의 역률과 효율을 확인하세요.', CAUTION.final]
      });
    });
    // CAL-004 전압강하 (index의 계산 결과 window.__dropLast를 그대로 기록)
    $('dGo') && $('dGo').addEventListener('click', () => {
      const D = window.__dropLast; if (dash('dE') || !D) return clearBasis('drop');
      const NM = { 1: '단상 2선식', 3: '3상 3선식', 4: '3상 4선식' }[D.k];
      record({
        sec: 'drop', code: 'CAL-004', name: '전압강하',
        inputs: [['방식', NM], ['전압', f(D.V) + ' V'], ['부하전류', f(D.I) + ' A'], ['편도 길이', f(D.L) + ' m'], ['전선 굵기', D.S + ' SQ (구리)'], ['비교 강하율', D.lim0 + ' %']],
        formula: ['e = K × L × I ÷ (1000 × A)  (K: 단상 2선식 35.6, 3상 3선식 30.8, 3상 4선식 17.8)', '강하율 = e ÷ 기준 전압 × 100 (3상 4선식은 상전압 = 선간전압 ÷ √3)', '100m 초과분은 1m마다 0.005% 가산, 최대 0.5% (KEC 232.3.9)'],
        steps: [`K = ${D.K}`, `e = ${D.K} × ${f(D.L)} × ${f(D.I)} ÷ (1000 × ${D.S}) = ${f(D.e)} V`, `강하율 = ${f(D.e)} ÷ ${f(D.ref)} × 100 = ${f(D.p)} %`, `허용 ${D.lim0}%${D.add ? ` + 가산 ${f(D.add, 3)}%` : ''} = ${f(D.lim, 3)} % → ${D.p <= D.lim ? '이내' : '초과'}`, D.mn ? `허용 이내가 되는 최소 굵기(2.5㎟ 이상) → ${D.mn} SQ` : '120 SQ로도 초과 → 병렬·회로 분할 검토'],
        results: [['전압강하', f(D.e) + ' V'], ['전압강하율', f(D.p) + ' %'], ['판정', D.p <= D.lim ? `${f(D.lim, 3)}% 이내` : `${f(D.lim, 3)}% 초과`], ['필요 최소 굵기', D.mn ? D.mn + ' SQ' : '120 SQ 초과']],
        basis: ['KEC 232.3.9 수용가 설비의 전압강하', '약식 공식: 리액턴스를 무시한 구리 전선 기준'], cautions: [CAUTION.wire, CAUTION.final]
      });
    });
    // CAL-005·006 전선·차단기 (index의 선정 결과 window.__wireLast를 기록)
    $('wGo') && $('wGo').addEventListener('click', () => {
      const R = window.__wireLast; if (dash('wB') || !R) return clearBasis('wire');
      const c = R.c, inputs = R.m == 'A' ? [['부하전류', f(R.x) + ' A']] : [['부하', f(R.x) + ' kW'], ['방식', R.m == '1' ? '단상 220V' : '3상 380V'], ['역률', String(R.f)]];
      inputs.push(['부하 종류', R.mot ? '전동기 (직입)' : '일반 부하'], ['포설 · 절연체', `${{ B1: '전선관(B1)', C: '벽 고정(C)', E: '케이블 트레이(E)' }[c.meth]} · ${c.ins === 'xlpe' ? 'XLPE 90℃' : 'PVC 70℃'}`], ['주위온도 · 회로 수', `${c.temp}℃ · ${c.grp}회로`]);
      record({
        sec: 'wire', code: 'CAL-005·006', name: '전선 · 차단기', inputs,
        formula: ['보호 조건 I_B ≤ I_n ≤ I_Z′ (KEC 212.4.1), 최소 2.5㎟ (KEC 231.3.1)', 'I_Z′ = 표 허용전류 × Ct(주위온도) × Cg(집합)', R.mot ? '전동기(직입): I_n ≥ 2.5 × I, I_Z′ ≥ 1.25 × I (50A 초과 1.1), I_n ≤ 2.5 × I_Z′' : '차단기 = I_B 이상인 첫 표준 정격, 전선 = I_Z′ ≥ I_n인 첫 굵기'],
        steps: R.steps,
        results: [['부하전류 I_B', f(R.I) + ' A'], ['차단기 정격', R.In + ' A'], ['전선', R.par ? `${R.A}㎟ × ${R.par}조 (병렬)` : R.A + '㎟'], ['보정 허용전류 I_Z′', f(R.Iz) + ' A'], ['누전차단기', '사람이 닿는 곳 30mA 이하 고속형']],
        basis: ['KEC 212.4.1 과부하 보호 조건 · 231.3.1 최소 굵기', 'IEC 60364-5-52 표 B.52.4·B.52.5 (트레이 B.52.10·B.52.12), 보정 B.52.14·B.52.17·B.52.20', '도면 분석 회로 판정과 같은 표와 조건'], cautions: [CAUTION.wire, CAUTION.breaker, CAUTION.final]
      });
    });
    // CAL-007 변압기 (index의 window.__xfLast를 기록)
    $('tGo') && $('tGo').addEventListener('click', () => {
      const X = window.__xfLast; if (dash('tN') || !X) return clearBasis('xfmr');
      const kw = val('tX'), d = val('tD'), pf = val('tF'), mg = val('tM'), three = $('tPh').value === '3';
      record({
        sec: 'xfmr', code: 'CAL-007', name: '변압기 · 발전기',
        inputs: [['2차 측 방식', three ? '3상 380V' : '단상 220V'], ['설비 총부하', f(kw) + ' kW'], ['수용률', d + ' %'], ['역률', String(pf)], ['여유율', mg + ' %']],
        formula: ['필요 kVA = 부하 kW × 수용률 ÷ 역률 × (1 + 여유율)', '표준 용량 = 필요 kVA 이상인 첫 표준 용량 (5~2,000kVA)', `2차 정격전류 = kVA × 1000 ÷ (${three ? '√3 × 380' : '220'})`, '2차 측 차단기 = 2차 정격전류 이상인 첫 표준 정격'],
        steps: [`${f(kw)} × ${d / 100} ÷ ${pf} × ${1 + mg / 100} = ${f(X.need)} kVA`, X.std ? `표준 용량 ${X.std} kVA` : '2,000 kVA 초과 → 전문가 설계', X.std ? `${X.std} × 1000 ÷ ${three ? '(√3 × 380)' : '220'} = ${f(X.I)} A` : '-', X.br ? `2차 측 차단기 ${X.br} A 이상 (차단용량은 단락전류 계산기로 확인)` : '-'],
        results: [['필요 용량', f(X.need) + ' kVA'], ['표준 용량 후보', X.std ? X.std + ' kVA' : '2,000 kVA 초과'], ['2차 정격전류', X.I ? f(X.I) + ' A' : '-'], ['2차 측 차단기', X.br ? X.br + ' A 이상' : '-']],
        basis: ['표준 용량 목록은 일반적인 유입·몰드 변압기 용량 기준', '발전기는 전동기 기동전류를 별도로 검토'], cautions: [CAUTION.final]
      });
    });
    // 입력이 바뀌면 근거 카드 숨김
    [['power', ['pW', 'pV', 'pI', 'pR', 'pF', 'pU']], ['drop', ['dPh', 'dV', 'dI', 'dL', 'dS', 'dLim']], ['wire', ['wM', 'wX', 'wF']], ['xfmr', ['tPh', 'tX', 'tD', 'tF', 'tM']]].forEach(([s, ids]) => ids.forEach(id => { const e = $(id); e && ['input', 'change'].forEach(t => e.addEventListener(t, () => clearBasis(s))); }));
  }

  /* ---------- 추가 계산기 ---------- */
  const out = (id, v, u) => { $(id).innerHTML = v + (u ? `<small>${u}</small>` : ''); };
  const msg = (id, t, ok) => { const m = $(id); m.className = 'msg ' + (ok ? 'ok' : 'bad'); m.textContent = t; };
  const reset = (outs, mid, sec) => { outs.forEach(i => $(i) && ($(i).textContent = '–')); if (mid) $(mid).textContent = ''; clearBasis(sec); };
  const watch = (ids, outs, mid, sec) => ids.forEach(id => { const e = $(id); e && ['input', 'change'].forEach(t => e.addEventListener(t, () => reset(outs, mid, sec))); });
  const sqOpts = (sel, d) => { const e = $(sel); if (e) e.innerHTML = SQ.map(s => `<option value="${s}"${s === d ? ' selected' : ''}>${s} SQ</option>`).join(''); };

  // CAL-008 역률 개선
  function pfc() {
    if (!$('cGo')) return;
    const outs = ['cQ', 'cS1', 'cS2', 'cI'];
    $('cPh').onchange = () => { $('cV').value = $('cPh').value === '3' ? 380 : 220; };
    $('cGo').onclick = () => {
      const P = val('cP'), a = val('cF1'), b = val('cF2'), V = val('cV'), three = $('cPh').value === '3', kv = three ? Math.sqrt(3) : 1;
      if (P === null || P <= 0) return msg('cMsg', '유효전력을 0보다 크게 입력하세요.');
      if (a === null || b === null || a <= 0 || a > 1 || b <= 0 || b > 1) return msg('cMsg', '역률은 0보다 크고 1 이하로 입력하세요.');
      if (b <= a) return msg('cMsg', '목표 역률은 기존 역률보다 커야 해요.');
      if (V === null || V <= 0) return msg('cMsg', '전압을 0보다 크게 입력하세요.');
      const t1 = Math.sqrt(1 - a * a) / a, t2 = Math.sqrt(1 - b * b) / b, Q = P * (t1 - t2), S1 = P / a, S2 = P / b, I1 = S1 * 1000 / (kv * V), I2 = S2 * 1000 / (kv * V);
      out('cQ', f(Q), 'kvar'); out('cS1', f(S1), 'kVA'); out('cS2', f(S2), 'kVA'); out('cI', `${f(I1)} → ${f(I2)}`, 'A');
      msg('cMsg', '계산을 마쳤어요. 아래에 계산 과정이 있어요.', true);
      record({
        sec: 'pfc', code: 'CAL-008', name: '역률 개선',
        inputs: [['유효전력', f(P) + ' kW'], ['기존 역률', String(a)], ['목표 역률', String(b)], ['방식 · 전압', (three ? '3상 ' : '단상 ') + f(V) + ' V']],
        formula: ['Qc = P × (tanθ₁ − tanθ₂)', 'tanθ = √(1 − cos²θ) ÷ cosθ', 'S = P ÷ cosθ, I = S ÷ (k × V)'],
        steps: [`tanθ₁ = √(1 − ${a}²) ÷ ${a} = ${f(t1, 4)}`, `tanθ₂ = √(1 − ${b}²) ÷ ${b} = ${f(t2, 4)}`, `Qc = ${f(P)} × (${f(t1, 4)} − ${f(t2, 4)}) = ${f(Q)} kvar`, `S: ${f(S1)} kVA → ${f(S2)} kVA`, `I: ${f(I1)} A → ${f(I2)} A (${f((1 - I2 / I1) * 100, 1)}% 감소)`],
        results: [['필요 콘덴서 용량', f(Q) + ' kvar'], ['개선 전 피상전력', f(S1) + ' kVA'], ['개선 후 피상전력', f(S2) + ' kVA'], ['선로 전류', `${f(I1)} A → ${f(I2)} A`]],
        basis: ['콘덴서 정격은 계산값 이상인 제조사 표준 용량에서 고르고, 고조파가 있는 계통은 직렬 리액터를 검토해요.', '경부하 시 과보상(진상)이 되지 않도록 자동 역률 조정 여부를 확인해요.'], cautions: [CAUTION.final]
      });
    };
    $('cClr').onclick = () => { ['cP'].forEach(i => $(i).value = ''); reset(outs, 'cMsg', 'pfc'); };
    watch(['cP', 'cF1', 'cF2', 'cV', 'cPh'], outs, 'cMsg', 'pfc');
  }

  // CAL-009 단락전류 (3상 대칭 단락, 변압기 2차 기준)
  function short() {
    if (!$('sGo')) return;
    sqOpts('sS', 25);
    const outs = ['sIn', 'sI0', 'sI1', 'sZ'];
    $('sGo').onclick = () => {
      const S = val('sKva'), V = val('sV'), Z = val('sZp'), Lm = val('sL') || 0, A = +$('sS').value, mat = $('sM').value;
      if (S === null || S <= 0 || V === null || V <= 0) return msg('sMsg', '변압기 용량과 2차 전압을 0보다 크게 입력하세요.');
      if (Z === null || Z <= 0 || Z > 20) return msg('sMsg', '%임피던스는 변압기 명판 값(보통 2~10%)을 입력하세요.');
      if (Lm < 0) return msg('sMsg', '선로 길이는 0 이상이어야 해요.');
      const In = S * 1000 / (Math.sqrt(3) * V), Zb = V * V / (S * 1000), Xt = Zb * Z / 100, Rc = RHO[mat] * Lm / A, Zt = Math.sqrt(Xt * Xt + Rc * Rc);
      const I0 = In * 100 / Z, I1 = V / (Math.sqrt(3) * Zt);
      out('sIn', f(In), 'A'); out('sI0', f(I0 / 1000), 'kA'); out('sI1', Lm > 0 ? f(I1 / 1000) : f(I0 / 1000), 'kA'); out('sZ', f(Zt * 1000, 2), 'mΩ');
      msg('sMsg', '계산을 마쳤어요. 차단기 차단용량은 이 값보다 커야 해요.', true);
      record({
        sec: 'short', code: 'CAL-009', name: '단락전류',
        inputs: [['변압기 용량', f(S) + ' kVA'], ['2차 전압', f(V) + ' V (3상)'], ['%임피던스', Z + ' %'], ['선로 편도 길이', f(Lm) + ' m'], ['전선', `${A} SQ ${MAT[mat]}`]],
        formula: ['정격전류 In = S ÷ (√3 × V)', '변압기 2차 단자 단락전류 Is = In × 100 ÷ %Z', '기준 임피던스 Zb = V² ÷ S, 변압기 X = Zb × %Z ÷ 100', `선로 저항 R = ρ × L ÷ A (ρ ${RHO[mat]} Ω·mm²/m, 20℃)`, '선로 끝 단락전류 Is = V ÷ (√3 × √(X² + R²))'],
        steps: [`In = ${f(S)} × 1000 ÷ (√3 × ${f(V)}) = ${f(In)} A`, `Is(단자) = ${f(In)} × 100 ÷ ${Z} = ${f(I0)} A = ${f(I0 / 1000)} kA`, `Zb = ${f(V)}² ÷ ${f(S * 1000)} = ${f(Zb * 1000)} mΩ, X = ${f(Xt * 1000)} mΩ`, `R = ${RHO[mat]} × ${f(Lm)} ÷ ${A} = ${f(Rc * 1000)} mΩ`, `Is(선로 끝) = ${f(V)} ÷ (√3 × ${f(Zt * 1000)} mΩ) = ${f(I1 / 1000)} kA`],
        results: [['변압기 2차 정격전류', f(In) + ' A'], ['2차 단자 단락전류', f(I0 / 1000) + ' kA'], ['선로 끝 단락전류', f((Lm > 0 ? I1 : I0) / 1000) + ' kA'], ['합성 임피던스', f(Zt * 1000) + ' mΩ']],
        basis: ['가정: 전원측(한전·상위) 임피던스 0 (무한대 모선) → 실제보다 크게 나오는 보수적 값', '가정: 변압기 임피던스는 리액턴스, 선로는 저항만 반영(선로 리액턴스 무시)', '차단기 정격 차단용량(Icu·Ics)은 설치 지점 단락전류 이상이어야 해요.'], cautions: [CAUTION.short, CAUTION.breaker, CAUTION.final]
      });
    };
    $('scClr').onclick = () => { $('sL').value = 0; reset(outs, 'sMsg', 'short'); };
    watch(['sKva', 'sV', 'sZp', 'sL', 'sS', 'sM'], outs, 'sMsg', 'short');
  }

  // CAL-010 전동기 전류
  let motorI = null;
  function motor() {
    if (!$('mGo')) return;
    const outs = ['mIn', 'mI', 'mSt'];
    $('mPh').onchange = () => { $('mV').value = $('mPh').value === '3' ? 380 : 220; };
    $('mGo').onclick = () => {
      let P = val('mP'); const u = $('mU').value, V = val('mV'), e = val('mE'), pf = val('mF'), three = $('mPh').value === '3', kv = three ? Math.sqrt(3) : 1;
      if (P === null || P <= 0 || V === null || V <= 0) return msg('mMsg', '출력과 전압을 0보다 크게 입력하세요.');
      if (e === null || e <= 0 || e > 1 || pf === null || pf <= 0 || pf > 1) return msg('mMsg', '효율과 역률은 0보다 크고 1 이하로 입력하세요.');
      const Pk = u === 'hp' ? P * 0.746 : P, Pin = Pk / e, I = Pin * 1000 / (kv * V * pf);
      motorI = I;
      out('mIn', f(Pin), 'kW'); out('mI', f(I), 'A'); out('mSt', `${f(I * 6, 0)}~${f(I * 7, 0)}`, 'A');
      msg('mMsg', '계산을 마쳤어요. 명판 정격전류가 있으면 명판 값을 우선하세요.', true);
      record({
        sec: 'motor', code: 'CAL-010', name: '전동기 전류',
        inputs: [['정격 출력', u === 'hp' ? `${f(P)} HP (${f(Pk)} kW)` : f(P) + ' kW'], ['방식 · 전압', (three ? '3상 ' : '단상 ') + f(V) + ' V'], ['효율 η', String(e)], ['역률 cosθ', String(pf)]],
        formula: ['입력전력 Pin = 출력 ÷ η', `정격전류 I = Pin ÷ (${three ? '√3 × ' : ''}V × cosθ)`, '직입 기동전류(참고) ≈ 정격전류 × 6~7'],
        steps: [u === 'hp' ? `${f(P)} HP × 0.746 = ${f(Pk)} kW` : `출력 ${f(Pk)} kW`, `Pin = ${f(Pk)} ÷ ${e} = ${f(Pin)} kW`, `I = ${f(Pin * 1000)} ÷ (${three ? '√3 × ' : ''}${f(V)} × ${pf}) = ${f(I)} A`, `기동전류 ≈ ${f(I)} × 6~7 = ${f(I * 6, 0)}~${f(I * 7, 0)} A`],
        results: [['정격전류', f(I) + ' A'], ['입력전력', f(Pin) + ' kW'], ['직입 기동전류(참고)', `${f(I * 6, 0)}~${f(I * 7, 0)} A`]],
        basis: ['IEC 60034-30-1 효율 등급(IE3 등)은 명판의 효율 값을 쓰세요.', '기동전류 배수는 일반값이며 기동 방식(Y-△, 인버터, 소프트스타터)에 따라 달라져요.'], cautions: [CAUTION.final]
      });
    };
    $('mToWire').onclick = () => {
      if (!motorI) return say('먼저 계산하세요');
      $('wM').value = 'A'; if ($('wU')) $('wU').value = 'motor'; $('wM').dispatchEvent(new Event('change')); if ($('wPh')) { $('wPh').value = $('mPh').value === '3' ? '3' : '1'; $('wPh').dispatchEvent(new Event('change')); } $('wX').value = (+motorI.toFixed(2)); $('wGo').click(); location.hash = 'wire';
    };
    $('mClr').onclick = () => { $('mP').value = ''; motorI = null; reset(outs, 'mMsg', 'motor'); };
    watch(['mP', 'mU', 'mV', 'mE', 'mF', 'mPh'], outs, 'mMsg', 'motor');
    ['mP', 'mU', 'mV', 'mE', 'mF', 'mPh'].forEach(id => $(id).addEventListener('input', () => { motorI = null; }));
  }

  // CAL-011 전력 손실
  function loss() {
    if (!$('lsGo')) return;
    sqOpts('lsS', 16);
    const outs = ['lsR', 'lsW', 'lsP'];
    $('lsGo').onclick = () => {
      const I = val('lsI'), Lm = val('lsL'), A = +$('lsS').value, mat = $('lsM').value, T = +$('lsT').value, n = +$('lsPh').value, Pk = val('lsLoad'), h = val('lsH');
      if (I === null || I <= 0 || Lm === null || Lm <= 0) return msg('lsMsg', '전류와 편도 길이를 0보다 크게 입력하세요.');
      const rho = RHO[mat] * (1 + ALPHA[mat] * (T - 20)), R = rho * Lm / A, W = n * I * I * R;
      out('lsR', f(R * 1000), 'mΩ'); out('lsW', W >= 1000 ? f(W / 1000) : f(W), W >= 1000 ? 'kW' : 'W');
      out('lsP', Pk ? f(W / (Pk * 1000) * 100) : '–', Pk ? '%' : '');
      msg('lsMsg', '계산을 마쳤어요.', true);
      const res = [['손실전력', W >= 1000 ? f(W / 1000) + ' kW' : f(W) + ' W'], ['도체 1가닥 저항', f(R * 1000) + ' mΩ']];
      if (Pk) res.push(['부하 대비 손실률', f(W / (Pk * 1000) * 100) + ' %']);
      if (h) res.push(['연간 손실 전력량', f(W / 1000 * h * 365, 0) + ' kWh/년']);
      const inputs = [['부하전류', f(I) + ' A'], ['방식', n === 3 ? '3상 3선식' : '단상 2선식'], ['편도 길이', f(Lm) + ' m'], ['전선', `${A} SQ ${MAT[mat]}`], ['도체 온도', T + ' ℃']];
      if (Pk) inputs.push(['부하 유효전력', f(Pk) + ' kW']); if (h) inputs.push(['하루 사용 시간', f(h) + ' h']);
      record({
        sec: 'loss', code: 'CAL-011', name: '전력 손실', inputs,
        formula: [`ρ(T) = ρ₂₀ × (1 + α × (T − 20))  (ρ₂₀ ${RHO[mat]} Ω·mm²/m, α ${ALPHA[mat]})`, 'R = ρ × L ÷ A (도체 1가닥)', `손실 P = n × I² × R (n: 단상 2, 3상 3)`],
        steps: [`ρ = ${RHO[mat]} × (1 + ${ALPHA[mat]} × ${T - 20}) = ${f(rho, 5)} Ω·mm²/m`, `R = ${f(rho, 5)} × ${f(Lm)} ÷ ${A} = ${f(R * 1000)} mΩ`, `P = ${n} × ${f(I)}² × ${f(R, 5)} Ω = ${f(W)} W`].concat(Pk ? [`손실률 = ${f(W)} ÷ ${f(Pk * 1000)} × 100 = ${f(W / (Pk * 1000) * 100)} %`] : []).concat(h ? [`연간 = ${f(W / 1000, 4)} kW × ${f(h)} h × 365 = ${f(W / 1000 * h * 365, 0)} kWh`] : []),
        results: res,
        basis: ['교류 표피효과·리액턴스는 무시한 직류 저항 기준 근삿값이에요.'], cautions: [CAUTION.final]
      });
    };
    $('lsClr').onclick = () => { ['lsI', 'lsLoad', 'lsH'].forEach(i => $(i).value = ''); reset(outs, 'lsMsg', 'loss'); };
    watch(['lsI', 'lsL', 'lsS', 'lsM', 'lsT', 'lsPh', 'lsLoad', 'lsH'], outs, 'lsMsg', 'loss');
  }

  // CAL-012 부하 집계
  let loadSum = null;
  function loadAgg() {
    const body = $('ldRows'); if (!body) return;
    const row = () => { const tr = document.createElement('tr'); tr.innerHTML = `<td><input type="text" class="ld-n" placeholder="설비명" aria-label="설비명"></td><td><input type="number" class="ld-k" min="0" step="any" inputmode="decimal" aria-label="용량 kW"></td><td><input type="number" class="ld-q" min="1" step="1" value="1" inputmode="numeric" aria-label="수량"></td><td><input type="number" class="ld-d" min="1" max="100" step="any" value="100" inputmode="decimal" aria-label="수용률 %"></td><td><button type="button" class="small-button ld-x" aria-label="이 줄 삭제">삭제</button></td>`; body.appendChild(tr); };
    row(); row(); row();
    const outs = ['ldT', 'ldD', 'ldR'];
    $('ldAdd').onclick = row;
    body.addEventListener('click', e => { const b = e.target.closest('.ld-x'); if (b) { b.closest('tr').remove(); if (!body.children.length) row(); reset(outs, 'ldMsg', 'load'); loadSum = null; } });
    body.addEventListener('input', () => { reset(outs, 'ldMsg', 'load'); loadSum = null; });
    $('ldGo').onclick = () => {
      const items = [...body.querySelectorAll('tr')].map((tr, i) => ({ n: tr.querySelector('.ld-n').value.trim() || `설비 ${i + 1}`, k: parseFloat(tr.querySelector('.ld-k').value), q: parseFloat(tr.querySelector('.ld-q').value), d: parseFloat(tr.querySelector('.ld-d').value) })).filter(x => isFinite(x.k) && x.k > 0);
      if (!items.length) return msg('ldMsg', '용량(kW)을 한 줄 이상 입력하세요.');
      if (items.some(x => !isFinite(x.q) || x.q < 1 || !isFinite(x.d) || x.d <= 0 || x.d > 100)) return msg('ldMsg', '수량은 1 이상, 수용률은 0 초과 100 이하로 입력하세요.');
      const T = items.reduce((s, x) => s + x.k * x.q, 0), D = items.reduce((s, x) => s + x.k * x.q * x.d / 100, 0);
      loadSum = { T, D };
      out('ldT', f(T), 'kW'); out('ldD', f(D), 'kW'); out('ldR', f(D / T * 100, 1), '%');
      msg('ldMsg', '집계를 마쳤어요.', true);
      record({
        sec: 'load', code: 'CAL-012', name: '부하 집계',
        inputs: items.map(x => [x.n, `${f(x.k)} kW × ${x.q}대 · 수용률 ${x.d}%`]),
        formula: ['총부하 = Σ(용량 × 수량)', '수요부하 = Σ(용량 × 수량 × 수용률)', '종합 수용률 = 수요부하 ÷ 총부하'],
        steps: items.map(x => `${x.n}: ${f(x.k)} × ${x.q} = ${f(x.k * x.q)} kW → × ${x.d}% = ${f(x.k * x.q * x.d / 100)} kW`).concat([`총부하 = ${f(T)} kW, 수요부하 = ${f(D)} kW, 종합 수용률 = ${f(D / T * 100, 1)} %`]),
        results: [['총부하', f(T) + ' kW'], ['수요부하', f(D) + ' kW'], ['종합 수용률', f(D / T * 100, 1) + ' %'], ['설비 수', items.reduce((s, x) => s + x.q, 0) + '대']],
        basis: ['수용률은 설비 운전 형태에 맞게 담당자가 정한 값이에요.'], cautions: [CAUTION.final]
      });
    };
    $('ldToX').onclick = () => {
      if (!loadSum) return say('먼저 집계하세요');
      $('tX').value = +loadSum.T.toFixed(2); $('tD').value = +(loadSum.D / loadSum.T * 100).toFixed(1); location.hash = 'xfmr'; $('tGo').click();
    };
    $('ldClr').onclick = () => { body.innerHTML = ''; row(); row(); row(); loadSum = null; reset(outs, 'ldMsg', 'load'); };
  }


  /* ---------- 계산기별 계산 목록 · 여러 건 PDF·워드 저장 ---------- */
  const SEC_OF = { 'CAL-001~003': 'power', 'CAL-004': 'drop', 'CAL-005·006': 'wire', 'CAL-007': 'xfmr', 'CAL-008': 'pfc', 'CAL-009': 'short', 'CAL-010': 'motor', 'CAL-011': 'loss', 'CAL-012': 'load' };
  const secOf = r => r.sec || SEC_OF[r.code] || '';
  const picked = {}; // sec → 선택 해제한 기록 id
  function docBody(list) {
    const tbl = rows => '<table>' + rows.map(x => '<tr><th>' + esc(x[0]) + '</th><td>' + esc(x[1]) + '</td></tr>').join('') + '</table>';
    return list.map((r, i) => '<div class="page"' + (i ? ' style="page-break-before:always"' : '') + '>' +
      '<h1>전기 계산 보고서</h1><p class="sub">' + esc(r.code) + ' ' + esc(r.name) + ' · 문서번호 ' + esc(r.id) + ' · ' + stamp(r.at) + ' · ' + esc(r.engine) + '</p>' +
      '<table class="meta"><tr><th>회사</th><td>' + esc(r.company || '') + '</td><th>프로젝트(현장)</th><td>' + esc(r.project || '') + '</td></tr><tr><th>설비명</th><td>' + esc(r.facility || '') + '</td><th>상태</th><td>' + esc(r.status) + '</td></tr><tr><th>작성자</th><td>' + esc(r.author || '') + '</td><th>검토자</th><td>' + esc(r.reviewer || '') + '</td></tr></table>' +
      '<h2>1. 입력 조건</h2>' + tbl(r.inputs) +
      '<h2>2. 적용 공식</h2><ul>' + r.formula.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
      '<h2>3. 계산 과정</h2><ol>' + r.steps.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol>' +
      '<h2>4. 최종 결과</h2>' + tbl(r.results) +
      '<h2>5. 적용 기준 및 주의사항</h2><ul>' + r.basis.map(x => '<li>' + esc(x) + '</li>').join('') + '<li>' + esc(r.law) + '</li>' + (r.cautions || []).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>').join('') +
      '<p class="foot">' + esc(CAUTION.final) + '</p>';
  }
  const DOC_CSS = "body{font-family:'Malgun Gothic','Noto Sans KR',sans-serif;color:#1d2731}h1{font-size:20px;margin:0 0 4px}.sub{color:#7b8691;font-size:11px;margin:0 0 14px}h2{font-size:13.5px;margin:18px 0 6px;padding-bottom:4px;border-bottom:2px solid #263341}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #c9d1d8;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f2f5f7;width:30%}.meta th{width:15%}ol,ul{margin:0;padding-left:20px;font-size:12px;line-height:1.7}.foot{margin-top:20px;font-size:10.5px;color:#6b7782;border-top:1px solid #c9d1d8;padding-top:8px}";
  function fileStamp() { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()); }
  function exportPdf(list, title) {
    if (!list.length) return say('저장할 계산이 없어요');
    const w = window.open('', '_blank'); if (!w) return say('팝업이 막혀 있어요. 팝업을 허용해 주세요');
    w.document.write('<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' + DOC_CSS + '.bar{position:sticky;top:0;background:#263341;color:#fff;padding:10px 16px;display:flex;gap:12px;align-items:center;font-size:13px}.bar button{min-height:56px;padding:0 20px;border:0;border-radius:8px;background:#e9894e;color:#fff;font:700 14px inherit;cursor:pointer}.page{max-width:780px;margin:20px auto;padding:36px 44px;background:#fff;box-shadow:0 4px 20px #0001}body{background:#eef1f4;margin:0}@media print{.bar{display:none}body{background:#fff}.page{box-shadow:none;margin:0;padding:0}}</style></head><body><div class="bar"><button onclick="print()">PDF로 저장 · 인쇄</button><span>인쇄 창에서 대상을 \'PDF로 저장\'으로 고르세요. 계산 ' + list.length + '건</span></div>' + docBody(list) + '</body></html>');
    w.document.close();
  }
  function exportWord(list, title) {
    if (!list.length) return say('저장할 계산이 없어요');
    const html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' + DOC_CSS + '</style></head><body>' + docBody(list) + '</body></html>';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff', html], { type: 'application/msword' })); a.download = title.replace(/[\\/:*?"<>|\s]+/g, '_') + '.doc';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function renderLogs() {
    document.querySelectorAll('.calc-log[data-sec]').forEach(box => {
      const sec = box.dataset.sec, list = records().filter(r => secOf(r) === sec), off = picked[sec] || (picked[sec] = new Set());
      if (!list.length) { box.hidden = true; box.innerHTML = ''; return; }
      box.hidden = false;
      const n = list.filter(r => !off.has(r.id)).length;
      box.innerHTML = '<div class="log-head"><div><p class="overline">CALCULATION LIST</p><h3>계산 목록 <span>' + list.length + '건</span></h3><p class="hint">체크한 계산을 한 파일로 저장해요. 계산할 때마다 여기에 자동으로 쌓여요.</p></div><div class="log-btns"><button type="button" class="btn" data-log-pdf="' + sec + '"' + (n ? '' : ' disabled') + '>PDF로 저장 (' + n + ')</button><button type="button" class="btn ghost" data-log-doc="' + sec + '"' + (n ? '' : ' disabled') + '>워드로 저장 (' + n + ')</button></div></div>' +
        '<div class="log-wrap"><table class="log-table"><thead><tr><th><input type="checkbox" data-log-all="' + sec + '"' + (n === list.length ? ' checked' : '') + ' aria-label="전체 선택"></th><th>시각</th><th>입력 조건</th><th>결과</th><th></th></tr></thead><tbody>' +
        list.map(r => '<tr><td><input type="checkbox" data-log-pick="' + r.id + '" data-sec="' + sec + '"' + (off.has(r.id) ? '' : ' checked') + ' aria-label="선택"></td><td class="log-t">' + stamp(r.at) + '</td><td>' + r.inputs.slice(0, 4).map(x => esc(x[0]) + ' <b>' + esc(x[1]) + '</b>').join('<br>') + '</td><td>' + r.results.slice(0, 3).map(x => esc(x[0]) + ' <b class="log-r">' + esc(x[1]) + '</b>').join('<br>') + '</td><td><button type="button" class="small-button" data-del="' + r.id + '">삭제</button></td></tr>').join('') + '</tbody></table></div>';
    });
  }
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.logPick) { const s = picked[t.dataset.sec] || (picked[t.dataset.sec] = new Set()); t.checked ? s.delete(t.dataset.logPick) : s.add(t.dataset.logPick); renderLogs(); }
    else if (t.dataset.logAll) { const sec = t.dataset.logAll, s = picked[sec] = new Set(); if (!t.checked) records().filter(r => secOf(r) === sec).forEach(r => s.add(r.id)); renderLogs(); }
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-log-pdf],[data-log-doc]'); if (!b) return;
    const sec = b.dataset.logPdf || b.dataset.logDoc, off = picked[sec] || new Set(), list = records().filter(r => secOf(r) === sec && !off.has(r.id)).reverse();
    const name = (list[0] && list[0].name || '계산').replace(/\s*·\s*/g, '·');
    const title = 'SAEMA-I_' + name + '_계산목록_' + fileStamp();
    if (b.dataset.logPdf) exportPdf(list, title); else exportWord(list, title);
  });

  /* ---------- 시작 ---------- */
  function init() {
    hookOld(); pfc(); short(); motor(); loss(); loadAgg();
    bindSearch('hq', 'hqList');
    $('hubQ') && $('hubQ').addEventListener('input', renderHub);
    renderHub(); renderRecent(); renderReports(); renderLogs(); renderLogs();
    $('repDocAll') && ($('repDocAll').onclick = () => exportWord(records().slice().reverse(), 'SAEMA-I_계산기록_전체_' + fileStamp()));
    $('repPdfAll') && ($('repPdfAll').onclick = () => exportPdf(records().slice().reverse(), 'SAEMA-I_계산기록_전체_' + fileStamp()));
    $('repCsvAll') && ($('repCsvAll').onclick = () => { const l = records(); if (!l.length) return say('기록이 없어요'); download('SAEMA-I_계산기록_전체.csv', csvOf(l)); });
    $('repClear') && ($('repClear').onclick = () => { if (records().length && confirm('계산 기록을 모두 지울까요? 되돌릴 수 없어요.')) { store(RKEY, []); renderRecent(); renderReports(); renderLogs(); } });
    window.addEventListener('storage', e => { if (e.key === RKEY) { renderRecent(); renderReports(); renderLogs(); } });
  }
  window.SAEMA = { record, update, report, csv, CALCS };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
