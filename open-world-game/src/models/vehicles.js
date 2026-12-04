// Marlow Bay — vehicles.
// Conventions: metres, +Y up, forward +Z, left = +X (left-hand drive: the driver sits at +X), origin on the ground
// at the centre of the footprint.
//
// Draw calls per vehicle (≤ 8): paint, detail (trim + interior + lamps + decals), glass, 4 wheels, and one additive
// ground-glow quad that is only visible while lights are on. Sharing:
//   · one wheel geometry + one wheel material for every wheel in the game
//   · one detail material, one glass material, one glow material for every vehicle
//   · one paint material per body colour, one paint/glass geometry per vehicle type
//   · the detail geometry shares its big buffers per type; each vehicle only owns a tiny `glow` attribute that
//     setLights() rewrites when the light state actually changes.
//
// Extras on top of the contract (all optional for the engine):
//   group.userData.seats[i].pose / userData.driverPose — where the hands and feet go (read by character.js 'drive')
//   group.userData.setColor(hex)                       — repaint (shared material swap)
//   group.userData.color, .plate                        — chosen body colour and licence plate text
//   group.userData.dispose()                            — frees the two small per-vehicle buffers (nothing shared)
//   setNight(amount)                                    — scales the ground glow of head/tail lights (default 1)
//
// Things worth knowing:
//   · wheels[] entries are small groups (the tyre mesh inside is flipped on the right-hand side), spin = rotation.x.
//   · The scooter leans as one piece: its wheels and its raked steering pivot live inside `body`.
//   · The bus is boarded from the kerb: doors[*].exit are on the −X (right-hand) side by the front door.
//   · The ice-cream truck's awning overhangs its collision box by 0.5 m on the kerb side.
import * as THREE from 'three';

const S = (label, cls, length, width, height, wheelRadius, wheelbase, track, seats, mass, topSpeed, accel, brake, grip, colors) =>
  ({ label, class: cls, length, width, height, wheelRadius, wheelbase, track, seats, mass, topSpeed, accel, brake, grip, colors });

// topSpeed m/s · accel m/s² · brake m/s² · grip 0..1 — every type drives differently on purpose.
export const VEHICLE_SPECS = {
  hatchback: S('Pip Hatch', 'civilian', 3.85, 1.74, 1.5, 0.35, 2.45, 1.46, 4, 1050, 38, 6.6, 14, 0.86, ['#EF6F57', '#19A7A8', '#F7C531', '#F6EFE2', '#3FA45B', '#6B3E75']),
  sedan: S('Marlow Saloon', 'civilian', 4.6, 1.84, 1.46, 0.36, 2.8, 1.54, 4, 1400, 42, 6.0, 13, 0.8, ['#F6EFE2', '#0B5F74', '#3B4048', '#C9573A', '#2757C9', '#E3A53A']),
  coupe: S('Corsa Coupe', 'civilian', 4.3, 1.86, 1.3, 0.37, 2.6, 1.54, 2, 1300, 52, 8.6, 16, 0.9, ['#C9573A', '#111C36', '#F6EFE2', '#1F7A55', '#E3A53A']),
  roadster: S('Seabreeze Roadster', 'civilian', 3.95, 1.78, 1.2, 0.36, 2.4, 1.48, 2, 1000, 55, 9.6, 17, 0.93, ['#EF6F57', '#F7C531', '#19A7A8', '#F6EFE2', '#1F7A55']),
  muscle: S('Brawler V8', 'civilian', 4.95, 1.96, 1.34, 0.4, 2.95, 1.62, 2, 1650, 62, 11, 12, 0.6, ['#E3A53A', '#6B3E75', '#C9573A', '#111C36', '#1F7A55']),
  suv: S('Headland 4x4', 'civilian', 4.7, 2.0, 1.86, 0.46, 2.8, 1.66, 4, 2100, 40, 5.6, 12, 0.78, ['#1F7A55', '#F6EFE2', '#3B4048', '#0B5F74', '#C9573A']),
  pickup: S('Dockhand Pickup', 'civilian', 5.3, 2.0, 1.86, 0.46, 3.3, 1.66, 2, 2150, 38, 5.2, 11, 0.72, ['#C9573A', '#0B5F74', '#F6EFE2', '#E3A53A', '#3B4048']),
  van: S('Porter Van', 'service', 5.0, 2.0, 2.2, 0.4, 3.0, 1.68, 2, 2300, 34, 4.2, 10.5, 0.7, ['#F6EFE2', '#19A7A8', '#E3A53A', '#2757C9']),
  taxi: S('Bay Cab', 'service', 4.6, 1.84, 1.68, 0.36, 2.8, 1.54, 4, 1450, 44, 6.8, 14, 0.82, ['#F7C531']),
  police: S('Harbour Patrol Cruiser', 'emergency', 4.8, 1.9, 1.66, 0.38, 2.9, 1.6, 4, 1600, 58, 9.6, 16, 0.88, ['#F6EFE2']),
  bus: S('Bayline Bus', 'service', 10.4, 2.5, 3.1, 0.52, 5.6, 2.08, 6, 9000, 24, 2.4, 8, 0.64, ['#19A7A8', '#EF6F57']),
  icecream: S('Scoop Truck', 'service', 5.4, 2.1, 4.0, 0.4, 3.1, 1.78, 2, 2800, 26, 3.0, 9, 0.66, ['#F6EFE2']),
  scooter: S('Zip Scooter', 'civilian', 1.8, 0.7, 1.15, 0.25, 1.26, 0, 1, 110, 26, 7.5, 12, 0.95, ['#19A7A8', '#EF6F57', '#F7C531', '#F6EFE2', '#3FA45B']),
};

// ───────────────────────────────────────────────────────────── helpers
const TAU = Math.PI * 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const _c = new THREE.Color();
const colCache = new Map();
/** hex → linear rgb triple (vertex colours are linear). */
function hexc(hex) {
  let c = colCache.get(hex);
  if (!c) { _c.set(hex); c = [_c.r, _c.g, _c.b]; colCache.set(hex, c); }
  return c;
}
const WHITE = [1, 1, 1];
function lin(keys, z) {
  if (z <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (z <= keys[i][0]) {
      const a = keys[i - 1], b = keys[i];
      return a[1] + (b[1] - a[1]) * ((z - a[0]) / (b[0] - a[0] || 1));
    }
  }
  return keys[keys.length - 1][1];
}
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
function M(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)).clone(), new THREE.Vector3(sx, sy, sz));
}

// decal atlas layout (pixels on a 1024² canvas); everything untextured samples the white block at the corner
const AT = 1024;
const WU = 16 / AT, WV = 1 - 16 / AT;
const rect = (x, y, w, h, pad = 1.5) => ({ x, y, w, h, u0: (x + pad) / AT, u1: (x + w - pad) / AT, v0: 1 - (y + h - pad) / AT, v1: 1 - (y + pad) / AT });
const PLATE_TEXT = ['MB·4821', 'MB·7305', 'MB·1196', 'MB·6040', 'MB·2758', 'MB·9413'];
const UVR = {
  plates: PLATE_TEXT.map((_, i) => rect(40 + (i % 3) * 200, 8 + Math.floor(i / 3) * 72, 192, 64)),
  patrolPlain: rect(8, 168, 56, 96), patrolText: rect(72, 168, 944, 96),
  roofNum: rect(8, 272, 128, 128), shield: rect(144, 272, 128, 128),
  taxiSign: rect(280, 272, 192, 64), checker: rect(280, 344, 192, 48), cabRoundel: rect(480, 272, 128, 128),
  route: rect(616, 272, 400, 64), routeRear: rect(616, 344, 120, 56),
  bayline: rect(8, 408, 560, 80), baylinePlain: rect(576, 408, 56, 80),
  scoops: rect(8, 496, 640, 128), menu: rect(656, 408, 180, 216), waffle: rect(840, 408, 96, 96),
  vanSign: rect(8, 632, 512, 160), tailgate: rect(528, 632, 384, 64),
};

/** Tiny triangle-soup builder: positions + vertex colours + atlas UVs, with tagged vertex ranges for the lamps. */
class Buf {
  constructor() { this.p = []; this.c = []; this.t = []; this.ranges = {}; this.plates = []; this.loose = []; this.trust = 0; }
  get n() { return this.p.length / 3; }
  vert(q, c, u = WU, v = WV) { if (this.p.length % 9 === 0) this.loose.push(this.trust ? 0 : 1); this.p.push(q[0], q[1], q[2]); this.c.push(c[0], c[1], c[2]); this.t.push(u, v); }
  tri(a, b, c, col) { this.vert(a, col); this.vert(b, col); this.vert(c, col); }
  /** a,b,c,d around the quad; with a uv rect: a=(u0,v0) b=(u1,v0) c=(u1,v1) d=(u0,v1). */
  quad(a, b, c, d, col, r) {
    if (r) {
      this.vert(a, col, r.u0, r.v0); this.vert(b, col, r.u1, r.v0); this.vert(c, col, r.u1, r.v1);
      this.vert(a, col, r.u0, r.v0); this.vert(c, col, r.u1, r.v1); this.vert(d, col, r.u0, r.v1);
    } else { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  }
  hexa(k, col) {
    this.trust++;
    this.quad(k[0], k[1], k[2], k[3], col); this.quad(k[4], k[7], k[6], k[5], col);
    this.quad(k[0], k[4], k[5], k[1], col); this.quad(k[1], k[5], k[6], k[2], col);
    this.quad(k[2], k[6], k[7], k[3], col); this.quad(k[3], k[7], k[4], k[0], col);
    this.trust--;
  }
  /** Box centred at (cx,cy,cz). o: tx/tz = top-face scale, shx/shz = top-face shift, rx/ry/rz = rotation. */
  box(cx, cy, cz, sx, sy, sz, col, o = {}) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2, tx = o.tx ?? 1, tz = o.tz ?? 1, shx = o.shx ?? 0, shz = o.shz ?? 0;
    let k = [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz],
      [-hx * tx + shx, hy, -hz * tz + shz], [hx * tx + shx, hy, -hz * tz + shz], [hx * tx + shx, hy, hz * tz + shz], [-hx * tx + shx, hy, hz * tz + shz]];
    if (o.rx || o.ry || o.rz) {
      _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0));
      k = k.map((q) => { _v.set(q[0], q[1], q[2]).applyQuaternion(_q); return [_v.x, _v.y, _v.z]; });
    }
    this.hexa(k.map((q) => [q[0] + cx, q[1] + cy, q[2] + cz]), col);
  }
  /** Vertical prism from a plan outline [[x,z]…] between y0 and y1. */
  prism(pl, y0, y1, col) {
    const n = pl.length;
    let area = 0;
    for (let i = 0; i < n; i++) { const a = pl[i], b = pl[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area > 0) pl = pl.slice().reverse();
    this.trust++;
    for (let i = 0; i < n; i++) {
      const a = pl[i], b = pl[(i + 1) % n];
      this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], col);
    }
    for (let i = 1; i < n - 1; i++) {
      this.tri([pl[0][0], y1, pl[0][1]], [pl[i][0], y1, pl[i][1]], [pl[i + 1][0], y1, pl[i + 1][1]], col);
      this.tri([pl[0][0], y0, pl[0][1]], [pl[i + 1][0], y0, pl[i + 1][1]], [pl[i][0], y0, pl[i][1]], col);
    }
    this.trust--;
  }
  /** Any THREE geometry, transformed and flat-coloured. */
  geo(g, col, m) {
    const a = g.attributes.position, idx = g.index;
    const n = idx ? idx.count : a.count;
    this.trust++;
    for (let i = 0; i < n; i++) {
      _v.fromBufferAttribute(a, idx ? idx.getX(i) : i);
      if (m) _v.applyMatrix4(m);
      this.vert([_v.x, _v.y, _v.z], col);
    }
    this.trust--;
  }
  /** Round bar between two points. */
  tube(p0, p1, r, col, seg = 6) {
    const d = new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    const len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const m = new THREE.Matrix4().compose(new THREE.Vector3((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2), q, new THREE.Vector3(r, len, r));
    this.geo(seg <= 6 ? PRIM.cyl6 : PRIM.cyl10, col, m);
  }
  /** Surface of revolution around the X axis. prof = [[radius, x]…], cols per segment. */
  latheX(prof, cols, seg, m) {
    const raw = (r, x, a) => [x, r * Math.cos(a), r * Math.sin(a)];
    const xf = (q) => { if (!m) return q; _v.set(q[0], q[1], q[2]).applyMatrix4(m); return [_v.x, _v.y, _v.z]; };
    this.trust++;
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, x0] = prof[k], [r1, x1] = prof[k + 1];
      for (let j = 0; j < seg; j++) {
        const a0 = (j / seg) * TAU, a1 = ((j + 1) / seg) * TAU;
        const A = raw(r0, x0, a0), B = raw(r1, x1, a0), C2 = raw(r1, x1, a1), D2 = raw(r0, x0, a1);
        // face away from the hub centre
        const ux = C2[0] - A[0], uy = C2[1] - A[1], uz = C2[2] - A[2], vx = (r0 > 1e-6 ? D2 : B)[0] - A[0], vy = (r0 > 1e-6 ? D2 : B)[1] - A[1], vz = (r0 > 1e-6 ? D2 : B)[2] - A[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const out = (r0 > 1e-6 ? 1 : -1) * (nx * (A[0] + C2[0]) + ny * (A[1] + C2[1]) + nz * (A[2] + C2[2])) > 0;
        if (out) this.quad(xf(A), xf(B), xf(C2), xf(D2), cols[k]); else this.quad(xf(A), xf(D2), xf(C2), xf(B), cols[k]);
      }
    }
    this.trust--;
  }
  tag(name, fn) { const s = this.n; fn(); (this.ranges[name] ||= []).push([s, this.n - s]); }
  /** Winding pass so vertex normals point up / outward — keeps shadow normalBias working on sun-lit faces. */
  orient() {
    const p = this.p, c = this.c, t = this.t;
    for (let i = 0; i < p.length; i += 9) {
      if (!this.loose[i / 9]) continue;
      const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2];
      const vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      let flip;
      if (Math.abs(ny) > 0.3 * len) flip = ny < 0;
      else flip = nx * (p[i] + p[i + 3] + p[i + 6]) + nz * (p[i + 2] + p[i + 5] + p[i + 8]) < 0;
      if (!flip) continue;
      for (let k = 0; k < 3; k++) { let a = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = a; a = c[i + 3 + k]; c[i + 3 + k] = c[i + 6 + k]; c[i + 6 + k] = a; }
      const j = (i / 3) * 2;
      for (let k = 0; k < 2; k++) { const a = t[j + 2 + k]; t[j + 2 + k] = t[j + 4 + k]; t[j + 4 + k] = a; }
    }
  }
  build({ color = true, uv = true } = {}) {
    this.orient();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    if (color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    if (uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.t), 2));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

