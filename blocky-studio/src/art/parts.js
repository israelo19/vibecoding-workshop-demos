// Pegtown parts — sanded, milk-painted wooden blocks.
//
// Contract (see tools/briefs/blocky.md): SHAPES, MATERIALS, COLORS, resolveColor, createPartMesh, updatePartMesh,
// updateMaterials. Everything else exported here is the shared "toy kit" that avatar.js / world.js build on.
//
// Conventions
//   * A part's geometry is centred on its origin and built at REAL size (mesh.scale stays 1), so the bevel radius is
//     constant whatever the size and the procedural textures never stretch. Use `size`, don't scale the mesh.
//   * wedge: the slope rises from the low lip at +Z up to the tall back at -Z; the ridge runs along X.
//   * ring / star: the flat axis is the thinnest dimension (ties -> Z, i.e. standing up and facing +Z).
//   * cylinder / cone: the axis is Y.  arch: the tunnel runs along Z.
//   * Colour is cheap to tween: static parts share one cached material per (material, colour); a part whose colour
//     keeps changing is quietly given a private material whose colour uniform is then just overwritten.
//   * Leave `color` out and each material picks its own natural colour (beech wood, green grass, orange lava …).
//   * Optional extras: `opacity` in the spec, disposePartMesh(mesh) when a part is removed for good,
//     mergeParts(meshes) to bake a static level into a handful of draw calls, prewarm(renderer, scene) to compile
//     every shader up front (sky.apply does this for you).
//   * The procedural textures paint themselves in the background during the first second (no start-up stall).
import * as THREE from 'three';

export const SHAPES = ['block', 'ball', 'cylinder', 'wedge', 'cone', 'arch', 'ring', 'star'];
export const MATERIALS = ['wood', 'paint', 'glass', 'neon', 'grass', 'lava', 'ice', 'bouncy', 'metal', 'fabric', 'sand', 'water', 'cloud', 'candy'];

// ---------------------------------------------------------------------------------------------------------------
// Colours
// ---------------------------------------------------------------------------------------------------------------
export const COLORS = {
  // the Pegtown ten
  'barn red': 0xC8452F, 'mustard': 0xE2A72E, 'sage': 0x8FB58A, 'robin blue': 0x5BA7C9, 'plum': 0x7A4B7A,
  'cream': 0xF5EBD7, 'clay pink': 0xE79A85, 'forest': 0x2F6B4F, 'ink': 0x2B2A33, 'natural beech': 0xE0BF8E,
  // reds / oranges
  'coral': 0xE8705A, 'poppy': 0xD9583B, 'terracotta': 0xB9603F, 'rust': 0xA9522E, 'pumpkin': 0xE0803A,
  'apricot': 0xF0A868, 'peach': 0xF4C39E, 'brick': 0x9C3B2E,
  // yellows
  'honey': 0xEDC25E, 'butter': 0xF3DD8E, 'gold': 0xE9B93A, 'straw': 0xE6D08A,
  // greens
  'leaf': 0x6FAE5C, 'moss': 0x6F8F4E, 'pistachio': 0xBFD8A0, 'mint': 0xBCE0CC, 'lime': 0xA9CF5B, 'pine': 0x3E7A5E,
  'olive': 0x8A8A4A,
  // blues
  'sky': 0xA9D4E8, 'teal': 0x3F8F8C, 'lagoon': 0x45AEB0, 'denim': 0x3E6C9E, 'navy': 0x2F4266, 'ice blue': 0xCFE8F0,
  'cornflower': 0x7A9BD8,
  // purples / pinks
  'lilac': 0xB9A3D0, 'lavender': 0x9C8CC8, 'grape': 0x5E3E78, 'berry': 0xA8436B, 'rose': 0xD9788E, 'blush': 0xF2C4BE,
  'bubblegum': 0xF09AB8,
  // woods / neutrals
  'walnut': 0x5A3D2B, 'cocoa': 0x6B4530, 'toffee': 0xA8743F, 'sand': 0xD9C29A, 'oatmeal': 0xD8CBB3, 'stone': 0xA9A69C,
  'pebble': 0x8C8B88, 'slate': 0x5E6B7A, 'charcoal': 0x45444D, 'snow': 0xFBF8F1, 'chalk': 0xEDE9E0, 'silver': 0xC9CCD1,
  // everyday aliases
  'red': 0xC8452F, 'orange': 0xE0803A, 'yellow': 0xE2A72E, 'green': 0x6FAE5C, 'blue': 0x5BA7C9, 'purple': 0x7A4B7A,
  'pink': 0xE79A85, 'white': 0xFBF8F1, 'black': 0x2B2A33, 'brown': 0x6B4530, 'grey': 0xA9A69C, 'gray': 0xA9A69C,
  'cyan': 0x45AEB0, 'magenta': 0xA8436B, 'beech': 0xE0BF8E, 'wood': 0xE0BF8E, 'tan': 0xD9C29A, 'beige': 0xD8CBB3,
  'turquoise': 0x45AEB0, 'violet': 0x9C8CC8, 'maroon': 0x9C3B2E, 'dark green': 0x2F6B4F, 'light blue': 0xA9D4E8,
  'dark blue': 0x2F4266, 'light green': 0xBFD8A0, 'hot pink': 0xF09AB8,
};
const FALLBACK_COLOR = 0xE0BF8E;
const _squashed = {};
for (const k in COLORS) _squashed[k.replace(/ /g, '')] = COLORS[k];
const _colorMemo = new Map();

/** Accepts a colour name (case / space / dash / underscore-insensitive), '#rrggbb', '#rgb', a number, a THREE.Color
 *  or an [r,g,b] array (0-1 or 0-255). Unknown input falls back to natural beech. Returns a hex number. */
