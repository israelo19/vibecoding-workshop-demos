// Marlow Bay — buildings.
//
//   buildBuilding(style, { width, depth, floors, seed, signText }) → THREE.Group   (entrance on +Z, origin at ground centre)
//   suggestBuilding(district, rng)  → { style, floors:[min,max], width:[min,max], depth:[min,max] }
//   setNight(amount)                → 0 day … 1 night: windows switch on one by one through dusk, signs glow
//   BUILDING_STYLES, BUILDING_INFO (default / minimum lot sizes per style), BUSINESS_NAMES
//
// userData = { style, width, depth, height, floors, name, door: Vector3, colliders: [{ x, z, w, d, h }], triangles, drawCalls }
//   + vehicleSpot: Vector3  — where a car should pull up (paint-shop, garage, taxi-depot, gas-station, parking-garage)
//   + bays: [{ x, z, w, d }] — open service bays a car can actually drive into (paint-shop, garage, taxi-depot);
//                              their colliders are the piers and the rear wall, not a solid box
//   + canopy: { x, z, w, d, clearance } — gas-station roof; only its pillars/pump islands and the kiosk collide
//
// How it stays cheap: every building is ≤ 5 draw calls (in practice 2–4): one shadow-casting "mass" mesh (walls,
// roofs, awnings — a few hundred triangles) and one non-casting "detail" mesh (glazing, frames, trim, clutter), both
// drawn with two materials that are shared by the whole city (colour is per-vertex), plus small sign textures that
// are cached by text. Lit windows are a per-vertex `glow` attribute driven by one shared uniform, so night costs
// nothing. A lot smaller than a style's minimum is still honoured — the model is squeezed to fit.
import * as THREE from 'three';

export const BUILDING_STYLES = [
  'tower-glass', 'tower-deco', 'office', 'apartment', 'shopfront', 'hotel', 'house', 'bungalow', 'warehouse',
  'parking-garage', 'diner', 'gas-station', 'paint-shop', 'clothing-shop', 'police-station', 'garage',
  'market-hall', 'taxi-depot', 'beach-bar', 'kiosk',
];

// ───────────────────────────────────────── utilities ─────────────────────────────────────────
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TAU = Math.PI * 2;

function hashStr(s) {
  let h = 2166136261;
  s = String(s);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function makeRng(seed) {
  let a = hashStr(seed == null ? Math.random() : seed);
  const f = () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f(); f(); f();
  f.r = (lo, hi) => lo + f() * (hi - lo);
  f.i = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length) % arr.length];
  f.chance = (p) => f() < p;
  f.shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; };
  return f;
}

// ───────────────────────────────────────── palette ─────────────────────────────────────────
const _tc = new THREE.Color();
const lin = (hex) => { _tc.set(hex); return [_tc.r, _tc.g, _tc.b]; };
const mul = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const HEX = {
  whitewash: '#F6EFE2', ochre: '#E3A53A', sunflower: '#F7C531', terracotta: '#C9573A', coral: '#EF6F57',
  cobalt: '#2757C9', turquoise: '#19A7A8', deepsea: '#0B5F74', bottle: '#1F7A55', palm: '#3FA45B',
  plum: '#6B3E75', asphalt: '#3B4048', pavement: '#C7BFAE', sand: '#EAD9A8', navy: '#111C36', amber: '#FFC46B',
  // tints derived from the port-town palette
  cream: '#FBF1D6', peach: '#F4B58A', rose: '#EFA38F', apricot: '#F0BC5E', mint: '#A8D8C6', sky: '#A9D3E0',
  aqua: '#6CC5C1', stone: '#D9CDB8', concrete: '#B5AFA3', slate: '#5B6672', steel: '#9DAAB3',
  wood: '#8A5A3B', darkwood: '#5C3B27', straw: '#D8B565', strawdark: '#B8904A', rust: '#A9512F',
  tile: '#C9573A', tiledark: '#B24A30', tilelight: '#D66C4B', ink: '#1B2233', leaf: '#2F8F4E',
  brick: '#B8553A', lilac: '#B9A0C4', butter: '#F8DF8C', glassdark: '#1D4A5C', glasslight: '#7FB7C4',
  red: '#D9432F', tyre: '#22262B', chrome: '#C9D3D8',
};
const P = {};
for (const k in HEX) P[k] = lin(HEX[k]);

const TILES = [P.tile, P.tiledark, P.tilelight, lin('#BF5B3F'), lin('#C46242')];
const GLOWS = [lin('#FFC46B'), lin('#FFB14E'), lin('#FFC873'), lin('#FFD591'), lin('#FFA23F'), lin('#FFBC5E'), lin('#FF9C3A')];
const CAR_COLS = [P.coral, P.cobalt, P.whitewash, P.sunflower, P.turquoise, P.slate, P.bottle, P.plum, P.red];

function pickGlow(R, k = 1) {
  const c = R.pick(GLOWS);
  const s = R.r(0.62, 1) * k;
  return [Math.min(1, c[0] * s), Math.min(1, c[1] * s), Math.min(1, c[2] * s), R.r(0.22, 0.82)];
}
const dimGlow = (g, f = 0.6) => [g[0] * f, g[1] * f * 0.9, g[2] * f * 0.8, g[3]];
const glowOf = (c, k = 1, thr = 0.3) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), thr];

// ───────────────────────────────────────── geometry builder ─────────────────────────────────────────
class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; this.ix = []; this.nv = 0; this.maxY = 0; }

  quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, c1, c2, g1, g2) {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    let vx = dx - ax, vy = dy - ay, vz = dz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    let l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) { // degenerate a/d edge → use c
      vx = cx - ax; vy = cy - ay; vz = cz - az;
      nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx;
      l = Math.hypot(nx, ny, nz) || 1;
    }
    nx /= l; ny /= l; nz /= l;
    if (!c2) c2 = c1;
    this.p.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
    this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.c.push(c1[0], c1[1], c1[2], c1[0], c1[1], c1[2], c2[0], c2[1], c2[2], c2[0], c2[1], c2[2]);
    if (g1) {
      if (!g2) g2 = g1;
      this.g.push(g1[0], g1[1], g1[2], g1[3], g1[0], g1[1], g1[2], g1[3], g2[0], g2[1], g2[2], g2[3], g2[0], g2[1], g2[2], g2[3]);
    } else this.g.push(0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1);
    const v = this.nv;
    this.ix.push(v, v + 1, v + 2, v, v + 2, v + 3);
    this.nv += 4;
    const my = Math.max(ay, by, cy, dy);
    if (my > this.maxY) this.maxY = my;
  }

  tri(ax, ay, az, bx, by, bz, cx, cy, cz, col, g) {
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    this.p.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.c.push(col[0], col[1], col[2], col[0], col[1], col[2], col[0], col[1], col[2]);
    if (g) this.g.push(g[0], g[1], g[2], g[3], g[0], g[1], g[2], g[3], g[0], g[1], g[2], g[3]);
    else this.g.push(0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1);
    const v = this.nv;
    this.ix.push(v, v + 1, v + 2);
    this.nv += 3;
    const my = Math.max(ay, by, cy);
    if (my > this.maxY) this.maxY = my;
  }

  // axis-aligned box from min to max corner. o.skip: any of '+x','-x','+z','-z','+y'; o.under adds the bottom face;
  // o.top = colour for the top face; o.g = darkening factor for the bottom edge of the sides (painted gradient)
  box(x0, y0, z0, x1, y1, z1, col, o) {
    const s = (o && o.skip) || '';
    const cb = o && o.g ? mul(col, o.g) : col;
    const gl = o && o.glow;
    if (!s.includes('+z')) this.quad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, cb, col, gl);
    if (!s.includes('-z')) this.quad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, cb, col, gl);
    if (!s.includes('+x')) this.quad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, cb, col, gl);
    if (!s.includes('-x')) this.quad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, cb, col, gl);
    if (!s.includes('+y')) { const t = (o && o.top) || col; this.quad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, t, t, gl); }
    if (o && o.under) { const u = o.underCol || mul(col, 0.7); this.quad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, u, u, o.underGlow); }
  }

  // vertical cylinder / frustum / cone. r1 = top radius (0 → cone)
  cyl(cx, y0, cz, r0, r1, h, seg, col, o) {
    const rot = (o && o.rot) || 0;
    const cb = o && o.g ? mul(col, o.g) : col;
    const gl = o && o.glow;
    const y1 = y0 + h;
    for (let i = 0; i < seg; i++) {
      const a0 = rot + (i / seg) * TAU, a1 = rot + ((i + 1) / seg) * TAU;
      const s0 = Math.sin(a0), c0 = Math.cos(a0), s1 = Math.sin(a1), c1 = Math.cos(a1);
      if (r1 > 1e-4) this.quad(cx + r0 * s0, y0, cz + r0 * c0, cx + r0 * s1, y0, cz + r0 * c1, cx + r1 * s1, y1, cz + r1 * c1, cx + r1 * s0, y1, cz + r1 * c0, cb, col, gl);
      else this.tri(cx + r0 * s0, y0, cz + r0 * c0, cx + r0 * s1, y0, cz + r0 * c1, cx, y1, cz, col, gl);
      if (r1 > 1e-4 && !(o && o.noTop)) this.tri(cx, y1, cz, cx + r1 * s0, y1, cz + r1 * c0, cx + r1 * s1, y1, cz + r1 * c1, (o && o.top) || col, gl);
      if (o && o.under) this.tri(cx, y0, cz, cx + r0 * s1, y0, cz + r0 * c1, cx + r0 * s0, y0, cz + r0 * c0, mul(col, 0.65));
    }
  }

  // square-section ring standing in the vertical plane spanned by horizontal (ex, ez) and +Y
  ring(cx, cy, cz, ex, ez, rad, tube, thick, seg, col, colSide) {
    const nx = -ez, nz = ex; // ring axis
    const ro = rad + tube / 2, ri = rad - tube / 2, ht = thick / 2;
    const pt = (r, a, s) => [cx + ex * Math.cos(a) * r + nx * s, cy + Math.sin(a) * r, cz + ez * Math.cos(a) * r + nz * s];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU;
      const o0f = pt(ro, a0, ht), o1f = pt(ro, a1, ht), o0b = pt(ro, a0, -ht), o1b = pt(ro, a1, -ht);
      const i0f = pt(ri, a0, ht), i1f = pt(ri, a1, ht), i0b = pt(ri, a0, -ht), i1b = pt(ri, a1, -ht);
      const q = (a, b, c, d, cc) => this.quad(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2], cc, cc);
      q(o0f, o0b, o1b, o1f, col);               // outer tread
      q(i0b, i0f, i1f, i1b, mul(col, 0.7));     // inner
      q(i0f, o0f, o1f, i1f, colSide || col);    // front side
      q(o0b, i0b, i1b, o1b, colSide || col);    // back side
    }
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    const n8 = new Int8Array(this.n.length);
    for (let i = 0; i < n8.length; i++) n8[i] = Math.round(this.n[i] * 127);
    g.setAttribute('normal', new THREE.BufferAttribute(n8, 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    const g8 = new Uint8Array(this.g.length);
    for (let i = 0; i < g8.length; i++) g8[i] = Math.round(clamp(this.g[i], 0, 1) * 255);
    g.setAttribute('glow', new THREE.BufferAttribute(g8, 4, true));
    g.setIndex(new THREE.BufferAttribute(this.nv > 65535 ? new Uint32Array(this.ix) : new Uint16Array(this.ix), 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

// ───────────────────────────────────────── shared materials ─────────────────────────────────────────
const NIGHT = { value: 0 };
const GLOW_GAIN = { value: 1.3 };

function patchGlow(sh) {
  sh.uniforms.uMBNight = NIGHT;
  sh.uniforms.uMBGain = GLOW_GAIN;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 glow;\nuniform float uMBNight;\nvarying vec3 vMBGlow;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMBGlow = glow.rgb * smoothstep(glow.a - 0.1, glow.a + 0.1, uMBNight);');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uMBGain;\nvarying vec3 vMBGlow;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vMBGlow * uMBGain;');
}
function makeBodyMat(name, extra) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.86, metalness: 0.0, ...extra });
  m.name = name;
  m.onBeforeCompile = patchGlow;
  m.customProgramCacheKey = () => 'marlow-building-body-glow-1';
  return m;
}
// Two materials serve every building in the city: the shadow-casting masses, and the trim/glazing layer, which is
// pulled a few depth-buffer steps toward the camera so windows never z-fight with their walls on the far skyline.
const BODY_MAT = makeBodyMat('marlow-building-body');
const DETAIL_MAT = makeBodyMat('marlow-building-detail', { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 });

// ───────────────────────────────────────── sign textures (cached by kind + text) ─────────────────────────────────────────
const SIGN_CACHE = new Map();
const SIGN_FONTS = [
  '800 {s}px "Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", sans-serif',
  '700 {s}px Futura, "Trebuchet MS", sans-serif',
  '700 {s}px Rockwell, "Courier New", serif',
  'italic 700 {s}px Georgia, "Times New Roman", serif',
  '700 {s}px "Gill Sans", "Gill Sans MT", Calibri, sans-serif',
  '700 {s}px Copperplate, "Copperplate Gothic Bold", serif',
  '700 {s}px "American Typewriter", Rockwell, serif',
  '400 {s}px "Marker Felt", "Comic Sans MS", cursive',
  '700 {s}px Didot, "Bodoni 72", Georgia, serif',
  '700 {s}px "Arial Rounded MT Bold", "Helvetica Neue", sans-serif',
  '700 {s}px Optima, Candara, sans-serif',
  '700 {s}px Baskerville, Georgia, serif',
];
const F_COND = SIGN_FONTS[0], F_FUTURA = SIGN_FONTS[1], F_SLAB = SIGN_FONTS[2], F_ITALIC = SIGN_FONTS[3],
  F_COPPER = SIGN_FONTS[5], F_MARKER = SIGN_FONTS[7], F_DIDOT = SIGN_FONTS[8], F_ROUND = SIGN_FONTS[9];

const SIGN_LOOKS = [
  [HEX.cream, HEX.cobalt, HEX.cobalt], [HEX.cobalt, HEX.cream, HEX.sunflower], [HEX.terracotta, HEX.cream, HEX.cream],
  [HEX.bottle, HEX.sunflower, HEX.sunflower], [HEX.sunflower, HEX.navy, HEX.navy], [HEX.plum, HEX.cream, HEX.amber],
  [HEX.turquoise, HEX.cream, HEX.cream], [HEX.navy, HEX.amber, HEX.amber], [HEX.coral, HEX.cream, HEX.navy],
  [HEX.whitewash, HEX.terracotta, HEX.terracotta], [HEX.deepsea, HEX.butter, HEX.butter], [HEX.sand, HEX.bottle, HEX.bottle],
  [HEX.ochre, HEX.navy, HEX.whitewash], [HEX.cream, HEX.plum, HEX.coral], [HEX.whitewash, HEX.deepsea, HEX.coral],
];
const SIGN_GAIN = {
  shop: 0.6, paint: 0.7, patrol: 0.9, taxi: 1.0, garage: 0.6, diner: 0.95, fuel: 0.95, hotel: 0.95, market: 0.45,
  wood: 0.4, boutique: 0.7, wall: 0.0, plaque: 0.2, park: 1.0, vertical: 1.0, price: 0.9, kiosk: 0.8, crown: 1.0,
};

function fitFont(ctx, text, tpl, maxW, size) {
  for (let s = size; s > 10; s -= 2) {
    ctx.font = tpl.replace('{s}', s);
    if (ctx.measureText(text).width <= maxW) return s;
  }
  return 10;
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawSign(kind, text, cv) {
  const ctx = cv.getContext('2d');
  const w = cv.width, h = cv.height;
  const hs = hashStr(text + '|' + kind);
  const R = makeRng(hs);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = (txt, tpl, color, { maxW = w - 56, size = h * 0.56, y = h / 2 + 2, x = w / 2, stroke, strokeW = 8, shadow } = {}) => {
    fitFont(ctx, txt, tpl, maxW, size);
    if (shadow) { ctx.fillStyle = shadow; ctx.fillText(txt, x + 3, y + 4); }
    if (stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = strokeW; ctx.strokeStyle = stroke; ctx.strokeText(txt, x, y); }
    ctx.fillStyle = color;
    ctx.fillText(txt, x, y);
  };
  const fill = (c) => { ctx.fillStyle = c; ctx.fillRect(0, 0, w, h); };
  const border = (c, inset = 8, lw = 5, r = 10) => { ctx.strokeStyle = c; ctx.lineWidth = lw; rrect(ctx, inset, inset, w - inset * 2, h - inset * 2, r); ctx.stroke(); };
  const diamond = (x, y, s, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y); ctx.closePath(); ctx.fill(); };

  switch (kind) {
    case 'paint': {
      fill(HEX.whitewash);
      const cols = [HEX.coral, HEX.turquoise, HEX.sunflower, HEX.cobalt, HEX.palm, HEX.plum, HEX.ochre];
      for (let i = 0; i < 9; i++) {
        const c = cols[i % cols.length];
        const x = (i / 8) * w + R.r(-20, 20), y = i % 2 ? R.r(-6, 22) : R.r(h - 22, h + 6), r = R.r(26, 46);
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        for (let k = 0; k < 5; k++) { const a = R.r(0, TAU), d = r * R.r(1.05, 1.6); ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, R.r(3, 9), 0, TAU); ctx.fill(); }
        if (i % 2) { const dw = R.r(8, 14), dl = R.r(26, 52); rrect(ctx, x - dw / 2 + R.r(-12, 12), y, dw, r + dl, dw / 2); ctx.fill(); }
      }
      label(text.toUpperCase(), F_COND, HEX.navy, { stroke: HEX.whitewash, strokeW: 12, size: h * 0.6 });
      break;
    }
    case 'patrol': {
      fill(HEX.cobalt);
      ctx.fillStyle = HEX.whitewash; ctx.fillRect(0, 10, w, 6); ctx.fillRect(0, h - 16, w, 6);
      ctx.fillStyle = HEX.sunflower; ctx.fillRect(0, 0, w, 7); ctx.fillRect(0, h - 7, w, 7);
      const shield = (x) => {
        ctx.fillStyle = HEX.sunflower;
        ctx.beginPath(); ctx.moveTo(x - 22, 34); ctx.lineTo(x + 22, 34); ctx.lineTo(x + 22, 68); ctx.quadraticCurveTo(x + 18, 90, x, 98); ctx.quadraticCurveTo(x - 18, 90, x - 22, 68); ctx.closePath(); ctx.fill();
        ctx.fillStyle = HEX.cobalt; ctx.beginPath(); ctx.arc(x, 60, 9, 0, TAU); ctx.fill();
        ctx.fillRect(x - 2.5, 60, 5, 24); ctx.fillRect(x - 12, 76, 24, 5);
      };
      shield(46); shield(w - 46);
      label(text.toUpperCase(), F_COND, HEX.whitewash, { maxW: w - 170, size: h * 0.6 });
      break;
    }
    case 'taxi': {
      fill(HEX.sunflower);
      const s = 14;
      for (let x = 0; x < w; x += s) for (let r = 0; r < 2; r++) {
        ctx.fillStyle = ((x / s + r) & 1) ? HEX.ink : HEX.whitewash;
        ctx.fillRect(x, r * s, s, s); ctx.fillRect(x, h - (r + 1) * s, s, s);
      }
      label(text.toUpperCase(), F_FUTURA, HEX.ink, { size: h * 0.5, maxW: w - 48 });
      break;
    }
    case 'garage': {
      fill(HEX.asphalt);
      for (const x0 of [0, w - 64]) {
        ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, 64, h); ctx.clip();
        for (let i = -4; i < 8; i++) { ctx.fillStyle = i & 1 ? HEX.sunflower : HEX.ink; ctx.beginPath(); ctx.moveTo(x0 + i * 24, h); ctx.lineTo(x0 + i * 24 + 24, h); ctx.lineTo(x0 + i * 24 + 24 + h * 0.6, 0); ctx.lineTo(x0 + i * 24 + h * 0.6, 0); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
      label(text.toUpperCase(), F_COND, HEX.sunflower, { maxW: w - 170, size: h * 0.62 });
      break;
    }
    case 'diner': {
      fill(hs & 1 ? HEX.coral : HEX.turquoise);
      ctx.fillStyle = HEX.cream; ctx.fillRect(0, 8, w, 5); ctx.fillRect(0, h - 13, w, 5);
      label(text, F_ITALIC, HEX.cream, { size: h * 0.62, shadow: 'rgba(17,28,54,0.45)', maxW: w - 80 });
      diamond(26, h / 2, 9, HEX.sunflower); diamond(w - 26, h / 2, 9, HEX.sunflower);
      break;
    }
    case 'fuel': {
      fill(HEX.whitewash);
      ctx.fillStyle = HEX.coral; ctx.fillRect(0, h - 26, w, 26);
      ctx.fillStyle = HEX.sunflower; ctx.fillRect(0, h - 34, w, 8);
      label(text.toUpperCase(), F_FUTURA, HEX.cobalt, { size: h * 0.5, y: h / 2 - 12 });
      break;
    }
    case 'hotel': {
      fill(HEX.navy);
      ctx.strokeStyle = HEX.amber; ctx.lineWidth = 3;
      for (const yy of [12, 19, h - 19, h - 12]) { ctx.beginPath(); ctx.moveTo(18, yy); ctx.lineTo(w - 18, yy); ctx.stroke(); }
      label(text.toUpperCase(), F_DIDOT, HEX.amber, { size: h * 0.5, maxW: w - 70 });
      break;
    }
    case 'market': {
      fill(HEX.bottle); border(HEX.sunflower, 9, 4, 4);
      label(text.toUpperCase(), F_COPPER, HEX.cream, { size: h * 0.5, maxW: w - 90 });
      diamond(30, h / 2, 8, HEX.sunflower); diamond(w - 30, h / 2, 8, HEX.sunflower);
      break;
    }
    case 'wood': {
      fill('#8A5A3B');
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = ['#94623F', '#7F5235', '#8D5D3C', '#855738'][i]; ctx.fillRect(0, (i * h) / 4, w, h / 4 - 3);
        ctx.fillStyle = 'rgba(60,35,20,0.35)';
        for (let k = 0; k < 6; k++) ctx.fillRect(R.r(0, w), (i * h) / 4 + R.r(4, h / 4 - 8), R.r(30, 120), 2);
      }
      label(text, F_MARKER, HEX.cream, { size: h * 0.62, shadow: 'rgba(40,22,12,0.6)', maxW: w - 50 });
      break;
    }
    case 'boutique': {
      fill(HEX.plum); border(HEX.amber, 9, 3, 2);
      label(text, F_DIDOT, HEX.cream, { size: h * 0.52, maxW: w - 100 });
      diamond(32, h / 2, 7, HEX.amber); diamond(w - 32, h / 2, 7, HEX.amber);
      break;
    }
    case 'wall': {
      ctx.clearRect(0, 0, w, h);
      label(text.toUpperCase(), F_COND, HEX.cream, { size: h * 0.86, maxW: w - 16, y: h / 2 + 4 });
      break;
    }
    case 'crown': {
      ctx.clearRect(0, 0, w, h);
      label(text.toUpperCase(), F_FUTURA, HEX.butter, { size: h * 0.8, maxW: w - 16, y: h / 2 + 4 });
      break;
    }
    case 'plaque': {
      fill(HEX.sand); border(HEX.navy, 7, 4, 4);
      label(text.toUpperCase(), F_COPPER, HEX.navy, { size: h * 0.42, maxW: w - 60 });
      break;
    }
    case 'park': {
      fill(HEX.cobalt); border(HEX.whitewash, 9, 7, 16);
      label('P', F_FUTURA, HEX.whitewash, { size: h * 0.8, y: h / 2 + 5 });
      break;
    }
    case 'vertical': {
      const look = [[HEX.navy, HEX.amber, HEX.amber], [HEX.terracotta, HEX.cream, HEX.cream], [HEX.cream, HEX.terracotta, HEX.terracotta], [HEX.plum, HEX.butter, HEX.amber]][hs % 4];
      fill(look[0]);
      ctx.strokeStyle = look[2]; ctx.lineWidth = 5; ctx.strokeRect(8, 8, w - 16, h - 16);
      const chars = text.toUpperCase().replace(/\s+/g, ' ').split('');
      const step = (h - 40) / chars.length;
      const size = Math.min(w * 0.72, step * 0.95);
      ctx.font = F_FUTURA.replace('{s}', Math.round(size));
      ctx.fillStyle = look[1];
      chars.forEach((ch, i) => ctx.fillText(ch, w / 2, 20 + step * (i + 0.5) + 2));
      break;
    }
    case 'price': {
      fill(HEX.whitewash);
      ctx.fillStyle = HEX.cobalt; ctx.fillRect(0, 0, w, 74);
      label(text.toUpperCase(), F_FUTURA, HEX.whitewash, { size: 44, y: 39, maxW: w - 24 });
      const rows = [['REG', HEX.coral], ['PLUS', HEX.cobalt], ['DIESEL', HEX.bottle]];
      rows.forEach((row, i) => {
        const y = 112 + i * 70;
        ctx.textAlign = 'left'; ctx.font = F_COND.replace('{s}', 34); ctx.fillStyle = row[1]; ctx.fillText(row[0], 16, y);
        ctx.textAlign = 'right'; ctx.font = F_SLAB.replace('{s}', 46); ctx.fillStyle = HEX.ink; ctx.fillText((1.2 + R.r(0.1, 0.7)).toFixed(2), w - 14, y);
        ctx.fillStyle = HEX.pavement; ctx.fillRect(12, y + 32, w - 24, 3);
      });
      ctx.textAlign = 'center';
      break;
    }
    case 'kiosk': {
      const a = [HEX.coral, HEX.turquoise, HEX.sunflower, HEX.palm][hs % 4];
      for (let x = 0; x < w; x += 32) { ctx.fillStyle = (x / 32) & 1 ? a : HEX.whitewash; ctx.fillRect(x, 0, 32, h); }
      ctx.fillStyle = HEX.whitewash; rrect(ctx, 26, 18, w - 52, h - 36, 40); ctx.fill();
      ctx.strokeStyle = HEX.navy; ctx.lineWidth = 4; rrect(ctx, 26, 18, w - 52, h - 36, 40); ctx.stroke();
      label(text, F_ROUND, HEX.navy, { size: h * 0.44, maxW: w - 110 });
      break;
    }
    default: { // generic shop board
      const look = SIGN_LOOKS[hs % SIGN_LOOKS.length];
      const font = SIGN_FONTS[(hs >>> 5) % SIGN_FONTS.length];
      const deco = (hs >>> 11) % 4;
      fill(look[0]);
      let maxW = w - 60;
      if (deco === 0) border(look[2], 8, 5, 10);
      else if (deco === 1) { ctx.fillStyle = look[2]; ctx.fillRect(14, 10, w - 28, 5); ctx.fillRect(14, h - 15, w - 28, 5); }
      else if (deco === 2) { border(look[2], 7, 3, 3); border(look[2], 14, 2, 2); diamond(34, h / 2, 8, look[2]); diamond(w - 34, h / 2, 8, look[2]); maxW = w - 110; }
      else { ctx.fillStyle = look[2]; ctx.fillRect(0, h - 14, w, 14); ctx.fillRect(0, 0, w, 6); }
      const txt = (hs >>> 15) % 3 === 0 ? text.toUpperCase() : text;
      label(txt, font, look[1], { size: h * 0.56, maxW });
    }
  }
}

function signEntry(text, kind = 'shop') {
  const key = kind + '|' + text;
  let e = SIGN_CACHE.get(key);
  if (e) return e;
  let cw = clamp(Math.round((text.length * 34 + 130) / 64) * 64, 384, 896), ch = 128;
  if (kind === 'park') { cw = 128; ch = 128; }
  else if (kind === 'vertical') { cw = 128; ch = 512; }
  else if (kind === 'price') { cw = 256; ch = 320; }
  else if (kind === 'wall' || kind === 'crown') { cw = clamp(Math.round((text.length * 46 + 40) / 64) * 64, 256, 1024); }
  let tex;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    drawSign(kind, text, cv);
    tex = new THREE.CanvasTexture(cv);
  } else {
    tex = new THREE.DataTexture(new Uint8Array([246, 239, 226, 255]), 1, 1);
    tex.needsUpdate = true;
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const cut = kind === 'wall' || kind === 'crown';
  const mat = new THREE.MeshStandardMaterial({
    map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.78, metalness: 0,
    alphaTest: cut ? 0.5 : 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -7,
  });
  mat.name = 'marlow-sign:' + key;
  e = { key, tex, mat, aspect: cw / ch, gain: SIGN_GAIN[kind] ?? 0.6 };
  mat.emissiveIntensity = e.gain * NIGHT.value;
  SIGN_CACHE.set(key, e);
  return e;
}

// ───────────────────────────────────────── business names ─────────────────────────────────────────
const NAMES = {
  shop: [
    "Mama Tide's Seafood", 'Pelican Books', 'Bay Leaf Grocer', 'Marlow Hardware', 'Sunny Side Bakery',
    'Tidewater Pharmacy', "Kofi's Barber Shop", 'Driftwood Records', 'Lighthouse Laundry', 'Papaya Juice Co.',
    'Second Wind Cycles', 'Anchor & Thread Tailors', 'Low Tide Surf Shop', 'Mango Street Deli', 'Old Quay Antiques',
    'Blue Heron Café', 'Coral Reef Pets', 'Tamarind Spice House', 'Gull & Compass Maps', "Zuri's Flowers",
    'Pier Pressure Coffee', 'Knot Just Rope', 'The Daily Catch', 'Sandy Paws Grooming', 'Bayside Bodega',
    "Nneka's Kitchen", "Tio Paco's Tacos", 'Moonrise Bakery', 'Wavelength Radio Repair', 'Marlow Bay Post',
    'Saltwater Taffy Co.', 'Harbour Lights Electric', 'Shell & Bone Curios', "Adaeze's Fabrics", 'Sea Glass Jewellers',
    'Hook, Line & Lunch', 'The Rusty Anchor Café', 'Good Tide Noodles', 'Plantain Republic', 'Sunday Paper News',
  ],
  paint: ['Fresh Coat Paint & Body', 'Prism Spray Works', 'Colour Tide Paint Shop'],
  clothing: ['Threadbare Outfitters', 'Loose Ends Boutique', 'Stitch & Tide', 'Sunday Best Tailoring'],
  police: ['Harbour Patrol'],
  garage: ["Dex's Garage", 'Rusty Nut Repairs', 'Okafor Auto Works', "Pit Stop Pete's"],
  diner: ['Starfish Diner', "Sunny's All-Day Diner", 'The Rolling Wave', "Captain Yemi's Grill", 'Salt & Lime'],
  fuel: ['Pelican Fuel', 'Sunrise Fuel Stop', 'Gullwing Gas'],
  taxi: ['Okoro Cabs', 'Bayline Taxi Co.', 'Sunshine Cabs'],
  bar: ['Salt & Lime', 'The Tipsy Turtle', 'Coco Shack', 'Driftwood Bar', "Barnacle Bill's"],
  hotel: ['Hotel Miramar', 'The Coral Crown', 'Seabright Hotel', 'Hotel Palmera', 'The Grand Marlow', 'Casa Marea'],
  market: ['Marlow Market', 'Old Quay Market', 'Fish & Fruit Hall'],
  warehouse: ['Pier 7 Cold Store', 'Bayline Freight', 'Marlow Dry Goods', 'Anchor Shipping', 'Kestrel Cargo', 'North Quay Storage', 'Blue Crab Packing'],
  office: ['Bay Mutual', 'Marlow Trust', 'Tidewater Shipping', 'Harbour Authority', 'Compass Insurance', 'Marlow Courier'],
  tower: ['Meridian', 'Bayline', 'Atlas House', 'Corsair', 'Solana', 'Trident', 'Halcyon'],
  parking: ['Park & Stroll', 'Bay Parking', 'Stack & Go'],
  kiosk: ['Juice Hut', 'Scoops', 'Coco Cold', 'Bay Bites', 'Mango Tango', 'Shave Ice'],
};
export const BUSINESS_NAMES = NAMES;

function pickName(B, cat) {
  const n = B.signText || B.R.pick(NAMES[cat] || NAMES.shop);
  B.name = n;
  return n;
}

// ───────────────────────────────────────── face helpers ─────────────────────────────────────────
// A face is a vertical wall plane: origin at its bottom-left corner (seen from outside), U runs to the viewer's right,
// N points outward. Local coords: (u along the wall, y up, o outward).
function mkFace(ox, oz, ux, uz, len) { return { ox, oz, ux, uz, nx: -uz, nz: ux, len }; }
function faces(x0, z0, x1, z1) {
  const FS = {
    front: mkFace(x0, z1, 1, 0, x1 - x0), px: mkFace(x1, z1, 0, -1, z1 - z0),
    back: mkFace(x1, z0, -1, 0, x1 - x0), nx: mkFace(x0, z0, 0, 1, z1 - z0),
    x0, z0, x1, z1,
  };
  FS.all = [FS.front, FS.px, FS.back, FS.nx];
  FS.sides = [FS.px, FS.back, FS.nx];
  return FS;
}
const fpx = (F, u, o) => F.ox + F.ux * u + F.nx * o;
const fpz = (F, u, o) => F.oz + F.uz * u + F.nz * o;

function fq(G, F, u0, y0, u1, y1, o, c1, c2, g1, g2) {
  const ax = fpx(F, u0, o), az = fpz(F, u0, o), bx = fpx(F, u1, o), bz = fpz(F, u1, o);
  G.quad(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az, c1, c2, g1, g2);
}
// double-sided flat quad
function fq2(G, F, u0, y0, u1, y1, o, c1, cBack) {
  const ax = fpx(F, u0, o), az = fpz(F, u0, o), bx = fpx(F, u1, o), bz = fpz(F, u1, o);
  G.quad(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az, c1, c1);
  const cb = cBack || mul(c1, 0.8);
  G.quad(bx, y0, bz, ax, y0, az, ax, y1, az, bx, y1, bz, cb, cb);
}
// box standing proud of a face from o0 to o1. opt.skip letters: f(ront) t(op) b(ottom) l(eft) r(ight); opt.back adds the rear face
function fb(G, F, u0, y0, u1, y1, o0, o1, col, opt) {
  const s = (opt && opt.skip) || '';
  const gl = opt && opt.glow;
  const a0x = fpx(F, u0, o0), a0z = fpz(F, u0, o0), b0x = fpx(F, u1, o0), b0z = fpz(F, u1, o0);
  const a1x = fpx(F, u0, o1), a1z = fpz(F, u0, o1), b1x = fpx(F, u1, o1), b1z = fpz(F, u1, o1);
  const cb = opt && opt.g ? mul(col, opt.g) : col;
  if (!s.includes('f')) G.quad(a1x, y0, a1z, b1x, y0, b1z, b1x, y1, b1z, a1x, y1, a1z, cb, col, gl);
  if (!s.includes('t')) { const t = (opt && opt.top) || col; G.quad(a1x, y1, a1z, b1x, y1, b1z, b0x, y1, b0z, a0x, y1, a0z, t, t, gl); }
  if (!s.includes('b')) { const u = (opt && opt.underCol) || mul(col, 0.72); G.quad(a0x, y0, a0z, b0x, y0, b0z, b1x, y0, b1z, a1x, y0, a1z, u, u, opt && opt.underGlow); }
  if (!s.includes('l')) G.quad(a0x, y0, a0z, a1x, y0, a1z, a1x, y1, a1z, a0x, y1, a0z, cb, col, gl);
  if (!s.includes('r')) G.quad(b1x, y0, b1z, b0x, y0, b0z, b0x, y1, b0z, b1x, y1, b1z, cb, col, gl);
  if (opt && opt.back) G.quad(b0x, y0, b0z, a0x, y0, a0z, a0x, y1, a0z, b0x, y1, b0z, cb, col, gl);
}
const SK_B = { skip: 'b' }, SK_TB = { skip: 'tb' }, SK_LR = { skip: 'lr' }, SK_LRB = { skip: 'lrb' }, SK_FLAT = { skip: 'tblr' };

