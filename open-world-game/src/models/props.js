// Marlow Bay — props (PROPS agent).
//
// Contract (see tools/briefs/open-world.md):
//   PROP_KINDS                                              32 kinds
//   buildProp(kind, { seed, color, text } = {})            → THREE.Group, userData = { kind, height, collider, … }
//   buildInstanced(kind, matrices, { seed } = {})          → THREE.Group of InstancedMesh(es); works for every kind
//   setNight(amount)                                       → 0 = day … 1 = night (lamps come on between 0.25 and 0.65)
// Extras (additive, all optional):
//   update(t)                 traffic-light cycle from game time; if never called the lights tick off the wall clock
//   trafficSignal(heading, t) → { phase, state: 'green' | 'amber' | 'red' } for a signal (or a car) on that heading
//   PROP_INFO[kind]           { height, collider, ramp?, bulk, variants } without building a mesh
//   buildProp opts            text: 'sign-street' takes 'Name' or 'Name|Cross St'; 'billboard' takes 'TITLE · tagline'
//                             (omit it for one of six stock ads); phase: 0 | 1 forces a traffic-light phase
//   userData                  also carries variant, color (hex) and, for the ramp, ramp = { w, l, h }
//
// Conventions: metres, Y up, origin on the ground at the centre of the footprint, forward = +Z.
//   streetlamp      arm + lamp head reach toward +Z (point +Z at the road)
//   traffic-light   signal faces +Z (toward the driver it controls); mast arm reaches toward −X, i.e. over the road
//                   when the pole stands on the right-hand kerb of the approach. Signals facing along world Z and
//                   signals facing along world X run on opposite phases automatically.
//   bench, kiosk, food-cart, bus-stop   open / serve toward +Z
//   container, boats                     long axis along Z (bow / doors at +Z)
//   fence, barrier                       run along X; fence segments are 3 m and chain end to end
//   sign-street     flag-style blade runs from the pole toward +X and reads from ±Z
//   ramp            rises toward +Z: deck goes from y = 0 at z = −l/2 to y = h at z = +l/2; collider is null and
//                   userData.ramp = { w, l, h } describes the drivable wedge
//   boats, buoy     origin at the waterline
//   colliders       { r } for trunks, poles and round things, { w, d } boxes (w along X, d along Z), null for soft
//                   things (bush, cone) and the ramp. Seeded scale jitter is already applied to them.
//
// How it is built: every kind is authored once per variant as vertex-coloured geometry sorted into a few "buckets"
// (solid, tint, lamp, pool, glass, ads, decal, tl). Buckets are merged, cached at module level and drawn with a
// handful of shared materials, so a single prop is 1–5 draw calls and an instanced batch is one InstancedMesh per
// bucket per variant. The `tint` bucket holds the repaintable part (colours stored as multipliers of the chosen
// palette colour): buildProp bakes it into the solid mesh (cached per colour), buildInstanced drives it with
// instanceColor. Night is faked without lights: an emissive lamp material, additive vertex-faded light pools and
// shafts, an emissive signage atlas, and a tiny data texture per traffic-light phase.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ───────────────────────────────────────────────────────────────────────────── palette
const C = {
  whitewash: 0xf6efe2, ochre: 0xe3a53a, sunflower: 0xf7c531, terracotta: 0xc9573a, coral: 0xef6f57,
  cobalt: 0x2757c9, turquoise: 0x19a7a8, deepsea: 0x0b5f74, bottle: 0x1f7a55, palm: 0x3fa45b, plum: 0x6b3e75,
  asphalt: 0x3b4048, pavement: 0xc7bfae, sand: 0xead9a8, navy: 0x111c36, amber: 0xffc46b,
  // supporting tones
  iron: 0x2b3540, steel: 0x9aa3a8, steelDark: 0x6f7a80, wood: 0xb5773f, woodLight: 0xd29a5c, woodDark: 0x7d5231,
  bark: 0xa98a68, barkB: 0x94765a, barkDark: 0x6a5240, stone: 0xb9b0a0, stoneLight: 0xd8d0c0, soil: 0x5a4332,
  orange: 0xf2792e, red: 0xe0452f, black: 0x1c2026, rubber: 0x24282e, cream: 0xfff3d9, water: 0x5fd0d2,
  leafDark: 0x1f6d49, leaf: 0x2e8b57, leafLight: 0x58b560, leafLime: 0x86c95f,
};

const LEAF_TONES = [[0.58, 0.66, 0.72], [0.78, 0.83, 0.84], [1, 1, 1], [1.45, 1.22, 0.82]]; // multipliers, dark → light

// ───────────────────────────────────────────────────────────────────────────── small utils
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function hashSeed(s) {
  const str = String(s);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return h >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];

const _col = new THREE.Color();
const RGB = new Map();
/** hex number → linear [r,g,b]; arrays are passed through as linear multipliers. */
function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = RGB.get(c);
  if (!v) { _col.setHex(c); v = [_col.r, _col.g, _col.b]; RGB.set(c, v); }
  return v;
}
/** shade multiplier for the tint bucket */
const sh = (f, g = f, b = f) => [f, g, b];

// ───────────────────────────────────────────────────────────────────────────── geometry helpers
function paint(g, c) {
  if (g.index) { const ni = g.toNonIndexed(); g.dispose(); g = ni; }
  const n = g.attributes.position.count, a = new Float32Array(n * 3), k = rgb(c);
  for (let i = 0; i < n; i++) { a[i * 3] = k[0]; a[i * 3 + 1] = k[1]; a[i * 3 + 2] = k[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const box = (w, h, d, c) => paint(new THREE.BoxGeometry(w, h, d), c);
const cyl = (rt, rb, h, seg, c, open = false) => paint(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), c);
const ico = (r, detail, c) => paint(new THREE.IcosahedronGeometry(r, detail), c);
const oct = (r, c) => paint(new THREE.OctahedronGeometry(r, 0), c);
const sph = (r, ws, hs, c, thS = 0, thL = Math.PI) => paint(new THREE.SphereGeometry(r, ws, hs, 0, TAU, thS, thL), c);
const dome = (r, ws, hs, c) => sph(r, ws, hs, c, 0, Math.PI / 2);
const tor = (R, r, rs, ts, c, arc = TAU) => paint(new THREE.TorusGeometry(R, r, rs, ts, arc), c);
const lathe = (pts, seg, c) => paint(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), c);

const _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _vc = new THREE.Vector3();
const _q = new THREE.Quaternion(), _UP = new THREE.Vector3(0, 1, 0);
/** tapered tube from point a to point b (arrays) */
function tube(a, b, ra, rb, seg, c) {
  _va.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _va.length() || 1e-4;
  _va.multiplyScalar(1 / len);
  const g = cyl(rb, ra, len, seg, c);
  g.applyQuaternion(_q.setFromUnitVectors(_UP, _va));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}
/** rectangular beam from a to b; w is across X-ish, d across Z-ish before alignment */
function beam(a, b, w, d, c) {
  _va.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _va.length() || 1e-4;
  _va.multiplyScalar(1 / len);
  const g = box(w, len, d, c);
  g.applyQuaternion(_q.setFromUnitVectors(_UP, _va));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}

/** free-form triangle soup with per-face colour */
class TriBuf {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) {
    const k = rgb(col);
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.c.push(k[0], k[1], k[2], k[0], k[1], k[2], k[0], k[1], k[2]);
    return this;
  }
  quad(a, b, c, d, col) { return this.tri(a, b, c, col).tri(a, c, d, col); }
  /** triangle wound so that it faces away from point o */
  triOut(a, b, c, col, o) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const cx = (a[0] + b[0] + c[0]) / 3 - o[0], cy = (a[1] + b[1] + c[1]) / 3 - o[1], cz = (a[2] + b[2] + c[2]) / 3 - o[2];
    return nx * cx + ny * cy + nz * cz < 0 ? this.tri(a, c, b, col) : this.tri(a, b, c, col);
  }
  quadOut(a, b, c, d, col, o) { return this.triOut(a, b, c, col, o).triOut(a, c, d, col, o); }
  /** thin sheet: both faces, optionally a different colour underneath */
  both(a, b, c, d, colF, colB = colF) { return this.quad(a, b, c, d, colF).quad(a, d, c, b, colB); }
  triBoth(a, b, c, colF, colB = colF) { return this.tri(a, b, c, colF).tri(a, c, b, colB); }
  get empty() { return this.p.length === 0; }
  geom() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    return g;
  }
}

/** lumpy low-poly blob (non-indexed icosphere with coherent vertex displacement) */
function blob(r, detail, rng, lump = 0.2) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position, s = rng() * 100;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + s) * 43758.5453;
    const f = 1 + (h - Math.floor(h) - 0.5) * 2 * lump;
    p.setXYZ(i, x * f, y * f, z * f);
  }
  return g;
}
/** per-face tone by how much the face looks up, plus noise — gives foliage its couple of greens */
function facet(g, tones, rng, noise = 0.4) {
  if (g.index) { const ni = g.toNonIndexed(); g.dispose(); g = ni; }
  const p = g.attributes.position, n = p.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) {
    _va.fromBufferAttribute(p, i); _vb.fromBufferAttribute(p, i + 1); _vc.fromBufferAttribute(p, i + 2);
    _vb.sub(_va); _vc.sub(_va); _vb.cross(_vc).normalize();
    const t = clamp01((_vb.y * 0.5 + 0.5) * (1 - noise) + rng() * noise);
    const k = rgb(tones[Math.min(tones.length - 1, Math.floor(t * tones.length))]);
    for (let j = 0; j < 3; j++) { a[(i + j) * 3] = k[0]; a[(i + j) * 3 + 1] = k[1]; a[(i + j) * 3 + 2] = k[2]; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
/** split a non-indexed geometry's faces in two by predicate(ny, centroidY) → [yes, no] (either may be null) */
function splitFaces(g, pred) {
  const p = g.attributes.position, A = new TriBuf(), B = new TriBuf();
  for (let i = 0; i < p.count; i += 3) {
    const a = [p.getX(i), p.getY(i), p.getZ(i)], b = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)], c = [p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)];
    _va.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _vb.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); _va.cross(_vb).normalize();
    (pred(_va.y, (a[1] + b[1] + c[1]) / 3) ? A : B).tri(a, b, c, 0xffffff);
  }
  g.dispose();
  return [A.empty ? null : A.geom(), B.empty ? null : B.geom()];
}

/** soft additive ground glow: bright core falling to nothing at the rim */
function glowDisc(R, c, y = 0.05, seg = 18, k0 = 1, kMid = 0.38) {
  const [r, g, b] = rgb(c), mid = R * 0.45;
  const pos = [], colr = [];
  const push = (x, yy, z, k) => { pos.push(x, yy, z); colr.push(r * k, g * k, b * k); };
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    push(0, y, 0, k0); push(s1 * mid, y, c1 * mid, kMid); push(s0 * mid, y, c0 * mid, kMid);
    push(s0 * mid, y, c0 * mid, kMid); push(s1 * mid, y, c1 * mid, kMid); push(s1 * R, y, c1 * R, 0);
    push(s0 * mid, y, c0 * mid, kMid); push(s1 * R, y, c1 * R, 0); push(s0 * R, y, c0 * R, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  geo.computeVertexNormals();
  return geo;
}
/** soft additive light shaft from a lamp at height y1 (radius r1) down to the ground (radius r0) */
function glowCone(r1, y1, r0, c, k = 0.5, seg = 14) {
  const [r, g, b] = rgb(c), pos = [], colr = [];
  const push = (x, y, z, kk) => { pos.push(x, y, z); colr.push(r * kk, g * kk, b * kk); };
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    push(s0 * r1, y1, c0 * r1, k); push(s0 * r0, 0.05, c0 * r0, 0); push(s1 * r0, 0.05, c1 * r0, 0);
    push(s0 * r1, y1, c0 * r1, k); push(s1 * r0, 0.05, c1 * r0, 0); push(s1 * r1, y1, c1 * r1, k);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  geo.computeVertexNormals();
  return geo;
}

class Parts {
  constructor() { this.b = {}; }
  add(bucket, ...geoms) {
    const list = this.b[bucket] || (this.b[bucket] = []);
    for (const g of geoms) if (g) list.push(g);
    return this;
  }
  solid(...g) { return this.add('solid', ...g); }
  tint(...g) { return this.add('tint', ...g); }
  lamp(...g) { return this.add('lamp', ...g); }
  pool(...g) { return this.add('pool', ...g); }
  glass(...g) { return this.add('glass', ...g); }
}

const UV_BUCKETS = new Set(['ads', 'decal', 'tl', 'text0', 'text1']);
function finish(list, bucket) {
  const keepUV = UV_BUCKETS.has(bucket);
  const out = [];
  for (let g of list) {
    if (g.index) { const ni = g.toNonIndexed(); g.dispose(); g = ni; }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.color) paint(g, 0xffffff);
    if (keepUV) {
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    } else if (g.attributes.uv) g.deleteAttribute('uv');
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'color' && name !== 'uv') g.deleteAttribute(name);
    }
    out.push(g);
  }
  if (out.length === 1) return out[0];
  const m = mergeGeometries(out, false);
  for (const g of out) g.dispose();
  return m;
}

// ───────────────────────────────────────────────────────────────────────────── materials (shared, module level)
let nightAmount = 0;
let lampOn = 0;

const MAT = {
  solid: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0.05 }),
  lamp: new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 0.45, metalness: 0, emissive: C.amber, emissiveIntensity: 0,
  }),
  pool: new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    fog: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  }),
  glass: new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, transparent: true, opacity: 0.42, roughness: 0.15, metalness: 0.1,
    depthWrite: false, side: THREE.DoubleSide,
  }),
};
MAT.solid.name = 'props-solid'; MAT.lamp.name = 'props-lamp'; MAT.pool.name = 'props-pool'; MAT.glass.name = 'props-glass';
MAT.pool.visible = false;

function applyNight() {
  lampOn = smooth(0.25, 0.65, nightAmount);
  MAT.lamp.emissiveIntensity = lampOn * 2.6;
  MAT.pool.opacity = lampOn * 0.6;
  MAT.pool.visible = lampOn > 0.004;
  for (const m of TEXT_MATS.values()) m.emissiveIntensity = lampOn * 0.18;
  for (const fn of NIGHT_HOOKS) fn(lampOn, nightAmount);
}
const NIGHT_HOOKS = [];
const BUCKET_MAT = { lamp: () => MAT.lamp, pool: () => MAT.pool, glass: () => MAT.glass, tl: () => tlPhase(0).mat };
const BUCKET_ORDER = { glass: 1, decal: 1, pool: 2 };

export function setNight(amount) {
  const a = clamp01(+amount || 0);
  if (a === nightAmount) return;
  nightAmount = a;
  applyNight();
}

/** optional: drive the traffic-light cycle from game time (seconds). Safe to never call. */
export function update(t) {
  if (typeof t !== 'number' || !Number.isFinite(t)) return;
  tlExternal = true; tlClock = t;
  tickTraffic(t);
}
/** what a signal facing `heading` (radians; a car travelling on that heading works too) shows at time t */
export function trafficSignal(heading = 0, t) {
  const phase = Math.abs(Math.cos(heading)) >= Math.abs(Math.sin(heading)) ? 0 : 1;
  const time = typeof t === 'number' ? t : tlExternal ? tlClock : performance.now() / 1000;
  return { phase, state: ['red', 'amber', 'green'][tlStateAt(phase, time)] };
}

// ───────────────────────────────────────────────────────────────────────────── kinds
// def = { variants, colors?, collider, jitter?: { s:[min,max], lean, yaw, tint }, instMerge?, bulk?, build(P, rng, v) }
const DEFS = {};

// ── palms ────────────────────────────────────────────────────────────────────
function frond(T, o, ang, L, a, b, W, k, nseg = 6, tones = LEAF_TONES) {
  const dx = Math.sin(ang), dz = Math.cos(ang), sx = dz, sz = -dx;
  const sp = (s) => [o[0] + dx * L * 0.92 * s, o[1] + L * (a * s - b * s * s), o[2] + dz * L * 0.92 * s];
  const shape = (s) => Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * s)), 0.7);
  const under = tones[0];
  for (let j = 0; j < nseg; j++) {
    const s0 = j / nseg, s1 = (j + 1) / nseg;
    const p0 = sp(s0), p1 = sp(s1);
    const w0 = j === 0 ? W * 0.3 : W * shape(s0);
    const w1 = j === nseg - 1 ? 0.015 : W * shape(s1) * 0.62;
    const f0 = w0 * 0.55, f1 = w1 * 0.55;
    const l0 = [p0[0] + sx * w0, p0[1] - f0, p0[2] + sz * w0], r0 = [p0[0] - sx * w0, p0[1] - f0, p0[2] - sz * w0];
    const l1 = [p1[0] + sx * w1, p1[1] - f1, p1[2] + sz * w1], r1 = [p1[0] - sx * w1, p1[1] - f1, p1[2] - sz * w1];
    const tA = tones[2 + ((j + k) % 2)], tB = tones[1 + ((j + k + 1) % 2) * 2];
    T.both(p0, p1, l1, l0, tA, under);
    T.both(p0, r0, r1, p1, tB, under);
  }
}
function palmBuilder(tall) {
  return (P, rng) => {
    const H = tall ? 10.2 + rng() * 2.2 : 5.6 + rng() * 1.8;
    const lean = (tall ? 0.7 : 0.8) + rng() * (tall ? 1.4 : 1.5);
    const cx = lean * (0.05 + rng() * 0.3);
    const segs = tall ? 10 : 7;
    const r0 = tall ? 0.25 : 0.23, r1 = tall ? 0.13 : 0.14;
    const pt = (t) => [2 * (1 - t) * t * cx + t * t * lean, H * (1.1 * t - 0.1 * t * t), 0];
    P.solid(cyl(r0 * 0.95, r0 * 1.55, 0.32, 7, 0x7d6650).translate(0, 0.16, 0));
    for (let i = 0; i < segs; i++) {
      const a = pt(i / segs), b = pt((i + 1) / segs);
      const ra = lerp(r0, r1, i / segs), rb = lerp(r0, r1, (i + 1) / segs);
      P.solid(tube(a, b, ra * 0.9, rb * 1.2, 6, i % 2 ? C.barkB : C.bark));
    }
    const top = pt(1);
    P.solid(ico(r1 * 2.0, 0, 0x6b5a3a).translate(top[0], top[1] + 0.02, top[2]));
    const nuts = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < nuts; i++) {
      const a = rng() * TAU;
      P.solid(ico(0.13, 0, i % 2 ? 0x5a4630 : 0x7a6a3a).translate(top[0] + Math.sin(a) * 0.22, top[1] - 0.2, top[2] + Math.cos(a) * 0.22));
    }
    const T = new TriBuf();
    const n = (tall ? 10 : 9) + Math.floor(rng() * 3);
    const base = rng() * TAU;
    for (let k = 0; k < n; k++) {
      const ang = base + ((k + (rng() - 0.5) * 0.5) / n) * TAU;
      const L = (tall ? 3.9 : 3.5) * (0.85 + rng() * 0.3);
      const a = 0.25 + rng() * 0.6, b = a + 0.35 + rng() * 0.55;
      const o = [top[0] + Math.sin(ang) * 0.12, top[1] + 0.12, top[2] + Math.cos(ang) * 0.12];
      frond(T, o, ang, L, a, b, 0.4 + rng() * 0.1, k);
    }
    for (let k = 0; k < 3; k++) { // young upright fronds in the heart of the crown
      const ang = base + 0.5 + (k / 3) * TAU + rng() * 0.6;
      frond(T, [top[0], top[1] + 0.15, top[2]], ang, 1.7 + rng() * 0.5, 1.25 + rng() * 0.3, 0.75 + rng() * 0.3, 0.3, k, 4);
    }
    P.tint(T.geom());
  };
}
const PALM_GREENS = [0x3fa45b, 0x47ad58, 0x35994f, 0x58b05a];
DEFS.palm = {
  variants: 3, colors: PALM_GREENS, collider: { r: 0.3 }, instMerge: true, bulk: true,
  jitter: { s: [0.88, 1.14], lean: 0.05, yaw: true, tint: 1 }, build: palmBuilder(false),
};
DEFS['palm-tall'] = {
  variants: 3, colors: PALM_GREENS, collider: { r: 0.32 }, instMerge: true, bulk: true,
  jitter: { s: [0.9, 1.12], lean: 0.035, yaw: true, tint: 1 }, build: palmBuilder(true),
};