export function resolveColor(c) {
  if (typeof c === 'number') return Number.isFinite(c) ? (c & 0xffffff) >>> 0 : FALLBACK_COLOR;
  if (typeof c === 'string') {
    let v = _colorMemo.get(c);
    if (v !== undefined) return v;
    const s = c.trim().toLowerCase();
    let m;
    if ((m = /^(?:#|0x)?([0-9a-f]{6})$/.exec(s))) v = parseInt(m[1], 16);
    else if ((m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s))) v = parseInt(m[1] + m[1] + m[2] + m[2] + m[3] + m[3], 16);
    else {
      const k = s.replace(/[\s_\-]+/g, '');
      v = _squashed[k];
      if (v === undefined) v = _squashed[k.replace(/colou?r$/, '')];
      if (v === undefined) v = FALLBACK_COLOR;
    }
    if (_colorMemo.size < 4096) _colorMemo.set(c, v);
    return v;
  }
  if (c && c.isColor) return c.getHex();
  if (Array.isArray(c) && c.length >= 3) {
    const big = c[0] > 1 || c[1] > 1 || c[2] > 1;
    const f = (x) => Math.max(0, Math.min(255, Math.round(big ? x : x * 255)));
    return (f(c[0]) << 16) | (f(c[1]) << 8) | f(c[2]);
  }
  if (c && typeof c === 'object' && 'r' in c && 'g' in c && 'b' in c) return resolveColor([c.r, c.g, c.b]);
  return FALLBACK_COLOR;
}

// ---------------------------------------------------------------------------------------------------------------
// Procedural textures (tileable, generated lazily, one per family). Channels are data, not colour:
//   wood    R long grain (along U)   G end-grain rings   B mottle
//   felt    R fibres                 G fine fibres       B mottle
//   speckle R grains                 G sparse sparkle    B ripples
//   cells   R crack lines            G cell blobs        B soft noise
//   brushed R streaks (along U)      G dimples           B mottle
// ---------------------------------------------------------------------------------------------------------------
function h2(x, y, s) {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}
function vn(x, y, px, py, s) {
  let x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  x0 = ((x0 % px) + px) % px; y0 = ((y0 % py) + py) % py;
  const x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
  const a = h2(x0, y0, s), b = h2(x1, y0, s), c = h2(x0, y1, s), d = h2(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(u, v, px, py, oct, s) {
  let a = 0, amp = 0.5, tot = 0;
  for (let i = 0; i < oct; i++) { a += amp * vn(u * px, v * py, px, py, s + i * 17); tot += amp; amp *= 0.5; px *= 2; py *= 2; }
  return a / tot;
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ridge = (n) => 1 - Math.abs(2 * n - 1);
function worley(u, v, P, s, out) {
  const x = u * P, y = v * P, xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const cx = xi + dx, cy = yi + dy, wx = ((cx % P) + P) % P, wy = ((cy % P) + P) % P;
    const px = cx + 0.15 + 0.7 * h2(wx, wy, s), py = cy + 0.15 + 0.7 * h2(wx, wy, s + 7);
    const d = Math.hypot(px - x, py - y);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  out[0] = f1; out[1] = f2;
}
const TEX_PIXEL = {
  wood(u, v, x, y, o) {
    const wob = (fbm(u, v, 3, 3, 2, 11) - 0.5) * 0.06;
    const vv = v + wob;
    const broad = fbm(u, vv, 2, 12, 3, 21);
    const line = smooth(0.54, 0.74, fbm(u, vv, 3, 44, 2, 31));
    const fine = fbm(u, vv, 8, 180, 2, 41);
    const fl = vn(u * 64, vv * 384, 64, 384, 51);
    const fleck = fl > 0.84 ? (fl - 0.84) / 0.16 : 0;
    o[0] = 0.52 + (broad - 0.5) * 0.36 - line * 0.3 + (fine - 0.5) * 0.18 - fleck * 0.26;
    const yy = v + 0.075 * Math.cos(u * Math.PI * 2) + (fbm(u, v, 3, 3, 2, 61) - 0.5) * 0.07;
    const ph = yy * 10; const fr = ph - Math.floor(ph);
    const ring = fr * fr * fr;
    const ray = vn(u * 150, v * 10, 150, 10, 71); const rayv = ray > 0.78 ? (ray - 0.78) / 0.22 : 0;
    const pore = h2(x, y, 81) > 0.9 ? 1 : 0;
    o[1] = 0.58 - ring * 0.36 + rayv * 0.12 - pore * 0.1 + (fbm(u, v, 6, 6, 2, 91) - 0.5) * 0.12;
    o[2] = 0.5 + (fbm(u, v, 4, 4, 4, 101) - 0.5) * 1.25 + (fbm(u, v, 40, 40, 2, 111) - 0.5) * 0.4;
  },
  felt(u, v, x, y, o) {
    const f1 = ridge(vn(u * 12, v * 96, 12, 96, 1)), f2 = ridge(vn(v * 12, u * 96, 12, 96, 2));
    const f3 = ridge(vn((u + v) * 9, (u - v) * 72, 9, 72, 3)), f4 = ridge(vn((u - v) * 9, (u + v) * 72, 9, 72, 4));
    const m = Math.max(f1, f2, f3, f4), avg = (f1 + f2 + f3 + f4) / 4;
    o[0] = 0.3 + Math.pow(m, 5) * 0.5 + (avg - 0.5) * 0.4 + (h2(x, y, 5) - 0.5) * 0.12;
    const g1 = ridge(vn(u * 30, v * 200, 30, 200, 6)), g2 = ridge(vn(v * 30, u * 200, 30, 200, 7));
    o[1] = 0.3 + Math.pow(Math.max(g1, g2), 4) * 0.6;
    o[2] = 0.5 + (fbm(u, v, 5, 5, 4, 8) - 0.5) * 1.3;
  },
  speckle(u, v, x, y, o) {
    const a = h2(x, y, 1), b = h2(x >> 1, y >> 1, 2), c = h2(x >> 2, y >> 2, 3);
    o[0] = 0.5 + (a - 0.5) * 0.45 + (b - 0.5) * 0.4 + (c - 0.5) * 0.2;
    o[1] = h2(x >> 1, y >> 1, 4);
    const w = v * 7 + 0.13 * Math.sin(u * Math.PI * 4) + (fbm(u, v, 3, 3, 3, 5) - 0.5) * 0.9;
    o[2] = 0.5 + 0.5 * Math.sin(w * Math.PI * 2);
  },
  cells(u, v, x, y, o, tmp) {
    worley(u, v, 6, 3, tmp);
    o[0] = 1 - smooth(0.0, 0.2, tmp[1] - tmp[0]);
    o[1] = Math.min(1, tmp[0] * 1.25);
    o[2] = fbm(u, v, 4, 4, 4, 9);
  },
  brushed(u, v, x, y, o, tmp) {
    o[0] = 0.5 + (fbm(u, v, 2, 200, 3, 1) - 0.5) * 1.3 + (h2(x >> 3, y, 2) - 0.5) * 0.25;
    worley(u, v, 14, 5, tmp);
    o[1] = smooth(0.0, 0.7, tmp[0]);
    o[2] = 0.5 + (fbm(u, v, 4, 4, 4, 6) - 0.5) * 1.2;
  },
};
const _texU = {}; // family -> shared uniform { value: texture }
const _texJobs = [];
let _texPumping = false;
const _now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
// Textures are painted in the background, a few milliseconds at a time, so nothing ever hitches: a family starts
// as neutral grey (no grain) and pops in when it is done — normally well before the first level is on screen.
function texUniform(family) {
  let uni = _texU[family];
  if (uni) return uni;
  const N = family === 'wood' ? 512 : 256;
  const data = new Uint8Array(N * N * 4).fill(128);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 8; tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  _texJobs.push({ fn: TEX_PIXEL[family], N, data, tex, y: 0 });
  pumpTextures();
  return (_texU[family] = { value: tex });
}
function paintRows(job, budgetMs) {
  const { fn, N, data } = job, o = [0, 0, 0], tmp = [0, 0], t0 = _now();
  while (job.y < N) {
    const y = job.y;
    for (let x = 0, i = y * N * 4; x < N; x++, i += 4) {
      fn(x / N, y / N, x, y, o, tmp);
      data[i] = o[0] <= 0 ? 0 : o[0] >= 1 ? 255 : (o[0] * 255) | 0;
      data[i + 1] = o[1] <= 0 ? 0 : o[1] >= 1 ? 255 : (o[1] * 255) | 0;
      data[i + 2] = o[2] <= 0 ? 0 : o[2] >= 1 ? 255 : (o[2] * 255) | 0;
    }
    job.y++;
    if ((y & 7) === 7 && _now() - t0 > budgetMs) return false;
  }
  job.tex.needsUpdate = true;
  return true;
}
function pumpTextures() {
  if (_texPumping) return;
  _texPumping = true;
  const step = () => {
    const job = _texJobs[0];
    if (!job) { _texPumping = false; return; }
    if (paintRows(job, 5)) _texJobs.shift();
    setTimeout(step, 3);
  };
  setTimeout(step, 0);
}
/** Finish painting every procedural texture right now (blocks for a few hundred ms; normally not needed). */
export function finishTextures() {
  for (const f in TEX_PIXEL) texUniform(f);
  while (_texJobs.length) { paintRows(_texJobs[0], Infinity); _texJobs.shift(); }
}
if (typeof setTimeout === 'function') setTimeout(() => { for (const f in TEX_PIXEL) texUniform(f); }, 250);

// ---------------------------------------------------------------------------------------------------------------
// The toy shader: MeshStandard/Physical + an injected block that reads baked "grain space" attributes
//   aGrain  vec3  position in grain space (x runs along the grain) + a per-geometry random offset
//   aGrainN vec3  normal in grain space (triplanar weights)
//   aPeg    vec4  x edge-ness (1 on bevels)  y distance below the top  z bare-wood flag  w grain axis id
// ---------------------------------------------------------------------------------------------------------------
const _time = { value: 0 };
/** Seconds as last passed to updateMaterials (shared art clock). */
export function artTime() { return _time.value; }

const VERT_PARS = /* glsl */`
attribute vec3 aGrain; attribute vec3 aGrainN; attribute vec4 aPeg;
varying vec3 vGrain; varying vec3 vGrainN; varying vec4 vPeg;
`;
const VERT_MAIN = /* glsl */`
vGrain = aGrain; vGrainN = aGrainN; vPeg = aPeg;
`;
const FRAG_PARS = /* glsl */`
uniform sampler2D pegMap; uniform float pegTime;
varying vec3 vGrain; varying vec3 vGrainN; varying vec4 vPeg;
vec3 pegTriW(vec3 n) { vec3 w = abs(n) + 1e-4; w = w * w * w; w = w * w; return w / (w.x + w.y + w.z); }
vec4 pegSample(vec3 p, vec3 w, float s) {
  return texture2D(pegMap, p.zy * s) * w.x + texture2D(pegMap, p.xz * s) * w.y + texture2D(pegMap, p.xy * s) * w.z;
}
// x: grain (end-grain rings on the faces that cut across the grain)  y: mottle
vec2 pegWood(vec3 p, vec3 w, float s) {
  vec4 a = texture2D(pegMap, p.zy * s), b = texture2D(pegMap, p.xz * s), c = texture2D(pegMap, p.xy * s);
  return vec2(a.g * w.x + b.r * w.y + c.r * w.z, a.b * w.x + b.b * w.y + c.b * w.z);
}
vec3 pegPerturb(vec3 pos, vec3 nrm, float h) {
  vec3 sx = dFdx(pos), sy = dFdy(pos);
  vec2 dh = vec2(dFdx(h), dFdy(h));
  vec3 r1 = cross(sy, nrm), r2 = cross(nrm, sx);
  float det = dot(sx, r1);
  vec3 g = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * nrm - g);
}
`;
const FRAG_PRE = /* glsl */`
vec3 pegW = pegTriW(vGrainN);
vec3 pegC = diffuseColor.rgb;
float pegNdV = saturate(dot(normalize(vViewPosition), normal));
float pegFres = pow(1.0 - pegNdV, 3.0);
float pegH = 0.0;
`;
const FRAG_POST = /* glsl */`
normal = pegPerturb(-vViewPosition, normal, pegH);
`;
const BEECH = 'vec3(0.72, 0.50, 0.26)';
const KIND_GLSL = {
  wood: /* glsl */`
    vec2 t = pegWood(vGrain, pegW, 0.36);
    float big = pegSample(vGrain + 5.3, pegW, 0.093).b - 0.5;
    float g = t.x * 2.0 - 1.0;
    float dark = clamp(-g, 0.0, 1.0);
    vec3 c = pegC * (1.0 + g * 0.26 + big * 0.22);
    c = mix(c, c * vec3(0.80, 0.66, 0.50), dark * 0.55);
    c = mix(c, c * 1.12 + 0.02, vPeg.x * 0.5);
    diffuseColor.rgb = c;
    roughnessFactor = clamp(roughnessFactor + g * 0.08, 0.05, 1.0);
    pegH = g * 0.0035;
  `,
  paint: /* glsl */`
    vec2 t = pegWood(vGrain, pegW, 0.36);
    float big = pegSample(vGrain + 5.3, pegW, 0.093).b - 0.5;
    float g = t.x * 2.0 - 1.0, m = t.y * 2.0 - 1.0;
    float bare = vPeg.z;
    vec3 paint = pegC * (1.0 + g * 0.07 + m * 0.05 + big * 0.12);
    float wear = smoothstep(0.42, 0.95, vPeg.x * (0.78 + m * 0.75 + big * 1.1));
    vec3 lum = vec3(dot(pegC, vec3(0.3, 0.55, 0.15)));
    vec3 worn = mix(pegC * 1.25 + 0.06, mix(${BEECH}, lum, 0.25) * 1.05, 0.42) * (1.0 + g * 0.2);
    paint = mix(paint, worn, wear * 0.8 * (1.0 - bare));
    float dark = clamp(-g, 0.0, 1.0);
    vec3 wood = pegC * (1.0 + g * 0.24 + big * 0.2);
    wood = mix(wood, wood * vec3(0.80, 0.66, 0.50), dark * 0.5);
    diffuseColor.rgb = mix(paint, wood, bare);
    roughnessFactor = clamp(roughnessFactor + m * 0.06 - bare * 0.3 - wear * 0.12, 0.05, 1.0);
    pegH = g * mix(0.0016, 0.0035, bare);
  `,
  glass: /* glsl */`
    float f = pow(1.0 - pegNdV, 2.2);
    diffuseColor.rgb = mix(pegC, vec3(1.0), 0.18 + 0.35 * f + 0.25 * vPeg.x);
    diffuseColor.a = opacity * clamp(0.2 + 0.55 * f + 0.45 * vPeg.x, 0.0, 0.96);
    totalEmissiveRadiance += pegC * 0.06;
  `,
  neon: /* glsl */`
    float pulse = 0.93 + 0.07 * sin(pegTime * 4.3 + vGrain.x * 0.9 + vGrain.z * 0.7);
    float l = dot(pegC, vec3(0.2126, 0.7152, 0.0722));
    vec3 sat = clamp(mix(vec3(l), pegC, 1.3), 0.0, 1.0);
    vec3 core = mix(sat, vec3(1.0), clamp(0.5 * vPeg.x + 0.16 * pow(pegNdV, 3.0), 0.0, 0.7));
    totalEmissiveRadiance += core * (0.74 + 0.22 * pegNdV + 0.3 * vPeg.x) * pulse;
    diffuseColor.rgb = sat * 0.25;
  `,
  grass: /* glsl */`
    vec4 t = pegSample(vGrain, pegW, 0.62);
    float big = pegSample(vGrain + 3.1, pegW, 0.11).b - 0.5;
    float flock = t.g * 2.0 - 1.0, fib = t.r * 2.0 - 1.0;
    vec2 hz = (vPeg.w > 0.5 && vPeg.w < 1.5) ? vGrain.yz : vGrain.xz;
    float sc = 0.19 + 0.055 * sin(hz.x * 5.6) + 0.055 * sin(hz.y * 5.6 + 1.3) + 0.02 * sin((hz.x + hz.y) * 13.0);
    float top = 1.0 - smoothstep(sc - 0.012, sc + 0.012, vPeg.y);
    vec3 turf = pegC * (1.0 + flock * 0.3 + fib * 0.12 + big * 0.3);
    turf = mix(turf, turf * vec3(1.15, 1.1, 0.7), smoothstep(0.55, 0.9, t.g) * 0.35);
    vec3 soil = vec3(0.36, 0.21, 0.11) * (1.0 + fib * 0.14 + big * 0.25);
    soil *= 1.0 - 0.25 * smoothstep(sc + 0.12, sc, vPeg.y);
    diffuseColor.rgb = mix(soil, turf, top);
    roughnessFactor = mix(0.82, 1.0, top);
    pegH = mix(fib * 0.001, flock * 0.006, top);
  `,
  lava: /* glsl */`
    float tt = pegTime;
    vec3 lw = vGrain + (pegSample(vGrain + 9.1 + tt * 0.02, pegW, 0.13).rgb - 0.5) * 1.1;
    vec4 a = pegSample(lw + vec3(tt * 0.05, tt * 0.02, tt * 0.035), pegW, 0.2);
    vec4 b = pegSample(lw + vec3(3.7 - tt * 0.04, 1.9 + tt * 0.03, 5.1 - tt * 0.045), pegW, 0.31);
    float heat = a.r * 0.7 + b.r * 0.45 + (1.0 - a.g) * (1.0 - b.g) * 0.5;
    heat += 0.12 * sin(tt * 1.6 + vGrain.x * 0.9 + vGrain.z * 0.7) - 0.1;
    heat = clamp(heat, 0.0, 1.0);
    float glow = smoothstep(0.22, 0.8, heat);
    vec3 crust = pegC * 0.09 * (0.5 + a.b);
    vec3 hot = mix(pegC * vec3(1.0, 0.7, 0.55), vec3(1.0, 0.8, 0.36), smoothstep(0.62, 1.0, heat));
    diffuseColor.rgb = mix(crust, pegC * 0.45, glow);
    totalEmissiveRadiance += hot * (0.1 + glow * 1.0);
    roughnessFactor = mix(0.95, 0.55, glow);
    pegH = -glow * 0.02;
  `,
  ice: /* glsl */`
    vec4 a = pegSample(vGrain, pegW, 0.2);
    float crack = smoothstep(0.5, 0.95, a.r);
    float frost = smoothstep(0.35, 0.8, a.b);
    vec3 base = mix(pegC, vec3(1.0), 0.12);
    diffuseColor.rgb = mix(base, vec3(1.0), clamp(crack * 0.7 + vPeg.x * 0.6 + frost * 0.22, 0.0, 1.0));
    diffuseColor.a = opacity * clamp(0.56 + 0.4 * crack + 0.4 * vPeg.x + 0.3 * pegFres + 0.15 * frost, 0.0, 1.0);
    totalEmissiveRadiance += base * 0.1;
    roughnessFactor = 0.1 + 0.35 * frost;
    pegH = -crack * 0.006;
  `,
  bouncy: /* glsl */`
    float l = dot(pegC, vec3(0.2126, 0.7152, 0.0722));
    vec3 sat = clamp(mix(vec3(l), pegC, 1.4), 0.0, 1.0);
    float m = pegSample(vGrain, pegW, 0.2).b - 0.5;
    diffuseColor.rgb = sat * (1.0 + m * 0.08) + (sat + 0.25) * pegFres * 0.45;
    totalEmissiveRadiance += sat * 0.06;
  `,
  metal: /* glsl */`
    vec2 t = pegWood(vGrain, pegW, 0.3);
    vec4 d = pegSample(vGrain, pegW, 0.45);
    float st = t.x * 2.0 - 1.0;
    diffuseColor.rgb = pegC * (1.0 + st * 0.14 + (d.b - 0.5) * 0.2) + vPeg.x * 0.14;
    roughnessFactor = clamp(roughnessFactor + st * 0.14 - vPeg.x * 0.12, 0.08, 1.0);
    pegH = st * 0.0012 + d.g * 0.0008;
  `,
  fabric: /* glsl */`
    vec4 t = pegSample(vGrain, pegW, 0.55);
    float big = pegSample(vGrain + 2.2, pegW, 0.12).b - 0.5;
    float fib = t.r * 2.0 - 1.0;
    vec3 c = pegC * (1.0 + fib * 0.26 + (t.g - 0.5) * 0.18 + big * 0.22);
    diffuseColor.rgb = c + (pegC * 0.6 + 0.3) * pow(1.0 - pegNdV, 2.2) * 0.4;
    pegH = fib * 0.006;
  `,
  sand: /* glsl */`
    vec4 t = pegSample(vGrain, pegW, 0.55);
    vec4 r = pegSample(vGrain + 1.7, pegW, 0.16);
    float gr = t.r * 2.0 - 1.0;
    float rip = (r.b - 0.5) * (1.0 - smoothstep(0.0, 0.05, vPeg.y));
    diffuseColor.rgb = pegC * (1.0 + gr * 0.2 + rip * 0.2) + step(0.965, t.g) * 0.22;
    pegH = gr * 0.004 + rip * 0.02;
  `,
  water: /* glsl */`
    float tt = pegTime;
    vec4 a = pegSample(vGrain + vec3(tt * 0.045, tt * 0.01, tt * 0.03), pegW, 0.17);
    vec4 b = pegSample(vGrain + vec3(4.1 - tt * 0.035, 2.3, 7.7 + tt * 0.04), pegW, 0.27);
    float ca = clamp(a.r * 0.75 + b.r * 0.75 - 0.25, 0.0, 1.0);
    ca *= ca;
    float deep = a.g * b.g;
    vec3 c = pegC * (0.72 + 0.4 * deep);
    diffuseColor.rgb = mix(c, vec3(1.0), ca * 0.55);
    diffuseColor.a = opacity * clamp(0.7 + 0.28 * ca + 0.25 * pegFres, 0.0, 1.0);
    totalEmissiveRadiance += pegC * 0.1 + ca * 0.1;
    pegH = (a.g + b.g) * 0.012;
  `,
  cloud: /* glsl */`
    float m = pegSample(vGrain, pegW, 0.17).b;
    vec3 base = mix(pegC, vec3(1.0), 0.12);
    diffuseColor.rgb = base * (0.94 + 0.12 * m) * (1.0 + 0.35 * pow(1.0 - pegNdV, 2.0));
    totalEmissiveRadiance += base * 0.07;
  `,
  candy: /* glsl */`
    float s = (vGrain.x + vGrain.y + vGrain.z) * 1.35 + pegTime * 0.1;
    float tri = abs(fract(s) - 0.5) * 2.0;
    float aa = fwidth(s) * 2.0 + 0.004;
    float stripe = smoothstep(0.5 - aa, 0.5 + aa, tri);
    vec3 c = mix(vec3(0.94, 0.88, 0.76), pegC, stripe);
    diffuseColor.rgb = c + pegFres * 0.12;
    totalEmissiveRadiance += c * 0.05;
  `,
};

const KINDS = {
  wood:   { tex: 'wood', physical: true, params: { roughness: 0.46, clearcoat: 0.5, clearcoatRoughness: 0.28 }, color: 0xE0BF8E },
  paint:  { tex: 'wood', params: { roughness: 0.8 }, color: 0xF5EBD7 },
  glass:  { tex: 'wood', params: { roughness: 0.05, transparent: true, depthWrite: false, envMapIntensity: 1.6 }, color: 0xA9D4E8, cast: false },
  neon:   { tex: 'wood', params: { roughness: 0.4 }, color: 0xF09AB8, cast: false },
  grass:  { tex: 'felt', params: { roughness: 1 }, color: 0x7DB05E },
  lava:   { tex: 'cells', params: { roughness: 0.9 }, color: 0xE85A2A, cast: false },
  ice:    { tex: 'cells', params: { roughness: 0.15, transparent: true, envMapIntensity: 1.4 }, color: 0xCFE8F0 },
  bouncy: { tex: 'wood', params: { roughness: 0.27 }, color: 0xE8705A, bevel: 0.16 },
  metal:  { tex: 'brushed', params: { roughness: 0.42, metalness: 0.82 }, color: 0xC9CCD1 },
  fabric: { tex: 'felt', params: { roughness: 1 }, color: 0xC8452F, bevel: 0.1 },
  sand:   { tex: 'speckle', params: { roughness: 1 }, color: 0xE3CD9C },
  water:  { tex: 'cells', params: { roughness: 0.1, transparent: true, depthWrite: false, envMapIntensity: 1.3 }, color: 0x5BA7C9, cast: false },
  cloud:  { tex: 'felt', params: { roughness: 1 }, color: 0xFBF8F1, bevel: 0.3 },
  candy:  { tex: 'wood', physical: true, params: { roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12 }, color: 0xD9583B, bevel: 0.1 },
};

function makeMaterial(kind, hex, opts) {
  const K = KINDS[kind];
  const m = new (K.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ color: hex, ...K.params });
  if (opts) {
    if (opts.vertexColors) m.vertexColors = true;
    if (opts.map) m.map = opts.map;
    if (opts.side !== undefined) m.side = opts.side;
    if (opts.roughness !== undefined) m.roughness = opts.roughness;
    if (opts.opacity !== undefined && opts.opacity < 1) { m.transparent = true; m.opacity = opts.opacity; }
  }
  const texU = texUniform(K.tex);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.pegMap = texU;
    shader.uniforms.pegTime = _time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FRAG_PRE + KIND_GLSL[kind] + FRAG_POST);
  };
  m.customProgramCacheKey = () => 'peg-' + kind;
  m.userData.pegKind = kind;
  return m;
}

const _matCache = new Map();
let _mapIds = 0;
/** Shared toy material. kind: one of MATERIALS. opts: { vertexColors, map, opacity, side, roughness, unique }.
 *  Geometry rendered with it must carry the grain attributes — see toyGeometry / ToyBuilder / the part builders. */
export function toyMaterial(kind = 'paint', color = 0xffffff, opts) {
  if (!KINDS[kind]) kind = 'paint';
  const hex = resolveColor(color);
  if (opts && opts.unique) return makeMaterial(kind, hex, opts);
  let key = kind + '|' + hex;
  if (opts) {
    const mid = opts.map ? (opts.map.userData.pegId || (opts.map.userData.pegId = ++_mapIds)) : 0;
    key += '|' + (opts.vertexColors ? 1 : 0) + '|' + mid + '|' + (opts.opacity ?? 1) + '|' + (opts.side ?? 0) + '|' + (opts.roughness ?? '');
  }
  let m = _matCache.get(key);
  if (!m) { m = makeMaterial(kind, hex, opts); _matCache.set(key, m); }
  return m;
}

/** Call once per frame with the time in seconds: animates lava, water, neon and candy (one shared uniform). */
export function updateMaterials(t) {
  _time.value = Number.isFinite(t) ? t : 0;
}

// ---------------------------------------------------------------------------------------------------------------
// Geometry kit
// ---------------------------------------------------------------------------------------------------------------
const PERM = [[0, 1, 2], [1, 0, 2], [2, 1, 0]]; // grain axis id -> which object axis feeds grain x, y, z
function seedOffset(seed) {
  return [h2(seed, 11, 3) * 37, h2(seed, 23, 5) * 37, h2(seed, 37, 7) * 37];
}
let _seedCounter = 1;

/** Adds the grain attributes to any BufferGeometry (in place) so it can be drawn with toyMaterial.
 *  opts: { axis: 0|1|2 (grain along x|y|z), bare: 0..1, edge: 0..1, seed } */
export function toyGeometry(geo, opts = {}) {
  const axis = opts.axis ?? 1, bare = opts.bare ?? 0, edge = opts.edge ?? 0;
  const off = seedOffset(opts.seed ?? _seedCounter++);
  const pos = geo.attributes.position, nrm = geo.attributes.normal, n = pos.count, pm = PERM[axis];
  const g = new Float32Array(n * 3), gn = new Float32Array(n * 3), pg = new Float32Array(n * 4);
  let top = -Infinity;
  for (let i = 0; i < n; i++) top = Math.max(top, pos.getY(i));
  const P = pos.array, N = nrm.array, edges = opts.edges;
  for (let i = 0; i < n; i++) {
    const i3 = i * 3;
    g[i3] = P[i3 + pm[0]] + off[0]; g[i3 + 1] = P[i3 + pm[1]] + off[1]; g[i3 + 2] = P[i3 + pm[2]] + off[2];
    gn[i3] = N[i3 + pm[0]]; gn[i3 + 1] = N[i3 + pm[1]]; gn[i3 + 2] = N[i3 + pm[2]];
    pg[i * 4] = edges ? edges[i] : edge; pg[i * 4 + 1] = top - P[i3 + 1]; pg[i * 4 + 2] = bare; pg[i * 4 + 3] = axis;
  }
  geo.setAttribute('aGrain', new THREE.BufferAttribute(g, 3));
  geo.setAttribute('aGrainN', new THREE.BufferAttribute(gn, 3));
  geo.setAttribute('aPeg', new THREE.BufferAttribute(pg, 4));
  return geo;
}

class Soup {
  constructor() { this.p = []; this.n = []; this.e = []; this.i = []; }
  v(x, y, z, nx, ny, nz, e) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.e.push(e); return this.e.length - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  tri(a, b, c) { this.i.push(a, b, c); }
  build(opts) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
    geo.setIndex(this.e.length > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1));
    toyGeometry(geo, { ...opts, edges: this.e });
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    return geo;
  }
}

