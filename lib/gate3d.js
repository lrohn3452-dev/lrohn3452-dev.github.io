// 동의 화면 3D 모형: 둥글게 깎은 번개 + X자로 교차하는 궤도 링 2개 (three.js)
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

  const root = new THREE.Group(); scene.add(root);
  const spin = new THREE.Group(); root.add(spin);

  // 번개: 꼭짓점을 둥글게 깎은 외곽 + 두꺼운 둥근 모서리
  const P = [[0.2, 1.6], [-0.7, -0.08], [-0.08, -0.08], [-0.44, -1.6], [0.7, 0.3], [0.08, 0.3], [0.52, 1.6]];
  const shape = roundedShape(THREE, P, 0.16);
  const boltGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.17, bevelSize: 0.12, bevelSegments: 12, curveSegments: 12 });
  boltGeo.center(); boltGeo.computeVertexNormals();
  const boltMat = new THREE.MeshPhysicalMaterial({ color: 0xe9894e, metalness: 0.3, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15, sheen: 0.4, sheenColor: new THREE.Color(0xffd2b0), emissive: 0x9a3d10, emissiveIntensity: 0.16 });
  spin.add(new THREE.Mesh(boltGeo, boltMat));

  // 받침
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.24, 0.2, 80), new THREE.MeshStandardMaterial({ color: 0xfffaf5, roughness: 0.5, metalness: 0.05 }));
  base.position.y = -2.15; root.add(base);
  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.38, 0.08, 80), new THREE.MeshStandardMaterial({ color: 0xf0e1d3, roughness: 0.7 }));
  base2.position.y = -2.28; root.add(base2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff9d5c });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.024, 12, 120), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = -2.04; root.add(ring);

  // 궤도 링 2개: 앞에서 보면 X자로 교차
  const orbitMat = new THREE.MeshStandardMaterial({ color: 0xe4a479, roughness: 0.4, metalness: 0.2, emissive: 0xb8622c, emissiveIntensity: 0.25 });
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xff8a3d });
  const haloMat = new THREE.MeshBasicMaterial({ color: 0xffb27a, transparent: true, opacity: 0.28 });
  const R = 2.05;
  const orbits = [1, -1].map((s, i) => {
    const outer = new THREE.Group(); outer.rotation.z = s * Math.PI / 4; outer.position.y = -0.05; root.add(outer);
    const inner = new THREE.Group(); inner.rotation.x = 1.32; outer.add(inner);
    inner.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.022, 12, 200), orbitMat));
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 18), dotMat); inner.add(dot);
    dot.add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 18), haloMat));
    return { dot, speed: 1.15 * s, phase: i * Math.PI };
  });

  // 크기
  let W = 0, H = 0;
  function size() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; renderer.setSize(w, h, false);
    const a = w / h; cam.aspect = a;
    const z = Math.max(2.75 / TAN, 2.55 / (TAN * a)); // 위아래·좌우 모두 들어오게
    cam.position.set(0, 0.8, z); cam.lookAt(0, -0.3, 0); cam.updateProjectionMatrix();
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
    tx += (my * 0.22 - tx) * 0.06; ty += (mx * 0.45 - ty) * 0.06;
    root.rotation.x = tx; root.rotation.y = ty;
    const pulse = still ? 0 : Math.sin(t * 2.2);
    ringMat.color.setHSL(0.065, 1, 0.62 + pulse * 0.06);
    glow.intensity = 5.5 + pulse * 1.5;
    for (const o of orbits) { const a = o.phase + (still ? 0.6 : t * o.speed); o.dot.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); }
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
