// 동의 화면 3D 모형: 둥글게 깎은 번개 + 궤도 1개 (빛 꼬리) (three.js)
// WebGL이 안 되면 아무것도 하지 않습니다.
export async function mountHero(box) {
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

  // 번개: 꼭짓점을 둥글게 깎은 외곽 + 두꺼운 둥근 모서리
  const P = [[0.2, 1.6], [-0.7, -0.08], [-0.08, -0.08], [-0.44, -1.6], [0.7, 0.3], [0.08, 0.3], [0.52, 1.6]];
  const shape = roundedShape(THREE, P, 0.16);
  const boltGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.17, bevelSize: 0.12, bevelSegments: 12, curveSegments: 12 });
  boltGeo.center(); boltGeo.computeVertexNormals();
  const boltMat = new THREE.MeshPhysicalMaterial({ color: 0xe9894e, metalness: 0.3, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15, sheen: 0.4, sheenColor: new THREE.Color(0xffd2b0), emissive: 0x9a3d10, emissiveIntensity: 0.16 });
  spin.add(new THREE.Mesh(boltGeo, boltMat));

  // 받침: 번개와 같은 주황 계열 유광 재질, 모서리를 둥글게 깎은 2단 원판
  const disc = (R, H, r) => { const pts = [new THREE.Vector2(0, -H / 2)]; const arc = (cx, cy, a0, a1) => { for (let i = 0; i <= 8; i++) { const a = a0 + (a1 - a0) * i / 8; pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r)); } };
    arc(R - r, -H / 2 + r, -Math.PI / 2, 0); arc(R - r, H / 2 - r, 0, Math.PI / 2); pts.push(new THREE.Vector2(0, H / 2)); return new THREE.LatheGeometry(pts, 96); };
  const topMat = new THREE.MeshPhysicalMaterial({ color: 0xf6c4a0, metalness: 0.25, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.18, sheen: 0.4, sheenColor: new THREE.Color(0xffe0c8) });
  const lowMat = new THREE.MeshPhysicalMaterial({ color: 0xe9894e, metalness: 0.3, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15, emissive: 0x9a3d10, emissiveIntensity: 0.12 });
  const top = new THREE.Mesh(disc(1.12, 0.26, 0.11), topMat); top.position.y = -2.12; root.add(top);
  const low = new THREE.Mesh(disc(1.34, 0.14, 0.06), lowMat); low.position.y = -2.3; root.add(low);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff9d5c });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.022, 12, 120), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = -1.985; root.add(ring);
  // 번개 아래 은은한 그림자
  const sc = document.createElement('canvas'); sc.width = sc.height = 128; const sg = sc.getContext('2d'), gr = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(150,60,15,0.35)'); gr.addColorStop(1, 'rgba(150,60,15,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -1.985; root.add(shadow);

  // 궤도 1개 (왼쪽 위 → 오른쪽 아래로 기운 링): 옅은 선 + 빛 꼬리를 끌며 도는 전자
  const R = 2.0, ARC = 2.2;
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xd9a27f, transparent: true, opacity: 0.32 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xff7a2e });
  const haloMat = new THREE.MeshBasicMaterial({ color: 0xffb27a, transparent: true, opacity: 0.3 });
  function trailGeo(r) {
    const g = new THREE.TorusGeometry(r, 0.032, 10, 140, ARC), n = g.attributes.position.count, col = new Float32Array(n * 4);
    const c0 = new THREE.Color(0xffc8a0), c1 = new THREE.Color(0xff6f1f), c = new THREE.Color();
    for (let j = 0, k = 0; j <= 10; j++) for (let i = 0; i <= 140; i++, k++) {
      const t = i / 140; c.copy(c0).lerp(c1, t);
      col.set([c.r, c.g, c.b, Math.pow(t, 1.8)], k * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    return g;
  }
  const trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const orbits = [-1].map((s, i) => {
    const outer = new THREE.Group(); outer.rotation.z = s * Math.PI / 4; outer.position.y = -0.05; root.add(outer);
    const inner = new THREE.Group(); inner.rotation.x = 1.12; outer.add(inner);
    inner.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.007, 6, 220), lineMat));
    const trail = new THREE.Mesh(trailGeo(R), trailMat); inner.add(trail);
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
    const z = Math.max(3.1 / TAN, 2.55 / (TAN * a)); // 위아래·좌우 모두 들어오게
    cam.position.set(0, 0.8, z); cam.lookAt(0, -0.2, 0); cam.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(() => { size(); if (!running) draw(0); }); ro.observe(box);

  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = true, running = false, last = 0, t = 0, tx = 0, ty = 0, mx = 0, my = 0;
  const io = new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); kick(); }); io.observe(box);
  document.addEventListener('visibilitychange', kick);
  box.addEventListener('pointermove', e => { const r = box.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - 0.5; my = (e.clientY - r.top) / r.height - 0.5; });
  box.addEventListener('pointerleave', () => { mx = my = 0; });

  function draw(dt) {
    t += dt;
    spin.rotation.y = still ? 0.5 : t * 0.65;
    spin.position.y = still ? 0 : Math.sin(t * 1.5) * 0.08;
    shadow.scale.setScalar(1 - spin.position.y * 1.2);
    tx += (my * 0.22 - tx) * 0.06; ty += (mx * 0.45 - ty) * 0.06;
    root.rotation.x = tx; root.rotation.y = ty;
    const pulse = still ? 0 : Math.sin(t * 2.2);
    ringMat.color.setHSL(0.065, 1, 0.62 + pulse * 0.06);
    glow.intensity = 5.5 + pulse * 1.5;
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