// Maps from prism space (profile in u,v; extrusion along w) into object space — all proper rotations.
const MAP_XY_Z = (u, v, w, o) => { o[0] = u; o[1] = v; o[2] = w; };      // profile in XY, extrude along Z
const MAP_XZ_Y = (u, v, w, o) => { o[0] = u; o[1] = w; o[2] = -v; };     // profile in XZ, extrude along Y
const MAP_ZY_X = (u, v, w, o) => { o[0] = -w; o[1] = v; o[2] = u; };     // profile in ZY, extrude along X
const MAP_ZY_Xb = (u, v, w, o) => { o[0] = w; o[1] = v; o[2] = -u; };    // profile in (-Z)Y, extrude along X

/** Rounded prism: Minkowski sum of an inset polygon prism and a sphere of radius r. Exact normals, any polygon.
 *  poly: [[u,v],...] sharp outline; depth along w; map: prism->object mapping. */
function prismSoup(soup, poly, depth, r, map, arcSeg = 3, capSeg = 3) {
  let P = poly;
  const n = P.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) P = P.slice().reverse();
  const en = [];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    en.push([dy / l, -dx / l]);
  }
  r = Math.min(r, depth * 0.45);
  let Q;
  for (let tries = 0; tries < 10; tries++) {
    Q = [];
    for (let i = 0; i < n; i++) {
      const a = en[(i - 1 + n) % n], b = en[i], k = r / Math.max(1 + a[0] * b[0] + a[1] * b[1], 0.12);
      Q.push([P[i][0] - (a[0] + b[0]) * k, P[i][1] - (a[1] + b[1]) * k]);
    }
    let ok = true;
    for (let i = 0; i < n && ok; i++) {
      const j = (i + 1) % n, ex = P[j][0] - P[i][0], ey = P[j][1] - P[i][1], qx = Q[j][0] - Q[i][0], qy = Q[j][1] - Q[i][1];
      if (ex * qx + ey * qy <= 1e-4 * (ex * ex + ey * ey)) ok = false;
    }
    if (ok) break;
    r *= 0.7;
  }
  // outline template: [qi, offsetX, offsetY, normalX, normalY, edge]
  const items = [];
  for (let i = 0; i < n; i++) {
    const a = en[(i - 1 + n) % n], b = en[i];
    const cr = a[0] * b[1] - a[1] * b[0], dt = a[0] * b[0] + a[1] * b[1];
    const turn = Math.atan2(cr, dt);
    if (turn > 1e-4) {
      const m = Math.max(1, Math.round(turn / (Math.PI / 2) * arcSeg)), a0 = Math.atan2(a[1], a[0]);
      for (let j = 0; j <= m; j++) {
        const ang = a0 + turn * j / m, c = Math.cos(ang), s = Math.sin(ang);
        items.push([i, c, s, c, s, m > 1 ? Math.sin(Math.PI * j / m) : 0]);
      }
    } else if (turn > -1e-4) {
      items.push([i, a[0], a[1], a[0], a[1], 0]);
    } else {
      const k = 1 / Math.max(1 + dt, 0.12), ox = (a[0] + b[0]) * k, oy = (a[1] + b[1]) * k;
      if (turn > -0.6) { const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1; items.push([i, ox, oy, (a[0] + b[0]) / l, (a[1] + b[1]) / l, 0]); }
      else { items.push([i, ox, oy, a[0], a[1], 0]); items.push([i, ox, oy, b[0], b[1], 0]); }
    }
  }
  const N = items.length, hz = depth / 2, o = [0, 0, 0], o2 = [0, 0, 0];
  const rings = [];
  for (let k = 0; k <= capSeg; k++) { const th = -Math.PI / 2 + (Math.PI / 2) * k / capSeg; rings.push([r * Math.cos(th), -(hz - r) + r * Math.sin(th), Math.cos(th), Math.sin(th), Math.sin(Math.PI * k / capSeg)]); }
  for (let k = 0; k <= capSeg; k++) { const th = (Math.PI / 2) * k / capSeg; rings.push([r * Math.cos(th), (hz - r) + r * Math.sin(th), Math.cos(th), Math.sin(th), Math.sin(Math.PI * k / capSeg)]); }
  const base = [];
  for (let k = 0; k < rings.length; k++) {
    const [rho, z, ct, st, ec] = rings[k];
    base.push(soup.e.length);
    for (let j = 0; j < N; j++) {
      const it = items[j], q = Q[it[0]];
      map(q[0] + rho * it[1], q[1] + rho * it[2], z, o);
      map(it[3] * ct, it[4] * ct, st, o2);
      soup.v(o[0], o[1], o[2], o2[0], o2[1], o2[2], Math.max(it[5] * ct, ec));
    }
  }
  for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < N; j++) {
    const j2 = (j + 1) % N;
    soup.quad(base[k] + j, base[k] + j2, base[k + 1] + j2, base[k + 1] + j);
  }
  // caps
  const contour = Q.map((q) => new THREE.Vector2(q[0], q[1]));
  const faces = THREE.ShapeUtils.triangulateShape(contour, []);
  for (const side of [-1, 1]) {
    const b0 = soup.e.length;
    map(0, 0, side, o2);
    for (let i = 0; i < n; i++) { map(Q[i][0], Q[i][1], side * hz, o); soup.v(o[0], o[1], o[2], o2[0], o2[1], o2[2], 0); }
    for (const f of faces) {
      const A = Q[f[0]], B = Q[f[1]], C = Q[f[2]];
      const ccw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
      if (ccw === (side > 0)) soup.tri(b0 + f[0], b0 + f[1], b0 + f[2]); else soup.tri(b0 + f[0], b0 + f[2], b0 + f[1]);
    }
  }
  return soup;
}

