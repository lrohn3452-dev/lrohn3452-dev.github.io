// SAEMA-I 전기 공식 엔진 (팀원 "전기 공식 도우미" 새마 A의 계산·도면 글자 해석 코드를 그대로 옮김)
// 회로 판정: KEC 212.4.1 · 232.3.9 · 231.3.1, IEC 60364-5-52 허용전류 표, 모터 회로 부품, 변압기 용량
let uid=1;
const newRow=o=>({id:uid++,kind:'gen',start:'dol',invMC:'no',eff:0.9,name:'새 회로',sys:'3p4w',V:380,mode:'P',val:'',pf:0.9,L:30,meth:'B1',use:'other',wire:'auto',brk:'auto',ai:false,...o});

const K={'1p2w':35.6,'3p3w':30.8,'3p4w':17.8};
const SN={'1p2w':'단상2선 220V','3p3w':'3상3선 380V','3p4w':'3상4선 380/220V'};
const SIZES=[1.5,2.5,4,6,10,16,25,35,50,70,95,120];
const AMP={B1:{2:[17.5,24,32,41,57,76,101,125,151,192,232,269],3:[15.5,21,28,36,50,68,89,110,134,171,207,239]},C:{2:[19.5,27,36,46,63,85,112,138,168,213,258,299],3:[17.5,24,32,41,57,76,96,119,144,184,223,259]},E:{2:[22,30,40,51,70,94,119,148,180,232,282,328],3:[18.5,25,34,43,60,80,101,126,153,196,238,276]}};
const MN={B1:'전선관 안 절연전선(B1)',C:'벽 직접 고정 케이블(C)',E:'케이블 트레이·공중 다심 케이블(E)'};
const METH_OPT=['B1','C','E'],METH_LB={B1:'전선관(B1)',C:'벽 고정(C)',E:'케이블 트레이(E)'};
const BRK=[6,10,13,16,20,25,30,32,40,50,60,63,75,80,100,125,150,160,200,225,250];
const BIG=[...BRK,315,400,500,630,800,1000,1250,1600,2000,2500,3200];
const KVA=[5,10,15,20,30,50,75,100,150,200,300,500,750,1000,1500,2000];
const KAS=[2.5,5,10,14,18,25,35,50,65,85,100,150];
/* XLPE 90℃ 구리 (IEC 60364-5-52 표 B.52.5), PVC는 AMP (표 B.52.4) */
const AMPX={B1:{2:[23,31,42,54,75,100,133,164,198,253,306,354],3:[20,28,37,48,66,88,117,144,175,222,269,312]},C:{2:[24,33,45,58,80,107,138,171,209,269,328,382],3:[22,30,40,52,71,96,119,147,179,229,278,322]},E:{2:[26,36,49,63,86,115,149,185,225,289,352,410],3:[23,32,42,54,75,100,127,158,192,246,298,346]}};
/* 케이블 트레이(E) 다심 케이블: PVC 표 B.52.10, XLPE 표 B.52.12 · 트레이 1단 밀착 집합 보정 표 B.52.20 (확인 필요) */
const CGE=[1,1,0.88,0.82,0.79,0.78,0.76,0.75,0.74,0.73];
/* 주위온도 보정 (표 B.52.14, 공기 중, 기준 30℃) · 집합 보정 (표 B.52.17, 묶음·관 속) */
const CT={pvc:{25:1.03,30:1,35:0.94,40:0.87,45:0.79,50:0.71,55:0.61,60:0.5},xlpe:{25:1.04,30:1,35:0.96,40:0.91,45:0.87,50:0.82,55:0.76,60:0.71}};
const CG=[1,1,0.8,0.7,0.65,0.6,0.57,0.54,0.52,0.5];
const INS={pvc:'PVC 70℃',xlpe:'XLPE 90℃(CV)'};
const ENV0={ins:'pvc',temp:30,grp:1};
let ENV={...ENV0};
const ctOf=(ins,t)=>{const k=Math.min(60,Math.max(25,Math.ceil((+t||30)/5)*5));return CT[ins==='xlpe'?'xlpe':'pvc'][k]};
const cgOf=(g,meth)=>(meth==='E'?CGE:CG)[Math.min(9,Math.max(1,Math.round(+g||1)))];
function izTab(meth,n,env=ENV){const base=(env.ins==='xlpe'?AMPX:AMP)[meth][n],ct=ctOf(env.ins,env.temp),cg=cgOf(env.grp,meth);return{meth,base,ct,cg,k:ct*cg,tab:base.map(z=>r2(z*ct*cg,1))}}
const envTxt=(env=ENV)=>{const ct=ctOf(env.ins,env.temp),cg=cgOf(env.grp);return`${INS[env.ins==='xlpe'?'xlpe':'pvc']}, 주위 ${+env.temp||30}℃, ${Math.round(+env.grp||1)}회로 집합 → Ct ${ct} × Cg ${cg} = ${r2(ct*cg,3)}`};
const izStep=(T,env=ENV)=>`보정 허용전류 I_Z' = 표 I_Z × Ct ${T.ct} × Cg ${T.cg} (${INS[env.ins==='xlpe'?'xlpe':'pvc']} ${env.ins==='xlpe'?'표 B.52.5':'표 B.52.4'}, 주위 ${+env.temp||30}℃ 표 B.52.14, ${Math.round(+env.grp||1)}회로 집합 ${T.meth==='E'?'트레이 표 B.52.20':'표 B.52.17'})`;
/* 120㎟ 한 조로 안 될 때 병렬 포설 대안 */
function parAlt(meth,n,test){const out=[];for(const k of[2,3,4])for(const s of[35,50,70,95,120]){const T=izTab(meth,n,{...ENV,grp:Math.min(9,Math.round(+ENV.grp||1)+k-1)}),z=T.tab[SIZES.indexOf(s)],t=test(k,s,z);if(t)out.push({k,s,A:k*s,txt:`${s}㎟×${k}조 (보정 허용전류 합 ${r2(k*z,0)}A, 강하 ${r2(t.p)}%)`})}
  out.sort((a,b)=>a.A-b.A||a.k-b.k);return out.slice(0,2)}
