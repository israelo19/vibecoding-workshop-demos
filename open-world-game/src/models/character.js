// Marlow Bay — characters.
// Conventions: metres, +Y up, the character faces +Z, feet at y = 0, left side = +X.
//
// One character = one SkinnedMesh (1 draw call, rigid/2-bone skinning, flat shaded, vertex colours) on a small
// skeleton, so the full-detail player and the cheap crowd people share the same joints and the same animation code.
// Every character in the game shares ONE material.
//
// For the engine:
//   · Standing states keep the feet on y = 0 of the group.
//   · 'sit' is a chair-height sit with the feet still on y = 0 (seat surface ≈ 0.4 m above the origin), so a
//     character standing at a bench can simply switch state.
//   · 'drive' puts the HIP POINT (the `hips` joint) at the group origin, so
//       vehicle.userData.body.add(person); person.position.copy(vehicle.userData.seats[i].position);
//     seats the person correctly. Hands go to the steering wheel / handlebars of that seat when the seat is known:
//     pass `seat` (an entry of vehicle.userData.seats) or `vehicle` in the params, or just parent the character
//     under the vehicle and it is found automatically.
//   · animateCharacter(group, { state, speed, steer }, t, dt): `speed` in m/s drives stride + cadence; `steer` is
//     -1..1 with +1 = full right (same convention as the vehicle controls). Optional extra: `look` (head yaw, rad).
//   · hatColor doubles as the accent colour for the headwrap and for extras (backpack, bag, scarf, headphones).
import * as THREE from 'three';

export const APPEARANCE_OPTIONS = {
  build: ['average', 'slim', 'broad', 'curvy', 'stocky', 'tall', 'petite'],
  skin: ['#FBE0C8', '#F3CBA5', '#E8B88F', '#D9A074', '#C68A5C', '#B07447', '#96603A', '#7A4A2B', '#5E3A22', '#43291A'],
  hairStyle: ['bald', 'fade', 'crop', 'afro', 'puffs', 'locs', 'braids', 'cornrows', 'bun', 'ponytail', 'curls', 'long', 'bob', 'quiff', 'mohawk', 'headwrap'],
  hairColor: ['#17120F', '#2E1D14', '#4A2C1A', '#6E4526', '#A2673A', '#C99B5B', '#E7C97F', '#B6452C', '#8E8E93', '#EDE7DC', '#19A7A8', '#EF6F57', '#6B3E75'],
  facialHair: ['none', 'stubble', 'moustache', 'goatee', 'beard', 'chinstrap'],
  top: ['tee', 'tank', 'shirt', 'hoodie', 'jacket', 'crop', 'vest'],
  topColor: ['#F6EFE2', '#EF6F57', '#19A7A8', '#F7C531', '#2757C9', '#1F7A55', '#6B3E75', '#C9573A', '#E3A53A', '#3B4048', '#0B5F74', '#111C36'],
  bottom: ['jeans', 'shorts', 'cargo', 'skirt', 'joggers', 'wide'],
  bottomColor: ['#2F4B7C', '#111C36', '#3B4048', '#EAD9A8', '#C7BFAE', '#6E4526', '#1F7A55', '#C9573A', '#F6EFE2', '#6B3E75'],
  shoes: ['sneakers', 'hightops', 'boots', 'sandals', 'loafers', 'barefoot'],
  shoeColor: ['#F6EFE2', '#3B4048', '#EF6F57', '#6E4526', '#2757C9', '#F7C531', '#111C36', '#19A7A8'],
  hat: ['none', 'cap', 'beanie', 'bucket', 'sunhat', 'fedora', 'helmet', 'bandana'],
  hatColor: ['#EF6F57', '#2757C9', '#F6EFE2', '#3B4048', '#F7C531', '#1F7A55', '#E3A53A', '#6B3E75', '#EAD9A8', '#19A7A8'],
  glasses: ['none', 'round', 'square', 'shades', 'wrap'],
  extra: ['none', 'backpack', 'crossbody', 'scarf', 'chain', 'headphones', 'earrings'],
};
const COLOR_KEYS = new Set(['skin', 'hairColor', 'topColor', 'bottomColor', 'shoeColor', 'hatColor']);

export function defaultAppearance() {
  return {
    build: 'average', skin: '#C68A5C', hairStyle: 'crop', hairColor: '#2E1D14', facialHair: 'none',
    top: 'tee', topColor: '#EF6F57', bottom: 'jeans', bottomColor: '#2F4B7C',
    shoes: 'sneakers', shoeColor: '#F6EFE2', hat: 'none', hatColor: '#2757C9', glasses: 'none', extra: 'none',
  };
}

export function randomAppearance(rng = Math.random) {
  const O = APPEARANCE_OPTIONS;
  const pick = (arr) => arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
  const maybe = (arr, pNone) => (rng() < pNone ? arr[0] : pick(arr.slice(1)));
  const a = {
    build: rng() < 0.3 ? 'average' : pick(O.build),
    skin: pick(O.skin),
    hairStyle: pick(O.hairStyle),
    hairColor: rng() < 0.84 ? pick(O.hairColor.slice(0, 10)) : pick(O.hairColor.slice(10)),
    facialHair: maybe(O.facialHair, 0.66),
    top: pick(O.top), topColor: pick(O.topColor),
    bottom: pick(O.bottom), bottomColor: pick(O.bottomColor),
    shoes: rng() < 0.92 ? pick(O.shoes.slice(0, 5)) : 'barefoot', shoeColor: pick(O.shoeColor),
    hat: maybe(O.hat, 0.58), hatColor: pick(O.hatColor),
    glasses: maybe(O.glasses, 0.68), extra: maybe(O.extra, 0.56),
  };
  if (a.hairStyle === 'headwrap') a.hat = 'none';
  if (a.bottomColor.toLowerCase() === a.topColor.toLowerCase()) a.bottomColor = O.bottomColor[(O.bottomColor.indexOf(a.bottomColor) + 1) % O.bottomColor.length];
  return a;
}

function normalize(appearance) {
  const d = defaultAppearance(), out = {};
  for (const k of Object.keys(d)) {
    let v = appearance ? appearance[k] : undefined;
    const opts = APPEARANCE_OPTIONS[k];
    if (typeof v === 'number' && !COLOR_KEYS.has(k)) v = opts[((Math.round(v) % opts.length) + opts.length) % opts.length];
    else if (typeof v === 'number') v = '#' + new THREE.Color(v).getHexString();
    if (v == null || (!COLOR_KEYS.has(k) && !opts.includes(v))) v = d[k];
    out[k] = v;
  }
  return out;
}

// ───────────────────────────────────────────────────────────── small maths + colour helpers
const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const spow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
const _c = new THREE.Color();
const colCache = new Map();
function hexc(hex) {
  let c = colCache.get(hex);
  if (!c) { _c.set(hex); c = [_c.r, _c.g, _c.b]; colCache.set(hex, c); }
  return c;
}
const mul = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const WHITE = hexc('#F6EFE2'), INK = hexc('#17191d'), GOLD = hexc('#E3A53A');

// ───────────────────────────────────────────────────────────── skeleton
const BONES = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR', 'eyes', 'brows', 'mouth', 'tail'];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const PARENT = {
  spine: 'hips', chest: 'spine', head: 'chest', armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR',
  legL: 'hips', shinL: 'legL', footL: 'shinL', legR: 'hips', shinR: 'legR', footR: 'shinR', eyes: 'head', brows: 'head', mouth: 'head', tail: 'head',
};

const BUILDS = {
  average: { h: 1, leg: 1, torso: 1, arm: 1, sh: 1, chest: 1, waist: 1, hip: 1, limb: 1, thigh: 1, belly: 0, bust: 0 },
  slim: { h: 1.01, leg: 1.02, torso: 0.99, arm: 1, sh: 0.92, chest: 0.88, waist: 0.84, hip: 0.88, limb: 0.84, thigh: 0.84, belly: 0, bust: 0 },
  broad: { h: 1.03, leg: 1, torso: 1.04, arm: 1.02, sh: 1.17, chest: 1.17, waist: 1.02, hip: 0.98, limb: 1.16, thigh: 1.08, belly: 0, bust: 0 },
  curvy: { h: 0.97, leg: 1, torso: 0.98, arm: 0.97, sh: 0.93, chest: 0.98, waist: 0.86, hip: 1.17, limb: 0.96, thigh: 1.16, belly: 0, bust: 1 },
  stocky: { h: 0.95, leg: 0.95, torso: 1.03, arm: 0.97, sh: 1.1, chest: 1.14, waist: 1.26, hip: 1.14, limb: 1.14, thigh: 1.14, belly: 1, bust: 0 },
  tall: { h: 1.08, leg: 1.04, torso: 0.98, arm: 1.03, sh: 1.02, chest: 0.97, waist: 0.94, hip: 0.96, limb: 0.94, thigh: 0.95, belly: 0, bust: 0 },
  petite: { h: 0.9, leg: 0.98, torso: 0.99, arm: 0.98, sh: 0.9, chest: 0.9, waist: 0.88, hip: 0.96, limb: 0.88, thigh: 0.92, belly: 0, bust: 0.5 },
};

// head profile, in head-local units (origin = neck pivot): [y, halfWidth, halfDepth, zCentre]
const HEAD_RINGS = [[0.012, 0.058, 0.066, 0.016], [0.058, 0.098, 0.104, 0.01], [0.122, 0.121, 0.124, 0.002], [0.2, 0.129, 0.131, -0.004], [0.265, 0.113, 0.118, -0.008], [0.304, 0.07, 0.074, -0.01]];
const HEAD_TOP = 0.318, HEAD_E = 0.62, HEAD_N = 8;
const FRONT_K = Math.pow(Math.cos(PI / 8), HEAD_E);          // flat-facet distance factor (front, sides, back)
function headProfile(y) {
  const R = HEAD_RINGS;
  if (y <= R[0][0]) return { rx: R[0][1], rz: R[0][2], zc: R[0][3] };
  for (let i = 1; i < R.length; i++) {
    if (y <= R[i][0]) { const t = (y - R[i - 1][0]) / (R[i][0] - R[i - 1][0]); return { rx: lerp(R[i - 1][1], R[i][1], t), rz: lerp(R[i - 1][2], R[i][2], t), zc: lerp(R[i - 1][3], R[i][3], t) }; }
  }
  const L = R[R.length - 1], t = clamp((y - L[0]) / (HEAD_TOP - L[0]), 0, 1), k = 1 - 0.55 * t;
  return { rx: L[1] * k, rz: L[2] * k, zc: L[3] };
}
const faceZ = (y) => { const p = headProfile(y); return p.zc + p.rz * FRONT_K; };
const sideX = (y) => headProfile(y).rx * FRONT_K;
const EYE_Y = 0.166, BROW_Y = 0.214, MOUTH_Y = 0.08;

function metrics(build) {
  const b = BUILDS[build] || BUILDS.average, H = b.h;
  const footH = 0.085, shin = 0.385 * H * b.leg, thigh = 0.385 * H * b.leg;
  const hipJ = footH + shin + thigh;
  const hipsY = hipJ + 0.05 * H, spineY = hipsY + 0.09 * H, chestY = spineY + 0.17 * H * b.torso, neckY = chestY + 0.228 * H * b.torso;
  const shY = chestY + 0.152 * H * b.torso, shX = 0.205 * b.sh * Math.sqrt(H);
  const upper = 0.262 * H * b.arm, fore = 0.24 * H * b.arm, hs = 1.13 * Math.pow(H, 0.3);
  const m = {
    b, H, footH, shin, thigh, hipJ, hipsY, spineY, chestY, neckY, shY, shX, upper, fore, hs, hipJx: 0.085 * b.hip,
    armR: 0.05 * b.limb, thighR: 0.08 * b.thigh, calfR: 0.058 * b.limb,
    chestW: 0.168 * b.chest, chestD: 0.106 * (0.5 + 0.5 * b.chest), waistW: 0.138 * b.waist, waistD: 0.09 * (0.3 + 0.7 * b.waist),
    hipW: 0.155 * b.hip, hipD: 0.104 * (0.4 + 0.6 * b.hip), height: neckY + HEAD_TOP * hs,
  };
  const P = (m.rest = {});
  P.hips = [0, hipsY, 0]; P.spine = [0, spineY, 0]; P.chest = [0, chestY, 0]; P.head = [0, neckY, 0];
  for (const [s, k] of [[1, 'L'], [-1, 'R']]) {
    P['arm' + k] = [s * shX, shY, 0]; P['fore' + k] = [s * shX, shY - upper, 0]; P['hand' + k] = [s * shX, shY - upper - fore, 0];
    P['leg' + k] = [s * m.hipJx, hipJ, 0]; P['shin' + k] = [s * m.hipJx, hipJ - thigh, 0]; P['foot' + k] = [s * m.hipJx, footH, 0];
  }
  P.eyes = [0, neckY + EYE_Y * hs, faceZ(EYE_Y) * hs]; P.brows = [0, neckY + BROW_Y * hs, faceZ(BROW_Y) * hs];
  P.mouth = [0, neckY + MOUTH_Y * hs, faceZ(MOUTH_Y) * hs]; P.tail = [0, neckY + 0.09 * hs, -0.1 * hs];
  return m;
}

// ───────────────────────────────────────────────────────────── skinned triangle-soup builder
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
function M(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}
const PRIM = { ico0: new THREE.IcosahedronGeometry(1, 0), ico1: new THREE.IcosahedronGeometry(1, 1), cyl6: new THREE.CylinderGeometry(1, 1, 1, 6), cyl8: new THREE.CylinderGeometry(1, 1, 1, 8, 1, true) };