/** Lathe: profile rows [rho, y, nRho, nY, edge] from bottom to top, revolved round Y, then scaled by (kx, ky, kz). */
function latheSoup(soup, profile, seg, kx = 1, ky = 1, kz = 1, yOff = 0) {
  const rows = [];
  for (const [rho, y, nr, ny, e] of profile) {
    if (rho < 1e-5) {
      const nn = Math.sign(ny) || 1;
      rows.push({ pole: soup.v(0, y * ky + yOff, 0, 0, nn, 0, e) });
    } else {
      const b = soup.e.length;
      for (let s = 0; s < seg; s++) {
        const ph = (s / seg) * Math.PI * 2, c = Math.cos(ph), sn = Math.sin(ph);
        let nx = nr * c / kx, nyy = ny / ky, nz = nr * sn / kz;
        const l = Math.hypot(nx, nyy, nz) || 1;
        soup.v(rho * c * kx, y * ky + yOff, rho * sn * kz, nx / l, nyy / l, nz / l, e);
      }
      rows.push({ base: b });
    }
  }
  for (let i = 0; i < rows.length - 1; i++) {
    const A = rows[i], B = rows[i + 1];
    for (let s = 0; s < seg; s++) {
      const s2 = (s + 1) % seg;
      if (A.pole !== undefined && B.pole !== undefined) continue;
      if (A.pole !== undefined) soup.tri(A.pole, B.base + s, B.base + s2);
      else if (B.pole !== undefined) soup.tri(A.base + s, B.pole, A.base + s2);
      else soup.quad(A.base + s, B.base + s, B.base + s2, A.base + s2);
    }
  }
  return soup;
}