// solid wall block → faces
function block(B, x0, z0, x1, z1, y0, y1, col, o) {
  const G = (o && o.geo) || B.M;
  G.box(x0, y0, z0, x1, y1, z1, col, { g: (o && o.g) ?? 0.88, skip: ((o && o.skip) || '') + (o && o.top ? '' : '+y'), top: o && o.top });
  const FS = faces(x0, z0, x1, z1);
  FS.y0 = y0; FS.y1 = y1;
  return FS;
}

// ───────────────────────────────────────── signs ─────────────────────────────────────────
function addSignQuad(B, e, a, b, c, d, double) {
  let list = B.signs.get(e);
  if (!list) {
    if (B.signs.size >= 3) return false;
    list = [];
    B.signs.set(e, list);
  }
  list.push([a, b, c, d]);
  if (double) list.push([b, a, d, c]);
  return true;
}

function faceSign(B, F, uc, yc, maxW, h, out, text, kind, o = {}) {
  const e = signEntry(text, kind);
  let w = h * e.aspect;
  if (w > maxW) { w = maxW; h = w / e.aspect; }
  const u0 = uc - w / 2, u1 = uc + w / 2, y0 = yc - h / 2, y1 = yc + h / 2;
  const m = o.margin ?? 0.07;
  if (o.board) fb(B.T, F, u0 - m, y0 - m, u1 + m, y1 + m, o.back ?? 0, out - 0.015, o.board, o.boardOpt);
  addSignQuad(B, e, [fpx(F, u0, out), y0, fpz(F, u0, out)], [fpx(F, u1, out), y0, fpz(F, u1, out)], [fpx(F, u1, out), y1, fpz(F, u1, out)], [fpx(F, u0, out), y1, fpz(F, u0, out)], o.double);
  return { w, h, u0, u1, y0, y1 };
}

// free-standing board (roof sign / pylon) centred at x,z facing direction (ux,uz)→ normal (-uz, ux)
function boardSign(B, x, y, z, maxW, h, text, kind, o = {}) {
  const e = signEntry(text, kind);
  let w = h * e.aspect;
  if (w > maxW) { w = maxW; h = w / e.aspect; }
  const ux = o.ux ?? 1, uz = o.uz ?? 0;
  const F = mkFace(x - (ux * w) / 2, z - (uz * w) / 2, ux, uz, w);
  const th = o.thick ?? 0.14, m = o.margin ?? 0.09;
  const col = o.board || P.ink;
  fb(o.cast === false ? B.T : B.M, F, -m, y - m, w + m, y + h + m, -th / 2, th / 2, col, { back: true });
  const q = (FF, off) => addSignQuad(B, e, [fpx(FF, 0, off), y, fpz(FF, 0, off)], [fpx(FF, w, off), y, fpz(FF, w, off)], [fpx(FF, w, off), y + h, fpz(FF, w, off)], [fpx(FF, 0, off), y + h, fpz(FF, 0, off)]);
  q(F, th / 2 + 0.012);
  if (o.double) {
    const Fb = mkFace(x + (ux * w) / 2, z + (uz * w) / 2, -ux, -uz, w);
    q(Fb, th / 2 + 0.012);
  }
  if (o.legs) {
    const lh = o.legs;
    for (const k of w > 3 ? [0.18, 0.82] : [0.5]) {
      const lx = fpx(F, w * k, 0), lz = fpz(F, w * k, 0);
      B.T.box(lx - 0.06, y - m - lh, lz - 0.06, lx + 0.06, y - m, lz + 0.06, P.slate, { skip: '+y' });
    }
  }
  return { w, h, F };
}

// ───────────────────────────────────────── windows, doors, shop glazing ─────────────────────────────────────────
const CURTAINS = [P.cream, P.butter, P.rose, P.mint, P.sky, P.whitewash, P.peach];

function glassPair(B) {
  const R = B.R;
  const sets = [[P.glasslight, P.glassdark], [lin('#8FC3CC'), lin('#235869')], [lin('#9CC7D6'), lin('#2A4F72')], [lin('#86BDB6'), lin('#1F5560')]];
  return R.pick(sets);
}

function win(B, F, u0, y0, u1, y1, o) {
  const R = B.R, G = B.T, b = o.out || 0, frame = o.frame || P.whitewash;
  const lit = R.chance(o.lit ?? 0.42);
  const j = R.r(0.8, 1.12);
  const gp = o.glass || B.glass;
  let ca = mul(gp[0], j), cb = mul(gp[1], j);
  if (R.chance(o.curtain ?? 0.16)) { const cc = mul(R.pick(CURTAINS), 0.78); ca = mix(ca, cc, 0.8); cb = mix(cb, cc, 0.62); }
  let g1 = null, g2 = null;
  if (lit) { g1 = pickGlow(R, o.glowK || 1); g2 = dimGlow(g1, 0.62); }
  fq(G, F, u0, y0, u1, y1, b + 0.02, ca, cb, g1, g2);
  const k = o.kind || 'plain';
  if (k === 'glass') return lit;
  const t = 0.085, fo = 0.08, um = (u0 + u1) / 2, ym = y0 + (y1 - y0) * 0.62;
  if (k === 'plain') {
    if (!o.noSill) fb(G, F, u0 - 0.05, y0 - 0.09, u1 + 0.05, y0, b, b + 0.09, o.sill || frame, SK_LR);
    if (u1 - u0 > 0.9) fq(G, F, um - 0.025, y0, um + 0.025, y1, b + 0.03, frame);
  } else if (k === 'framed') {
    fb(G, F, u0 - t, y1, u1 + t, y1 + t, b, b + fo, frame, SK_LR);
    fb(G, F, u0 - t, y0, u0, y1, b, b + fo, frame, SK_TB);
    fb(G, F, u1, y0, u1 + t, y1, b, b + fo, frame, SK_TB);
    fb(G, F, u0 - t - 0.04, y0 - 0.1, u1 + t + 0.04, y0, b, b + fo + 0.06, o.sill || frame, SK_LR);
    fq(G, F, um - 0.025, y0, um + 0.025, y1, b + 0.035, frame);
    if (y1 - y0 > 1.25) fq(G, F, u0, ym - 0.025, u1, ym + 0.025, b + 0.035, frame);
  } else if (k === 'shutter') {
    const sc = o.shutter || P.deepsea, sw = (u1 - u0) * 0.46;
    fb(G, F, u0 - 0.03, y1, u1 + 0.03, y1 + t, b, b + fo, frame, SK_LR);
    fb(G, F, u0 - 0.08, y0 - 0.1, u1 + 0.08, y0, b, b + fo + 0.06, o.sill || frame, SK_LR);
    fb(G, F, u0 - sw - 0.02, y0, u0 - 0.02, y1, b, b + 0.05, sc, SK_TB);
    fb(G, F, u1 + 0.02, y0, u1 + sw + 0.02, y1, b, b + 0.05, sc, SK_TB);
    const sd = mul(sc, 0.8);
    fq(G, F, u0 - sw + 0.04, y0 + 0.1, u0 - 0.09, y1 - 0.1, b + 0.056, sd);
    fq(G, F, u1 + 0.09, y0 + 0.1, u1 + sw - 0.04, y1 - 0.1, b + 0.056, sd);
    fq(G, F, um - 0.025, y0, um + 0.025, y1, b + 0.035, frame);
  } else if (k === 'french') {
    fb(G, F, u0 - t, y1, u1 + t, y1 + t, b, b + fo, frame, SK_LR);
    fb(G, F, u0 - t, y0, u0, y1, b, b + fo, frame, SK_TB);
    fb(G, F, u1, y0, u1 + t, y1, b, b + fo, frame, SK_TB);
    fq(G, F, um - 0.03, y0, um + 0.03, y1, b + 0.035, frame);
    fq(G, F, u0, y0, u1, y0 + 0.14, b + 0.035, frame);
  } else if (k === 'eyebrow') {
    fb(G, F, u0 - 0.12, y1 + 0.02, u1 + 0.12, y1 + 0.12, b, b + 0.38, frame);
    fb(G, F, u0 - 0.05, y0 - 0.09, u1 + 0.05, y0, b, b + 0.1, o.sill || frame, SK_LR);
    fq(G, F, um - 0.025, y0, um + 0.025, y1, b + 0.03, frame);
  } else if (k === 'slit') {
    fb(G, F, u0 - 0.05, y0 - 0.07, u1 + 0.05, y0, b, b + 0.07, frame, SK_LR);
  }
  return lit;
}

// regular grid of windows on a face. o: u0,u1,y,rows,fh,n|bay,w,h,kind,skip(col,row,n)→bool, plus win() options
function winGrid(B, F, o) {
  const u0 = o.u0 ?? 0.6, u1 = o.u1 ?? F.len - 0.6;
  const len = u1 - u0;
  if (len < (o.w || 1) + 0.3) return 0;
  const n = o.n ?? Math.max(1, Math.floor(len / (o.bay || 2.8)));
  const pitch = len / n;
  const w = Math.min(o.w || 1.1, pitch - 0.35);
  for (let r = 0; r < (o.rows || 1); r++) {
    const y = o.y + r * (o.fh || 3.1);
    for (let c = 0; c < n; c++) {
      if (o.skip && o.skip(c, r, n)) continue;
      const uc = u0 + pitch * (c + 0.5);
      win(B, F, uc - w / 2, y, uc + w / 2, y + (o.h || 1.4), o);
    }
  }
  return n;
}

function door(B, F, uc, w, h, col, frame, o = {}) {
  const G = B.T, b = o.out || 0;
  fb(G, F, uc - w / 2 - 0.1, 0, uc - w / 2, h, b, b + 0.09, frame, SK_TB);
  fb(G, F, uc + w / 2, 0, uc + w / 2 + 0.1, h, b, b + 0.09, frame, SK_TB);
  fb(G, F, uc - w / 2 - 0.1, h, uc + w / 2 + 0.1, h + 0.12, b, b + 0.11, frame);
  if (o.glass) {
    const g = o.lit !== undefined ? (B.R.chance(o.lit) ? pickGlow(B.R) : null) : pickGlow(B.R);
    fq(G, F, uc - w / 2, 0.0, uc + w / 2, h, b + 0.02, mul(B.glass[0], 0.95), mul(B.glass[1], 0.95), g, g && dimGlow(g, 0.7));
    fq(G, F, uc - w / 2, 0, uc + w / 2, 0.22, b + 0.03, col);
    fq(G, F, uc - 0.035, 0, uc + 0.035, h, b + 0.03, col);
    fq(G, F, uc - w / 2, h - 0.08, uc + w / 2, h, b + 0.03, col);
    fb(G, F, uc - 0.16, 1.0, uc - 0.08, 1.3, b + 0.03, b + 0.07, P.chrome, SK_FLAT);
    fb(G, F, uc + 0.08, 1.0, uc + 0.16, 1.3, b + 0.03, b + 0.07, P.chrome, SK_FLAT);
  } else {
    fq(G, F, uc - w / 2, 0, uc + w / 2, h, b + 0.02, mul(col, 0.82), col);
    const pc = mul(col, 1.18), pw = w / 2 - 0.16;
    if (o.double) {
      fq(G, F, uc - 0.02, 0, uc + 0.02, h, b + 0.03, mul(col, 0.6));
      fq(G, F, uc - w / 2 + 0.1, 0.25, uc - 0.1, h - 0.2, b + 0.03, pc);
      fq(G, F, uc + 0.1, 0.25, uc + w / 2 - 0.1, h - 0.2, b + 0.03, pc);
    } else {
      fq(G, F, uc - pw, 0.22, uc + pw, h * 0.46, b + 0.03, pc);
      fq(G, F, uc - pw, h * 0.52, uc + pw, h - 0.2, b + 0.03, pc);
    }
    fb(G, F, uc + w / 2 - 0.2, 1.0, uc + w / 2 - 0.12, 1.1, b + 0.03, b + 0.08, P.sunflower, SK_FLAT);
  }
  if (o.transom) {
    const g = B.R.chance(0.6) ? pickGlow(B.R) : null;
    fq(G, F, uc - w / 2, h + 0.12, uc + w / 2, h + 0.12 + o.transom, b + 0.02, B.glass[0], B.glass[1], g, g);
    fb(G, F, uc - w / 2 - 0.1, h + 0.12 + o.transom, uc + w / 2 + 0.1, h + 0.2 + o.transom, b, b + 0.09, frame, SK_LR);
  }
  if (o.step) fb(B.T, F, uc - w / 2 - 0.25, 0, uc + w / 2 + 0.25, 0.14, b, b + o.step, o.stepCol || P.pavement, SK_B);
  if (o.lamp) {
    const lg = glowOf(P.amber, 1, 0.18);
    fb(G, F, uc + w / 2 + 0.3, h - 0.25, uc + w / 2 + 0.48, h + 0.05, b, b + 0.16, P.cream, { glow: lg });
  }
}

// big shop glazing with a stall riser, mullions and a warm lit interior
function shopWindow(B, F, u0, u1, y0, y1, frame, o = {}) {
  const G = B.T, b = o.out || 0, R = B.R;
  if (u1 - u0 < 0.5) return;
  if (y0 > 0.05) fb(G, F, u0 - 0.06, 0, u1 + 0.06, y0, b, b + 0.1, o.riser || frame, SK_B);
  const g = R.chance(o.lit ?? 0.78) ? pickGlow(R, 1) : null;
  const gp = B.glass;
  fq(G, F, u0, y0, u1, y1, b + 0.02, mul(gp[0], 1.05), mul(gp[1], 0.95), g, g && dimGlow(g, 0.7));
  fb(G, F, u0 - 0.07, y1, u1 + 0.07, y1 + 0.1, b, b + 0.09, frame, SK_LR);
  fb(G, F, u0 - 0.07, y0, u0, y1, b, b + 0.09, frame, SK_TB);
  fb(G, F, u1, y0, u1 + 0.07, y1, b, b + 0.09, frame, SK_TB);
  const n = Math.max(1, Math.round((u1 - u0) / (o.pane || 1.5)));
  for (let i = 1; i < n; i++) { const um = u0 + ((u1 - u0) * i) / n; fq(G, F, um - 0.03, y0, um + 0.03, y1, b + 0.04, frame); }
  if (o.transomBar) fq(G, F, u0, y1 - 0.55, u1, y1 - 0.49, b + 0.04, frame);
  if (o.display) o.display(u0, u1, y0, b + 0.05);
}

// sloped striped canopy with valance (casts shadow)
function awning(B, F, u0, u1, y, out, drop, cA, cB, o = {}) {
  const G = B.M;
  const n = Math.max(2, Math.round((u1 - u0) / (o.stripe || 0.55)));
  const du = (u1 - u0) / n, val = o.valance ?? 0.22, b0 = o.base ?? 0.03, yl = y - drop;
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? cB : cA, cu = mul(c, 0.6);
    const ua = u0 + du * i, ub = ua + du;
    const ax = fpx(F, ua, out), az = fpz(F, ua, out), bx = fpx(F, ub, out), bz = fpz(F, ub, out);
    const cx = fpx(F, ub, b0), cz = fpz(F, ub, b0), dx = fpx(F, ua, b0), dz = fpz(F, ua, b0);
    G.quad(ax, yl, az, bx, yl, bz, cx, y, cz, dx, y, dz, c, c);
    G.quad(bx, yl, bz, ax, yl, az, dx, y, dz, cx, y, cz, cu, cu);
    if (val > 0) {
      G.quad(ax, yl - val, az, bx, yl - val, bz, bx, yl, bz, ax, yl, az, mul(c, 0.94), c);
    }
  }
  const ce = mul(cA, 0.8);
  G.tri(fpx(F, u0, b0), yl, fpz(F, u0, b0), fpx(F, u0, out), yl, fpz(F, u0, out), fpx(F, u0, b0), y, fpz(F, u0, b0), ce);
  G.tri(fpx(F, u1, out), yl, fpz(F, u1, out), fpx(F, u1, b0), yl, fpz(F, u1, b0), fpx(F, u1, b0), y, fpz(F, u1, b0), ce);
}

// flat cantilever canopy slab with optional warm downlights
function canopy(B, F, u0, u1, y, out, th, col, o = {}) {
  fb(B.M, F, u0, y, u1, y + th, o.base ?? 0, out, col, { top: o.top || mul(col, 0.9), underCol: o.under || mul(col, 0.7) });
  if (o.lights) {
    const n = Math.max(1, Math.round((u1 - u0) / 1.6));
    const g = glowOf(P.amber, 1, 0.2);
    for (let i = 0; i < n; i++) {
      const uc = u0 + ((u1 - u0) * (i + 0.5)) / n, oc = out * 0.55;
      const ax = fpx(F, uc - 0.22, oc - 0.22), az = fpz(F, uc - 0.22, oc - 0.22), bx = fpx(F, uc + 0.22, oc - 0.22), bz = fpz(F, uc + 0.22, oc - 0.22);
      const cx = fpx(F, uc + 0.22, oc + 0.22), cz = fpz(F, uc + 0.22, oc + 0.22), dx = fpx(F, uc - 0.22, oc + 0.22), dz = fpz(F, uc - 0.22, oc + 0.22);
      B.T.quad(ax, y - 0.012, az, bx, y - 0.012, bz, cx, y - 0.012, cz, dx, y - 0.012, dz, P.cream, P.cream, g, g);
    }
  }
}

function balcony(B, F, u0, u1, y, out, o = {}) {
  const b = o.out || 0, col = o.col || P.whitewash, h = o.h || 0.95, kind = o.kind || 'solid';
  fb(B.M, F, u0, y - 0.14, u1, y, b, b + out, o.slab || mul(col, 0.95));
  const G = B.T;
  if (kind === 'solid') {
    fb(G, F, u0, y, u1, y + h, b + out - 0.1, b + out, col, { skip: 'b', back: true });
    fb(G, F, u0, y, u0 + 0.1, y + h, b, b + out - 0.1, col, { skip: 'bf', back: false });
    fb(G, F, u1 - 0.1, y, u1, y + h, b, b + out - 0.1, col, { skip: 'bf' });
    if (o.cap) fb(G, F, u0 - 0.03, y + h, u1 + 0.03, y + h + 0.06, b + out - 0.14, b + out + 0.03, o.cap);
  } else if (kind === 'panel') {
    const rc = o.rail || P.ink;
    fb(G, F, u0, y + h - 0.06, u1, y + h, b + out - 0.07, b + out, rc);
    fb(G, F, u0, y + h - 0.06, u0 + 0.06, y + h, b, b + out - 0.07, rc, { skip: 'f' });
    fb(G, F, u1 - 0.06, y + h - 0.06, u1, y + h, b, b + out - 0.07, rc, { skip: 'f' });
    fq2(G, F, u0 + 0.08, y + 0.1, u1 - 0.08, y + h - 0.16, b + out - 0.04, col);
    for (const up of [u0 + 0.03, u1 - 0.03]) fq2(G, F, up - 0.03, y, up + 0.03, y + h - 0.06, b + out - 0.035, rc);
  } else { // rail with balusters
    const rc = o.rail || P.ink;
    fb(G, F, u0, y + h - 0.06, u1, y + h, b + out - 0.07, b + out, rc);
    fb(G, F, u0, y + h - 0.06, u0 + 0.06, y + h, b, b + out - 0.07, rc, { skip: 'f' });
    fb(G, F, u1 - 0.06, y + h - 0.06, u1, y + h, b, b + out - 0.07, rc, { skip: 'f' });
    const n = Math.max(2, Math.round((u1 - u0) / 0.3));
    for (let i = 0; i <= n; i++) { const up = u0 + 0.03 + ((u1 - u0 - 0.06) * i) / n; fq(G, F, up - 0.022, y, up + 0.022, y + h - 0.06, b + out - 0.035, rc); }
  }
}

function cornice(B, FS, y0, y1, out, col, which) {
  for (const F of which || FS.all) fb(B.T, F, -out, y0, F.len + out, y1, 0, out, col);
}
function plinth(B, FS, h, out, col, which) {
  for (const F of which || FS.all) fb(B.T, F, -out, 0, F.len + out, h, 0, out, col, SK_B);
}
function steps(B, F, uc, w, n, o0 = 0, col = P.pavement, rise = 0.16, run = 0.3) {
  for (let i = 0; i < n; i++) fb(B.T, F, uc - w / 2, 0, uc + w / 2, rise * (n - i), o0 + run * i, o0 + run * (i + 1), col, SK_B);
}

// ───────────────────────────────────────── roofs ─────────────────────────────────────────
function slope(G, a, b, c, d, cols, bands) {
  for (let i = 0; i < bands; i++) {
    const t0 = i / bands, t1 = (i + 1) / bands, col = cols[i % cols.length];
    G.quad(
      a[0] + (d[0] - a[0]) * t0, a[1] + (d[1] - a[1]) * t0, a[2] + (d[2] - a[2]) * t0,
      b[0] + (c[0] - b[0]) * t0, b[1] + (c[1] - b[1]) * t0, b[2] + (c[2] - b[2]) * t0,
      b[0] + (c[0] - b[0]) * t1, b[1] + (c[1] - b[1]) * t1, b[2] + (c[2] - b[2]) * t1,
      a[0] + (d[0] - a[0]) * t1, a[1] + (d[1] - a[1]) * t1, a[2] + (d[2] - a[2]) * t1, col, col);
  }
}
function tileCols(R, base) {
  const c = base || R.pick(TILES);
  const k = R.r(0.94, 1.06);
  return [mul(c, k), mul(c, k * 0.9)];
}

// flat roof deck inside a parapet whose outer faces are the walls themselves
function roofDeck(B, x0, z0, x1, z1, y, ph, t, deckCol, wallCol) {
  const G = B.M, yi = y + ph, ci = mul(wallCol, 0.8), ct = mul(wallCol, 1.02);
  G.quad(x0 + t, y, z1 - t, x1 - t, y, z1 - t, x1 - t, y, z0 + t, x0 + t, y, z0 + t, deckCol, deckCol);
  if (ph <= 0.01) return;
  G.quad(x1 - t, y, z1 - t, x0 + t, y, z1 - t, x0 + t, yi, z1 - t, x1 - t, yi, z1 - t, ci, ci);
  G.quad(x0 + t, y, z0 + t, x1 - t, y, z0 + t, x1 - t, yi, z0 + t, x0 + t, yi, z0 + t, ci, ci);
  G.quad(x1 - t, y, z0 + t, x1 - t, y, z1 - t, x1 - t, yi, z1 - t, x1 - t, yi, z0 + t, ci, ci);
  G.quad(x0 + t, y, z1 - t, x0 + t, y, z0 + t, x0 + t, yi, z0 + t, x0 + t, yi, z1 - t, ci, ci);
  G.quad(x0, yi, z1, x1, yi, z1, x1, yi, z1 - t, x0, yi, z1 - t, ct, ct);
  G.quad(x0, yi, z0 + t, x1, yi, z0 + t, x1, yi, z0, x0, yi, z0, ct, ct);
  G.quad(x1 - t, yi, z1 - t, x1, yi, z1 - t, x1, yi, z0 + t, x1 - t, yi, z0 + t, ct, ct);
  G.quad(x0, yi, z1 - t, x0 + t, yi, z1 - t, x0 + t, yi, z0 + t, x0, yi, z0 + t, ct, ct);
}

function hipRoof(B, x0, z0, x1, z1, y, h, cols, o = {}) {
  const G = B.M, w = x1 - x0, d = z1 - z0, fas = o.fascia ?? 0.16;
  const fc = o.fasciaCol || mul(cols[0], 0.78);
  G.box(x0, y, z0, x1, y + fas, z1, fc, { skip: '+y', under: true, underCol: o.soffit || mul(fc, 0.75) });
  const yb = y + fas, yt = yb + h, bands = o.bands || 3, c2 = [cols[1] || cols[0], cols[0]];
  const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
  if (w >= d) {
    const k = Math.min(w / 2, (d / 2) * (o.hip ?? 1)), xa = x0 + k, xb = x1 - k;
    slope(G, [x0, yb, z1], [x1, yb, z1], [xb, yt, zm], [xa, yt, zm], cols, bands);
    slope(G, [x1, yb, z0], [x0, yb, z0], [xa, yt, zm], [xb, yt, zm], cols, bands);
    slope(G, [x1, yb, z1], [x1, yb, z0], [xb, yt, zm], [xb, yt, zm], c2, bands);
    slope(G, [x0, yb, z0], [x0, yb, z1], [xa, yt, zm], [xa, yt, zm], c2, bands);
    if (xb - xa > 0.4 && !o.noRidge) G.box(xa - 0.08, yt - 0.06, zm - 0.13, xb + 0.08, yt + 0.09, zm + 0.13, mul(cols[0], 0.72));
  } else {
    const k = Math.min(d / 2, (w / 2) * (o.hip ?? 1)), za = z0 + k, zb = z1 - k;
    slope(G, [x0, yb, z1], [x1, yb, z1], [xm, yt, zb], [xm, yt, zb], c2, bands);
    slope(G, [x1, yb, z0], [x0, yb, z0], [xm, yt, za], [xm, yt, za], c2, bands);
    slope(G, [x1, yb, z1], [x1, yb, z0], [xm, yt, za], [xm, yt, zb], cols, bands);
    slope(G, [x0, yb, z0], [x0, yb, z1], [xm, yt, zb], [xm, yt, za], cols, bands);
    if (zb - za > 0.4 && !o.noRidge) G.box(xm - 0.13, yt - 0.06, za - 0.08, xm + 0.13, yt + 0.09, zb + 0.08, mul(cols[0], 0.72));
  }
  return yt;
}

// gable roof. axis 'x' → ridge runs along X (gable ends face ±X); axis 'z' → ridge along Z (gable faces the street)
function gableRoof(B, x0, z0, x1, z1, y, h, axis, cols, o = {}) {
  const G = B.M, fas = o.fascia ?? 0.16;
  const fc = o.fasciaCol || mul(cols[0], 0.78), wall = o.wall || fc;
  G.box(x0, y, z0, x1, y + fas, z1, fc, { skip: '+y', under: true, underCol: o.soffit || mul(fc, 0.75) });
  const yb = y + fas, yt = yb + h, bands = o.bands || 3;
  const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
  if (axis === 'x') {
    slope(G, [x0, yb, z1], [x1, yb, z1], [x1, yt, zm], [x0, yt, zm], cols, bands);
    slope(G, [x1, yb, z0], [x0, yb, z0], [x0, yt, zm], [x1, yt, zm], cols, bands);
    G.tri(x1, yb, z1, x1, yb, z0, x1, yt, zm, wall);
    G.tri(x0, yb, z0, x0, yb, z1, x0, yt, zm, wall);
    if (!o.noRidge) G.box(x0 - 0.04, yt - 0.06, zm - 0.13, x1 + 0.04, yt + 0.09, zm + 0.13, mul(cols[0], 0.72));
  } else {
    slope(G, [x1, yb, z1], [x1, yb, z0], [xm, yt, z0], [xm, yt, z1], cols, bands);
    slope(G, [x0, yb, z0], [x0, yb, z1], [xm, yt, z1], [xm, yt, z0], cols, bands);
    G.tri(x0, yb, z1, x1, yb, z1, xm, yt, z1, wall);
    G.tri(x1, yb, z0, x0, yb, z0, xm, yt, z0, wall);
    if (!o.noRidge) G.box(xm - 0.13, yt - 0.06, z0 - 0.04, xm + 0.13, yt + 0.09, z1 + 0.04, mul(cols[0], 0.72));
  }
  return yt;
}

// ───────────────────────────────────────── rooftop clutter ─────────────────────────────────────────
function waterTank(B, x, y, z, r, h, col) {
  const G = B.M, s = r * 0.62, leg = P.slate;
  for (const [dx, dz] of [[-s, -s], [s, -s], [s, s], [-s, s]]) G.box(x + dx - 0.05, y, z + dz - 0.05, x + dx + 0.05, y + 0.6, z + dz + 0.05, leg, { skip: '+y' });
  G.cyl(x, y + 0.6, z, r, r, h, 8, col, { g: 0.82, under: true, noTop: true });
  G.cyl(x, y + 0.6 + h * 0.45, z, r * 1.03, r * 1.03, 0.08, 8, mul(col, 0.7), { noTop: true });
  G.cyl(x, y + 0.6 + h, z, r * 1.07, 0, r * 0.5, 8, mul(col, 0.86));
}
function acUnit(B, x, y, z, rot) {
  const G = B.T, w = rot ? 0.38 : 0.52, d = rot ? 0.52 : 0.38;
  G.box(x - w, y, z - d, x + w, y + 0.72, z + d, P.chrome, { g: 0.85, top: mul(P.slate, 1.1) });
}
function antenna(B, x, y, z, h) {
  const G = B.T, c = P.slate;
  G.box(x - 0.04, y, z - 0.04, x + 0.04, y + h, z + 0.04, c);
  G.box(x - 0.5, y + h * 0.72, z - 0.025, x + 0.5, y + h * 0.72 + 0.05, z + 0.025, c);
  G.box(x - 0.34, y + h * 0.86, z - 0.025, x + 0.34, y + h * 0.86 + 0.05, z + 0.025, c);
}
function satDish(B, x, y, z) {
  const G = B.T;
  G.box(x - 0.04, y, z - 0.04, x + 0.04, y + 0.7, z + 0.04, P.slate, { skip: '+y' });
  G.cyl(x, y + 0.7, z, 0.12, 0.55, 0.28, 8, P.whitewash, { top: mul(P.whitewash, 0.8), under: true });
}
function stairHut(B, x, y, z, w, d, h, col) {
  B.M.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, col, { g: 0.9, top: mul(col, 0.85) });
  const F = mkFace(x - w / 2, z + d / 2, 1, 0, w);
  fq(B.T, F, w / 2 - 0.4, 0 + y, w / 2 + 0.4, y + Math.min(h - 0.2, 1.95), 0.02, mul(P.deepsea, 0.9));
}
function vent(B, x, y, z) {
  B.T.cyl(x, y, z, 0.2, 0.2, 0.45, 6, P.steel, { noTop: true });
  B.T.cyl(x, y + 0.45, z, 0.32, 0.1, 0.18, 6, mul(P.steel, 0.85));
}
function skylight(B, x, y, z, w, d) {
  const g = B.R.chance(0.5) ? pickGlow(B.R, 0.8) : null;
  B.T.box(x - w / 2, y, z - d / 2, x + w / 2, y + 0.3, z + d / 2, P.concrete, { top: B.glass[0], glow: null });
  if (g) B.T.quad(x - w / 2 + 0.08, y + 0.31, z + d / 2 - 0.08, x + w / 2 - 0.08, y + 0.31, z + d / 2 - 0.08, x + w / 2 - 0.08, y + 0.31, z - d / 2 + 0.08, x - w / 2 + 0.08, y + 0.31, z - d / 2 + 0.08, B.glass[0], B.glass[0], g, g);
}
function bush(G, x, y, z, r, h, col) {
  G.cyl(x, y, z, r, r * 0.55, h, 6, col, { g: 0.75, top: mul(col, 1.12) });
}
function planter(B, x0, z0, x1, z1, y, h, col, plants = true) {
  const G = B.T;
  G.box(x0, y, z0, x1, y + h, z1, col, { g: 0.9, top: mul(P.darkwood, 0.8) });
  if (!plants) return;
  const R = B.R, long = Math.max(x1 - x0, z1 - z0), n = Math.max(1, Math.round(long / 0.7));
  const greens = [P.palm, P.leaf, P.bottle];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = x1 - x0 > z1 - z0 ? x0 + (x1 - x0) * t : (x0 + x1) / 2, z = x1 - x0 > z1 - z0 ? (z0 + z1) / 2 : z0 + (z1 - z0) * t;
    const r = Math.min(x1 - x0, z1 - z0) * R.r(0.5, 0.68);
    bush(G, x, y + h - 0.02, z, r, R.r(0.3, 0.6), R.chance(0.25) ? R.pick([P.coral, P.sunflower, P.rose]) : R.pick(greens));
  }
}
function parasol(B, x, y, z, cA, cB) {
  const G = B.T;
  G.box(x - 0.03, y, z - 0.03, x + 0.03, y + 2.1, z + 0.03, P.wood, { skip: '+y' });
  const seg = 8, r = 1.15, y0 = y + 1.9, y1 = y + 2.4;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU, c = i % 2 ? cB : cA;
    G.tri(x + r * Math.sin(a0), y0, z + r * Math.cos(a0), x + r * Math.sin(a1), y0, z + r * Math.cos(a1), x, y1, z, c);
    G.tri(x + r * Math.sin(a1), y0, z + r * Math.cos(a1), x + r * Math.sin(a0), y0, z + r * Math.cos(a0), x, y1 - 0.08, z, mul(c, 0.6));
  }
  G.cyl(x, y, z, 0.42, 0.42, 0.72, 6, P.whitewash, { top: P.cream });
}
function roofGarden(B, x0, z0, x1, z1, y) {
  const R = B.R, w = x1 - x0, d = z1 - z0;
  B.T.quad(x0, y + 0.03, z1, x1, y + 0.03, z1, x1, y + 0.03, z0, x0, y + 0.03, z0, mul(P.wood, 1.25), mul(P.wood, 1.25));
  const pc = R.pick([P.terracotta, P.whitewash, P.concrete]);
  planter(B, x0, z0, x1, z0 + 0.5, y, 0.45, pc);
  if (d > 3) planter(B, x0, z0 + 0.7, x0 + 0.5, z1, y, 0.45, pc);
  if (w > 2.6 && d > 2.6) parasol(B, x0 + w * 0.62, y, z0 + d * 0.6, R.pick([P.coral, P.sunflower, P.turquoise]), P.whitewash);
}
function flagpole(B, x, y, z, h, cA, cB) {
  const G = B.T;
  G.box(x - 0.04, y, z - 0.04, x + 0.04, y + h, z + 0.04, P.chrome);
  const F = mkFace(x + 0.04, z, 1, 0, 1.3);
  fq2(G, F, 0, y + h - 0.85, 1.25, y + h - 0.45, 0, cA, mul(cA, 0.85));
  fq2(G, F, 0, y + h - 0.45, 1.25, y + h - 0.08, 0, cB, mul(cB, 0.85));
}
function beacon(B, x, y, z) {
  B.T.box(x - 0.09, y, z - 0.09, x + 0.09, y + 0.2, z + 0.09, P.red, { glow: [1, 0.16, 0.1, 0.12] });
}