const PRIM = {
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cyl10: new THREE.CylinderGeometry(1, 1, 1, 10),
  disc8: new THREE.CylinderGeometry(1, 0.86, 1, 8).rotateX(Math.PI / 2),     // lamp lens facing ±Z
  disc12: new THREE.CylinderGeometry(1, 0.9, 1, 12).rotateX(Math.PI / 2),
  ico: new THREE.IcosahedronGeometry(1, 1),
  ico0: new THREE.IcosahedronGeometry(1, 0),
  cone8: new THREE.ConeGeometry(1, 1, 8),
  torus: new THREE.TorusGeometry(1, 0.14, 5, 12),
};

// lamp lens colours (linear)
const LENS = {
  head: [1.0, 0.93, 0.74], tail: [0.66, 0.035, 0.03], reverse: [0.86, 0.86, 0.82], indicator: [0.95, 0.5, 0.08],
  sirenA: [0.07, 0.2, 0.9], sirenB: [0.9, 0.09, 0.07],
};
const C = {
  trim: '#2b2f36', dark: '#191b20', under: '#17191d', chrome: '#b9bec6', steel: '#8b9099', tyre: '#1c1e23',
  tan: '#b88a5c', cream: '#e9dcc0', charcoal: '#3a3e46', oxblood: '#7d3a34', glassDoor: '#1b2a33',
};

