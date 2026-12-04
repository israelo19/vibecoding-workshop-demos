// Pegtown FX — tactile little bursts: cut-paper confetti, coin sparkle, sawdust puffs, splashes, fireworks.
//
// createFX(scene) → { burst(kind, position, opts), update(dt), dispose(), group }
//   kinds: confetti, coin, dust, poof, sparkle, splash, checkpoint, fireworks, sizzle
//   opts: { color, scale = 1, count = 1 (multiplier), velocity: [x,y,z] }
// One instanced quad mesh, ONE draw call for everything (zero when idle). Particles are stateless: burst() writes a
// few numbers into a ring buffer and the vertex shader does the motion, so update() allocates nothing.
import * as THREE from 'three';
import { resolveColor } from './parts.js';

export const FX_KINDS = ['confetti', 'coin', 'dust', 'poof', 'sparkle', 'splash', 'checkpoint', 'fireworks', 'sizzle'];
const MAX = 3072, STRIDE = 24;
// shapes
const RECT = 0, DISC = 1, SOFT = 2, GLINT = 3, RING = 4, STAR = 5, PUFF = 6, TRI = 7;
// orientation
const BILL = 0, TUMBLE = 1, FLAT = 2;

const VERT = /* glsl */`
attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; attribute vec4 aD; attribute vec4 aE; attribute vec4 aF;
uniform float uTime;
varying vec2 vUv; varying vec4 vColor; varying vec3 vMisc;
mat3 rotAxis(vec3 a, float ang) {
  float c = cos(ang), s = sin(ang), t = 1.0 - c;
  return mat3(t * a.x * a.x + c, t * a.x * a.y + s * a.z, t * a.x * a.z - s * a.y,
              t * a.x * a.y - s * a.z, t * a.y * a.y + c, t * a.y * a.z + s * a.x,
              t * a.x * a.z + s * a.y, t * a.y * a.z - s * a.x, t * a.z * a.z + c);
}
void main() {
  float age = uTime - aA.w, life = aB.w;
  float k = clamp(age / life, 0.0, 1.0);
  float d = aC.w, g = aC.z, seed = aE.w;
  vec3 p;
  if (d > 0.001) { vec3 vt = vec3(0.0, -g / d, 0.0); p = aA.xyz + (aB.xyz - vt) * (1.0 - exp(-d * age)) / d + vt * age; }
  else p = aA.xyz + aB.xyz * age + vec3(0.0, -0.5 * g * age * age, 0.0);
  p.x += sin(age * 5.0 + seed * 17.0) * aF.w * k; p.z += cos(age * 4.3 + seed * 29.0) * aF.w * k;
  float ke = 1.0 - (1.0 - k) * (1.0 - k);
  float size = mix(aC.x, aC.y, ke) * smoothstep(0.0, aF.y + 0.0001, age);
  vec2 q = position.xy * vec2(1.0, aF.x);
  float ang = aE.z * age + seed * 6.2832;
  float shade = 1.0;
  vec3 wp;
  if (aE.y < 0.5) {
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float c = cos(ang), s = sin(ang);
    wp = p + (right * (q.x * c - q.y * s) + up * (q.x * s + q.y * c)) * size;
  } else if (aE.y < 1.5) {
    vec3 axis = normalize(vec3(sin(seed * 12.3), cos(seed * 7.1), sin(seed * 3.7) + 0.35));
    mat3 R = rotAxis(axis, ang);
    wp = p + R * vec3(q, 0.0) * size;
    shade = 0.58 + 0.42 * abs(dot(R * vec3(0.0, 0.0, 1.0), vec3(0.37, 0.81, 0.45)));
  } else {
    float c = cos(seed * 6.2832), s = sin(seed * 6.2832);
    wp = p + vec3(q.x * c - q.y * s, 0.0, q.x * s + q.y * c) * size;
  }
  bool alive = age >= 0.0 && age <= life;
  gl_Position = alive ? projectionMatrix * viewMatrix * vec4(wp, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  vColor = vec4(aD.rgb * shade, 1.0 - smoothstep(aF.z, 1.0, k));
  vUv = position.xy * 2.0;
  vMisc = vec3(aE.x, k, aD.a);
}`;
const FRAG = /* glsl */`
varying vec2 vUv; varying vec4 vColor; varying vec3 vMisc;
void main() {
  vec2 u = vUv; float r = length(u), shape = vMisc.x, a = 1.0;
  vec3 col = vColor.rgb;
  float aa = fwidth(r) * 1.4 + 0.002;
  if (shape < 0.5) { vec2 e = abs(u); a = 1.0 - smoothstep(1.0 - aa * 1.5, 1.0, max(e.x, e.y)); }
  else if (shape < 1.5) { a = 1.0 - smoothstep(1.0 - aa, 1.0, r); }
  else if (shape < 2.5) { a = 1.0 - smoothstep(0.35, 1.0, r); a *= a; }
  else if (shape < 3.5) { float s = pow(abs(u.x), 0.55) + pow(abs(u.y), 0.55); a = 1.0 - smoothstep(0.82, 1.0, s); col += (1.0 - smoothstep(0.0, 0.45, r)) * 0.7; }
  else if (shape < 4.5) { float w = mix(0.13, 0.02, vMisc.y); a = 1.0 - smoothstep(w, w + aa * 2.0, abs(r - (0.97 - w))); }
  else if (shape < 5.5) { float sg = 1.25664; float an = atan(u.x, u.y); float t = abs(mod(an + sg * 0.5, sg) - sg * 0.5) / (sg * 0.5); float R = mix(0.98, 0.44, t); a = 1.0 - smoothstep(R - aa, R, r); }
  else if (shape < 6.5) { float an = atan(u.y, u.x); float R = 0.82 + 0.16 * abs(sin(an * 3.5 + 0.7)); a = 1.0 - smoothstep(R - aa, R, r); col *= mix(1.0, 0.86, smoothstep(R - 0.34, R - 0.3, r)); }
  else { float tr = max(abs(u.x) * 0.866 + u.y * 0.5, -u.y); a = 1.0 - smoothstep(0.5 - aa, 0.5, tr); }
  a *= vColor.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(col * a, a * (1.0 - vMisc.z));
  #include <colorspace_fragment>
}`;