// ── broadleaf trees and shrubs ───────────────────────────────────────────────
const TREE_GREENS = [0x2e8b57, 0x1f7a55, 0x3fa45b, 0x4c9a4a];
DEFS['tree-round'] = {
  variants: 3, colors: TREE_GREENS, collider: { r: 0.35 }, instMerge: true, bulk: true,
  jitter: { s: [0.85, 1.2], lean: 0.03, yaw: true, tint: 1 },
  build(P, rng) {
    const H = 2.1 + rng() * 0.7;
    const tx = (rng() - 0.5) * 0.3, tz = (rng() - 0.5) * 0.3;
    P.solid(cyl(0.3, 0.44, 0.3, 7, C.barkDark).translate(0, 0.15, 0));
    P.solid(tube([0, 0.1, 0], [tx, H, tz], 0.29, 0.2, 6, C.barkB));
    const limbs = 3;
    const a0 = rng() * TAU;
    for (let k = 0; k < limbs; k++) {
      const a = a0 + (k / limbs) * TAU + rng() * 0.5;
      P.solid(tube([tx, H - 0.15, tz], [tx + Math.sin(a) * 1.0, H + 1.2 + rng() * 0.4, tz + Math.cos(a) * 1.0], 0.15, 0.07, 5, C.bark));
    }
    const main = blob(1.75 + rng() * 0.3, 1, rng, 0.18).scale(1, 0.84, 1);
    P.tint(facet(main, LEAF_TONES, rng).translate(tx, H + 2.15, tz));
    const n = 3 + Math.floor(rng() * 2);
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * TAU + rng() * 0.7, R = 1.15 + rng() * 0.45, r = 1.0 + rng() * 0.4;
      const g = blob(r, 1, rng, 0.2).scale(1, 0.8, 1);
      P.tint(facet(g, LEAF_TONES, rng).translate(tx + Math.sin(a) * R, H + 1.35 + rng() * 0.8, tz + Math.cos(a) * R));
    }
  },
};

const BLOSSOM_TONES = [[0.62, 0.5, 0.6], [1, 1, 1], [1.12, 1.5, 1.1]];
const FLAME_GREENS = [0x1f6d49, 0x2c7d4f, 0x3a9455];
DEFS['tree-flame'] = {
  variants: 3, colors: [0xe5402b, 0xef5a30, 0xf0703a], collider: { r: 0.4 }, instMerge: true, bulk: true,
  jitter: { s: [0.9, 1.15], lean: 0.02, yaw: true, tint: 0.5 },
  build(P, rng) {
    const H = 1.8 + rng() * 0.5;
    const tx = 0.15 + rng() * 0.25, tz = (rng() - 0.5) * 0.3;
    P.solid(cyl(0.36, 0.56, 0.3, 7, C.barkDark).translate(0, 0.15, 0));
    P.solid(tube([0, 0.1, 0], [tx, H, tz], 0.36, 0.26, 7, 0x7a6352));
    const limbs = 4 + Math.floor(rng() * 2);
    const a0 = rng() * TAU;
    const pads = [[tx, H + 2.15, tz, 1.5]];
    for (let k = 0; k < limbs; k++) {
      const a = a0 + (k / limbs) * TAU + (rng() - 0.5) * 0.5, R = 1.5 + rng() * 0.7;
      const e = [tx + Math.sin(a) * R, H + 1.45 + rng() * 0.5, tz + Math.cos(a) * R];
      const m = [tx + Math.sin(a) * R * 0.45, H + 0.95, tz + Math.cos(a) * R * 0.45];
      P.solid(tube([tx, H - 0.2, tz], m, 0.19, 0.13, 5, 0x86694d));
      P.solid(tube(m, e, 0.13, 0.06, 5, 0x86694d));
      pads.push([e[0] + Math.sin(a) * 0.5, e[1] + 0.3, e[2] + Math.cos(a) * 0.5, 1.45 + rng() * 0.45]);
    }
    for (const [x, y, z, r] of pads) {
      const g = blob(r, 1, rng, 0.16).scale(1, 0.34, 1);
      const [bloom, green] = splitFaces(g, (ny) => (ny > 0.35 ? rng() < 0.88 : ny > -0.05 && rng() < 0.5));
      if (bloom) P.tint(facet(bloom, BLOSSOM_TONES, rng, 0.75).translate(x, y, z));
      if (green) P.solid(facet(green, FLAME_GREENS, rng, 0.5).translate(x, y, z));
    }
  },
};

DEFS.bush = {
  variants: 3, colors: [0x2e8b57, 0x3fa45b, 0x1f7a55, 0x4c9a4a], collider: null, instMerge: true, bulk: true,
  jitter: { s: [0.75, 1.3], lean: 0, yaw: true, tint: 1 },
  build(P, rng, v) {
    const n = 3 + Math.floor(rng() * 2);
    const flower = v === 2 ? pick(rng, [C.coral, C.sunflower, 0xe98aa5]) : null;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + rng(), R = k === 0 ? 0 : 0.35 + rng() * 0.25, r = k === 0 ? 0.62 + rng() * 0.12 : 0.4 + rng() * 0.18;
      const g = blob(r, k === 0 ? 1 : 0, rng, k === 0 ? 0.2 : 0.14).scale(1, 0.82, 1);
      const x = Math.sin(a) * R, z = Math.cos(a) * R, y = r * 0.6;
      if (flower != null) {
        for (let f = 0; f < (k === 0 ? 5 : 3); f++) {
          const fa = rng() * TAU, fe = 0.25 + rng() * 1.0, fr = r * 0.97;
          P.solid(oct(0.08, f % 3 ? flower : C.whitewash).translate(x + Math.sin(fa) * Math.cos(fe) * fr, y + Math.sin(fe) * fr * 0.82, z + Math.cos(fa) * Math.cos(fe) * fr));
        }
        P.tint(facet(g, LEAF_TONES, rng).translate(x, y, z));
      } else P.tint(facet(g, LEAF_TONES, rng).translate(x, y, z));
    }
  },
};

// ── street furniture ─────────────────────────────────────────────────────────
const LAMP_METAL = 0x14506a, LAMP_METAL_D = 0x0e3f55;
DEFS.streetlamp = {
  variants: 2, colors: [C.coral, C.sunflower, C.turquoise, C.whitewash], collider: { r: 0.15 }, bulk: true,
  build(P, rng, v) {
    const M = LAMP_METAL, D = LAMP_METAL_D;
    P.solid(cyl(0.16, 0.21, 0.14, 8, D).translate(0, 0.07, 0));
    P.solid(cyl(0.11, 0.145, 0.78, 8, M).translate(0, 0.51, 0));
    P.solid(cyl(0.14, 0.14, 0.07, 8, D).translate(0, 0.92, 0));
    P.solid(cyl(0.06, 0.09, 5.2, 6, M).translate(0, 3.5, 0));
    P.solid(cyl(0.088, 0.088, 0.08, 6, D).translate(0, 2.7, 0));
    P.solid(ico(0.1, 0, D).translate(0, 6.12, 0));
    const pts = [[0, 6.05, 0], [0, 6.44, 0.32], [0, 6.6, 0.88], [0, 6.58, 1.4]];
    for (let i = 0; i < 3; i++) P.solid(tube(pts[i], pts[i + 1], 0.055, 0.05, 5, M));
    P.solid(tube([0, 5.5, 0], [0, 6.36, 0.5], 0.03, 0.03, 4, D)); // stay
    // lamp head: hooded housing with a glowing lens underneath
    P.solid(box(0.4, 0.09, 0.86, D).translate(0, 6.56, 1.66));
    P.solid(box(0.3, 0.07, 0.6, M).translate(0, 6.63, 1.62));
    P.lamp(box(0.3, 0.06, 0.68, C.cream).translate(0, 6.49, 1.68));
    P.pool(glowCone(0.14, 6.46, 1.5, C.amber, 0.05).translate(0, 0, 1.68), glowCone(0.2, 6.46, 2.7, C.amber, 0.035).translate(0, 0, 1.68));
    P.pool(glowDisc(4.6, C.amber, 0.06).translate(0, 0, 1.68));
    if (v === 1) { // pennant banner on the pavement side
      P.solid(box(0.03, 0.03, 0.62, D).translate(0, 4.92, -0.33), box(0.03, 0.03, 0.62, D).translate(0, 3.72, -0.33));
      P.tint(box(0.025, 1.12, 0.5, sh(1)).translate(0, 4.32, -0.36));
      P.tint(box(0.03, 0.2, 0.5, sh(0.62)).translate(0, 3.86, -0.36));
      P.solid(cyl(0.11, 0.11, 0.032, 8, C.whitewash).rotateZ(Math.PI / 2).translate(0, 4.5, -0.36));
    }
  },
};

// traffic lights: lens colours come from a 4×1 data texture per phase, rewritten when the cycle changes state
const TL = [];
const TL_ON = [[255, 66, 48], [255, 186, 40], [52, 226, 112]], TL_OFF = [[82, 26, 22], [82, 60, 20], [20, 70, 42]];
function writeTL(i, state) {
  const p = TL[i];
  p.state = state;
  for (let k = 0; k < 3; k++) {
    const c = k === state ? TL_ON[k] : TL_OFF[k];
    p.data[k * 4] = c[0]; p.data[k * 4 + 1] = c[1]; p.data[k * 4 + 2] = c[2]; p.data[k * 4 + 3] = 255;
  }
  p.data[15] = 255;
  p.tex.needsUpdate = true;
}
function tlPhase(i) {
  if (!TL[i]) {
    const data = new Uint8Array(16);
    const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    mat.name = 'props-traffic-' + i;
    TL[i] = { data, tex, mat, state: -1 };
    writeTL(i, i === 0 ? 2 : 0);
  }
  return TL[i];
}
const TL_CYCLE = 20; // seconds: 8 green, 2 amber, 10 red; phase 1 runs half a cycle later
let tlExternal = false, tlClock = 0;
function tlStateAt(phase, t) { // 0 red, 1 amber, 2 green
  const u = (((t + phase * TL_CYCLE / 2) % TL_CYCLE) + TL_CYCLE) % TL_CYCLE;
  return u < 8 ? 2 : u < 10 ? 1 : 0;
}
function tickTraffic(t) {
  for (let i = 0; i < 2; i++) {
    if (!TL[i]) continue;
    const s = tlStateAt(i, t);
    if (s !== TL[i].state) writeTL(i, s);
  }
}
function tlTickOnRender() { if (!tlExternal) tickTraffic(performance.now() / 1000); }
/** phase 0 = signals for traffic running along world Z, phase 1 = along world X (decided from the heading) */
function attachTL(mesh, phase) {
  if (phase === 0 || phase === 1) { mesh.material = tlPhase(phase).mat; mesh.onBeforeRender = tlTickOnRender; return; }
  mesh.material = tlPhase(0).mat;
  mesh.onBeforeRender = function () {
    const e = this.matrixWorld.elements;
    this.material = tlPhase(Math.abs(e[10]) >= Math.abs(e[8]) ? 0 : 1).mat;
    this.onBeforeRender = tlTickOnRender;
    tlTickOnRender();
  };
}
function setUV(g, u, v) {
  const a = g.attributes.uv.array;
  for (let i = 0; i < a.length; i += 2) { a[i] = u; a[i + 1] = v; }
  return g;
}
function signalHead(P, x, y, z, s) {
  const Y = 0xeeb21c, M = C.iron;
  P.solid(box(0.36 * s, 1.1 * s, 0.3 * s, Y).translate(x, y, z));
  P.solid(box(0.58 * s, 1.34 * s, 0.035, M).translate(x, y, z - 0.16 * s));
  for (let i = 0; i < 3; i++) {
    const ly = y + (1 - i) * 0.345 * s;
    P.add('tl', setUV(cyl(0.118 * s, 0.118 * s, 0.05, 10, 0xffffff).rotateX(Math.PI / 2), (i + 0.5) / 4, 0.5).translate(x, ly, z + 0.15 * s + 0.012));
    P.solid(box(0.3 * s, 0.03, 0.2 * s, M).translate(x, ly + 0.14 * s, z + 0.24 * s));
    for (const sx of [-1, 1]) P.solid(box(0.025, 0.15 * s, 0.17 * s, M).translate(x + sx * 0.14 * s, ly + 0.065 * s, z + 0.225 * s));
  }
}
DEFS['traffic-light'] = {
  variants: 1, collider: { r: 0.18 },
  build(P) {
    const M = C.iron;
    P.solid(cyl(0.16, 0.21, 0.5, 8, M).translate(0, 0.25, 0));
    P.solid(cyl(0.2, 0.2, 0.06, 8, 0x1f2830).translate(0, 0.5, 0));
    P.solid(cyl(0.075, 0.1, 5.15, 6, M).translate(0, 3.05, 0));
    P.solid(ico(0.1, 0, 0x1f2830).translate(0, 5.66, 0));
    P.solid(tube([0, 5.38, 0], [-2.75, 5.6, 0], 0.065, 0.045, 5, M));
    P.solid(tube([0, 4.55, 0], [-1.0, 5.44, 0], 0.035, 0.035, 4, M));
    P.solid(box(0.07, 0.2, 0.07, M).translate(-2.4, 5.5, 0.02));
    signalHead(P, -2.4, 4.86, 0.06, 1);
    P.solid(box(0.1, 0.1, 0.24, M).translate(0, 3.3, 0.14));
    signalHead(P, 0, 3.3, 0.34, 0.78);
    // pedestrian call box
    P.solid(box(0.16, 0.24, 0.1, 0xeeb21c).translate(0, 1.25, 0.12));
    P.solid(cyl(0.035, 0.035, 0.03, 6, C.steel).rotateX(Math.PI / 2).translate(0, 1.22, 0.18));
  },
};

DEFS.bench = {
  variants: 2, colors: [0xb5773f, 0xc98a4b, 0x1f7a55, 0x19a7a8, 0xf6efe2, 0x2757c9], collider: { w: 1.8, d: 0.62 }, bulk: true,
  build(P, rng, v) {
    const F = C.iron;
    for (const sx of [-1, 1]) {
      const x = sx * 0.78;
      if (v === 0) {
        P.solid(box(0.06, 0.44, 0.07, F).translate(x, 0.22, 0.21));
        P.solid(beam([x, 0, -0.27], [x, 0.44, -0.2], 0.06, 0.07, F));
        P.solid(box(0.06, 0.05, 0.5, F).translate(x, 0.415, 0));
        P.solid(box(0.07, 0.04, 0.5, F).translate(x, 0.67, 0.0));
        P.solid(box(0.05, 0.24, 0.05, F).translate(x, 0.55, 0.2));
      } else {
        P.solid(box(0.14, 0.42, 0.52, C.stone).translate(x, 0.21, 0));
        P.solid(box(0.18, 0.04, 0.56, C.stoneLight).translate(x, 0.42, 0));
      }
      P.solid(beam([x, 0.42, -0.2], [x, 0.93, -0.317], 0.06, 0.06, F));
    }
    for (let i = 0; i < 4; i++) P.tint(box(1.74, 0.036, 0.108, sh(i % 2 ? 1 : 0.86)).translate(0, 0.462, -0.165 + i * 0.125));
    for (let i = 0; i < 3; i++) {
      const y = 0.585 + i * 0.14;
      P.tint(box(1.74, 0.112, 0.03, sh(i % 2 ? 0.86 : 1)).rotateX(-0.225).translate(0, y, -0.2 - (y - 0.42) * 0.229 + 0.045));
    }
  },
};

DEFS.trashcan = {
  variants: 2, colors: [0x1f7a55, 0x0b5f74, 0x2757c9, 0xc9573a, 0x3b4048], collider: { r: 0.32 }, bulk: true,
  build(P, rng, v) {
    if (v === 0) {
      P.solid(cyl(0.2, 0.23, 0.06, 8, C.iron).translate(0, 0.03, 0));
      P.tint(cyl(0.3, 0.25, 0.74, 10, sh(1)).translate(0, 0.43, 0));
      P.solid(cyl(0.294, 0.287, 0.1, 10, C.whitewash, true).translate(0, 0.6, 0));
      P.solid(cyl(0.318, 0.318, 0.06, 10, C.iron).translate(0, 0.8, 0));
      P.solid(cyl(0.27, 0.27, 0.02, 10, C.black).translate(0, 0.835, 0));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.5;
        P.solid(box(0.03, 0.2, 0.03, C.iron).translate(Math.sin(a) * 0.27, 0.93, Math.cos(a) * 0.27));
      }
      P.tint(cyl(0.1, 0.34, 0.13, 10, sh(0.72)).translate(0, 1.085, 0));
      P.solid(ico(0.05, 0, C.iron).translate(0, 1.17, 0));
    } else {
      P.solid(box(0.5, 0.06, 0.5, C.iron).translate(0, 0.03, 0));
      P.tint(box(0.54, 0.7, 0.54, sh(1)).translate(0, 0.41, 0));
      P.solid(box(0.57, 0.05, 0.57, C.iron).translate(0, 0.785, 0));
      P.tint(box(0.54, 0.22, 0.54, sh(0.72)).translate(0, 0.92, 0));
      P.solid(box(0.36, 0.11, 0.56, C.black).translate(0, 0.92, 0));
      P.solid(box(0.6, 0.045, 0.6, C.iron).translate(0, 1.05, 0));
      P.solid(box(0.3, 0.18, 0.012, C.whitewash).translate(0, 0.46, 0.274));
      P.solid(box(0.18, 0.03, 0.014, C.sunflower).translate(0, 0.49, 0.276));
    }
  },
};

DEFS.hydrant = {
  variants: 1, colors: [0xe0452f, 0xe0452f, 0xf7c531, 0xe9622f], collider: { r: 0.22 }, bulk: true,
  build(P) {
    P.tint(cyl(0.17, 0.2, 0.06, 8, sh(0.7)).translate(0, 0.03, 0));
    P.tint(cyl(0.12, 0.14, 0.44, 8, sh(1)).translate(0, 0.28, 0));
    P.tint(cyl(0.155, 0.155, 0.05, 8, sh(0.75)).translate(0, 0.52, 0));
    P.tint(dome(0.135, 8, 3, sh(1)).translate(0, 0.545, 0));
    P.solid(cyl(0.035, 0.045, 0.09, 5, C.steel).translate(0, 0.705, 0));
    for (const sx of [-1, 1]) {
      P.tint(cyl(0.06, 0.06, 0.1, 6, sh(0.85)).rotateZ(Math.PI / 2).translate(sx * 0.16, 0.38, 0));
      P.solid(cyl(0.072, 0.072, 0.04, 6, C.whitewash).rotateZ(Math.PI / 2).translate(sx * 0.215, 0.38, 0));
    }
    P.tint(cyl(0.075, 0.075, 0.1, 6, sh(0.85)).rotateX(Math.PI / 2).translate(0, 0.34, 0.16));
    P.solid(cyl(0.088, 0.088, 0.04, 6, C.whitewash).rotateX(Math.PI / 2).translate(0, 0.34, 0.22));
  },
};