const parMsg=alts=>alts.length?`120㎟ 한 조로는 허용전류·전압강하 조건을 만족하지 못합니다. 병렬 포설 대안: ${alts.map(a=>a.txt).join(', ')}. 병렬 케이블은 같은 굵기·길이·경로로 포설하며, 조수만큼 다회선 보정을 더 반영했습니다.`:'4조 병렬로도 조건을 만족하지 못합니다. 버스덕트나 회로 분할을 검토하세요.';
/* 보호도체 최소 굵기 (KEC 142.3.2 표 142.3-1) */
const peOf=A=>A<=16?A:A<=35?16:SIZES.find(x=>x>=A/2)||A/2;
const r2=(x,d=2)=>Math.round(x*10**d)/10**d;
const refV=(sys,V)=>sys==='3p4w'?V/Math.sqrt(3):V;
const vdrop=(sys,V,L,I,A)=>{const e=K[sys]*L*I/(1000*A);return{e,p:e/refV(sys,V)*100}};
/* KEC 231.3.1: 저압 옥내배선 최소 2.5㎟ / FEED: 간선에서 이미 생긴 전압강하(%) */
const MIN_A=2.5,MINI=SIZES.indexOf(MIN_A);
let FEED=0;
const atLeast=i=>i<0?-1:Math.max(i,MINI);
function limitOf(sup,use,L,feeder){const base={lv:{light:3,other:5},hv:{light:6,other:8}}[sup][use];const extra=L>100?Math.min(0.005*(L-100),0.5):0;let total=Math.max(base+extra-FEED,0);const dv=feeder?DVD.feeder:DVD.branch;if(dv>0&&dv<total)total=dv;return{base,extra,feed:FEED,total,design:dv>0?dv:null}}
let DVD={feeder:null,branch:null};/* 도면 일반 사항의 전압강하 설계 기준 (예: 간선 2%, 분기 2%). KEC 한도보다 엄격할 때만 씀 */
const limTxt=l=>`${r2(l.total,3)}% (KEC 232.3.9 ${l.base}%${l.extra?` + 100m 초과 가산 ${r2(l.extra,3)}%`:''}${l.feed?` − 간선 강하 ${r2(l.feed)}%`:''})`;
const NOROOM='간선 전압강하가 허용치를 모두 써서 이 회로에 남은 여유가 없습니다. 간선을 먼저 굵게 하세요.';
function loadOf(r){const t=r.sys!=='1p2w',k=t?Math.sqrt(3):1;
  if(r.mode==='A'){const I=+r.val;return{I,P:k*r.V*I*r.pf/1000,step:null}}
  const P=+r.val,I=P*1000/(k*r.V*r.pf);
  return{I,P,step:`부하 전류 I = P×1000 ÷ (${t?'√3×':''}V×cosθ) = ${P}×1000 ÷ (${t?'1.732×':''}${r.V}×${r.pf}) = ${r2(I)} A`}}
