// SAEMA-I KEC-based Electrical Engineering Calculation Engine
// 참고용 계산 모듈: 최종 설계·시공 판단은 전기기술사/감리자 등 전문가 확인이 필요합니다.
(function (root) {
  const SQRT3 = 1.7320508;

  // F-CV / CV 대표 허용전류 근사표 (기중/전선관 대표 참고값, 주위온도 30℃ 기준 보수적 값)
  const CABLE_TABLE = [
    { mm2: 1.5, ampacity: 15, note: '전등·제어회로용(KEC 232 최소 굵기 확인)' },
    { mm2: 2.5, ampacity: 21, note: '일반 전열·콘센트 분기회로' },
    { mm2: 4, ampacity: 28, note: '분기·소형 동력회로' },
    { mm2: 6, ampacity: 36, note: '단상 대용량·소형 3상 분전' },
    { mm2: 10, ampacity: 50, note: '소규모 간선/분전반' },
    { mm2: 16, ampacity: 68, note: '일반 간선(접지선 굵기 병행 검토)' },
    { mm2: 25, ampacity: 89, note: '중형 간선/동력' },
    { mm2: 35, ampacity: 110, note: '중형 간선' },
    { mm2: 50, ampacity: 134, note: '대형 간선' },
    { mm2: 70, ampacity: 171, note: '대형 간선' },
    { mm2: 95, ampacity: 207, note: '고부하 간선' },
    { mm2: 120, ampacity: 239, note: '고부하 간선' },
    { mm2: 150, ampacity: 272, note: '특대 간선(병렬포설 검토)' },
    { mm2: 185, ampacity: 310, note: '특대 간선(병렬포설 검토)' },
    { mm2: 240, ampacity: 364, note: '특대 간선(병렬포설 검토)' },
  ];

  const BREAKERS = [15, 20, 30, 40, 50, 60, 75, 100, 125, 150, 175, 200, 225, 250, 300, 400];

  function calcElectrical({ phase = '3', voltage = 380, powerKw = 15, powerFactor = 0.85, lengthM = 30, maxDropPct = 3 }) {
    const V = Math.max(10, Number(voltage) || 220);
    const P = Math.max(0.1, Number(powerKw) || 1) * 1000;
    const pf = Math.min(1, Math.max(0.4, Number(powerFactor) || 0.85));
    const L = Math.max(1, Number(lengthM) || 10);
    const limitPct = Math.min(10, Math.max(1, Number(maxDropPct) || 3));
    const isThree = String(phase) === '3';

    // 부하전류 I
    const current = isThree ? P / (SQRT3 * V * pf) : P / (V * pf);
    // 설계 안전율 1.25 반영
    const designCurrent = current * 1.25;

    // 차단기 선정 (설계전류 이상 최소 정격)
    const breakerA = BREAKERS.find((a) => a >= designCurrent) || Math.ceil(designCurrent / 50) * 50;

    // 전압강하 공식 근사 (구리 도전율 기준: 단상 35.6*L*I/(1000*V), 3상 30.8*L*I/(1000*V))
    const factor = isThree ? 30.8 : 35.6;
    const calcDropV = (mm2) => (factor * L * current) / (1000 * mm2);

    // 허용전류(차단기 정격 이상 권장) + 전압강하 제한을 모두 만족하는 최소 케이블 선정
    let selected = CABLE_TABLE[CABLE_TABLE.length - 1];
    for (const c of CABLE_TABLE) {
      const dropPct = (calcDropV(c.mm2) / V) * 100;
      if (c.ampacity >= designCurrent && dropPct <= limitPct) {
        selected = c;
        break;
      }
    }

    const dropV = calcDropV(selected.mm2);
    const dropPct = (dropV / V) * 100;
    const groundMm2 = selected.mm2 <= 16 ? selected.mm2 : selected.mm2 <= 35 ? 16 : Math.max(25, Math.round(selected.mm2 / 2));

    const warnings = [];
    if (dropPct > limitPct) {
      warnings.push(`단일 ${selected.mm2}㎟로도 전압강하(${dropPct.toFixed(2)}%)가 허용치(${limitPct}%)를 초과합니다. 병렬 포설 또는 승압 검토가 필요합니다.`);
    }
    if (breakerA > selected.ampacity) {
      warnings.push(`차단기 정격(${breakerA}A)이 전선 참고 허용전류(${selected.ampacity}A)보다 큽니다. 포설 조건·보정계수를 반영해 한 단계 상향하세요.`);
    }
    if (designCurrent > 250) {
      warnings.push('고전류 구간입니다. 단락전류·열적/기계적 강도 및 특고압 수변전 보호협조 검토가 필수입니다.');
    }

    return {
      phase: isThree ? '3상' : '단상',
      voltage: V,
      powerKw: Number(powerKw),
      powerFactor: pf,
      lengthM: L,
      maxDropPct: limitPct,
      currentA: round2(current),
      designCurrentA: round2(designCurrent),
      breakerA,
      cableMm2: selected.mm2,
      cableAmpacity: selected.ampacity,
      cableNote: selected.note,
      groundMm2,
      dropV: round2(dropV),
      dropPct: round2(dropPct),
      dropOk: dropPct <= limitPct,
      warnings,
      refs: [
        'KEC 120 / 232 (전선 굵기 및 허용전류 산정 원칙)',
        'KEC 142 (접지시스템 및 보호도체 최소 굵기 검토)',
        'KEC 212 (과전류·누전차단기 보호협조)',
        '전기설비기술기준 제20조(저압 전선로 전압강하 권고)',
      ],
      disclaimer: '참고용 간이 산출치(주위온도 30℃, 구리 도체 근사)입니다. 실제 시공 시 포설방법(A1~G)·온도·집합 보정계수 및 단락용량을 반드시 반영하세요.',
    };
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  root.SAEMA_KEC = { calcElectrical, CABLE_TABLE, BREAKERS };
})(typeof window !== 'undefined' ? window : globalThis);