/** Lathe geometry from a profile of [rho, y] points (bottom to top). Normals are derived from the polyline; pass
 *  `sharp` indices to crease at those rows. Returns a toy geometry. */
export function latheGeometry(points, opts = {}) {
  const seg = opts.segments ?? 32, soup = new Soup();
  latheSoup(soup, smoothProfile(points, opts.sharp), seg, opts.kx ?? 1, 1, opts.kz ?? 1);
  return soup.build({ axis: opts.axis ?? 1, bare: opts.bare ?? 0, seed: opts.seed });
}
/** Bevelled prism from a 2D outline [[u,v],...]. opts: { plane: 'xy' (extrude z) | 'xz' (extrude y) | 'zy' (extrude x),
 *  bevel, axis, bare, seed }. Returns a toy geometry centred on the extrusion axis. */
export function prismGeometry(poly, depth, opts = {}) {
  const soup = new Soup();
  prismSoup(soup, poly, depth, opts.bevel ?? BEVEL, opts.plane === 'xz' ? MAP_XZ_Y : opts.plane === 'zy' ? MAP_ZY_X : MAP_XY_Z, opts.arcSeg ?? 3, opts.capSeg ?? 2);
  return soup.build({ axis: opts.axis ?? 0, bare: opts.bare ?? 0, seed: opts.seed });
}
function smoothProfile(pts, sharp) {
  const out = [], n = pts.length;
  const segN = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; };
  for (let i = 0; i < n; i++) {
    const p = pts[i], e = p[2] ?? 0;
    const nPrev = i > 0 ? segN(pts[i - 1], p) : null, nNext = i < n - 1 ? segN(p, pts[i + 1]) : null;
    if (nPrev && nNext && sharp && sharp.includes(i)) {
      out.push([p[0], p[1], nPrev[0], nPrev[1], e]); out.push([p[0], p[1], nNext[0], nNext[1], e]);
    } else {
      let nx = (nPrev ? nPrev[0] : 0) + (nNext ? nNext[0] : 0), ny = (nPrev ? nPrev[1] : 0) + (nNext ? nNext[1] : 0);
      if (p[0] < 1e-5) { nx = 0; ny = i === 0 ? -1 : 1; if (n > 1 && i === 0 && pts[1][1] < p[1]) ny = 1; if (i === n - 1 && pts[n - 2][1] > p[1]) ny = -1; }
      const l = Math.hypot(nx, ny) || 1;
      out.push([p[0], p[1], nx / l, ny / l, e]);
    }
  }
  return out;
}