// scatter a believable set of rooftop equipment over a flat roof rectangle
function roofClutter(B, x0, z0, x1, z1, y, o = {}) {
  const R = B.R, w = x1 - x0, d = z1 - z0;
  if (w < 2.2 || d < 2.2) return;
  const nx = Math.max(1, Math.floor(w / 3.4)), nz = Math.max(1, Math.floor(d / 3.4));
  const cells = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) cells.push([x0 + ((i + 0.5) * w) / nx, z0 + ((j + 0.5) * d) / nz, i, j]);
  R.shuffle(cells);
  // keep tall things toward the back so they read on the skyline without hiding roof signs
  let ci = 0;
  const next = () => (ci < cells.length ? cells[ci++] : null);
  const jit = (c, a = 0.5) => [c[0] + R.r(-a, a), c[1] + R.r(-a, a)];
  const tanks = o.tanks ?? (R.chance(0.7) ? R.i(1, 2) : 0);
  const tankCol = R.pick([P.deepsea, P.ink, P.slate, P.terracotta, P.concrete, P.bottle]);
  for (let i = 0; i < tanks; i++) { const c = next(); if (!c) return; const [x, z] = jit(c, 0.3); waterTank(B, x, y, z, R.r(0.7, 1.0), R.r(1.2, 1.7), tankCol); }
  if (o.hut ?? R.chance(0.6)) { const c = next(); if (!c) return; stairHut(B, c[0], y, c[1], 2.2, 2.4, 2.4, o.hutCol || P.whitewash); }
  if (o.garden ?? R.chance(0.3)) { const c = next(); if (c && w / nx > 2.8 && d / nz > 2.8) roofGarden(B, c[0] - 1.4, c[1] - 1.4, c[0] + 1.4, c[1] + 1.4, y); }
  const acs = o.ac ?? R.i(1, Math.min(5, 1 + Math.floor((w * d) / 60)));
  for (let i = 0; i < acs; i++) { const c = next(); if (!c) return; const [x, z] = jit(c, 0.6); acUnit(B, x, y, z, R.chance(0.5)); if (R.chance(0.5)) acUnit(B, x + 1.25, y, z, false); }
  if (o.antenna ?? R.chance(0.6)) { const c = next(); if (!c) return; const [x, z] = jit(c); antenna(B, x, y, z, R.r(2.2, 4.2)); }
  if (o.dish ?? R.chance(0.35)) { const c = next(); if (!c) return; const [x, z] = jit(c); satDish(B, x, y, z); }
  if (R.chance(0.5)) { const c = next(); if (!c) return; const [x, z] = jit(c); vent(B, x, y, z); if (R.chance(0.5)) vent(B, x + 0.8, y, z); }
  if (R.chance(0.3)) { const c = next(); if (!c) return; skylight(B, c[0], y, c[1], 1.6, 1.2); }
}

// stacked tyres, oil drums, crates — small dressing for ground level (all inside the footprint)
function tyreStack(B, x, z, n, lean = 0) {
  const G = B.T, R = B.R;
  for (let i = 0; i < n; i++) {
    const ox = R.r(-0.05, 0.05) + lean * i, oz = R.r(-0.05, 0.05);
    G.cyl(x + ox, i * 0.24, z + oz, 0.36, 0.36, 0.23, 8, P.tyre, { top: mul(P.tyre, 1.5), g: 0.8, rot: R.r(0, 1), noTop: i < n - 1 });
    if (i === n - 1) G.cyl(x + ox, i * 0.24 + 0.23, z + oz, 0.18, 0.18, 0.03, 6, mul(P.ink, 0.5), { noTop: false });
  }
}
function drum(B, x, z, col) {
  B.T.cyl(x, 0, z, 0.3, 0.3, 0.88, 8, col, { g: 0.8, top: mul(col, 0.8) });
  B.T.cyl(x, 0.42, z, 0.315, 0.315, 0.05, 8, mul(col, 0.7), { noTop: true });
}
function crate(B, x, z, s, col, topCol) {
  B.T.box(x - s / 2, 0, z - s / 2, x + s / 2, s * 0.7, z + s / 2, col, { g: 0.85, top: topCol || mul(col, 0.9) });
}
function bulbs(B, ax, ay, az, bx, by, bz, n, sag = 0.18) {
  const G = B.T;
  const cols = [P.butter, P.coral, P.cream, P.aqua, P.sunflower];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = 0.065;
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t - Math.sin(t * Math.PI) * sag;
    const c = cols[i % cols.length];
    G.box(x - s, y - s, z - s, x + s, y + s, z + s, c, { skip: '+y', under: true, underCol: c, glow: [Math.min(1, c[0] * 1.1), c[1] * 0.85, c[2] * 0.55, 0.16], underGlow: [c[0], c[1] * 0.85, c[2] * 0.55, 0.16] });
  }
}

// accent colour that contrasts with the wall
const ACCENTS = [P.cobalt, P.turquoise, P.deepsea, P.bottle, P.plum, P.terracotta, P.coral, P.sunflower, P.ochre];
function contrast(a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); }
function pickAccent(R, wall, list = ACCENTS) {
  for (let i = 0; i < 8; i++) { const c = R.pick(list); if (contrast(c, wall) > 0.42) return c; }
  return contrast(P.deepsea, wall) > 0.4 ? P.deepsea : P.whitewash;
}
const STUCCO_OLD = [P.whitewash, P.cream, P.sand, P.ochre, P.apricot, P.sunflower, P.coral, P.rose, P.peach, P.terracotta, P.aqua, P.mint, P.sky, P.butter, P.stone];
const STUCCO_SOFT = [P.whitewash, P.cream, P.sand, P.peach, P.rose, P.mint, P.sky, P.butter, P.apricot, P.aqua, P.stone, P.lilac];

// convex polygon (points in face coords [u, y], counter-clockwise seen from outside) extruded from o0 to o1
function poly(G, F, pts, o0, o1, col, opt) {
  const n = pts.length, s = (opt && opt.skip) || '', gl = opt && opt.glow;
  const X = (p, o) => fpx(F, p[0], o), Z = (p, o) => fpz(F, p[0], o);
  if (!s.includes('f')) for (let i = 1; i < n - 1; i++) G.tri(X(pts[0], o1), pts[0][1], Z(pts[0], o1), X(pts[i], o1), pts[i][1], Z(pts[i], o1), X(pts[i + 1], o1), pts[i + 1][1], Z(pts[i + 1], o1), col, gl);
  if (opt && opt.back) { const cb = opt.backCol || mul(col, 0.8); for (let i = 1; i < n - 1; i++) G.tri(X(pts[0], o0), pts[0][1], Z(pts[0], o0), X(pts[i + 1], o0), pts[i + 1][1], Z(pts[i + 1], o0), X(pts[i], o0), pts[i][1], Z(pts[i], o0), cb, gl); }
  if (!s.includes('e')) {
    const ce = (opt && opt.edge) || mul(col, 0.85);
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; G.quad(X(a, o0), a[1], Z(a, o0), X(b, o0), b[1], Z(b, o0), X(b, o1), b[1], Z(b, o1), X(a, o1), a[1], Z(a, o1), ce, ce, gl); }
  }
}
// straight bar from (ua,ya) to (ub,yb) in face coords, thickness t
function bar(G, F, ua, ya, ub, yb, t, o0, o1, col, opt) {
  const du = ub - ua, dy = yb - ya, l = Math.hypot(du, dy) || 1;
  const px = ((-dy / l) * t) / 2, py = ((du / l) * t) / 2;
  poly(G, F, [[ua - px, ya - py], [ub - px, yb - py], [ub + px, yb + py], [ua + px, ya + py]], o0, o1, col, opt);
}
function disc(G, F, uc, yc, r, seg, o0, o1, col, opt) {
  const pts = [];
  for (let i = 0; i < seg; i++) { const a = (i / seg) * TAU + ((opt && opt.rot) || 0); pts.push([uc + Math.cos(a) * r, yc + Math.sin(a) * r * ((opt && opt.squash) || 1)]); }
  poly(G, F, pts, o0, o1, col, opt);
}

function setBox(B, x0, z0, x1, z1, H, F, doorU, doorOut = 1.0) {
  B.colliders.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: H });
  if (F) B.door = [fpx(F, doorU, doorOut), fpz(F, doorU, doorOut)];
}

const GOODS = [P.coral, P.sunflower, P.turquoise, P.cream, P.palm, P.plum, P.cobalt, P.ochre, P.rose, P.whitewash];
function goodsDisplay(B, F) {
  const R = B.R;
  return (u0, u1, y0, b) => {
    const n = Math.floor((u1 - u0 - 0.2) / 0.42);
    for (let i = 0; i < n; i++) {
      if (R.chance(0.25)) continue;
      const uc = u0 + 0.3 + i * 0.42 + R.r(-0.05, 0.05), hh = R.r(0.22, 0.8), ww = R.r(0.1, 0.18);
      fq(B.T, F, uc - ww, y0 + 0.02, uc + ww, y0 + hh, b, R.pick(GOODS));
    }
  };
}
function mannequinDisplay(B, F) {
  const R = B.R;
  return (u0, u1, y0, b) => {
    const n = Math.max(1, Math.floor((u1 - u0) / 0.95));
    for (let i = 0; i < n; i++) {
      const uc = u0 + ((u1 - u0) * (i + 0.5)) / n, top = R.pick(GOODS), bot = R.pick([P.ink, P.cobalt, P.cream, P.plum, P.terracotta]);
      const G = B.T, dress = R.chance(0.4);
      fq(G, F, uc - 0.035, y0, uc + 0.035, y0 + 0.5, b, P.chrome);                                   // stand
      if (dress) poly(G, F, [[uc - 0.34, y0 + 0.35], [uc + 0.34, y0 + 0.35], [uc + 0.17, y0 + 1.5], [uc - 0.17, y0 + 1.5]], b, b + 0.005, top, { skip: 'e' });
      else {
        fq(G, F, uc - 0.19, y0 + 0.3, uc + 0.19, y0 + 0.98, b, bot);                                 // trousers / skirt
        fq(G, F, uc - 0.21, y0 + 0.95, uc + 0.21, y0 + 1.5, b + 0.005, top);                         // top
        fq(G, F, uc - 0.33, y0 + 1.22, uc + 0.33, y0 + 1.5, b + 0.004, top);                         // sleeves
      }
      fq(G, F, uc - 0.09, y0 + 1.53, uc + 0.09, y0 + 1.77, b, mul(P.stone, 0.95));                   // head
    }
  };
}

function flowerBox(B, F, u0, u1, y, o = 0) {
  fb(B.T, F, u0, y - 0.3, u1, y - 0.1, o, o + 0.24, P.terracotta, { top: P.leaf });
  const R = B.R, n = Math.max(2, Math.round((u1 - u0) / 0.3));
  for (let i = 0; i < n; i++) {
    const uc = u0 + ((u1 - u0) * (i + 0.5)) / n;
    fb(B.T, F, uc - 0.11, y - 0.1, uc + 0.11, y + R.r(0.02, 0.14), o + 0.05, o + 0.2, R.chance(0.45) ? R.pick([P.coral, P.sunflower, P.rose, P.whitewash]) : P.palm, SK_B);
  }
}

function rollerDoor(B, F, u0, u1, y1, col, o = {}) {
  const G = B.T, b = o.out || 0, n = Math.max(4, Math.round(y1 / 0.42));
  for (let i = 0; i < n; i++) {
    const ya = (y1 * i) / n, yb = (y1 * (i + 1)) / n;
    fq(G, F, u0, ya, u1, yb, b + 0.03, mul(col, 0.8), mul(col, 1.04));
  }
  const fr = o.frame || P.slate;
  fb(G, F, u0 - 0.12, 0, u0, y1, b, b + 0.08, fr, SK_TB);
  fb(G, F, u1, 0, u1 + 0.12, y1, b, b + 0.08, fr, SK_TB);
  fb(G, F, u0 - 0.12, y1, u1 + 0.12, y1 + 0.28, b, b + 0.14, o.head || fr);
}

// ───────────────────────────────────────── shopfront ─────────────────────────────────────────
function buildShopfront(B, o = {}) {
  const { W, D, R } = B;
  const floors = clamp(B.floors, 1, 6);
  const fi = 0.5, si = 0.2, bi = 0.25;
  const x0 = -W / 2 + si, x1 = W / 2 - si, z0 = -D / 2 + bi, z1 = D / 2 - fi;
  const gh = R.r(3.95, 4.3), fh = R.r(2.95, 3.2);
  const wallH = gh + (floors - 1) * fh;
  const wall = o.wall || R.pick(STUCCO_OLD);
  const trim = contrast(wall, P.whitewash) > 0.22 ? P.whitewash : R.pick([P.stone, P.sand, mul(P.whitewash, 0.86)]);
  const accent = o.accent || pickAccent(R, wall);
  const frameC = contrast(wall, P.whitewash) > 0.22 ? P.whitewash : R.pick([accent, P.deepsea, P.wood, P.bottle, P.slate, P.terracotta]);
  const accent2 = o.accent2 || (contrast(accent, P.cream) > 0.5 ? P.cream : P.whitewash);
  const roofKind = o.roof || (floors === 1 ? R.pick(['flat', 'stepped']) : R.pick(['flat', 'flat', 'hip', 'hip', 'stepped', 'gable']));
  const ph = roofKind === 'flat' ? R.r(0.7, 1.05) : roofKind === 'stepped' ? 0.85 : 0.1;
  const H = wallH + ph;
  const FS = block(B, x0, z0, x1, z1, 0, H, wall);
  const F = FS.front, len = F.len;

  // ground floor: pilasters, fascia + sign, door, glazing, awning
  const pilW = Math.min(0.42, len * 0.06);
  fb(B.T, F, 0, 0, pilW, gh - 0.05, 0, 0.14, trim, SK_B);
  fb(B.T, F, len - pilW, 0, len, gh - 0.05, 0, 0.14, trim, SK_B);
  const fy0 = gh - 0.98, fy1 = gh - 0.08;
  fb(B.T, F, pilW, fy0, len - pilW, fy1, 0, 0.1, accent, SK_LR);
  const name = pickName(B, o.cat || 'shop');
  if (len > 15) { faceSign(B, F, len * 0.27, (fy0 + fy1) / 2, len * 0.42, 0.74, 0.115, name, o.signKind || 'shop'); faceSign(B, F, len * 0.73, (fy0 + fy1) / 2, len * 0.42, 0.74, 0.115, name, o.signKind || 'shop'); }
  else faceSign(B, F, len / 2, (fy0 + fy1) / 2, len - pilW * 2 - 0.4, 0.74, 0.115, name, o.signKind || 'shop');
  const doorW = 1.15, doorH = 2.35;
  const lay = len < 6 ? R.pick(['left', 'right']) : R.pick(['centre', 'left', 'right']);
  const du = lay === 'centre' ? len / 2 : lay === 'left' ? pilW + 0.45 + doorW / 2 : len - pilW - 0.45 - doorW / 2;
  door(B, F, du, doorW, doorH, accent, trim, { glass: o.glassDoor ?? R.chance(0.6), step: 0.32, lamp: true });
  const hasAwn = o.awning ?? R.chance(0.72);
  const wy1 = hasAwn ? fy0 - 0.42 : fy0 - 0.14;
  const disp = o.display ? o.display(B, F) : goodsDisplay(B, F);
  const riser = R.pick([accent, trim, mul(wall, 0.8)]);
  const segs = [[pilW + 0.28, du - doorW / 2 - 0.38], [du + doorW / 2 + 0.38, len - pilW - 0.28]];
  for (const [a, b] of segs) if (b - a > 0.8) shopWindow(B, F, a, b, 0.55, wy1, trim, { riser, display: disp, lit: 0.8 });
  if (hasAwn) awning(B, F, pilW + 0.05, len - pilW - 0.05, fy0 - 0.02, 1.2, 0.42, accent, accent2, { valance: 0.18 });

  // upper floors
  const nb = Math.max(1, Math.floor((len - 0.7) / R.r(2.3, 3.0)));
  const pitch = (len - 0.7) / nb;
  const wk = R.pick(['shutter', 'shutter', 'framed']);
  const ww = Math.min(wk === 'shutter' ? R.r(0.9, 1.05) : R.r(1.1, 1.4), pitch - (wk === 'shutter' ? 1.25 : 0.5));
  const wh = R.r(1.45, 1.75);
  const balc = floors > 1 ? R.pick(['none', 'none', 'cont', 'each', 'centre', 'first']) : 'none';
  const bk = R.pick(['rail', 'rail', 'solid', 'panel']);
  const bcol = bk === 'solid' ? R.pick([trim, wall, accent]) : bk === 'panel' ? accent : P.ink;
  const flowers = R.chance(0.35);
  for (let f = 1; f < floors; f++) {
    const fy = gh + (f - 1) * fh;
    const contB = (balc === 'cont' || balc === 'first') && f === 1;
    if (contB) balcony(B, F, 0.35, len - 0.35, fy + 0.04, 0.85, { kind: bk, col: bcol, rail: P.ink, cap: trim });
    for (let c = 0; c < nb; c++) {
      const uc = 0.35 + pitch * (c + 0.5);
      const own = balc === 'each' || (balc === 'centre' && c === (nb >> 1));
      if (contB || own) {
        win(B, F, uc - ww / 2, fy + 0.06, uc + ww / 2, fy + 2.2, { kind: 'french', frame: frameC, lit: 0.5 });
        if (own) balcony(B, F, uc - ww / 2 - 0.45, uc + ww / 2 + 0.45, fy + 0.04, 0.8, { kind: bk, col: bcol, rail: P.ink, cap: trim });
      } else {
        win(B, F, uc - ww / 2, fy + 0.95, uc + ww / 2, fy + 0.95 + wh, { kind: wk, frame: frameC, sill: trim, shutter: accent, lit: 0.45 });
        if (flowers) flowerBox(B, F, uc - ww / 2, uc + ww / 2, fy + 0.95, 0.02);
      }
    }
  }
  if (floors > 1) {
    // blade sign and string course
    const bu = lay === 'left' ? len - pilW - 0.2 : pilW + 0.2;
    fb(B.T, F, bu - 0.04, gh + 0.35, bu + 0.04, gh + 1.2, 0.2, 0.9, accent, { back: true });
    fb(B.T, F, bu - 0.025, gh + 1.2, bu + 0.025, gh + 1.27, 0, 0.92, P.ink, SK_B);
    cornice(B, FS, gh - 0.05, gh + 0.07, 0.07, trim, FS.sides);
    const adSide = R.chance(0.5) ? FS.px : FS.nx;
    for (const S of [FS.px, FS.nx]) {
      const ad = S === adSide && S.len > 7 && !o.noAd;
      winGrid(B, S, { u0: ad ? S.len * 0.58 : 0.6, y: gh + 0.95, rows: floors - 1, fh, bay: 3.6, w: 1.0, h: 1.4, kind: 'plain', frame: frameC, sill: trim, lit: 0.4, skip: () => R.chance(0.3) });
      if (ad) { const aw = Math.min(S.len * 0.5 - 0.8, 5.2); faceSign(B, S, 0.7 + aw / 2, gh + Math.min(1.9, (wallH - gh) / 2), aw, 1.5, 0.04, name, o.signKind || 'shop', { board: trim, margin: 0.1, back: 0 }); }
      winGrid(B, S, { u0: 1.2, u1: S.len - 1.2, y: 1.5, rows: 1, bay: 4.2, w: 1.0, h: 1.3, kind: 'plain', frame: frameC, sill: trim, lit: 0.5, skip: () => R.chance(0.45) });
    }
    winGrid(B, FS.back, { y: gh + 0.95, rows: floors - 1, fh, bay: 3.0, w: 1.0, h: 1.4, kind: 'plain', frame: frameC, sill: trim, lit: 0.4 });
  }
  // back door + side service bits
  door(B, FS.back, FS.back.len * R.r(0.3, 0.7), 1.0, 2.1, mul(accent, 0.8), trim, {});
  if (R.chance(0.6)) fb(B.T, FS.back, 0.5, 0.0 + gh * 0.55, 1.35, gh * 0.55 + 0.6, 0, 0.22, P.chrome, { top: P.slate });

  // roof
  if (roofKind === 'flat' || roofKind === 'stepped') {
    cornice(B, FS, wallH - 0.1, wallH + 0.08, 0.1, trim);
    roofDeck(B, x0, z0, x1, z1, wallH, ph, 0.22, R.pick([P.concrete, mul(P.stone, 0.9), mul(P.terracotta, 0.85)]), wall);
    cornice(B, FS, H - 0.02, H + 0.07, 0.05, trim);
    if (roofKind === 'stepped') {
      const cw = len * R.r(0.34, 0.5), xm = (x0 + x1) / 2, sh = R.r(0.6, 0.95);
      B.M.box(xm - cw / 2, H, z1 - 0.24, xm + cw / 2, H + sh, z1, wall, { top: trim });
      B.M.box(xm - cw / 2 - 0.9, H, z1 - 0.24, xm - cw / 2, H + sh * 0.5, z1, wall, { top: trim });
      B.M.box(xm + cw / 2, H, z1 - 0.24, xm + cw / 2 + 0.9, H + sh * 0.5, z1, wall, { top: trim });
      const ey = H + sh * 0.5 - 0.1;
      poly(B.T, F, [[len / 2, ey - 0.3], [len / 2 + 0.3, ey], [len / 2, ey + 0.3], [len / 2 - 0.3, ey]], 0, 0.03, accent, { skip: 'e' });
    }
    roofClutter(B, x0 + 0.5, z0 + 0.5, x1 - 0.5, z1 - 0.8, wallH, { garden: R.chance(0.3) });
  } else if (roofKind === 'hip') {
    cornice(B, FS, wallH - 0.14, wallH + 0.02, 0.06, trim);
    hipRoof(B, x0 - 0.18, z0 - 0.2, x1 + 0.18, z1 + 0.4, H, clamp(Math.min(len, z1 - z0) * 0.26, 1.3, 3.2), tileCols(R));
  } else {
    gableRoof(B, x0 - 0.18, z0 - 0.2, x1 + 0.18, z1 + 0.12, H, clamp(len * 0.3, 1.4, 3.6), 'z', tileCols(R), { wall });
    const ay = H + 0.16 + clamp(len * 0.3, 1.4, 3.6) * 0.3;
    disc(B.T, F, len / 2, ay, 0.34, 8, 0.12, 0.15, mul(B.glass[1], 0.9), { skip: 'e' });
    disc(B.T, F, len / 2, ay, 0.44, 8, 0.12, 0.14, trim, { skip: 'e' });
  }
  setBox(B, x0, z0, x1, z1, H, F, du);
}

// ───────────────────────────────────────── clothing shop ─────────────────────────────────────────
function buildClothing(B) {
  const R = B.R;
  B.floors = clamp(B.floors, 1, 3);
  const wall = R.pick([P.whitewash, P.cream, P.rose, P.lilac, P.butter]);
  buildShopfront(B, { cat: 'clothing', signKind: 'boutique', wall, accent: P.plum, accent2: P.cream, awning: true, display: mannequinDisplay, roof: 'flat', glassDoor: true });
  // giant coat-hanger on the roof + T-shirt blade sign: readable from across the street
  const c = B.colliders[0], H = c.h, z1 = c.z + c.d / 2, x0 = c.x - c.w / 2, len = c.w;
  const F = mkFace(x0, z1 - 0.3, 1, 0, len);
  const gold = P.sunflower, um = len / 2, hw = Math.min(2.2, len * 0.3), y0 = H + 0.35;
  B.T.box(c.x - 0.07, H, z1 - 0.37, c.x + 0.07, y0, z1 - 0.23, P.ink);
  bar(B.M, F, um - hw, y0, um + hw, y0, 0.16, -0.07, 0.07, gold, { back: true });
  bar(B.M, F, um - hw, y0, um, y0 + hw * 0.52, 0.16, -0.07, 0.07, gold, { back: true });
  bar(B.M, F, um, y0 + hw * 0.52, um + hw, y0, 0.16, -0.07, 0.07, gold, { back: true });
  bar(B.T, F, um, y0 + hw * 0.52, um, y0 + hw * 0.52 + 0.4, 0.11, -0.05, 0.05, gold, { back: true });
  B.T.ring(c.x + 0.24, y0 + hw * 0.52 + 0.62, z1 - 0.3, 1, 0, 0.26, 0.1, 0.1, 8, gold);
  // T-shirt blade sign, perpendicular to the facade
  const bu = c.w > 9 ? 0.5 : 0.35;
  const Fp = mkFace(x0 + bu, z1 + 0.14, 0, 1, 1.2);
  const ty = 4.55, shirt = R.pick([P.coral, P.turquoise, P.sunflower]);
  fb(B.T, Fp, 0.2, ty, 0.9, ty + 0.95, -0.04, 0.04, shirt, { back: true });
  fb(B.T, Fp, 0.0, ty + 0.62, 1.1, ty + 0.95, -0.045, 0.045, shirt, { back: true });
  fb(B.T, Fp, 0.42, ty + 0.83, 0.68, ty + 0.96, -0.05, 0.05, P.cream, { back: true });
  fb(B.T, Fp, -0.14, ty + 1.0, 1.1, ty + 1.06, -0.025, 0.025, P.ink, { back: true });
}

// ───────────────────────────────────────── apartment ─────────────────────────────────────────
function buildApartment(B) {
  const { W, D, R } = B;
  const floors = clamp(B.floors, 2, 12);
  const fi = 0.6, si = 0.3, bi = 0.3;
  const x0 = -W / 2 + si, x1 = W / 2 - si, z0 = -D / 2 + bi, z1 = D / 2 - fi;
  const gh = R.r(3.3, 3.6), fh = R.r(3.0, 3.15);
  const wallH = gh + (floors - 1) * fh;
  const wall = R.pick(STUCCO_OLD);
  const trim = contrast(wall, P.whitewash) > 0.22 ? P.whitewash : R.pick([P.stone, P.sand]);
  const accent = pickAccent(R, wall);
  const frameC = contrast(wall, P.whitewash) > 0.22 ? P.whitewash : R.pick([accent, P.deepsea, P.wood, P.bottle, P.slate, P.terracotta]);
  const roofKind = floors <= 5 ? R.pick(['flat', 'flat', 'hip']) : 'flat';
  const ph = roofKind === 'flat' ? R.r(0.8, 1.1) : 0.1;
  const H = wallH + ph;
  const base = R.pick([wall, mix(wall, P.stone, 0.55), mul(wall, 0.84), P.stone]);
  block(B, x0, z0, x1, z1, 0, gh, base);
  const FS = block(B, x0, z0, x1, z1, gh, H, wall, { g: 1 });
  const F = FS.front, len = F.len;
  cornice(B, FS, gh - 0.06, gh + 0.08, 0.08, trim);

  const nb = Math.max(2, Math.floor((len - 0.6) / R.r(3.0, 3.6)));
  const pitch = (len - 0.6) / nb, uOf = (c) => 0.3 + pitch * (c + 0.5);
  const pat = R.pick(['all', 'cont', 'alt', 'cols', 'centre', 'ends', 'juliet']);
  const bk = R.pick(['solid', 'solid', 'rail', 'panel']);
  const bcol = bk === 'solid' ? (contrast(wall, P.whitewash) > 0.22 ? R.pick([P.whitewash, accent, P.whitewash]) : R.pick([accent, mix(wall, accent, 0.45), frameC])) : bk === 'panel' ? accent : P.ink;
  const wk = R.pick(['shutter', 'framed', 'shutter']);
  const ww = Math.min(wk === 'shutter' ? 1.0 : 1.35, pitch - (wk === 'shutter' ? 1.3 : 0.6)), wh = R.r(1.4, 1.6);
  const fw = Math.min(1.5, pitch - 1.0);
  const mid = (nb - 1) / 2;
  const hasB = (c, f) => pat === 'all' || pat === 'cont' || pat === 'juliet' || (pat === 'alt' && (c + f) % 2 === 0) || (pat === 'cols' && c % 2 === 0)
    || (pat === 'centre' && Math.abs(c - mid) < 0.8) || (pat === 'ends' && (c === 0 || c === nb - 1));
  const awnTop = R.chance(0.35), awnCol = accent, awn2 = contrast(accent, P.cream) > 0.5 ? P.cream : P.whitewash;
  for (let f = 1; f < floors; f++) {
    const fy = gh + (f - 1) * fh;
    if (pat === 'cont') balcony(B, F, 0.25, len - 0.25, fy + 0.04, 0.85, { kind: bk, col: bcol, cap: trim });
    for (let c = 0; c < nb; c++) {
      const uc = uOf(c);
      if (hasB(c, f)) {
        win(B, F, uc - fw / 2, fy + 0.06, uc + fw / 2, fy + 2.2, { kind: 'french', frame: frameC, lit: 0.5 });
        if (pat === 'juliet') balcony(B, F, uc - fw / 2 - 0.12, uc + fw / 2 + 0.12, fy + 0.04, 0.16, { kind: 'rail', rail: P.ink });
        else if (pat !== 'cont') balcony(B, F, uc - pitch / 2 + 0.28, uc + pitch / 2 - 0.28, fy + 0.04, 0.85, { kind: bk, col: bcol, cap: trim });
        if (awnTop && f === floors - 1 && pat !== 'juliet') awning(B, F, uc - fw / 2 - 0.3, uc + fw / 2 + 0.3, fy + 2.75, 0.8, 0.4, awnCol, awn2, { valance: 0.12, stripe: 0.4 });
      } else {
        win(B, F, uc - ww / 2, fy + 0.95, uc + ww / 2, fy + 0.95 + wh, { kind: wk, frame: frameC, sill: trim, shutter: accent, lit: 0.48 });
      }
    }
  }
  // ground floor: entrance + windows (+ optional garage door)
  const dc = Math.round(mid + (nb % 2 ? 0 : R.pick([-0.5, 0.5])));
  const du = uOf(dc);
  const garage = nb >= 4 && R.chance(0.4) ? (dc > mid ? 0 : nb - 1) : -1;
  for (let c = 0; c < nb; c++) {
    const uc = uOf(c);
    if (c === dc) {
      door(B, F, uc, 1.5, 2.4, accent, trim, { double: true, transom: 0.35, step: 0.34, lamp: true });
      canopy(B, F, uc - 1.25, uc + 1.25, 2.98, 0.95, 0.12, trim, { lights: true });
    } else if (c === garage) {
      rollerDoor(B, F, uc - Math.min(1.5, pitch / 2 - 0.3), uc + Math.min(1.5, pitch / 2 - 0.3), 2.45, mul(accent, 0.9), { frame: trim });
    } else {
      win(B, F, uc - ww / 2 - 0.1, 1.05, uc + ww / 2 + 0.1, 1.05 + 1.35, { kind: 'framed', frame: frameC, sill: trim, lit: 0.4 });
      if (R.chance(0.5)) planter(B, fpx(F, uc - 0.7, 0.08), fpz(F, uc, 0.08), fpx(F, uc + 0.7, 0.08), fpz(F, uc, 0.5), 0, 0.42, R.pick([P.terracotta, trim, P.concrete]));
    }
  }
  // sides + back
  for (const S of FS.sides) {
    const isBack = S === FS.back;
    winGrid(B, S, { u0: 0.7, u1: S.len - 0.7, y: gh + 0.95, rows: floors - 1, fh, bay: isBack ? 3.0 : 3.4, w: 1.0, h: 1.4, kind: 'plain', frame: frameC, sill: trim, lit: 0.45, skip: isBack ? null : () => R.chance(0.15) });
    winGrid(B, S, { u0: 0.7, u1: S.len - 0.7, y: 1.15, rows: 1, bay: isBack ? 3.0 : 3.4, w: 1.0, h: 1.25, kind: 'plain', frame: frameC, sill: trim, lit: 0.35, skip: () => R.chance(0.3) });
    const pu = R.chance(0.5) ? 0.28 : S.len - 0.28;
    fb(B.T, S, pu - 0.06, 0, pu + 0.06, wallH, 0, 0.1, mul(wall, 0.72), SK_B);
  }
  for (let i = 0, n = R.i(1, 3); i < n; i++) {
    const u = R.r(1.5, FS.back.len - 1.5), f = R.i(1, floors - 1);
    fb(B.T, FS.back, u - 0.4, gh + (f - 1) * fh + 0.2, u + 0.4, gh + (f - 1) * fh + 0.75, 0, 0.3, P.chrome, { top: P.slate });
  }
  door(B, FS.back, FS.back.len * 0.5, 1.0, 2.1, mul(accent, 0.8), trim, {});

  if (roofKind === 'flat') {
    cornice(B, FS, wallH - 0.1, wallH + 0.1, 0.1, trim);
    roofDeck(B, x0, z0, x1, z1, wallH, ph, 0.24, R.pick([P.concrete, mul(P.stone, 0.9), mul(P.terracotta, 0.82)]), wall);
    cornice(B, FS, H - 0.02, H + 0.08, 0.05, trim);
    roofClutter(B, x0 + 0.6, z0 + 0.6, x1 - 0.6, z1 - 0.6, wallH, { tanks: R.i(1, 3), garden: R.chance(0.5) });
  } else {
    cornice(B, FS, wallH - 0.16, wallH + 0.02, 0.07, trim);
    hipRoof(B, x0 - 0.26, z0 - 0.26, x1 + 0.26, z1 + 0.5, H, clamp(Math.min(len, z1 - z0) * 0.24, 1.6, 3.4), tileCols(R));
  }
  setBox(B, x0, z0, x1, z1, H, F, du);
}

