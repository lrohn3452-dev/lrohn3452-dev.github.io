/* SAEMA-I 위험성 평가 (v2)
 * 흐름: 작업 개요 → 추가발굴 조치(사진 위험표시) → 위험성평가표(빈도×강도) → 조치·개선 → 평가자료(PDF·Excel·Word·CSV)
 * - 위험성평가표는 「사업장 위험성평가에 관한 지침」의 빈도·강도(3단계) 방식 양식을 따릅니다. 기준은 사업장 실시규정에 맞춰 조정하세요.
 * - 사진·입력 내용은 이 브라우저(IndexedDB)에만 저장됩니다. 'AI 보강'을 누를 때만 작업 설명 텍스트가 서버(/api/risk)로 전송됩니다(사진은 전송하지 않음).
 */
(function () {
  'use strict';

  /* ───────── 1. 기준 데이터 ───────── */
  const FREQ = [
    { v: 1, n: '낮음', d: '거의 발생하지 않음' },
    { v: 2, n: '보통', d: '가끔 발생할 수 있음' },
    { v: 3, n: '높음', d: '자주 또는 상시 발생할 수 있음' },
  ];
  const SEV = [
    { v: 1, n: '소', d: '휴업이 필요 없는 경미한 부상' },
    { v: 2, n: '중', d: '휴업이 필요한 부상·질병' },
    { v: 3, n: '대', d: '사망·영구장해 등 중대 재해' },
  ];
  // 위험성 = 빈도 × 강도 (1~9)  →  낮음(1~2) · 보통(3~4) · 높음(6~9)
  const LV = {
    1: { n: '낮음', c: '#237a53', bg: '#e8f6ef', ok: '허용 가능', act: '현 수준 유지' },
    2: { n: '보통', c: '#9a5f08', bg: '#fff3d9', ok: '조건부 허용', act: '개선 후 작업 · 관리 필요' },
    3: { n: '높음', c: '#c63a3a', bg: '#fdeaea', ok: '허용 불가', act: '작업 전 개선 필수' },
  };
  const lvOf = (r) => (r <= 2 ? 1 : r <= 4 ? 2 : 3);
  const STATUS = { open: '미착수', wip: '진행 중', done: '완료' };

  const RULES = [
    {
      id: 'R-LOTO', short: '감전·아크', cat: '감전 · 아크', f: 2, s: 3,
      kws: ['활선', '정전', '차단기', '분전반', '배선', '수변전', 'loto', '전원', '계폐기', '단로기'],
      hazard: '잔류전하·오투입·충전부 접촉으로 인한 감전 및 아크플래시 위험',
      measure: '정전작업 5대 절차(차단→검전→LOTO 시건/표지판→방전·접지→근접방호) 수행 후 작업 개시',
      ppe: '절연장갑(전압등급 확인), 절연화, 아크 보안면, 난연 작업복, 검전기',
      law: '산업안전보건기준에 관한 규칙 제319조·제320조 / KEC 212',
      controls: [
        { t: '전원 차단(차단기 개방)', k: ['차단', '개방'] },
        { t: '검전기로 무전압 확인', k: ['검전'] },
        { t: 'LOTO 시건·표지판 부착', k: ['loto', '시건', '잠금', '표지', '태그'] },
        { t: '잔류전하 방전·접지', k: ['방전', '접지'] },
        { t: '근접 충전부 방호(절연 방호구)', k: ['방호', '절연덮개', '절연시트'] },
      ],
    },
    {
      id: 'R-HEIGHT', short: '추락·낙하', cat: '추락 · 낙하', f: 2, s: 3,
      kws: ['고소', '사다리', '비계', '고소작업대', '트레이', '천장', '전주', '추락', '2m', '3m', '지붕'],
      hazard: '고소 배선·케이블 트레이 설치 중 추락 및 공구 낙하 위험',
      measure: '아웃트리거 설치 및 작업발판/안전난간 확보, 안전대 2점 걸이 체결, 하부 출입통제선 및 유도자 배치',
      ppe: '안전모(턱끈), 그네식 안전대(죔줄), 낙하방지 공구걸이',
      law: '산업안전보건기준에 관한 규칙 제42조·제44조 / 중대재해처벌법 이행점검 대상',
      controls: [
        { t: '작업발판·안전난간·아웃트리거 확보', k: ['발판', '난간', '아웃트리거', '고소작업대'] },
        { t: '안전대 2점 걸이 체결', k: ['안전대', '죔줄', '체결', '걸이'] },
        { t: '하부 출입통제·유도자 배치', k: ['출입통제', '유도자', '통제'] },
        { t: '공구 낙하방지', k: ['낙하', '공구걸이'] },
      ],
    },
    {
      id: 'R-WET', short: '누전·감전', cat: '누전 · 감전', f: 2, s: 3,
      kws: ['습윤', '지하', '물', '침수', '우천', '누전', '콘센트', '임시전력', '가설', '펌프'],
      hazard: '습윤·가설 전기설비의 절연 저하 및 누전차단기 미작동 감전 위험',
      measure: '고감도·고속형 누전차단기(정격감도 30mA 이하, 0.03초 이내) 설치 및 시험버튼 작동 확인, 전선 바닥침수 방지 가공포설',
      ppe: '절연장화, 절연장갑(건조상태 확인)',
      law: 'KEC 211.2 / 산업안전보건기준에 관한 규칙 제304조',
      controls: [
        { t: '고감도 누전차단기(30mA 이하) 설치', k: ['누전차단기', 'elcb', 'elb', '30ma'] },
        { t: '시험버튼 작동 확인', k: ['시험버튼', '작동 확인', '작동확인'] },
        { t: '전선 침수 방지(가공 포설)', k: ['가공', '침수', '포설', '거치'] },
        { t: '절연장갑·장화 착용', k: ['절연장갑', '절연장화', '절연화'] },
      ],
    },
    {
      id: 'R-HV', short: '특고압', cat: '특고압 · 폭발', f: 2, s: 3,
      kws: ['특고압', '고압', '22.9', '변압기', '큐비클', 'vcb', 'gis', '단락', '수전', '수변전실'],
      hazard: '특고압 충전부 근접작업 중 섬락·단락 폭발 및 치명적 감전 위험',
      measure: '최소 접근한계거리 준수, 활선경보기 착용, 2인 1조 감시자 배치, 접지봉 및 절연방호구 설치 확인',
      ppe: '특고압용 절연장갑, 아크플래시 슈트/안면보호구, 활선경보기',
      law: 'KEC 320·330 / 전기설비기술기준 제18조 / 산안규칙 제321조',
      controls: [
        { t: '최소 접근한계거리 준수', k: ['접근한계', '이격', '거리'] },
        { t: '활선경보기 착용', k: ['활선경보'] },
        { t: '2인 1조 감시자 배치', k: ['2인', '감시자', '1조'] },
        { t: '접지봉·절연방호구 설치', k: ['접지', '방호구', '절연'] },
      ],
    },
    {
      id: 'R-CONFINED', short: '밀폐공간', cat: '질식 · 밀폐공간', f: 2, s: 3,
      kws: ['밀폐', '맨홀', '피트', '지하구', '전력구', '터널', '탱크', '산소'],
      hazard: '지하 맨홀·전력구 내 산소결핍 및 유해가스 중독 위험',
      measure: '작업 전·중 산소(18~23.5%)·CO·H2S 농도 측정 기록, 강제 환기팬 가동, 외부 감시인 상주 및 비상구조장비 비치',
      ppe: '휴대용 복합가스측정기, 송기마스크/공기호흡기(비상용), 구명줄',
      law: '산업안전보건기준에 관한 규칙 제619조~제638조',
      controls: [
        { t: '산소·유해가스 농도 측정·기록', k: ['산소', '가스', '농도', '측정'] },
        { t: '강제 환기', k: ['환기'] },
        { t: '외부 감시인 상주', k: ['감시인', '감시자'] },
        { t: '비상구조장비·구명줄 비치', k: ['구조', '구명줄', '공기호흡기', '송기'] },
      ],
    },
    {
      id: 'R-LOAD', short: '과열·설계', cat: '설계 · 과열', f: 2, s: 2,
      kws: ['부하', '과부하', '전선', '케이블', '전압강하', '간선', '발열', '접지', '45kw', 'kw'],
      hazard: '전선 허용전류 부족·차단기 협조 불량·접지 누락으로 인한 과열 및 화재 위험',
      measure: '부하전류×1.25 설계 안전율 및 온도·집합 보정계수 반영, 열화상 점검 및 접지저항/절연저항 측정 기록 보관',
      ppe: '검전기, 클램프미터, 열화상 카메라(점검용)',
      law: 'KEC 120·142·232 / 전기설비기술기준 제20조',
      controls: [
        { t: '허용전류·차단기 협조 검토', k: ['허용전류', '협조', '안전율', '1.25'] },
        { t: '접지·절연저항 측정 기록', k: ['접지저항', '절연저항', '메가'] },
        { t: '열화상 점검', k: ['열화상', '발열'] },
      ],
    },
    {
      id: 'R-FIRE', short: '화재·폭발', cat: '화재 · 폭발', f: 2, s: 2,
      kws: ['용접', '화기', '그라인더', '단자', '접속', '열화', '먼지', '화재', '소화기'],
      hazard: '분전반 접속부 불량·불티 비산으로 인한 전기/화기 화재 위험',
      measure: '작업 반경 내 가연물 제거, 불티비산방지포 설치, 전기화재용(CO₂/ABC) 소화기 비치 및 화기감시자 지정',
      ppe: '방진/용접면, 내열장갑, 난연 앞치마',
      law: '산업안전보건기준에 관한 규칙 제241조의2 / KEC 232',
      controls: [
        { t: '가연물 제거·불티비산방지포', k: ['가연물', '불티', '방지포'] },
        { t: '전기화재용 소화기 비치', k: ['소화기'] },
        { t: '화기감시자 지정', k: ['화기감시', '감시자'] },
      ],
    },
    {
      id: 'R-MSDS', short: '화학물질', cat: '유해물질 · MSDS', f: 1, s: 2,
      kws: ['msds', '절연유', '세척', '화학', '에폭시', '실리콘', '유기용제', '접착', '배터리', 'ups', '리튬'],
      hazard: '절연유·세척제·배터리 전해액 등 화학물질 노출 및 화재·흡입 위험',
      measure: '최신 MSDS 현장 비치·경고표지 확인, 국소배기/환기 확보, 세안기·누출방제 키트 준비',
      ppe: '내화학 장갑, 보안경, 방독마스크(유기가스용)',
      law: '산업안전보건법 제110조·제114조 (MSDS 게시·교육)',
      controls: [
        { t: 'MSDS 비치·경고표지 확인', k: ['msds', '경고표지'] },
        { t: '환기·국소배기 확보', k: ['환기', '배기'] },
        { t: '내화학 보호구·세안기 준비', k: ['내화학', '보안경', '세안', '방독'] },
      ],
    },
  ];
  const RULE_BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));

  /* ───────── 1-1. 예상 위험요인 목록 (규칙 기반 참고용) ─────────
     작업 설명과 '추가발굴 조치'(사진·위험 표시)에서 '이런 위험도 있을 수 있다'를 예상해 평가표 후보로 제안합니다.
     AI가 아니라 키워드·위험성 점수로 고르는 참고 자료이므로 빈도·강도·감소대책은 현장에 맞게 고쳐 쓰세요.
     법령은 상위 규칙의 근거를 따르고, 일반 항목은 조문 번호 없이 명칭만 적습니다. */
  const AUTO_MIN = 5, AUTO_MAX = 20, ITEM_CAP = 200;
  const GEN_LAW = '산업안전보건법 제36조(위험성평가) · 산업안전보건기준에 관한 규칙 해당 조항';
  const S = (parent, n, short, hazard, f, s, kws, measure, ppe, ctl, cat) => ({
    id: `${parent || 'G'}#${n}`, parent: parent || '', short, hazard, f, s, kws, measure, ppe,
    cat: parent ? RULE_BY_ID[parent].cat : cat, law: parent ? RULE_BY_ID[parent].law : GEN_LAW,
    controls: ctl.map((c) => ({ t: c[0], k: c.slice(1) })),
  });
  const SCEN = [
    S('R-LOTO', 1, '오투입·재송전', '작업 중 타인의 차단기 오투입·재송전으로 인한 감전', 2, 3, ['오투입', '재투입', '재송전', '타 작업'],
      'LOTO 개인 잠금장치·표지판에 작업자 이름 표기, 해제는 작업 책임자 확인 후에만 실시, 송전 전 인원·공구 철수 점검', '개인 잠금장치, 잠금 표지판, 절연장갑',
      [['개인 잠금장치·표지판 부착', '잠금', '표지', 'loto'], ['송전 전 인원·공구 철수 확인', '철수', '송전'], ['해제는 작업 책임자 확인 후 실시', '책임자', '해제']]),
    S('R-LOTO', 2, '인접 활선', '정전 범위 밖 인접 활선 반·충전부에 접촉하거나 접근해 발생하는 감전', 2, 3, ['인접', '활선', '충전부', '근접'],
      '작업 구역 경계 표시, 인접 충전부 절연 방호구·시트 설치, 절연공구 사용, 감시자 배치', '절연장갑, 절연공구, 절연 방호구',
      [['작업 구역 구획·경계 표시', '구획', '경계', '표지'], ['인접 충전부 절연 방호', '방호', '절연'], ['절연공구 사용', '절연공구'], ['감시자 배치', '감시자']]),
    S('R-LOTO', 3, '아크플래시', '차단기 조작·투입 시 아크플래시로 인한 화상·안구 손상', 1, 3, ['아크', '투입', '조작', '차단기', '분전반'],
      '원격 조작 또는 충분히 이격한 뒤 조작, 투입 전 절연저항 측정, 아크 보안면·난연복 착용', '아크 보안면, 난연 작업복, 절연장갑',
      [['원격 조작 또는 이격 후 조작', '원격', '이격'], ['투입 전 절연저항 측정', '절연저항', '측정'], ['아크 보호구 착용', '보안면', '난연']]),
    S('R-HEIGHT', 1, '사다리·작업대 전도', '사다리·고소작업대 전도·이탈로 인한 추락', 2, 3, ['사다리', '고소작업대', '전도', '안전대'],
      '아웃트리거 완전 전개와 수평 확인, 안전대 걸이 체결, 사다리는 상단 고정·2인 1조, 적재하중 준수', '안전대(추락방지대), 안전모(턱끈 체결)',
      [['아웃트리거 전개·수평 확인', '아웃트리거', '수평'], ['안전대 체결 확인', '안전대', '체결'], ['사다리 상단 고정·2인 1조', '고정', '2인']]),
    S('R-HEIGHT', 2, '공구·자재 낙하', '공구·자재·볼트 낙하로 하부 작업자가 맞는 사고', 2, 2, ['낙하', '공구', '트레이', '하부', '천장'],
      '하부 출입금지 구역 설정, 공구 낙하방지 끈 사용, 자재는 포대·바구니로 운반', '안전모, 안전화',
      [['하부 출입통제', '출입통제', '출입금지'], ['공구 낙하방지 끈 사용', '낙하방지', '끈'], ['자재 운반용 포대·바구니 사용', '포대', '바구니']]),
    S('R-HEIGHT', 3, '개구부·피트', '천장·피트 개구부, 개방된 케이블 트레이 구간에서의 추락·발 빠짐', 2, 3, ['개구부', '피트', '천장', '맨홀', '개방'],
      '개구부 덮개·안전난간 설치, 임시 개방 시 경고표지와 감시자 배치', '안전모, 안전화, 안전대',
      [['개구부 덮개·안전난간 설치', '덮개', '난간'], ['경고표지·감시자 배치', '경고', '감시자']]),
    S('R-WET', 1, '가설 전기 손상', '가설 분전반·연장코드 피복 손상과 접속부 노출로 인한 누전·감전', 2, 3, ['가설', '연장', '코드', '임시', '누전', '접속부'],
      '누전차단기(인체감전보호용) 설치·동작 시험, 손상된 코드 즉시 교체, 접속부 방수 커넥터 사용, 바닥 포설 시 보호관 사용', '절연장갑, 절연화',
      [['누전차단기 설치·동작 시험', '누전차단기', '동작시험'], ['손상 코드 교체·점검', '손상', '교체', '점검'], ['접속부 방수 처리', '방수', '커넥터']]),
    S('R-WET', 2, '젖은 환경 공구', '습윤·우천·결로 환경에서 전동공구·조명 사용 중 감전', 2, 3, ['젖은', '우천', '빗물', '습윤', '결로', '물기', '지하'],
      '작업 전 바닥 물기 제거·배수, 전동공구는 이중절연형 또는 누전차단기에 연결, 접지 확인, 우천 시 옥외 작업 중지 기준 적용', '절연화, 절연장갑, 방수 장화',
      [['바닥 물기 제거·배수', '물기', '배수'], ['전동공구 누전차단기 연결', '누전차단기', '이중절연'], ['접지 확인', '접지']]),
    S('R-HV', 1, '접근한계거리', '특고압 충전부 접근한계거리 미확보로 인한 감전·섬락', 1, 3, ['특고압', '22.9', '수전', '고압', '접근'],
      '전압별 접근한계거리 게시, 이격 표시 로프·표지 설치, 활선경보기 착용, 감시자 상주', '활선경보기, 절연 보호구',
      [['접근한계거리 확인·표지', '접근한계', '이격', '표지'], ['활선경보기 착용', '활선경보'], ['감시자 상주', '감시자']]),
    S('R-HV', 2, '부하 개방 조작', '단로기·개폐기를 부하 상태에서 조작해 발생하는 아크·폭발', 1, 3, ['단로기', '개폐기', '계폐기', '부하', '조작'],
      '차단기 개방 확인 후 단로기 조작, 조작 순서표·절연 조작봉 사용, 가능하면 원격 조작', '절연 조작봉, 아크 보안면, 절연장갑',
      [['차단기 개방 후 단로기 조작', '개방', '차단'], ['조작 순서표 비치·확인', '순서'], ['절연 조작봉·원격 조작', '조작봉', '원격']]),
    S('R-CONFINED', 1, '구조 지연', '밀폐공간 사고 시 감시인 부재·구조장비 미비로 인한 구조 지연과 2차 재해', 1, 3, ['밀폐', '맨홀', '감시인', '구조', '전력구', '피트'],
      '외부 감시인 상시 배치·교신, 삼각대·구명줄·송기마스크 비치, 비상연락망 게시', '구명줄, 송기마스크(비상용), 무전기',
      [['외부 감시인 상시 배치', '감시인', '감시자'], ['삼각대·구명줄·송기마스크 비치', '삼각대', '구명줄', '송기'], ['비상연락망 게시', '비상연락']]),
    S('R-LOAD', 1, '접속부 과열', '단자·접속부 체결 불량과 케이블 열화로 인한 과열·발열', 2, 2, ['접속', '단자', '체결', '열화', '과열', '용량', '토크'],
      '규정 토크 체결과 마킹, 통전 후 열화상 점검, 부하 용량 검토서 확인', '절연장갑, 토크 렌치',
      [['규정 토크 체결·마킹', '토크', '체결'], ['통전 후 열화상 점검', '열화상'], ['부하 용량 검토 확인', '용량']]),
    S('R-FIRE', 1, '불티 비산', '용접·절단 불티가 케이블·가연물로 튀어 발생하는 화재', 2, 2, ['용접', '절단', '불티', '그라인더', '화기'],
      '화기작업 허가 후 작업, 불꽃 비산방지포·소화기 비치, 작업 종료 후 일정 시간 잔불 감시', '내열장갑, 용접 보안면, 소화기',
      [['화기작업 허가·가연물 제거', '허가', '가연물'], ['불꽃 비산방지포·소화기 비치', '비산방지', '소화기'], ['작업 후 잔불 감시', '잔불', '감시']]),
    S('R-FIRE', 2, '절연유·변압기', '절연유 누유·유증기에 의한 인화와 변압기 화재·폭발', 1, 3, ['절연유', '변압기', '유증기', '누유'],
      '누유 방지 받침·흡착포 준비, 점화원 통제, 유증기 환기, 소화기·소화포 비치', '내유 장갑, 소화기',
      [['누유 방지 받침·흡착포 준비', '받침', '흡착'], ['점화원 통제·환기', '점화원', '환기'], ['소화기·소화포 비치', '소화']]),
    S('R-MSDS', 1, 'MSDS 미비치', 'MSDS 미비치·경고표지 누락으로 인한 화학물질 오사용과 노출', 1, 2, ['msds', '화학', '세정제', '경고표지', '스프레이', '절연유'],
      'MSDS 현장 비치·교육, 용기 경고표지 부착, 내화학 장갑·보안경 착용', '내화학 장갑, 보안경',
      [['MSDS 비치·교육', 'msds', '비치'], ['용기 경고표지 부착', '경고표지', '표지']]),
    S('', 1, '넘어짐·걸림', '자재·케이블·공구 정리 불량으로 인해 걸려 넘어지는 사고', 2, 2, ['케이블', '자재', '정리', '통로', '넘어', '전도', '바닥'],
      '작업 구역 정리정돈, 케이블은 벽면·보호몰딩으로 포설, 통로 확보, 작업 종료 시 청소', '안전화',
      [['통로 확보·정리정돈', '정리', '통로'], ['케이블 포설 정리·보호', '포설', '보호몰딩']], '전도 · 넘어짐'),
    S('', 2, '조명 부족', '어두운 작업 장소(기계실·지하·야간)에서 조명 부족으로 인한 오조작과 부상', 2, 2, ['지하', '기계실', '야간', '어두', '조명', '조도', '협소'],
      '작업 전 조명 설치(방수형), 헤드랜턴 지급, 작업 장소 조도 확인', '헤드랜턴, 안전모',
      [['작업 전 조명 설치', '조명', '조도'], ['헤드랜턴 지급', '헤드랜턴', '랜턴']], '조도 · 시야'),
    S('', 3, '중량물 취급', '분전반·변압기·케이블 드럼 등 중량물 운반·설치 중 허리 부담과 협착', 2, 2, ['중량', '운반', '양중', '드럼', '설치', '교체', '변압기', '분전반'],
      '2인 이상 또는 운반장비 사용, 양중 시 신호수 배치, 손·발 끼임 구간 접근 금지', '안전화, 안전장갑',
      [['2인 이상 또는 운반장비 사용', '2인', '운반장비', '대차'], ['양중 신호수 배치', '신호수'], ['끼임 구간 접근 금지', '끼임', '접근']], '근골격계 · 협착'),
    S('', 4, '공구 취급', '전동공구·절단기·드릴 사용 중 베임·끼임·절단', 2, 2, ['전동', '공구', '드릴', '절단', '그라인더', '해머'],
      '방호덮개 확인, 작업 전 공구 점검, 보안경·장갑 착용(회전체 장갑 감김 주의)', '보안경, 방진마스크, 안전장갑',
      [['방호덮개·공구 점검', '덮개', '점검'], ['보안경·장갑 착용', '보안경', '장갑']], '기계 · 공구'),
    S('', 5, '동시 작업', '타 공정·타 업체 동시 작업으로 인한 충돌·낙하·통전 혼선', 1, 3, ['동시', '협력', '타 업체', '병행', '혼재', '다른 공정'],
      '작업 구역 구획·표지, 일일 작업 조정회의, 신호수·유도자 배치, 통전·정전 상황 공유', '안전조끼, 무전기',
      [['작업 구역 구획·표지', '구획', '표지'], ['작업 조정회의·상황 공유', '조정', '공유'], ['신호수·유도자 배치', '신호수', '유도자']], '작업 구역 · 근접'),
    S('', 6, '비상 대응', '감전·추락 사고 시 비상연락·응급조치·구조 지연', 1, 3, ['비상', '응급', '구급', '대피', '연락', '구조'],
      '비상연락망·응급처치 요령 게시, 구급함·AED 위치 공유, 119 신고·유도 담당 지정, 감전 시 전원 차단 후 구조하는 요령 교육', '구급함, 무전기',
      [['비상연락망 게시', '비상연락', '연락망'], ['구급함·AED 위치 공유', '구급', 'aed'], ['119 신고·유도 담당 지정', '119', '유도']], '비상 대응'),
    S('', 7, 'TBM 미실시', '작업 전 TBM·위험성 공유가 없어 생기는 절차 이탈과 무리한 작업', 2, 2, ['tbm', '안전점검회의', '주지', '공유'],
      '작업 전 TBM 실시와 참석자 서명, 당일 위험요인·정전 범위 공유, 계획 변경 시 재공유', 'TBM 일지',
      [['작업 전 TBM 실시·서명', 'tbm', '서명'], ['위험요인·정전 범위 공유', '공유', '정전 범위']], '작업 관리'),
    S('', 8, '제3자 접근', '작업 구역 미구획으로 인한 일반 근로자·제3자의 접근과 충전부 접촉', 2, 2, ['출입', '구획', '제3자', '통행', '접근'],
      '바리케이드·라바콘·경고표지로 구획, 출입 통제 담당 지정, 작업 중 표지 상시 게시', '경고표지, 라바콘',
      [['바리케이드·경고표지 설치', '바리케이드', '라바콘', '경고'], ['출입 통제 담당 지정', '통제', '담당']], '출입 통제'),
    S('', 9, '폭염·한랭', '고온·한랭 환경 작업으로 인한 열탈진·저체온과 집중력 저하', 1, 2, ['폭염', '여름', '한랭', '겨울', '옥외', '야외', '더위'],
      '휴식·음용수 제공, 작업 시간대 조정, 기상 악화 시 작업 중지 기준 적용', '냉·온열 보호 용품',
      [['휴식·음용수 제공', '휴식', '음용수'], ['작업 시간대 조정', '시간대']], '기상 · 건강'),
  ];
  // 규칙 8개도 같은 방식으로 후보에 넣습니다 (id가 규칙 id와 같으면 '규칙' 항목)
  const SCEN_BY_ID = Object.fromEntries(SCEN.map((x) => [x.id, x]));

  // 위험성평가 결과와 함께 갖춰 두면 좋은 증빙 서류 (직접 체크)
  const EVIDENCE = [
    { key: 'tbm', label: '작업 전 TBM(안전점검회의) 일지 및 참석자 서명', hint: 'tbm|안전점검회의|조회|서명', law: '중대재해처벌법 시행령 제4조 · 산업안전보건법 제29조' },
    { key: 'ptw', label: '정전/활선/화기 작업허가서(PTW) 및 LOTO 확인', hint: '허가서|ptw|loto|시건|검전', law: '산안규칙 제319조·제241조의2' },
    { key: 'plan', label: '작업계획서(인원·장비·절차·비상연락망)', hint: '작업계획서|비상연락|유도자|2인 1조', law: '산업안전보건기준에 관한 규칙 제38조' },
    { key: 'cert', label: '보호구 지급·착용 확인 및 절연 내압/검측 기록', hint: '보호구|절연|접지저항|절연저항|측정', law: 'KEC 142 · 산업안전보건법 제32조' },
    { key: 'msds', label: '사용 화학물질·절연유·배터리 MSDS 비치', hint: 'msds|화학|절연유|배터리', law: '산업안전보건법 제114조' },
    { key: 'share', label: '평가 결과 게시·근로자 주지(TBM 공유) 확인', hint: '주지|게시|공유|tbm', law: '산업안전보건법 시행규칙 제37조 · 사업장 위험성평가에 관한 지침' },
  ];

  /* ───────── 2. 공통 도구 ───────── */
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const uid = () => Math.random().toString(36).slice(2, 9);
  const pad = (n) => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const stamp = () => today().replace(/-/g, '');
  const safeName = (n) => String(n || 'SAEMA-I').replace(/[^\w가-힣-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'SAEMA-I';
  const $ = (id) => document.getElementById(id);
  const toastMsg = (t) => { if (typeof toast === 'function') toast(t); };
  // Pro 체험(lib/plan.js): AI 보강·워터마크 없는 PDF·Word·Excel은 체험 3회를 나눠 씁니다. plan.js가 없으면 제한 없이 동작
  const planLeft = () => (window.SAEMA_PLAN ? window.SAEMA_PLAN.status().left : null);
  const proTag = () => { const l = planLeft(); return l == null ? '' : ` <b class="rk-pro">PRO</b>`; };
  const planHint = () => { const l = planLeft(); return l == null ? '' : (l > 0 ? `${window.SAEMA_PLAN.status().active ? 'Pro 체험 중 · ' : 'Free 플랜 · '}PRO 표시 기능은 이번 달 체험 ${l}회 남았어요 (Free는 PDF 워터마크 포함·CSV·백업만).` : '이번 달 Pro 체험을 모두 사용했어요. 다음 달 1일에 다시 채워지고, Free에서는 워터마크가 있는 PDF·CSV·백업을 계속 쓸 수 있어요.'); };
  const lower = (s) => String(s || '').toLowerCase();

  /* ───────── 3. 문서 모델 ───────── */
  function newDoc() {
    return {
      id: uid() + uid(), v: 2, createdAt: nowT(), updatedAt: nowT(),
      info: { kind: '수시', date: today(), project: '', company: '', site: '', work: '', voltage: '', workers: '', assessor: '', reviewer: '', approver: '', desc: '' },
      photos: [], items: [], evidence: {}, team: [], acks: {},
    };
  }
  function newItem(o) {
    return Object.assign({
      id: uid(), src: 'manual', ruleId: '', cat: '', task: '', hazard: '', existing: '', f: 2, s: 2, measure: '', ppe: '', law: '',
      photoId: '', pin: null, controls: [], actionNote: '', owner: '', due: '', doneDate: '', status: 'open', mf: null, ms: null, afterPhotoId: '', chkBy: '', chkAt: '', actBy: '',
    }, o || {});
  }
  function itemFromRule(rule, doc, o) {
    return newItem(Object.assign({
      src: 'rule', ruleId: rule.id, cat: rule.cat, task: doc.info.work || '', hazard: rule.hazard, measure: rule.measure, ppe: rule.ppe, law: rule.law,
      f: rule.f, s: rule.s, controls: rule.controls.map((c) => ({ t: c.t, k: c.k.slice(), done: false })),
    }, o || {}));
  }
  const riskOf = (it) => it.f * it.s;

  /* ───────── 예상 위험성 분석 → 평가표 자동 구성 ───────── */
  const parentOf = (id) => String(id || '').split('#')[0];
  const keyOf = (t) => lower(t).replace(/\s+/g, '');
  const FAM_COMMON = ['R-LOTO', 'R-WET', 'R-HEIGHT'];   // 입력이 거의 없을 때 먼저 제안하는 흔한 전기작업 위험
  // 평가표에 아직 없는 후보를 관련도 순으로 돌려줍니다. 관련도: 사진 표시(2단계) > 작업 설명 키워드 > 위험성 점수
  function predictRisks(d) {
    const its = d.items, I = d.info;
    // 키워드는 사람이 쓴 글에서만 찾습니다 (규칙·예상으로 들어온 항목의 문구까지 읽으면 누를 때마다 후보가 눈덩이처럼 늘어요)
    const mine = (i) => (i.src === 'predict' || i.src === 'rule' ? [i.existing, i.actionNote] : [i.task, i.hazard, i.existing, i.actionNote]).join(' ');
    const text = lower([I.desc, I.work, I.site, I.voltage, ...its.map(mine)].join(' '));
    const pinText = lower(its.filter((i) => i.pin).map((i) => [i.hazard, i.cat, i.existing].join(' ')).join(' '));
    const pinFam = new Set(its.filter((i) => i.pin && i.ruleId).map((i) => parentOf(i.ruleId)));
    const fam = new Set(its.map((i) => parentOf(i.ruleId)).filter(Boolean));
    const haveId = new Set(its.map((i) => i.ruleId).filter(Boolean));
    const haveKey = new Set(its.map((i) => keyOf(i.hazard)));
    const hit = (kws, t) => kws.some((k) => t.includes(k));
    const pool = [...RULES.map((r) => ({ id: r.id, parent: r.id, short: r.short, hazard: r.hazard, f: r.f, s: r.s, kws: r.kws, base: true, rule: r })), ...SCEN];
    const out = [];
    pool.forEach((c) => {
      if (haveId.has(c.id) || haveKey.has(keyOf(c.hazard))) return;
      const pr = c.parent ? RULE_BY_ID[c.parent] : null;
      const fromPin = !!pr && (pinFam.has(c.parent) || hit(pr.kws, pinText));
      const fromDesc = !!pr && hit(pr.kws, text);
      const own = !c.base && hit(c.kws, text);
      const rel = fromPin || fromDesc || own;
      let score = c.f * c.s + (c.base ? 0.5 : 0);
      if (fromPin) score += 5;
      if (fromDesc) score += 3;
      if (own) score += 2;
      if (pr && fam.has(c.parent)) score += 1;
      if (!rel && pr) score += FAM_COMMON.includes(c.parent) ? 1 : -1;
      out.push({ c, score, rel, why: fromPin ? '사진 표시와 관련' : (fromDesc || own) ? '작업 설명 키워드' : '전기작업 일반' });
    });
    return out.sort((a, b) => (b.rel - a.rel) || (b.score - a.score));
  }
  function itemFromCand(c, d) {
    if (c.base) return itemFromRule(c.rule, d, { src: 'predict' });
    return newItem({ src: 'predict', ruleId: c.id, cat: c.cat, task: d.info.work || '', hazard: c.hazard, measure: c.measure, ppe: c.ppe, law: c.law, f: c.f, s: c.s,
      controls: c.controls.map((k) => ({ t: k.t, k: k.k.slice(), done: false })) });
  }
  // 기존 항목(사진 표시 포함)은 그대로 두고, 관련 후보를 덧붙여 5~20개로 맞춥니다. 이미 20개 이상이면 건드리지 않습니다.
  function composeTable(d) {
    const n0 = d.items.length;
    if (n0 >= AUTO_MAX) return { added: 0, total: n0, full: true };
    const cands = predictRisks(d), rel = cands.filter((x) => x.rel).length;
    const want = Math.max(0, Math.min(Math.max(Math.min(rel, AUTO_MAX - n0), AUTO_MIN - n0), cands.length, AUTO_MAX - n0));
    cands.slice(0, want).forEach((x) => d.items.push(itemFromCand(x.c, d)));
    d.items.forEach((it, i) => { it.no = i + 1; });
    return { added: want, total: n0 + want, full: false };
  }

  // 조치 반영 후 위험성 (직접 지정이 없으면 이행한 감소대책 비율로 빈도를 낮춤. 강도는 유지)
  function afterOf(it) {
    const total = it.controls.length, done = it.controls.filter((c) => c.done).length;
    const acted = done > 0 || it.status === 'done' || it.mf != null || it.ms != null;
    let f = it.f, s = it.s;
    if (it.mf != null || it.ms != null) { f = it.mf != null ? it.mf : it.f; s = it.ms != null ? it.ms : it.s; }
    else if (total) {
      const ratio = done / total;
      f = ratio >= 1 ? 1 : ratio >= 0.5 ? Math.max(1, it.f - 1) : it.f;
    } else if (it.status === 'done') f = Math.max(1, it.f - 1);
    return { f, s, r: f * s, lv: lvOf(f * s), acted, done, total };
  }

  function matchRules(text) {
    const t = lower(text);
    return RULES.filter((r) => r.kws.some((k) => t.includes(k)));
  }
  // 조치 내용에서 이행한 감소대책을 찾아 체크
  function autoTick(it) {
    const t = lower(it.actionNote + ' ' + it.existing);
    let n = 0;
    it.controls.forEach((c) => { if (!c.done && c.k.some((k) => t.includes(k))) { c.done = true; n++; } });
    return n;
  }

  function analyze(doc) {
    const items = doc.items;
    const cnt = (arr) => [1, 2, 3].map((l) => arr.filter((x) => x === l).length);
    const bl = items.map((i) => lvOf(riskOf(i))), af = items.map((i) => afterOf(i));
    const before = cnt(bl), after = cnt(af.map((a) => a.lv));
    const sumB = items.reduce((s, i) => s + riskOf(i), 0), sumA = af.reduce((s, a) => s + a.r, 0);
    const text = [doc.info.desc, ...items.map((i) => [i.task, i.hazard, i.existing, i.actionNote].join(' '))].join(' ');
    const have = new Set(items.map((i) => parentOf(i.ruleId)).filter(Boolean));
    const suggest = matchRules(text).filter((r) => !have.has(r.id));
    const remaining = [];
    items.forEach((i, idx) => i.controls.forEach((c) => { if (!c.done) remaining.push({ no: idx + 1, item: i, t: c.t }); }));
    const evidence = EVIDENCE.map((e) => ({ ...e, ok: !!doc.evidence[e.key], mention: new RegExp(e.hint, 'i').test(text) }));
    const highOpen = items.map((i, idx) => ({ i, idx, a: af[idx] })).filter((x) => x.a.lv === 3);
    return {
      n: items.length, before, after, sumB, sumA, reduce: sumB ? Math.round(((sumB - sumA) / sumB) * 100) : 0,
      done: items.filter((i) => i.status === 'done').length, suggest, remaining, evidence, highOpen,
      photos: doc.photos.filter((p) => p.kind !== 'after').length,
      pins: items.filter((i) => i.pin).length,
    };
  }

  /* ───────── 3b. 보관 기간: 입력일시(최초 저장일) 기준 3년 ───────── */
  const KEEP_YEARS = 3, DAY_MS = 864e5, SOON_DAYS = 60;
  // 시험용으로 window.__saemaNow 함수를 두면 그 시각을 현재로 봐요 (plan.js와 같은 방식)
  const nowT = () => { try { const n = typeof window.__saemaNow === 'function' ? window.__saemaNow() : null; const t = n ? +new Date(n) : NaN; return Number.isFinite(t) ? t : Date.now(); } catch (_) { return Date.now(); } };
  const expiryOf = (t) => { const d = new Date(Number(t) || nowT()); d.setFullYear(d.getFullYear() + KEEP_YEARS); return d.getTime(); };
  const isExpired = (t, now) => expiryOf(t) <= (now == null ? nowT() : now);
  const fmtDay = (t) => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const daysLeft = (t) => Math.ceil((expiryOf(t) - nowT()) / DAY_MS);

  /* ───────── 4. 저장소 (IndexedDB, 실패 시 메모리) ───────── */
  const Store = {
    db: null, mem: new Map(), ready: null,
    open() {
      if (this.ready) return this.ready;
      this.ready = new Promise((res) => {
        try {
          const rq = indexedDB.open('saema-risk', 1);
          rq.onupgradeneeded = () => rq.result.createObjectStore('docs', { keyPath: 'id' });
          rq.onsuccess = () => { this.db = rq.result; res(true); };
          rq.onerror = () => res(false); rq.onblocked = () => res(false);
        } catch (e) { res(false); }
      });
      return this.ready;
    },
    async put(doc) {
      if (!(await this.open())) { this.mem.set(doc.id, JSON.parse(JSON.stringify(doc))); return false; }
      await new Promise((res, rej) => { const r = this.db.transaction('docs', 'readwrite').objectStore('docs').put(doc); r.onsuccess = res; r.onerror = () => rej(r.error); });
      return true;
    },
    // 목록을 읽을 때 입력일시 기준 3년이 지난 평가는 함께 지워요 (한 번 읽은 자료를 그대로 써서 추가 부하가 없어요)
    async list() {
      const now = nowT(), gone = [];
      let all;
      if (!(await this.open())) {
        all = [...this.mem.values()];
        all.forEach((d) => { if (isExpired(d.createdAt, now)) { this.mem.delete(d.id); gone.push(d.id); } });
      } else {
        all = await new Promise((res, rej) => { const r = this.db.transaction('docs').objectStore('docs').getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
        for (const d of all) if (isExpired(d.createdAt, now)) { try { await this.del(d.id); gone.push(d.id); } catch (_) { /* 다음에 다시 시도 */ } }
      }
      if (gone.length) afterPurge(gone);
      return all.filter((d) => !gone.includes(d.id)).sort((a, b) => b.updatedAt - a.updatedAt).map(meta);
    },
    async clear() {
      this.mem.clear();
      if (!(await this.open())) return;
      await new Promise((res, rej) => { const r = this.db.transaction('docs', 'readwrite').objectStore('docs').clear(); r.onsuccess = res; r.onerror = () => rej(r.error); });
    },
    async get(id) {
      if (!(await this.open())) return this.mem.get(id) || null;
      return new Promise((res, rej) => { const r = this.db.transaction('docs').objectStore('docs').get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error); });
    },
    async del(id) {
      if (!(await this.open())) { this.mem.delete(id); return; }
      await new Promise((res, rej) => { const r = this.db.transaction('docs', 'readwrite').objectStore('docs').delete(id); r.onsuccess = res; r.onerror = () => rej(r.error); });
    },
  };
  function meta(d) {
    const I = d.info || {}, it = d.items || [], lv = [0, 0, 0, 0];
    it.forEach((x) => { lv[lvOf((Number(x.f) || 1) * (Number(x.s) || 1))] += 1; });
    return { id: d.id, createdAt: d.createdAt, updatedAt: d.updatedAt, date: I.date || '', kind: I.kind || '', project: I.project || '', company: I.company || '', site: I.site || '', work: I.work || '', assessor: I.assessor || '', people: (d.team || []).map((m) => [m.name, m.company, m.title].filter(Boolean).join(' ')).join(' '),
      n: it.length, photos: (d.photos || []).length, high: lv[3], mid: lv[2], low: lv[1], done: it.filter((x) => x.status === 'done').length };
  }
  // 월별 정리: 평가일(info.date)의 달, 없으면 마지막 수정일의 달(한국 시간)
  const kstMonth = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' }).slice(0, 7);
  const monthOf = (m) => (/^\d{4}-(0[1-9]|1[0-2])/.test(m.date || '') ? String(m.date).slice(0, 7) : kstMonth(m.updatedAt || Date.now()));
  const monthLabel = (k) => k.slice(0, 4) + '년 ' + Number(k.slice(5, 7)) + '월';
  const curMonth = () => kstMonth(Date.now());

  /* ───────── 5. 사진 처리 ───────── */
  function readImage(file) {
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const M = 1280; let w = im.naturalWidth, h = im.naturalHeight; const k = Math.min(1, M / Math.max(w, h));
        w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h);
        URL.revokeObjectURL(u); res({ data: c.toDataURL('image/jpeg', 0.78), w, h });
      };
      im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('image')); };
      im.src = u;
    });
  }
  // 사진에 위험단계 색의 번호 표시를 그려 새 이미지로 만듭니다 (보고서·Word용)
  function annotate(photo, doc) {
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas'); c.width = photo.w; c.height = photo.h;
        const g = c.getContext('2d'); g.drawImage(im, 0, 0, photo.w, photo.h);
        const R = Math.max(14, Math.round(photo.w * 0.018));
        doc.items.forEach((it, i) => {
          if (it.photoId !== photo.id || !it.pin) return;
          const x = (it.pin.x / 100) * photo.w, y = (it.pin.y / 100) * photo.h, L = LV[lvOf(riskOf(it))];
          g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fillStyle = L.c; g.fill();
          g.lineWidth = Math.max(2, R / 6); g.strokeStyle = '#fff'; g.stroke();
          g.fillStyle = '#fff'; g.font = '700 ' + Math.round(R * 1.05) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(String(i + 1), x, y + 1);
        });
        res(c.toDataURL('image/jpeg', 0.82));
      };
      im.onerror = () => res(photo.data);
      im.src = photo.data;
    });
  }
  async function imageMap(doc) {
    const m = {};
    for (const p of doc.photos) m[p.id] = p.kind === 'after' ? p.data : await annotate(p, doc);
    return m;
  }

  /* ───────── 6. 평가자료(공통 양식) ───────── */
  const REPORT_CSS = `
    tr.sep td{background:#fff3ea;color:#9a4a1a;font-weight:700;text-align:left;padding:5px 8px}
    @page{size:A4 landscape;margin:10mm}
    .wm{position:fixed;inset:0;display:grid;place-items:center;pointer-events:none;z-index:9;overflow:hidden}
    .wm span{transform:rotate(-26deg);font:800 54px "Malgun Gothic","Noto Sans KR",sans-serif;color:rgba(213,139,94,.17);white-space:nowrap;letter-spacing:.04em;text-align:center;line-height:1.3}
    .wm small{display:block;font-size:20px;letter-spacing:0}
    *{box-sizing:border-box}
    body{margin:0;padding:16px;font-family:"Malgun Gothic","Noto Sans KR",system-ui,sans-serif;font-size:11px;line-height:1.5;color:#17212b;background:#fff}
    .sheet{max-width:1180px;margin:0 auto}
    h1{font-size:21px;margin:0 0 2px;letter-spacing:-.02em}
    h2{font-size:13px;margin:16px 0 6px;padding-left:7px;border-left:4px solid #d58b5e;break-after:avoid;page-break-after:avoid}
    .xs{font-size:9.5px;color:#5b6772}.c{text-align:center}.red{color:#c63a3a}
    table{border-collapse:collapse;width:100%}
    th,td{border:1px solid #98a3ad;padding:4px 6px;vertical-align:top;font-size:10.5px}
    th{background:#eef1f4;font-weight:700;text-align:center}
    .head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:8px}
    .sign{width:auto}.sign th,.sign td{width:92px;height:22px;text-align:center}.sign td{height:44px;vertical-align:bottom;font-size:10px}
    .info th{width:92px;text-align:left;white-space:nowrap}
    .info td:nth-child(2){min-width:64px}
    .kpi{display:flex;gap:8px;margin:6px 0}.kpi div{flex:1;border:1px solid #98a3ad;padding:6px 8px}.kpi b{display:block;font-size:17px}
    .mx td{width:64px;height:30px;text-align:center;font-weight:700}
    .photos{display:flex;flex-wrap:wrap;gap:12px}.fig{width:calc(50% - 6px);page-break-inside:avoid}.fig img{width:100%;display:block;border:1px solid #98a3ad}
    .fig.sm{width:calc(33.3% - 8px)}
    .lv{display:inline-block;padding:0 6px;border-radius:3px;font-weight:700}
    tr{page-break-inside:avoid}
    .foot{margin-top:14px;border-top:1px solid #98a3ad;padding-top:6px}
    @media print{body{padding:0}}
  `;
  const lvBadge = (lv) => `<span class="lv" style="background:${LV[lv].bg};color:${LV[lv].c}">${LV[lv].n}</span>`;

  /* 결과서용 참여자 정리: 연락처·이메일은 근로자(전용)에게는 넣지 않아요 */
  function teamReport(d) {
    const reg = d.team.find((m) => m.reg) || d.team.find(isMgr) || d.team[0] || null;
    const rows = [];
    ROLE_KEYS.forEach((k) => d.team.filter((m) => m.roles.includes(k)).forEach((m) => {
      const pub = m.roles.some((r) => r !== 'worker');
      rows.push({ role: ROLES[k].n, name: m.name, org: [m.title, m.company].filter(Boolean).join(' · '), tel: pub ? m.phone : '', mail: pub ? m.email : '', ack: k === 'worker' && d.acks[m.id] ? fmtTime(d.acks[m.id]) : '' });
    }));
    const wk = d.team.filter((m) => m.roles.includes('worker')).map((m) => ({ name: m.name, ack: d.acks[m.id] ? fmtTime(d.acks[m.id]) : '' }));
    const regLine = reg ? `${reg.name}${reg.title ? ' (' + reg.title + ')' : ''}${reg.phone ? ' · ' + reg.phone : ''}${reg.email ? ' · ' + reg.email : ''}` : '';
    return { reg, rows, wk, regLine };
  }
  function reportHtml(doc, imgs, wm) {
    const I = doc.info, A = analyze(doc), items = doc.items;
    const docNo = 'RA-' + (I.date || today()).replace(/-/g, '') + '-' + doc.id.slice(0, 4).toUpperCase();
    const rows = items.map((it, i) => {
      const r = riskOf(it), a = afterOf(it), L = LV[lvOf(r)], AL = LV[a.lv];
      const left = it.controls.filter((c) => !c.done).map((c) => c.t);
      return `${i === AUTO_MAX ? `<tr class="sep"><td colspan="13">▼ 추가 입력 (${AUTO_MAX + 1}번~)</td></tr>` : ''}<tr><td class="c">${i + 1}</td><td>${esc(it.task || I.work)}</td><td><b>${esc(it.cat)}</b><br>${esc(it.hazard)}</td><td>${esc(it.existing) || '-'}</td>
        <td class="c">${it.f}</td><td class="c">${it.s}</td><td class="c" style="background:${L.bg};color:${L.c}"><b>${r}</b><br>${L.n}</td><td class="c">${L.ok}</td>
        <td>${esc(it.measure)}<br><span class="xs">담당 ${esc(it.owner) || '-'} · 기한 ${esc(it.due) || '-'}</span></td>
        <td>${esc(it.actionNote) || '-'}<br><span class="xs">${STATUS[it.status]}${it.doneDate ? ' · ' + esc(it.doneDate) : ''}${it.actBy ? ' · 기록 ' + esc(it.actBy) : ''}</span>${it.chkBy ? `<br><span class="xs ok">✓ 확인 ${esc(it.chkBy)} ${esc(it.chkAt)}</span>` : ''}${left.length && a.acted ? `<br><span class="xs red">미이행: ${esc(left.join(', '))}</span>` : ''}</td>
        <td class="c">${a.acted ? a.f : '-'}</td><td class="c">${a.acted ? a.s : '-'}</td>
        <td class="c" style="${a.acted ? `background:${AL.bg};color:${AL.c}` : ''}">${a.acted ? `<b>${a.r}</b><br>${AL.n}` : '-'}</td></tr>`;
    }).join('') || '<tr><td colspan="13" class="c">등록된 유해·위험요인이 없습니다.</td></tr>';

    const befPhotos = doc.photos.filter((p) => p.kind !== 'after');
    const aftPhotos = doc.photos.filter((p) => p.kind === 'after');
    const photoHtml = befPhotos.map((p, pi) => {
      const marks = items.map((it, i) => ({ it, no: i + 1 })).filter((x) => x.it.photoId === p.id && x.it.pin);
      return `<div class="fig"><img src="${imgs[p.id] || p.data}" alt="현장 사진 ${pi + 1}"><div class="xs">사진 ${pi + 1}${marks.length ? ' · ' + marks.map((m) => `${m.no}번 ${LV[lvOf(riskOf(m.it))].n}`).join(', ') : ''}</div></div>`;
    }).join('');
    const aftHtml = aftPhotos.map((p) => {
      const no = items.findIndex((it) => it.id === p.itemId) + 1;
      return `<div class="fig sm"><img src="${imgs[p.id] || p.data}" alt="조치 후 사진"><div class="xs">${no ? no + '번 항목 ' : ''}조치 후</div></div>`;
    }).join('');

    const TR = teamReport(doc), half = Math.max(4, Math.ceil(TR.wk.length / 2));
    const wcell = (w) => (w ? `<td>${esc(w.name)}</td><td class="xs">${w.ack ? '전자 확인 ' + esc(w.ack) : ''}</td>` : '<td></td><td></td>');
    const ackRows = Array.from({ length: half }, (_, i) => `<tr style="height:26px"><td class="c">${i + 1}</td>${wcell(TR.wk[i])}<td class="c">${i + 1 + half}</td>${wcell(TR.wk[i + half])}</tr>`).join('');
    const dist = (arr) => [3, 2, 1].map((l) => `${LV[l].n} ${arr[l - 1]}건`).join(' · ');
    const mx = [3, 2, 1].map((f) => `<tr><th>${f} ${FREQ[f - 1].n}</th>${[1, 2, 3].map((s) => { const r = f * s, L = LV[lvOf(r)], n = items.filter((i) => i.f === f && i.s === s).length; return `<td style="background:${L.bg};color:${L.c}">${r}${n ? `<br><span style="font-size:9px;font-weight:600">${n}건</span>` : ''}</td>`; }).join('')}</tr>`).join('');

    const body = `
    <div class="sheet">
      <div class="head">
        <div><h1>위험성평가 결과서 (위험성평가표)</h1><div class="xs">문서번호 ${docNo} · 산업안전보건법 제36조 · 사업장 위험성평가에 관한 지침(빈도·강도 3단계) 기준</div></div>
        <table class="sign"><tr><th>담당자</th><th>검토자</th><th>승인</th></tr><tr><td>${esc(I.assessor)}</td><td>${esc(I.reviewer)}</td><td>${esc(I.approver)}</td></tr></table>
      </div>

      <h2>1. 평가 개요</h2>
      <table class="info">
        <tr><th>평가 구분</th><td>${esc(I.kind)}평가</td><th>평가일</th><td>${esc(I.date)}</td><th>작업 인원</th><td>${esc(I.workers) || '-'}명</td></tr>
        <tr><th>사업장(현장)명</th><td colspan="2">${esc(I.site) || '-'}</td><th>작업(공정)명</th><td colspan="2">${esc(I.work) || '-'}</td></tr>
        ${I.project || TR.reg ? `<tr><th>공사명</th><td colspan="2">${esc(I.project) || '-'}</td><th>등록자(관리직책)</th><td colspan="2">${esc(TR.regLine) || '-'}</td></tr>` : ''}
        ${I.company ? `<tr><th>회사명</th><td colspan="5">${esc(I.company)}</td></tr>` : ''}
        <tr><th>전압·계통</th><td colspan="2">${esc(I.voltage) || '-'}</td><th>작업 설명</th><td colspan="2">${esc(I.desc) || '-'}</td></tr>
      </table>
      ${TR.rows.length ? `<table style="margin-top:6px"><tr><th style="width:90px">역할</th><th>성명</th><th>직책·소속</th><th>연락처</th><th>이메일</th></tr>${TR.rows.map((r) => `<tr><td class="c">${esc(r.role)}</td><td>${esc(r.name)}</td><td>${esc(r.org) || '-'}</td><td>${esc(r.tel) || '-'}</td><td>${esc(r.mail) || '-'}</td></tr>`).join('')}</table><div class="xs">※ 근로자만 맡은 분의 연락처·이메일은 결과서에 넣지 않아요.</div>` : ''}

      <h2>2. 위험성 판단 기준 (위험성 = 빈도 × 강도)</h2>
      <table><tr>
        <td style="width:34%;padding:0"><table>
          <tr><th colspan="2">빈도(가능성)</th></tr>
          ${FREQ.slice().reverse().map((x) => `<tr><td class="c" style="width:52px"><b>${x.v}</b> ${x.n}</td><td>${x.d}</td></tr>`).join('')}
        </table></td>
        <td style="width:34%;padding:0"><table>
          <tr><th colspan="2">강도(중대성)</th></tr>
          ${SEV.slice().reverse().map((x) => `<tr><td class="c" style="width:52px"><b>${x.v}</b> ${x.n}</td><td>${x.d}</td></tr>`).join('')}
        </table></td>
        <td style="padding:0"><table class="mx"><tr><th>빈도＼강도</th><th>1 소</th><th>2 중</th><th>3 대</th></tr>${mx}</table></td>
      </tr></table>
      <div class="xs" style="margin-top:3px">${[1, 2, 3].map((l) => `${lvBadge(l)} ${l === 1 ? '1~2' : l === 2 ? '3~4' : '6~9'}점 ${LV[l].ok}(${LV[l].act})`).join(' &nbsp; ')} · 허용 가능 수준은 사업장 위험성평가 실시규정에 따라 조정할 수 있습니다.</div>

      <h2>3. 위험성평가표</h2>
      <table>
        <thead>
          <tr><th rowspan="2" style="width:24px">번호</th><th rowspan="2" style="width:11%">작업(공정)</th><th rowspan="2" style="width:19%">유해·위험요인</th><th rowspan="2" style="width:11%">현재의 안전보건조치</th>
              <th colspan="4">위험성 (개선 전)</th><th rowspan="2" style="width:17%">위험성 감소대책</th><th rowspan="2" style="width:14%">조치 내용·완료일</th><th colspan="3">개선 후 위험성</th></tr>
          <tr><th style="width:26px">빈도</th><th style="width:26px">강도</th><th style="width:34px">위험성</th><th style="width:40px">허용 여부</th><th style="width:26px">빈도</th><th style="width:26px">강도</th><th style="width:34px">위험성</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <h2>4. 현장 사진 및 위험단계 표시</h2>
      ${befPhotos.length ? `<div class="photos">${photoHtml}</div><div class="xs" style="margin-top:3px">사진의 번호는 위험성평가표의 번호이며, 색은 개선 전 위험단계(<span style="color:${LV[3].c}">■ 높음</span> <span style="color:${LV[2].c}">■ 보통</span> <span style="color:${LV[1].c}">■ 낮음</span>)입니다.</div>` : '<div class="xs">첨부한 현장 사진이 없습니다.</div>'}
      ${aftPhotos.length ? `<div style="margin-top:8px"><b>조치 후 사진</b></div><div class="photos" style="margin-top:4px">${aftHtml}</div>` : ''}

      <h2>5. 조치 결과 종합</h2>
      <div class="kpi"><div><span class="xs">평가 항목</span><b>${A.n}건</b></div><div><span class="xs">조치 완료</span><b>${A.done} / ${A.n}건</b></div><div><span class="xs">위험성 감소율</span><b>${A.reduce}%</b></div><div><span class="xs">개선 후 높음</span><b style="color:${LV[3].c}">${A.after[2]}건</b></div></div>
      <table><tr><th style="width:90px"></th><th>위험단계별 건수</th><th style="width:130px">위험성 합계</th></tr>
        <tr><th>개선 전</th><td>${dist(A.before)}</td><td class="c">${A.sumB}</td></tr>
        <tr><th>개선 후</th><td>${dist(A.after)}</td><td class="c">${A.sumA}</td></tr></table>
      ${A.highOpen.length ? `<div style="margin-top:6px"><b class="red">개선 후에도 '높음'인 항목</b>: ${A.highOpen.map((x) => `${x.idx + 1}번(${esc(x.i.cat)})`).join(', ')} — 작업 전 추가 조치가 필요합니다.</div>` : ''}
      ${A.remaining.length ? `<div style="margin-top:6px"><b>남은 감소대책</b> (${A.remaining.length}건): ${A.remaining.slice(0, 12).map((x) => `${x.no}번 ${esc(x.t)}`).join(' / ')}${A.remaining.length > 12 ? ' 외' : ''}</div>` : ''}
      ${A.suggest.length ? `<div style="margin-top:6px"><b>추가 검토가 필요한 위험요소</b>: ${A.suggest.map((r) => esc(r.short)).join(', ')} — 작업 내용에서 관련 키워드가 확인되었으나 평가표에 없습니다.</div>` : ''}

      <h2>6. 증빙 서류 확인</h2>
      <table>${A.evidence.map((e) => `<tr><td class="c" style="width:28px">${e.ok ? '☑' : '☐'}</td><td>${esc(e.label)}</td><td class="xs" style="width:34%">${esc(e.law)}</td></tr>`).join('')}</table>

      <h2>7. 평가 결과 공유 확인 (TBM · 게시·주지)</h2>
      <table><tr><th style="width:30px">번호</th><th>성명</th><th>서명</th><th style="width:30px">번호</th><th>성명</th><th>서명</th></tr>
        ${ackRows}</table>

      <div class="foot xs">
        ※ 위험성평가 실시 내용 및 결과의 기록은 유해·위험요인, 위험성 결정의 내용, 조치의 내용을 포함하여 3년간 보존합니다(산업안전보건법 제36조, 같은 법 시행규칙 제37조 이하 — 현행 조문은 국가법령정보센터에서 확인).<br>
        ※ 이 문서는 SAEMA-I로 작성한 참고 자료입니다. 위험성 결정과 최종 승인은 사업주·관리감독자·안전관리자 등 책임 있는 사람이 현장 상황에 맞게 검토해야 합니다.
      </div>
    </div>`;
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(I.site || '위험성평가')} 위험성평가 결과서</title><style>${REPORT_CSS}</style></head><body>${wm ? '<div class="wm" aria-hidden="true"><span>SAEMA-I Free 워터마크<small>워터마크 없는 출력은 Pro에서 제공돼요</small></span></div>' : ''}${body}${wm ? '<p class="xs c" style="margin-top:10px">SAEMA-I Free 플랜으로 만든 문서예요. 워터마크 없는 PDF·Word·Excel은 Pro 기능입니다.</p>' : ''}</body></html>`;
  }

  /* ───────── 7. 내보내기 ───────── */
  function download(content, filename, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  const fname = (doc, label, ext) => `${safeName(doc.info.site || doc.info.work)}_${label}_${stamp()}.${ext}`;
  const tableRows = (doc) => doc.items.map((it, i) => {
    const r = riskOf(it), a = afterOf(it);
    return [i + 1, it.task || doc.info.work, it.cat, it.hazard, it.existing, it.f, it.s, r, LV[lvOf(r)].n, LV[lvOf(r)].ok, it.measure, it.ppe, it.law, it.owner, it.due,
      it.actionNote, STATUS[it.status], it.doneDate, a.acted ? a.f : '', a.acted ? a.s : '', a.acted ? a.r : '', a.acted ? LV[a.lv].n : '미조치', i >= AUTO_MAX ? '추가 입력' : '기본'];
  });
  const COLS = ['번호', '작업(공정)', '분류', '유해·위험요인', '현재의 안전보건조치', '빈도', '강도', '위험성', '위험단계', '허용 여부', '위험성 감소대책', '보호구', '법령 근거', '담당자', '개선 예정일', '조치 내용', '진행 상태', '완료일', '개선 후 빈도', '개선 후 강도', '개선 후 위험성', '개선 후 단계', '평가표 구분'];

  function exportCsv(doc) {
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    download('\uFEFF' + [COLS, ...tableRows(doc)].map((r) => r.map(q).join(',')).join('\r\n'), fname(doc, '위험성평가표', 'csv'), 'text/csv;charset=utf-8;');
  }
  function exportXls(doc) {
    const cell = (v, st) => (typeof v === 'number' ? `<Cell${st ? ` ss:StyleID="${st}"` : ''}><Data ss:Type="Number">${v}</Data></Cell>` : `<Cell${st ? ` ss:StyleID="${st}"` : ''}><Data ss:Type="String">${esc(v)}</Data></Cell>`);
    const row = (a, st) => `<Row>${a.map((v) => cell(v, st)).join('')}</Row>`;
    const I = doc.info, A = analyze(doc);
    const info = [['항목', '내용'], ['평가 구분', I.kind + '평가'], ['평가일', I.date], ['공사명', I.project], ['회사명', I.company], ['등록자(관리직책)', teamReport(doc).regLine], ['사업장(현장)명', I.site], ['작업(공정)명', I.work], ['전압·계통', I.voltage], ['작업 인원', I.workers],
      ['담당자', I.assessor], ['검토자', I.reviewer], ['승인', I.approver], ['작업 설명', I.desc], ['평가 항목 수', A.n], ['조치 완료', A.done], ['위험성 감소율(%)', A.reduce],
      ['개선 전 높음', A.before[2]], ['개선 후 높음', A.after[2]]];
    const rem = [['번호', '남은 감소대책'], ...A.remaining.map((x) => [x.no, x.t])];
    const ppl = [['역할', '성명', '직책·소속', '연락처', '이메일', '평가 확인'], ...teamReport(doc).rows.map((r) => [r.role, r.name, r.org, r.tel, r.mail, r.ack])];
    const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="h"><Font ss:Bold="1"/><Interior ss:Color="#EEF1F4" ss:Pattern="Solid"/></Style><Style ss:ID="w"><Alignment ss:Vertical="Top" ss:WrapText="1"/></Style></Styles>
<Worksheet ss:Name="평가 개요"><Table>${info.map((r, i) => row(r, i ? '' : 'h')).join('')}</Table></Worksheet>
<Worksheet ss:Name="위험성평가표"><Table>${row(COLS, 'h')}${tableRows(doc).map((r, i) => (i === AUTO_MAX ? row([`▼ 추가 입력 (${AUTO_MAX + 1}번~)`], 'h') : '') + row(r, 'w')).join('')}</Table></Worksheet>
${ppl.length > 1 ? `<Worksheet ss:Name="참여자"><Table>${ppl.map((r, i) => row(r, i ? '' : 'h')).join('')}</Table></Worksheet>\n` : ''}<Worksheet ss:Name="남은 감소대책"><Table>${rem.map((r, i) => row(r, i ? '' : 'h')).join('')}</Table></Worksheet>
</Workbook>`;
    download(xml, fname(doc, '위험성평가', 'xls'), 'application/vnd.ms-excel;charset=utf-8;');
  }
  function exportJson(doc) { download(JSON.stringify(doc), fname(doc, '위험성평가_백업', 'json'), 'application/json;charset=utf-8;'); }

  /* ── Word(.docx): 외부 라이브러리 없이 직접 만듭니다 (압축 없는 zip + WordprocessingML) ── */
  const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u) => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = crcT[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zipStore(files) {
    const enc = new TextEncoder(), parts = [], cen = [];
    const u16 = (v) => [v & 255, (v >> 8) & 255], u32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
    const D = new Date(), dosDate = ((D.getFullYear() - 1980) << 9) | ((D.getMonth() + 1) << 5) | D.getDate();
    let off = 0;
    files.forEach((f) => {
      const nm = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
      const lh = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(dosDate), ...u32(crc), ...u32(sz), ...u32(sz), ...u16(nm.length), ...u16(0), ...nm]);
      parts.push(lh, f.data);
      cen.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(dosDate), ...u32(crc), ...u32(sz), ...u32(sz), ...u16(nm.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off), ...nm]));
      off += lh.length + sz;
    });
    const cs = cen.reduce((s, c) => s + c.length, 0);
    const end = new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(cs), ...u32(off), 0, 0]);
    return new Blob([...parts, ...cen, end], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }
  const bytesOf = (dataUrl) => { const bin = atob(dataUrl.split(',')[1] || ''), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const X = (s) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hx = (c) => String(c).replace('#', '');

  function buildDocx(doc, imgs) {
    const I = doc.info, A = analyze(doc), items = doc.items, media = [];
    const run = (t, o = {}) => String(t == null ? '' : t).split('\n').map((s, i) => `<w:r><w:rPr>${o.b ? '<w:b/>' : ''}${o.c ? `<w:color w:val="${hx(o.c)}"/>` : ''}<w:sz w:val="${o.sz || 17}"/><w:szCs w:val="${o.sz || 17}"/></w:rPr>${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${X(s)}</w:t></w:r>`).join('');
    const para = (inner, o = {}) => `<w:p><w:pPr>${o.keep ? '<w:keepNext/>' : ''}<w:spacing w:before="${o.bf || 0}" w:after="${o.af == null ? 40 : o.af}"/>${o.jc ? `<w:jc w:val="${o.jc}"/>` : ''}</w:pPr>${inner}</w:p>`;
    const P = (t, o = {}) => para(run(t, o), o);
    const H = (t) => `<w:p><w:pPr><w:keepNext/><w:pBdr><w:left w:val="single" w:sz="24" w:space="4" w:color="D58B5E"/></w:pBdr><w:spacing w:before="200" w:after="80"/></w:pPr>${run(t, { b: 1, sz: 24 })}</w:p>`;
    const tc = (inner, w, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ''}${o.vm ? `<w:vMerge${o.vm === 'r' ? ' w:val="restart"' : ''}/>` : ''}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${hx(o.fill)}"/>` : ''}<w:vAlign w:val="${o.va || 'top'}"/></w:tcPr>${inner || '<w:p/>'}</w:tc>`;
    const txt = (t, w, o = {}) => tc(P(t, { b: o.b, c: o.c, sz: o.sz, jc: o.jc, af: 0 }), w, o);
    const tr = (cells, o = {}) => `<w:tr><w:trPr><w:cantSplit/>${o.head ? '<w:tblHeader/>' : ''}</w:trPr>${cells}</w:tr>`;
    const tbl = (rows, widths, o = {}) => `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/>${o.jc ? `<w:jc w:val="${o.jc}"/>` : ''}<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((k) => `<w:${k} w:val="${o.none ? 'nil' : 'single'}" w:sz="4" w:space="0" w:color="98A3AD"/>`).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="35" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="35" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows}</w:tbl>`;
    const th = (t, w, o = {}) => txt(t, w, Object.assign({ b: 1, jc: 'center', fill: 'EEF1F4', va: 'center' }, o));
    const img = (id, w, h, maxW, maxH) => {
      const k = Math.min(maxW / w, maxH / h), cx = Math.round(w * k), cy = Math.round(h * k), n = media.length + 1, rid = 'rIdImg' + n;
      media.push({ name: 'image' + n + '.jpg', rid, data: bytesOf(imgs[id] || '') });
      return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="사진 ${n}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="image${n}.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"/></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
    };
    const TR = teamReport(doc);
    const W = 15704, docNo = 'RA-' + (I.date || today()).replace(/-/g, '') + '-' + doc.id.slice(0, 4).toUpperCase();
    const body = [];

    body.push(P('위험성평가 결과서 (위험성평가표)', { b: 1, sz: 40, af: 20 }));
    body.push(P(`문서번호 ${docNo} · 산업안전보건법 제36조 · 사업장 위험성평가에 관한 지침(빈도·강도 3단계) 기준`, { sz: 16, c: '5B6772', af: 80 }));
    body.push(tbl(tr(th('담당자', 1500) + th('검토자', 1500) + th('승인', 1500)) + tr(txt(I.assessor, 1500, { jc: 'center', va: 'bottom' }).replace('<w:p>', '<w:p>') + txt(I.reviewer, 1500, { jc: 'center', va: 'bottom' }) + txt(I.approver, 1500, { jc: 'center', va: 'bottom' })), [1500, 1500, 1500], { jc: 'right' }));

    body.push(H('1. 평가 개요'));
    const ow = [1600, 2800, 1400, 3300, 1500, 5104];
    body.push(tbl(
      tr(th('평가 구분', ow[0], { jc: 'left' }) + txt(I.kind + '평가', ow[1]) + th('평가일', ow[2], { jc: 'left' }) + txt(I.date, ow[3]) + th('작업 인원', ow[4], { jc: 'left' }) + txt((I.workers || '-') + '명', ow[5])) +
      tr(th('사업장(현장)명', ow[0], { jc: 'left' }) + txt(I.site || '-', ow[1] + ow[2] + ow[3], { span: 3 }) + th('작업(공정)명', ow[4], { jc: 'left' }) + txt(I.work || '-', ow[5])) +
      (I.company ? tr(th('회사명', ow[0], { jc: 'left' }) + txt(I.company, ow[1] + ow[2] + ow[3] + ow[4] + ow[5], { span: 5 })) : '') +
      (I.project || TR.reg ? tr(th('공사명', ow[0], { jc: 'left' }) + txt(I.project || '-', ow[1] + ow[2] + ow[3], { span: 3 }) + th('등록자(관리직책)', ow[4], { jc: 'left' }) + txt(TR.regLine || '-', ow[5])) : '') +
      tr(th('전압·계통', ow[0], { jc: 'left' }) + txt(I.voltage || '-', ow[1] + ow[2] + ow[3], { span: 3 }) + th('작업 설명', ow[4], { jc: 'left' }) + txt(I.desc || '-', ow[5])), ow));
    if (TR.rows.length) {
      const pw = [1800, 2400, 3200, 2600, 3500, 2204];
      body.push(P('참여자 및 역할', { b: 1, sz: 17, bf: 80, keep: 1 }));
      body.push(tbl(tr(th('역할', pw[0]) + th('성명', pw[1]) + th('직책·소속', pw[2]) + th('연락처', pw[3]) + th('이메일', pw[4]) + th('평가 확인', pw[5]), { head: 1 }) +
        TR.rows.map((r) => tr(txt(r.role, pw[0], { jc: 'center' }) + txt(r.name, pw[1]) + txt(r.org || '-', pw[2]) + txt(r.tel || '-', pw[3]) + txt(r.mail || '-', pw[4]) + txt(r.ack || '', pw[5], { sz: 15 }))).join(''), pw));
      body.push(P('※ 근로자만 맡은 분의 연락처·이메일은 결과서에 넣지 않아요.', { sz: 15, c: '5B6772' }));
    }

    body.push(H('2. 위험성 판단 기준 (위험성 = 빈도 × 강도)'));
    const cw = [900, 5200, 5200, 4404];
    body.push(tbl(
      tr(th('점수', cw[0]) + th('빈도(가능성)', cw[1]) + th('강도(중대성)', cw[2]) + th('위험성 구분', cw[3])) +
      [3, 2, 1].map((v, i) => tr(txt(String(v), cw[0], { jc: 'center', b: 1 }) + txt(`${FREQ[v - 1].n} · ${FREQ[v - 1].d}`, cw[1]) + txt(`${SEV[v - 1].n} · ${SEV[v - 1].d}`, cw[2]) +
        txt(`${LV[3 - i].n} (${['6~9', '3~4', '1~2'][i]}점) · ${LV[3 - i].ok}\n${LV[3 - i].act}`, cw[3], { fill: LV[3 - i].bg, c: LV[3 - i].c, b: 1 }))).join(''), cw));
    const mw = [1800, 1500, 1500, 1500];
    body.push(P('빈도×강도 위험성 매트릭스', { b: 1, sz: 17, bf: 80, keep: 1 }));
    body.push(tbl(tr(th('빈도＼강도', mw[0]) + th('1 소', mw[1]) + th('2 중', mw[2]) + th('3 대', mw[3])) +
      [3, 2, 1].map((f) => tr(th(`${f} ${FREQ[f - 1].n}`, mw[0]) + [1, 2, 3].map((s, i) => { const n = items.filter((x) => x.f === f && x.s === s).length; return txt(n ? `${f * s} · ${n}건` : String(f * s), mw[i + 1], { jc: 'center', b: 1, fill: LV[lvOf(f * s)].bg, c: LV[lvOf(f * s)].c }); }).join(''))).join(''), mw));
    body.push(P('허용 가능 수준은 사업장 위험성평가 실시규정에 따라 조정할 수 있습니다.', { sz: 15, c: '5B6772', bf: 40 }));

    body.push(H('3. 위험성평가표'));
    const rw = [450, 1150, 2900, 1800, 450, 450, 750, 800, 3000, 2354, 450, 450, 700];
    const hdr = tr(th('번호', rw[0], { vm: 'r' }) + th('작업(공정)', rw[1], { vm: 'r' }) + th('유해·위험요인', rw[2], { vm: 'r' }) + th('현재의 안전보건조치', rw[3], { vm: 'r' }) +
      th('위험성 (개선 전)', rw[4] + rw[5] + rw[6] + rw[7], { span: 4 }) + th('위험성 감소대책', rw[8], { vm: 'r' }) + th('조치 내용·완료일', rw[9], { vm: 'r' }) + th('개선 후 위험성', rw[10] + rw[11] + rw[12], { span: 3 }), { head: 1 }) +
      tr(th('', rw[0], { vm: 'c' }) + th('', rw[1], { vm: 'c' }) + th('', rw[2], { vm: 'c' }) + th('', rw[3], { vm: 'c' }) + th('빈도', rw[4]) + th('강도', rw[5]) + th('위험성', rw[6]) + th('허용 여부', rw[7]) + th('', rw[8], { vm: 'c' }) + th('', rw[9], { vm: 'c' }) + th('빈도', rw[10]) + th('강도', rw[11]) + th('위험성', rw[12]), { head: 1 });
    const rows = items.map((it, i) => {
      const r = riskOf(it), a = afterOf(it), L = LV[lvOf(r)], AL = LV[a.lv], left = it.controls.filter((c) => !c.done).map((c) => c.t);
      return (i === AUTO_MAX ? tr(txt(`▼ 추가 입력 (${AUTO_MAX + 1}번~)`, W, { span: 13, b: 1 })) : '') + tr(
        txt(String(i + 1), rw[0], { jc: 'center' }) + txt(it.task || I.work, rw[1]) +
        tc(P(it.cat, { b: 1, af: 0 }) + P(it.hazard, { af: 0 }), rw[2]) + txt(it.existing || '-', rw[3]) +
        txt(String(it.f), rw[4], { jc: 'center' }) + txt(String(it.s), rw[5], { jc: 'center' }) +
        tc(P(String(r), { b: 1, c: L.c, jc: 'center', af: 0 }) + P(L.n, { c: L.c, jc: 'center', sz: 15, af: 0 }), rw[6], { fill: L.bg }) + txt(L.ok, rw[7], { jc: 'center', sz: 15 }) +
        tc(P(it.measure, { af: 0 }) + P(`담당 ${it.owner || '-'} · 기한 ${it.due || '-'}`, { sz: 14, c: '5B6772', af: 0 }), rw[8]) +
        tc(P(it.actionNote || '-', { af: 0 }) + P(`${STATUS[it.status]}${it.doneDate ? ' · ' + it.doneDate : ''}${it.actBy ? ' · 기록 ' + it.actBy : ''}`, { sz: 14, c: '5B6772', af: 0 }) + (it.chkBy ? P(`✓ 확인 ${it.chkBy} ${it.chkAt}`, { sz: 14, c: '237A53', af: 0 }) : '') + (left.length && a.acted ? P('미이행: ' + left.join(', '), { sz: 14, c: 'C63A3A', af: 0 }) : ''), rw[9]) +
        txt(a.acted ? String(a.f) : '-', rw[10], { jc: 'center' }) + txt(a.acted ? String(a.s) : '-', rw[11], { jc: 'center' }) +
        (a.acted ? tc(P(String(a.r), { b: 1, c: AL.c, jc: 'center', af: 0 }) + P(AL.n, { c: AL.c, jc: 'center', sz: 15, af: 0 }), rw[12], { fill: AL.bg }) : txt('-', rw[12], { jc: 'center' })));
    }).join('') || tr(txt('등록된 유해·위험요인이 없습니다.', W, { span: 13, jc: 'center' }));
    body.push(tbl(hdr + rows, rw));

    body.push(H('4. 현장 사진 및 위험단계 표시'));
    const bef = doc.photos.filter((p) => p.kind !== 'after'), aft = doc.photos.filter((p) => p.kind === 'after');
    const photoCell = (p, cap, w) => tc(para(img(p.id, p.w, p.h, 4700000, 3000000), { af: 20 }) + P(cap, { sz: 15, c: '5B6772', af: 0 }), w);
    const cellsOf = (list, capOf) => {
      if (!list.length) return '';
      const half = 7852, rowsX = [];
      for (let i = 0; i < list.length; i += 2) {
        const a = list[i], b = list[i + 1];
        rowsX.push(tr(photoCell(a, capOf(a, i), half) + (b ? photoCell(b, capOf(b, i + 1), half) : tc('<w:p/>', half))));
      }
      return tbl(rowsX.join(''), [half, half], { none: 1 });
    };
    if (bef.length) {
      body.push(cellsOf(bef, (p, pi) => {
        const marks = items.map((it, i) => ({ it, no: i + 1 })).filter((x) => x.it.photoId === p.id && x.it.pin);
        return `사진 ${pi + 1}${marks.length ? ' · ' + marks.map((m) => `${m.no}번 ${LV[lvOf(riskOf(m.it))].n}`).join(', ') : ''}`;
      }));
      body.push(P('사진의 번호는 위험성평가표의 번호이며, 색은 개선 전 위험단계(높음 빨강 · 보통 주황 · 낮음 초록)입니다.', { sz: 15, c: '5B6772', bf: 40 }));
    } else body.push(P('첨부한 현장 사진이 없습니다.', { sz: 16, c: '5B6772' }));
    if (aft.length) {
      body.push(P('조치 후 사진', { b: 1, bf: 80, keep: 1 }));
      body.push(cellsOf(aft, (p) => { const no = items.findIndex((it) => it.id === p.itemId) + 1; return (no ? no + '번 항목 ' : '') + '조치 후'; }));
    }

    body.push(H('5. 조치 결과 종합'));
    const kw = [3926, 3926, 3926, 3926];
    body.push(tbl(tr(
      tc(P('평가 항목', { sz: 15, c: '5B6772', af: 0 }) + P(`${A.n}건`, { b: 1, sz: 30, af: 0 }), kw[0]) + tc(P('조치 완료', { sz: 15, c: '5B6772', af: 0 }) + P(`${A.done} / ${A.n}건`, { b: 1, sz: 30, af: 0 }), kw[1]) +
      tc(P('위험성 감소율', { sz: 15, c: '5B6772', af: 0 }) + P(`${A.reduce}%`, { b: 1, sz: 30, af: 0 }), kw[2]) + tc(P('개선 후 높음', { sz: 15, c: '5B6772', af: 0 }) + P(`${A.after[2]}건`, { b: 1, sz: 30, c: LV[3].c, af: 0 }), kw[3])), kw));
    const dist = (arr) => [3, 2, 1].map((l) => `${LV[l].n} ${arr[l - 1]}건`).join(' · ');
    const sw = [1800, 10000, 3904];
    body.push(P('', { af: 40 }));
    body.push(tbl(tr(th('', sw[0]) + th('위험단계별 건수', sw[1]) + th('위험성 합계', sw[2])) + tr(th('개선 전', sw[0]) + txt(dist(A.before), sw[1]) + txt(String(A.sumB), sw[2], { jc: 'center' })) + tr(th('개선 후', sw[0]) + txt(dist(A.after), sw[1]) + txt(String(A.sumA), sw[2], { jc: 'center' })), sw));
    if (A.highOpen.length) body.push(P(`개선 후에도 '높음'인 항목: ${A.highOpen.map((x) => `${x.idx + 1}번(${x.i.cat})`).join(', ')} — 작업 전 추가 조치가 필요합니다.`, { b: 1, c: 'C63A3A', bf: 80 }));
    if (A.remaining.length) body.push(P(`남은 감소대책 (${A.remaining.length}건): ${A.remaining.slice(0, 12).map((x) => `${x.no}번 ${x.t}`).join(' / ')}${A.remaining.length > 12 ? ' 외' : ''}`, { bf: 60 }));
    if (A.suggest.length) body.push(P(`추가 검토가 필요한 위험요소: ${A.suggest.map((r) => r.short).join(', ')} — 작업 내용에서 관련 키워드가 확인되었으나 평가표에 없습니다.`, { bf: 60 }));

    body.push(H('6. 증빙 서류 확인'));
    const ew = [700, 9000, 6004];
    body.push(tbl(A.evidence.map((e) => tr(txt(e.ok ? '☑' : '☐', ew[0], { jc: 'center' }) + txt(e.label, ew[1]) + txt(e.law, ew[2], { sz: 15, c: '5B6772' }))).join(''), ew));

    body.push(H('7. 평가 결과 공유 확인 (TBM · 게시·주지)'));
    const gw = [700, 3500, 3652, 700, 3500, 3652];
    body.push(tbl(tr(th('번호', gw[0]) + th('성명', gw[1]) + th('서명', gw[2]) + th('번호', gw[3]) + th('성명', gw[4]) + th('서명', gw[5])) +
      Array.from({ length: Math.max(4, Math.ceil(TR.wk.length / 2)) }, (_, i) => { const h = Math.max(4, Math.ceil(TR.wk.length / 2)), L = TR.wk[i], R = TR.wk[i + h]; return tr(txt(String(i + 1), gw[0], { jc: 'center', va: 'center' }) + txt(L ? L.name : '\n', gw[1]) + txt(L && L.ack ? '전자 확인 ' + L.ack : '', gw[2], { sz: 15 }) + txt(String(i + 1 + h), gw[3], { jc: 'center', va: 'center' }) + txt(R ? R.name : '', gw[4]) + txt(R && R.ack ? '전자 확인 ' + R.ack : '', gw[5], { sz: 15 })); }).join(''), gw));
    body.push(P('※ 위험성평가 실시 내용 및 결과의 기록은 유해·위험요인, 위험성 결정의 내용, 조치의 내용을 포함하여 3년간 보존합니다(산업안전보건법 제36조, 같은 법 시행규칙 제37조 이하 — 현행 조문은 국가법령정보센터에서 확인).', { sz: 15, c: '5B6772', bf: 160, af: 20 }));
    body.push(P('※ 이 문서는 SAEMA-I로 작성한 참고 자료입니다. 위험성 결정과 최종 승인은 사업주·관리감독자·안전관리자 등 책임 있는 사람이 현장 상황에 맞게 검토해야 합니다.', { sz: 15, c: '5B6772' }));

    const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${ns}><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="567" w:right="567" w:bottom="567" w:left="567" w:header="283" w:footer="283" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Malgun Gothic" w:hAnsi="Malgun Gothic" w:eastAsia="Malgun Gothic" w:cs="Malgun Gothic"/><w:sz w:val="17"/><w:szCs w:val="17"/><w:lang w:val="ko-KR" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="40" w:line="252" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
    const enc = new TextEncoder();
    const files = [
      { name: '[Content_Types].xml', data: enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>') },
      { name: '_rels/.rels', data: enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>') },
      { name: 'word/document.xml', data: enc.encode(documentXml) },
      { name: 'word/styles.xml', data: enc.encode(stylesXml) },
      { name: 'word/_rels/document.xml.rels', data: enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdSt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' + media.map((m) => `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.name}"/>`).join('') + '</Relationships>') },
      ...media.map((m) => ({ name: 'word/media/' + m.name, data: m.data })),
    ];
    return zipStore(files);
  }
  async function exportWord(doc) { download(buildDocx(doc, await imageMap(doc)), fname(doc, '위험성평가결과서', 'docx'), ''); }
  // PDF: 숨은 iframe에 문서를 넣고 인쇄 대화상자를 엽니다 (팝업 차단 영향 없음)
  async function printPdf(doc, clean) {
    const html = reportHtml(doc, await imageMap(doc), !clean);
    const fr = document.createElement('iframe');
    fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(fr);
    const d = fr.contentWindow.document; d.open(); d.write(html); d.close();
    setTimeout(() => {
      try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (_) { toastMsg('인쇄를 시작하지 못했습니다. 브라우저의 인쇄 기능을 이용해 주세요.'); }
      setTimeout(() => fr.remove(), 60000);
    }, 300);
  }

  /* ───────── 8. 화면 ───────── */
  const SRC = { rule: '규칙', photo: '사진', manual: '직접', ai: 'AI', predict: '예상' };
  const STEPS = [
    { n: 1, t: '작업 개요', d: '평가할 작업과 평가자 정보를 적어요. 작업 설명에서 위험요인을 자동으로 찾아 줍니다.' },
    { n: 2, t: '추가발굴 조치', sub: '사진 위험표시', d: '현장 사진을 올리고 위험한 곳을 눌러 표시하면 위험단계(낮음·보통·높음)가 색으로 나타나요. 여기서 나온 자료로 평가표를 자동 구성할 수 있어요.' },
    { n: 3, t: '위험성평가표', d: '표시한 곳과 작업 내용에서 나온 위험요인을 빈도×강도로 평가해요. 공통 양식의 \'개선 전\' 위험성이에요.' },
    { n: 4, t: '조치·개선', d: '실제로 한 조치를 기록하면 개선 후 위험성이 자동으로 계산돼요. 조치 후 사진도 남길 수 있어요.' },
    { n: 5, t: '평가자료', d: '입력한 내용이 위험성평가 결과서(공통 양식)로 정리돼요. PDF·Word·Excel로 내려받으세요.' },
  ];
  let doc = newDoc(), step = 1, curPhoto = '', addMode = false, pending = null, sel = '', savedTxt = '', saveT = 0, aiBusy = false, aiMsg = '', view = 'lib', libView = 'month', ddOpen = '', actorId = '', whoOpen = false, regDraft = null, tmDraft = null, pinFail = { n: 0, until: 0 }, libReady = false, libQ = '', monthOpen = {}, listCache = [], prevT = 0, drag = null;

  const itemById = (id) => doc.items.find((i) => i.id === id);
  const numberItems = () => doc.items.forEach((it, i) => { it.no = i + 1; });
  const beforePhotos = () => doc.photos.filter((p) => p.kind !== 'after');
  const chip = (it) => { const r = riskOf(it), L = LV[lvOf(r)]; return `<span class="rk-chip" style="color:${L.c};background:${L.bg}">${it.f}×${it.s}=${r} · ${L.n}</span>`; };
  const afterChip = (it) => {
    const a = afterOf(it), L = LV[a.lv];
    return a.acted ? `<span class="rk-chip" style="color:${L.c};background:${L.bg}">${a.f}×${a.s}=${a.r} · ${L.n}</span>` : '<span class="rk-chip rk-mute">미조치</span>';
  };
  const opts = (arr, v, k) => arr.map((x) => `<option value="${x.v}"${x.v === v ? ' selected' : ''}>${x.v} · ${x.n}</option>`).join('');
  const field = (label, inner, cls) => `<label class="rk-fd ${cls || ''}"><span>${label}</span>${inner}</label>`;
  const inp = (k, v, ph, type) => `<input class="rk-in" ${type ? `type="${type}"` : 'type="text"'} data-k="info.${k}" value="${esc(v)}" placeholder="${esc(ph || '')}">`;
  const iin = (it, f, ph, type) => `<input class="rk-in" ${type ? `type="${type}"` : 'type="text"'} data-id="${it.id}" data-f="${f}" value="${esc(it[f])}" placeholder="${esc(ph || '')}">`;
  const ita = (it, f, ph, rows) => `<textarea class="rk-in" rows="${rows || 3}" data-id="${it.id}" data-f="${f}" placeholder="${esc(ph || '')}">${esc(it[f])}</textarea>`;

  /* 저장 */
  function setSave(t) { savedTxt = t; const e = $('rkSave'); if (e) e.textContent = t; }
  function touch() {
    doc.updatedAt = Date.now(); setSave('저장 중…');
    clearTimeout(saveT);
    saveT = setTimeout(async () => {
      try {
        const real = await Store.put(doc); setSave(real ? '자동 저장됨 · 이 브라우저' : '이 브라우저에서는 자동 저장이 꺼져 있어요');
        refreshList();
      } catch (e) { setSave('저장하지 못했습니다 (저장 공간 부족일 수 있어요)'); }
    }, 700);
  }
  async function refreshList() {
    try { listCache = await Store.list(); } catch (_) { listCache = []; }
    libReady = true;
    const b = $('rkLibBtn'); if (b) b.textContent = `월별 목록 ${listCache.length}`;
    if (view === 'lib') renderLib(); else banner();
  }

  /* 뼈대 */
  function mount() {
    const sec = $('risk');
    if (!sec || sec.dataset.ready) return;
    sec.dataset.ready = '1';
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    sec.innerHTML = `
      <p class="calc-code">RISK ASSESSMENT</p><h2>위험성 평가</h2>
      <p class="lead">사진에 위험을 표시하고 조치한 내용을 기록하면, 고용노동부 지침의 빈도×강도 방식(위험성평가표)으로 평가자료를 만들어 드려요. 입력과 사진은 이 브라우저에만 저장됩니다.</p>
      <div class="rk" id="rkApp">
        <div class="rk-bar"><span class="rk-save" id="rkSave" aria-live="polite"></span>
          <span class="rk-acts"><button class="rk-btn" data-act="new" type="button">＋ 새 평가</button><button class="rk-btn pri" data-act="lib" type="button" id="rkLibBtn" aria-pressed="true">월별 목록</button><label class="rk-btn">파일에서 불러오기<input type="file" accept=".json,application/json" multiple hidden id="rkImport"></label><button class="rk-btn danger" data-act="finish" type="button" id="rkFinishBtn" title="저장된 위험성 평가와 입력 자료를 모두 지워요">공사 종료</button></span></div>
        <div id="rkLib"></div>
        <div id="rkEdit" hidden>
        <div class="rk-banner" id="rkBanner"></div>
        <div class="rk-who" id="rkWho"></div>
        <ol class="rk-flow" id="rkFlow" aria-label="진행 단계"></ol>
        <p class="rk-cap" id="rkCap"></p>
        <p class="rk-role" id="rkRole"></p>
        <div class="rk-kpis" id="rkKpi"></div>
        <div id="rkStep"></div>
        <div class="rk-nav" id="rkNav"></div>
        </div>
        <p class="rk-note">AI·규칙 기반 참고 자료입니다. 위험성 결정과 최종 승인은 사업주·관리감독자·안전관리자 등 책임 있는 사람이 현장 상황에 맞게 검토해야 해요.</p>
        <p class="rk-note rk-keep">저장된 평가는 <b>입력일시(최초 저장일) 기준 3년까지만</b> 보관하고, 기간이 지나면 자동으로 삭제돼요. 공사가 끝나면 <b>공사 종료</b> 버튼으로 이 브라우저의 위험성 평가 자료를 한 번에 지울 수 있어요.</p>
      </div>`;
    const app = $('rkApp');
    app.addEventListener('click', onClick);
    app.addEventListener('input', onInput);
    app.addEventListener('change', onChange);
    app.addEventListener('pointerdown', onDown);
    app.addEventListener('pointermove', onMove);
    app.addEventListener('pointerup', onUp);
    app.addEventListener('pointercancel', onUp);
    app.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ddOpen) { const k = ddOpen; ddOpen = ''; ddSync(); const tb = app.querySelector(`[data-dd-toggle="${k}"]`); if (tb) tb.focus(); } });
    document.addEventListener('click', (e) => { if (ddOpen && !e.target.closest('.rk-dd')) { ddOpen = ''; ddSync(); } });
    render(); applyView();
    // 저장된 평가가 있으면 월별 목록을 먼저 보여 주고, 하나도 없으면 바로 새 평가 작성 화면으로 가요
    Store.open().then(() => refreshList()).then(() => {
      if (view === 'lib' && !listCache.length && !hasContent(doc)) { view = 'edit'; applyView(); }
    }).catch(() => { libReady = true; if (view === 'lib' && !hasContent(doc)) { view = 'edit'; applyView(); } });
  }

  function render() { numberItems(); chrome(); renderStep(); }
  function applyView() {
    const lib = view === 'lib';
    const e = $('rkEdit'); if (e) e.hidden = lib;
    const l = $('rkLib'); if (l) l.hidden = !lib;
    const b = $('rkLibBtn'); if (b) b.setAttribute('aria-pressed', String(lib));
    if (lib) renderLib(); else { const el = $('rkLib'); if (el) el.innerHTML = ''; banner(); whoBar(); roleLine(); }
  }
  function banner() {
    const b = $('rkBanner'); if (!b || view !== 'edit') return;
    const k = monthOf({ date: doc.info.date, updatedAt: doc.updatedAt }), saved = listCache.some((m) => m.id === doc.id);
    const html = `<button class="rk-btn" data-act="lib" type="button">← 월별 목록</button><span class="rk-bn"><b>${monthLabel(k)} 위험성 평가</b>${doc.info.site ? ' · ' + esc(doc.info.site) : ''}<small>${saved ? '저장된 평가를 수정하는 중이에요' : hasContent(doc) ? '새 평가 · 입력하면 자동으로 저장돼요' : '새 평가 · 아직 입력 전이에요'} · 평가일을 바꾸면 해당 월 목록으로 옮겨져요</small></span><span class="rk-row"><button class="rk-btn" data-act="dup" type="button">복제해서 새로 만들기</button><button class="rk-btn pri" data-act="savenow" type="button">지금 저장</button></span>`;
    if (b.dataset.h !== html) { b.dataset.h = html; b.innerHTML = html; }
  }

  // 위쪽 단계 표시·요약·이동 버튼은 한 번만 만들고 내용만 바꿉니다 (입력 중 버튼을 눌러도 클릭이 사라지지 않도록)
  function chrome() {
    numberItems();
    const A = analyze(doc), I = doc.info;
    const stat = [
      I.site && I.work ? '입력 완료' : '작성 전',
      STEPS[1].sub,
      `${A.n}건 · 높음 ${A.before[2]}`,
      A.n ? `${A.done}/${A.n} 완료` : '-',
      A.n ? `감소율 ${A.reduce}%` : '-',
    ];
    const done = [!!(I.site && I.work), A.photos > 0, A.n > 0, A.n > 0 && A.done === A.n, false];
    const flow = $('rkFlow');
    if (!flow.children.length) flow.innerHTML = STEPS.map((s) => `<li><button type="button" class="rk-node" data-go="${s.n}"><b></b><span><i>${s.t}</i><small></small></span></button></li>`).join('');
    STEPS.forEach((s, i) => {
      const btn = flow.children[i].firstElementChild;
      btn.classList.toggle('on', step === s.n); btn.classList.toggle('ok', !!done[i]);
      if (step === s.n) btn.setAttribute('aria-current', 'step'); else btn.removeAttribute('aria-current');
      btn.querySelector('b').textContent = done[i] ? '✓' : s.n;
      btn.querySelector('small').textContent = stat[i];
      btn.title = i === 1 ? `사진 ${A.photos}장 · 위험 표시 ${A.pins}곳` : '';
    });
    $('rkCap').textContent = STEPS[step - 1].d;
    const kp = [['평가 항목', A.n + '건', '#25313d'], ['개선 전 높음', A.before[2] + '건', LV[3].c], ['조치 완료', `${A.done} / ${A.n}`, LV[1].c],
      ['개선 후 높음', A.after[2] + '건', A.after[2] ? LV[3].c : LV[1].c], ['위험성 감소율', A.reduce + '%', '#b56638']];
    const kb = $('rkKpi');
    if (kb.children.length !== kp.length) kb.innerHTML = kp.map(() => '<div class="rk-k"><span></span><b></b></div>').join('');
    kp.forEach((k, i) => { const c = kb.children[i]; c.firstElementChild.textContent = k[0]; const v = c.lastElementChild; v.textContent = k[1]; v.style.color = k[2]; });
    const nav = $('rkNav');
    if (nav.dataset.step !== String(step)) {
      nav.dataset.step = String(step);
      nav.innerHTML = `${step > 1 ? `<button class="rk-btn" data-go="${step - 1}" type="button">← ${STEPS[step - 2].t}</button>` : '<span></span>'}${step < 5 ? `<button class="rk-btn pri" data-go="${step + 1}" type="button">다음: ${STEPS[step].t} →</button>` : ''}`;
    }
    if (savedTxt) $('rkSave').textContent = savedTxt;
    banner(); whoBar(); roleLine();
  }

  function renderStep() {
    const el = $('rkStep');
    el.innerHTML = [s1, s2, s3, s4, s5][step - 1]();
    applyPerm();
    if (step === 5) schedulePreview(0);
  }


  /* ───────── 역할·참여자 (공사 등록 · 근로자 / 시공 담당자 / 관리감독자 / 안전관리자) ─────────
     참여자를 등록하면 역할별로 입력 권한이 나뉩니다. 추가발굴 조치·평가표는 관리감독자·안전관리자, 조치 내용·조치 후 사진은 시공 담당자,
     평가 확인(주지)은 근로자가 해요. 이 확인은 이 브라우저 안에서만 이뤄지는 업무 구분이에요 (서버 계정 권한이 아니에요). */
  const ROLES = {
    safety: { n: '안전관리자', d: '현장 안전을 총괄해요. 추가발굴 조치와 평가표를 올리고 조치를 확인해요.' },
    supervisor: { n: '관리감독자', d: '작업을 직접 지휘·감독해요. 추가발굴 조치와 평가표를 올리고 조치를 확인해요.' },
    builder: { n: '시공 담당자', d: '실제로 시공·조치하는 담당자예요. 조치 내용과 조치 후 사진을 올려요.' },
    worker: { n: '근로자', d: '작업하는 분이에요. 평가 결과를 보고 확인(주지)해요.' },
  };
  const ROLE_KEYS = ['safety', 'supervisor', 'builder', 'worker'], MGR = ['safety', 'supervisor'], TEAM_CAP = 60;
  const MATRIX = [
    ['공사·참여자 등록 · 작업 개요', 'safety supervisor'],
    ['추가발굴 조치 (사진 올리기 · 위험 표시)', 'safety supervisor'],
    ['위험성평가표 작성·수정 (빈도·강도·감소대책)', 'safety supervisor'],
    ['조치 내용 · 조치 후 사진', 'builder'],
    ['조치 확인(검토) · 담당자 지정', 'safety supervisor'],
    ['평가 결과 확인(주지)', 'worker'],
    ['보기 · 결과서 내려받기', 'safety supervisor builder worker'],
  ];
  const STEP_ROLE = { 1: ['mgr', '관리감독자 · 안전관리자'], 2: ['mgr', '관리감독자 · 안전관리자'], 3: ['mgr', '관리감독자 · 안전관리자'], 4: ['act', '시공 담당자'], 5: ['ack', '근로자'] };
  const DENY = { mgr: '이 작업은 관리감독자 또는 안전관리자만 할 수 있어요', act: '조치 내용과 조치 후 사진은 시공 담당자만 올릴 수 있어요', chk: '조치 확인은 관리감독자 또는 안전관리자만 할 수 있어요', ack: '평가 결과 확인은 근로자로 등록된 분만 할 수 있어요' };
  const okPhone = (v) => String(v || '').replace(/[^\d+\-() ]/g, '').trim().slice(0, 30);
  const okMail = (v) => { v = String(v || '').trim().slice(0, 80); return /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(v) ? v : ''; };
  const hexOf = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  async function pinHash(pin, salt) {
    if (!(window.crypto && crypto.subtle)) throw new Error('NO_CRYPTO');
    return hexOf(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`saema-risk:${salt}:${pin}`)));
  }
  const newSalt = () => hexOf(crypto.getRandomValues(new Uint8Array(8)));
  const rolesOf = (m) => ROLE_KEYS.filter((k) => m.roles.includes(k));
  const isMgr = (m) => !!m && m.roles.some((r) => MGR.includes(r));
  const teamOn = () => doc.team.length > 0;
  const actorM = () => doc.team.find((m) => m.id === actorId) || null;
  const roleChip = (k) => `<span class="rk-rc r-${k}">${ROLES[k].n}</span>`;

  // 지금 이 화면에서 할 수 있는 일: mgr(추가발굴 조치·평가표·작업 개요) · act(조치 내용·사진) · chk(조치 확인) · ack(평가 확인)
  function can(kind) {
    if (!teamOn()) return true;                 // 참여자를 등록하지 않은 평가는 예전처럼 누구나 쓸 수 있어요
    const m = actorM(); if (!m) return false;
    if (kind === 'mgr' || kind === 'chk') return isMgr(m);
    if (kind === 'act') return m.roles.includes('builder');
    if (kind === 'ack') return m.roles.includes('worker');
    return false;
  }
  function allow(kind) {
    if (can(kind)) return true;
    toastMsg(!actorM() ? '위쪽에서 작업자를 먼저 선택해 주세요 (지금은 보기 전용이에요)' : DENY[kind] + ` (지금 작업자: ${actorM().name} · ${rolesOf(actorM()).map((k) => ROLES[k].n).join('·')})`);
    return false;
  }
  const ACT_F = new Set(['actionNote', 'status', 'doneDate']);
  const fieldKind = (f) => (ACT_F.has(f) ? 'act' : 'mgr');
  const stamp2 = (it) => { const m = actorM(); if (m) it.actBy = m.name; };   // 조치 내용을 쓴 사람

  const ACT_KEY = 'saema-risk-actor-v1';
  function saveActor() { try { sessionStorage.setItem(ACT_KEY, JSON.stringify({ d: doc.id, m: actorId })); } catch (_) { /* 무시 */ } }
  // 평가를 열 때 작업자를 정해요: 이 탭에서 확인한 작업자 → 로그인한 계정 이메일과 같은 참여자
  function pickActor() {
    actorId = '';
    if (!doc.team.length) return;
    try { const j = JSON.parse(sessionStorage.getItem(ACT_KEY) || 'null'); if (j && j.d === doc.id && doc.team.some((m) => m.id === j.m)) { actorId = j.m; return; } } catch (_) { /* 무시 */ }
    try {
      const u = window.SAEMA_AUTH && window.SAEMA_AUTH.user(), e = u && lower(u.email);
      const m = e && doc.team.find((x) => x.email && lower(x.email) === e);
      if (m) { actorId = m.id; saveActor(); }
    } catch (_) { /* 무시 */ }
  }

  /* 작업자 표시줄: 지금 누구로 작업 중인지, 바꾸기 */
  function whoBar() {
    const b = $('rkWho'); if (!b || view !== 'edit') return;
    let html;
    if (!teamOn()) {
      html = `<span class="rk-wl"><span class="rk-wav off">?</span><span><b>역할 미설정</b><small>공사와 참여자를 등록하면 근로자·시공 담당자·관리감독자·안전관리자 역할별로 운영돼요. 지금은 누구나 입력할 수 있어요.</small></span></span><button class="rk-btn" type="button" data-act="goreg">공사 등록하기</button>`;
    } else {
      const m = actorM();
      const opts = `${m ? '' : '<option value="">작업자를 선택하세요</option>'}${doc.team.map((x) => `<option value="${x.id}"${x.id === actorId ? ' selected' : ''}>${esc(x.name)} · ${esc(rolesOf(x).map((k) => ROLES[k].n).join('·'))}${x.pin ? ' 🔒' : ''}</option>`).join('')}`;
      const sel = doc.team.find((x) => x.id === (m ? m.id : '')) || null;
      html = `<span class="rk-wl"><span class="rk-wav">${m ? esc(m.name.slice(0, 1)) : '?'}</span><span>${m ? `<b>${esc(m.name)}</b> ${rolesOf(m).map(roleChip).join('')}<small>${esc(m.title || '')}${m.title ? ' · ' : ''}${isMgr(m) ? '추가발굴 조치·평가표·확인' : ''}${m.roles.includes('builder') ? (isMgr(m) ? ' · ' : '') + '조치 내용·사진' : ''}${m.roles.includes('worker') ? (isMgr(m) || m.roles.includes('builder') ? ' · ' : '') + '평가 확인' : ''}을 할 수 있어요</small>` : '<b>작업자 미선택</b><small>보기 전용이에요. 아래에서 작업자를 고르면 입력할 수 있어요.</small>'}</span></span>
        <button class="rk-btn" type="button" data-act="whoopen" aria-expanded="${whoOpen || !m}">${m ? '작업자 바꾸기' : '작업자 선택'}</button>
        ${whoOpen || !m ? `<div class="rk-wp"><label class="rk-fd"><span>작업자</span><select class="rk-in" id="rkWhoSel">${opts}</select></label>
          <label class="rk-fd" id="rkWhoPinW" ${sel && sel.pin ? '' : 'hidden'}><span>PIN (본인 확인)</span><input class="rk-in" id="rkWhoPin" type="password" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="숫자 4~8자리"></label>
          <button class="rk-btn pri" type="button" data-act="whogo">이 작업자로 전환</button><p class="rk-hint" id="rkWhoMsg" aria-live="polite">PIN을 설정한 참여자(🔒)만 본인 확인을 해요. 이 확인은 이 브라우저 안의 업무 구분이에요.</p></div>` : ''}`;
    }
    if (b.dataset.h !== html) { b.dataset.h = html; b.innerHTML = html; b.classList.toggle('off', !teamOn()); }
  }
  function roleLine() {
    const e = $('rkRole'); if (!e) return;
    const r = STEP_ROLE[step], lock = teamOn() && step !== 5 && !can(r[0]);
    e.innerHTML = `<b>이 단계 담당</b> ${esc(r[1])}${step === 4 ? ' <span>· 조치 확인은 관리감독자·안전관리자</span>' : step === 5 ? ' <span>· 결과서 내려받기는 누구나</span>' : ''}${lock ? ' <em class="rk-lk">🔒 지금은 보기 전용이에요</em>' : ''}`;
    e.classList.toggle('lock', lock);
  }
  // 권한이 없는 입력칸·버튼은 잠가요 (화면에서 막는 것과 함께, 각 동작에서도 한 번 더 확인해요)
  function applyPerm() {
    const root = $('rkStep'); if (!root || !teamOn()) return;
    const lock = (el, kind) => {
      if (can(kind)) return;
      el.classList.add('rk-lock');
      if (el.tagName !== 'SUMMARY') { el.disabled = true; el.setAttribute('aria-disabled', 'true'); }
      const lb = el.closest('label.rk-btn'); if (lb) lb.classList.add('rk-lock');
    };
    const q = (sel, kind) => root.querySelectorAll(sel).forEach((el) => lock(el, kind));
    q('[data-k],[data-tm],[data-tmrole],[data-dd-toggle="data-tmrole"],[data-tmedit],[data-tmdel],[data-act="tmsave"],[data-act="tmcancel"],[data-act="tmclearpin"],[data-act="derive"],[data-act="sample"],[data-act="ai"],[data-act="compose"],[data-act="addmode"],[data-act="delphoto"],[data-addrule],[data-addscen],[data-delit],[data-pre],#rkFile,[data-ev],.rk-add summary', 'mgr');
    root.querySelectorAll('[data-id][data-f]').forEach((el) => lock(el, fieldKind(el.dataset.f)));
    q('[data-id][data-c],[data-afterfile],[data-delafter],[data-act="autotick"]', 'act');
    q('[data-chk]', 'chk');
    q('[data-act="ack"]', 'ack');
  }

  /* 공사 등록 (처음 한 번): 공사명과 등록자(관리직책·연락처·이메일)를 적고 첫 참여자로 올려요 */
  function regInit() {
    if (regDraft) return regDraft;
    let u = null; try { u = window.SAEMA_AUTH && window.SAEMA_AUTH.user(); } catch (_) { /* 무시 */ }
    regDraft = { project: doc.info.project || '', site: doc.info.site || '', name: u ? u.name : '', title: '', phone: '', email: u ? u.email : '', company: doc.info.company || '', roles: ['supervisor'], pin: '' };
    return regDraft;
  }
  const rin = (k, ph, type, extra) => `<input class="rk-in" ${type ? `type="${type}"` : 'type="text"'} data-rg="${k}" value="${esc(regInit()[k])}" placeholder="${esc(ph || '')}" ${extra || ''}>`;
  /* 역할 선택: 누르면 아래로 펼쳐지는 다중 선택 바 */
  const ddVal = (roles) => (roles.length ? ROLE_KEYS.filter((k) => roles.includes(k)).map((k) => `<span class="rk-rc r-${k}">${ROLES[k].n}</span>`).join('') : '<span class="rk-dd-ph">역할을 선택하세요</span>');
  function roleBoxes(attr, roles, id) {
    const key = id || attr, open = ddOpen === key;
    return `<div class="rk-dd${open ? ' open' : ''}" data-dd="${key}">
      <button type="button" class="rk-dd-btn" data-dd-toggle="${key}" aria-haspopup="true" aria-expanded="${open}" aria-controls="rkDdm-${key}"><span class="rk-dd-val">${ddVal(roles)}</span><span class="rk-dd-car" aria-hidden="true">▾</span></button>
      <div class="rk-dd-menu" id="rkDdm-${key}" role="group" aria-label="역할 선택 (여러 개 선택할 수 있어요)"${open ? '' : ' hidden'}>
        ${ROLE_KEYS.map((k) => `<label class="rk-opt r-${k}"><input type="checkbox" ${attr}="${k}"${roles.includes(k) ? ' checked' : ''}><span class="rk-ck" aria-hidden="true"></span><span class="rk-ot"><b>${ROLES[k].n}</b><small>${esc(ROLES[k].d)}</small></span></label>`).join('')}
        <div class="rk-dd-foot"><small>여러 개 선택할 수 있어요 (겸임)</small><button type="button" class="rk-btn" data-dd-close="${key}">선택 완료</button></div>
      </div></div>`;
  }
  function regCard() {
    const d = regInit();
    return `<section class="rk-card rk-reg" id="rkReg"><div class="rk-row" style="justify-content:space-between"><div><b class="rk-sub" style="margin:0">공사 등록 <small>위험성 평가를 시작하기 전에</small></b>
        <p class="rk-hint" style="margin:3px 0 0">공사명과 등록하는 분의 직책·연락처를 적으면 참여자를 역할별(근로자·시공 담당자·관리감독자·안전관리자)로 등록해 운영할 수 있어요. 연락처와 이메일은 이 브라우저에만 저장돼요.</p></div></div>
      <div class="rk-g3" style="margin-top:10px">
        ${field('공사명 *', rin('project', '예: ○○ 물류센터 신축공사'), 'rk-s2')}
        ${field('현장명 (선택)', rin('site', '예: ○○ 물류센터'))}
        ${field('회사명 (선택)', rin('company', '예: ○○건설', null, 'list="rkCompanies"'))}
        ${field('등록자 이름 *', rin('name', '이름', null, 'autocomplete="name"'))}
        ${field('관리직책 *', rin('title', '예: 현장소장 · 안전팀장', null, 'list="rkTitles"'))}
        ${field('연락처 *', rin('phone', '010-0000-0000', 'tel', 'autocomplete="tel"'))}
        ${field('이메일', rin('email', 'name@company.com', 'email', 'autocomplete="email"'))}
        ${field('본인 확인 PIN (선택)', rin('pin', '숫자 4~8자리', 'password', 'inputmode="numeric" maxlength="8" autocomplete="new-password"'))}
      </div>
      <datalist id="rkCompanies">${knownCompanies().map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      <datalist id="rkTitles"><option value="현장소장"><option value="공사팀장"><option value="안전관리자"><option value="안전팀장"><option value="관리감독자"><option value="공사부장"></datalist>
      <b class="rk-sub2" style="display:block;margin:12px 0 4px">등록자의 역할 <small>(관리감독자 또는 안전관리자는 꼭 선택해요 · 겸임할 수 있어요)</small></b>
      ${roleBoxes('data-rgrole', d.roles)}
      <div class="rk-row" style="margin-top:12px"><button class="rk-btn pri" type="button" data-act="regsubmit">공사 등록하고 시작하기</button><span class="rk-hint" id="rkRegMsg" aria-live="polite" style="margin:0"></span></div>
      <p class="rk-hint">등록하지 않고 쓰면 역할 구분 없이 누구나 입력할 수 있어요 (이전 방식). 등록 후에는 참여자를 더 추가하고 역할별로 나눠 쓸 수 있어요.</p></section>`;
  }
  async function regSubmit() {
    const d = regInit(), msg = (t) => { const e = $('rkRegMsg'); if (e) e.textContent = t; };
    const project = d.project.trim(), name = d.name.trim(), title = d.title.trim(), phone = okPhone(d.phone), email = String(d.email || '').trim();
    if (!project) { msg('공사명을 적어 주세요'); return; }
    if (!name) { msg('등록자 이름을 적어 주세요'); return; }
    if (!title) { msg('관리직책을 적어 주세요 (예: 현장소장, 안전팀장)'); return; }
    if (phone.replace(/\D/g, '').length < 7) { msg('연락처를 적어 주세요 (숫자 7자리 이상)'); return; }
    if (email && !okMail(email)) { msg('이메일 형식을 확인해 주세요'); return; }
    if (!d.roles.some((r) => MGR.includes(r))) { msg('등록자는 관리감독자 또는 안전관리자 역할이 꼭 필요해요'); return; }
    let pin = null;
    if (d.pin) {
      if (!/^\d{4,8}$/.test(d.pin)) { msg('PIN은 숫자 4~8자리로 적어 주세요'); return; }
      try { const s = newSalt(); pin = { s, h: await pinHash(d.pin, s) }; } catch (_) { msg('이 브라우저에서는 PIN을 쓸 수 없어요 (보안 연결 https가 필요해요). PIN 없이 등록해 주세요.'); return; }
    }
    const m = { id: uid(), name: name.slice(0, 40), roles: ROLE_KEYS.filter((k) => d.roles.includes(k)), title: title.slice(0, 40), phone, email: okMail(email), company: d.company.trim().slice(0, 60), pin, reg: true };
    doc.info.project = project.slice(0, 200); doc.info.company = d.company.trim().slice(0, 200) || doc.info.company; if (d.site && d.site.trim()) doc.info.site = d.site.trim().slice(0, 200); doc.team = [m]; actorId = m.id; saveActor(); regDraft = null; ddOpen = '';
    touch(); render(); toastMsg(`‘${doc.info.project}’ 공사를 등록했어요. 이제 참여자를 추가해 역할별로 운영할 수 있어요.`);
  }

  /* 참여자 명단 */
  const tmNew = () => ({ id: '', name: '', roles: [], title: '', phone: '', email: '', company: '', pin: '', clearPin: false });
  function memberRow(m) {
    const see = can('mgr') || m.id === actorId;
    const contact = see ? ([m.phone ? esc(m.phone) : '', m.email ? esc(m.email) : ''].filter(Boolean).join(' · ') || '연락처 없음') : '연락처는 관리자만 볼 수 있어요';
    return `<li class="rk-mem${m.id === actorId ? ' me' : ''}"><span class="rk-wav">${esc(m.name.slice(0, 1))}</span><div class="rk-mi"><div class="rk-mn"><b>${esc(m.name)}</b>${rolesOf(m).map(roleChip).join('')}${m.reg ? '<span class="rk-rc reg">등록자</span>' : ''}${m.pin ? '<span class="rk-rc pin" title="PIN으로 본인 확인">🔒 PIN</span>' : ''}${m.id === actorId ? '<span class="rk-rc me">지금 작업자</span>' : ''}</div>
      <small>${esc([m.title, m.company].filter(Boolean).join(' · ') || '직책 미입력')} · ${contact}</small></div>
      <span class="rk-mact"><button type="button" class="rk-lnk" data-tmedit="${m.id}">수정</button><button type="button" class="rk-lnk red" data-tmdel="${m.id}">삭제</button></span></li>`;
  }
  function teamCard() {
    const d = tmDraft || (tmDraft = tmNew()), edit = !!d.id;
    const tin = (k, ph, type, extra) => `<input class="rk-in" ${type ? `type="${type}"` : 'type="text"'} data-tm="${k}" value="${esc(d[k])}" placeholder="${esc(ph || '')}" ${extra || ''}>`;
    const cnt = ROLE_KEYS.map((k) => `<span class="rk-rc r-${k}">${ROLES[k].n} ${doc.team.filter((m) => m.roles.includes(k)).length}</span>`).join('');
    const mem = doc.team.find((m) => m.id === d.id);
    return `<section class="rk-card rk-team" id="rkTeam"><div class="rk-row" style="justify-content:space-between;align-items:baseline"><b class="rk-sub" style="margin:0">참여자 명단 · 역할 <small>${doc.team.length}명</small></b><span class="rk-rcs">${cnt}</span></div>
      <ul class="rk-mems">${doc.team.map(memberRow).join('')}</ul>
      <div class="rk-tf"><b class="rk-sub2" style="display:block;margin:0 0 6px">${edit ? `‘${esc(mem ? mem.name : '')}’ 수정` : '참여자 추가'}</b>
        <div class="rk-g3">${field('이름 *', tin('name', '이름'))}${field('직책', tin('title', '예: 전기반장 · 용접공'))}${field('소속(회사)', tin('company', '예: ○○전기'))}
          ${field('연락처', tin('phone', '010-0000-0000', 'tel'))}${field('이메일', tin('email', 'name@company.com', 'email'))}
          ${field(edit ? (mem && mem.pin ? 'PIN 바꾸기 (비우면 그대로)' : 'PIN (선택)') : 'PIN (선택)', tin('pin', '숫자 4~8자리', 'password', 'inputmode="numeric" maxlength="8" autocomplete="new-password"'))}</div>
        <b class="rk-sub2" style="display:block;margin:10px 0 4px">역할 <small>(여러 개 선택할 수 있어요)</small></b>${roleBoxes('data-tmrole', d.roles)}
        <div class="rk-row" style="margin-top:10px"><button class="rk-btn pri" type="button" data-act="tmsave">${edit ? '수정 저장' : '＋ 참여자 추가'}</button>${edit ? `<button class="rk-btn" type="button" data-act="tmcancel">취소</button>${mem && mem.pin ? '<button class="rk-btn" type="button" data-act="tmclearpin">PIN 해제</button>' : ''}` : ''}<span class="rk-hint" id="rkTmMsg" aria-live="polite" style="margin:0"></span></div></div></section>`;
  }
  function projCard() {
    const reg = doc.team.find((m) => m.reg) || doc.team.find(isMgr) || doc.team[0];
    const see = can('mgr') || reg.id === actorId;
    return `<section class="rk-card rk-reg done"><div class="rk-g2"><div><b class="rk-sub">공사 정보</b>${field('공사명', inp('project', doc.info.project, '예: ○○ 물류센터 신축공사'))}${field('회사명', inp('company', doc.info.company, '예: ○○건설'))}</div>
      <div><b class="rk-sub">등록자 <small>평가를 등록·관리하는 분</small></b><p class="rk-regp"><b>${esc(reg.name)}</b> ${rolesOf(reg).map(roleChip).join('')}<br><span>${esc([reg.title, reg.company].filter(Boolean).join(' · ') || '-')}</span><br><span>${see ? esc([reg.phone, reg.email].filter(Boolean).join(' · ') || '연락처 없음') : '연락처는 관리자만 볼 수 있어요'}</span></p></div></div></section>`;
  }
  function matrixCard() {
    const m = actorM(), mine = m ? m.roles : [];
    return `<section class="rk-card"><details class="rk-crit" ${teamOn() ? '' : 'open'}><summary>역할별로 할 수 있는 일 보기</summary>
      <div class="rk-pmw"><table class="rk-pm"><thead><tr><th>할 일</th>${ROLE_KEYS.map((k) => `<th class="${mine.includes(k) ? 'me' : ''}">${ROLES[k].n}</th>`).join('')}</tr></thead>
      <tbody>${MATRIX.map((r) => `<tr><td>${esc(r[0])}</td>${ROLE_KEYS.map((k) => `<td class="${mine.includes(k) ? 'me' : ''}">${r[1].split(' ').includes(k) ? '<b class="y">✓</b>' : '<span class="n">–</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="rk-hint">한 사람이 여러 역할을 겸임할 수 있어요(예: 관리감독자 + 시공 담당자). 이 구분은 이 브라우저 안의 업무 구분이며, 서버 계정 권한이 아니에요.</p></details></section>`;
  }
  async function tmSave() {
    if (!allow('mgr')) return;
    const d = tmDraft || tmNew(), msg = (t) => { const e = $('rkTmMsg'); if (e) e.textContent = t; };
    const name = d.name.trim(), email = String(d.email || '').trim(), edit = d.id ? doc.team.find((m) => m.id === d.id) : null;
    if (!name) { msg('이름을 적어 주세요'); return; }
    if (!d.roles.length) { msg('역할을 하나 이상 골라 주세요'); return; }
    if (email && !okMail(email)) { msg('이메일 형식을 확인해 주세요'); return; }
    if (!edit && doc.team.length >= TEAM_CAP) { msg(`참여자는 ${TEAM_CAP}명까지 등록할 수 있어요`); return; }
    const roles = ROLE_KEYS.filter((k) => d.roles.includes(k));
    const others = doc.team.filter((m) => !edit || m.id !== edit.id);
    if (!others.some(isMgr) && !roles.some((r) => MGR.includes(r))) { msg('관리감독자 또는 안전관리자 한 명은 꼭 있어야 해요'); return; }
    let pin = edit ? edit.pin : null;
    if (d.pin) {
      if (!/^\d{4,8}$/.test(d.pin)) { msg('PIN은 숫자 4~8자리로 적어 주세요'); return; }
      try { const s = newSalt(); pin = { s, h: await pinHash(d.pin, s) }; } catch (_) { msg('이 브라우저에서는 PIN을 쓸 수 없어요 (https 필요). PIN 없이 저장해 주세요.'); return; }
    }
    const rec = { id: edit ? edit.id : uid(), name: name.slice(0, 40), roles, title: d.title.trim().slice(0, 40), phone: okPhone(d.phone), email: okMail(email), company: d.company.trim().slice(0, 60), pin, reg: !!(edit && edit.reg) };
    if (edit) doc.team[doc.team.indexOf(edit)] = rec; else doc.team.push(rec);
    tmDraft = null; ddOpen = ''; touch(); render();
    toastMsg(edit ? `‘${rec.name}’ 정보를 수정했어요` : `‘${rec.name}’ 님을 ${roles.map((k) => ROLES[k].n).join('·')}(으)로 등록했어요`);
  }
  function tmDel(id) {
    if (!allow('mgr')) return;
    const m = doc.team.find((x) => x.id === id); if (!m) return;
    if (!doc.team.some((x) => x.id !== id && isMgr(x))) { toastMsg('관리감독자 또는 안전관리자 한 명은 꼭 있어야 해요'); return; }
    if (!tapTwice('tm' + id, `한 번 더 누르면 ‘${m.name}’ 님이 명단에서 삭제됩니다`)) return;
    doc.team = doc.team.filter((x) => x.id !== id); delete doc.acks[id];
    if (actorId === id) { actorId = ''; saveActor(); }
    if (tmDraft && tmDraft.id === id) tmDraft = null;
    touch(); render();
  }
  async function whoGo() {
    const sel = $('rkWhoSel'), msg = (t) => { const e = $('rkWhoMsg'); if (e) e.textContent = t; };
    const m = sel && doc.team.find((x) => x.id === sel.value); if (!m) { msg('작업자를 골라 주세요'); return; }
    if (m.pin) {
      if (Date.now() < pinFail.until) { msg(`PIN을 여러 번 틀렸어요. ${Math.ceil((pinFail.until - Date.now()) / 1000)}초 뒤에 다시 해 주세요`); return; }
      const v = ($('rkWhoPin') || {}).value || '';
      let ok = false; try { ok = /^\d{4,8}$/.test(v) && (await pinHash(v, m.pin.s)) === m.pin.h; } catch (_) { /* 무시 */ }
      if (!ok) { pinFail.n += 1; if (pinFail.n >= 5) { pinFail = { n: 0, until: Date.now() + 30000 }; msg('PIN을 5번 틀렸어요. 30초 뒤에 다시 해 주세요'); } else msg('PIN이 맞지 않아요'); return; }
      pinFail = { n: 0, until: 0 };
    }
    actorId = m.id; saveActor(); whoOpen = false; render();
    toastMsg(`${m.name} 님(${rolesOf(m).map((k) => ROLES[k].n).join('·')})으로 작업해요`);
  }
  function ackNow() {
    if (!allow('ack')) return;
    doc.acks[actorId] = nowT(); touch(); render(); toastMsg('평가 결과를 확인했어요. 확인 일시가 결과서에 남아요.');
  }
  function chkToggle(id) {
    if (!allow('chk')) return;
    const it = itemById(id); if (!it) return;
    if (it.chkBy) { it.chkBy = ''; it.chkAt = ''; }
    else {
      if (!(it.status === 'done' || String(it.actionNote || '').trim())) { toastMsg('조치 내용이 입력되어야 확인할 수 있어요'); return; }
      const m = actorM(); it.chkBy = m ? m.name : (doc.info.reviewer || '확인'); it.chkAt = today();
    }
    touch(); rerender();
  }
  function chkHtml(it) {
    if (it.chkBy) return `<span class="rk-chkd">✓ 확인 ${esc(it.chkBy)} · ${esc(it.chkAt)}</span><button type="button" class="rk-lnk" data-chk="${it.id}">확인 취소</button>`;
    return `<button type="button" class="rk-btn" data-chk="${it.id}">조치 확인(검토)</button><span class="rk-hint" style="margin:0">관리감독자·안전관리자가 조치 내용을 보고 확인해요</span>`;
  }
  const workers = () => doc.team.filter((m) => m.roles.includes('worker'));
  function ackCard() {
    if (!teamOn()) return `<section class="rk-card"><b class="rk-sub">근로자 확인(주지)</b><p class="rk-hint">1단계에서 공사와 참여자를 등록하면, 근로자가 평가 결과를 확인한 기록(일시)을 남기고 결과서에 함께 넣을 수 있어요.</p></section>`;
    const ws = workers(), me = actorM();
    const rows = ws.length ? ws.map((m) => `<li><span class="rk-wav">${esc(m.name.slice(0, 1))}</span><b>${esc(m.name)}</b><small>${esc(m.title || '근로자')}</small><span class="rk-ackst${doc.acks[m.id] ? ' ok' : ''}">${doc.acks[m.id] ? '✓ ' + esc(fmtTime(doc.acks[m.id])) : '확인 전'}</span></li>`).join('') : '<li class="rk-hint">근로자로 등록된 분이 없어요. 1단계에서 근로자를 추가해 주세요.</li>';
    const mine = me && me.roles.includes('worker');
    return `<section class="rk-card"><div class="rk-row" style="justify-content:space-between"><b class="rk-sub" style="margin:0">근로자 확인(주지) <small>${ws.filter((m) => doc.acks[m.id]).length} / ${ws.length}명</small></b>
      ${mine ? (doc.acks[me.id] ? `<span class="rk-chkd">✓ ${esc(me.name)} 님 확인함</span>` : `<button class="rk-btn pri" type="button" data-act="ack">평가 내용을 확인했어요 (${esc(me.name)})</button>`) : '<span class="rk-hint" style="margin:0">근로자로 전환하면 직접 확인할 수 있어요</span>'}</div>
      <ul class="rk-acks">${rows}</ul><p class="rk-hint">확인 일시는 결과서 ‘평가 결과 공유 확인’에 함께 들어가요. 종이 서명은 인쇄한 뒤에도 받을 수 있어요.</p></section>`;
  }

  /* 1단계 */
  function s1() {
    const I = doc.info;
    return `${teamOn() ? projCard() + teamCard() : regCard()}<section class="rk-card">
      <div class="rk-g2">
        ${field('평가 구분', `<select class="rk-in" data-k="info.kind">${['최초', '정기', '수시'].map((k) => `<option${I.kind === k ? ' selected' : ''}>${k}</option>`).join('')}</select>`)}
        ${field('평가일', inp('date', I.date, '', 'date'))}
        ${field('사업장(현장)명', inp('site', I.site, '예: ○○ 물류센터'))}
        ${field('작업(공정)명', inp('work', I.work, '예: 분전반 차단기 교체'))}
        ${field('전압·계통', inp('voltage', I.voltage, '예: 22.9kV 수전 / 380V 3상'))}
        ${field('작업 인원(명)', inp('workers', I.workers, '4', 'number'))}
        ${field('담당자(평가자)', inp('assessor', I.assessor, '이름'))}
        ${field('검토자(관리감독자·안전관리자)', inp('reviewer', I.reviewer, '이름'))}
        ${field('승인(현장소장·대표)', inp('approver', I.approver, '이름'))}
      </div>
      ${field('작업 설명', `<textarea class="rk-in" rows="5" data-k="info.desc" placeholder="작업 방법, 장소(지하·고소·습윤), 활선 여부, 화기 작업, 사용 자재 등을 자유롭게 적어 주세요.">${esc(I.desc)}</textarea>`, 'rk-wide')}
      <p class="rk-hint">활선·고소·지하·용접 같은 키워드를 보고 해당하는 위험요인을 찾아요. 자세히 쓸수록 정확합니다.</p>
      <div class="rk-row"><button class="rk-btn pri" data-act="derive" type="button">작업 설명에서 위험요인 찾기</button><button class="rk-btn" data-act="sample" type="button">예시 채우기</button></div>
    </section>${matrixCard()}`;
  }

  /* 2단계 */
  function legendHtml(photo) {
    const marks = doc.items.filter((i) => i.photoId === photo.id && i.pin);
    return [3, 2, 1].map((l) => `<span><i style="background:${LV[l].c}"></i>${LV[l].n} ${marks.filter((m) => lvOf(riskOf(m)) === l).length}</span>`).join('') + '<small>표시를 끌어 위치를 옮길 수 있어요</small>';
  }
  function s2() { return s2Body() + composeCta(); }
  function composeCta() {
    const A = analyze(doc), n = doc.items.length;
    const st = n >= AUTO_MAX ? `평가표는 이미 ${n}개예요. 더 넣으려면 3단계에서 ‘추가 입력’을 쓰세요.` : n < AUTO_MIN ? `지금 평가표는 ${n}개예요. 5개 이상을 권장해요.` : `지금 평가표는 ${n}개예요. 부족한 위험요인을 예상해 20개까지 채울 수 있어요.`;
    return `<section class="rk-card rk-cta" id="rkCta"><div><b>예상 위험성 분석 → 평가표 자동 구성</b>
      <p class="rk-hint">사진 ${A.photos}장 · 위험 표시 ${A.pins}곳과 1단계 작업 설명을 바탕으로, 결과서 위험성평가표에 들어갈 위험요인을 5~20개로 정리해 드려요. ${st}</p></div>
      <button class="rk-btn pri" data-act="compose" type="button"${n >= AUTO_MAX ? ' disabled' : ''}>평가표 자동 구성</button></section>`;
  }
  function s2Body() {
    const ph = beforePhotos();
    if (!curPhoto || !ph.find((p) => p.id === curPhoto)) curPhoto = (ph[0] || {}).id || '';
    const photo = ph.find((p) => p.id === curPhoto);
    const up = `<label class="rk-btn pri">＋ 사진 올리기<input type="file" accept="image/*" multiple hidden id="rkFile"></label>`;
    if (!photo) return `<section class="rk-card rk-empty"><div class="rk-ico">▣</div><h3>현장 사진을 올려 위험한 곳을 표시해 보세요</h3>
      <p class="rk-hint">사진은 이 브라우저에서 줄여서 저장되고 서버로 전송되지 않아요. 사진 없이도 다음 단계로 진행할 수 있어요.</p><div class="rk-row" style="justify-content:center">${up}<button class="rk-btn" data-go="3" type="button">사진 없이 진행</button></div><p class="rk-hint" id="rkUpMsg"></p></section>`;
    const marks = doc.items.filter((i) => i.photoId === photo.id && i.pin);
    const pins = marks.map((it) => `<button type="button" class="rk-pin lv${lvOf(riskOf(it))}${sel === it.id ? ' on' : ''}" data-pin="${it.id}" style="left:${it.pin.x}%;top:${it.pin.y}%" aria-label="${it.no}번 위험 표시">${it.no}</button>`).join('');
    const pend = pending && pending.photoId === photo.id ? `<span class="rk-pin pend" style="left:${pending.x}%;top:${pending.y}%">＋</span>` : '';
    const chooser = pending ? `<div class="rk-choose"><b>어떤 위험인가요?</b><div class="rk-presets">${RULES.map((r) => `<button type="button" class="rk-pre" data-pre="${r.id}">${esc(r.short)}</button>`).join('')}<button type="button" class="rk-pre" data-pre="">기타(직접 입력)</button><button type="button" class="rk-pre x" data-act="cancelpin">취소</button></div></div>` : '';
    return `<section class="rk-card"><div class="rk-ph-top">
        <div class="rk-thumbs">${ph.map((p, i) => `<button type="button" class="rk-th${p.id === photo.id ? ' on' : ''}" data-th="${p.id}" aria-label="사진 ${i + 1}"><img src="${p.data}" alt=""><em>${doc.items.filter((x) => x.photoId === p.id && x.pin).length}</em></button>`).join('')}${ph.length < 8 ? up : ''}</div>
        <div class="rk-row"><button type="button" class="rk-btn${addMode ? ' pri' : ''}" data-act="addmode">${addMode ? '사진을 눌러 위치 지정 중…' : '＋ 위험 표시 추가'}</button><button type="button" class="rk-btn" data-act="delphoto">이 사진 삭제</button></div></div>
      <div class="rk-g2 rk-ph-wrap">
        <div><div class="rk-ph${addMode ? ' add' : ''}" id="rkPh" data-photo="${photo.id}" style="max-width:min(100%,calc(72vh*${(photo.w / photo.h).toFixed(3)}))"><img src="${photo.data}" alt="현장 사진" draggable="false">${pins}${pend}</div>
          ${chooser}
          <div class="rk-legend" id="rkLegend">${legendHtml(photo)}</div></div>
        <div class="rk-marks"><h3>이 사진에 표시한 위험 <small>${marks.length}곳</small></h3>
          ${marks.length ? marks.map((it) => `<div class="rk-mark${sel === it.id ? ' on' : ''}" data-mk="${it.id}"><b class="rk-n lv${lvOf(riskOf(it))}" data-npin="${it.id}">${it.no}</b>
            <div class="rk-mk-b"><textarea class="rk-in" rows="2" data-id="${it.id}" data-f="hazard" placeholder="위험요인을 적어 주세요">${esc(it.hazard)}</textarea>
            <div class="rk-mk-s"><select class="rk-in sm" data-id="${it.id}" data-f="f" aria-label="빈도">${FREQ.map((x) => `<option value="${x.v}"${x.v === it.f ? ' selected' : ''}>빈도 ${x.v} ${x.n}</option>`).join('')}</select>
            <select class="rk-in sm" data-id="${it.id}" data-f="s" aria-label="강도">${SEV.map((x) => `<option value="${x.v}"${x.v === it.s ? ' selected' : ''}>강도 ${x.v} ${x.n}</option>`).join('')}</select>
            <span data-chip="${it.id}">${chip(it)}</span><button type="button" class="rk-x" data-delit="${it.id}" aria-label="삭제">✕</button></div></div></div>`).join('') : '<p class="rk-hint">‘＋ 위험 표시 추가’를 누르고 사진에서 위험한 곳을 눌러 보세요.</p>'}
        </div></div><p class="rk-hint" id="rkUpMsg"></p></section>`;
  }

  /* 3단계 */
  /* 위험성 분포: 빈도(세로)×강도(가로) 3×3 히트맵. 칸마다 건수와 평가표 항목 번호를 보여 줘요 (after=true면 조치 후 기준) */
  const FL3 = { 3: '높음', 2: '보통', 1: '낮음' }, SL3 = { 1: '소', 2: '중', 3: '대' };
  function distHtml(after, click, compact) {
    const rows = doc.items.map((it, i) => { const a = after ? afterOf(it) : it; return { no: i + 1, f: a.f, s: a.s }; });
    const total = rows.length, cnt = [0, 0, 0, 0];
    rows.forEach((r) => { cnt[lvOf(r.f * r.s)] += 1; });
    const cell = (f, s) => {
      const list = rows.filter((r) => r.f === f && r.s === s), n = list.length, lv = lvOf(f * s), L = LV[lv];
      const chips = list.slice(0, 6).map((r) => `<i>${r.no}</i>`).join('') + (n > 6 ? `<i class="more">+${n - 6}</i>` : '');
      const inner = `<span class="rk-hm-sc">${f}×${s}=${f * s}</span><b>${n || '·'}</b>${n ? `<span class="rk-hm-no">${chips}</span>` : ''}`;
      const lab = `빈도 ${f} ${FL3[f]}, 강도 ${s} ${SL3[s]}, 위험성 ${f * s} ${L.n}: ${n}건${n ? ' (' + list.map((r) => r.no + '번').join(', ') + ')' : ''}`;
      const cls = `rk-hm-c lv${lv}${n ? ' has' : ''}`;
      return click && n ? `<button type="button" class="${cls}" data-mcell="${f}-${s}" aria-label="${esc(lab)} · 누르면 해당 항목으로 이동">${inner}</button>` : `<div class="${cls}" role="img" aria-label="${esc(lab)}">${inner}</div>`;
    };
    const grid = `<div class="rk-hm"><div class="rk-hm-g">${[3, 2, 1].map((f) => `<div class="rk-hm-y"><b>${f}</b><small>${FL3[f]}</small></div>${[1, 2, 3].map((s) => cell(f, s)).join('')}`).join('')}
        <div></div>${[1, 2, 3].map((s) => `<div class="rk-hm-x"><b>${s}</b><small>${SL3[s]}</small></div>`).join('')}</div>
      <div class="rk-hm-ax"><span>↑ 빈도(가능성)</span><span>강도(중대성) →</span></div></div>`;
    const lvs = [3, 2, 1].map((l) => `<div class="rk-lvr lv${l}"><b>${cnt[l]}</b><div><strong>${LV[l].n}</strong><small>${LV[l].ok} · ${l === 1 ? '1~2' : l === 2 ? '3~4' : '6~9'}점</small><span class="rk-lvb"><i style="width:${total ? Math.round((cnt[l] / total) * 100) : 0}%"></i></span></div></div>`).join('');
    const msg = !total ? '항목을 추가하면 분포가 나타나요.' : cnt[3] ? `<b class="red">높음 ${cnt[3]}건</b> — ${after ? '조치 후에도 남아 있어요. 작업 전 추가 조치가 필요해요.' : '작업 전에 개선이 필요해요.'}` : `<b class="ok">높음 항목이 없어요</b>${cnt[2] ? ` · 보통 ${cnt[2]}건은 관리하며 진행하세요.` : '.'}`;
    return `<div class="rk-dist${compact ? ' compact' : ''}">${grid}<div class="rk-lvs">${lvs}<p class="rk-lvm">${msg}</p></div></div>`;
  }
  const distCard = () => `<section class="rk-card rk-distc" id="rkDist"><div class="rk-row" style="justify-content:space-between;align-items:baseline"><b class="rk-sub" style="margin:0">위험성 분포 <small>개선 전 · 빈도×강도</small></b><span class="rk-hint" style="margin:0">칸의 큰 숫자는 건수, 작은 번호는 평가표 항목이에요${doc.items.length ? ' · 칸을 누르면 그 항목으로 이동해요' : ''}</span></div>${distHtml(false, true)}</section>`;
  function predPanel() {
    const n = doc.items.length, cands = predictRisks(doc), over = n >= AUTO_MAX;
    const pct = Math.min(100, Math.round((n / AUTO_MAX) * 100));
    const note = n < AUTO_MIN ? `<p class="rk-warn2" role="status">평가표가 ${n}개예요. 결과서 위험성평가표는 5개 이상을 권장해요. ‘자동 구성’으로 채울 수 있어요.</p>`
      : over ? `<p class="rk-hint"><b>20개를 채웠어요.</b> 더 필요하면 아래 ‘추가 입력’으로 직접 쓰거나 후보를 골라 넣으세요. 21번부터는 결과서에 ‘추가 입력’ 구간으로 이어서 나와요.</p>` : '';
    const chips = cands.slice(0, 10).map((x) => `<button type="button" class="rk-pre" data-addscen="${esc(x.c.id)}" title="${esc(x.why)} · ${x.c.f}×${x.c.s}=${x.c.f * x.c.s}">＋ ${esc(x.c.short)}<em>${esc(x.why)}</em></button>`).join('');
    return `<section class="rk-card rk-pred" id="rkPred"><div class="rk-row" style="justify-content:space-between"><div><b class="rk-sub" style="margin:0">예상 위험성 분석</b>
        <p class="rk-hint" style="margin:3px 0 0">작업 설명과 ‘추가발굴 조치’의 사진·위험 표시에서 있을 법한 위험요인을 골라 평가표를 채워요. 규칙 기반 참고 자료예요.</p></div>
        <div class="rk-cnt" aria-label="평가표 항목 수"><b>${n}</b> / ${AUTO_MAX}개<span class="rk-bar2"><i style="width:${pct}%"></i></span></div></div>
      <div class="rk-row" style="margin-top:8px">${over ? '<button class="rk-btn pri" data-addrule="" type="button">＋ 추가 입력 (직접 쓰기)</button>' : `<button class="rk-btn pri" data-act="compose" type="button">예상 위험성으로 평가표 채우기 (5~20개)</button>`}</div>
      ${note}
      ${chips ? `<p class="rk-sub2" style="margin:10px 0 4px">후보에서 골라 넣기 <small>${cands.length}개</small></p><div class="rk-presets">${chips}</div>` : '<p class="rk-hint">추가로 제안할 후보가 없어요.</p>'}</section>`;
  }
  function s3() {
    const A = analyze(doc);
    const add = `<details class="rk-add"><summary class="rk-btn">＋ 위험요인 추가</summary><div class="rk-presets">${RULES.map((r) => `<button type="button" class="rk-pre" data-addrule="${r.id}">${esc(r.short)}</button>`).join('')}<button type="button" class="rk-pre" data-addrule="">직접 입력</button></div></details>`;
    return `${predPanel()}<section class="rk-card"><div class="rk-top3"><div>
        <div class="rk-row">${add}<button class="rk-btn" data-act="derive" type="button">작업 설명에서 찾기</button><button class="rk-btn" data-act="ai" type="button" ${aiBusy ? 'disabled' : ''}>AI로 더 찾기${proTag()}</button></div>
        <p class="rk-hint" id="rkAiMsg" aria-live="polite">${esc(aiMsg || ('AI로 더 찾기는 작업 설명 글만 서버(AI 업체)로 보내요. 사진은 보내지 않습니다. ' + (planLeft() == null ? '' : (planLeft() > 0 ? `Pro 체험 ${planLeft()}회 남음.` : 'Pro 체험을 모두 사용했어요.'))))}</p>${aiBox()}
        <details class="rk-crit"><summary>빈도·강도 판단 기준 보기</summary><div class="rk-g2"><div><b>빈도(가능성)</b>${FREQ.slice().reverse().map((x) => `<p><em>${x.v} ${x.n}</em> ${x.d}</p>`).join('')}</div><div><b>강도(중대성)</b>${SEV.slice().reverse().map((x) => `<p><em>${x.v} ${x.n}</em> ${x.d}</p>`).join('')}</div></div>
          <p class="rk-hint">위험성 = 빈도 × 강도 · ${[1, 2, 3].map((l) => `${LV[l].n} ${l === 1 ? '1~2' : l === 2 ? '3~4' : '6~9'}점(${LV[l].ok})`).join(' · ')}. 기준은 사업장 실시규정에 맞춰 조정하세요.</p></details></div>
        </div></section>
      ${distCard()}
      ${doc.items.length ? doc.items.map((it, i) => (i === AUTO_MAX ? moreSep() : '') + itemCard(it)).join('') : `<section class="rk-card rk-empty"><div class="rk-ico">☰</div><h3>아직 평가할 위험요인이 없어요</h3><p class="rk-hint">‘예상 위험성으로 평가표 채우기’를 누르면 작업 설명과 사진 표시에서 5~20개를 자동으로 구성해요. 직접 추가해도 돼요.</p></section>`}
      ${doc.items.length >= AUTO_MAX ? `<section class="rk-card rk-more"><button class="rk-btn pri" data-addrule="" type="button">＋ 추가 입력</button><span class="rk-hint">현재 ${doc.items.length}개 · 최대 ${ITEM_CAP}개까지 넣을 수 있어요.</span></section>` : ''}`;
  }
  const moreSep = () => `<div class="rk-sep" id="rkMore" role="separator"><b>▼ 추가 입력 (${AUTO_MAX + 1}번~)</b><span>20개를 넘는 항목이에요. 결과서에도 ‘추가 입력’ 구간으로 이어서 표시돼요.</span></div>`;
  function aiBox() {
    const a = doc.ai; if (!a || !(a.summary || (a.questions || []).length || (a.tbm || []).length)) return '';
    return `<div class="rk-aibox"><b>AI 참고 의견</b>${a.summary ? `<p>${esc(a.summary)}</p>` : ''}${(a.questions || []).length ? `<p class="rk-sub2">현장에서 확인할 것</p><ul>${a.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}${(a.tbm || []).length ? `<p class="rk-sub2">TBM에서 전달할 말</p><ul>${a.tbm.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}</div>`;
  }
  function itemCard(it) {
    const ph = it.photoId ? doc.photos.find((p) => p.id === it.photoId) : null;
    const thumb = ph && it.pin ? `<div class="rk-thumb"><img src="${ph.data}" alt=""><i class="rk-dot lv${lvOf(riskOf(it))}" style="left:${it.pin.x}%;top:${it.pin.y}%"></i></div>` : '';
    return `<article class="rk-it" id="it-${it.id}">
      <header><b class="rk-n lv${lvOf(riskOf(it))}" data-npin="${it.id}">${it.no}</b><span class="rk-src">${SRC[it.src] || '직접'}</span>
        <textarea class="rk-in rk-title" rows="2" data-id="${it.id}" data-f="hazard" placeholder="유해·위험요인">${esc(it.hazard)}</textarea><span data-chip="${it.id}">${chip(it)}</span><button type="button" class="rk-x" data-delit="${it.id}" aria-label="삭제">✕</button></header>
      <div class="rk-itb">${thumb}<div class="rk-g3">
        ${field('작업(공정)', iin(it, 'task', doc.info.work || '세부 작업'))}${field('분류', iin(it, 'cat', '예: 감전·아크'))}
        ${field('빈도', `<select class="rk-in" data-id="${it.id}" data-f="f">${FREQ.map((x) => `<option value="${x.v}"${x.v === it.f ? ' selected' : ''}>${x.v} · ${x.n}</option>`).join('')}</select>`)}
        ${field('강도', `<select class="rk-in" data-id="${it.id}" data-f="s">${SEV.map((x) => `<option value="${x.v}"${x.v === it.s ? ' selected' : ''}>${x.v} · ${x.n}</option>`).join('')}</select>`)}
        ${field('현재의 안전보건조치', ita(it, 'existing', '이미 하고 있는 조치(예: 작업 전 TBM, 보호구 지급)', 2), 'rk-s2')}
        ${field('위험성 감소대책', ita(it, 'measure', '추가로 할 조치', 2), 'rk-s2')}</div></div></article>`;
  }

  /* 4단계 */
  function s4() {
    const A = analyze(doc);
    const sug = A.suggest.length ? `<div class="rk-sug"><b>추가로 평가가 필요해 보이는 위험요소</b><p class="rk-hint">작업 설명·조치 내용에서 아래 키워드가 확인됐지만 평가표에 없어요.</p><div class="rk-presets">${A.suggest.map((r) => `<button type="button" class="rk-pre" data-addrule="${r.id}">＋ ${esc(r.short)}</button>`).join('')}</div></div>` : '';
    const bar = `<div class="rk-prog"><div><i style="width:${A.n ? Math.round((A.done / A.n) * 100) : 0}%"></i></div><span>${A.done} / ${A.n} 완료 · 남은 감소대책 ${A.remaining.length}건</span></div>`;
    const nb = teamOn() && !doc.team.some((m) => m.roles.includes('builder')) ? '<p class="rk-warn2" role="status">시공 담당자로 등록된 분이 없어요. 1단계에서 시공 담당자를 추가하거나, 관리감독자가 시공 담당자 역할을 겸임하도록 등록해 주세요.</p>' : '';
    const dl = `<datalist id="rkBuilders">${doc.team.filter((m) => m.roles.includes('builder')).map((m) => `<option value="${esc(m.name)}">`).join('')}</datalist>`;
    return `${nb}${dl}<section class="rk-card"><div class="rk-row" style="justify-content:space-between">${bar}<button class="rk-btn" data-act="autotick" type="button">조치 내용으로 감소대책 자동 체크</button></div>${sug}</section>
      ${doc.items.length ? doc.items.map(actCard).join('') : '<section class="rk-card rk-empty"><div class="rk-ico">✓</div><h3>조치할 항목이 없어요</h3><p class="rk-hint">3단계에서 위험요인을 먼저 추가해 주세요.</p></section>'}`;
  }
  function actCard(it) {
    const af = doc.photos.find((p) => p.id === it.afterPhotoId);
    return `<article class="rk-it" id="ac-${it.id}">
      <header><b class="rk-n lv${lvOf(riskOf(it))}" data-npin="${it.id}">${it.no}</b><span class="rk-src">${esc(it.cat || SRC[it.src])}</span><span class="rk-ttl">${esc(it.hazard) || '(위험요인 미입력)'}</span>
        <span class="rk-ba"><span data-chip="${it.id}">${chip(it)}</span><i>→</i><span data-after="${it.id}">${afterChip(it)}</span></span></header>
      <div class="rk-itb rk-ab"><div>
        <b class="rk-sub">감소대책 체크리스트</b>
        ${it.controls.length ? it.controls.map((c, i) => `<label class="rk-ck"><input type="checkbox" data-id="${it.id}" data-c="${i}"${c.done ? ' checked' : ''}><span>${esc(c.t)}</span></label>`).join('') : '<p class="rk-hint">이 항목은 체크리스트가 없어요. 조치 내용과 진행 상태로 기록하면 상태가 ‘완료’일 때 빈도가 한 단계 낮아져요.</p>'}
        ${field('조치 내용', ita(it, 'actionNote', '실제로 한 조치를 적어 주세요 (예: 차단기 개방 후 검전기로 무전압 확인, LOTO 시건)', 3))}${it.actBy ? `<p class="rk-hint" style="margin:4px 0 0">기록한 사람: ${esc(it.actBy)}</p>` : ''}
      </div><div class="rk-g2 rk-side">
        ${field('담당자(시공)', `<input class="rk-in" type="text" list="rkBuilders" data-id="${it.id}" data-f="owner" value="${esc(it.owner)}" placeholder="이름">`)}${field('진행 상태', `<select class="rk-in" data-id="${it.id}" data-f="status">${Object.keys(STATUS).map((k) => `<option value="${k}"${it.status === k ? ' selected' : ''}>${STATUS[k]}</option>`).join('')}</select>`)}
        ${field('개선 예정일', iin(it, 'due', '', 'date'))}${field('완료일', iin(it, 'doneDate', '', 'date'))}
        <details class="rk-wide rk-crit"><summary>개선 후 위험성 직접 지정</summary><div class="rk-g2">
          ${field('빈도', `<select class="rk-in" data-id="${it.id}" data-f="mf"><option value="">자동</option>${FREQ.map((x) => `<option value="${x.v}"${it.mf === x.v ? ' selected' : ''}>${x.v} · ${x.n}</option>`).join('')}</select>`)}
          ${field('강도', `<select class="rk-in" data-id="${it.id}" data-f="ms"><option value="">자동(변경 없음)</option>${SEV.map((x) => `<option value="${x.v}"${it.ms === x.v ? ' selected' : ''}>${x.v} · ${x.n}</option>`).join('')}</select>`)}</div></details>
        <div class="rk-wide"><b class="rk-sub">조치 후 사진</b><div class="rk-row">${af ? `<img class="rk-after" src="${af.data}" alt="조치 후 사진"><button type="button" class="rk-btn" data-delafter="${it.id}">삭제</button>` : ''}
          <label class="rk-btn">${af ? '다시 올리기' : '＋ 사진 올리기'}<input type="file" accept="image/*" hidden data-afterfile="${it.id}"></label></div></div>
        <div class="rk-wide rk-chkrow">${chkHtml(it)}</div>
      </div></div></article>`;
  }

  /* 5단계 */
  function s5() {
    const A = analyze(doc), max = Math.max(1, A.n);
    const bars = (arr) => `<div class="rk-stk">${[3, 2, 1].map((l) => (arr[l - 1] ? `<i style="flex:${arr[l - 1]};background:${LV[l].c}" title="${LV[l].n} ${arr[l - 1]}건">${arr[l - 1]}</i>` : '')).join('') || '<i style="flex:1;background:#dfe4e8;color:#8a949e">-</i>'}</div>`;
    return `<section class="rk-card"><b class="rk-sub">위험성 분포 <small>개선 전 → 개선 후</small></b><div class="rk-g2 rk-dist2"><div><p class="rk-bl">개선 전</p>${distHtml(false, false, true)}</div><div><p class="rk-bl">개선 후</p>${distHtml(true, false, true)}</div></div></section>
      <section class="rk-card"><div class="rk-g2"><div><b class="rk-sub">위험단계 변화</b><p class="rk-bl">개선 전</p>${bars(A.before)}<p class="rk-bl">개선 후</p>${bars(A.after)}
        <p class="rk-hint">위험성 합계 ${A.sumB} → ${A.sumA} (${A.reduce}% 감소)</p></div>
        <div><b class="rk-sub">확인할 것</b><ul class="rk-ul">
          ${A.n < AUTO_MIN ? `<li class="red">위험성평가표가 ${A.n}개예요. 5개 이상을 권장해요 <button type="button" class="rk-lnk" data-act="compose">예상 위험성으로 채우기</button></li>` : ''}
          ${A.n > AUTO_MAX ? `<li>평가표 ${A.n}개 — 21번부터는 결과서에 ‘추가 입력’ 구간으로 표시돼요</li>` : ''}
          ${A.highOpen.length ? `<li class="red">개선 후에도 ‘높음’: ${A.highOpen.map((x) => `${x.idx + 1}번`).join(', ')} — 작업 전 추가 조치 필요</li>` : '<li class="ok">개선 후 ‘높음’ 항목이 없어요</li>'}
          ${A.remaining.length ? `<li>남은 감소대책 ${A.remaining.length}건</li>` : ''}
          ${A.suggest.length ? `<li>추가 검토 위험요소: ${A.suggest.map((r) => esc(r.short)).join(', ')}</li>` : ''}
          ${doc.items.some((i) => i.src === 'photo') ? '' : '<li>현장 사진 표시가 없어요 (선택)</li>'}
        </ul></div></div></section>
      <section class="rk-card"><b class="rk-sub">증빙 서류 확인</b><p class="rk-hint">실제로 작성·확인한 서류에만 체크하세요. 체크한 것만 평가자료에 ☑로 들어가요.</p>
        ${A.evidence.map((e) => `<label class="rk-ck"><input type="checkbox" data-ev="${e.key}"${e.ok ? ' checked' : ''}><span>${esc(e.label)} <small>${esc(e.law)}</small>${!e.ok && e.mention ? ' <em class="rk-men">입력한 글에서 언급됨</em>' : ''}</span></label>`).join('')}</section>
      ${ackCard()}
      <section class="rk-card"><div class="rk-row" style="justify-content:space-between"><b class="rk-sub" style="margin:0">내려받기</b><div class="rk-row">
        <button class="rk-btn pri" data-x="pdf" type="button">PDF 저장 (워터마크)</button><button class="rk-btn" data-x="pdfpro" type="button">PDF 워터마크 없음${proTag()}</button><button class="rk-btn" data-x="doc" type="button">Word(.docx)${proTag()}</button><button class="rk-btn" data-x="xls" type="button">Excel(.xls)${proTag()}</button><button class="rk-btn" data-x="csv" type="button">CSV</button><button class="rk-btn" data-x="json" type="button">백업(JSON)</button></div></div>
        <p class="rk-hint rk-planhint" id="rkPlanHint">${esc(planHint())}</p>
        <p class="rk-hint" id="rkXMsg" aria-live="polite">PDF는 열리는 인쇄 창에서 ‘PDF로 저장’을 고르세요. 용지는 A4 가로 기준이에요. Word 파일(.docx)은 사진이 함께 들어가며 MS Word·한글·구글 문서에서 열 수 있어요.</p>
        <iframe class="rk-prev" id="rkPrev" title="평가자료 미리보기"></iframe></section>`;
  }
  function schedulePreview(ms) {
    clearTimeout(prevT);
    prevT = setTimeout(async () => {
      const fr = $('rkPrev'); if (!fr || step !== 5) return;
      try { fr.srcdoc = reportHtml(doc, await imageMap(doc), true); } catch (e) { fr.srcdoc = '<p style="font:14px sans-serif;padding:20px">미리보기를 만들지 못했습니다.</p>'; }
    }, ms);
  }

  /* ───────── 9. 동작 ───────── */
  let armKey = '', armAt = 0, dragMoved = false;
  const tapTwice = (key, msg) => {
    const now = Date.now();
    if (armKey === key && now - armAt < 3500) { armKey = ''; return true; }
    armKey = key; armAt = now; toastMsg(msg || '한 번 더 누르면 삭제됩니다'); return false;
  };
  const fmtTime = (t) => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const hasContent = (d) => !!(d.items.length || d.photos.length || d.info.site || d.info.work || d.info.desc || d.info.project || d.info.company || (d.team && d.team.length));
  const focusKey = (el) => {
    const d = el && el.dataset; if (!d) return '';
    if (d.id && d.c != null) return `[data-id="${d.id}"][data-c="${d.c}"]`;
    if (d.id && d.f) return `[data-id="${d.id}"][data-f="${d.f}"]`;
    if (d.ev) return `[data-ev="${d.ev}"]`;
    if (d.k) return `[data-k="${d.k}"]`;
    return '';
  };
  function rerender() {
    const k = focusKey(document.activeElement); render();
    if (k) { const e = $('rkApp').querySelector(k); if (e && e.focus) e.focus({ preventScroll: true }); }
  }
  const goTop = (ban) => { const f = (ban && $('rkBanner')) || $('rkFlow'); if (f) { const r = f.getBoundingClientRect(); if (r.top < 0 || r.top > window.innerHeight * 0.5) f.scrollIntoView({ block: 'start' }); } };

  /* 월별 목록: 달마다 묶어서 보여 주고, 열어서 수정 · 복제 · 백업 · 삭제 · 월 요약 CSV를 지원해요 */
  const KIND_CLS = { 최초: 'k1', 정기: 'k2', 수시: 'k3' };
  function libStats(arr) {
    const n = arr.reduce((a, m) => a + m.n, 0), done = arr.reduce((a, m) => a + m.done, 0), high = arr.reduce((a, m) => a + m.high, 0);
    return { docs: arr.length, n, done, high, pct: n ? Math.round((done / n) * 100) : 0 };
  }
  function docRow(m) {
    const open = m.id === doc.id && hasContent(doc);
    return `<div class="rk-li${open ? ' cur' : ''}"><div class="rk-li-main"><b>${esc(m.site || m.project || '(현장명 없음)')}</b>${m.project && m.site && m.project !== m.site ? ` <span class="rk-prj">${esc(m.project)}</span>` : ''}${m.company ? ` <span class="rk-co">${esc(m.company)}</span>` : ''} <span class="rk-kind ${KIND_CLS[m.kind] || 'k3'}">${esc(m.kind || '수시')}</span> · ${esc(m.work || '(작업명 없음)')}`
      + `<small>평가일 ${esc(m.date || '-')} · 위험요인 ${m.n}건${m.high ? ` · <em class="rk-hi">높음 ${m.high}</em>` : ''} · 조치 완료 ${m.done}/${m.n} · 사진 ${m.photos}장${m.assessor ? ' · 평가자 ' + esc(m.assessor) : ''} · 수정 ${fmtTime(m.updatedAt)}${open ? ' · 열려 있음' : ''}</small>`
      + `<small class="rk-keepline">입력 ${fmtDay(m.createdAt)} · 보관 ~${fmtDay(expiryOf(m.createdAt))}${daysLeft(m.createdAt) <= SOON_DAYS ? ` <em class="rk-hi">(${Math.max(daysLeft(m.createdAt), 0)}일 남음)</em>` : ''}</small></div>`
      + `<div class="rk-row"><button class="rk-btn pri" data-rkopen="${m.id}" type="button">열어서 수정</button><button class="rk-btn" data-rkdup="${m.id}" type="button">복제</button><button class="rk-btn" data-rkjson="${m.id}" type="button">백업(JSON)</button><button class="rk-btn" data-rkdel="${m.id}" type="button">삭제</button></div></div>`;
  }
  // 현장·회사 이름 칩: 눌러서 그 이름으로 검색해요 (등록분류)
  const knownSites = () => [...new Set(listCache.map((m) => m.site || m.project).filter(Boolean))];
  const knownCompanies = () => [...new Set(listCache.map((m) => m.company).filter(Boolean).concat(doc && doc.info && doc.info.company ? [doc.info.company] : []))];
  function libChips() {
    const cnt = (f) => { const c = new Map(); listCache.forEach((m) => { const v = f(m); if (v) c.set(v, (c.get(v) || 0) + 1); }); return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8); };
    const act = lower(libQ).trim(), chip = ([n, c], kind) => `<button type="button" class="rk-chip${act === lower(n) ? ' on' : ''}" data-lq="${esc(n)}" title="${kind} ‘${esc(n)}’ 관련 평가만 보기">${esc(n)} <em>${c}</em></button>`;
    const sites = cnt((m) => m.site || m.project), cos = cnt((m) => m.company);
    if (!sites.length && !cos.length) return '';
    return `<div class="rk-chips">${sites.length ? `<span class="rk-chl">현장</span>${sites.map((x) => chip(x, '현장')).join('')}` : ''}${cos.length ? `<span class="rk-chl">회사</span>${cos.map((x) => chip(x, '회사')).join('')}` : ''}</div>`;
  }
  function renderLib() {
    const el = $('rkLib'); if (!el) return;
    if (view !== 'lib') { el.innerHTML = ''; return; }
    if (!libReady) { el.innerHTML = '<p class="rk-hint">저장된 평가를 불러오는 중…</p>'; return; }
    const had = document.activeElement && document.activeElement.id === 'rkQ', caret = had ? document.activeElement.selectionStart : 0;
    const words = lower(libQ).trim().split(/\s+/).filter(Boolean), q = words.join(' ');
    const hit = (m) => { const hay = lower([m.site, m.project, m.company, m.work, m.assessor, m.kind, m.date, m.people].join(' ')); const flat = hay.replace(/\s+/g, ''); return words.every((w) => hay.includes(w) || flat.includes(w)); };
    const groups = new Map(), gk = (m) => (libView === 'site' ? (m.site || m.project || '(현장명 없음)') : libView === 'company' ? (m.company || '(회사명 없음)') : monthOf(m));
    const found = listCache.filter((m) => !q || hit(m));
    found.forEach((m) => { const k = gk(m); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); });
    const cm = curMonth(); if (libView === 'month' && !q && !groups.has(cm)) groups.set(cm, []);
    const keys = libView === 'month' ? [...groups.keys()].sort().reverse() : [...groups.keys()].sort((a, b) => Math.max(...groups.get(b).map((m) => m.updatedAt || 0)) - Math.max(...groups.get(a).map((m) => m.updatedAt || 0)));
    const all = libStats(listCache), months = new Set(listCache.map(monthOf)).size, soonN = listCache.filter((m) => daysLeft(m.createdAt) <= SOON_DAYS).length;
    const title = libView === 'site' ? '현장별 위험성 평가' : libView === 'company' ? '회사별 위험성 평가' : '월별 위험성 평가';
    const head = `<div class="rk-libhead"><div><b>${title}</b><small>${listCache.length ? `총 ${listCache.length}건 · ${months}개월 · 위험요인 ${all.n}건 · 높음 ${all.high}건 · 이 브라우저에 저장돼 있어요` : '아직 저장된 평가가 없어요. 새 평가를 시작하거나 백업 파일(JSON)을 불러오세요.'}</small><small>입력일시(최초 저장일) 기준 3년까지만 보관하고, 이후에는 자동으로 삭제돼요.</small></div><span class="rk-row">${listCache.length ? '<button type="button" class="rk-btn" data-act="backupall">전체 백업(JSON)</button>' : ''}<input id="rkQ" class="rk-in rk-q" type="search" placeholder="현장명·회사명·작업·담당자 검색" value="${esc(libQ)}" aria-label="현장명·회사명 검색"></span></div>`
      + (listCache.length ? `<div class="rk-vw"><div class="rk-seg" role="group" aria-label="보기 방식">${[['month', '월별'], ['site', '현장별'], ['company', '회사별']].map(([k, t]) => `<button type="button" class="${libView === k ? 'on' : ''}" data-lview="${k}" aria-pressed="${libView === k}">${t}</button>`).join('')}</div>${libChips()}</div>` : '')
      + (q ? `<p class="rk-found" role="status"><b>‘${esc(libQ.trim())}’</b> 관련 평가 <b>${found.length}건</b>${found.length ? ` · 위험요인 ${libStats(found).n}건 · 높음 ${libStats(found).high}건` : ''} <button type="button" class="rk-link" data-lclear="1">검색 지우기</button></p>` : '')
      + (soonN ? `<div class="rk-warn" role="status">⚠ 보관 기간 3년이 ${SOON_DAYS}일 안에 끝나는 평가가 <b>${soonN}건</b> 있어요. 기간이 지나면 자동으로 삭제되니, 필요하면 <button type="button" class="rk-link" data-act="backupall">전체 백업(JSON)</button>을 받아 두세요.</div>` : '');
    const body = keys.map((k, i) => {
      const arr = groups.get(k).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.updatedAt - a.updatedAt), st = libStats(arr);
      const gid = libView === 'month' ? k : libView + ':' + k;
      const open = q ? true : monthOpen[gid] != null ? monthOpen[gid] : i < (libView === 'month' ? 3 : 6);
      const isCur = libView === 'month' && k === cm, nm = libView === 'month' ? monthLabel(k) : k;
      const co = libView === 'site' ? [...new Set(arr.map((m) => m.company).filter(Boolean))].slice(0, 3).join(' · ') : libView === 'company' ? [...new Set(arr.map((m) => m.site || m.project).filter(Boolean))].slice(0, 3).join(' · ') : '';
      return `<div class="rk-month${isCur ? ' cur' : ''}${libView !== 'month' ? ' grp' : ''}" data-month="${esc(gid)}"><div class="rk-mh"><button type="button" class="rk-mtog" data-mtoggle="${esc(gid)}" aria-expanded="${open}"><i aria-hidden="true">${open ? '▾' : '▸'}</i> ${esc(nm)}${isCur ? ' <em class="rk-now">이번 달</em>' : ''}</button>`
        + `<span class="rk-ms">${arr.length ? `${co ? esc(co) + ' · ' : ''}평가 ${st.docs}건 · 위험요인 ${st.n} · 높음 ${st.high} · 조치 완료 ${st.pct}%` : '평가 없음'}</span>`
        + `<span class="rk-row">${isCur ? '<button type="button" class="rk-btn" data-act="new">＋ 이번 달 평가 시작</button>' : ''}${arr.length && libView === 'month' ? `<button type="button" class="rk-btn" data-mcsv="${k}">월 요약 CSV</button>` : ''}</span></div>`
        + (open ? `<div class="rk-mb">${arr.length ? arr.map(docRow).join('') : `<p class="rk-hint">${esc(nm)}에 저장된 평가가 없어요.</p>`}</div>` : '') + '</div>';
    }).join('');
    el.innerHTML = `<div class="rk-listbox">${head}${body}${q && !keys.length ? '<p class="rk-hint">검색 결과가 없어요.</p>' : ''}</div>`;
    if (had) { const i = $('rkQ'); if (i) { i.focus(); try { i.setSelectionRange(caret, caret); } catch (_) { /* 무시 */ } } }
  }
  function monthCsv(k) {
    const arr = listCache.filter((m) => monthOf(m) === k).sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.updatedAt - b.updatedAt);
    if (!arr.length) return;
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const rows = [['평가일', '구분', '현장명', '작업명', '평가자', '위험요인(건)', '높음', '보통', '낮음', '조치 완료', '사진(장)', '마지막 수정'], ...arr.map((m) => [m.date, m.kind, m.site, m.work, m.assessor, m.n, m.high, m.mid, m.low, m.done, m.photos, fmtTime(m.updatedAt)])];
    download('\uFEFF' + rows.map((r) => r.map(q).join(',')).join('\r\n'), `SAEMA-I_위험성평가_${k}_월요약.csv`, 'text/csv;charset=utf-8;');
    toastMsg(`${monthLabel(k)} 요약 CSV를 저장했어요`);
  }
  function setView(v) { view = v; applyView(); const a = $('rkApp'); if (a) { const r = a.getBoundingClientRect(); if (r.top < 0) a.scrollIntoView({ block: 'start' }); } }
  async function dupDoc(id) {
    await flush();
    const src = id === doc.id ? JSON.parse(JSON.stringify(doc)) : await Store.get(id);
    const d = normalize(src); if (!d) { toastMsg('이 평가를 복제할 수 없어요'); return; }
    const before = monthOf({ date: d.info.date, updatedAt: d.updatedAt });
    d.id = uid() + uid(); d.createdAt = d.updatedAt = nowT(); d.info.date = today();
    if (monthOf({ date: d.info.date }) === before && d.info.site) d.info.site = (d.info.site + ' (복사본)').slice(0, 200);
    try { await Store.put(d); } catch (_) { toastMsg('복제본을 저장하지 못했어요'); return; }
    reset(d, '복제본을 열었어요 · 평가일은 오늘로 바꿨어요'); toastMsg('복제했어요. 평가일은 오늘로 바꿨으니 필요한 부분을 수정해 주세요.');
  }
  async function jsonOf(id) {
    const d = normalize(id === doc.id ? JSON.parse(JSON.stringify(doc)) : await Store.get(id));
    if (!d) { toastMsg('이 평가를 내보낼 수 없어요'); return; }
    exportJson(d);
  }
  async function flush() { clearTimeout(saveT); if (hasContent(doc)) { try { await Store.put(doc); } catch (_) {} } }
  function reset(d, msg) {
    doc = d; step = 1; curPhoto = (beforePhotos()[0] || {}).id || ''; sel = ''; addMode = false; pending = null; aiMsg = ''; regDraft = null; tmDraft = null; whoOpen = false; ddOpen = ''; pickActor();
    view = 'edit'; setSave(msg || ''); render(); applyView(); refreshList(); goTop(true);
  }
  // 불러온 자료(가져오기 포함)를 안전하게 정리: 형식·범위를 검사하고 사진 주소는 이미지 데이터만 허용
  function normalize(d) {
    if (!d || typeof d !== 'object' || d.v !== 2 || !d.info || !Array.isArray(d.items)) return null;
    const base = newDoc(), str = (v, n) => String(v == null ? '' : v).slice(0, n || 600), int = (v, a, b, dflt) => { v = Math.round(Number(v)); return v >= a && v <= b ? v : dflt; };
    const out = newDoc();
    out.id = str(d.id, 40).replace(/[^\w-]/g, '') || base.id; out.createdAt = Math.min(Number(d.createdAt) || nowT(), nowT()); out.updatedAt = Number(d.updatedAt) || nowT();
    Object.keys(base.info).forEach((k) => { out.info[k] = str(d.info[k], k === 'desc' ? 4000 : 200); });
    if (!['최초', '정기', '수시'].includes(out.info.kind)) out.info.kind = '수시';
    const okImg = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
    (Array.isArray(d.photos) ? d.photos : []).slice(0, 24).forEach((p) => {
      if (!p || typeof p.data !== 'string' || p.data.length > 4e6 || !okImg.test(p.data)) return;
      out.photos.push({ id: str(p.id, 20).replace(/[^\w-]/g, '') || uid(), kind: p.kind === 'after' ? 'after' : 'before', data: p.data, w: int(p.w, 1, 8000, 1280), h: int(p.h, 1, 8000, 960), itemId: str(p.itemId, 20).replace(/[^\w-]/g, ''), name: str(p.name, 60) });
    });
    const pid = new Set(out.photos.map((p) => p.id));
    d.items.slice(0, 200).forEach((it) => {
      if (!it || typeof it !== 'object') return;
      const n = newItem();
      ['src', 'ruleId', 'cat', 'task', 'hazard', 'existing', 'measure', 'ppe', 'law', 'actionNote', 'owner', 'due', 'doneDate'].forEach((k) => { n[k] = str(it[k], 600); });
      ['chkBy', 'actBy'].forEach((k) => { n[k] = str(it[k], 40); }); n.chkAt = str(it.chkAt, 10);
      if (!['rule', 'photo', 'manual', 'ai', 'predict'].includes(n.src)) n.src = 'manual';
      n.id = str(it.id, 20).replace(/[^\w-]/g, '') || uid();
      n.f = int(it.f, 1, 3, 2); n.s = int(it.s, 1, 3, 2);
      n.status = STATUS[it.status] ? it.status : 'open';
      n.mf = it.mf == null ? null : int(it.mf, 1, 3, null); n.ms = it.ms == null ? null : int(it.ms, 1, 3, null);
      n.photoId = pid.has(it.photoId) ? it.photoId : ''; n.afterPhotoId = pid.has(it.afterPhotoId) ? it.afterPhotoId : '';
      n.pin = it.pin && n.photoId && isFinite(it.pin.x) && isFinite(it.pin.y) ? { x: Math.min(100, Math.max(0, +it.pin.x)), y: Math.min(100, Math.max(0, +it.pin.y)) } : null;
      n.controls = (Array.isArray(it.controls) ? it.controls : []).slice(0, 20).map((c) => ({ t: str(c && c.t, 200), k: (Array.isArray(c && c.k) ? c.k : []).slice(0, 10).map((x) => str(x, 30)), done: !!(c && c.done) })).filter((c) => c.t);
      out.items.push(n);
    });
    // 참여자·평가 확인: 형식과 길이를 정리하고, 관리감독자·안전관리자가 한 명도 없으면 등록자(없으면 첫 사람)를 관리감독자로 올려 잠기지 않게 해요
    const seen = new Set();
    (Array.isArray(d.team) ? d.team : []).slice(0, TEAM_CAP).forEach((m) => {
      if (!m || typeof m !== 'object') return;
      const id = str(m.id, 20).replace(/[^\w-]/g, '') || uid(); if (seen.has(id)) return; seen.add(id);
      const name = str(m.name, 40).trim(); if (!name) return;
      const roles = ROLE_KEYS.filter((k) => Array.isArray(m.roles) && m.roles.includes(k));
      const pin = m.pin && /^[0-9a-f]{16}$/.test(String(m.pin.s)) && /^[0-9a-f]{64}$/.test(String(m.pin.h)) ? { s: m.pin.s, h: m.pin.h } : null;
      out.team.push({ id, name, roles: roles.length ? roles : ['worker'], title: str(m.title, 40), phone: okPhone(m.phone), email: okMail(m.email), company: str(m.company, 60), pin, reg: !!m.reg });
    });
    if (out.team.length && !out.team.some(isMgr)) { const f = out.team.find((m) => m.reg) || out.team[0]; f.roles = ROLE_KEYS.filter((k) => k === 'supervisor' || f.roles.includes(k)); }
    Object.keys(d.acks && typeof d.acks === 'object' ? d.acks : {}).forEach((k) => { if (seen.has(k) && out.team.some((m) => m.id === k) && isFinite(d.acks[k])) out.acks[k] = Math.min(Math.max(0, +d.acks[k]), nowT()); });
    Object.keys(d.evidence || {}).forEach((k) => { if (EVIDENCE.some((e) => e.key === k)) out.evidence[k] = !!d.evidence[k]; });
    if (d.ai && typeof d.ai === 'object') out.ai = { summary: str(d.ai.summary, 400), questions: (Array.isArray(d.ai.questions) ? d.ai.questions : []).slice(0, 4).map((x) => str(x, 160)), tbm: (Array.isArray(d.ai.tbm) ? d.ai.tbm : []).slice(0, 3).map((x) => str(x, 200)) };
    return out;
  }

  /* 사진 */
  async function addPhotos(files) {
    if (!allow('mgr')) return;
    const list = [...files].filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|bmp)$/i.test(f.name));
    let n = 0, bad = 0, full = false;
    for (const f of list) {
      if (beforePhotos().length >= 8) { full = true; break; }
      try { const im = await readImage(f); const p = { id: uid(), kind: 'before', data: im.data, w: im.w, h: im.h, name: f.name.slice(0, 60) }; doc.photos.push(p); curPhoto = p.id; n++; } catch (_) { bad++; }
    }
    if (!list.length) bad = files.length;
    if (n) touch();
    render();
    const m = $('rkUpMsg');
    const t = [n ? `${n}장을 추가했어요. 사진에서 위험한 곳을 눌러 표시해 보세요.` : '', full ? '사진은 한 평가에 8장까지 올릴 수 있어요.' : '', bad ? `${bad}개는 열 수 없었어요. JPG·PNG 사진으로 올려 주세요(아이폰 HEIC는 JPG로 바꿔서).` : ''].filter(Boolean).join(' ');
    if (m) m.textContent = t; else if (t) toastMsg(t);
  }
  async function addAfter(itemId, file) {
    const it = itemById(itemId); if (!it || !file || !allow('act')) return;
    try {
      const im = await readImage(file);
      doc.photos = doc.photos.filter((p) => p.id !== it.afterPhotoId);
      const p = { id: uid(), kind: 'after', itemId, data: im.data, w: im.w, h: im.h, name: file.name.slice(0, 60) };
      doc.photos.push(p); it.afterPhotoId = p.id; stamp2(it); touch(); rerender();
    } catch (_) { toastMsg('사진을 열 수 없어요. JPG·PNG 사진으로 올려 주세요.'); }
  }
  function removeItem(id) {
    const it = itemById(id); if (!it) return;
    doc.photos = doc.photos.filter((p) => p.id !== it.afterPhotoId);
    doc.items = doc.items.filter((x) => x.id !== id);
    if (sel === id) sel = '';
  }

  /* 위험요인 추가 */
  function addFromRule(ruleId, o) {
    const r = RULE_BY_ID[ruleId];
    const it = r ? itemFromRule(r, doc, o) : newItem(Object.assign({ cat: '기타', task: doc.info.work || '' }, o || {}));
    doc.items.push(it); numberItems(); return it;
  }
  function derive() {
    if (!allow('mgr')) return;
    const I = doc.info, text = [I.desc, I.work].join(' ');
    if (text.trim().length < 2) { toastMsg('1단계에서 작업 설명을 먼저 적어 주세요'); return; }
    const have = new Set(doc.items.map((i) => i.ruleId).filter(Boolean));
    let hit = matchRules(text).filter((r) => !have.has(r.id)), fb = false;
    if (!hit.length && !doc.items.length) { hit = [RULE_BY_ID['R-LOTO']]; fb = true; }
    hit.forEach((r) => addFromRule(r.id));
    if (hit.length) touch();
    toastMsg(hit.length ? (fb ? '키워드를 찾지 못해 기본 항목(감전·아크)을 넣었어요. 작업 설명을 더 자세히 적으면 정확해져요.' : `위험요인 ${hit.length}건을 평가표에 추가했어요.`) : '새로 찾은 위험요인이 없어요. 작업 설명을 더 적거나 직접 추가해 보세요.');
    rerender();
  }
  function composeNow() {
    if (!allow('mgr')) return;
    if (doc.items.length >= ITEM_CAP) { toastMsg(`평가표는 최대 ${ITEM_CAP}개까지 넣을 수 있어요`); return; }
    const r = composeTable(doc);
    if (r.full) { toastMsg(`평가표가 이미 ${r.total}개예요. 20개가 넘으면 ‘추가 입력’으로 더 넣을 수 있어요.`); if (step !== 3) { step = 3; render(); goTop(); } return; }
    if (!r.added) { toastMsg('더 넣을 관련 후보가 없어요. 3단계의 ‘후보에서 골라 넣기’나 ‘위험요인 추가’로 직접 넣을 수 있어요.'); if (step !== 3) { step = 3; render(); goTop(); } return; }
    touch();
    const empty = !(String(doc.info.desc || '').trim() || String(doc.info.work || '').trim()) && !doc.photos.length;
    toastMsg(`예상 위험요인 ${r.added}건을 평가표에 추가했어요 (총 ${r.total}건).${empty ? ' 작업 설명을 적으면 더 정확해져요.' : ' 빈도·강도·대책은 현장에 맞게 고쳐 주세요.'}`);
    addMode = false; pending = null; step = 3; render(); goTop();
  }
  const SAMPLE = { site: '○○ 물류센터 신축현장', work: '분전반 차단기 교체 및 케이블 트레이 증설', voltage: '380V 3상 4선 / 22.9kV 수전', workers: '4', assessor: '', reviewer: '', approver: '',
    desc: '지하 1층 기계실의 주분전반(MCCB)을 정전 후 교체하고, 천장 고소작업대(3m)에서 케이블 트레이를 증설한다. 인접 활선 반이 있고 바닥이 젖어 있을 수 있다. 용접 작업과 절연유 사용이 일부 있다.' };
  function sample() {
    if (!allow('mgr')) return;
    let n = 0; Object.keys(SAMPLE).forEach((k) => { if (!doc.info[k] && SAMPLE[k]) { doc.info[k] = SAMPLE[k]; n++; } });
    if (n) { touch(); render(); toastMsg('예시를 채웠어요. 내용을 현장에 맞게 고쳐 쓰세요.'); } else toastMsg('이미 입력돼 있어요.');
  }

  /* AI 보강 */
  async function runAi() {
    if (aiBusy || !allow('mgr')) return;
    const I = doc.info;
    if (String(I.desc || '').trim().length < 8) { toastMsg('1단계에서 작업 설명을 8자 이상 적어 주세요'); return; }
    const tk = window.SAEMA_PLAN ? window.SAEMA_PLAN.guard('AI로 더 찾기 (위험성 평가)', runAi) : { done() {}, cancel() {} };
    if (!tk) { if (window.SAEMA_PLAN.status().left <= 0) { aiMsg = 'Pro 체험 3회를 모두 사용했어요. AI로 더 찾기는 Pro 기능이에요. 규칙으로 찾은 결과는 계속 쓸 수 있어요.'; const mm = $('rkAiMsg'); if (mm) mm.textContent = aiMsg; } return; }
    aiBusy = true; aiMsg = 'AI가 작업 설명을 살펴보는 중이에요…'; const m = $('rkAiMsg'); if (m) m.textContent = aiMsg;
    const btn = document.querySelector('#rkApp [data-act="ai"]'); if (btn) btn.disabled = true;
    try {
      const L = ['', '확인', '주의', '위험'];
      const A = await import('./ai-client.js?v=2');
      const res = await A.askAi('risk', {
        siteName: I.site, workType: I.work, voltage: I.voltage, workerCount: Number(I.workers) || 0, description: I.desc,
        base: doc.items.slice(0, 12).map((it) => ({ category: it.cat, level: L[lvOf(riskOf(it))], hazard: it.hazard })) },
        { onStatus: (t) => { aiMsg = t; const mm = $('rkAiMsg'); if (mm) mm.textContent = t; } });
      const j = res.ok ? res.data : null;
      if (!res.ok) aiMsg = res.code === 'NO_KEY' ? 'AI 연결이 아직 설정되지 않았어요(관리자가 서버에 키를 넣어야 해요). 규칙으로 찾은 결과는 그대로 쓸 수 있어요.' : A.explain(res) + ' 규칙으로 찾은 결과는 그대로 쓸 수 있어요.';
      else {
        const F = { 위험: [2, 3], 주의: [2, 2], 확인: [1, 2] }; let add = 0;
        const known = new Set(doc.items.map((i) => lower(i.hazard).replace(/\s+/g, '')));
        (j.extra || []).forEach((x) => {
          const key = lower(x.hazard).replace(/\s+/g, ''); if (!key || known.has(key)) return; known.add(key);
          const fs = F[x.level] || F['확인'];
          doc.items.push(newItem({ src: 'ai', cat: x.category, task: I.work, hazard: x.hazard, measure: x.measure, ppe: x.ppe, law: x.law, f: fs[0], s: fs[1] })); add++;
        });
        doc.ai = { summary: j.summary || '', questions: j.questions || [], tbm: j.tbm || [] };
        aiMsg = add ? `AI가 찾은 위험요인 ${add}건을 [AI] 표시로 추가했어요. 빈도·강도는 직접 확인해 주세요.` : 'AI가 추가로 찾은 위험요인은 없어요.'; touch(); tk.done();
      }
    } catch (_) { aiMsg = 'AI 기능을 불러오지 못했어요. 새로고침한 뒤 다시 시도해 주세요. 규칙으로 찾은 결과는 그대로 쓸 수 있어요.'; }
    aiBusy = false; numberItems(); render();
  }

  /* 내보내기 */
  async function doExport(kind) {
    if (!doc.items.length) { toastMsg('평가표에 위험요인을 먼저 추가해 주세요'); return; }
    // Pro 기능: 워터마크 없는 PDF · Word · Excel (체험 횟수를 씁니다. 파일을 만든 뒤에만 1회 차감)
    const LBL = { pdfpro: '워터마크 없는 PDF', doc: 'Word(.docx) 출력', xls: 'Excel(.xls) 출력' };
    const tk = LBL[kind] && window.SAEMA_PLAN ? window.SAEMA_PLAN.guard(LBL[kind], () => doExport(kind)) : null;
    if (LBL[kind] && window.SAEMA_PLAN && !tk) return;   // 체험을 다 썼어요: 안내 창이 이미 떴음
    numberItems(); const m = $('rkXMsg');
    try {
      if (kind === 'pdf' || kind === 'pdfpro') await printPdf(doc, kind === 'pdfpro'); else if (kind === 'doc') await exportWord(doc);
      else if (kind === 'xls') exportXls(doc); else if (kind === 'csv') exportCsv(doc); else if (kind === 'json') exportJson(doc);
      if (m && kind !== 'pdf' && kind !== 'pdfpro') m.textContent = '내려받기를 시작했어요. 받은 파일은 브라우저의 다운로드 폴더에 있어요.';
      if (tk) tk.done();
    } catch (e) { toastMsg('파일을 만들지 못했습니다. 사진이 너무 많다면 줄여서 다시 시도해 주세요.'); }
  }

  /* 클릭 */
  function ddSync() {
    document.querySelectorAll('#rkApp .rk-dd').forEach((el) => {
      const on = el.dataset.dd === ddOpen, m = el.querySelector('.rk-dd-menu'), b = el.querySelector('.rk-dd-btn');
      el.classList.toggle('open', on); if (m) m.hidden = !on; if (b) b.setAttribute('aria-expanded', String(on));
    });
  }
  const ddRoles = (dd) => ROLE_KEYS.filter((k) => dd.querySelector(`input[type=checkbox][data-rgrole="${k}"],input[type=checkbox][data-tmrole="${k}"]`)?.checked);
  function onClick(e) {
    const T = e.target, ph = T.closest('#rkPh');
    if (ph && addMode && !T.closest('.rk-pin')) {
      if (!allow('mgr')) return;
      const r = ph.querySelector('img').getBoundingClientRect();
      pending = { photoId: ph.dataset.photo, x: +Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)).toFixed(1), y: +Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100)).toFixed(1) };
      renderStep();
      const c = $('rkStep').querySelector('.rk-choose'); if (c) c.scrollIntoView({ block: 'nearest' });
      return;
    }
    const b = T.closest('[data-go],[data-act],[data-pin],[data-pre],[data-addrule],[data-addscen],[data-mcell],[data-tmedit],[data-tmdel],[data-chk],[data-dd-toggle],[data-dd-close],[data-lview],[data-lq],[data-lclear],[data-th],[data-delit],[data-delafter],[data-x],[data-npin],[data-mk],[data-rkopen],[data-rkdel],[data-rkdup],[data-rkjson],[data-mcsv],[data-mtoggle]');
    if (!b || !$('rkApp').contains(b)) return;
    const d = b.dataset;
    if (d.go) { step = +d.go; addMode = false; pending = null; render(); goTop(); return; }
    if (d.pin) { if (dragMoved) return; select(d.pin); const row = $('rkApp').querySelector(`.rk-mark[data-mk="${d.pin}"]`); if (row) row.scrollIntoView({ block: 'nearest' }); return; }
    if (d.npin) {
      if (step === 2) { select(d.npin); return; }
      const it = itemById(d.npin); if (it && it.photoId) { step = 2; curPhoto = it.photoId; sel = it.id; render(); goTop(); }
      return;
    }
    if (d.mk) { select(d.mk); return; }
    if (d.th) { curPhoto = d.th; sel = ''; pending = null; renderStep(); return; }
    if (d.pre != null) {
      if (!pending || !allow('mgr')) return;
      // 같은 종류의 항목이 아직 사진과 연결되지 않았다면 새로 만들지 않고 그 항목에 위치를 붙입니다
      const same = d.pre ? doc.items.find((x) => x.ruleId === d.pre && !x.photoId) : null;
      let it;
      if (same) { same.photoId = pending.photoId; same.pin = { x: pending.x, y: pending.y }; same.src = 'photo'; it = same; }
      else it = addFromRule(d.pre, { src: 'photo', photoId: pending.photoId, pin: { x: pending.x, y: pending.y } });
      pending = null; addMode = false; sel = it.id; touch(); rerender();
      const inp = $('rkApp').querySelector(`[data-mk="${it.id}"] [data-f="hazard"]`); if (inp && !it.hazard) inp.focus();
      return;
    }
    if (d.ddToggle) { ddOpen = ddOpen === d.ddToggle ? '' : d.ddToggle; ddSync(); return; }
    if (d.ddClose) { ddOpen = ''; ddSync(); const tb = ($('rkApp') || document).querySelector(`[data-dd-toggle="${d.ddClose}"]`); if (tb) tb.focus(); return; }
    if (d.tmedit) {
      if (!allow('mgr')) return;
      const m = doc.team.find((x) => x.id === d.tmedit); if (!m) return;
      tmDraft = { id: m.id, name: m.name, roles: m.roles.slice(), title: m.title, phone: m.phone, email: m.email, company: m.company, pin: '', clearPin: false };
      renderStep(); const f = $('rkTeam'); if (f) f.scrollIntoView({ block: 'nearest' }); const i = $('rkApp').querySelector('[data-tm="name"]'); if (i) i.focus();
      return;
    }
    if (d.tmdel) { tmDel(d.tmdel); return; }
    if (d.chk) { chkToggle(d.chk); return; }
    if (d.mcell) {
      const [f, sv] = d.mcell.split('-').map(Number), it = doc.items.find((x) => x.f === f && x.s === sv);
      const c = it && $('rkApp').querySelector(`#it-${it.id}`);
      if (c) { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1600); }
      return;
    }
    if (d.addscen) {
      if (!allow('mgr')) return;
      if (doc.items.length >= ITEM_CAP) { toastMsg(`평가표는 최대 ${ITEM_CAP}개까지 넣을 수 있어요`); return; }
      const x = predictRisks(doc).find((y) => y.c.id === d.addscen); if (!x) { rerender(); return; }
      const it = itemFromCand(x.c, doc); doc.items.push(it); numberItems(); touch(); render();
      const c = $('rkApp').querySelector(`#it-${it.id}`); if (c) c.scrollIntoView({ block: 'nearest' });
      toastMsg(`‘${x.c.short}’ 위험요인을 평가표 ${doc.items.length}번으로 추가했어요`);
      return;
    }
    if (d.addrule != null) {
      if (!allow('mgr')) return;
      if (doc.items.length >= ITEM_CAP) { toastMsg(`평가표는 최대 ${ITEM_CAP}개까지 넣을 수 있어요`); return; }
      const it = addFromRule(d.addrule); touch(); const det = b.closest('details'); if (det) det.open = false; render();
      const c = $('rkApp').querySelector(`#it-${it.id}, #ac-${it.id}`); if (c) { c.scrollIntoView({ block: 'nearest' }); if (!it.hazard) { const i = c.querySelector('[data-f="hazard"]'); if (i) i.focus(); } }
      return;
    }
    if (d.delit) { if (!allow('mgr')) return; if (!tapTwice('it' + d.delit, '한 번 더 누르면 이 항목이 삭제됩니다')) return; removeItem(d.delit); touch(); render(); return; }
    if (d.delafter) { if (!allow('act')) return; const it = itemById(d.delafter); if (!it) return; doc.photos = doc.photos.filter((p) => p.id !== it.afterPhotoId); it.afterPhotoId = ''; touch(); render(); return; }
    if (d.x) { doExport(d.x); return; }
    if (d.rkopen) { openDoc(d.rkopen); return; }
    if (d.rkdup) { dupDoc(d.rkdup); return; }
    if (d.rkjson) { jsonOf(d.rkjson); return; }
    if (d.mcsv) { monthCsv(d.mcsv); return; }
    if (d.lview) { libView = ['month', 'site', 'company'].includes(d.lview) ? d.lview : 'month'; renderLib(); return; }
    if (d.lq != null) { libQ = lower(libQ).trim() === lower(d.lq) ? '' : d.lq; renderLib(); return; }
    if (d.lclear) { libQ = ''; renderLib(); const qi = $('rkQ'); if (qi) qi.focus(); return; }
    if (d.mtoggle) { const k = d.mtoggle, i = [...$('rkLib').querySelectorAll('[data-mtoggle]')].findIndex((x) => x.dataset.mtoggle === k); monthOpen[k] = !(monthOpen[k] != null ? monthOpen[k] : i < (libView === 'month' ? 3 : 6)); renderLib(); return; }
    if (d.rkdel) { if (!tapTwice('dl' + d.rkdel, '한 번 더 누르면 이 평가가 삭제됩니다')) return; Store.del(d.rkdel).then(() => { if (d.rkdel === doc.id) { doc = newDoc(); step = 1; curPhoto = ''; sel = ''; pending = null; addMode = false; aiMsg = ''; setSave('삭제했어요'); render(); } refreshList(); toastMsg('삭제했어요'); }); return; }
    switch (d.act) {
      case 'new': newEval(); break;
      case 'goreg': { step = 1; render(); goTop(); const r = $('rkReg'); if (r) { r.scrollIntoView({ block: 'center' }); const i = r.querySelector('[data-rg="project"]'); if (i) i.focus(); } break; }
      case 'regsubmit': regSubmit(); break;
      case 'tmsave': tmSave(); break;
      case 'tmcancel': tmDraft = null; renderStep(); break;
      case 'tmclearpin': {
        if (!allow('mgr')) break;
        const m = tmDraft && doc.team.find((x) => x.id === tmDraft.id); if (!m) break;
        m.pin = null; touch(); tmDraft = null; render(); toastMsg(`‘${m.name}’ 님의 PIN을 해제했어요`); break;
      }
      case 'whoopen': whoOpen = !whoOpen; whoBar(); break;
      case 'whogo': whoGo(); break;
      case 'ack': ackNow(); break;
      case 'finish': if (!allow('mgr')) break; openFinish(); break;
      case 'backupall': backupAll(true); break;
      case 'lib': flush().then(() => refreshList()).then(() => setView('lib')); break;
      case 'dup': dupDoc(doc.id); break;
      case 'savenow': flush().then(() => refreshList()).then(() => { if (hasContent(doc)) { setSave('저장했어요 · 이 브라우저'); toastMsg('저장했어요'); } else toastMsg('저장할 내용이 아직 없어요'); }); break;
      case 'derive': derive(); break;
      case 'compose': composeNow(); break;
      case 'sample': sample(); break;
      case 'ai': runAi(); break;
      case 'addmode': if (!allow('mgr')) break; addMode = !addMode; pending = null; renderStep(); break;
      case 'cancelpin': pending = null; renderStep(); break;
      case 'delphoto': {
        if (!allow('mgr')) break;
        const p = beforePhotos().find((x) => x.id === curPhoto); if (!p) break;
        if (!tapTwice('ph' + p.id, '한 번 더 누르면 이 사진이 삭제됩니다 (표시한 항목은 평가표에 남아요)')) break;
        doc.items.forEach((it) => { if (it.photoId === p.id) { it.photoId = ''; it.pin = null; } });
        doc.photos = doc.photos.filter((x) => x.id !== p.id); curPhoto = ''; pending = null; touch(); render(); break;
      }
      case 'autotick': { if (!allow('act')) break; let n = 0; doc.items.forEach((it) => { n += autoTick(it); syncStatus(it); }); if (n) touch(); toastMsg(n ? `조치 내용에서 감소대책 ${n}건을 완료로 체크했어요. 맞는지 확인해 주세요.` : '조치 내용에서 찾은 새 감소대책이 없어요. 조치 내용을 더 구체적으로 적어 보세요.'); render(); break; }
      default:
    }
  }
  function select(id) {
    sel = id;
    $('rkApp').querySelectorAll('.rk-pin.on,.rk-mark.on').forEach((x) => x.classList.remove('on'));
    $('rkApp').querySelectorAll(`[data-pin="${id}"],[data-mk="${id}"]`).forEach((x) => x.classList.add('on'));
  }
  async function newEval() {
    if (!hasContent(doc)) { if (view !== 'edit') { reset(doc, '새 평가를 시작해요'); } else toastMsg('이미 새 평가예요'); return; }
    await flush(); reset(newDoc(), '새 평가를 시작했어요 (이전 평가는 월별 목록에 저장돼 있어요)');
  }
  async function openDoc(id) {
    if (id === doc.id && hasContent(doc)) { setView('edit'); return; }
    await flush();
    const d = normalize(await Store.get(id));
    if (!d) { toastMsg('이 평가를 열 수 없어요'); return; }
    reset(d, '평가를 열었어요 · 고치면 자동으로 저장돼요');
  }

  // 모든 감소대책을 이행하면 '완료', 일부면 '진행 중'으로 맞춰 줍니다
  function syncStatus(it) {
    const total = it.controls.length, done = it.controls.filter((c) => c.done).length;
    if (!total) return;
    if (done === total) { it.status = 'done'; if (!it.doneDate) it.doneDate = today(); }
    else if (done > 0 && it.status === 'open') it.status = 'wip';
    else if (done < total && it.status === 'done') { it.status = done ? 'wip' : 'open'; }
  }

  /* 입력 */
  function onInput(e) {
    const t = e.target;
    if (t.id === 'rkQ') { libQ = t.value; renderLib(); return; }
    if (t.dataset.rg) { regInit()[t.dataset.rg] = t.value; return; }
    if (t.dataset.tm) { if (!tmDraft) tmDraft = tmNew(); tmDraft[t.dataset.tm] = t.value; return; }
    if (t.matches('input[type=file],input[type=checkbox]')) return;
    if (t.dataset.k) {
      if (!can('mgr')) { t.value = doc.info[t.dataset.k.replace(/^info\./, '')] || ''; return; } const k = t.dataset.k.replace(/^info\./, ''); doc.info[k] = t.value; touch(); chrome(); return; }
    if (t.dataset.id && t.dataset.f) {
      const it = itemById(t.dataset.id); if (!it) return; const f = t.dataset.f;
      if (t.tagName === 'SELECT') return; // 선택값은 change에서 처리 (화면 갱신 포함)
      if (!can(fieldKind(f))) { t.value = it[f] || ''; return; }
      if (ACT_F.has(f)) stamp2(it);
      it[f] = t.value; touch();
    }
  }
  function onChange(e) {
    const t = e.target;
    if (t.id === 'rkWhoSel') { const m = doc.team.find((x) => x.id === t.value), w = $('rkWhoPinW'); if (w) w.hidden = !(m && m.pin); return; }
    if (t.dataset.rgrole) { const r = regInit().roles, k = t.dataset.rgrole; if (t.checked && !r.includes(k)) r.push(k); if (!t.checked) regDraft.roles = r.filter((x) => x !== k); const dd = t.closest('.rk-dd'); if (dd) dd.querySelector('.rk-dd-val').innerHTML = ddVal(ddRoles(dd)); return; }
    if (t.dataset.tmrole) { if (!tmDraft) tmDraft = tmNew(); const k = t.dataset.tmrole; if (t.checked && !tmDraft.roles.includes(k)) tmDraft.roles.push(k); if (!t.checked) tmDraft.roles = tmDraft.roles.filter((x) => x !== k); const dd = t.closest('.rk-dd'); if (dd) dd.querySelector('.rk-dd-val').innerHTML = ddVal(ddRoles(dd)); return; }
    if (t.id === 'rkFile') { addPhotos(t.files); t.value = ''; return; }
    if (t.id === 'rkImport') { importFiles([...t.files]); t.value = ''; return; }
    if (t.dataset.afterfile) { addAfter(t.dataset.afterfile, t.files[0]); t.value = ''; return; }
    if (t.dataset.ev) { if (!allow('mgr')) { t.checked = !t.checked; return; } doc.evidence[t.dataset.ev] = t.checked; touch(); chrome(); schedulePreview(200); return; }
    if (t.dataset.id && t.dataset.c != null) {
      const it = itemById(t.dataset.id); if (!it || !it.controls[+t.dataset.c]) return;
      if (!allow('act')) { t.checked = !t.checked; return; }
      it.controls[+t.dataset.c].done = t.checked; syncStatus(it); stamp2(it); touch(); rerender(); return;
    }
    if (t.dataset.id && t.dataset.f) {
      const it = itemById(t.dataset.id); if (!it) return; const f = t.dataset.f;
      if (!can(fieldKind(f))) { allow(fieldKind(f)); rerender(); return; }
      if (ACT_F.has(f)) stamp2(it);
      if (t.tagName === 'SELECT') {
        if (f === 'f' || f === 's') it[f] = +t.value;
        else if (f === 'mf' || f === 'ms') it[f] = t.value === '' ? null : +t.value;
        else it[f] = t.value;
        if (f === 'status' && t.value === 'done' && !it.doneDate) it.doneDate = today();
        touch(); rerender(); return;
      }
      it[f] = t.value; touch(); chrome();
    }
  }
  async function importFiles(files) {
    const list = files.slice(0, 20); if (!list.length) return;
    await flush();
    const have = new Set(); try { (await Store.list()).forEach((m) => have.add(m.id)); } catch (_) { /* 무시 */ }
    have.add(doc.id);
    const now = nowT();
    let ok = 0, copies = 0, last = null, bad = 0, old = 0;
    for (const file of list) {
      if (file.size > 80e6) { bad += 1; continue; }
      let parsed; try { parsed = JSON.parse(await file.text()); } catch (_) { bad += 1; continue; }
      const arr = parsed && Array.isArray(parsed.docs) ? parsed.docs.slice(0, 200) : [parsed];   // 전체 백업 파일은 여러 평가가 들어 있어요
      for (const raw of arr) {
        try {
          const d = normalize(raw); if (!d) { bad += 1; continue; }
          if (isExpired(d.createdAt, now)) { old += 1; continue; }   // 입력일시 기준 3년이 지난 자료는 저장하지 않아요
          if (have.has(d.id)) { d.id = uid() + uid(); copies += 1; }   // 같은 평가가 이미 있으면 덮어쓰지 않고 복사본으로 저장
          have.add(d.id); d.updatedAt = nowT(); await Store.put(d); ok += 1; last = d;
        } catch (_) { bad += 1; }
      }
    }
    await refreshList();
    const oldMsg = old ? `입력일시 기준 3년이 지난 ${old}건은 보관할 수 없어 불러오지 않았어요` : '';
    if (!ok) { toastMsg(oldMsg || '이 파일은 SAEMA-I 위험성 평가 백업(JSON)이 아니에요'); return; }
    if (ok === 1 && list.length === 1) { reset(last, copies ? '같은 평가가 이미 있어 복사본으로 불러왔어요' : '파일에서 불러왔어요 · 고치면 자동으로 저장돼요'); if (oldMsg) toastMsg(oldMsg); return; }
    setView('lib'); toastMsg(`${ok}건을 불러왔어요${copies ? ` (이미 있던 ${copies}건은 복사본)` : ''}${bad ? ` · ${bad}건은 형식이 달라 건너뛰었어요` : ''}${oldMsg ? ' · ' + oldMsg : ''}`);
  }

  /* 전체 백업: 저장된 평가를 파일 하나(JSON)로 받아요. '파일에서 불러오기'로 다시 불러올 수 있어요 */
  async function backupAll(msg) {
    await flush();
    const ids = (await Store.list()).map((m) => m.id), docs = [];
    for (const id of ids) { const d = normalize(await Store.get(id)); if (d) docs.push(d); }
    if (!docs.length) { if (msg) toastMsg('백업할 평가가 아직 없어요'); return 0; }
    download(JSON.stringify({ app: 'SAEMA-I', kind: 'risk-backup', v: 2, exportedAt: nowT(), docs }), `SAEMA-I_위험성평가_전체백업_${stamp()}.json`, 'application/json;charset=utf-8;');
    if (msg) toastMsg(`평가 ${docs.length}건을 파일 하나로 저장했어요`);
    return docs.length;
  }

  /* 3년이 지나 자동 삭제된 평가 처리 */
  function afterPurge(gone) {
    try {
      if (gone.includes(doc.id)) { doc = newDoc(); step = 1; curPhoto = ''; sel = ''; pending = null; addMode = false; aiMsg = ''; if ($('rkApp')) { view = 'lib'; setSave(''); render(); applyView(); } }
      toastMsg(`입력일시 기준 3년이 지난 평가 ${gone.length}건을 보관 기간이 끝나 삭제했어요`);
    } catch (_) { /* 무시 */ }
  }

  /* 공사 종료: 저장된 위험성 평가와 작성 중인 입력 자료를 모두 지워요 (확인 창에서 한 번 더 확인) */
  let finishEl = null;
  async function openFinish() {
    if (finishEl) return;
    await flush();
    let list = []; try { list = await Store.list(); } catch (_) { /* 무시 */ }
    if (!list.length && !hasContent(doc)) { toastMsg('지울 위험성 평가 자료가 아직 없어요'); return; }
    const st = libStats(list), photos = list.reduce((a, m) => a + m.photos, 0), opener = document.activeElement;
    const el = document.createElement('div'); el.className = 'rk-modal'; finishEl = el;
    el.innerHTML = `<div class="rk-mbox" role="dialog" aria-modal="true" aria-labelledby="rkFinT" aria-describedby="rkFinD">
      <h3 id="rkFinT">공사 종료 · 위험성 평가 자료를 모두 지울까요?</h3>
      <p id="rkFinD">이 브라우저에 저장된 <b>평가 ${list.length}건</b>(위험요인 ${st.n}건 · 사진 ${photos}장)과 지금 작성 중인 입력 내용이 <b>모두 삭제</b>돼요. 월별 목록과 조치 기록도 함께 사라지고, <b>되돌릴 수 없어요.</b> 계산 기록·계정·체험 횟수는 지워지지 않아요.</p>
      <div class="rk-warn">산업안전보건법 시행규칙은 위험성평가 결과와 조치 기록을 <b>3년간 보존</b>하도록 하고 있어요. 공사가 끝난 뒤에도 보존이 필요하면 먼저 전체 백업(JSON)을 받아 안전한 곳에 보관하세요.</div>
      <div class="rk-row"><button type="button" class="rk-btn" data-fin="backup">전체 백업 받기 (JSON)</button><span class="rk-fin-ok" id="rkFinOk" role="status"></span></div>
      <label class="rk-fin-chk"><input type="checkbox" id="rkFinChk"> 필요한 자료는 백업했거나 더 필요 없어요. 모두 삭제해도 괜찮아요.</label>
      <div class="rk-row rk-fin-act"><button type="button" class="rk-btn" data-fin="cancel" id="rkFinCancel">취소</button><button type="button" class="rk-btn danger solid" data-fin="go" id="rkFinGo" disabled>공사 종료 · 모두 삭제</button></div>
    </div>`;
    const app = $('rkApp') || document.body; app.appendChild(el);
    const box = el.firstElementChild, go = el.querySelector('#rkFinGo'), chk = el.querySelector('#rkFinChk'), ok = el.querySelector('#rkFinOk');
    const close = () => { document.removeEventListener('keydown', onKey, true); el.remove(); finishEl = null; if (opener && opener.focus && document.contains(opener)) { try { opener.focus({ preventScroll: true }); } catch (_) { /* 무시 */ } } };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = [...box.querySelectorAll('button:not([disabled]),input')].filter((x) => x.offsetParent !== null); if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    chk.addEventListener('change', () => { go.disabled = !chk.checked; });
    el.addEventListener('click', async (e) => {
      if (e.target === el) { close(); return; }
      const b = e.target.closest('[data-fin]'); if (!b) return;
      e.stopPropagation();
      if (b.dataset.fin === 'cancel') close();
      else if (b.dataset.fin === 'backup') { const n = await backupAll(false); ok.textContent = n ? `✓ ${n}건을 파일로 저장했어요` : '백업할 평가가 없어요'; }
      else if (b.dataset.fin === 'go' && chk.checked) { go.disabled = true; await finishAll(list.length); close(); }
    });
    const cancel = el.querySelector('#rkFinCancel'); if (cancel) cancel.focus();
  }
  async function finishAll(n) {
    clearTimeout(saveT);
    try { await Store.clear(); } catch (_) { toastMsg('일부 자료를 지우지 못했어요. 다시 시도해 주세요'); return; }
    doc = newDoc(); step = 1; curPhoto = ''; sel = ''; pending = null; addMode = false; aiMsg = ''; monthOpen = {}; libQ = ''; listCache = []; libReady = true;
    view = 'lib'; setSave(''); render(); applyView(); await refreshList(); goTop();
    toastMsg(`공사 종료: 위험성 평가 자료를 모두 삭제했어요${n ? ` (평가 ${n}건)` : ''}`);
    try { window.dispatchEvent(new CustomEvent('saema:risk-changed')); } catch (_) { /* 무시 */ }
  }

  /* 핀 끌어서 옮기기 */
  function onDown(e) {
    const pin = e.target.closest('.rk-pin[data-pin]'); if (!pin) return;
    const box = $('rkPh'); if (!box || !itemById(pin.dataset.pin) || !can('mgr')) return;
    drag = { id: pin.dataset.pin, el: pin, sx: e.clientX, sy: e.clientY, moved: false, box };
    try { pin.setPointerCapture(e.pointerId); } catch (_) {}
  }
  function onMove(e) {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
    drag.moved = true; e.preventDefault();
    const r = drag.box.querySelector('img').getBoundingClientRect(), it = itemById(drag.id); if (!it) return;
    it.pin = { x: +Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)).toFixed(1), y: +Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100)).toFixed(1) };
    drag.el.style.left = it.pin.x + '%'; drag.el.style.top = it.pin.y + '%';
  }
  function onUp() {
    if (!drag) return; const d = drag; drag = null;
    if (d.moved) { dragMoved = true; setTimeout(() => { dragMoved = false; }, 80); touch(); }
  }

  /* ───────── 10. 디자인 ───────── */
  const CSS = `
#risk .rk{--line:#e4e9ee;--mute:#66727e;--acc:#a8582b;--soft:#fbefe8;color:#25313d;font-size:14px}
#risk .rk *{box-sizing:border-box}
#risk .rk summary{min-height:0;cursor:pointer}
#risk .rk details{border:0;background:none;padding:0;margin:0}
#risk .rk label{margin:0;font-weight:400}
#risk .rk p{margin:0}
#risk .rk-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:0 14px;border:1px solid #d9e0e6;border-radius:8px;background:#fff;color:#33414e;font:600 13px/1.2 inherit;font-family:inherit;cursor:pointer;white-space:nowrap}
#risk .rk-btn:hover{border-color:#d6a789;background:#fffaf6}
#risk .rk-btn.pri{background:var(--acc);border-color:var(--acc);color:#fff}
#risk .rk-btn.pri:hover{filter:brightness(.93)}
#risk .rk-btn:disabled{opacity:.55;cursor:wait}
#risk .rk-btn:focus-visible,#risk .rk-in:focus-visible,#risk .rk-node:focus-visible,#risk .rk-pin:focus-visible,#risk .rk-pre:focus-visible,#risk .rk-th:focus-visible,#risk .rk-x:focus-visible,#risk .rk summary:focus-visible{outline:3px solid #e79a65;outline-offset:2px}
#risk .rk-bar{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}
#risk .rk-save{font-size:12px;color:var(--mute)}
#risk .rk-acts,#risk .rk-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#risk .rk-listbox{background:#fff;border:1px solid var(--line);border-radius:11px;padding:14px 16px;margin-bottom:14px}
#risk .rk-li{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #eef1f4;flex-wrap:wrap}
#risk .rk-li small{display:block;color:var(--mute);font-size:12px}
#risk #rkEdit[hidden],#risk #rkLib[hidden]{display:none!important}
#risk .rk-vw{display:flex;gap:10px 14px;align-items:center;flex-wrap:wrap;margin:0 0 12px}
#risk .rk-seg{display:inline-flex;border:1.5px solid #d3dbe2;border-radius:10px;overflow:hidden;background:#fff}
#risk .rk-seg button{border:0;background:transparent;padding:7px 14px;font:inherit;font-size:13px;font-weight:700;color:#4b5864;cursor:pointer}
#risk .rk-seg button+button{border-left:1px solid #e1e6ea}
#risk .rk-seg button.on{background:#25313d;color:#fff}
#risk .rk-chips{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
#risk .rk-chl{font-size:11.5px;font-weight:700;color:var(--mute);margin-left:4px}
#risk .rk-chip{border:1px solid #dfe5ea;background:#fff;border-radius:999px;padding:4px 11px;font:inherit;font-size:12.5px;cursor:pointer;color:#33404b;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#risk .rk-chip em{font-style:normal;color:#8a949e;font-size:11.5px;margin-left:2px}
#risk .rk-chip:hover{border-color:#d58b5e}
#risk .rk-chip.on{background:#fde9dc;border-color:#d58b5e;color:#9a4a16}
#risk .rk-found{margin:0 0 10px;font-size:13px;color:#4b5864}
#risk .rk-co{font-size:11px;font-weight:700;background:#e8eef6;color:#2f4b73;border-radius:5px;padding:1px 7px;margin-left:2px}
#risk .rk-month.grp .rk-mtog{font-size:14.5px}
#risk .rk-libhead{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:12px}
#risk .rk-libhead b{display:block;font-size:16px;margin-bottom:3px}#risk .rk-libhead small{display:block;color:var(--mute);font-size:12.5px;line-height:1.5}
#risk .rk-q{width:min(260px,100%);height:40px}
#risk .rk-month{border:1px solid #eef1f4;border-radius:11px;margin-top:10px;background:#fff;overflow:hidden}
#risk .rk-month.cur{border-color:#efd5c2;background:#fffaf6}
#risk .rk-mh{display:flex;align-items:center;gap:10px 14px;flex-wrap:wrap;padding:10px 12px;background:#f8fafb}
#risk .rk-month.cur .rk-mh{background:#fff4ea}
#risk .rk-mtog{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 6px;border:0;background:none;font:inherit;font-size:15px;font-weight:800;color:#25313d;cursor:pointer;border-radius:8px}
#risk .rk-mtog:hover{background:rgba(0,0,0,.04)}#risk .rk-mtog i{font-style:normal;color:#8a96a1;width:12px}
#risk .rk-now{font-style:normal;font-size:11px;font-weight:800;color:#8a4a1f;background:#ffe6d1;border-radius:999px;padding:2px 8px}
#risk .rk-ms{flex:1;min-width:160px;font-size:12.5px;color:var(--mute)}
#risk .rk-mb{padding:2px 12px 6px}
#risk .rk-mb .rk-li:first-child{border-top:0}
#risk .rk-li.cur{background:#fffaf3;margin:0 -12px;padding-left:12px;padding-right:12px}
#risk .rk-li-main{min-width:0;flex:1 1 260px;line-height:1.5}
#risk .rk-kind{display:inline-block;font-size:11px;font-weight:800;border-radius:999px;padding:1px 8px;background:#eef1f4;color:#46535f;vertical-align:1px}
#risk .rk-kind.k1{background:#e6f0ff;color:#2b5aa8}#risk .rk-kind.k2{background:#e8f6ef;color:#237a53}#risk .rk-kind.k3{background:#fff3d9;color:#9a5f08}
#risk .rk-hi{font-style:normal;font-weight:800;color:#c63a3a}
#risk .rk-btn.danger{border-color:#e7bdb6;color:#a8332a;background:#fff}
#risk .rk-btn.danger:hover{background:#fff4f2;border-color:#d98f85}
#risk .rk-btn.danger.solid{background:#c0392b;border-color:#c0392b;color:#fff}
#risk .rk-btn.danger.solid:hover{background:#a82f22}
#risk .rk-btn.danger.solid:disabled{background:#e9ccc8;border-color:#e9ccc8;color:#fff;cursor:not-allowed}
#risk .rk-keepline{color:#8a6a4a!important}
#risk .rk-warn{margin:10px 0;padding:10px 12px;border:1px solid #f0d9b8;background:#fffaf1;border-radius:9px;font-size:12.8px;line-height:1.6;color:#6b4b1e}
#risk .rk-link{border:0;background:none;padding:0;min-height:0;font:inherit;font-weight:700;color:#a8582b;text-decoration:underline;cursor:pointer}
#risk .rk-keep{margin-top:6px!important}
#risk .rk-modal{position:fixed;inset:0;z-index:100000;background:#19253273;display:grid;place-items:center;padding:16px;overflow:auto}
#risk .rk-mbox{width:min(520px,100%);background:#fff;border-radius:14px;padding:20px 20px 18px;box-shadow:0 18px 50px #0003;display:grid;gap:12px}
#risk .rk-mbox h3{margin:0;font-size:17px;line-height:1.4}
#risk .rk-mbox p{font-size:13.5px;line-height:1.65;color:#3b4855}
#risk .rk-fin-chk{display:flex;gap:9px;align-items:flex-start;font-size:13px;line-height:1.5;color:#33414e;cursor:pointer}
#risk .rk-fin-chk input{width:20px;height:20px;margin-top:1px;flex:none;accent-color:#c0392b}
#risk .rk-fin-ok{font-size:12.5px;color:#1f7a4d;font-weight:700}
#risk .rk-fin-act{justify-content:flex-end}
@media(max-width:520px){#risk .rk-fin-act .rk-btn{flex:1}}
#risk .rk-li .rk-row .rk-btn{min-height:36px;padding:0 11px;font-size:13px}
#risk .rk-banner{display:flex;align-items:center;gap:10px 14px;flex-wrap:wrap;background:#fff;border:1px solid var(--line);border-radius:11px;padding:10px 12px;margin-bottom:14px}
#risk .rk-bn{flex:1;min-width:200px;font-size:14px;line-height:1.45}#risk .rk-bn small{display:block;color:var(--mute);font-size:12px}
@media(max-width:640px){#risk .rk-li .rk-row{width:100%}#risk .rk-li .rk-row .rk-btn{flex:1 1 auto}#risk .rk-q{width:100%}#risk .rk-banner .rk-row{width:100%}#risk .rk-banner .rk-row .rk-btn{flex:1}}
#risk .rk-flow{list-style:none;margin:0 0 6px;padding:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:0}
#risk .rk-flow li{position:relative}
#risk .rk-flow li+li::before{content:"";position:absolute;left:-10px;top:50%;width:20px;height:2px;background:#d7dde3;z-index:1}
#risk .rk-node{width:100%;display:flex;align-items:center;gap:10px;text-align:left;border:1px solid var(--line);background:#fff;border-radius:11px;padding:11px 12px;margin:0;cursor:pointer;font-family:inherit;color:#25313d;min-height:62px}
#risk .rk-flow li+li .rk-node{margin-left:0}
#risk .rk-flow{gap:20px}
#risk .rk-node b{flex:none;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:#eef1f4;color:#4b5864;font-size:14px}
#risk .rk-node span{min-width:0}
#risk .rk-node i{display:block;font-style:normal;font-weight:700;font-size:13.5px;line-height:1.3}
#risk .rk-node small{display:block;font-size:11.5px;color:var(--mute);line-height:1.35;margin-top:1px}
#risk .rk-node.ok b{background:#e8f6ef;color:#237a53}
#risk .rk-node.on{border-color:var(--acc);background:var(--soft);box-shadow:0 0 0 1px var(--acc)}
#risk .rk-node.on b{background:var(--acc);color:#fff}
#risk .rk p.rk-cap{margin:10px 2px 14px;color:#4b5864;font-size:13.5px;line-height:1.6}
#risk .rk-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin-bottom:16px}
#risk .rk-k{background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px 14px}
#risk .rk-k span{display:block;font-size:11.5px;color:var(--mute)}
#risk .rk-k b{display:block;font-size:22px;letter-spacing:-.03em;line-height:1.3}
#risk .rk-card{background:#fff;border:1px solid var(--line);border-radius:12px;padding:20px;margin-bottom:14px}
#risk .rk-card h3{font-size:16px;margin:0 0 6px}
#risk .rk-empty{text-align:center;padding:36px 20px}
#risk .rk-ico{width:46px;height:46px;margin:0 auto 12px;border-radius:14px;background:#f5f7f8;color:#9aa6b1;display:grid;place-items:center;font-size:24px}
#risk .rk-hint{font-size:12.5px;color:var(--mute);line-height:1.6;margin-top:8px!important}
#risk .rk-g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:14px}
#risk .rk-g3{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;flex:1;min-width:0}
#risk .rk-s2{grid-column:span 2}
#risk .rk-fd{display:block}
#risk .rk-fd>span{display:block;font-size:12px;font-weight:600;color:var(--mute);margin-bottom:4px}
#risk .rk-wide{grid-column:1/-1}
#risk .rk-card>.rk-fd.rk-wide{margin-top:14px}
#risk .rk-in{width:100%;height:42px;min-height:42px;padding:0 10px;border:1px solid #d9e0e6;border-radius:8px;background:#fff;color:#25313d;font:14px/1.4 inherit;font-family:inherit}
#risk textarea.rk-in{height:auto;min-height:0;padding:9px 10px;resize:vertical;line-height:1.55}
#risk .rk-in.sm{height:38px;min-height:38px;font-size:13px;padding:0 6px;width:auto;flex:1 1 110px}
#risk .rk-nav{display:flex;justify-content:space-between;gap:10px;margin:6px 0 14px}
#risk .rk-note{font-size:12px;color:var(--mute);margin-top:6px!important}
#risk .rk-chip{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:700;white-space:nowrap}
#risk .rk-chip.rk-mute{background:#eef1f4;color:var(--mute);font-weight:600}
#risk .rk-sub{display:block;font-size:13px;font-weight:700;margin:0 0 8px}
#risk .rk-sub2{font-size:12px;font-weight:700;margin-top:8px!important}
#risk .rk-ph-top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px}
#risk .rk-thumbs{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#risk .rk-th{position:relative;width:64px;height:64px;min-height:0;padding:0;border:2px solid var(--line);border-radius:10px;overflow:hidden;background:#222;cursor:pointer}
#risk .rk-th.on{border-color:var(--acc)}
#risk .rk-th img{width:100%;height:100%;object-fit:cover;display:block}
#risk .rk-th em{position:absolute;right:3px;bottom:3px;min-width:20px;height:20px;border-radius:10px;background:#25313d;color:#fff;font:700 11px/20px inherit;font-style:normal;text-align:center;padding:0 5px}
#risk .rk-ph-wrap{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);align-items:start}
#risk .rk-ph{position:relative;line-height:0;border-radius:10px;user-select:none;-webkit-user-select:none;background:#222;touch-action:manipulation}
#risk .rk-ph.add{cursor:crosshair;box-shadow:0 0 0 3px var(--acc)}
#risk .rk-ph img{width:100%;height:auto;display:block;border-radius:10px;pointer-events:none}
#risk .rk-pin{position:absolute;transform:translate(-50%,-50%);width:34px;height:34px;min-height:0;padding:0;border-radius:50%;border:3px solid #fff;color:#fff;font:700 14px/1 inherit;font-family:inherit;box-shadow:0 1px 7px rgba(0,0,0,.5);cursor:grab;touch-action:none;display:grid;place-items:center}
#risk .rk-pin.lv1,#risk .rk-n.lv1,#risk .rk-dot.lv1{background:#237a53}
#risk .rk-pin.lv2,#risk .rk-n.lv2,#risk .rk-dot.lv2{background:#9a5f08}
#risk .rk-pin.lv3,#risk .rk-n.lv3,#risk .rk-dot.lv3{background:#c63a3a}
#risk .rk-pin.on{outline:3px solid #25313d;outline-offset:2px;z-index:2}
#risk .rk-pin.pend{background:#25313d;border-style:dashed;pointer-events:none}
#risk .rk-choose{margin-top:12px;padding:12px;background:var(--soft);border-radius:10px;line-height:1.5}
#risk .rk-presets{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
#risk .rk-pre{min-height:40px;padding:0 12px;border:1px solid #d9e0e6;border-radius:999px;background:#fff;font:600 13px inherit;font-family:inherit;color:#33414e;cursor:pointer}
#risk .rk-pre:hover{border-color:var(--acc)}
#risk .rk-pre em{font-style:normal;font-weight:500;font-size:11px;color:#7b8794;margin-left:6px}
#risk .rk-pred{border-color:#f0d9b8;background:linear-gradient(#fffdf9,#fff)}
#risk .rk-cnt{font-size:13px;color:#4b5864;text-align:right;white-space:nowrap}
#risk .rk-cnt b{font-size:22px;color:#25313d}
#risk .rk-bar2{display:block;width:110px;height:6px;margin:4px 0 0 auto;border-radius:999px;background:#e7ebef;overflow:hidden}
#risk .rk-bar2 i{display:block;height:100%;background:#d58b5e}
#risk .rk-warn2{margin:10px 0 0;padding:9px 12px;border:1px solid #f1c9c2;background:#fff5f3;border-radius:9px;font-size:12.8px;line-height:1.55;color:#8a2f25}
#risk .rk-cta{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:12px;border-color:#f0d9b8;background:#fffaf1}
#risk .rk-cta p{margin:3px 0 0}
#risk .rk-cta .rk-btn{flex:none}
#risk .rk-sep{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;margin:14px 0 8px;padding:9px 12px;border-left:4px solid #d58b5e;background:#fff3ea;border-radius:0 9px 9px 0;color:#7a3f19}
#risk .rk-sep span{font-size:12px;color:#8a6a4a}
#risk .rk-more{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
#risk .rk-lnk{border:0;background:none;padding:0;min-height:0;font:inherit;font-weight:700;color:#a8582b;text-decoration:underline;cursor:pointer}
#risk .rk-pre.x{color:var(--mute)}
#risk .rk-legend{display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin-top:10px;font-size:12.5px}
#risk .rk-legend i{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:5px;vertical-align:-1px}
#risk .rk-legend small{color:var(--mute);font-size:12px}
#risk .rk-marks h3 small{color:var(--mute);font-weight:400;font-size:12.5px}
#risk .rk-mark{display:flex;gap:10px;padding:10px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px;background:#fff}
#risk .rk-mark.on{border-color:var(--acc);background:#fffaf6}
#risk .rk-mk-b{flex:1;min-width:0;display:grid;gap:6px}
#risk .rk-mk-s{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
#risk .rk-n{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;color:#fff;font-size:13px;font-weight:700;cursor:pointer}
#risk .rk-x{flex:none;width:36px;height:36px;min-height:0;padding:0;border:0;background:none;color:#7b8691;font-size:16px;cursor:pointer;border-radius:8px}
#risk .rk-x:hover{background:#f1f3f5;color:#c63a3a}
#risk .rk-it{background:#fff;border:1px solid var(--line);border-radius:12px;margin-bottom:12px}
#risk .rk-it>header{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid #eef1f4;flex-wrap:wrap}
#risk .rk-title{flex:1 1 220px;font-weight:700;min-width:0}
#risk .rk-ttl{flex:1 1 200px;font-weight:700;min-width:0;overflow-wrap:anywhere}
#risk .rk-src{flex:none;font-size:11px;font-weight:700;padding:2px 7px;border-radius:5px;background:#eef1f4;color:#4b5864}
#risk .rk-ba{display:flex;align-items:center;gap:6px;margin-left:auto}
#risk .rk-ba i{font-style:normal;color:var(--mute)}
#risk .rk-itb{display:flex;gap:14px;padding:14px;align-items:flex-start}
#risk .rk-thumb{position:relative;flex:none;width:120px;line-height:0;border-radius:8px;overflow:hidden}
#risk .rk-thumb img{width:100%;height:auto;display:block}
#risk .rk-dot{position:absolute;width:14px;height:14px;border-radius:50%;border:2px solid #fff;transform:translate(-50%,-50%);box-shadow:0 0 3px rgba(0,0,0,.6)}
#risk .rk-ab{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:18px}
#risk .rk-side{align-content:start;grid-template-columns:repeat(2,minmax(0,1fr))}
#risk .rk-ck{display:flex;gap:9px;align-items:flex-start;padding:7px 0;font-size:13.5px;line-height:1.5;cursor:pointer}
#risk .rk-ck input{flex:none;width:20px;height:20px;min-height:0;padding:0;margin:1px 0 0;accent-color:var(--acc)}
#risk .rk-ck small{display:block;color:var(--mute);font-size:11.5px}
#risk .rk-men{font-style:normal;font-size:11px;background:#fff3d9;color:#7a4a05;border-radius:4px;padding:1px 6px}
#risk .rk-after{width:96px;height:72px;object-fit:cover;border-radius:8px;border:1px solid var(--line)}
#risk .rk-top3{display:block}
#risk .rk-dist{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:22px;align-items:center;margin-top:12px}
#risk .rk-dist.compact{grid-template-columns:minmax(0,1fr);gap:12px;margin-top:6px}
#risk .rk-hm-g{display:grid;grid-template-columns:62px repeat(3,minmax(0,1fr));gap:6px}
#risk .rk-hm-y,#risk .rk-hm-x{display:flex;flex-direction:column;align-items:center;justify-content:center;color:#4b5864;line-height:1.2}
#risk .rk-hm-y b,#risk .rk-hm-x b{font-size:17px;color:#25313d}
#risk .rk-hm-y small,#risk .rk-hm-x small{font-size:11.5px;color:var(--mute)}
#risk .rk-hm-x{padding-top:2px}
#risk .rk-hm-c{position:relative;min-height:92px;padding:8px 6px 7px;border-radius:12px;border:1.5px solid transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:inherit;text-align:center;margin:0}
#risk .rk-hm-c.lv1{background:#e6f5ec;color:#237a53;border-color:#cfe9da}
#risk .rk-hm-c.lv2{background:#fff0c9;color:#8c5606;border-color:#f4dca0}
#risk .rk-hm-c.lv3{background:#fbd7d2;color:#b02f2f;border-color:#f0b4ad}
#risk .rk-hm-c:not(.has){opacity:.5}
#risk .rk-hm-c.has{border-width:2px;box-shadow:0 3px 10px rgba(37,49,61,.12)}
#risk .rk-hm-c.lv1.has{border-color:#237a53}
#risk .rk-hm-c.lv2.has{border-color:#b9770e}
#risk .rk-hm-c.lv3.has{border-color:#c63a3a}
#risk button.rk-hm-c{cursor:pointer;min-height:92px}
#risk button.rk-hm-c:hover{transform:translateY(-1px);box-shadow:0 6px 14px rgba(37,49,61,.2)}
#risk button.rk-hm-c:focus-visible{outline:3px solid #e79a65;outline-offset:2px}
#risk .rk-hm-sc{position:absolute;top:5px;left:8px;font-size:10.5px;font-weight:600;opacity:.8}
#risk .rk-hm-c b{font-size:28px;line-height:1;font-weight:800;margin-top:8px}
#risk .rk-hm-no{display:flex;flex-wrap:wrap;gap:3px;justify-content:center;max-width:100%}
#risk .rk-hm-no i{font-style:normal;font-size:10.5px;font-weight:700;min-width:19px;height:19px;padding:0 4px;display:inline-grid;place-items:center;border-radius:10px;background:#fff;color:#25313d;box-shadow:0 0 0 1px rgba(37,49,61,.15)}
#risk .rk-hm-no i.more{background:transparent;box-shadow:none;color:inherit}
#risk .rk-hm-ax{display:flex;justify-content:space-between;margin:6px 0 0 68px;font-size:11.5px;color:var(--mute)}
#risk .rk-lvs{display:grid;gap:9px}
#risk .rk-lvr{display:flex;gap:12px;align-items:center;padding:10px 12px;border-radius:12px;border:1px solid transparent}
#risk .rk-lvr.lv3{background:#fdeaea;border-color:#f3c9c4;color:#b02f2f}
#risk .rk-lvr.lv2{background:#fff6dc;border-color:#f4e2b3;color:#8c5606}
#risk .rk-lvr.lv1{background:#e9f6ef;border-color:#cfe9da;color:#237a53}
#risk .rk-lvr>b{flex:none;font-size:30px;font-weight:800;line-height:1;min-width:34px;text-align:center}
#risk .rk-lvr>div{flex:1;min-width:0}
#risk .rk-lvr strong{font-size:14px}
#risk .rk-lvr small{display:block;font-size:11.5px;opacity:.85}
#risk .rk-lvb{display:block;height:6px;margin-top:5px;border-radius:999px;background:rgba(255,255,255,.75);overflow:hidden}
#risk .rk-lvb i{display:block;height:100%;background:currentColor;border-radius:999px}
#risk .rk-lvm{margin:2px 0 0;font-size:13px;line-height:1.5;color:#33414e}
#risk .rk-lvm .red{color:#c63a3a}
#risk .rk-lvm .ok{color:#237a53}
#risk .rk-dist.compact .rk-hm-c,#risk .rk-dist.compact button.rk-hm-c{min-height:74px}
#risk .rk-dist.compact .rk-hm-c b{font-size:22px;margin-top:6px}
#risk .rk-dist.compact .rk-lvr{padding:7px 10px}
#risk .rk-dist.compact .rk-lvr>b{font-size:22px}
#risk .rk-dist2{gap:20px}
#risk .rk-it.flash{animation:rkFlash 1.6s ease}
@keyframes rkFlash{0%,60%{box-shadow:0 0 0 4px rgba(213,139,94,.55)}100%{box-shadow:0 0 0 0 rgba(213,139,94,0)}}
@media (prefers-reduced-motion:reduce){#risk .rk-it.flash{animation:none;outline:3px solid #e79a65}}
@media (max-width:760px){#risk .rk-dist{grid-template-columns:minmax(0,1fr)}#risk .rk-hm-g{grid-template-columns:48px repeat(3,minmax(0,1fr));gap:4px}#risk .rk-hm-c,#risk button.rk-hm-c{min-height:78px}#risk .rk-hm-c b{font-size:24px}#risk .rk-hm-ax{margin-left:52px}}
/* 역할·참여자 */
#risk .rk-who{display:flex;gap:10px 14px;align-items:center;flex-wrap:wrap;margin:10px 0 0;padding:10px 12px;border:1px solid #d9e0e6;border-radius:12px;background:#fff}
#risk .rk-who.off{background:#fffaf1;border-color:#f0d9b8}
#risk .rk-wl{display:flex;gap:10px;align-items:center;flex:1;min-width:240px}
#risk .rk-wl b{font-size:14px}
#risk .rk-wl small{display:block;font-size:12px;color:var(--mute);line-height:1.45;margin-top:2px}
#risk .rk-wav{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:#25313d;color:#fff;font-weight:700;font-size:14px}
#risk .rk-wav.off{background:#c9d1d8}
#risk .rk-wp{flex-basis:100%;display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;padding-top:10px;border-top:1px dashed #e1e6ea}
#risk .rk-wp .rk-fd{min-width:190px;flex:1}
#risk .rk-wp .rk-hint{flex-basis:100%;margin:0}
#risk .rk-rc{display:inline-flex;align-items:center;font-size:11px;font-weight:700;padding:1px 8px;border-radius:999px;margin:0 2px;white-space:nowrap;background:#eef1f4;color:#4b5864;line-height:1.7}
#risk .rk-rc.r-safety{background:#efe6f8;color:#6a32a0}
#risk .rk-rc.r-supervisor{background:#fde9dc;color:#b24a12}
#risk .rk-rc.r-builder{background:#e1eefa;color:#17639f}
#risk .rk-rc.r-worker{background:#e3f4ea;color:#237a53}
#risk .rk-rc.reg{background:#25313d;color:#fff}
#risk .rk-rc.me{background:#fff3d9;color:#8c5606}
#risk .rk-rc.pin{background:#f3f5f7;color:#5b6772}
#risk .rk-role{margin:6px 0 0;font-size:12.5px;color:#4b5864}
#risk .rk-role b{color:#25313d}
#risk .rk-role .rk-lk{font-style:normal;font-weight:700;color:#8a2f25;background:#fdeaea;border-radius:6px;padding:1px 8px;margin-left:4px}
#risk .rk-fd[hidden]{display:none!important}
#risk .rk-lock,#risk [disabled].rk-lock{opacity:.55;cursor:not-allowed!important}
#risk .rk-add summary.rk-lock{pointer-events:none}
#risk .rk-reg{border-color:#f0d9b8;background:linear-gradient(#fffdf9,#fff)}
#risk .rk-reg.done{background:#fff;border-color:var(--line)}
#risk .rk-regp{margin:0;font-size:13px;line-height:1.7}
#risk .rk-regp span{color:var(--mute);font-size:12.5px}
#risk .rk-roles{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px}
#risk .rk-dd{position:relative;max-width:520px}
#risk .rk-dd-btn{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:46px;padding:7px 12px;border:1.5px solid #d3dbe2;border-radius:12px;background:#fff;color:inherit;font:inherit;text-align:left;cursor:pointer}
#risk .rk-dd-btn:hover{border-color:#c9a387}
#risk .rk-dd.open .rk-dd-btn,#risk .rk-dd-btn:focus-visible{border-color:#d58b5e;outline:3px solid #f6dcc9;outline-offset:0}
#risk .rk-dd-btn[disabled]{opacity:.55;cursor:not-allowed}
#risk .rk-dd-val{display:flex;flex-wrap:wrap;gap:4px 2px;align-items:center;min-width:0}
#risk .rk-dd-ph{color:#8a949e;font-size:14px}
#risk .rk-dd-car{flex:none;color:#6b7782;transition:transform .15s}
#risk .rk-dd.open .rk-dd-car{transform:rotate(180deg)}
#risk .rk-dd-menu{position:absolute;z-index:30;left:0;right:0;top:calc(100% + 6px);padding:6px;border:1px solid #d9e0e6;border-radius:14px;background:#fff;box-shadow:0 14px 34px rgba(37,49,61,.16)}
#risk .rk-dd-menu[hidden]{display:none}
#risk .rk-opt{display:flex;gap:10px;align-items:flex-start;padding:9px 10px;border-radius:10px;cursor:pointer;margin:0}
#risk .rk-opt:hover{background:#f6f8fa}
#risk .rk-opt input{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}
#risk .rk-ck{flex:none;width:20px;height:20px;margin-top:1px;border:1.8px solid #b9c3cc;border-radius:6px;background:#fff;display:grid;place-items:center}
#risk .rk-opt input:checked+.rk-ck{background:#d9743a;border-color:#d9743a}
#risk .rk-opt input:checked+.rk-ck::after{content:'';width:5px;height:10px;border:solid #fff;border-width:0 2.2px 2.2px 0;transform:translateY(-1px) rotate(45deg)}
#risk .rk-opt input:focus-visible+.rk-ck{outline:3px solid #f6dcc9}
#risk .rk-ot b{display:block;font-size:13.5px}
#risk .rk-ot small{display:block;font-size:11.5px;color:var(--mute);line-height:1.45;margin-top:1px}
#risk .rk-dd-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 6px 4px;border-top:1px solid #eef1f4;margin-top:4px}
#risk .rk-dd-foot small{color:var(--mute);font-size:11.5px}
@media (max-width:560px){#risk .rk-dd{max-width:none}}
#risk .rk-rb{display:flex;gap:9px;align-items:flex-start;padding:9px 11px;border:1.5px solid #e1e6ea;border-radius:11px;background:#fff;cursor:pointer;margin:0}
#risk .rk-rb input{flex:none;width:19px;height:19px;min-height:0;margin:2px 0 0;accent-color:var(--acc)}
#risk .rk-rb b{display:block;font-size:13.5px}
#risk .rk-rb small{display:block;font-size:11.5px;color:var(--mute);line-height:1.45;margin-top:1px}
#risk .rk-rb:has(input:checked){border-color:#d58b5e;background:#fff7ef}
#risk .rk-rcs{display:flex;gap:2px;flex-wrap:wrap}
#risk .rk-mems{list-style:none;margin:10px 0 12px;padding:0;display:grid;gap:6px}
#risk .rk-mem{display:flex;gap:10px;align-items:center;padding:9px 11px;border:1px solid #e6eaee;border-radius:11px;background:#fff}
#risk .rk-mem.me{border-color:#e0b896;background:#fffaf4}
#risk .rk-mi{flex:1;min-width:0}
#risk .rk-mn{display:flex;flex-wrap:wrap;align-items:center;gap:2px 0}
#risk .rk-mn b{margin-right:6px;font-size:14px}
#risk .rk-mi small{display:block;font-size:12px;color:var(--mute);margin-top:2px;overflow-wrap:anywhere}
#risk .rk-mact{flex:none;display:flex;gap:10px}
#risk .rk-lnk.red,#risk .rk-link.red{color:#c63a3a}
#risk .rk-tf{padding-top:12px;border-top:1px dashed #e1e6ea}
#risk .rk-pmw{overflow-x:auto;margin-top:8px}
#risk .rk-pm{border-collapse:collapse;width:100%;font-size:12.8px;min-width:520px}
#risk .rk-pm th,#risk .rk-pm td{border:1px solid #e6eaee;padding:7px 9px;text-align:center}
#risk .rk-pm th:first-child,#risk .rk-pm td:first-child{text-align:left}
#risk .rk-pm thead th{background:#f3f5f7;font-weight:700}
#risk .rk-pm .me{background:#fff7ef}
#risk .rk-pm .y{color:#237a53;font-size:15px}
#risk .rk-pm .n{color:#b7c0c8}
#risk .rk-chkrow{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding-top:8px;border-top:1px dashed #e1e6ea}
#risk .rk-chkd{font-size:13px;font-weight:700;color:#237a53;background:#e9f6ef;border-radius:8px;padding:4px 10px}
#risk .rk-acks{list-style:none;margin:10px 0 4px;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px}
#risk .rk-acks li{display:flex;gap:8px;align-items:center;padding:7px 10px;border:1px solid #e6eaee;border-radius:10px}
#risk .rk-acks small{color:var(--mute);font-size:12px}
#risk .rk-ackst{margin-left:auto;font-size:12px;font-weight:700;color:#8a949e}
#risk .rk-ackst.ok{color:#237a53}
#risk .rk-prj{font-size:11px;font-weight:700;background:#eef1f4;color:#4b5864;border-radius:5px;padding:1px 7px;margin-left:2px}
#risk .rk-crit{margin-top:10px}
#risk .rk-crit summary{font-size:13px;font-weight:600;color:#5a4636;padding:6px 0}
#risk .rk-crit p{font-size:12.5px;margin:6px 0!important;line-height:1.5}
#risk .rk-crit em{font-style:normal;font-weight:700}
#risk .rk-add summary{list-style:none}
#risk .rk-add summary::-webkit-details-marker{display:none}
#risk .rk-add[open] .rk-presets{padding:10px;background:var(--soft);border-radius:10px;margin:8px 0 2px}
#risk .rk-aibox{margin-top:10px;padding:12px 14px;background:#f4f7fb;border:1px solid #dbe5f0;border-radius:10px;font-size:13px;line-height:1.6}
#risk .rk-aibox ul{margin:4px 0 0;padding-left:18px}
#risk .rk-sug{margin:12px 0 0;padding:12px 14px;background:#fff7ec;border:1px solid #f3dcc0;border-radius:10px}
#risk .rk-pro{display:inline-block;font:800 10px/1 inherit;letter-spacing:.04em;color:#a8541c;background:#fdeadb;border:1px solid #f1cfb4;border-radius:5px;padding:3px 5px;margin-left:4px}
#risk .rk-planhint{margin-top:6px!important}
#risk .rk-prog{display:flex;align-items:center;gap:12px;flex:1;min-width:220px;font-size:13px}
#risk .rk-prog>div{flex:1;height:10px;background:#eef1f4;border-radius:5px;overflow:hidden;max-width:360px}
#risk .rk-prog i{display:block;height:100%;background:#237a53}
#risk .rk-stk{display:flex;height:30px;border-radius:7px;overflow:hidden;background:#eef1f4}
#risk .rk-stk i{display:grid;place-items:center;color:#fff;font:700 13px inherit;font-style:normal}
#risk .rk-bl{font-size:12px;color:var(--mute);margin:8px 0 4px!important}
#risk .rk-ul{margin:0;padding-left:18px;font-size:13.5px;line-height:1.8}
#risk .rk-ul .red{color:#c63a3a;font-weight:700}
#risk .rk-ul .ok{color:#237a53;font-weight:700}
#risk .rk-prev{width:100%;height:560px;border:1px solid var(--line);border-radius:10px;margin-top:12px;background:#fff}
#risk .rk-sub b{font-weight:700}
@media(max-width:900px){
  #risk .rk-top3,#risk .rk-ph-wrap,#risk .rk-ab{grid-template-columns:minmax(0,1fr)}
  #risk .rk-g3{grid-template-columns:repeat(2,minmax(0,1fr))}
  #risk .rk-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media(max-width:700px){
  #risk .rk-flow{gap:6px}
  #risk .rk-flow li+li::before{display:none}
  #risk .rk-node{flex-direction:column;justify-content:center;text-align:center;padding:8px 2px;gap:4px;min-height:64px}
  #risk .rk-node i{font-size:11.5px;word-break:keep-all}
  #risk .rk-node small{display:none}
  #risk .rk-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
  #risk .rk-k:last-child{grid-column:1/-1}
  #risk .rk-card{padding:14px}
  #risk .rk-itb{flex-direction:column}
  #risk .rk-thumb{width:100%;max-width:240px}
  #risk .rk-g3{width:100%}
  #risk .rk-s2{grid-column:1/-1}
  #risk .rk-nav .rk-btn{flex:1;white-space:normal;text-align:center}
  #risk .rk-ba{margin-left:0}
  #risk .rk-prev{height:420px}
}
`;

  window.addEventListener('saema:plan', () => { const h = $('rkPlanHint'); if (h) h.textContent = planHint(); if (step === 3 || step === 5) { try { render(); } catch (_) { /* 무시 */ } } });
  // 통합 검색(시작 화면)에 내 위험성 평가를 현장명·회사명 등으로 보여 줘요
  const searchRisk = async (q) => {
    const S = window.SAEMA_SEARCH; if (!S || !S.match) return [];
    let list = []; try { await Store.open(); list = await Store.list(); } catch (_) { return []; }
    return list.filter((m) => S.match(q, [m.site, m.project, m.company, m.work, m.assessor, m.people, m.date])).slice(0, 5)
      .map((m) => ({ t: (m.site || m.project || '(현장명 없음)') + (m.work ? ' · ' + m.work : ''), s: '위험성 평가', d: [m.company, m.project && m.project !== m.site ? m.project : '', '평가일 ' + (m.date || '-'), '위험요인 ' + m.n + '건'].filter(Boolean).join(' · '), h: '#risk', go: () => { if (window.SAEMA_RISK) window.SAEMA_RISK.open(m.id); } }));
  };
  const hookSearch = () => { if (window.SAEMA_SEARCH && window.SAEMA_SEARCH.add) window.SAEMA_SEARCH.add(searchRisk); };
  hookSearch();
  window.SAEMA_RISK = { analyze, newDoc, normalize, RULES, open: async (id) => { try { await Store.open(); await openDoc(id); } catch (_) { /* 무시 */ } }, recent: async (n) => { try { return (await Store.list()).slice(0, n || 3); } catch (_) { return []; } }, keepYears: KEEP_YEARS, expiryOf };
  const boot = () => { try { mount(); } catch (e) { console.error('risk init', e); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