/** A vertex is [x, y, z] (uses cb.bone) or [x, y, z, boneA, boneB, weightB]. */
class CB {
  constructor() { this.p = []; this.c = []; this.si = []; this.sw = []; this.bone = 0; this.xf = null; }
  vtx(v, col) {
    let x = v[0], y = v[1], z = v[2];
    if (this.xf) { const f = this.xf; x = x * f.s; y = y * f.s + f.y; z = z * f.s; }
    this.p.push(x, y, z); this.c.push(col[0], col[1], col[2]);
    if (v.length > 3) { this.si.push(v[3], v[4], 0, 0); this.sw.push(1 - v[5], v[5], 0, 0); } else { this.si.push(this.bone, 0, 0, 0); this.sw.push(1, 0, 0, 0); }
  }
  tri(a, b, c, col) { this.vtx(a, col); this.vtx(b, col); this.vtx(c, col); }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  /** Convex polygon fan (points in order). */
  poly(pts, col) { for (let i = 1; i < pts.length - 1; i++) this.tri(pts[0], pts[i], pts[i + 1], col); }
  hexa(k, col) {
    this.quad(k[0], k[1], k[2], k[3], col); this.quad(k[4], k[7], k[6], k[5], col);
    this.quad(k[0], k[4], k[5], k[1], col); this.quad(k[1], k[5], k[6], k[2], col);
    this.quad(k[2], k[6], k[7], k[3], col); this.quad(k[3], k[7], k[4], k[0], col);
  }
  /** Box centred at (cx,cy,cz); o: tx/tz top scale, bx/bz bottom scale, shx/shz top shift, rx/ry/rz rotation about the centre. */
  box(cx, cy, cz, sx, sy, sz, col, o = {}) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2, tx = o.tx ?? 1, tz = o.tz ?? 1, shx = o.shx ?? 0, shz = o.shz ?? 0, bx = o.bx ?? 1, bz = o.bz ?? 1;
    let k = [[-hx * bx, -hy, -hz * bz], [hx * bx, -hy, -hz * bz], [hx * bx, -hy, hz * bz], [-hx * bx, -hy, hz * bz],
      [-hx * tx + shx, hy, -hz * tz + shz], [hx * tx + shx, hy, -hz * tz + shz], [hx * tx + shx, hy, hz * tz + shz], [-hx * tx + shx, hy, hz * tz + shz]];
    if (o.rx || o.ry || o.rz) {
      _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0));
      k = k.map((p) => { _v.set(p[0], p[1], p[2]).applyQuaternion(_q); return [_v.x, _v.y, _v.z]; });
    }
    this.hexa(k.map((p) => [p[0] + cx, p[1] + cy, p[2] + cz]), col);
  }
  geo(g, col, m) {
    const a = g.attributes.position, idx = g.index, n = idx ? idx.count : a.count;
    for (let i = 0; i < n; i++) { _v.fromBufferAttribute(a, idx ? idx.getX(i) : i); if (m) _v.applyMatrix4(m); this.vtx([_v.x, _v.y, _v.z], col); }
  }
  /** Loft through rings of equal vertex count. col = colour or (band, facet) => colour | null (null skips the facet). */
  loft(rings, col, { capA = false, capB = false, capColA, capColB } = {}) {
    const n = rings[0].length, fn = typeof col === 'function' ? col : () => col;
    const cen = (r) => { const c = [0, 0, 0]; for (const p of r) { c[0] += p[0] / n; c[1] += p[1] / n; c[2] += p[2] / n; } return c; };
    // orientation test on the first band with some length
    let flip = false;
    for (let k = 0; k < rings.length - 1; k++) {
      const c0 = cen(rings[k]), c1 = cen(rings[k + 1]);
      const ax = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]];
      if (Math.hypot(ax[0], ax[1], ax[2]) < 1e-5) continue;
      const a = rings[k][0], b = rings[k][1];
      const u = [a[0] - c0[0], a[1] - c0[1], a[2] - c0[2]], w = [b[0] - c0[0], b[1] - c0[1], b[2] - c0[2]];
      const cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      flip = cr[0] * ax[0] + cr[1] * ax[1] + cr[2] * ax[2] > 0;
      break;
    }
    for (let k = 0; k < rings.length - 1; k++) {
      const r0 = rings[k], r1 = rings[k + 1];
      for (let j = 0; j < n; j++) {
        const c = fn(k, j);
        if (!c) continue;
        const a = r0[j], b = r0[(j + 1) % n], d = r1[j], e = r1[(j + 1) % n];
        if (flip) this.quad(a, b, e, d, c); else this.quad(a, d, e, b, c);
      }
    }
    const cap = (r, col2, rev) => {
      const c = cen(r); const cv = r[0].length > 3 ? [c[0], c[1], c[2], r[0][3], r[0][4], r[0][5]] : c;
      for (let j = 0; j < n; j++) { const a = r[j], b = r[(j + 1) % n]; if (rev) this.tri(cv, a, b, col2); else this.tri(cv, b, a, col2); }
    };
    if (capA) cap(rings[0], capColA || fn(0, 0), !flip);
    if (capB) cap(rings[rings.length - 1], capColB || fn(rings.length - 2, 0), flip);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.si), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(this.sw), 4));
    g.computeVertexNormals();
    return g;
  }
}

/** Horizontal superellipse ring. s = { c:[x,y,z], rx, rz, e, off, b, b1, w1, tiltX } */
function ring(s, n) {
  const pts = [], e = s.e ?? 1, off = s.off ?? 0;
  for (let k = 0; k < n; k++) {
    const a = off + (k / n) * TAU, sa = Math.sin(a), ca = Math.cos(a);
    const dx = s.rx * spow(sa, e), dz = s.rz * spow(ca, e) * (ca < 0 ? s.back ?? 1 : s.front ?? 1);
    const p = [s.c[0] + dx, s.c[1] + (s.tiltX ? dz * s.tiltX : 0) + (s.tiltZ ? dx * s.tiltZ : 0), s.c[2] + dz];
    if (s.b != null) p.push(s.b, s.b1 ?? s.b, s.w1 ?? 0);
    pts.push(p);
  }
  return pts;
}

function lin(keys, u) {
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (u <= keys[i][0]) { const a = keys[i - 1], b = keys[i]; return a[1] + (b[1] - a[1]) * ((u - a[0]) / (b[0] - a[0] || 1)); }
  return keys[keys.length - 1][1];
}
const hash = (a, b = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233 + 1.7) * 43758.5453; return s - Math.floor(s); };

// ───────────────────────────────────────────────────────────── clothes tables
const TOPS = {
  tee: { bulk: 0.006, hem: 0.04, sleeve: 'short', sb: 0.008 },
  tank: { bulk: 0.003, hem: 0.03, sleeve: 'none', sb: 0 },
  shirt: { bulk: 0.014, hem: 0.085, sleeve: 'short', sb: 0.016, loose: true },
  hoodie: { bulk: 0.022, hem: 0.06, sleeve: 'long', sb: 0.016 },
  jacket: { bulk: 0.02, hem: 0.035, sleeve: 'long', sb: 0.016 },
  crop: { bulk: 0.005, hem: -1, sleeve: 'cap', sb: 0.008 },
  vest: { bulk: 0.028, hem: 0.03, sleeve: 'base', sb: 0.006 },
};
const BOTTOMS = {
  jeans: { uEnd: 1.01, bulk: [0.008, 0.008, 0.012, 0.018], flare: 0, cuff: 0.925 },
  shorts: { uEnd: 0.4, bulk: [0.014, 0.024, 0.024, 0.024], flare: 0.012 },
  cargo: { uEnd: 1.01, bulk: [0.022, 0.026, 0.03, 0.012], flare: 0, pockets: true },
  skirt: { uEnd: 0.09, bulk: [0.006, 0.006, 0.006, 0.006], flare: 0 },
  joggers: { uEnd: 0.935, bulk: [0.014, 0.014, 0.014, 0.004], flare: 0.005, stripe: true, cuff: 0.87 },
  wide: { uEnd: 1.01, bulk: [0.014, 0.034, 0.052, 0.07], flare: 0 },
};

/** Tapered limb with a garment that ends at o.uEnd (sleeve / trouser hem shows as a real ledge). */
function limbLoft(cb, o) {
  const rings = [], cols = [], st = o.st;
  const mk = (u, r, bone) => ring({ c: [o.x, o.yOf(u), o.z ?? 0], rx: r, rz: r * (o.rzk ?? 1.06), off: o.off, b: bone }, o.n);
  for (let i = 0; i < st.length; i++) {
    const { u, bone } = st[i], cov = o.uEnd > 0 && u < o.uEnd - 1e-6;
    rings.push(mk(u, o.rad(u) + (cov ? o.bulk(u) : 0), bone));
    if (i === st.length - 1) break;
    const un = st[i + 1].u;
    if (cov && un > o.uEnd + 1e-6) {
      const ue = o.uEnd, cc = o.cover(u);
      cols.push(cc);
      rings.push(mk(ue, o.rad(ue) + o.bulk(ue) + (o.flare || 0), bone)); cols.push(mul(cc, 0.5));
      rings.push(mk(ue, o.rad(ue), bone)); cols.push(o.bare(ue));
    } else cols.push(cov ? o.cover(u) : o.bare(u));
  }
  const stripe = o.stripe;
  cb.loft(rings, (k, j) => (stripe && j === stripe.facet && cols[k] === stripe.on ? stripe.col : cols[k]), { capA: o.capA, capB: o.capB });
}