// ───────────────────────────────────────────────────────────── textures + materials (lazy: need a document)
let _atlasTex = null, _beamTex = null, _mats = null;
function atlasTexture() {
  if (_atlasTex) return _atlasTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = AT;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, AT, AT);
  g.fillStyle = '#fff'; g.fillRect(0, 0, 32, 32);
  const SANS = '"Arial Black", "Helvetica Neue", Arial, sans-serif', NARROW = 'Impact, "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const text = (s, x, y, font, fill, align = 'center') => { g.font = font; g.fillStyle = fill; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  // licence plates
  UVR.plates.forEach((r, i) => {
    g.fillStyle = '#2757C9'; rr(r.x, r.y, r.w, r.h, 10); g.fill();
    g.fillStyle = '#F6EFE2'; rr(r.x + 5, r.y + 5, r.w - 10, r.h - 10, 6); g.fill();
    g.fillStyle = '#E3A53A'; g.beginPath(); g.arc(r.x + 24, r.y + 26, 9, 0, TAU); g.fill();
    g.strokeStyle = '#19A7A8'; g.lineWidth = 3; g.beginPath(); g.moveTo(r.x + 12, r.y + 42); g.quadraticCurveTo(r.x + 18, r.y + 36, r.x + 24, r.y + 42); g.quadraticCurveTo(r.x + 30, r.y + 48, r.x + 36, r.y + 42); g.stroke();
    text(PLATE_TEXT[i], r.x + r.w / 2 + 16, r.y + 28, `40px ${NARROW}`, '#111C36');
    text('MARLOW BAY', r.x + r.w / 2 + 16, r.y + 52, `700 9px ${SANS}`, '#2757C9');
  });
  // Harbour Patrol side band
  for (const r of [UVR.patrolPlain, UVR.patrolText]) {
    g.fillStyle = '#2757C9'; g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle = '#F7C531'; g.fillRect(r.x, r.y, r.w, 9);
    g.fillStyle = '#F6EFE2'; g.fillRect(r.x, r.y + 9, r.w, 4);
  }
  text('HARBOUR PATROL', UVR.patrolText.x + UVR.patrolText.w / 2, UVR.patrolText.y + 56, `64px ${SANS}`, '#F6EFE2');
  // roof number
  { const r = UVR.roofNum; g.fillStyle = '#2757C9'; g.fillRect(r.x, r.y, r.w, r.h); text('07', r.x + r.w / 2, r.y + r.h / 2 + 4, `92px ${SANS}`, '#F6EFE2'); }
  // shield badge
  { const r = UVR.shield, cx = r.x + r.w / 2;
    const sh = (inset) => { g.beginPath(); g.moveTo(cx, r.y + 6 + inset); g.lineTo(r.x + r.w - 14 - inset, r.y + 22 + inset); g.quadraticCurveTo(r.x + r.w - 12 - inset, r.y + 92, cx, r.y + r.h - 6 - inset); g.quadraticCurveTo(r.x + 12 + inset, r.y + 92, r.x + 14 + inset, r.y + 22 + inset); g.closePath(); };
    g.fillStyle = '#F7C531'; sh(0); g.fill(); g.fillStyle = '#2757C9'; sh(8); g.fill();
    g.fillStyle = '#F6EFE2'; g.fillRect(cx - 7, r.y + 40, 14, 44); g.fillRect(cx - 14, r.y + 82, 28, 8);          // lighthouse
    g.fillStyle = '#F7C531'; g.fillRect(cx - 10, r.y + 30, 20, 11);
    g.fillStyle = '#EF6F57'; g.fillRect(cx - 7, r.y + 54, 14, 8); g.fillRect(cx - 7, r.y + 70, 14, 8);
  }
  // taxi roof sign + checker + door roundel
  { const r = UVR.taxiSign; g.fillStyle = '#FFF3C4'; g.fillRect(r.x, r.y, r.w, r.h); text('TAXI', r.x + r.w / 2, r.y + r.h / 2 + 3, `50px ${SANS}`, '#111C36');
    const k = UVR.checker; for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#111C36' : '#F6EFE2'; g.fillRect(k.x + i * 24, k.y + j * 24, 24, 24); }
    const d = UVR.cabRoundel, cx = d.x + 64, cy = d.y + 64;
    g.fillStyle = '#111C36'; g.beginPath(); g.arc(cx, cy, 60, 0, TAU); g.fill();
    g.fillStyle = '#F6EFE2'; g.beginPath(); g.arc(cx, cy, 53, 0, TAU); g.fill();
    text('BAY', cx, cy - 20, `34px ${SANS}`, '#111C36'); text('CAB', cx, cy + 12, `34px ${SANS}`, '#111C36'); text('555·0142', cx, cy + 38, `700 13px ${SANS}`, '#C9573A');
  }
  // bus boards + side band
  { const r = UVR.route; g.fillStyle = '#12151a'; g.fillRect(r.x, r.y, r.w, r.h); text('12  STRAND · DOCKS', r.x + r.w / 2, r.y + r.h / 2 + 3, `44px ${NARROW}`, '#FFC46B');
    const q = UVR.routeRear; g.fillStyle = '#12151a'; g.fillRect(q.x, q.y, q.w, q.h); text('12', q.x + q.w / 2, q.y + q.h / 2 + 3, `46px ${NARROW}`, '#FFC46B');
    for (const b of [UVR.bayline, UVR.baylinePlain]) { g.fillStyle = '#F6EFE2'; g.fillRect(b.x, b.y, b.w, b.h); g.fillStyle = '#E3A53A'; g.fillRect(b.x, b.y + b.h - 10, b.w, 10); }
    const b = UVR.bayline; text('BAYLINE', b.x + 150, b.y + 36, `italic 52px ${SANS}`, '#0B5F74');
    g.strokeStyle = '#19A7A8'; g.lineWidth = 6; g.beginPath(); g.moveTo(b.x + 300, b.y + 40);
    for (let i = 0; i < 6; i++) g.quadraticCurveTo(b.x + 320 + i * 40, b.y + (i % 2 ? 58 : 22), b.x + 340 + i * 40, b.y + 40);
    g.stroke();
  }
  // ice-cream signage
  { const r = UVR.scoops; g.fillStyle = '#EF6F57'; rr(r.x + 2, r.y + 2, r.w - 4, r.h - 4, 30); g.fill(); g.fillStyle = '#F6EFE2'; rr(r.x + 10, r.y + 10, r.w - 20, r.h - 20, 24); g.fill();
    text('Marlow Scoops', r.x + r.w / 2, r.y + 52, 'italic 700 62px Georgia, "Times New Roman", serif', '#EF6F57');
    text('ICES  ·  LOLLIES  ·  SUNDAES', r.x + r.w / 2, r.y + 100, `700 22px ${SANS}`, '#19A7A8');
    const m = UVR.menu; g.fillStyle = '#0B5F74'; g.fillRect(m.x, m.y, m.w, m.h); g.strokeStyle = '#F6EFE2'; g.lineWidth = 4; g.strokeRect(m.x + 6, m.y + 6, m.w - 12, m.h - 12);
    const tints = ['#EF6F57', '#F6EFE2', '#F7C531', '#8fd3c8', '#f4a6b7', '#C9573A'];
    for (let i = 0; i < 6; i++) {
      const cx = m.x + 46 + (i % 2) * 86, cy = m.y + 46 + Math.floor(i / 2) * 66;
      g.fillStyle = '#E3A53A'; g.beginPath(); g.moveTo(cx - 13, cy); g.lineTo(cx + 13, cy); g.lineTo(cx, cy + 34); g.closePath(); g.fill();
      g.fillStyle = tints[i]; g.beginPath(); g.arc(cx, cy - 6, 16, 0, TAU); g.fill();
      text(`${i + 2}.50`, cx + 34, cy + 22, `700 13px ${SANS}`, '#F6EFE2');
    }
    const w = UVR.waffle; g.fillStyle = '#E3A53A'; g.fillRect(w.x, w.y, w.w, w.h); g.strokeStyle = '#B9791F'; g.lineWidth = 5;
    g.save(); g.beginPath(); g.rect(w.x, w.y, w.w, w.h); g.clip();
    for (let i = -4; i < 8; i++) { g.beginPath(); g.moveTo(w.x + i * 24, w.y); g.lineTo(w.x + i * 24 + 96, w.y + 96); g.stroke(); g.beginPath(); g.moveTo(w.x + i * 24 + 96, w.y); g.lineTo(w.x + i * 24, w.y + 96); g.stroke(); }
    g.restore();
  }
  // van livery + tailgate lettering
  { const r = UVR.vanSign; g.fillStyle = '#C9573A'; rr(r.x + 2, r.y + 2, r.w - 4, r.h - 4, 26); g.fill(); g.fillStyle = '#F6EFE2'; rr(r.x + 10, r.y + 10, r.w - 20, r.h - 20, 20); g.fill();
    text('PORTER & SONS', r.x + r.w / 2 + 40, r.y + 62, `50px ${NARROW}`, '#0B5F74'); text('REMOVALS · DELIVERIES · ODD JOBS', r.x + r.w / 2 + 40, r.y + 112, `700 17px ${SANS}`, '#C9573A');
    g.fillStyle = '#E3A53A'; g.fillRect(r.x + 34, r.y + 50, 58, 58); g.strokeStyle = '#B9791F'; g.lineWidth = 5; g.strokeRect(r.x + 34, r.y + 50, 58, 58);
    g.beginPath(); g.moveTo(r.x + 34, r.y + 79); g.lineTo(r.x + 92, r.y + 79); g.moveTo(r.x + 63, r.y + 50); g.lineTo(r.x + 63, r.y + 79); g.stroke();
    const t = UVR.tailgate; text('DOCKHAND', t.x + t.w / 2, t.y + t.h / 2 + 4, `56px ${SANS}`, '#17191d');
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return (_atlasTex = tex);
}
function beamTexture() {
  if (_beamTex) return _beamTex;
  const N = 128, cv = document.createElement('canvas');
  cv.width = N * 2; cv.height = N;
  const g = cv.getContext('2d'), img = g.createImageData(N * 2, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N * 2; x++) {
    let v;
    if (x < N) { // beam: u across, v = distance along the throw (canvas y=0 is the far end)
      const u = (x + 0.5) / N * 2 - 1, d = 1 - (y + 0.5) / N;
      v = Math.pow(1 - d, 1.6) * Math.max(0, 1 - Math.pow(Math.abs(u), 2.2)) * Math.min(1, d * 9);
    } else { const u = (x - N + 0.5) / N * 2 - 1, w = (y + 0.5) / N * 2 - 1; v = Math.pow(Math.max(0, 1 - Math.hypot(u, w)), 1.7); }
    const i = (y * N * 2 + x) * 4, b = Math.round(255 * clamp01(v));
    img.data[i] = img.data[i + 1] = img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return (_beamTex = tex);
}
function mats() {
  if (_mats) return _mats;
  const detail = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, metalness: 0.05, map: atlasTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
  detail.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;');
  };
  detail.customProgramCacheKey = () => 'marlow-vehicle-detail';
  const glass = new THREE.MeshStandardMaterial({ color: '#1a2c38', transparent: true, opacity: 0.5, roughness: 0.25, metalness: 0, flatShading: true, side: THREE.DoubleSide, depthWrite: false });
  glass.forceSinglePass = true;
  const wheel = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0.05 });
  const beam = new THREE.MeshBasicMaterial({ map: beamTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return (_mats = { detail, glass, wheel, beam, paint: new Map() });
}
function paintMaterial(hex) {
  const m = mats();
  const key = '#' + _c.set(hex).getHexString();
  let p = m.paint.get(key);
  if (!p) { p = new THREE.MeshStandardMaterial({ color: key, vertexColors: true, flatShading: true, roughness: 0.62, metalness: 0.12, side: THREE.DoubleSide }); m.paint.set(key, p); }
  return p;
}
/** Scales the fake ground glow thrown by head/tail lights and sirens (0 = invisible by day, 1 = full at night). */
export function setNight(amount) { mats().beam.color.setScalar(clamp01(amount)); }

// ───────────────────────────────────────────────────────────── the one wheel
let _wheelGeo = null;
function wheelGeometry() {
  if (_wheelGeo) return _wheelGeo;
  const b = new Buf();
  const tyre = hexc(C.tyre), tread = hexc('#24272d'), hub = hexc('#8d929b'), lip = hexc('#d3d6da'), cap = hexc('#F6EFE2'), hole = hexc('#15171a');
  // outer face (+X) is detailed, the inner face is a plain disc — right-hand wheels are flipped by their wrapper
  const prof = [[0, 0.43], [0.17, 0.43], [0.22, 0.34], [0.6, 0.3], [0.68, 0.48], [0.88, 0.5], [1, 0.36], [1, -0.36], [0.86, -0.5], [0, -0.5]];
  b.latheX(prof, [cap, lip, hub, lip, tyre, tyre, tread, tyre, hole], 12);
  for (let i = 0; i < 5; i++) { // five dark windows so the spin reads
    const a = (i / 5) * TAU, p = (r, da) => [0.352, r * Math.cos(a + da), r * Math.sin(a + da)];
    b.quad(p(0.27, -0.2), p(0.56, -0.24), p(0.56, 0.24), p(0.27, 0.2), hole);
  }
  return (_wheelGeo = b.build({ uv: false }));
}

// ───────────────────────────────────────────────────────────── generic four-wheeler
function buildCar(type) {
  const spec = VEHICLE_SPECS[type], cfg = CFG[type](spec);
  const P = new Buf(), D = new Buf(), G = new Buf();
  const L = spec.length, W = spec.width, wr = spec.wheelRadius, hx = spec.track / 2;
  const tw = cfg.tyreW ?? 0.24, shift = cfg.axleShift ?? 0;
  const zAx = [spec.wheelbase / 2 + shift, -spec.wheelbase / 2 + shift];
  const Ra = wr + (cfg.archGap ?? 0.065);
  const wIn = hx - tw / 2 - 0.035;
  const { top, plan } = cfg;
  const zr = top[0][0], zf = top[top.length - 1][0];
  const sill = cfg.sill ?? 0.25, floor = cfg.floor ?? sill - 0.05;
  const chamfer = cfg.chamfer ?? 0.08, kTop = cfg.kTop ?? 0.88, crown = cfg.crown ?? 0.03;
  const rocker = cfg.rocker ?? 0.13, tuck = cfg.tuck ?? 0.035, flareW = cfg.flare ?? 0.025;
  const trim = hexc(cfg.trim || C.trim), under = hexc(C.under), dark = hexc(C.dark);
  const rockT = cfg.rockerTint ?? 0.82, ROCK = [rockT, rockT, rockT];
  const tint = cfg.tint || (() => WHITE);
  const cab = cfg.cabin;
  const tubs = (cfg.tubs || []).map((t) => ({ ...t, col: hexc(t.color || C.dark), w: Math.min(t.w ?? 9, t.clear ? 9 : wIn - 0.01) }));

  // ---- stations along Z
  const zs = new Set();
  const addZ = (z) => { if (z >= zr - 1e-6 && z <= zf + 1e-6) zs.add(Math.round(z * 1e4) / 1e4); };
  top.forEach((k) => addZ(k[0])); plan.forEach((k) => addZ(k[0]));
  if (cab) cab.roof.forEach((k) => addZ(k[0]));
  tubs.forEach((t) => { addZ(t.z0); addZ(t.z1); });
  (cfg.breaks || []).forEach(addZ);
  const ARCH_N = 8;
  for (const zc of zAx) {
    addZ(zc - Ra - 0.004); addZ(zc + Ra + 0.004);
    for (let i = 0; i <= ARCH_N; i++) addZ(zc - Ra * Math.cos((Math.PI * i) / ARCH_N));
  }
  const Z = [...zs].sort((a, b) => a - b);
  const archY = (z) => {
    for (const zc of zAx) { const d = Math.abs(z - zc); if (d <= Ra + 1e-4) return wr + Math.sqrt(Math.max(0, Ra * Ra - d * d)); }
    return null;
  };
  const ring = (z) => {
    const yT = lin(top, z), w = lin(plan, z), aY = archY(z);
    const inArch = aY != null && aY > sill;
    const yLow = inArch ? aY : sill;
    const yC = Math.max(yT - chamfer, yLow + 0.03);
    const yD = Math.min(yC - 0.01, Math.max(sill + rocker, yLow));
    const fl = inArch ? flareW : 0;
    const xE = inArch ? w + fl : w - tuck, yE = Math.min(yLow, yD);
    return {
      z, yT, w, inArch,
      A: [0, yT + crown, z], B: [w * kTop, yT, z], C: [w, yC, z], D: [w + fl, yD, z], E: [xE, yE, z],
      F: [inArch ? wIn : xE, yE, z], G: [inArch ? wIn : xE - 0.02, floor, z], H: [0, floor, z],
    };
  };
  const rings = Z.map(ring);
  const mir = (p) => [-p[0], p[1], p[2]];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i], b = rings[i + 1], zm = (a.z + b.z) / 2;
    const tub = tubs.find((t) => zm > t.z0 && zm < t.z1);
    for (const s of [1, -1]) {
      const m = (p) => (s > 0 ? p : mir(p));
      const q = (buf, p0, p1, col) => buf.quad(m(a[p0]), m(a[p1]), m(b[p1]), m(b[p0]), col);
      if (!tub) q(P, 'A', 'B', tint('top', zm));
      else {
        const wa = Math.min(tub.w, a.B[0] - 0.02), wb = Math.min(tub.w, b.B[0] - 0.02);
        const Ta = [wa, a.yT, a.z], Tb = [wb, b.yT, b.z], Fa = [wa, tub.floor, a.z], Fb = [wb, tub.floor, b.z];
        if (tub.rim === 'trim') D.quad(m(a.B), m(Ta), m(Tb), m(b.B), trim); else P.quad(m(a.B), m(Ta), m(Tb), m(b.B), tint('top', zm));
        D.quad(m(Ta), m(Fa), m(Fb), m(Tb), tub.col);
        D.quad(m(Fa), [0, tub.floor, a.z], [0, tub.floor, b.z], m(Fb), tub.col);
      }
      q(P, 'B', 'C', tint('shoulder', zm));
      q(P, 'C', 'D', tint('side', zm));
      if (cfg.cladding) q(D, 'D', 'E', trim); else q(P, 'D', 'E', cfg.tint ? tint('rocker', zm) : ROCK);
      q(D, 'E', 'F', under); q(D, 'F', 'G', under); q(D, 'G', 'H', under);
    }
  }
  for (const t of tubs) for (const ze of [t.z0, t.z1]) {
    const r = ring(ze), wT = Math.min(t.w, r.B[0] - 0.02);
    D.quad([-wT, t.floor, ze], [wT, t.floor, ze], [wT, r.yT, ze], [-wT, r.yT, ze], t.col);
    P.tri(r.A, r.B, mir(r.B), tint('top', ze));
  }
  for (const r of [rings[0], rings[rings.length - 1]]) {
    const pts = ['A', 'B', 'C', 'D', 'E', 'G', 'H'];
    for (let k = 0; k < pts.length - 1; k++) {
      const p0 = r[pts[k]], p1 = r[pts[k + 1]];
      if (k < 4) P.quad(p0, p1, mir(p1), mir(p0), tint('end', r.z)); else D.quad(p0, p1, mir(p1), mir(p0), under);
    }
  }

  // ---- shared surface helpers for decals and trim
  const sideQuad = (z0, z1, y0, y1, col, o = {}) => {
    const buf = o.buf || D, eps = (o.eps ?? 0.007) + (o.dx || 0);
    for (const s of o.sides || [1, -1]) {
      const xa = s * (lin(plan, z0) + eps), xb = s * (lin(plan, z1) + eps);
      if (s > 0) buf.quad([xb, y0, z1], [xa, y0, z0], [xa, y1, z0], [xb, y1, z1], col, o.uv);
      else buf.quad([xa, y0, z0], [xb, y0, z1], [xb, y1, z1], [xa, y1, z0], col, o.uv);
    }
  };
  const topY = (x, z) => lin(top, z) + crown * (1 - Math.min(1, Math.abs(x) / (lin(plan, z) * kTop)));
  const topQuad = (x0, x1, z0, z1, col, o = {}) => {
    const buf = o.buf || D, eps = o.eps ?? 0.008;
    const zz = [z0, ...Z.filter((z) => z > z0 + 1e-4 && z < z1 - 1e-4), z1];
    const xs = x0 < 0 && x1 > 0 ? [[x0, 0], [0, x1]] : [[x0, x1]];
    for (let i = 0; i < zz.length - 1; i++) for (const [xa, xb] of xs) {
      const za = zz[i], zb = zz[i + 1];
      buf.quad([xa, topY(xa, za) + eps, za], [xb, topY(xb, za) + eps, za], [xb, topY(xb, zb) + eps, zb], [xa, topY(xa, zb) + eps, zb], col);
    }
  };

  // ---- cabin: hollow greenhouse (frames in paint, panes in glass)
  let cabFn = null;
  if (cab) {
    const R = cab.roof, nS = R.length - 1;
    const zc0 = R[0][0], zc1 = R[nS][0];
    const roofMax = Math.max(...R.map((k) => k[1])), beltRef = Math.min(R[0][1], R[nS][1]);
    const tumble = cab.tumble ?? 0.14, inset = cab.inset ?? 0.012;
    const wBelt = (z) => lin(plan, z) * kTop - inset;
    const xAt = (z, y) => wBelt(z) - tumble * clamp01((y - beltRef) / (roofMax - beltRef || 1));
    const roofY = (z) => lin(R, z);
    const baseY = (z) => Math.min(lin(top, z), roofY(z));
    const faces = cab.faces || R.slice(0, nS).map((_, i) => (i === 0 || i === nS - 1 ? 'glass' : 'paint'));
    const tt = cab.t || R.slice(0, nS).map((_, i) => (i === 0 ? 0.08 : i === nS - 1 ? 0.06 : 0.05));
    const beltT = cab.beltT ?? 0.03, pil = cab.pillar ?? 0.06;
    const cabTint = cab.tint || WHITE;
    const roofEmit = (a, b, c, d) => (cab.roofColor ? D.quad(a, b, c, d, hexc(cab.roofColor)) : P.quad(a, b, c, d, cab.roofTint || cabTint));
    const framed = (a, b, c, d, iu, iv0, iv1, kind) => {
      const wid = (dist3(a, b) + dist3(d, c)) / 2, len = (dist3(a, d) + dist3(b, c)) / 2;
      const u0 = iu / wid, u1 = 1 - u0, v0 = iv0 / len, v1 = 1 - iv1 / len;
      const pt = (u, v) => lerp3(lerp3(a, b, u), lerp3(d, c, u), v);
      P.quad(pt(0, 0), pt(1, 0), pt(1, v0), pt(0, v0), cabTint);
      P.quad(pt(0, v1), pt(1, v1), pt(1, 1), pt(0, 1), cabTint);
      P.quad(pt(0, v0), pt(u0, v0), pt(u0, v1), pt(0, v1), cabTint);
      P.quad(pt(u1, v0), pt(1, v0), pt(1, v1), pt(u1, v1), cabTint);
      if (kind === 'glass') G.quad(pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1), WHITE);
    };
    for (let i = 0; i < nS; i++) {
      const [z0, y0] = R[i], [z1, y1] = R[i + 1];
      const x0 = xAt(z0, y0), x1 = xAt(z1, y1);
      const a = [x0, y0, z0], b = [-x0, y0, z0], c = [-x1, y1, z1], d = [x1, y1, z1];
      const f = faces[i];
      if (f === 'none') continue;
      if (f === 'paint') { roofEmit(a, b, c, d); continue; }
      if (f === 'body') { P.quad(a, b, c, d, cabTint); continue; }
      const up = y1 > y0;
      framed(a, b, c, d, pil, up ? beltT + 0.03 : tt[i], up ? tt[i] : beltT + 0.03, f);
    }
    // sides
    const shl = R.slice(0, nS).map((k, i) => { const m = (R[i + 1][1] - k[1]) / (R[i + 1][0] - k[0]); return { m, z: k[0], y: k[1], off: tt[i] * Math.hypot(1, m) }; });
    const lower = (z) => Math.min(baseY(z) + beltT, roofY(z));
    const Uraw = (z) => Math.min(...shl.map((s) => s.y + s.m * (z - s.z) - s.off));
    const U = (z) => Math.max(lower(z), Math.min(Uraw(z), roofY(z)));
    const zset = new Set([zc0, zc1]);
    const addC = (z) => { if (z > zc0 + 1e-4 && z < zc1 - 1e-4) zset.add(Math.round(z * 1e4) / 1e4); };
    R.forEach((k) => addC(k[0])); top.forEach((k) => addC(k[0])); plan.forEach((k) => addC(k[0]));
    for (let i = 0; i < shl.length - 1; i++) {
      const A = shl[i], B = shl[i + 1];
      if (Math.abs(A.m - B.m) > 1e-6) addC(((B.y - B.m * B.z - B.off) - (A.y - A.m * A.z - A.off)) / (A.m - B.m));
    }
    const f0 = (z) => Uraw(z) - lower(z);
    const bis = (za, zb) => { for (let k = 0; k < 40; k++) { const zm = (za + zb) / 2; if ((f0(zm) > 0) === (f0(za) > 0)) za = zm; else zb = zm; } return (za + zb) / 2; };
    const zmid = (zc0 + zc1) / 2;
    if (f0(zc0) < 0 && f0(zmid) > 0) addC(bis(zc0, zmid));
    if (f0(zc1) < 0 && f0(zmid) > 0) addC(bis(zc1, zmid));
    const panesOf = (s) => (Array.isArray(cab.panes) ? cab.panes : cab.panes?.[s > 0 ? 'L' : 'R']) || [];
    for (const s of [1, -1]) panesOf(s).forEach((p) => { addC(p[0]); addC(p[1]); });
    const zl = [...zset].sort((a, b) => a - b);
    for (const s of [1, -1]) {
      const pn = panesOf(s);
      const pt = (z, y) => [s * xAt(z, y), y, z];
      for (let i = 0; i < zl.length - 1; i++) {
        const za = zl[i], zb = zl[i + 1], zm = (za + zb) / 2;
        const band = (buf, g0, g1, col) => {
          const a0 = g0(za), a1 = g1(za), b0 = g0(zb), b1 = g1(zb);
          if (a1 - a0 < 1e-4 && b1 - b0 < 1e-4) return;
          buf.quad(pt(za, a0), pt(zb, b0), pt(zb, b1), pt(za, a1), col);
        };
        band(P, baseY, lower, cabTint);
        const pane = pn.find((p) => zm > p[0] && zm < p[1]);
        if (!pane) band(P, lower, U, cabTint);
        else {
          const lo = (z) => Math.min(U(z), Math.max(lower(z), pane[3] ?? -1e9));
          const hi = (z) => Math.max(lo(z), Math.min(U(z), pane[4] ?? 1e9));
          band(P, lower, lo, cabTint);
          if ((pane[2] || 'glass') === 'glass') band(G, lo, hi, WHITE);
          band(P, hi, U, cabTint);
        }
        band(P, U, roofY, cabTint);
      }
    }
    const cabQuad = (z0, z1, y0, y1, col, o = {}) => {
      const buf = o.buf || D, eps = o.eps ?? 0.008;
      for (const s of o.sides || [1, -1]) {
        const p = (z, y) => [s * (xAt(z, y) + eps), y, z];
        if (s > 0) buf.quad(p(z1, y0), p(z0, y0), p(z0, y1), p(z1, y1), col, o.uv);
        else buf.quad(p(z0, y0), p(z1, y0), p(z1, y1), p(z0, y1), col, o.uv);
      }
    };
    /** Decal/trim on the roof, readable from behind the vehicle. */
    const roofQuad = (x0, x1, z0, z1, col, o = {}) => {
      const eps = o.eps ?? 0.01, buf = o.buf || D;
      buf.quad([x1, roofY(z0) + eps, z0], [x0, roofY(z0) + eps, z0], [x0, roofY(z1) + eps, z1], [x1, roofY(z1) + eps, z1], col, o.uv);
    };
    cabFn = { xAt, roofY, wBelt, cabQuad, roofQuad, R, zc0, zc1, roofMax };
  }

  // ---- lamps, bumpers, plates
  const lamp = (tag, shape, x, y, z, w, h, dir, o = {}) => {
    const col = o.col || LENS[tag];
    for (const s of o.single ? [1] : [1, -1]) {
      const cx = s * x;
      if (shape === 'round') {
        if (!o.noBezel) D.geo(PRIM.disc8, hexc(o.bezel || C.chrome), M(cx, y, z + dir * 0.012, 0, dir > 0 ? 0 : Math.PI, 0, w / 2 + 0.022, w / 2 + 0.022, 0.05));
        D.tag(tag, () => D.geo(PRIM.disc8, col, M(cx, y, z + dir * 0.03, 0, dir > 0 ? 0 : Math.PI, 0, w / 2, w / 2, 0.05)));
      } else {
        const dep = o.depth ?? 0.05;
        if (!o.noBezel) D.box(cx, y, z + dir * 0.012, w + 0.04, h + 0.04, 0.05, hexc(o.bezel || C.dark));
        D.tag(tag, () => D.box(cx, y, z + dir * (dep / 2 + 0.005), w, h, dep, col));
      }
    }
  };
  const bumper = (dir, o = {}) => {
    const ze = dir > 0 ? zf : zr, hw = lin(plan, ze) + (o.over ?? 0.03), dep = o.depth ?? 0.08;
    const y0 = o.y0 ?? sill - 0.03, y1 = o.y1 ?? sill + 0.19, ch = o.chamfer ?? 0.07;
    const zi = ze - dir * 0.08, zo = ze + dir * dep;
    const pl = [[-hw, zi], [hw, zi], [hw, zo - dir * ch], [hw - ch, zo], [-hw + ch, zo], [-hw, zo - dir * ch]];
    if (o.paint) P.prism(pl, y0, y1, o.tint || WHITE); else D.prism(pl, y0, y1, hexc(o.color || C.trim));
    return { zo, y0, y1 };
  };
  const plate = (dir, y, z, x = 0) => {
    const hw = 0.23, hh = 0.076;
    D.box(x, y, z - dir * 0.012, hw * 2 + 0.03, hh * 2 + 0.03, 0.02, dark);
    D.plates.push(D.n);
    const zz = z + dir * 0.004;
    if (dir > 0) D.quad([x - hw, y - hh, zz], [x + hw, y - hh, zz], [x + hw, y + hh, zz], [x - hw, y + hh, zz], WHITE, UVR.plates[0]);
    else D.quad([x + hw, y - hh, zz], [x - hw, y - hh, zz], [x - hw, y + hh, zz], [x + hw, y + hh, zz], WHITE, UVR.plates[0]);
  };

  const fr = cfg.front || {}, rr = cfg.rear || {};
  const fb = bumper(1, fr.bumper), rb = bumper(-1, rr.bumper);
  const fy = lin(top, zf), ry = lin(top, zr);
  if (fr.grille !== false) {
    const g = fr.grille || {}, gw = g.w ?? 0.7, gh = g.h ?? 0.14, gy = g.y ?? fy - 0.22, n = g.slats ?? 2;
    D.box(0, gy, zf + 0.01, gw, gh, 0.04, hexc('#121418'));
    for (let k = 1; k <= n; k++) D.box(0, gy - gh / 2 + (k * gh) / (n + 1), zf + 0.03, gw - 0.05, 0.02, 0.014, hexc(g.slat || C.steel));
    if (g.badge !== false) D.geo(PRIM.disc8, hexc('#F7C531'), M(0, g.badgeY ?? gy, zf + 0.04, 0, 0, 0, 0.05, 0.05, 0.02));
  }
  {
    const h = { shape: 'rect', w: 0.3, h: 0.13, ...(fr.lamp || {}) };
    const lx = h.x ?? lin(plan, zf) - h.w / 2 - 0.05, ly = h.y ?? fy - 0.2;
    lamp('head', h.shape, lx, ly, zf, h.w, h.h, 1, h);
    if (h.twin) lamp('head', h.shape, lx - h.w - 0.05, ly, zf, h.w * (h.twinScale ?? 1), h.h, 1, h);
    if (h.indicator !== false) lamp('indicator', 'rect', h.ix ?? lx, h.iy ?? ly - h.h / 2 - 0.07, zf, h.iw ?? 0.16, 0.045, 1, { noBezel: true, depth: 0.02 });
    plate(1, fr.plateY ?? (fb.y0 + fb.y1) / 2, fb.zo, 0);
  }
  {
    const t = { shape: 'rect', w: 0.28, h: 0.12, ...(rr.lamp || {}) };
    const tx = t.x ?? lin(plan, zr) - t.w / 2 - 0.05, ty = t.y ?? ry - 0.2;
    lamp('tail', t.shape, tx, ty, zr, t.w, t.h, -1, t);
    if (t.twin) lamp('tail', t.shape, tx - t.w - 0.04, ty, zr, t.w, t.h, -1, t);
    if (t.reverse !== false) lamp('reverse', 'rect', t.rx ?? tx - (t.twin ? 2 : 1) * (t.w / 2 + 0.07) - (t.twin ? t.w / 2 : 0), t.ry ?? ty, zr, t.rw ?? 0.09, t.rh ?? Math.min(t.h, 0.08), -1, { noBezel: true });
    if (rr.plateY !== null) plate(-1, rr.plateY ?? ty - 0.02, rr.plateOnBumper ? rb.zo : zr - 0.012, 0);
    if (rr.exhaust !== false) {
      const ex = rr.exhaustX ?? -lin(plan, zr) * 0.55;
      for (const x of rr.twinExhaust ? [ex, -ex] : [ex]) D.geo(PRIM.cyl6, hexc(C.steel), M(x, sill - 0.03, zr - 0.03, Math.PI / 2, 0, 0, 0.045, 0.24, 0.045));
    }
  }

  // ---- mirrors, door seams, handles
  if (cab && cfg.mirrors !== false) {
    const mz = cfg.mirrorZ ?? cabFn.zc1 - 0.14, my = lin(top, mz) + 0.1, mx = cabFn.wBelt(mz);
    for (const s of [1, -1]) {
      D.box(s * (mx + 0.03), my - 0.03, mz, 0.1, 0.03, 0.05, trim);
      if (cfg.mirrorPaint === false) D.box(s * (mx + 0.13), my, mz, 0.16, 0.11, 0.07, trim, { tx: 0.8 });
      else P.box(s * (mx + 0.13), my, mz, 0.16, 0.11, 0.07, WHITE, { tx: 0.8 });
      D.quad([s * (mx + 0.06), my - 0.04, mz - 0.037], [s * (mx + 0.2), my - 0.04, mz - 0.037], [s * (mx + 0.19), my + 0.04, mz - 0.037], [s * (mx + 0.07), my + 0.04, mz - 0.037], hexc('#9fb3bf'));
    }
  }
  for (const dz of cfg.seams || []) {
    const yA = sill + rocker * 0.5, yB = lin(top, dz) - chamfer;
    sideQuad(dz - 0.007, dz + 0.007, yA, yB, dark, { eps: 0.004, sides: cfg.seamSides });
  }
  for (const h of cfg.handles || []) sideQuad(h - 0.07, h + 0.07, lin(top, h) - chamfer - 0.1, lin(top, h) - chamfer - 0.06, hexc(cfg.handleColor || C.chrome), { eps: 0.012 });
  if (cfg.archTrim) {
    for (const zc of zAx) for (const s of [1, -1]) for (let i = 0; i < ARCH_N; i++) {
      const a0 = (Math.PI * i) / ARCH_N, a1 = (Math.PI * (i + 1)) / ARCH_N, r0 = Ra - 0.005, r1 = Ra + 0.075;
      const p = (r, a) => { const z = zc - r * Math.cos(a); return [s * (lin(plan, Math.max(zr, Math.min(zf, z))) + flareW + 0.012), wr + r * Math.sin(a), z]; };
      D.quad(p(r0, a0), p(r1, a0), p(r1, a1), p(r0, a1), trim);
    }
  }

  // ---- interior
  const seats = [], inter = cfg.interior || {};
  const seatCol = hexc(inter.color || C.tan), seatCol2 = hexc(inter.accent || C.charcoal);
  const addSeat = (x, hip, z, wid = 0.46) => {
    D.box(x, hip - 0.16, z + 0.06, wid, 0.12, 0.46, seatCol);
    D.box(x, hip + 0.17, z - 0.22, wid - 0.04, 0.58, 0.11, seatCol, { rx: -0.16, tx: 0.9 });
    D.box(x, hip + 0.53, z - 0.3, Math.min(0.26, wid * 0.6), 0.15, 0.09, seatCol2);
  };
  for (const row of cfg.seatRows || []) {
    for (const x of row.xs) {
      if (!row.bench) addSeat(x, row.hip, row.z, row.w);
      seats.push({ position: new THREE.Vector3(x, row.hip, row.z) });
    }
    if (row.bench) {
      const xw = Math.abs(row.xs[0]) * 2 + 0.5;
      D.box(0, row.hip - 0.16, row.z + 0.06, xw, 0.12, 0.46, seatCol);
      D.box(0, row.hip + 0.17, row.z - 0.22, xw, 0.58, 0.11, seatCol, { rx: -0.16 });
    }
  }
  const drv = cfg.seatRows?.[0];
  const pose = { kind: 'wheel', wheel: [0, 0.31, 0.43], radius: 0.17, tilt: 0.42, feet: [[0.11, -0.24, 0.6], [-0.11, -0.24, 0.6]], recline: 0.14, ...(cfg.pose || {}) };
  if (drv) {
    const x = drv.xs[0], hip = drv.hip, z = drv.z, R = pose.radius;
    const wc = [x + pose.wheel[0], hip + pose.wheel[1], z + pose.wheel[2]];
    D.geo(PRIM.torus, dark, M(wc[0], wc[1], wc[2], pose.tilt, 0, 0, R, R, R));
    D.box(wc[0], wc[1], wc[2], R * 1.9, 0.035, 0.03, hexc(C.charcoal), { rx: pose.tilt });
    D.tube(wc, [wc[0], wc[1] - 0.16 * Math.cos(pose.tilt) - 0.02, wc[2] + 0.22], 0.03, dark);
    if (inter.dash !== false) {
      const tub = tubs[0], dz = inter.dashZ ?? (tub ? tub.z1 - 0.17 : z + 0.75), dy = inter.dashY ?? lin(top, dz) - 0.11, dw = inter.dashW ?? (tub ? tub.w * 2 : 1.2);
      D.box(0, dy, dz, dw, 0.2, 0.34, hexc(inter.dashColor || C.charcoal), { tz: 0.8, shz: 0.03 });
      D.box(x, dy + 0.12, dz - 0.04, 0.34, 0.07, 0.2, dark, { tx: 0.8, tz: 0.7 });
    }
  }
  seats.forEach((s, i) => { s.pose = i === 0 ? pose : { kind: 'passenger', feet: pose.feet, recline: pose.recline }; });

  const ctx = { spec, cfg, P, D, G, L, W, wr, zf, zr, zAx, Ra, sill, floor, chamfer, kTop, plan, top, trim, dark, lamp, sideQuad, topQuad, topY, plate, cab: cabFn, addSeat, seats, fb, rb, hx, tw };
  if (cfg.extras) cfg.extras(ctx);

  const doorX = W / 2 + 0.75;
  const doors = cfg.doors ? cfg.doors.map((d) => ({ exit: new THREE.Vector3(d[0], 0, d[1]) }))
    : seats.map((s) => ({ exit: new THREE.Vector3(Math.sign(s.position.x || 1) * doorX, 0, s.position.z) }));
  return {
    type, spec, P, D, G, seats, doors, pose, tw,
    wheels: [[hx, wr, zAx[0]], [-hx, wr, zAx[0]], [hx, wr, zAx[1]], [-hx, wr, zAx[1]]],
    beam: { zf: L / 2, zr: -L / 2, hw: W / 2, siren: type === 'police' },
  };
}