function arcRows(out, cx, cy, r, a0, a1, m, edgeAmp = 1, skipFirst = false, skipLast = false) {
  for (let j = skipFirst ? 1 : 0; j <= (skipLast ? m - 1 : m); j++) {
    const a = a0 + (a1 - a0) * j / m, c = Math.cos(a), s = Math.sin(a);
    out.push([cx + r * c, cy + r * s, c, s, Math.sin(Math.PI * j / m) * edgeAmp]);
  }
}

const BEVEL = 0.07;
const roundSegs = (radius) => Math.max(24, Math.min(96, Math.ceil((Math.PI * 2 * radius) / 0.24 / 4) * 4));
function bevelFor(kind, sx, sy, sz) {
  const b = (KINDS[kind] && KINDS[kind].bevel) || BEVEL;
  return Math.max(0.004, Math.min(b, 0.24 * Math.min(sx, sy, sz)));
}

function buildShape(shape, sx, sy, sz, r, seed) {
  const soup = new Soup();
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  let axis = 0;
  switch (shape) {
    case 'ball': {
      const prof = [], m = Math.max(12, Math.round(roundSegs(Math.max(hx, hy, hz)) / 2));
      for (let j = 0; j <= m; j++) { const a = -Math.PI / 2 + Math.PI * j / m; prof.push([j === 0 || j === m ? 0 : Math.cos(a), Math.sin(a), Math.cos(a), Math.sin(a), 0]); }
      latheSoup(soup, prof, roundSegs(Math.max(hx, hz)), hx, hy, hz);
      axis = sx >= sz ? 0 : 2;
      break;
    }
    case 'cylinder': {
      const R = Math.min(hx, hz), rr = Math.min(r, R * 0.45, hy * 0.45), prof = [];
      prof.push([0, -hy, 0, -1, 0], [R - rr, -hy, 0, -1, 0]);
      arcRows(prof, R - rr, -hy + rr, rr, -Math.PI / 2, 0, 3, 1, true, false);
      arcRows(prof, R - rr, hy - rr, rr, 0, Math.PI / 2, 3, 1, false, true);
      prof.push([R - rr, hy, 0, 1, 0], [0, hy, 0, 1, 0]);
      latheSoup(soup, prof, roundSegs(Math.max(hx, hz)), hx / R, 1, hz / R);
      axis = sy >= Math.min(sx, sz) * 0.75 ? 1 : (sx >= sz ? 0 : 2);
      break;
    }
    case 'cone': {
      const R = Math.min(hx, hz);
      let rr = Math.min(r, R * 0.3, hy * 0.3), apex = hy, Ra = R, prof = null;
      for (let it = 0; it < 5; it++) { // grow the sharp cone until its rounded version fills the box
        const L = Math.hypot(apex + hy, Ra), nx = (apex + hy) / L, ny = Ra / L;
        const c0 = nx * Ra + ny * -hy;
        const rhoB = Math.max((c0 - rr - ny * (-hy + rr)) / nx, 0.001), yA = (c0 - rr) / ny;
        const aS = Math.atan2(ny, nx);
        prof = [[0, -hy, 0, -1, 0], [rhoB, -hy, 0, -1, 0]];
        arcRows(prof, rhoB, -hy + rr, rr, -Math.PI / 2, aS, 4, 1, true, false);
        arcRows(prof, 0, yA, rr, aS, Math.PI / 2, 3, 0.7, false, true);
        prof.push([0, yA + rr, 0, 1, 0]);
        const dTop = hy - (yA + rr), dRad = R - (rhoB + rr);
        if (Math.abs(dTop) < 1e-3 && Math.abs(dRad) < 1e-3) break;
        apex += dTop; Ra += dRad;
      }
      latheSoup(soup, prof, roundSegs(Math.max(hx, hz)), hx / R, 1, hz / R);
      axis = 1;
      break;
    }
    case 'wedge': {
      const lip = Math.min(0.14, sy * 0.22), flat = Math.min(0.14, sz * 0.22);
      const poly = [[-hz, -hy], [hz, -hy], [hz, -hy + lip], [-hz + flat, hy], [-hz, hy]];
      prismSoup(soup, poly, sx, Math.min(r, lip * 0.42, flat * 0.42), MAP_ZY_X);
      axis = sx >= sz ? 0 : 2;
      break;
    }
    case 'arch': {
      const a = hx * 0.56, b = Math.min(sy * 0.64, sy - Math.max(0.12, sy * 0.2)), poly = [[-hx, -hy], [-a, -hy]];
      const m = Math.max(14, Math.min(40, Math.round(a * 8)));
      for (let j = 1; j < m; j++) { const ph = Math.PI - Math.PI * j / m; poly.push([a * Math.cos(ph), -hy + b * Math.sin(ph)]); }
      poly.push([a, -hy], [hx, -hy], [hx, hy], [-hx, hy]);
      prismSoup(soup, poly, sz, r, MAP_XY_Z);
      axis = 0;
      break;
    }
    case 'star': {
      // flat axis = thinnest dimension (ties: z, then y)
      let fa = 2; if (sy < sz - 1e-6 && sy <= sx) fa = 1; if (sx < Math.min(sy, sz) - 1e-6) fa = 0;
      const au = fa === 0 ? hz : hx, av = fa === 1 ? hz : hy, depth = fa === 0 ? sx : fa === 1 ? sy : sz;
      const rr = Math.min(r, Math.min(au, av) * 0.16), inner = 0.5;
      const unit = [];
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (let i = 0; i < 10; i++) {
        const ang = Math.PI / 2 + i * Math.PI / 5, rad = i % 2 === 0 ? 1 : inner, px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
        unit.push([px, py]); x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      // stretch the star to fill its box (a touch oversize, because rounding pulls the tips back in)
      let eu = au + rr * 0.95, ev = av + rr * 0.95, cu = 0, cv = 0, poly;
      for (let pass = 0; pass < 3; pass++) {
        poly = unit.map(([px, py]) => [((px - x0) / (x1 - x0) * 2 - 1) * eu + cu, ((py - y0) / (y1 - y0) * 2 - 1) * ev + cv]);
        if (pass === 2) break;
        const probe = prismSoup(new Soup(), poly, depth, rr, MAP_XY_Z, 3, 2).p; // measure, then correct the fit
        let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
        for (let i = 0; i < probe.length; i += 3) { u0 = Math.min(u0, probe[i]); u1 = Math.max(u1, probe[i]); v0 = Math.min(v0, probe[i + 1]); v1 = Math.max(v1, probe[i + 1]); }
        eu *= (2 * au) / (u1 - u0); ev *= (2 * av) / (v1 - v0);
        cu -= (u0 + u1) / 2; cv -= (v0 + v1) / 2;
      }
      prismSoup(soup, poly, depth, rr, fa === 2 ? MAP_XY_Z : fa === 1 ? MAP_XZ_Y : MAP_ZY_Xb, 3, 2);
      axis = fa === 0 ? 2 : 0;
      break;
    }
    case 'ring': {
      let fa = 2; if (sy < sz - 1e-6 && sy <= sx) fa = 1; if (sx < Math.min(sy, sz) - 1e-6) fa = 0;
      const au = fa === 0 ? hz : hx, av = fa === 1 ? hz : hy, th = fa === 0 ? sx : fa === 1 ? sy : sz;
      const a0 = Math.min(au, av), rt = Math.max(0.01, Math.min(th / 2, a0 * 0.3));
      // a round torus, stretched if the box is not square (never self-intersects)
      const Rm = a0 - rt, ku = au / a0, kv = av / a0, map = fa === 2 ? MAP_XY_Z : fa === 1 ? MAP_XZ_Y : MAP_ZY_Xb;
      const U = roundSegs(Math.max(au, av)) + 8, V = 12, o = [0, 0, 0], o2 = [0, 0, 0];
      const b0 = soup.e.length;
      for (let i = 0; i < U; i++) {
        const ph = (i / U) * Math.PI * 2, c = Math.cos(ph), s = Math.sin(ph);
        for (let j = 0; j < V; j++) {
          const t = (j / V) * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t);
          map((Rm + rt * ct) * c * ku, (Rm + rt * ct) * s * kv, rt * st, o);
          let nx = ct * c / ku, ny = ct * s / kv, nz = st; const l = Math.hypot(nx, ny, nz) || 1;
          map(nx / l, ny / l, nz / l, o2);
          soup.v(o[0], o[1], o[2], o2[0], o2[1], o2[2], 0);
        }
      }
      for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
        const i2 = (i + 1) % U, j2 = (j + 1) % V;
        soup.quad(b0 + i * V + j, b0 + i2 * V + j, b0 + i2 * V + j2, b0 + i * V + j2);
      }
      axis = fa === 0 ? 2 : 0;
      break;
    }
    default: { // block
      prismSoup(soup, [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]], sy, r, MAP_XZ_Y);
      axis = (sx >= sz && sx >= sy) ? 0 : (sz >= sy ? 2 : 1);
    }
  }
  return soup.build({ axis, seed });
}