function buildTorso(cb, m, a, lod) {
  const n = lod ? 6 : 8, off = PI / n, e = 0.84, hero = !lod, F = n - 1;
  const skin = hexc(a.skin), topC = hexc(a.topColor), botC = hexc(a.bottomColor), T = TOPS[a.top], b = m.b;
  const yCrotch = m.hipJ - 0.055, yHip = m.hipJ + 0.03, yBelt = m.spineY, yMid = lerp(m.spineY, m.chestY, 0.5), yRib = m.chestY;
  const yChest = lerp(m.chestY, m.shY, 0.55), ySh = m.shY + 0.034, yNeck = m.neckY - 0.03;
  const belly = b.belly, bust = b.bust, k = T.bulk;
  const fk = Math.pow(Math.cos(off), e);                       // front facet distance factor
  // pelvis (bottom garment)
  const pel = [
    ring({ c: [0, yCrotch, 0], rx: m.hipW * 0.6, rz: m.hipD * 0.7, e, off, b: B.hips }, n),
    ring({ c: [0, yHip, -0.004], rx: m.hipW, rz: m.hipD, e, off, b: B.hips }, n),
    ring({ c: [0, yBelt, 0.012 * belly], rx: m.waistW + 0.004, rz: m.waistD + 0.004 + 0.02 * belly, e, off, b: B.hips, b1: B.spine, w1: 0.5 }, n),
  ];
  cb.loft(pel, botC, { capA: true });
  const hemLen = a.bottom === 'skirt' ? -1 : T.hem;
  const tucked = hemLen < 0 || a.top === 'tank';
  if (tucked && a.bottom !== 'joggers' && a.bottom !== 'skirt') {                // belt
    const beltC = hexc('#4a2c1a');
    cb.loft([
      ring({ c: [0, yBelt - 0.034, 0.01 * belly], rx: m.waistW + 0.014, rz: m.waistD + 0.014 + 0.02 * belly, e, off, b: B.hips }, n),
      ring({ c: [0, yBelt - 0.004, 0.012 * belly], rx: m.waistW + 0.011, rz: m.waistD + 0.011 + 0.02 * belly, e, off, b: B.hips, b1: B.spine, w1: 0.5 }, n),
    ], beltC);
    if (hero) { cb.bone = B.hips; cb.box(0, yBelt - 0.02, 0.012 * belly + (m.waistD + 0.014 + 0.02 * belly) * fk + 0.004, 0.04, 0.034, 0.008, GOLD); }
  }
  // torso
  const wW = T.loose ? Math.max(m.waistW, m.chestW * 0.93) : m.waistW, wD = m.waistD;
  let specs = [
    { c: [0, yBelt, 0.012 * belly], rx: wW + k, rz: wD + k + 0.02 * belly, b: B.hips, b1: B.spine, w1: 0.5 },
    { c: [0, yMid, 0.004 + 0.014 * belly], rx: lerp(wW, m.chestW, 0.45) + k, rz: lerp(wD, m.chestD, 0.5) + k + 0.016 * belly, b: B.spine },
    { c: [0, yRib, 0.004], rx: lerp(wW, m.chestW, 0.86) + k, rz: m.chestD * 0.97 + k + 0.004 * belly, b: B.spine, b1: B.chest, w1: 0.5 },
    { c: [0, yChest, 0.006 + 0.014 * bust], rx: m.chestW + k, rz: m.chestD + k + 0.012 * bust, b: B.chest },
    { c: [0, ySh, -0.006], rx: m.shX - 0.034 + k * 0.6, rz: 0.078 + k * 0.7, b: B.chest },
    { c: [0, yNeck, -0.008], rx: 0.07 + k * 0.3, rz: 0.066 + k * 0.3, b: B.chest },
  ];
  const frontZ = (s) => s.c[2] + s.rz * fk;
  const inner = lum(topC) > 0.3 ? hexc('#2b2f36') : WHITE;
  let colFn = (band, j) => {
    switch (a.top) {
      case 'tank': if (band === 4) return skin; if (band === 3 && n === 8 && (j === 1 || j === 5)) return skin; return topC;
      case 'crop': return band === 0 ? skin : topC;
      case 'jacket': return j === F && band < 4 ? inner : topC;
      default: return topC;
    }
  };
  if (a.top === 'vest') {                                                         // quilted puffs
    const out = [], mid = (s0, s1) => ({ ...s1, c: [0, (s0.c[1] + s1.c[1]) / 2, (s0.c[2] + s1.c[2]) / 2], rx: (s0.rx + s1.rx) / 2 + 0.012, rz: (s0.rz + s1.rz) / 2 + 0.012, b: s0.b1 ?? s0.b, b1: undefined, w1: 0 });
    for (let i = 0; i < 3; i++) { out.push({ ...specs[i], rx: specs[i].rx - 0.006, rz: specs[i].rz - 0.006 }); out.push(mid(specs[i], specs[i + 1])); }
    out.push(specs[3], specs[4], specs[5]);
    specs = out; colFn = (band) => (band % 2 && band < 6 ? mul(topC, 0.93) : topC);
  }
  cb.loft(specs.map((s) => ring({ e, off, ...s }, n)), colFn);
  const S0 = specs[0];
  // hem that hangs over the hips
  if (hemLen > 0) {
    const yHem = yHip + 0.03 - hemLen, rib = a.top === 'hoodie' || a.top === 'jacket';
    cb.loft([
      ring({ e, off, ...S0 }, n),
      ring({ c: [0, yHip + 0.035, 0.006 * belly], rx: lerp(m.waistW, m.hipW, 0.75) + k + 0.01, rz: lerp(m.waistD, m.hipD, 0.75) + k + 0.01 + 0.012 * belly, e, off, b: B.hips }, n),
      ring({ c: [0, yHem, 0], rx: m.hipW + k + (rib ? 0.004 : 0.007), rz: m.hipD + k + (rib ? 0.004 : 0.008), e, off, b: B.hips }, n),
    ], (band, j) => (a.top === 'jacket' && j === F ? inner : band === 1 && rib ? mul(topC, 0.84) : topC));
  }
  // neck
  cb.loft([
    ring({ c: [0, yNeck - 0.012, -0.008], rx: 0.05, rz: 0.05, off, b: B.chest }, n),
    ring({ c: [0, m.neckY + 0.04 * m.hs, 0.002], rx: 0.047, rz: 0.049, off, b: B.head }, n),
  ], skin);
  // collars and details
  cb.bone = B.chest;
  const neckBand = (r0, r1, y0, y1, col) => cb.loft([
    ring({ c: [0, y0, -0.008], rx: r0, rz: r0 * 0.95, e, off, b: B.chest }, n),
    ring({ c: [0, y1, -0.006], rx: r1, rz: r1 * 0.95, e, off, b: B.chest }, n)], col);
  const zc = frontZ(specs[specs.length - 3]), zb = frontZ(S0);
  switch (a.top) {
    case 'tee': case 'crop': neckBand(0.08, 0.066, yNeck - 0.006, yNeck + 0.012, mul(topC, 0.84)); break;
    case 'tank':
      for (const s of [1, -1]) cb.box(s * 0.084, ySh + 0.004, -0.004, 0.036, 0.016, 0.19 + k, topC);
      break;
    case 'shirt': {
      const light = mix(topC, WHITE, 0.22);
      neckBand(0.08, 0.072, yNeck - 0.006, yNeck + 0.03, light);
      for (const s of [1, -1]) cb.box(s * 0.044, yNeck - 0.002, 0.06, 0.07, 0.014, 0.05, light, { rz: -s * 0.5, ry: s * 0.3 });
      if (hero) {
        cb.quad([-0.016, yBelt - 0.03, zb + 0.012], [0.016, yBelt - 0.03, zb + 0.012], [0.016, yChest + 0.05, zc + 0.004], [-0.016, yChest + 0.05, zc + 0.004], light);
        for (let i = 0; i < 4; i++) { const t = 0.12 + i * 0.25, y = lerp(yBelt, yChest + 0.03, t), z = lerp(zb + 0.012, zc + 0.004, t) + 0.004; cb.box(0, y, z, 0.012, 0.012, 0.004, mul(topC, 0.5)); }
        cb.box(0.075, yChest - 0.01, zc - 0.002, 0.06, 0.055, 0.008, mul(topC, 0.9));            // chest pocket
      }
      break; }
    case 'hoodie': {
      neckBand(0.092, 0.078, yNeck - 0.012, yNeck + 0.028, mul(topC, 0.9));
      cb.box(0, ySh + 0.02, -0.092, 0.25, 0.12, 0.13, mul(topC, 0.92), { tx: 0.72, tz: 0.7, shz: 0.02, rx: -0.25 });   // hood
      cb.bone = B.spine;
      cb.box(0, lerp(yBelt, yMid, 0.55), zb + 0.008 + 0.01 * belly, 0.2, 0.085, 0.014, mul(topC, 0.86), { tx: 0.66 });   // pouch pocket
      cb.bone = B.chest;
      if (hero) for (const s of [1, -1]) cb.box(s * 0.03, yChest + 0.03, zc + 0.006, 0.008, 0.1, 0.006, WHITE);
      break; }
    case 'jacket': {
      neckBand(0.088, 0.08, yNeck - 0.012, yNeck + 0.04, mul(topC, 0.84));
      const hw = S0.rx * Math.pow(Math.sin(off), e);
      for (const s of [1, -1]) {
        cb.quad([s * (hw - 0.012), yBelt - 0.05, zb + 0.004], [s * (hw + 0.012), yBelt - 0.05, zb + 0.004], [s * (hw * 0.86 + 0.012), yChest + 0.06, zc + 0.004], [s * (hw * 0.86 - 0.012), yChest + 0.06, zc + 0.004], mul(topC, 0.8));
        if (hero) cb.box(s * 0.105, yMid + 0.01, lerp(zb, zc, 0.4) - 0.002, 0.05, 0.012, 0.01, mul(topC, 0.78), { rz: s * 0.25 });   // slash pockets
      }
      break; }
    case 'vest': {
      neckBand(0.098, 0.088, yNeck - 0.014, yNeck + 0.045, mul(topC, 0.9));
      cb.quad([-0.012, yBelt - 0.02, zb + 0.022], [0.012, yBelt - 0.02, zb + 0.022], [0.012, yChest + 0.07, zc + 0.022], [-0.012, yChest + 0.07, zc + 0.022], INK);
      break; }
  }
  if (a.bottom === 'skirt') {
    const yEnd = m.hipJ - m.thigh * 0.56, pts = (s) => ring({ e: 0.9, off, ...s }, n);
    const top = pts({ c: [0, yBelt - 0.01, 0], rx: m.waistW + 0.012, rz: m.waistD + 0.012, b: B.hips });
    const midR = pts({ c: [0, yHip, -0.004], rx: m.hipW + 0.022, rz: m.hipD + 0.022, b: B.hips });
    const low = pts({ c: [0, yEnd, 0], rx: m.hipW + 0.08, rz: m.hipD + 0.075 });
    for (const p of low) p.push(B.hips, p[0] > 0 ? B.legL : B.legR, 0.5);
    cb.loft([top, midR, low], (band, j) => (j % 2 ? botC : mul(botC, 0.9)));
    cb.loft([pts({ c: [0, yBelt - 0.03, 0], rx: m.waistW + 0.016, rz: m.waistD + 0.016, b: B.hips }), pts({ c: [0, yBelt, 0], rx: m.waistW + 0.014, rz: m.waistD + 0.014, b: B.hips })], mul(botC, 0.78));
  }
  if (a.bottom === 'joggers' && hero && tucked) { cb.bone = B.hips; for (const s of [1, -1]) cb.box(s * 0.014, yBelt - 0.04, zb + 0.004, 0.007, 0.05, 0.005, WHITE); }
  if ((a.bottom === 'jeans' || a.bottom === 'cargo' || a.bottom === 'shorts') && n === 8) {   // back pockets, laid on the seat facet
    const A0 = pel[1][3], A1 = pel[1][4], C0 = pel[0][3], C1 = pel[0][4], pc = mul(botC, 0.8);
    const P = (u, v) => { const t = [0, 0, 0], b2 = [0, 0, 0]; for (let i = 0; i < 3; i++) { t[i] = lerp(A0[i], A1[i], u); b2[i] = lerp(C0[i], C1[i], u); } return [lerp(t[0], b2[0], v), lerp(t[1], b2[1], v), lerp(t[2], b2[2], v) - 0.004, B.hips, B.hips, 0]; };
    for (const [u0, u1] of [[0.06, 0.4], [0.6, 0.94]]) cb.quad(P(u0, 0.16), P(u1, 0.16), P(lerp(u0, u1, 0.9), 0.7), P(lerp(u0, u1, 0.1), 0.7), pc);
  }
  return { yBelt, yMid, yRib, yChest, ySh, yNeck, yHip, zChest: zc, zBelly: zb, bulk: k };
}

function buildArm(cb, m, a, s, lod) {
  const n = lod ? 4 : 6, off = lod ? PI / 4 : 0, K = s > 0 ? 'L' : 'R';
  const bA = B['arm' + K], bF = B['fore' + K], bH = B['hand' + K];
  const skin = hexc(a.skin), topC = hexc(a.topColor), T = TOPS[a.top];
  const x = s * m.shX, r = m.armR, Ltot = m.upper + m.fore, uE = m.upper / Ltot;
  const sleeveC = T.sleeve === 'base' ? (lum(topC) > 0.45 ? hexc('#3B4048') : WHITE) : topC;
  const uEnd = { none: 0, cap: 0.13, short: 0.27, long: 0.955, base: 0.955 }[T.sleeve];
  const cuff = (a.top === 'hoodie' || a.top === 'jacket') ? 0.88 : 2;
  limbLoft(cb, {
    x, n, off, uEnd, flare: T.sleeve === 'short' || T.sleeve === 'cap' ? 0.005 : 0.003,
    yOf: (u) => m.shY - u * Ltot,
    rad: (u) => r * lin([[-0.06, 0.74], [0, 1.14], [0.2, 1.04], [uE, 0.84], [uE + 0.2, 0.8], [1, 0.58]], u),
    bulk: (u) => (u >= cuff - 1e-6 ? T.sb * 0.45 : T.sb),
    cover: (u) => (u >= cuff - 1e-6 ? mul(sleeveC, 0.84) : sleeveC), bare: () => skin,
    st: [{ u: -0.06, bone: bA }, { u: 0, bone: bA }, { u: 0.2, bone: bA }, { u: uE, bone: bA }, { u: uE, bone: bF }, { u: uE + 0.2, bone: bF }, { u: 0.88, bone: bF }, { u: 1, bone: bF }],
    capA: true, capB: true,
  });
  // hand: palm, finger block, thumb — big mitten hands
  cb.bone = bH;
  const hy = m.shY - Ltot, hk = lerp(1, m.b.limb, 0.5) * lerp(1, m.H, 0.6);
  if (lod) { cb.box(x, hy - 0.075 * hk, 0.004, 0.042 * hk, 0.16 * hk, 0.084 * hk, skin, { tx: 0.8, tz: 0.7, bx: 0.8, bz: 0.8 }); return; }
  cb.box(x, hy - 0.04 * hk, 0.004, 0.044 * hk, 0.092 * hk, 0.09 * hk, skin, { tx: 0.8, tz: 0.7 });
  cb.box(x - s * 0.007 * hk, hy - 0.122 * hk, 0.002, 0.04 * hk, 0.082 * hk, 0.086 * hk, mul(skin, 0.97), { bx: 0.7, bz: 0.72, rz: -s * 0.14 });
  cb.box(x - s * 0.004 * hk, hy - 0.07 * hk, 0.058 * hk, 0.03 * hk, 0.07 * hk, 0.032 * hk, skin, { bx: 0.7, bz: 0.7, rx: -0.45 });
}

function buildLeg(cb, m, a, s, lod) {
  const n = lod ? 4 : 6, off = lod ? PI / 4 : 0, K = s > 0 ? 'L' : 'R';
  const bL = B['leg' + K], bS = B['shin' + K];
  const skin = hexc(a.skin), botC = hexc(a.bottomColor), BT = BOTTOMS[a.bottom];
  const x = s * m.hipJx, yTop = m.hipJ, yBot = m.footH + 0.02, Ltot = yTop - yBot, uK = m.thigh / Ltot;
  const sock = (a.shoes === 'sneakers' || a.shoes === 'hightops') ? WHITE : a.shoes === 'boots' ? hexc('#3B4048') : skin;
  const cuffC = a.bottom === 'jeans' ? mix(botC, WHITE, 0.3) : mul(botC, 0.82);
  const cuffU = BT.cuff ?? 2;
  limbLoft(cb, {
    x, n, off, uEnd: BT.uEnd, flare: BT.flare, rzk: 1.1,
    yOf: (u) => yTop - u * Ltot,
    rad: (u) => lin([[-0.07, m.thighR * 0.72], [0, m.thighR * 1.08], [0.25, m.thighR * 0.98], [uK, m.thighR * 0.76], [uK + 0.17, m.calfR * 1.04], [1, m.calfR * 0.64]], u),
    bulk: (u) => lin([[0, BT.bulk[0]], [uK, BT.bulk[1]], [uK + 0.17, BT.bulk[2]], [1, BT.bulk[3]]], u),
    cover: (u) => (u >= cuffU - 1e-6 ? cuffC : botC), bare: (u) => (u >= 0.9 - 1e-6 ? sock : skin),
    st: [{ u: -0.07, bone: bL }, { u: 0, bone: bL }, { u: 0.25, bone: bL }, { u: uK, bone: bL }, { u: uK, bone: bS }, { u: uK + 0.17, bone: bS },
      ...[...new Set([cuffU, 0.9])].filter((u) => u > uK + 0.18 && u < 0.995).sort((p, q) => p - q).map((u) => ({ u, bone: bS })), { u: 1, bone: bS }],
    capA: true, capB: BT.uEnd < 1,
    stripe: BT.stripe ? { facet: lod ? (s > 0 ? 0 : 2) : (s > 0 ? 1 : 4), on: botC, col: WHITE } : null,
  });
  if (BT.pockets) {
    cb.bone = bL;
    const y = yTop - 0.3 * Ltot, px = x + s * (m.thighR * 0.95 + BT.bulk[0] + 0.004);
    cb.box(px, y, 0, 0.026, 0.11, 0.1, mul(botC, 0.9), { bx: 0.8, bz: 0.9 });
    if (!lod) cb.box(px + s * 0.003, y + 0.04, 0, 0.028, 0.034, 0.106, mul(botC, 0.78));
  }
}