function review(r,sup){
  if(r.kind==='motor')return reviewMotor(r,sup);
  if(!(r.V>0&&r.val>0&&r.pf>0&&r.pf<=1&&r.L>0))return{state:'idle'};
  const {I,P,step}=loadOf(r),n=r.sys==='1p2w'?2:3,T=izTab(r.meth,n),tab=T.tab,lim=limitOf(sup,r.use,r.L,r.feeder),st=step?[step]:[];
  if(lim.total<=0)return{state:'range',I,P,msg:NOROOM};
  const In=r.brk==='auto'?BIG.find(b=>b>=I&&b<=800):+r.brk;
  if(!In)return{state:'range',I,P,msg:`설계 전류 ${r2(I)}A가 800A를 넘습니다. 간선·모선(버스덕트) 설계로 따로 검토하세요.`};
  st.push(izStep(T));
  let A;
  if(r.wire==='auto'){const ai=atLeast(tab.findIndex(z=>z>=In)),di=atLeast(SIZES.findIndex(s=>vdrop(r.sys,r.V,r.L,I,s).p<=lim.total));
    if(ai<0||di<0)return{state:'range',I,P,In,msg:parMsg(parAlt(r.meth,n,(k,s,z)=>{const p=vdrop(r.sys,r.V,r.L,I,k*s).p;return k*z>=In&&p<=lim.total?{p}:null}))};
    A=SIZES[Math.max(ai,di)];
    st.push(`허용전류 조건: ${MN[r.meth]}, 부하 도체 ${n}개, 보정 후 I_Z' ≥ I_n ${In}A 이면서 ${MIN_A}㎟ 이상인 최소 굵기 → ${SIZES[ai]}㎟ (I_Z' ${tab[ai]}A)`,
      `전압강하 조건: ${limTxt(lim)} 이하가 되는 최소 굵기 → ${SIZES[di]}㎟`,`두 조건 중 굵은 쪽 → ${A}㎟`);
  }else A=+r.wire;
  const Iz=tab[SIZES.indexOf(A)],{e,p}=vdrop(r.sys,r.V,r.L,I,A);
  const c1=I<=In,c2=In<=Iz,c3=p<=lim.total+1e-9,c5=A>=MIN_A,ok=c1&&c2&&c3&&c5,fx=[];
  if(!c5)fx.push(`저압 옥내배선은 ${MIN_A}㎟ 이상이어야 합니다 (KEC 231.3.1). 전선을 ${MIN_A}㎟ 이상으로 바꾸세요.`);
  if(!c1){const b=BRK.find(x=>x>=I);fx.push(`차단기가 설계 전류보다 작아 정상 운전 중에도 떨어질 수 있습니다. ${b?b+'A 이상으로':'더 큰 정격으로'} 바꾸세요.`)}
  if(!c2){const ns=SIZES[atLeast(tab.findIndex(z=>z>=In))],alt=BRK.filter(b=>b>=I&&b<=Iz).pop();fx.push(`전선이 차단기보다 약해 과부하 때 전선이 먼저 과열됩니다. `+(ns?`전선을 ${ns}㎟ 이상으로`:'전선을 더 굵게')+(alt?` 바꾸거나 차단기를 ${alt}A로 낮추세요.`:' 바꾸세요.'))}
  if(!c3){const fs=SIZES.slice(MINI).find(s=>vdrop(r.sys,r.V,r.L,I,s).p<=lim.total);fx.push(fs?`전압강하가 큽니다. 전선을 ${fs}㎟ 이상으로 바꾸면 ${r2(vdrop(r.sys,r.V,r.L,I,fs).p)}%가 됩니다.`:parMsg(parAlt(r.meth,n,(k,s,z)=>{const p=vdrop(r.sys,r.V,r.L,I,k*s).p;return k*z>=In&&p<=lim.total?{p}:null})))}
  st.push(`차단기 정격 I_n: ${r.brk==='auto'?`설계 전류 ${r2(I)}A 이상인 최소 표준 정격 → ${In}A`:`지정값 ${In}A`}`,
    `전선 허용전류: ${A}㎟ → 표 ${T.base[SIZES.indexOf(A)]}A × ${r2(T.k,3)} = I_Z' ${Iz}A`,`조건 I_B ≤ I_n ≤ I_Z' (KEC 212.4.1): ${r2(I)} ${c1?'≤':'>'} ${In} ${c2?'≤':'>'} ${Iz}`,
    `최소 굵기 ${MIN_A}㎟ (KEC 231.3.1): ${A}㎟ → ${c5?'적합':'미달'}`,
    `전압강하 e = ${K[r.sys]}×${r.L}×${r2(I)} ÷ (1000×${A}) = ${r2(e)}V, 강하율 = ${r2(e)} ÷ ${r2(refV(r.sys,r.V),1)} × 100 = ${r2(p)}%`,
    `허용 ${limTxt(lim)} → ${c3?'적합':'초과'}`);
  return{state:ok?'ok':'bad',I,P,In,A,Iz,Iz0:T.base[SIZES.indexOf(A)],kz:T.k,e,p,lim:lim.total,c1,c2,c3,c5,fix:fx,steps:st};
}
/* 모터 회로 (MCC 한 칸) */
const MCF=[9,12,18,22,32,40,50,65,75,85,100,130,150,185,225,265,330,400];
const INVK=[0.4,0.75,1.5,2.2,3.7,5.5,7.5,11,15,18.5,22,30,37,45,55,75,90,110,132,160,185,220];
const STN={dol:'직입 기동',yd:'Y-Δ 기동',inv:'인버터'};
const BMUL={dol:2.5,yd:2,inv:1.5},SMUL={dol:6.5,yd:2.2,inv:1.5};
function reviewMotor(r,sup){
  const eff=+r.eff||0.9;
  if(!(r.V>0&&r.val>0&&r.pf>0&&r.pf<=1&&eff>0&&eff<=1&&r.L>0))return{state:'idle'};
  const P=+r.val,Pin=P/eff,I=P*1000/(Math.sqrt(3)*r.V*r.pf*eff),T=izTab(r.meth,3),tab=T.tab,lim=limitOf(sup,'other',r.L,r.feeder);
  /* Y-Δ는 모터까지 6가닥(3심 2조), 가닥마다 상전류 I/√3. 권선 하나가 가닥 2개를 거치므로 강하 e = 35.6·L·I상/(1000·A), 기준은 선간전압 */
  const yd=r.start==='yd',Iw=yd?I/Math.sqrt(3):I,wf=Iw<=50?1.25:1.1,needIz=wf*Iw,mul=BMUL[r.start],st=[];
  const vd=A=>{const e=(yd?K['1p2w']:K['3p3w'])*r.L*Iw/(1000*A);return{e,p:e/r.V*100}};
  st.push(`정격전류 I = P×1000 ÷ (√3×V×cosθ×η) = ${P}×1000 ÷ (1.732×${r.V}×${r.pf}×${eff}) = ${r2(I)} A`);
  if(yd)st.push(`Y-Δ 기동: 모터까지 6가닥(3심 2조)으로 배선하고, 가닥마다 상전류 I ÷ √3 = ${r2(Iw)} A가 흐릅니다. 전선은 이 상전류로 고릅니다.`);
  if(lim.total<=0)return{state:'range',I,P:Pin,msg:NOROOM};
  const In=r.brk==='auto'?BIG.find(b=>b>=mul*I&&b>=I):+r.brk;
  if(!In||I>200)return{state:'range',I,P:Pin,msg:'정격전류가 200A를 넘어 이 시제품 범위 밖입니다. MCC 주회로로 따로 검토하세요.'};
  st.push(izStep(T));
  const par=()=>parMsg(parAlt(r.meth,3,(k,s,z)=>{const p=vd(k*s).p;return k*z>=needIz&&In<=2.5*k*z&&p<=lim.total?{p}:null}));
  let A;
  if(r.wire==='auto'){
    const ai=atLeast(tab.findIndex(z=>z>=needIz&&In<=2.5*z)),di=atLeast(SIZES.findIndex(s=>vd(s).p<=lim.total));
    if(ai<0||di<0)return{state:'range',I,P:Pin,In,msg:par()};
    A=SIZES[Math.max(ai,di)];
    st.push(`전선 허용전류 조건: ${yd?'상전류':'정격전류'} ${r2(Iw)}A × ${wf}(${Iw<=50?'50A 이하':'50A 초과'}) = ${r2(needIz)}A 이상(보정 후 I_Z' 기준), 차단기 ${In}A ≤ I_Z' × 2.5${yd?'(가닥 하나 기준)':''}, 최소 ${MIN_A}㎟ → ${SIZES[ai]}㎟ (I_Z' ${tab[ai]}A)`,
      `전압강하 조건(운전 전류, ${yd?'Y-Δ 6가닥':'3상 3선'}): ${limTxt(lim)} 이하 → ${SIZES[di]}㎟`,`두 조건 중 굵은 쪽 → ${A}㎟${yd?' × 2조':''}`);
  }else A=+r.wire;
  const Iz=tab[SIZES.indexOf(A)],{e,p}=vd(A);
  const c1=Iz>=needIz-1e-9,c2=In<=2.5*Iz+1e-9,c4=In>=I,c3=p<=lim.total+1e-9,c5=A>=MIN_A,ok=c1&&c2&&c3&&c4&&c5,fx=[];
  if(!c5)fx.push(`저압 옥내배선은 ${MIN_A}㎟ 이상이어야 합니다 (KEC 231.3.1). 전선을 ${MIN_A}㎟ 이상으로 바꾸세요.`);
  if(!c4)fx.push(`차단기가 모터 정격전류보다 작습니다. ${BIG.find(b=>b>=mul*I)||'더 큰'}A로 바꾸세요.`);
  if(!c1){const ns=SIZES[atLeast(tab.findIndex(z=>z>=needIz))];fx.push(`전선이 모터 전류에 비해 약합니다. ${ns?ns+'㎟ 이상으로':'더 굵게'} 바꾸세요.`)}
  if(!c2){const ns=SIZES[atLeast(tab.findIndex(z=>In<=2.5*z))];fx.push(`차단기가 전선 허용전류의 2.5배를 넘어 단락 때 전선 보호가 안 됩니다. 전선을 ${ns?ns+'㎟ 이상으로':'더 굵게'} 바꾸거나 차단기를 낮추세요.`)}
  if(!c3){const fs=SIZES.slice(MINI).find(s=>vd(s).p<=lim.total);fx.push(fs?`전압강하가 큽니다. 전선을 ${fs}㎟ 이상으로 바꾸면 ${r2(vd(fs).p)}%가 됩니다.`:par())}
  /* 부품 */
  const mc=x=>MCF.find(f=>f>=x)||null,parts=[];
  if(r.start==='yd'){parts.push({k:'접촉기',spec:`주 ${mc(0.58*I)}A`,n:1},{k:'접촉기',spec:`Δ ${mc(0.58*I)}A`,n:1},{k:'접촉기',spec:`Y ${mc(0.33*I)}A`,n:1},{k:'타이머',spec:'Y-Δ 전환',n:1})}
  else if(r.start!=='inv'||r.invMC==='yes')parts.push({k:'접촉기',spec:r.start==='inv'?`1차측 ${mc(I)}A`:`${mc(I)}A`,n:1});
  const olI=r.start==='yd'?0.58*I:I,ol=r2(olI*1.1,1);
  let ovl=null;
  if(r.start==='inv'){parts.push({k:'인버터',spec:`${INVK.find(k=>k>=P)||'대용량'} kW`,n:1});ovl=`인버터 전자서멀 ${r2(I,1)}A (모터 정격전류)`}
  else parts.push({k:'과부하 계전기(EOCR)',spec:`설정 ${ol}A`,n:1});
  st.push(`차단기(MCCB): ${STN[r.start]} 기동전류를 견디도록 정격전류 × ${mul} 이상 → ${r.brk==='auto'?In+'A':'지정값 '+In+'A'}, 조건 차단기 ≤ 허용전류 × 2.5: ${In} ${c2?'≤':'>'} ${r2(2.5*Iz)}`,
    r.start==='yd'?`접촉기: 주·Δ는 상전류(정격 × 0.58 = ${r2(0.58*I)}A), Y는 정격 × 0.33 = ${r2(0.33*I)}A 이상 프레임`:`접촉기: 정격전류 ${r2(I)}A 이상 프레임 (AC-3 기준)`,
    r.start==='inv'?`인버터: 모터 ${P}kW 이상 용량. 과부하 보호는 인버터 전자서멀(모터 정격 ${r2(I,1)}A)로 설정, EOCR 없음. 1차측 MC ${r.invMC==='yes'?`넣음 (${mc(I)}A, 비상정지·전원 차단용)`:'뺌 (MCCB로 전원 개폐, 기동·정지는 인버터 운전 신호)'}`:`과부하 계전기 설정: ${r.start==='yd'?'상전류':'정격전류'} ${r2(olI)}A × 1.1 = ${ol}A (1.05~1.15배 범위에서 현장 조정)`,
    `최소 굵기 ${MIN_A}㎟ (KEC 231.3.1): ${A}㎟ → ${c5?'적합':'미달'}`,
    yd?`전압강하 e = 35.6×${r.L}×${r2(Iw)} ÷ (1000×${A}) = ${r2(e)}V (권선마다 가닥 2개를 거침), 강하율 = ${r2(e)} ÷ ${r.V} × 100 = ${r2(p)}%, 허용 ${limTxt(lim)} → ${c3?'적합':'초과'}`
      :`전압강하 e = 30.8×${r.L}×${r2(I)} ÷ (1000×${A}) = ${r2(e)}V, 강하율 ${r2(p)}%, 허용 ${limTxt(lim)} → ${c3?'적합':'초과'}`,
    `기동 전류 약 ${r2(SMUL[r.start]*I,0)}A (${STN[r.start]}, 정격의 약 ${SMUL[r.start]}배, 추정)`);
  return{state:ok?'ok':'bad',motor:true,yd,Iw,nc:yd?6:3,I,P:Pin,In,A,Iz,Iz0:T.base[SIZES.indexOf(A)],kz:T.k,e,p,lim:lim.total,c1,c2,c3,c4,c5,fix:fx,steps:st,parts,ovl,Ist:SMUL[r.start]*I,needIz};
}
function xfmr(sumKW,d,pf,m,ph){
  if(!(sumKW>0&&d>0&&pf>0&&pf<=1&&m>=0))return null;
  const need=sumKW*d/100/pf*(1+m/100),std=KVA.find(x=>x>=need);
  if(!std)return{need};
  const V=ph==3?380:220,I=std*1000/((ph==3?Math.sqrt(3):1)*V),br=BIG.find(b=>b>=I);
  return{need,std,I,br};
}


