// Marlow Bay — light-weight effects: soft particles (smoke, dust, splashes) and tyre marks. Two draw calls total.
//
// game.fx.smoke(x, y, z, grey 0..1, size)   game.fx.puff(x, y, z, colorHex, alpha, size)
// game.fx.splash(x, z)                      game.fx.burst(x, y, z, colorHex, count)
import * as THREE from 'three';

const MAX = 420, SKIDS = 700;

export function createFx(game) {
  const group = new THREE.Group(); group.name = 'fx';
  // ---------------------------------------------------------------- particles
  const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 4), size = new Float32Array(MAX);
  const P = [];
  for (let i = 0; i < MAX; i++) P.push({ life: 0, max: 1, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2, r: 1, g: 1, b: 1, a: 1, drag: 1, grav: 0 });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 800 }, uLight: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: `attribute vec4 aColor; attribute float aSize; varying vec4 vColor; uniform float uScale;
      void main() { vColor = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec4 vColor; uniform vec3 uLight;
      void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.12, d) * vColor.a; if (a < 0.01) discard;
        gl_FragColor = vec4(vColor.rgb * uLight, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false; points.renderOrder = 20;
  group.add(points);
  let cursor = 0;
  const c = new THREE.Color();
  function emit(x, y, z, vx, vy, vz, life, s0, s1, hex, alpha, drag = 1.2, grav = 0) {
    const p = P[cursor]; cursor = (cursor + 1) % MAX;
    c.set(hex);
    p.life = p.max = life; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.s0 = s0; p.s1 = s1; p.r = c.r; p.g = c.g; p.b = c.b; p.a = alpha; p.drag = drag; p.grav = grav;
  }
  const rnd = (a) => (Math.random() - 0.5) * a;
  const smoke = (x, y, z, grey = 0.4, s = 1) => { const g = Math.round(grey * 255); emit(x + rnd(0.3), y, z + rnd(0.3), rnd(0.5), 1.1 + Math.random() * 0.7, rnd(0.5), 1.6 + Math.random() * 0.8, 0.5 * s, 2.3 * s, (g << 16) | (g << 8) | g, 0.5, 0.5); };
  const puff = (x, y, z, hex, alpha = 0.4, s = 1) => emit(x, y, z, rnd(1.2), 0.5 + Math.random() * 0.6, rnd(1.2), 0.7 + Math.random() * 0.5, 0.5 * s, 2.0 * s, hex, alpha, 1.5);
  const burst = (x, y, z, hex, count = 10, speed = 3) => { for (let i = 0; i < count; i++) emit(x, y, z, rnd(speed), Math.random() * speed, rnd(speed), 0.5 + Math.random() * 0.4, 0.25, 0.6, hex, 0.9, 1, 9); };
  function splash(x, z) {
    const y = game.world.seaLevel + 0.1;
    for (let i = 0; i < 34; i++) { const a = Math.random() * 6.283, sp = 1.5 + Math.random() * 4; emit(x, y, z, Math.cos(a) * sp, 4 + Math.random() * 6, Math.sin(a) * sp, 0.8 + Math.random() * 0.6, 0.45, 1.3, i % 3 ? 0xf6efe2 : 0x9fe0e0, 0.85, 0.6, 14); }
    for (let i = 0; i < 10; i++) emit(x + rnd(2), y, z + rnd(2), rnd(2), 0.4, rnd(2), 1.2, 1.2, 4.2, 0xdff5f2, 0.45, 2);
  }

  // ---------------------------------------------------------------- tyre marks
  const sp = new Float32Array(SKIDS * 18);
  const sgeo = new THREE.BufferGeometry();
  sgeo.setAttribute('position', new THREE.BufferAttribute(sp, 3).setUsage(THREE.DynamicDrawUsage));
  const skids = new THREE.Mesh(sgeo, new THREE.MeshBasicMaterial({ color: 0x15171b, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -6 }));
  skids.frustumCulled = false; skids.renderOrder = 2;
  group.add(skids);
  let sCursor = 0, sDirty = false;
  function quad(ax, az, bx, bz, y, w) {
    let dx = bx - ax, dz = bz - az; const l = Math.hypot(dx, dz); if (l < 1e-4) return;
    dx /= l; dz /= l; const nx = dz * w, nz = -dx * w, o = sCursor * 18;
    const v = [ax - nx, y, az - nz, bx - nx, y, bz - nz, bx + nx, y, bz + nz, ax - nx, y, az - nz, bx + nx, y, bz + nz, ax + nx, y, az + nz];
    sp.set(v, o);
    sCursor = (sCursor + 1) % SKIDS; sDirty = true;
  }
  function skid(v) {
    const tr = (v.spec.track || v.half.w * 1.6) / 2, back = -v.wheelbase / 2;
    const L = v.local(tr, back), R = v.local(-tr, back);
    const y = v.pos.y + 0.035;
    if (v.skidOn && v.skidL) {
      if (Math.hypot(L.x - v.skidL.x, L.z - v.skidL.z) < 0.35) return;
      if (Math.hypot(L.x - v.skidL.x, L.z - v.skidL.z) < 4) { quad(v.skidL.x, v.skidL.z, L.x, L.z, y, 0.12); quad(v.skidR.x, v.skidR.z, R.x, R.z, y, 0.12); }
    }
    v.skidOn = true; v.skidL = { x: L.x, z: L.z }; v.skidR = { x: R.x, z: R.z };
  }

  function update(dt, camera, viewportH, night) {
    mat.uniforms.uScale.value = viewportH / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const l = 1 - night * 0.68; mat.uniforms.uLight.value.setRGB(l, l, l * (1 + night * 0.15));
    for (let i = 0; i < MAX; i++) {
      const p = P[i];
      if (p.life <= 0) { if (size[i] !== 0) { size[i] = 0; col[i * 4 + 3] = 0; } continue; }
      p.life -= dt;
      const k = 1 - Math.max(0, p.life) / p.max;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      col[i * 4] = p.r; col[i * 4 + 1] = p.g; col[i * 4 + 2] = p.b; col[i * 4 + 3] = p.a * (1 - k) * Math.min(1, k * 8);
      size[i] = p.s0 + (p.s1 - p.s0) * k;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.aColor.needsUpdate = true; geo.attributes.aSize.needsUpdate = true;
    if (sDirty) { sgeo.attributes.position.needsUpdate = true; sDirty = false; }
  }

  return { group, smoke, puff, burst, splash, skid, update };
}