// ───────────────────────────────────────── house ─────────────────────────────────────────
function buildHouse(B) {
  const { W, D, R } = B;
  const floors = clamp(B.floors, 1, 3);
  const wall = R.pick(STUCCO_SOFT);
  const trim = contrast(wall, P.whitewash) > 0.2 ? P.whitewash : P.stone;
  const accent = pickAccent(R, wall);
  const frameC = contrast(wall, P.whitewash) > 0.2 ? P.whitewash : R.pick([accent, P.deepsea, P.wood, P.bottle]);
  const tiles = tileCols(R);
  const fh = 2.9, wallH = floors * fh + 0.15;
  const pd = clamp(D * 0.14, 1.2, 1.6), fm = pd + 0.75;
  let x0 = -W / 2 + 0.75, x1 = W / 2 - 0.75;
  const z0 = -D / 2 + 0.65, z1 = D / 2 - fm;
  const d = z1 - z0;
  // optional attached garage on one side
  const gSide = W >= 13.5 && R.chance(0.6) ? R.pick([-1, 1]) : 0;
  const gw = 3.5;
  if (gSide) {
    const gx0 = gSide > 0 ? x1 - gw : x0, gx1 = gSide > 0 ? x1 : x0 + gw, gz1 = z1 - 0.6, gH = 2.75;
    const GF = block(B, gx0, z0 + 0.4, gx1, gz1, 0, gH, mul(wall, 0.96), { top: mul(P.concrete, 0.95) });
    cornice(B, GF, gH - 0.02, gH + 0.1, 0.07, trim, [GF.front, gSide > 0 ? GF.px : GF.nx]);
    const gdc = mul(trim, 0.92);
    for (let i = 0; i < 4; i++) fq(B.T, GF.front, 0.4, (2.2 * i) / 4, gw - 0.4, (2.2 * (i + 1)) / 4, 0.03, mul(gdc, 0.86), gdc);
    fb(B.T, GF.front, 0.3, 2.2, gw - 0.3, 2.32, 0, 0.08, trim, SK_LR);
    B.colliders.push({ x: (gx0 + gx1) / 2, z: (z0 + 0.4 + gz1) / 2, w: gw, d: gz1 - z0 - 0.4, h: gH });
    if (gSide > 0) x1 -= gw; else x0 += gw;
  }
  const w = x1 - x0;
  const variant = w >= 8 ? R.pick(['gable', 'hip', 'cross', 'cross']) : R.pick(['gable', 'hip']);
  const FS = block(B, x0, z0, x1, z1, 0, wallH, wall);
  plinth(B, FS, 0.32, 0.05, P.concrete);
  const F = FS.front;
  const rh = clamp(d * 0.3, 1.4, 2.6);
  let wingU0 = -1, wingU1 = -1;
  if (variant === 'cross') {
    const ww = clamp(w * 0.42, 3.4, 5), left = R.chance(0.5);
    const wx0 = left ? x0 : x1 - ww, wx1 = wx0 + ww, wz1 = z1 + pd - 0.15;
    const WF = block(B, wx0, z1 - 0.01, wx1, wz1, 0, wallH, wall, { skip: '-z' });
    plinth(B, WF, 0.32, 0.05, P.concrete, [WF.front, WF.px, WF.nx]);
    gableRoof(B, wx0 - 0.3, (z0 + z1) / 2, wx1 + 0.3, wz1 + 0.28, wallH, clamp(ww * 0.32, 1.1, rh - 0.1), 'z', tiles, { wall });
    for (let f = 0; f < floors; f++) win(B, WF.front, ww / 2 - 0.6, f * fh + 1.0, ww / 2 + 0.6, f * fh + 2.35, { kind: 'shutter', frame: frameC, sill: trim, shutter: accent, lit: 0.5 });
    disc(B.T, WF.front, ww / 2, wallH + 0.55, 0.26, 8, 0.29, 0.31, mul(B.glass[1], 0.9), { skip: 'e' });
    B.colliders.push({ x: (wx0 + wx1) / 2, z: (z1 + wz1) / 2, w: ww, d: wz1 - z1, h: wallH });
    wingU0 = wx0 - x0; wingU1 = wx1 - x0;
  }
  if (variant === 'hip') hipRoof(B, x0 - 0.45, z0 - 0.45, x1 + 0.45, z1 + 0.45, wallH, rh, tiles);
  else gableRoof(B, x0 - 0.22, z0 - 0.45, x1 + 0.22, z1 + 0.45, wallH, rh, 'x', tiles, { wall });
  // chimney
  if (R.chance(0.7)) {
    const cx = R.chance(0.5) ? x0 + w * 0.22 : x1 - w * 0.22, cz = (z0 + z1) / 2 - d * 0.15, cc = R.pick([P.brick, wall, P.stone]);
    B.M.box(cx - 0.32, wallH, cz - 0.32, cx + 0.32, wallH + rh + 0.55, cz + 0.32, cc, { g: 0.85 });
    B.T.box(cx - 0.4, wallH + rh + 0.55, cz - 0.4, cx + 0.4, wallH + rh + 0.67, cz + 0.4, trim, { under: true });
  }
  // porch across the free part of the front
  const pu0 = wingU0 === 0 ? wingU1 + 0.05 : 0.15, pu1 = wingU1 > 0 && wingU0 > 0 ? wingU0 - 0.05 : w - 0.15;
  const pw = pu1 - pu0;
  const np = Math.max(2, Math.round(pw / 2.4) + 1), gapI = R.i(0, np - 2);
  const postU = (i) => pu0 + 0.12 + ((pw - 0.24) * i) / (np - 1);
  const du = (postU(gapI) + postU(gapI + 1)) / 2;
  const deck = R.pick([P.stone, mul(P.terracotta, 0.9), mul(P.wood, 1.2)]);
  fb(B.M, F, pu0, 0, pu1, 0.24, 0, pd, P.concrete, { top: deck, skip: 'b' });
  const py1 = Math.min(fh + 0.1, 2.95), py0 = py1 - 0.32, po = pd + 0.22;
  // shed roof
  {
    const ax = fpx(F, pu0 - 0.15, po), az = fpz(F, pu0 - 0.15, po), bx = fpx(F, pu1 + 0.15, po), bz = fpz(F, pu1 + 0.15, po);
    const cx = fpx(F, pu1 + 0.15, 0), cz = fpz(F, pu1 + 0.15, 0), dx = fpx(F, pu0 - 0.15, 0), dz = fpz(F, pu0 - 0.15, 0);
    B.M.quad(ax, py0 + 0.1, az, bx, py0 + 0.1, bz, cx, py1 + 0.1, cz, dx, py1 + 0.1, dz, tiles[0], tiles[1]);
    B.M.quad(bx, py0, bz, ax, py0, az, dx, py1, dz, cx, py1, cz, mul(trim, 0.7), mul(trim, 0.7));
    B.M.quad(ax, py0, az, bx, py0, bz, bx, py0 + 0.1, bz, ax, py0 + 0.1, az, trim, trim);
    B.M.quad(dx, py1, dz, ax, py0, az, ax, py0 + 0.1, az, dx, py1 + 0.1, dz, trim, trim);
    B.M.quad(bx, py0, bz, cx, py1, cz, cx, py1 + 0.1, cz, bx, py0 + 0.1, bz, trim, trim);
  }
  for (let i = 0; i < np; i++) {
    const u = postU(i);
    fb(B.T, F, u - 0.07, 0.24, u + 0.07, py0 + 0.03, pd - 0.2, pd - 0.06, trim, { back: true, skip: 'tb' });
  }
  door(B, F, du, 1.0, 2.15, accent, trim, { transom: 0, lamp: true });
  steps(B, F, du, 1.5, 2, pd, P.concrete, 0.12, 0.26);
  // rail between posts except at the steps
  for (let i = 0; i < np - 1; i++) {
    const ua = postU(i), ub = postU(i + 1);
    if (i === gapI) continue;
    fb(B.T, F, ua, 0.24 + 0.78, ub, 0.24 + 0.85, pd - 0.17, pd - 0.09, trim, { back: true });
    const n = Math.round((ub - ua) / 0.3);
    for (let k = 1; k < n; k++) fq2(B.T, F, ua + ((ub - ua) * k) / n - 0.025, 0.24, ua + ((ub - ua) * k) / n + 0.025, 1.02, pd - 0.13, trim);
  }
  // front windows
  for (let i = 0; i < np - 1; i++) {
    if (i === gapI) continue;
    const u = (postU(i) + postU(i + 1)) / 2, hw = Math.min(0.55, (postU(i + 1) - postU(i)) / 2 - 0.6);
    if (hw > 0.3) win(B, F, u - hw, 0.95, u + hw, 2.2, { kind: 'shutter', frame: frameC, sill: trim, shutter: accent, lit: 0.55 });
  }
  for (let f = 1; f < floors; f++) {
    const n = Math.max(1, Math.round(pw / 3));
    for (let i = 0; i < n; i++) { const u = pu0 + (pw * (i + 0.5)) / n; win(B, F, u - 0.55, f * fh + 1.0, u + 0.55, f * fh + 2.3, { kind: 'shutter', frame: frameC, sill: trim, shutter: accent, lit: 0.5 }); if (R.chance(0.4)) flowerBox(B, F, u - 0.55, u + 0.55, f * fh + 1.0, 0.02); }
  }
  for (const S of FS.sides) {
    if ((gSide > 0 && S === FS.px) || (gSide < 0 && S === FS.nx)) { if (floors > 1) winGrid(B, S, { u0: 0.8, u1: S.len - 0.8, y: fh + 1.0, rows: floors - 1, fh, bay: 3.2, w: 1.0, h: 1.3, kind: 'framed', frame: frameC, sill: trim, lit: 0.45 }); continue; }
    winGrid(B, S, { u0: 0.8, u1: S.len - 0.8, y: 1.0, rows: floors, fh, bay: 3.2, w: 1.0, h: 1.3, kind: 'framed', frame: frameC, sill: trim, lit: 0.45, skip: () => R.chance(0.2) });
  }
  if (variant !== 'hip') for (const S of [FS.px, FS.nx]) disc(B.T, S, S.len / 2, wallH + 0.16 + rh * 0.38, 0.28, 8, 0.23, 0.25, mul(B.glass[1], 0.9), { skip: 'e' });
  // a little greenery hugging the walls
  if (R.chance(0.8)) for (const S of [FS.px, FS.nx]) { if ((gSide > 0 && S === FS.px) || (gSide < 0 && S === FS.nx)) continue; for (let i = 0, n = R.i(1, 3); i < n; i++) { const u = R.r(0.8, S.len - 0.8); bush(B.T, fpx(S, u, 0.34), 0, fpz(S, u, 0.34), R.r(0.28, 0.38), R.r(0.5, 0.9), R.pick([P.palm, P.leaf, P.bottle])); } }
  B.colliders.unshift({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w, d, h: wallH + rh * 0.6 });
  B.door = [fpx(F, du, pd + 1.15), fpz(F, du, pd + 1.15)];
}

// ───────────────────────────────────────── bungalow ─────────────────────────────────────────
function buildBungalow(B) {
  const { W, D, R } = B;
  const wall = R.pick([P.mint, P.sky, P.butter, P.rose, P.peach, P.whitewash, P.aqua, P.coral, P.apricot, P.lilac]);
  const trim = contrast(wall, P.whitewash) > 0.2 ? P.whitewash : P.stone;
  const accent = pickAccent(R, wall);
  const frameC = contrast(wall, P.whitewash) > 0.2 ? P.whitewash : R.pick([accent, P.deepsea, P.wood, P.bottle]);
  const metal = R.chance(0.3);
  const rc = metal ? R.pick([P.deepsea, P.bottle, P.slate, lin('#4E7C8C')]) : null;
  const tiles = metal ? [rc, mul(rc, 0.92)] : tileCols(R);
  const wallH = 2.95, vd = clamp(D * 0.18, 1.5, 2.0), fm = vd + 0.85;
  let x0 = -W / 2 + 0.85, x1 = W / 2 - 0.85;
  const z0 = -D / 2 + 0.75, z1 = D / 2 - fm;
  // carport
  const cSide = W >= 15 && R.chance(0.65) ? R.pick([-1, 1]) : 0, cw = 3.4;
  if (cSide) {
    const cx0 = cSide > 0 ? x1 - cw : x0, cx1 = cx0 + cw, cz0 = z0 + 0.8, cz1 = z1 + vd * 0.4;
    B.M.box(cx0 - 0.15, 2.5, cz0, cx1 + 0.15, 2.66, cz1, trim, { under: true, top: mul(P.concrete, 0.95) });
    const ox = cSide > 0 ? cx1 - 0.12 : cx0 + 0.12;
    for (const z of [cz0 + 0.2, cz1 - 0.2]) B.M.box(ox - 0.08, 0, z - 0.08, ox + 0.08, 2.5, z + 0.08, trim, { skip: '+y' });
    B.T.quad(cx0, 0.02, cz1, cx1, 0.02, cz1, cx1, 0.02, cz0, cx0, 0.02, cz0, mul(P.concrete, 0.92), mul(P.concrete, 0.92));
    for (const z of [cz0 + 0.2, cz1 - 0.2]) B.colliders.push({ x: ox, z, w: 0.2, d: 0.2, h: 2.5 });
    if (cSide > 0) x1 -= cw; else x0 += cw;
  }
  const w = x1 - x0, d = z1 - z0;
  const FS = block(B, x0, z0, x1, z1, 0, wallH, wall);
  plinth(B, FS, 0.36, 0.05, P.concrete);
  const F = FS.front;
  const rh = clamp(Math.min(w, d + vd) * 0.2, 1.3, 2.1);
  hipRoof(B, x0 - 0.55, z0 - 0.5, x1 + 0.55, z1 + vd + 0.45, wallH, rh, tiles, { bands: metal ? 1 : 3, fasciaCol: trim, soffit: mul(trim, 0.75) });
  // veranda deck, posts, rail, steps
  fb(B.M, F, 0, 0, w, 0.3, 0, vd, P.concrete, { top: mul(P.wood, 1.25), skip: 'b' });
  const np = Math.max(3, Math.round(w / 2.6) + 1);
  const gapI = Math.floor((np - 1) / 2);
  const du = 0.12 + (w - 0.24) * ((gapI + 0.5) / (np - 1));
  for (let i = 0; i < np; i++) {
    const u = 0.12 + ((w - 0.24) * i) / (np - 1);
    fb(B.T, F, u - 0.08, 0.3, u + 0.08, wallH, vd - 0.22, vd - 0.06, trim, { back: true, skip: 'tb' });
    if (i < np - 1 && i !== gapI) {
      const ub = 0.12 + ((w - 0.24) * (i + 1)) / (np - 1);
      fb(B.T, F, u, 1.08, ub, 1.15, vd - 0.18, vd - 0.1, trim, { back: true });
      fb(B.T, F, u, 0.42, ub, 0.48, vd - 0.17, vd - 0.11, trim, { back: true });
      const n = Math.round((ub - u) / 0.32);
      for (let k = 1; k < n; k++) fq2(B.T, F, u + ((ub - u) * k) / n - 0.025, 0.45, u + ((ub - u) * k) / n + 0.025, 1.1, vd - 0.14, trim);
    }
  }
  fb(B.T, F, 0, wallH - 0.26, w, wallH - 0.04, vd - 0.2, vd - 0.08, trim, { back: true });
  steps(B, F, du, 1.6, 2, vd, P.concrete, 0.15, 0.28);
  door(B, F, du, 1.0, 2.15, accent, trim, { out: 0, lamp: true });
  const n = Math.max(2, Math.round(w / 3.4));
  for (let i = 0; i < n; i++) {
    const u = (w * (i + 0.5)) / n;
    if (Math.abs(u - du) < 1.5) continue;
    win(B, F, u - 0.75, 0.95, u + 0.75, 2.2, { kind: R.chance(0.5) ? 'shutter' : 'framed', frame: frameC, sill: trim, shutter: accent, lit: 0.6 });
  }
  // bench + hanging plant on the veranda
  if (w > 7) {
    const bu = du > w / 2 ? w * 0.2 : w * 0.8;
    fb(B.T, F, bu - 0.7, 0.3, bu + 0.7, 0.72, 0.1, 0.5, mul(accent, 0.9), { g: 0.8 });
    bush(B.T, fpx(F, w - bu, vd - 0.4), wallH - 0.75, fpz(F, w - bu, vd - 0.4), 0.26, 0.42, P.palm);
  }
  for (const S of FS.sides) {
    if ((cSide > 0 && S === FS.px) || (cSide < 0 && S === FS.nx)) { door(B, S, S.len * 0.5, 0.95, 2.1, mul(accent, 0.85), trim, {}); continue; }
    winGrid(B, S, { u0: 0.8, u1: S.len - 0.8, y: 1.0, rows: 1, bay: 3.2, w: 1.1, h: 1.2, kind: 'framed', frame: frameC, sill: trim, lit: 0.5 });
  }
  if (R.chance(0.8)) for (const S of [FS.px, FS.nx]) { if ((cSide > 0 && S === FS.px) || (cSide < 0 && S === FS.nx)) continue; for (let i = 0, k = R.i(1, 3); i < k; i++) { const u = R.r(0.8, S.len - 0.8); bush(B.T, fpx(S, u, 0.4), 0, fpz(S, u, 0.4), R.r(0.3, 0.4), R.r(0.5, 0.95), R.pick([P.palm, P.leaf, P.bottle])); } }
  B.colliders.unshift({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w, d, h: wallH + rh * 0.5 });
  B.door = [fpx(F, du, vd + 1.15), fpz(F, du, vd + 1.15)];
}

// ───────────────────────────────────────── diner ─────────────────────────────────────────
function buildDiner(B) {
  const { W, D, R } = B;
  const fi = 0.65, si = 0.45, bi = 0.3;
  const x0 = -W / 2 + si, x1 = W / 2 - si, z0 = -D / 2 + bi, z1 = D / 2 - fi;
  const wall = R.pick([P.cream, P.whitewash, P.butter]);
  const accent = R.pick([P.coral, P.turquoise, P.red, P.cobalt]);
  const steel = P.chrome;
  const bodyH = 3.5, H = 4.15;
  const FS = block(B, x0, z0, x1, z1, 0, H, wall);
  const F = FS.front, len = F.len;
  B.glass = [lin('#9FD0D4'), lin('#2C6672')];
  // chequered dado on the front, plain accent dado on the sides
  const sq = 0.5, ncol = Math.round(len / sq), cw = len / ncol;
  for (let i = 0; i < ncol; i++) for (let r = 0; r < 2; r++) fq(B.T, F, i * cw, r * sq, (i + 1) * cw, (r + 1) * sq, 0.03, (i + r) % 2 ? accent : P.whitewash);
  for (const S of [FS.px, FS.nx]) { fq(B.T, S, 0, 0, S.len, 1.0, 0.03, mul(accent, 0.85), accent); }
  cornice(B, FS, 1.0, 1.08, 0.07, steel, [FS.front, FS.px, FS.nx]);
  // window band
  const vw = 2.5, vu0 = len / 2 - vw / 2, vu1 = len / 2 + vw / 2;
  const band = (S, a, b) => {
    const n = Math.max(1, Math.round((b - a) / 1.25));
    for (let i = 0; i < n; i++) {
      const ua = a + ((b - a) * i) / n, ub = a + ((b - a) * (i + 1)) / n, g = R.chance(0.85) ? pickGlow(R) : null;
      fq(B.T, S, ua + 0.04, 1.12, ub - 0.04, 2.6, 0.02, mul(B.glass[0], R.r(0.92, 1.08)), B.glass[1], g, g && dimGlow(g, 0.7));
      fq(B.T, S, ua + 0.04, 2.14, ub - 0.04, 2.19, 0.03, steel);
    }
    fb(B.T, S, a - 0.04, 2.6, b + 0.04, 2.7, 0, 0.07, steel, SK_LR);
  };
  band(F, 0.5, vu0 - 0.25); band(F, vu1 + 0.25, len - 0.5);
  band(FS.px, 0.6, FS.px.len - 0.6); band(FS.nx, 0.6, FS.nx.len - 0.6);
  // speed stripes + eyebrow canopy
  for (const S of [FS.front, FS.px, FS.nx]) {
    fq(B.T, S, 0, 2.82, S.len, 2.94, 0.03, accent);
    fq(B.T, S, 0, 3.0, S.len, 3.06, 0.03, accent);
  }
  canopy(B, F, -0.3, vu0, bodyH - 0.3, 0.6, 0.16, steel, { top: mul(P.whitewash, 0.95), lights: true });
  canopy(B, F, vu1, len + 0.3, bodyH - 0.3, 0.6, 0.16, steel, { top: mul(P.whitewash, 0.95), lights: true });
  for (const S of [FS.px, FS.nx]) canopy(B, S, 0, S.len, bodyH - 0.3, 0.38, 0.16, steel, { top: mul(P.whitewash, 0.95) });
  cornice(B, FS, H - 0.14, H + 0.04, 0.06, accent);
  // entrance vestibule
  B.M.box(x0 + vu0, 0, z1, x0 + vu1, H + 0.45, z1 + 0.42, accent, { g: 0.9, skip: '-z', top: mul(accent, 0.85) });
  const VF = mkFace(x0 + vu0, z1 + 0.42, 1, 0, vw);
  door(B, VF, vw / 2, 1.5, 2.3, steel, P.whitewash, { glass: true, step: 0.2 });
  fq(B.T, VF, 0.25, 2.62, vw - 0.25, 2.74, 0.02, P.whitewash);
  disc(B.T, VF, vw / 2, 3.62, 0.56, 12, 0, 0.04, P.whitewash, { skip: 'e' });
  disc(B.T, VF, vw / 2, 3.62, 0.43, 12, 0.04, 0.06, P.sunflower, { skip: 'e', glow: glowOf(P.sunflower, 0.9, 0.2) });
  fq(B.T, VF, 0, 2.86, vw, 2.98, 0.02, P.whitewash);
  // roof: deck, sign on legs, giant coffee cup
  roofDeck(B, x0, z0, x1, z1, bodyH + 0.2, H - bodyH - 0.2, 0.2, mul(P.concrete, 0.95), wall);
  const name = pickName(B, 'diner');
  const sg = boardSign(B, 0, H + 0.75, z1 - 0.7, Math.min(len * 0.62, 9), 1.35, name, 'diner', { board: accent, legs: 0.7, double: true });
  bulbs(B, -sg.w / 2 - 0.05, H + 0.75 + sg.h + 0.2, z1 - 0.7, sg.w / 2 + 0.05, H + 0.75 + sg.h + 0.2, z1 - 0.7, Math.round(sg.w / 0.5), 0);
  {
    const cx = (R.chance(0.5) ? -1 : 1) * (len / 2 - 1.5), cz = z1 - 2.3, G = B.M, y = H;
    G.cyl(cx, y, cz, 1.0, 1.05, 0.14, 12, P.whitewash, { top: mul(P.whitewash, 0.92) });
    G.cyl(cx, y + 0.14, cz, 0.5, 0.74, 1.0, 12, P.whitewash, { top: lin('#5A3A28'), g: 0.9 });
    G.cyl(cx, y + 0.5, cz, 0.63, 0.67, 0.16, 12, accent, { noTop: true });
    B.T.ring(cx + 0.86, y + 0.66, cz, 1, 0, 0.26, 0.12, 0.12, 8, P.whitewash);
  }
  roofClutter(B, x0 + 0.6, z0 + 0.5, x1 - 0.6, z1 - 2.6, bodyH + 0.2, { tanks: 0, hut: false, garden: false, antenna: false });
  for (const S of [FS.back]) { door(B, S, S.len * 0.3, 1.0, 2.1, mul(accent, 0.8), steel, {}); fb(B.T, S, S.len * 0.6, 0, S.len * 0.6 + 1.4, 1.1, 0, 0.26, P.bottle, { top: mul(P.bottle, 0.8), skip: 'b' }); }
  setBox(B, x0, z0, x1, z1, H, F, len / 2, 1.45);
  B.colliders.push({ x: 0, z: z1 + 0.21, w: vw, d: 0.42, h: H });
}

// ───────────────────────────────────────── kiosk (park) ─────────────────────────────────────────
function buildKiosk(B) {
  const { W, D, R } = B;
  const m = 0.85;
  const x0 = -W / 2 + m, x1 = W / 2 - m, z0 = -D / 2 + m * 0.6, z1 = D / 2 - m;
  const accent = R.pick([P.coral, P.turquoise, P.sunflower, P.palm, P.cobalt]);
  const wall = P.whitewash, H = 2.75;
  const FS = block(B, x0, z0, x1, z1, 0, H, wall);
  const F = FS.front, len = F.len;
  for (const S of FS.all) { fq(B.T, S, 0, 0, S.len, 0.95, 0.02, mul(accent, 0.85), accent); fb(B.T, S, -0.04, 0.95, S.len + 0.04, 1.02, 0, 0.05, P.cream, SK_LR); }
  // serving hatch
  const hu0 = Math.max(0.3, len / 2 - 1.3), hu1 = Math.min(len - 0.3, len / 2 + 1.3), g = glowOf(P.amber, 0.95, 0.2);
  fq(B.T, F, hu0, 1.05, hu1, 2.15, 0.02, lin('#7A5644'), lin('#3A2A24'), dimGlow(g, 0.9), dimGlow(g, 0.45));
  fq(B.T, F, hu0 + 0.2, 1.72, hu1 - 0.2, 1.77, 0.03, mul(P.wood, 1.3));
  for (let i = 0, n = Math.floor((hu1 - hu0 - 0.5) / 0.26); i < n; i++) fq(B.T, F, hu0 + 0.3 + i * 0.26, 1.77, hu0 + 0.3 + i * 0.26 + 0.15, 1.77 + R.r(0.14, 0.26), 0.03, R.pick(GOODS));
  fb(B.M, F, hu0 - 0.15, 0.98, hu1 + 0.15, 1.06, 0, 0.42, mul(P.wood, 1.15));
  fb(B.T, F, hu0 - 0.08, 1.05, hu0, 2.15, 0, 0.07, P.cream, SK_TB);
  fb(B.T, F, hu1, 1.05, hu1 + 0.08, 2.15, 0, 0.07, P.cream, SK_TB);
  for (let i = 0; i < 4; i++) { const u = hu0 + 0.3 + i * ((hu1 - hu0 - 0.6) / 3); B.T.cyl(fpx(F, u, 0.2), 1.06, fpz(F, u, 0.2), 0.07, 0.06, R.r(0.18, 0.3), 6, R.pick(GOODS)); }
  awning(B, F, -0.1, len + 0.1, 2.62, 0.78, 0.3, accent, P.whitewash, { valance: 0.14, stripe: 0.4 });
  for (const S of [FS.px, FS.nx]) awning(B, S, 0.1, S.len - 0.1, 2.62, 0.6, 0.26, accent, P.whitewash, { valance: 0.12, stripe: 0.4 });
  // roof + mascot
  const name = pickName(B, 'kiosk');
  B.M.box(x0 - 0.1, H, z0 - 0.1, x1 + 0.1, H + 0.55, z1 + 0.1, P.cream, { top: mul(accent, 0.9) });
  const FB = mkFace(x0 - 0.1, z1 + 0.1, 1, 0, len + 0.2);
  faceSign(B, FB, (len + 0.2) / 2, H + 0.275, len - 0.1, 0.46, 0.012, name, 'kiosk');
  const cx = 0, cz = (z0 + z1) / 2, y = H + 0.55, G = B.M;
  const mascot = R.i(0, 2);
  if (mascot === 0) { // orange with straw
    G.cyl(cx, y, cz, 0.45, 0.85, 0.5, 8, lin('#F28C28'), { noTop: true });
    G.cyl(cx, y + 0.5, cz, 0.85, 0.85, 0.5, 8, lin('#F5972E'), { noTop: true });
    G.cyl(cx, y + 1.0, cz, 0.85, 0.4, 0.45, 8, lin('#F8A53A'), { top: lin('#F8A53A') });
    G.box(cx + 0.1, y + 1.3, cz - 0.05, cx + 0.2, y + 2.1, cz + 0.05, P.whitewash);
    bush(B.T, cx - 0.2, y + 1.42, cz, 0.22, 0.2, P.palm);
  } else if (mascot === 1) { // ice-cream cone
    G.cyl(cx, y, cz, 0.12, 0.55, 1.1, 8, lin('#D9A05B'), { noTop: true, g: 0.85 });
    G.cyl(cx, y + 1.1, cz, 0.62, 0.62, 0.3, 8, P.rose, { noTop: true });
    G.cyl(cx, y + 1.4, cz, 0.62, 0.3, 0.4, 8, P.rose, { top: P.rose });
    G.cyl(cx, y + 1.75, cz, 0.42, 0.12, 0.42, 8, P.cream, { top: P.cream });
    G.cyl(cx, y + 2.15, cz, 0.12, 0.12, 0.14, 6, P.red, { top: P.red });
  } else { // striped cup
    G.cyl(cx, y, cz, 0.5, 0.72, 1.3, 10, P.whitewash, { top: mul(accent, 0.8), g: 0.9 });
    G.cyl(cx, y + 0.45, cz, 0.585, 0.635, 0.3, 10, accent, { noTop: true });
    G.box(cx + 0.15, y + 1.3, cz - 0.05, cx + 0.25, y + 2.0, cz + 0.05, P.coral);
  }
  door(B, FS.back, FS.back.len / 2, 0.9, 2.05, mul(accent, 0.8), P.cream, {});
  crate(B, x1 + 0.38, z0 + 0.5, 0.6, mul(P.wood, 1.2), R.pick(GOODS));
  setBox(B, x0, z0, x1, z1, H + 0.55, F, len / 2, 1.3);
}

// ───────────────────────────────────────── bay sheds (paint shop / mechanic / taxi depot) ─────────────────────────────────────────
function splat(B, F, uc, yc, r, col, o = 0.03) {
  const R = B.R, G = B.T, n = 11, pts = [];
  const cu = (u) => clamp(u, 0.04, F.len - 0.04);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, rr = r * (i % 2 ? R.r(0.55, 0.8) : R.r(0.9, 1.2)); pts.push([cu(uc + Math.cos(a) * rr), Math.max(0.05, yc + Math.sin(a) * rr * 0.9)]); }
  const cx = fpx(F, uc, o), cz = fpz(F, uc, o);
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; G.tri(cx, yc, cz, fpx(F, a[0], o), a[1], fpz(F, a[0], o), fpx(F, b[0], o), b[1], fpz(F, b[0], o), col); }
  for (let i = 0, k = R.i(2, 4); i < k; i++) { const a = R.r(0, TAU), d = r * R.r(1.25, 1.7), du = uc + Math.cos(a) * d, dr = r * R.r(0.1, 0.2); if (du - dr < 0.04 || du + dr > F.len - 0.04) continue; disc(G, F, du, yc + Math.sin(a) * d * 0.9, dr, 6, 0, o, col, { skip: 'e' }); }
}

// A shed whose front is a row of vehicle bays. Open bays are real recesses a car can drive into.
// cfg: { H, ph, wall, trim, floorCol, bayW, bayH, nBays, open:[bool], doorCols:[col], officeW, officeSide, depth, header }
function bayShed(B, cfg) {
  const { W, D, R } = B;
  const fi = cfg.fi ?? 0.5, si = 0.3, bi = 0.3;
  const x0 = -W / 2 + si, x1 = W / 2 - si, z0 = -D / 2 + bi, z1 = D / 2 - fi;
  const len = x1 - x0, H = cfg.H, wall = cfg.wall, trim = cfg.trim;
  const pier = 0.55;
  let ow = cfg.officeW;
  let n = cfg.nBays || clamp(Math.floor((len - ow - pier) / (cfg.bayW + pier)), 1, cfg.maxBays || 6);
  let bayW = (len - ow - pier * (n + 1 + (ow > 0 ? 1 : 0))) / n;
  while (n > 1 && bayW < 3.1) { n--; bayW = (len - ow - pier * (n + 1 + (ow > 0 ? 1 : 0))) / n; }
  if (bayW < 3.0) { ow = Math.max(0, ow - (3.0 - bayW) * n); bayW = (len - ow - pier * (n + 1 + (ow > 0 ? 1 : 0))) / n; }
  if (bayW > cfg.bayW) { ow += (bayW - cfg.bayW) * n; bayW = cfg.bayW; }
  const bayH = Math.min(cfg.bayH, H - 1.2), bd = clamp(z1 - z0 - 1.6, 2.5, cfg.depth || 7.5);
  const officeLeft = cfg.officeSide < 0;
  // u layout
  const bays = [];
  let u = pier + (officeLeft && ow > 0 ? ow + pier : 0);
  for (let i = 0; i < n; i++) { bays.push({ u0: u, u1: u + bayW, open: typeof cfg.open === 'function' ? !!cfg.open(i, n) : cfg.open[i % cfg.open.length], col: cfg.doorCols[i % cfg.doorCols.length] }); u += bayW + pier; }
  if (!bays.some((b) => b.open)) bays[0].open = true;
  const offU0 = officeLeft ? pier : u, offU1 = offU0 + ow;
  // shell: back + sides + top, front wall assembled from pieces
  B.M.box(x0, 0, z0, x1, H, z1, wall, { g: 0.88, skip: '+z+y' });
  const FS = faces(x0, z0, x1, z1);
  const F = FS.front, G = B.M;
  const wq = (ua, ya, ub, yb) => fq(G, F, ua, ya, ub, yb, 0, ya < 0.1 ? mul(wall, 0.88) : wall, wall);
  let cur = 0;
  const solids = [];
  for (const b of bays) {
    if (!b.open) continue;
    wq(cur, 0, b.u0, H);
    solids.push([cur, b.u0]);
    wq(b.u0, bayH, b.u1, H);
    cur = b.u1;
    // recess interior
    const xa = x0 + b.u0, xb = x0 + b.u1, zb = z1 - bd, dark = cfg.interior || lin('#2A2B33'), dk2 = mul(dark, 0.6);
    const ig = glowOf(P.amber, (cfg.bayGlow ?? 0.5) * 0.62, 0.24), ig2 = dimGlow(ig, 0.4);
    B.T.quad(xa, 0.015, z1, xb, 0.015, z1, xb, 0.015, zb, xa, 0.015, zb, cfg.floorCol || mul(P.concrete, 0.7), mul(cfg.floorCol || P.concrete, 0.45));
    B.T.quad(xa, 0, zb, xb, 0, zb, xb, bayH, zb, xa, bayH, zb, dark, dk2, ig2, ig);
    B.T.quad(xa, 0, z1, xa, 0, zb, xa, bayH, zb, xa, bayH, z1, mul(dark, 1.15), dk2, ig2, ig2);
    B.T.quad(xb, 0, zb, xb, 0, z1, xb, bayH, z1, xb, bayH, zb, mul(dark, 1.15), dk2, ig2, ig2);
    B.T.quad(xa, bayH, zb, xb, bayH, zb, xb, bayH, z1, xa, bayH, z1, dk2, dk2, ig, ig2);
    // ceiling strip light
    B.T.box((xa + xb) / 2 - 0.9, bayH - 0.1, z1 - bd * 0.55, (xa + xb) / 2 + 0.9, bayH - 0.02, z1 - bd * 0.45, P.cream, { under: true, underCol: P.cream, underGlow: glowOf(P.amber, 1, 0.2), skip: '+y' });
    // rolled-up door + frame
    for (let k = 0; k < 2; k++) fq(B.T, F, b.u0, bayH - 0.5 + k * 0.25, b.u1, bayH - 0.25 + k * 0.25, -0.06, mul(b.col, 0.78), b.col);
    B.T.quad(xa, bayH - 0.5, z1 - 0.2, xb, bayH - 0.5, z1 - 0.2, xb, bayH - 0.5, z1 - 0.06, xa, bayH - 0.5, z1 - 0.06, mul(b.col, 0.6), mul(b.col, 0.6));
    b.rect = { x: (xa + xb) / 2, z: z1 - bd / 2, w: bayW, d: bd };
  }
  wq(cur, 0, len, H);
  solids.push([cur, len]);
  for (const b of bays) {
    if (!b.open) rollerDoor(B, F, b.u0, b.u1, bayH, b.col, { frame: trim, head: cfg.header || trim });
    else {
      fb(B.T, F, b.u0 - 0.1, 0, b.u0, bayH, 0, 0.07, trim, SK_TB);
      fb(B.T, F, b.u1, 0, b.u1 + 0.1, bayH, 0, 0.07, trim, SK_TB);
      fb(B.T, F, b.u0 - 0.1, bayH, b.u1 + 0.1, bayH + 0.26, 0, 0.12, cfg.header || trim);
    }
  }
  // colliders: rear strip + solid front intervals
  B.colliders.push({ x: (x0 + x1) / 2, z: (z0 + z1 - bd) / 2, w: len, d: z1 - bd - z0, h: H });
  for (const [a, b] of solids) if (b - a > 0.05) B.colliders.push({ x: x0 + (a + b) / 2, z: z1 - bd / 2, w: b - a, d: bd, h: H });
  // office
  let du = len / 2;
  if (ow > 1.6) {
    const oc = (offU0 + offU1) / 2, dw = 1.0;
    du = ow > 3.4 ? (officeLeft ? offU0 + 0.35 + dw / 2 + 0.2 : offU1 - 0.35 - dw / 2 - 0.2) : oc;
    door(B, F, du, dw, 2.2, cfg.doorCol || trim, trim, { glass: true, lamp: true, step: 0.25 });
    if (ow > 3.4) {
      const wa = officeLeft ? du + dw / 2 + 0.45 : offU0 + 0.4, wb = officeLeft ? offU1 - 0.4 : du - dw / 2 - 0.45;
      if (wb - wa > 0.8) shopWindow(B, F, wa, wb, 0.95, 2.3, trim, { riser: cfg.riser || mul(wall, 0.85), lit: 0.85 });
    }
  } else {
    const b0 = bays.find((b) => b.open) || bays[0];
    du = (b0.u0 + b0.u1) / 2;
  }
  B.door = [x0 + du, z1 + 1.0];
  const ob = bays.filter((b) => b.open);
  B.extra.bays = ob.map((b) => b.rect);
  if (ob.length) B.extra.vehicleSpot = [ob[0].rect.x, z1 + 2.6];
  return { x0, x1, z0, z1, len, F, FS, bays, bayH, bd, H, offU0, offU1, ow, officeLeft, du };
}