DEFS.mailbox = {
  variants: 1, colors: [0x2757c9, 0xe0452f, 0x2757c9, 0x1f7a55], collider: { w: 0.56, d: 0.5 },
  build(P) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.solid(box(0.05, 0.3, 0.05, C.iron).translate(sx * 0.2, 0.15, sz * 0.16));
    P.tint(box(0.56, 0.05, 0.48, sh(0.62)).translate(0, 0.3, 0));
    P.tint(box(0.52, 0.6, 0.44, sh(1)).translate(0, 0.62, 0));
    P.tint(cyl(0.22, 0.22, 0.52, 10, sh(1)).rotateZ(Math.PI / 2).translate(0, 0.92, 0));
    P.tint(box(0.44, 0.06, 0.08, sh(0.7)).translate(0, 1.0, 0.19));
    P.solid(box(0.36, 0.035, 0.02, C.black).translate(0, 0.945, 0.21));
    P.solid(box(0.34, 0.2, 0.012, C.whitewash).translate(0, 0.66, 0.222));
    P.solid(box(0.24, 0.03, 0.014, C.asphalt).translate(0, 0.7, 0.224), box(0.18, 0.02, 0.014, C.asphalt).translate(-0.03, 0.64, 0.224));
    P.solid(box(0.53, 0.04, 0.45, C.sunflower).translate(0, 0.44, 0));
  },
};

DEFS.bollard = {
  variants: 2, colors: [0x14506a, 0x2b3540], collider: { r: 0.16 }, instMerge: true, bulk: true,
  build(P, rng, v) {
    P.tint(cyl(0.13, 0.165, 0.08, 8, sh(0.75)).translate(0, 0.04, 0));
    P.tint(cyl(0.095, 0.118, 0.66, 8, sh(1)).translate(0, 0.41, 0));
    P.solid(cyl(0.117, 0.119, 0.08, 8, v ? C.sunflower : C.whitewash).translate(0, 0.6, 0));
    P.tint(cyl(0.128, 0.128, 0.045, 8, sh(0.75)).translate(0, 0.76, 0));
    P.tint(dome(0.105, 8, 3, sh(1)).translate(0, 0.78, 0));
  },
};

DEFS.cone = {
  variants: 1, collider: null, bulk: true, jitter: { s: [0.94, 1.06] },
  build(P) {
    const r = (y) => lerp(0.155, 0.032, (y - 0.035) / 0.63);
    const fr = (y0, y1, c) => cyl(r(y1), r(y0), y1 - y0, 8, c).translate(0, (y0 + y1) / 2, 0);
    P.solid(box(0.42, 0.035, 0.42, 0xd9601e).translate(0, 0.0175, 0));
    P.solid(fr(0.035, 0.27, C.orange), fr(0.27, 0.43, C.whitewash), fr(0.43, 0.665, C.orange));
  },
};

DEFS.barrier = {
  variants: 1, collider: { w: 2.0, d: 0.5 }, bulk: true,
  build(P) {
    for (const sx of [-1, 1]) {
      P.solid(box(0.18, 0.09, 0.5, C.rubber).translate(sx * 0.78, 0.045, 0));
      P.solid(box(0.07, 0.98, 0.07, C.steel).translate(sx * 0.78, 0.56, 0));
    }
    const board = (y, h) => {
      for (let i = 0; i < 8; i++) P.solid(box(0.25, h, 0.045, i % 2 ? C.whitewash : C.red).translate(-0.875 + i * 0.25, y, 0.055));
    };
    board(0.86, 0.26); board(0.46, 0.16);
    P.solid(box(0.12, 0.05, 0.12, C.rubber).translate(-0.78, 1.075, 0));
    P.lamp(cyl(0.05, 0.07, 0.11, 6, 0xffb53a).translate(-0.78, 1.155, 0));
  },
};

DEFS.fence = {
  variants: 1, colors: [0xf6efe2], collider: { w: 3.0, d: 0.16 }, instMerge: true, bulk: true,
  build(P) {
    for (const x of [-1.5, 0, 1.5]) {
      P.tint(box(0.13, 1.04, 0.13, sh(0.92)).translate(x, 0.52, 0));
      P.tint(cyl(0, 0.105, 0.1, 4, sh(1)).rotateY(Math.PI / 4).translate(x, 1.09, 0));
    }
    P.tint(box(3.0, 0.09, 0.05, sh(1)).translate(0, 0.84, 0), box(3.0, 0.09, 0.05, sh(1)).translate(0, 0.4, 0));
    for (let i = 0; i < 10; i++) {
      const x = -1.5 + 0.15 + i * 0.3;
      if (Math.abs(x) < 0.1) continue;
      P.tint(box(0.085, 0.82, 0.03, sh(i % 2 ? 0.97 : 0.9)).translate(x, 0.53, 0.04));
    }
  },
};