// ───────────────────────────────────────────────────────────── per-type shapes
const sedanBase = (o = {}) => ({
  tyreW: 0.24,
  top: [[-2.22, 0.88], [-1.98, 0.95], [-1.25, 0.97], [0.95, 0.96], [1.7, 0.88], [2.22, 0.78]],
  plan: [[-2.22, 0.8], [-1.9, 0.92], [1.6, 0.92], [2.22, 0.79]],
  cabin: { roof: [[-1.4, 0.97], [-0.78, 1.42], [0.28, 1.45], [1.02, 0.96]], tumble: 0.15, panes: [[-1.2, -0.38], [-0.3, 0.9]], t: [0.1, 0.05, 0.06] },
  tubs: [{ z0: -1.3, z1: 0.98, floor: 0.27 }],
  seatRows: [{ z: -0.02, hip: 0.49, xs: [0.36, -0.36] }, { z: -0.92, hip: 0.51, xs: [-0.36, 0.36], bench: true }],
  seams: [0.92, -0.34, -1.12], handles: [-0.2, -1.0],
  front: { lamp: { w: 0.34, h: 0.12, y: 0.66 }, grille: { w: 0.78, h: 0.13, y: 0.65, slats: 3 } },
  rear: { lamp: { w: 0.36, h: 0.11, y: 0.72 }, plateY: 0.56 },
  ...o,
});