function buildPaintShop(B) {
  const { W, R } = B;
  const wall = P.whitewash, trim = P.ink;
  const ph = 0.7, wallH = W >= 20 ? 5.9 : 5.3, H = wallH + ph;
  const cols = R.shuffle([P.coral, P.turquoise, P.sunflower, P.cobalt, P.palm, P.plum]);
  const openR = R();
  const S = bayShed(B, {
    H, wall, trim, bayW: 4.1, maxBays: 4, bayH: 3.5, officeW: W >= 15 ? 3.8 : 2.0, officeSide: R.chance(0.5) ? -1 : 1,
    open: (i, n) => i === Math.min(n - 1, Math.floor(openR * n)) || (n >= 4 && i === (Math.min(n - 1, Math.floor(openR * n)) + 2) % n), doorCols: cols, doorCol: P.coral, riser: P.turquoise, header: P.ink, interior: lin('#34323C'), bayGlow: 0.6,
  });
  const { F, FS, len, x0, x1, z0, z1 } = S;
  // colour shelves at the back of the open bay
  for (const b of S.bays) if (b.open) {
    const BFc = mkFace(x0 + b.u0, z1 - S.bd, 1, 0, b.u1 - b.u0);
    for (let r = 0; r < 2; r++) for (let i = 0, n = Math.floor((b.u1 - b.u0 - 0.6) / 0.42); i < n; i++) fq(B.T, BFc, 0.3 + i * 0.42, 1.2 + r * 0.7, 0.3 + i * 0.42 + 0.3, 1.2 + r * 0.7 + 0.38, 0.02, R.pick(cols), null, glowOf(R.pick(cols), 0.25, 0.3));
  }
  // tri-colour stripe + sign + splats
  const sy = S.bayH + 0.42;
  const name = pickName(B, 'paint');
  const sgH = wallH - S.bayH - 0.95, sg = faceSign(B, F, len / 2, sy + 0.1 + sgH / 2, len - 2.2, sgH, 0.1, name, 'paint', { board: P.ink, margin: 0.08 });
  for (let i = 0; i < 3; i++) fq(B.T, F, 0, wallH - 0.1 + i * 0.2, len, wallH + 0.1 + i * 0.2, 0.025, cols[i]);
  const zones = [[0.2, sg.u0 - 0.5], [sg.u1 + 0.5, len - 0.2]];
  for (const [a, b] of zones) if (b - a > 1) for (let i = 0, n = Math.max(1, Math.round((b - a) / 1.4)); i < n; i++) splat(B, F, a + ((b - a) * (i + 0.5)) / n + R.r(-0.2, 0.2), sy + R.r(0.3, Math.max(0.7, sgH)), R.r(0.45, 0.75), cols[(i + 3) % cols.length]);
  // swatch chart on one side, roller stroke on the other
  const SA = R.chance(0.5) ? FS.px : FS.nx, SB = SA === FS.px ? FS.nx : FS.px;
  const sw = Math.min(0.95, (SA.len - 2) / 6);
  for (let i = 0; i < 6; i++) fb(B.T, SA, 1 + i * sw + 0.08, 1.3, 1 + (i + 1) * sw - 0.08, 4.2, 0, 0.04, cols[i], SK_FLAT);
  fq(B.T, SB, 0.8, 2.1, SB.len - 1.6, 3.5, 0.025, cols[1]);
  for (let i = 0; i < 4; i++) fq(B.T, SB, SB.len - 1.6, 2.1 + i * 0.35, SB.len - 1.6 + R.r(0.2, 0.9), 2.1 + i * 0.35 + 0.3, 0.025, cols[1]);
  splat(B, SB, SB.len * 0.3, 4.3, 0.6, cols[2]);
  // roof: parapet, giant paint can pouring down the facade
  roofDeck(B, x0, z0, x1, z1, wallH, ph, 0.22, mul(P.concrete, 0.95), wall);
  cornice(B, FS, H - 0.02, H + 0.08, 0.05, P.ink);
  const side = S.officeLeft ? -1 : 1, cu = side < 0 ? Math.min(2.0, len * 0.16) : len - Math.min(2.0, len * 0.16);
  const cx = x0 + cu, cz = z1 - 1.25, pc = cols[0];
  const crot = TAU / 24;
  B.M.cyl(cx, H - 0.1, cz, 1.0, 1.0, 1.7, 12, P.chrome, { g: 0.85, top: pc, rot: crot });
  B.M.cyl(cx, H + 0.35, cz, 1.02, 1.02, 0.75, 12, P.whitewash, { noTop: true, rot: crot });
  B.T.cyl(cx, H + 1.5, cz, 1.05, 1.05, 0.1, 12, mul(P.chrome, 0.8), { noTop: true, rot: crot });
  fq(B.T, mkFace(cx - 0.26, cz + 0.995, 1, 0, 0.52), 0.04, H + 0.45, 0.48, H + 1.0, 0, pc);
  // the pour: over the parapet and down the wall in drips
  B.M.box(cx - 0.75, H - 0.05, cz + 0.6, cx + 0.75, H + 0.1, z1 + 0.06, pc);
  const drips = [[-0.62, 1.5], [-0.3, 2.6], [0.05, 1.9], [0.4, 3.0], [0.68, 1.3]];
  fb(B.T, F, cu - 0.78, H - 0.9, cu + 0.78, H + 0.1, 0, 0.06, pc, SK_FLAT);
  for (const [du, dl] of drips) { fb(B.T, F, cu + du - 0.13, H - dl * R.r(0.85, 1.1), cu + du + 0.13, H - 0.85, 0, 0.06, pc, SK_FLAT); }
  roofClutter(B, x0 + 0.6, z0 + 0.6, x1 - 0.6, z1 - 2.8, wallH, { tanks: 0, garden: false, hut: false, antenna: false });
  // paint tins by the door
  for (let i = 0; i < 3; i++) B.T.cyl(x0 + (S.officeLeft ? 0.3 : len - 0.3), i * 0.36, z1 + 0.27, 0.17, 0.17, 0.34, 8, P.chrome, { top: cols[i] });
}

function buildGarage(B) {
  const { W, R } = B;
  const wall = R.pick([P.ochre, P.apricot, P.terracotta, P.sand, lin('#D98A4B'), P.stone]);
  const trim = P.ink, wallH = 4.9, ph = 0.6, H = wallH + ph;
  const dc = R.pick([P.slate, P.deepsea, P.rust]);
  const S = bayShed(B, {
    H, wall, trim, fi: 0.95, bayW: 4.3, maxBays: 5, bayH: 3.6, officeW: W >= 16 ? 3.4 : 1.9, officeSide: R.chance(0.5) ? -1 : 1,
    open: (i, n) => n < 3 || i !== n - 1 - (n > 4 ? 1 : 0), doorCols: [dc], doorCol: P.red, header: P.ink, interior: lin('#2B2A2C'), bayGlow: 0.55,
  });
  const { F, FS, len, x0, x1, z0, z1 } = S;
  // hazard chevrons over each bay
  for (const b of S.bays) {
    const n = Math.round((b.u1 - b.u0) / 0.45), w = (b.u1 - b.u0) / n, y0 = S.bayH + 0.02, y1 = S.bayH + 0.24;
    for (let i = 0; i < n; i += 2) poly(B.T, F, [[b.u0 + i * w, y0], [b.u0 + (i + 1) * w, y0], [Math.min(b.u1, b.u0 + (i + 1.5) * w), y1], [b.u0 + (i + 0.5) * w, y1]], 0, 0.125, P.sunflower, { skip: 'e' });
  }
  // a car up on the lift in the last open bay (that bay is blocked)
  const open = S.bays.filter((b) => b.open);
  const lb = open[open.length - 1];
  if (lb && open.length > 1) {
    const cx = lb.rect.x, cz = z1 - S.bd * 0.52, cc = R.pick(CAR_COLS), G = B.T;
    for (const sx of [-1.25, 1.25]) G.box(cx + sx - 0.09, 0, cz - 0.12, cx + sx + 0.09, 2.6, cz + 0.12, P.sunflower, { g: 0.8 });
    G.box(cx - 0.85, 1.15, cz - 2.0, cx + 0.85, 1.75, cz + 2.0, cc, { g: 0.8, under: true, underCol: mul(P.ink, 0.7) });
    G.box(cx - 0.75, 1.75, cz - 1.0, cx + 0.75, 2.25, cz + 0.9, mul(B.glass[1], 0.8), { top: cc });
    for (const sx of [-0.82, 0.82]) for (const sz of [-1.3, 1.3]) G.cyl(cx + sx, 0.92, cz + sz, 0.3, 0.3, 0.24, 8, P.tyre, { under: true });
    B.colliders.push({ x: cx, z: z1 - S.bd / 2, w: lb.rect.w, d: S.bd, h: H });
    B.extra.bays = B.extra.bays.filter((r) => r !== lb.rect);
  }
  // tool chest at the back of the first bay
  if (open[0]) { const r = open[0].rect; B.T.box(r.x - r.w / 2 + 0.15, 0, z1 - S.bd + 0.05, r.x - r.w / 2 + 1.25, 1.05, z1 - S.bd + 0.6, P.red, { g: 0.8, top: mul(P.ink, 1.2) }); }
  // stripe + sign board on the roof + giant tyre
  fq(B.T, F, 0, wallH - 0.25, len, wallH + 0.1, 0.025, P.ink);
  fq(B.T, F, 0, wallH - 0.14, len, wallH - 0.02, 0.03, P.sunflower);
  roofDeck(B, x0, z0, x1, z1, wallH, ph, 0.22, mul(P.concrete, 0.9), wall);
  cornice(B, FS, H - 0.02, H + 0.08, 0.05, P.ink);
  const name = pickName(B, 'garage');
  const tyreSide = S.officeLeft ? 1 : -1;
  const sx = -tyreSide * Math.min(1.2, len * 0.08);
  const sg = boardSign(B, sx, H + 0.75, z1 - 0.55, Math.min(len * 0.58, 9), 1.3, name, 'garage', { board: P.ink, legs: 0.7, double: true });
  const tx = tyreSide * (len / 2 - 1.75), tz = z1 - 0.9, ty = H + 1.42;
  B.M.ring(tx, ty, tz, 1, 0, 1.0, 0.62, 0.62, 12, P.tyre, mul(P.tyre, 1.45));
  disc(B.T, mkFace(tx - 0.7, tz + 0.2, 1, 0, 1.4), 0.7, ty, 0.7, 10, -0.4, 0, P.chrome, { back: true, skip: '' });
  disc(B.T, mkFace(tx - 0.7, tz + 0.2, 1, 0, 1.4), 0.7, ty, 0.28, 8, 0, 0.03, P.sunflower, { skip: 'e' });
  B.T.box(tx - 0.5, H - 0.1, tz - 0.3, tx + 0.5, H + 0.2, tz + 0.3, P.slate);
  // spanner emblem above the office door
  if (S.ow > 1.6) {
    const uc = (S.offU0 + S.offU1) / 2, yc = 3.55, st = P.chrome;
    bar(B.T, F, uc - 0.9, yc - 0.28, uc + 0.9, yc + 0.28, 0.2, 0, 0.05, st, { skip: 'e' });
    disc(B.T, F, uc - 0.95, yc - 0.3, 0.3, 8, 0, 0.05, st, { skip: 'e' });
    disc(B.T, F, uc + 0.95, yc + 0.3, 0.3, 8, 0, 0.05, st, { skip: 'e' });
    bar(B.T, F, uc - 1.3, yc - 0.42, uc - 1.0, yc - 0.32, 0.16, 0, 0.055, wall, { skip: 'e' });
    bar(B.T, F, uc + 1.0, yc + 0.32, uc + 1.3, yc + 0.42, 0.16, 0, 0.055, wall, { skip: 'e' });
  }
  // dressing: tyre stacks, drums, leaning tyre
  const p0 = S.bays[0].u0 - 0.28, p1 = S.bays[S.bays.length - 1].u1 + 0.28;
  tyreStack(B, x0 + p0, z1 + 0.42, R.i(3, 5));
  tyreStack(B, x0 + p1, z1 + 0.42, R.i(2, 4));
  if (S.bays.length > 1) { const pm = S.bays[0].u1 + 0.28; drum(B, x0 + pm, z1 + 0.36, R.pick([P.cobalt, P.red, P.bottle])); }
  B.T.ring(x0 + p0 + 0.8, 0.36, z1 + 0.16, 1, 0, 0.25, 0.22, 0.22, 10, P.tyre, mul(P.tyre, 1.4));
  for (const S2 of [FS.px, FS.nx]) winGrid(B, S2, { u0: 1, u1: S2.len - 1, y: 2.6, rows: 1, bay: 3.2, w: 1.6, h: 0.9, kind: 'plain', frame: trim, lit: 0.5 });
  door(B, FS.back, FS.back.len * 0.7, 1.0, 2.1, P.slate, trim, {});
  roofClutter(B, x0 + 0.6, z0 + 0.6, x1 - 0.6, z1 - 2.4, wallH, { tanks: 0, garden: false, hut: false });
}

function buildTaxiDepot(B) {
  const { W, R } = B;
  const wall = P.sunflower, trim = P.ink, wallH = 4.7, ph = 0.55, H = wallH + ph;
  const S = bayShed(B, {
    H, wall, trim, fi: 0.95, bayW: 4.3, maxBays: 6, bayH: 3.3, officeW: W >= 15 ? 4.2 : 2.0, officeSide: R.chance(0.5) ? -1 : 1,
    open: (i, n) => i % 3 !== 1 || n < 2, doorCols: [P.ink, lin('#2C3038')], doorCol: P.ink, riser: P.ink, header: P.ink, interior: lin('#3A3524'), bayGlow: 0.7,
  });
  const { F, FS, len, x0, x1, z0, z1 } = S;
  // chequer band
  const sq = 0.3, y0 = S.bayH + 0.42, n = Math.round(len / sq), cw = len / n;
  for (let i = 0; i < n; i++) for (let r = 0; r < 2; r++) fq(B.T, F, i * cw, y0 + r * sq, (i + 1) * cw, y0 + (r + 1) * sq, 0.03, (i + r) % 2 ? P.ink : P.whitewash);
  for (const S2 of [FS.px, FS.nx]) { const m = Math.round(S2.len / 0.6), w2 = S2.len / m; for (let i = 0; i < m; i++) fq(B.T, S2, i * w2, y0, (i + 1) * w2, y0 + 0.6, 0.03, i % 2 ? P.ink : P.whitewash); }
  plinth(B, FS, 0.5, 0.04, P.ink, [FS.px, FS.nx, FS.back]);
  roofDeck(B, x0, z0, x1, z1, wallH, ph, 0.22, mul(P.concrete, 0.9), wall);
  cornice(B, FS, H - 0.02, H + 0.08, 0.05, P.ink);
  // roof sign + giant taxi top-light
  const name = pickName(B, 'taxi');
  const lightSide = S.officeLeft ? -1 : 1;
  const sx = -lightSide * Math.min(1.6, len * 0.1);
  boardSign(B, sx, H + 0.7, z1 - 0.55, Math.min(len * 0.55, 8.5), 1.25, name, 'taxi', { board: P.ink, legs: 0.65, double: true });
  const lx = lightSide * (len / 2 - 2.0), lz = z1 - 1.1, ly = H + 1.0;
  B.T.box(lx - 0.1, H - 0.1, lz - 0.1, lx + 0.1, ly, lz + 0.1, P.ink);
  const tg = glowOf(P.sunflower, 0.85, 0.16);
  B.M.box(lx - 1.35, ly, lz - 0.42, lx + 1.35, ly + 0.95, lz + 0.42, P.sunflower, { glow: tg, under: true });
  B.T.box(lx - 1.5, ly + 0.1, lz - 0.36, lx - 1.35, ly + 0.85, lz + 0.36, P.ink, { skip: '+x' });
  B.T.box(lx + 1.35, ly + 0.1, lz - 0.36, lx + 1.5, ly + 0.85, lz + 0.36, P.ink, { skip: '-x' });
  const e = signEntry('TAXI', 'taxi');
  const tw = 2.3, th = tw / e.aspect, ty = ly + (0.95 - th) / 2;
  addSignQuad(B, e, [lx - tw / 2, ty, lz + 0.432], [lx + tw / 2, ty, lz + 0.432], [lx + tw / 2, ty + th, lz + 0.432], [lx - tw / 2, ty + th, lz + 0.432]);
  addSignQuad(B, e, [lx + tw / 2, ty, lz - 0.432], [lx - tw / 2, ty, lz - 0.432], [lx - tw / 2, ty + th, lz - 0.432], [lx + tw / 2, ty + th, lz - 0.432]);
  // forecourt dressing
  const p0 = S.bays[0].u0 - 0.28;
  for (let i = 0; i < 3; i++) { const cx = x0 + p0 + (i - 1) * 0.02, cz = z1 + 0.3; B.T.cyl(cx, i * 0.09, cz, 0.17, 0.035, 0.5, 8, P.coral, { g: 0.9 }); }
  tyreStack(B, x0 + S.bays[S.bays.length - 1].u1 + 0.28, z1 + 0.4, 2);
  if (S.ow > 3.4) { const bu = (S.offU0 + S.offU1) / 2 + (S.officeLeft ? 0.9 : -0.9); fb(B.T, F, bu - 0.75, 0, bu + 0.75, 0.45, 0.1, 0.48, mul(P.wood, 1.2), { g: 0.8 }); }
  for (const S2 of [FS.px, FS.nx]) winGrid(B, S2, { u0: 1, u1: S2.len - 1, y: 1.3, rows: 1, bay: 3.4, w: 1.3, h: 1.1, kind: 'framed', frame: trim, lit: 0.55 });
  door(B, FS.back, FS.back.len * 0.3, 1.0, 2.1, P.ink, trim, {});
  roofClutter(B, x0 + 0.6, z0 + 0.6, x1 - 0.6, z1 - 2.4, wallH, { tanks: 0, garden: false, hut: false, antenna: true });
}

// ───────────────────────────────────────── gas station ─────────────────────────────────────────
function buildGasStation(B) {
  const { W, D, R } = B;
  const accent = R.pick([P.coral, P.cobalt, P.bottle, P.turquoise, P.red]);
  const accent2 = contrast(accent, P.sunflower) > 0.5 ? P.sunflower : P.whitewash;
  const name = pickName(B, 'fuel');
  // kiosk at the back
  const kd = clamp(D * 0.3, 3.6, 6.5), kw = clamp(W * (W < 15 ? 0.8 : 0.62), 5, 15), kH = 3.5;
  const kx0 = -kw / 2, kx1 = kw / 2, kz0 = -D / 2 + 0.35, kz1 = kz0 + kd;
  const KS = block(B, kx0, kz0, kx1, kz1, 0, kH, P.whitewash, { top: mul(P.concrete, 0.95) });
  const KF = KS.front;
  for (const S of KS.all) { fq(B.T, S, 0, kH - 0.7, S.len, kH - 0.12, 0.03, accent); fq(B.T, S, 0, kH - 0.82, S.len, kH - 0.72, 0.03, accent2); }
  plinth(B, KS, 0.4, 0.04, mul(P.concrete, 0.9));
  const kdu = kw * 0.5;
  door(B, KF, kdu, 1.5, 2.3, accent, P.chrome, { glass: true });
  shopWindow(B, KF, 0.5, kdu - 1.2, 0.7, 2.45, P.chrome, { riser: mul(P.whitewash, 0.85), display: goodsDisplay(B, KF), lit: 1 });
  shopWindow(B, KF, kdu + 1.2, kw - 0.5, 0.7, 2.45, P.chrome, { riser: mul(P.whitewash, 0.85), display: goodsDisplay(B, KF), lit: 1 });
  B.colliders.push({ x: 0, z: (kz0 + kz1) / 2, w: kw, d: kd, h: kH });
  // ice chest + bin by the door
  fb(B.T, KF, kw - 2.0, 0, kw - 0.7, 0.95, 0.1, 0.62, P.whitewash, { top: P.sky, g: 0.85, skip: 'b' });
  B.T.cyl(fpx(KF, 0.42, 0.32), 0, fpz(KF, 0.42, 0.32), 0.22, 0.25, 0.8, 8, P.bottle, { top: mul(P.ink, 0.8) });
  // canopy
  const cx0 = -W / 2 + 0.6, cx1 = W / 2 - 0.6, cz0 = Math.min(kz1 + 0.8, D / 2 - 6), cz1 = D / 2 - 0.6;
  const cy0 = 4.9, cy1 = 5.8;
  B.M.box(cx0, cy0, cz0, cx1, cy1, cz1, P.whitewash, { under: true, underCol: mul(P.cream, 0.82), underGlow: glowOf(P.amber, 0.22, 0.25), top: mul(P.concrete, 0.95) });
  const CS = faces(cx0, cz0, cx1, cz1);
  for (const S of CS.all) { fq(B.T, S, 0, cy0 + 0.1, S.len, cy1 - 0.26, 0.02, accent); fq(B.T, S, 0, cy1 - 0.24, S.len, cy1 - 0.08, 0.02, accent2); }
  boardSign(B, 0, cy1 + 0.5, cz1 - 0.6, Math.min(9, CS.front.len - 3), 1.45, name, 'fuel', { board: accent, legs: 0.45, double: true });
  for (const S of [CS.px, CS.nx]) faceSign(B, S, S.len / 2, (cy0 + cy1) / 2 - 0.02, Math.min(6, S.len - 2), 0.6, 0.035, name, 'fuel', { board: P.whitewash, margin: 0.04 });
  // islands with pumps + pillars. Wide lots: islands run along the street; narrow deep lots: one island runs front-to-back.
  const deep = W < 15;
  const nI = deep ? 1 : W >= 27 ? 3 : W >= 17 ? 2 : 1;
  const iz = (Math.max(cz0, kz1 + 2.2) + cz1) / 2 + 0.2;
  const il = deep ? clamp(cz1 - Math.max(cz0, kz1 + 2.2) - 3.2, 2.6, 5.2) : Math.min(4.6, (cx1 - cx0) / nI - 2.4);
  const lg = glowOf(P.cream, 1, 0.14);
  const ibox = (G, ix, a0, c0, a1, c1, y0, y1, col, o) => (deep ? G.box(ix + c0, y0, iz + a0, ix + c1, y1, iz + a1, col, o) : G.box(ix + a0, y0, iz + c0, ix + a1, y1, iz + c1, col, o));
  const islandX = [];
  for (let i = 0; i < nI; i++) {
    const ix = nI === 1 ? 0 : nI === 2 ? (i ? 1 : -1) * (cx1 - cx0) * 0.25 : (i - 1) * (cx1 - cx0) * 0.31;
    islandX.push(ix);
    ibox(B.M, ix, -il / 2, -0.55, il / 2, 0.55, 0, 0.18, P.concrete, { top: mul(P.concrete, 1.08), g: 0.9 });
    ibox(B.T, ix, -il / 2 - 0.02, -0.57, il / 2 + 0.02, 0.57, 0.02, 0.1, P.sunflower, { skip: '+y' });
    B.M.box(ix - 0.24, 0.18, iz - 0.24, ix + 0.24, cy0, iz + 0.24, P.whitewash, { skip: '+y', g: 0.9 });
    B.T.box(ix - 0.27, 1.1, iz - 0.27, ix + 0.27, 1.5, iz + 0.27, accent, { skip: '+y' });
    for (const sgn of [-1, 1]) {
      const pa = sgn * Math.min(1.35, il / 2 - 0.6);
      ibox(B.T, ix, pa - 0.3, -0.22, pa + 0.3, 0.22, 0.18, 1.25, accent, { g: 0.85 });
      ibox(B.T, ix, pa - 0.3, -0.22, pa + 0.3, 0.22, 1.25, 1.75, P.whitewash, { top: mul(P.whitewash, 0.9) });
      for (const sc of [-1, 1]) {
        // screen + hose on both customer sides of the pump
        const PF = deep
          ? (sc > 0 ? mkFace(ix + 0.22, iz + pa + 0.3, 0, -1, 0.6) : mkFace(ix - 0.22, iz + pa - 0.3, 0, 1, 0.6))
          : (sc > 0 ? mkFace(ix + pa - 0.3, iz + 0.22, 1, 0, 0.6) : mkFace(ix + pa + 0.3, iz - 0.22, -1, 0, 0.6));
        fq(B.T, PF, 0.1, 1.33, 0.5, 1.66, 0.012, P.ink, P.ink, glowOf(P.aqua, 0.6, 0.14));
        fq(B.T, PF, 0.5, 0.5, 0.56, 1.2, 0.02, P.ink);
      }
    }
    // canopy downlights around the island
    for (const sa of [-1, 1]) for (const sc of [-1, 1]) {
      const lx = ix + (deep ? sc * 1.9 : sa * il * 0.3), lz = iz + (deep ? sa * il * 0.3 : sc * 1.9);
      if (lz > cz0 + 0.4 && lz < cz1 - 0.4 && lx > cx0 + 0.5 && lx < cx1 - 0.5) B.T.quad(lx - 0.45, cy0 - 0.015, lz - 0.3, lx + 0.45, cy0 - 0.015, lz - 0.3, lx + 0.45, cy0 - 0.015, lz + 0.3, lx - 0.45, cy0 - 0.015, lz + 0.3, P.cream, P.cream, lg, lg);
    }
    B.colliders.push(deep ? { x: ix, z: iz, w: 1.1, d: il, h: cy0 } : { x: ix, z: iz, w: il, d: 1.1, h: cy0 });
  }
  // price pylon at a front corner (faces along the street)
  const pside = R.chance(0.5) ? -1 : 1, px = pside * (W / 2 - 0.55), pz = D / 2 - 1.45;
  B.M.box(px - 0.13, 0, pz - 0.13, px + 0.13, 2.6, pz + 0.13, P.whitewash, { g: 0.85 });
  boardSign(B, px, 2.6, pz, 1.55, 1.9, name, 'price', { ux: 0, uz: -1, board: accent, double: true, thick: 0.22 });
  B.M.box(px - 0.16, 4.59, pz - 0.9, px + 0.16, 4.76, pz + 0.9, accent2);
  B.colliders.push({ x: px, z: pz, w: 0.3, d: 1.7, h: 4.76 });
  // air & water post
  const ax = -pside * (W / 2 - 0.9), az = kz1 + 0.5;
  if (Math.abs(ax) > kw / 2 + 0.5) { B.T.box(ax - 0.25, 0, az - 0.2, ax + 0.25, 1.3, az + 0.2, accent2, { g: 0.85, top: P.ink }); }
  B.door = [0, kz1 + 1.0];
  B.extra.vehicleSpot = deep ? [islandX[0] + 2.2, iz] : [islandX[0], iz + 2.1];
  B.extra.canopy = { x: (cx0 + cx1) / 2, z: (cz0 + cz1) / 2, w: cx1 - cx0, d: cz1 - cz0, clearance: cy0 };
}

// ───────────────────────────────────────── police station (Harbour Patrol) ─────────────────────────────────────────
function buildPolice(B) {
  const { W, D, R } = B;
  const floors = clamp(B.floors, 1, 5);
  const fi = 1.45, si = 0.3, bi = 0.3;
  const x0 = -W / 2 + si, x1 = W / 2 - si, z0 = -D / 2 + bi, z1 = D / 2 - fi;
  const gh = 3.9, fh = 3.3, wallH = gh + (floors - 1) * fh, ph = 0.9, H = wallH + ph;
  const wall = P.whitewash, blue = P.cobalt, trim = P.whitewash;
  const FS = block(B, x0, z0, x1, z1, 0, H, wall);
  const F = FS.front, len = F.len;
  B.glass = [lin('#9CC7D6'), lin('#2A4F72')];
  plinth(B, FS, 1.05, 0.05, blue);
  cornice(B, FS, wallH - 0.3, wallH + 0.05, 0.06, blue);
  cornice(B, FS, H - 0.02, H + 0.1, 0.07, trim);
  // chequer band under the cornice (front)
  { const sq = 0.32, n = Math.round(len / sq), cw = len / n; for (let i = 0; i < n; i += 2) fq(B.T, F, i * cw, wallH - 0.66, (i + 1) * cw, wallH - 0.34, 0.025, blue); fq(B.T, F, 0, wallH - 0.74, len, wallH - 0.68, 0.025, P.sunflower); }
  // central entrance bay
  const cw = clamp(len * 0.3, 4.6, 7), cu0 = len / 2 - cw / 2, cu1 = len / 2 + cw / 2, cp = 0.32;
  B.M.box(x0 + cu0, 0, z1, x0 + cu1, H + 0.75, z1 + cp, wall, { g: 0.88, skip: '-z', top: mul(wall, 0.9) });
  const CF = mkFace(x0 + cu0, z1 + cp, 1, 0, cw);
  fb(B.T, CF, 0, 0, cw, 1.05, 0, 0.05, blue, SK_B);
  fb(B.T, CF, -0.06, H + 0.75, cw + 0.06, H + 0.87, -cp - 0.06, 0.06, blue);
  // portico: steps, columns, canopy, sign, shield
  steps(B, CF, cw / 2, cw - 0.4, 2, 0, P.pavement, 0.13, 0.36);
  door(B, CF, cw / 2, 1.9, 2.5, blue, trim, { glass: true, out: 0 });
  const canY = 3.15;
  canopy(B, CF, 0.15, cw - 0.15, canY, 1.0, 0.2, trim, { lights: true, top: mul(blue, 0.9) });
  fq(B.T, CF, 0.15, canY + 0.02, cw - 0.15, canY + 0.18, 1.005, blue);
  for (const u of [0.42, cw - 0.42]) B.M.cyl(fpx(CF, u, 0.82), 0.26, fpz(CF, u, 0.82), 0.15, 0.15, canY - 0.26, 8, trim, { noTop: true, g: 0.9 });
  const name = pickName(B, 'police');
  const sg = faceSign(B, CF, cw / 2, canY + 0.98, cw - 0.6, 1.12, 0.07, name, 'patrol', { board: P.ink, margin: 0.06 });
  { // shield emblem
    const uc = cw / 2, lo = Math.max(sg.y1 + 0.14, floors > 1 ? gh + (floors - 2) * fh + 2.62 : 0), hi = H + 0.62;
    const s = clamp((hi - lo) / 1.95, 0.3, 0.75), yb = lo + s * 1.15;
    const sh = (k, c, o) => poly(B.T, CF, [[uc, yb - s * 1.15 * k], [uc + s * 0.82 * k, yb - s * 0.35 * k], [uc + s * 0.82 * k, yb + s * 0.8 * k], [uc - s * 0.82 * k, yb + s * 0.8 * k], [uc - s * 0.82 * k, yb - s * 0.35 * k]], 0, o, c, { skip: 'e' });
    sh(1, P.sunflower, 0.03); sh(0.72, blue, 0.05);
    fq(B.T, CF, uc - s * 0.06, yb - s * 0.45, uc + s * 0.06, yb + s * 0.4, 0.06, P.sunflower);
    fq(B.T, CF, uc - s * 0.3, yb + s * 0.12, uc + s * 0.3, yb + s * 0.24, 0.06, P.sunflower);
  }
  // blue lamps by the door
  for (const u of [cw / 2 - 1.45, cw / 2 + 1.45]) {
    fb(B.T, CF, u - 0.05, 2.0, u + 0.05, 2.08, 0, 0.3, P.ink);
    fb(B.T, CF, u - 0.13, 2.08, u + 0.13, 2.42, 0.15, 0.41, lin('#3D6BE0'), { glow: [0.2, 0.42, 1.0, 0.14], back: true });
    fb(B.T, CF, u - 0.16, 2.42, u + 0.16, 2.48, 0.12, 0.44, P.ink);
  }
  // wings
  const wing = (a, b, garage) => {
    const wl = b - a;
    if (wl < 1.6) return;
    const n = Math.max(1, Math.round(wl / 2.9)), pitch = wl / n;
    for (let f = 0; f < floors; f++) for (let c = 0; c < n; c++) {
      const uc = a + pitch * (c + 0.5), y = f === 0 ? 1.45 : gh + (f - 1) * fh + 0.95;
      if (f === 0 && garage && c === (a < len / 2 ? 0 : n - 1)) { rollerDoor(B, F, uc - Math.min(1.6, pitch / 2 - 0.25), uc + Math.min(1.6, pitch / 2 - 0.25), 2.85, blue, { frame: trim, head: P.ink, out: 0.05 }); continue; }
      win(B, F, uc - 0.6, y, uc + 0.6, y + (f === 0 ? 1.55 : 1.6), { kind: 'framed', frame: f === 0 ? trim : blue, sill: trim, lit: 0.6 });
    }
  };
  const gar = len >= 19 ? R.pick([-1, 1]) : 0;
  wing(0.3, cu0 - 0.3, gar < 0); wing(cu1 + 0.3, len - 0.3, gar > 0);
  for (let f = 1; f < floors; f++) win(B, CF, cw / 2 - 0.7, Math.max(gh + (f - 1) * fh + 0.95, sg.y1 + 0.35), cw / 2 + 0.7, gh + (f - 1) * fh + 2.5, { kind: 'framed', frame: blue, sill: trim, lit: 0.7 });
  // sides + back
  for (const S of FS.sides) {
    const wk = S === FS.back ? 'plain' : 'framed';
    winGrid(B, S, { u0: 0.8, u1: S.len - 0.8, y: 1.5, rows: 1, bay: 3.4, w: 1.1, h: 1.4, kind: wk, frame: trim, lit: 0.5, out: 0 });
    if (floors > 1) winGrid(B, S, { u0: 0.8, u1: S.len - 0.8, y: gh + 0.95, rows: floors - 1, fh, bay: 3.4, w: 1.1, h: 1.5, kind: wk, frame: blue, sill: trim, lit: 0.5 });
  }
  door(B, FS.back, FS.back.len * 0.75, 1.1, 2.2, blue, trim, { out: 0.05 });
  // roof
  roofDeck(B, x0, z0, x1, z1, wallH, ph, 0.24, mul(P.concrete, 0.95), wall);
  flagpole(B, 0, H + 0.75, z1 + cp / 2 - 0.3, 4.2, blue, P.sunflower);
  const mx = (R.chance(0.5) ? -1 : 1) * (len / 2 - 2.2), mz = z0 + 2.0;
  antenna(B, mx, wallH, mz, 6.5); beacon(B, mx, wallH + 6.5, mz);
  satDish(B, mx + (mx > 0 ? -1.6 : 1.6), wallH, mz + 0.4);
  roofClutter(B, x0 + 0.8, z0 + 3.2, x1 - 0.8, z1 - 1.2, wallH, { tanks: 0, garden: false, antenna: false, dish: false });
  setBox(B, x0, z0, x1, z1, H, null, 0);
  B.colliders.push({ x: 0, z: z1 + cp / 2, w: cw, d: cp, h: H + 0.75 });
  B.door = [fpx(CF, cw / 2, 1.35), fpz(CF, cw / 2, 1.35)];
}