function buildFoot(cb, m, a, s, lod) {
  const K = s > 0 ? 'L' : 'R', x = s * m.hipJx, hero = !lod;
  cb.bone = B['foot' + K];
  const skin = hexc(a.skin), sc = hexc(a.shoeColor), k = lerp(1, m.H, 0.5) * lerp(1, m.b.limb, 0.3);
  const type = a.shoes, soleC = type === 'sneakers' || type === 'hightops' ? hexc('#efe9dc') : type === 'sandals' ? mul(sc, 0.45) : hexc('#22201f');
  const bare = type === 'sandals' || type === 'barefoot', up = bare ? skin : sc;
  const st = type === 'boots' ? 0.036 : type === 'loafers' ? 0.018 : type === 'barefoot' ? 0 : type === 'sandals' ? 0.022 : 0.032;
  const W = (bare ? 0.086 : 0.098) * k, zb = -0.076 * k, zf = 0.168 * k, zm = 0.03 * k;
  const hTop = (type === 'loafers' ? 0.092 : bare ? 0.09 : 0.118), tTop = st + (bare ? 0.03 : type === 'loafers' ? 0.036 : 0.045);
  if (st) cb.box(x, st / 2, (zb + zf) / 2 + 0.002, W + 0.01, st, zf - zb + 0.012, soleC, { bx: 0.92, bz: 0.96 });
  if (type === 'boots') cb.box(x, 0.012, zb + 0.03, W + 0.004, 0.024, 0.07, hexc('#151413'));
  const h = W / 2;
  // heel block + wedge to the toe
  cb.hexa([[x - h, st, zb], [x + h, st, zb], [x + h, st, zm], [x - h, st, zm], [x - h * 0.82, hTop, zb + 0.008], [x + h * 0.82, hTop, zb + 0.008], [x + h * 0.86, hTop - 0.006, zm], [x - h * 0.86, hTop - 0.006, zm]], up);
  cb.hexa([[x - h, st, zm], [x + h, st, zm], [x + h * 0.9, st, zf], [x - h * 0.9, st, zf], [x - h * 0.86, hTop - 0.006, zm], [x + h * 0.86, hTop - 0.006, zm], [x + h * 0.8, tTop, zf - 0.012], [x - h * 0.8, tTop, zf - 0.012]], up);
  if (type === 'sneakers' || type === 'hightops') {
    cb.box(x, st + 0.02, zf - 0.02, W * 0.96, 0.044, 0.05, hexc('#efe9dc'), { tx: 0.86, tz: 0.7, shz: -0.006 });        // toe cap
    if (hero) {
      for (let i = 0; i < 3; i++) { const t = 0.2 + i * 0.22, z = lerp(zm, zf, t), y = lerp(hTop - 0.006, tTop, t) + 0.004; cb.box(x, y, z, W * 0.5, 0.006, 0.012, WHITE, { rx: 0.42 }); }
      cb.box(x + s * (h + 0.002), st + 0.03, 0.05, 0.004, 0.02, 0.09, mix(sc, WHITE, 0.6), { rx: 0.2 });
    }
  }
  if (type === 'hightops') {
    cb.box(x, 0.15, zb + 0.058, W * 0.9, 0.08, 0.108, sc, { tx: 1.04 });
    if (hero) cb.box(x, 0.186, zb + 0.058, W * 0.94, 0.014, 0.112, hexc('#efe9dc'));
  }
  if (type === 'boots') {
    cb.bone = B['shin' + K];
    cb.box(x, 0.2, zb + 0.058, W * 0.92, 0.19, 0.11, sc, { tx: 1.08, tz: 1.06 });
    if (hero) cb.box(x, 0.285, zb + 0.058, W * 1.02, 0.018, 0.12, mul(sc, 0.75));
  }
  if (type === 'sandals') {
    cb.box(x, st + 0.036, 0.105 * k, W + 0.008, 0.016, 0.03, sc, { rx: 0.25 });
    cb.box(x, hTop - 0.012, 0.03 * k, W + 0.006, 0.016, 0.028, sc, { rx: 0.5 });
    if (hero) cb.box(x, hTop + 0.01, zb + 0.05, W * 0.9, 0.014, 0.104, sc);
  }
  if (type === 'loafers' && hero) { cb.box(x, hTop - 0.03, 0.055 * k, W * 0.86, 0.014, 0.03, mix(sc, WHITE, 0.25), { rx: 0.45 }); cb.box(x, hTop - 0.028, 0.058 * k, 0.02, 0.012, 0.012, GOLD, { rx: 0.45 }); }
  if (bare && hero) for (let i = 0; i < 3; i++) cb.box(x + s * (i - 1) * 0.026 * k * -1, st + 0.016, zf + 0.004, i === 0 ? 0.03 : 0.022, 0.022, 0.03, mul(skin, 0.96));
}

// ───────────────────────────────────────────────────────────── head, hair, hats
const CLS = [0, 1, 2, 3, 3, 2, 1, 0];                              // ring vertex → front / temple / behind-ear / back
const HAIRLINE = [0.236, 0.186, 0.118, 0.06];
/** A shell that hugs the head: hair caps, hats, beards. lo/hi are heights per class or a single number.
 *  Its rings sit on the head's own ring heights, so even a paper-thin shell never lets the scalp poke through. */
function headShell(cb, o) {
  const n = HEAD_N, off = PI / n, rings = [], base = [], los = [], his = [];
  const per = (v, j) => (Array.isArray(v) ? v[CLS[j]] : v), open = o.hi == null;
  for (let j = 0; j < n; j++) { los.push(per(o.lo, j)); his.push(open ? HEAD_TOP : Math.max(los[j], per(o.hi, j))); }
  const loMin = Math.min(...los), hiMax = Math.max(...his);
  const levels = [null, ...HEAD_RINGS.map((r) => r[0]).filter((y) => y > loMin + 0.004 && y < hiMax - 0.004), null], last = levels.length - 1;
  for (let k = 0; k <= last; k++) {
    const pts = [];
    for (let j = 0; j < n; j++) {
      const ang = off + (j / n) * TAU, lo = los[j], hi = his[j];
      const y = k === 0 ? lo : k === last ? hi : clamp(levels[k], lo, hi), f = hi > lo ? (y - lo) / (hi - lo) : 0;
      const pr = headProfile(y), th = typeof o.th === 'function' ? o.th(f, j) : o.th;
      const dx = pr.rx * spow(Math.sin(ang), HEAD_E), dz = pr.rz * spow(Math.cos(ang), HEAD_E), len = Math.hypot(dx, dz) || 1e-6, scl = (len + th) / len;
      pts.push([dx * scl, y + (o.lift ? o.lift(f, j) : 0) + (open && k === last ? th : 0), pr.zc + dz * scl]);
      if (k === 0) base.push([dx, y, pr.zc + dz]);
    }
    rings.push(pts);
  }
  const col = typeof o.col === 'function' ? o.col : () => o.col;
  const fac = o.facets ? new Set(o.facets) : null;
  cb.loft(rings, (k, j) => (fac && !fac.has(j) ? null : col(k, j)), { capB: open && o.cap !== false, capColB: col(last - 1, 0) });
  if (o.rim) for (let j = 0; j < n; j++) { if (fac && !fac.has(j)) continue; const j1 = (j + 1) % n; cb.quad(base[j], base[j1], rings[0][j1], rings[0][j], o.rimCol || mul(col(0, j), 0.72)); }
  return rings;
}
/** Tapered hanging strand (loc, braid, tail). Top follows the head, the tip follows the `tail` bone. */
function strand(cb, p0, p1, r0, r1, col, w0 = 0, w1 = 0.8, n = 4, mid = null) {
  const pts = mid ? [p0, mid, p1] : [p0, p1], rings = [];
  pts.forEach((p, i) => {
    const t = i / (pts.length - 1), r = lerp(r0, r1, t), w = lerp(w0, w1, t);
    rings.push(ring({ c: p, rx: r, rz: r, off: PI / n, b: B.head, b1: B.tail, w1: w }, n));
  });
  cb.loft(rings, col, { capA: true, capB: true });
}
const scalp = (az, el, k = 1) => {                                // point on the scalp: azimuth from +Z toward +X, elevation above the ear line
  const y = 0.16 + 0.158 * Math.sin(el), pr = headProfile(y);
  return [pr.rx * Math.sin(az) * k, y + (k - 1) * 0.12 * Math.sin(el), pr.zc + pr.rz * Math.cos(az) * k];
};

function buildHair(cb, a, lod, hatLine) {
  const style = a.hairStyle, hero = !lod, under = hatLine != null;
  const skin = hexc(a.skin), hc = hexc(a.hairColor), hc2 = mul(hc, 0.8), hl = mix(hc, WHITE, 0.16);
  const vary = (k, j) => mul(hc, 0.86 + 0.26 * hash(j, k));
  if (style === 'bald') return;
  if (style === 'headwrap') {
    const fab = hexc(a.hatColor), fab2 = mul(fab, 0.82), acc = mix(fab, WHITE, 0.35);
    headShell(cb, { lo: [0.226, 0.196, 0.14, 0.085], th: 0.02, K: 2, col: (k) => (k ? fab : fab2), cap: false });
    const tw = (y, rx, rz, zc, t) => ring({ c: [0, y, zc], rx, rz, e: 0.8, off: PI / 8 + t, tiltX: 0.25 }, 8);
    cb.loft([tw(0.286, 0.132, 0.136, -0.012, 0), tw(0.34, 0.142, 0.146, -0.024, 0.3), tw(0.4, 0.126, 0.13, -0.036, 0.6), tw(0.44, 0.07, 0.075, -0.04, 0.9)], (k, j) => ((j + k) % 3 === 0 ? acc : k % 2 ? fab2 : fab), { capB: true });
    cb.geo(PRIM.ico0, fab2, M(0.035, 0.262, faceZ(0.25) + 0.03, 0.4, 0.3, 0, 0.042, 0.036, 0.034));
    cb.box(0.085, 0.262, faceZ(0.25) + 0.012, 0.06, 0.04, 0.02, acc, { tx: 0.4, rz: 0.5 });
    strand(cb, [0, 0.1, -0.128], [0, 0.05, -0.132], 0.05, 0.03, hc, 0, 0, 4);                       // a little hair at the nape
    return;
  }
  // what stays visible under a hat: the sides and back below the hat line
  const cap = (th, col = hc, lo = HAIRLINE) => {
    if (under) headShell(cb, { lo, hi: [lo[0], hatLine + 0.012, hatLine + 0.012, hatLine + 0.012], th: Math.min(typeof th === 'number' ? th : 0.012, 0.014), K: 1, col });
    else headShell(cb, { lo, th, K: lod ? 2 : 3, col, ease: true });
  };
  switch (style) {
    case 'fade':
      if (!under) headShell(cb, { lo: [0.238, 0.21, 0.21, 0.21], th: 0.017, K: 3, col: hc, ease: true });
      headShell(cb, { lo: [0.238, 0.176, 0.12, 0.074], hi: [0.238, 0.214, 0.214, 0.214], th: 0.006, K: 2, col: mix(skin, hc, 0.55) });
      break;
    case 'crop':
      cap((f) => 0.016 + 0.022 * f, vary);
      if (!under) { cb.box(0.01, 0.27, faceZ(0.26) - 0.02, 0.18, 0.05, 0.07, mul(hc, 1.12), { tx: 0.8, rx: 0.45, ry: 0.12 }); }
      break;
    case 'afro': {
      if (under) { headShell(cb, { lo: [0.21, 0.15, 0.085, 0.045], hi: [0.21, hatLine + 0.02, hatLine + 0.02, hatLine + 0.02], th: (f) => 0.05 + 0.03 * Math.sin(f * PI), K: 2, col: vary, rim: true }); break; }
      const th = (f) => 0.045 + 0.065 * smooth(0, 0.35, f) - 0.08 * smooth(0.8, 1, f);
      headShell(cb, { lo: [0.232, 0.15, 0.085, 0.045], th, lift: (f) => 0.09 * f * f, col: vary, rim: true });
      break; }
    case 'puffs':
      cap(0.008);
      for (const s of [1, -1]) {
        const p = under ? [s * 0.13, 0.135, -0.07] : [s * 0.112, 0.292, -0.035];
        cb.geo(lod ? PRIM.ico0 : PRIM.ico1, s > 0 ? hc : mul(hc, 0.92), M(p[0], p[1], p[2], 0.3, s * 0.4, 0, 0.082, 0.078, 0.082));
        if (!under) cb.box(s * 0.086, 0.262, -0.026, 0.05, 0.016, 0.05, hexc(a.hatColor), { rz: -s * 0.7 });
      }
      break;
    case 'locs': case 'braids': {
      const br = style === 'braids';
      cap(br ? 0.009 : 0.014, br ? mix(skin, hc, 0.85) : hc);
      const N = lod ? 7 : br ? 13 : 11;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1), az = lerp(1.0, TAU - 1.0, t), y0 = under ? Math.min(hatLine + 0.01, 0.18) : 0.2 + 0.05 * Math.sin(t * PI);
        const pr = headProfile(y0), ex = pr.rx * Math.sin(az), ez = pr.zc + pr.rz * Math.cos(az);
        const len = br ? 0.3 + 0.07 * hash(i, 3) : 0.2 + 0.09 * hash(i, 5), out = 1.08 + 0.1 * hash(i, 7);
        const tip = [ex * out, y0 - len, ez * out - 0.012];
        const midp = [ex * 1.12, y0 - len * 0.45, ez * 1.12];
        strand(cb, [ex * 0.96, y0 + 0.01, ez * 0.96], tip, br ? 0.014 : 0.021, br ? 0.011 : 0.015, i % 2 ? hc : hc2, 0, 0.85, lod ? 3 : 4, midp);
        if (br && hero) { cb.bone = B.tail; cb.box(tip[0], tip[1] + 0.015, tip[2], 0.03, 0.03, 0.03, i % 3 ? GOLD : hexc(a.hatColor)); cb.bone = B.head; }
      }
      if (!under && !br) for (const [x, z] of [[-0.06, 0.07], [0.04, 0.09], [0.09, 0.02], [-0.02, -0.04], [-0.09, 0.0]]) strand(cb, [x, 0.3, z], [x * 1.75, 0.2, z * 1.6 + 0.02], 0.022, 0.016, hash(x, z) > 0.5 ? hc : hc2, 0, 0.2, 4, [x * 1.4, 0.3, z * 1.4]);
      break; }
    case 'cornrows': {
      cap(0.004, mix(skin, hc, 0.7));
      if (under) break;
      const lanes = lod ? 5 : 7;
      for (let i = 0; i < lanes; i++) {
        const xi = lerp(-0.092, 0.092, i / (lanes - 1)), kx = Math.sqrt(Math.max(0.05, 1 - (xi / 0.132) ** 2)), rings = [];
        for (let q = 0; q <= 6; q++) {
          const ps = lerp(0.42, 3.5, q / 6), y = 0.17 + 0.152 * kx * Math.sin(ps), z = -0.004 + 0.136 * kx * Math.cos(ps);
          const ny = Math.sin(ps), nz = Math.cos(ps), w = 0.009;
          rings.push([[xi - w, y, z], [xi + w, y, z], [xi, y + ny * 0.014, z + nz * 0.014]]);
        }
        cb.loft(rings, i % 2 ? hc : mul(hc, 1.2), { capA: true, capB: true });
      }
      break; }
    case 'bun':
      cap(0.012);
      { const p = under ? [0, 0.1, -0.15] : [0, 0.33, -0.075]; cb.geo(lod ? PRIM.ico0 : PRIM.ico1, hc2, M(p[0], p[1], p[2], 0.5, 0.3, 0, 0.074, 0.068, 0.074)); if (!under) cb.box(0, 0.292, -0.06, 0.07, 0.016, 0.07, hexc(a.hatColor), { rx: -0.5 }); }
      break;
    case 'ponytail': {
      cap(0.012);
      const y0 = under ? 0.15 : 0.262, q = (p, r, w) => ring({ c: p, rx: r, rz: r, off: PI / 4, b: B.head, b1: B.tail, w1: w }, 4);
      cb.loft([q([0, y0, -0.118], 0.04, 0), q([0, y0 - 0.05, -0.2], 0.052, 0.25), q([0, y0 - 0.18, -0.218], 0.042, 0.7), q([0, y0 - 0.3, -0.19], 0.014, 1)], (k) => (k % 2 ? hc2 : hc), { capA: true, capB: true });
      cb.box(0, y0 - 0.012, -0.142, 0.07, 0.07, 0.022, hexc(a.hatColor), { rx: 0.5 });
      break; }
    case 'curls': {
      cap(0.008);
      const N = lod ? 9 : 18;
      for (let i = 0; i < N; i++) {
        const az = hash(i, 1) * TAU, el = under ? -0.25 + 0.3 * hash(i, 2) : 0.15 + 1.25 * hash(i, 2);
        const p = scalp(az, el, 1.03);
        if (p[2] > 0.05 && p[1] < 0.25) continue;                                      // keep the face clear
        if (under && Math.abs(Math.sin(az)) < 0.3 && Math.cos(az) > 0) continue;
        const r = 0.046 + 0.02 * hash(i, 4);
        cb.geo(PRIM.ico0, mul(hc, 0.82 + 0.3 * hash(i, 9)), M(p[0], p[1], p[2], hash(i, 5) * 3, hash(i, 6) * 3, 0, r));
      }
      break; }
    case 'long': case 'bob': {
      const bob = style === 'bob';
      cap(bob ? 0.02 : 0.016, vary, bob ? [0.226, 0.16, 0.11, 0.06] : HAIRLINE);
      // open curtain around the sides and back
      const n = 9, a0 = bob ? 0.95 : 1.15, lv = bob ? [[0.21, 0.02, 0], [0.11, 0.036, 0.1], [0.025, 0.026, 0.25]] : [[0.21, 0.018, 0], [0.07, 0.03, 0.2], [-0.07, 0.045, 0.55], [-0.2, 0.02, 0.9]];
      const rings = lv.map(([y, th, w], li) => {
        const pts = [];
        for (let k = 0; k < n; k++) {
          const az = lerp(a0, TAU - a0, k / (n - 1)), pr = headProfile(Math.max(y, 0.07)), sh = !bob && li >= 2 ? 0.86 : 1;
          pts.push([(pr.rx + th) * Math.sin(az) * sh, y, pr.zc + (pr.rz + th) * Math.cos(az) - (li >= 2 && !bob ? 0.02 * (li - 1) : 0), B.head, B.tail, w]);
        }
        return pts;
      });
      cb.loft(rings, (k, j) => (j === n - 1 ? null : vary(k, j)));
      if (!under) {
        if (bob) cb.box(0, 0.236, faceZ(0.236) + 0.002, 0.19, 0.05, 0.03, mul(hc, 1.08), { rx: 0.1, bx: 0.9, bz: 0.6 });      // fringe
        else for (const s of [1, -1]) cb.box(s * 0.052, 0.3, 0.0, 0.1, 0.03, 0.22, s > 0 ? hc : mul(hc, 0.88), { rz: -s * 0.3, tx: 0.8, tz: 0.8 });   // centre parting
      }
      break; }
    case 'quiff':
      cap(0.008);
      if (!under) {
        cb.hexa([[-0.085, 0.262, -0.085], [0.085, 0.262, -0.085], [0.09, 0.238, 0.118], [-0.09, 0.238, 0.118], [-0.06, 0.318, -0.1], [0.06, 0.318, -0.1], [0.07, 0.372, 0.135], [-0.07, 0.372, 0.135]], hc);
        cb.hexa([[-0.055, 0.31, -0.07], [0.055, 0.31, -0.07], [0.066, 0.36, 0.12], [-0.066, 0.36, 0.12], [-0.035, 0.335, -0.09], [0.035, 0.335, -0.09], [0.05, 0.405, 0.105], [-0.05, 0.405, 0.105]], mul(hc, 1.15));
      }
      break;
    case 'mohawk':
      headShell(cb, { lo: HAIRLINE, hi: under ? hatLine + 0.01 : 0.29, th: 0.003, K: 1, col: mix(skin, hc, 0.4) });
      if (!under) for (let i = 0; i < 6; i++) {
        const ps = lerp(0.8, 3.3, i / 5), y = 0.172 + 0.15 * Math.sin(ps), z = -0.006 + 0.132 * Math.cos(ps), h = 0.125 - Math.abs(i - 2) * 0.014 - (i === 0 ? 0.03 : 0);
        cb.box(0, y + Math.sin(ps) * h * 0.42, z + Math.cos(ps) * h * 0.42, 0.05, h, 0.085, i % 2 ? hc : mul(hc, 1.14), { rx: PI / 2 - ps, tz: 0.35, tx: 0.45 });
      }
      break;
  }
}