const MOTW=/(모터|전동기|펌프|팬|FAN|PUMP|송풍|배풍|흡입기|집진기|실외기|EHP|GHP|VRF|냉동기|칠러|CHILLER|공조기|AHU|압축기|컴프레서|콤프|COMP|블로워|블로어|BLOWER|MOTOR|교반|컨베이어|CONVEYOR|호이스트|크레인|냉각탑|쿨링|믹서|MIXER)/i;
const LITW=/(조명|전등|등기구|LIGHT|LED|가로등|보안등)/i;
/* 단위가 붙은 값 패턴 (이름을 뽑을 때 지우는 데도 씀) */
const RX={
  brk1:/(\d+)\s*AF\s*\/\s*(\d+)\s*AT/i, brk2:/(\d+)\s*AT(?![A-Za-z])/i,
  brk3:/(?:MCCB|ELB|ELCB|MCB|CB|차단기|배선용)[^0-9|]{0,6}(?:\d\s*P\s*)?(\d+)\s*A(?![A-Za-z])/i,
  wire:/(\d+(?:\.\d+)?)\s*(?:㎟|mm²|mm2|sqmm|sq)(?![A-Za-z])/i,
  kw:/(\d+(?:\.\d+)?)\s*(?:kW|㎾)(?![A-Za-z])/i, hp:/(\d+(?:\.\d+)?)\s*(?:HP|마력)(?![A-Za-z])/i,
  kva:/(\d+(?:\.\d+)?)\s*kVA(?![A-Za-z])/i, va:/(?<![\d.,kK])(\d+(?:\.\d+)?)\s*VA(?![A-Za-z])/, w:/(\d+(?:\.\d+)?)\s*W(?![A-Za-z])/,
  amp:/(?<![\d.])(\d+(?:\.\d+)?)\s*A(?![A-Za-z㎟])/, v2:/(\d{3})\s*\/\s*(\d{3})\s*V(?![A-Za-z])/i, v:/(\d{3})\s*V(?![A-Za-z])/i,
  ph3:/3\s*(?:φ|Φ|ϕ|상|PH|P(?![A-Za-z]))/i, ph1:/(?:1\s*(?:φ|Φ|ϕ|상|PH)|단상)/i,
  len:/(\d+(?:\.\d+)?)\s*(?:m|M|미터)(?![A-Za-z²2㎡m])/,
  yd:/(Y\s*[-–]\s*(?:Δ|D|델타)|스타\s*델타|Y-?Δ)/i, inv:/(인버터|INV|VFD)/i, dol:/(직입|직접\s*기동|DOL)/i
};
const NOISE=[/\d+\s*AF\s*\/\s*\d+\s*AT/ig,/\d+\s*AT(?![A-Za-z])/ig,/(?:MCCB|ELB|ELCB|MCB|CB|차단기|배선용)[^0-9|]{0,6}(?:\d\s*P\s*)?\d+\s*A(?![A-Za-z])/ig,/\d+(?:\.\d+)?\s*(?:㎟|mm²|mm2|sqmm|sq)(?![A-Za-z])/ig,/\d+(?:\.\d+)?\s*(?:kW|㎾|kVA|VA|HP|마력|W)(?![A-Za-z])/ig,/\d+(?:\.\d+)?\s*A(?![A-Za-z])/g,/\d{3}\s*(?:\/\s*\d{3}\s*)?V(?![A-Za-z])/ig,/[13]\s*(?:φ|Φ|ϕ|상|PH)/ig,/\d+(?:\.\d+)?\s*(?:m|M|미터)(?![A-Za-z²2㎡m])/g,/(Y\s*[-–]\s*(?:Δ|D|델타)|스타\s*델타|Y-?Δ|인버터|INV|VFD|직입|DOL|단상|3상\s*[34]선)/ig,/^\s*(?:No\.?\s*)?\d+\s*[.)]?\s+/i];
const cleanName=s=>{let x=s;NOISE.forEach(re=>x=x.replace(re,' '));return x.replace(/[|\t,;:()[\]{}]/g,' ').replace(/(^|\s)[-–·*]+(?=\s|$)/g,' ').replace(/\s+/g,' ').trim()};
const BRKW=/(누전|차단기|ELB|ELCB|MCCB|MCB|NFB|RCD|RCBO|SIB-?\d|SCB-?\d|SG-?\d|LB-?\d|정격감도|감도전류|켜짐|꺼짐|\d\s*P\s*\d\s*E|\d(?:\.\d+)?\s*kA)/i,
  MAINW=/(주\s*차단기|MAIN|메인|인입|간선)/i,
  /* 합계 줄: 부하가 아니라 도면에 적힌 총량 (교차 확인용) */
  TOTALW=/(합\s*계|소\s*계|총\s*계|TOTAL|SUB\s*-?\s*TOTAL|총\s*설비|총\s*용량|총\s*부하|설비\s*용량\s*(?:합|계|총)|부하\s*(?:합|총|계)|계약\s*전력|수전\s*용량|최대\s*수요|수요\s*전력|(?<![A-Za-z])SUM(?![A-Za-z]))/i,
  /* 분전반·간선 줄: 하위 부하표와 겹치므로 부하 합계에서 뺌 */
  FEEDW=/((?<![A-Za-z])MDB(?![A-Za-z])|분전반|배전반|동력반|전등반|전열반|판넬|PANEL|간선|인입|주\s*차단기|(?<![A-Za-z])MAIN(?![A-Za-z])|(?<![A-Za-z])MCC(?![A-Za-z]|\s*실))/i,
  PTAGW=/(?<![A-Za-z])(?:LP|PP|DP|EP|MP|LN|PN)\s*-?\s*\d/i,
  METERW=/(전력량계|계량기|\d+\s*\(\s*\d+\s*\)\s*A)/i;
