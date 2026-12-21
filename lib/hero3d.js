// 시작 화면 3D 아이콘: 번개 + 받침 + 전자 궤도 (three.js)
// WebGL이 안 되면 아무것도 하지 않고 기존 그림을 그대로 둡니다.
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
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  cam.position.set(0, 0.9, 9.0);
  cam.lookAt(0, -0.35, 0);

  scene.add(new THREE.HemisphereLight(0xfff4ea, 0xd8c2ae, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffc69e, 1.4); rim.position.set(-4, 2, -3); scene.add(rim);
  const glow = new THREE.PointLight(0xff9a55, 6, 6, 2); glow.position.set(0, -0.6, 1.2); scene.add(glow);

  const root = new THREE.Group(); scene.add(root);
  const spin = new THREE.Group(); root.add(spin);

  // 번개
  const P = [[0.12, 1.45], [-0.62, -0.12], [-0.06, -0.12], [-0.36, -1.45], [0.62, 0.22], [0.06, 0.22], [0.44, 1.45]];
  const shape = new THREE.Shape(); P.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y))); shape.closePath();
  const boltGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.07, bevelSegments: 5, curveSegments: 4 });
  boltGeo.center();
  const boltMat = new THREE.MeshPhysicalMaterial({ color: 0xe8874c, metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.2, emissive: 0x9a3d10, emissiveIntensity: 0.18 });
  const bolt = new THREE.Mesh(boltGeo, boltMat); spin.add(bolt);

  // 받침 (배전반 명판 느낌의 원형 단)
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xfffaf5, roughness: 0.55, metalness: 0.05 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.28, 0.2, 72), baseMat); base.position.y = -2.0; root.add(base);
  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.4, 0.08, 72), new THREE.MeshStandardMaterial({ color: 0xf1e3d6, roughness: 0.7 })); base2.position.y = -2.13; root.add(base2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff9d5c });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.025, 12, 96), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = -1.89; root.add(ring);

  // 전자 궤도
  const orbitMat = new THREE.MeshBasicMaterial({ color: 0xd9a27f, transparent: true, opacity: 0.55 });
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xff8a3d });
  const orbits = [[1.25, 0.55, 1.6], [1.95, -0.6, -1.15], [1.55, 0.1, 0.9]].map(([rx, rz, speed], i) => {
    const g = new THREE.Group(); g.rotation.set(rx, 0, rz); root.add(g);
    const r = 1.62 + i * 0.12;
    g.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.011, 8, 160), orbitMat));
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 16), dotMat); g.add(dot);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 16), new THREE.MeshBasicMaterial({ color: 0xffb27a, transparent: true, opacity: 0.25 })); dot.add(halo);
    return { r, dot, speed, phase: i * 2.1 };
  });

  // 크기·표시 상태
  let W = 0, H = 0;
  function size() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; renderer.setSize(w, h, false); cam.aspect = w / h;
    cam.position.z = w / h < 0.9 ? 10.4 : 9.0; cam.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(() => { size(); if (!running) draw(0); }); ro.observe(box);

  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = true, running = false, last = 0, t = 0, tx = 0, ty = 0, mx = 0, my = 0;
  const io = new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); kick(); }); io.observe(box);
  document.addEventListener('visibilitychange', kick);
  const host = box.closest('.welcome') || box;
  host.addEventListener('pointermove', e => { const r = host.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - 0.5; my = (e.clientY - r.top) / r.height - 0.5; });
  host.addEventListener('pointerleave', () => { mx = my = 0; });

  function draw(dt) {
    t += dt;
    spin.rotation.y = still ? 0.55 : t * 0.7;
    spin.position.y = still ? 0 : Math.sin(t * 1.6) * 0.09;
    tx += (my * 0.25 - tx) * 0.06; ty += (mx * 0.5 - ty) * 0.06;
    root.rotation.x = tx; root.rotation.y = ty;
    ringMat.color.setHSL(0.065, 1, 0.62 + (still ? 0 : Math.sin(t * 2.4) * 0.06));
    glow.intensity = 5 + (still ? 0 : Math.sin(t * 2.4) * 1.5);
    for (const o of orbits) { const a = o.phase + (still ? 0 : t * o.speed); o.dot.position.set(Math.cos(a) * o.r, Math.sin(a) * o.r, 0); }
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