function buildHat(cb, a, lod) {
  const hero = !lod, c = hexc(a.hatColor), dk = mul(c, 0.78), type = a.hat;
  const brim = (y0, y1, out, o = {}) => {
    const n = HEAD_N, off = PI / n, pr = headProfile(y0);
    const r0 = ring({ c: [0, y0, pr.zc], rx: pr.rx + 0.012, rz: pr.rz + 0.012, e: HEAD_E, off }, n);
    const r1 = ring({ c: [0, y1, pr.zc + (o.fwd || 0)], rx: pr.rx + out, rz: pr.rz + out, e: o.e ?? 0.86, off, tiltX: o.tilt || 0 }, n);
    cb.loft([r0, r1], o.col || c);
    if (o.under !== false) cb.loft([r0.map((p) => [p[0], p[1] - 0.006, p[2]]), r1.map((p) => [p[0], p[1] - 0.006, p[2]])], mul(o.col || c, 0.7));
  };
  switch (type) {
    case 'cap': {
      headShell(cb, { lo: [0.222, 0.206, 0.2, 0.19], th: 0.014, K: lod ? 2 : 3, ease: true, lift: (f, j) => (CLS[j] === 0 ? 0.016 : 0.004) * Math.sin(f * PI), col: (k, j) => (j === 7 ? mix(c, WHITE, 0.08) : c) });
      const z0 = faceZ(0.222) + 0.006, y = 0.226;
      cb.hexa([[-0.092, y - 0.012, z0 - 0.03], [0.092, y - 0.012, z0 - 0.03], [0.07, y - 0.034, z0 + 0.12], [-0.07, y - 0.034, z0 + 0.12], [-0.092, y, z0 - 0.03], [0.092, y, z0 - 0.03], [0.07, y - 0.022, z0 + 0.12], [-0.07, y - 0.022, z0 + 0.12]], dk);
      cb.box(0, HEAD_TOP + 0.02, -0.01, 0.026, 0.012, 0.026, dk);
      break; }
    case 'beanie':
      headShell(cb, { lo: [0.2, 0.176, 0.15, 0.118], th: (f) => 0.02 + 0.008 * f, lift: (f) => 0.034 * f * f, K: lod ? 2 : 3, col: (k, j) => (j % 2 ? c : mul(c, 0.93)), ease: true });
      headShell(cb, { lo: [0.196, 0.172, 0.146, 0.114], hi: [0.25, 0.226, 0.2, 0.168], th: 0.032, K: 1, col: dk, rim: true });
      cb.geo(PRIM.ico0, WHITE, M(0, HEAD_TOP + 0.075, -0.012, 0.3, 0.4, 0, 0.04));
      break;
    case 'bucket':
      headShell(cb, { lo: [0.218, 0.212, 0.208, 0.2], th: 0.018, K: 3, col: c, ease: true });
      brim(0.215, 0.166, 0.085, { e: 0.9 });
      if (hero) headShell(cb, { lo: [0.222, 0.216, 0.212, 0.204], hi: [0.236, 0.23, 0.226, 0.218], th: 0.017, K: 1, col: dk });
      break;
    case 'sunhat': {
      const straw = c, band = lum(c) > 0.45 ? hexc('#C9573A') : WHITE;
      headShell(cb, { lo: [0.22, 0.214, 0.21, 0.204], th: 0.013, K: 2, col: straw, ease: true });
      brim(0.218, 0.196, 0.19, { e: 1, tilt: 0.0 });
      headShell(cb, { lo: [0.222, 0.216, 0.212, 0.206], hi: [0.25, 0.244, 0.24, 0.234], th: 0.017, K: 1, col: band });
      break; }
    case 'fedora':
      headShell(cb, { lo: [0.222, 0.216, 0.212, 0.206], th: 0.013, K: 2, col: c, lift: (f, j) => 0.04 * f - (f === 1 && CLS[j] === 0 ? 0.02 : 0) });
      cb.box(0, HEAD_TOP + 0.045, -0.006, 0.05, 0.016, 0.14, dk);                                         // crease
      brim(0.22, 0.206, 0.09, { e: 0.95, tilt: -0.12 });
      headShell(cb, { lo: [0.224, 0.218, 0.214, 0.208], hi: [0.252, 0.246, 0.242, 0.236], th: 0.016, K: 1, col: hexc('#22201f') });
      break;
    case 'helmet': {
      const stripe = lum(c) > 0.45 ? hexc('#2757C9') : WHITE;
      headShell(cb, { lo: [0.21, 0.13, 0.1, 0.08], th: 0.034, K: lod ? 2 : 3, lift: (f) => 0.022 * f, col: (k, j) => (j === 7 || j === 3 ? stripe : c), rim: true, rimCol: hexc('#22201f'), ease: true });
      cb.box(0, 0.214, faceZ(0.21) + 0.05, 0.19, 0.012, 0.07, hexc('#22201f'), { rx: 0.12, tx: 1, bx: 0.9 });
      if (hero) for (const s of [1, -1]) cb.box(s * (sideX(0.08) * 0.82), 0.075, 0.03, 0.008, 0.11, 0.022, hexc('#22201f'), { rz: s * 0.2 });
      break; }
    case 'bandana': {
      headShell(cb, { lo: [0.214, 0.2, 0.186, 0.16], th: 0.015, K: 3, col: c, ease: true });
      headShell(cb, { lo: [0.21, 0.196, 0.182, 0.156], hi: [0.238, 0.224, 0.21, 0.184], th: 0.02, K: 1, col: dk });
      cb.geo(PRIM.ico0, dk, M(0, 0.172, -0.146, 0, 0, 0, 0.03));
      for (const s of [1, -1]) strand(cb, [s * 0.012, 0.165, -0.15], [s * 0.06, 0.06, -0.17], 0.02, 0.008, c, 0.2, 0.9, 3);
      if (hero) for (let i = 0; i < 7; i++) { const p = scalp(hash(i, 11) * TAU, 0.75 + hash(i, 12) * 0.6, 1.14); cb.box(p[0], p[1], p[2], 0.014, 0.014, 0.014, WHITE); }
      break; }
  }
}
const HATLINE = { cap: 0.2, beanie: 0.15, bucket: 0.2, sunhat: 0.208, fedora: 0.208, helmet: 0.085, bandana: 0.19 };

function buildHead(cb, m, a, lod) {
  const hero = !lod, skin = hexc(a.skin), hc = hexc(a.hairColor), n = HEAD_N, off = PI / n;
  cb.bone = B.head; cb.xf = { s: m.hs, y: m.neckY };
  const rings = HEAD_RINGS.map(([y, rx, rz, zc]) => ring({ c: [0, y, zc], rx, rz, e: HEAD_E, off }, n));
  const L = HEAD_RINGS[HEAD_RINGS.length - 1];
  rings.push(ring({ c: [0, HEAD_TOP, L[3]], rx: L[1] * 0.45, rz: L[2] * 0.45, e: HEAD_E, off }, n));
  cb.loft(rings, skin, { capA: true, capB: true });
  // ears + nose
  for (const s of [1, -1]) cb.box(s * (sideX(0.15) + 0.007), 0.152, -0.01, 0.022, 0.06, 0.042, mul(skin, 0.95), { tz: 0.7, bz: 0.6, rz: -s * 0.12 });
  { const y0 = 0.108, y1 = 0.164, z0 = faceZ(y0) - 0.004, z1 = faceZ(y1) - 0.004, nc = mix(skin, hexc('#C9573A'), 0.14);
    cb.hexa([[-0.019, y0, z0], [0.019, y0, z0], [0.015, y0 + 0.004, z0 + 0.032], [-0.015, y0 + 0.004, z0 + 0.032], [-0.009, y1, z1], [0.009, y1, z1], [0.007, y1, z1 + 0.008], [-0.007, y1, z1 + 0.008]], nc); }
  // face: eyes, brows, mouth each ride their own little bone (blink, expression, talk)
  const natural = lum(hc) < 0.2 && hc[0] >= hc[2];
  const browC = a.hairStyle === 'bald' || a.hairStyle === 'headwrap' || !natural ? mix(hc, hexc('#2E1D14'), natural ? 1 : 0.65) : mul(hc, 0.8);
  cb.bone = B.eyes;
  const ez = faceZ(EYE_Y) + 0.003, eyeC = hexc('#1d1412');
  for (const s of [1, -1]) {
    const cx = s * 0.047;
    if (hero) {
      cb.poly([[cx, EYE_Y - 0.022, ez], [cx + 0.015, EYE_Y - 0.012, ez], [cx + 0.015, EYE_Y + 0.012, ez], [cx, EYE_Y + 0.022, ez], [cx - 0.015, EYE_Y + 0.012, ez], [cx - 0.015, EYE_Y - 0.012, ez]], eyeC);
      cb.quad([cx + 0.002, EYE_Y + 0.004, ez + 0.001], [cx + 0.01, EYE_Y + 0.004, ez + 0.001], [cx + 0.01, EYE_Y + 0.013, ez + 0.001], [cx + 0.002, EYE_Y + 0.013, ez + 0.001], hexc('#ffffff'));
    } else cb.quad([cx - 0.015, EYE_Y - 0.02, ez], [cx + 0.015, EYE_Y - 0.02, ez], [cx + 0.015, EYE_Y + 0.02, ez], [cx - 0.015, EYE_Y + 0.02, ez], eyeC);
  }
  cb.bone = B.brows;
  for (const s of [1, -1]) cb.box(s * 0.048, BROW_Y, faceZ(BROW_Y) + 0.003, 0.052, 0.013, 0.008, browC, { rz: s * 0.1 });
  if (hero) {
    cb.bone = B.mouth;
    const mz = faceZ(MOUTH_Y) + 0.002, mc = mix(skin, hexc('#4a1612'), 0.62);
    cb.box(0, MOUTH_Y - 0.003, mz, 0.032, 0.009, 0.004, mc);
    for (const s of [1, -1]) cb.box(s * 0.026, MOUTH_Y + 0.002, mz, 0.024, 0.009, 0.004, mc, { rz: s * 0.45 });
  }
  cb.bone = B.head;
  // facial hair
  const fh = a.facialHair, fc = mul(hc, 0.9);
  const tache = () => { for (const s of [1, -1]) cb.box(s * 0.024, 0.099, faceZ(0.1) + 0.007, 0.05, 0.02, 0.016, fc, { rz: -s * 0.3, tx: 0.8 }); };
  if (fh === 'stubble') {
    headShell(cb, { lo: [0.014, 0.03, 0.06, 0.06], hi: [0.098, 0.13, 0.13, 0.06], th: 0.0025, K: 2, col: mix(skin, hc, 0.38), facets: [7, 0, 1, 5, 6] });
  } else if (fh === 'moustache') tache();
  else if (fh === 'goatee') { tache(); cb.box(0, 0.036, faceZ(0.04) + 0.004, 0.066, 0.06, 0.024, fc, { bx: 0.6, tz: 0.8 }); }
  else if (fh === 'beard') {
    tache();
    headShell(cb, { lo: [-0.02, 0.012, 0.07, 0.07], hi: [0.066, 0.168, 0.17, 0.07], th: (f) => 0.02 - 0.012 * f, K: 2, col: (k, j) => mul(fc, 0.9 + 0.2 * hash(j, k)), facets: [7, 0, 1, 5, 6], rim: true });
    cb.box(0, 0.0, faceZ(0.02) - 0.02, 0.1, 0.04, 0.05, fc, { bx: 0.7, bz: 0.7 });
  } else if (fh === 'chinstrap') headShell(cb, { lo: [0.01, 0.02, 0.085, 0.085], hi: [0.048, 0.15, 0.16, 0.085], th: 0.007, K: 1, col: fc, facets: [7, 0, 1, 5, 6] });

  const hatLine = a.hat !== 'none' && a.hairStyle !== 'headwrap' ? HATLINE[a.hat] : null;
  buildHair(cb, a, lod, hatLine);
  if (hatLine != null) buildHat(cb, a, lod);

  // glasses
  const g = a.glasses, gz = faceZ(EYE_Y) + 0.016, gy = EYE_Y + 0.002, frame = g === 'shades' ? GOLD : hexc('#1b1b1f');
  if (g !== 'none') {
    const ex = sideX(EYE_Y) + 0.004;
    for (const s of [1, -1]) cb.box(s * ex, gy + 0.006, gz / 2 - 0.012, 0.006, 0.008, gz + 0.03, frame);
    if (g !== 'wrap') cb.box(0, gy + 0.006, gz, 0.036, 0.007, 0.006, frame);
  }
  if (g === 'round') {
    for (const s of [1, -1]) for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * TAU, a1 = ((i + 1) / 8) * TAU, p = (r, an) => [s * 0.048 + r * Math.cos(an), gy + r * Math.sin(an), gz];
      cb.quad(p(0.024, a0), p(0.032, a0), p(0.032, a1), p(0.024, a1), frame);
    }
  } else if (g === 'square') {
    for (const s of [1, -1]) { const cx = s * 0.05;
      cb.box(cx, gy + 0.021, gz, 0.066, 0.008, 0.006, frame); cb.box(cx, gy - 0.021, gz, 0.066, 0.007, 0.006, frame);
      cb.box(cx - 0.03, gy, gz, 0.007, 0.042, 0.006, frame); cb.box(cx + 0.03, gy, gz, 0.007, 0.042, 0.006, frame); }
  } else if (g === 'shades') {
    const lens = hexc('#141a22');
    for (const s of [1, -1]) { const cx = s * 0.05;
      cb.poly([[cx - 0.032, gy + 0.02, gz], [cx + 0.032, gy + 0.02, gz], [cx + 0.028, gy - 0.014, gz], [cx + 0.012, gy - 0.026, gz], [cx - 0.012, gy - 0.026, gz], [cx - 0.028, gy - 0.014, gz]], lens);
      if (hero) cb.quad([cx - 0.018, gy + 0.004, gz + 0.001], [cx - 0.008, gy + 0.004, gz + 0.001], [cx + 0.004, gy + 0.016, gz + 0.001], [cx - 0.006, gy + 0.016, gz + 0.001], hexc('#3d5266'));
      cb.box(cx, gy + 0.022, gz, 0.068, 0.006, 0.006, frame); }
  } else if (g === 'wrap') {
    const vis = mix(hexc('#19A7A8'), hexc('#10141a'), 0.5);
    cb.box(0, gy, gz, 0.118, 0.04, 0.008, vis, { bx: 0.9 });
    for (const s of [1, -1]) cb.box(s * 0.086, gy, gz - 0.024, 0.064, 0.036, 0.008, vis, { ry: s * 0.85, bx: 0.85 });
    if (hero) cb.box(0, gy + 0.012, gz + 0.004, 0.09, 0.006, 0.004, mix(vis, WHITE, 0.4));
  }
  if (a.extra === 'earrings') for (const s of [1, -1]) {
    const p = [s * (sideX(0.12) + 0.012), 0.108, -0.01];
    if (hero) cb.geo(EARRING, GOLD, M(p[0], p[1], p[2], 0, PI / 2, 0, 1)); else cb.box(p[0], p[1], p[2], 0.012, 0.03, 0.03, GOLD);
  }
  cb.xf = null;
}
const EARRING = new THREE.TorusGeometry(0.02, 0.005, 4, 8);

