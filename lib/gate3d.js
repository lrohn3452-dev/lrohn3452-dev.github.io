// 동의 화면 3D 모형: 위아래가 같은 모양으로 둥글게 깎은 번개 + 궤도 1개 + 바닥 그림자 (three.js)
// 번개는 정해진 각도로 고정하고 떠 있는 움직임만 줍니다. (마우스로 기울지 않음)
// opts.base: 'none'(그림자만, 기본) | 'glass' | 'holo' | 'outlet' | 'clay'  (시안 비교용)
// opts.orbit: 'both'(궤도선+빛 꼬리, 기본) | 'line'(궤도선+점) | 'trail'(빛 꼬리+점)  (시안 비교용)
export async function mountHero(box, opts = {}) {
  if (!box || box.dataset.hero) return;
  box.dataset.hero = '1';
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;
  const THREE = await import('./three/three.module.min.js');

  const canvas = document.createElement('canvas');
  canvas.className = 'hero3d';
  box.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
  const TAN = Math.tan(THREE.MathUtils.degToRad(16));

  scene.add(new THREE.HemisphereLight(0xfff5ec, 0xd9c4b2, 1.3));
  const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(3, 5, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffc49a, 1.6); rim.position.set(-4, 2, -3); scene.add(rim);
  const glow = new THREE.PointLight(0xff9a55, 6, 7, 2); glow.position.set(0, -0.4, 1.6); scene.add(glow);

  const root = new THREE.Group(); root.scale.setScalar(0.67); scene.add(root);
  const spin = new THREE.Group(); root.add(spin);

  // 번개: 위아래 끝이 같은 뾰족한 모양 (점대칭), 모든 꼭짓점을 같은 반지름으로 둥글게
  const P = [[0.46, 1.6], [-0.7, -0.1], [-0.08, -0.1], [-0.46, -1.6], [0.7, 0.1], [0.08, 0.1]];
  const boltGeo = new THREE.ExtrudeGeometry(roundedShape(THREE, P, 0.16), { depth: 0.26, bevelEnabled: true, bevelThickness: 0.17, bevelSize: 0.12, bevelSegments: 12, curveSegments: 12 });
  boltGeo.center(); boltGeo.computeVertexNormals();
  const boltMat = new THREE.MeshPhysicalMaterial({ color: 0xe9894e, metalness: 0.3, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15, sheen: 0.4, sheenColor: new THREE.Color(0xffd2b0), emissive: 0x9a3d10, emissiveIntensity: 0.16 });
  spin.add(new THREE.Mesh(boltGeo, boltMat));
  spin.rotation.y = 0.32; // 고정 각도
  spin.rotation.x = -0.045; // 카메라 쪽으로 살짝 세워 위·아래 끝이 화면에서 같은 크기로 보이게 (측정으로 맞춤)

  // 받침
  const kind = ['none', 'glass', 'holo', 'outlet', 'clay'].includes(opts.base) ? opts.base : 'none';
  const base = buildBase(THREE, root, kind);

  // 궤도 1개 (왼쪽 위 → 오른쪽 아래로 기운 링): 옅은 선 + 빛 꼬리를 끌며 도는 전자
  const R = 2.0, ARC = 2.2;
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xd9a27f, transparent: true, opacity: 0.32 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xff7a2e });
  const haloMat = new THREE.MeshBasicMaterial({ color: 0xffb27a, transparent: true, opacity: 0.3 });
  const trailGeo = r => {
    const g = new THREE.TorusGeometry(r, 0.032, 10, 140, ARC), n = g.attributes.position.count, col = new Float32Array(n * 4);
    const c0 = new THREE.Color(0xffc8a0), c1 = new THREE.Color(0xff6f1f), c = new THREE.Color();
    for (let j = 0, k = 0; j <= 10; j++) for (let i = 0; i <= 140; i++, k++) { const t = i / 140; c.copy(c0).lerp(c1, t); col.set([c.r, c.g, c.b, Math.pow(t, 1.8)], k * 4); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4)); return g;
  };
  const trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const orbits = [-1].map((s, i) => {
    const outer = new THREE.Group(); outer.rotation.z = s * Math.PI / 4; outer.position.y = -0.05; root.add(outer);
    const inner = new THREE.Group(); inner.rotation.x = 1.12; outer.add(inner);
    const style = ['line', 'trail'].includes(opts.orbit) ? opts.orbit : 'both';
    if (style !== 'trail') inner.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.007, 6, 220), lineMat));
    const trail = new THREE.Mesh(trailGeo(R), trailMat); trail.visible = style !== 'line'; inner.add(trail);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 18), headMat); inner.add(dot);
    dot.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 18), haloMat));
    return { dot, trail, speed: 1.25, phase: i * Math.PI };
  });

  // 크기
  let W = 0, H = 0;
  function size() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; renderer.setSize(w, h, false);
    const a = w / h; cam.aspect = a;
    const z = Math.max(3.1 / TAN, 2.55 / (TAN * a)) / (opts.zoom > 0 ? opts.zoom : 1); // opts.zoom: 화면 안 번개 크기 배율
    cam.position.set(0, 0.8, z); cam.lookAt(0, -0.2, 0); cam.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(() => { size(); if (!running) draw(0); }); ro.observe(box);

  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = true, running = false, last = 0, t = 0;
  const io = new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); kick(); }); io.observe(box);
  document.addEventListener('visibilitychange', kick);

  function draw(dt) {
    t += dt;
    const lift = still ? 0 : Math.sin(t * 1.4) * 0.12; // 둥둥 떠 있는 움직임만
    spin.position.y = lift;
    const pulse = still ? 0 : Math.sin(t * 2.2);
    glow.intensity = 5.5 + pulse * 1.5;
    base.update(still ? 0 : t, pulse, lift);
    for (const o of orbits) { const a = o.phase + (still ? 0.6 : t * o.speed); o.dot.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); o.trail.rotation.z = a - ARC; }
    renderer.render(scene, cam);
  }
  function frame(now) {
    if (!running) return;
    if (!visible || document.hidden || still) { running = false; return; }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    draw(dt); requestAnimationFrame(frame);
  }
  function kick() {
    size();
    if (still) { draw(0); return; }
    if (running || !visible || document.hidden) return;
    running = true; last = 0; requestAnimationFrame(frame);
  }
  size(); draw(0);
  box.classList.add('hero-on');
  kick();
}