const CFG = {
  hatchback: () => ({
    tyreW: 0.22, axleShift: 0.03, rockerTint: 0.78,
    top: [[-1.845, 0.9], [-1.62, 0.96], [0.82, 0.97], [1.45, 0.89], [1.845, 0.77]],
    plan: [[-1.845, 0.76], [-1.55, 0.87], [1.25, 0.87], [1.845, 0.74]],
    cabin: { roof: [[-1.8, 0.95], [-1.44, 1.46], [0.12, 1.5], [0.9, 0.97]], tumble: 0.13, panes: [[-1.34, -0.38], [-0.3, 0.8]], t: [0.07, 0.05, 0.06] },
    tubs: [{ z0: -1.66, z1: 0.86, floor: 0.28 }],
    seatRows: [{ z: -0.08, hip: 0.5, xs: [0.34, -0.34] }, { z: -0.95, hip: 0.52, xs: [-0.34, 0.34], bench: true }],
    interior: { color: C.cream },
    seams: [0.8, -0.34], handles: [-0.2],
    front: { lamp: { shape: 'round', w: 0.24, y: 0.63, x: 0.52, iy: 0.47, ix: 0.52 }, grille: { w: 0.42, h: 0.09, y: 0.6, slats: 1 } },
    rear: { lamp: { w: 0.16, h: 0.26, y: 0.78, x: 0.62, rw: 0.07, rh: 0.07, ry: 0.69, rx: 0.47 }, plateY: 0.62 },
    extras({ P, D, cab }) {
      P.box(0, cab.roofY(-1.44) + 0.012, -1.5, 1.16, 0.035, 0.22, WHITE, { rx: -0.12 });                    // roof spoiler lip
      D.tube([0, 1.02, -1.83], [0.26, 1.04, -1.815], 0.012, hexc(C.dark));                                  // rear wiper
    },
  }),
  sedan: () => sedanBase({ interior: { color: C.tan } }),
  taxi: () => sedanBase({
    interior: { color: C.charcoal, accent: C.tan },
    extras({ D, cab, sideQuad, top, chamfer }) {
      const ry = cab.roofY(-0.25);
      D.box(0, ry + 0.035, -0.25, 0.62, 0.05, 0.22, hexc(C.dark));
      D.tag('sign', () => {
        D.box(0, ry + 0.14, -0.25, 0.54, 0.17, 0.15, hexc('#FFE9A6'), { tx: 0.9 });
        const y0 = ry + 0.065, y1 = ry + 0.215;
        D.quad([-0.25, y0, -0.172], [0.25, y0, -0.172], [0.23, y1, -0.172], [-0.23, y1, -0.172], WHITE, UVR.taxiSign);
        D.quad([0.25, y0, -0.328], [-0.25, y0, -0.328], [-0.23, y1, -0.328], [0.23, y1, -0.328], WHITE, UVR.taxiSign);
      });
      const yc = lin(top, 0) - chamfer;                                                                    // checker belt
      for (let z = -1.5; z < 1.49; z += 0.6) sideQuad(z, z + 0.6, yc - 0.19, yc - 0.04, WHITE, { uv: UVR.checker });
      sideQuad(0.02, 0.5, 0.36, 0.84 - 0.06, WHITE, { uv: UVR.cabRoundel, eps: 0.009 });
    },
  }),
  police: () => ({
    tyreW: 0.26,
    top: [[-2.32, 0.9], [-2.05, 0.97], [-1.3, 0.99], [1.0, 0.98], [1.78, 0.9], [2.32, 0.8]],
    plan: [[-2.32, 0.83], [-1.98, 0.95], [1.66, 0.95], [2.32, 0.82]],
    cabin: { roof: [[-1.46, 0.99], [-0.82, 1.44], [0.3, 1.47], [1.06, 0.98]], tumble: 0.15, panes: [[-1.25, -0.4], [-0.32, 0.94]], t: [0.1, 0.05, 0.06] },
    tubs: [{ z0: -1.36, z1: 1.02, floor: 0.28 }],
    seatRows: [{ z: 0.0, hip: 0.5, xs: [0.37, -0.37] }, { z: -0.95, hip: 0.52, xs: [-0.37, 0.37], bench: true }],
    interior: { color: C.charcoal, accent: '#2757C9' },
    seams: [0.96, -0.36, -1.16], handles: [-0.22, -1.04], handleColor: C.dark,
    front: { lamp: { w: 0.34, h: 0.12, y: 0.68 }, grille: { w: 0.8, h: 0.14, y: 0.67, slats: 2, slat: C.dark, badge: false }, bumper: { color: C.dark, depth: 0.08 } },
    rear: { lamp: { w: 0.4, h: 0.11, y: 0.74 }, plateY: 0.58, twinExhaust: true },
    extras({ D, cab, sideQuad, topQuad, zf, zr, zAx, Ra, top, fb }) {
      const cobalt = hexc('#2757C9'), dk = hexc(C.dark);
      // side band with lettering between the wheel arches, plain band over the rear quarter
      const zA = zAx[1] + Ra + 0.07, zB = zAx[0] - Ra - 0.07;
      sideQuad(zA, zB, 0.4, 0.4 + (zB - zA) * (96 / 944), WHITE, { uv: UVR.patrolText });
      const bh = 0.4 + (zB - zA) * (96 / 944);
      sideQuad(zr + 0.02, zAx[1] - Ra - 0.07, bh - 0.12, bh, WHITE, { uv: UVR.patrolPlain });
      sideQuad(zAx[0] + Ra + 0.07, zf - 0.02, bh - 0.12, bh, WHITE, { uv: UVR.patrolPlain });
      sideQuad(0.1, 0.5, bh + 0.04, bh + 0.04 + 0.4 * 0.9, WHITE, { uv: UVR.shield, eps: 0.009 });
      topQuad(-0.62, 0.62, 1.12, zf - 0.03, cobalt);                                                        // bonnet
      topQuad(-0.66, 0.66, zr + 0.05, -1.52, cobalt);                                                       // boot lid
      cab.roofQuad(-0.3, 0.3, -0.72, -0.12, WHITE, { uv: UVR.roofNum });
      // lightbar
      const ry = cab.roofY(0.1), bz = 0.1;
      D.box(0, ry + 0.03, bz, 1.16, 0.045, 0.26, dk);
      for (const x of [-0.42, 0.42]) D.box(x, ry + 0.02, bz, 0.06, 0.05, 0.3, dk);
      D.tag('sirenA', () => D.box(0.33, ry + 0.105, bz, 0.46, 0.11, 0.2, LENS.sirenA, { tx: 0.92, tz: 0.8 }));
      D.tag('sirenB', () => D.box(-0.33, ry + 0.105, bz, 0.46, 0.11, 0.2, LENS.sirenB, { tx: 0.92, tz: 0.8 }));
      D.box(0, ry + 0.1, bz, 0.16, 0.1, 0.2, hexc('#e8e6de'), { tz: 0.8 });
      // push bar
      const z = fb.zo + 0.05;
      for (const x of [-0.34, 0.34]) D.box(x, 0.5, z, 0.07, 0.5, 0.06, dk);
      for (const y of [0.42, 0.62]) D.tube([-0.5, y, z], [0.5, y, z], 0.03, dk);
      // A-pillar spotlight + whip aerial
      D.geo(PRIM.disc8, hexc(C.chrome), M(0.86, lin(top, 0.92) + 0.14, 0.92, 0, 0, 0, 0.06, 0.06, 0.09));
      D.tube([-0.5, 1.0, -1.9], [-0.5, 1.75, -2.0], 0.008, dk, 6);
    },
  }),
  coupe: () => ({
    tyreW: 0.26, flare: 0.035, rockerTint: 0.7, crown: 0.035,
    top: [[-2.07, 0.86], [-1.75, 0.93], [0.62, 0.9], [1.35, 0.86], [2.07, 0.68]],
    plan: [[-2.07, 0.8], [-1.7, 0.93], [1.5, 0.93], [2.07, 0.78]],
    cabin: { roof: [[-1.72, 0.93], [-0.62, 1.26], [0.02, 1.29], [0.72, 0.9]], tumble: 0.2, panes: [[-1.5, 0.6]], t: [0.07, 0.05, 0.06] },
    tubs: [{ z0: -1.0, z1: 0.68, floor: 0.2 }],
    seatRows: [{ z: -0.32, hip: 0.4, xs: [0.36, -0.36] }],
    interior: { color: C.oxblood }, pose: { wheel: [0, 0.3, 0.45], feet: [[0.11, -0.16, 0.66], [-0.11, -0.16, 0.66]], recline: 0.26 },
    seams: [0.62, -0.5], handles: [-0.36],
    front: { lamp: { w: 0.36, h: 0.07, y: 0.6, iy: 0.45, iw: 0.2 }, grille: { w: 0.9, h: 0.1, y: 0.43, slats: 1, badgeY: 0.6 }, bumper: { paint: true, y1: 0.36, depth: 0.08 } },
    rear: { lamp: { w: 0.5, h: 0.06, y: 0.78, reverse: false }, plateY: 0.6, twinExhaust: true, bumper: { paint: true, y1: 0.4 } },
    extras({ P, D, lamp, zr, zf, sill }) {
      D.tag('tail', () => D.box(0, 0.78, zr - 0.03, 0.62, 0.035, 0.04, LENS.tail));                           // full-width light bar
      lamp('reverse', 'rect', 0.3, 0.48, zr, 0.1, 0.05, -1, { noBezel: true });
      P.box(0, 0.955, zr + 0.11, 1.46, 0.035, 0.2, WHITE, { rx: 0.1 });                                      // lip spoiler
      D.box(0, sill + 0.0, zf + 0.06, 1.4, 0.04, 0.1, hexc(C.dark));                                         // splitter
      D.box(0, sill + 0.02, zr - 0.05, 1.2, 0.08, 0.08, hexc(C.dark));                                       // diffuser
    },
  }),
  roadster: () => ({
    tyreW: 0.24, flare: 0.03, rockerTint: 0.74, crown: 0.04, kTop: 0.86,
    top: [[-1.895, 0.74], [-1.6, 0.84], [-0.62, 0.86], [0.58, 0.84], [1.25, 0.82], [1.895, 0.64]],
    plan: [[-1.895, 0.72], [-1.5, 0.89], [1.3, 0.89], [1.895, 0.72]],
    cabin: { roof: [[0.3, 1.17], [0.66, 0.84]], tumble: 0.08, panes: [[0.3, 0.66]], t: [0.045], pillar: 0.05, beltT: 0.02 },
    tubs: [{ z0: -0.62, z1: 0.62, floor: 0.22, rim: 'trim' }],
    seatRows: [{ z: -0.3, hip: 0.42, xs: [0.34, -0.34] }],
    interior: { color: C.tan, dashColor: C.tan }, pose: { wheel: [0, 0.3, 0.45], feet: [[0.11, -0.16, 0.64], [-0.11, -0.16, 0.64]], recline: 0.22 },
    seams: [0.58, -0.56], handles: [-0.42], mirrorZ: 0.5,
    front: { lamp: { shape: 'round', w: 0.22, y: 0.62, x: 0.6, iy: 0.44, ix: 0.56, iw: 0.14 }, grille: { w: 0.56, h: 0.11, y: 0.44, slats: 0 }, bumper: { paint: true, y1: 0.36 } },
    rear: { lamp: { shape: 'round', w: 0.15, y: 0.64, x: 0.62, twin: false, rx: 0.42, ry: 0.64, rw: 0.08 }, plateY: 0.5, twinExhaust: true, bumper: { paint: true, y1: 0.4 } },
    extras({ P, D, topY }) {
      for (const s of [1, -1]) {                                                                             // headrest fairings + roll hoops
        const x = s * 0.34;
        P.box(x, topY(x, -0.9) + 0.06, -0.98, 0.4, 0.15, 0.72, WHITE, { tx: 0.55, tz: 0.3, shz: 0.22 });
        const y = topY(x, -0.62) - 0.02, ch = hexc(C.chrome);
        D.tube([x - 0.13, y, -0.62], [x - 0.09, y + 0.15, -0.62], 0.02, ch);
        D.tube([x + 0.13, y, -0.62], [x + 0.09, y + 0.15, -0.62], 0.02, ch);
        D.tube([x - 0.1, y + 0.15, -0.62], [x + 0.1, y + 0.15, -0.62], 0.02, ch);
      }
      D.box(0, 0.5, -0.1, 0.16, 0.5, 1.1, hexc(C.charcoal));                                                 // centre tunnel
    },
  }),
  muscle: () => ({
    tyreW: 0.3, flare: 0.045, archGap: 0.07, rockerTint: 0.7, chamfer: 0.07, kTop: 0.9,
    top: [[-2.39, 0.86], [-2.05, 0.95], [-1.15, 0.96], [0.42, 0.93], [1.6, 0.92], [2.39, 0.8]],
    plan: [[-2.39, 0.86], [-2.0, 0.98], [1.9, 0.98], [2.39, 0.88]],
    cabin: { roof: [[-1.55, 0.96], [-0.78, 1.31], [-0.12, 1.33], [0.52, 0.93]], tumble: 0.2, panes: [[-1.3, 0.4]], t: [0.16, 0.05, 0.06] },
    tubs: [{ z0: -0.98, z1: 0.48, floor: 0.2 }],
    seatRows: [{ z: -0.42, hip: 0.4, xs: [0.38, -0.38] }],
    interior: { color: C.charcoal, accent: C.oxblood }, pose: { wheel: [0, 0.31, 0.44], feet: [[0.11, -0.16, 0.66], [-0.11, -0.16, 0.66]], recline: 0.22 },
    seams: [0.44, -0.62], handles: [-0.48],
    front: { lamp: { shape: 'round', w: 0.17, y: 0.63, x: 0.72, twin: true, indicator: false }, grille: { w: 1.02, h: 0.17, y: 0.63, slats: 1, slat: C.dark, badge: false }, bumper: { color: C.chrome, y0: 0.3, y1: 0.46, depth: 0.08 } },
    rear: { lamp: { w: 0.16, h: 0.1, y: 0.74, x: 0.74, twin: true, reverse: false }, plateY: 0.56, twinExhaust: true, exhaustX: -0.62, bumper: { color: C.chrome, y0: 0.32, y1: 0.46 } },
    extras({ P, D, topQuad, cab, zf, zr, lamp, topY }) {
      const stripe = hexc('#F6EFE2');
      for (const s of [1, -1]) {                                                                             // twin racing stripes
        topQuad(s * 0.08, s * 0.3, 0.55, zf - 0.02, stripe); topQuad(s * 0.08, s * 0.3, zr + 0.02, -1.58, stripe);
        for (let i = 0; i < cab.R.length - 1; i++) {
          if (i !== 1) continue;
          cab.roofQuad(s > 0 ? 0.08 : -0.3, s > 0 ? 0.3 : -0.08, cab.R[i][0] + 0.02, cab.R[i + 1][0] - 0.02, stripe);
        }
      }
      D.box(0, topY(0, 1.25) + 0.05, 1.25, 0.52, 0.1, 0.6, hexc(C.dark), { tx: 0.8, tz: 0.7, shz: -0.06 });     // hood scoop
      P.box(0, 1.06, zr + 0.13, 1.7, 0.04, 0.24, WHITE, { rx: 0.14 });                                        // ducktail wing
      for (const s of [1, -1]) P.box(s * 0.78, 1.0, zr + 0.14, 0.06, 0.1, 0.2, WHITE);
      lamp('reverse', 'rect', 0.34, 0.58, zr, 0.09, 0.05, -1, { noBezel: true });
      lamp('indicator', 'rect', 0.74, 0.47, zf, 0.16, 0.04, 1, { noBezel: true });
      for (const s of [1, -1]) D.tube([s * 0.92, 0.25, -0.9], [s * 0.92, 0.25, 0.4], 0.045, hexc(C.steel));    // side pipes
    },
  }),
  suv: () => ({
    tyreW: 0.28, archGap: 0.09, flare: 0.04, cladding: true, archTrim: true, sill: 0.36, floor: 0.32, rocker: 0.16, chamfer: 0.09,
    top: [[-2.27, 1.1], [-2.0, 1.14], [1.02, 1.15], [1.75, 1.1], [2.27, 1.0]],
    plan: [[-2.27, 0.9], [-2.0, 1.0], [1.75, 1.0], [2.27, 0.9]],
    cabin: { roof: [[-2.2, 1.14], [-1.98, 1.8], [0.3, 1.83], [1.06, 1.15]], tumble: 0.13, panes: [[-1.86, -1.2], [-1.1, -0.28], [-0.2, 0.95]], t: [0.07, 0.06, 0.07] },
    tubs: [{ z0: -2.05, z1: 1.02, floor: 0.56 }],
    seatRows: [{ z: 0.02, hip: 0.78, xs: [0.4, -0.4] }, { z: -0.95, hip: 0.8, xs: [-0.4, 0.4], bench: true }],
    interior: { color: C.tan }, pose: { wheel: [0, 0.3, 0.42], tilt: 0.5, feet: [[0.11, -0.3, 0.55], [-0.11, -0.3, 0.55]], recline: 0.1 },
    seams: [0.98, -0.24, -1.16], handles: [-0.1, -1.0], handleColor: C.dark, mirrorPaint: false,
    front: { lamp: { w: 0.3, h: 0.16, y: 0.86 }, grille: { w: 0.94, h: 0.2, y: 0.84, slats: 3, slat: C.trim }, bumper: { y0: 0.34, y1: 0.66, depth: 0.08 } },
    rear: { lamp: { w: 0.14, h: 0.34, y: 0.98, x: 0.86, rx: 0.86, ry: 0.74, rw: 0.14, rh: 0.06 }, plateY: 0.6, plateOnBumper: true, bumper: { y0: 0.34, y1: 0.7 } },
    extras({ D, cab, zr, trim, fb }) {
      const ry = cab.roofY(-0.8);
      for (const s of [1, -1]) {                                                                             // roof rails
        D.tube([s * 0.7, ry + 0.07, -1.75], [s * 0.7, ry + 0.085, 0.1], 0.025, trim);
        for (const z of [-1.7, -0.8, 0.05]) D.box(s * 0.7, ry + 0.035, z, 0.05, 0.07, 0.08, trim);
      }
      for (const z of [-1.3, -0.3]) D.tube([-0.7, ry + 0.08, z], [0.7, ry + 0.08, z], 0.02, trim);
      // spare wheel on the tailgate
      const sp = new THREE.Matrix4().makeRotationY(Math.PI / 2).premultiply(M(0, 1.02, zr - 0.13, 0, 0, 0, 0.38, 0.38, 0.2));
      D.geo(wheelGeometry(), hexc(C.tyre), sp);
      D.geo(PRIM.disc8, hexc('#F6EFE2'), M(0, 1.02, zr - 0.2, 0, Math.PI, 0, 0.2, 0.2, 0.05));
      D.box(0, 0.42, fb.zo + 0.01, 0.9, 0.12, 0.04, hexc(C.steel));                                           // skid plate
    },
  }),
  pickup: () => ({
    tyreW: 0.28, archGap: 0.09, flare: 0.04, archTrim: true, sill: 0.38, floor: 0.34, rocker: 0.14, chamfer: 0.07, kTop: 0.9, rockerTint: 0.72,
    top: [[-2.57, 1.1], [1.32, 1.12], [2.0, 1.08], [2.57, 0.98]],
    plan: [[-2.57, 0.97], [1.95, 1.0], [2.57, 0.9]],
    cabin: { roof: [[-0.44, 1.11], [-0.36, 1.8], [0.62, 1.82], [1.36, 1.12]], tumble: 0.12, panes: [[-0.26, 1.25]], t: [0.07, 0.06, 0.07], pillar: 0.1 },
    tubs: [{ z0: -0.36, z1: 1.32, floor: 0.58 }, { z0: -2.48, z1: -0.52, floor: 0.74, color: '#33373e' }],
    seatRows: [{ z: 0.32, hip: 0.8, xs: [0.4, -0.4] }],
    interior: { color: C.charcoal, accent: C.tan }, pose: { wheel: [0, 0.3, 0.42], tilt: 0.5, feet: [[0.11, -0.3, 0.55], [-0.11, -0.3, 0.55]], recline: 0.08 },
    seams: [1.28, 0.08, -0.5], handles: [0.22], handleColor: C.dark, mirrorPaint: false,
    front: { lamp: { w: 0.24, h: 0.2, y: 0.84 }, grille: { w: 1.04, h: 0.24, y: 0.83, slats: 2, slat: C.chrome }, bumper: { color: C.chrome, y0: 0.4, y1: 0.62, depth: 0.08 } },
    rear: { lamp: { w: 0.1, h: 0.3, y: 0.9, x: 0.9, rx: 0.9, ry: 0.7, rw: 0.1, rh: 0.05 }, plateY: 0.52, plateOnBumper: true, bumper: { color: C.chrome, y0: 0.42, y1: 0.62 } },
    extras({ D, P, zr, trim, top, dark }) {
      D.quad([0.6, 0.72, zr - 0.006], [-0.6, 0.72, zr - 0.006], [-0.6, 0.92, zr - 0.006], [0.6, 0.92, zr - 0.006], WHITE, UVR.tailgate);
      for (const s of [1, -1]) D.box(s * 0.84, 1.125, -1.5, 0.16, 0.03, 1.96, trim);                          // bed rail caps
      for (const z of [-2.1, -1.5, -0.9]) D.box(0, 0.75, z, 1.2, 0.02, 0.06, hexc('#4a4f58'));                 // bed ribs
      // sports bar behind the cab
      for (const s of [1, -1]) { D.tube([s * 0.8, 1.12, -0.62], [s * 0.74, 1.62, -0.56], 0.035, dark); D.tube([s * 0.8, 1.12, -1.0], [s * 0.74, 1.62, -0.56], 0.03, dark); }
      D.tube([-0.74, 1.62, -0.56], [0.74, 1.62, -0.56], 0.035, dark);
    },
  }),
  van: () => ({
    tyreW: 0.26, archGap: 0.075, sill: 0.32, floor: 0.28, rocker: 0.2, chamfer: 0.05, kTop: 0.94, rockerTint: 0.78,
    top: [[-2.42, 1.08], [1.6, 1.1], [2.12, 1.0], [2.42, 0.9]],
    plan: [[-2.42, 0.96], [-2.2, 1.0], [1.9, 1.0], [2.42, 0.9]],
    cabin: { roof: [[-2.4, 1.08], [-2.34, 2.13], [1.12, 2.17], [1.38, 2.02], [1.9, 1.1]], tumble: 0.1, faces: ['paint', 'paint', 'paint', 'glass'], panes: [[0.56, 1.72, 'glass', 1.2, 1.86]], t: [0.07, 0.06, 0.06, 0.07], pillar: 0.09 },
    tubs: [{ z0: 0.3, z1: 1.72, floor: 0.64 }],
    seatRows: [{ z: 0.72, hip: 0.86, xs: [0.44, -0.44] }],
    interior: { color: C.charcoal }, pose: { wheel: [0, 0.27, 0.4], tilt: 0.75, radius: 0.19, feet: [[0.11, -0.4, 0.42], [-0.11, -0.4, 0.42]], recline: 0.04 },
    seams: [1.7, 0.5, -0.9], seamSides: [1, -1], handles: [0.64], handleColor: C.dark, mirrorPaint: false, mirrorZ: 1.6,
    front: { lamp: { w: 0.26, h: 0.16, y: 0.76 }, grille: { w: 0.9, h: 0.14, y: 0.74, slats: 2, slat: C.trim }, bumper: { y0: 0.3, y1: 0.56, depth: 0.08 } },
    rear: { lamp: { w: 0.1, h: 0.36, y: 0.9, x: 0.9, rx: 0.9, ry: 0.62, rw: 0.1, rh: 0.05 }, plateY: 0.72, bumper: { y0: 0.3, y1: 0.5 } },
    extras({ D, cab, zr, dark, trim }) {
      cab.cabQuad(-1.95, 0.2, 1.3, 1.3 + 2.15 * (160 / 512), WHITE, { uv: UVR.vanSign });
      for (const z of [-1.9, -1.1, -0.3, 0.5]) D.box(0, cab.roofY(z) + 0.02, z, 1.5, 0.04, 0.09, hexc('#d9d2c4'));   // roof ribs
      cab.cabQuad(-0.9, 0.5, 1.92, 1.95, dark, { sides: [-1], eps: 0.012 });                                  // slider rail
      D.box(0, 1.5, zr - 0.006, 0.014, 1.1, 0.01, dark);                                                      // rear door split
      for (const s of [1, -1]) D.box(s * 0.08, 1.4, zr - 0.02, 0.03, 0.14, 0.03, trim);
      for (const s of [1, -1]) D.box(s * 0.5, 1.72, zr - 0.004, 0.62, 0.42, 0.012, hexc(C.glassDoor));          // rear door windows (opaque tint)
    },
  }),
  bus: () => ({
    tyreW: 0.34, archGap: 0.1, axleShift: 0.35, sill: 0.4, floor: 0.34, rocker: 0.22, chamfer: 0.04, kTop: 0.96, tuck: 0.03, crown: 0.02, rockerTint: 0.7,
    top: [[-5.12, 1.22], [5.12, 1.22]],
    plan: [[-5.12, 1.17], [-4.9, 1.25], [4.86, 1.25], [5.12, 1.17]],
    cabin: {
      roof: [[-5.1, 1.22], [-5.04, 2.98], [4.72, 3.02], [5.08, 1.22]], tumble: 0.07, roofColor: '#F6EFE2', t: [0.1, 0.2, 0.12], pillar: 0.12, beltT: 0.12,
      faces: ['glass', 'paint', 'glass'],
      panes: {
        L: [[-4.7, -3.62], [-3.5, -2.42], [-2.3, -1.22], [-1.1, -0.02], [0.1, 1.18], [1.3, 2.38], [2.5, 3.5], [3.7, 4.66]],
        R: [[-4.7, -3.62], [-3.5, -2.42], [-2.3, -1.22], [-1.1, -0.02], [0.1, 1.18], [1.3, 2.38], [2.5, 3.26], [3.46, 4.52, 'glass', 0, 2.72]],
      },
    },
    tubs: [{ z0: -4.95, z1: 4.9, floor: 1.02, clear: true, w: 1.1, color: '#40454d' }],
    seatRows: [{ z: 4.25, hip: 1.42, xs: [0.66] }],
    interior: { color: '#EF6F57', accent: C.charcoal, dashZ: 4.72, dashW: 2.0 },
    pose: { wheel: [0, 0.24, 0.36], tilt: 1.0, radius: 0.22, feet: [[0.11, -0.4, 0.36], [-0.11, -0.4, 0.36]], recline: 0.02 },
    mirrors: false, doors: [[-2.05, 3.95], [-2.05, 3.95], [-2.05, 3.2], [-2.05, 3.2], [-2.05, 3.6], [-2.05, 3.6]],
    front: { lamp: { shape: 'round', w: 0.24, y: 0.72, x: 0.86, twin: true, twinScale: 0.8, indicator: false }, grille: { w: 0.9, h: 0.16, y: 0.72, slats: 2, slat: C.trim, badgeY: 1.0 }, bumper: { y0: 0.36, y1: 0.58, depth: 0.08 } },
    rear: { lamp: { w: 0.16, h: 0.36, y: 0.98, x: 1.02, rx: 1.02, ry: 0.7, rw: 0.14, rh: 0.07 }, plateY: 0.74, bumper: { y0: 0.36, y1: 0.58 }, exhaustX: 0.8 },
    extras({ D, P, cab, sideQuad, zf, zr, zAx, Ra, dark, trim, seats, lamp }) {
      // passenger seats: paired benches down both sides
      const sc = hexc('#EF6F57'), sc2 = hexc('#0B5F74');
      for (let z = -4.3; z < 3.0; z += 1.05) for (const s of [1, -1]) {
        if (s < 0 && z > 2.2) continue;
        D.box(s * 0.68, 1.2, z + 0.05, 0.78, 0.1, 0.42, sc);
        D.box(s * 0.68, 1.52, z - 0.18, 0.78, 0.56, 0.08, (Math.round(z * 3) & 1) ? sc : sc2, { rx: -0.1 });
      }
      D.box(0.66, 1.26, 4.3, 0.5, 0.12, 0.46, sc2); D.box(0.66, 1.6, 4.04, 0.46, 0.6, 0.1, sc2, { rx: -0.1 });
      for (const [x, z] of [[-0.68, 1.9], [0.68, 0.85], [-0.68, -0.2], [0.68, -1.25], [-0.68, -3.35]]) seats.push({ position: new THREE.Vector3(x, 1.36, z) });
      // livery band + doors (kerb side = −X)
      for (const [za, zb] of [[-4.9, zAx[1] - Ra - 0.05], [zAx[1] + Ra + 0.05, zAx[0] - Ra - 0.05], [zAx[0] + Ra + 0.05, 4.86]]) sideQuad(za, zb, 0.9, 1.19, WHITE, { uv: UVR.baylinePlain });
      sideQuad(-1.72, 0.18, 0.905, 1.185, WHITE, { uv: UVR.bayline, eps: 0.009 });
      const gd = hexc(C.glassDoor);
      sideQuad(3.46, 4.52, 0.44, 1.22, gd, { sides: [-1], eps: 0.012 });
      sideQuad(3.975, 4.005, 0.44, 1.22, dark, { sides: [-1], eps: 0.016 });
      cab.cabQuad(3.975, 4.005, 1.22, 2.72, dark, { sides: [-1], eps: 0.014 });
      sideQuad(0.2, 1.2, 0.44, 1.22, gd, { sides: [-1], eps: 0.012 });                                        // rear door lower panel
      sideQuad(0.69, 0.71, 0.44, 1.22, dark, { sides: [-1], eps: 0.016 });
      // route boards (glow with the headlights)
      const bx = cab.xAt(4.76, 2.8) - 0.16;
      D.tag('sign', () => {
        D.quad([-bx, 2.52, 4.83], [bx, 2.52, 4.83], [bx, 2.86, 4.762], [-bx, 2.86, 4.762], WHITE, UVR.route);
        D.quad([0.5, 2.5, -5.09], [-0.5, 2.5, -5.09], [-0.5, 2.86, -5.078], [0.5, 2.86, -5.078], WHITE, UVR.routeRear);
      });
      // roof gear
      D.box(0, 3.1, -2.6, 1.5, 0.16, 2.0, hexc('#d9d2c4'), { tx: 0.9, tz: 0.92 });
      D.box(0, 3.07, 1.6, 1.0, 0.1, 0.9, hexc('#d9d2c4'), { tx: 0.9, tz: 0.9 });
      for (const s of [1, -1]) {                                                                             // big mirrors on arms
        D.tube([s * 1.16, 2.5, 4.9], [s * 1.3, 2.36, 5.14], 0.022, dark);
        D.box(s * 1.3, 2.16, 5.14, 0.14, 0.42, 0.06, dark);
        lamp('indicator', 'rect', 1.06, 0.98, zf, 0.12, 0.08, 1, { noBezel: true, single: true });
      }
      D.box(0, 1.8, -5.11, 1.6, 0.9, 0.012, hexc('#22262c'));                                                 // engine cover louvres
      for (let i = 0; i < 5; i++) D.box(0, 1.5 + i * 0.15, -5.12, 1.4, 0.04, 0.012, trim);
    },
  }),
  icecream: () => ({
    tyreW: 0.26, archGap: 0.075, sill: 0.32, floor: 0.28, rocker: 0.24, chamfer: 0.05, kTop: 0.94, crown: 0.02,
    tint: (part) => (part === 'rocker' || part === 'end' ? [0.9, 0.2, 0.14] : WHITE),
    top: [[-2.62, 1.12], [1.78, 1.14], [2.3, 1.05], [2.62, 0.94]],
    plan: [[-2.62, 1.0], [-2.4, 1.05], [2.1, 1.05], [2.62, 0.93]],
    cabin: {
      roof: [[-2.6, 1.12], [-2.54, 2.6], [1.42, 2.64], [1.66, 2.44], [2.1, 1.14]], tumble: 0.08, faces: ['paint', 'paint', 'paint', 'glass'], t: [0.08, 0.1, 0.08, 0.08], pillar: 0.1,
      panes: { L: [[0.82, 1.92, 'glass', 1.25, 2.1]], R: [[0.82, 1.92, 'glass', 1.25, 2.1], [-1.9, 0.3, 'open', 1.3, 2.12]] },
    },
    tubs: [{ z0: -2.45, z1: 1.92, floor: 0.7, clear: true, w: 0.92, color: '#cfc7b6' }],
    seatRows: [{ z: 1.0, hip: 0.92, xs: [0.46, -0.46] }],
    interior: { color: '#EF6F57' }, pose: { wheel: [0, 0.27, 0.4], tilt: 0.75, radius: 0.19, feet: [[0.11, -0.4, 0.42], [-0.11, -0.4, 0.42]], recline: 0.04 },
    seams: [1.9, 0.76], handles: [0.9], handleColor: C.dark, mirrorPaint: false, mirrorZ: 1.84,
    front: { lamp: { shape: 'round', w: 0.26, y: 0.78, x: 0.72, iy: 0.58, ix: 0.72 }, grille: { w: 0.7, h: 0.16, y: 0.76, slats: 3, slat: C.chrome }, bumper: { color: C.chrome, y0: 0.3, y1: 0.5, depth: 0.08 } },
    rear: { lamp: { shape: 'round', w: 0.16, y: 0.8, x: 0.86, rx: 0.86, ry: 0.6, rw: 0.1, rh: 0.05 }, plateY: 0.72, bumper: { color: C.chrome, y0: 0.3, y1: 0.48 } },
    extras({ D, P, cab, zr, dark }) {
      const coral = hexc('#EF6F57'), cream = hexc('#F6EFE2'), turq = hexc('#19A7A8');
      const xh = -cab.xAt(-0.8, 1.3);
      // serving counter + striped awning over the hatch (kerb side = −X)
      D.box(xh - 0.1, 1.28, -0.8, 0.3, 0.05, 2.3, hexc('#d9d2c4'));
      for (const z of [-1.8, 0.2]) D.tube([xh - 0.02, 1.02, z], [xh - 0.22, 1.26, z], 0.02, dark);
      const xa = -cab.xAt(-0.8, 2.2), n = 9, z0 = -2.0, z1 = 0.4;
      for (let i = 0; i < n; i++) {
        const za = z0 + ((z1 - z0) * i) / n, zb = z0 + ((z1 - z0) * (i + 1)) / n, c = i % 2 ? cream : coral;
        D.quad([xa, 2.24, za], [xa, 2.24, zb], [xa - 0.5, 2.0, zb], [xa - 0.5, 2.0, za], c);
        D.quad([xa - 0.5, 2.0, za], [xa - 0.5, 2.0, zb], [xa - 0.5, 1.9, (za + zb) / 2], [xa - 0.5, 1.9, (za + zb) / 2], c);  // scalloped edge
      }
      for (const z of [z0, z1]) D.tube([xa, 2.04, z], [xa - 0.49, 2.0, z], 0.015, dark);
      // inside: freezer, soft-serve machine, tubs
      D.box(0.42, 0.98, -0.8, 0.8, 0.56, 2.2, hexc('#e6e0d2'));
      D.box(0.5, 1.5, -1.5, 0.5, 0.5, 0.5, hexc('#b9bec6')); D.box(0.26, 1.42, -1.5, 0.06, 0.2, 0.3, turq);
      for (let i = 0; i < 4; i++) D.geo(PRIM.cyl6, hexc(['#f4a6b7', '#F6EFE2', '#8fd3c8', '#7d5334'][i]), M(0.36, 1.3, -0.9 + i * 0.36, 0, 0, 0, 0.13, 0.08, 0.13));
      // signs
      cab.cabQuad(-1.95, 0.35, 2.2, 2.2 + 2.3 * (128 / 640) * 0.8, WHITE, { uv: UVR.scoops, sides: [-1], eps: 0.01 });
      cab.cabQuad(-2.3, 0.6, 1.5, 1.5 + 2.9 * (128 / 640), WHITE, { uv: UVR.scoops, sides: [1], eps: 0.01 });
      cab.cabQuad(0.36, 0.74, 1.3, 1.3 + 0.38 * (216 / 180), WHITE, { uv: UVR.menu, sides: [-1], eps: 0.01 });
      cab.cabQuad(-2.5, 2.0, 1.16, 1.24, turq, { eps: 0.01 });                                                // pinstripe
      // the giant cone
      const ry = cab.roofY(-0.6), cz = -0.6, K = 0.72;
      const cone = new THREE.ConeGeometry(0.34 * K, 0.9 * K, 8).rotateX(Math.PI);
      { const a = cone.attributes.position, idx = cone.index, uva = cone.attributes.uv, w = UVR.waffle, cm = M(0, ry + 0.07 + 0.45 * K, cz, 0.0, 0, 0.12);
        D.trust++;
        for (let i = 0; i < idx.count; i++) { const k = idx.getX(i); _v.fromBufferAttribute(a, k).applyMatrix4(cm);
          D.vert([_v.x, _v.y, _v.z], WHITE, w.u0 + (w.u1 - w.u0) * ((uva.getX(k) * 3) % 1), w.v0 + (w.v1 - w.v0) * uva.getY(k)); }
        D.trust--; }
      D.box(0, ry + 0.04, cz + 0.04, 0.42, 0.08, 0.42, hexc('#d9d2c4'), { tx: 0.7, tz: 0.7 });
      const sy = ry + 0.07 + 0.9 * K;
      D.geo(PRIM.ico, hexc('#f4a6b7'), M(-0.05, sy + 0.16 * K, cz, 0.3, 0.2, 0.1, 0.4 * K, 0.34 * K, 0.4 * K));
      D.geo(PRIM.ico, cream, M(-0.08, sy + 0.5 * K, cz + 0.02, 0.9, 0.4, 0.3, 0.31 * K, 0.27 * K, 0.31 * K));
      D.geo(PRIM.ico0, hexc('#C9573A'), M(-0.1, sy + 0.8 * K, cz + 0.03, 0, 0, 0, 0.1 * K, 0.1 * K, 0.1 * K));
      D.tube([-0.1, sy + 0.86 * K, cz + 0.03], [-0.05, sy + 0.99 * K, cz + 0.06], 0.012, hexc('#1F7A55'));
      // chime horn + roof vent + rear step
      D.geo(PRIM.cone8, hexc(C.chrome), M(0, ry + 0.2, 1.0, -Math.PI / 2, 0, 0, 0.18, 0.34, 0.18));
      D.box(0, ry + 0.06, 1.2, 0.1, 0.12, 0.1, dark);
      D.box(0.3, ry + 0.06, -1.9, 0.5, 0.12, 0.5, hexc('#d9d2c4'), { tx: 0.8, tz: 0.8 });
      D.box(0, 0.42, zr - 0.1, 1.2, 0.05, 0.16, dark);
      D.box(0, 1.5, zr - 0.006, 0.86, 1.2, 0.012, hexc('#e6e0d2')); D.box(0, 1.84, zr - 0.012, 0.5, 0.4, 0.012, hexc(C.glassDoor));
    },
  }),
};

