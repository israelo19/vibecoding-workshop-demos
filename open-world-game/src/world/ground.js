// Marlow Bay — ground: terrain/shore heightfield, asphalt, kerbed blocks and painted road markings.
// Everything static is merged so the whole street surface is a handful of draw calls.
import * as THREE from 'three';
import { KERB, SEA_LEVEL, SIDEWALK, HULL, SIZE } from './layout.js';
import { laneOffsets, polyProject, polyLength, polyPointAt } from './nav.js';
import { makeRandom, clamp, smoothstep, lerp } from '../core/util.js';

// ------------------------------------------------------------------ palette
export const PAL = {
  asphalt: 0x565c66, asphaltLight: 0x626872, pavement: 0xc7bfae, pavementDark: 0xb3ab9a, kerb: 0xa29a8a,
  cobble: 0xd8bf99, cobbleFill: 0xcbb089, plaza: 0xe6d3ae, plazaDark: 0xd4b98c, lawn: 0x7cb564, lawnDark: 0x6aa558,
  park: 0x70b060, parkDark: 0x5f9f55, concrete: 0xa9aaa6, concreteDark: 0x96988f, planks: 0xc79a63, planksDark: 0xb48652,
  hotel: 0xe7dcc5, hotelFill: 0xdccdb0, sand: 0xead9a8, sandWet: 0xcdb98a, seabed: 0x8fb5a6, grass: 0x86b86b, grassDry: 0xa3bf73,
  rock: 0x8f8a80, white: 0xf1ebdc, yellow: 0xe9b93c, path: 0xe4d3a7, water: 0x2e9db0, red: 0xc9573a, median: 0x6aa558,
};