function buildExtras(cb, m, a, lod, t) {
  const acc = hexc(a.hatColor), dk = mul(acc, 0.68), hero = !lod, k = t.bulk;
  cb.bone = B.chest;
  switch (a.extra) {
    case 'backpack': {
      const zb = -(m.chestD + k + 0.07), yc = lerp(t.yRib, t.ySh, 0.42);
      cb.box(0, yc, zb, 0.25, 0.32, 0.13, acc, { tx: 0.84, tz: 0.8 });
      cb.box(0, yc - 0.06, zb - 0.07, 0.17, 0.13, 0.03, dk);
      if (hero) cb.box(0, yc + 0.13, zb - 0.02, 0.2, 0.04, 0.12, dk, { tx: 0.8 });
      for (const s of [1, -1]) {
        cb.box(s * 0.105, t.ySh + 0.016, -0.01, 0.038, 0.014, 0.19 + k, dk);
        cb.box(s * 0.105, lerp(t.yRib, t.ySh, 0.5), m.chestD + k + 0.006, 0.038, t.ySh - t.yRib, 0.012, dk, { rx: -0.1 });
      }
      break; }
    case 'crossbody': {
      const y0 = t.yBelt - 0.03, y1 = t.ySh + 0.012, zf = m.chestD + k + 0.01, len = Math.hypot(y1 - y0, 0.3), ang = Math.atan2(0.3, y1 - y0);
      cb.box(-0.01, (y0 + y1) / 2, zf, 0.03, len, 0.01, dk, { rz: -ang });
      cb.box(-0.01, (y0 + y1) / 2, -zf + 0.012, 0.03, len, 0.01, dk, { rz: -ang });
      cb.box(0.135, y1 + 0.004, 0, 0.03, 0.012, 0.16, dk);
      cb.bone = B.hips;
      cb.box(-(m.hipW + k + 0.045), t.yHip + 0.04, 0.02, 0.075, 0.15, 0.2, acc, { tx: 0.86 });
      cb.box(-(m.hipW + k + 0.085), t.yHip + 0.075, 0.02, 0.012, 0.08, 0.2, dk);
      if (hero) cb.box(-(m.hipW + k + 0.094), t.yHip + 0.04, 0.02, 0.008, 0.026, 0.03, GOLD);
      break; }
    case 'scarf': {
      const n = lod ? 6 : 8, off = PI / n, y = t.yNeck;
      cb.loft([
        ring({ c: [0, y - 0.03, -0.006], rx: 0.098, rz: 0.094, off, e: 0.85, b: B.chest }, n),
        ring({ c: [0, y + 0.012, -0.004], rx: 0.106, rz: 0.1, off, e: 0.85, b: B.chest }, n),
        ring({ c: [0, y + 0.05, 0.0], rx: 0.08, rz: 0.08, off, e: 0.85, b: B.chest }, n)], (b, j) => (j % 2 ? acc : mix(acc, WHITE, 0.55)), { capA: true });
      for (let i = 0; i < 4; i++) cb.box(0.055, y - 0.05 - i * 0.055, m.chestD + k + 0.022 - i * 0.004, 0.075, 0.056, 0.026, i % 2 ? mix(acc, WHITE, 0.55) : acc, { rz: 0.06 });
      break; }
    case 'chain': {
      const z0 = 0.045, z1 = t.zChest + 0.012, y0 = t.yNeck + 0.004, y1 = lerp(t.yChest, t.ySh, 0.25);
      for (const s of [1, -1]) cb.quad([s * 0.076, y0, z0], [s * 0.056, y0, z0 + 0.004], [s * 0.002, y1 - 0.02, z1], [s * 0.002, y1 + 0.008, z1], GOLD);
      cb.box(0, y1 - 0.04, z1 + 0.006, 0.04, 0.04, 0.012, GOLD, { rz: PI / 4 });
      break; }
    case 'headphones': {
      const y = t.yNeck + 0.012, cush = hexc('#22201f');
      for (const s of [1, -1]) {
        cb.box(s * 0.092, y, 0.034, 0.06, 0.1, 0.1, acc, { tx: 0.8, tz: 0.8, bx: 0.8, bz: 0.8, rz: s * 0.55 });
        cb.box(s * 0.066, y + 0.02, 0.034, 0.024, 0.08, 0.08, cush, { rz: s * 0.55 });
        cb.box(s * 0.1, y + 0.004, -0.034, 0.02, 0.026, 0.09, acc, { ry: -s * 0.45 });
      }
      cb.box(0, y + 0.004, -0.092, 0.16, 0.026, 0.02, acc);
      break; }
  }
}

function buildGeometry(appearance, m, lod) {
  const cb = new CB(), a = appearance;
  const t = buildTorso(cb, m, a, lod);
  for (const s of [1, -1]) { buildArm(cb, m, a, s, lod); buildLeg(cb, m, a, s, lod); buildFoot(cb, m, a, s, lod); }
  buildHead(cb, m, a, lod);
  buildExtras(cb, m, a, lod, t);
  return cb.build();
}

// ───────────────────────────────────────────────────────────── assembly
let _mat = null;
function material() {
  if (_mat) return _mat;
  _mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.86, metalness: 0, side: THREE.DoubleSide });
  // a touch of self-fill so dark skin and dark clothes keep their form in shade and at night
  _mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.1;'); };
  _mat.customProgramCacheKey = () => 'marlow-character';
  return _mat;
}
function applyRig(u, m) {
  const inv = u.skeleton.boneInverses;
  for (let i = 0; i < BONES.length; i++) {
    const name = BONES[i], p = m.rest[name], par = PARENT[name] ? m.rest[PARENT[name]] : [0, 0, 0], bn = u.bones[i];
    bn.position.set(p[0] - par[0], p[1] - par[1], p[2] - par[2]);
    bn.quaternion.identity(); bn.scale.set(1, 1, 1);
    inv[i].makeTranslation(-p[0], -p[1], -p[2]);
  }
}
function newAnim() {
  return { state: null, st: 0, w: new Float32Array(ST.length), ph: Math.random(), steer: 0, seed: Math.random() * 10, blink: 1 + Math.random() * 3, tail: 0, tailV: 0, lastSpeed: 0, last: null, t: 0 };
}
function make(appearance, lod) {
  const a = normalize(appearance), m = metrics(a.build);
  const group = new THREE.Group();
  group.name = lod ? 'crowd-character' : 'character';
  const bones = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; return b; });
  BONES.forEach((n, i) => { if (PARENT[n]) bones[B[PARENT[n]]].add(bones[i]); });
  group.add(bones[0]);
  const skeleton = new THREE.Skeleton(bones, BONES.map(() => new THREE.Matrix4()));
  const mesh = new THREE.SkinnedMesh(buildGeometry(a, m, lod), material());
  mesh.castShadow = true; mesh.receiveShadow = !lod;
  group.add(mesh);
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0.1), 1.75);
  mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-1.1, -0.9, -1.1), new THREE.Vector3(1.1, 2.4, 1.3));
  const joints = Object.fromEntries(BONES.map((n, i) => [n, bones[i]]));
  const dispose = () => { mesh.geometry.dispose(); skeleton.dispose(); };
  group.userData = { appearance: a, height: m.height, joints, bones, skeleton, mesh, metrics: m, lod: !!lod, anim: newAnim(), dispose };
  applyRig(group.userData, m);
  animateCharacter(group, { state: 'idle' }, 0, 0);
  return group;
}

/** Full-detail character (player, mission givers, anyone seen up close). 1 draw call. */
export function buildCharacter(appearance) { return make(appearance, 0); }
/** Cheap version for pedestrians: same skeleton + animation, a fraction of the triangles, 1 draw call. */
export function buildCrowdCharacter(appearance) { return make(appearance, 1); }

/** Re-dress in place (the creator calls this on every tweak). Keeps the animation state. */
export function updateAppearance(group, appearance) {
  const u = group.userData;
  if (!u || !u.mesh) return group;
  const a = normalize({ ...u.appearance, ...(appearance || {}) }), m = metrics(a.build);
  const geo = buildGeometry(a, m, u.lod ? 1 : 0);
  u.mesh.geometry.dispose();
  u.mesh.geometry = geo;
  u.appearance = a; u.metrics = m; u.height = m.height;
  applyRig(u, m);
  const an = u.anim, last = an.last || { state: 'idle' };
  animateCharacter(group, last, an.t, 0);
  return group;
}

// ───────────────────────────────────────────────────────────── animation
const ST = ['idle', 'walk', 'run', 'jump', 'fall', 'drive', 'sit', 'wave', 'cheer', 'cower', 'talk', 'stumble'];
const SI = Object.fromEntries(ST.map((s, i) => [s, i]));
const SEATED = [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0];   // only 'drive' re-bases the model onto its hip point
// pose vector layout
const HP = 0, HR = 3, SP = 6, CH = 9, HD = 12, AL = 15, FL = 18, HL = 19, AR = 22, FR = 25, HRD = 26, TL = 29, PL = 32, YL = 33, TR = 34, PR = 37, YR = 38,
  BROW = 39, MOUTH = 40, KNEE = 41, IKL = 42, IKR = 43, GL = 44, GR = 47, QL = 50, QR = 53, NP = 56;
const DEFAULT_SEAT = { kind: 'wheel', wheel: [0, 0.31, 0.43], radius: 0.17, tilt: 0.42, feet: [[0.11, -0.24, 0.6], [-0.11, -0.24, 0.6]], recline: 0.14 };
const set3 = (o, i, x, y, z) => { o[i] = x; o[i + 1] = y; o[i + 2] = z; };