// ───────────────────────────────────────────────────────────── scooter
function buildScooter() {
  const spec = VEHICLE_SPECS.scooter;
  const P = new Buf(), D = new Buf(), F = new Buf();   // body paint, body detail, fork (paint material, steers)
  const wr = spec.wheelRadius, zF = spec.wheelbase / 2, zR = -spec.wheelbase / 2;
  const dark = hexc(C.dark), DK = [0.09, 0.09, 0.1], chrome = hexc(C.chrome);
  // floorboard, leg shield, tail body
  P.box(0, 0.3, 0.1, 0.34, 0.07, 0.62, WHITE);
  D.box(0, 0.338, 0.1, 0.28, 0.012, 0.5, hexc('#3a3e46'));
  P.box(0, 0.62, 0.42, 0.42, 0.66, 0.07, WHITE, { rx: -0.3, tx: 0.72 });                                    // leg shield
  P.box(0, 0.52, 0.5, 0.2, 0.5, 0.1, [0.86, 0.86, 0.86], { rx: -0.3, tx: 0.7 });                             // nose rib
  P.box(0, 0.5, -0.5, 0.4, 0.42, 0.78, WHITE, { tx: 0.78, tz: 0.9, shz: -0.02 });                             // engine cowl
  P.box(0, 0.62, -0.88, 0.26, 0.2, 0.2, WHITE, { tx: 0.7, tz: 0.6, shz: -0.03 });                             // tail
  P.box(0, 0.36, -0.14, 0.3, 0.2, 0.2, [0.84, 0.84, 0.84], { tz: 0.5, shz: -0.05 });                          // step riser
  D.box(0, 0.75, -0.42, 0.32, 0.09, 0.7, hexc('#6b4630'), { tx: 0.86, tz: 0.94 });                            // saddle
  D.box(0, 0.8, -0.7, 0.3, 0.05, 0.14, hexc('#5b3b28'));
  D.tube([-0.14, 0.72, -0.86], [0.14, 0.72, -0.86], 0.015, chrome);                                           // grab rail
  D.tube([-0.14, 0.72, -0.86], [-0.14, 0.72, -0.7], 0.015, chrome); D.tube([0.14, 0.72, -0.86], [0.14, 0.72, -0.7], 0.015, chrome);
  D.box(0, 0.26, -0.45, 0.24, 0.2, 0.5, dark);                                                                // engine block
  D.tube([-0.2, 0.3, -0.25], [-0.21, 0.34, -0.86], 0.05, hexc(C.steel), 6);                                   // exhaust (right)
  D.tube([0.12, 0.26, -0.05], [0.24, 0.03, -0.12], 0.014, dark);                                              // kickstand
  // rear mudguard
  for (let i = 0; i < 4; i++) {
    const a0 = 0.5 + i * 0.5, a1 = a0 + 0.5, r = wr + 0.045, p = (a, x) => [x, wr + r * Math.sin(a), zR - r * Math.cos(a)];
    P.quad(p(a0, -0.08), p(a0, 0.08), p(a1, 0.08), p(a1, -0.08), [0.9, 0.9, 0.9]);
  }
  // lamps + plate
  D.geo(PRIM.disc8, chrome, M(0, 0.84, 0.39, 0.3, 0, 0, 0.1, 0.1, 0.06));
  D.tag('head', () => D.geo(PRIM.disc8, LENS.head, M(0, 0.845, 0.41, 0.3, 0, 0, 0.08, 0.08, 0.06)));
  D.tag('tail', () => D.box(0, 0.64, -0.985, 0.14, 0.06, 0.03, LENS.tail));
  D.tag('indicator', () => { for (const s of [1, -1]) { D.box(s * 0.14, 0.6, -0.96, 0.05, 0.04, 0.04, LENS.indicator); D.box(s * 0.2, 0.7, 0.46, 0.05, 0.04, 0.04, LENS.indicator); } });
  D.box(0, 0.48, -1.0, 0.2, 0.13, 0.015, dark);
  D.plates.push(D.n);
  D.quad([0.09, 0.42, -1.009], [-0.09, 0.42, -1.009], [-0.09, 0.54, -1.009], [0.09, 0.54, -1.009], WHITE, UVR.plates[0]);
  // fork (built in steering-pivot space: origin at the front axle, +Y up the steering axis)
  const hb = 0.82;
  for (const s of [1, -1]) F.tube([s * 0.075, 0, 0], [s * 0.06, 0.5, 0], 0.022, DK);
  F.tube([0, 0.42, 0], [0, hb, 0], 0.03, DK);
  for (let i = 0; i < 4; i++) {                                                                              // front mudguard
    const a0 = 0.7 + i * 0.5, a1 = a0 + 0.5, r = wr + 0.04, p = (a, x) => [x, r * Math.sin(a), -r * Math.cos(a)];
    F.quad(p(a0, -0.07), p(a0, 0.07), p(a1, 0.07), p(a1, -0.07), WHITE);
  }
  F.box(0, hb, -0.01, 0.3, 0.1, 0.14, WHITE, { tx: 0.8, tz: 0.7 });                                           // bar cowl
  F.tube([-0.31, hb + 0.02, -0.05], [0.31, hb + 0.02, -0.05], 0.018, DK);
  for (const s of [1, -1]) {
    F.tube([s * 0.21, hb + 0.02, -0.05], [s * 0.33, hb + 0.02, -0.06], 0.027, [0.05, 0.05, 0.05]);            // grips
    F.tube([s * 0.19, hb + 0.03, -0.04], [s * 0.3, hb + 0.24, -0.02], 0.009, DK);                             // mirror stalk
    F.box(s * 0.31, hb + 0.27, -0.02, 0.11, 0.07, 0.02, DK);
  }
  F.box(0, hb + 0.07, 0.02, 0.1, 0.05, 0.05, [0.05, 0.05, 0.05]);                                             // clock
  const rake = Math.atan2(0.36, 0.76);
  const pose = { kind: 'bars', hands: [[0.27, 0.1, 0.46], [-0.27, 0.1, 0.46]], feet: [[0.1, -0.5, 0.36], [-0.1, -0.5, 0.36]], recline: -0.2 };
  return {
    type: 'scooter', spec, P, D, G: null, F, rake, pose, tw: 0.11,
    seats: [{ position: new THREE.Vector3(0, 0.9, -0.24), pose }],
    doors: [{ exit: new THREE.Vector3(0.62, 0, -0.2) }],
    wheels: [[0, wr, zF], [0, wr, zR]],
    beam: { zf: 0.9, zr: -0.9, hw: 0.3, siren: false, narrow: true },
  };
}

