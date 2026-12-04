// Pegtown world dressing — layered-paper skies, the play table far below, and turned-wood decor.
//
// createSky(preset) → { group, apply(scene, renderer), update(t, cameraPosition, focus?), dispose(), preset, sun, hemi }
//   apply() sets scene.background / fog / environment, adds the lights (inside `group`) and — if a renderer is passed —
//   turns on soft shadows and neutral tone mapping so the milk-paint palette stays true. Everything in the sky is drawn
//   "at infinity" (depth = far plane), so it never clips whatever the camera far distance is.
//   update() drifts the clouds, twinkles stars, and keeps the sun's shadow box centred on `focus` (or the camera).
// buildDecor(kind, opts) → Group with base at y=0 (one merged draw call for most kinds). opts: { color, scale, seed, text }
// createTable(opts) → Group: plank table + felt play-mat + giant toys + paper hills. opts: { y = -40, props = true }
import * as THREE from 'three';
import { ToyBuilder, partGeometry, latheGeometry, prismGeometry, toyMaterial, toyGeometry, resolveColor, artTime, prewarm } from './parts.js';

const lin = (hex) => new THREE.Color(resolveColor(hex));
function rng(seed) { let s = (seed | 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }

// ---------------------------------------------------------------------------------------------------------------
// Sky presets
// ---------------------------------------------------------------------------------------------------------------
export const SKY_PRESETS = ['day', 'sunset', 'night', 'space', 'candy', 'storm'];
const SKY = {
  day: {
    top: '#3F93C4', mid: '#7FC0E0', hor: '#E6F0E2', fog: '#DCE7E0', fogNear: 70, fogFar: 400, bands: 9,
    sunDir: [0.5, 0.74, 0.44], sunColor: '#FFF0D6', sunI: 2.7, glow: 0.55, glowColor: '#FFF2C2',
    hemiSky: '#CFE6FF', hemiGround: '#D9B98C', hemiI: 0.85, fill: '#BFD6FF', fillI: 0.3,
    exposure: 1.0, env: 0.5, body: 'sun', bodyColors: ['#FFE08A', '#FFF1BE', '#F7C65A'], bodyDir: [0.6, 0.58, 0.53],
    clouds: { main: '#FFFFFF', shade: '#CFE0EA', tint: '#F3F8FA', n: 9, size: 1 },
  },
  sunset: {
    top: '#5E5593', mid: '#E28F86', hor: '#F8CB73', fog: '#EDB58C', fogNear: 55, fogFar: 360, bands: 9,
    sunDir: [0.74, 0.3, -0.38], sunColor: '#FFB36B', sunI: 2.9, glow: 1.0, glowColor: '#FFC27A',
    hemiSky: '#D0A8D8', hemiGround: '#B5693F', hemiI: 0.62, fill: '#8F7BD6', fillI: 0.4,
    exposure: 1.0, env: 0.45, body: 'bigsun', bodyColors: ['#FF9A4A', '#FFC56B', '#F26B3A'], bodyDir: [0.86, 0.1, -0.44],
    clouds: { main: '#F6B58E', shade: '#B56F8E', tint: '#FBD9A8', n: 8, size: 1.1 },
  },
  night: {
    top: '#101736', mid: '#252D5E', hor: '#4B4A80', fog: '#2A2F58', fogNear: 50, fogFar: 340, bands: 8,
    sunDir: [-0.42, 0.72, 0.5], sunColor: '#B9CBFF', sunI: 1.25, glow: 0.35, glowColor: '#9FB4FF',
    hemiSky: '#46559C', hemiGround: '#D08C4A', hemiI: 0.8, fill: '#FFB56B', fillI: 0.42, fillDir: [0.5, 0.25, -0.6],
    exposure: 1.18, env: 0.42, body: 'moon', bodyColors: ['#FFF4D6', '#EAD9A8'], bodyDir: [-0.5, 0.52, 0.6], stars: 560, weather: 'fireflies',
    clouds: { main: '#3D477F', shade: '#232A56', tint: '#56619C', n: 6, size: 1 },
  },
  space: {
    top: '#06051A', mid: '#161038', hor: '#2C1D57', fog: '#110D2A', fogNear: 90, fogFar: 520, bands: 7,
    sunDir: [0.55, 0.62, 0.5], sunColor: '#FFFFFF', sunI: 2.6, glow: 0.25, glowColor: '#C9B8FF',
    hemiSky: '#6C66C8', hemiGround: '#4A2F78', hemiI: 0.6, fill: '#57D0D0', fillI: 0.3, fillDir: [-0.6, 0.1, -0.5],
    exposure: 1.05, env: 0.4, body: 'planets', stars: 1300, nebula: 1,
    clouds: null,
  },
  candy: {
    top: '#B79FD6', mid: '#F4B6CC', hor: '#FDE7C4', fog: '#F7D5D8', fogNear: 65, fogFar: 380, bands: 9,
    sunDir: [-0.45, 0.78, 0.42], sunColor: '#FFF2E2', sunI: 2.4, glow: 0.6, glowColor: '#FFE3B8',
    hemiSky: '#FFDDEE', hemiGround: '#F0BFC4', hemiI: 0.95, fill: '#C9B8FF', fillI: 0.3,
    exposure: 1.0, env: 0.5, body: 'lolly', bodyColors: ['#FFF6E8', '#F09AB8', '#FFD98A'], bodyDir: [-0.55, 0.55, 0.5],
    clouds: { main: '#FFF4F7', shade: '#F3A9C4', tint: '#FFDCE8', n: 10, size: 1.1 },
  },
  storm: {
    top: '#2A303C', mid: '#454F5E', hor: '#77828D', fog: '#5E6975', fogNear: 35, fogFar: 240, bands: 8,
    sunDir: [0.3, 0.8, 0.5], sunColor: '#C9D6EA', sunI: 1.25, glow: 0.2, glowColor: '#AEBBD0',
    hemiSky: '#8F9DB2', hemiGround: '#55504F', hemiI: 0.78, fill: '#6F86B8', fillI: 0.3,
    exposure: 0.98, env: 0.35, body: null, lightning: 1, weather: 'rain',
    clouds: { main: '#4C5564', shade: '#2C323D', tint: '#647084', n: 13, size: 1.55, low: 1 },
  },
};

const SKY_VERT = /* glsl */`
attribute vec4 color; varying vec4 vColor; varying vec3 vDir;
void main() {
  vColor = color; vDir = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * wp.xyz, 1.0);
  gl_Position = p.xyww;
}`;
const PAPER_FRAG = /* glsl */`
uniform vec3 tint; uniform float opacity; varying vec4 vColor;
void main() {
  gl_FragColor = vec4(vColor.rgb * tint, vColor.a * opacity);
  #include <colorspace_fragment>
}`;
const DOME_FRAG = /* glsl */`
uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cHor; uniform vec3 cLow; uniform vec3 cSun; uniform vec3 sunDir;
uniform float glow; uniform float bands; uniform float flash; uniform float nebula; uniform float time;
varying vec3 vDir;
vec3 grad(float h) { vec3 c = mix(cHor, cMid, smoothstep(0.0, 0.22, h)); return mix(c, cTop, smoothstep(0.18, 0.7, h)); }
void main() {
  vec3 d = normalize(vDir);
  float az = atan(d.z, d.x);
  float e = asin(clamp(d.y, -1.0, 1.0)) / 1.5708;
  float wav = (0.34 * sin(az * 3.0 + e * 7.0) + 0.2 * sin(az * 7.0 - e * 11.0 + 1.7) + 0.08 * sin(az * 16.0 + e * 5.0)) * (1.0 - e * e);
  float y = e * bands + wav;
  float bi = floor(y), bf = fract(y);
  vec3 col = grad(clamp((bi + 0.5) / bands, 0.0, 1.0));
  col *= 1.0 - 0.06 * smoothstep(0.7, 1.0, bf);
  col += 0.025 * (1.0 - smoothstep(0.0, 0.07, bf));
  if (nebula > 0.0) {
    float n = sin(az * 2.0 + e * 5.0 + 0.6) * 0.5 + 0.5;
    float band = exp(-pow((e - 0.42 - 0.14 * sin(az * 1.5)) * 4.2, 2.0));
    col += (vec3(0.30, 0.10, 0.42) * n + vec3(0.04, 0.24, 0.30) * (1.0 - n)) * band * 0.5 * nebula;
  }
  col = mix(col, cLow, smoothstep(0.0, -0.16, e));
  float sd = max(dot(d, sunDir), 0.0);
  col += cSun * (pow(sd, 48.0) * 0.45 + pow(sd, 7.0) * 0.16) * glow;
  col += flash;
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  col *= 1.0 + grain * 0.022;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;
const STAR_VERT = /* glsl */`
attribute vec3 aStar; attribute vec3 color; uniform float time; uniform float px; varying vec3 vColor; varying float vTw;
void main() {
  vColor = color;
  vTw = 0.62 + 0.38 * sin(time * aStar.y + aStar.z);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * wp.xyz, 1.0);
  gl_Position = p.xyww;
  gl_PointSize = aStar.x * px * (0.8 + 0.2 * vTw);
}`;
const STAR_FRAG = /* glsl */`
varying vec3 vColor; varying float vTw;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = length(p) + abs(p.x * p.y) * 9.0;
  float a = smoothstep(0.5, 0.12, d) * vTw;
  gl_FragColor = vec4(vColor, a);
  #include <colorspace_fragment>
}`;

// Flat "cut paper" geometry: 2D shapes with RGBA vertex colours, drawn in the order they are added.
class Paper {
  constructor() { this.p = []; this.c = []; this.m = null; this._v = new THREE.Vector3(); }
  frame(m) { this.m = m; return this; }
  _pt(x, y) {
    if (this.m) { this._v.set(x, y, 0).applyMatrix4(this.m); this.p.push(this._v.x, this._v.y, this._v.z); } else this.p.push(x, y, 0);
  }
  tri(ax, ay, bx, by, cx, cy, col, a = 1) {
    this._pt(ax, ay); this._pt(bx, by); this._pt(cx, cy);
    for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b, a);
    return this;
  }
  ellipse(cx, cy, rx, ry, col, a = 1, seg = 26, wob = 0, ph = 0) {
    let px = 0, py = 0;
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * Math.PI * 2, k = 1 + wob * Math.sin(t * 5 + ph) + wob * 0.6 * Math.sin(t * 3 + ph * 2);
      const x = cx + Math.cos(t) * rx * k, y = cy + Math.sin(t) * ry * k;
      if (i > 0) this.tri(cx, cy, px, py, x, y, col, a);
      px = x; py = y;
    }
    return this;
  }
  circle(cx, cy, r, col, a = 1, seg = 26, wob = 0, ph = 0) { return this.ellipse(cx, cy, r, r, col, a, seg, wob, ph); }
  quad(ax, ay, bx, by, cx, cy, dx, dy, col, a = 1) { this.tri(ax, ay, bx, by, cx, cy, col, a); this.tri(ax, ay, cx, cy, dx, dy, col, a); return this; }
  arcBand(cx, cy, r0, r1, a0, a1, col, a = 1, seg = 24, ky = 1) {
    for (let i = 0; i < seg; i++) {
      const t0 = a0 + (a1 - a0) * i / seg, t1 = a0 + (a1 - a0) * (i + 1) / seg;
      this.quad(cx + Math.cos(t0) * r0, cy + Math.sin(t0) * r0 * ky, cx + Math.cos(t0) * r1, cy + Math.sin(t0) * r1 * ky,
        cx + Math.cos(t1) * r1, cy + Math.sin(t1) * r1 * ky, cx + Math.cos(t1) * r0, cy + Math.sin(t1) * r0 * ky, col, a);
    }
    return this;
  }
  // a disc cut into horizontal stripes
  striped(cx, cy, r, cols, rows = 22, wobble = 0.5) {
    for (let j = 0; j < rows; j++) {
      const y0 = -r + 2 * r * j / rows, y1 = -r + 2 * r * (j + 1) / rows;
      const w0 = Math.sqrt(Math.max(0, r * r - y0 * y0)), w1 = Math.sqrt(Math.max(0, r * r - y1 * y1));
      const band = Math.floor((j / rows) * cols.length * 1.999 + wobble * Math.sin(j * 1.3)) % cols.length;
      this.quad(cx - w0, cy + y0, cx + w0, cy + y0, cx + w1, cy + y1, cx - w1, cy + y1, cols[Math.abs(band)]);
    }
    return this;
  }
  cloud(cx, cy, s, cols, seed) {
    const r = rng(seed), n = 4 + Math.floor(r() * 3), w = s * (2.2 + r() * 1.6);
    const bumps = [];
    for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); bumps.push([(t - 0.5) * w, s * (0.55 + 0.75 * Math.sin(Math.PI * (0.12 + 0.76 * t)) * (0.7 + r() * 0.5))]); }
    const layer = (ox, oy, k, col) => {
      for (const [bx, br] of bumps) this.circle(cx + ox + bx * k, cy + oy + br * 0.45 * k, br * k, col, 1, 20);
      this.quad(cx + ox - w * 0.5 * k, cy + oy - s * 0.02, cx + ox + w * 0.5 * k, cy + oy - s * 0.02, cx + ox + w * 0.5 * k, cy + oy + s * 0.5 * k, cx + ox - w * 0.5 * k, cy + oy + s * 0.5 * k, col);
      this.circle(cx + ox - w * 0.5 * k, cy + oy + s * 0.24 * k, s * 0.26 * k, col, 1, 14);
      this.circle(cx + ox + w * 0.5 * k, cy + oy + s * 0.24 * k, s * 0.26 * k, col, 1, 14);
    };
    layer(s * 0.16, -s * 0.16, 1.04, cols[1]);
    layer(0, 0, 1, cols[0]);
    layer(-s * 0.05, -s * 0.03, 0.62, cols[2]);
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 4));
    return g;
  }
}
function paperMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(1, 1, 1) }, opacity: { value: 1 } },
    vertexShader: SKY_VERT, fragmentShader: PAPER_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
  });
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _o = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _qt = new THREE.Quaternion(), _sc = new THREE.Vector3();
function skyFrame(az, el, R, scale = 1, roll = 0) {
  _p.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).multiplyScalar(R);
  const m = new THREE.Matrix4().lookAt(_p, _o, _up); // z axis points away from the centre
  if (roll) m.multiply(_m.makeRotationZ(roll));
  m.scale(_sc.set(scale, scale, scale)).setPosition(_p);
  return m;
}

const _envCache = {};
function envTexture(name, P) {
  if (_envCache[name]) return _envCache[name];
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, P.top); g.addColorStop(0.3, P.mid); g.addColorStop(0.5, P.hor); g.addColorStop(0.56, P.fog); g.addColorStop(1, P.hemiGround);
  x.fillStyle = g; x.fillRect(0, 0, 256, 128);
  const d = new THREE.Vector3(...P.sunDir).normalize();
  const u = Math.atan2(d.z, d.x) / (Math.PI * 2) + 0.5, v = Math.asin(d.y) / Math.PI + 0.5;
  for (const off of [-256, 0, 256]) {
    const sx = u * 256 + off, sy = (1 - v) * 128, rg = x.createRadialGradient(sx, sy, 0, sx, sy, 46);
    rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.25, P.sunColor); rg.addColorStop(1, 'rgba(255,255,255,0)');
    x.globalAlpha = Math.min(1, P.sunI / 2.6); x.fillStyle = rg; x.fillRect(sx - 46, sy - 46, 92, 92); x.globalAlpha = 1;
  }
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  return (_envCache[name] = t);
}

export function createSky(preset = 'day') {
  const name = SKY[preset] ? preset : 'day', P = SKY[name];
  const group = new THREE.Group(); group.name = 'sky:' + name;
  const disposables = [];
  const sunDir = new THREE.Vector3(...P.sunDir).normalize();
  const time = { value: 0 };

  // --- lights
  const hemi = new THREE.HemisphereLight(lin(P.hemiSky), lin(P.hemiGround), P.hemiI);
  const sun = new THREE.DirectionalLight(lin(P.sunColor), P.sunI);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const SH = 46;
  Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 300 });
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2.5;
  sun.position.copy(sunDir).multiplyScalar(120);
  const fill = new THREE.DirectionalLight(lin(P.fill), P.fillI);
  if (P.fillDir) fill.position.set(...P.fillDir).normalize().multiplyScalar(60);
  else fill.position.set(-sunDir.x, 0.35, -sunDir.z).normalize().multiplyScalar(60);
  const fillOffset = fill.position.clone();
  group.add(hemi, sun, sun.target, fill, fill.target);

  // --- dome
  const celestial = new THREE.Group(); celestial.name = 'celestial';
  group.add(celestial);
  const domeU = {
    cTop: { value: lin(P.top) }, cMid: { value: lin(P.mid) }, cHor: { value: lin(P.hor) }, cLow: { value: lin(P.fog) },
    cSun: { value: lin(P.glowColor) }, sunDir: { value: (P.bodyDir ? new THREE.Vector3(...P.bodyDir).normalize() : sunDir.clone()) },
    glow: { value: P.glow }, bands: { value: P.bands }, flash: { value: 0 }, nebula: { value: P.nebula || 0 }, time,
  };
  const domeGeo = new THREE.IcosahedronGeometry(50, 4);
  const dome = new THREE.Mesh(domeGeo, new THREE.ShaderMaterial({
    uniforms: domeU, vertexShader: SKY_VERT.replace('attribute vec4 color;', '').replace('vColor = color;', ''), fragmentShader: DOME_FRAG,
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, transparent: true,
  }));
  dome.frustumCulled = false; dome.renderOrder = -1000;
  celestial.add(dome); disposables.push(domeGeo, dome.material);

  const addPaper = (paper, order, parent = celestial) => {
    const geo = paper.geometry(), mat = paperMaterial(), mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = order; parent.add(mesh); disposables.push(geo, mat);
    return mesh;
  };

  // --- stars
  let stars = null;
  if (P.stars) {
    const r = rng(77), n = P.stars, pos = new Float32Array(n * 3), aS = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const tints = [lin('#FFFFFF'), lin('#FFE9B0'), lin('#BFD4FF'), lin('#FFC8D8')];
    for (let i = 0; i < n; i++) {
      const y = 0.02 + r() * 0.98, a = r() * Math.PI * 2, h = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(a) * h * 50; pos[i * 3 + 1] = y * 50; pos[i * 3 + 2] = Math.sin(a) * h * 50;
      const big = r() < 0.08;
      aS[i * 3] = big ? 7 + r() * 5 : 2 + r() * 3.2; aS[i * 3 + 1] = 0.6 + r() * 2.4; aS[i * 3 + 2] = r() * 6.28;
      const c = tints[r() < 0.6 ? 0 : 1 + Math.floor(r() * 3)];
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aStar', new THREE.BufferAttribute(aS, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    stars = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { time, px: { value: 1 } }, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
      transparent: true, depthWrite: false, fog: false, toneMapped: false,
    }));
    stars.frustumCulled = false; stars.renderOrder = -990;
    celestial.add(stars); disposables.push(g, stars.material);
  }

  // --- sun / moon / planets
  const bodyDir = P.bodyDir ? new THREE.Vector3(...P.bodyDir).normalize() : sunDir;
  const bodyAz = Math.atan2(bodyDir.z, bodyDir.x), bodyEl = Math.asin(bodyDir.y);
  let spinner = null;
  const bc = (P.bodyColors || []).map(lin);
  if (P.body === 'sun') {
    const rays = new Paper();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, w = 0.15, r0 = 1.25, r1 = i % 2 ? 1.75 : 2.1;
      rays.tri(Math.cos(a - w) * r0, Math.sin(a - w) * r0, Math.cos(a + w) * r0, Math.sin(a + w) * r0, Math.cos(a) * r1, Math.sin(a) * r1, bc[2]);
    }
    spinner = addPaper(rays, -980);
    spinner.matrixAutoUpdate = false;
    spinner.userData.base = skyFrame(bodyAz, bodyEl, 50, 3.6);
    const disc = new Paper().frame(skyFrame(bodyAz, bodyEl, 50, 3.6));
    disc.circle(0, 0, 1.42, bc[1], 0.35, 36).circle(0.05, -0.05, 1.06, bc[2], 1, 36, 0.012).circle(0, 0, 1, bc[0], 1, 36, 0.012).circle(-0.2, 0.22, 0.5, bc[1], 0.55, 24, 0.03);
    addPaper(disc, -979);
  } else if (P.body === 'bigsun') {
    const disc = new Paper().frame(skyFrame(bodyAz, bodyEl, 50, 7.5));
    disc.circle(0, 0, 1.5, bc[1], 0.22, 40).circle(0, 0, 1.22, bc[1], 0.3, 40).circle(0, 0, 1, bc[0], 1, 40, 0.01).circle(0, 0.05, 0.74, bc[1], 0.6, 32, 0.02);
    for (let i = 0; i < 4; i++) disc.quad(-1.3 + i * 0.1, -0.2 - i * 0.2, 1.3 - i * 0.1, -0.2 - i * 0.2, 1.3 - i * 0.1, -0.26 - i * 0.2, -1.3 + i * 0.1, -0.26 - i * 0.2, bc[2], 0.55);
    addPaper(disc, -979);
  } else if (P.body === 'moon') {
    const moon = new Paper().frame(skyFrame(bodyAz, bodyEl, 50, 4.2, -0.5));
    moon.circle(0, 0, 1.5, bc[0], 0.1, 36).circle(0, 0, 1.22, bc[0], 0.12, 36);
    const seg = 28, d = 0.52, r2 = 0.9;
    const xi = (1 - r2 * r2 + d * d) / (2 * d), yi = Math.sqrt(Math.max(0, 1 - xi * xi));
    const a0 = Math.atan2(yi, xi), b0 = Math.atan2(yi, xi - d);
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg, t1 = (i + 1) / seg;
      const A0 = a0 + (2 * Math.PI - 2 * a0) * t0, A1 = a0 + (2 * Math.PI - 2 * a0) * t1;
      const B0 = b0 + (2 * Math.PI - 2 * b0) * t0, B1 = b0 + (2 * Math.PI - 2 * b0) * t1;
      moon.quad(Math.cos(A0), Math.sin(A0), d + r2 * Math.cos(B0), r2 * Math.sin(B0), d + r2 * Math.cos(B1), r2 * Math.sin(B1), Math.cos(A1), Math.sin(A1), bc[0]);
    }
    moon.circle(-0.62, 0.3, 0.12, bc[1], 0.8, 14).circle(-0.5, -0.38, 0.09, bc[1], 0.8, 12).circle(-0.8, -0.05, 0.06, bc[1], 0.8, 10);
    addPaper(moon, -979);
  } else if (P.body === 'lolly') {
    const swirl = new Paper();
    const A = 10, Rn = 7;
    for (let i = 0; i < A; i++) for (let j = 0; j < Rn; j++) {
      const r0 = j / Rn, r1 = (j + 1) / Rn, tw = 1.9;
      const a00 = (i / A) * 6.2832 + r0 * tw, a10 = ((i + 1) / A) * 6.2832 + r0 * tw, a01 = (i / A) * 6.2832 + r1 * tw, a11 = ((i + 1) / A) * 6.2832 + r1 * tw;
      swirl.quad(Math.cos(a00) * r0, Math.sin(a00) * r0, Math.cos(a10) * r0, Math.sin(a10) * r0, Math.cos(a11) * r1, Math.sin(a11) * r1, Math.cos(a01) * r1, Math.sin(a01) * r1, bc[i % 2]);
    }
    const halo = new Paper().frame(skyFrame(bodyAz, bodyEl, 50, 4.2));
    halo.circle(0, 0, 1.5, bc[2], 0.25, 36).circle(0, 0, 1.12, bc[2], 1, 36, 0.01);
    addPaper(halo, -980);
    spinner = addPaper(swirl, -979);
    spinner.matrixAutoUpdate = false;
    spinner.userData.base = skyFrame(bodyAz, bodyEl, 50, 4.2);
    spinner.userData.speed = 0.12;
  } else if (P.body === 'planets') {
    const pl = new Paper();
    // a far sun
    pl.frame(skyFrame(bodyAz, bodyEl, 50, 1.5)).circle(0, 0, 2.2, lin('#C9B8FF'), 0.14, 30).circle(0, 0, 1.4, lin('#FFFFFF'), 0.25, 30).circle(0, 0, 1, lin('#FFF6DC'), 1, 30);
    // ringed giant
    pl.frame(skyFrame(-1.75, 0.36, 50, 6.5, 0.38));
    const ringC = lin('#F3DD8E'), ringD = lin('#C98A4B');
    pl.arcBand(0, 0, 1.45, 2.05, 0, Math.PI, ringC, 1, 30, 0.3).arcBand(0, 0, 1.3, 1.42, 0, Math.PI, ringD, 1, 30, 0.3);
    pl.striped(0, 0, 1, [lin('#E79A85'), lin('#F4C39E'), lin('#D9788E'), lin('#F2C4BE')], 26, 0.7);
    pl.arcBand(0, 0, 1.45, 2.05, Math.PI, Math.PI * 2, ringC, 1, 30, 0.3).arcBand(0, 0, 1.3, 1.42, Math.PI, Math.PI * 2, ringD, 1, 30, 0.3);
    // teal striped world
    pl.frame(skyFrame(0.5, 0.24, 50, 3.4, -0.3)).striped(0, 0, 1, [lin('#45AEB0'), lin('#BCE0CC'), lin('#3F8F8C')], 18, 0.4).circle(0.36, 0.3, 0.2, lin('#EAF7F0'), 0.5, 16);
    // cratered moon
    pl.frame(skyFrame(2.6, 0.34, 50, 2.6)).circle(0.06, -0.06, 1.03, lin('#8C8B88'), 1, 30).circle(0, 0, 1, lin('#D8CBB3'), 1, 30, 0.01)
      .circle(-0.35, 0.3, 0.24, lin('#B9AE99'), 1, 14).circle(0.3, -0.2, 0.32, lin('#B9AE99'), 1, 16).circle(0.25, 0.48, 0.13, lin('#B9AE99'), 1, 12).circle(-0.3, -0.5, 0.15, lin('#B9AE99'), 1, 12);
    // little plum planet
    pl.frame(skyFrame(-0.75, 0.52, 50, 1.5)).striped(0, 0, 1, [lin('#7A4B7A'), lin('#B9A3D0')], 10, 0.3);
    // a paper comet
    pl.frame(skyFrame(-2.75, 0.3, 50, 1.0, 0.6)).tri(0, 0.32, 0, -0.32, -4.2, 0, lin('#FFE9B0'), 0.5).circle(0, 0, 0.42, lin('#FFF6DC'), 1, 16);
    addPaper(pl, -979);
  }

  // --- paper clouds: two rings drifting at different speeds
  const cloudRings = [];
  if (P.clouds) {
    const C = P.clouds, r = rng(name.length * 131 + 7);
    const hor = lin(P.hor);
    for (let ring = 0; ring < 2; ring++) {
      const paper = new Paper(), n = ring === 0 ? C.n : Math.ceil(C.n * 0.9);
      const haze = ring === 0 ? 0.55 : 0.0;
      const cols = [lin(C.main).lerp(hor, haze), lin(C.shade).lerp(hor, haze), lin(C.tint).lerp(hor, haze)];
      for (let i = 0; i < n; i++) {
        const az = (i / n) * Math.PI * 2 + r() * 0.5;
        const el = ring === 0 ? 0.07 + r() * 0.1 : (C.low ? 0.14 + r() * 0.3 : 0.17 + r() * 0.36);
        const s = (ring === 0 ? 1.5 + r() * 1.2 : 2.6 + r() * 2.4) * C.size;
        paper.frame(skyFrame(az, el, 50, s)).cloud(0, 0, 1, cols, Math.floor(r() * 9999) + 1);
      }
      const mesh = addPaper(paper, -970 + ring);
      mesh.userData.speed = (ring === 0 ? 0.0035 : 0.008) * (C.low ? 2.2 : 1);
      cloudRings.push(mesh);
    }
  }

  // --- weather near the camera: rain for the storm, fireflies at night (one draw call)
  let weather = null;
  if (P.weather) {
    const rain = P.weather === 'rain', n = rain ? 520 : 70;
    const pos = new Float32Array(n * 12), seed = new Float32Array(n * 12), idx = new Uint16Array(n * 6), r = rng(991);
    for (let i = 0; i < n; i++) {
      const a = r(), b = r(), c = r();
      for (let k = 0; k < 4; k++) {
        pos.set([k === 0 || k === 3 ? -0.5 : 0.5, k < 2 ? -0.5 : 0.5, 0], (i * 4 + k) * 3);
        seed.set([a, b, c], (i * 4 + k) * 3);
      }
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: {
        time, uCam: { value: new THREE.Vector3() }, uBox: { value: rain ? new THREE.Vector3(46, 30, 46) : new THREE.Vector3(34, 9, 34) },
        uVel: { value: rain ? new THREE.Vector3(2.2, -30, 1.0) : new THREE.Vector3(0.12, 0.05, 0.08) }, uSize: { value: rain ? new THREE.Vector2(0.035, 1.3) : new THREE.Vector2(0.26, 0.26) },
        uColor: { value: lin(rain ? '#C9D6EA' : '#FFD98A') }, uOpacity: { value: rain ? 0.34 : 0.95 }, uWob: { value: rain ? 0 : 1 },
      },
      vertexShader: /* glsl */`
        attribute vec3 aSeed; uniform float time; uniform vec3 uCam; uniform vec3 uBox; uniform vec3 uVel; uniform vec2 uSize; uniform float uWob;
        varying vec2 vUv; varying float vA;
        void main() {
          vec3 p = aSeed * uBox + uVel * time * (0.8 + 0.4 * aSeed.z);
          p += uWob * vec3(sin(time * (0.5 + aSeed.x) + aSeed.y * 40.0), sin(time * (0.4 + aSeed.y) + aSeed.z * 40.0) * 0.6, cos(time * (0.45 + aSeed.z) + aSeed.x * 40.0)) * 1.4;
          p = mod(p - uCam, uBox) - uBox * 0.5 + uCam;
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = mix(normalize(-uVel), vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), uWob);
          p += right * position.x * uSize.x + up * position.y * uSize.y;
          vUv = position.xy * 2.0;
          vA = mix(1.0, 0.35 + 0.65 * pow(0.5 + 0.5 * sin(time * (1.0 + aSeed.x * 2.0) + aSeed.y * 30.0), 3.0), uWob);
          vec3 d = abs(p - uCam) / (uBox * 0.5);
          vA *= 1.0 - smoothstep(0.75, 1.0, max(d.x, d.z));
          vA *= mix(1.0, smoothstep(3.0, 8.0, length(p - uCam)), uWob);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; uniform float uOpacity; uniform float uWob; varying vec2 vUv; varying float vA;
        void main() {
          float r = length(vUv);
          float a = mix(1.0 - smoothstep(0.6, 1.0, abs(vUv.x)), pow(1.0 - smoothstep(0.0, 1.0, r), 2.0), uWob) * uOpacity * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor * (1.0 + 0.4 * uWob), a);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, blending: rain ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    weather = new THREE.Mesh(g, m); weather.frustumCulled = false; weather.renderOrder = 15; weather.name = 'weather';
    group.add(weather); disposables.push(g, m);
  }

  const fogColor = lin(P.fog);
  let appliedScene = null;
  const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _c = new THREE.Vector3();
  _r.crossVectors(_up, sunDir).normalize(); _u.crossVectors(sunDir, _r).normalize();
  const texel = (SH * 2) / 2048;
  let flashT = -10, nextFlash = 4;

  const api = {
    group, preset: name, sun, hemi, fill, sunDirection: sunDir.clone(), fogColor,
    apply(scene, renderer) {
      if (scene) {
        scene.background = fogColor;
        scene.fog = new THREE.Fog(fogColor.getHex(), P.fogNear, P.fogFar);
        scene.environment = envTexture(name, P);
        scene.environmentIntensity = P.env;
        if (group.parent !== scene) scene.add(group);
        appliedScene = scene;
      }
      if (renderer) {
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        renderer.toneMapping = THREE.NeutralToneMapping;
        renderer.toneMappingExposure = P.exposure;
        if (stars) stars.material.uniforms.px.value = renderer.getPixelRatio();
        if (scene) prewarm(renderer, scene);
      }
      return api;
    },
    update(t = 0, cameraPosition, focus) {
      time.value = t;
      for (const m of cloudRings) m.rotation.y = t * m.userData.speed;
      if (spinner) { _m.makeRotationZ(t * (spinner.userData.speed ?? 0.05)); spinner.matrix.multiplyMatrices(spinner.userData.base, _m); spinner.matrixWorldNeedsUpdate = true; }
      if (weather && cameraPosition) weather.material.uniforms.uCam.value.copy(cameraPosition);
      const f = focus || cameraPosition;
      if (f) {
        const x = Math.round(f.dot(_r) / texel) * texel, y = Math.round(f.dot(_u) / texel) * texel, z = f.dot(sunDir);
        _c.set(0, 0, 0).addScaledVector(_r, x).addScaledVector(_u, y).addScaledVector(sunDir, z);
        sun.target.position.copy(_c);
        sun.position.copy(_c).addScaledVector(sunDir, 140);
        fill.target.position.copy(_c);
        fill.position.copy(_c).add(fillOffset);
      }
      if (P.lightning) {
        if (t > nextFlash) { flashT = t; nextFlash = t + 5 + ((Math.sin(t * 12.9898) * 43758.5453) % 1 + 1) % 1 * 7; }
        const a = t - flashT;
        const fl = a < 0.5 ? Math.max(0, Math.exp(-a * 9) * (0.6 + 0.4 * Math.sin(a * 60))) : 0;
        domeU.flash.value = fl * 0.35;
        hemi.intensity = P.hemiI + fl * 2.2;
      }
    },
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d.dispose();
      sun.shadow.dispose?.();
      if (appliedScene && appliedScene.environment === _envCache[name]) { /* cached env textures are kept */ }
    },
  };
  return api;
}