// palette in linear floats
const _c = new THREE.Color();
const L = (hex) => { _c.set(hex); return [_c.r, _c.g, _c.b]; };
const PAL = {
  party: ['#C8452F', '#E2A72E', '#8FB58A', '#5BA7C9', '#7A4B7A', '#F5EBD7', '#E79A85', '#F09AB8', '#45AEB0'].map(L),
  gold: ['#FFD766', '#F7B92E', '#FFF1BE', '#FFFFFF'].map(L),
  wood: ['#EBD8B4', '#E0BF8E', '#D2A873', '#F5EBD7'].map(L),
  chips: ['#C99A5E', '#A8743F', '#E0BF8E'].map(L),
  cream: ['#FFFFFF', '#F5EBD7', '#FBF3E2'].map(L),
  water: ['#5BA7C9', '#A9D4E8', '#FFFFFF', '#7FC0DC', '#DDF1F8'].map(L),
  ember: ['#FFB13B', '#FF7A2A', '#FFE08A', '#F0502A'].map(L),
  smoke: ['#3A3740', '#55515C'].map(L),
  fire: [['#F0503A', '#FFD0A8'], ['#F2B41E', '#FFF2B0'], ['#4FC27A', '#D8FFDE'], ['#3FA3E8', '#D6EEFF'], ['#B46BE8', '#F0DCFF'], ['#F0609C', '#FFD9EA']].map((p) => p.map(L)),
};
const rnd = Math.random;
const R = (a, b) => a + (b - a) * rnd();
const pick = (arr) => arr[(rnd() * arr.length) | 0];