const brkLabel=t=>{const m=t.match(/([A-Z]\s*세대|\d{3,4}\s*호|공용|거실|주방|안방|작은\s*방|방\s*\d|욕실|화장실|에어컨|전등|조명|콘센트|세탁기|보일러|인덕션|전기레인지|냉장고|엘리베이터|EV|펌프|가로등|계단)/i);return m?m[1].replace(/\s+/g,''):''};
/* 차단기만 적힌 줄(분전반 사진 등): 정격은 부하가 아니라 보호 한계 */
function parseBreaker(t,i){
  const g=re=>{const x=t.match(re);return x?parseFloat(x[1]):null};
  let In=g(/정격\s*전류\s*:?\s*(\d+)\s*A/i)??g(/\d+\s*AF\s*\/\s*(\d+)\s*AT/i)??g(/(\d+)\s*AT(?![A-Za-z])/i)??g(/(?<![\d.\-])(\d+)\s*A(?![A-Za-z㎟])/);
  if(!(In>0))return null;
  let volt=null,m;if(m=t.match(RX.v2))volt=Math.max(+m[1],+m[2]);else if(m=t.match(RX.v))volt=+m[1];
  const poles=g(/(?<![\d-])([1-4])\s*P(?![A-Za-z])/i),ma=g(/(\d+)\s*mA/i),sec=g(/(0\.\d+)\s*(?:초|s(?![A-Za-z]))/i),ka=g(/(\d+(?:\.\d+)?)\s*kA/i);
  const elb=/(누전|ELB|ELCB|RCD|RCBO|감도전류|\dmA|LB-?\d|SG-?\d)/i.test(t)||ma>0;
  return{type:'brk',In,volt,poles,ma,sec,ka,elb,main:MAINW.test(t),label:brkLabel(t),i}}