// street-name signs: one small canvas per distinct name, cached
const TEXT_MATS = new Map();
function textMaterial(text) {
  const key = String(text).toUpperCase().slice(0, 28);
  let m = TEXT_MATS.get(key);
  if (m) return m;
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#1f4fb8'; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#f6efe2'; g.lineWidth = 6; g.strokeRect(9, 9, 494, 110);
  g.fillStyle = '#f7c531'; g.beginPath(); g.arc(50, 64, 17, 0, TAU); g.fill();
  g.fillStyle = '#f6efe2';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 66;
  const font = (s) => `700 ${s}px "Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
  g.font = font(size);
  const maxW = 400;
  const w = g.measureText(key).width;
  if (w > maxW) { size = Math.max(26, Math.floor((size * maxW) / w)); g.font = font(size); }
  g.fillText(key, 284, 68);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: lampOn * 0.18, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.name = 'props-sign:' + key;
  TEXT_MATS.set(key, m);
  return m;
}
DEFS['sign-street'] = {
  variants: 2, collider: { r: 0.08 },
  variantOf: (opts) => (/[|\n]/.test(String(opts.text == null ? '' : opts.text)) ? 1 : 0),
  build(P, rng, v) {
    P.solid(cyl(0.075, 0.1, 0.12, 6, C.steelDark).translate(0, 0.06, 0));
    P.solid(cyl(0.036, 0.042, 2.95, 6, C.steel).translate(0, 1.53, 0));
    P.solid(ico(0.065, 0, C.steelDark).translate(0, 3.03, 0));
    // flag-style blades: each starts at the pole, so two signs planted on one corner at right angles read as a pair
    const bx = 0.7;
    P.solid(box(1.26, 0.32, 0.02, 0x173a8c).translate(bx, 2.78, 0));
    P.solid(box(0.1, 0.36, 0.1, C.steelDark).translate(0, 2.78, 0));
    P.add('text0', new THREE.PlaneGeometry(1.24, 0.31).translate(bx, 2.78, 0.02), new THREE.PlaneGeometry(1.24, 0.31).rotateY(Math.PI).translate(bx, 2.78, -0.02));
    if (v === 1) {
      P.solid(box(0.02, 0.32, 1.26, 0x173a8c).translate(0, 2.42, bx));
      P.solid(box(0.1, 0.36, 0.1, C.steelDark).translate(0, 2.42, 0));
      P.add('text1', new THREE.PlaneGeometry(1.24, 0.31).rotateY(Math.PI / 2).translate(0.02, 2.42, bx), new THREE.PlaneGeometry(1.24, 0.31).rotateY(-Math.PI / 2).translate(-0.02, 2.42, bx));
    }
  },
  decorate(group, t, { text, add }) {
    const names = String(text == null ? 'Marlow St' : text).split(/[|\n]/).map((s) => s.trim()).filter(Boolean);
    if (t.geo.text0) add(t.geo.text0, textMaterial(names[0] || 'Marlow St'), 'text0');
    if (t.geo.text1) add(t.geo.text1, textMaterial(names[1] || names[0] || 'Bay Rd'), 'text1');
  },
  decorateInstanced(addInst, t) {
    if (t.geo.text0) addInst(t.geo.text0, textMaterial('Marlow St'), 'text0', null);
    if (t.geo.text1) addInst(t.geo.text1, textMaterial('Bay Rd'), 'text1', null);
  },
};

// ── painted signage: one 2048² atlas for everything that is lit at night, one small decal sheet for logos ───────
const ATLAS_SIZE = 2048;
const CELL = {
  ad: [[0, 0, 1024, 512], [1024, 0, 1024, 512], [0, 512, 1024, 512], [1024, 512, 1024, 512], [0, 1024, 1024, 512], [1024, 1024, 1024, 512]],
  kiosk: [[0, 1536, 512, 128], [512, 1536, 512, 128], [1024, 1536, 512, 128], [1536, 1536, 512, 128]],
  poster: [[0, 1664, 256, 384], [256, 1664, 256, 384], [512, 1664, 256, 384]],
  bus: [768, 1664, 128, 128],
  route: [768, 1792, 128, 256],
  menu: [[896, 1664, 192, 384], [1088, 1664, 192, 384]],
};
const DECAL_SIZE = 512;
const LOGO = [[0, 0, 512, 170], [0, 170, 512, 170], [0, 340, 512, 170]];

/** plane (faces +Z) whose UVs address one atlas cell; flip = rows stored top-first (DataTexture) */
function uvQuad(w, h, cell, size = ATLAS_SIZE, flip = false) {
  const g = paint(new THREE.PlaneGeometry(w, h), 0xffffff);
  remapUV(g, cell, size, flip);
  return g;
}
function uvDisc(r, seg, cell, size = ATLAS_SIZE) {
  const g = paint(new THREE.CircleGeometry(r, seg), 0xffffff);
  remapUV(g, cell, size, false);
  return g;
}
function remapUV(g, cell, size, flip) {
  const [x, y, w, h] = cell, a = g.attributes.uv.array;
  const u0 = x / size, u1 = (x + w) / size;
  const vb = flip ? (y + h) / size : 1 - (y + h) / size, vt = flip ? y / size : 1 - y / size;
  for (let i = 0; i < a.length; i += 2) { a[i] = u0 + a[i] * (u1 - u0); a[i + 1] = vb + a[i + 1] * (vt - vb); }
}

const F_DISPLAY = '"Arial Black", "Avenir Next Heavy", Impact, "Helvetica Neue", Arial, sans-serif';
const F_COND = '"Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
const F_SERIF = 'Georgia, "Times New Roman", serif';
const F_SCRIPT = '"Snell Roundhand", "Brush Script MT", "Apple Chancery", cursive';
function fitText(g, text, x, y, maxW, size, family, weight = '900') {
  g.font = `${weight} ${size}px ${family}`;
  const w = g.measureText(text).width;
  if (w > maxW) { size = Math.floor((size * maxW) / w); g.font = `${weight} ${size}px ${family}`; }
  g.fillText(text, x, y);
  return size;
}
function spaced(g, text, x, y, gap) { // letter-spaced, left aligned
  let cx = x;
  for (const ch of text) { g.fillText(ch, cx, y); cx += g.measureText(ch).width + gap; }
  return cx - x;
}
function inCell(g, cell, fn) {
  const [x, y, w, h] = cell;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineCap = 'round';
  fn(g, w, h);
  g.restore();
}
const HEX = (n) => '#' + n.toString(16).padStart(6, '0');
function palmSilhouette(g, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = col; g.fillStyle = col;
  g.lineWidth = 9; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(14, -70, 2, -150); g.stroke();
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI * 0.98 + (i / 6) * Math.PI * 0.96;
    g.beginPath(); g.moveTo(2, -150);
    g.quadraticCurveTo(2 + Math.cos(a) * 55, -150 + Math.sin(a) * 50 - 14, 2 + Math.cos(a) * 92, -150 + Math.sin(a) * 40 + 34);
    g.quadraticCurveTo(2 + Math.cos(a) * 50, -150 + Math.sin(a) * 30 + 2, 2, -150);
    g.fill();
  }
  g.restore();
}
function drawFizzBottle(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = '#1f7a55';
  g.beginPath(); g.roundRect(-52, -60, 104, 250, 34); g.fill();
  g.beginPath(); g.moveTo(-52, -30); g.quadraticCurveTo(-24, -90, -22, -170); g.lineTo(22, -170); g.quadraticCurveTo(24, -90, 52, -30); g.fill();
  g.fillStyle = '#ef6f57'; g.beginPath(); g.roundRect(-27, -196, 54, 30, 6); g.fill();
  g.fillStyle = '#f6efe2'; g.beginPath(); g.roundRect(-52, 0, 104, 110, 4); g.fill();
  g.fillStyle = '#e3a53a'; g.beginPath(); g.ellipse(0, 62, 26, 34, 0, 0, TAU); g.fill();
  g.fillStyle = '#3fa45b';
  for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(-8, 32); g.lineTo(i * 13, 2); g.lineTo(8, 32); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.roundRect(-38, -46, 13, 190, 6); g.fill();
  g.restore();
}
function drawFerry(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = '#2757c9'; g.beginPath(); g.moveTo(-190, -40); g.lineTo(200, -40); g.lineTo(160, 22); g.lineTo(-165, 22); g.closePath(); g.fill();
  g.fillStyle = '#f6efe2'; g.fillRect(-190, -52, 390, 14);
  g.beginPath(); g.roundRect(-150, -104, 280, 56, 8); g.fill();
  g.beginPath(); g.roundRect(-96, -146, 150, 46, 8); g.fill();
  g.fillStyle = '#0b5f74';
  for (let i = 0; i < 9; i++) g.fillRect(-134 + i * 29, -90, 18, 18);
  for (let i = 0; i < 4; i++) g.fillRect(-82 + i * 32, -134, 20, 16);
  g.fillStyle = '#ef6f57'; g.fillRect(-8, -196, 46, 52);
  g.fillStyle = '#f6efe2'; g.fillRect(-8, -180, 46, 10);
  g.restore();
}

const AD_PAINTERS = [
  // 0 — soft drink
  (g, w, h) => {
    g.fillStyle = '#f7c531'; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w * 0.8, h * 0.52); g.fillStyle = '#eeb226';
    for (let i = 0; i < 16; i++) { g.rotate(TAU / 16); g.beginPath(); g.moveTo(0, 0); g.lineTo(900, -70); g.lineTo(900, 70); g.fill(); }
    g.fillStyle = '#ef6f57'; g.beginPath(); g.arc(0, 0, 190, 0, TAU); g.fill();
    g.restore();
    drawFizzBottle(g, w * 0.8, h * 0.56, 1.02);
    g.fillStyle = '#6b3e75'; g.font = `700 40px ${F_COND}`; spaced(g, "SUNNY JIM'S", 60, 104, 9);
    g.fillStyle = '#6b3e75'; fitText(g, 'PINEAPPLE', 54, 236, 600, 122, F_DISPLAY);
    g.fillStyle = '#6b3e75'; fitText(g, 'FIZZ', 60, 396, 520, 190, F_DISPLAY);
    g.fillStyle = '#f6efe2'; fitText(g, 'FIZZ', 52, 388, 520, 190, F_DISPLAY);
    g.fillStyle = '#0b5f74'; g.font = `700 58px ${F_SCRIPT}`; g.fillText('Pop the bay!', 64, 470);
  },
  // 1 — radio station
  (g, w, h, noText) => {
    g.fillStyle = '#0b5f74'; g.fillRect(0, 0, w, h);
    g.lineWidth = 26;
    for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? '#19a7a8' : '#128a93'; g.beginPath(); g.arc(150, h + 30, 120 + i * 78, 0, TAU); g.stroke(); }
    g.fillStyle = '#ef6f57'; g.beginPath(); g.arc(150, h + 30, 150, 0, TAU); g.fill();
    g.fillStyle = '#f7c531'; g.beginPath(); g.arc(150, h + 30, 60, 0, TAU); g.fill();
    if (noText) return;
    g.fillStyle = '#f6efe2'; g.font = `700 54px ${F_COND}`; spaced(g, 'RADIO', 420, 120, 26);
    fitText(g, 'TIDE', 404, 318, 580, 240, F_DISPLAY);
    g.fillStyle = '#f7c531'; fitText(g, '98.6 FM', 420, 410, 420, 86, F_DISPLAY);
    g.fillStyle = '#f6efe2'; g.font = `700 50px ${F_SCRIPT}`; g.fillText('warm waves, all day', 430, 474);
  },
  // 2 — fish shack
  (g, w, h, noText) => {
    g.fillStyle = '#ef6f57'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f08a70'; g.beginPath(); g.arc(250, 250, 215, 0, TAU); g.fill();
    g.fillStyle = '#19a7a8'; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 64) g.quadraticCurveTo(x + 32, h - 96, x + 64, h - 58);
    g.lineTo(w, h); g.fill();
    // pelican on a post
    g.fillStyle = '#7d5231'; g.fillRect(226, 350, 44, 170);
    g.fillStyle = '#f6efe2';
    g.beginPath(); g.ellipse(250, 290, 96, 72, -0.25, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(300, 250); g.quadraticCurveTo(350, 180, 316, 118); g.lineTo(282, 128); g.quadraticCurveTo(300, 190, 250, 240); g.fill();
    g.beginPath(); g.arc(306, 112, 36, 0, TAU); g.fill();
    g.fillStyle = '#e3a53a'; g.beginPath(); g.moveTo(326, 92); g.lineTo(486, 150); g.quadraticCurveTo(400, 196, 318, 138); g.fill();
    g.fillStyle = '#111c36'; g.beginPath(); g.arc(312, 104, 6, 0, TAU); g.fill();
    g.fillStyle = '#d9d2c4'; g.beginPath(); g.ellipse(228, 296, 64, 40, -0.5, 0, TAU); g.fill();
    if (noText) return;
    g.fillStyle = '#f6efe2'; fitText(g, 'PELICAN', 520, 150, 460, 104, F_DISPLAY); fitText(g, "PETE'S", 520, 252, 460, 104, F_DISPLAY);
    g.fillStyle = '#111c36'; g.font = `700 56px ${F_COND}`; spaced(g, 'FISH & CHIPS', 524, 330, 6);
    g.fillStyle = '#f7c531'; g.beginPath(); g.roundRect(520, 356, 420, 62, 31); g.fill();
    g.fillStyle = '#111c36'; g.font = `700 36px ${F_COND}`; spaced(g, 'PIER 3 · OPEN LATE', 548, 400, 4);
  },
  // 3 — ferries
  (g, w, h) => {
    g.fillStyle = '#f6efe2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f7c531'; g.beginPath(); g.arc(760, 330, 150, 0, TAU); g.fill();
    g.fillStyle = '#19a7a8'; g.fillRect(0, 330, w, h - 330);
    g.fillStyle = '#128a93'; for (let i = 0; i < 4; i++) g.fillRect(0, 372 + i * 40, w, 12);
    drawFerry(g, 730, 336, 0.95);
    g.fillStyle = '#2757c9'; fitText(g, 'BAY LINE', 52, 150, 470, 112, F_DISPLAY);
    g.fillStyle = '#0b5f74'; g.font = `700 70px ${F_COND}`; spaced(g, 'FERRIES', 56, 240, 20);
    g.fillStyle = '#ef6f57'; g.fillRect(56, 264, 380, 12);
    g.fillStyle = '#f6efe2'; g.font = `700 64px ${F_SCRIPT}`; g.fillText('Islands every hour', 56, 452);
  },
  // 4 — used cars
  (g, w, h) => {
    g.fillStyle = '#6b3e75'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e3a53a'; g.beginPath(); g.arc(250, 380, 230, 0, TAU); g.fill();
    g.fillStyle = '#ef6f57'; g.beginPath(); g.arc(250, 380, 160, 0, TAU); g.fill();
    g.fillStyle = '#3d2147'; g.fillRect(0, 416, w, 96);
    palmSilhouette(g, 120, 430, 1.5, '#3d2147'); palmSilhouette(g, 410, 430, 1.05, '#3d2147');
    // coupe silhouette
    g.fillStyle = '#f6efe2';
    g.beginPath(); g.roundRect(150, 352, 300, 62, 22); g.fill();
    g.beginPath(); g.moveTo(206, 356); g.lineTo(246, 306); g.lineTo(350, 306); g.lineTo(404, 356); g.fill();
    g.fillStyle = '#6b3e75'; g.beginPath(); g.moveTo(226, 352); g.lineTo(254, 318); g.lineTo(296, 318); g.lineTo(296, 352); g.fill();
    g.beginPath(); g.moveTo(308, 352); g.lineTo(308, 318); g.lineTo(344, 318); g.lineTo(380, 352); g.fill();
    g.fillStyle = '#111c36'; g.beginPath(); g.arc(216, 414, 30, 0, TAU); g.arc(388, 414, 30, 0, TAU); g.fill();
    g.fillStyle = '#d9d2c4'; g.beginPath(); g.arc(216, 414, 12, 0, TAU); g.arc(388, 414, 12, 0, TAU); g.fill();
    g.fillStyle = '#f7c531'; fitText(g, 'PALM & SONS', 520, 150, 460, 86, F_DISPLAY);
    g.fillStyle = '#f6efe2'; fitText(g, 'MOTORS', 516, 270, 460, 128, F_DISPLAY);
    g.font = `700 52px ${F_SCRIPT}`; g.fillText('Used cars. New stories.', 522, 350);
    g.fillStyle = '#ef6f57'; g.font = `700 34px ${F_COND}`; spaced(g, 'HARBOUR ROAD · MARLOW BAY', 524, 400, 3);
  },
  // 5 — lighthouse
  (g, w, h, noText) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#111c36'); grd.addColorStop(0.75, '#2a2a5a'); grd.addColorStop(1, '#6b3e75');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f6efe2';
    for (let i = 0; i < 46; i++) { const sx = (i * 197) % w, sy = (i * 89) % 300; g.fillRect(sx, sy, 3 + (i % 3), 3 + (i % 3)); }
    g.fillStyle = 'rgba(255,196,107,.5)'; g.beginPath(); g.moveTo(236, 138); g.lineTo(1024, 20); g.lineTo(1024, 230); g.fill();
    g.fillStyle = 'rgba(255,196,107,.28)'; g.beginPath(); g.moveTo(236, 138); g.lineTo(0, 80); g.lineTo(0, 190); g.fill();
    g.fillStyle = '#0b5f74'; g.fillRect(0, 440, w, 72);
    g.fillStyle = '#19a7a8'; g.fillRect(0, 440, w, 8);
    g.fillStyle = '#3b4048'; g.beginPath(); g.moveTo(60, 446); g.quadraticCurveTo(230, 380, 420, 446); g.fill();
    g.fillStyle = '#f6efe2'; g.beginPath(); g.moveTo(190, 420); g.lineTo(208, 176); g.lineTo(264, 176); g.lineTo(282, 420); g.fill();
    g.fillStyle = '#ef6f57'; g.beginPath(); g.moveTo(203, 250); g.lineTo(269, 250); g.lineTo(273, 310); g.lineTo(199, 310); g.fill();
    g.beginPath(); g.moveTo(194, 366); g.lineTo(278, 366); g.lineTo(282, 420); g.lineTo(190, 420); g.fill();
    g.fillStyle = '#3b4048'; g.fillRect(196, 164, 80, 14);
    g.fillStyle = '#ffc46b'; g.fillRect(212, 112, 48, 52);
    g.fillStyle = '#ef6f57'; g.beginPath(); g.moveTo(202, 114); g.lineTo(236, 78); g.lineTo(270, 114); g.fill();
    if (noText) return;
    g.fillStyle = '#ffc46b'; g.font = `700 50px ${F_COND}`; spaced(g, 'VISIT THE', 486, 300, 16);
    g.fillStyle = '#f6efe2'; fitText(g, 'LIGHTHOUSE', 480, 394, 510, 100, F_DISPLAY);
    g.fillStyle = '#19a7a8'; g.font = `700 36px ${F_COND}`; spaced(g, 'MARLOW BAY · EST. 1894', 486, 432, 5);
  },
];

function paintAtlas(g) {
  g.fillStyle = '#f6efe2'; g.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  CELL.ad.forEach((cell, i) => inCell(g, cell, AD_PAINTERS[i]));
  // kiosk fascia signs
  const signs = [
    ['FRESH JUICE', '#f7c531', '#6b3e75', (gg) => { gg.fillStyle = '#f2792e'; gg.beginPath(); gg.arc(64, 64, 40, 0, TAU); gg.fill(); gg.strokeStyle = '#f7e3b0'; gg.lineWidth = 5; for (let i = 0; i < 4; i++) { gg.beginPath(); gg.moveTo(64 - Math.cos(i * 0.785) * 36, 64 - Math.sin(i * 0.785) * 36); gg.lineTo(64 + Math.cos(i * 0.785) * 36, 64 + Math.sin(i * 0.785) * 36); gg.stroke(); } }],
    ['COLD ICES', '#19a7a8', '#f6efe2', (gg) => { gg.fillStyle = '#e3a53a'; gg.beginPath(); gg.moveTo(40, 58); gg.lineTo(88, 58); gg.lineTo(64, 118); gg.fill(); gg.fillStyle = '#f6efe2'; gg.beginPath(); gg.arc(64, 46, 28, 0, TAU); gg.fill(); gg.fillStyle = '#ef6f57'; gg.beginPath(); gg.arc(64, 22, 9, 0, TAU); gg.fill(); }],
    ['BAY GAZETTE', '#f6efe2', '#111c36', (gg) => { gg.fillStyle = '#111c36'; gg.fillRect(30, 30, 68, 68); gg.fillStyle = '#f6efe2'; gg.fillRect(38, 40, 52, 10); for (let i = 0; i < 4; i++) gg.fillRect(38, 58 + i * 9, i % 2 ? 40 : 52, 4); }],
    ['HOT PATTIES', '#e0452f', '#f6efe2', (gg) => { gg.fillStyle = '#f7c531'; gg.beginPath(); gg.moveTo(64, 14); gg.quadraticCurveTo(112, 70, 64, 114); gg.quadraticCurveTo(16, 70, 64, 14); gg.fill(); gg.fillStyle = '#f6efe2'; gg.beginPath(); gg.arc(64, 84, 18, 0, TAU); gg.fill(); }],
  ];
  signs.forEach(([text, bg, fg, icon], i) => inCell(g, CELL.kiosk[i], (gg, w, h) => {
    gg.fillStyle = bg; gg.fillRect(0, 0, w, h);
    gg.strokeStyle = fg; gg.lineWidth = 6; gg.strokeRect(8, 8, w - 16, h - 16);
    icon(gg);
    gg.fillStyle = fg;
    if (i === 2) fitText(gg, 'The Bay Gazette', 122, 86, 360, 60, F_SERIF, 'italic 700'); else fitText(gg, text, 122, 90, 360, 72, F_DISPLAY);
  }));
  // portrait posters for the bus shelter
  inCell(g, CELL.poster[0], (gg, w, h) => {
    gg.fillStyle = '#f7c531'; gg.fillRect(0, 0, w, h);
    gg.fillStyle = '#ef6f57'; gg.beginPath(); gg.arc(128, 150, 96, 0, TAU); gg.fill();
    drawFizzBottle(gg, 128, 164, 0.62);
    gg.fillStyle = '#6b3e75'; fitText(gg, 'FIZZ', 26, 352, 204, 96, F_DISPLAY);
    gg.font = `700 22px ${F_COND}`; spaced(gg, "SUNNY JIM'S", 28, 40, 5);
  });
  inCell(g, CELL.poster[1], (gg, w, h) => {
    gg.fillStyle = '#0b5f74'; gg.fillRect(0, 0, w, h);
    gg.lineWidth = 14; for (let i = 0; i < 8; i++) { gg.strokeStyle = i % 2 ? '#19a7a8' : '#128a93'; gg.beginPath(); gg.arc(128, 400, 60 + i * 40, 0, TAU); gg.stroke(); }
    gg.fillStyle = '#ef6f57'; gg.beginPath(); gg.arc(128, 400, 70, 0, TAU); gg.fill();
    gg.fillStyle = '#f6efe2'; gg.font = `700 26px ${F_COND}`; spaced(gg, 'RADIO', 30, 60, 12);
    fitText(gg, 'TIDE', 26, 150, 204, 100, F_DISPLAY);
    gg.fillStyle = '#f7c531'; fitText(gg, '98.6 FM', 30, 204, 190, 46, F_DISPLAY);
  });
  inCell(g, CELL.poster[2], (gg, w, h) => {
    gg.fillStyle = '#f6efe2'; gg.fillRect(0, 0, w, h);
    gg.fillStyle = '#f7c531'; gg.beginPath(); gg.arc(170, 250, 70, 0, TAU); gg.fill();
    gg.fillStyle = '#19a7a8'; gg.fillRect(0, 250, w, h - 250);
    gg.fillStyle = '#128a93'; for (let i = 0; i < 4; i++) gg.fillRect(0, 286 + i * 26, w, 8);
    drawFerry(gg, 124, 254, 0.42);
    gg.fillStyle = '#2757c9'; fitText(gg, 'BAY LINE', 22, 74, 212, 52, F_DISPLAY);
    gg.fillStyle = '#0b5f74'; gg.font = `700 30px ${F_COND}`; spaced(gg, 'FERRIES', 24, 112, 9);
    gg.fillStyle = '#f6efe2'; gg.font = `700 30px ${F_SCRIPT}`; gg.fillText('Islands every hour', 20, 356);
  });
  // bus-stop roundel and timetable
  inCell(g, CELL.bus, (gg, w, h) => {
    gg.fillStyle = '#2757c9'; gg.fillRect(0, 0, w, h);
    gg.strokeStyle = '#f6efe2'; gg.lineWidth = 7; gg.beginPath(); gg.arc(64, 64, 54, 0, TAU); gg.stroke();
    gg.fillStyle = '#f6efe2'; gg.beginPath(); gg.roundRect(30, 30, 68, 42, 9); gg.fill();
    gg.fillStyle = '#2757c9'; gg.fillRect(36, 37, 26, 16); gg.fillRect(66, 37, 26, 16);
    gg.fillStyle = '#f6efe2'; gg.beginPath(); gg.arc(44, 76, 8, 0, TAU); gg.arc(84, 76, 8, 0, TAU); gg.fill();
    gg.textAlign = 'center'; gg.font = `900 22px ${F_DISPLAY}`; gg.fillText('BUS', 64, 106);
  });
  inCell(g, CELL.route, (gg, w, h) => {
    gg.fillStyle = '#f6efe2'; gg.fillRect(0, 0, w, h);
    gg.fillStyle = '#2757c9'; gg.fillRect(0, 0, w, 44);
    gg.fillStyle = '#f6efe2'; gg.font = `700 24px ${F_COND}`; gg.fillText('ROUTES', 12, 31);
    const rows = [['7', 'Strand', '#ef6f57'], ['12', 'Old Quay', '#19a7a8'], ['N3', 'Heights', '#6b3e75'], ['21', 'Docks', '#e3a53a'], ['4', 'Park', '#1f7a55']];
    rows.forEach(([n, name, c], i) => {
      gg.fillStyle = c; gg.beginPath(); gg.roundRect(10, 56 + i * 38, 36, 28, 6); gg.fill();
      gg.fillStyle = '#f6efe2'; gg.font = `700 19px ${F_COND}`; gg.textAlign = 'center'; gg.fillText(n, 28, 77 + i * 38);
      gg.fillStyle = '#111c36'; gg.textAlign = 'left'; gg.font = `700 18px ${F_COND}`; gg.fillText(name, 54, 77 + i * 38);
    });
  });
  // chalk menu boards
  CELL.menu.forEach((cell, k) => inCell(g, cell, (gg, w, h) => {
    gg.fillStyle = '#2b3540'; gg.fillRect(0, 0, w, h);
    gg.strokeStyle = '#b5773f'; gg.lineWidth = 12; gg.strokeRect(6, 6, w - 12, h - 12);
    gg.fillStyle = '#f6efe2'; gg.textAlign = 'center'; gg.font = `700 34px ${F_SCRIPT}`; gg.fillText(k ? 'Today' : 'Menu', w / 2, 62);
    gg.textAlign = 'left';
    for (let i = 0; i < 7; i++) {
      gg.fillStyle = '#e8e2d4'; gg.fillRect(26, 92 + i * 38, 70 + ((i * 37 + k * 23) % 40), 7);
      gg.fillStyle = i % 3 === k ? '#ef6f57' : '#f7c531'; gg.fillRect(140, 92 + i * 38, 28, 7);
    }
  }));
}

let ATLAS = null, DECALS = null;
function atlasTexture() {
  if (ATLAS) return ATLAS;
  const cv = document.createElement('canvas');
  cv.width = cv.height = ATLAS_SIZE;
  paintAtlas(cv.getContext('2d'));
  ATLAS = new THREE.CanvasTexture(cv);
  ATLAS.colorSpace = THREE.SRGBColorSpace;
  ATLAS.anisotropy = 8;
  return ATLAS;
}
function decalTexture() {
  if (DECALS) return DECALS;
  const cv = document.createElement('canvas');
  cv.width = cv.height = DECAL_SIZE;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#ffffff'; g.strokeStyle = '#ffffff'; g.lineCap = 'round';
  inCell(g, LOGO[0], (gg, w, h) => { // HALCYON LINES — a bird mark
    gg.lineWidth = 15;
    gg.beginPath(); gg.moveTo(26, 96); gg.quadraticCurveTo(62, 34, 92, 86); gg.quadraticCurveTo(124, 34, 158, 96); gg.stroke();
    fitText(gg, 'HALCYON', 180, 104, 320, 78, F_DISPLAY);
    gg.font = `700 30px ${F_COND}`; spaced(gg, 'LINES · MARLOW BAY', 184, 144, 5);
  });
  inCell(g, LOGO[1], (gg, w, h) => { // TIDEWAY — three waves
    fitText(gg, 'TIDEWAY', 24, 96, 464, 104, F_DISPLAY);
    gg.lineWidth = 9;
    for (let k = 0; k < 2; k++) { gg.beginPath(); gg.moveTo(28, 122 + k * 22); for (let x = 28; x < 480; x += 56) gg.quadraticCurveTo(x + 28, 104 + k * 22, x + 56, 122 + k * 22); gg.stroke(); }
  });
  inCell(g, LOGO[2], (gg, w, h) => { // BLUEFIN CARGO — fish
    gg.beginPath(); gg.ellipse(92, 84, 62, 34, 0, 0, TAU); gg.fill();
    gg.beginPath(); gg.moveTo(22, 84); gg.lineTo(-8 + 10, 48); gg.lineTo(2, 120); gg.fill();
    gg.globalCompositeOperation = 'destination-out'; gg.beginPath(); gg.arc(124, 76, 8, 0, TAU); gg.fill(); gg.globalCompositeOperation = 'source-over';
    fitText(gg, 'BLUEFIN', 176, 94, 320, 84, F_DISPLAY);
    gg.font = `700 34px ${F_COND}`; spaced(gg, 'CARGO', 180, 138, 22);
  });
  const img = g.getImageData(0, 0, DECAL_SIZE, DECAL_SIZE);
  const d = new Uint8Array(img.data.buffer.slice(0));
  for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = 255; } // pure white ink, alpha carries the shape
  DECALS = new THREE.DataTexture(d, DECAL_SIZE, DECAL_SIZE, THREE.RGBAFormat);
  DECALS.colorSpace = THREE.SRGBColorSpace;
  DECALS.magFilter = THREE.LinearFilter; DECALS.minFilter = THREE.LinearMipmapLinearFilter; DECALS.generateMipmaps = true;
  DECALS.anisotropy = 8;
  DECALS.needsUpdate = true;
  return DECALS;
}
function adsMaterial() {
  if (!MAT.ads) {
    const tex = atlasTexture();
    MAT.ads = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: lampOn * 0.85, roughness: 0.8, metalness: 0 });
    MAT.ads.name = 'props-ads';
  }
  return MAT.ads;
}
function decalMaterial() {
  if (!MAT.decal) {
    MAT.decal = new THREE.MeshStandardMaterial({
      map: decalTexture(), transparent: true, depthWrite: false, roughness: 0.85, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    MAT.decal.name = 'props-decal';
  }
  return MAT.decal;
}
BUCKET_MAT.ads = adsMaterial;
BUCKET_MAT.decal = decalMaterial;
NIGHT_HOOKS.push((on) => { if (MAT.ads) MAT.ads.emissiveIntensity = on * 0.85; });

// ── shared bits ──────────────────────────────────────────────────────────────
const GREEN_ABS = [0x1f6d49, 0x2e8b57, 0x3fa45b, 0x6cc063];
/** striped fabric awning hanging off a wall: top edge a = [y, z], lower edge b = [y, z] */
function awning(P, width, a, b, n, drop = 0.16) {
  const T = new TriBuf(), S = new TriBuf();
  const w = width / n, x0 = -width / 2;
  for (let i = 0; i < n; i++) {
    const xa = x0 + i * w, xb = xa + w, buf = i % 2 ? S : T, c = i % 2 ? C.whitewash : sh(1), cu = i % 2 ? 0xcfc8ba : sh(0.55);
    buf.both([xa, a[0], a[1]], [xa, b[0], b[1]], [xb, b[0], b[1]], [xb, a[0], a[1]], c, cu);
    buf.both([xa, b[0], b[1]], [xa, b[0] - drop, b[1]], [xb, b[0] - drop, b[1]], [xb, b[0], b[1]], c, cu);
  }
  for (const sx of [-1, 1]) { // closed cheeks
    const x = sx * width / 2;
    T.triBoth([x, a[0], a[1]], [x, b[0], b[1]], [x, b[0], a[1]], sh(0.8), sh(0.55));
  }
  P.tint(T.geom()); P.solid(S.geom());
}
/** recolour faces of a painted geometry by centroid */
function recolor(g, fn) {
  const p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const hex = fn(cx, cy, cz);
    if (hex == null) continue;
    const k = rgb(hex);
    for (let j = 0; j < 3; j++) c.setXYZ(i + j, k[0], k[1], k[2]);
  }
  return g;
}
/** four-sided tapered tub (open-topped look comes from whatever is put on top) */
function tub(w0, d0, w1, d1, y0, y1, c) {
  const T = new TriBuf(), o = [0, (y0 + y1) / 2, 0];
  const a = [[-w0 / 2, y0, -d0 / 2], [w0 / 2, y0, -d0 / 2], [w0 / 2, y0, d0 / 2], [-w0 / 2, y0, d0 / 2]];
  const b = [[-w1 / 2, y1, -d1 / 2], [w1 / 2, y1, -d1 / 2], [w1 / 2, y1, d1 / 2], [-w1 / 2, y1, d1 / 2]];
  for (let i = 0; i < 4; i++) T.quadOut(a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i], c, o);
  T.quadOut(a[0], a[1], a[2], a[3], c, o).quadOut(b[0], b[1], b[2], b[3], c, o);
  return T.geom();
}

// ── planters ─────────────────────────────────────────────────────────────────
DEFS.planter = {
  variants: 3, colors: [C.terracotta, C.whitewash, C.cobalt, C.ochre, C.turquoise], collider: { w: 1.1, d: 1.1 }, bulk: true,
  build(P, rng, v) {
    if (v === 1) {
      P.tint(cyl(0.54, 0.4, 0.6, 10, sh(1)).translate(0, 0.3, 0));
      P.tint(cyl(0.58, 0.58, 0.09, 10, sh(0.78)).translate(0, 0.62, 0));
      P.solid(cyl(0.5, 0.5, 0.03, 10, C.soil).translate(0, 0.67, 0));
      const n = 11;
      for (let i = 0; i < n; i++) { // agave rosette
        const a = (i / n) * TAU + rng() * 0.3, el = i < 4 ? 1.2 - rng() * 0.2 : 0.45 + rng() * 0.4, L = i < 4 ? 0.62 : 0.72 + rng() * 0.2;
        const g = cyl(0, 0.1, L, 4, i % 2 ? 0x4f9d7a : 0x6db38a).scale(1, 1, 0.38).translate(0, L / 2, 0);
        g.rotateX(Math.PI / 2 - el).rotateY(a).translate(0, 0.68, 0);
        P.solid(g);
      }
    } else {
      P.tint(tub(0.84, 0.84, 1.06, 1.06, 0, 0.6, sh(1)));
      P.tint(box(1.12, 0.09, 1.12, sh(0.78)).translate(0, 0.62, 0));
      P.solid(box(0.98, 0.03, 0.98, C.soil).translate(0, 0.675, 0));
      if (v === 0) {
        P.solid(facet(blob(0.52, 1, rng, 0.18).scale(1, 0.85, 1), GREEN_ABS, rng).translate(0, 1.02, 0));
        const fl = pick(rng, [C.coral, C.sunflower, C.whitewash, 0xe98aa5]);
        for (let f = 0; f < 7; f++) {
          const fa = rng() * TAU, fe = 0.2 + rng() * 1.1;
          P.solid(ico(0.07, 0, fl).translate(Math.sin(fa) * Math.cos(fe) * 0.5, 1.02 + Math.sin(fe) * 0.43, Math.cos(fa) * Math.cos(fe) * 0.5));
        }
      } else {
        const T = new TriBuf();
        const n = 7;
        for (let k = 0; k < n; k++) frond(T, [0, 0.72, 0], (k / n) * TAU + rng() * 0.4, 1.0 + rng() * 0.3, 1.3 + rng() * 0.5, 1.1 + rng() * 0.5, 0.2, k, 4, GREEN_ABS);
        P.solid(T.geom());
        P.solid(cyl(0.07, 0.1, 0.2, 5, C.barkB).translate(0, 0.76, 0));
      }
    }
  },
};

// ── bus stop ─────────────────────────────────────────────────────────────────
DEFS['bus-stop'] = {
  variants: 3, colors: [C.turquoise, C.cobalt, C.coral, C.bottle], collider: { w: 3.7, d: 1.5 },
  build(P, rng, v) {
    const F = 0x2f3b46, G = 0xbfe8e6;
    for (const x of [-1.72, 0, 1.72]) {
      P.solid(box(0.09, 2.44, 0.09, F).translate(x, 1.22, -0.62));
      P.solid(beam([x, 2.42, -0.62], [x, 2.52, 0.9], 0.07, 0.07, F));
    }
    P.tint(box(3.9, 0.09, 1.8, sh(1)).rotateX(-0.066).translate(0, 2.55, 0.14));
    P.solid(box(3.92, 0.16, 0.05, C.whitewash).rotateX(-0.066).translate(0, 2.6, 1.04));
    P.glass(box(3.35, 1.55, 0.03, G).translate(0, 1.3, -0.62));
    P.solid(box(3.44, 0.06, 0.06, F).translate(0, 0.5, -0.62), box(3.44, 0.06, 0.06, F).translate(0, 2.1, -0.62));
    P.tint(box(3.35, 0.1, 0.036, sh(1)).translate(0, 1.22, -0.62));
    // lit poster box closes the left end, glass the right
    P.solid(box(0.14, 1.9, 1.16, F).translate(-1.72, 1.25, 0.02));
    P.add('ads', uvQuad(1.04, 1.56, CELL.poster[v % 3]).rotateY(-Math.PI / 2).translate(-1.795, 1.27, 0.02));
    P.add('ads', uvQuad(1.04, 1.56, CELL.poster[(v + 1) % 3]).rotateY(Math.PI / 2).translate(-1.645, 1.27, 0.02));
    P.glass(box(0.03, 1.55, 1.0, G).translate(1.72, 1.3, -0.08));
    P.solid(box(0.06, 0.06, 1.1, F).translate(1.72, 2.1, -0.08), box(0.06, 0.06, 1.1, F).translate(1.72, 0.5, -0.08));
    // bench
    P.solid(box(2.3, 0.06, 0.42, C.woodLight).translate(0.3, 0.5, -0.34));
    for (const x of [-0.6, 1.2]) P.solid(box(0.06, 0.47, 0.3, F).translate(x, 0.235, -0.34));
    // light strip + glow on the pavement
    P.lamp(box(2.9, 0.04, 0.16, C.cream).translate(0, 2.44, 0.0));
    P.pool(glowDisc(2.7, C.amber, 0.06, 14, 0.6, 0.26).scale(1.25, 1, 0.8).translate(0, 0, 0.2));
    // stop flag
    P.solid(cyl(0.07, 0.09, 0.1, 6, F).translate(2.12, 0.05, 0.72));
    P.solid(cyl(0.035, 0.04, 2.9, 6, C.steel).translate(2.12, 1.45, 0.72));
    P.solid(cyl(0.31, 0.31, 0.04, 16, 0x173a8c).rotateZ(Math.PI / 2).translate(2.12, 2.66, 0.72));
    P.add('ads', uvDisc(0.29, 16, CELL.bus).rotateY(Math.PI / 2).translate(2.142, 2.66, 0.72), uvDisc(0.29, 16, CELL.bus).rotateY(-Math.PI / 2).translate(2.098, 2.66, 0.72));
    P.solid(box(0.035, 0.54, 0.28, C.whitewash).translate(2.12, 1.55, 0.72));
    P.add('ads', uvQuad(0.25, 0.5, CELL.route).rotateY(Math.PI / 2).translate(2.14, 1.55, 0.72), uvQuad(0.25, 0.5, CELL.route).rotateY(-Math.PI / 2).translate(2.1, 1.55, 0.72));
  },
};

// ── billboard ────────────────────────────────────────────────────────────────
DEFS.billboard = {
  variants: 6, collider: { w: 4.9, d: 0.5 },
  build(P, rng, v) {
    const F = 0x2f3b46, W = 8, Hh = 4, cy = 7.5;
    for (const sx of [-1, 1]) {
      P.solid(box(0.62, 0.26, 0.62, C.stone).translate(sx * 2.2, 0.13, 0));
      P.solid(box(0.3, 5.45, 0.3, F).translate(sx * 2.2, 2.85, 0));
      P.solid(box(0.16, Hh, 0.14, F).translate(sx * 2.2, cy, -0.2));
      P.solid(box(0.16, Hh, 0.14, F).translate(sx * 3.6, cy, -0.2));
    }
    P.solid(beam([-2.2, 0.7, 0], [2.2, 4.9, 0], 0.1, 0.1, F), beam([2.2, 0.7, 0], [-2.2, 4.9, 0], 0.1, 0.1, F));
    P.solid(box(4.7, 0.16, 0.16, F).translate(0, 5.05, 0));
    P.solid(box(W + 0.4, 0.2, 0.34, F).translate(0, cy - Hh / 2 - 0.2, 0));
    P.solid(box(W + 0.36, Hh + 0.36, 0.2, 0x222b33).translate(0, cy, 0));
    P.add('ads', uvQuad(W, Hh, CELL.ad[v]).translate(0, cy, 0.104));
    P.add('ads', uvQuad(W, Hh, CELL.ad[(v + 3) % 6]).rotateY(Math.PI).translate(0, cy, -0.104));
    P.add('text0', new THREE.PlaneGeometry(W, Hh).translate(0, cy, 0.104), new THREE.PlaneGeometry(W, Hh).rotateY(Math.PI).translate(0, cy, -0.104)); // used when custom copy is given
    // catwalk, rail and up-lights
    P.solid(box(W + 0.36, 0.06, 0.66, C.steelDark).translate(0, cy - Hh / 2 - 0.3, 0.5));
    P.solid(box(W + 0.36, 0.04, 0.04, F).translate(0, cy - Hh / 2 + 0.25, 0.8));
    for (let i = 0; i < 5; i++) P.solid(box(0.04, 0.55, 0.04, F).translate(-4.1 + i * 2.05, cy - Hh / 2 - 0.02, 0.8));
    for (let i = 0; i < 4; i++) {
      const x = -3 + i * 2;
      P.solid(beam([x, cy - Hh / 2 - 0.28, 0.6], [x, cy - Hh / 2 - 0.05, 1.3], 0.05, 0.05, F));
      P.solid(box(0.5, 0.1, 0.24, F).translate(x, cy - Hh / 2 - 0.03, 1.36));
      P.lamp(box(0.42, 0.04, 0.17, C.cream).translate(x, cy - Hh / 2 + 0.035, 1.35));
    }
  },
};

// ── kiosk ────────────────────────────────────────────────────────────────────
DEFS.kiosk = {
  variants: 4, colors: [C.coral, C.turquoise, C.cobalt, C.sunflower, C.bottle], collider: { w: 2.5, d: 2.1 },
  build(P, rng, v) {
    const W = 2.4, D = 2.0, WW = C.whitewash, F = 0x2f3b46;
    P.solid(box(W + 0.16, 0.12, D + 0.16, C.stone).translate(0, 0.06, 0));
    P.tint(box(W, 1.0, D, sh(1)).translate(0, 0.62, 0));
    for (let i = 0; i < 6; i++) P.tint(box(0.05, 0.9, 0.02, sh(0.7)).translate(-1.0 + i * 0.4, 0.62, D / 2 + 0.005)); // plank grooves
    P.solid(box(W + 0.05, 0.08, D + 0.05, WW).translate(0, 1.15, 0));
    P.solid(box(W, 1.3, 0.1, WW).translate(0, 1.84, -D / 2 + 0.05));
    for (const sx of [-1, 1]) {
      P.solid(box(0.1, 1.3, D, WW).translate(sx * (W / 2 - 0.05), 1.84, 0));
      P.tint(box(0.02, 0.86, 1.1, sh(0.8)).translate(sx * (W / 2 + 0.005), 1.82, 0));
      P.solid(box(0.14, 1.3, 0.14, WW).translate(sx * (W / 2 - 0.07), 1.84, D / 2 - 0.07));
    }
    // inside: counter floor, warm back wall, shelves of goods
    P.solid(box(W - 0.2, 0.04, D - 0.2, C.woodDark).translate(0, 1.2, 0));
    P.lamp(box(W - 0.24, 1.2, 0.04, C.cream).translate(0, 1.84, -D / 2 + 0.13));
    const goods = [C.coral, C.sunflower, C.turquoise, C.cobalt, C.whitewash, C.plum, C.orange, C.palm];
    for (let s = 0; s < 2; s++) {
      const y = 1.58 + s * 0.42;
      P.solid(box(W - 0.4, 0.04, 0.24, C.wood).translate(0, y, -D / 2 + 0.3));
      for (let i = 0; i < 8; i++) {
        const x = -0.86 + i * 0.245, c = pick(rng, goods), h = 0.16 + rng() * 0.14;
        P.solid((i + s) % 3 ? box(0.14, h, 0.14, c).translate(x, y + 0.02 + h / 2, -D / 2 + 0.3) : cyl(0.06, 0.07, h, 6, c).translate(x, y + 0.02 + h / 2, -D / 2 + 0.3));
      }
    }
    // serving shelf
    P.solid(box(W + 0.1, 0.06, 0.52, C.woodLight).translate(0, 1.21, D / 2 + 0.16));
    for (const sx of [-1, 1]) P.solid(beam([sx * 0.9, 0.86, D / 2], [sx * 0.9, 1.18, D / 2 + 0.36], 0.05, 0.05, F));
    // roof, fascia sign, awning
    P.solid(box(W + 0.5, 0.12, D + 0.5, WW).translate(0, 2.55, 0));
    P.tint(box(W + 0.3, 0.1, D + 0.3, sh(0.78)).translate(0, 2.66, 0));
    P.solid(box(2.24, 0.64, 0.1, F).translate(0, 3.04, D / 2 - 0.12));
    for (const sx of [-1, 1]) P.solid(box(0.06, 0.2, 0.06, F).translate(sx * 0.9, 2.75, D / 2 - 0.12));
    P.add('ads', uvQuad(2.12, 0.53, CELL.kiosk[v]).translate(0, 3.04, D / 2 - 0.066));
    awning(P, W + 0.36, [2.5, D / 2 + 0.02], [2.02, D / 2 + 1.0], 8);
    P.add('ads', uvQuad(0.42, 0.84, CELL.menu[v % 2]).translate(-0.82, 0.62, D / 2 + 0.022));
    // counter dressing by trade
    const cz = D / 2 + 0.2, cyy = 1.24;
    if (v === 0) {
      for (let i = 0; i < 5; i++) P.solid(ico(0.075, 0, i % 2 ? C.orange : C.sunflower).translate(0.35 + (i % 3) * 0.16, cyy + 0.075 + (i > 2 ? 0.12 : 0), cz + (i > 2 ? 0 : (i % 2) * 0.06)));
      P.solid(cyl(0.09, 0.07, 0.26, 7, 0xf2a03a).translate(-0.3, cyy + 0.13, cz), cyl(0.1, 0.1, 0.03, 7, C.steel).translate(-0.3, cyy + 0.27, cz));
    } else if (v === 1) {
      P.solid(box(0.7, 0.3, 0.36, 0xcfe9ea).translate(0.4, cyy + 0.15, cz - 0.02), box(0.72, 0.03, 0.38, C.steel).translate(0.4, cyy + 0.31, cz - 0.02));
      for (let i = 0; i < 3; i++) P.solid(cyl(0.05, 0.012, 0.16, 6, 0xd9a35a).translate(-0.45 + i * 0.15, cyy + 0.08, cz), ico(0.058, 0, [0xf6c9d4, C.whitewash, 0xbfe8c9][i]).translate(-0.45 + i * 0.15, cyy + 0.19, cz));
    } else if (v === 2) {
      for (let i = 0; i < 6; i++) P.solid(box(0.26, 0.34, 0.02, pick(rng, goods)).rotateX(-0.3).translate(0.0 + (i % 3) * 0.3, 0.42 + Math.floor(i / 3) * 0.4, D / 2 + 0.06));
      P.solid(box(0.5, 0.12, 0.34, C.whitewash).translate(0.5, cyy + 0.06, cz), box(0.5, 0.12, 0.34, 0xe8e2d4).translate(-0.2, cyy + 0.06, cz));
    } else {
      P.solid(box(0.8, 0.1, 0.4, C.iron).translate(0.35, cyy + 0.05, cz), box(0.74, 0.02, 0.34, C.steelDark).translate(0.35, cyy + 0.11, cz));
      for (let i = 0; i < 4; i++) P.solid(cyl(0.07, 0.07, 0.04, 7, i % 2 ? 0xd98a3a : 0xc9703a).translate(0.1 + i * 0.17, cyy + 0.14, cz));
      P.solid(cyl(0.035, 0.045, 0.2, 6, C.red).translate(-0.35, cyy + 0.1, cz), cyl(0.035, 0.045, 0.2, 6, C.sunflower).translate(-0.48, cyy + 0.1, cz));
    }
  },
};

// ── food cart ────────────────────────────────────────────────────────────────
DEFS['food-cart'] = {
  variants: 3, colors: [C.coral, C.turquoise, C.sunflower, C.cobalt], collider: { w: 2.1, d: 1.2 },
  build(P, rng, v) {
    const bx = -0.05;
    P.tint(box(1.5, 0.62, 0.86, sh(1)).translate(bx, 0.88, 0));
    P.solid(box(1.52, 0.1, 0.88, C.whitewash).translate(bx, 0.72, 0));
    P.solid(box(1.62, 0.05, 0.98, C.steel).translate(bx, 1.215, 0));
    P.solid(box(1.4, 0.06, 0.7, C.iron).translate(bx, 0.54, 0));
    for (const sz of [-1, 1]) {
      P.solid(cyl(0.37, 0.37, 0.07, 12, C.rubber).rotateX(Math.PI / 2).translate(bx - 0.3, 0.37, sz * 0.5));
      P.tint(cyl(0.28, 0.28, 0.076, 12, sh(0.72)).rotateX(Math.PI / 2).translate(bx - 0.3, 0.37, sz * 0.5));
      P.solid(cyl(0.08, 0.08, 0.09, 8, C.whitewash).rotateX(Math.PI / 2).translate(bx - 0.3, 0.37, sz * 0.5));
      P.solid(box(0.05, 0.54, 0.05, C.iron).translate(bx + 0.62, 0.27, sz * 0.32));
      P.solid(tube([bx + 0.75, 1.02, sz * 0.36], [bx + 1.1, 1.1, sz * 0.36], 0.02, 0.02, 5, C.steel));
      for (const sx of [-1, 1]) P.solid(tube([bx + sx * 0.72, 1.22, sz * 0.43], [bx + sx * 0.72, 2.1, sz * 0.43], 0.018, 0.018, 4, C.steel));
    }
    P.solid(tube([bx + 1.1, 1.1, -0.36], [bx + 1.1, 1.1, 0.36], 0.022, 0.022, 5, C.wood));
    // peaked striped canopy
    const T = new TriBuf(), S = new TriBuf(), n = 6, cw = 1.9, w = cw / n, yr = 2.34, ye = 2.1, ze = 0.7;
    for (let i = 0; i < n; i++) {
      const xa = bx - cw / 2 + i * w, xb = xa + w, buf = i % 2 ? S : T, c = i % 2 ? C.whitewash : sh(1), cu = i % 2 ? 0xcfc8ba : sh(0.55);
      buf.both([xa, yr, 0], [xa, ye, ze], [xb, ye, ze], [xb, yr, 0], c, cu);
      buf.both([xb, yr, 0], [xb, ye, -ze], [xa, ye, -ze], [xa, yr, 0], c, cu);
      buf.both([xa, ye, ze], [xa, ye - 0.13, ze], [xb, ye - 0.13, ze], [xb, ye, ze], c, cu);
      buf.both([xb, ye, -ze], [xb, ye - 0.13, -ze], [xa, ye - 0.13, -ze], [xa, ye, -ze], c, cu);
    }
    for (const sx of [-1, 1]) T.triBoth([bx + sx * cw / 2, yr, 0], [bx + sx * cw / 2, ye, ze], [bx + sx * cw / 2, ye, -ze], sh(0.8), sh(0.55));
    P.tint(T.geom()); P.solid(S.geom());
    // lantern
    P.solid(tube([bx, 2.3, 0], [bx, 2.02, 0], 0.008, 0.008, 3, C.iron));
    P.lamp(cyl(0.07, 0.055, 0.14, 6, C.cream).translate(bx, 1.95, 0));
    P.solid(cyl(0.085, 0.085, 0.02, 6, C.iron).translate(bx, 2.03, 0));
    P.add('ads', uvQuad(1.24, 0.31, CELL.kiosk[[3, 1, 0][v]]).translate(bx, 0.94, 0.436));
    const y = 1.24;
    if (v === 0) {
      P.solid(cyl(0.2, 0.18, 0.26, 8, C.steel).translate(bx - 0.4, y + 0.13, 0), cyl(0.21, 0.21, 0.03, 8, C.steelDark).translate(bx - 0.4, y + 0.275, 0), ico(0.035, 0, C.black).translate(bx - 0.4, y + 0.31, 0));
      P.solid(cyl(0.035, 0.045, 0.2, 6, C.red).translate(bx + 0.3, y + 0.1, 0.25), cyl(0.035, 0.045, 0.2, 6, C.sunflower).translate(bx + 0.42, y + 0.1, 0.25));
      P.solid(box(0.5, 0.05, 0.34, C.woodLight).translate(bx + 0.3, y + 0.025, -0.15));
      for (let i = 0; i < 3; i++) P.solid(cyl(0.06, 0.06, 0.04, 7, 0xd98a3a).translate(bx + 0.16 + i * 0.14, y + 0.07, -0.15));
    } else if (v === 1) {
      P.solid(box(0.9, 0.24, 0.6, 0xcfe9ea).translate(bx - 0.15, y + 0.12, 0), box(0.92, 0.03, 0.62, C.steel).translate(bx - 0.15, y + 0.255, 0));
      for (let i = 0; i < 3; i++) P.solid(cyl(0.05, 0.012, 0.16, 6, 0xd9a35a).translate(bx + 0.45 + (i % 2) * 0.13, y + 0.08, -0.2 + i * 0.2), ico(0.058, 0, [0xf6c9d4, C.whitewash, 0xbfe8c9][i]).translate(bx + 0.45 + (i % 2) * 0.13, y + 0.19, -0.2 + i * 0.2));
    } else {
      P.solid(box(0.8, 0.14, 0.6, C.woodLight).translate(bx - 0.2, y + 0.07, 0));
      for (let i = 0; i < 9; i++) P.solid(ico(0.08, 0, [C.orange, C.sunflower, 0x8fc04a][i % 3]).translate(bx - 0.46 + (i % 3) * 0.26, y + 0.2, -0.18 + Math.floor(i / 3) * 0.18));
      P.solid(cyl(0.09, 0.07, 0.26, 7, 0xf2a03a).translate(bx + 0.5, y + 0.13, 0.1), cyl(0.045, 0.035, 0.12, 6, C.whitewash).translate(bx + 0.5, y + 0.06, -0.25));
    }
  },
};

// ── beach parasol with two loungers ──────────────────────────────────────────
function lounger(P, x, z0) {
  const WW = C.whitewash, sA = Math.sin(0.7), cA = Math.cos(0.7);
  for (const [lx, lz] of [[-0.27, -0.5], [0.27, -0.5], [-0.27, 0.85], [0.27, 0.85]]) P.solid(box(0.05, 0.27, 0.05, WW).translate(x + lx, 0.135, z0 + lz));
  P.solid(box(0.66, 0.05, 1.56, WW).translate(x, 0.285, z0 + 0.22));
  for (let i = 0; i < 5; i++) (i % 2 ? P.solid.bind(P) : P.tint.bind(P))(box(0.58, 0.07, 0.3, i % 2 ? WW : sh(1)).translate(x, 0.345, z0 - 0.38 + i * 0.3));
  const hinge = [x, 0.31, z0 - 0.54], tip = [x, 0.31 + sA * 0.8, z0 - 0.54 - cA * 0.8];
  P.solid(beam(hinge, tip, 0.66, 0.05, WW));
  for (let i = 0; i < 3; i++) {
    const t0 = 0.04 + i * 0.32, t1 = t0 + 0.32;
    const a = [x, hinge[1] + sA * 0.8 * t0 + cA * 0.06, hinge[2] - cA * 0.8 * t0 + sA * 0.06], b = [x, hinge[1] + sA * 0.8 * t1 + cA * 0.06, hinge[2] - cA * 0.8 * t1 + sA * 0.06];
    (i % 2 ? P.tint.bind(P) : P.solid.bind(P))(beam(a, b, 0.58, 0.07, i % 2 ? sh(1) : WW));
  }
  P.solid(beam([x, 0.02, z0 - 0.95], [x, 0.31 + sA * 0.55, z0 - 0.54 - cA * 0.55], 0.5, 0.04, WW));
}
DEFS['parasol-set'] = {
  variants: 2, colors: [C.coral, C.turquoise, C.sunflower, C.cobalt, 0xe0452f, C.bottle], collider: { w: 3.0, d: 2.2 }, bulk: true,
  build(P, rng, v) {
    P.solid(cyl(0.03, 0.034, 2.36, 6, C.whitewash).translate(0, 1.18, 0));
    P.solid(cyl(0.2, 0.25, 0.08, 8, C.stoneLight).translate(0, 0.04, 0));
    const n = 8, R = 1.6, yA = 2.46, yR = 2.02, drop = 0.14;
    const T = new TriBuf(), S = new TriBuf();
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU + 0.39, a1 = ((i + 1) / n) * TAU + 0.39;
      const p0 = [Math.sin(a0) * R, yR, Math.cos(a0) * R], p1 = [Math.sin(a1) * R, yR, Math.cos(a1) * R], top = [0, yA, 0];
      const stripe = v === 0 ? i % 2 === 0 : true;
      const buf = stripe ? T : S, c = stripe ? sh(1) : C.whitewash, cu = stripe ? sh(0.55) : 0xcfc8ba;
      buf.triBoth(top, p0, p1, c, cu);
      const vb = v === 0 ? buf : S, vc = v === 0 ? c : C.whitewash, vcu = v === 0 ? cu : 0xcfc8ba;
      vb.both(p0, [p0[0], yR - drop, p0[2]], [p1[0], yR - drop, p1[2]], p1, vc, vcu);
      P.solid(tube([0, yA - 0.5, 0], [p0[0] * 0.98, yR + 0.01, p0[2] * 0.98], 0.012, 0.012, 3, C.steel));
    }
    P.tint(T.geom());
    if (!S.empty) P.solid(S.geom());
    P.solid(ico(0.06, 0, C.whitewash).translate(0, 2.5, 0));
    lounger(P, -0.95, 0.05); lounger(P, 0.95, 0.05);
    // little table with a drink
    P.solid(cyl(0.24, 0.24, 0.03, 8, C.woodLight).translate(0, 0.42, 0.62), cyl(0.03, 0.03, 0.4, 5, C.wood).translate(0, 0.21, 0.62));
    P.solid(cyl(0.05, 0.04, 0.12, 6, C.sunflower).translate(0.06, 0.495, 0.6), tube([0.06, 0.5, 0.6], [0.11, 0.66, 0.62], 0.006, 0.006, 3, C.red));
    P.tint(ico(0.14, 0, sh(1)).scale(1, 0.75, 1).translate(0.55, 0.11, 1.05)); // beach ball
  },
};

// ── dumpster ─────────────────────────────────────────────────────────────────
DEFS.dumpster = {
  variants: 2, colors: [C.bottle, C.deepsea, C.plum, C.cobalt, C.terracotta], collider: { w: 1.95, d: 1.15 },
  build(P, rng, v) {
    const LID = 0x23282e;
    P.tint(tub(1.62, 0.9, 1.84, 1.06, 0.16, 1.12, sh(1)));
    for (const sz of [-1, 1]) for (const x of [-0.5, 0, 0.5]) P.tint(beam([x, 0.2, sz * 0.455], [x, 1.1, sz * 0.535], 0.07, 0.05, sh(0.75)));
    P.tint(box(1.9, 0.07, 1.12, sh(0.68)).translate(0, 1.14, 0));
    for (const sx of [-1, 1]) P.tint(box(0.1, 0.14, 0.6, sh(0.68)).translate(sx * 0.98, 0.86, 0));
    P.solid(box(0.92, 0.05, 1.12, LID).translate(-0.47, 1.2, 0));
    if (v === 0) {
      P.solid(box(0.92, 0.05, 1.12, LID).translate(0, 0, 0.56).rotateX(-0.62).translate(0.47, 1.2, -0.56));
      P.solid(blob(0.3, 0, rng, 0.2).translate(0.35, 1.16, 0.08), blob(0.26, 0, rng, 0.2).translate(0.68, 1.12, -0.12));
      recolorLast(P, 2, [0x2a2f36, 0x3d2f45]);
    } else P.solid(box(0.92, 0.05, 1.12, LID).translate(0.47, 1.2, 0));
    P.solid(box(1.86, 0.05, 0.06, LID).translate(0, 1.2, -0.56));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      P.solid(cyl(0.085, 0.085, 0.06, 8, C.rubber).rotateZ(Math.PI / 2).translate(sx * 0.68, 0.085, sz * 0.36));
      P.solid(box(0.05, 0.1, 0.05, C.iron).translate(sx * 0.68, 0.15, sz * 0.36));
    }
    P.solid(box(0.5, 0.22, 0.012, C.whitewash).translate(-0.28, 0.72, 0.506));
    P.solid(box(0.34, 0.035, 0.014, C.asphalt).translate(-0.28, 0.76, 0.508), box(0.24, 0.03, 0.014, C.asphalt).translate(-0.33, 0.69, 0.508));
  },
};
function recolorLast(P, n, cols) {
  const list = P.b.solid;
  for (let i = 0; i < n; i++) paint(list[list.length - 1 - i], cols[i % cols.length]);
}

// ── crates ───────────────────────────────────────────────────────────────────
function crate(P, s, x, y, z, ry, tone = 0, paintHex = null) {
  const A = paintHex != null ? paintHex : [C.woodLight, 0xc48d55, 0xdba968][tone % 3], B = paintHex != null ? C.whitewash : C.wood;
  const gs = [box(s * 0.93, s * 0.93, s * 0.93, A)];
  const e = s * 0.075, h = s / 2 - e / 2;
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    gs.push(box(e, s, e, B).translate(a * h, 0, b * h), box(s, e, e, B).translate(0, a * h, b * h), box(e, e, s, B).translate(a * h, b * h, 0));
  }
  gs.push(beam([-h, -h, h], [h, h, h], e, e * 0.6, B), beam([h, -h, -h], [-h, h, -h], e, e * 0.6, B));
  gs.push(beam([h, -h, -h], [h, h, h], e * 0.6, e, B), beam([-h, -h, h], [-h, h, -h], e * 0.6, e, B));
  for (const g of gs) P.solid(g.rotateY(ry).translate(x, y + s / 2, z));
}
DEFS['crate-stack'] = {
  variants: 3, collider: { w: 1.8, d: 1.8 }, bulk: true,
  build(P, rng, v) {
    // pallet
    for (let i = 0; i < 5; i++) P.solid(box(1.6, 0.03, 0.22, i % 2 ? C.wood : C.woodDark).translate(0, 0.125, -0.69 + i * 0.345));
    for (const z of [-0.7, 0, 0.7]) P.solid(box(1.6, 0.1, 0.1, C.woodDark).translate(0, 0.055, z));
    const y = 0.14;
    if (v === 0) {
      crate(P, 0.82, -0.4, y, -0.36, 0.06, 0); crate(P, 0.82, 0.44, y, -0.38, -0.05, 1); crate(P, 0.74, -0.38, y, 0.44, 0.02, 2);
      crate(P, 0.7, 0.05, y + 0.82, -0.36, 0.5, 1); crate(P, 0.46, 0.5, y, 0.5, -0.3, 0, C.turquoise);
    } else if (v === 1) {
      crate(P, 1.05, -0.24, y, -0.22, 0.04, 1); crate(P, 0.66, -0.3, y + 1.05, -0.2, 0.4, 0, C.coral);
      P.solid(cyl(0.3, 0.3, 0.86, 10, C.cobalt).translate(0.52, y + 0.43, 0.5));
      for (const yy of [0.2, 0.66]) P.solid(cyl(0.312, 0.312, 0.05, 10, 0x1c459f).translate(0.52, y + yy, 0.5));
      P.solid(cyl(0.26, 0.26, 0.02, 10, 0x1c459f).translate(0.52, y + 0.87, 0.5));
      crate(P, 0.5, 0.52, y, -0.5, 0.2, 2);
    } else {
      for (let i = 0; i < 4; i++) crate(P, 0.72, (i % 2 ? 0.38 : -0.38), y, (i < 2 ? -0.38 : 0.38), (rng() - 0.5) * 0.1, i);
      crate(P, 0.72, -0.2, y + 0.72, -0.15, 0.3, 2); crate(P, 0.5, 0.42, y + 0.72, 0.36, -0.2, 0, C.sunflower);
      const sack = blob(0.3, 1, rng, 0.12).scale(1.15, 0.6, 0.85);
      P.solid(paint(sack, 0xd8c79a).translate(-0.1, y + 0.72 + 0.72 + 0.16, -0.15));
    }
  },
};

// ── shipping container ───────────────────────────────────────────────────────
DEFS.container = {
  variants: 3, colors: [C.terracotta, C.cobalt, C.deepsea, C.ochre, C.bottle, C.plum, 0xd8d2c4, C.coral, C.turquoise], collider: { w: 2.44, d: 6.06 }, bulk: true,
  build(P, rng, v) {
    const W = 2.44, L = 6.06, H = 2.59;
    P.tint(box(W - 0.1, H - 0.1, L - 0.06, sh(1)).translate(0, H / 2, 0));
    const n = 20, pitch = (L - 0.4) / n;
    for (let i = 0; i < n; i++) {
      const z = -L / 2 + 0.2 + pitch * (i + 0.5);
      for (const sx of [-1, 1]) P.tint(box(0.05, H - 0.34, pitch * 0.5, sh(0.9)).translate(sx * (W / 2 - 0.035), H / 2, z));
    }
    for (let i = 0; i < 7; i++) P.tint(box(W - 0.3, 0.035, 0.16, sh(0.9)).translate(0, H - 0.04, -L / 2 + 0.5 + i * 0.84));
    for (const sx of [-1, 1]) {
      for (const y of [0.07, H - 0.07]) P.tint(box(0.12, 0.14, L, sh(0.68)).translate(sx * (W / 2 - 0.06), y, 0));
      for (const sz of [-1, 1]) {
        P.tint(box(0.14, H, 0.14, sh(0.68)).translate(sx * (W / 2 - 0.07), H / 2, sz * (L / 2 - 0.07)));
        for (const y of [0.075, H - 0.075]) P.solid(box(0.19, 0.15, 0.19, C.iron).translate(sx * (W / 2 - 0.085), y, sz * (L / 2 - 0.085)));
      }
    }
    for (const sz of [-1, 1]) for (const y of [0.07, H - 0.07]) P.tint(box(W, 0.14, 0.12, sh(0.68)).translate(0, y, sz * (L / 2 - 0.06)));
    // doors (+Z) with lock bars; ribbed blank end (−Z)
    for (const sx of [-1, 1]) {
      P.tint(box(1.06, H - 0.36, 0.05, sh(0.94)).translate(sx * 0.55, H / 2, L / 2 - 0.02));
      for (const bx of [0.28, 0.8]) {
        P.solid(cyl(0.025, 0.025, H - 0.3, 5, C.steel).translate(sx * bx, H / 2, L / 2 + 0.035));
        P.solid(box(0.16, 0.05, 0.03, C.steelDark).translate(sx * bx, 1.05, L / 2 + 0.05));
        for (const y of [0.4, H - 0.4]) P.solid(box(0.1, 0.07, 0.06, C.steelDark).translate(sx * bx, y, L / 2 + 0.03));
      }
    }
    for (let i = 0; i < 7; i++) P.tint(box(0.16, H - 0.34, 0.05, sh(0.9)).translate(-0.96 + i * 0.32, H / 2, -L / 2 + 0.02));
    // shipping-line logo on both flanks, small id plate on the doors
    const logo = LOGO[v % 3];
    for (const sx of [-1, 1]) P.add('decal', uvQuad(3.3, 1.096, logo, DECAL_SIZE, true).rotateY(sx * Math.PI / 2).translate(sx * (W / 2 + 0.0), 1.5, 0));
    P.solid(box(0.5, 0.2, 0.012, C.whitewash).translate(0.55, 2.0, L / 2 + 0.008));
  },
};

// ── fountain ─────────────────────────────────────────────────────────────────
DEFS.fountain = {
  variants: 1, collider: { r: 3.15 },
  build(P) {
    const S = C.stone, SL = C.stoneLight, WATER = 0x4fc7c9, FOAM = 0xdff6f4;
    P.solid(recolor(lathe([[3.18, 0], [3.12, 0.12], [3.0, 0.16], [2.96, 0.6], [3.06, 0.7], [2.72, 0.7], [2.68, 0.24], [0, 0.24]], 14, S), (x, y, z) => (y > 0.64 ? SL : y < 0.3 && Math.hypot(x, z) < 2.7 ? 0x9fd6d0 : null)));
    P.glass(cyl(2.7, 2.7, 0.02, 14, WATER).translate(0, 0.52, 0));
    P.solid(lathe([[0.56, 0.24], [0.5, 0.62], [0.32, 0.72], [0.26, 1.32], [0.36, 1.4]], 8, SL));
    P.solid(recolor(lathe([[0.3, 1.38], [1.16, 1.58], [1.32, 1.74], [1.2, 1.74], [1.06, 1.64], [0, 1.58]], 12, S), (x, y) => (y > 1.7 ? SL : null)));
    P.glass(cyl(1.14, 1.14, 0.02, 12, WATER).translate(0, 1.7, 0));
    P.solid(lathe([[0.22, 1.58], [0.18, 2.22], [0.27, 2.28]], 8, SL));
    P.solid(recolor(lathe([[0.2, 2.26], [0.62, 2.38], [0.72, 2.5], [0.62, 2.5], [0.52, 2.44], [0, 2.4]], 10, S), (x, y) => (y > 2.47 ? SL : null)));
    P.glass(cyl(0.6, 0.6, 0.02, 10, WATER).translate(0, 2.47, 0));
    P.solid(cyl(0.07, 0.12, 0.32, 6, SL).translate(0, 2.56, 0), ico(0.19, 0, C.terracotta).translate(0, 2.88, 0), cyl(0.26, 0.26, 0.04, 8, C.turquoise).translate(0, 2.74, 0));
    P.glass(cyl(0.7, 0.92, 0.8, 10, FOAM, true).translate(0, 2.1, 0));
    P.glass(cyl(1.3, 1.6, 1.2, 12, FOAM, true).translate(0, 1.13, 0));
    P.glass(cyl(1.75, 1.75, 0.03, 12, FOAM).translate(0, 0.535, 0));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      P.lamp(box(0.2, 0.07, 0.2, C.cream).translate(Math.sin(a) * 2.2, 0.29, Math.cos(a) * 2.2));
    }
    P.pool(glowDisc(2.7, C.amber, 0.56, 14, 0.5, 0.45));
  },
};

// ── waterfront ───────────────────────────────────────────────────────────────
/**
 * lofted hull. stations run stern → bow: { z, b (half beam), sheer, keel, cy (chine height) }; the last one closes
 * on the stem. Emits tinted sheer strake into T and everything else into U.
 */
function hull(T, U, st, { band = 0.12, hullCol = C.whitewash, bottom = C.terracotta, inside = null, floor = null, deck = null }) {
  const ring = (s) => ({
    k: [0, s.keel, s.z], z: s.z, s,
    c: [[s.b * 0.74, s.cy, s.z], [-s.b * 0.74, s.cy, s.z]],
    w: [[s.b * 0.97, s.sheer - band, s.z], [-s.b * 0.97, s.sheer - band, s.z]],
    g: [[s.b, s.sheer, s.z], [-s.b, s.sheer, s.z]],
  });
  const R = st.map(ring);
  for (let i = 0; i < R.length - 1; i++) {
    const A = R[i], B = R[i + 1];
    const o = [0, (A.s.sheer + A.s.keel) / 2 + 0.1, (A.z + B.z) / 2];
    for (let k = 0; k < 2; k++) {
      U.quadOut(A.k, A.c[k], B.c[k], B.k, bottom, o);
      U.quadOut(A.c[k], A.w[k], B.w[k], B.c[k], hullCol, o);
      T.quadOut(A.w[k], A.g[k], B.g[k], B.w[k], sh(1), o);
      if (inside != null) {
        const out = [k ? -20 : 20, o[1], o[2]];
        U.quadOut(A.c[k], A.w[k], B.w[k], B.c[k], inside, out);
        U.quadOut(A.w[k], A.g[k], B.g[k], B.w[k], inside, out);
      }
    }
    if (floor != null) U.quadOut([A.c[0][0], A.s.cy + 0.04, A.z], [A.c[1][0], A.s.cy + 0.04, A.z], [B.c[1][0], B.s.cy + 0.04, B.z], [B.c[0][0], B.s.cy + 0.04, B.z], floor, [0, -5, o[2]]);
    if (deck != null) U.quadOut(A.g[0], A.g[1], B.g[1], B.g[0], deck, [0, -5, o[2]]);
  }
  // transom
  const A = R[0], o = [0, 0.2, A.z + 1], mid = [0, A.s.sheer, A.z];
  const outline = [A.k, A.c[0], A.w[0], A.g[0], mid, A.g[1], A.w[1], A.c[1]];
  for (let i = 1; i < outline.length - 1; i++) {
    U.triOut(outline[0], outline[i], outline[i + 1], hullCol, o);
    if (inside != null) U.triOut(outline[0], outline[i], outline[i + 1], inside, [0, 0.2, A.z - 5]);
  }
}

DEFS['boat-small'] = {
  variants: 2, colors: [C.coral, C.turquoise, C.cobalt, C.sunflower, C.bottle, 0xe0452f], collider: { w: 1.6, d: 4.2 },
  jitter: { s: [0.94, 1.08] },
  build(P, rng, v) {
    const st = [
      { z: -2.1, b: 0.6, sheer: 0.44, keel: -0.14, cy: 0.0 },
      { z: -1.3, b: 0.74, sheer: 0.41, keel: -0.2, cy: -0.06 },
      { z: 0.0, b: 0.8, sheer: 0.4, keel: -0.22, cy: -0.08 },
      { z: 1.0, b: 0.66, sheer: 0.45, keel: -0.18, cy: -0.04 },
      { z: 1.7, b: 0.36, sheer: 0.54, keel: -0.08, cy: 0.08 },
      { z: 2.1, b: 0.0, sheer: 0.64, keel: 0.12, cy: 0.26 },
    ];
    const T = new TriBuf(), U = new TriBuf();
    hull(T, U, st, { band: 0.13, inside: 0xe8dcc0, floor: C.woodLight });
    // little foredeck
    U.triOut([0.36, 0.545, 1.7], [-0.36, 0.545, 1.7], [0, 0.645, 2.1], C.wood, [0, -5, 1.9]);
    U.quadOut([0.66, 0.455, 1.0], [-0.66, 0.455, 1.0], [-0.36, 0.545, 1.7], [0.36, 0.545, 1.7], C.wood, [0, -5, 1.4]);
    P.tint(T.geom()); P.solid(U.geom());
    P.solid(box(1.4, 0.045, 0.26, C.woodLight).translate(0, 0.27, -0.75), box(1.52, 0.045, 0.26, C.woodLight).translate(0, 0.27, 0.3));
    // rub rail
    for (let i = 0; i < st.length - 1; i++) for (const sx of [-1, 1]) {
      P.solid(tube([sx * st[i].b, st[i].sheer + 0.01, st[i].z], [sx * st[i + 1].b, st[i + 1].sheer + 0.01, st[i + 1].z], 0.028, 0.028, 4, C.wood));
    }
    if (v === 0) { // outboard
      P.solid(box(0.26, 0.3, 0.3, C.iron).translate(0, 0.74, -2.26), box(0.27, 0.06, 0.31, C.coral).translate(0, 0.72, -2.26));
      P.solid(box(0.08, 0.8, 0.1, C.steelDark).translate(0, 0.22, -2.26), box(0.05, 0.16, 0.2, C.steelDark).translate(0, -0.16, -2.3));
      P.solid(tube([0, 0.72, -2.12], [0.12, 0.74, -1.7], 0.02, 0.02, 4, C.iron));
      P.solid(cyl(0.11, 0.09, 0.2, 7, C.sunflower).translate(-0.3, 0.07, -1.5));
    } else { // oars shipped
      for (const sx of [-1, 1]) {
        P.solid(tube([sx * 0.5, 0.31, -1.5], [sx * 0.56, 0.36, 0.7], 0.02, 0.02, 4, C.woodLight));
        P.solid(box(0.11, 0.02, 0.5, C.woodLight).translate(sx * 0.565, 0.365, 0.95));
      }
      P.solid(paint(blob(0.22, 0, rng, 0.15).scale(1, 0.5, 1), 0xd8c79a).translate(0.1, 0.08, -1.5));
    }
  },
};

DEFS.sailboat = {
  variants: 2, colors: [C.cobalt, C.coral, C.turquoise, C.sunflower, 0xe0452f, C.bottle], collider: { w: 2.4, d: 7.5 },
  build(P, rng, v) {
    const st = [
      { z: -3.6, b: 0.85, sheer: 0.9, keel: 0.1, cy: 0.36 },
      { z: -2.4, b: 1.1, sheer: 0.86, keel: -0.3, cy: 0.1 },
      { z: -0.6, b: 1.2, sheer: 0.86, keel: -0.5, cy: 0.0 },
      { z: 1.2, b: 1.05, sheer: 0.92, keel: -0.45, cy: 0.05 },
      { z: 2.8, b: 0.55, sheer: 1.02, keel: -0.2, cy: 0.3 },
      { z: 3.9, b: 0.0, sheer: 1.14, keel: 0.55, cy: 0.8 },
    ];
    const T = new TriBuf(), U = new TriBuf();
    hull(T, U, st, { band: 0.17, deck: 0xe8dcc0 });
    P.solid(box(0.12, 1.0, 1.5, C.terracotta).translate(0, -0.9, -0.3), box(0.06, 0.9, 0.42, C.terracotta).translate(0, -0.2, -3.45));
    // cabin trunk, windows, hatch, cockpit coamings
    P.solid(tub(1.36, 2.4, 1.12, 2.1, 0.86, 1.36, C.whitewash).translate(0, 0, 0.5));
    for (const sx of [-1, 1]) {
      P.solid(box(0.03, 0.17, 1.6, 0x1c3a52).translate(sx * 0.615, 1.14, 0.5));
      P.solid(box(0.08, 0.2, 1.7, C.woodLight).translate(sx * 0.62, 0.98, -1.9));
    }
    P.solid(box(0.6, 0.05, 0.7, C.woodLight).translate(0, 1.385, 0.1), box(0.9, 0.2, 0.08, C.woodLight).translate(0, 0.98, -2.74));
    P.solid(tube([0, 0.95, -3.3], [0, 1.25, -2.3], 0.025, 0.02, 4, C.wood));
    // spars
    const mz = 1.05;
    P.solid(cyl(0.045, 0.065, 9.3, 6, C.whitewash).translate(0, 5.5, mz));
    P.solid(tube([0, 2.02, mz], [0, 1.96, -2.85], 0.05, 0.04, 5, C.whitewash));
    // sails: mainsail with a tinted head panel, jib with a tinted foot
    const WW = C.whitewash, WB = 0xddd5c6;
    const tack = [0, 2.12, mz - 0.07], head = [0, 9.95, mz - 0.05], clew = [0, 2.08, -2.75];
    const luff = [0, 6.4, mz - 0.06], leech = [0.32, 6.3, -0.85], foot = [0.22, 2.1, -0.9], belly = [0.42, 4.3, -0.25];
    if (v === 0) {
      T.triBoth(head, luff, leech, sh(1), sh(0.8));
      U.triBoth(luff, belly, leech, WW, WB).triBoth(luff, tack, belly, WW, WB).triBoth(tack, foot, belly, WB, WW).triBoth(foot, clew, belly, WW, WB).triBoth(clew, leech, belly, WB, WW);
      const jh = [0, 8.7, mz + 0.06], jt = [0, 1.16, 3.72], jc = [0.34, 1.55, 1.25], jm = [0, 4.9, 2.42], jl = [0.3, 4.9, 1.2];
      U.triBoth(jh, jm, jl, WW, WB).triBoth(jm, jc, jl, WB, WW);
      T.triBoth(jm, jt, jc, sh(1), sh(0.8));
    } else { // sails stowed: cover on the boom, jib rolled on the forestay
      P.tint(box(0.2, 0.22, 3.5, sh(1)).rotateX(0.0157).translate(0, 2.16, -0.85));
      P.tint(box(0.16, 0.5, 0.3, sh(0.8)).translate(0, 2.3, mz - 0.22));
      P.solid(tube([0, 1.5, 3.56], [0, 8.6, 1.42], 0.06, 0.035, 5, WW));
    }
    void tack; void clew; void foot;
    T.triBoth([0, 10.15, mz], [0, 9.95, mz], [0, 10.05, mz - 0.5], sh(1), sh(0.8));
    P.tint(T.geom()); P.solid(U.geom());
    // rigging
    const R = (a, b) => P.solid(tube(a, b, 0.012, 0.012, 3, C.steelDark));
    R([0, 1.16, 3.78], [0, 10.0, mz]); R([0, 0.95, -3.55], [0, 10.12, mz]);
    for (const sx of [-1, 1]) { R([sx * 1.05, 0.92, mz - 0.1], [0, 7.4, mz]); R([sx * 0.2, 1.2, 3.5], [sx * 0.2, 1.55, 3.5]); R([sx * 0.8, 0.9, -3.5], [sx * 0.8, 1.4, -3.5]); }
    R([-0.2, 1.55, 3.5], [0.2, 1.55, 3.5]); R([-0.8, 1.4, -3.5], [0.8, 1.4, -3.5]);
    P.solid(tor(0.2, 0.06, 4, 8, C.coral).translate(0.8, 1.2, -3.52));
  },
};

DEFS.buoy = {
  variants: 2, colors: [0xe0452f, 0x1f7a55, 0xe0452f, 0xf7c531], collider: { r: 0.62 }, bulk: true,
  jitter: { s: [0.95, 1.05], lean: 0.07, yaw: true },
  build(P, rng, v) {
    P.solid(cyl(0.2, 0.3, 0.5, 8, C.iron).translate(0, -0.52, 0));
    P.tint(cyl(0.6, 0.48, 0.44, 10, sh(0.9)).translate(0, -0.06, 0));
    P.solid(cyl(0.63, 0.63, 0.1, 10, C.whitewash).translate(0, 0.2, 0));
    P.tint(cyl(0.2, 0.57, 0.92, 8, sh(1)).translate(0, 0.71, 0));
    P.solid(cyl(0.3, 0.36, 0.14, 8, C.whitewash).translate(0, 0.9, 0));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      P.solid(tube([Math.sin(a) * 0.19, 1.15, Math.cos(a) * 0.19], [Math.sin(a) * 0.13, 1.96, Math.cos(a) * 0.13], 0.022, 0.022, 4, C.iron));
    }
    P.solid(cyl(0.19, 0.19, 0.04, 8, C.iron).translate(0, 1.58, 0), cyl(0.18, 0.18, 0.04, 8, C.iron).translate(0, 1.97, 0));
    P.lamp(cyl(0.07, 0.09, 0.17, 6, C.cream).translate(0, 2.075, 0));
    P.solid(cyl(0.1, 0.1, 0.03, 6, C.iron).translate(0, 2.17, 0));
    if (v === 0) P.tint(cyl(0, 0.17, 0.28, 6, sh(1)).translate(0, 2.33, 0));
    else P.tint(cyl(0.13, 0.13, 0.22, 8, sh(1)).translate(0, 2.3, 0));
    P.pool(glowDisc(1.8, C.amber, 0.03, 12, 0.45, 0.18));
  },
};

function surfboard(len, wid, colA, colStripe) {
  const st = [[0, 0.36], [0.05, 0.62], [0.24, 0.93], [0.5, 1.0], [0.75, 0.86], [0.91, 0.52], [1, 0.0]];
  const T = new TriBuf(), t = 0.032, sw = 0.035;
  for (let i = 0; i < st.length - 1; i++) {
    const y0 = st[i][0] * len, y1 = st[i + 1][0] * len, w0 = (st[i][1] * wid) / 2, w1 = (st[i + 1][1] * wid) / 2;
    const s0 = Math.min(sw, w0), s1 = Math.min(sw, w1), o = [0, (y0 + y1) / 2, 0];
    for (const z of [t, -t]) {
      T.quadOut([-w0, y0, z], [-s0, y0, z], [-s1, y1, z], [-w1, y1, z], colA, o);
      T.quadOut([-s0, y0, z], [s0, y0, z], [s1, y1, z], [-s1, y1, z], colStripe, o);
      T.quadOut([s0, y0, z], [w0, y0, z], [w1, y1, z], [s1, y1, z], colA, o);
    }
    for (const sx of [-1, 1]) T.quadOut([sx * w0, y0, t], [sx * w0, y0, -t], [sx * w1, y1, -t], [sx * w1, y1, t], colStripe, o);
  }
  const w0 = (st[0][1] * wid) / 2;
  T.quadOut([-w0, 0, t], [w0, 0, t], [w0, 0, -t], [-w0, 0, -t], colStripe, [0, 1, 0]);
  T.triBoth([0, len * 0.06, -t], [0, len * 0.2, -t], [0, len * 0.07, -t - 0.15], colStripe);
  return T.geom();
}
DEFS['surfboard-rack'] = {
  variants: 3, colors: [C.coral, C.turquoise, C.sunflower, C.cobalt, 0xe98aa5], collider: { w: 2.5, d: 0.9 },
  build(P, rng) {
    for (const sx of [-1, 1]) {
      P.solid(box(0.1, 1.42, 0.1, C.wood).translate(sx * 1.16, 0.71, -0.12));
      P.solid(box(0.12, 0.08, 0.86, C.woodDark).translate(sx * 1.16, 0.04, 0.08));
      P.solid(beam([sx * 1.16, 0.08, 0.42], [sx * 1.16, 0.9, -0.1], 0.07, 0.07, C.wood));
    }
    P.solid(box(2.42, 0.08, 0.08, C.wood).translate(0, 1.3, -0.12), box(2.42, 0.1, 0.44, C.woodDark).translate(0, 0.09, 0.14));
    P.solid(box(2.3, 0.3, 0.03, C.whitewash).translate(0, 1.6, -0.12));
    for (const sx of [-1, 1]) P.solid(box(0.06, 0.4, 0.05, C.wood).translate(sx * 0.9, 1.5, -0.12));
    P.tint(box(2.1, 0.07, 0.035, sh(1)).translate(0, 1.6, -0.118));
    const pals = [[C.whitewash, C.coral], [C.turquoise, C.whitewash], [C.sunflower, C.cobalt], [C.coral, C.sunflower], [C.cobalt, C.whitewash], [0xe98aa5, C.whitewash], [C.whitewash, C.bottle]];
    const off = Math.floor(rng() * pals.length);
    for (let i = 0; i < 5; i++) {
      const len = 1.85 + rng() * 0.5, wid = 0.44 + rng() * 0.1, tilt = 0.1 + rng() * 0.04;
      const [a, b] = pals[(off + i) % pals.length];
      const g = i === 2 ? surfboard(len, wid, sh(1), C.whitewash) : surfboard(len, wid, a, b);
      g.rotateX(-tilt).translate(-0.92 + i * 0.46 + (rng() - 0.5) * 0.04, 0.14, 0.13);
      if (i === 2) P.tint(g); else P.solid(g);
    }
  },
};

function bike(P, x, z, lean, flip, frameCol, tintFrame) {
  const gs = [], fr = [], R = 0.33;
  for (const wz of [-0.52, 0.52]) {
    gs.push(tor(0.305, 0.024, 4, 12, C.rubber).rotateY(Math.PI / 2).translate(0, R, wz));
    gs.push(cyl(0.03, 0.03, 0.07, 6, C.steel).rotateZ(Math.PI / 2).translate(0, R, wz));
    for (let k = 0; k < 3; k++) gs.push(box(0.012, 0.58, 0.012, C.steel).rotateX((k / 3) * Math.PI).translate(0, R, wz));
  }
  const BB = [0, 0.3, -0.06], ST = [0, 0.8, -0.2], HT = [0, 0.83, 0.38], HB = [0, 0.62, 0.43], RA = [0, R, -0.52], FA = [0, R, 0.52];
  for (const [a, b] of [[ST, HT], [HT, HB], [HB, BB], [BB, ST], [BB, RA], [ST, RA]]) fr.push(tube(a, b, 0.022, 0.022, 5, tintFrame ? sh(1) : frameCol));
  gs.push(tube(HB, FA, 0.018, 0.018, 4, C.steel), tube(HT, [0, 0.97, 0.34], 0.016, 0.016, 4, C.steel), tube(ST, [0, 0.87, -0.22], 0.016, 0.016, 4, C.steel));
  gs.push(tube([-0.25, 0.97, 0.34], [0.25, 0.97, 0.34], 0.016, 0.016, 4, C.rubber), box(0.11, 0.045, 0.25, C.black).translate(0, 0.885, -0.23));
  gs.push(cyl(0.075, 0.075, 0.02, 8, C.steel).rotateZ(Math.PI / 2).translate(0.03, 0.3, -0.06), box(0.1, 0.02, 0.06, C.black).translate(0.1, 0.2, 0.02), box(0.1, 0.02, 0.06, C.black).translate(-0.1, 0.4, -0.14));
  const place = (g) => { if (flip) g.rotateY(Math.PI); return g.rotateZ(lean).translate(x, 0, z); };
  for (const g of gs) P.solid(place(g));
  for (const g of fr) (tintFrame ? P.tint(place(g)) : P.solid(place(g)));
}
DEFS['bike-rack'] = {
  variants: 3, colors: [C.coral, C.turquoise, C.cobalt, C.sunflower, C.bottle, 0xe0452f], collider: { w: 2.6, d: 1.8 },
  build(P, rng, v) {
    for (let i = 0; i < 4; i++) {
      const x = -0.9 + i * 0.6;
      P.solid(tor(0.3, 0.026, 4, 8, C.steel, Math.PI).rotateY(Math.PI / 2).translate(x, 0.5, 0));
      for (const sz of [-1, 1]) P.solid(cyl(0.026, 0.026, 0.5, 5, C.steel).translate(x, 0.25, sz * 0.3));
      P.solid(box(0.12, 0.02, 0.8, C.steelDark).translate(x, 0.01, 0));
    }
    P.solid(box(2.1, 0.02, 0.08, C.steelDark).translate(0, 0.012, -0.3), box(2.1, 0.02, 0.08, C.steelDark).translate(0, 0.012, 0.3));
    const others = [C.whitewash, C.sunflower, C.turquoise, C.plum, C.coral];
    bike(P, -0.52, 0.0, 0.11, false, 0, true);
    if (v !== 2) bike(P, 0.7, 0.05, -0.1, true, pick(rng, others), false);
    if (v === 1) bike(P, 0.1, -0.04, -0.12, false, pick(rng, others), false);
  },
};

// ── stunt ramp ───────────────────────────────────────────────────────────────
const RAMP = { w: 4, l: 6, h: 1.6 };
DEFS.ramp = {
  variants: 1, colors: [C.cobalt, C.coral, C.turquoise, C.plum, C.bottle], collider: null, ramp: RAMP,
  build(P) {
    const { w: W, l: L, h: H } = RAMP, hw = W / 2, hl = L / 2;
    const len = Math.hypot(L, H), ny = L / len, nz = -H / len; // deck normal (0, ny, nz)
    const at = (x, s, lift = 0) => [x, H * s + ny * lift, -hl + L * s + nz * lift];
    const T = new TriBuf(), S = new TriBuf(), below = [0, -3, 0];
    // deck planks
    const planks = 8;
    for (let i = 0; i < planks; i++) S.quadOut(at(-hw, i / planks), at(hw, i / planks), at(hw, (i + 1) / planks), at(-hw, (i + 1) / planks), i % 2 ? 0xf7c531 : 0xefb92a, below);
    // chevrons pointing up the slope
    const cw = 1.25, ts = 0.075, rise = 0.11, dark = 0x2b3540;
    for (const sc of [0.2, 0.45, 0.7]) {
      for (const sx of [-1, 1]) S.quadOut(at(sx * cw, sc, 0.012), at(0, sc + rise, 0.012), at(0, sc + rise + ts, 0.012), at(sx * cw, sc + ts, 0.012), dark, below);
    }
    // racing kerbs along both edges
    const kerbs = 6;
    for (let i = 0; i < kerbs; i++) for (const sx of [-1, 1]) {
      P.solid(beam(at(sx * (hw - 0.07), i / kerbs, 0.04), at(sx * (hw - 0.07), (i + 1) / kerbs, 0.04), 0.14, 0.1, i % 2 ? C.whitewash : C.red));
    }
    // flanks, back, trim
    const o = [0, H * 0.3, hl * 0.5];
    for (const sx of [-1, 1]) {
      T.triOut([sx * hw, 0, -hl], [sx * hw, 0, hl], [sx * hw, H, hl], sh(1), o);
      P.solid(beam([sx * (hw + 0.01), 0.1, -hl + 0.9], [sx * (hw + 0.01), 0.1, hl], 0.03, 0.2, C.whitewash));
      P.solid(box(0.035, H - 0.2, 0.2, C.whitewash).translate(sx * (hw + 0.01), H / 2, hl - 0.1));
      P.solid(beam([sx * (hw + 0.01), 0.14, hl - 2.7], [sx * (hw + 0.01), H - 0.38, hl - 0.2], 0.03, 0.16, C.whitewash));
    }
    T.quadOut([-hw, 0, hl], [hw, 0, hl], [hw, H, hl], [-hw, H, hl], sh(0.72), o);
    P.solid(beam([-hw + 0.1, 0.08, hl + 0.01], [hw - 0.1, H - 0.12, hl + 0.01], 0.16, 0.03, C.whitewash), beam([hw - 0.1, 0.08, hl + 0.01], [-hw + 0.1, H - 0.12, hl + 0.01], 0.16, 0.03, C.whitewash));
    P.solid(box(W + 0.04, 0.16, 0.05, C.whitewash).translate(0, 0.08, hl + 0.01), box(W + 0.04, 0.16, 0.05, C.whitewash).translate(0, H - 0.1, hl + 0.01));
    P.solid(box(W, 0.07, 0.14, C.steel).translate(0, H - 0.01, hl - 0.07));
    P.solid(box(W, 0.025, 0.4, C.steelDark).rotateX(-Math.atan2(H, L)).translate(0, 0.06, -hl + 0.2));
    P.tint(T.geom()); P.solid(S.geom());
  },
};

// ── billboards with custom copy: buildProp('billboard', { text: 'TITLE · tagline' }) ─────────────────────────────
function drawCoupe(g, x, y, s, body, glass) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = body;
  g.beginPath(); g.roundRect(-150, -62, 300, 62, 22); g.fill();
  g.beginPath(); g.moveTo(-94, -58); g.lineTo(-54, -108); g.lineTo(50, -108); g.lineTo(104, -58); g.fill();
  g.fillStyle = glass;
  g.beginPath(); g.moveTo(-74, -62); g.lineTo(-46, -96); g.lineTo(-4, -96); g.lineTo(-4, -62); g.fill();
  g.beginPath(); g.moveTo(8, -62); g.lineTo(8, -96); g.lineTo(44, -96); g.lineTo(80, -62); g.fill();
  g.fillStyle = '#111c36'; g.beginPath(); g.arc(-84, 0, 30, 0, TAU); g.arc(88, 0, 30, 0, TAU); g.fill();
  g.fillStyle = '#d9d2c4'; g.beginPath(); g.arc(-84, 0, 12, 0, TAU); g.arc(88, 0, 12, 0, TAU); g.fill();
  g.restore();
}
const TEXT_AD_STYLES = [
  { re: /FUEL|GAS|PETROL/, x: 440, maxW: 540, title: '#6b3e75', tag: '#0b5f74', art(g, w, h) {
    g.fillStyle = '#f7c531'; g.fillRect(0, 0, w, h);
    g.save(); g.translate(210, 270); g.fillStyle = '#eeb226';
    for (let i = 0; i < 16; i++) { g.rotate(TAU / 16); g.beginPath(); g.moveTo(0, 0); g.lineTo(1100, -80); g.lineTo(1100, 80); g.fill(); }
    g.fillStyle = '#ef6f57'; g.beginPath(); g.arc(0, 0, 170, 0, TAU); g.fill(); g.restore();
    g.fillStyle = '#6b3e75';
    g.beginPath(); g.roundRect(148, 190, 124, 220, 14); g.fill(); g.fillRect(132, 400, 156, 26);
    g.beginPath(); g.arc(210, 150, 50, 0, TAU); g.fill();
    g.fillStyle = '#f6efe2'; g.beginPath(); g.arc(210, 150, 36, 0, TAU); g.fill(); g.fillRect(166, 212, 88, 58);
    g.fillStyle = '#ef6f57'; g.beginPath(); g.arc(210, 150, 16, 0, TAU); g.fill(); g.fillRect(166, 290, 88, 12);
    g.strokeStyle = '#6b3e75'; g.lineWidth = 13; g.beginPath(); g.moveTo(272, 240); g.bezierCurveTo(350, 230, 350, 380, 316, 392); g.stroke();
  } },
  { re: /\bFM\b|RADIO/, x: 420, maxW: 560, title: '#f6efe2', tag: '#f7c531', art: (g, w, h) => AD_PAINTERS[1](g, w, h, true) },
  { re: /PELICAN|DINER|FISH/, x: 520, maxW: 470, title: '#f6efe2', tag: '#111c36', up: 34, art: (g, w, h) => AD_PAINTERS[2](g, w, h, true) },
  { re: /CAB|TAXI/, x: 440, maxW: 540, title: '#111c36', tag: '#6b3e75', art(g, w, h) {
    g.fillStyle = '#f7c531'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 32; i++) for (let r = 0; r < 2; r++) {
      g.fillStyle = (i + r) % 2 ? '#111c36' : '#f6efe2';
      g.fillRect(i * 32, r * 24, 32, 24); g.fillRect(i * 32, h - 48 + r * 24, 32, 24);
    }
    g.fillStyle = '#eeb226'; g.beginPath(); g.arc(220, 280, 180, 0, TAU); g.fill();
    drawCoupe(g, 220, 372, 1.05, '#111c36', '#f7c531');
    g.fillStyle = '#f6efe2'; g.beginPath(); g.roundRect(190, 236, 60, 24, 6); g.fill();
  } },
  { re: /LANTERN|LIGHTHOUSE|POINT/, x: 480, maxW: 510, title: '#f6efe2', tag: '#ffc46b', up: -74, art: (g, w, h) => AD_PAINTERS[5](g, w, h, true) },
  { re: /WEAR|STYLE|SURF|SHOP/, x: 60, maxW: 490, title: '#f6efe2', tag: '#f7c531', art(g, w, h) {
    g.fillStyle = '#19a7a8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ef6f57'; g.beginPath(); g.arc(820, 230, 150, 0, TAU); g.fill();
    g.fillStyle = '#0b5f74'; g.fillRect(0, 430, w, 82);
    palmSilhouette(g, 760, 450, 1.9, '#0b5f74'); palmSilhouette(g, 930, 446, 1.25, '#0b5f74');
    g.strokeStyle = '#f6efe2'; g.lineWidth = 8;
    for (let k = 0; k < 2; k++) { g.beginPath(); g.moveTo(0, 462 + k * 26); for (let x = 0; x < w; x += 64) g.quadraticCurveTo(x + 32, 440 + k * 26, x + 64, 462 + k * 26); g.stroke(); }
    g.save(); g.translate(640, 300); g.rotate(0.3); g.fillStyle = '#f6efe2'; g.beginPath(); g.ellipse(0, 0, 34, 150, 0, 0, TAU); g.fill(); g.fillStyle = '#ef6f57'; g.fillRect(-5, -140, 10, 280); g.restore();
  } },
  { re: /COAT|PAINT|COLOU?R/, x: 430, maxW: 550, title: '#2757c9', tag: '#ef6f57', art(g, w, h) {
    g.fillStyle = '#f6efe2'; g.fillRect(0, 0, w, h);
    const cols = ['#ef6f57', '#f7c531', '#19a7a8', '#2757c9', '#6b3e75'], lens = [330, 420, 260, 380, 300];
    cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(36 + i * 72, 0, 58, lens[i]); g.beginPath(); g.arc(65 + i * 72, lens[i], 29, 0, TAU); g.fill(); });
    g.fillStyle = '#e8e0d0'; g.fillRect(0, h - 26, w, 26);
  } },
  { re: /MERCADO|MARKET|HALL/, x: 512, maxW: 860, center: true, title: '#6b3e75', tag: '#f6efe2', up: -34, art(g, w, h) {
    g.fillStyle = '#e3a53a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#f6efe2' : '#c9573a'; g.fillRect(i * 64, 0, 64, 92); g.beginPath(); g.arc(i * 64 + 32, 92, 32, 0, TAU); g.fill(); }
    const fruit = ['#ef6f57', '#f7c531', '#3fa45b', '#f2792e', '#c9573a', '#f7c531'];
    for (let i = 0; i < 13; i++) { g.fillStyle = fruit[i % fruit.length]; g.beginPath(); g.arc(40 + i * 80, h + 4, 46, 0, TAU); g.fill(); }
  } },
];
const TEXT_AD_MATS = new Map();
function textAdMaterial(text) {
  const key = String(text).trim().slice(0, 80);
  let m = TEXT_AD_MATS.get(key);
  if (m) return m;
  const parts = key.split(/\s*[·|\n—]\s*/);
  const title = (parts[0] || 'MARLOW BAY').toUpperCase(), tagline = parts.slice(1).join(' · ').toUpperCase();
  let st = TEXT_AD_STYLES.find((s) => s.re.test(key.toUpperCase()));
  if (!st) st = TEXT_AD_STYLES[hashSeed(key) % TEXT_AD_STYLES.length];
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 512;
  const g = cv.getContext('2d');
  g.lineJoin = 'round'; g.lineCap = 'round';
  st.art(g, 1024, 512);
  // copy: title on one or two balanced lines, tagline beneath
  const words = title.split(' ');
  let lines = [title];
  if (title.length > 9 && words.length > 1) {
    let best = 1, diff = 1e9;
    for (let i = 1; i < words.length; i++) {
      const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
      if (d < diff) { diff = d; best = i; }
    }
    lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  }
  g.textAlign = st.center ? 'center' : 'left'; g.textBaseline = 'alphabetic';
  const up = st.up || 0, two = lines.length === 2;
  const size = two ? 118 : 156;
  let y = (two ? 196 : 262) - up - (tagline ? 0 : -30);
  g.fillStyle = st.title;
  for (const ln of lines) { fitText(g, ln, st.x, y, st.maxW, size, F_DISPLAY); y += size * 1.0; }
  if (tagline) { g.fillStyle = st.tag; fitText(g, tagline, st.x + (st.center ? 0 : 4), y - size + (two ? 62 : 74), st.maxW, 50, F_COND, '700'); }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: lampOn * 0.85, roughness: 0.8, metalness: 0 });
  m.name = 'props-ad:' + title;
  TEXT_AD_MATS.set(key, m);
  return m;
}
NIGHT_HOOKS.push((on) => { for (const m of TEXT_AD_MATS.values()) m.emissiveIntensity = on * 0.85; });
const hasText = (opts) => !!(opts && opts.text != null && String(opts.text).trim());
DEFS.billboard.skip = (bucket, opts) => bucket === 'ads' && hasText(opts);
DEFS.billboard.decorate = (group, t, { text, add, opts }) => { if (hasText(opts)) add(t.geo.text0, textAdMaterial(text), 'text0'); };

// @@KINDS@@ (further kinds are registered above this line)

export const PROP_KINDS = [
  'palm', 'palm-tall', 'tree-round', 'tree-flame', 'bush', 'planter', 'streetlamp', 'traffic-light', 'bench', 'trashcan',
  'hydrant', 'mailbox', 'bus-stop', 'billboard', 'parasol-set', 'kiosk', 'food-cart', 'cone', 'barrier', 'dumpster',
  'crate-stack', 'container', 'bollard', 'fence', 'fountain', 'boat-small', 'sailboat', 'buoy', 'surfboard-rack', 'bike-rack',
  'ramp', 'sign-street',
];
for (const kind of PROP_KINDS) {
  if (!DEFS[kind]) DEFS[kind] = { variants: 1, collider: { w: 1, d: 1 }, build(P) { P.solid(box(1, 1, 1, C.coral).translate(0, 0.5, 0)); } };
}

// ───────────────────────────────────────────────────────────────────────────── templates
const TPL = new Map();
function template(kind, variant) {
  const key = kind + '#' + variant;
  let t = TPL.get(key);
  if (t) return t;
  const def = DEFS[kind];
  const P = new Parts();
  const info = def.build(P, mulberry32(hashSeed(kind + ':' + variant)), variant) || {};
  t = {
    geo: {}, baked: new Map(), height: 0,
    collider: info.collider !== undefined ? info.collider : def.collider || null,
    ramp: info.ramp || def.ramp || null,
    extra: info,
  };
  for (const bucket of Object.keys(P.b)) if (P.b[bucket].length) t.geo[bucket] = finish(P.b[bucket], bucket);
  let h = 0;
  for (const b of ['solid', 'tint']) {
    if (!t.geo[b]) continue;
    t.geo[b].computeBoundingBox();
    h = Math.max(h, t.geo[b].boundingBox.max.y);
  }
  t.height = info.height != null ? info.height : Math.round(h * 100) / 100;
  TPL.set(key, t);
  return t;
}

/** solid + tint baked with a colour (hex or null) → one cached geometry */
function baked(t, hex) {
  if (!t.geo.tint) return t.geo.solid;
  const key = hex == null ? -1 : hex;
  let g = t.baked.get(key);
  if (g) return g;
  const tinted = t.geo.tint.clone();
  if (hex != null) {
    const k = rgb(hex), a = tinted.attributes.color.array;
    for (let i = 0; i < a.length; i += 3) { a[i] = Math.min(1.5, a[i] * k[0]); a[i + 1] = Math.min(1.5, a[i + 1] * k[1]); a[i + 2] = Math.min(1.5, a[i + 2] * k[2]); }
  }
  if (t.geo.solid) { g = mergeGeometries([t.geo.solid, tinted], false); tinted.dispose(); } else g = tinted;
  g.computeBoundingSphere();
  t.baked.set(key, g);
  return g;
}


function makeJitter(def, rng) {
  const j = def.jitter;
  if (!j) return null;
  return {
    s: j.s ? lerp(j.s[0], j.s[1], rng()) : 1,
    lx: j.lean ? (rng() - 0.5) * 2 * j.lean : 0,
    lz: j.lean ? (rng() - 0.5) * 2 * j.lean : 0,
    yaw: j.yaw ? rng() * TAU : 0,
  };
}

function scaledCollider(c, s) {
  if (!c) return null;
  return c.r != null ? { r: Math.round(c.r * s * 1000) / 1000 } : { w: Math.round(c.w * s * 1000) / 1000, d: Math.round(c.d * s * 1000) / 1000 };
}

function resolveKind(kind) {
  if (DEFS[kind]) return kind;
  console.warn(`[props] unknown kind "${kind}", using "cone"`);
  return 'cone';
}

// ───────────────────────────────────────────────────────────────────────────── public: buildProp
export function buildProp(kind, opts = {}) {
  kind = resolveKind(kind);
  const def = DEFS[kind];
  const { seed = 1, color, text } = opts || {};
  const rng = mulberry32(hashSeed(kind + '|' + seed));
  const rv = Math.floor(rng() * def.variants) % def.variants;
  const variant = def.variantOf ? def.variantOf(opts || {}) : rv;
  const palette = def.colors ? pick(rng, def.colors) : null;
  const hex = color != null ? _col.set(color).getHex() : palette;
  const t = template(kind, variant);
  const j = makeJitter(def, rng);

  const group = new THREE.Group();
  group.name = 'prop:' + kind;
  const add = (geom, mat, bucket) => {
    const m = new THREE.Mesh(geom, mat);
    const main = bucket === 'solid';
    m.castShadow = main; m.receiveShadow = main;
    if (BUCKET_ORDER[bucket]) m.renderOrder = BUCKET_ORDER[bucket];
    if (j) { m.scale.setScalar(j.s); m.rotation.set(j.lx, j.yaw, j.lz); }
    if (bucket === 'tl') attachTL(m, opts ? opts.phase : undefined);
    group.add(m);
    return m;
  };
  const main = baked(t, hex);
  if (main) add(main, MAT.solid, 'solid');
  for (const bucket of Object.keys(t.geo)) {
    if (bucket === 'solid' || bucket === 'tint') continue;
    const mf = BUCKET_MAT[bucket];
    if (mf && !(def.skip && def.skip(bucket, opts))) add(t.geo[bucket], mf(opts, group), bucket);
  }
  if (def.decorate) def.decorate(group, t, { text, rng, add, opts });

  const s = j ? j.s : 1;
  group.userData.kind = kind;
  group.userData.height = Math.round(t.height * s * 100) / 100;
  group.userData.collider = scaledCollider(t.collider, s);
  group.userData.variant = variant;
  if (hex != null) group.userData.color = hex;
  if (t.ramp) group.userData.ramp = { ...t.ramp };
  if (text != null) group.userData.text = String(text);
  return group;
}

// ───────────────────────────────────────────────────────────────────────────── public: buildInstanced
const _m4 = new THREE.Matrix4(), _m4b = new THREE.Matrix4(), _e = new THREE.Euler(), _s3 = new THREE.Vector3(), _p3 = new THREE.Vector3();

export function buildInstanced(kind, matrices = [], { seed = 1 } = {}) {
  kind = resolveKind(kind);
  const def = DEFS[kind];
  const group = new THREE.Group();
  group.name = 'props:' + kind;
  const n = matrices ? matrices.length : 0;
  const t0 = template(kind, 0);
  group.userData.kind = kind;
  group.userData.count = n;
  group.userData.height = t0.height;
  group.userData.collider = t0.collider ? { ...t0.collider } : null;
  if (t0.ramp) group.userData.ramp = { ...t0.ramp };
  if (!n) return group;

  const rng = mulberry32(hashSeed(kind + '|inst|' + seed));
  const byVariant = Array.from({ length: def.variants }, () => []);
  for (let i = 0; i < n; i++) byVariant[Math.floor(rng() * def.variants) % def.variants].push(i);

  for (let v = 0; v < def.variants; v++) {
    const ids = byVariant[v];
    if (!ids.length) continue;
    const t = template(kind, v);
    // per-instance transforms (engine matrix × our seeded jitter)
    const mats = ids.map((i) => {
      const j = makeJitter(def, rng);
      if (!j) return matrices[i];
      _m4.compose(_p3.set(0, 0, 0), _q.setFromEuler(_e.set(j.lx, j.yaw, j.lz)), _s3.set(j.s, j.s, j.s));
      return _m4b.multiplyMatrices(matrices[i], _m4).clone();
    });
    const addInst = (geom, mat, bucket, colorFn) => {
      const im = new THREE.InstancedMesh(geom, mat, ids.length);
      for (let k = 0; k < ids.length; k++) im.setMatrixAt(k, mats[k]);
      if (colorFn) { for (let k = 0; k < ids.length; k++) im.setColorAt(k, colorFn(k)); im.instanceColor.needsUpdate = true; }
      im.instanceMatrix.needsUpdate = true;
      const main = bucket === 'solid' || bucket === 'tint';
      im.castShadow = main; im.receiveShadow = main;
      if (BUCKET_ORDER[bucket]) im.renderOrder = BUCKET_ORDER[bucket];
      im.computeBoundingSphere();
      im.name = `props:${kind}#${v}:${bucket}`;
      group.add(im);
      return im;
    };
    const merged = def.instMerge || !t.geo.tint || !def.colors;
    if (merged) {
      const hex = def.colors ? def.colors[v % def.colors.length] : null;
      const amt = def.jitter && def.jitter.tint;
      addInst(baked(t, hex), MAT.solid, 'solid', amt ? () => {
        const br = 1 - 0.14 * amt + 0.3 * amt * rng(), warm = (rng() - 0.5) * 0.3 * amt;
        return _col.setRGB(br * (1 + warm), br, br * (1 - warm));
      } : null);
    } else {
      if (t.geo.solid) addInst(t.geo.solid, MAT.solid, 'solid', null);
      addInst(t.geo.tint, MAT.solid, 'tint', () => _col.setHex(pick(rng, def.colors)));
    }
    for (const bucket of Object.keys(t.geo)) {
      if (bucket === 'solid' || bucket === 'tint') continue;
      if (bucket === 'tl') { // split by heading so crossing directions run on opposite phases
        for (let ph = 0; ph < 2; ph++) {
          const sel = [];
          for (let k = 0; k < ids.length; k++) { const e = mats[k].elements; if ((Math.abs(e[10]) >= Math.abs(e[8]) ? 0 : 1) === ph) sel.push(k); }
          if (!sel.length) continue;
          const im = new THREE.InstancedMesh(t.geo.tl, tlPhase(ph).mat, sel.length);
          sel.forEach((k, n2) => im.setMatrixAt(n2, mats[k]));
          im.instanceMatrix.needsUpdate = true;
          im.computeBoundingSphere();
          im.onBeforeRender = tlTickOnRender;
          im.name = `props:${kind}#${v}:tl${ph}`;
          group.add(im);
        }
        continue;
      }
      const mf = BUCKET_MAT[bucket];
      if (mf) addInst(t.geo[bucket], mf({}, null), bucket, null);
    }
    if (def.decorateInstanced) def.decorateInstanced(addInst, t, v);
  }
  return group;
}

// ───────────────────────────────────────────────────────────────────────────── info without building meshes
export const PROP_INFO = new Proxy({}, {
  get(_, kind) {
    if (typeof kind !== 'string' || !DEFS[kind]) return undefined;
    const t = template(kind, 0), def = DEFS[kind];
    return { height: t.height, collider: t.collider ? { ...t.collider } : null, ramp: t.ramp ? { ...t.ramp } : undefined, bulk: !!def.bulk, variants: def.variants };
  },
});

applyNight();
