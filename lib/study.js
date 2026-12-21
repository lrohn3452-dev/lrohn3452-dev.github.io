/* SAEMA-I 자격증 공식 학습 (공식과 용어 탭)
 * 과목 → 단원 → 공식을 고르고 값을 넣으면 답과 풀이 과정을 보여 줘요.
 * 교재 대조 확인은 VERIFY에만 적어요. 팀원이 교재와 대조한 뒤 확인자·날짜·교재(쪽)를 채우면 "교재 대조 완료"로 바뀌어요.
 * 교재 문장은 옮기지 않고 쪽수만 적어요. 서버로 보내는 것 없음.
 */
(function () {
  const VERIFY = {
    // 예: ohm: { by: '홍길동', date: '2026-12-22', source: '교재명 p.34' },
  };

  // AI 계산 대조 (교재 대조 아님): 2026-12-21 AI(Claude)가 예시 값으로 앱과 따로 계산해 답이 맞는지 확인한 공식.
  // 형식 → 예시 입력 → 기대 답. 교재와 대조하면 위 VERIFY에 적어 주세요 (VERIFY가 있으면 그 표시가 우선).
  const AI_CHECK = {
    ohm: "I=2, R=5 → 10",
    series: "R1=10, R2=20, R3=30 → 60",
    parallel: "R1=10, R2=20 → 6.667",
    vdiv: "V=12, R1=2, R2=4 → 4 / 8",
    idiv: "I=6, R1=2, R2=4 → 4 / 2",
    dcpower: "V=10, I=2 → 20",
    energy: "P=100, t=5 → 500",
    ac1: "V=220, I=10, pf=0.9 → 1980",
    ac3: "V=380, I=10, pf=0.85 → 5595",
    spq: "V=220, I=10, pf=0.8 → 2200 / 1760 / 1320",
    res: "L=100, A=2.5 → 0.6897",
    rc: "R=10, C=100 → 1000",
    rl: "L=100, R=10 → 10",
    coul: "q1=1, q2=1, r=0.1 → 0.9",
    capp: "es=1, A=0.01, d=1 → 88.55",
    wc: "C=100, V=400 → 8",
    hline: "I=10, r=0.1 → 15.92",
    vd: "sys=3p3w, V=380, I=30, L=100, A=10 → 2.432",
    wsz: "sys=3p4w, V=380, I=30, L=80, pct=5 → 3.894",
    cap: "P=100, pf1=0.75, pf2=0.95 → 55.32",
    isc: "kva=500, z=5, V=380 → 15.19",
    mot: "P=11, V=380, pf=0.85, eff=0.9 → 21.85",
    hp: "HP=20 → 14.92",
    mst: "P=22, V=380, pf=0.85, eff=0.9, st=dol, L=80, A=10, pfs=0.3 → 6.147",
    tr: "P=60, d=70, pf=0.9, m=20 → 56",
    fb: "G=10, H=1 → 0.9091",
    izc: "A=4, meth=B1, n=3, ins=xlpe, t=45, g=4 → 20.92",
    pe: "A=35, ik=3, t=0.1, k=143 → 16",
    heat: "nb=12, wb=15, lf=70, nm=8, wm=8, il=3, w=0.8, h=2, dp=0.6 → 152.2"
  };

  const U = {
    V: { V: 1, kV: 1e3, mV: 1e-3 },
    A: { A: 1, mA: 1e-3, kA: 1e3 },
    R: { 'Ω': 1, 'kΩ': 1e3, 'MΩ': 1e6 },
    W: { W: 1, kW: 1e3 },
    VA: { VA: 1, kVA: 1e3 },
    Wh: { Wh: 1, kWh: 1e3 },
    h: { h: 1 },
    pf: { '': 1 },
  };
  const BASE = { V: 'V', A: 'A', R: 'Ω', W: 'W', VA: 'VA', Wh: 'Wh', h: 'h', pf: '' };

  // 숫자 표시: 유효숫자 4자리 정도
  const nf = x => {
    if (!isFinite(x)) return '-';
    const a = Math.abs(x);
    const d = a === 0 ? 0 : a >= 1000 ? 1 : a >= 100 ? 2 : a >= 1 ? 3 : 4;
    return Number(x.toFixed(d)).toLocaleString('ko-KR', { maximumFractionDigits: 6 });
  };
  const q = (x, k) => `${nf(x)} ${BASE[k]}`.trim();

  const F = [
    {
      id: 'ohm', subject: '회로이론', unit: '직류회로', name: '옴의 법칙', expr: 'V = I × R',
      note: '저항에 흐르는 전류는 전압에 비례하고 저항에 반비례해요.',
      vars: { V: ['전압', 'V'], I: ['전류', 'A'], R: ['저항', 'R'] },
      targets: ['V', 'I', 'R'],
      calc(t, v) {
        if (t === 'V') { const r = v.I * v.R; return { res: [['전압 V', r, 'V']], steps: [`V = I × R = ${q(v.I, 'A')} × ${q(v.R, 'R')} = ${q(r, 'V')}`] }; }
        if (t === 'I') { const r = v.V / v.R; return { res: [['전류 I', r, 'A']], steps: [`I = V ÷ R = ${q(v.V, 'V')} ÷ ${q(v.R, 'R')} = ${q(r, 'A')}`] }; }
        const r = v.V / v.I; return { res: [['저항 R', r, 'R']], steps: [`R = V ÷ I = ${q(v.V, 'V')} ÷ ${q(v.I, 'A')} = ${q(r, 'R')}`] };
      },
    },
    {
      id: 'series', subject: '회로이론', unit: '직류회로', name: '직렬 합성저항', expr: 'R = R₁ + R₂ + R₃',
      note: '직렬로 이으면 저항이 그대로 더해져요. R₃이 없으면 비워 두세요.',
      vars: { R1: ['저항 R₁', 'R'], R2: ['저항 R₂', 'R'], R3: ['저항 R₃ (선택)', 'R', true] },
      targets: ['R'], tLabel: { R: '합성저항 R' },
      calc(t, v) {
        const xs = [v.R1, v.R2, v.R3].filter(x => x != null), r = xs.reduce((a, b) => a + b, 0);
        return { res: [['합성저항 R', r, 'R']], steps: [`R = ${xs.map(x => q(x, 'R')).join(' + ')} = ${q(r, 'R')}`] };
      },
    },
    {
      id: 'parallel', subject: '회로이론', unit: '직류회로', name: '병렬 합성저항', expr: '1/R = 1/R₁ + 1/R₂ + 1/R₃',
      note: '병렬로 이으면 합성저항은 가장 작은 저항보다 작아져요. 2개일 때는 R = R₁R₂ ÷ (R₁ + R₂).',
      vars: { R1: ['저항 R₁', 'R'], R2: ['저항 R₂', 'R'], R3: ['저항 R₃ (선택)', 'R', true] },
      targets: ['R'], tLabel: { R: '합성저항 R' },
      calc(t, v) {
        const xs = [v.R1, v.R2, v.R3].filter(x => x != null), inv = xs.reduce((a, b) => a + 1 / b, 0), r = 1 / inv;
        const steps = [`1/R = ${xs.map(x => `1/${q(x, 'R')}`).join(' + ')} = ${nf(inv)} S`, `R = 1 ÷ ${nf(inv)} = ${q(r, 'R')}`];
        if (xs.length === 2) steps.push(`확인 (2개 공식): R₁R₂ ÷ (R₁ + R₂) = ${nf(xs[0] * xs[1])} ÷ ${nf(xs[0] + xs[1])} = ${q(r, 'R')}`);
        return { res: [['합성저항 R', r, 'R']], steps };
      },
    },
    {
      id: 'vdiv', subject: '회로이론', unit: '직류회로', name: '전압 분배 (직렬)', expr: 'V₁ = V × R₁ ÷ (R₁ + R₂)',
      note: '직렬 회로에서 각 저항에 걸리는 전압은 저항 크기에 비례해요.',
      vars: { V: ['전체 전압 V', 'V'], R1: ['저항 R₁', 'R'], R2: ['저항 R₂', 'R'] },
      targets: ['V1'], tLabel: { V1: 'R₁·R₂ 전압' },
      calc(t, v) {
        const s = v.R1 + v.R2, v1 = v.V * v.R1 / s, v2 = v.V * v.R2 / s;
        return { res: [['R₁ 전압 V₁', v1, 'V'], ['R₂ 전압 V₂', v2, 'V']], steps: [`R₁ + R₂ = ${q(v.R1, 'R')} + ${q(v.R2, 'R')} = ${q(s, 'R')}`, `V₁ = ${q(v.V, 'V')} × ${q(v.R1, 'R')} ÷ ${q(s, 'R')} = ${q(v1, 'V')}`, `V₂ = ${q(v.V, 'V')} × ${q(v.R2, 'R')} ÷ ${q(s, 'R')} = ${q(v2, 'V')}`, `확인: V₁ + V₂ = ${q(v1 + v2, 'V')}`] };
      },
    },
    {
      id: 'idiv', subject: '회로이론', unit: '직류회로', name: '전류 분배 (병렬)', expr: 'I₁ = I × R₂ ÷ (R₁ + R₂)',
      note: '병렬 회로에서는 저항이 작은 쪽으로 전류가 더 많이 흘러요. 분자에 상대편 저항이 들어가요.',
      vars: { I: ['전체 전류 I', 'A'], R1: ['저항 R₁', 'R'], R2: ['저항 R₂', 'R'] },
      targets: ['I1'], tLabel: { I1: 'R₁·R₂ 전류' },
      calc(t, v) {
        const s = v.R1 + v.R2, i1 = v.I * v.R2 / s, i2 = v.I * v.R1 / s;
        return { res: [['R₁ 전류 I₁', i1, 'A'], ['R₂ 전류 I₂', i2, 'A']], steps: [`R₁ + R₂ = ${q(s, 'R')}`, `I₁ = ${q(v.I, 'A')} × ${q(v.R2, 'R')} ÷ ${q(s, 'R')} = ${q(i1, 'A')}`, `I₂ = ${q(v.I, 'A')} × ${q(v.R1, 'R')} ÷ ${q(s, 'R')} = ${q(i2, 'A')}`, `확인: I₁ + I₂ = ${q(i1 + i2, 'A')}`] };
      },
    },
    {
      id: 'dcpower', subject: '회로이론', unit: '전력', name: '직류 전력', expr: 'P = V × I = I² × R = V² ÷ R',
      note: '전압·전류·저항 중 아는 값 2개만 넣으면 돼요. 나머지 칸은 비워 두세요.',
      vars: { V: ['전압 V', 'V', true], I: ['전류 I', 'A', true], R: ['저항 R', 'R', true] },
      targets: ['P'], tLabel: { P: '전력 P' }, need: 2,
      calc(t, v) {
        let p, s;
        if (v.V != null && v.I != null) { p = v.V * v.I; s = `P = V × I = ${q(v.V, 'V')} × ${q(v.I, 'A')} = ${q(p, 'W')}`; }
        else if (v.I != null && v.R != null) { p = v.I * v.I * v.R; s = `P = I² × R = (${q(v.I, 'A')})² × ${q(v.R, 'R')} = ${q(p, 'W')}`; }
        else { p = v.V * v.V / v.R; s = `P = V² ÷ R = (${q(v.V, 'V')})² ÷ ${q(v.R, 'R')} = ${q(p, 'W')}`; }
        return { res: [['전력 P', p, 'W']], steps: [s].concat(p >= 1000 ? [`= ${nf(p / 1000)} kW`] : []) };
      },
    },
    {
      id: 'energy', subject: '회로이론', unit: '전력', name: '전력량', expr: 'W = P × t',
      note: '전력에 사용 시간을 곱하면 전력량이에요. 전기요금은 kWh 기준이에요.',
      vars: { P: ['전력 P', 'W'], t: ['사용 시간 t', 'h'], W: ['전력량 W', 'Wh'] },
      targets: ['W', 'P', 't'],
      calc(t, v) {
        if (t === 'W') { const r = v.P * v.t; return { res: [['전력량 W', r, 'Wh']], steps: [`W = P × t = ${q(v.P, 'W')} × ${q(v.t, 'h')} = ${q(r, 'Wh')}`, `= ${nf(r / 1000)} kWh`] }; }
        if (t === 'P') { const r = v.W / v.t; return { res: [['전력 P', r, 'W']], steps: [`P = W ÷ t = ${q(v.W, 'Wh')} ÷ ${q(v.t, 'h')} = ${q(r, 'W')}`] }; }
        const r = v.W / v.P; return { res: [['사용 시간 t', r, 'h']], steps: [`t = W ÷ P = ${q(v.W, 'Wh')} ÷ ${q(v.P, 'W')} = ${q(r, 'h')}`] };
      },
    },
    {
      id: 'ac1', subject: '회로이론', unit: '교류전력', name: '단상 교류 전력', expr: 'P = V × I × cosθ',
      note: '교류에서는 역률(cosθ)만큼만 실제 일을 해요. 히터는 역률 1, 전동기는 0.8 안팎이에요.',
      vars: { V: ['전압 V', 'V'], I: ['전류 I', 'A'], pf: ['역률 cosθ', 'pf'], P: ['유효전력 P', 'W'] },
      targets: ['P', 'I'],
      calc(t, v) {
        if (t === 'P') { const r = v.V * v.I * v.pf; return { res: [['유효전력 P', r, 'W']], steps: [`P = ${q(v.V, 'V')} × ${q(v.I, 'A')} × ${nf(v.pf)} = ${q(r, 'W')}`] }; }
        const r = v.P / (v.V * v.pf); return { res: [['전류 I', r, 'A']], steps: [`I = P ÷ (V × cosθ) = ${q(v.P, 'W')} ÷ (${q(v.V, 'V')} × ${nf(v.pf)}) = ${q(r, 'A')}`] };
      },
    },
    {
      id: 'ac3', subject: '회로이론', unit: '교류전력', name: '3상 교류 전력', expr: 'P = √3 × V × I × cosθ',
      note: 'V는 선간전압, I는 선전류예요. 평형 3상 기준이에요.',
      vars: { V: ['선간전압 V', 'V'], I: ['선전류 I', 'A'], pf: ['역률 cosθ', 'pf'], P: ['유효전력 P', 'W'] },
      targets: ['P', 'I'],
      calc(t, v) {
        const k = Math.sqrt(3);
        if (t === 'P') { const r = k * v.V * v.I * v.pf; return { res: [['유효전력 P', r, 'W']], steps: [`√3 = ${nf(k)}`, `P = ${nf(k)} × ${q(v.V, 'V')} × ${q(v.I, 'A')} × ${nf(v.pf)} = ${q(r, 'W')}`].concat(r >= 1000 ? [`= ${nf(r / 1000)} kW`] : []) }; }
        const r = v.P / (k * v.V * v.pf); return { res: [['선전류 I', r, 'A']], steps: [`I = P ÷ (√3 × V × cosθ) = ${q(v.P, 'W')} ÷ (${nf(k)} × ${q(v.V, 'V')} × ${nf(v.pf)}) = ${q(r, 'A')}`] };
      },
    },
    {
      id: 'spq', subject: '회로이론', unit: '교류전력', name: '피상·유효·무효전력', expr: 'S = V × I,  P = S cosθ,  Q = S sinθ,  S² = P² + Q²',
      note: '단상 기준이에요. 3상은 S = √3 × V × I로 바꿔서 같은 관계를 써요.',
      vars: { V: ['전압 V', 'V'], I: ['전류 I', 'A'], pf: ['역률 cosθ', 'pf'] },
      targets: ['S'], tLabel: { S: 'S · P · Q' },
      calc(t, v) {
        const S = v.V * v.I, sn = Math.sqrt(Math.max(0, 1 - v.pf * v.pf)), P = S * v.pf, Q = S * sn;
        return { res: [['피상전력 S', S, 'VA'], ['유효전력 P', P, 'W'], ['무효전력 Q', Q, 'var']], steps: [`S = ${q(v.V, 'V')} × ${q(v.I, 'A')} = ${nf(S)} VA`, `sinθ = √(1 − cos²θ) = √(1 − ${nf(v.pf)}²) = ${nf(sn)}`, `P = ${nf(S)} × ${nf(v.pf)} = ${nf(P)} W`, `Q = ${nf(S)} × ${nf(sn)} = ${nf(Q)} var`, `확인: √(P² + Q²) = ${nf(Math.hypot(P, Q))} VA`] };
      },
    },
  ];
  BASE.var = 'var';

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // 추가 공식 연결부: index.html의 window.SAEMA_STUDY_EXT가 과목별 공식을 더해요 (없으면 그대로).
  const EXT = window.SAEMA_STUDY_EXT;
  if (EXT) { Object.assign(U, EXT.U || {}); Object.assign(BASE, EXT.BASE || {}); try { F.push(...EXT.F(q, nf)); } catch (e) { console.warn('추가 공식 오류', e); } }
  const subjects = [...new Set(F.map(f => f.subject))];
  let cur = null, target = null;

  const css = `
  .st-card{background:#fff;border:1px solid #ece4dc;border-radius:12px;padding:20px 22px;margin:0 0 18px}
  .st-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
  .st-head h3{margin:2px 0 4px;font-size:18px}.st-head p{margin:0;font-size:13px;color:#6b7782}
  .st-pick{display:grid;grid-template-columns:repeat(2,minmax(0,220px));gap:10px;margin:16px 0 6px}
  .st-pick label{font-size:12px;font-weight:700;color:#6b7782}
  .st-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;margin-top:8px}
  .st-f{position:relative;text-align:left;background:#fff;border:1px solid #ece4dc;border-radius:12px;padding:14px 16px;font:inherit;cursor:pointer;color:inherit}
  .st-f:hover{border-color:#e4ad84}.st-f[aria-pressed=true]{border-color:#d98a55;background:#fffaf5;box-shadow:0 0 0 2px #f6dcc7}
  .st-f b{display:block;font-size:15px;margin:4px 0 2px}.st-f code{font-family:inherit;font-size:12.5px;color:#6b7782}
  .st-badge{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;border-radius:999px;padding:2px 9px}
  .st-badge.ok{background:#e8f5ec;color:#1f7a3f}.st-badge.ai{background:#eef3fb;color:#2f5f9e}.st-badge.no{background:#f1f3f5;color:#7d8893}
  .st-box{margin-top:18px;border-top:2px solid #f6d6bd;padding-top:16px}
  .st-expr{font-size:22px;font-weight:800;color:#25313d;margin:6px 0}
  .st-note{font-size:13px;color:#5d6a76;margin:0 0 12px}
  .st-tg{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 12px;font-size:13px;color:#6b7782}
  .st-tg button{border:1px solid #efd3bd;background:#fdf3ea;color:#a8602f;border-radius:8px;padding:0 14px;font:inherit;font-weight:600;cursor:pointer}
  .st-tg button{min-height:40px!important;height:40px;position:relative}.st-tg button::after{content:'';position:absolute;left:0;right:0;top:-8px;bottom:-8px}
  .st-tg button[aria-pressed=true]{background:#d58b5e;border-color:#d58b5e;color:#fff}
  .st-in{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px 14px}
  .st-in label{display:block;font-size:12px;font-weight:700;color:#6b7782;margin-bottom:2px}
  .st-row{display:flex;gap:6px}.st-row input{flex:1;min-width:0}.st-row select{width:86px!important;flex:none}
  .st-act{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}
  .st-out{margin-top:14px;background:#fffaf5;border:1px solid #f3dccb;border-radius:10px;padding:14px 16px}
  .st-ans{display:flex;flex-wrap:wrap;gap:8px 22px;margin-bottom:8px}.st-ans div{font-size:13px;color:#6b7782}.st-ans b{display:block;font-size:20px;color:#b9672f}
  .st-out ol{margin:6px 0 0;padding-left:20px;font-size:13.5px;line-height:1.9;color:#33414d}
  .st-err{color:#c0392b;font-size:13px;margin-top:10px}
  .st-ver{margin-top:12px;font-size:12px;color:#7d8893}
  .st-foot{margin:14px 0 0;font-size:12px;color:#8b949c}
  @media(max-width:720px){.st-pick{grid-template-columns:1fr 1fr}}
  `;

  function badge(id) {
    const v = VERIFY[id];
    return v ? `<span class="st-badge ok">✓ 교재 대조 완료</span>` : AI_CHECK[id] ? `<span class="st-badge ai">AI 계산 대조</span>` : `<span class="st-badge no">확인 전</span>`;
  }

  function mount() {
    const box = document.getElementById('studyBox'); if (!box || box.dataset.ready) return;
    box.dataset.ready = '1';
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    box.innerHTML = `<div class="st-card">
      <div class="st-head"><div><p class="overline">STUDY · 자격증 공식</p><h3>공식 고르고 바로 풀기</h3><p>과목 → 단원 → 공식을 고르면 공식과 설명이 나오고, 값을 넣으면 답과 풀이 과정을 보여 줘요. (전기기사·전기산업기사 기초)</p></div>
      <span style="align-self:center;display:flex;gap:6px;flex-wrap:wrap"><span class="st-badge ok">✓ 교재 대조 = 팀원이 교재와 대조</span><span class="st-badge ai">AI 계산 대조 = 예시 값으로 따로 계산해 맞는지만 확인 (교재 대조 아님)</span></span></div>
      <div class="st-pick"><div><label for="stSub">과목</label><select id="stSub">${subjects.map(s => `<option>${esc(s)}</option>`).join('')}</select></div>
      <div><label for="stUnit">단원</label><select id="stUnit"></select></div></div>
      <div class="st-list" id="stList"></div>
      <div class="st-box" id="stBox" hidden></div>
      <p class="st-foot">계산 결과와 풀이는 학습·검토용 참고 자료예요. 실제 설계·시공 판단은 현행 KEC와 제조사 자료를 확인한 전기기술자가 합니다.</p>
    </div>`;
    const sub = box.querySelector('#stSub'), unit = box.querySelector('#stUnit');
    const fillUnits = () => { const us = [...new Set(F.filter(f => f.subject === sub.value).map(f => f.unit))]; unit.innerHTML = us.map(u => `<option>${esc(u)}</option>`).join(''); list(); };
    const list = () => {
      const fs = F.filter(f => f.subject === sub.value && f.unit === unit.value);
      box.querySelector('#stList').innerHTML = fs.map(f => `<button type="button" class="st-f" data-id="${f.id}" aria-pressed="${cur && cur.id === f.id}">${badge(f.id)}<b>${esc(f.name)}</b><code>${esc(f.expr)}</code></button>`).join('');
    };
    sub.addEventListener('change', fillUnits); unit.addEventListener('change', list);
    box.querySelector('#stList').addEventListener('click', e => { const b = e.target.closest('.st-f'); if (!b) return; cur = F.find(f => f.id === b.dataset.id); target = cur.targets[0]; list(); show(); box.querySelector('#stBox').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
    fillUnits();

    function inputKeys() { return Object.keys(cur.vars).filter(k => !(cur.targets.includes(k) && k === target)); }

    function show() {
      const f = cur, v = VERIFY[f.id], el = box.querySelector('#stBox'); el.hidden = false;
      const keys = inputKeys();
      el.innerHTML = `<div class="st-head"><div><b style="font-size:17px">${esc(f.name)}</b> ${badge(f.id)}</div></div>
        <div class="st-expr">${esc(f.expr)}</div>
        <p class="st-note">${esc(f.note)}<br>${Object.entries(f.vars).map(([k, x]) => `${esc(x[0])} [${esc(BASE[x[1]] || '-')}]`).join(' · ')}</p>
        ${f.targets.length > 1 ? `<div class="st-tg">구할 값: ${f.targets.map(t => `<button type="button" data-t="${t}" aria-pressed="${t === target}">${esc((f.vars[t] || [t])[0])}</button>`).join('')}</div>` : ''}
        <div class="st-in">${keys.map(k => { const [lab, u, opt, ch, ex] = f.vars[k]; if (Array.isArray(ch)) return `<div><label for="st-${k}">${esc(lab)}</label><select id="st-${k}" data-k="${k}">${ch.map(([cv, cl]) => `<option value="${esc(cv)}"${String(cv) === String(ex) ? ' selected' : ''}>${esc(cl)}</option>`).join('')}</select></div>`; const us = Object.keys(U[u]); return `<div><label for="st-${k}">${esc(lab)}</label><div class="st-row"><input id="st-${k}" data-k="${k}" type="number" step="any" inputmode="decimal" placeholder="${opt ? '비워도 됨' : (ex != null ? '예: ' + ex : '값 입력')}">${us.length > 1 ? `<select data-u="${k}" aria-label="${esc(lab)} 단위">${us.map(x => `<option>${esc(x)}</option>`).join('')}</select>` : (u === 'pf' ? '' : `<select data-u="${k}" aria-label="단위" disabled><option>${esc(us[0])}</option></select>`)}</div></div>`; }).join('')}</div>
        <div class="st-act"><button type="button" class="btn" id="stGo">계산하기</button><button type="button" class="btn ghost" id="stSave" disabled>계산 기록에 저장</button></div>
        <div id="stOut"></div>
        <p class="st-ver">${v ? `교재 대조: ${esc(v.by)} · ${esc(v.date)} · ${esc(v.source)}` : (AI_CHECK[f.id] ? `AI 계산 대조 (2026-12-21): 예시 ${esc(AI_CHECK[f.id])} 로 따로 계산한 답과 앱 답이 같았어요. 교재 대조는 아직이에요.` : '아직 팀원이 교재와 대조하지 않은 공식이에요. 대조가 끝나면 ✓ 표시와 출처(교재·쪽)가 붙어요.')}</p>`;
      el.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => { target = b.dataset.t; show(); }));
      el.querySelector('#stGo').addEventListener('click', run);
      el.querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') run(); }));
    }

    let last = null;
    function run() {
      const f = cur, el = box.querySelector('#stBox'), out = el.querySelector('#stOut'), vals = {}, conv = [], given = [];
      let missing = [];
      for (const k of inputKeys()) {
        const inp = el.querySelector(`#st-${k}`), raw = inp.value.trim(), [lab, u, opt] = f.vars[k];
        if (Array.isArray(f.vars[k][3])) { vals[k] = inp.value; given.push([lab, inp.options[inp.selectedIndex].text]); continue; }
        const sel = el.querySelector(`[data-u="${k}"]`), us = sel ? sel.value : Object.keys(U[u])[0], fac = U[u][us] ?? 1;
        if (raw === '') { if (!opt) missing.push(lab); vals[k] = null; continue; }
        const n = parseFloat(raw);
        if (!isFinite(n)) { missing.push(lab); continue; }
        vals[k] = n * fac; given.push([lab, `${raw} ${us}`.trim()]);
        if (fac !== 1) conv.push(`${lab}: ${raw} ${us} = ${q(vals[k], u)}`);
      }
      const filled = Object.values(vals).filter(x => x != null).length;
      let err = '';
      if (missing.length) err = `${missing.join(', ')} 값을 넣어 주세요.`;
      else if (f.need && filled < f.need) err = `아는 값 ${f.need}개를 넣어 주세요.`;
      else if (Object.values(vals).some(x => x != null && x <= 0)) err = '0보다 큰 값을 넣어 주세요.';
      else if (vals.pf != null && (vals.pf <= 0 || vals.pf > 1)) err = '역률은 0보다 크고 1 이하로 넣어 주세요.';
      if (err) { out.innerHTML = `<p class="st-err">${esc(err)}</p>`; el.querySelector('#stSave').disabled = true; return; }
      const r = f.calc(target, vals);
      if (r.res.some(x => !isFinite(x[1]))) { out.innerHTML = '<p class="st-err">계산할 수 없는 조합이에요. 값을 확인해 주세요.</p>'; return; }
      const steps = conv.length ? ['단위 맞추기 → ' + conv.join(', ')].concat(r.steps) : r.steps;
      out.innerHTML = `<div class="st-out"><div class="st-ans">${r.res.map(([l, x, u]) => `<div>${esc(l)}<b>${esc(q(x, u))}</b></div>`).join('')}</div><b style="font-size:13px">풀이 과정</b><ol>${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>`;
      last = { f, given, steps, res: r.res };
      const sv = el.querySelector('#stSave'); sv.disabled = !(window.SAEMA && window.SAEMA.record);
      sv.onclick = () => {
        if (!last || !window.SAEMA) return;
        const v = VERIFY[last.f.id];
        window.SAEMA.record({
          sec: 'study', code: 'EDU-' + String(F.indexOf(last.f) + 1).padStart(3, '0'), name: last.f.name,
          inputs: last.given, formula: [last.f.expr], steps: last.steps,
          results: last.res.map(([l, x, u]) => [l, q(x, u)]),
          basis: [last.f.note, v ? `교재 대조: ${v.by} · ${v.date} · ${v.source}` : '교재 대조 전 공식'],
          cautions: ['학습·검토용 참고 자료예요. 최종 판단은 전기기술자가 합니다.'],
        });
        sv.textContent = '저장했어요'; sv.disabled = true;
      };
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