// ───────────────────────────────────────────────────────────── assembly
const typeCache = new Map();
function typeData(type) {
  let e = typeCache.get(type);
  if (e) return e;
  const d = type === 'scooter' ? buildScooter() : buildCar(type);
  e = { ...d, paintGeo: d.P.build({ uv: false }), glassGeo: d.G && d.G.n ? d.G.build({ color: false, uv: false }) : null, forkGeo: d.F ? d.F.build({ uv: false }) : null };
  const dg = d.D.build();
  e.detail = { base: dg, ranges: d.D.ranges, plates: d.D.plates, uvVariants: new Map() };
  // ground glow: head pool, tail pool, siren halo
  const b = d.beam, B = new Buf(), y = 0.045;
  const hwN = b.narrow ? 0.5 : b.hw * 0.75, hwF = b.narrow ? 1.6 : 3.4, len = b.narrow ? 7 : 11;
  B.tag('head', () => B.quad([hwN, y, b.zf + 0.1], [-hwN, y, b.zf + 0.1], [-hwF, y, b.zf + len], [hwF, y, b.zf + len], [0, 0, 0], { u0: 0, u1: 0.5, v0: 0, v1: 1 }));
  B.tag('tail', () => B.quad([-b.hw - 1.2, y, b.zr + 1.0], [b.hw + 1.2, y, b.zr + 1.0], [b.hw + 1.2, y, b.zr - 3.2], [-b.hw - 1.2, y, b.zr - 3.2], [0, 0, 0], { u0: 0.5, u1: 1, v0: 0, v1: 1 }));
  if (b.siren) B.tag('siren', () => B.quad([-6, y + 0.01, -6.5], [6, y + 0.01, -6.5], [6, y + 0.01, 6.5], [-6, y + 0.01, 6.5], [0, 0, 0], { u0: 0.5, u1: 1, v0: 0, v1: 1 }));
  e.beamGeo = B.build(); e.beamRanges = B.ranges;
  e.P = e.D = e.G = e.F = null;                                   // the builders are no longer needed
  typeCache.set(type, e);
  return e;
}
function detailGeometry(e, plateIdx) {
  const d = e.detail, base = d.base;
  let uv = d.uvVariants.get(plateIdx);
  if (!uv) {
    const arr = base.attributes.uv.array.slice(), r = UVR.plates[plateIdx], b0 = UVR.plates[0];
    for (const s of d.plates) for (let k = 0; k < 6; k++) {
      const i = (s + k) * 2;
      arr[i] = r.u0 + ((arr[i] - b0.u0) / (b0.u1 - b0.u0)) * (r.u1 - r.u0);
      arr[i + 1] = r.v0 + ((arr[i + 1] - b0.v0) / (b0.v1 - b0.v0)) * (r.v1 - r.v0);
    }
    uv = new THREE.BufferAttribute(arr, 2);
    d.uvVariants.set(plateIdx, uv);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', base.attributes.position);
  g.setAttribute('normal', base.attributes.normal);
  g.setAttribute('color', base.attributes.color);
  g.setAttribute('uv', uv);
  g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(base.attributes.position.count), 1));
  g.boundingSphere = base.boundingSphere; g.boundingBox = base.boundingBox;
  return g;
}
function beamGeometryFor(e) {
  const g = new THREE.BufferGeometry(), base = e.beamGeo;
  g.setAttribute('position', base.attributes.position);
  g.setAttribute('uv', base.attributes.uv);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(base.attributes.position.count * 3), 3));
  g.boundingSphere = base.boundingSphere; g.boundingBox = base.boundingBox;
  return g;
}