export function createFX(scene) {
  const group = new THREE.Group(); group.name = 'fx';
  const data = new Float32Array(MAX * STRIDE);
  for (let i = 0; i < MAX; i++) { data[i * STRIDE + 3] = -1000; data[i * STRIDE + 7] = 0.001; }
  const ib = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1);
  ib.setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  ['aA', 'aB', 'aC', 'aD', 'aE', 'aF'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, 4, i * 4)));
  geo.instanceCount = MAX;
  const uTime = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime }, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, fog: false, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  // visible for the first few frames so its shader compiles during loading, not on the first coin
  mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.visible = true; mesh.name = 'fx-particles';
  let warmFrames = 4;
  group.add(mesh);
  if (scene) scene.add(group);

  let head = 0, lastDeath = 0, dirtyLo = MAX, dirtyHi = -1, wrapped = false;
  // ox,oy,oz origin · vx,vy,vz velocity · delay, life · s0→s1 size · g gravity · d drag · col [r,g,b] · glow 0..1
  // shape, orient, spin · aspect, fadeIn (s), fadeFrom (0..1 of life), wobble
  function emit(ox, oy, oz, vx, vy, vz, delay, life, s0, s1, g, d, col, glow, shape, orient, spin, aspect, fadeIn, fadeFrom, wobble) {
    const i = head, o = i * STRIDE;
    head = (head + 1) % MAX; if (head === 0) wrapped = true;
    data[o] = ox; data[o + 1] = oy; data[o + 2] = oz; data[o + 3] = uTime.value + delay;
    data[o + 4] = vx; data[o + 5] = vy; data[o + 6] = vz; data[o + 7] = life;
    data[o + 8] = s0; data[o + 9] = s1; data[o + 10] = g; data[o + 11] = d;
    data[o + 12] = col[0]; data[o + 13] = col[1]; data[o + 14] = col[2]; data[o + 15] = glow;
    data[o + 16] = shape; data[o + 17] = orient; data[o + 18] = spin; data[o + 19] = rnd();
    data[o + 20] = aspect; data[o + 21] = fadeIn; data[o + 22] = fadeFrom; data[o + 23] = wobble;
    if (i < dirtyLo) dirtyLo = i; if (i > dirtyHi) dirtyHi = i;
    const end = uTime.value + delay + life; if (end > lastDeath) lastDeath = end;
  }
  function flush() {
    if (dirtyHi < 0) return;
    if (wrapped) ib.addUpdateRange(0, MAX * STRIDE);
    else ib.addUpdateRange(dirtyLo * STRIDE, (dirtyHi - dirtyLo + 1) * STRIDE);
    ib.needsUpdate = true;
    dirtyLo = MAX; dirtyHi = -1; wrapped = false;
  }
  const tint = [1, 1, 1];
  const useColor = (c) => { _c.set(resolveColor(c)); tint[0] = _c.r; tint[1] = _c.g; tint[2] = _c.b; return tint; };
  const dimmed = [1, 1, 1];
  const dim = (c, k) => { dimmed[0] = c[0] * k; dimmed[1] = c[1] * k; dimmed[2] = c[2] * k; return dimmed; };
  const lighter = [1, 1, 1];
  const lighten = (c, k) => { lighter[0] = c[0] + (1 - c[0]) * k; lighter[1] = c[1] + (1 - c[1]) * k; lighter[2] = c[2] + (1 - c[2]) * k; return lighter; };

  const KINDS = {
    confetti(x, y, z, S, N, o, c) {
      const n = Math.round(64 * N);
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.283, up = R(7.5, 14) * S, out = R(0.8, 4.4) * S;
        const shape = rnd() < 0.62 ? RECT : rnd() < 0.5 ? DISC : TRI;
        emit(x, y, z, Math.cos(a) * out, up, Math.sin(a) * out, R(0, 0.05), R(1.7, 2.9), R(0.2, 0.34) * S, R(0.17, 0.28) * S, 7.5, 2.9,
          c && rnd() < 0.6 ? c : pick(PAL.party), 0, shape, TUMBLE, R(5, 14) * (rnd() < 0.5 ? -1 : 1), shape === RECT ? R(0.45, 0.8) : 1, 0.04, 0.82, R(0.15, 0.5));
      }
      for (let i = 0; i < 8 * N; i++) { const a = rnd() * 6.283; emit(x, y + 0.2, z, Math.cos(a) * R(1, 3), R(3, 7), Math.sin(a) * R(1, 3), R(0, 0.2), R(0.5, 0.9), 0.5 * S, 0.02, 4, 2, pick(PAL.gold), 1, GLINT, BILL, R(-2, 2), 1, 0.05, 0.5, 0); }
    },
    coin(x, y, z, S, N, o, c) {
      const pal = c ? null : PAL.gold;
      emit(x, y, z, 0, 0, 0, 0, 0.42, 0.3 * S, 2.1 * S, 0, 0, c || PAL.gold[0], 0.7, RING, BILL, 0, 1, 0, 0.3, 0);
      for (let i = 0; i < 10 * N; i++) {
        const a = (i / (10 * N)) * 6.283 + R(-0.2, 0.2), sp = R(2.4, 4.2) * S;
        emit(x, y, z, Math.cos(a) * sp, Math.sin(a) * sp * 0.9 + 1.2, R(-1, 1), 0, R(0.4, 0.62), R(0.46, 0.7) * S, 0.02, 3, 4.2, c ? lighten(c, R(0, 0.6)) : pick(pal), 0.55, GLINT, BILL, R(-3, 3), 1, 0.03, 0.4, 0);
      }
      for (let i = 0; i < 7 * N; i++) emit(x + R(-0.3, 0.3), y + R(-0.2, 0.3), z + R(-0.3, 0.3), R(-0.6, 0.6), R(1.2, 2.6), R(-0.6, 0.6), R(0, 0.12), R(0.5, 0.85), R(0.14, 0.22) * S, 0.02, -1, 1.5, c || pick(PAL.gold), 0.5, i % 2 ? DISC : STAR, BILL, R(-4, 4), 1, 0.04, 0.5, 0.1);
    },
    dust(x, y, z, S, N, o, c) {
      const n = Math.round(12 * N);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + R(-0.3, 0.3), sp = R(1.6, 3.4) * S;
        emit(x + Math.cos(a) * 0.25 * S, y + 0.06, z + Math.sin(a) * 0.25 * S, Math.cos(a) * sp, R(0.3, 1.1), Math.sin(a) * sp, 0, R(0.42, 0.72), R(0.24, 0.36) * S, R(0.6, 0.9) * S, -0.6, 4.6, c || pick(PAL.wood), 0, PUFF, BILL, R(-1.5, 1.5), 1, 0.03, 0.25, 0);
      }
      for (let i = 0; i < 7 * N; i++) { const a = rnd() * 6.283, sp = R(1.2, 3) * S; emit(x, y + 0.05, z, Math.cos(a) * sp, R(1.6, 3.6), Math.sin(a) * sp, 0, R(0.4, 0.7), R(0.08, 0.14) * S, 0.06 * S, 13, 0.6, pick(PAL.chips), 0, RECT, TUMBLE, R(8, 18), R(0.3, 0.6), 0, 0.8, 0); }
    },
    poof(x, y, z, S, N, o, c) {
      emit(x, y + 0.9 * S, z, 0, 0, 0, 0, 0.36, 0.4 * S, 3.4 * S, 0, 0, c || PAL.cream[0], 0.5, RING, BILL, 0, 1, 0, 0.2, 0);
      const n = Math.round(18 * N);
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.283, e = R(-0.6, 1.0), sp = R(2.2, 4.6) * S, ce = Math.cos(e);
        emit(x, y + 0.9 * S, z, Math.cos(a) * ce * sp, Math.sin(e) * sp + 0.8, Math.sin(a) * ce * sp, R(0, 0.05), R(0.5, 0.85), R(0.7, 1.1) * S, 0.03, -0.8, 5.2, c ? lighten(c, R(0.3, 0.8)) : pick(PAL.cream), 0, PUFF, BILL, R(-2, 2), 1, 0.03, 0.75, 0);
      }
      for (let i = 0; i < 8 * N; i++) { const a = rnd() * 6.283, sp = R(3, 6) * S; emit(x, y + 0.9 * S, z, Math.cos(a) * sp, R(-1, 4), Math.sin(a) * sp, 0.04, R(0.45, 0.8), R(0.32, 0.5) * S, 0.02, 2, 3.4, c || pick(PAL.gold), 0.8, i % 3 ? GLINT : STAR, BILL, R(-3, 3), 1, 0.03, 0.5, 0); }
    },
    sparkle(x, y, z, S, N, o, c) {
      for (let i = 0; i < 16 * N; i++) {
        const a = rnd() * 6.283, rr = R(0.1, 0.95) * S, h = R(-0.4, 0.9) * S;
        emit(x + Math.cos(a) * rr, y + h, z + Math.sin(a) * rr, Math.cos(a) * 0.3, R(0.4, 1.3), Math.sin(a) * 0.3, R(0, 0.45), R(0.45, 0.85), 0.02, R(0.34, 0.6) * S, 0, 0.5, c ? lighten(c, R(0, 0.7)) : pick(PAL.gold), 0.9, i % 4 === 0 ? STAR : GLINT, BILL, R(-1.5, 1.5), 1, 0.12, 0.45, 0.08);
      }
    },
    splash(x, y, z, S, N, o, c) {
      for (let i = 0; i < 2; i++) emit(x, y + 0.04, z, 0, 0, 0, i * 0.13, 0.62, 0.3 * S, (2.6 + i * 0.9) * S, 0, 0, c ? lighten(c, 0.6) : PAL.water[2], 0.2, RING, FLAT, 0, 1, 0, 0.3, 0);
      const n = Math.round(22 * N);
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.283, out = R(0.8, 3.0) * S, up = R(3.2, 7.2) * S;
        emit(x + Math.cos(a) * 0.15, y + 0.05, z + Math.sin(a) * 0.15, Math.cos(a) * out, up, Math.sin(a) * out, R(0, 0.05), R(0.6, 0.95), R(0.16, 0.3) * S, R(0.08, 0.14) * S, 16, 0, c ? lighten(c, R(0, 0.7)) : pick(PAL.water), 0, DISC, BILL, 0, R(1, 1.5), 0, 0.8, 0);
      }
      for (let i = 0; i < 8 * N; i++) { const a = rnd() * 6.283, sp = R(0.8, 2.2) * S; emit(x, y + 0.08, z, Math.cos(a) * sp, R(0.2, 0.8), Math.sin(a) * sp, 0.03, R(0.4, 0.7), 0.2 * S, R(0.5, 0.75) * S, 0, 3.2, PAL.water[2], 0, PUFF, BILL, R(-1, 1), 1, 0.03, 0.3, 0); }
    },
    checkpoint(x, y, z, S, N, o, c) {
      const col = c || L('#8FD694');
      for (let i = 0; i < 3; i++) emit(x, y + 0.06 + i * 0.01, z, 0, 0, 0, i * 0.14, 0.75, 0.5 * S, (3.2 + i * 0.5) * S, 0, 0, i === 1 ? lighten(col, 0.6) : col, 0.45, RING, FLAT, 0, 1, 0, 0.35, 0);
      const n = Math.round(22 * N);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 * 2, rr = R(0.7, 1.1) * S;
        emit(x + Math.cos(a) * rr, y + 0.1, z + Math.sin(a) * rr, -Math.sin(a) * 1.2, R(2.2, 4.6), Math.cos(a) * 1.2, (i / n) * 0.5, R(0.6, 1.0), R(0.32, 0.52) * S, 0.02, 0, 1.3, i % 3 === 0 ? PAL.gold[2] : lighten(col, R(0.1, 0.7)), 0.85, i % 4 === 0 ? STAR : GLINT, BILL, R(-2, 2), 1, 0.06, 0.45, 0.12);
      }
      for (let i = 0; i < 12 * N; i++) { const a = rnd() * 6.283; emit(x, y + 0.2, z, Math.cos(a) * R(1, 2.6), R(4, 7.5), Math.sin(a) * R(1, 2.6), 0.1, R(1.3, 2.0), R(0.18, 0.28) * S, 0.15 * S, 7.5, 2.9, rnd() < 0.5 ? col : pick(PAL.party), 0, RECT, TUMBLE, R(6, 13), R(0.5, 0.8), 0.04, 0.8, 0.3); }
    },
    fireworks(x, y, z, S, N, o, c) {
      const shells = Math.max(1, Math.round(4 * N));
      for (let s = 0; s < shells; s++) {
        const delay = s * 0.38 + R(0, 0.1), ax = x + R(-4.5, 4.5) * S * (s ? 1 : 0.3), az = z + R(-3, 3) * S * (s ? 1 : 0.3), top = y + R(5.5, 9) * S, rise = 0.55;
        const pal = pick(PAL.fire), main = c && s === 0 ? c : pal[0];
        for (let i = 0; i < 9; i++) { const k = i / 9; emit(ax + R(-0.06, 0.06), y + (top - y) * k * k * (3 - 2 * k), az + R(-0.06, 0.06), R(-0.2, 0.2), -0.6, R(-0.2, 0.2), delay + k * rise, 0.34, 0.4 * S, 0.02, 1, 1, PAL.gold[2], 1, GLINT, BILL, R(-3, 3), 1, 0.02, 0.2, 0); }
        const t0 = delay + rise;
        emit(ax, top, az, 0, 0, 0, t0, 0.3, 0.6 * S, 3.2 * S, 0, 0, dim(pal[0], 0.4), 1, SOFT, BILL, 0, 1, 0, 0.0, 0);
        const n = 54;
        for (let i = 0; i < n; i++) {
          const u = rnd() * 2 - 1, a = rnd() * 6.283, h = Math.sqrt(1 - u * u), sp = R(5.2, 7.2) * S * (i % 3 === 0 ? 0.55 : 1);
          emit(ax, top, az, Math.cos(a) * h * sp, u * sp, Math.sin(a) * h * sp, t0, R(1.0, 1.5), R(0.34, 0.5) * S, 0.04, 2.4, 2.3, i % 4 === 0 ? pal[1] : main, 0.45, i % 5 === 0 ? STAR : GLINT, BILL, R(-4, 4), 1, 0.02, 0.5, 0.05);
        }
        for (let i = 0; i < 14; i++) { const a = rnd() * 6.283; emit(ax, top, az, Math.cos(a) * R(1, 3), R(0.5, 3), Math.sin(a) * R(1, 3), t0 + 0.05, R(1.6, 2.4), R(0.18, 0.26) * S, 0.15 * S, 6, 2.6, pick(PAL.party), 0, RECT, TUMBLE, R(6, 13), R(0.5, 0.8), 0.04, 0.8, 0.4); }
      }
    },
    sizzle(x, y, z, S, N, o, c) {
      emit(x, y + 0.08, z, 0, 0, 0, 0, 0.35, 0.3 * S, 1.6 * S, 0, 0, c || PAL.ember[0], 0.9, RING, FLAT, 0, 1, 0, 0.2, 0);
      for (let i = 0; i < 12 * N; i++) {
        const a = rnd() * 6.283, sp = R(0.3, 1.5) * S;
        emit(x + Math.cos(a) * R(0, 0.35), y + 0.1, z + Math.sin(a) * R(0, 0.35), Math.cos(a) * sp, R(2.0, 4.6), Math.sin(a) * sp, R(0, 0.15), R(0.6, 1.2), R(0.13, 0.24) * S, 0.02, -1.5, 1.4, c ? lighten(c, R(0, 0.5)) : pick(PAL.ember), 0.95, rnd() < 0.3 ? GLINT : DISC, BILL, R(-3, 3), 1, 0.02, 0.4, 0.3);
      }
      for (let i = 0; i < 5 * N; i++) { const a = rnd() * 6.283; emit(x + Math.cos(a) * 0.2, y + 0.2, z + Math.sin(a) * 0.2, Math.cos(a) * 0.4, R(1.0, 1.9), Math.sin(a) * 0.4, R(0, 0.2), R(0.8, 1.3), 0.3 * S, R(0.7, 1.0) * S, -0.5, 0.9, pick(PAL.smoke), 0, SOFT, BILL, R(-1, 1), 1, 0.1, 0.2, 0.15); }
    },
  };

  return {
    group, mesh,
    /** position: Vector3-like {x,y,z} or [x,y,z]. opts: { color, scale, count, velocity } */
    burst(kind, position, opts = {}) {
      const fn = KINDS[kind] || KINDS.sparkle;
      let x = 0, y = 0, z = 0;
      if (Array.isArray(position)) { x = +position[0] || 0; y = +position[1] || 0; z = +position[2] || 0; }
      else if (position) { x = +position.x || 0; y = +position.y || 0; z = +position.z || 0; }
      const S = Math.max(0.05, +opts.scale || 1), N = Math.max(0.1, Math.min(4, +opts.count || 1));
      const c = opts.color !== undefined && opts.color !== null ? useColor(opts.color) : null;
      fn(x, y, z, S, N, opts, c);
      flush();
      mesh.visible = true;
    },
    update(dt) {
      dt = +dt; if (dt > 0 && Number.isFinite(dt)) uTime.value += dt;
      if (warmFrames > 0) warmFrames--;
      else if (mesh.visible && uTime.value > lastDeath + 0.05) mesh.visible = false;
    },
    dispose() { group.removeFromParent(); geo.dispose(); mat.dispose(); },
  };
}