function standBase(o, c) {
  const m = c.m;
  set3(o, TL, m.hipJx + 0.014, m.footH, 0.0); o[YL] = 0.16;
  set3(o, TR, -m.hipJx - 0.014, m.footH, 0.0); o[YR] = -0.16;
  set3(o, AL, 0.04, 0, 0.12); set3(o, AR, 0.04, 0, -0.12); o[FL] = -0.32; o[FR] = -0.32;
  o[HL + 2] = -0.08; o[HRD + 2] = 0.08;
}
function poseIdle(o, c) {
  standBase(o, c);
  const t = c.t + c.seed * 7, br = Math.sin(t * 1.55), w = 0.75 * Math.sin(t * 0.52 + c.seed) + 0.25 * Math.sin(t * 1.13 + 1.3);
  o[HP] = 0.026 * w; o[HP + 1] = -0.006 - 0.012 * Math.abs(w) + 0.003 * br;
  o[HR + 1] = 0.035 * Math.sin(t * 0.31 + c.seed); o[HR + 2] = 0.042 * w;
  o[SP] = 0.02 + 0.008 * br; o[SP + 2] = -0.032 * w;
  o[CH] = 0.012 * br; o[CH + 2] = -0.02 * w;
  const look = Math.sin(t * 0.37 + 2 * c.seed) * smooth(0.35, 0.8, 0.5 + 0.5 * Math.sin(t * 0.13 + c.seed * 3));
  o[HD] = -0.02 - 0.012 * br + 0.03 * Math.sin(t * 0.23); o[HD + 1] = 0.3 * look + c.look; o[HD + 2] = 0.028 * w;
  o[AL + 2] += 0.014 * br + 0.022 * w; o[AR + 2] += -0.014 * br + 0.022 * w;
  o[AL] += 0.025 * Math.sin(t * 0.8); o[AR] += 0.025 * Math.sin(t * 0.8 + 1.4);
  o[FL] += -0.03 * br; o[FR] += -0.03 * br;
}

const WALK = { d: 0.6, lift: 0.095, bob: 0.02, drop: 0.026, yaw: 0.1, roll: 0.045, sway: 0.02, arm: 0.48, armBias: -0.04, elbow: 0.28, elbowSw: 0.24, armOut: 0.075, armTw: 0, z0: 0.02, toeOff: 0.8, heel: 0.38, twist: 0.12, bobPh: 0.045, stance: 0.72, kick: 0 };
const RUN = { d: 0.36, lift: 0.25, bob: 0.045, drop: 0.058, yaw: 0.17, roll: 0.05, sway: 0.008, arm: 0.82, armBias: -0.06, elbow: 1.3, elbowSw: 0.24, armOut: 0.17, armTw: 0.16, z0: -0.07, toeOff: 1.05, heel: 0.12, twist: 0.2, bobPh: 0.17, stance: 0.55, kick: 0.5 };
function footPath(q, G, S, m, o, iT, iP) {
  let z, y, pitch;
  if (q < G.d) {
    const s = q / G.d;
    z = G.z0 + S * (0.5 - s);
    pitch = s < 0.2 ? -G.heel * (1 - s / 0.2) : s > 0.6 ? G.toeOff * Math.pow((s - 0.6) / 0.4, 1.6) : 0;
    y = m.footH + (pitch > 0 ? 0.11 * Math.sin(pitch) : 0.05 * Math.sin(-pitch));
  } else {
    const u = (q - G.d) / (1 - G.d), e = u * u * (3 - 2 * u);
    z = G.z0 + S * (-0.5 + e) - G.kick * 0.2 * Math.sin(PI * u) * (1 - u);
    pitch = lerp(G.toeOff, -G.heel, smooth(0.1, 0.9, u)) + G.kick * Math.sin(PI * u) * (1 - u);
    y = m.footH + 0.11 * Math.sin(G.toeOff) * (1 - u) * (1 - u) + 0.05 * Math.sin(G.heel) * u * u * u + G.lift * Math.sin(PI * Math.pow(u, 0.72));
  }
  o[iT + 1] = y; o[iT + 2] = z; o[iP] = pitch;
}
function gait(o, c, G, S, lean) {
  const m = c.m, p = c.ph, c1 = Math.cos(TAU * p), s1 = Math.sin(TAU * p), ca = Math.cos(TAU * (p - 0.035));
  footPath(p, G, S, m, o, TL, PL); footPath((p + 0.5) % 1, G, S, m, o, TR, PR);
  o[TL] = m.hipJx * G.stance; o[TR] = -m.hipJx * G.stance; o[YL] = 0.07; o[YR] = -0.07;
  o[HP] = G.sway * s1; o[HP + 1] = -G.drop - G.bob * Math.cos(2 * TAU * (p - G.bobPh));
  o[HR] = lean * 0.3; o[HR + 1] = -G.yaw * c1; o[HR + 2] = G.roll * s1;
  const tw = (G.yaw + G.twist) * c1;
  o[SP] = lean * 0.45; o[SP + 1] = tw * 0.5; o[SP + 2] = -G.roll * s1 * 0.7;
  o[CH] = lean * 0.3; o[CH + 1] = tw * 0.5; o[CH + 2] = -G.roll * s1 * 0.2;
  o[HD] = -lean * 0.75 + 0.02 * Math.cos(2 * TAU * (p - G.bobPh)); o[HD + 1] = -G.twist * c1 + c.look; o[HD + 2] = -G.roll * s1 * 0.1;
  o[AL] = G.armBias + G.arm * ca; o[AR] = G.armBias - G.arm * ca;
  o[AL + 1] = -G.armTw; o[AR + 1] = G.armTw; o[AL + 2] = G.armOut; o[AR + 2] = -G.armOut;
  o[FL] = -(G.elbow - G.elbowSw * ca); o[FR] = -(G.elbow + G.elbowSw * ca);
  o[HL] = -0.1; o[HRD] = -0.1; o[HL + 2] = -0.1; o[HRD + 2] = 0.1;
  o[KNEE] = 0.04;
}
const strideWalk = (v) => clamp(0.42 + 0.17 * v, 0.45, 0.78), strideRun = (v) => clamp(0.5 + 0.065 * v, 0.62, 0.98);
function poseWalk(o, c) { const v = c.speed > 0.05 ? c.speed : 1.5; gait(o, c, WALK, strideWalk(v), 0.05 + 0.014 * v); }
function poseRun(o, c) { const v = c.speed > 0.05 ? c.speed : 5; gait(o, c, RUN, strideRun(v), Math.min(0.34, 0.2 + 0.014 * v)); }

function poseJump(o, c) {
  const m = c.m, k = smooth(0, 0.2, c.st);
  o[HR] = 0.06; o[SP] = 0.14 - 0.1 * k; o[CH] = 0.04; o[HD] = -0.1;
  set3(o, AL, lerp(-0.5, -2.25, k), 0, 0.3); set3(o, AR, lerp(-0.7, -1.9, k), 0, -0.34); o[FL] = -0.45; o[FR] = -0.75;
  set3(o, TL, m.hipJx, lerp(m.footH + 0.06, 0.4, k), lerp(-0.08, 0.17, k)); o[PL] = lerp(0.95, 0.45, k);
  set3(o, TR, -m.hipJx, lerp(m.footH + 0.03, 0.2, k), lerp(-0.14, -0.22, k)); o[PR] = 0.95;
  o[BROW] = 0.5; o[KNEE] = 0.05;
}
function poseFall(o, c) {
  const m = c.m, f = Math.sin(c.t * 13 + c.seed), g = Math.cos(c.t * 11 + c.seed);
  o[HR] = -0.04; o[SP] = 0.08; o[CH] = 0.04; o[HD] = 0.2;
  set3(o, AL, -0.45 + 0.14 * f, 0, 1.2 + 0.12 * g); set3(o, AR, -0.45 - 0.14 * f, 0, -1.2 + 0.12 * g); o[FL] = -0.5 + 0.1 * g; o[FR] = -0.5 - 0.1 * g;
  set3(o, TL, m.hipJx + 0.06, 0.15 + 0.025 * f, 0.1); o[PL] = 0.45; o[YL] = 0.2;
  set3(o, TR, -m.hipJx - 0.06, 0.09 - 0.025 * f, -0.1); o[PR] = 0.5; o[YR] = -0.2;
  o[BROW] = 1; o[MOUTH] = 0.7; o[KNEE] = 0.2;
}
function poseDrive(o, c) {
  const P = c.pose || DEFAULT_SEAT, s = -c.steer, rec = P.recline ?? 0.14, vib = 0.003 * Math.sin(c.t * 37 + c.seed);
  const br = Math.sin(c.t * 1.5 + c.seed);
  o[HP] = s * 0.012;
  o[HR] = -rec * 0.5; o[SP] = -rec * 0.5 + 0.03 + vib; o[CH] = 0.07 + 0.008 * br; o[HD] = rec * 0.72 - 0.03;
  o[SP + 2] = -s * 0.075; o[CH + 2] = -s * 0.065; o[HD + 2] = s * 0.05; o[HD + 1] = s * 0.3 + c.look;
  const feet = P.feet || DEFAULT_SEAT.feet;
  set3(o, TL, feet[0][0], feet[0][1], feet[0][2]); set3(o, TR, feet[1][0], feet[1][1], feet[1][2]);
  o[PL] = -0.3; o[PR] = -0.2 + 0.05 * Math.sin(c.t * 0.9); o[YL] = 0.12; o[YR] = -0.12; o[KNEE] = 0.3;
  if (P.kind === 'passenger') {
    set3(o, AL, -0.5, 0, 0.14); set3(o, AR, -0.5, 0, -0.14); o[FL] = -0.9; o[FR] = -0.9; o[HL + 2] = -0.5; o[HRD + 2] = 0.5;
    return;
  }
  o[IKL] = 1; o[IKR] = 1; o[HL] = -0.35; o[HRD] = -0.35;
  if (P.kind === 'bars' && P.hands) {
    set3(o, GL, P.hands[0][0], P.hands[0][1] + s * 0.012, P.hands[0][2] - s * 0.1);
    set3(o, GR, P.hands[1][0], P.hands[1][1] - s * 0.012, P.hands[1][2] + s * 0.1);
    set3(o, QL, 0.7, -1, -0.5); set3(o, QR, -0.7, -1, -0.5);
    o[HL] = -0.1; o[HRD] = -0.1;
  } else {
    const C = P.wheel || DEFAULT_SEAT.wheel, R = (P.radius || 0.17) * 1.02, ti = P.tilt ?? 0.42, th = s * 1.25, uy = Math.cos(ti), uz = Math.sin(ti);
    const bl = 0.3 - th, brr = PI - 0.3 - th;
    set3(o, GL, C[0] + R * Math.cos(bl), C[1] + R * Math.sin(bl) * uy, C[2] + R * Math.sin(bl) * uz - 0.02);
    set3(o, GR, C[0] + R * Math.cos(brr), C[1] + R * Math.sin(brr) * uy, C[2] + R * Math.sin(brr) * uz - 0.02);
    set3(o, QL, 0.6, -1, -0.35); set3(o, QR, -0.6, -1, -0.35);
  }
}
function poseSit(o, c) {
  const m = c.m, t = c.t + c.seed * 5, br = Math.sin(t * 1.5);
  o[HP + 1] = -m.thigh + 0.005 * br; o[HP + 2] = -0.02;
  o[HR] = -0.06; o[SP] = 0.07 + 0.008 * br; o[CH] = 0.06 + 0.01 * br; o[HD] = -0.05; o[HD + 1] = 0.25 * Math.sin(t * 0.33) + c.look;
  set3(o, TL, m.hipJx + 0.03, m.footH, m.thigh * 0.93); set3(o, TR, -m.hipJx - 0.03, m.footH, m.thigh * 0.93 + 0.05 * Math.sin(t * 0.21));
  o[YL] = 0.12; o[YR] = -0.12; o[KNEE] = 0.12;
  set3(o, AL, -0.42, 0, 0.1); set3(o, AR, -0.42, 0, -0.1); o[FL] = -1.0 - 0.02 * br; o[FR] = -1.0 - 0.02 * br; o[HL + 2] = -0.35; o[HRD + 2] = 0.35; o[HL] = -0.2; o[HRD] = -0.2;
}
function poseWave(o, c) {
  poseIdle(o, c);
  const m = c.m, w = c.t * 7.2 + c.seed, s = Math.sin(w);
  o[IKR] = 1;
  set3(o, GR, -(m.shX + 0.2) + 0.12 * s, m.shY + 0.34 + 0.02 * Math.cos(2 * w), 0.12);
  set3(o, QR, -1, -0.5, -0.25);
  o[HRD + 2] = 0.4 * Math.sin(w + 0.4); o[HRD] = -0.15;
  o[SP + 2] += 0.035; o[HD + 2] += -0.09; o[HD + 1] = c.look; o[HD] = -0.06;
  o[BROW] = 0.9; o[MOUTH] = 0.45;
}
function poseCheer(o, c) {
  standBase(o, c);
  const m = c.m, w = c.t * 9 + c.seed, b = Math.abs(Math.sin(c.t * 4.6 + c.seed)), pump = Math.sin(w);
  o[HP + 1] = -0.02 + 0.05 * b; o[SP] = -0.07; o[CH] = -0.05; o[HD] = -0.2; o[HR + 1] = 0.05 * Math.sin(c.t * 2.3);
  o[PL] = 0.5 * b; o[PR] = 0.5 * b; o[TL + 1] = m.footH + 0.05 * b; o[TR + 1] = m.footH + 0.05 * b;
  o[IKL] = 1; o[IKR] = 1;
  set3(o, GL, m.shX + 0.17 + 0.03 * pump, m.shY + 0.45 + 0.07 * pump + 0.05 * b, 0.05);
  set3(o, GR, -m.shX - 0.17 + 0.03 * pump, m.shY + 0.45 - 0.07 * pump + 0.05 * b, 0.05);
  set3(o, QL, 1, -0.45, -0.3); set3(o, QR, -1, -0.45, -0.3);
  o[BROW] = 1; o[MOUTH] = 1;
}
function poseCower(o, c) {
  const m = c.m, t = c.t, tr = Math.sin(t * 27 + c.seed), tr2 = Math.sin(t * 31 + 1.3);
  set3(o, TL, m.hipJx * 0.8, m.footH, 0.02); set3(o, TR, -m.hipJx * 0.8, m.footH, -0.04); o[YL] = 0.05; o[YR] = -0.05;
  o[HP + 1] = -0.27 * m.H + 0.006 * tr; o[HP + 2] = -0.1;
  o[HR] = 0.3; o[SP] = 0.42 + 0.012 * tr; o[CH] = 0.3; o[HD] = 0.25 + 0.012 * tr2; o[HD + 1] = 0.12 * Math.sin(t * 1.7 + c.seed);
  // hands shielding the head; estimate where the head ends up in the crouch
  const L = m.neckY - m.hipsY, hy = m.hipsY + o[HP + 1] + L * Math.cos(0.72) + 0.2 * m.hs, hz = o[HP + 2] + L * Math.sin(0.72) + 0.14;
  o[IKL] = 1; o[IKR] = 1;
  set3(o, GL, 0.115, hy + 0.05 + 0.006 * tr, hz + 0.04); set3(o, GR, -0.115, hy + 0.07 + 0.006 * tr2, hz + 0.02);
  set3(o, QL, 1, -0.2, 0.5); set3(o, QR, -1, -0.2, 0.5);
  o[HL] = -0.5; o[HRD] = -0.5;
  o[BROW] = -1; o[KNEE] = 0.12;
}
function poseTalk(o, c) {
  poseIdle(o, c);
  const t = c.t + c.seed * 3, g1 = Math.sin(t * 3.1) * 0.6 + Math.sin(t * 5.3) * 0.4, g2 = Math.sin(t * 1.9 + 1);
  set3(o, AR, -0.42 - 0.1 * g2, 0.28, -0.12); o[FR] = -1.5 - 0.22 * g1; set3(o, HRD, -0.2 + 0.25 * g1, 0, 0.35 * g2);
  set3(o, AL, -0.12 - 0.12 * Math.max(0, g2), -0.1, 0.1); o[FL] = -0.35 - 0.7 * smooth(0.2, 0.9, g2);
  o[HD] += 0.05 * Math.sin(t * 3.1); o[HD + 2] += 0.045 * Math.sin(t * 1.7); o[HD + 1] = 0.06 * Math.sin(t * 0.9) + c.look;
  o[SP] += 0.02; o[MOUTH] = Math.max(0, Math.sin(t * 11.3) * Math.sin(t * 3.7 + 0.5)) * 1.1 + 0.08; o[BROW] = 0.3 + 0.35 * Math.sin(t * 1.3);
}
function poseStumble(o, c) {
  const m = c.m, T = c.st, a = Math.exp(-T * 2.4), w = T * 10.5;
  // quick catch-steps that die out, torso pitched forward, arms windmilling for balance
  const ph = (T * 2.6) % 1, S = 0.34 * a + 0.04;
  footPath(ph, WALK, S, m, o, TL, PL); footPath((ph + 0.5) % 1, WALK, S, m, o, TR, PR);
  o[TL] = m.hipJx * (1 + 0.6 * a); o[TR] = -m.hipJx * (1 + 0.5 * a); o[TL + 2] += 0.1 * a; o[TR + 2] += 0.06 * a;
  o[TL + 1] = lerp(m.footH, o[TL + 1], Math.min(1, a * 2)); o[TR + 1] = lerp(m.footH, o[TR + 1], Math.min(1, a * 2));
  o[PL] *= a; o[PR] *= a;
  o[HP] = 0.07 * a * Math.sin(w * 0.9); o[HP + 1] = -0.05 - 0.07 * a; o[HP + 2] = 0.05 * a;
  o[HR] = 0.12 * a; o[HR + 2] = 0.1 * a * Math.sin(w * 0.9 + 0.5);
  o[SP] = 0.12 + 0.42 * a * (0.6 + 0.4 * Math.cos(w)); o[SP + 2] = -0.12 * a * Math.sin(w * 0.9);
  o[CH] = 0.06 + 0.16 * a; o[HD] = 0.1 - 0.3 * a; o[HD + 2] = 0.1 * a * Math.sin(w);
  set3(o, AL, -0.2 - 1.0 * a * (0.5 + 0.5 * Math.sin(w)), 0, 0.25 + 0.95 * a); set3(o, AR, -0.2 - 1.0 * a * (0.5 - 0.5 * Math.sin(w)), 0, -0.25 - 0.95 * a);
  o[FL] = -0.35 - 0.5 * a; o[FR] = -0.35 - 0.5 * a;
  o[BROW] = 0.6 * a - 0.4 * (1 - a); o[MOUTH] = 0.8 * a; o[KNEE] = 0.1;
}
const POSES = [poseIdle, poseWalk, poseRun, poseJump, poseFall, poseDrive, poseSit, poseWave, poseCheer, poseCower, poseTalk, poseStumble];
const TAUS = [0.16, 0.14, 0.13, 0.07, 0.12, 0.1, 0.12, 0.14, 0.12, 0.11, 0.16, 0.05];

