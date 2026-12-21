/* Interactive gear-train assembly rendered with Three.js (r160, UMD build).
   28T and 16T spur gears, module 2.5 (1 unit = 10 mm), 55 mm centre distance.
   Modes: spin, exploded view, wireframe, dimensions. Input rpm slider drives the 28T gear. */
(function () {
  'use strict';
  const canvas = document.getElementById('gl');
  const root = document.documentElement;
  if (!window.THREE || !canvas) { root.classList.add('no-gl'); return; }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) { root.classList.add('no-gl'); return; }

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mqSmall = matchMedia('(max-width: 900px)');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mqSmall.matches ? 1.5 : 2));
  renderer.setClearColor(0x060d12, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x060d12, 30, 72);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- studio environment for metal reflections ---------- */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.BoxGeometry(40, 40, 40), new THREE.MeshBasicMaterial({ color: 0x0a141c, side: THREE.BackSide })));
  const softbox = (w, h, hex, k, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
  };
  softbox(18, 5, 0xffffff, 5, 0, 16, 2);
  softbox(5, 12, 0xa9d4ff, 3, -17, 5, 6);
  softbox(5, 12, 0xffe0c2, 2.2, 17, 4, -6);
  softbox(24, 2.5, 0x4aa8ff, 2.5, 0, 1, -18);
  scene.environment = pmrem.fromScene(env, 0.03).texture;

  /* ---------- lights ---------- */
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(7, 14, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x4aa8ff, 1.6); rim.position.set(-9, 5, -9); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0x9fc6e0, 0x060d12, 0.35));

  /* ---------- CAD grid floor + shadow catcher ---------- */
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.ShaderMaterial({
    uniforms: { uBg: { value: new THREE.Vector3(6 / 255, 13 / 255, 18 / 255) } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `
      uniform vec3 uBg; varying vec3 vW;
      float grid(vec2 p, float s){ vec2 q = p/s; vec2 d = abs(fract(q-0.5)-0.5)/fwidth(q); return 1.0-clamp(min(d.x,d.y),0.0,1.0); }
      void main(){
        vec2 p = vW.xz; float r = length(p);
        float fade = 1.0 - smoothstep(9.0, 34.0, r);
        vec3 c = uBg + vec3(0.02,0.045,0.06)*(1.0 - smoothstep(0.0, 26.0, r));
        c += vec3(0.10,0.20,0.26) * grid(p, 1.0) * 0.45 * fade;
        c += vec3(0.16,0.34,0.46) * grid(p, 5.0) * 0.7 * fade;
        float ax = 1.0 - clamp(abs(p.y)/fwidth(p.y)/1.3, 0.0, 1.0);
        float az = 1.0 - clamp(abs(p.x)/fwidth(p.x)/1.3, 0.0, 1.0);
        c += vec3(1.0,0.42,0.32)*ax*0.4*fade + vec3(0.3,0.66,1.0)*az*0.4*fade;
        gl_FragColor = vec4(c, 1.0);
      }`,
    extensions: { derivatives: true }
  }));
  grid.rotation.x = -Math.PI / 2;
  scene.add(grid);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), new THREE.ShadowMaterial({ opacity: 0.55 }));
  catcher.rotation.x = -Math.PI / 2; catcher.position.y = 0.004; catcher.receiveShadow = true;
  scene.add(catcher);

  /* ---------- geometry ---------- */
  const MOD = 0.25;                       // module 2.5 mm
  function gearGeo(teeth, width, bore, holes) {
    const rp = MOD * teeth / 2, ra = rp + MOD, rf = rp - 1.25 * MOD, step = Math.PI * 2 / teeth;
    const s = new THREE.Shape();
    let first = true;
    const add = (r, a) => { const x = r * Math.cos(a), y = r * Math.sin(a); if (first) { s.moveTo(x, y); first = false; } else s.lineTo(x, y); };
    for (let i = 0; i < teeth; i++) {
      const a = i * step;
      add(rf, a - step * 0.5); add(rf, a - step * 0.36);
      add(rf + (rp - rf) * 0.5, a - step * 0.29); add(rp, a - step * 0.245);
      add(rp + (ra - rp) * 0.6, a - step * 0.18); add(ra, a - step * 0.11);
      add(ra, a + step * 0.11); add(rp + (ra - rp) * 0.6, a + step * 0.18);
      add(rp, a + step * 0.245); add(rf + (rp - rf) * 0.5, a + step * 0.29);
      add(rf, a + step * 0.36);
    }
    s.closePath();
    const b = new THREE.Path(); b.absarc(0, 0, bore, 0, Math.PI * 2, true); s.holes.push(b);
    if (holes) {
      const rc = bore + (rf - bore) * 0.5, hr = (rf - bore) * 0.5 * 0.6;
      for (let k = 0; k < holes; k++) {
        const a = (k + 0.5) / holes * Math.PI * 2;
        const h = new THREE.Path(); h.absarc(rc * Math.cos(a), rc * Math.sin(a), hr, 0, Math.PI * 2, true); s.holes.push(h);
      }
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2, curveSegments: 32 });
    g.rotateX(-Math.PI / 2);              // extrude along +y; shape angle == rotation.y
    return g;
  }
  function roundRect(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  /* ---------- materials ---------- */
  const mat = o => new THREE.MeshStandardMaterial(Object.assign({ transparent: true, envMapIntensity: 1.2 }, o));
  const M = {
    steel: mat({ color: 0xc9d2da, metalness: 1, roughness: 0.27 }),
    blue: mat({ color: 0x3c7ef0, metalness: 0.8, roughness: 0.3 }),
    chrome: mat({ color: 0xe4ebf0, metalness: 1, roughness: 0.2, envMapIntensity: 1.8 }),
    plate: mat({ color: 0x10171d, metalness: 0.65, roughness: 0.42 }),
    dark: mat({ color: 0x5d6a75, metalness: 0.95, roughness: 0.35 })
  };
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x7cc4ff, transparent: true, opacity: 0.12, depthWrite: false });

  /* ---------- assembly ---------- */
  const BIG_X = -2.75, SMALL_X = 2.75, PLATE_TOP = 0.6, GEAR_Y = 1.2, GEAR_W = 1.2;
  const parts = [];
  function part(geo, material, x, y, z, exY) {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = true; m.receiveShadow = true;
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat));
    m.position.set(x, y, z);
    scene.add(m);
    parts.push({ m, y, exY });
    return m;
  }
  const plateGeo = new THREE.ExtrudeGeometry(roundRect(15, 9, 0.8), { depth: 0.5, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 });
  plateGeo.rotateX(-Math.PI / 2);
  part(plateGeo, M.plate, 0, 0.05, 0, 0);
  part(new THREE.CylinderGeometry(1.05, 1.1, 0.55, 48), M.dark, BIG_X, PLATE_TOP + 0.275, 0, 0.6);
  part(new THREE.CylinderGeometry(0.85, 0.9, 0.55, 48), M.dark, SMALL_X, PLATE_TOP + 0.275, 0, 0.6);
  const bigGear = part(gearGeo(28, GEAR_W, 0.62, 6), M.steel, BIG_X, GEAR_Y, 0, 3.4);
  const smallGear = part(gearGeo(16, GEAR_W, 0.52, 0), M.blue, SMALL_X, GEAR_Y, 0, 2.2);
  part(new THREE.CylinderGeometry(0.6, 0.6, 3.4, 48), M.chrome, BIG_X, PLATE_TOP + 1.7, 0, 1.6);
  part(new THREE.CylinderGeometry(0.5, 0.5, 3.0, 48), M.chrome, SMALL_X, PLATE_TOP + 1.5, 0, 1.2);
  [[-6.6, -3.6], [6.6, -3.6], [-6.6, 3.6], [6.6, 3.6]].forEach(([x, z]) =>
    part(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 6), M.dark, x, PLATE_TOP + 0.12, z, 0.9));

  /* dimension line between the shaft axes */
  const dimPos = new Float32Array(6 * 2 * 3);
  const dimGeo = new THREE.BufferGeometry(); dimGeo.setAttribute('position', new THREE.BufferAttribute(dimPos, 3));
  const dimMat = new THREE.LineBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 1, depthTest: false });
  const dims = new THREE.LineSegments(dimGeo, dimMat); dims.renderOrder = 5; dims.frustumCulled = false;
  scene.add(dims);
  function setSeg(i, a, b) { dimPos.set([a[0], a[1], a[2], b[0], b[1], b[2]], i * 6); }

  /* floating dust */
  const PN = mqSmall.matches ? 160 : 320, pPos = new Float32Array(PN * 3);
  let seed = 828; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < PN; i++) { pPos[i * 3] = (rnd() - 0.5) * 40; pPos[i * 3 + 1] = rnd() * 14; pPos[i * 3 + 2] = (rnd() - 0.5) * 40; }
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: renderer.getPixelRatio() } },
    vertexShader: `uniform float uTime, uPx; varying float vA;
      void main(){ vec3 p = position; p.y = mod(p.y + uTime*0.25, 14.0);
        vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;
        gl_PointSize = uPx * 60.0 / -mv.z; vA = smoothstep(0.0,2.0,p.y) * (1.0 - smoothstep(10.0,14.0,p.y)); }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(0.55,0.82,1.0, smoothstep(0.5,0.0,d)*vA*0.45); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  scene.add(new THREE.Points(pGeo, pMat));

  /* ---------- HTML dimension labels ---------- */
  const labelBox = document.getElementById('labels');
  const hudEl = document.querySelector('.hud');
  const copyEl = document.querySelector('.hero-copy');
  const labels = [];
  function makeLabel(value, text, anchor) {
    if (!labelBox) return;
    const el = document.createElement('div'); el.className = 'tag';
    const b = document.createElement('b'); b.textContent = value;
    const s = document.createElement('span'); s.textContent = text;
    el.append(b, s); labelBox.appendChild(el);
    labels.push({ el, anchor, v: new THREE.Vector3() });
  }
  makeLabel('Ø70.00 PCD', '28T・m2.5', () => [BIG_X - 2.3, bigGear.position.y + GEAR_W, 2.7]);
  makeLabel('Ø40.00 PCD', '16T・m2.5', () => [SMALL_X + 1.3, smallGear.position.y + GEAR_W, 1.7]);
  makeLabel('55.00 mm', '中心距離', () => [0, dimY + 0.15, 0]);

  /* ---------- controls ---------- */
  const state = { spin: !reduce, explode: false, wire: false, dims: true };
  const mix = { explode: 0, wire: 0, dims: 1 };
  document.querySelectorAll('.tg[data-mode]').forEach(btn => {
    const k = btn.dataset.mode;
    btn.setAttribute('aria-pressed', String(state[k]));
    btn.addEventListener('click', () => {
      state[k] = !state[k];
      btn.setAttribute('aria-pressed', String(state[k]));
    });
  });
  const rpmEl = document.getElementById('rpm');
  const rpmIn = document.getElementById('rpmIn'), rpmOut = document.getElementById('rpmOut');
  let rpm = rpmEl ? parseFloat(rpmEl.value) : 8;
  const RATIO = 28 / 16;
  const showRpm = () => {
    if (rpmIn) rpmIn.textContent = rpm.toFixed(1) + ' rpm';
    if (rpmOut) rpmOut.textContent = (rpm * RATIO).toFixed(1) + ' rpm';
  };
  if (rpmEl) rpmEl.addEventListener('input', () => { rpm = parseFloat(rpmEl.value) || 0; showRpm(); });
  showRpm();

  /* drag to orbit (mouse, in the empty part of the hero) + gentle parallax */
  const hero = document.querySelector('.hero');
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  let drag = null, dTheta = 0, dPhi = 0;
  if (hero) hero.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (e.target.closest('a,button,input,label,.hud,.hero-copy')) return;
    drag = { x: e.clientX, y: e.clientY }; hero.classList.add('drag'); e.preventDefault();
  });
  addEventListener('pointermove', e => {
    mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1;
    if (!drag) return;
    dTheta -= (e.clientX - drag.x) * 0.006;
    dPhi = clamp(dPhi - (e.clientY - drag.y) * 0.004, -0.55, 0.4);
    drag.x = e.clientX; drag.y = e.clientY;
  }, { passive: true });
  addEventListener('pointerup', () => { drag = null; if (hero) hero.classList.remove('drag'); });

  /* ---------- resize ---------- */
  let W = 0, H = 0;
  function resize() {
    W = innerWidth; H = innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);

  /* ---------- loop ---------- */
  const clock = new THREE.Clock();
  const target = new THREE.Vector3();
  const proj = new THREE.Vector3();
  let t = 0, ang = 0, sp = 0, shift = 1, dimY = 4.5;

  function frame() {
    requestAnimationFrame(frame);
    if (document.hidden) { clock.getDelta(); return; }
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!reduce) t += dt;
    pMat.uniforms.uTime.value = t;

    const k = reduce ? 1 : Math.min(1, dt * 3.2);
    mix.explode = lerp(mix.explode, state.explode ? 1 : 0, k);
    mix.wire = lerp(mix.wire, state.wire ? 1 : 0, k * 1.4);
    mix.dims = lerp(mix.dims, state.dims ? 1 : 0, k * 1.6);

    // gears mesh: 16T turns 28/16 as fast, opposite way, offset half a tooth
    if (state.spin) ang += rpm / 60 * Math.PI * 2 * dt;
    bigGear.rotation.y = ang;
    smallGear.rotation.y = -ang * RATIO + Math.PI / 16;

    // exploded view (eased)
    const e = mix.explode * mix.explode * (3 - 2 * mix.explode);
    parts.forEach(p => { p.m.position.y = p.y + p.exY * e; p.m.castShadow = mix.wire < 0.5; });

    // wireframe: fade solids, brighten edges
    Object.values(M).forEach(m => { m.opacity = 1 - 0.9 * mix.wire; m.depthWrite = mix.wire < 0.5; });
    edgeMat.opacity = 0.12 + 0.83 * mix.wire;

    // dimension line follows the shaft tops
    const bigTop = PLATE_TOP + 3.4 + 1.6 * e, smallTop = PLATE_TOP + 3.0 + 1.2 * e;
    dimY = Math.max(bigTop, smallTop) + 0.6;
    const tk = 0.22;
    setSeg(0, [BIG_X, bigTop + 0.1, 0], [BIG_X, dimY + 0.25, 0]);
    setSeg(1, [SMALL_X, smallTop + 0.1, 0], [SMALL_X, dimY + 0.25, 0]);
    setSeg(2, [BIG_X, dimY, 0], [SMALL_X, dimY, 0]);
    setSeg(3, [BIG_X, dimY, 0], [BIG_X + tk * 1.6, dimY + tk * 0.5, 0]);
    setSeg(4, [SMALL_X, dimY, 0], [SMALL_X - tk * 1.6, dimY + tk * 0.5, 0]);
    setSeg(5, [BIG_X, dimY, 0], [BIG_X + tk * 1.6, dimY - tk * 0.5, 0]);
    dimGeo.attributes.position.needsUpdate = true;
    dimMat.opacity = 0.9 * mix.dims;
    dims.visible = mix.dims > 0.01;

    // camera: slow orbit + scroll + drag + parallax
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    const p = clamp(scrollY / max, 0, 1);
    sp = reduce ? p : lerp(sp, p, 0.06);
    mouse.sx = lerp(mouse.sx, mouse.x, 0.04); mouse.sy = lerp(mouse.sy, mouse.y, 0.04);
    const small = mqSmall.matches;
    const theta = 0.95 + t * 0.06 + sp * 2.4 + dTheta + mouse.sx * 0.1;
    const phi = clamp(lerp(1.02, 0.92, Math.min(1, sp * 2)) + dPhi + mouse.sy * 0.03, 0.35, 1.45);
    const rad = lerp(small ? 39 : 27, small ? 38 : 28, Math.min(1, sp * 2)) + e * 2.5;
    target.set(0, 1.6 + e * 1.2, 0);
    camera.position.set(
      target.x + rad * Math.sin(phi) * Math.cos(theta),
      target.y + rad * Math.cos(phi),
      target.z + rad * Math.sin(phi) * Math.sin(theta)
    );
    camera.lookAt(target);

    // keep the model clear of the hero copy: right of it on desktop, above it on phones
    const heroP = Math.min(1, scrollY / Math.max(1, innerHeight));
    shift = lerp(shift, 1 - heroP, 0.1);
    if (small) camera.setViewOffset(W, H, 0, H * 0.21 * shift, W, H);
    else camera.setViewOffset(W, H, -W * 0.12 * shift, H * 0.1 * shift, W, H);

    renderer.render(scene, camera);

    // labels
    const show = heroP < 0.6 && mix.dims > 0.5;
    const box = show && labels.length ? labelBox.getBoundingClientRect() : null;
    const hudR = box && hudEl ? hudEl.getBoundingClientRect() : null;
    const copyR = box && copyEl && !small ? copyEl.getBoundingClientRect() : null;
    labels.forEach(l => {
      if (!box) { l.el.style.opacity = '0'; return; }
      proj.set(...l.anchor()).project(camera);
      const vx = (proj.x * 0.5 + 0.5) * W, vy = (-proj.y * 0.5 + 0.5) * H;
      const inHud = hudR && vx > hudR.left - 80 && vx < hudR.right + 80 && vy > hudR.top - 10 && vy < hudR.bottom + 40;
      const inCopy = copyR && vx < copyR.right + 90 && vy > copyR.top - 20 && vy < copyR.bottom;
      const vis = proj.z < 1 && vx > 60 && vx < W - 60 && vy > 90 && vy < H - 30 && !inHud && !inCopy;
      l.el.style.opacity = vis ? '1' : '0';
      if (vis) l.el.style.transform = `translate(${(vx - box.left).toFixed(1)}px, ${(vy - box.top).toFixed(1)}px) translate(-50%, -100%)`;
    });
  }
  frame();
})();