const _geoCache = new Map();
const GEO_VARIANTS = 3, GEO_SWEEP_AT = 2400;
const quant = (v) => { v = Math.abs(+v); if (!Number.isFinite(v)) v = 1; return Math.max(0.04, Math.round(v * 50) / 50); };
function acquireGeometry(shape, sx, sy, sz, kind, variant) {
  const r = bevelFor(kind, sx, sy, sz);
  const key = shape + '|' + sx + '|' + sy + '|' + sz + '|' + Math.round(r * 1000) + '|' + variant;
  let g = _geoCache.get(key);
  if (!g) {
    if (_geoCache.size >= GEO_SWEEP_AT) sweepGeometries();
    let seed = variant * 7919;
    for (let i = 0; i < key.length; i++) seed = (Math.imul(seed, 31) + key.charCodeAt(i)) | 0;
    g = buildShape(shape, sx, sy, sz, r, seed);
    g.userData.pegKey = key; g.userData.refs = 0;
    _geoCache.set(key, g);
  }
  g.userData.refs++;
  return g;
}
function releaseGeometry(g) { if (g && g.userData.pegKey) g.userData.refs--; }
function sweepGeometries() {
  for (const [k, g] of _geoCache) if (g.userData.refs <= 0) { g.dispose(); _geoCache.delete(k); }
}
/** A cached, bevelled part geometry at real size (not ref-counted: for decor / avatars / galleries). */
export function partGeometry(shape, size = [1, 1, 1], kind = 'paint', variant = 0) {
  const g = acquireGeometry(SHAPES.includes(shape) ? shape : 'block', quant(size[0]), quant(size[1]), quant(size[2]), kind, variant);
  g.userData.refs += 1e6; // pinned
  return g;
}

// ---------------------------------------------------------------------------------------------------------------
// Parts API
// ---------------------------------------------------------------------------------------------------------------
let _variantCounter = 0;
const PROMOTE_AFTER = 2; // colour changes before a part gets its own material
function readSize(s, out) {
  if (typeof s === 'number') { out[0] = out[1] = out[2] = quant(s); return out; }
  if (Array.isArray(s) || ArrayBuffer.isView(s)) { out[0] = quant(s[0] ?? 1); out[1] = quant(s[1] ?? s[0] ?? 1); out[2] = quant(s[2] ?? s[0] ?? 1); return out; }
  if (s && typeof s === 'object') { out[0] = quant(s.x ?? 1); out[1] = quant(s.y ?? 1); out[2] = quant(s.z ?? 1); return out; }
  out[0] = out[1] = out[2] = 1; return out;
}
const _sz = [1, 1, 1];
const normKind = (m) => (typeof m === 'string' && KINDS[m = m.trim().toLowerCase()] ? m : 'paint');
const normShape = (s) => (typeof s === 'string' && SHAPES.includes(s = s.trim().toLowerCase()) ? s : 'block');

/** → THREE.Mesh, centred on its origin, built at real size. spec: { shape, size:[x,y,z], color, material, opacity? } */
export function createPartMesh(spec = {}) {
  const material = normKind(spec.material ?? 'paint'), shape = normShape(spec.shape ?? 'block');
  readSize(spec.size ?? 1, _sz);
  const color = spec.color === undefined || spec.color === null ? KINDS[material].color : resolveColor(spec.color);
  const variant = _variantCounter++ % GEO_VARIANTS;
  const opacity = spec.opacity === undefined ? 1 : Math.max(0, Math.min(1, +spec.opacity));
  const mesh = new THREE.Mesh(acquireGeometry(shape, _sz[0], _sz[1], _sz[2], material, variant), partMaterial(material, color, opacity));
  mesh.name = 'part';
  mesh.userData.part = { shape, size: [_sz[0], _sz[1], _sz[2]], color, material, opacity, variant, own: false, changes: 0, autoColor: spec.color === undefined || spec.color === null };
  applyShadowFlags(mesh, material);
  return mesh;
}
function partMaterial(kind, hex, opacity) {
  return opacity < 1 ? toyMaterial(kind, hex, { opacity: Math.round(opacity * 20) / 20 }) : toyMaterial(kind, hex);
}
function applyShadowFlags(mesh, kind) {
  mesh.castShadow = KINDS[kind].cast !== false;
  mesh.receiveShadow = kind !== 'neon' && kind !== 'lava';
}

/** Cheap in-place update; pass only what changed. Colour tweens every frame are fine. */
export function updatePartMesh(mesh, spec = {}) {
  let p = mesh.userData.part;
  if (!p) {
    p = mesh.userData.part = { shape: 'block', size: [1, 1, 1], color: FALLBACK_COLOR, material: 'paint', opacity: 1, variant: 0, own: false, changes: 0, autoColor: false };
  }
  let geoDirty = false, matDirty = false, colorDirty = false;
  if (spec.shape !== undefined) { const s = normShape(spec.shape); if (s !== p.shape) { p.shape = s; geoDirty = true; } }
  if (spec.size !== undefined) {
    readSize(spec.size, _sz);
    if (_sz[0] !== p.size[0] || _sz[1] !== p.size[1] || _sz[2] !== p.size[2]) { p.size[0] = _sz[0]; p.size[1] = _sz[1]; p.size[2] = _sz[2]; geoDirty = true; }
  }
  if (spec.material !== undefined) {
    const k = normKind(spec.material);
    if (k !== p.material) {
      if ((KINDS[k].bevel || BEVEL) !== (KINDS[p.material].bevel || BEVEL)) geoDirty = true;
      if (p.autoColor && spec.color === undefined) p.color = KINDS[k].color;
      p.material = k; matDirty = true;
      applyShadowFlags(mesh, k);
    }
  }
  if (spec.color !== undefined && spec.color !== null) {
    const hex = resolveColor(spec.color);
    p.autoColor = false;
    if (hex !== p.color) { p.color = hex; colorDirty = true; }
  }
  if (spec.opacity !== undefined) {
    const o = Math.max(0, Math.min(1, +spec.opacity));
    if (o !== p.opacity) { p.opacity = o; colorDirty = true; }
  }
  if (geoDirty) {
    const old = mesh.geometry;
    mesh.geometry = acquireGeometry(p.shape, p.size[0], p.size[1], p.size[2], p.material, p.variant);
    releaseGeometry(old);
  }
  if (matDirty) {
    if (p.own) { mesh.material.dispose(); p.own = false; p.changes = 0; }
    mesh.material = partMaterial(p.material, p.color, p.opacity);
  } else if (colorDirty) {
    if (p.own) {
      mesh.material.color.setHex(p.color);
      if (mesh.material.opacity !== p.opacity) { mesh.material.opacity = p.opacity; }
    } else if (++p.changes > PROMOTE_AFTER) {
      // this part keeps changing colour: give it a private material and from now on just overwrite the uniform
      const m = toyMaterial(p.material, p.color, { unique: true });
      m.transparent = p.opacity < 1 || !!KINDS[p.material].params.transparent;
      m.opacity = p.opacity;
      mesh.material = m; p.own = true;
    } else {
      mesh.material = partMaterial(p.material, p.color, p.opacity);
    }
    if (p.own && p.opacity < 1 && !mesh.material.transparent) { mesh.material.transparent = true; mesh.material.needsUpdate = true; }
  }
  return mesh;
}