/* 부하가 아닌 집계·검토 줄 (설계전류, 수용률, 상불평형 …): 도면 합계 비교(TOTALW)에도 안 쓰고 버림 */
const SUMW=/(합\s*계|소\s*계|총\s*계|TOTAL|총\s*설비|설비\s*용량|최대\s*수요|수용\s*률|계약\s*전력|설계\s*전류|최대\s*상|부하\s*집계|수요\s*전류|상\s*불평형|변압기\s*용량)/i;
const TAGRX=/(?<![A-Za-z0-9])([A-Z]{1,4}\d{0,2}-\d{1,3}(?:-\d{1,2})?)(?![A-Za-z0-9])/;
function parseLine(line,i){
  /* 3φ4W(3상 4선)의 4W, 외함 치수 600W×1000H는 전력(W)이 아님 */
  const t=line.replace(/\s+/g,' ').trim().replace(/([13])\s*([φΦϕ])\s*[234]\s*W(?![A-Za-z])/g,'$1$2').replace(/\d+\s*W\s*[×xX*]\s*\d+\s*H(?:\s*[×xX*]\s*\d+\s*D)?/g,' ');
  if(!t)return null;
  if(TOTALW.test(t)){const sg=t.split('|').find(x=>TOTALW.test(x))||t,u0=sg.replace(/\d+\s*AF\s*\/\s*\d+\s*AT/ig,' '),k=(u0.match(RX.kw)||[])[1],h=(u0.match(RX.hp)||[])[1],va=(u0.match(RX.kva)||[])[1],kw=k?+k:h?r2(h*0.746,2):null;return kw||va?{type:'total',kw,kva:va?+va:null,label:cleanName(sg).slice(0,30)||'합계',i}:null}
  if(SUMW.test(t.replace(/\s*\|\s*/g,' ')))return null;
  const spare=/(예\s*비|SPARE|STANDBY|스탠바이)/i.test(t),loadU=RX.kw.test(t)||RX.hp.test(t)||RX.kva.test(t)||RX.va.test(t)||RX.w.test(t);
  if(spare&&!loadU){if(PANEL)return null;const q=t.match(RX.brk1),q2=t.match(RX.brk2)||t.match(RX.brk3);const In=q?+q[2]:q2?+q2[1]:0;return In?{type:'spare',In,three:/3\s*(?:φ|Φ|ϕ|상)|380/.test(t)}:null}
  if(METERW.test(t)&&!/kW(?![h])/i.test(t)){const m=t.match(/(\d+)\s*(?:\(\s*\d+\s*\))?\s*A(?![A-Za-z])/);return m?{type:'meter',In:+m[1],three:/3\s*상|380/.test(t)}:null}
  const load=loadU;
  if(!load&&(PANEL||BRKW.test(t)||MAINW.test(t)||(RX.brk2.test(t)&&!RX.amp.test(t.replace(/\d+\s*A[TF]/ig,'')))))return parseBreaker(t,i);
  if(/(수전|변압기|(?<![A-Za-z])TR(?![A-Za-z]))/i.test(t))return null;
  let m,brk=null;
  if(m=t.match(RX.brk1))brk=+m[2];else if(m=t.match(RX.brk2))brk=+m[1];else if(m=t.match(RX.brk3))brk=+m[1];
  const u=t.replace(NOISE[0],' ').replace(NOISE[1],' ').replace(NOISE[2],' ');
  const g=re=>{const x=u.match(re);return x?parseFloat(x[1]):null};
  let kw=g(RX.kw),hp=g(RX.hp),kva=g(RX.kva),va=g(RX.va),wW=g(RX.w),amp=null,as=[];
  const light=LITW.test(t);
  if(kw==null&&hp!=null){kw=r2(hp*0.746,2);as.push(`${hp}HP → ${kw}kW`)}
  if(kw==null&&kva!=null){kw=r2(kva*0.9,2);as.push(`${kva}kVA × 역률 0.9`)}
  if(kw==null&&va!=null){if(light)kw=r2(va/1000,3);else{kw=r2(va*0.9/1000,3);as.push(`${va}VA × 역률 0.9`)}}
  if(kw==null&&wW!=null)kw=wW/1000;
  if(kw==null)amp=g(RX.amp);
  if(!(kw>0||amp>0))return null;
  let volt=null,phase=null;
  if(m=u.match(RX.v2)){volt=Math.max(+m[1],+m[2]);phase=volt>=380?3:1}else if(m=u.match(RX.v))volt=+m[1];
  if(RX.ph1.test(u))phase=1;else if(RX.ph3.test(u))phase=3;
  else if(/(?<![\d.])2\s*P(?![A-Za-z])/.test(t)&&!/[34]\s*P(?![A-Za-z])/.test(t)){phase=1;if(!volt){volt=220;as.push('2P 차단기 → 단상 220V')}}
  const L=g(RX.len),wire=g(RX.wire);
  let start=RX.yd.test(u)?'yd':RX.inv.test(u)?'inv':RX.dol.test(u)?'dol':null;
  if(!start&&/(실외기|EHP|GHP|VRF)/i.test(t)){start='inv';as.push('냉난방 실외기는 인버터 내장으로 추정')}
  /* 이름: 칸으로 나뉜 표면 글자가 있는 칸 1~2개, 아니면 값들을 지운 나머지 */
  const cols=t.split(/\s*[|\t]\s*|\s{2,}/).map(c=>c.trim()).filter(Boolean);
  let name='';
  const TAG=/^[A-Z]{1,4}\d{0,2}-?\d{1,4}(?:-\d{1,2})?[A-Z]?$/;
  const SPECCOL=/(MCCB|ELB|ELCB|MCB|\d+\s*A[FT](?![A-Za-z])|㎟|mm²|(?<![A-Za-z])(?:F-?CV|CV|HFIX|IV|VV|VCT|F-GV)(?![A-Za-z]|-\d))/i;
  if(cols.length>=2){const nc=cols.filter(c=>(TAG.test(c)||/[가-힣A-Za-z]{2}/.test(cleanName(c)))&&!SPECCOL.test(c)&&!/^(no|번호)$/i.test(c)&&!/(예비|SPARE|STANDBY)/i.test(c));name=nc.slice(0,2).map(c=>TAG.test(c)?c:cleanName(c)).join(' ').replace(/\s*전동기$/,'')}
  if(!name)name=cleanName(t);
  name=(name||`도면 회로 ${i+1}`).slice(0,30);
  if(spare){name=(name+' (예비)').slice(0,34);as.push('예비(STANDBY) 기기: 판넬에는 들어가므로 회로·부품에 포함')}
  if(name&&/^[A-Za-z가-힣]$/.test(name.replace(/\s*전동기$/,''))&&!/전동기$/.test(name))return null;  /* 평면도의 'E,1kW' 같은 기호 옆 메모 */
  const feedHit=FEEDW.test(t)&&!/(실외기|EHP|GHP|VRF|팬|FAN|펌프|PUMP|송풍)/i.test(t);
  const motor=!feedHit&&(MOTW.test(t)||!!start||hp!=null),feeder=!motor&&(feedHit||FEEDW.test(t)||(PTAGW.test(t)&&!light&&!/(콘센트|전열|히터|HEATER|에어컨|냉난방|회로\s*\d)/i.test(t)));
  if(feeder)as.push('분전반 간선: 하위 부하와 겹치므로 부하 합계에서 뺌');
  const tag=(t.match(TAGRX)||[])[1]||'';
  return{type:feeder?'feeder':undefined,name,kw,kva,amp,volt,phase,L,wire,brk,start,motor,light:light&&!feeder,feeder,tag,as}}