// ---------------------------------------------------------------------------------------------------------------
// Decor — turned and cut wooden toys. Everything merges into one vertex-coloured mesh (plus the odd moving bit).
// ---------------------------------------------------------------------------------------------------------------
export const DECOR_KINDS = ['tree', 'pine', 'flower', 'bush', 'cloud', 'flag', 'signpost', 'crate', 'lantern', 'fence', 'mushroom', 'rock', 'cactus', 'snowman', 'rocket', 'turret', 'windmill'];
const BEECH = 0xE0BF8E;
const blk = (b, size, pos, color, o) => b.add(partGeometry('block', size), { pos, color, ...o });
const cyl = (b, d, h, pos, color, o) => b.add(partGeometry('cylinder', [d, h, d]), { pos, color, ...o });
const ball = (b, d, pos, color, o) => b.add(partGeometry('ball', [d, d, d]), { pos, color, ...o });
const cone = (b, d, h, pos, color, o) => b.add(partGeometry('cone', [d, h, d]), { pos, color, ...o });
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
function tone(c, k) { // lighter (k>0) or darker (k<0) shade of a colour
  const h = resolveColor(c), t = k < 0 ? 0 : 255, a = Math.abs(k), f = (v) => Math.round(v + (t - v) * a);
  return (f((h >> 16) & 255) << 16) | (f((h >> 8) & 255) << 8) | f(h & 255);
}
function spin(mesh, speed, axis = 'z', sway = 0) {
  // self-animating child: keeps turning without anyone having to call an update function
  mesh.onBeforeRender = function () {
    const t = artTime() || performance.now() / 1000;
    this.rotation[axis] = sway ? Math.sin(t * speed) * sway : t * speed;
    this.updateMatrix();
    if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
  };
  return mesh;
}
function textPlane(text, w, h, bg = '#F5EBD7', fg = '#2B2A33') {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = '#C8452F'; x.lineWidth = 10; x.setLineDash([26, 14]); x.lineCap = 'round';
  x.strokeRect(22, 22, c.width - 44, c.height - 44);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  const lines = String(text).split('\n').slice(0, 3);
  let fs = Math.min(c.height * 0.52 / lines.length, 120);
  const font = (s) => `800 ${s}px ui-rounded, "Arial Rounded MT Bold", "Avenir Next", "Trebuchet MS", system-ui, sans-serif`;
  x.font = font(fs);
  const widest = Math.max(...lines.map((l) => x.measureText(l).width), 1);
  if (widest > c.width - 110) { fs *= (c.width - 110) / widest; x.font = font(fs); }
  lines.forEach((l, i) => x.fillText(l, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * fs * 1.08 + fs * 0.04));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const geo = toyGeometry(new THREE.PlaneGeometry(w, h), { axis: 0 });
  const mesh = new THREE.Mesh(geo, toyMaterial('paint', 0xffffff, { map: t, unique: true }));
  mesh.receiveShadow = true;
  return mesh;
}