// ───────────────────────────────────────── warehouse ─────────────────────────────────────────
function buildWarehouse(B) {
  const { W, D, R } = B;
  const floors = clamp(B.floors, 1, 4);
  const fi = 1.35, si = 0.3, bi = 0.3;
  const x0 = -W / 2 + si, x1 = W / 2 - si, z0 = -D / 2 + bi, z1 = D / 2 - fi;
  const wallH = 5.4 + (floors - 1) * 2.3 + R.r(0, 0.8);
  const wall = R.pick([P.deepsea, P.rust, P.whitewash, P.ochre, P.bottle, P.slate, P.sand, P.terracotta, lin('#3E7C8A'), P.brick]);
  const light = contrast(wall, P.whitewash) < 0.5;
  const trim = light ? R.pick([P.deepsea, P.ink, P.terracotta]) : P.whitewash;
  const accent = pickAccent(R, wall, [P.sunflower, P.coral, P.whitewash, P.turquoise, P.ochre]);
  const roofCol = R.pick([P.steel, lin('#7E8F99'), lin('#8C9AA0'), P.rust, lin('#B9B2A2')]);
  const kind = R.pick(['gable', 'gable', 'saw', 'monitor']);
  const len = x1 - x0, d = z1 - z0;
  block(B, x0, z0, x1, z1, 0, 1.25, P.concrete);
  const FS = block(B, x0, z0, x1, z1, 1.25, wallH, wall, { g: 0.94 });
  const F = FS.front;
  // structural ribs
  for (const S of FS.all) { const n = S === F ? 1 : Math.max(2, Math.round(S.len / 5.2)); for (let i = 0; i <= n; i++) { const u = clamp((S.len * i) / n, 0.12, S.len - 0.12); fb(B.T, S, u - 0.12, 0, u + 0.12, wallH, 0, 0.1, mul(wall, 0.84), SK_TB); } }
  fq(B.T, F, 0, wallH - 0.55, len, wallH - 0.25, 0.02, accent);
  // roof
  let topY = wallH;
  if (kind === 'gable') {
    const rh = clamp(len * 0.14, 1.4, 4.2);
    topY = gableRoof(B, x0 - 0.2, z0 - 0.15, x1 + 0.2, z1 + 0.15, wallH, rh, 'z', [roofCol, mul(roofCol, 0.93)], { wall, bands: 4, fasciaCol: trim });
    for (let i = 0, n = Math.max(1, Math.floor(d / 5)); i < n; i++) { const z = z0 + (d * (i + 0.5)) / n; B.T.box(-0.45, topY - 0.05, z - 0.6, 0.45, topY + 0.5, z + 0.6, mul(roofCol, 0.8), { top: mul(roofCol, 0.7) }); }
    disc(B.T, F, len / 2, wallH + 0.16 + rh * 0.42, clamp(rh * 0.22, 0.4, 0.8), 8, 0.14, 0.17, mul(P.ink, 0.9), { skip: 'e' });
  } else if (kind === 'saw') {
    const n = Math.max(2, Math.round(len / 6)), tw = len / n, th = clamp(tw * 0.42, 1.6, 2.8);
    for (let i = 0; i < n; i++) {
      const xa = x0 + i * tw, xb = xa + tw, yt = wallH + th;
      const g = R.chance(0.6) ? glowOf(P.amber, 0.6, R.r(0.25, 0.6)) : null;
      B.M.quad(xa, wallH, z0, xa, wallH, z1, xa, yt, z1, xa, yt, z0, mul(wall, 0.9), mul(wall, 0.9));
      B.T.quad(xa - 0.012, wallH + 0.3, z0 + 0.5, xa - 0.012, wallH + 0.3, z1 - 0.5, xa - 0.012, yt - 0.25, z1 - 0.5, xa - 0.012, yt - 0.25, z0 + 0.5, B.glass[0], B.glass[1], g, g);
      B.M.quad(xb, wallH, z1, xb, wallH, z0, xa, yt, z0, xa, yt, z1, roofCol, mul(roofCol, 0.92));
      B.M.tri(xa, wallH, z1, xb, wallH, z1, xa, yt, z1, wall);
      B.M.tri(xb, wallH, z0, xa, wallH, z0, xa, yt, z0, wall);
    }
    topY = wallH + th;
  } else {
    roofDeck(B, x0, z0, x1, z1, wallH - 0.5, 0.5, 0.2, mul(roofCol, 0.9), wall);
    const mw = clamp(len * 0.32, 3, 8), ml = d * 0.7, mh = 1.5;
    const MS = block(B, -mw / 2, -ml / 2 + (z0 + z1) / 2, mw / 2, ml / 2 + (z0 + z1) / 2, wallH - 0.5, wallH + mh, mul(wall, 0.95), { g: 1 });
    for (const S of [MS.px, MS.nx]) winGrid(B, S, { u0: 0.3, u1: S.len - 0.3, y: wallH + 0.25, rows: 1, bay: 2.2, w: 1.7, h: 0.9, kind: 'glass', lit: 0.6 });
    topY = gableRoof(B, -mw / 2 - 0.25, MS.z0 - 0.2, mw / 2 + 0.25, MS.z1 + 0.2, wallH + mh, 0.7, 'z', [roofCol, mul(roofCol, 0.93)], { wall: mul(wall, 0.95), bands: 2, fasciaCol: trim });
    cornice(B, FS, wallH - 0.04, wallH + 0.07, 0.05, trim);
  }
  // front: roller doors, office door, lamps, lettering
  const nd = clamp(Math.floor((len - 3.2) / 6.2), 1, 3), dw = Math.min(4.4, (len - 3.2) / nd - 1.2), dh = Math.min(4.5, wallH - 1.6);
  const officeLeft = R.chance(0.5), span = len - 3.0, off = officeLeft ? 2.8 : 0.2;
  const dcol = R.pick([trim, P.slate, accent, mul(wall, 0.7)]);
  const halfOpen = R.i(0, nd);
  for (let i = 0; i < nd; i++) {
    const uc = off + (span * (i + 0.5)) / nd, ua = uc - dw / 2, ub = uc + dw / 2;
    if (i === halfOpen) {
      const g = glowOf(P.amber, 0.7, 0.25);
      fq(B.T, F, ua, 0, ub, 1.9, 0.02, lin('#2A2B33'), lin('#17181E'), dimGlow(g, 0.5), g);
      const n = 6; for (let k = 0; k < n; k++) fq(B.T, F, ua, 1.9 + ((dh - 1.9) * k) / n, ub, 1.9 + ((dh - 1.9) * (k + 1)) / n, 0.04, mul(dcol, 0.8), mul(dcol, 1.04));
      fb(B.T, F, ua - 0.14, 0, ua, dh, 0, 0.1, trim, SK_TB); fb(B.T, F, ub, 0, ub + 0.14, dh, 0, 0.1, trim, SK_TB);
      fb(B.T, F, ua - 0.14, dh, ub + 0.14, dh + 0.3, 0, 0.16, trim);
    } else rollerDoor(B, F, ua, ub, dh, dcol, { frame: trim, head: trim });
    for (const u of [ua - 0.5, ub + 0.5]) for (let k = 0; k < 4; k++) B.T.cyl(fpx(F, u, 0.55), k * 0.25, fpz(F, u, 0.55), 0.11, 0.11, 0.25, 6, k % 2 ? P.ink : P.sunflower, { noTop: k < 3 });
    fb(B.T, F, uc - 0.25, dh + 0.55, uc + 0.25, dh + 0.7, 0, 0.3, P.ink);
    fb(B.T, F, uc - 0.2, dh + 0.45, uc + 0.2, dh + 0.55, 0.06, 0.28, P.cream, { glow: glowOf(P.amber, 1, 0.16), underGlow: glowOf(P.amber, 1, 0.16) });
  }
  const du = officeLeft ? 1.3 : len - 1.3;
  door(B, F, du, 1.0, 2.15, accent, trim, { lamp: true, step: 0.25 });
  awning(B, F, du - 0.95, du + 0.95, 2.95, 0.9, 0.35, accent, P.whitewash, { valance: 0.12, stripe: 0.38 });
  win(B, F, du - 0.5, 3.3, du + 0.5, 4.2, { kind: 'framed', frame: trim, lit: 0.6 });
  const name = pickName(B, 'warehouse');
  const ly = Math.min(wallH - 1.35, dh + 1.75);
  if (wallH - dh > 2.4) faceSign(B, F, off + span / 2, ly, span - 1, Math.min(1.7, wallH - dh - 1.35), 0.03, name, 'wall');
  else faceSign(B, F, len / 2, wallH - 0.95, len * 0.5, 0.6, 0.03, name, 'wall');
  // apron dressing: crates + drums (with colliders)
  const cu = officeLeft ? len - 1.1 : 1.1, cxw = fpx(F, cu, 0.6), czw = fpz(F, cu, 0.6);
  crate(B, cxw, czw, 1.05, mul(P.wood, 1.25)); crate(B, cxw + (officeLeft ? -1.0 : 1.0), czw + 0.05, 0.85, mul(P.wood, 1.1));
  B.T.box(cxw - 0.4, 0.74, czw - 0.4, cxw + 0.4, 1.4, czw + 0.4, mul(P.wood, 1.18), { g: 0.9 });
  B.colliders.push({ x: cxw + (officeLeft ? -0.5 : 0.5), z: czw, w: 2.0, d: 1.1, h: 1.4 });
  // sides: clerestory windows, side door
  for (const S of [FS.px, FS.nx]) {
    winGrid(B, S, { u0: 1.0, u1: S.len - 1.0, y: wallH - 1.75, rows: 1, bay: 2.6, w: 1.9, h: 0.95, kind: 'plain', frame: trim, lit: 0.5, curtain: 0 });
  }
  door(B, FS.back, FS.back.len * R.r(0.25, 0.75), 1.0, 2.1, mul(accent, 0.85), trim, {});
  setBox(B, x0, z0, x1, z1, wallH, F, du);
  B.topHint = topY;
}

// ───────────────────────────────────────── market hall ─────────────────────────────────────────
function buildMarket(B) {
  const { W, D, R } = B;
  const fi = 0.45, si = 0.3, bi = 0.3, ad = clamp(D * 0.16, 2.2, 3.0);
  const x0 = -W / 2 + si, x1 = W / 2 - si, z0 = -D / 2 + bi, z1 = D / 2 - fi, zh = z1 - ad;
  const len = x1 - x0;
  const wall = R.pick([P.ochre, P.apricot, P.whitewash, P.cream, P.sand, P.peach]);
  const trim = contrast(wall, P.whitewash) > 0.2 ? P.whitewash : P.stone;
  const green = R.pick([P.bottle, P.deepsea, P.cobalt, P.terracotta]);
  const tiles = tileCols(R);
  const eh = 6.7 + (clamp(B.floors, 1, 3) - 1) * 1.6, ah = 4.5, pw = 0.62;
  // hall
  const HS = block(B, x0, z0, x1, zh, 0, eh, wall);
  plinth(B, HS, 0.7, 0.05, mul(P.stone, 0.92), HS.sides);
  const rh = clamp((zh - z0) * 0.26, 2.0, 4.2);
  const ridgeY = gableRoof(B, x0 - 0.22, z0 - 0.22, x1 + 0.22, zh + 0.22, eh, rh, 'x', tiles, { wall, bands: 4 });
  for (const S of [HS.px, HS.nx]) { disc(B.T, S, S.len / 2, eh + 0.16 + rh * 0.4, 0.7, 10, 0.2, 0.24, trim, { skip: 'e' }); disc(B.T, S, S.len / 2, eh + 0.16 + rh * 0.4, 0.52, 10, 0.24, 0.26, mul(green, 0.8), { skip: 'e' }); }
  // lantern along the ridge
  const ll = len * 0.5, lw = 2.6, lh = 1.3, zm = (z0 + zh) / 2, ly0 = ridgeY - 0.75;
  const LS = block(B, -ll / 2, zm - lw / 2, ll / 2, zm + lw / 2, ly0, ly0 + lh + 0.6, wall, { g: 1 });
  for (const S of [LS.front, LS.back]) winGrid(B, S, { u0: 0.3, u1: S.len - 0.3, y: ly0 + 0.85, rows: 1, bay: 1.7, w: 1.2, h: 0.75, kind: 'glass', lit: 0.8, curtain: 0 });
  gableRoof(B, -ll / 2 - 0.3, zm - lw / 2 - 0.3, ll / 2 + 0.3, zm + lw / 2 + 0.3, ly0 + lh + 0.6, 0.8, 'x', tiles, { wall, bands: 2 });
  // arcade lean-to roof
  B.M.quad(x0 - 0.15, ah + 0.1, z1 + 0.2, x1 + 0.15, ah + 0.1, z1 + 0.2, x1 + 0.15, ah + 0.95, zh, x0 - 0.15, ah + 0.95, zh, tiles[0], tiles[1]);
  B.M.quad(x1, ah, z1, x0, ah, z1, x0, ah, zh, x1, ah, zh, mul(trim, 0.72), mul(trim, 0.62));
  B.M.tri(x1, ah, z1, x1, ah, zh, x1, ah + 0.95, zh, wall); B.M.tri(x0, ah, zh, x0, ah, z1, x0, ah + 0.95, zh, wall);
  // arcade piers + arches
  const nb = Math.max(3, Math.round(len / 3.7) | 1), pitch = (len - pw) / nb;
  const AF = mkFace(x0, z1, 1, 0, len);
  const ys = 2.75, rise = 0.95, segs = 6;
  for (let i = 0; i <= nb; i++) {
    const u = pw / 2 + pitch * i;
    B.M.box(x0 + u - pw / 2, 0, z1 - pw, x0 + u + pw / 2, ys, z1, trim, { g: 0.88, skip: '+y' });
    fb(B.T, AF, u - pw / 2 - 0.05, 0, u + pw / 2 + 0.05, 0.5, -pw - 0.05, 0.05, mul(P.stone, 0.9), { back: true, skip: 'b' });
    fb(B.T, AF, u - pw / 2 - 0.05, ys - 0.14, u + pw / 2 + 0.05, ys, -pw - 0.05, 0.05, trim, { back: true });
    B.colliders.push({ x: x0 + u, z: z1 - pw / 2, w: pw, d: pw, h: ah });
    if (i === nb) break;
    const ua = u + pw / 2, ub = u + pitch - pw / 2, uc = (ua + ub) / 2, r = (ub - ua) / 2;
    let pu = ua, py = ys;
    for (let k = 1; k <= segs; k++) {
      const a = Math.PI - (k / segs) * Math.PI, qu = uc + Math.cos(a) * r, qy = ys + Math.sin(a) * rise;
      B.M.quad(x0 + pu, py, z1, x0 + qu, qy, z1, x0 + qu, ah, z1, x0 + pu, ah, z1, wall, wall);
      B.M.quad(x0 + qu, qy, z1 - pw, x0 + pu, py, z1 - pw, x0 + pu, ah, z1 - pw, x0 + qu, ah, z1 - pw, mul(wall, 0.8), mul(wall, 0.8));
      B.M.quad(x0 + pu, py, z1 - pw, x0 + qu, qy, z1 - pw, x0 + qu, qy, z1, x0 + pu, py, z1, mul(wall, 0.7), mul(wall, 0.7));
      pu = qu; py = qy;
    }
    B.M.quad(x0 + u - pw / 2, ys, z1, x0 + ua, ys, z1, x0 + ua, ah, z1, x0 + u - pw / 2, ah, z1, wall, wall);
    B.M.quad(x0 + ua, ys, z1 - pw, x0 + u - pw / 2, ys, z1 - pw, x0 + u - pw / 2, ah, z1 - pw, x0 + ua, ah, z1 - pw, mul(wall, 0.8), mul(wall, 0.8));
    // keystone + bunting
    fb(B.T, AF, uc - 0.16, ys + rise - 0.08, uc + 0.16, ys + rise + 0.38, 0, 0.06, trim);
    const cols = [P.coral, P.sunflower, P.turquoise, P.whitewash, P.cobalt, P.palm];
    for (let k = 0; k < 5; k++) { const bu = ua + ((ub - ua) * (k + 0.5)) / 5, by = ys + 0.2 - Math.sin(((k + 0.5) / 5) * Math.PI) * 0.28, c = cols[(k + i) % cols.length]; B.T.tri(x0 + bu - 0.16, by, z1 - 0.3, x0 + bu + 0.16, by, z1 - 0.3, x0 + bu, by - 0.36, z1 - 0.3, c); B.T.tri(x0 + bu + 0.16, by, z1 - 0.3, x0 + bu - 0.16, by, z1 - 0.3, x0 + bu, by - 0.36, z1 - 0.3, mul(c, 0.8)); }
  }
  { const u = pw / 2 + pitch * nb; B.M.quad(x0 + u - pw / 2, ys, z1, x0 + u + pw / 2, ys, z1, x0 + u + pw / 2, ah, z1, x0 + u - pw / 2, ah, z1, wall, wall); B.M.quad(x0 + u + pw / 2, ys, z1 - pw, x0 + u - pw / 2, ys, z1 - pw, x0 + u - pw / 2, ah, z1 - pw, x0 + u + pw / 2, ah, z1 - pw, mul(wall, 0.8), mul(wall, 0.8)); }
  fb(B.T, AF, -0.05, ah - 0.02, len + 0.05, ah + 0.14, 0, 0.1, trim);
  // central pediment with clock + name
  const mid = nb >> 1, pc = pw / 2 + pitch * (mid + 0.5), pwid = pitch * 1.25 + pw, pedH = 1.7;
  B.M.box(x0 + pc - pwid / 2, ah, z1 - 0.5, x0 + pc + pwid / 2, ah + 1.15, z1 + 0.06, wall, { g: 1, skip: '+y' });
  const PF = mkFace(x0 + pc - pwid / 2, z1 + 0.06, 1, 0, pwid);
  poly(B.M, PF, [[-0.2, ah + 1.15], [pwid + 0.2, ah + 1.15], [pwid / 2, ah + 1.15 + pedH]], -0.56, 0, wall, { back: true, edge: tiles[0] });
  fb(B.T, PF, -0.26, ah + 1.1, pwid + 0.26, ah + 1.22, -0.6, 0.08, trim);
  const name = pickName(B, 'market');
  faceSign(B, PF, pwid / 2, ah + 0.6, pwid - 0.3, 0.8, 0.02, name, 'market');
  const cy = ah + 1.15 + pedH * 0.36;
  disc(B.T, PF, pwid / 2, cy, 0.5, 12, 0, 0.04, green, { skip: 'e' });
  disc(B.T, PF, pwid / 2, cy, 0.4, 12, 0.04, 0.06, P.cream, { skip: 'e', glow: glowOf(P.amber, 0.5, 0.2) });
  bar(B.T, PF, pwid / 2, cy, pwid / 2 + 0.02, cy + 0.3, 0.05, 0, 0.07, P.ink, { skip: 'e' });
  bar(B.T, PF, pwid / 2, cy, pwid / 2 + 0.2, cy - 0.1, 0.05, 0, 0.07, P.ink, { skip: 'e' });
  // hall front wall under the arcade: doorways + shuttered stalls + produce crates
  const HF = HS.front;
  for (let i = 0; i < nb; i++) {
    const uc = pw / 2 + pitch * (i + 0.5), hw = Math.min(1.25, pitch / 2 - 0.45);
    if (i === mid || (i % 2 === mid % 2)) {
      const g = glowOf(P.amber, 0.85, 0.22);
      fq(B.T, HF, uc - hw, 0, uc + hw, 3.0, 0.02, lin('#3B2F2A'), lin('#1E1A1C'), dimGlow(g, 0.9), dimGlow(g, 0.4));
      fb(B.T, HF, uc - hw - 0.14, 0, uc - hw, 3.0, 0, 0.1, green, SK_TB); fb(B.T, HF, uc + hw, 0, uc + hw + 0.14, 3.0, 0, 0.1, green, SK_TB);
      fb(B.T, HF, uc - hw - 0.14, 3.0, uc + hw + 0.14, 3.2, 0, 0.12, green);
    } else {
      rollerDoor(B, HF, uc - hw, uc + hw, 2.7, R.pick([green, P.terracotta, P.deepsea, P.ochre]), { frame: trim, head: trim });
      const cz = zh + 0.55, cx = x0 + uc;
      for (let k = -1; k <= 1; k++) crate(B, cx + k * 0.8, cz, 0.7, mul(P.wood, 1.2), R.pick([lin('#F28C28'), P.palm, P.red, P.sunflower, P.leaf, P.plum]));
      B.colliders.push({ x: cx, z: cz, w: 2.3, d: 0.75, h: 0.55 });
    }
  }
  // hall sides: tall shuttered windows; high windows above the arcade roof
  for (const S of [HS.px, HS.nx]) winGrid(B, S, { u0: 1.0, u1: S.len - 1.0, y: 1.6, rows: 1, bay: 3.4, w: 1.3, h: 2.6, kind: 'shutter', frame: trim, shutter: green, lit: 0.6 });
  winGrid(B, HS.back, { u0: 1.0, u1: len - 1.0, y: 1.6, rows: 1, bay: 3.6, w: 1.3, h: 2.6, kind: 'shutter', frame: trim, shutter: green, lit: 0.6 });
  winGrid(B, HF, { u0: 0.8, u1: len - 0.8, y: ah + 1.12, rows: 1, n: nb, w: 1.5, h: Math.max(0.4, eh - ah - 1.45), kind: 'framed', frame: trim, lit: 0.7, curtain: 0, skip: (c) => c === mid });
  B.colliders.unshift({ x: (x0 + x1) / 2, z: (z0 + zh) / 2, w: len, d: zh - z0, h: eh + rh * 0.5 });
  B.door = [x0 + pc, z1 + 1.0];
}

// ───────────────────────────────────────── beach bar ─────────────────────────────────────────
function frustumRect(G, a, ya, b, yb, cols, under) {
  // a, b = [x0, z0, x1, z1] bottom and top rectangles
  const q = (p0, p1, p2, p3, c) => G.quad(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2], c[0], c[1] || c[0]);
  q([a[0], ya, a[3]], [a[2], ya, a[3]], [b[2], yb, b[3]], [b[0], yb, b[3]], cols);
  q([a[2], ya, a[1]], [a[0], ya, a[1]], [b[0], yb, b[1]], [b[2], yb, b[1]], cols);
  q([a[2], ya, a[3]], [a[2], ya, a[1]], [b[2], yb, b[1]], [b[2], yb, b[3]], [cols[1] || cols[0], cols[0]]);
  q([a[0], ya, a[1]], [a[0], ya, a[3]], [b[0], yb, b[3]], [b[0], yb, b[1]], [cols[1] || cols[0], cols[0]]);
  if (under) G.quad(a[0], ya, a[1], a[2], ya, a[1], a[2], ya, a[3], a[0], ya, a[3], under, under);
}

function buildBeachBar(B) {
  const { W, D, R } = B;
  const m = 0.95;
  const x0 = -W / 2 + m, x1 = W / 2 - m, z0 = -D / 2 + m, z1 = D / 2 - m;
  const w = x1 - x0, d = z1 - z0, dk = 0.22, G = B.M;
  const woodL = mul(P.wood, 1.35), woodD = P.wood, accent = R.pick([P.turquoise, P.coral, P.sunflower, P.cobalt, P.palm]);
  // deck with plank stripes
  G.box(x0 - 0.3, 0, z0 - 0.3, x1 + 0.3, dk, z1 + 0.3, woodD, { g: 0.8, skip: '+y' });
  { const n = Math.max(4, Math.round((d + 0.6) / 0.6)); for (let i = 0; i < n; i++) { const za = z0 - 0.3 + ((d + 0.6) * i) / n, zb = z0 - 0.3 + ((d + 0.6) * (i + 1)) / n, c = mul(woodL, i % 2 ? 0.92 : 1.02); G.quad(x0 - 0.3, dk, zb, x1 + 0.3, dk, zb, x1 + 0.3, dk, za, x0 - 0.3, dk, za, c, c); } }
  // posts
  const postH = 2.75, posts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  { const nxp = Math.max(1, Math.round(w / 5.2)), nzp = Math.max(1, Math.round(d / 5.2));
    for (let i = 1; i < nxp; i++) posts.push([x0 + (w * i) / nxp, z0], [x0 + (w * i) / nxp, z1]);
    for (let i = 1; i < nzp; i++) posts.push([x0, z0 + (d * i) / nzp], [x1, z0 + (d * i) / nzp]); }
  for (const [px, pz] of posts) { G.box(px - 0.1, dk, pz - 0.1, px + 0.1, postH, pz + 0.1, woodD, { g: 0.85, skip: '+y' }); B.colliders.push({ x: px, z: pz, w: 0.24, d: 0.24, h: postH }); }
  // beams
  for (const z of [z0, z1]) B.T.box(x0 - 0.2, postH - 0.2, z - 0.07, x1 + 0.2, postH, z + 0.07, woodD);
  for (const x of [x0, x1]) B.T.box(x - 0.07, postH - 0.2, z0 - 0.2, x + 0.07, postH, z1 + 0.2, woodD);
  const thatch = R.chance(0.65);
  const ov = 0.85, ey = postH - 0.12;
  let topY;
  if (thatch) {
    const s1 = [P.straw, P.strawdark], s2 = [mul(P.straw, 1.06), mul(P.strawdark, 1.05)], s3 = [mul(P.straw, 0.95), mul(P.strawdark, 0.92)];
    const rect = (k, e = 0) => [-w / 2 * k - e, (z0 + z1) / 2 - (d / 2) * k - e, (w / 2) * k + e, (z0 + z1) / 2 + (d / 2) * k + e];
    frustumRect(G, rect(1, ov), ey, rect(0.6), ey + 1.1, s1, mul(P.strawdark, 0.55));
    frustumRect(G, rect(0.74), ey + 0.85, rect(0.32), ey + 1.95, s2);
    const top = rect(0.42);
    frustumRect(G, top, ey + 1.7, [-(w - d > 0 ? (w - d) * 0.14 : 0) - 0.05, (z0 + z1) / 2 - 0.05 - (d - w > 0 ? (d - w) * 0.14 : 0), (w - d > 0 ? (w - d) * 0.14 : 0) + 0.05, (z0 + z1) / 2 + 0.05 + (d - w > 0 ? (d - w) * 0.14 : 0)], ey + 2.75, s3);
    topY = ey + 2.75;
    // shaggy fringe
    const a = rect(1, ov), fr = (xa, za, xb, zb) => { const L = Math.hypot(xb - xa, zb - za), n = Math.round(L / 0.42); for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, tm = (t0 + t1) / 2, c = i % 2 ? P.strawdark : mul(P.straw, 0.9), y = ey - R.r(0.2, 0.36); B.T.tri(xa + (xb - xa) * t0, ey, za + (zb - za) * t0, xa + (xb - xa) * t1, ey, za + (zb - za) * t1, xa + (xb - xa) * tm, y, za + (zb - za) * tm, c); B.T.tri(xa + (xb - xa) * t1, ey, za + (zb - za) * t1, xa + (xb - xa) * t0, ey, za + (zb - za) * t0, xa + (xb - xa) * tm, y, za + (zb - za) * tm, mul(c, 0.7)); } };
    fr(a[0], a[3], a[2], a[3]); fr(a[2], a[3], a[2], a[1]); fr(a[2], a[1], a[0], a[1]); fr(a[0], a[1], a[0], a[3]);
  } else {
    // striped canvas hip
    const rx0 = x0 - ov, rx1 = x1 + ov, rz0 = z0 - ov, rz1 = z1 + ov, rh = 1.7, yt = ey + rh, zm = (z0 + z1) / 2;
    const k = Math.min(w + 2 * ov, d + 2 * ov) / 2, lw = w >= d;
    const ra = lw ? [rx0 + k, zm] : [0, rz0 + k], rb = lw ? [rx1 - k, zm] : [0, rz1 - k];
    const strip = (ax, az, bx, bz, ta, tb) => {
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(L / 0.7));
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, c = i % 2 ? P.whitewash : accent;
        const p0 = [ax + (bx - ax) * t0, az + (bz - az) * t0], p1 = [ax + (bx - ax) * t1, az + (bz - az) * t1];
        const q0 = [ta[0] + (tb[0] - ta[0]) * t0, ta[1] + (tb[1] - ta[1]) * t0], q1 = [ta[0] + (tb[0] - ta[0]) * t1, ta[1] + (tb[1] - ta[1]) * t1];
        G.quad(p0[0], ey, p0[1], p1[0], ey, p1[1], q1[0], yt, q1[1], q0[0], yt, q0[1], c, mul(c, 0.94));
        G.quad(p1[0], ey - 0.01, p1[1], p0[0], ey - 0.01, p0[1], q0[0], yt - 0.01, q0[1], q1[0], yt - 0.01, q1[1], mul(c, 0.62), mul(c, 0.62));
        G.quad(p0[0], ey - 0.22, p0[1], p1[0], ey - 0.22, p1[1], p1[0], ey, p1[1], p0[0], ey, p0[1], mul(c, 0.95), c);
        G.quad(p1[0], ey - 0.22, p1[1], p0[0], ey - 0.22, p0[1], p0[0], ey, p0[1], p1[0], ey, p1[1], mul(c, 0.62), mul(c, 0.62));
      }
    };
    strip(rx0, rz1, rx1, rz1, lw ? ra : rb, rb);
    strip(rx1, rz1, rx1, rz0, rb, lw ? rb : ra);
    strip(rx1, rz0, rx0, rz0, lw ? rb : ra, ra);
    strip(rx0, rz0, rx0, rz1, ra, lw ? ra : rb);
    B.T.cyl(0, yt - 0.05, zm, 0.12, 0.02, 0.5, 6, accent);
    topY = yt + 0.45;
  }
  // bar counter (U open to the back) + back shelf
  const cw = clamp(w * 0.5, 2.6, 7.5), cd = clamp(d * 0.36, 1.6, 3.4), bz0 = z0 + 0.35, bz1 = bz0 + cd, ch = 1.12;
  const front = R.pick([accent, woodL, P.straw]);
  const CS = faces(-cw / 2, bz0, cw / 2, bz1);
  const cb = (xa, za, xb, zb) => { B.M.box(xa, dk, za, xb, dk + ch - 0.08, zb, front, { g: 0.75, skip: '+y' }); B.M.box(xa - 0.1, dk + ch - 0.08, za - 0.1, xb + 0.1, dk + ch, zb + 0.1, woodL, { under: true }); };
  cb(-cw / 2, bz1 - 0.55, cw / 2, bz1); cb(-cw / 2, bz0, -cw / 2 + 0.55, bz1 - 0.55); cb(cw / 2 - 0.55, bz0, cw / 2, bz1 - 0.55);
  for (const S of [CS.front, CS.px, CS.nx]) { const n = Math.round(S.len / 0.3); for (let i = 0; i < n; i += 2) fq(B.T, S, (S.len * i) / n, dk + 0.06, (S.len * (i + 1)) / n, dk + ch - 0.12, 0.015, mul(front, 0.82)); }
  // shelf with bottles
  const sw = cw * 0.62;
  B.M.box(-sw / 2, dk, bz0 - 0.05, sw / 2, dk + 2.05, bz0 + 0.32, woodD, { g: 0.85 });
  const SF = mkFace(-sw / 2, bz0 + 0.32, 1, 0, sw);
  for (let r = 0; r < 2; r++) { fb(B.T, SF, 0.05, dk + 1.2 + r * 0.42, sw - 0.05, dk + 1.24 + r * 0.42, 0, 0.1, woodL); for (let i = 0, n = Math.floor((sw - 0.2) / 0.17); i < n; i++) { if (R.chance(0.2)) continue; const c = R.pick([P.bottle, P.amber, P.coral, P.aqua, P.sunflower, P.whitewash, P.plum]); fq(B.T, SF, 0.12 + i * 0.17, dk + 1.24 + r * 0.42, 0.22 + i * 0.17, dk + 1.24 + r * 0.42 + R.r(0.2, 0.32), 0.06, c, c, glowOf(c, 0.35, 0.2)); } }
  B.colliders.push({ x: 0, z: (bz0 + bz1) / 2, w: cw + 0.2, d: cd + 0.2, h: 2.2 });
  // stools
  const stool = (x, z) => { B.T.cyl(x, dk, z, 0.05, 0.05, 0.68, 5, P.ink, { noTop: true }); B.T.cyl(x, dk + 0.68, z, 0.2, 0.2, 0.08, 8, R.pick([accent, P.coral, P.sunflower, P.whitewash])); };
  for (let i = 0, n = Math.max(2, Math.round(cw / 0.85)); i < n; i++) stool(-cw / 2 + (cw * (i + 0.5)) / n, bz1 + 0.5);
  if (w - cw > 2.4) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) stool(s * (cw / 2 + 0.5), bz0 + 0.5 + i * 0.85);
  // string lights around the eaves
  const ly = postH - 0.32;
  bulbs(B, x0, ly, z1 + 0.25, x1, ly, z1 + 0.25, Math.round(w / 0.8), 0.16);
  bulbs(B, x1 + 0.25, ly, z1, x1 + 0.25, ly, z0, Math.round(d / 0.95), 0.16);
  bulbs(B, x0 - 0.25, ly, z0, x0 - 0.25, ly, z1, Math.round(d / 0.95), 0.16);
  // surfboards planted at a back corner + life ring
  const sb = R.chance(0.5) ? -1 : 1;
  for (let i = 0; i < 3; i++) {
    const SFc = mkFace(sb * (w / 2 - 0.25 - i * 0.52) - 0.24, z0 + 0.12 + i * 0.04, 1, 0, 0.5), c = R.pick([P.coral, P.sunflower, P.turquoise, P.whitewash, P.cobalt, P.palm]), h = R.r(1.9, 2.3);
    poly(B.T, SFc, [[0.12, dk], [0.36, dk], [0.48, dk + h * 0.35], [0.44, dk + h * 0.8], [0.24, dk + h], [0.04, dk + h * 0.8], [0.0, dk + h * 0.35]], -0.03, 0.03, c, { back: true });
    fq(B.T, SFc, 0.21, dk + 0.1, 0.27, dk + h - 0.12, 0.035, contrast(c, P.whitewash) > 0.3 ? P.whitewash : P.coral);
  }
  B.T.ring(-sb * (w / 2), 1.75, z1 + 0.13, 1, 0, 0.26, 0.13, 0.1, 10, P.whitewash, P.coral);
  // sign riding the front eave
  const name = pickName(B, 'bar');
  boardSign(B, 0, ey + 0.32, z1 + ov - 0.28, Math.min(w * 0.72, 5.5), 0.82, name, 'wood', { board: P.darkwood, thick: 0.1, cast: false });
  // chalkboard A-frame
  { const ax = -sb * (w / 2 - 0.4), az = z1 + 0.05; const AFc = mkFace(ax - 0.3, az, 1, 0, 0.6); poly(B.T, AFc, [[0, dk], [0.6, dk], [0.52, dk + 0.95], [0.08, dk + 0.95]], -0.03, 0.03, P.ink, { back: true }); fq(B.T, AFc, 0.14, dk + 0.62, 0.46, dk + 0.68, 0.035, P.cream); fq(B.T, AFc, 0.14, dk + 0.44, 0.4, dk + 0.5, 0.035, P.coral); fq(B.T, AFc, 0.14, dk + 0.26, 0.44, dk + 0.32, 0.035, P.cream); }
  B.door = [0, z1 + 1.1];
  B.topHint = topY;
}