/** Optional: call when a part is removed for good, so its geometry / private material can be reclaimed. */
export function disposePartMesh(mesh) {
  const p = mesh && mesh.userData && mesh.userData.part;
  if (!p) return;
  releaseGeometry(mesh.geometry);
  if (p.own) mesh.material.dispose();
  p.own = false;
}

/** The default colour a material gets when a part is created without one. */
export function defaultColorFor(material) { return KINDS[normKind(material)].color; }

// ---------------------------------------------------------------------------------------------------------------
// ToyBuilder — merge many little wooden pieces into ONE vertex-coloured mesh (decor, hats, hair …)
// ---------------------------------------------------------------------------------------------------------------
const _m4 = new THREE.Matrix4(), _n3 = new THREE.Matrix3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();
export class ToyBuilder {
  constructor() { this.parts = []; this.count = 0; this.icount = 0; }
  /** geo: a toy geometry (has aGrain). opts: { pos:[x,y,z], rot:[x,y,z], scale: n|[x,y,z], color, bare, matrix } */
  add(geo, opts = {}) {
    if (!geo.attributes.aGrain) toyGeometry(geo, { axis: opts.axis ?? 1 });
    const m = new THREE.Matrix4();
    if (opts.matrix) m.copy(opts.matrix);
    else {
      const p = opts.pos || [0, 0, 0], r = opts.rot || [0, 0, 0], s = opts.scale ?? 1;
      _v.set(p[0], p[1], p[2]); _q.setFromEuler(_e.set(r[0], r[1], r[2]));
      if (typeof s === 'number') _s.set(s, s, s); else _s.set(s[0], s[1], s[2]);
      m.compose(_v, _q, _s);
    }
    this.parts.push({ geo, m, color: resolveColor(opts.color ?? 0xffffff), bare: opts.bare, grainScale: opts.grainScale ?? 1 });
    this.count += geo.attributes.position.count;
    this.icount += geo.index ? geo.index.count : geo.attributes.position.count;
    return this;
  }
  geometry() {
    const n = this.count, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const g = new Float32Array(n * 3), gn = new Float32Array(n * 3), pg = new Float32Array(n * 4);
    const idx = n > 65535 ? new Uint32Array(this.icount) : new Uint16Array(this.icount);
    let vo = 0, io = 0;
    for (const part of this.parts) {
      const a = part.geo.attributes, c = a.position.count;
      _n3.getNormalMatrix(part.m);
      _c.setHex(part.color);
      const flip = part.m.determinant() < 0;
      for (let i = 0; i < c; i++) {
        _v.fromBufferAttribute(a.position, i).applyMatrix4(part.m);
        pos[(vo + i) * 3] = _v.x; pos[(vo + i) * 3 + 1] = _v.y; pos[(vo + i) * 3 + 2] = _v.z;
        _v.fromBufferAttribute(a.normal, i).applyMatrix3(_n3).normalize();
        nrm[(vo + i) * 3] = _v.x; nrm[(vo + i) * 3 + 1] = _v.y; nrm[(vo + i) * 3 + 2] = _v.z;
        col[(vo + i) * 3] = _c.r; col[(vo + i) * 3 + 1] = _c.g; col[(vo + i) * 3 + 2] = _c.b;
      }
      const gs = part.grainScale;
      const ga = a.aGrain.array, gna = a.aGrainN.array, pga = a.aPeg.array;
      for (let i = 0; i < c * 3; i++) { g[vo * 3 + i] = ga[i] * gs; gn[vo * 3 + i] = gna[i]; }
      for (let i = 0; i < c; i++) {
        pg[(vo + i) * 4] = pga[i * 4]; pg[(vo + i) * 4 + 1] = pga[i * 4 + 1];
        pg[(vo + i) * 4 + 2] = part.bare !== undefined ? part.bare : pga[i * 4 + 2]; pg[(vo + i) * 4 + 3] = pga[i * 4 + 3];
      }
      if (part.geo.index) {
        const ia = part.geo.index.array;
        if (flip) for (let i = 0; i < ia.length; i += 3) { idx[io++] = ia[i] + vo; idx[io++] = ia[i + 2] + vo; idx[io++] = ia[i + 1] + vo; }
        else for (let i = 0; i < ia.length; i++) idx[io++] = ia[i] + vo;
      } else {
        if (flip) for (let i = 0; i < c; i += 3) { idx[io++] = vo + i; idx[io++] = vo + i + 2; idx[io++] = vo + i + 1; }
        else for (let i = 0; i < c; i++) idx[io++] = vo + i;
      }
      vo += c;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aGrain', new THREE.BufferAttribute(g, 3));
    geo.setAttribute('aGrainN', new THREE.BufferAttribute(gn, 3));
    geo.setAttribute('aPeg', new THREE.BufferAttribute(pg, 4));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    return geo;
  }
  /** → Mesh with the shared vertex-coloured paint material (one draw call). */
  mesh(kind = 'paint', opts) {
    const mesh = new THREE.Mesh(this.geometry(), toyMaterial(kind, 0xffffff, { vertexColors: true, ...(opts || {}) }));
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }
}

/** Merge static part meshes (as made by createPartMesh, already positioned) into one mesh per material kind.
 *  Handy for big static levels: 1500 parts become a handful of draw calls. Returns an array of meshes. */
export function mergeParts(meshes) {
  const groups = new Map();
  for (const mesh of meshes) {
    const p = mesh.userData.part; if (!p) continue;
    mesh.updateMatrixWorld(true);
    const key = p.material + '|' + (p.opacity < 1 ? p.opacity : 1);
    let b = groups.get(key);
    if (!b) groups.set(key, (b = { builder: new ToyBuilder(), kind: p.material, opacity: p.opacity }));
    b.builder.add(mesh.geometry, { matrix: mesh.matrixWorld, color: p.color });
  }
  const out = [];
  for (const b of groups.values()) {
    const mesh = b.builder.mesh(b.kind, b.opacity < 1 ? { opacity: b.opacity } : undefined);
    applyShadowFlags(mesh, b.kind);
    mesh.name = 'parts:' + b.kind;
    out.push(mesh);
  }
  return out;
}

let _warm = null;
/** Compile every toy shader variant ahead of time (asynchronously where the browser allows), so the first lava
 *  block or the first hat never causes a hitch. world.js calls this from sky.apply(); calling it again is free. */
export function prewarm(renderer, scene, camera) {
  if (!renderer || !scene || _warm === renderer) return;
  _warm = renderer;
  try {
    const g = new THREE.Group();
    const geo = partGeometry('block', [1, 1, 1]);
    for (const k of MATERIALS) { const m = new THREE.Mesh(geo, toyMaterial(k, KINDS[k].color)); applyShadowFlags(m, k); g.add(m); }
    const vc = new ToyBuilder().add(geo, { color: 0xffffff }).geometry();
    const px = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); px.colorSpace = THREE.SRGBColorSpace; px.needsUpdate = true;
    const uvGeo = toyGeometry(new THREE.PlaneGeometry(1, 1));
    const extra = [
      [vc, toyMaterial('paint', 0xffffff, { vertexColors: true })], [vc, toyMaterial('fabric', 0xffffff, { vertexColors: true })],
      [vc, toyMaterial('cloud', 0xffffff, { vertexColors: true })], [vc, toyMaterial('bouncy', 0xffffff, { vertexColors: true })],
      [vc, toyMaterial('fabric', 0xffffff, { side: THREE.DoubleSide })], [uvGeo, toyMaterial('paint', 0xffffff, { map: px, unique: true })],
    ];
    for (const [ge, ma] of extra) { const m = new THREE.Mesh(ge, ma); m.castShadow = m.receiveShadow = true; g.add(m); }
    const cam = camera || new THREE.PerspectiveCamera();
    const done = () => { vc.dispose(); uvGeo.dispose(); px.dispose(); };
    if (renderer.compileAsync) renderer.compileAsync(g, cam, scene).then(done, done);
    else { renderer.compile(g, cam, scene); done(); }
  } catch (err) { /* purely an optimisation */ }
}

/** Internal counters for the gallery / stress test. */
export function partStats() {
  return { geometries: _geoCache.size, materials: _matCache.size, textures: Object.keys(_texU).length };
}