const ocrFix=t=>t.replace(/누\s*전/g,'누전').replace(/차\s*단\s*기/g,'차단기').replace(/정\s*격/g,'정격').replace(/배\s*선\s*용/g,'배선용').replace(/꺼\s*짐/g,'꺼짐').replace(/켜\s*짐/g,'켜짐').replace(/(\d)[OoＯ](?=\s*[A0-9])/g,'$10').replace(/(\d)\s*[OoＯ]\s*A(?![A-Za-z])/g,'$10A').replace(/(\d)\s*[Aa][Tt]\b/g,'$1AT').replace(/[Ａ]/g,'A');
let PANEL=false;
function parseText(txt){/* 부하 단위가 하나도 없고 차단기 글자가 있으면 분전반 사진으로 보고, A만 적힌 줄도 차단기로 읽음 */
  PANEL=BRKW.test(txt)&&!/(\d\s*(kW|㎾|kVA|HP|마력)|\d\s*W(?![A-Za-z]))/i.test(txt);
  /* [페이지 N] 표시로 어느 쪽에서 읽었는지 기록 */
  try{let pg=null;return txt.split(/\r?\n/).map((l,i)=>{const pm=l.match(/^\s*\[(?:OCR\s*)?페이지\s*(\d+)\]\s*$/i);if(pm){pg=+pm[1];return null}const n=parseLine(l,i);if(n)n.page=pg;return n}).filter(Boolean)}finally{PANEL=false}}
const splitParsed=all=>({loads:all.filter(n=>!n.type),feeders:all.filter(n=>n.type==='feeder'),totals:all.filter(n=>n.type==='total'),brks:all.filter(n=>n.type==='brk'),spares:all.filter(n=>n.type==='spare'),meter:all.find(n=>n.type==='meter')||null});
/* 도면 머리글·비고: 주 차단기, 포설 조건 */
function dwgHead(txt){const H={},L=txt.split(/\r?\n/);let m;
  for(const l of L){if(H.main||!/(MAIN|메인|주\s*차단기)/i.test(l))continue;
    const k=(l.match(/(ACB|MCCB|VCB|ELB)/i)||[])[1]||'';
    if(m=l.match(/(\d+)\s*AF\s*\/\s*(\d+)\s*AT/i))H.main={A:+m[2],txt:`${k?k.toUpperCase()+' ':''}${m[1]}AF/${m[2]}AT`};
    else if(m=l.match(/(?:ACB|MCCB|차단기)[^0-9]{0,6}(\d+)\s*A(?:T)?(?![A-Za-z])/i))H.main={A:+m[1],txt:`${k?k.toUpperCase()+' ':''}${m[1]}A`}}
  for(const l of L){if(!/(포설|비고|※|NOTE|주위|트레이|TRAY|동일\s*경로|집합)/i.test(l))continue;
    if(H.temp==null&&(m=l.match(/주위\s*온도[^0-9]{0,8}(\d{2})\s*(?:℃|°C|도)/)))H.temp=+m[1];
    if(H.grp==null&&(m=l.match(/(\d)\s*회로/))&&/(동일|집합|트레이|다회선|경로)/.test(l))H.grp=+m[1];
    if(/(트레이|TRAY)/i.test(l))H.tray=true}
  /* 도면에 적힌 변압기 용량 */
  if(/(저압\s*(?:인입|수전)|한전\s*저압)/.test(txt))H.sup='lv';
  if(/(22\.9\s*kV|특\s*고압|고압\s*수전|수전\s*변압기|(?<![\d.])(?:3\.3|6\.6|22\.9|154)\s*kV)/i.test(txt))H.sup='hv';
  for(const l of L){if(!/전압\s*강하/.test(l))continue;
    if(H.vdF==null&&(m=l.match(/간선[^0-9%]{0,6}(\d+(?:\.\d+)?)\s*%/)))H.vdF=+m[1];
    if(H.vdB==null&&(m=l.match(/분기[^0-9%]{0,6}(\d+(?:\.\d+)?)\s*%/)))H.vdB=+m[1]}
  if(m=txt.match(/(?:변압기|(?<![A-Za-z])M?TR(?:\s*-?\s*\d)?(?![A-Za-z]))[^\n]{0,24}?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*kVA/i))H.tr=+m[1].replace(/,/g,'');
  /* 단락전류 검토용: 변압기 %임피던스, 차단기 차단용량(kA) */
  if(m=txt.match(/%\s*Z\s*[=:]?\s*(\d+(?:\.\d+)?)\s*%?|(\d+(?:\.\d+)?)\s*%\s*Z/i))H.z=+(m[1]||m[2]);
  {const ks=[...txt.matchAll(/(?:차단\s*용량|차단\s*전류|Icu|Ics)[^\n\d]{0,8}(\d+(?:\.\d+)?)\s*kA/gi)].map(x=>+x[1]);if(ks.length)H.kA=Math.min(...ks)}
  const cv=(txt.match(/(?<![A-Za-z])(?:F-?)?CV(?![A-Za-z])|XLPE/gi)||[]).length,pv=(txt.match(/(?<![A-Za-z])(?:IV|HFIX|VV|VCT)(?![A-Za-z])/gi)||[]).length;
  if(cv||pv)H.ins=cv>=pv?'xlpe':'pvc';
  return H}