// ───────────────────────────────────────── parking garage ─────────────────────────────────────────
function buildParking(B) {
  const { W, D, R } = B;
  const levels = clamp(B.floors, 2, 9);
  const inset = 0.3, dh = 3.05;
  const x0 = -W / 2 + inset, x1 = W / 2 - inset, z0 = -D / 2 + inset, z1 = D / 2 - inset - 0.15;
  const len = x1 - x0, d = z1 - z0;
  const conc = R.pick([P.concrete, P.stone, P.sand, mul(P.whitewash, 0.92)]);
  const accent = R.pick([P.cobalt, P.turquoise, P.ochre, P.coral, P.bottle, P.terracotta]);
  const top = levels * dh;
  const ci = 1.7, dark = lin('#4B5160');
  // dark core so the decks read as deep shade
  B.M.box(x0 + ci, 0, z0 + ci, x1 - ci, top, z1 - ci, dark, { g: 0.8, skip: '+y' });
  const CS = faces(x0 + ci, z0 + ci, x1 - ci, z1 - ci);
  const FS = faces(x0, z0, x1, z1), F = FS.front;
  // stair tower at a front corner
  const tw = clamp(len * 0.16, 3.4, 4.6), tLeft = R.chance(0.5);
  const tx0 = tLeft ? x0 : x1 - tw, tx1 = tx0 + tw, tz0 = z1 - tw, tH = top + 3.0;
  const TS = block(B, tx0, tz0, tx1, z1 + 0.15, 0, tH, accent, { top: mul(accent, 0.8) });
  const tu0 = tx0 - x0, tu1 = tx1 - x0;
  // deck bands (slab + parapet) for each level, ground kerb wall
  const band = (ya, yb, col) => {
    const G = B.M, t = 0.22;
    const seg = (S, a, b) => { if (b - a < 0.05) return; fb(G, S, a, ya, b, yb, -t, 0, col, { skip: 'lr', back: true, top: mul(col, 1.03) }); };
    // front skips the tower span
    if (tLeft) seg(F, tu1, len); else seg(F, 0, tu0);
    seg(FS.back, 0, len); seg(FS.px, tLeft ? 0 : tw, d); seg(FS.nx, 0, tLeft ? d - tw : d);
  };
  for (let L = 1; L <= levels; L++) {
    band(L * dh - 0.32, L * dh + 1.05, conc);
    // deck underside fill between band and core
    const y = L * dh - 0.32, c = mul(conc, 0.72);
    B.T.quad(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1, c, c);
    if (L < levels) for (const S of CS.all) { const g = glowOf(P.amber, 0.8, 0.02); fq(B.T, S, 0.4, L * dh + 2.3, S.len - 0.4, L * dh + 2.48, 0.02, P.cream, P.cream, g, g); }
  }
  for (const S of CS.all) { const g = glowOf(P.amber, 0.8, 0.02); fq(B.T, S, 0.4, 2.3, S.len - 0.4, 2.48, 0.02, P.cream, P.cream, g, g); }
  // thin accent stripe on each parapet (front + sides)
  for (let L = 1; L <= levels; L++) for (const S of [F, FS.px, FS.nx]) {
    let a = 0, b = S.len;
    if (S === F) { if (tLeft) a = tu1; else b = tu0; }
    if (S === FS.px && !tLeft) a = tw; if (S === FS.nx && tLeft) b = d - tw;
    fq(B.T, S, a, L * dh + 0.55, b, L * dh + 0.75, 0.012, L % 2 ? accent : mul(accent, 0.85));
  }
  // top deck
  B.M.quad(x0 + 0.2, top, z1 - 0.2, x1 - 0.2, top, z1 - 0.2, x1 - 0.2, top, z0 + 0.2, x0 + 0.2, top, z0 + 0.2, mul(P.asphalt, 1.25), mul(P.asphalt, 1.25));
  // columns
  const colsAlong = (S, a, b) => { const n = Math.max(1, Math.round((b - a) / 5.6)); for (let i = 0; i <= n; i++) { const u = a + ((b - a) * i) / n; fb(B.M, S, u - 0.26, 0, u + 0.26, top, -0.6, -0.02, mul(conc, 0.9), { skip: 'tb', back: false }); } };
  if (tLeft) colsAlong(F, tu1 + 0.3, len - 0.26); else colsAlong(F, 0.26, tu0 - 0.3);
  colsAlong(FS.back, 0.26, len - 0.26); colsAlong(FS.px, tLeft ? 0.26 : tw + 0.3, d - 0.26); colsAlong(FS.nx, 0.26, tLeft ? d - tw - 0.3 : d - 0.26);
  // ground level: kerb wall with a wide entrance in the front
  const ea = tLeft ? tu1 + 1.2 : Math.max(1.2, tu0 - 1.2 - 6.4), eb = Math.min(ea + 6.4, tLeft ? len - 1.2 : tu0 - 1.2);
  const kerb = (S, a, b) => { if (b - a > 0.1) fb(B.M, S, a, 0, b, 0.75, -0.2, 0, conc, { skip: 'lrb', back: true, top: mul(conc, 1.03) }); };
  if (tLeft) { kerb(F, eb, len); } else { kerb(F, 0, ea); kerb(F, eb, tu0); }
  if (tLeft) kerb(F, tu1, ea);
  kerb(FS.back, 0, len); kerb(FS.px, tLeft ? 0 : tw, d); kerb(FS.nx, 0, tLeft ? d - tw : d);
  // entrance: header band with clearance stripes, boom gate, ticket post
  const hy = 2.45;
  fb(B.T, F, ea - 0.2, hy, eb + 0.2, hy + 0.4, -0.1, 0.06, accent);
  { const n = Math.round((eb - ea) / 0.4), w2 = (eb - ea) / n; for (let i = 0; i < n; i += 2) poly(B.T, F, [[ea + i * w2, hy - 0.22], [ea + (i + 1) * w2, hy - 0.22], [ea + (i + 1.4) * w2, hy], [ea + (i + 0.4) * w2, hy]], 0, 0.03, P.sunflower, { skip: 'e' }); fq(B.T, F, ea, hy - 0.22, eb, hy, 0.02, P.ink); }
  const em = (ea + eb) / 2;
  B.T.box(x0 + em - 0.18, 0, z1 - 0.9, x0 + em + 0.18, 1.15, z1 - 0.5, P.sunflower, { g: 0.85, top: P.ink });
  for (let i = 0; i < 6; i++) { const bu0 = em + 0.2 + i * 0.48; fb(B.T, F, bu0, 0.95, bu0 + 0.48, 1.07, -0.74, -0.66, i % 2 ? P.whitewash : P.red, { back: true }); }
  B.T.quad(x0 + ea, 0.012, z1, x0 + eb, 0.012, z1, x0 + eb, 0.012, z1 - ci, x0 + ea, 0.012, z1 - ci, mul(P.asphalt, 1.15), mul(P.asphalt, 0.7));
  // parked cars peeking over the parapets + on the roof
  const car = (cx, y, cz, alongX) => {
    const c = R.pick(CAR_COLS), hx = alongX ? 2.0 : 0.85, hz = alongX ? 0.85 : 2.0;
    B.T.box(cx - hx, y + 0.3, cz - hz, cx + hx, y + 0.95, cz + hz, c, { g: 0.8 });
    B.T.box(cx - hx * (alongX ? 0.5 : 0.86), y + 0.95, cz - hz * (alongX ? 0.86 : 0.5), cx + hx * (alongX ? 0.5 : 0.86), y + 1.42, cz + hz * (alongX ? 0.86 : 0.5), mul(B.glass[1], 0.85), { top: c });
  };
  for (let L = 1; L < levels; L++) {
    const y = L * dh;
    for (let x = x0 + (tLeft ? tw + 2.6 : 2.6); x < x1 - (tLeft ? 2.6 : tw + 2.6); x += 4.7) if (R.chance(0.5)) car(x, y, z1 - 1.2, true);
    for (let z = z0 + 2.8; z < z1 - tw - 2.4; z += 4.7) { if (R.chance(0.45)) car(x1 - 1.2, y, z, false); if (R.chance(0.45)) car(x0 + 1.2, y, z, false); }
  }
  for (let x = x0 + 2.2; x < x1 - 2.2; x += 2.75) {
    for (const zr of [z0 + 2.6, z1 - tw - 1.6]) { if (x > tx0 - 1.5 && x < tx1 + 1.5 && zr > tz0 - 3) continue; B.T.quad(x - 1.42, top + 0.012, zr + 2.2, x - 1.32, top + 0.012, zr + 2.2, x - 1.32, top + 0.012, zr - 2.2, x - 1.42, top + 0.012, zr - 2.2, P.whitewash, P.whitewash); if (R.chance(0.5)) car(x, top, zr, false); }
  }
  // roof lamps
  for (const lx of [x0 + len * 0.3, x0 + len * 0.7]) { const lz = (z0 + z1) / 2; B.T.box(lx - 0.06, top, lz - 0.06, lx + 0.06, top + 4.2, lz + 0.06, P.slate); B.T.box(lx - 0.5, top + 4.2, lz - 0.16, lx + 0.5, top + 4.32, lz + 0.16, P.slate, { under: true, underCol: P.cream, underGlow: glowOf(P.amber, 1, 0.15) }); }
  // tower details: slit windows, door, P signs
  const TF = TS.front, slitU = tw * 0.72;
  for (let L = 0; L <= levels; L++) win(B, TF, slitU - 0.35, L * dh + 0.9, slitU + 0.35, L * dh + 2.5, { kind: 'slit', frame: P.whitewash, lit: 0.8, curtain: 0 });
  door(B, TF, tw * 0.3, 1.0, 2.15, P.whitewash, P.whitewash, { glass: true, lamp: true });
  const pe = signEntry('P', 'park'), ps = Math.min(2.2, tw - 1.2), py = tH - ps - 0.5;
  const pq = (S, uc) => addSignQuad(B, pe, [fpx(S, uc - ps / 2, 0.03), py, fpz(S, uc - ps / 2, 0.03)], [fpx(S, uc + ps / 2, 0.03), py, fpz(S, uc + ps / 2, 0.03)], [fpx(S, uc + ps / 2, 0.03), py + ps, fpz(S, uc + ps / 2, 0.03)], [fpx(S, uc - ps / 2, 0.03), py + ps, fpz(S, uc - ps / 2, 0.03)]);
  pq(TF, tw / 2); pq(tLeft ? TS.nx : TS.px, TS.px.len / 2);
  for (const S of [TF, tLeft ? TS.nx : TS.px]) fq(B.T, S, 0, tH - 0.3, S.len, tH - 0.12, 0.012, P.whitewash);
  const name = pickName(B, 'parking');
  faceSign(B, F, em, hy + 0.2, eb - ea - 0.6, 0.34, 0.075, name, 'plaque');
  antenna(B, (tx0 + tx1) / 2, tH, tz0 + tw / 2, 2.6);
  B.colliders.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: len, d, h: top + 1.05 });
  B.colliders.push({ x: (tx0 + tx1) / 2, z: (tz0 + z1 + 0.15) / 2, w: tw, d: tw + 0.15, h: tH });
  B.door = [fpx(TF, tw * 0.3, 1.0), fpz(TF, tw * 0.3, 1.0)];
  B.extra.vehicleSpot = [x0 + em, z1 + 2.5];
}

// ───────────────────────────────────────── office (tropical modernist mid-rise) ─────────────────────────────────────────
function buildOffice(B) {
  const { W, D, R } = B;
  const floors = clamp(B.floors, 2, 20);
  const fi = 0.6, si = 0.3, bi = 0.3;
  const x0 = -W / 2 + si, x1 = W / 2 - si, z0 = -D / 2 + bi, z1 = D / 2 - fi;
  const gh = 4.2, fh = 3.3, wallH = gh + (floors - 1) * fh, ph = 1.0, H = wallH + ph;
  const wall = R.pick([P.whitewash, P.cream, P.sand, P.stone, P.peach, P.sky, P.butter, P.mint]);
  const accent = pickAccent(R, wall, [lin('#3D6FD6'), P.turquoise, P.ochre, P.coral, lin('#2A8C9E'), lin('#3C9A6C'), P.terracotta, P.apricot]);
  const trim = contrast(wall, P.whitewash) > 0.15 ? P.whitewash : mul(P.whitewash, 0.88);
  const len = x1 - x0;
  const cw = clamp(len * 0.22, 3.2, 5.2), coreLeft = R.chance(0.5);
  const cx0 = coreLeft ? x0 : x1 - cw, cx1 = cx0 + cw, mx0 = coreLeft ? cx1 : x0, mx1 = coreLeft ? x1 : cx0;
  const MS = block(B, mx0, z0, mx1, z1, 0, H, wall);
  const coreH = H + R.r(1.0, 2.4);
  const CS = block(B, cx0, z0, cx1, z1 + 0.24, 0, coreH, accent, { top: mul(accent, 0.78) });
  const F = MS.front, lm = F.len;
  B.glass = R.pick([[lin('#9CC7D6'), lin('#2A4F72')], [lin('#8FC3CC'), lin('#235869')], [lin('#A6CFC8'), lin('#2B5E5A')]]);
  const mode = R.pick(['ribbon', 'ribbon', 'grid', 'fins']);
  // ground floor: glazed lobby between pilotis
  const name = pickName(B, 'office');
  const du = lm / 2;
  door(B, F, du, 1.8, 2.55, P.ink, trim, { glass: true });
  shopWindow(B, F, 0.55, du - 1.35, 0.3, 3.25, P.ink, { riser: mul(wall, 0.8), lit: 0.9, pane: 1.9 });
  shopWindow(B, F, du + 1.35, lm - 0.55, 0.3, 3.25, P.ink, { riser: mul(wall, 0.8), lit: 0.9, pane: 1.9 });
  for (let i = 0, n = Math.max(1, Math.round(lm / 4.6)); i <= n; i++) { const u = clamp((lm * i) / n, 0.22, lm - 0.22); if (Math.abs(u - du) < 1.2) continue; fb(B.M, F, u - 0.22, 0, u + 0.22, gh - 0.2, 0, 0.32, mul(wall, 0.96), SK_TB); }
  canopy(B, F, du - 1.9, du + 1.9, 3.38, 0.56, 0.16, accent, { lights: true });
  faceSign(B, F, du, 3.84, Math.min(lm - 1.2, 5.5), 0.44, 0.06, name, 'plaque', { board: P.ink, margin: 0.05 });
  cornice(B, MS, gh - 0.2, gh + 0.02, 0.08, trim, [MS.front, coreLeft ? MS.px : MS.nx, MS.back]);
  // upper floors
  const nb = Math.max(2, Math.round((lm - 0.5) / (mode === 'grid' ? R.r(2.5, 3.0) : R.r(1.7, 2.2)))), pitch = (lm - 0.5) / nb;
  for (let f = 1; f < floors; f++) {
    const fy = gh + (f - 1) * fh;
    const floorLit = R.chance(0.15) ? 0.85 : 0.28;
    for (let c = 0; c < nb; c++) {
      const ua = 0.25 + pitch * c, ub = ua + pitch;
      if (mode === 'ribbon') win(B, F, ua + 0.04, fy + 1.0, ub - 0.04, fy + 2.32, { kind: 'glass', lit: floorLit });
      else if (mode === 'grid') win(B, F, ua + 0.4, fy + 0.95, ub - 0.4, fy + 2.4, { kind: 'eyebrow', frame: trim, lit: floorLit });
      else win(B, F, ua + 0.2, fy + 0.55, ub - 0.2, fy + 2.85, { kind: 'glass', lit: floorLit });
    }
    if (mode === 'ribbon') {
      fb(B.T, F, 0.2, fy + 0.86, lm - 0.2, fy + 1.0, 0, 0.1, trim, SK_LR);
      fb(B.M, F, 0.2, fy + 2.34, lm - 0.2, fy + 2.46, 0, 0.5, trim);
    } else if (mode === 'fins') fq(B.T, F, 0.25, fy + 2.85, lm - 0.25, fy + 3.3 + 0.55, 0.015, mul(wall, 0.9));
  }
  if (mode === 'ribbon') { fb(B.M, F, 0, gh, 0.2, wallH, 0, 0.5, accent, SK_TB); fb(B.M, F, lm - 0.2, gh, lm, wallH, 0, 0.5, accent, SK_TB); }
  if (mode === 'fins') for (let c = 0; c <= nb; c++) { const u = 0.25 + pitch * c; fb(B.M, F, u - 0.08, gh, u + 0.08, wallH + 0.3, 0, 0.42, trim, SK_B); }
  // exposed side + back
  const side = coreLeft ? MS.px : MS.nx;
  for (const S of [side, MS.back]) {
    winGrid(B, S, { u0: 0.6, u1: S.len - 0.6, y: gh + 1.0, rows: floors - 1, fh, bay: 2.9, w: 2.1, h: 1.3, kind: 'plain', noSill: true, frame: trim, lit: 0.3 });
    for (let f = 1; f < floors; f++) fb(B.T, S, 0.5, gh + (f - 1) * fh + 0.9, S.len - 0.5, gh + (f - 1) * fh + 1.0, 0, 0.09, trim, SK_LR);
    winGrid(B, S, { u0: 0.6, u1: S.len - 0.6, y: 1.2, rows: 1, bay: 2.9, w: 2.1, h: 1.7, kind: 'plain', frame: trim, lit: 0.4 });
  }
  // core: breeze-block screen or slit windows
  const CF = CS.front;
  if (floors <= 6) {
    const cols = Math.floor((cw - 0.9) / 0.5), rows = Math.floor((coreH - gh - 1.0) / 0.5), dk = mul(accent, 0.42);
    const u0 = (cw - cols * 0.5) / 2;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) fq(B.T, CF, u0 + c * 0.5 + 0.1, gh + 0.4 + r * 0.5 + 0.1, u0 + c * 0.5 + 0.4, gh + 0.4 + r * 0.5 + 0.4, 0.015, dk);
  } else {
    for (let f = 1; f < floors; f++) win(B, CF, cw / 2 - 0.4, gh + (f - 1) * fh + 0.8, cw / 2 + 0.4, gh + (f - 1) * fh + 2.6, { kind: 'slit', frame: trim, lit: 0.75, curtain: 0 });
    for (const u of [cw * 0.18, cw * 0.82]) fq(B.T, CF, u - 0.06, gh, u + 0.06, coreH - 0.4, 0.015, mul(accent, 0.7));
  }
  fq(B.T, CF, 0.3, 0.2, cw - 0.3, 2.6, 0.015, mul(accent, 0.8));
  const cside = coreLeft ? CS.nx : CS.px;
  for (const S of [cside, CS.back]) winGrid(B, S, { u0: 0.8, u1: S.len - 0.8, y: gh + 1.2, rows: floors - 1, fh, bay: 4.5, w: 0.8, h: 1.2, kind: 'slit', frame: trim, lit: 0.5 });
  // roof
  cornice(B, MS, H - 0.04, H + 0.1, 0.07, trim, [MS.front, side, MS.back]);
  roofDeck(B, mx0, z0, mx1, z1, wallH, ph, 0.24, mul(P.concrete, 0.95), wall);
  roofClutter(B, mx0 + 0.6, z0 + 0.6, mx1 - 0.6, z1 - 0.6, wallH, { tanks: R.i(0, 1), ac: R.i(2, 5), garden: R.chance(0.15) });
  const ax = (cx0 + cx1) / 2, az = (z0 + z1) / 2;
  if (floors >= 6) { antenna(B, ax, coreH, az, R.r(3, 5.5)); beacon(B, ax, coreH + 0.01, az + 0.4); } else waterTank(B, ax, coreH, az, 0.85, 1.4, R.pick([P.slate, P.deepsea, P.concrete]));
  B.colliders.push({ x: (mx0 + mx1) / 2, z: (z0 + z1) / 2, w: mx1 - mx0, d: z1 - z0, h: H });
  B.colliders.push({ x: (cx0 + cx1) / 2, z: (z0 + z1 + 0.24) / 2, w: cw, d: z1 - z0 + 0.24, h: coreH });
  B.door = [fpx(F, du, 1.0), fpz(F, du, 1.0)];
}

// ───────────────────────────────────────── hotel (streamline deco) ─────────────────────────────────────────
function buildHotel(B) {
  const { W, D, R } = B;
  const floors = clamp(B.floors, 3, 20);
  const fi = 1.15, si = 0.42, bi = 0.3;
  const x0 = -W / 2 + si, x1 = W / 2 - si, z0 = -D / 2 + bi, z1 = D / 2 - fi;
  const gh = 4.6, fh = 3.15, wallH = gh + (floors - 1) * fh, ph = 1.0, H = wallH + ph;
  const wall = R.pick([P.coral, P.rose, P.peach, P.butter, P.apricot, P.aqua, P.mint, P.whitewash, P.sky, P.cream, lin('#F3D06B')]);
  const trim = contrast(wall, P.whitewash) > 0.18 ? P.whitewash : P.sand;
  const accent = pickAccent(R, wall, [P.turquoise, P.coral, P.cobalt, P.deepsea, P.sunflower, P.plum, P.terracotta, P.bottle]);
  const FS = block(B, x0, z0, x1, z1, 0, H, wall);
  const F = FS.front, len = F.len;
  plinth(B, FS, 0.8, 0.05, mul(P.stone, 0.92));
  cornice(B, FS, gh - 0.12, gh + 0.1, 0.09, trim);
  // centre bay with stepped crown
  const cw = clamp(len * 0.28, 4.6, 7.5), cu0 = len / 2 - cw / 2, cu1 = cu0 + cw, cp = 0.36, cH = H + fh * 0.85;
  B.M.box(x0 + cu0, 0, z1 - 1.8, x0 + cu1, cH, z1 + cp, trim, { g: 0.9, top: mul(trim, 0.85) });
  const CF = mkFace(x0 + cu0, z1 + cp, 1, 0, cw);
  for (let k = 0; k < 3; k++) { const ins = (k + 1) * cw * 0.13; B.M.box(x0 + cu0 + ins, cH + k * 0.7, z1 - 1.5 + k * 0.2, x0 + cu1 - ins, cH + (k + 1) * 0.7, z1 + cp - k * 0.1, k % 2 ? trim : accent, { top: mul(trim, 0.85) }); }
  // fins: frozen-fountain verticals
  fb(B.M, CF, cw / 2 - 0.16, gh + 0.5, cw / 2 + 0.16, cH + 2.1 + 1.4, 0, 0.26, accent, SK_B);
  for (const u of [0.14, cw - 0.14]) fb(B.M, CF, u - 0.14, 0, u + 0.14, cH + 0.5, 0, 0.14, mix(trim, accent, 0.0), SK_B);
  for (let f = 1; f <= floors; f++) for (const t of [0.27, 0.73]) {
    const fy = gh + (f - 1) * fh;
    if (f < floors) win(B, CF, cw * t - 0.48, fy + 0.8, cw * t + 0.48, fy + 2.5, { kind: 'plain', frame: trim, lit: 0.6 });
    fq(B.T, CF, cw * t - 0.48, fy - 0.55, cw * t + 0.48, fy + 0.62, 0.015, f % 2 ? accent : mix(accent, trim, 0.35));
  }
  // vertical HOTEL blade
  const by = Math.max(gh + 1.0, wallH - 5.2);
  boardSign(B, x0 + cu0 + cw / 2, by, z1 + cp + 0.26 + 0.52, 1.0, Math.min(4.0, cH + 1.6 - by), 'HOTEL', 'vertical', { ux: 0, uz: 1, double: true, thick: 0.2, board: P.ink, margin: 0.06 });
  // marquee + entrance
  const name = pickName(B, 'hotel');
  const mo = fi - cp - 0.08;
  canopy(B, CF, -0.8, cw + 0.8, 3.5, mo, 0.5, trim, { lights: true, top: mul(accent, 0.9), under: mul(P.cream, 0.85) });
  faceSign(B, CF, cw / 2, 3.75, cw + 1.2, 0.42, mo + 0.012, name, 'hotel');
  for (const u of [-0.8, cw + 0.8 - 0.12]) fq(B.T, mkFace(fpx(CF, u, 0), fpz(CF, u, 0), 1, 0, 0.12), 0, 3.5, 0.12, 4.0, mo + 0.01, accent);
  door(B, CF, cw / 2, 2.2, 2.7, P.ink, P.sunflower, { glass: true, step: 0.3 });
  for (const s of [-1, 1]) { const u = cw / 2 + s * 1.75; planter(B, fpx(CF, u - 0.3, 0.1), fpz(CF, u, 0.1), fpx(CF, u + 0.3, 0.1), fpz(CF, u, 0.58), 0, 0.6, mul(accent, 0.9)); }
  // wings
  const bmode = R.pick(['band', 'band', 'eyebrow', 'each']);
  const wing = (a, b, sgn) => {
    const wl = b - a;
    if (wl < 1.8) return;
    const n = Math.max(1, Math.round(wl / 3.1)), pitch = wl / n;
    for (let f = 1; f < floors; f++) {
      const fy = gh + (f - 1) * fh;
      if (bmode === 'band') balcony(B, F, a + 0.05, b - 0.05, fy + 0.04, 0.85, { kind: 'solid', col: f % 2 ? trim : accent, h: 0.92 });
      for (let c = 0; c < n; c++) {
        const uc = a + pitch * (c + 0.5);
        if (bmode === 'eyebrow') win(B, F, uc - 0.75, fy + 0.95, uc + 0.75, fy + 2.35, { kind: 'eyebrow', frame: trim, lit: 0.5 });
        else {
          win(B, F, uc - 0.7, fy + 0.06, uc + 0.7, fy + 2.2, { kind: 'french', frame: trim, lit: 0.5 });
          if (bmode === 'each') balcony(B, F, uc - 1.15, uc + 1.15, fy + 0.04, 0.85, { kind: 'panel', col: accent, rail: trim });
        }
      }
      if (bmode === 'eyebrow') fb(B.T, F, a, fy + 0.72, b, fy + 0.84, 0, 0.16, f % 2 ? trim : accent, SK_LR);
    }
    // ground floor: restaurant windows with awnings
    for (let c = 0; c < n; c++) {
      const uc = a + pitch * (c + 0.5), hw = Math.min(1.15, pitch / 2 - 0.3);
      win(B, F, uc - hw, 0.95, uc + hw, 3.0, { kind: 'framed', frame: trim, lit: 0.85 });
      awning(B, F, uc - hw - 0.2, uc + hw + 0.2, 3.72, 0.95, 0.45, accent, trim, { valance: 0.16, stripe: 0.45 });
    }
    // racing stripes + corner ear
    for (let k = 0; k < 3; k++) fq(B.T, F, a - 0.3, wallH - 0.08 + k * 0.26, b + 0.2, wallH + 0.06 + k * 0.26, 0.02, accent);
    const eu = sgn < 0 ? 0 : len - 1.3;
    B.M.box(x0 + eu, H, z1 - 1.3, x0 + eu + 1.3, H + 0.7, z1, wall, { top: trim });
    B.M.box(x0 + eu + (sgn < 0 ? 0 : 0.5), H + 0.7, z1 - 0.8, x0 + eu + (sgn < 0 ? 0.8 : 1.3), H + 1.25, z1, accent, { top: trim });
  };
  wing(0.3, cu0 - 0.25, -1); wing(cu1 + 0.25, len - 0.3, 1);
  // sides and back
  for (const S of FS.sides) {
    winGrid(B, S, { u0: 0.8, u1: S.len - 0.8, y: gh + 0.95, rows: floors - 1, fh, bay: 3.3, w: 1.25, h: 1.4, kind: 'plain', noSill: S !== FS.back, frame: trim, lit: 0.5 });
    if (S !== FS.back) for (let f = 1; f < floors; f++) { fb(B.T, S, 0.4, gh + (f - 1) * fh + 0.84, S.len - 0.4, gh + (f - 1) * fh + 0.95, 0, 0.12, trim, SK_LR); fb(B.T, S, 0.4, gh + (f - 1) * fh + 2.42, S.len - 0.4, gh + (f - 1) * fh + 2.52, 0, 0.3, f % 2 ? trim : accent, SK_LR); }
    winGrid(B, S, { u0: 0.8, u1: S.len - 0.8, y: 1.3, rows: 1, bay: 3.1, w: 1.25, h: 1.8, kind: 'plain', frame: trim, lit: 0.6 });
    if (S !== FS.back) for (let k = 0; k < 3; k++) fq(B.T, S, 0, wallH - 0.08 + k * 0.26, S.len, wallH + 0.06 + k * 0.26, 0.02, accent);
  }
  // roof: pool terrace on one wing, services on the other
  roofDeck(B, x0, z0, x1, z1, wallH, ph, 0.24, mul(P.stone, 0.95), wall);
  cornice(B, FS, H - 0.02, H + 0.08, 0.06, trim);
  const ps = R.chance(0.5) ? -1 : 1, wingW = (len - cw) / 2 - 0.8, dd = z1 - z0;
  if (wingW > 3.2 && dd > 6) {
    const pcx = ps * (cw / 2 + 0.4 + wingW / 2), pw2 = Math.min(wingW - 1.0, 6), pd2 = Math.min(dd * 0.4, 4.5), pz = z0 + dd * 0.55;
    B.T.box(pcx - pw2 / 2 - 0.25, wallH, pz - pd2 / 2 - 0.25, pcx + pw2 / 2 + 0.25, wallH + 0.22, pz + pd2 / 2 + 0.25, P.whitewash, { top: P.whitewash });
    B.T.quad(pcx - pw2 / 2, wallH + 0.27, pz + pd2 / 2, pcx + pw2 / 2, wallH + 0.27, pz + pd2 / 2, pcx + pw2 / 2, wallH + 0.27, pz - pd2 / 2, pcx - pw2 / 2, wallH + 0.27, pz - pd2 / 2, P.turquoise, lin('#4CC9C7'), glowOf(P.turquoise, 0.22, 0.2), glowOf(P.turquoise, 0.22, 0.2));
    parasol(B, pcx - pw2 / 2 + 0.4, wallH, pz + pd2 / 2 + 1.3, accent, P.whitewash);
    if (pw2 > 3.5) parasol(B, pcx + pw2 / 2 - 0.4, wallH, pz + pd2 / 2 + 1.3, P.whitewash, accent);
    for (let i = 0; i < 3; i++) B.T.box(pcx - 1.2 + i * 1.1, wallH, pz - pd2 / 2 - 1.5, pcx - 0.6 + i * 1.1, wallH + 0.3, pz - pd2 / 2 - 0.5, P.whitewash, { top: i % 2 ? accent : P.cream });
    const ocx = -ps * (cw / 2 + 0.4 + wingW / 2);
    roofClutter(B, ocx - wingW / 2, z0 + 0.8, ocx + wingW / 2, z1 - 1.6, wallH, { tanks: R.i(1, 2), garden: false });
  } else roofClutter(B, x0 + 0.8, z0 + 0.8, x1 - 0.8, z1 - 2.2, wallH, { tanks: 1, garden: false });
  flagpole(B, x0 + len / 2, cH + 2.1, z1 - 0.6, 3.2, accent, trim);
  setBox(B, x0, z0, x1, z1, H, null, 0);
  B.colliders.push({ x: x0 + len / 2, z: z1 + cp / 2, w: cw, d: cp, h: cH });
  B.door = [fpx(CF, cw / 2, 1.25), fpz(CF, cw / 2, 1.25)];
}