const DECOR = {
  tree(g, o, r) {
    const b = new ToyBuilder();
    const [g1, g2] = pick(r, [['sage', 'pistachio'], ['leaf', 'pistachio'], ['sage', 'leaf'], ['moss', 'leaf'], ['pine', 'sage']]);
    const c1 = o.color ?? g1, c2 = o.color ? tone(o.color, 0.22) : g2;
    cyl(b, 1.5, 0.22, [0, 0.11, 0], BEECH, { bare: 1 });
    cyl(b, 0.5, 2.0, [0, 1.2, 0], BEECH, { bare: 1 });
    ball(b, 2.7, [0, 3.2, 0], c1);
    ball(b, 1.7, [0.95, 2.6, 0.35], c2);
    ball(b, 1.5, [-0.85, 2.75, -0.4], c2);
    ball(b, 1.3, [0.1, 4.25, 0.2], c2);
    ball(b, 0.34, [0.7, 3.9, 0.95], 'barn red'); ball(b, 0.34, [-0.95, 3.2, 0.85], 'barn red'); ball(b, 0.34, [1.25, 3.0, 0.9], 'barn red');
    g.add(b.mesh()); return { height: 5, radius: 1.4 };
  },
  pine(g, o, r) {
    const b = new ToyBuilder(), c = o.color ?? pick(r, ['forest', 'pine', 'moss']);
    cyl(b, 1.4, 0.22, [0, 0.11, 0], BEECH, { bare: 1 });
    cyl(b, 0.46, 1.4, [0, 0.9, 0], BEECH, { bare: 1 });
    cone(b, 2.7, 1.9, [0, 2.2, 0], c); cone(b, 2.15, 1.7, [0, 3.2, 0], c); cone(b, 1.55, 1.6, [0, 4.2, 0], c);
    ball(b, 0.36, [0, 5.12, 0], 'mustard');
    g.add(b.mesh()); return { height: 5.3, radius: 1.3 };
  },
  flower(g, o, r) {
    const b = new ToyBuilder(), c = o.color ?? pick(r, ['clay pink', 'barn red', 'mustard', 'lilac', 'robin blue', 'cream', 'bubblegum']);
    cyl(b, 0.6, 0.14, [0, 0.07, 0], BEECH, { bare: 1 });
    cyl(b, 0.14, 1.1, [0, 0.65, 0], 'leaf');
    ball(b, 0.4, [0.24, 0.5, 0], 'leaf', { scale: [1.3, 0.35, 0.7], rot: [0, 0, 0.5] });
    ball(b, 0.4, [-0.24, 0.72, 0], 'leaf', { scale: [1.3, 0.35, 0.7], rot: [0, 0, -0.5] });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ball(b, 0.46, [Math.cos(a) * 0.36, 1.3, Math.sin(a) * 0.36], c, { scale: [1, 0.5, 1] }); }
    ball(b, 0.44, [0, 1.36, 0], c === 0xE2A72E || c === 'mustard' ? 'cocoa' : 'mustard', { scale: [1, 0.7, 1] });
    g.add(b.mesh()); return { height: 1.6, radius: 0.6 };
  },
  bush(g, o, r) {
    const b = new ToyBuilder(), c = o.color ?? pick(r, ['sage', 'leaf', 'moss']);
    ball(b, 1.6, [0, 0.62, 0], c, { scale: [1, 0.85, 1] }); ball(b, 1.2, [0.8, 0.45, 0.2], tone(c, 0.14), { scale: [1, 0.85, 1] }); ball(b, 1.1, [-0.75, 0.42, -0.1], tone(c, -0.16), { scale: [1, 0.85, 1] });
    ball(b, 0.9, [0.1, 0.4, 0.75], tone(c, 0.3), { scale: [1, 0.85, 1] });
    for (let i = 0; i < 5; i++) ball(b, 0.2, [Math.cos(i * 2.2) * 0.6, 0.95 + 0.25 * Math.sin(i * 3.1), Math.sin(i * 2.2) * 0.6], 'clay pink');
    g.add(b.mesh()); return { height: 1.4, radius: 1.2 };
  },
  cloud(g, o, r) {
    const b = new ToyBuilder(), c = o.color ?? 'snow';
    ball(b, 2.2, [0, 0.95, 0], c, { scale: [1, 0.8, 0.8] }); ball(b, 1.7, [1.35, 0.72, 0.1], c, { scale: [1, 0.8, 0.8] }); ball(b, 1.5, [-1.3, 0.66, -0.05], c, { scale: [1, 0.8, 0.8] });
    ball(b, 1.2, [2.3, 0.5, 0], c, { scale: [1, 0.8, 0.8] }); ball(b, 1.1, [-2.2, 0.48, 0.05], c, { scale: [1, 0.8, 0.8] }); ball(b, 1.4, [0.6, 1.5, -0.1], c, { scale: [1, 0.8, 0.8] });
    const m = b.mesh('cloud'); g.add(m); return { height: 2.2, radius: 2.8 };
  },
  flag(g, o) {
    const b = new ToyBuilder(), c = o.color ?? 'barn red';
    cyl(b, 1.1, 0.22, [0, 0.11, 0], BEECH, { bare: 1 });
    cyl(b, 0.2, 4.2, [0, 2.3, 0], BEECH, { bare: 1 });
    ball(b, 0.42, [0, 4.55, 0], 'mustard');
    g.add(b.mesh());
    const fb = new ToyBuilder();
    fb.add(prismGeometry([[0, -0.6], [1.9, -0.42], [1.4, 0], [1.9, 0.42], [0, 0.6]], 0.07, { bevel: 0.03 }), { pos: [0.1, 0, 0], color: c });
    fb.add(partGeometry('star', [0.5, 0.5, 0.11]), { pos: [0.62, 0, 0], color: 'cream' });
    const flag = fb.mesh('fabric'); flag.position.set(0, 3.72, 0);
    g.add(spin(flag, 1.7, 'y', 0.22));
    return { height: 4.8, radius: 0.55 };
  },
  signpost(g, o) {
    const b = new ToyBuilder(), c = o.color ?? 'cream';
    blk(b, [0.26, 2.0, 0.26], [0, 1.0, 0], BEECH, { bare: 1 });
    blk(b, [2.4, 1.2, 0.2], [0, 2.1, 0.12], c);
    cone(b, 0.34, 0.26, [0, 2.12, 0], 'barn red');
    g.add(b.mesh());
    const front = textPlane(o.text ?? 'Pegtown', 2.2, 1.0, '#' + new THREE.Color(resolveColor(c)).getHexString());
    front.position.set(0, 2.1, 0.225); g.add(front);
    return { height: 2.8, radius: 1.2 };
  },
  crate(g, o) {
    const b = new ToyBuilder(), s = 1.6, c = o.color ?? 'toffee';
    blk(b, [s - 0.12, s - 0.12, s - 0.12], [0, s / 2, 0], BEECH, { bare: 1 });
    const t = 0.18, h = s / 2;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) blk(b, [t, s, t], [sx * (h - t / 2), h, sz * (h - t / 2)], c);
    for (const y of [t / 2, s - t / 2]) for (const sgn of [-1, 1]) { blk(b, [s, t, t], [0, y, sgn * (h - t / 2)], c); blk(b, [t, t, s], [sgn * (h - t / 2), y, 0], c); }
    for (const sgn of [-1, 1]) { blk(b, [t * 0.9, s * 1.22, 0.08], [0, h, sgn * (h - 0.03)], c, { rot: [0, 0, sgn * 0.785] }); blk(b, [0.08, s * 1.22, t * 0.9], [sgn * (h - 0.03), h, 0], c, { rot: [sgn * 0.785, 0, 0] }); }
    g.add(b.mesh()); return { height: s, radius: 1.1 };
  },
  lantern(g, o) {
    const b = new ToyBuilder(), c = o.color ?? 'ink';
    cyl(b, 1.0, 0.2, [0, 0.1, 0], c); cyl(b, 0.2, 2.1, [0, 1.2, 0], c);
    cyl(b, 0.8, 0.14, [0, 2.3, 0], c);
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) blk(b, [0.08, 0.8, 0.08], [x * 0.3, 2.75, z * 0.3], c);
    cone(b, 1.0, 0.5, [0, 3.38, 0], c); ball(b, 0.2, [0, 3.7, 0], 'mustard');
    g.add(b.mesh());
    const glow = new THREE.Mesh(partGeometry('cylinder', [0.5, 0.74, 0.5]), toyMaterial('neon', o.glow ?? 'honey'));
    glow.position.y = 2.75; g.add(glow);
    return { height: 3.8, radius: 0.5 };
  },
  fence(g, o) {
    const b = new ToyBuilder(), c = o.color ?? 'cream';
    for (const y of [0.42, 0.95]) blk(b, [3.0, 0.14, 0.1], [0, y, -0.06], BEECH, { bare: 1 });
    for (let i = 0; i < 6; i++) {
      const x = -1.25 + i * 0.5;
      blk(b, [0.34, 1.15, 0.12], [x, 0.575, 0.03], c);
      cone(b, 0.34, 0.3, [x, 1.3, 0.03], c, { scale: [1, 1, 0.36] });
    }
    g.add(b.mesh()); return { height: 1.45, radius: 1.5 };
  },
  mushroom(g, o) {
    const b = new ToyBuilder(), c = o.color ?? 'barn red';
    b.add(latheGeometry([[0, 0], [0.34, 0], [0.4, 0.08], [0.33, 0.45], [0.27, 0.9], [0, 0.9]], { segments: 22 }), { color: 'cream' });
    b.add(latheGeometry([[0, 0.72], [0.74, 0.72], [0.88, 0.8], [0.86, 0.98], [0.7, 1.26], [0.42, 1.45], [0, 1.52]], { segments: 26 }), { color: c });
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, rr = 0.25 + (i % 3) * 0.2, y = 1.5 - rr * rr * 0.62;
      ball(b, 0.26, [Math.cos(a) * rr, y - 0.02, Math.sin(a) * rr], 'snow', { scale: [1, 0.45, 1], rot: [Math.sin(a) * rr * 0.9, 0, -Math.cos(a) * rr * 0.9] });
    }
    g.add(b.mesh()); return { height: 1.55, radius: 0.9 };
  },
  rock(g, o, r) {
    const b = new ToyBuilder(), c = o.color ?? 'stone';
    ball(b, 1.7, [0, 0.52, 0], c, { scale: [1, 0.66, 0.85], rot: [0.1, r() * 3, 0.15] });
    ball(b, 1.1, [0.8, 0.36, 0.3], 'pebble', { scale: [1, 0.68, 0.9], rot: [0.2, r() * 3, -0.1] });
    ball(b, 0.7, [-0.7, 0.24, 0.45], 'oatmeal', { scale: [1, 0.7, 0.9], rot: [0, r() * 3, 0.2] });
    ball(b, 0.5, [0.05, 1.02, 0.05], 'moss', { scale: [1.5, 0.3, 1.2] });
    g.add(b.mesh()); return { height: 1.15, radius: 1.2 };
  },
  cactus(g, o) {
    const b = new ToyBuilder(), c = o.color ?? 'sage';
    b.add(latheGeometry([[0, 0], [0.5, 0], [0.62, 0.5], [0.66, 0.62], [0.6, 0.66], [0, 0.66]], { segments: 22 }), { color: 'terracotta' });
    const col = (rad, h) => latheGeometry([[0, 0], [rad * 0.9, 0], [rad, 0.1], [rad, h - rad], [rad * 0.86, h - rad * 0.45], [rad * 0.5, h - rad * 0.1], [0, h]], { segments: 18 });
    b.add(col(0.38, 2.3), { pos: [0, 0.6, 0], color: c });
    cyl(b, 0.34, 0.6, [0.55, 1.5, 0], c, { rot: [0, 0, Math.PI / 2] }); b.add(col(0.2, 0.95), { pos: [0.82, 1.42, 0], color: c });
    cyl(b, 0.3, 0.5, [-0.5, 1.95, 0], c, { rot: [0, 0, Math.PI / 2] }); b.add(col(0.18, 0.7), { pos: [-0.74, 1.88, 0], color: c });
    for (let i = 0; i < 12; i++) { const a = i * 1.9, y = 0.9 + (i * 0.37) % 1.7; ball(b, 0.09, [Math.cos(a) * 0.38, y, Math.sin(a) * 0.38], 'cream'); }
    ball(b, 0.34, [0, 2.95, 0], 'clay pink', { scale: [1, 0.6, 1] }); ball(b, 0.16, [0, 3.05, 0], 'mustard');
    g.add(b.mesh()); return { height: 3.1, radius: 1.0 };
  },
  snowman(g, o) {
    const b = new ToyBuilder(), c = o.color ?? 'barn red';
    ball(b, 1.7, [0, 0.8, 0], 'snow', { scale: [1, 0.94, 1] }); ball(b, 1.25, [0, 1.95, 0], 'snow'); ball(b, 0.95, [0, 2.85, 0], 'snow');
    cone(b, 0.2, 0.5, [0, 2.84, 0.6], 'pumpkin', { rot: [Math.PI / 2, 0, 0] });
    for (const x of [-0.19, 0.19]) ball(b, 0.13, [x, 2.98, 0.42], 'ink');
    for (let i = 0; i < 5; i++) ball(b, 0.07, [(i - 2) * 0.09, 2.68 - Math.cos((i - 2) * 0.6) * 0.07 + 0.04, 0.44 - Math.abs(i - 2) * 0.012], 'ink');
    for (const y of [1.75, 2.05, 2.3]) ball(b, 0.15, [0, y, Math.sqrt(Math.max(0.01, 0.39 - (y - 1.95) * (y - 1.95))) + 0.0], 'ink');
    b.add(partGeometry('ring', [1.1, 0.3, 1.1]), { pos: [0, 2.42, 0], color: c });
    blk(b, [0.26, 0.7, 0.1], [0.3, 2.1, 0.5], c, { rot: [0.25, 0, -0.18] });
    cyl(b, 0.98, 0.1, [0, 3.28, 0], 'ink'); cyl(b, 0.62, 0.6, [0, 3.6, 0], 'ink'); cyl(b, 0.65, 0.14, [0, 3.42, 0], c);
    for (const s of [-1, 1]) cyl(b, 0.09, 0.9, [s * 0.95, 2.2, 0], 'cocoa', { rot: [0, 0, s * -1.0] });
    g.add(b.mesh()); return { height: 3.9, radius: 0.9 };
  },
  rocket(g, o) {
    const b = new ToyBuilder(), c = o.color ?? 'barn red';
    b.add(latheGeometry([[0, 0.8], [0.5, 0.8], [0.72, 1.3], [0.8, 2.2], [0.76, 3.1], [0.62, 3.7], [0, 3.7]], { segments: 26 }), { color: 'cream' });
    b.add(latheGeometry([[0, 3.62], [0.63, 3.62], [0.52, 4.1], [0.3, 4.55], [0.1, 4.8], [0, 4.84]], { segments: 26 }), { color: c });
    b.add(latheGeometry([[0, 0.45], [0.5, 0.45], [0.44, 0.84], [0, 0.84]], { segments: 20 }), { color: 'ink' });
    cyl(b, 1.64, 0.2, [0, 1.75, 0], c, { scale: [1, 1, 1] });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      b.add(partGeometry('wedge', [0.16, 1.5, 0.9]), { pos: [Math.sin(a) * 1.0, 0.75, Math.cos(a) * 1.0], rot: [0, a, 0], color: c });
    }
    b.add(partGeometry('ring', [0.8, 0.8, 0.2]), { pos: [0, 2.6, 0.74], color: 'mustard' });
    cyl(b, 0.52, 0.1, [0, 2.6, 0.75], 'robin blue', { rot: [Math.PI / 2, 0, 0] });
    g.add(b.mesh()); return { height: 4.85, radius: 1.3 };
  },
  turret(g, o) {
    const b = new ToyBuilder(), c = o.color ?? 'oatmeal', roof = o.roof ?? 'barn red';
    b.add(latheGeometry([[0, 0], [1.02, 0], [1.08, 0.12], [1.0, 0.3], [0.94, 2.5], [1.12, 2.72], [1.12, 3.0], [0, 3.0]], { segments: 30 }), { color: c });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; blk(b, [0.42, 0.42, 0.3], [Math.sin(a) * 0.98, 3.2, Math.cos(a) * 0.98], c, { rot: [0, a, 0] }); }
    cone(b, 1.9, 1.5, [0, 3.72, 0], roof);
    cyl(b, 0.08, 0.7, [0, 4.75, 0], BEECH, { bare: 1 });
    b.add(partGeometry('wedge', [0.06, 0.34, 0.5]), { pos: [0, 4.9, 0.27], color: 'mustard', rot: [0, 0, 0] });
    blk(b, [0.6, 0.8, 0.12], [0, 0.4, 0.98], 'cocoa'); cyl(b, 0.6, 0.12, [0, 0.8, 0.98], 'cocoa', { rot: [Math.PI / 2, 0, 0] });
    for (const a of [0.9, -0.9, 2.4]) blk(b, [0.2, 0.5, 0.1], [Math.sin(a) * 0.93, 1.9, Math.cos(a) * 0.93], 'ink', { rot: [0, a, 0] });
    blk(b, [0.2, 0.5, 0.1], [0, 2.0, 0.93], 'ink');
    g.add(b.mesh()); return { height: 5.2, radius: 1.15 };
  },
  windmill(g, o) {
    const b = new ToyBuilder(), c = o.color ?? 'cream';
    b.add(latheGeometry([[0, 0], [1.3, 0], [1.34, 0.12], [1.22, 0.3], [0.82, 3.6], [0.86, 3.75], [0, 3.75]], { segments: 30 }), { color: c });
    b.add(latheGeometry([[0, 3.7], [0.98, 3.7], [0.92, 4.0], [0.6, 4.5], [0.2, 4.8], [0, 4.84]], { segments: 26 }), { color: 'barn red' });
    blk(b, [0.6, 0.9, 0.14], [0, 0.45, 1.2], 'robin blue', { rot: [-0.11, 0, 0] }); cyl(b, 0.6, 0.14, [0, 0.9, 1.15], 'robin blue', { rot: [Math.PI / 2 - 0.11, 0, 0] });
    blk(b, [0.36, 0.44, 0.1], [0, 2.3, 0.98], 'robin blue', { rot: [-0.11, 0, 0] });
    cyl(b, 0.2, 0.8, [0, 3.95, 1.0], BEECH, { bare: 1, rot: [Math.PI / 2, 0, 0] });
    g.add(b.mesh());
    const s = new ToyBuilder();
    cyl(s, 0.5, 0.2, [0, 0, 0], 'mustard', { rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2, cx = Math.cos(a), sy = Math.sin(a);
      blk(s, [0.14, 2.7, 0.1], [cx * 1.45, sy * 1.45, 0], BEECH, { rot: [0, 0, a - Math.PI / 2], bare: 1 });
      blk(s, [0.7, 1.9, 0.06], [cx * 1.75 - sy * 0.36, sy * 1.75 + cx * 0.36, 0.02], i % 2 ? 'cream' : 'clay pink', { rot: [0, 0, a - Math.PI / 2] });
    }
    const blades = s.mesh(); blades.position.set(0, 3.95, 1.45);
    g.add(spin(blades, o.speed ?? 0.9, 'z'));
    return { height: 6.8, radius: 1.4 };
  },
};