/* ---------- 받침 4종 ---------- */
function buildBase(THREE, root, kind) {
  const Y = -2.05; // 받침 윗면 높이
  const g = new THREE.Group(); root.add(g);
  // 둥근 모서리 원판 (Lathe)
  const disc = (Rr, Hh, r) => {
    const pts = [new THREE.Vector2(0, -Hh / 2)];
    const arc = (cx, cy, a0, a1) => { for (let i = 0; i <= 8; i++) { const a = a0 + (a1 - a0) * i / 8; pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r)); } };
    arc(Rr - r, -Hh / 2 + r, -Math.PI / 2, 0); arc(Rr - r, Hh / 2 - r, 0, Math.PI / 2); pts.push(new THREE.Vector2(0, Hh / 2));
    return new THREE.LatheGeometry(pts, 96);
  };
  const radial = (inner, outer) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, inner); gr.addColorStop(1, outer); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };
  const flat = (size, tex, y, opacity = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = y; g.add(m); return m; };
  const shadowTex = radial('rgba(150,60,15,0.32)', 'rgba(150,60,15,0)');
  let shadow, update = () => {};

  if (kind === 'none') {
    // 받침 없음: 바닥에 부드러운 그림자만 (번개가 떠오르면 작고 옅어짐)
    flat(2.4, radial('rgba(255,170,120,0.22)', 'rgba(255,170,120,0)'), Y - 0.01);
    shadow = flat(1.5, radial('rgba(140,58,18,0.34)', 'rgba(140,58,18,0)'), Y);
  } else if (kind === 'glass') {
    // 유리 원판: 반투명 유리 + 안쪽에 은은한 주황 빛
    const glass = new THREE.Mesh(disc(1.2, 0.22, 0.1), new THREE.MeshPhysicalMaterial({ color: 0xfff1e6, roughness: 0.12, metalness: 0, transmission: 0.92, thickness: 0.6, ior: 1.45, clearcoat: 1, transparent: true, opacity: 0.9 }));
    glass.position.y = Y - 0.11; g.add(glass);
    const inner = flat(2.0, radial('rgba(255,140,70,0.55)', 'rgba(255,140,70,0)'), Y - 0.12);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.018, 10, 140), new THREE.MeshBasicMaterial({ color: 0xffa36a, transparent: true, opacity: 0.8 }));
    edge.rotation.x = Math.PI / 2; edge.position.y = Y - 0.02; g.add(edge);
    shadow = flat(1.3, shadowTex, Y + 0.005);
    update = (t, p) => { inner.material.opacity = 0.75 + p * 0.25; };
  } else if (kind === 'holo') {
    // 빛 파동 패드: 바닥에 퍼져 나가는 빛 고리 (단단한 판 없음)
    flat(2.6, radial('rgba(255,150,90,0.45)', 'rgba(255,150,90,0)'), Y);
    const rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.97, 1.0, 120), new THREE.MeshBasicMaterial({ color: 0xff8a45, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.y = Y + 0.01; g.add(m); return m; });
    const core = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.46, 96), new THREE.MeshBasicMaterial({ color: 0xff7a2e, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    core.rotation.x = -Math.PI / 2; core.position.y = Y + 0.012; g.add(core);
    shadow = flat(1.2, shadowTex, Y + 0.005);
    update = t => { rings.forEach((m, i) => { const k = (t * 0.35 + i / 3) % 1; m.scale.setScalar(0.45 + k * 0.85); m.material.opacity = (1 - k) * 0.75; }); };
    update(0.4);
  } else if (kind === 'outlet') {
    // 콘센트 받침: 둥근 콘센트 면 (구멍 2개 + 접지 단자), 번개가 꽂히듯 떠 있음
    const plate = new THREE.Mesh(disc(1.2, 0.3, 0.14), new THREE.MeshPhysicalMaterial({ color: 0xfffaf4, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.2 }));
    plate.position.y = Y - 0.15; g.add(plate);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.02, 96), new THREE.MeshStandardMaterial({ color: 0xf3e6da, roughness: 0.6 }));
    well.position.y = Y + 0.001; g.add(well);
    const wellRim = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.025, 10, 120), new THREE.MeshPhysicalMaterial({ color: 0xe9894e, roughness: 0.3, clearcoat: 1 }));
    wellRim.rotation.x = Math.PI / 2; wellRim.position.y = Y + 0.01; g.add(wellRim);
    const holeMat = new THREE.MeshStandardMaterial({ color: 0x5a3a28, roughness: 0.9 });
    [-0.3, 0.3].forEach(x => { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 32), holeMat); h.position.set(x, Y + 0.014, 0); g.add(h); });
    const clipMat = new THREE.MeshPhysicalMaterial({ color: 0xd9a27f, metalness: 0.7, roughness: 0.3 });
    [-0.62, 0.62].forEach(z => { const c = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.07), clipMat); c.position.set(0, Y + 0.03, z); g.add(c); });
    shadow = flat(1.1, shadowTex, Y + 0.02);
  } else {
    // 말랑한 원판: 번개와 같은 둥근 느낌의 무광 원판 + 윗면 빛 고리
    const puck = new THREE.Mesh(disc(1.08, 0.42, 0.2), new THREE.MeshPhysicalMaterial({ color: 0xf8d3b8, roughness: 0.75, sheen: 0.6, sheenColor: new THREE.Color(0xffe6d4) }));
    puck.position.y = Y - 0.21; g.add(puck);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.02, 10, 120), new THREE.MeshBasicMaterial({ color: 0xff9d5c }));
    ring.rotation.x = Math.PI / 2; ring.position.y = Y + 0.005; g.add(ring);
    shadow = flat(1.3, shadowTex, Y + 0.006);
    update = (t, p) => { ring.material.color.setHSL(0.065, 1, 0.62 + p * 0.06); };
  }
  return { update(t, p, lift) { shadow.scale.setScalar(1 - lift * 1.1); shadow.material.opacity = Math.min(1, 1 - lift * 1.5); update(t, p); } };
}

// 다각형 꼭짓점을 반지름 r로 둥글게
function roundedShape(THREE, P, r) {
  const n = P.length, s = new THREE.Shape();
  const pt = i => P[(i + n) % n];
  const cut = (p, q, d) => { const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy); const k = Math.min(d, L * 0.45) / L; return [p[0] + dx * k, p[1] + dy * k]; };
  for (let i = 0; i < n; i++) {
    const p = pt(i), a = cut(p, pt(i - 1), r), b = cut(p, pt(i + 1), r);
    if (i === 0) s.moveTo(a[0], a[1]); else s.lineTo(a[0], a[1]);
    s.quadraticCurveTo(p[0], p[1], b[0], b[1]);
  }
  s.closePath();
  return s;
}