// scratch
const _tmp = new Float32Array(NP), _acc = new Float32Array(NP), _ctx = { m: null, t: 0, st: 0, ph: 0, speed: 0, steer: 0, seed: 0, pose: null, look: 0 };
const _qH = new THREE.Quaternion(), _qS = new THREE.Quaternion(), _qC = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const _hip = new THREE.Vector3(), _tg = new THREE.Vector3(), _pole = new THREE.Vector3(), _n = new THREE.Vector3(), _p = new THREE.Vector3(), _dir = new THREE.Vector3();
const _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3(), _mt = new THREE.Matrix4(), _o1 = new THREE.Vector3(), _o2 = new THREE.Vector3(), _hp = new THREE.Vector3();
const _ee = new THREE.Euler();

/** Two-bone IK in the character's root space. Writes the upper bone's root-space orientation to `out`; returns the joint flex. */
function solve2(root, target, pole, l1, l2, legLike, out) {
  _n.subVectors(target, root);
  const raw = _n.length() || 1e-5, dist = clamp(raw, Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.999);
  _n.multiplyScalar(1 / raw);
  _p.copy(pole).addScaledVector(_n, -pole.dot(_n));
  if (_p.lengthSq() < 1e-6) _p.set(0, 0, 1).addScaledVector(_n, -_n.z);
  _p.normalize();
  const A = Math.acos(clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1));
  _dir.copy(_n).multiplyScalar(Math.cos(A)).addScaledVector(_p, Math.sin(A));
  _Y.copy(_dir).negate();
  _Z.copy(_p).multiplyScalar(legLike ? 1 : -1);
  _Z.addScaledVector(_Y, -_Z.dot(_Y)).normalize();
  _X.crossVectors(_Y, _Z);
  out.setFromRotationMatrix(_mt.makeBasis(_X, _Y, _Z));
  const flex = PI - Math.acos(clamp((l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2), -1, 1));
  return legLike ? flex : -flex;
}

function findSeatPose(group) {
  // a character parented (directly or through a wrapper) under a vehicle picks up the seat it was placed on
  let o = group.parent, x = group.position.x, z = group.position.z;
  for (let i = 0; o && i < 5; i++, o = o.parent) {
    const seats = o.userData && o.userData.seats;
    if (Array.isArray(seats) && seats.length) {
      let best = seats[0], bd = Infinity;
      for (const s of seats) { if (!s.position) continue; const d = (s.position.x - x) ** 2 + (s.position.z - z) ** 2; if (d < bd) { bd = d; best = s; } }
      return best.pose || o.userData.driverPose || null;
    }
    x += o.position.x; z += o.position.z;
  }
  return null;
}
const hintOf = (p) => p.pose || (p.seat && p.seat.pose) || (p.vehicle && p.vehicle.userData && p.vehicle.userData.driverPose) || null;

export function animateCharacter(group, params, t = 0, dt = 0.016) {
  const u = group && group.userData;
  if (!u || !u.bones) return;
  params = params || {};
  const an = u.anim, m = u.metrics, J = u.joints;
  const state = SI[params.state] != null ? params.state : 'idle', si = SI[state];
  dt = clamp(+dt || 0, 0, 0.1);
  an.last = params; an.t = t;
  // ---- state bookkeeping + blend weights (kept on the group so every character blends independently)
  if (state !== an.state) {
    const first = an.state == null, seatFlip = !first && SEATED[SI[an.state]] !== SEATED[si];
    an.state = state; an.st = 0;
    if (first || seatFlip) { an.w.fill(0); an.w[si] = 1; }
    if (SEATED[si]) an.seatPose = hintOf(params) || findSeatPose(group);
  } else an.st += dt;
  if (SEATED[si]) { const h = hintOf(params); if (h) an.seatPose = h; }
  const k = dt > 0 ? 1 - Math.exp(-dt / TAUS[si]) : 0;
  let wsum = 0;
  for (let i = 0; i < ST.length; i++) { an.w[i] += ((i === si ? 1 : 0) - an.w[i]) * k; if (an.w[i] < 0.002) an.w[i] = 0; wsum += an.w[i]; }
  if (wsum < 1e-4) { an.w[si] = 1; wsum = 1; }
  // ---- gait clock: cadence follows speed so the planted foot tracks the ground
  const speed = Math.max(0, +params.speed || 0), wW = an.w[1], wR = an.w[2];
  if (wW + wR > 0) {
    const vw = speed > 0.05 ? speed : 1.5, vr = speed > 0.05 ? speed : 5;
    const fW = clamp((vw * WALK.d) / strideWalk(vw), 0.85, 1.55), fR = clamp((vr * RUN.d) / strideRun(vr), 1.45, 1.95);
    an.ph = (an.ph + ((wW * fW + wR * fR) / (wW + wR)) * dt) % 1;
  }
  an.steer += (clamp(+params.steer || 0, -1, 1) - an.steer) * (dt > 0 ? 1 - Math.exp(-dt * 9) : 1);
  const c = _ctx;
  c.m = m; c.t = t; c.st = an.st; c.ph = an.ph; c.speed = speed; c.steer = an.steer; c.seed = an.seed; c.pose = an.seatPose; c.look = +params.look || 0;
  // ---- evaluate + blend poses
  const P = _acc; P.fill(0);
  let ikL = 0, ikR = 0;
  for (let i = 0; i < ST.length; i++) {
    const w = an.w[i] / wsum;
    if (w <= 0) continue;
    _tmp.fill(0); POSES[i](_tmp, c);
    const wl = w * _tmp[IKL], wr = w * _tmp[IKR];
    for (let j = 0; j < GL; j++) P[j] += _tmp[j] * w;
    for (let j = 0; j < 3; j++) { P[GL + j] += _tmp[GL + j] * wl; P[QL + j] += _tmp[QL + j] * wl; P[GR + j] += _tmp[GR + j] * wr; P[QR + j] += _tmp[QR + j] * wr; }
    ikL += wl; ikR += wr;
  }
  // ---- apply: spine chain
  const seated = SEATED[si];
  const hips = J.hips;
  hips.position.set(P[HP], (seated ? 0 : m.hipsY) + P[HP + 1], P[HP + 2]);
  hips.rotation.set(P[HR], P[HR + 1], P[HR + 2]);
  J.spine.rotation.set(P[SP], P[SP + 1], P[SP + 2]);
  J.chest.rotation.set(P[CH], P[CH + 1], P[CH + 2]);
  J.head.rotation.set(P[HD], P[HD + 1], P[HD + 2]);
  _qH.copy(hips.quaternion); _qS.copy(_qH).multiply(J.spine.quaternion); _qC.copy(_qS).multiply(J.chest.quaternion);
  // ---- legs: IK to the blended foot targets
  for (let side = 0; side < 2; side++) {
    const sg = side ? -1 : 1, leg = side ? J.legR : J.legL, shin = side ? J.shinR : J.shinL, foot = side ? J.footR : J.footL, iT = side ? TR : TL;
    _hip.set(sg * m.hipJx, m.hipJ - m.hipsY, 0).applyQuaternion(_qH).add(hips.position);
    _tg.set(P[iT], P[iT + 1], P[iT + 2]);
    _pole.set(sg * P[KNEE], 0, 1).applyQuaternion(_qH);
    const flex = solve2(_hip, _tg, _pole, m.thigh, m.shin, true, _qa);
    leg.quaternion.copy(_qi.copy(_qH).invert()).multiply(_qa);
    shin.rotation.set(flex, 0, 0);
    _qb.copy(_qa).multiply(shin.quaternion).invert();
    foot.quaternion.copy(_qb).multiply(_qa.setFromEuler(_ee.set(P[side ? PR : PL], P[side ? YR : YL], 0, 'YXZ')));
  }
  // ---- arms: FK, pulled toward IK grips where a state asks for them
  for (let side = 0; side < 2; side++) {
    const sg = side ? -1 : 1, arm = side ? J.armR : J.armL, fore = side ? J.foreR : J.foreL, hand = side ? J.handR : J.handL;
    const iA = side ? AR : AL, wI = Math.min(1, side ? ikR : ikL);
    arm.rotation.set(P[iA], P[iA + 1], P[iA + 2]);
    let flex = P[side ? FR : FL];
    if (wI > 0.001) {
      const iG = side ? GR : GL, iQ = side ? QR : QL, inv = 1 / (side ? ikR : ikL);
      // shoulder in root space
      _o1.set(sg * m.shX, m.shY - m.chestY, 0).applyQuaternion(_qC);
      _o2.set(0, m.chestY - m.spineY, 0).applyQuaternion(_qS);
      _hp.set(0, m.spineY - m.hipsY, 0).applyQuaternion(_qH).add(hips.position).add(_o2).add(_o1);
      _tg.set(P[iG] * inv, P[iG + 1] * inv, P[iG + 2] * inv);
      _pole.set(P[iQ] * inv, P[iQ + 1] * inv, P[iQ + 2] * inv);
      const fx = solve2(_hp, _tg, _pole, m.upper, m.fore + 0.07 * m.H, false, _qa);
      _qb.copy(_qi.copy(_qC).invert()).multiply(_qa);
      arm.quaternion.slerp(_qb, wI);
      flex = lerp(flex, fx, wI);
    }
    fore.rotation.set(flex, 0, 0);
    const iH = side ? HRD : HL;
    hand.rotation.set(P[iH], P[iH + 1], P[iH + 2]);
  }
  // ---- face + hair
  if (dt > 0) {
    an.blink -= dt;
    if (an.blink < -0.13) an.blink = 2.2 + 3.5 * Math.random();
  }
  const closed = an.blink < 0 ? Math.sin((-an.blink / 0.13) * PI) : 0, brow = clamp(P[BROW], -1, 1), mouth = clamp(P[MOUTH], 0, 1.2);
  J.eyes.scale.set(1, Math.max(0.08, (1 - 0.92 * closed) * (1 + 0.12 * Math.max(0, brow))), 1);
  J.brows.position.y = m.rest.brows[1] - m.rest.head[1] + (0.012 * brow + 0.004 * closed * -1) * m.hs;
  J.mouth.scale.set(1 + 0.1 * mouth, 1 + 2.6 * mouth, 1);
  if (dt > 0) {
    // hanging hair lags behind: a damped spring driven by speed changes and the step bounce
    const moving = wW + wR, v = speed * moving;
    const target = -0.05 * v - (moving ? 0.06 * Math.sin(2 * TAU * an.ph) * (0.4 + wR) : 0) + 0.5 * P[SP] - (v - an.lastSpeed) * 0.02 / Math.max(dt, 0.008);
    an.tailV += ((clamp(target, -0.7, 0.5) - an.tail) * 90 - an.tailV * 11) * dt;
    an.tail = clamp(an.tail + an.tailV * dt, -0.8, 0.6);
    an.lastSpeed = v;
  }
  J.tail.rotation.set(-an.tail, 0, 0.3 * an.steer * (seated ? 1 : 0));
}