let dHead={},dSpare=[];
function toRow(n){const as=[...(n.as||[])];const meth=dHead.tray?'E':'B1';let L=n.L>0?n.L:30;if(!(n.L>0))as.push('길이 30m 가정');
  const three=n.phase===3||(n.phase!==1&&!(n.volt&&n.volt<300));
  const wn=+n.wire||0;
  if(wn>120)as.push(`도면 전선 ${wn}㎟는 앱 범위(120㎟) 초과라 자동 추천으로 판정. 병렬 포설(예: 70㎟×2조, 95㎟×2조)인지 원본 확인`);
  else if(wn>0&&!SIZES.includes(wn))as.push(`도면 전선 ${wn}㎟는 KS 표준 굵기가 아니라 자동 추천으로 판정`);
  const wire=SIZES.includes(wn)?String(wn):'auto',brk=n.brk>0?String(+n.brk):'auto';
  /* 차단기·전선이 도면에 적혀 있는지 기록: 없으면 앱 추천값이라 '도면 검토'가 아님 */
  const base={name:n.name,L,wire,brk,meth,ai:false,dwg:true,feeder:!!n.feeder,page:n.page||null,brkSrc:brk==='auto'?'auto':'dwg',wireSrc:wire==='auto'?'auto':'dwg'};
  if(n.motor&&three&&n.kw>0){let st=n.start;if(!st){st=n.kw>=11?'yd':'dol';as.push(`기동 방식 ${STN[st]} 추정`)}
    if(!n.volt)as.push('전압 380V 가정');
    return newRow({...base,kind:'motor',sys:'3p3w',V:n.volt||380,mode:'P',val:n.kw,pf:0.85,eff:0.9,start:st,dwgNote:as.join(', ')})}
  const V=n.volt||(three?380:220);if(!n.volt)as.push(`전압 ${V}V 가정`);
  return newRow({...base,sys:three?'3p4w':'1p2w',V,mode:n.kw>0?'P':'A',val:n.kw>0?n.kw:n.amp,pf:n.pf||(n.light?1:0.9),use:n.light?'light':'other',dwgNote:as.join(', ')})}

const AFR=[50,100,125,250,400,630,800];
function refOf(k,spec){const m=String(spec||'').match(/(\d+(?:\.\d+)?)\s*(?:A|kW)/),n=m?+m[1]:NaN;
  if(k.startsWith('배선용'))return`LS Metasol MCCB ABN/ABS ${AFR.find(f=>f>=n)||n}AF 계열`;
  if(k==='접촉기')return`LS Metasol MC-${n}a`;
  if(k.startsWith('과부하'))return`LS Metasol 전자식 과부하 계전기(EMPR) 계열, 설정 ${n}A`;
  if(k==='인버터')return`LS LSLV-S100/H100 계열 ${n}kW`;
  if(k==='타이머')return'Y-Δ 전환 타이머 (접촉기 인터록 포함)';
  if(k.startsWith('보호도체'))return'F-GV 녹/황 접지선';
  if(k==='전선')return ENV.ins==='xlpe'?'0.6/1kV F-CV 케이블':'450/750V 비닐절연전선';
  return''}
function bomData(rows,sup){const m=new Map(),W=new Map(),PE=new Map(),add=(k,spec,n=1)=>{const key=k+'|'+spec;m.set(key,{k,spec,n:(m.get(key)?.n||0)+n})};let skipped=0;
  rows.forEach(r=>{const R=review(r,sup);if(!(R.state==='ok'||R.state==='bad')){skipped++;return}
    if(R.motor){add('배선용 차단기(MCCB)',R.In+'A 3P');R.parts.forEach(x=>add(x.k,x.spec,x.n))}
    else add('배선용 차단기(MCCB)',R.In+'A '+(r.sys==='1p2w'?'2P':r.sys==='3p3w'?'3P':'4P'));
    const nc=R.motor?R.nc:r.sys==='1p2w'?2:r.sys==='3p3w'?3:4;W.set(R.A,(W.get(R.A)||0)+r.L*nc*1.1);
    const pe=peOf(R.A);PE.set(pe,(PE.get(pe)||0)+r.L*1.1)});
  const ord=['배선용 차단기(MCCB)','접촉기','과부하 계전기(EOCR)','타이머','인버터'];
  const num=x=>{const q=String(x).match(/(\d+(?:\.\d+)?)\s*(?:A|kW)/);return q?+q[1]:0};
  const items=[...m.values()].sort((a,b)=>ord.indexOf(a.k)-ord.indexOf(b.k)||num(a.spec)-num(b.spec)).map(x=>({...x,ref:refOf(x.k,x.spec)}));
  const wires=[...W.entries()].sort((a,b)=>a[0]-b[0]).map(([a,len])=>({k:'전선',spec:a+'㎟',n:Math.ceil(len-1e-6),u:'m',ref:refOf('전선')}));
  const pes=[...PE.entries()].sort((a,b)=>a[0]-b[0]).map(([a,len])=>({k:'보호도체(PE)',spec:a+'㎟',n:Math.ceil(len-1e-6),u:'m',ref:refOf('보호도체')}));
  return{items,wires:[...wires,...pes],skipped}}

export function setEnv(e){ENV={...ENV0,...(e||{})};ENV.temp=+ENV.temp||30;ENV.grp=+ENV.grp||1;}
export function setFeed(v){FEED=+v||0;}
export function setHead(h){dHead=h||{};}
export function setDesignVd(f,b){DVD={feeder:+f>0?+f:null,branch:+b>0?+b:null};}
export function getDesignVd(){return {...DVD};}
export function getEnv(){return {...ENV};}
export { bomData, refOf, peOf, newRow, review, reviewMotor, xfmr, parseText, splitParsed, dwgHead, toRow, envTxt, r2, STN, SIZES, BRK, BIG, KVA, MN, METH_LB, INS, MOTW, LITW };