// ------------------------------------------------------------------ tiny geometry builder (non-indexed, vertex colours)
const _c = new THREE.Color();
export class Geo {
  constructor() { this.p = []; this.c = []; }
  _col(col) { _c.set(col); return _c; }
  tri(a, b, c, col) {
    const k = this._col(col);
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let i = 0; i < 3; i++) this.c.push(k.r, k.g, k.b);
  }
  /** a→b→c→d in order; faces the side from which they appear anticlockwise */
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  /** horizontal axis-aligned rectangle facing up */
  rect(x0, z0, x1, z1, y, col) { this.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], col); }
  /** horizontal rectangle of length len along (dx, dz) and given width, centred at (cx, cz) */
  strip(cx, cz, dx, dz, len, width, y, col) {
    const hx = dx * len / 2, hz = dz * len / 2, wx = dz * width / 2, wz = -dx * width / 2;
    const a = [cx - hx - wx, y, cz - hz - wz], b = [cx - hx + wx, y, cz - hz + wz], c = [cx + hx + wx, y, cz + hz + wz], d = [cx + hx - wx, y, cz + hz - wz];
    this.quadUp(a, b, c, d, col);
  }
  quadUp(a, b, c, d, col) {
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (ny >= 0) this.quad(a, b, c, d, col); else this.quad(a, d, c, b, col);
  }
  /** convex polygon [[x, z]…] facing up (fan around its centroid) */
  poly(pts, y, col) {
    let cx = 0, cz = 0;
    for (const p of pts) { cx += p[0]; cz += p[1]; }
    cx /= pts.length; cz /= pts.length;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      this.quadUpTri([cx, y, cz], [a[0], y, a[1]], [b[0], y, b[1]], col);
    }
  }
  quadUpTri(a, b, c, col) {
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (ny >= 0) this.tri(a, b, c, col); else this.tri(a, c, b, col);
  }
  /** ring between two outlines with the same vertex count */
  ring(outer, inner, y, col) {
    const n = outer.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.quadUp([outer[i][0], y, outer[i][1]], [outer[j][0], y, outer[j][1]], [inner[j][0], y, inner[j][1]], [inner[i][0], y, inner[i][1]], col);
    }
  }
  /** vertical wall around a closed outline, facing outwards */
  wall(pts, y0, y1, col, closed = true) {
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const P = pts[i], Q = pts[(i + 1) % pts.length];
      const A = [P[0], y1, P[1]], B = [Q[0], y1, Q[1]], C = [Q[0], y0, Q[1]], D = [P[0], y0, P[1]];
      if (area >= 0) this.quad(A, B, C, D, col); else this.quad(B, A, D, C, col);
    }
  }
  /** axis-aligned box (no bottom) */
  box(x0, z0, x1, z1, y0, y1, colTop, colSide = colTop) {
    this.rect(x0, z0, x1, z1, y1, colTop);
    this.wall([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y0, y1, colSide);
  }
  get count() { return this.p.length / 3; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

export function roundedRect(x0, z0, x1, z1, r, segs = 4) {
  const pts = [];
  r = Math.max(0.001, Math.min(r, (x1 - x0) / 2 - 0.01, (z1 - z0) / 2 - 0.01));
  const arc = (fn) => { for (let i = 0; i <= segs; i++) { const a = (i / segs) * Math.PI / 2; pts.push(fn(Math.cos(a) * r, Math.sin(a) * r)); } };
  arc((c, s) => [x0 + r - c, z0 + r - s]);
  arc((c, s) => [x1 - r + s, z0 + r - c]);
  arc((c, s) => [x1 - r + c, z1 - r + s]);
  arc((c, s) => [x0 + r - s, z1 - r + c]);
  return pts;
}

// ------------------------------------------------------------------ terrain (everything outside the street hull)
function valueNoise(seed) {
  const rnd = makeRandom(seed), N = 64, grid = new Float32Array(N * N);
  for (let i = 0; i < grid.length; i++) grid[i] = rnd() * 2 - 1;
  const at = (ix, iz) => grid[((iz % N + N) % N) * N + ((ix % N + N) % N)];
  return (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    return lerp(lerp(at(ix, iz), at(ix + 1, iz), ux), lerp(at(ix, iz + 1), at(ix + 1, iz + 1), ux), uz);
  };
}

export function createTerrain(layout) {
  const noise = valueNoise(771);
  const EL = layout.ellipse, PT = layout.point;
  const sdBox = (x, z, x0, z0, x1, z1, r) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, qx = Math.abs(x - cx) - ((x1 - x0) / 2 - r), qz = Math.abs(z - cz) - ((z1 - z0) / 2 - r);
    return -(Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r);
  };
  /** signed distance to the shoreline, positive on land (approximate) */
  function landDist(x, z) {
    let d = sdBox(x, z, -530, -606, 520, 350, 46);
    const ex = (x - EL.cx) / (EL.a + 30), ez = (z - EL.cz) / (EL.b + 31);
    d = Math.max(d, (1 - Math.hypot(ex, ez)) * (EL.a + 30));
    d = Math.max(d, PT.r - Math.hypot(x - PT.x, z - PT.z));
    return d + noise(x / 46, z / 46) * 5 + noise(x / 13 + 9, z / 13 + 4) * 1.2;
  }
  const PLATEAU = 0.11;
  const roadPolys = [
    { pts: layout.corniche.pts, half: layout.corniche.width / 2 + 3.2, taper: true },
    { pts: [[layout.bridge.x, 286], [layout.bridge.x, layout.bridge.z0 + 4]], half: layout.bridge.width / 2 + 1.5 },
    { pts: [[PT.x, layout.bridge.z1 - 4], [PT.x, PT.turnZ + 3]], half: layout.bridge.width / 2 + 1.5 },
    { pts: [[PT.x, PT.turnZ + 3], [PT.x, PT.turnZ + 3.01]], half: PT.turnR + 1 },
  ];
  for (const r of roadPolys) {
    r.x0 = Math.min(...r.pts.map((p) => p[0])) - r.half - 14; r.x1 = Math.max(...r.pts.map((p) => p[0])) + r.half + 14;
    r.z0 = Math.min(...r.pts.map((p) => p[1])) - r.half - 14; r.z1 = Math.max(...r.pts.map((p) => p[1])) + r.half + 14;
  }
  function rawHeight(x, z) {
    const d = landDist(x, z);
    const beach = smoothstep(262, 292, z) * smoothstep(-470, -430, x);
    const W = lerp(24, 60, beach);
    let h;
    if (d >= 0) { const t = Math.min(1, d / W), e = 1 - (1 - t) * (1 - t); h = SEA_LEVEL + (PLATEAU - SEA_LEVEL) * e; }
    else h = Math.max(-3.2, SEA_LEVEL + d * 0.11);
    // flatten the corridor under roads that leave the hull so the asphalt ribbon sits just proud of the ground
    for (const r of roadPolys) {
      if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) continue;
      const pr = polyProject(r.pts, x, z);
      let half = r.half;
      if (r.taper) { const L = r.len || (r.len = polyLength(r.pts)); half += 5 * Math.max(1 - pr.dist / 46, 1 - (L - pr.dist) / 46, 0); }
      const q = pr.off - (half + 1.5);
      const road = -0.14;
      if (q <= 0) h = Math.min(h, road);
      else if (q < 7) h = Math.min(h, lerp(road, Math.max(h, road), smoothstep(0, 7, q)));
    }
    return h;
  }

  // sample to a grid (5 m) — the mesh and the physics read exactly the same numbers
  const STEP = 5, N = SIZE / STEP + 1, half = SIZE / 2;
  const H = new Float32Array(N * N), D = new Float32Array(N * N);
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
    const x = -half + ix * STEP, z = -half + iz * STEP;
    H[iz * N + ix] = rawHeight(x, z); D[iz * N + ix] = landDist(x, z);
  }
  function heightAt(x, z) {
    const gx = clamp((x + half) / STEP, 0, N - 1.001), gz = clamp((z + half) / STEP, 0, N - 1.001);
    const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz, i = iz * N + ix;
    return lerp(lerp(H[i], H[i + 1], fx), lerp(H[i + N], H[i + N + 1], fx), fz);
  }

  // mesh
  const pos = [], col = [], idx = [];
  const vmap = new Int32Array(N * N).fill(-1);
  const c = new THREE.Color(), c2 = new THREE.Color();
  const tint = valueNoise(99);
  const vert = (ix, iz) => {
    const k = iz * N + ix;
    if (vmap[k] >= 0) return vmap[k];
    const x = -half + ix * STEP, z = -half + iz * STEP, h = H[k], d = D[k];
    const beach = smoothstep(262, 292, z) * smoothstep(-470, -430, x);
    const grassAmt = (1 - beach) * smoothstep(9, 20, d) * smoothstep(-0.05, 0.08, h);
    c.set(PAL.sand);
    c.lerp(c2.set(PAL.sandWet), smoothstep(0.0, -0.55, h) * 0.8);
    c.lerp(c2.set(PAL.seabed), smoothstep(-0.7, -1.8, h));
    c2.set(PAL.grass).lerp(_c.set(PAL.grassDry), tint(x / 40, z / 40) * 0.5 + 0.5);
    c.lerp(c2, grassAmt);
    const shade = 1 + tint(x / 17, z / 17) * 0.045;
    pos.push(x, h, z); col.push(c.r * shade, c.g * shade, c.b * shade);
    return (vmap[k] = pos.length / 3 - 1);
  };
  const landRects = [];
  for (let iz = 0; iz < N - 1; iz++) for (let ix = 0; ix < N - 1; ix++) {
    const x0 = -half + ix * STEP, z0 = -half + iz * STEP, x1 = x0 + STEP, z1 = z0 + STEP;
    if (x0 >= HULL.x0 && x1 <= HULL.x1 && z0 >= HULL.z0 && z1 <= HULL.z1) continue;
    const k = iz * N + ix;
    if (H[k] < -2.6 && H[k + 1] < -2.6 && H[k + N] < -2.6 && H[k + N + 1] < -2.6) continue;
    const a = vert(ix, iz), b = vert(ix, iz + 1), cc = vert(ix + 1, iz + 1), dd = vert(ix + 1, iz);
    idx.push(a, b, cc, a, cc, dd);
  }
  // land mask rects for the ocean's shallows/foam (10 m runs)
  for (let iz = 0; iz < N - 1; iz += 2) {
    let run = -1;
    for (let ix = 0; ix < N; ix += 2) {
      const land = D[iz * N + ix] > 0 || (-half + ix * STEP >= HULL.x0 && -half + ix * STEP <= HULL.x1 && -half + iz * STEP >= HULL.z0 && -half + iz * STEP <= HULL.z1);
      if (land && run < 0) run = ix;
      if ((!land || ix >= N - 2) && run >= 0) {
        const xa = -half + run * STEP, xb = -half + ix * STEP;
        landRects.push({ x: (xa + xb) / 2, z: -half + iz * STEP + STEP, w: xb - xa, d: STEP * 2 });
        run = -1;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  mesh.name = 'terrain'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
  return { mesh, heightAt, landDist, landRects };
}

// ------------------------------------------------------------------ streets, blocks, markings
const BLOCK_LOOK = {
  downtown: { ring: PAL.pavement, fill: PAL.pavementDark },
  oldtown: { ring: PAL.cobble, fill: PAL.cobbleFill },
  strand: { ring: PAL.hotel, fill: PAL.hotelFill },
  docks: { ring: PAL.pavementDark, fill: PAL.concrete },
  heights: { ring: PAL.pavement, fill: PAL.lawn },
  park: { ring: PAL.pavement, fill: PAL.park },
};

export function buildGround(layout, decals) {
  const group = new THREE.Group();
  group.name = 'ground';
  const rnd = makeRandom(4401);
  const asphalt = new Geo(), slabs = new Geo(), marks = decals || new Geo();
  const { nodes, segments } = layout;
  const Y = 0.022; // paint height above the surface (kept apart by polygonOffset)

  // --- asphalt base under the whole hull
  asphalt.rect(HULL.x0 - 1.5, HULL.z0 - 1.5, HULL.x1, HULL.z1 + 1.5, 0, PAL.asphalt);

  // --- Corniche ribbon with shoulders
  const cor = layout.corniche, cp = cor.pts, cl = polyLength(cp);
  const halfAt = (dist) => {
    const a = smoothstep(46, 0, dist), b = smoothstep(46, 0, cl - dist);
    return cor.width / 2 + a * (cor.widthA / 2 - cor.width / 2) + b * (cor.widthB / 2 - cor.width / 2);
  };
  const corSamples = [];
  { let acc = 0;
    for (let i = 0; i < cp.length; i++) {
      if (i > 0) acc += Math.hypot(cp[i][0] - cp[i - 1][0], cp[i][1] - cp[i - 1][1]);
      const a = cp[Math.max(0, i - 1)], b = cp[Math.min(cp.length - 1, i + 1)];
      let fx = b[0] - a[0], fz = b[1] - a[1]; const l = Math.hypot(fx, fz); fx /= l; fz /= l;
      corSamples.push({ x: cp[i][0], z: cp[i][1], fx, fz, rx: -fz, rz: fx, dist: acc, half: halfAt(acc) });
    } }
  for (let i = 0; i < corSamples.length - 1; i++) {
    const s = corSamples[i], e = corSamples[i + 1];
    const P = (q, off, y) => [q.x + q.rx * off, y, q.z + q.rz * off];
    asphalt.quadUp(P(s, -s.half, 0), P(s, s.half, 0), P(e, e.half, 0), P(e, -e.half, 0), PAL.asphalt);
    for (const side of [-1, 1]) {
      const a0 = P(s, side * s.half, KERB), a1 = P(s, side * (s.half + 1.8), KERB), b0 = P(e, side * e.half, KERB), b1 = P(e, side * (e.half + 1.8), KERB);
      slabs.quadUp(a0, a1, b1, b0, side > 0 ? PAL.pavement : PAL.pavementDark);
      // kerb face towards the road and a skirt outside
      const k0 = P(s, side * s.half, -0.2), k1 = P(e, side * e.half, -0.2), o0 = P(s, side * (s.half + 1.8), -0.5), o1 = P(e, side * (e.half + 1.8), -0.5);
      if (side > 0) { slabs.quad(a0, b0, k1, k0, PAL.kerb); slabs.quad(b1, a1, o0, o1, PAL.kerb); }
      else { slabs.quad(b0, a0, k0, k1, PAL.kerb); slabs.quad(a1, b1, o1, o0, PAL.kerb); }
    }
    // paint: edge lines + centre dashes
    for (const side of [-1, 1]) {
      marks.quadUp(P(s, side * (s.half - 1.9), Y), P(s, side * (s.half - 1.75), Y), P(e, side * (e.half - 1.75), Y), P(e, side * (e.half - 1.9), Y), PAL.white);
    }
    if (i % 2 === 0 && s.dist > 8 && s.dist < cl - 8) marks.quadUp(P(s, -0.09, Y), P(s, 0.09, Y), P(e, 0.09, Y), P(e, -0.09, Y), PAL.yellow);
  }

  // --- Lantern Bridge approach roads + turnaround (the deck itself comes from the landmark)
  const BR = layout.bridge, PT = layout.point, bw = BR.width / 2;
  asphalt.rect(BR.x - bw, HULL.z1, BR.x + bw, HULL.z1 + 4.6, 0, PAL.asphalt);
  asphalt.rect(PT.x - bw, PT.turnZ - 13.6, PT.x + bw, PT.turnZ + 3, 0, PAL.asphalt);
  { const disc = []; for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; disc.push([PT.x + Math.cos(a) * PT.turnR, PT.turnZ + 3 + Math.sin(a) * PT.turnR]); }
    asphalt.poly(disc, 0.004, PAL.asphalt);
    const isle = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; isle.push([PT.x + Math.cos(a) * 4.2, PT.turnZ + 3 + Math.sin(a) * 4.2]); }
    slabs.poly(isle, KERB, PAL.lawn); slabs.wall(isle, -0.1, KERB, PAL.kerb); }

  // --- blocks
  for (const b of layout.blocks) {
    const look = BLOCK_LOOK[b.district] || BLOCK_LOOK.downtown;
    const j = 1 + (rnd() - 0.5) * 0.05;
    const shade = (hex) => _c.set(hex).multiplyScalar(j).getHex();
    if (b.kind === 'strip') { slabs.box(b.x0, b.z0, b.x1, b.z1, -0.3, KERB, PAL.pavement, PAL.kerb); continue; }
    if (b.kind === 'apron') {
      slabs.rect(b.x0, b.z0, b.x1, b.z1, KERB, PAL.concrete);
      slabs.wall([[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]], -3.4, KERB, PAL.concreteDark);
      // quay edge capping + mooring stripe
      marks.rect(b.x1 - 1.4, b.z0 + 0.5, b.x1 - 0.2, b.z1 - 0.5, KERB + Y, PAL.yellow);
      continue;
    }
    if (b.kind === 'boardwalk') {
      // planks in alternating tones
      const n = Math.round(b.w / 1.6), tones = [0xc79a63, 0xc29460, 0xcda069, 0xbf915c, 0xc79a63];
      for (let i = 0; i < n; i++) {
        const xa = lerp(b.x0, b.x1, i / n), xb = lerp(b.x0, b.x1, (i + 1) / n);
        slabs.rect(xa, b.z0 + 2.2, xb, b.z1, KERB, tones[Math.floor(rnd() * tones.length)]);
      }
      slabs.rect(b.x0, b.z0, b.x1, b.z0 + 2.2, KERB, PAL.hotel);
      slabs.wall([[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]], -0.9, KERB, PAL.kerb);
      continue;
    }
    const R = 4.5;
    const outer = roundedRect(b.x0, b.z0, b.x1, b.z1, R);
    const inner = roundedRect(b.x0 + SIDEWALK, b.z0 + SIDEWALK, b.x1 - SIDEWALK, b.z1 - SIDEWALK, Math.max(0.5, R - SIDEWALK));
    let ring = look.ring, fill = look.fill;
    if (b.kind === 'plaza') { ring = PAL.plazaDark; fill = PAL.plaza; }
    slabs.ring(outer, inner, KERB, shade(ring));
    slabs.poly(inner, KERB, shade(fill));
    slabs.wall(outer, -0.3, KERB, PAL.kerb);
  }

  // --- The Strand: planted median between junctions
  const strandSegs = segments.filter((s) => s.kind === 'boulevard');
  const medians = [];
  for (const s of strandSegs) {
    const A = nodes[s.a], B = nodes[s.b];
    const xa = A.x + A.hx + 9, xb = B.x - B.hx - 9;
    if (xb - xa < 12) continue;
    const o = roundedRect(xa, s.z0 - 1.0, xb, s.z0 + 1.0, 0.95, 3);
    slabs.poly(o, KERB + 0.03, PAL.median); slabs.wall(o, -0.1, KERB + 0.03, PAL.pavement);
    medians.push({ x0: xa, x1: xb, z: s.z0 });
  }

  // --- painted markings
  const dash = (cx, cz, dx, dz, from, to, on, off, width, col) => {
    for (let t = from; t + on <= to + 0.01; t += on + off) marks.strip(cx + dx * (t + on / 2), cz + dz * (t + on / 2), dx, dz, on, width, Y, col);
  };
  const junction = (n) => n.kind === '4way' || n.kind === 't';
  for (const s of segments) {
    if (s.axis === 'curve' || s.kind === 'bridge') continue;
    const A = nodes[s.a], B = nodes[s.b];
    const dx = s.axis === 'z' ? 1 : 0, dz = s.axis === 'x' ? 1 : 0;
    const len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0);
    const ia = s.axis === 'x' ? A.hz : A.hx, ib = s.axis === 'x' ? B.hz : B.hx;
    const from = ia + (junction(A) ? 4.6 : 0.3), to = len - ib - (junction(B) ? 4.6 : 0.3);
    const px = dz, pz = -dx; // perpendicular (to the left of travel a→b)
    const line = (off, width, col, f = from, t = to) => marks.strip(s.x0 + dx * (f + t) / 2 + px * off, s.z0 + dz * (f + t) / 2 + pz * off, dx, dz, t - f, width, Y, col);
    const half = s.width / 2;
    if (s.kind === 'street') {
      dash(s.x0, s.z0, dx, dz, from + 1, to - 1, 3, 4.5, 0.16, PAL.yellow);
      for (const sd of [-1, 1]) {
        line(sd * 3.55, 0.1, PAL.white);
        for (let t = from + 3; t < to - 2; t += 6.2) marks.strip(s.x0 + dx * t + px * sd * 4.15, s.z0 + dz * t + pz * sd * 4.15, px, pz, 1.1, 0.1, Y, PAL.white);
      }
    } else if (s.kind === 'avenue') {
      line(0.22, 0.13, PAL.yellow); line(-0.22, 0.13, PAL.yellow);
      for (const sd of [-1, 1]) {
        dash(s.x0 + px * sd * 4.0, s.z0 + pz * sd * 4.0, dx, dz, from + 1, to - 1, 3, 6, 0.14, PAL.white);
        line(sd * 7.55, 0.1, PAL.white);
        for (let t = from + 3; t < to - 2; t += 6.2) marks.strip(s.x0 + dx * t + px * sd * 8.15, s.z0 + dz * t + pz * sd * 8.15, px, pz, 1.1, 0.1, Y, PAL.white);
      }
    } else if (s.kind === 'boulevard') {
      for (const sd of [-1, 1]) {
        dash(s.x0 + px * sd * 4.5, s.z0 + pz * sd * 4.5, dx, dz, from + 1, to - 1, 3, 6, 0.14, PAL.white);
        line(sd * 8.05, 0.12, PAL.white); line(sd * 9.5, 0.1, PAL.white);
        for (let t = from + 3; t < to - 2; t += 6.2) marks.strip(s.x0 + dx * t + px * sd * 10.1, s.z0 + dz * t + pz * sd * 10.1, px, pz, 1.1, 0.1, Y, PAL.white);
      }
      const hasMedian = to - from > 30;
      if (!hasMedian) { line(0.22, 0.13, PAL.yellow); line(-0.22, 0.13, PAL.yellow); }
    }
    // stop lines + zebra crossings at real junctions
    for (const [node, at, dir] of [[A, ia, 1], [B, len - ib, -1]]) {
      if (!junction(node)) continue;
      const base = at + dir * 0.7;            // crossing starts just outside the junction box
      const stripes = Math.floor((s.width - 1.2) / 1.25);
      for (let k = 0; k < stripes; k++) {
        const off = (k - (stripes - 1) / 2) * 1.25;
        marks.strip(s.x0 + dx * (base + dir * 1.35) + px * off, s.z0 + dz * (base + dir * 1.35) + pz * off, dx, dz, 2.7, 0.62, Y, PAL.white);
      }
      // stop line across the lanes that approach the junction (right-hand traffic)
      const side = dir === 1 ? 1 : -1;       // lanes heading towards node A are on the left of a→b
      marks.strip(s.x0 + dx * (base + dir * 3.45) + px * side * half / 2, s.z0 + dz * (base + dir * 3.45) + pz * side * half / 2, px, pz, half - 0.5, 0.42, Y, PAL.white);
    }
  }

  const stdMat = (extra = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, ...extra });
  const mk = (geo, mat, name, shadow = true) => {
    const m = new THREE.Mesh(geo.build(), mat);
    m.name = name; m.receiveShadow = shadow; m.matrixAutoUpdate = false; m.frustumCulled = false;
    group.add(m); return m;
  };
  const asphaltMesh = mk(asphalt, stdMat({ roughness: 0.96 }), 'asphalt');
  const slabMesh = mk(slabs, stdMat({ flatShading: true }), 'blocks');
  return { group, asphaltMesh, slabMesh, medians, corSamples, finishDecals: () => mk(marks, stdMat({ roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 }), 'markings') };
}