// ───────────────────────────────────────── art-deco tower ─────────────────────────────────────────
function buildTowerDeco(B) {
  const { W, D, R } = B;
  const floors = clamp(B.floors, 5, 48);
  const fi = 0.6, si = 0.4, bi = 0.4;
  const x0 = -W / 2 + si, x1 = W / 2 - si, z0 = -D / 2 + bi, z1 = D / 2 - fi;
  const gh = 5.4, fh = 3.3;
  const wall = R.pick([P.sand, P.cream, P.apricot, P.peach, P.stone, P.whitewash, P.rose, P.butter, lin('#E9C46A')]);
  const pierC = contrast(wall, P.whitewash) > 0.15 ? mix(wall, P.whitewash, 0.6) : mul(wall, 0.88);
  const span = pickAccent(R, wall, [P.terracotta, P.turquoise, P.deepsea, P.bottle, P.cobalt, P.plum, P.coral]);
  const gold = P.sunflower;
  B.glass = R.pick([[lin('#9CC7D6'), lin('#2A4F72')], [lin('#8FC3CC'), lin('#1D4A5C')], [lin('#B5CDBE'), lin('#2B5E5A')]]);
  const len = x1 - x0, dep = z1 - z0;
  // podium
  const PS = block(B, x0, z0, x1, z1, 0, gh, mix(wall, P.stone, 0.35), { top: mul(P.concrete, 0.95) });
  plinth(B, PS, 0.9, 0.06, mul(P.stone, 0.85));
  const F = PS.front;
  // nested portal
  const name = pickName(B, 'tower');
  const pwid = Math.min(5.0, len * 0.4);
  for (let k = 0; k < 3; k++) {
    const a = len / 2 - pwid / 2 + k * 0.36, b = len / 2 + pwid / 2 - k * 0.36, top = 4.5 - k * 0.38, o1 = 0.34 - k * 0.1, c = k === 1 ? span : pierC;
    fb(B.T, F, a, 0, a + 0.36, top, 0, o1, c, SK_B); fb(B.T, F, b - 0.36, 0, b, top, 0, o1, c, SK_B); fb(B.T, F, a, top - 0.38, b, top, 0, o1, c, SK_LR);
  }
  { const a = len / 2 - pwid / 2 + 1.08, b = len / 2 + pwid / 2 - 1.08, g = pickGlow(R); fq(B.T, F, a, 2.75, b, 3.36, 0.03, B.glass[0], B.glass[1], g, dimGlow(g, 0.7)); door(B, F, len / 2, b - a - 0.2, 2.6, P.ink, gold, { glass: true, out: 0.02 }); for (let i = 1; i < 4; i++) fq(B.T, F, a + ((b - a) * i) / 4 - 0.03, 2.75, a + ((b - a) * i) / 4 + 0.03, 3.36, 0.04, gold); }
  faceSign(B, F, len / 2, 4.92, Math.min(len - 1, 6.5), 0.5, 0.05, name, 'hotel', { board: gold, margin: 0.05 });
  for (const [a, b] of [[0.5, len / 2 - pwid / 2 - 0.4], [len / 2 + pwid / 2 + 0.4, len - 0.5]]) if (b - a > 1.4) { const n = Math.max(1, Math.round((b - a) / 2.4)); for (let i = 0; i < n; i++) { const uc = a + ((b - a) * (i + 0.5)) / n; win(B, F, uc - 0.7, 1.1, uc + 0.7, 4.0, { kind: 'framed', frame: pierC, lit: 0.8 }); } }
  for (const S of PS.sides) winGrid(B, S, { u0: 0.8, u1: S.len - 0.8, y: 1.1, rows: 1, bay: 3.2, w: 1.4, h: 2.9, kind: 'plain', frame: pierC, lit: 0.6 });
  // zig-zag frieze
  for (const S of PS.all) { fq(B.T, S, 0, gh - 0.42, S.len, gh - 0.02, 0.02, span); const n = Math.round(S.len / 0.8), w2 = S.len / n; for (let i = 0; i < n; i++) poly(B.T, S, [[i * w2 + 0.06, gh - 0.38], [(i + 1) * w2 - 0.06, gh - 0.38], [(i + 0.5) * w2, gh - 0.06]], 0, 0.03, gold, { skip: 'e' }); }

  const bayT = R.r(2.35, 3.1), f1 = R.r(0.14, 0.28), f2 = R.r(0.08, 0.18), k1 = R.r(0.075, 0.125), k2 = R.r(0.075, 0.125);
  const decoTier = (ax0, az0, ax1, az1, ya, nf, o = {}) => {
    const yb = ya + nf * fh, cap = 0.6;
    const TS = block(B, ax0, az0, ax1, az1, ya, yb + cap, wall, { g: 1, top: mul(P.concrete, 0.95) });
    for (const S of TS.all) {
      const nb = Math.max(1, Math.round((S.len - 0.5) / bayT)), pitch = (S.len - 0.5) / nb, pw = Math.min(0.5, pitch * 0.24);
      for (let i = 0; i <= nb; i++) { const u = 0.25 + pitch * i, corner = i === 0 || i === nb; fb(B.T, S, u - pw / 2, ya, u + pw / 2, yb + cap + (corner ? 0.55 : 0.18), 0, 0.18, pierC, SK_B); }
      for (let i = 0; i < nb; i++) {
        const ua = 0.25 + pitch * i + pw / 2 + 0.08, ub = 0.25 + pitch * (i + 1) - pw / 2 - 0.08;
        fq(B.T, S, ua, ya, ub, yb + 0.2, 0.012, mul(span, 0.9), span);
        for (let f = 0; f < nf; f++) { const fy = ya + f * fh, g = R.chance(o.lit ?? 0.36) ? pickGlow(R) : null, j = R.r(0.85, 1.1); fq(B.T, S, ua, fy + 0.95, ub, fy + 2.8, 0.05, mul(B.glass[0], j), mul(B.glass[1], j), g, g && dimGlow(g, 0.62)); }
        if (o.chevrons) poly(B.T, S, [[ua, yb + 0.24], [ub, yb + 0.24], [(ua + ub) / 2, yb + 0.58]], 0, 0.03, gold, { skip: 'e' });
      }
    }
    return yb + cap;
  };
  const nUp = floors - 1;
  let n1 = Math.max(1, Math.round(nUp * f1)), n2 = Math.max(1, Math.round(nUp * f2));
  let n0 = nUp - n1 - n2;
  if (n0 < 2) { n0 = Math.max(1, nUp - 2); n1 = Math.max(0, nUp - n0 - 1); n2 = nUp - n0 - n1; }
  const s0 = 0.38, mn = Math.min(len, dep);
  let y = decoTier(x0 + s0, z0 + s0, x1 - s0, z1 - s0, gh, n0, { chevrons: n1 === 0 });
  const colTop = { w: len - s0 * 2, d: dep - s0 * 2, h: y };
  let ins = s0;
  if (n1 > 0) { ins += mn * k1; y = decoTier(x0 + ins, z0 + ins, x1 - ins, z1 - ins, y - 0.6, n1, {}); B.colliders.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: len - ins * 2, d: dep - ins * 2, h: y }); }
  if (n2 > 0) { ins += mn * k2; y = decoTier(x0 + ins, z0 + ins, x1 - ins, z1 - ins, y - 0.6, n2, { chevrons: true, lit: 0.5 }); B.colliders.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: len - ins * 2, d: dep - ins * 2, h: y }); }
  // floodlit crown: lantern block, stepped cap, pyramid, mast
  ins += mn * 0.09;
  const cx0 = x0 + ins, cx1 = x1 - ins, cz0 = z0 + ins, cz1 = z1 - ins, ch = clamp(mn * 0.2, 2.2, 4.2) * R.r(0.85, 1.3);
  const KS = faces(cx0, cz0, cx1, cz1);
  const ug = glowOf(P.amber, 0.75, 0.3), ug2 = glowOf(P.amber, 0.12, 0.3);
  for (const S of KS.all) {
    fq(B.M, S, 0, y - 0.6, S.len, y + ch, 0, mul(wall, 0.96), wall, ug, ug2);
    const nf = Math.max(2, Math.round(S.len / 1.5));
    for (let i = 0; i <= nf; i++) { const u = (S.len * i) / nf; fb(B.T, S, clamp(u - 0.12, 0, S.len - 0.24), y - 0.6, clamp(u + 0.12, 0.24, S.len), y + ch + (i % 2 ? 0.25 : 0.6), 0, 0.14, pierC, { skip: 'b', glow: dimGlow(ug, 0.5) }); }
  }
  B.M.quad(cx0, y + ch, cz1, cx1, y + ch, cz1, cx1, y + ch, cz0, cx0, y + ch, cz0, mul(P.concrete, 0.95), mul(P.concrete, 0.95));
  const i2 = (cx1 - cx0) * 0.14;
  B.M.box(cx0 + i2, y + ch, cz0 + i2, cx1 - i2, y + ch + 0.9, cz1 - i2, pierC, { glow: dimGlow(ug, 0.4), top: span });
  const roofC = R.pick([span, P.terracotta, P.bottle, P.deepsea]);
  const spire = R.pick(['pyramid', 'pyramid', 'ziggurat', 'needle']);
  const sx0 = cx0 + i2 * 1.6, sz0 = cz0 + i2 * 1.6, sx1 = cx1 - i2 * 1.6, sz1 = cz1 - i2 * 1.6, sy = y + ch + 0.9;
  const mxc = (x0 + x1) / 2, mzc = (z0 + z1) / 2;
  let yt;
  if (spire === 'ziggurat') {
    yt = sy;
    for (let k = 0; k < 3; k++) { const q = k * (sx1 - sx0) * 0.14, hh = 0.9 - k * 0.12; B.M.box(sx0 + q, yt, sz0 + q, sx1 - q, yt + hh, sz1 - q, k % 2 ? roofC : pierC, { top: gold, glow: dimGlow(ug, 0.3) }); yt += hh; }
  } else if (spire === 'needle') {
    const r = Math.min(sx1 - sx0, sz1 - sz0) * 0.42;
    B.M.cyl(mxc, sy, mzc, r, r * 0.8, 0.5, 4, gold, { rot: Math.PI / 4, top: gold });
    B.M.cyl(mxc, sy + 0.5, mzc, r * 0.78, 0, clamp((cx1 - cx0) * 1.1, 3.5, 9), 4, roofC, { rot: Math.PI / 4 });
    yt = sy + 0.5 + clamp((cx1 - cx0) * 1.1, 3.5, 9) - 0.3;
  } else {
    yt = hipRoof(B, sx0, sz0, sx1, sz1, sy, clamp((cx1 - cx0) * 0.5, 1.6, 5), [roofC, mul(roofC, 0.9)], { bands: 2, fascia: 0.12, fasciaCol: gold, noRidge: true, hip: 1 });
  }
  const mastH = clamp(floors * 0.22, 2.5, 7);
  B.T.box(mxc - 0.07, yt - 0.4, mzc - 0.07, mxc + 0.07, yt + mastH, mzc + 0.07, P.chrome);
  beacon(B, mxc, yt + mastH, mzc);
  B.colliders.unshift({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: len, d: dep, h: gh }, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: colTop.w, d: colTop.d, h: colTop.h });
  B.door = [fpx(F, len / 2, 1.0), fpz(F, len / 2, 1.0)];
}

// ───────────────────────────────────────── glass tower ─────────────────────────────────────────
function buildTowerGlass(B) {
  const { W, D, R } = B;
  const floors = clamp(B.floors, 5, 55);
  const fi = 0.55, si = 0.4, bi = 0.4;
  const x0 = -W / 2 + si, x1 = W / 2 - si, z0 = -D / 2 + bi, z1 = D / 2 - fi;
  const gh = 5.6, fh = 3.45;
  const frame = R.pick([P.whitewash, P.sand, P.stone, P.cream, lin('#E8E2D4')]);
  const tint = R.pick([[lin('#9AD0D6'), lin('#1C6C80')], [lin('#A7D3E6'), lin('#235C8E')], [lin('#8FD0C0'), lin('#17706A')], [lin('#B5D5DE'), lin('#3A6E86')], [lin('#A9C9D8'), lin('#27456E')]]);
  B.glass = tint;
  const warm = R.pick([P.ochre, P.terracotta, P.sand, P.coral, lin('#2A8C9E'), P.apricot, P.rose]);
  const variant = R.pick(['slab', 'tier', 'core', 'core']);
  const horiz = R.chance(0.4);
  const len = x1 - x0, dep = z1 - z0, nUp = floors - 1;
  // lobby podium
  const LS = block(B, x0, z0, x1, z1, 0, gh, frame, { top: mul(P.concrete, 0.95) });
  const F = LS.front;
  const name = pickName(B, 'tower');
  const du = len / 2;
  for (const S of LS.all) {
    const n = Math.max(1, Math.round(S.len / 3.2)), pitch = S.len / n;
    for (let i = 0; i < n; i++) {
      const ua = pitch * i + 0.3, ub = pitch * (i + 1) - 0.3;
      if (S === F && du > ua - 0.3 && du < ub + 0.3) continue;
      const g = R.chance(0.9) ? pickGlow(R) : null;
      fq(B.T, S, ua, 0.5, ub, gh - 0.9, 0.02, mul(tint[0], 1.05), tint[1], g, g && dimGlow(g, 0.75));
      fq(B.T, S, (ua + ub) / 2 - 0.035, 0.5, (ua + ub) / 2 + 0.035, gh - 0.9, 0.03, frame);
      fq(B.T, S, ua, 3.0, ub, 3.07, 0.03, frame);
    }
    for (let i = 0; i <= n; i++) { const u = clamp(pitch * i, 0.26, S.len - 0.26); fb(B.T, S, u - 0.26, 0, u + 0.26, gh, 0, 0.16, mul(frame, 0.96), SK_TB); }
    fb(B.T, S, -0.06, gh - 0.5, S.len + 0.06, gh + 0.02, 0, 0.2, warm);
  }
  door(B, F, du, 2.2, 2.8, P.ink, frame, { glass: true, transom: 1.0 });
  canopy(B, F, du - 2.3, du + 2.3, 3.95, 0.5, 0.18, warm, { lights: true });
  faceSign(B, F, du, gh - 0.24, Math.min(len - 1, 6), 0.4, 0.21, name.toUpperCase(), 'crown');

  const glassBlock = (ax0, az0, ax1, az1, ya, nf, o = {}) => {
    const yb = ya + nf * fh + 0.35;
    const GS = block(B, ax0, az0, ax1, az1, ya, yb, frame, { g: 1, top: mul(P.concrete, 0.95) });
    for (const S of GS.all) {
      if (o.skipFace === S || (o.skip && o.skip(GS, S))) continue;
      const nb = Math.max(1, Math.round(S.len / 2.9)), pitch = S.len / nb;
      for (let f = 0; f < nf; f++) {
        const fy = ya + f * fh, floorLit = R.chance(0.14) ? 0.9 : 0.24, j = R.r(0.9, 1.08);
        for (let i = 0; i < nb; i++) {
          const g = R.chance(floorLit) ? pickGlow(R) : null, jj = j * R.r(0.95, 1.05);
          fq(B.T, S, pitch * i + 0.14, fy + 0.7, pitch * (i + 1) - 0.14, fy + fh - 0.12, 0.02, mul(tint[0], jj), mul(tint[1], jj), g, g && dimGlow(g, 0.6));
        }
        if (horiz) fb(B.T, S, 0, fy + fh - 0.12, S.len, fy + fh + 0.06, 0, 0.3, frame, SK_LR);
      }
      if (!horiz) for (let i = 0; i <= nb; i++) { const u = clamp(pitch * i, 0.07, S.len - 0.07); fb(B.T, S, u - 0.07, ya, u + 0.07, yb, 0, 0.26, frame, SK_TB); }
      else { fb(B.T, S, 0, ya, 0.2, yb, 0, 0.3, frame, SK_TB); fb(B.T, S, S.len - 0.2, ya, S.len, yb, 0, 0.3, frame, SK_TB); }
    }
    return { GS, top: yb };
  };
  const s0 = 0.34;
  let topRect, topY;
  if (variant === 'core') {
    const cwid = clamp(len * 0.26, 4, 7), left = R.chance(0.5);
    const cx0 = left ? x0 + s0 : x1 - s0 - cwid, cx1 = cx0 + cwid;
    const gx0 = left ? cx1 : x0 + s0, gx1 = left ? x1 - s0 : cx0;
    const r = glassBlock(gx0, z0 + s0 + 0.3, gx1, z1 - s0 - 0.3, gh, nUp, { skip: (GS, S) => S === (left ? GS.nx : GS.px) });
    const coreH = r.top + fh * R.r(0.8, 1.8);
    const CS = block(B, cx0, z0 + s0, cx1, z1 - s0, gh, coreH, warm, { g: 1, top: mul(warm, 0.8) });
    for (const S of [CS.front, CS.back]) {
      for (let f = 0; f < nUp; f++) win(B, S, cwid / 2 - 0.45, gh + f * fh + 0.8, cwid / 2 + 0.45, gh + f * fh + 2.7, { kind: 'glass', lit: 0.6, curtain: 0 });
      for (const u of [cwid * 0.16, cwid * 0.84]) fq(B.T, S, u - 0.07, gh + 0.4, u + 0.07, coreH - 0.5, 0.015, mul(warm, 0.72));
      fq(B.T, S, 0, coreH - 0.34, S.len, coreH - 0.12, 0.015, frame);
    }
    const CO = left ? CS.nx : CS.px;
    winGrid(B, CO, { u0: 1, u1: CO.len - 1, y: gh + 1.0, rows: nUp, fh, bay: 4.2, w: 0.8, h: 1.4, kind: 'glass', lit: 0.4 });
    for (const u of [CO.len * 0.12, CO.len * 0.88]) fq(B.T, CO, u - 0.07, gh + 0.4, u + 0.07, coreH - 0.5, 0.015, mul(warm, 0.72));
    B.colliders.push({ x: (cx0 + cx1) / 2, z: (z0 + z1) / 2, w: cwid, d: dep - s0 * 2, h: coreH });
    B.colliders.push({ x: (gx0 + gx1) / 2, z: (z0 + z1) / 2, w: gx1 - gx0, d: dep - s0 * 2 - 0.6, h: r.top });
    const cxm = (cx0 + cx1) / 2, czm = (z0 + z1) / 2, mh = clamp(floors * 0.3, 3, 9);
    B.T.box(cxm - 0.08, coreH, czm - 0.08, cxm + 0.08, coreH + mh, czm + 0.08, P.chrome); beacon(B, cxm, coreH + mh, czm);
    waterTank(B, cxm, coreH, czm + Math.min(3, dep * 0.2), 0.9, 1.5, P.slate);
    topRect = [gx0, z0 + s0 + 0.3, gx1, z1 - s0 - 0.3]; topY = r.top;
  } else if (variant === 'tier') {
    const nA = Math.max(2, Math.round(nUp * 0.6)), nB = nUp - nA;
    const rA = glassBlock(x0 + s0, z0 + s0, x1 - s0, z1 - s0, gh, nA);
    B.colliders.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: len - s0 * 2, d: dep - s0 * 2, h: rA.top });
    const sx = R.chance(0.5), bx0 = sx ? x0 + s0 + len * 0.24 : x0 + s0, bx1 = sx ? x1 - s0 : x1 - s0 - len * 0.24, bz0 = z0 + s0 + dep * 0.16, bz1 = z1 - s0;
    if (nB > 0) {
      const rB = glassBlock(bx0, bz0, bx1, bz1, rA.top - 0.35, nB);
      B.colliders.push({ x: (bx0 + bx1) / 2, z: (bz0 + bz1) / 2, w: bx1 - bx0, d: bz1 - bz0, h: rB.top });
      topRect = [bx0, bz0, bx1, bz1]; topY = rB.top;
      // terrace on the lower roof
      const tx0 = sx ? x0 + s0 + 0.6 : bx1 + 0.6, tx1 = sx ? bx0 - 0.6 : x1 - s0 - 0.6;
      if (tx1 - tx0 > 3) roofGarden(B, tx0, bz0 + 1, Math.min(tx1, tx0 + 3.2), bz0 + 4.2, rA.top);
      cornice(B, rA.GS, rA.top - 0.02, rA.top + 0.5, 0.05, frame);
    } else { topRect = [x0 + s0, z0 + s0, x1 - s0, z1 - s0]; topY = rA.top; }
  } else {
    const r = glassBlock(x0 + s0, z0 + s0, x1 - s0, z1 - s0, gh, nUp);
    B.colliders.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: len - s0 * 2, d: dep - s0 * 2, h: r.top });
    topRect = [x0 + s0, z0 + s0, x1 - s0, z1 - s0]; topY = r.top;
  }
  // rooftop: mechanical screen with the tower's name, mast, helipad or plant
  const [rx0, rz0, rx1, rz1] = topRect, rw = rx1 - rx0, rd = rz1 - rz0;
  const mi = clamp(Math.min(rw, rd) * 0.14, 0.9, 2.4), mh = 2.7;
  const MSc = block(B, rx0 + mi, rz0 + mi, rx1 - mi, rz1 - mi, topY, topY + mh, mul(frame, 0.93), { g: 1, top: mul(P.concrete, 0.9) });
  for (const S of MSc.all) for (let k = 0; k < 4; k++) fq(B.T, S, 0.15, topY + 0.35 + k * 0.55, S.len - 0.15, topY + 0.47 + k * 0.55, 0.012, mul(frame, 0.7));
  fq(B.T, MSc.front, 0, topY + mh - 0.3, MSc.front.len, topY + mh, 0.014, warm);
  if (variant !== 'core') {
    const mx = rx0 + rw * 0.5, mz = rz0 + rd * 0.5, mast = clamp(floors * 0.3, 3, 9);
    if (rw - mi * 2 > 9 && rd - mi * 2 > 9 && R.chance(0.6)) {
      B.T.cyl(mx, topY + mh, mz, 3.3, 3.3, 0.22, 16, P.slate, { top: mul(P.slate, 1.15) });
      B.T.cyl(mx, topY + mh + 0.22, mz, 2.6, 2.6, 0.045, 16, P.sunflower, { top: P.sunflower });
      B.T.cyl(mx, topY + mh + 0.265, mz, 2.3, 2.3, 0.045, 16, mul(P.slate, 1.15), { top: mul(P.slate, 1.15) });
      for (const s of [-0.7, 0.7]) B.T.quad(mx + s - 0.14, topY + mh + 0.35, mz + 1.0, mx + s + 0.14, topY + mh + 0.35, mz + 1.0, mx + s + 0.14, topY + mh + 0.35, mz - 1.0, mx + s - 0.14, topY + mh + 0.35, mz - 1.0, P.whitewash, P.whitewash);
      B.T.quad(mx - 0.56, topY + mh + 0.35, mz + 0.14, mx + 0.56, topY + mh + 0.35, mz + 0.14, mx + 0.56, topY + mh + 0.35, mz - 0.14, mx - 0.56, topY + mh + 0.35, mz - 0.14, P.whitewash, P.whitewash);
      beacon(B, rx0 + mi + 0.3, topY + mh, rz0 + mi + 0.3);
    } else {
      B.T.box(mx - 0.09, topY + mh, mz - 0.09, mx + 0.09, topY + mh + mast, mz + 0.09, P.chrome);
      beacon(B, mx, topY + mh + mast, mz);
      roofClutter(B, rx0 + mi + 0.4, rz0 + mi + 0.4, rx1 - mi - 0.4, rz1 - mi - 0.4, topY + mh, { tanks: 0, hut: false, garden: false, antenna: false, ac: R.i(2, 4) });
    }
  }
  B.colliders.unshift({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: len, d: dep, h: gh });
  B.door = [fpx(F, du, 1.0), fpz(F, du, 1.0)];
}

// ───────────────────────────────────────── public API ─────────────────────────────────────────
const BUILDERS = {
  'tower-glass': buildTowerGlass, 'tower-deco': buildTowerDeco, office: buildOffice, apartment: buildApartment,
  shopfront: buildShopfront, hotel: buildHotel, house: buildHouse, bungalow: buildBungalow, warehouse: buildWarehouse,
  'parking-garage': buildParking, diner: buildDiner, 'gas-station': buildGasStation, 'paint-shop': buildPaintShop,
  'clothing-shop': buildClothing, 'police-station': buildPolice, garage: buildGarage, 'market-hall': buildMarket,
  'taxi-depot': buildTaxiDepot, 'beach-bar': buildBeachBar, kiosk: buildKiosk,
};

// style → [default width, default depth, default floors, min width, min depth]
const DEFAULTS = {
  'tower-glass': [24, 24, 18, 12, 12], 'tower-deco': [22, 22, 14, 12, 12], office: [22, 18, 6, 10, 8],
  apartment: [16, 14, 4, 8, 7], shopfront: [10, 12, 3, 5, 6], hotel: [26, 18, 7, 14, 9], house: [12, 11, 2, 8, 8],
  bungalow: [14, 11, 1, 9, 8], warehouse: [28, 20, 2, 12, 10], 'parking-garage': [30, 22, 4, 16, 12],
  diner: [16, 11, 1, 9, 7], 'gas-station': [22, 18, 1, 9.5, 12], 'paint-shop': [18, 14, 1, 11, 8],
  'clothing-shop': [12, 12, 2, 6, 6], 'police-station': [20, 15, 2, 12, 9], garage: [18, 14, 1, 11, 8],
  'market-hall': [28, 18, 1, 14, 11], 'taxi-depot': [20, 14, 1, 11, 8], 'beach-bar': [11, 9, 1, 6.5, 6], kiosk: [5, 5, 1, 4, 4],
};
export const BUILDING_INFO = Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, { width: v[0], depth: v[1], floors: v[2], minWidth: v[3], minDepth: v[4] }]));

function newCtx(style, W, D, floors, seed, signText) {
  const B = {
    style, W, D, floors, R: makeRng(seed), M: new Geo(), T: new Geo(), signs: new Map(), colliders: [], door: null,
    signText: signText ? String(signText) : null, name: null, extra: {}, glass: null, topHint: 0,
  };
  B.glass = glassPair(B);
  return B;
}

function fallbackBuild(B) {
  const { W, D, R } = B;
  const x0 = -W / 2 + 0.3, x1 = W / 2 - 0.3, z0 = -D / 2 + 0.3, z1 = D / 2 - 0.4;
  const H = 4 + (B.floors - 1) * 3.1 + 0.8, wall = R.pick(STUCCO_OLD);
  const FS = block(B, x0, z0, x1, z1, 0, H, wall, { top: P.concrete });
  for (const S of FS.all) winGrid(B, S, { y: 1.2, rows: B.floors, fh: 3.1, bay: 3, w: 1.1, h: 1.4, kind: 'plain', lit: 0.4 });
  setBox(B, x0, z0, x1, z1, H, FS.front, FS.front.len / 2);
}

function signMesh(e, quads, sx, sz) {
  const n = quads.length;
  const pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8), idx = new Uint16Array(n * 6);
  const UV = [0, 0, 1, 0, 1, 1, 0, 1];
  for (let i = 0; i < n; i++) {
    const q = quads[i];
    const ux = (q[1][0] - q[0][0]) * sx, uz = (q[1][2] - q[0][2]) * sz;
    const l = Math.hypot(ux, uz) || 1, nx = -uz / l, nz = ux / l; // U × Y
    for (let k = 0; k < 4; k++) {
      pos[i * 12 + k * 3] = q[k][0] * sx; pos[i * 12 + k * 3 + 1] = q[k][1]; pos[i * 12 + k * 3 + 2] = q[k][2] * sz;
      nor[i * 12 + k * 3] = nx; nor[i * 12 + k * 3 + 1] = 0; nor[i * 12 + k * 3 + 2] = nz;
      uv[i * 8 + k * 2] = UV[k * 2]; uv[i * 8 + k * 2 + 1] = UV[k * 2 + 1];
    }
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, e.mat);
  m.name = 'sign';
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  return m;
}

function finalize(B, reqW, reqD) {
  const sx = reqW / B.W, sz = reqD / B.D;
  const group = new THREE.Group();
  group.name = 'building:' + B.style;
  let tris = 0, calls = 0;
  const add = (geo, cast, name) => {
    if (!geo.nv) return;
    const g = geo.build();
    if (sx !== 1 || sz !== 1) g.scale(sx, 1, sz);
    const m = new THREE.Mesh(g, cast ? BODY_MAT : DETAIL_MAT);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    group.add(m);
    tris += geo.ix.length / 3; calls++;
  };
  add(B.M, true, 'mass');
  add(B.T, false, 'detail');
  for (const [e, quads] of B.signs) { group.add(signMesh(e, quads, sx, sz)); tris += quads.length * 2; calls++; }
  const height = Math.max(B.M.maxY, B.T.maxY);
  const door = B.door || [0, B.D / 2 + 0.6];
  const ud = {
    style: B.style, width: reqW, depth: reqD, height, floors: B.floors, name: B.name,
    door: new THREE.Vector3(door[0] * sx, 0, door[1] * sz),
    colliders: B.colliders.map((c) => ({ x: c.x * sx, z: c.z * sz, w: c.w * sx, d: c.d * sz, h: c.h })),
    triangles: tris, drawCalls: calls,
  };
  if (B.extra.vehicleSpot) ud.vehicleSpot = new THREE.Vector3(B.extra.vehicleSpot[0] * sx, 0, B.extra.vehicleSpot[1] * sz);
  if (B.extra.bays) ud.bays = B.extra.bays.map((r) => ({ x: r.x * sx, z: r.z * sz, w: r.w * sx, d: r.d * sz }));
  if (B.extra.canopy) { const c = B.extra.canopy; ud.canopy = { x: c.x * sx, z: c.z * sz, w: c.w * sx, d: c.d * sz, clearance: c.clearance }; }
  if (B.fallback) ud.fallback = true;
  group.userData = ud;
  return group;
}

/**
 * buildBuilding(style, { width, depth, floors, seed, signText }) → THREE.Group
 * Fits inside width×depth centred on the origin, entrance on the +Z face.
 * userData = { style, width, depth, height, door: Vector3, colliders: [{ x, z, w, d, h }], name, floors,
 *              triangles, drawCalls, vehicleSpot?: Vector3, bays?: [{ x, z, w, d }], canopy? }
 */
export function buildBuilding(style, opts) {
  const o = opts || {};
  if (!BUILDERS[style]) style = 'shopfront';
  const def = DEFAULTS[style];
  const reqW = Math.max(2, +o.width || def[0]), reqD = Math.max(2, +o.depth || def[1]);
  const W = Math.max(def[3], reqW), D = Math.max(def[4], reqD);
  const floors = Math.max(1, Math.round(+o.floors || def[2]));
  let B = newCtx(style, W, D, floors, o.seed, o.signText);
  try {
    BUILDERS[style](B);
  } catch (err) {
    console.warn('[buildings] ' + style + ' failed, using fallback:', err);
    B = newCtx(style, W, D, floors, o.seed, o.signText);
    B.fallback = true;
    fallbackBuild(B);
  }
  return finalize(B, reqW, reqD);
}

// district → weighted mix of [style, weight, floors[min,max], width[min,max], depth[min,max]]
const MIX = {
  downtown: [
    ['tower-glass', 3.2, [12, 30], [20, 30], [20, 30]], ['tower-deco', 2.4, [10, 24], [18, 26], [18, 26]],
    ['office', 3, [8, 14], [18, 28], [16, 24]], ['hotel', 0.8, [8, 13], [22, 30], [16, 22]],
    ['parking-garage', 0.6, [4, 6], [26, 34], [20, 28]],
  ],
  oldtown: [
    ['shopfront', 6, [2, 4], [8, 14], [10, 16]], ['apartment', 3.2, [3, 5], [12, 20], [12, 18]],
    ['diner', 0.3, [1, 1], [14, 18], [10, 14]],
  ],
  strand: [
    ['hotel', 3, [4, 9], [20, 30], [16, 22]], ['apartment', 2.6, [3, 6], [14, 22], [12, 18]],
    ['beach-bar', 2, [1, 1], [9, 13], [8, 11]], ['shopfront', 1.6, [2, 3], [8, 14], [10, 14]],
    ['diner', 0.5, [1, 1], [14, 18], [10, 14]],
  ],
  docks: [
    ['warehouse', 6, [1, 3], [22, 36], [16, 28]], ['office', 0.8, [2, 4], [14, 22], [12, 18]],
    ['garage', 0.5, [1, 1], [16, 22], [12, 16]], ['parking-garage', 0.3, [3, 4], [26, 32], [20, 26]],
  ],
  heights: [
    ['house', 5, [1, 2], [10, 15], [10, 14]], ['bungalow', 4, [1, 1], [12, 18], [10, 14]],
    ['apartment', 0.7, [2, 3], [14, 18], [12, 16]],
  ],
  park: [['kiosk', 3, [1, 1], [4, 6], [4, 6]], ['beach-bar', 1, [1, 1], [8, 11], [7, 9]]],
};

/** suggestBuilding(district, rng) → { style, floors:[min,max], width:[min,max], depth:[min,max] } */
export function suggestBuilding(district, rng) {
  const rnd = typeof rng === 'function' ? rng : Math.random;
  const list = MIX[district] || MIX.oldtown;
  let total = 0;
  for (const e of list) total += e[1];
  let r = rnd() * total, pick = list[list.length - 1];
  for (const e of list) { r -= e[1]; if (r <= 0) { pick = e; break; } }
  return { style: pick[0], floors: pick[2].slice(), width: pick[3].slice(), depth: pick[4].slice() };
}

/** setNight(amount) — 0 = day … 1 = night. Windows switch on progressively through dusk; signs glow. */
export function setNight(amount) {
  const n = clamp(+amount || 0, 0, 1);
  if (n === NIGHT.value) return;
  NIGHT.value = n;
  for (const e of SIGN_CACHE.values()) e.mat.emissiveIntensity = e.gain * n;
}