/** → Group, base centred at y=0, facing +Z. opts: { color, scale, seed, text (signpost), glow (lantern), speed (windmill) } */
export function buildDecor(kind, opts = {}) {
  const g = new THREE.Group();
  const k = DECOR[kind] ? kind : 'crate';
  g.name = 'decor:' + k;
  const seed = opts.seed ?? Math.floor(Math.random() * 1e6);
  const info = DECOR[k](g, opts || {}, rng(seed * 7 + 13)) || {};
  if (opts.scale) g.scale.setScalar(opts.scale);
  g.userData = { decor: k, height: (info.height || 2) * (opts.scale || 1), radius: (info.radius || 1) * (opts.scale || 1) };
  return g;
}

// ---------------------------------------------------------------------------------------------------------------
// The play table
// ---------------------------------------------------------------------------------------------------------------
export const TABLE_Y = -40;
export function createTable(opts = {}) {
  const g = new THREE.Group(); g.name = 'table';
  g.position.y = opts.y ?? TABLE_Y;
  const R = 400, r = rng(4242);

  // plank table top (giant grain: small boards scaled up, so even the bevels read at table scale)
  const tb = new ToyBuilder(), K = 22, PW = 30;
  const woods = [0xD9B580, 0xE0BF8E, 0xCFA772, 0xE6C898, 0xD4AE7A];
  for (let x = -R + PW / 2; x < R; x += PW) {
    const len = 2 * Math.sqrt(Math.max(0, R * R - x * x));
    if (len < PW) continue;
    blk(tb, [PW / K, 6 / K, Math.min(len, 2 * R) / K], [x, -3, 0], pick(r, woods), { scale: K, bare: 1 });
  }
  const top = tb.mesh(); top.castShadow = false; top.name = 'table-top';
  g.add(top);

  // felt play-mat with a stitched scalloped border
  const MR = opts.matRadius ?? 130, pos = [], col = [], idx = [];
  const c1 = lin(opts.matColor ?? '#9CC08F'), c2 = lin(opts.matColor2 ?? '#B5D3A4'), cb = lin('#F5EBD7'), cs = lin('#C8452F');
  const RINGS = 9, SECT = 48;
  const ringR = (i) => (i / RINGS) * MR * 0.9;
  const push = (rad, a, c) => { pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; };
  const quad = (r0, r1, a0, a1, c) => { const A = push(r0, a0, c), B = push(r1, a0, c), C = push(r1, a1, c), D = push(r0, a1, c); idx.push(A, C, B, A, D, C); };
  for (let i = 0; i < RINGS; i++) for (let s = 0; s < SECT; s++) {
    const a0 = (s / SECT) * Math.PI * 2, a1 = ((s + 1) / SECT) * Math.PI * 2;
    quad(ringR(i), ringR(i + 1), a0, a1, (i + (s >> 1)) % 2 ? c1 : c2);
  }
  const FINE = 192;
  for (let s = 0; s < FINE; s++) {
    const a0 = (s / FINE) * Math.PI * 2, a1 = ((s + 1) / FINE) * Math.PI * 2;
    const sc = (a) => MR * (0.975 + 0.025 * Math.abs(Math.sin(a * 24)));
    const A = push(MR * 0.9, a0, cb), B = push(sc(a0), a0, cb), C = push(sc(a1), a1, cb), D = push(MR * 0.9, a1, cb);
    idx.push(A, C, B, A, D, C);
  }
  for (let s = 0; s < 96; s += 2) { // stitches
    const a0 = (s / 96) * Math.PI * 2, a1 = ((s + 1.1) / 96) * Math.PI * 2;
    const A = push(MR * 0.928, a0, cs), B = push(MR * 0.942, a0, cs), C = push(MR * 0.942, a1, cs), D = push(MR * 0.928, a1, cs);
    idx.push(A, C, B, A, D, C);
    for (let k = 0; k < 4; k++) pos[(A + k) * 3 + 1] = 0.06;
  }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  mg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  mg.setIndex(idx); mg.computeVertexNormals();
  toyGeometry(mg, { axis: 0, seed: 5 });
  const ga = mg.attributes.aGrain.array; for (let i = 0; i < ga.length; i++) ga[i] *= 0.09;
  const mat = new THREE.Mesh(mg, toyMaterial('fabric', 0xffffff, { vertexColors: true }));
  mat.position.y = 0.25; mat.receiveShadow = true; mat.name = 'play-mat';
  g.add(mat);

  // giant toys left out on the table
  if (opts.props !== false) {
    const pb = new ToyBuilder(), S = 15;
    const at = (shape, size, x, y, z, color, o = {}) => pb.add(partGeometry(shape, size), { pos: [x, y, z], scale: S, color, ...o });
    const polar = (a, d) => [Math.cos(a) * d, Math.sin(a) * d];
    let [x, z] = polar(0.5, 215);
    at('block', [2, 2, 2], x, S, z, 'barn red', { rot: [0, 0.3, 0] }); at('block', [2, 2, 2], x + 3, S * 3, z + 2, 'mustard', { rot: [0, -0.2, 0] }); at('block', [2, 2, 2], x - 1, S * 5, z - 2, 'robin blue', { rot: [0, 0.6, 0] });
    at('block', [2, 2, 2], x + 36, S, z - 14, 'sage', { rot: [0, 1.0, 0] });
    [x, z] = polar(1.75, 230);
    at('cylinder', [3.6, 0.5, 3.6], x, S * 0.25, z, BEECH, { bare: 1 }); at('cylinder', [0.5, 5.6, 0.5], x, S * 2.8, z, BEECH, { bare: 1 });
    ['barn red', 'mustard', 'sage', 'robin blue', 'plum'].forEach((c, i) => at('ring', [3.6 - i * 0.5, 0.95, 3.6 - i * 0.5], x, S * (0.95 + i * 0.9), z, c));
    at('ball', [1, 1, 1], x, S * 5.9, z, 'clay pink');
    [x, z] = polar(2.9, 205);
    at('ball', [2.6, 2.6, 2.6], x, S * 1.3, z, 'robin blue'); at('ball', [1.4, 1.4, 1.4], x + 44, S * 0.7, z + 18, 'mustard');
    [x, z] = polar(3.95, 225);
    at('cylinder', [1.2, 3.4, 1.2], x - 22, S * 1.7, z, 'cream'); at('cylinder', [1.2, 3.4, 1.2], x + 22, S * 1.7, z, 'cream');
    at('arch', [4.4, 2, 1.6], x, S * 4.4, z, 'plum'); at('cone', [1.5, 1.6, 1.5], x - 22, S * 6.2, z, 'barn red'); at('cone', [1.5, 1.6, 1.5], x + 22, S * 6.2, z, 'barn red');
    [x, z] = polar(5.1, 210);
    at('cylinder', [0.7, 7, 0.7], x, S * 0.35, z, 'mustard', { rot: [0, 0.4, Math.PI / 2] }); at('cone', [0.7, 1.1, 0.7], x + Math.cos(0.4) * S * 4.05, S * 0.35, z - Math.sin(0.4) * S * 4.05, BEECH, { rot: [0, 0.4, -Math.PI / 2], bare: 1 });
    at('cylinder', [0.7, 6, 0.7], x + 30, S * 0.35, z + 40, 'clay pink', { rot: [0, -0.7, Math.PI / 2] });
    [x, z] = polar(5.85, 240);
    at('star', [3, 3, 0.7], x, S * 0.35, z, 'mustard', { rot: [Math.PI / 2, 0, 0.3] }); at('wedge', [2, 1.6, 3], x + 50, S * 0.8, z + 10, 'forest', { rot: [0, 2, 0] });
    const props = pb.mesh(); props.name = 'table-props'; props.castShadow = false;
    g.add(props);
  }

  // layered paper hills round the horizon
  const hp = [], hc = [], hn = [];
  const layers = [[300, 26, '#8FB58A', 1], [345, 44, '#7FA6A0', 2], [392, 66, '#A9C4C8', 3]];
  for (const [rad, hgt, color, sd] of layers) {
    const c = lin(color), N = 160, rr = rng(sd * 97);
    const ph = [rr() * 6, rr() * 6, rr() * 6];
    const H = (a) => hgt * (0.55 + 0.25 * Math.sin(a * 3 + ph[0]) + 0.14 * Math.sin(a * 7 + ph[1]) + 0.08 * Math.sin(a * 13 + ph[2]));
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
      const x0 = Math.cos(a0) * rad, z0 = Math.sin(a0) * rad, x1 = Math.cos(a1) * rad, z1 = Math.sin(a1) * rad;
      hp.push(x0, -8, z0, x1, -8, z1, x1, H(a1), z1, x0, -8, z0, x1, H(a1), z1, x0, H(a0), z0);
      for (let k = 0; k < 6; k++) { hc.push(c.r, c.g, c.b); const a = k === 0 || k >= 3 && k !== 4 ? a0 : a1; hn.push(-Math.cos(a) * 0.5, 0.86, -Math.sin(a) * 0.5); }
    }
  }
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(hp), 3));
  hg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(hc), 3));
  hg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(hn), 3));
  const hills = new THREE.Mesh(hg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  hills.name = 'paper-hills';
  g.add(hills);
  g.userData = { tableY: g.position.y, matRadius: MR, radius: R };
  return g;
}