export function buildVehicle(type, { color, seed = 1 } = {}) {
  if (!VEHICLE_SPECS[type]) type = 'sedan';
  const spec = VEHICLE_SPECS[type], e = typeData(type), m = mats();
  const sd = Math.abs(Math.floor(seed)) || 0;
  const hex = color ?? spec.colors[sd % spec.colors.length];
  const plateIdx = (sd * 7 + type.length) % PLATE_TEXT.length;

  const group = new THREE.Group();
  group.name = `vehicle:${type}`;
  const body = new THREE.Group();
  body.name = 'body';
  group.add(body);

  const paint = new THREE.Mesh(e.paintGeo, paintMaterial(hex));
  paint.castShadow = true; paint.receiveShadow = true;
  const detail = new THREE.Mesh(detailGeometry(e, plateIdx), m.detail);
  detail.receiveShadow = true;
  body.add(paint, detail);
  if (e.glassGeo) { const glass = new THREE.Mesh(e.glassGeo, m.glass); glass.renderOrder = 2; body.add(glass); }

  const wheels = [], steer = [], wg = wheelGeometry();
  const two = type === 'scooter';
  e.wheels.forEach(([x, y, z], i) => {
    const w = new THREE.Group(), tyre = new THREE.Mesh(wg, m.wheel);
    tyre.scale.set(e.tw, spec.wheelRadius, spec.wheelRadius);
    if (x < 0) tyre.rotation.y = Math.PI;
    tyre.castShadow = !two;
    w.add(tyre);
    const front = two ? i === 0 : i < 2;
    if (front) {
      const pivot = new THREE.Group();
      if (two) {
        const rakeG = new THREE.Group();
        rakeG.position.set(x, y, z); rakeG.rotation.x = -e.rake;
        rakeG.add(pivot); body.add(rakeG);
        const fork = new THREE.Mesh(e.forkGeo, paintMaterial(hex));
        fork.castShadow = true;
        pivot.add(fork);
        pivot.userData.fork = fork;
      } else { pivot.position.set(x, y, z); group.add(pivot); }
      pivot.add(w);
      steer.push(pivot);
    } else { w.position.set(x, y, z); (two ? body : group).add(w); }
    wheels.push(w);
  });

  const beam = new THREE.Mesh(beamGeometryFor(e), m.beam);
  beam.visible = false; beam.renderOrder = 1; beam.frustumCulled = false;
  group.add(beam);

  // ---- lights
  const glow = detail.geometry.attributes.glow, bcol = beam.geometry.attributes.color;
  const fill = (name, v) => { for (const [s, n] of e.detail.ranges[name] || []) glow.array.fill(v, s, s + n); };
  const bfill = (name, r, g, b) => { for (const [s, n] of e.beamRanges[name] || []) for (let i = s; i < s + n; i++) bcol.setXYZ(i, r, g, b); };
  let last = '';
  function setLights({ head = 0, brake = 0, reverse = 0, siren = 0 } = {}) {
    const h = head ? 1 : 0, b = brake ? 1 : 0, r = reverse ? 1 : 0;
    let sa = 0, sb = 0;
    if (siren) {
      const ph = (siren * 2.1) % 1, sub = (ph * 2) % 1, on = sub < 0.3 || (sub > 0.45 && sub < 0.75) ? 1 : 0.12;
      if (ph < 0.5) sa = on; else sb = on;
    }
    const key = `${h}${b}${r}|${sa}|${sb}`;
    if (key === last) return;
    last = key;
    fill('head', h * 1.7); fill('tail', b ? 1.9 : h * 0.5); fill('reverse', r * 1.6); fill('sign', h * 0.9); fill('indicator', h * 0.25);
    fill('sirenA', sa * 3.2); fill('sirenB', sb * 3.2);
    glow.needsUpdate = true;
    bfill('head', h * 0.55, h * 0.46, h * 0.3);
    const tl = b ? 0.34 : h * 0.12;
    bfill('tail', tl, tl * 0.08, tl * 0.05);
    bfill('siren', sb * 0.5 + sa * 0.05, sa * 0.12, sa * 0.6);
    bcol.needsUpdate = true;
    beam.visible = !!(h || b || sa || sb);
  }
  function setColor(next) {
    const pm = paintMaterial(next);
    paint.material = pm;
    if (steer[0]?.userData.fork) steer[0].userData.fork.material = pm;
    group.userData.color = '#' + pm.color.getHexString();
  }

  function dispose() {
    for (const g of [detail.geometry, beam.geometry]) {
      for (const name of Object.keys(g.attributes)) if (name !== 'glow' && !(g === beam.geometry && name === 'color')) g.deleteAttribute(name);
      g.dispose();
    }
  }

  group.userData = {
    type, spec, wheels, steer, body,
    seats: e.seats.map((s) => ({ position: s.position.clone(), pose: s.pose })),
    doors: e.doors.map((d) => ({ exit: d.exit.clone() })),
    half: { w: spec.width / 2, l: spec.length / 2 }, height: spec.height,
    setLights, setColor, dispose, driverPose: e.pose, color: '#' + paint.material.color.getHexString(), plate: PLATE_TEXT[plateIdx],
  };
  return group;
}
