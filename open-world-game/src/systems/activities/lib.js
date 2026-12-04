// Marlow Bay — ACTIVITIES: small shared helpers (maths, placement, formatting). No game state lives here.
import * as THREE from 'three';

export const PAL = {
  whitewash: '#F6EFE2', ochre: '#E3A53A', sunflower: '#F7C531', terracotta: '#C9573A', coral: '#EF6F57', cobalt: '#2757C9',
  turquoise: '#19A7A8', deepsea: '#0B5F74', bottle: '#1F7A55', palm: '#3FA45B', plum: '#6B3E75', asphalt: '#3B4048',
  pavement: '#C7BFAE', sand: '#EAD9A8', navy: '#111C36', amber: '#FFC46B',
};

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
export function angleDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; }

export function makeRng(seed = 1) {
  let a = seed >>> 0;
  const rng = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  rng.range = (lo, hi) => lo + (hi - lo) * rng();
  rng.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * rng());
  rng.pick = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];
  rng.chance = (p) => rng() < p;
  rng.shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; };
  return rng;
}

/** 83.42 → "1:23.4" */
export function fmtTime(s, tenths = true) {
  s = Math.max(0, +s || 0);
  const m = Math.floor(s / 60), r = s - m * 60;
  return tenths ? `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}` : `${m}:${String(Math.floor(r)).padStart(2, '0')}`;
}
export const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : Math.min(n % 10, 4) % 4]}`;
export const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;

/** right-hand unit vector for a heading (forward = (sin h, cos h); with forward +Z the right side is −X) */
export const rightOf = (h) => ({ x: -Math.cos(h), z: Math.sin(h) });
export const forwardOf = (h) => ({ x: Math.sin(h), z: Math.cos(h) });

/** nearest collision-free dry spot to (x, z): spirals outwards a few metres; returns { x, z, ok } */
export function settle(world, x, z, r = 1.1, reach = 9, y) {
  const free = (px, pz) => {
    if (world.isWater(px, pz)) return false;
    const py = y !== undefined ? y : world.heightAt(px, pz, Infinity);
    return world.colliders.isFree(px, pz, r, py, 1.8);
  };
  if (free(x, z)) return { x, z, ok: true };
  for (let d = 1; d <= reach; d += 1) {
    const n = Math.max(8, Math.round(d * 5));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (free(px, pz)) return { x: px, z: pz, ok: true };
    }
  }
  return { x, z, ok: false };
}

/**
 * The spot on the carriageway next to (x, z) where a car would pull up: on the same side of the nearest road as the
 * point, `inset` metres in from the kerb, facing the way traffic flows on that side.
 */
export function kerbside(world, x, z, inset = 2.9) {
  const r = world.nearestRoad(x, z);
  if (!r) return { x, z, heading: 0, name: '', off: 0 };
  let dx = x - r.x, dz = z - r.z;
  const d = Math.hypot(dx, dz);
  const rt = rightOf(r.heading);
  if (d < 0.5) { dx = rt.x; dz = rt.z; } else { dx /= d; dz /= d; }
  const half = (r.width || 12) / 2;
  const off = Math.max(1.6, half - inset);
  const onRight = dx * rt.x + dz * rt.z > 0;
  // keep the offset square to the road (the point may sit at an angle to it)
  const side = onRight ? 1 : -1;
  return { x: r.x + rt.x * side * off, z: r.z + rt.z * side * off, heading: onRight ? r.heading : r.heading + Math.PI, name: r.name, dist: d, half };
}

/** a canvas → texture helper (sRGB, no mipmap shimmer on small sprites) */
export function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** polyline helpers ([[x, z], …]) */
export function polyLen(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }

/**
 * Round the corners of a polyline with arcs of (up to) `radius` and resample it every `step` metres.
 * Returns { pts: Float32Array [x, z, …], n, s: cumulative distance per sample, length }.
 */
export function roundAndResample(points, radius = 8, step = 2.5, closed = false) {
  const P = points.map((p) => [p[0], p[1], p[2]]);            // p[2] = per-corner radius override
  const out = [];
  const N = P.length;
  const at = (i) => P[((i % N) + N) % N];
  const first = closed ? 0 : 1, last = closed ? N : N - 1;
  if (!closed) out.push([P[0][0], P[0][1]]);
  for (let i = first; i < last; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1);
    let ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1];
    const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz);
    if (lu < 1e-4 || lv < 1e-4) { out.push([b[0], b[1]]); continue; }
    ux /= lu; uz /= lu; vx /= lv; vz /= lv;
    const dot = clamp(ux * vx + uz * vz, -1, 1), turn = Math.acos(dot);
    if (turn < 0.04) { out.push([b[0], b[1]]); continue; }
    const R = b[2] || radius;
    // tangent length, limited so neighbouring fillets never overlap
    const tl = Math.min(R * Math.tan(turn / 2), lu * 0.48, lv * 0.48);
    const r = tl / Math.tan(turn / 2);
    const p0x = b[0] - ux * tl, p0z = b[1] - uz * tl;
    const cross = ux * vz - uz * vx;                              // sign tells which side the centre is on
    const sx = cross > 0 ? -uz : uz, sz = cross > 0 ? ux : -ux;   // unit normal towards the centre
    const cx = p0x + sx * r, cz = p0z + sz * r;
    const steps = Math.max(2, Math.ceil((r * turn) / (step * 0.8)));
    const a0 = Math.atan2(p0z - cz, p0x - cx), dir = cross > 0 ? 1 : -1;
    for (let k = 0; k <= steps; k++) { const ang = a0 + dir * turn * (k / steps); out.push([cx + Math.cos(ang) * r, cz + Math.sin(ang) * r]); }
  }
  if (!closed) out.push([P[N - 1][0], P[N - 1][1]]);
  else out.push([out[0][0], out[0][1]]);
  // resample evenly
  const total = polyLen(out), n = Math.max(2, Math.round(total / step) + 1);
  const pts = new Float32Array(n * 2), s = new Float32Array(n);
  let seg = 1, acc = 0, segLen = Math.hypot(out[1][0] - out[0][0], out[1][1] - out[0][1]);
  for (let i = 0; i < n; i++) {
    const d = (total * i) / (n - 1);
    while (seg < out.length - 1 && d > acc + segLen) { acc += segLen; seg++; segLen = Math.hypot(out[seg][0] - out[seg - 1][0], out[seg][1] - out[seg - 1][1]); }
    const t = segLen > 1e-6 ? clamp((d - acc) / segLen, 0, 1) : 0;
    pts[i * 2] = lerp(out[seg - 1][0], out[seg][0], t); pts[i * 2 + 1] = lerp(out[seg - 1][1], out[seg][1], t);
    s[i] = d;
  }
  return { pts, n, s, length: total, step: total / (n - 1) };
}

/** signed curvature-free radius estimate: |κ| at sample i of a resampled path */
export function curvatureAt(path, i) {
  const n = path.n, p = path.pts;
  const a = Math.max(0, i - 2), c = Math.min(n - 1, i + 2);
  if (a === i || c === i) return 0;
  const h1 = Math.atan2(p[i * 2] - p[a * 2], p[i * 2 + 1] - p[a * 2 + 1]), h2 = Math.atan2(p[c * 2] - p[i * 2], p[c * 2 + 1] - p[i * 2 + 1]);
  const ds = (path.s[c] - path.s[a]) / 2;
  return ds > 1e-4 ? Math.abs(angleDiff(h1, h2)) / ds : 0;
}

/** dispose every geometry/material/texture under an object (for one-off things we built ourselves) */
export function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry && o.geometry.dispose) o.geometry.dispose();
    const m = o.material;
    if (m) for (const mm of Array.isArray(m) ? m : [m]) { if (mm.map && mm.map.dispose) mm.map.dispose(); if (mm.dispose) mm.dispose(); }
  });
}
