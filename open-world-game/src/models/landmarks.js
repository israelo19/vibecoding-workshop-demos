// Marlow Bay — landmarks: the big silhouettes players navigate by.
//
//   const lm = buildLandmark(kind, opts);            // kind ∈ LANDMARK_KINDS
//   lm.userData = { kind, footprint: { w, d }, height, colliders: [{ x, z, w, d, h }], update(t, dt), … }
//   setNight(amount)                                  // 0 day … 1 night: bulbs, windows, halos, the lighthouse beam
//
// Conventions: origin on the ground at the centre of the footprint, +Z is the front. Everything is merged per
// material with vertex colours; a landmark is 2–9 draw calls by day and at most 10 at night (halo sprites). All
// materials are shared at module level. Scene fog reaches landmarks at 0.55× its normal rate (FOG_REACH) so they
// stay readable as navigation aids after ordinary buildings have dissolved.
//
// Per-kind notes
//   ferris-wheel     ≈45 m; wheel plane faces ±Z; update() turns it, gondolas (one InstancedMesh) stay upright.
//   lighthouse       update() sweeps the beam (visible from dusk). Doors on both ±Z sides; keeper's cottage at −X.
//   pier             { length = 80, width = 8, deckY = 0.3 } runs along Z, land end at −Z (entrance arch), kiosk at
//                    the sea end (+Z). userData.deck = { y, w, l }: flat, centred on the origin, w = clear width
//                    between the railings. Colliders: side + end railings, arch posts, kiosk. Piles reach 10 m below
//                    the deck, so the whole group can be raised (the game lifts the deck to y = 1.5).
//   bridge           { length = 160, width = 10 /* road */, deckY = 0.05 } runs along Z with a flat deck; towers at
//                    ±0.27·length. userData.deck = { y, w, l } (w = road width between the kerbs). Colliders: railings,
//                    tower legs, anchor blocks. Piers and footings reach 14 m below the deck for the same reason.
//   radio-tower      blinking red beacon (all beacons in the module pulse together).
//   clock-tower      shows the game time: environment.update() feeds it automatically; otherwise call
//                    setClockTime(hours) (all clocks) or lm.userData.setTime(hours) (this one), or pass { hours }.
//   harbor-crane     boom reaches out over +Z (userData.reach = { front: 48, back: 15 }); the trolley carries a box
//                    between the quay lane (under the portal) and a ship ≈44 m out in update().
//   cargo-ship       bow at +Z, y = 0 is the waterline (place it at sea level); update() makes it ride the swell.
//   water-tower, plaza-statue (kinetic: the inner hoop turns), lifeguard-tower (faces +Z, ramp down the front), bandstand
//   (steps on +Z).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const LANDMARK_KINDS = ['ferris-wheel', 'lighthouse', 'pier', 'bridge', 'radio-tower', 'clock-tower',
  'harbor-crane', 'cargo-ship', 'water-tower', 'plaza-statue', 'lifeguard-tower', 'bandstand'];

// ───────────────────────────────────────────────────────────────────── palette ──
const C = {
  white: 0xf6efe2, cream: 0xfbf5e6, ochre: 0xe3a53a, sun: 0xf7c531, terra: 0xc9573a, coral: 0xef6f57, cobalt: 0x2757c9,
  turq: 0x19a7a8, deep: 0x0b5f74, bottle: 0x1f7a55, palm: 0x3fa45b, plum: 0x6b3e75, asphalt: 0x3b4048, pave: 0xc7bfae,
  sand: 0xead9a8, navy: 0x111c36, amber: 0xffc46b, plank: 0xc79a63, plankDark: 0xb48652, plankPale: 0xd6ad78, wood: 0x9a744c,
  woodDark: 0x76573a, steel: 0x8e9aa6, steelDark: 0x55606c, concrete: 0xb5b1a6, concreteDark: 0x96988f, rock: 0x8f8a80,
  rockDark: 0x736d64, glass: 0x24364d, stone: 0xddd1b6, stoneDark: 0xc4b596, hull: 0x1c3264, rust: 0xa8492f, deckGreen: 0x2c6a55,
  lineWhite: 0xf1ebdc, lineYellow: 0xe9b93c, lampWarm: 0xffd9a0, lampWhite: 0xfff3d8, red: 0xff3b30, green: 0x38e07a,
};
const CONTAINER_COLORS = [C.coral, C.cobalt, C.sun, C.turq, C.plum, C.bottle, C.white, C.terra, C.ochre, C.deep];
const GONDOLA_COLORS = [C.coral, C.sun, C.turq, C.cobalt, C.white, C.plum, C.palm, C.ochre];

// ─────────────────────────────────────────────────────────── shared textures ──
let _atlas = null, _clockTex = null, _glowReady = false;
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function signAtlas() {
  if (_atlas) return _atlas;
  const cv = canvas(1024, 512), g = cv.getContext('2d');
  const FONT = '"Arial Black", "Avenir Next Heavy", "Helvetica Neue", Impact, sans-serif';
  // top half — pier arch sign
  g.fillStyle = '#F6EFE2'; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#EF6F57'; g.fillRect(0, 0, 1024, 26); g.fillRect(0, 230, 1024, 26);
  g.fillStyle = '#19A7A8'; g.fillRect(0, 26, 1024, 8); g.fillRect(0, 222, 1024, 8);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 132px ${FONT}`;
  g.fillStyle = '#F7C531'; g.fillText('MARLOW PIER', 518, 136);
  g.fillStyle = '#2757C9'; g.fillText('MARLOW PIER', 512, 130);
  // bottom half — water tower lettering
  g.fillStyle = '#F6EFE2'; g.fillRect(0, 256, 1024, 256);
  g.font = `900 112px ${FONT}`;
  g.fillStyle = '#0B5F74'; g.fillText('MARLOW BAY', 452, 388);
  g.fillStyle = '#EF6F57';
  g.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 20 : 46; g.lineTo(958 + Math.cos(a) * r, 384 + Math.sin(a) * r); }
  g.fill();
  _atlas = new THREE.CanvasTexture(cv);
  _atlas.colorSpace = THREE.SRGBColorSpace;
  _atlas.anisotropy = 4;
  return _atlas;
}
function clockTexture() {
  if (_clockTex) return _clockTex;
  const cv = canvas(256, 256), g = cv.getContext('2d');
  g.fillStyle = '#C9573A'; g.fillRect(0, 0, 256, 256);
  g.translate(128, 128);
  g.fillStyle = '#FBF5E6'; g.beginPath(); g.arc(0, 0, 122, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#111C36'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 112, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 60; i++) {
    g.save(); g.rotate((i / 60) * Math.PI * 2);
    g.fillStyle = '#111C36';
    if (i % 15 === 0) g.fillRect(-7, -104, 14, 34);
    else if (i % 5 === 0) g.fillRect(-4.5, -104, 9, 24);
    else g.fillRect(-1.2, -104, 2.4, 9);
    g.restore();
  }
  g.fillStyle = '#EF6F57'; g.beginPath(); g.arc(0, 0, 9, 0, Math.PI * 2); g.fill();
  _clockTex = new THREE.CanvasTexture(cv);
  _clockTex.colorSpace = THREE.SRGBColorSpace;
  _clockTex.anisotropy = 4;
  return _clockTex;
}

// ─────────────────────────────────────────────────────────── shared materials ──
const haloU = { uNight: { value: 0 }, uTime: { value: 0 }, uScale: { value: 450 }, uGain: { value: 1 } };
const beaconU = { uNight: { value: 0.6 }, uTime: haloU.uTime, uScale: haloU.uScale, uGain: { value: 1 } };
const beamU = { uNight: { value: 0 }, uColor: { value: new THREE.Color(0xfff0c2) } };
const HALO_VERT = /* glsl */ `
attribute vec3 aColor;
attribute vec3 aFx;        // x: diameter (m) · y: phase · z: twinkle amount
uniform float uNight, uTime, uScale, uGain;
varying vec3 vColor;
#include <fog_pars_vertex>
void main() {
  float tw = mix(1.0, 0.5 + 0.5 * sin(uTime * 2.6 + aFx.y), aFx.z);
  vColor = aColor * (uNight * uGain * tw);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float d = length(mvPosition.xyz);
  mvPosition.xyz *= 1.0 - min(0.4, aFx.x * 0.3 / max(d, 0.001));       // nudge toward the eye, out of its own bulb
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = clamp(aFx.x * uScale * projectionMatrix[1][1] / max(-mvPosition.z, 0.1), 2.0, 240.0);
  #include <fog_vertex>
  #ifdef USE_FOG
    vFogDepth *= 0.55;
  #endif
}`;
const HALO_FRAG = /* glsl */ `
varying vec3 vColor;
#include <fog_pars_fragment>
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  if (r > 1.0) discard;
  float a = pow(1.0 - r, 3.4) * 0.6 + pow(1.0 - r, 16.0) * 1.1;
  vec3 col = vColor * a;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      col *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      col *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth) * 0.85;
    #endif
  #endif
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;
function haloMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsLib.fog, ...uniforms }, vertexShader: HALO_VERT, fragmentShader: HALO_FRAG,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: true, toneMapped: false,
  });
}
const MAT = {
  solid: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.84, metalness: 0.04 }),
  lamp: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0 }),
  window: new THREE.MeshStandardMaterial({ color: C.glass, flatShading: true, roughness: 0.35, metalness: 0.1, emissive: 0xffc46b, emissiveIntensity: 0 }),
  beacon: new THREE.MeshBasicMaterial({ color: 0xff3b30 }),
  halo: haloMaterial(haloU),
  beaconHalo: haloMaterial(beaconU),
  beam: new THREE.ShaderMaterial({
    uniforms: beamU,
    vertexShader: /* glsl */ `
      varying float vU; varying vec3 vN; varying vec3 vV;
      void main() {
        vU = uv.y;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight; uniform vec3 uColor;
      varying float vU; varying vec3 vN; varying vec3 vV;
      void main() {
        float rim = pow(abs(dot(normalize(vN), normalize(vV))), 1.7);
        float fall = pow(1.0 - vU, 1.5);
        gl_FragColor = vec4(uColor * (rim * fall * uNight * 0.5), 1.0);
        #include <colorspace_fragment>
      }`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  }),
  sign: null, clock: null,
};
// Landmarks are what you steer by, so scene fog reaches them at only FOG_REACH × its normal rate: they stay readable
// well past the distance where ordinary buildings have dissolved, then fade out gracefully.
const FOG_REACH = 0.55;
const farSeen = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\n#ifdef USE_FOG\n\tvFogDepth *= ${FOG_REACH.toFixed(2)};\n#endif`); };
for (const m of [MAT.solid, MAT.window, MAT.beacon]) m.onBeforeCompile = farSeen;
// lamp: emissive takes the vertex colour, so one material carries bulbs of every colour
MAT.lamp.onBeforeCompile = (sh) => {
  farSeen(sh);
  sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor.rgb;');
};
function signMaterial() {
  if (!MAT.sign) { MAT.sign = new THREE.MeshStandardMaterial({ map: signAtlas(), roughness: 0.8, metalness: 0, emissive: 0xffffff, emissiveMap: signAtlas(), emissiveIntensity: 0 }); MAT.sign.onBeforeCompile = farSeen; }
  return MAT.sign;
}
function clockMaterial() {
  if (!MAT.clock) { MAT.clock = new THREE.MeshStandardMaterial({ map: clockTexture(), roughness: 0.7, metalness: 0, emissive: 0xfff0d0, emissiveMap: clockTexture(), emissiveIntensity: 0 }); MAT.clock.onBeforeCompile = farSeen; }
  return MAT.clock;
}

// ─────────────────────────────────────────────────────────── night + shared time ──
let nightAmount = 0, nightByEngine = false, clockHours = null, sharedT = -1;
const nightOnly = new Set();           // halo point clouds and beams: hidden outright by day
const _size = new THREE.Vector2();
function applyNight(a) {
  nightAmount = a = THREE.MathUtils.clamp(+a || 0, 0, 1);
  MAT.lamp.emissiveIntensity = a * 2.4;
  MAT.window.emissiveIntensity = a * 1.5;
  if (MAT.sign) MAT.sign.emissiveIntensity = a * 0.42;
  if (MAT.clock) MAT.clock.emissiveIntensity = a * 0.85;
  haloU.uNight.value = a;
  beamU.uNight.value = THREE.MathUtils.smoothstep(a, 0.3, 0.95);
  const show = a > 0.015;
  for (const o of nightOnly) o.visible = show;
}
/** 0 = day … 1 = night. Lights every landmark: bulbs, windows, clock faces, halos and the lighthouse beam. */
export function setNight(amount) { nightByEngine = true; applyNight(amount); }
/** Used by environment.js so landmarks light up even if nobody calls setNight; an explicit setNight() wins for good. */
export function autoNight(amount) { if (!nightByEngine) applyNight(amount); }
/** Game time (0..24 h) shown by every clock tower. */
export function setClockTime(hours) { clockHours = +hours; }

function tickShared(t) {
  if (t === sharedT) return;
  sharedT = t;
  haloU.uTime.value = t;
  const ph = (t % 1.7) / 1.7;                                        // soft double-flash every 1.7 s
  const pulse = Math.max(Math.exp(-ph * 9), Math.exp(-Math.abs(ph - 0.22) * 14) * 0.8);
  const k = 0.3 + 0.7 * nightAmount;
  MAT.beacon.color.setRGB(0.35 + 2.2 * pulse * k, 0.03 + 0.1 * pulse, 0.03 + 0.07 * pulse);
  beaconU.uNight.value = pulse * (0.06 + 0.94 * nightAmount);
}

// ───────────────────────────────────────────────────────────────── geometry kit ──
const _c = new THREE.Color(), _c2 = new THREE.Color();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function paint(geo, color, top) {
  const pos = geo.attributes.position, n = pos.count, arr = new Float32Array(n * 3);
  if (typeof color === 'function') {                      // (cx, cy, cz, faceIndex) → hex, per triangle
    for (let i = 0; i < n; i += 3) {
      _c.set(color((pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3,
        (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3, i / 3));
      for (let k = 0; k < 3; k++) { arr[(i + k) * 3] = _c.r; arr[(i + k) * 3 + 1] = _c.g; arr[(i + k) * 3 + 2] = _c.b; }
    }
  } else if (top !== undefined) {                         // vertical gradient colour → top
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) { const y = pos.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; }
    _c.set(color); _c2.set(top);
    for (let i = 0; i < n; i++) {
      const f = (pos.getY(i) - y0) / Math.max(1e-6, y1 - y0);
      arr[i * 3] = _c.r + (_c2.r - _c.r) * f; arr[i * 3 + 1] = _c.g + (_c2.g - _c.g) * f; arr[i * 3 + 2] = _c.b + (_c2.b - _c.b) * f;
    }
  } else {
    _c.set(color);
    for (let i = 0; i < n; i++) { arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b; }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

class Kit {
  constructor({ uv = false } = {}) { this.parts = []; this.uv = uv; }
  // opts: { at: [x,y,z], rot: [x,y,z], scale: [x,y,z] | n, matrix, top (gradient colour toward the top) }
  add(geo, color, opts = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!this.uv) g.deleteAttribute('uv');
    if (!g.attributes.normal) g.computeVertexNormals();
    paint(g, color, opts.top);
    if (opts.matrix) g.applyMatrix4(opts.matrix);
    else if (opts.at || opts.rot || opts.scale) {
      const at = opts.at || [0, 0, 0], r = opts.rot || [0, 0, 0], s = opts.scale === undefined ? [1, 1, 1] : typeof opts.scale === 'number' ? [opts.scale, opts.scale, opts.scale] : opts.scale;
      _m.compose(_p.set(at[0], at[1], at[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.set(s[0], s[1], s[2]));
      g.applyMatrix4(_m);
    }
    this.parts.push(g);
    return this;
  }
  /** box with its BOTTOM centre at (x, y, z) */
  box(w, h, d, x, y, z, color, opts = {}) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, { ...opts, at: [x, y + h / 2, z] });
  }
  /** upright cylinder / frustum with its BOTTOM centre at (x, y, z) */
  cyl(rTop, rBot, h, seg, x, y, z, color, opts = {}) {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, !!opts.open), color, { ...opts, at: [x, y + h / 2, z] });
  }
  /** straight member from a to b ([x,y,z]); square section by default */
  beam(a, b, t, color, { sides = 4, t2, top } = {}) {
    _a.set(a[0], a[1], a[2]); _b.set(b[0], b[1], b[2]);
    _d.subVectors(_b, _a);
    const len = _d.length();
    if (len < 1e-5) return this;
    const g = sides === 4 ? new THREE.BoxGeometry(t, len, t2 === undefined ? t : t2) : new THREE.CylinderGeometry(t / 2, (t2 === undefined ? t : t2) / 2, len, sides, 1);
    _q.setFromUnitVectors(Y_AXIS, _d.multiplyScalar(1 / len));
    _m.compose(_p.addVectors(_a, _b).multiplyScalar(0.5), _q, _s.set(1, 1, 1));
    return this.add(g, color, { matrix: _m, top });
  }
  /** horizontal ring (torus) centred at (x, y, z) */
  ring(R, tube, x, y, z, color, { radial = 5, tubular = 32, rot = [Math.PI / 2, 0, 0] } = {}) {
    return this.add(new THREE.TorusGeometry(R, tube, radial, tubular), color, { at: [x, y, z], rot });
  }
  get empty() { return this.parts.length === 0; }
  geometry() { return mergeGeometries(this.parts, false); }
  mesh(material = MAT.solid, { cast = true, receive = true, name } = {}) {
    const m = new THREE.Mesh(this.geometry(), material);
    m.castShadow = cast; m.receiveShadow = receive;
    if (name) m.name = name;
    return m;
  }
}

/** Collects glow sprites → one THREE.Points per landmark (or per moving part). */
class Halos {
  constructor() { this.p = []; this.c = []; this.fx = []; }
  add(x, y, z, color, size = 2.2, twinkle = 0, phase = 0) {
    _c.set(color);
    this.p.push(x, y, z); this.c.push(_c.r, _c.g, _c.b); this.fx.push(size, phase, twinkle);
    return this;
  }
  points(material = MAT.halo) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.fx, 3));
    const pts = new THREE.Points(g, material);
    pts.frustumCulled = false;
    pts.renderOrder = 20;
    pts.onBeforeRender = (renderer) => { haloU.uScale.value = renderer.getDrawingBufferSize(_size).y * 0.5; };
    if (material === MAT.halo) { nightOnly.add(pts); pts.visible = nightAmount > 0.015; }
    return pts;
  }
}

function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shade = (hex, k) => _c2.set(hex).multiplyScalar(k).getHex();
const TAU = Math.PI * 2;

// ════════════════════════════════════════════════════════════════ FERRIS WHEEL ══
function ferrisWheel(g, ud) {
  const R = 20.4, HUB = 24.4, ZO = 1.75, N = 16;
  const s = new Kit(), w = new Kit(), bulbs = new Kit(), halos = new Halos();

  // ground pad, boarding platform, ticket booth
  s.box(27, 0.1, 11.6, 0, 0, 0, C.pave);
  s.box(8.2, 0.34, 4.6, 0, 0.1, 0, C.plankDark);
  s.box(6.6, 0.4, 3.8, 0, 0.44, 0, C.plank);
  for (const sx of [-1, 1]) s.box(1.0, 0.22, 3.0, sx * 4.4, 0.1, 0, C.plankPale);
  s.box(2.5, 2.5, 2.5, -8.2, 0.1, 3.6, C.white);
  s.box(2.52, 0.7, 2.52, -8.2, 0.1, 3.6, C.turq);
  s.box(1.5, 0.9, 0.12, -8.2, 1.3, 4.86, C.glass);
  s.add(new THREE.ConeGeometry(2.3, 1.3, 4), (x, y, z, f) => (f % 2 ? C.coral : C.cream), { at: [-8.2, 3.25, 3.6], rot: [0, Math.PI / 4, 0] });
  s.cyl(0.08, 0.08, 0.5, 5, -8.2, 3.9, 3.6, C.sun);

  // A-frames
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      s.beam([sx * 10.2, 0, sz * 4.5], [sx * 0.4, HUB + 0.2, sz * 2.9], 0.9, C.white, { t2: 0.7, top: C.cream });
      s.box(2.0, 0.55, 2.0, sx * 10.2, 0, sz * 4.5, C.concrete);
      s.beam([sx * 6.9, 8, sz * 3.98], [sx * 0.2, 14.5, sz * 3.4], 0.32, C.coral);
    }
    s.beam([-6.9, 8, sz * 3.98], [6.9, 8, sz * 3.98], 0.42, C.coral);
    s.box(1.9, 1.5, 1.0, 0, HUB - 0.75, sz * 2.9 - 0.5, C.steelDark);
  }
  for (const sx of [-1, 1]) s.beam([sx * 6.9, 8, -3.98], [sx * 6.9, 8, 3.98], 0.3, C.coral);
  s.add(new THREE.CylinderGeometry(0.62, 0.62, 7.0, 8), C.steelDark, { at: [0, HUB, 0], rot: [Math.PI / 2, 0, 0] });

  // wheel (built around its own origin, spins about Z)
  for (const sz of [-1, 1]) {
    const z = sz * ZO;
    w.add(new THREE.TorusGeometry(R, 0.24, 5, 48), C.coral, { at: [0, 0, z] });
    w.add(new THREE.TorusGeometry(R * 0.57, 0.16, 5, 32), C.sun, { at: [0, 0, z] });
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU, a2 = ((i + 0.5) / N) * TAU;
      w.beam([Math.cos(a) * 1.2, Math.sin(a) * 1.2, z], [Math.cos(a) * R, Math.sin(a) * R, z], 0.18, C.white);
      w.beam([Math.cos(a) * R * 0.57, Math.sin(a) * R * 0.57, z], [Math.cos(a2) * R, Math.sin(a2) * R, z], 0.1, C.cream);
      w.beam([Math.cos(a2) * R, Math.sin(a2) * R, z], [Math.cos(a + TAU / N) * R * 0.57, Math.sin(a + TAU / N) * R * 0.57, z], 0.1, C.cream);
    }
    w.add(new THREE.CylinderGeometry(3.3, 3.3, 0.18, 8), C.coral, { at: [0, 0, z + sz * 0.3], rot: [Math.PI / 2, 0, 0] });
    w.add(new THREE.CylinderGeometry(2.3, 2.3, 0.2, 8), C.sun, { at: [0, 0, z + sz * 0.42], rot: [Math.PI / 2, Math.PI / 8, 0] });
    w.add(new THREE.CylinderGeometry(1.0, 1.0, 0.22, 8), C.white, { at: [0, 0, z + sz * 0.54], rot: [Math.PI / 2, 0, 0] });
  }
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU;
    w.beam([Math.cos(a) * R, Math.sin(a) * R, -ZO], [Math.cos(a) * R, Math.sin(a) * R, ZO], 0.16, C.steelDark);
    if (i % 2 === 0) w.beam([Math.cos(a) * R * 0.57, Math.sin(a) * R * 0.57, -ZO], [Math.cos(a) * R * 0.57, Math.sin(a) * R * 0.57, ZO], 0.12, C.steelDark);
  }
  w.add(new THREE.CylinderGeometry(1.25, 1.25, ZO * 2 + 0.2, 10), C.white, { rot: [Math.PI / 2, 0, 0] });

  // bulbs + halos ride on the wheel
  const bulbGeo = () => new THREE.OctahedronGeometry(0.24, 0);
  const tones = [C.lampWarm, C.coral, C.lampWhite, C.turq, C.lampWarm, C.sun];
  for (const sz of [-1, 1]) {
    const z = sz * (ZO + 0.34);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU, col = i % 3 === 0 ? C.lampWhite : C.lampWarm;
      bulbs.add(bulbGeo(), col, { at: [Math.cos(a) * R, Math.sin(a) * R, z] });
      if (i % 2 === 0) halos.add(Math.cos(a) * R, Math.sin(a) * R, z, col, 1.9, 0.5, i * 0.52);
    }
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      for (let k = 1; k <= 4; k++) {
        const r = R * (0.16 + k * 0.17), col = tones[(i + k) % tones.length];
        bulbs.add(bulbGeo(), col, { at: [Math.cos(a) * r, Math.sin(a) * r, z - sz * 0.12] });
        halos.add(Math.cos(a) * r, Math.sin(a) * r, z, col, 1.5, 0.85, k * 1.3 - i * 0.4);
      }
    }
    halos.add(0, 0, sz * (ZO + 0.9), C.lampWarm, 7, 0.3, 0);
  }

  // gondola (origin at its pivot on the rim rod); white picks up the instance tint
  const gk = new Kit();
  gk.box(0.12, 0.12, 2.5, 0, -0.06, 0, 0xffffff);
  for (const sz of [-1, 1]) gk.box(0.1, 1.05, 0.1, 0, -1.05, sz * 1.18, 0xffffff);
  gk.box(2.3, 0.16, 2.7, 0, -1.2, 0, 0xd9d9d9);
  gk.add(new THREE.CylinderGeometry(0.75, 1.2, 0.34, 4), 0xffffff, { at: [0, -0.9, 0], rot: [0, Math.PI / 4, 0], scale: [1, 1, 1.15] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) gk.box(0.11, 0.95, 0.11, sx * 0.94, -2.15, sz * 1.1, 0xf2f2f2);
  gk.box(1.74, 0.9, 2.06, 0, -2.12, 0, 0x2a2f38);
  gk.box(2.0, 0.9, 2.34, 0, -3.02, 0, 0xffffff);
  gk.add(new THREE.CylinderGeometry(1.42, 1.05, 0.3, 4), 0xbdbdbd, { at: [0, -3.17, 0], rot: [0, Math.PI / 4, 0], scale: [1, 1, 1.17] });
  const gondolas = new THREE.InstancedMesh(gk.geometry(), MAT.solid, N);
  gondolas.castShadow = true;
  gondolas.frustumCulled = false;
  for (let i = 0; i < N; i++) gondolas.setColorAt(i, _c.set(GONDOLA_COLORS[i % GONDOLA_COLORS.length]));

  const wheel = new THREE.Group();
  wheel.position.y = HUB;
  wheel.add(w.mesh(MAT.solid, { receive: false, name: 'wheel' }), bulbs.mesh(MAT.lamp, { cast: false, receive: false }), halos.points());
  g.add(s.mesh(), wheel, gondolas);

  const spin = (t) => {
    const rot = t * 0.085;
    wheel.rotation.z = rot;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + rot;
      _m.makeRotationZ(Math.sin(t * 1.1 + i * 1.7) * 0.035);
      _m.setPosition(Math.cos(a) * R, HUB + Math.sin(a) * R, 0);
      gondolas.setMatrixAt(i, _m);
    }
    gondolas.instanceMatrix.needsUpdate = true;
  };
  spin(0);
  ud.footprint = { w: 45, d: 12 };
  ud.height = HUB + R + 0.4;
  ud.colliders = [
    { x: 0, z: 0, w: 8.2, d: 4.6, h: 0.9 }, { x: -8.2, z: 3.6, w: 2.6, d: 2.6, h: 3.4 },
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: sx * 9.7, z: sz * 4.4, w: 2.2, d: 2.0, h: 6 }))),
  ];
  ud.update = (t) => { tickShared(t); spin(t); };
}

// ══════════════════════════════════════════════════════════════════ LIGHTHOUSE ══
function lighthouse(g, ud, opts) {
  const s = new Kit(), lamp = new Kit(), win = new Kit(), halos = new Halos();
  const r = rng(opts.seed || 31);
  const TX = 2.4;                                   // tower sits a little to the right; the keeper's cottage to the left
  // rock skirt
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + r() * 0.4, d = 5.2 + r() * 2.6, sz = 1.6 + r() * 1.8;
    s.add(new THREE.DodecahedronGeometry(sz, 0), r() < 0.5 ? C.rock : C.rockDark,
      { at: [Math.cos(a) * d * 1.25 - 0.8, -0.5 + r() * 0.5, Math.sin(a) * d * 0.9], rot: [r() * 3, r() * 3, r() * 3], scale: [1.2, 0.55 + r() * 0.3, 1] });
  }
  s.cyl(5.0, 5.5, 2.6, 10, TX, -1.6, 0, C.concreteDark);
  s.cyl(4.3, 4.6, 0.7, 10, TX, 1.0, 0, C.concrete);
  s.box(8.5, 2.6, 7.0, -4.6, -1.6, 0, C.concreteDark);
  for (let i = 0; i < 3; i++) s.box(2.4, 0.34, 0.5, TX, 0.02 + i * 0.34, 5.0 - i * 0.48, C.concrete);

  // striped tower
  const Y0 = 1.7, TH = 23.5, R0 = 3.35, R1 = 2.15, BANDS = 6;
  for (let i = 0; i < BANDS; i++) {
    const f0 = i / BANDS, f1 = (i + 1) / BANDS;
    s.cyl(R0 + (R1 - R0) * f1, R0 + (R1 - R0) * f0, TH / BANDS, 12, TX, Y0 + TH * f0, 0, i % 2 ? C.white : C.coral, { top: i % 2 ? C.cream : shade(C.coral, 1.06) });
  }
  s.box(1.5, 2.5, 0.5, TX, Y0, R0 - 0.12, C.cobalt);
  s.box(1.9, 0.25, 0.9, TX, Y0 + 2.55, R0 - 0.1, C.white);
  s.box(1.5, 2.5, 0.5, TX, Y0, -(R0 - 0.12), C.cobalt);
  s.box(1.9, 0.25, 0.9, TX, Y0 + 2.55, -(R0 - 0.1), C.white);
  for (let i = 0; i < 3; i++) s.box(2.4, 0.34, 0.5, TX, 0.02 + i * 0.34, -(5.0 - i * 0.48), C.concrete);
  lamp.box(0.3, 0.26, 0.2, TX, Y0 + 2.95, -(R0 + 0.05), C.amber);
  for (const [hgt, ang] of [[7.2, 0.4], [12.6, 2.5], [18.2, 4.4]]) {
    const rr = R0 + (R1 - R0) * ((hgt - Y0) / TH) - 0.08;
    win.add(new THREE.BoxGeometry(0.7, 1.25, 0.3), 0xffffff, { at: [TX + Math.sin(ang) * rr, hgt, Math.cos(ang) * rr], rot: [0, ang, 0] });
  }
  // gallery
  const GY = Y0 + TH;
  s.cyl(3.5, 2.15, 0.9, 12, TX, GY - 0.9, 0, C.white);
  s.cyl(3.65, 3.65, 0.3, 12, TX, GY, 0, C.steelDark);
  s.ring(3.5, 0.07, TX, GY + 1.35, 0, C.cobalt, { tubular: 24 });
  s.ring(3.5, 0.045, TX, GY + 0.85, 0, C.cobalt, { tubular: 24 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; s.box(0.09, 1.1, 0.09, TX + Math.cos(a) * 3.5, GY + 0.3, Math.sin(a) * 3.5, C.cobalt); }
  // lantern room
  s.cyl(1.95, 2.05, 0.7, 8, TX, GY + 0.3, 0, C.cobalt);
  lamp.cyl(1.72, 1.72, 2.5, 8, TX, GY + 1.0, 0, C.lampWhite);
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; s.box(0.14, 2.5, 0.14, TX + Math.cos(a) * 1.76, GY + 1.0, Math.sin(a) * 1.76, C.navy); }
  s.cyl(2.0, 2.0, 0.3, 8, TX, GY + 3.5, 0, C.cobalt);
  s.add(new THREE.ConeGeometry(2.35, 2.1, 8), C.cobalt, { at: [TX, GY + 4.85, 0], top: shade(C.cobalt, 1.25) });
  s.cyl(0.07, 0.07, 1.2, 5, TX, GY + 5.8, 0, C.navy);
  s.add(new THREE.IcosahedronGeometry(0.32, 0), C.sun, { at: [TX, GY + 6.0, 0] });

  // keeper's cottage
  const CX = -4.6;
  s.box(5.4, 3.0, 4.4, CX, 1.0, 0, C.white, { top: C.cream });
  const roof = new THREE.CylinderGeometry(0.01, 3.1, 1.9, 4, 1);
  s.add(roof, C.terra, { at: [CX, 4.95, 0], rot: [0, Math.PI / 4, 0], scale: [1.32, 1, 1.12] });
  s.box(0.7, 1.5, 0.7, CX - 1.5, 4.4, -0.8, C.stoneDark);
  s.box(1.0, 1.9, 0.14, CX + 0.9, 1.0, 2.2, C.cobalt);
  win.add(new THREE.BoxGeometry(1.0, 1.0, 0.14), 0xffffff, { at: [CX - 1.2, 2.5, 2.2] });
  win.add(new THREE.BoxGeometry(0.14, 1.0, 1.0), 0xffffff, { at: [CX - 2.7, 2.5, 0.4] });
  for (const dx of [-0.66, 0.66]) s.box(0.3, 1.1, 0.1, CX - 1.2 + dx, 1.95, 2.22, C.turq);

  // sweeping beam: two soft cones
  const LEN = 95;
  const cone = new THREE.CylinderGeometry(7.5, 0.55, LEN, 20, 1, true);
  cone.rotateZ(-Math.PI / 2); cone.translate(LEN / 2 + 1.2, 0, 0);
  const cone2 = cone.clone().rotateY(Math.PI);
  const beam = new THREE.Mesh(mergeGeometries([cone, cone2], false), MAT.beam);
  beam.position.set(TX, GY + 2.25, 0);
  beam.frustumCulled = false;
  beam.renderOrder = 19;
  beam.visible = nightAmount > 0.015;
  nightOnly.add(beam);
  halos.add(TX, GY + 2.25, 0, C.lampWhite, 13, 0.25, 0);
  halos.add(CX + 0.9, 3.3, 2.5, C.amber, 3, 0, 0);
  halos.add(TX, Y0 + 3.0, -(R0 + 0.4), C.amber, 3.4, 0, 0);
  lamp.box(0.3, 0.3, 0.3, CX + 0.9, 3.1, 2.3, C.amber);

  g.add(s.mesh(), lamp.mesh(MAT.lamp, { cast: false }), win.mesh(MAT.window, { cast: false }), beam, halos.points());
  ud.footprint = { w: 17, d: 13 };
  ud.height = GY + 6.3;
  ud.colliders = [{ x: TX, z: 0, w: 9.2, d: 9.2, h: 30 }, { x: -4.6, z: 0, w: 8.5, d: 7, h: 6 }];
  ud.update = (t) => { tickShared(t); beam.rotation.y = t * 0.5; };
}

// ════════════════════════════════════════════════════════════════════════ PIER ══
function pier(g, ud, opts) {
  const L = Math.max(24, +opts.length || 80), W = +opts.width || 8, Y = opts.deckY === undefined ? 0.3 : +opts.deckY;
  const r = rng(opts.seed || 5);
  const s = new Kit(), lamp = new Kit(), halos = new Halos();
  const z0 = -L / 2, z1 = L / 2, hw = W / 2;
  // planking
  const tones = [C.plank, C.plankDark, C.plankPale, C.plank];
  const SEG = 1.6, n = Math.round(L / SEG), seg = L / n;
  for (let i = 0; i < n; i++) s.box(W + 0.3, 0.2, seg - 0.03, 0, Y - 0.2, z0 + (i + 0.5) * seg, shade(tones[Math.floor(r() * tones.length)], 0.95 + r() * 0.1));
  for (const sx of [-1, 0, 1]) s.box(0.34, 0.42, L, sx * (hw - 0.45), Y - 0.62, 0, C.woodDark);
  s.box(W + 0.3, 0.3, 0.3, 0, Y - 0.5, z0 + 0.15, C.woodDark);            // header beam where an access ramp lands
  // piles + caps + bracing
  const BAY = 7.5, nb = Math.max(2, Math.round(L / BAY));
  for (let i = 0; i <= nb; i++) {
    const z = z0 + 0.6 + (i / nb) * (L - 1.2);
    for (const sx of [-1, 1]) s.cyl(0.26, 0.3, 10.4 + Y, 6, sx * (hw - 0.45), -10, z, C.wood, { top: C.woodDark });
    s.box(W - 0.2, 0.3, 0.36, 0, Y - 0.98, z, C.woodDark);
    if (i % 2 === 0) { s.beam([-(hw - 0.45), Y - 1.0, z], [hw - 0.45, -3.0, z], 0.16, C.woodDark); s.beam([hw - 0.45, Y - 1.0, z], [-(hw - 0.45), -3.0, z], 0.16, C.woodDark); }
    if (i % 3 === 0 || i === nb) for (const sx of [-1, 1]) {                          // mooring posts with painted caps
      s.cyl(0.24, 0.26, 1.5, 6, sx * (hw + 0.34), Y - 0.5, z, C.wood);
      s.cyl(0.26, 0.26, 0.32, 6, sx * (hw + 0.34), Y + 1.0, z, i % 2 ? C.coral : C.white);
    }
  }
  // railings (open at the land end)
  const RH = 1.05, rx = hw - 0.08;
  const np = Math.round(L / 2.6);
  for (const sx of [-1, 1]) {
    for (let i = 0; i <= np; i++) s.box(0.12, RH, 0.12, sx * rx, Y, z0 + 0.1 + (i / np) * (L - 0.2), C.white);
    s.box(0.18, 0.09, L, sx * rx, Y + RH, 0, C.white);
    s.box(0.07, 0.07, L, sx * rx, Y + RH * 0.52, 0, C.plankPale);
  }
  for (let i = 1; i < 4; i++) s.box(0.12, RH, 0.12, -rx + (i / 4) * rx * 2, Y, z1 - 0.1, C.white);
  s.box(W, 0.09, 0.18, 0, Y + RH, z1 - 0.1, C.white);
  s.box(W, 0.07, 0.07, 0, Y + RH * 0.52, z1 - 0.1, C.plankPale);
  // lamp posts in pairs, festoon bulbs strung between them
  const SPAN = 22;                                                     // first pair 21 m in, then every 22 m
  const festoon = [C.lampWarm, C.coral, C.lampWhite, C.turq, C.lampWarm, C.sun];
  const postZ = [];
  for (let z = z0 + Math.min(21, L * 0.3); z < z1 - 9; z += SPAN) postZ.push(z);
  postZ.forEach((z, i) => {
    for (const sx of [-1, 1]) {
      const x = sx * (hw - 0.2);
      s.cyl(0.07, 0.1, 3.9, 6, x, Y, z, C.bottle);
      s.cyl(0.16, 0.16, 0.16, 6, x, Y, z, C.bottle);
      s.beam([x, Y + 3.8, z], [x - sx * 0.75, Y + 4.05, z], 0.07, C.bottle);
      s.add(new THREE.ConeGeometry(0.34, 0.26, 6), C.bottle, { at: [x - sx * 0.75, Y + 3.98, z] });
      lamp.add(new THREE.SphereGeometry(0.2, 6, 4), C.lampWarm, { at: [x - sx * 0.75, Y + 3.72, z] });
      halos.add(x - sx * 0.75, Y + 3.7, z, C.amber, 3.6, 0, 0);
      if (i < postZ.length - 1) {
        const zn = postZ[i + 1], nbulb = 12;
        let prev = [x, Y + 3.5, z];
        for (let k = 1; k <= nbulb + 1; k++) {
          const u = k / (nbulb + 1), cur = [x, Y + 3.5 - Math.sin(u * Math.PI) * 0.9, z + (zn - z) * u];
          s.beam(prev, cur, 0.035, C.navy);
          if (k <= nbulb) lamp.add(new THREE.OctahedronGeometry(0.1, 0), festoon[(k + i * 2) % festoon.length], { at: [cur[0], cur[1] - 0.1, cur[2]] });
          prev = cur;
        }
      }
    }
    if (i < postZ.length - 1) {                                        // a bench against the west rail, mid-span
      const bz = z + SPAN * 0.25;
      s.box(0.46, 0.08, 1.8, -(hw - 0.55), Y + 0.44, bz, C.turq);
      s.box(0.08, 0.5, 1.8, -(hw - 0.3), Y + 0.5, bz, C.turq);
      for (const dz of [-0.7, 0.7]) s.box(0.4, 0.44, 0.08, -(hw - 0.55), Y, bz + dz, C.steelDark);
    }
  });
  // entrance arch with the sign
  const AZ = z0 + 1.2, AH = 4.7;
  for (const sx of [-1, 1]) {
    s.box(0.5, AH + 1.5, 0.5, sx * (hw - 0.1), Y, AZ, C.white);
    s.box(0.7, 0.5, 0.7, sx * (hw - 0.1), Y, AZ, C.coral);
    s.add(new THREE.ConeGeometry(0.42, 0.6, 4), C.coral, { at: [sx * (hw - 0.1), Y + AH + 1.8, AZ], rot: [0, Math.PI / 4, 0] });
  }
  s.box(W - 0.6, 1.72, 0.22, 0, Y + AH - 0.26, AZ, C.coral);
  const signW = W - 1.0, signH = 1.3;
  const sg = new Kit({ uv: true });
  for (const face of [1, -1]) {
    const pl = new THREE.PlaneGeometry(signW, signH);
    const uv = pl.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), 0.5 + uv.getY(i) * 0.5);
    sg.add(pl, 0xffffff, { at: [0, Y + AH + 0.6, AZ + face * 0.125], rot: [0, face > 0 ? 0 : Math.PI, 0] });
  }
  for (let i = 0; i < 11; i++) {
    const x = -signW / 2 + 0.2 + (i / 10) * (signW - 0.4);
    for (const f of [1, -1]) lamp.add(new THREE.OctahedronGeometry(0.11, 0), i % 2 ? C.lampWarm : C.lampWhite, { at: [x, Y + AH + 1.56, AZ + f * 0.16] });
    if (i % 2 === 0) halos.add(x, Y + AH + 1.56, AZ, C.lampWarm, 1.5, 0.6, i);
  }
  // kiosk at the sea end
  const KZ = z1 - 4.2;
  s.cyl(1.9, 1.9, 0.9, 8, 0, Y, KZ, C.turq);
  s.cyl(1.82, 1.82, 1.55, 8, 0, Y + 0.9, KZ, C.white);
  s.cyl(2.05, 2.05, 0.12, 8, 0, Y + 0.9, KZ, C.plankPale);
  s.box(1.3, 0.95, 0.1, 0, Y + 1.15, KZ - 1.72, C.glass);
  s.box(0.1, 0.95, 1.3, -1.72, Y + 1.15, KZ, C.glass);
  s.add(new THREE.ConeGeometry(2.9, 1.9, 8), (x, y, z, f) => (Math.floor(((Math.atan2(z, x) + TAU) % TAU) / (TAU / 8)) % 2 ? C.coral : C.cream), { at: [0, Y + 3.4, KZ] });
  s.cyl(0.05, 0.05, 1.7, 5, 0, Y + 4.3, KZ, C.navy);
  s.add(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(0.95, -0.25, 0),
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.95, -0.25, 0), new THREE.Vector3(0, -0.5, 0)]), C.sun, { at: [0, Y + 5.95, KZ] });
  lamp.box(0.5, 0.12, 0.5, 0, Y + 2.36, KZ - 1.95, C.lampWarm);
  halos.add(0, Y + 2.3, KZ - 2.1, C.amber, 3.6, 0, 0);

  g.add(s.mesh(), lamp.mesh(MAT.lamp, { cast: false }), sg.mesh(signMaterial(), { cast: false }), halos.points());
  ud.deck = { y: Y, w: W - 0.5, l: L };
  ud.footprint = { w: W + 1.2, d: L };
  ud.height = Y + AH + 2.4;
  const RC = Y + RH + 0.1;
  ud.colliders = [
    { x: -rx, z: 0, w: 0.3, d: L, h: RC }, { x: rx, z: 0, w: 0.3, d: L, h: RC }, { x: 0, z: z1 - 0.1, w: W, d: 0.3, h: RC },
    { x: -(hw - 0.1), z: AZ, w: 0.7, d: 0.7, h: AH + 2 }, { x: hw - 0.1, z: AZ, w: 0.7, d: 0.7, h: AH + 2 },
    { x: 0, z: KZ, w: 3.7, d: 3.7, h: 4.5 },
  ];
  ud.update = (t) => tickShared(t);
}

// ══════════════════════════════════════════════════════════════════════ BRIDGE ══
function bridge(g, ud, opts) {
  const L = Math.max(60, +opts.length || 160), RW = +opts.width || 10, Y = opts.deckY === undefined ? 0.05 : +opts.deckY;
  const s = new Kit(), lamp = new Kit(), halos = new Halos(), red = new Kit(), redHalos = new Halos();
  const z0 = -L / 2, z1 = L / 2, hw = RW / 2 + 1.0;                    // slab half-width (road + kerb walk each side)
  const TH = THREE.MathUtils.clamp(L * 0.27, 20, 42) + Y;              // tower top
  const ZT = L * 0.27, XC = hw + 1.05;                                 // tower stations, leg / cable line
  // deck
  s.box(hw * 2, 0.5, L, 0, Y - 0.5, 0, C.asphalt);
  for (const sx of [-1, 1]) {
    s.box(1.0, 0.16, L, sx * (RW / 2 + 0.5), Y, 0, C.pave);
    s.box(0.14, 0.02, L, sx * (RW / 2 - 0.5), Y, 0, C.lineWhite);
    s.box(0.5, 0.7, L, sx * (hw - 0.1), Y - 1.0, 0, C.cobalt);       // fascia girder
  }
  s.box(0.18, 0.02, L, 0, Y, 0, C.lineYellow);
  const nt = Math.max(2, Math.round(L / 15));
  for (let i = 1; i < nt; i++) {
    const z = z0 + (i / nt) * L;
    if (Math.abs(Math.abs(z) - ZT) < 5) continue;
    s.box(hw * 2 - 1.4, 13.6 + Y, 1.3, 0, -14.0, z, C.concreteDark, { top: C.concrete });
    s.box(hw * 2 - 0.6, 0.5, 1.9, 0, Y - 1.0, z, C.concrete);
  }
  // railings
  const RH = 1.15, rx = hw - 0.22, np = Math.round(L / 3.2);
  for (const sx of [-1, 1]) {
    for (let i = 0; i <= np; i++) s.box(0.14, RH, 0.14, sx * rx, Y + 0.16, z0 + 0.1 + (i / np) * (L - 0.2), C.white);
    s.box(0.2, 0.12, L, sx * rx, Y + 0.16 + RH, 0, C.white);
    s.box(0.08, 0.08, L, sx * rx, Y + 0.16 + RH * 0.55, 0, C.white);
    s.box(0.08, 0.08, L, sx * rx, Y + 0.16 + RH * 0.22, 0, C.white);
  }
  // towers
  const cableTop = TH - 1.3;
  for (const sz of [-1, 1]) {
    const z = sz * ZT;
    for (const sx of [-1, 1]) {
      const x = sx * XC;
      s.cyl(2.5, 3.1, 14.6, 8, x, -14, z, C.concreteDark, { top: C.concrete });
      const H = TH - 0.6;
      s.box(2.0, H * 0.42, 2.8, x, 0.6, z, C.white, { top: C.cream });
      s.box(1.7, H * 0.34, 2.4, x, 0.6 + H * 0.42, z, C.cream);
      s.box(1.4, H * 0.24 - 0.6, 2.0, x, 0.6 + H * 0.76, z, C.white);
      s.box(1.9, 0.5, 2.5, x, TH - 0.6, z, C.cobalt);
      s.add(new THREE.ConeGeometry(1.25, 1.7, 4), C.sun, { at: [x, TH + 0.75, z], rot: [0, Math.PI / 4, 0] });
      red.add(new THREE.OctahedronGeometry(0.3, 0), 0xffffff, { at: [x, TH + 1.9, z] });
      redHalos.add(x, TH + 1.9, z, C.red, 6.5, 0, 0);
    }
    const span = XC * 2 - 1.4;
    s.box(span, 1.5, 1.5, 0, 0.6 + TH * 0.4, z, C.cobalt);
    s.box(span, 1.2, 1.3, 0, TH * 0.74, z, C.cobalt);
    s.box(span, 1.0, 1.2, 0, TH - 2.0, z, C.cobalt);
    s.beam([-XC + 0.8, TH * 0.74 + 1.2, z], [XC - 0.8, TH - 2.0, z], 0.34, C.cobalt);
    s.beam([XC - 0.8, TH * 0.74 + 1.2, z], [-XC + 0.8, TH - 2.0, z], 0.34, C.cobalt);
    for (const sx of [-1, 1]) { lamp.box(0.5, 0.2, 0.5, sx * 2.4, 0.6 + TH * 0.4 - 0.2, z, C.lampWarm); halos.add(sx * 2.4, 0.3 + TH * 0.4, z, C.amber, 5, 0, 0); }
  }
  // anchor blocks at the four corners
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
    s.box(1.7, 15.8, 3.4, sx * XC, Y - 14, sz * (L / 2 - 1.7), C.concreteDark, { top: C.white });
    s.box(1.9, 0.3, 3.6, sx * XC, Y + 1.8, sz * (L / 2 - 1.7), C.coral);
  }
  // main cables, hangers and the necklace of lamps
  const low = Y + 3.0, anchorY = Y + 2.0, anchorZ = L / 2 - 1.7;
  const cableY = (z) => {
    const az = Math.abs(z);
    if (az <= ZT) return low + (cableTop - low) * (z / ZT) ** 2;
    const u = (az - ZT) / (anchorZ - ZT);
    return cableTop + (anchorY - cableTop) * u - Math.sin(u * Math.PI) * (cableTop - anchorY) * 0.09;
  };
  const stations = [];
  const NM = 22, NS = 8;
  for (let i = 0; i <= NS; i++) stations.push(-anchorZ + (i / NS) * (anchorZ - ZT));
  for (let i = 1; i <= NM; i++) stations.push(-ZT + (i / NM) * ZT * 2);
  for (let i = 1; i <= NS; i++) stations.push(ZT + (i / NS) * (anchorZ - ZT));
  for (const sx of [-1, 1]) {
    const x = sx * XC;
    for (let i = 0; i < stations.length - 1; i++) {
      const za = stations[i], zb = stations[i + 1];
      s.beam([x, cableY(za), za], [x, cableY(zb), zb], 0.36, C.cobalt, { sides: 5 });
    }
    for (let i = 1; i < stations.length - 1; i++) {
      const z = stations[i], cy = cableY(z);
      if (Math.abs(Math.abs(z) - ZT) < 1.5) continue;
      s.box(1.5, 0.26, 0.3, sx * (hw + 0.45), Y - 0.5, z, C.cobalt);                         // outrigger bracket
      if (cy - Y > 1.2) s.beam([x, cy, z], [x, Y - 0.3, z], 0.1, C.cream);
      lamp.add(new THREE.OctahedronGeometry(0.17, 0), C.lampWhite, { at: [x, cy + 0.32, z] });
      if (i % 2 === 0) halos.add(x, cy + 0.34, z, C.lampWarm, 2.1, 0, 0);
    }
  }
  g.add(s.mesh(), lamp.mesh(MAT.lamp, { cast: false }), red.mesh(MAT.beacon, { cast: false, receive: false }), halos.points(), redHalos.points(MAT.beaconHalo));
  ud.deck = { y: Y, w: RW, l: L };
  ud.footprint = { w: XC * 2 + 5.6, d: L };
  ud.height = TH + 2.2;
  ud.towerZ = ZT;
  const RC = Y + RH + 0.3;
  ud.colliders = [
    { x: -rx - 0.1, z: 0, w: 0.4, d: L, h: RC }, { x: rx + 0.1, z: 0, w: 0.4, d: L, h: RC },
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: sx * XC, z: sz * ZT, w: 2.2, d: 3.0, h: TH }))),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: sx * XC, z: sz * (L / 2 - 1.7), w: 1.9, d: 3.6, h: Y + 2.1 }))),
  ];
  ud.update = (t) => tickShared(t);
}

// ═════════════════════════════════════════════════════════════════ RADIO TOWER ══
function radioTower(g, ud) {
  const s = new Kit(), red = new Kit(), redHalos = new Halos(), lamp = new Kit(), halos = new Halos();
  const H = 60, B0 = 4.3, B1 = 0.75, N = 10;
  const half = (y) => B0 + (B1 - B0) * Math.pow(y / H, 0.72);
  const corner = (k, y) => { const h = half(y); return [k === 0 || k === 3 ? h : -h, y, k < 2 ? h : -h]; };
  const levels = [];
  for (let i = 0; i <= N; i++) levels.push(H * (1 - Math.pow(1 - i / N, 1.22)));
  for (let i = 0; i < N; i++) {
    const y0 = levels[i], y1 = levels[i + 1], col = i % 2 ? C.white : C.coral, t = 0.36 - i * 0.02;
    for (let k = 0; k < 4; k++) {
      const a0 = corner(k, y0), a1 = corner(k, y1), b0 = corner((k + 1) % 4, y0), b1 = corner((k + 1) % 4, y1);
      s.beam(a0, a1, t, col);
      s.beam(a1, b1, 0.15, col);
      s.beam(a0, b1, 0.11, col);
      if (i < 7) s.beam(b0, a1, 0.11, col);
    }
  }
  for (let k = 0; k < 4; k++) { const c = corner(k, 0); s.box(1.7, 0.7, 1.7, c[0], 0, c[2], C.concrete); }
  // platforms + dishes
  for (const [lv, n] of [[5, 3], [8, 2]]) {
    const y = levels[lv], h = half(y) + 0.75;
    s.box(h * 2, 0.16, h * 2, 0, y, 0, C.steelDark);
    for (let k = 0; k < 4; k++) { const a = [k === 0 || k === 3 ? h : -h, y + 1.05, k < 2 ? h : -h], b = [k === 1 || k === 0 ? -h : h, y + 1.05, k === 1 || k === 2 ? h : -h]; s.beam(a, b, 0.07, C.white); }
    for (let d = 0; d < n; d++) {
      const a = (d / n) * TAU + lv, dx = Math.cos(a), dz = Math.sin(a);
      const dish = new THREE.CylinderGeometry(1.15, 0.2, 0.5, 10);
      _q.setFromUnitVectors(Y_AXIS, _d.set(dx, 0.12, dz).normalize());
      _m.compose(_p.set(dx * (h + 0.3), y + 1.7, dz * (h + 0.3)), _q, _s.set(1, 1, 1));
      s.add(dish, C.white, { matrix: _m, top: C.steel });
    }
    s.cyl(0.45, 0.45, 1.5, 8, -h + 0.5, y + 0.16, h - 0.5, C.cream);
    for (let k = 0; k < 4; k += 2) { const c = corner(k, y); red.add(new THREE.OctahedronGeometry(0.2, 0), 0xffffff, { at: [c[0] * 1.2, y + 0.5, c[2] * 1.2] }); }
  }
  // antenna mast
  s.cyl(0.14, 0.2, 5, 6, 0, H, 0, C.white);
  s.cyl(0.09, 0.14, 5, 6, 0, H + 5, 0, C.coral);
  for (let i = 0; i < 3; i++) { s.beam([-1.1 + i * 0.25, H + 2.2 + i * 2.2, 0], [1.1 - i * 0.25, H + 2.2 + i * 2.2, 0], 0.07, C.white); s.beam([0, H + 3.2 + i * 2.2, -0.9 + i * 0.2], [0, H + 3.2 + i * 2.2, 0.9 - i * 0.2], 0.07, C.white); }
  red.add(new THREE.OctahedronGeometry(0.42, 0), 0xffffff, { at: [0, H + 10.4, 0] });
  redHalos.add(0, H + 10.4, 0, C.red, 10, 0, 0);
  redHalos.add(0, levels[5] + 0.5, 0, C.red, 5, 0, 0);
  // equipment hut
  s.box(3.6, 2.7, 2.8, 0, 0, 0, C.white, { top: C.cream });
  s.box(3.9, 0.22, 3.1, 0, 2.7, 0, C.steelDark);
  s.box(0.95, 1.9, 0.1, 0.6, 0, 1.42, C.coral);
  s.box(1.0, 0.7, 0.8, -1.0, 2.92, -0.4, C.steel);
  lamp.box(0.3, 0.16, 0.2, 0.6, 2.15, 1.48, C.lampWarm);
  halos.add(0.6, 2.1, 1.7, C.amber, 3, 0, 0);

  g.add(s.mesh(), red.mesh(MAT.beacon, { cast: false, receive: false }), lamp.mesh(MAT.lamp, { cast: false }), redHalos.points(MAT.beaconHalo), halos.points());
  ud.footprint = { w: 10.4, d: 10.4 };
  ud.height = H + 10.8;
  ud.colliders = [{ x: 0, z: 0, w: 3.8, d: 3.0, h: 3 }, ...[0, 1, 2, 3].map((k) => { const c = corner(k, 1); return { x: c[0], z: c[2], w: 1.7, d: 1.7, h: 9 }; })];
  ud.update = (t) => tickShared(t);
}

// ═════════════════════════════════════════════════════════════════ CLOCK TOWER ══
function clockTower(g, ud, opts) {
  const s = new Kit(), lamp = new Kit(), win = new Kit(), faces = new Kit({ uv: true }), halos = new Halos();
  s.box(8.0, 0.45, 8.0, 0, 0, 0, C.pave);
  s.box(6.9, 2.9, 6.9, 0, 0.45, 0, C.stone, { top: C.stoneDark });
  s.box(7.2, 0.35, 7.2, 0, 3.35, 0, C.terra);
  const S0 = 3.7, SH = 14.3;                                           // shaft
  s.box(5.3, SH, 5.3, 0, S0, 0, C.white, { top: C.cream });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.box(0.8, SH, 0.8, sx * 2.4, S0, sz * 2.4, C.stone);
  s.box(5.7, 0.3, 5.7, 0, S0 + 6.6, 0, C.terra);
  // door + slit windows
  s.box(1.9, 3.0, 0.5, 0, 0.45, 3.3, C.stoneDark);
  s.box(1.3, 2.3, 0.3, 0, 0.45, 3.5, C.woodDark);
  s.add(new THREE.CylinderGeometry(0.65, 0.65, 0.3, 10, 1, false, 0, Math.PI), C.woodDark, { at: [0, 2.75, 3.5], rot: [Math.PI / 2, Math.PI / 2, 0] });
  for (let f = 0; f < 4; f++) {
    const a = (f * Math.PI) / 2, dx = Math.sin(a), dz = Math.cos(a);
    for (const y of [7.4, 13.6]) win.add(new THREE.BoxGeometry(0.62, 1.7, 0.2), 0xffffff, { at: [dx * 2.66, y, dz * 2.66], rot: [0, a, 0] });
    for (const y of [7.4, 13.6]) s.add(new THREE.BoxGeometry(0.95, 0.2, 0.3), C.terra, { at: [dx * 2.68, y - 1.0, dz * 2.68], rot: [0, a, 0] });
  }
  // clock stage
  const K0 = S0 + SH;                                                  // 18.0
  s.box(6.3, 0.5, 6.3, 0, K0, 0, C.terra);
  s.box(5.5, 4.7, 5.5, 0, K0 + 0.5, 0, C.white, { top: C.cream });
  const CY = K0 + 2.85, FR = 1.85, FD = 2.75 + 0.14;
  for (let f = 0; f < 4; f++) {
    const a = (f * Math.PI) / 2, dx = Math.sin(a), dz = Math.cos(a);
    s.add(new THREE.CylinderGeometry(FR + 0.24, FR + 0.24, 0.2, 20), C.terra, { at: [dx * 2.78, CY, dz * 2.78], rot: [Math.PI / 2, 0, -a] });
    faces.add(new THREE.CircleGeometry(FR, 28), 0xffffff, { at: [dx * FD, CY, dz * FD], rot: [0, a, 0] });
  }
  s.box(6.4, 0.45, 6.4, 0, K0 + 5.2, 0, C.terra);
  // belfry
  const B0 = K0 + 5.65;
  s.box(5.0, 0.2, 5.0, 0, B0, 0, C.stoneDark);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.box(1.0, 3.7, 1.0, sx * 2.1, B0, sz * 2.1, C.white);
  for (let f = 0; f < 4; f++) {                                        // arch heads
    const a = (f * Math.PI) / 2, dx = Math.sin(a), dz = Math.cos(a);
    s.add(new THREE.BoxGeometry(3.3, 0.9, 0.9), C.white, { at: [dx * 2.1, B0 + 3.25, dz * 2.1], rot: [0, a, 0] });
    s.add(new THREE.BoxGeometry(0.5, 0.62, 0.3), C.terra, { at: [dx * 2.48, B0 + 3.1, dz * 2.48], rot: [0, a, 0] });
    s.add(new THREE.BoxGeometry(2.6, 0.14, 0.2), C.stoneDark, { at: [dx * 2.52, B0 + 0.95, dz * 2.52], rot: [0, a, 0] });
  }
  s.box(5.2, 0.6, 5.2, 0, B0 + 3.7, 0, C.white);
  s.cyl(0.06, 0.06, 0.9, 5, 0, B0 + 2.8, 0, C.navy);
  s.cyl(0.32, 1.0, 1.25, 8, 0, B0 + 1.5, 0, C.sun, { top: C.ochre });
  s.add(new THREE.IcosahedronGeometry(0.2, 0), C.navy, { at: [0, B0 + 1.35, 0] });
  lamp.box(3.0, 0.08, 3.0, 0, B0 + 3.6, 0, C.lampWarm);
  halos.add(0, B0 + 2.0, 0, C.amber, 7, 0, 0);
  s.box(6.2, 0.4, 6.2, 0, B0 + 4.3, 0, C.terra);
  // roof
  const RY = B0 + 4.7;
  s.add(new THREE.ConeGeometry(4.3, 4.8, 4), C.terra, { at: [0, RY + 2.4, 0], rot: [0, Math.PI / 4, 0], top: shade(C.terra, 1.15) });
  s.cyl(0.07, 0.07, 1.5, 5, 0, RY + 4.5, 0, C.navy);
  s.add(new THREE.IcosahedronGeometry(0.38, 0), C.sun, { at: [0, RY + 5.2, 0] });
  s.beam([-0.7, RY + 5.85, 0], [0.7, RY + 5.85, 0], 0.07, C.navy);

  // hands: one InstancedMesh (4 hour + 4 minute)
  const hg = new THREE.BoxGeometry(1, 1, 1); hg.translate(0, 0.38, 0);
  const hands = new THREE.InstancedMesh(hg, MAT.solid, 8);
  for (let i = 0; i < 8; i++) hands.setColorAt(i, _c.set(C.navy));
  hands.frustumCulled = false;
  const rotY = new THREE.Matrix4(), rotZ = new THREE.Matrix4(), scl = new THREE.Matrix4();
  let own = opts.hours === undefined ? null : +opts.hours, shown = -1;
  const setHands = (hrs) => {
    if (Math.abs(hrs - shown) < 1 / 720) return;
    shown = hrs;
    const ha = ((hrs % 12) / 12) * TAU, ma = (hrs % 1) * TAU;
    for (let f = 0; f < 4; f++) {
      const a = (f * Math.PI) / 2;
      rotY.makeRotationY(a);
      for (let k = 0; k < 2; k++) {
        rotZ.makeRotationZ(-(k ? ma : ha));
        scl.makeScale(k ? 0.14 : 0.2, k ? FR * 0.92 : FR * 0.62, 0.06);
        _m.multiplyMatrices(rotY, rotZ).multiply(scl);
        _m.setPosition(Math.sin(a) * (FD + 0.05 + k * 0.04), CY, Math.cos(a) * (FD + 0.05 + k * 0.04));
        hands.setMatrixAt(f * 2 + k, _m);
      }
    }
    hands.instanceMatrix.needsUpdate = true;
  };
  setHands(own === null ? (clockHours === null ? 17.5 : clockHours) : own);

  g.add(s.mesh(), faces.mesh(clockMaterial(), { cast: false }), hands, win.mesh(MAT.window, { cast: false }), lamp.mesh(MAT.lamp, { cast: false }), halos.points());
  ud.footprint = { w: 8, d: 8 };
  ud.height = RY + 5.9;
  ud.colliders = [{ x: 0, z: 0, w: 7.2, d: 7.2, h: 34 }];
  ud.setTime = (hours) => { own = hours === null || hours === undefined ? null : +hours; };
  ud.update = (t) => { tickShared(t); setHands(own !== null ? own : clockHours !== null ? clockHours : 17.5 + t / 60); };
}

// ════════════════════════════════════════════════════════════════ HARBOR CRANE ══
function harborCrane(g, ud) {
  const s = new Kit(), lamp = new Kit(), win = new Kit(), halos = new Halos(), red = new Kit(), redHalos = new Halos();
  const LX = 7.2, LZ = 8, LEGTOP = 26, GY = 27.4;                     // leg stations, girder underside
  const Y1 = C.sun, Y2 = shade(C.sun, 0.9);
  // bogies + sill beams
  for (const sz of [-1, 1]) {
    s.box(17.4, 1.25, 1.7, 0, 0.95, sz * LZ, Y2);
    for (const sx of [-1, 1]) { s.box(3.4, 0.95, 1.3, sx * LX, 0, sz * LZ, C.asphalt); s.box(1.5, 24, 1.5, sx * LX, 2.2, sz * LZ, Y1, { top: Y1 }); }
    s.box(15.6, 1.5, 1.3, 0, LEGTOP, sz * LZ, Y1);
  }
  for (const sx of [-1, 1]) {
    s.box(1.1, 1.3, 16, sx * LX, 12.5, 0, Y2);
    s.box(1.3, 1.5, 17.4, sx * LX, LEGTOP, 0, Y1);
    s.beam([sx * LX, 13.8, -LZ], [sx * LX, LEGTOP, LZ], 0.75, Y2);
    s.beam([sx * LX, 2.6, LZ], [sx * LX, 12.5, -LZ + 1], 0.6, Y2);
  }
  s.beam([-LX, 14, -LZ], [LX, LEGTOP, -LZ], 0.6, Y2);
  s.beam([LX, 14, -LZ], [-LX, LEGTOP, -LZ], 0.6, Y2);
  // stair tower up one leg
  for (let i = 0; i < 6; i++) {
    const ya = 2.2 + i * 4, zz = i % 2 ? [-LZ + 1.2, -LZ + 4.6] : [-LZ + 4.6, -LZ + 1.2];
    s.beam([LX + 1.2, ya, zz[0]], [LX + 1.2, ya + 4, zz[1]], 0.16, C.steelDark, { t2: 0.7 });
    s.box(0.9, 0.1, 0.9, LX + 1.2, ya + 4, zz[1], C.steelDark);
  }
  // twin boom girders + ties
  const ZB = -15, ZF = 48;
  for (const sx of [-1, 1]) s.box(1.15, 1.9, ZF - ZB, sx * 2.7, GY, (ZF + ZB) / 2, Y1);
  for (let z = ZB + 1; z <= ZF - 0.5; z += 5.5) s.box(4.3, 0.5, 0.5, 0, GY + 1.2, z, Y2);
  s.box(6.6, 0.4, 1.4, 0, GY + 1.9, ZF - 0.7, C.coral);
  // apex frame + stays
  const AP = [0, 41.5, LZ - 2.5];
  for (const sx of [-1, 1]) {
    s.beam([sx * LX, LEGTOP + 1.4, LZ], [sx * 1.5, AP[1], AP[2]], 0.85, Y1);
    s.beam([sx * LX, LEGTOP + 1.4, -LZ], [sx * 1.5, AP[1], AP[2]], 0.6, Y1);
    s.beam([sx * 1.5, AP[1], AP[2]], [sx * 2.7, GY + 1.9, ZF - 2], 0.3, Y2);
    s.beam([sx * 1.5, AP[1], AP[2]], [sx * 2.7, GY + 1.9, 27], 0.26, Y2);
    s.beam([sx * 1.5, AP[1], AP[2]], [sx * 2.7, GY + 1.9, ZB + 1], 0.3, Y2);
  }
  s.box(4.2, 0.9, 1.2, 0, AP[1] - 0.5, AP[2], Y1);
  red.add(new THREE.OctahedronGeometry(0.36, 0), 0xffffff, { at: [0, AP[1] + 0.9, AP[2]] });
  redHalos.add(0, AP[1] + 0.9, AP[2], C.red, 8, 0, 0);
  red.add(new THREE.OctahedronGeometry(0.26, 0), 0xffffff, { at: [0, GY + 2.6, ZF - 0.7] });
  redHalos.add(0, GY + 2.6, ZF - 0.7, C.red, 5, 0, 0);
  // machinery house
  s.box(7.0, 4.0, 9.5, 0, GY + 1.9, -9.2, C.white, { top: C.cream });
  s.box(7.04, 0.9, 9.54, 0, GY + 2.5, -9.2, C.cobalt);
  s.box(7.5, 0.3, 10, 0, GY + 5.9, -9.2, C.steelDark);
  for (const sx of [-1, 1]) for (const dz of [-2.4, 0.4]) win.add(new THREE.BoxGeometry(0.12, 0.9, 1.5), 0xffffff, { at: [sx * 3.52, GY + 4.6, -9.2 + dz] });
  // floodlights under the boom
  for (const z of [3, 15, 27, 39, 46]) for (const sx of [-1, 1]) { lamp.box(0.6, 0.18, 0.9, sx * 2.7, GY - 0.18, z, C.lampWhite); if (sx > 0) halos.add(0, GY - 0.4, z, C.lampWarm, 6.5, 0, 0); }

  // trolley + cab (shuttles along the boom)
  const tk = new Kit();
  tk.box(6.4, 0.55, 3.4, 0, -0.75, 0, C.steelDark);
  tk.box(2.5, 2.5, 2.9, -2.1, -3.3, 0.2, C.cobalt, { top: shade(C.cobalt, 1.2) });
  tk.box(2.7, 0.2, 3.1, -2.1, -0.82, 0.2, C.white);
  tk.box(2.3, 1.0, 0.1, -2.1, -2.25, 1.68, C.glass);
  tk.box(0.1, 1.0, 2.3, -3.37, -2.25, 0.2, C.glass);
  tk.box(2.3, 0.1, 1.0, -2.1, -3.34, 1.1, C.glass);
  const trolley = new THREE.Group();
  trolley.add(tk.mesh(MAT.solid, { receive: false }));
  // hoist ropes (unit length, scaled in y) and spreader + box
  const rk = new Kit();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rk.box(0.07, 1, 0.07, sx * 2.2, -1, sz * 0.9, C.navy);
  const ropes = rk.mesh(MAT.solid, { cast: false, receive: false });
  const sk = new Kit();
  sk.box(12.5, 0.4, 2.5, 0, -0.4, 0, Y2);
  sk.box(2.2, 0.7, 2.2, 0, 0, 0, C.steelDark);
  sk.box(12.2, 2.6, 2.44, 0, -3.02, 0, C.coral, { top: shade(C.coral, 1.1) });
  for (const sx of [-1, 1]) sk.box(0.12, 2.5, 2.3, sx * 6.12, -2.97, 0, shade(C.coral, 0.8));
  const spreader = sk.mesh(MAT.solid, {});
  trolley.add(ropes, spreader);
  trolley.position.set(0, GY, 20);

  g.add(s.mesh(), lamp.mesh(MAT.lamp, { cast: false }), win.mesh(MAT.window, { cast: false }), red.mesh(MAT.beacon, { cast: false, receive: false }), trolley, halos.points(), redHalos.points(MAT.beaconHalo));
  const ss = THREE.MathUtils.smootherstep;
  const work = (t) => {                              // quay → ship → quay; the box dips onto the stack, then down to a truck lane
    const ph = (t / 64) % 1;
    const out = ss(ph, 0.02, 0.36) - ss(ph, 0.52, 0.86);
    trolley.position.z = 0.5 + out * 43;
    const atShip = ss(ph, 0.36, 0.44) - ss(ph, 0.44, 0.52);
    const atQuay = ph > 0.5 ? ss(ph, 0.86, 0.93) - ss(ph, 0.93, 1.0) : 0;
    const drop = 2.2 + atShip * 1.1 + atQuay * 16.6;
    ropes.scale.y = drop;
    spreader.position.y = -0.75 - drop;
  };
  work(0);
  ud.footprint = { w: 18.5, d: 18.5 };
  ud.reach = { front: ZF, back: -ZB };                 // boom overhang beyond the origin, metres
  ud.height = AP[1] + 1.3;
  ud.colliders = [{ x: 0, z: -LZ, w: 17.6, d: 2.0, h: 2.3 }, { x: 0, z: LZ, w: 17.6, d: 2.0, h: 2.3 }];
  ud.update = (t) => { tickShared(t); work(t); };
}

// ══════════════════════════════════════════════════════════════════ CARGO SHIP ══
function cargoShip(g, ud, opts) {
  const s = new Kit(), win = new Kit(), lamp = new Kit(), halos = new Halos();
  const r = rng(opts.seed || 77);
  // hull stations: z, half-beam at deck / waterline / keel, deck height, stem rake (z shift at deck)
  const ST = [
    [-55, 5.6, 4.4, 1.6, 7.6, -1.2], [-50, 8.1, 7.3, 4.4, 7.4, 0], [-40, 8.5, 8.3, 6.6, 7.2, 0], [0, 8.5, 8.5, 7.0, 7.2, 0],
    [28, 8.5, 8.3, 6.4, 7.2, 0], [41, 7.0, 5.6, 3.0, 7.8, 0], [49, 4.2, 2.4, 0.9, 8.6, 0.6], [54, 0.3, 0.12, 0.05, 9.4, 2.4],
  ];
  const YK = -3.4, YW = 0.2, YS = 1.0;
  const rows = (st) => {
    const [z, hd, hwl, hk, yd, rake] = st, f = (YS - YW) / (yd - YW);
    return [[hk, YK, z], [hwl, YW, z + rake * 0.15], [hwl + (hd - hwl) * f, YS, z + rake * 0.25], [hd, yd, z + rake], [hd - 0.25, yd + 0.9, z + rake]];
  };
  const bandCol = [C.rust, C.white, C.hull, C.hull];
  const pts = [], cols = [];
  const tri = (a, b, c, col) => { pts.push(...a, ...b, ...c); _c.set(col); for (let i = 0; i < 3; i++) cols.push(_c.r, _c.g, _c.b); };
  const quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };
  for (let i = 0; i < ST.length - 1; i++) {
    const A = rows(ST[i]), B = rows(ST[i + 1]);
    for (let k = 0; k < 4; k++) {
      // port side (+x) and starboard (−x), wound outward
      quad([A[k][0], A[k][1], A[k][2]], [A[k + 1][0], A[k + 1][1], A[k + 1][2]], [B[k + 1][0], B[k + 1][1], B[k + 1][2]], [B[k][0], B[k][1], B[k][2]], bandCol[k]);
      quad([-A[k][0], A[k][1], A[k][2]], [-B[k][0], B[k][1], B[k][2]], [-B[k + 1][0], B[k + 1][1], B[k + 1][2]], [-A[k + 1][0], A[k + 1][1], A[k + 1][2]], bandCol[k]);
    }
    // inner face of the bulwark, deck, bottom
    quad([A[4][0], A[4][1], A[4][2]], [A[3][0] - 0.25, A[3][1], A[3][2]], [B[3][0] - 0.25, B[3][1], B[3][2]], [B[4][0], B[4][1], B[4][2]], C.white);
    quad([-A[4][0], A[4][1], A[4][2]], [-B[4][0], B[4][1], B[4][2]], [-B[3][0] + 0.25, B[3][1], B[3][2]], [-A[3][0] + 0.25, A[3][1], A[3][2]], C.white);
    quad([-A[3][0], A[3][1], A[3][2]], [A[3][0], A[3][1], A[3][2]], [B[3][0], B[3][1], B[3][2]], [-B[3][0], B[3][1], B[3][2]], C.deckGreen);
    quad([A[0][0], A[0][1], A[0][2]], [-A[0][0], A[0][1], A[0][2]], [-B[0][0], B[0][1], B[0][2]], [B[0][0], B[0][1], B[0][2]], C.rust);
  }
  { // transom
    const A = rows(ST[0]);
    for (let k = 0; k < 4; k++) quad([-A[k][0], A[k][1], A[k][2]], [-A[k + 1][0], A[k + 1][1], A[k + 1][2]], [A[k + 1][0], A[k + 1][1], A[k + 1][2]], [A[k][0], A[k][1], A[k][2]], bandCol[k]);
  }
  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  hullGeo.computeVertexNormals();
  hullGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  s.parts.push(hullGeo);

  // containers
  const CW = 2.44, CH = 2.6, CL = 12.2, DECK = 7.2;
  const bays = [-17.5, -4.8, 7.9, 20.6, 33.3];
  bays.forEach((bz, bi) => {
    const nrow = bi === 4 ? 4 : 6, base = bi === 4 ? 2 : 3 + (bi % 2);
    s.box(nrow * (CW + 0.14) + 0.4, 0.5, CL + 0.4, 0, DECK, bz, C.steelDark);
    for (let row = 0; row < nrow; row++) {
      const x = (row - (nrow - 1) / 2) * (CW + 0.14);
      const tiers = Math.max(1, base + (Math.abs(row - (nrow - 1) / 2) < 1.6 ? 1 : 0) - (r() < 0.3 ? 1 : 0));
      for (let t = 0; t < tiers; t++) {
        const base = CONTAINER_COLORS[Math.floor(r() * CONTAINER_COLORS.length)], k = 0.92 + r() * 0.14;
        const col = shade(base, k), dark = shade(base, k * 0.72);
        const y0 = DECK + 0.5 + t * CH;
        s.box(CW - 0.1, CH - 0.04, CL - 0.16, x, y0, bz, col);
        for (const sz of [-1, 1]) s.box(CW, CH - 0.04, 0.14, x, y0, bz + sz * (CL / 2 - 0.07), dark);
        s.box(CW, 0.12, CL, x, y0 + CH - 0.16, bz, dark);
      }
    }
  });
  // forecastle gear + foremast
  s.box(2.6, 0.9, 2.2, 0, 8.3, 46, C.steelDark);
  s.cyl(0.5, 0.5, 0.8, 8, -1.9, 8.2, 44, C.coral); s.cyl(0.5, 0.5, 0.8, 8, 1.9, 8.2, 44, C.coral);
  s.cyl(0.16, 0.24, 8.5, 6, 0, 8.4, 43, C.white);
  s.beam([-1.6, 15, 43], [1.6, 15, 43], 0.12, C.white);
  lamp.add(new THREE.OctahedronGeometry(0.22, 0), C.lampWhite, { at: [0, 17.1, 43] });
  halos.add(0, 17.1, 43, C.lampWhite, 4, 0, 0);
  // accommodation block aft
  const HZ = -37.5;
  const decks = [[15.6, 3.0, 13.0], [14.6, 2.9, 12.2], [13.6, 2.9, 11.4], [12.6, 2.8, 10.6]];
  let y = DECK;
  decks.forEach(([w, h, d], i) => {
    s.box(w, h, d, 0, y, HZ - (13 - d) / 2, C.white, { top: C.cream });
    s.box(w + 0.5, 0.16, d + 0.5, 0, y + h, HZ - (13 - d) / 2, C.steel);
    const front = HZ - (13 - d) / 2 + d / 2 + 0.06, nwin = 6 - (i > 2 ? 1 : 0);
    for (let k = 0; k < nwin; k++) {
      const x = (k - (nwin - 1) / 2) * 2.0;
      const lit = r() < 0.6;
      (lit ? win : s).add(new THREE.BoxGeometry(1.1, 0.95, 0.12), lit ? 0xffffff : C.glass, { at: [x, y + h * 0.58, front] });
    }
    for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) {
      const lit = r() < 0.45;
      (lit ? win : s).add(new THREE.BoxGeometry(0.12, 0.9, 1.0), lit ? 0xffffff : C.glass, { at: [sx * (w / 2 + 0.06), y + h * 0.58, HZ - (13 - d) / 2 - d / 2 + 1.8 + k * ((d - 3.6) / 3)] });
    }
    y += h;
  });
  // bridge with wings
  s.box(17.4, 2.8, 6.4, 0, y, HZ + 1.6, C.white);
  s.box(17.44, 1.05, 6.44, 0, y + 1.2, HZ + 1.6, C.glass);
  for (let k = -4; k <= 4; k++) s.box(0.16, 1.05, 6.5, k * 2.05, y + 1.2, HZ + 1.6, C.white);
  s.box(17.9, 0.26, 7.0, 0, y + 2.8, HZ + 1.6, C.steel);
  const BR = y + 3.06;
  s.cyl(0.14, 0.2, 5.2, 6, 0, BR, HZ + 1.2, C.white);
  s.beam([-1.8, BR + 3.6, HZ + 1.2], [1.8, BR + 3.6, HZ + 1.2], 0.1, C.white);
  s.box(2.6, 0.22, 0.4, 0, BR + 2.3, HZ + 1.5, C.steelDark);
  lamp.add(new THREE.OctahedronGeometry(0.22, 0), C.lampWhite, { at: [0, BR + 5.3, HZ + 1.2] });
  halos.add(0, BR + 5.3, HZ + 1.2, C.lampWhite, 4.5, 0, 0);
  lamp.add(new THREE.OctahedronGeometry(0.2, 0), C.red, { at: [8.75, y + 2.3, HZ + 3.6] });
  lamp.add(new THREE.OctahedronGeometry(0.2, 0), C.green, { at: [-8.75, y + 2.3, HZ + 3.6] });
  halos.add(9.0, y + 2.3, HZ + 3.6, C.red, 3.4, 0, 0);
  halos.add(-9.0, y + 2.3, HZ + 3.6, C.green, 3.4, 0, 0);
  // funnel
  const FZ = HZ - 4.6;
  s.add(new THREE.CylinderGeometry(1.7, 2.1, 4.6, 8), C.coral, { at: [0, BR + 2.3, FZ], scale: [1, 1, 1.35], top: shade(C.coral, 1.1) });
  s.add(new THREE.CylinderGeometry(1.76, 1.82, 0.9, 8), C.white, { at: [0, BR + 3.2, FZ], scale: [1, 1, 1.35] });
  s.add(new THREE.CylinderGeometry(1.62, 1.72, 0.8, 8), C.navy, { at: [0, BR + 5.0, FZ], scale: [1, 1, 1.35] });
  // lifeboat + stern light
  s.add(new THREE.CapsuleGeometry(0.95, 3.4, 2, 6), C.coral, { at: [6.3, DECK + 2.2, HZ - 9.5], rot: [Math.PI / 2 - 0.35, 0, 0] });
  s.beam([6.3, DECK, HZ - 11.2], [6.3, DECK + 1.6, HZ - 10.8], 0.2, C.steelDark);
  lamp.add(new THREE.OctahedronGeometry(0.2, 0), C.lampWhite, { at: [0, DECK + 1.6, -55.6] });
  halos.add(0, DECK + 1.6, -56, C.lampWhite, 3, 0, 0);
  for (const sx of [-1, 1]) { lamp.box(0.5, 0.14, 0.5, sx * 5.5, DECK + 2.86, HZ + 6.0, C.lampWarm); halos.add(sx * 5.5, DECK + 2.6, HZ + 6.6, C.amber, 5, 0, 0); }

  const hull = new THREE.Group();
  hull.add(s.mesh(), win.mesh(MAT.window, { cast: false }), lamp.mesh(MAT.lamp, { cast: false }), halos.points());
  g.add(hull);
  ud.footprint = { w: 17.6, d: 112 };
  ud.height = BR + 5.6;
  ud.colliders = [{ x: 0, z: -9, w: 17.4, d: 94, h: 12 }, { x: 0, z: 46, w: 9, d: 17, h: 12 }];
  ud.update = (t) => {
    tickShared(t);
    hull.position.y = Math.sin(t * 0.55) * 0.14;
    hull.rotation.z = Math.sin(t * 0.41 + 1) * 0.009;
    hull.rotation.x = Math.sin(t * 0.33) * 0.004;
  };
}

// ═════════════════════════════════════════════════════════════════ WATER TOWER ══
function waterTower(g, ud) {
  const s = new Kit(), band = new Kit({ uv: true }), red = new Kit(), redHalos = new Halos(), lamp = new Kit(), halos = new Halos();
  const NL = 6, RT = 3.5, RB = 4.7, TY = 12.8;
  const leg = (i, y) => { const a = ((i + 0.5) / NL) * TAU, rr = RB + (RT - RB) * (y / TY); return [Math.cos(a) * rr, y, Math.sin(a) * rr]; };
  for (let i = 0; i < NL; i++) {
    s.beam(leg(i, 0), leg(i, TY + 0.6), 0.46, C.deep, { t2: 0.36 });
    const f = leg(i, 0); s.box(1.2, 0.5, 1.2, f[0], 0, f[2], C.concrete);
    for (const y of [4.4, 8.8]) s.beam(leg(i, y), leg((i + 1) % NL, y), 0.22, C.deep);
    for (const [ya, yb] of [[0.5, 4.4], [4.4, 8.8], [8.8, TY]]) { s.beam(leg(i, ya), leg((i + 1) % NL, yb), 0.08, C.steel); s.beam(leg((i + 1) % NL, ya), leg(i, yb), 0.08, C.steel); }
  }
  s.cyl(0.55, 0.62, TY + 0.8, 8, 0, 0, 0, C.white, { top: C.cream });
  s.cyl(1.0, 1.0, 0.6, 8, 0, 0, 0, C.concrete);
  // tank
  s.cyl(4.3, 1.3, 1.7, 12, 0, TY - 0.3, 0, shade(C.white, 0.9));
  s.cyl(5.0, 5.0, 0.18, 12, 0, TY + 1.4, 0, C.steelDark);
  s.ring(4.9, 0.06, 0, TY + 2.5, 0, C.deep, { tubular: 24 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; s.box(0.08, 1.0, 0.08, Math.cos(a) * 4.9, TY + 1.55, Math.sin(a) * 4.9, C.deep); }
  s.cyl(4.3, 4.3, 5.2, 18, 0, TY + 1.4, 0, C.white, { top: C.cream, rot: [0, 0.5 + Math.PI / 2, 0] });
  s.cyl(4.34, 4.34, 0.3, 18, 0, TY + 2.35, 0, C.turq, { rot: [0, 0.5 + Math.PI / 2, 0] });
  s.cyl(4.34, 4.34, 0.3, 18, 0, TY + 4.55, 0, C.turq, { rot: [0, 0.5 + Math.PI / 2, 0] });
  for (let h = 0; h < 3; h++) {                                         // lettering: three copies round the tank
    const cyl = new THREE.CylinderGeometry(4.345, 4.345, 1.75, 6, 1, true, (h * TAU) / 3 + 0.5, TAU / 3);
    const uv = cyl.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * 0.5);
    band.add(cyl, 0xffffff, { at: [0, TY + 3.6, 0] });
  }
  s.add(new THREE.ConeGeometry(4.75, 2.5, 16), C.coral, { at: [0, TY + 7.85, 0], top: shade(C.coral, 1.12) });
  s.cyl(0.35, 0.5, 0.5, 8, 0, TY + 9.0, 0, C.white);
  red.add(new THREE.OctahedronGeometry(0.3, 0), 0xffffff, { at: [0, TY + 9.8, 0] });
  redHalos.add(0, TY + 9.8, 0, C.red, 6, 0, 0);
  // ladder
  const la = leg(0, 0.2), lb = leg(0, TY + 1.4);
  for (const off of [-0.28, 0.28]) s.beam([la[0] * 1.06 + off * 0.5, la[1], la[2] * 1.06 - off * 0.86], [lb[0] * 1.3 + off * 0.5, lb[1], lb[2] * 1.3 - off * 0.86], 0.07, C.steel);
  for (let k = 1; k < 12; k++) { const u = k / 12, x = la[0] * 1.06 + (lb[0] * 1.3 - la[0] * 1.06) * u, yy = la[1] + (lb[1] - la[1]) * u, z = la[2] * 1.06 + (lb[2] * 1.3 - la[2] * 1.06) * u; s.beam([x - 0.14, yy, z + 0.24], [x + 0.14, yy, z - 0.24], 0.05, C.steel); }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; lamp.box(0.3, 0.2, 0.3, Math.cos(a) * 4.7, TY + 1.58, Math.sin(a) * 4.7, C.lampWarm); halos.add(Math.cos(a) * 4.8, TY + 1.9, Math.sin(a) * 4.8, C.amber, 4, 0, 0); }

  g.add(s.mesh(), band.mesh(signMaterial(), { cast: false }), red.mesh(MAT.beacon, { cast: false, receive: false }), lamp.mesh(MAT.lamp, { cast: false }), redHalos.points(MAT.beaconHalo), halos.points());
  ud.footprint = { w: 10.4, d: 10.4 };
  ud.height = TY + 10.2;
  ud.colliders = [{ x: 0, z: 0, w: 2, d: 2, h: 13 }, ...Array.from({ length: NL }, (_, i) => { const p = leg(i, 0.5); return { x: p[0], z: p[2], w: 1.2, d: 1.2, h: 10 }; })];
  ud.update = (t) => tickShared(t);
}

// ════════════════════════════════════════════════════════════════ PLAZA STATUE ══
function plazaStatue(g, ud) {
  const s = new Kit(), k = new Kit(), lamp = new Kit(), halos = new Halos();
  // stepped octagonal plinth
  s.cyl(3.6, 3.7, 0.36, 8, 0, 0, 0, C.pave);
  s.cyl(2.9, 3.0, 0.36, 8, 0, 0.36, 0, C.stone);
  s.cyl(2.1, 2.3, 0.9, 8, 0, 0.72, 0, C.white, { top: C.cream });
  s.cyl(2.32, 2.32, 0.16, 8, 0, 0.94, 0, C.terra);
  const TOP = 1.62, CY = TOP + 3.3;
  // the sun: a great faceted ring standing on edge
  s.add(new THREE.TorusGeometry(2.75, 0.36, 6, 30), C.sun, { at: [0, CY, 0], rot: [0, 0.38, 0], top: C.ochre });
  s.box(1.5, 0.5, 0.9, 0, TOP, 0, C.stoneDark, { rot: [0, 0.38, 0] });
  // the tide: a tapering ribbon that rises from the plinth, threads the ring and curls into a crest
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.9, TOP - 0.25, 1.1), new THREE.Vector3(-2.1, TOP + 1.5, 0.9), new THREE.Vector3(-1.4, TOP + 3.3, -0.5), new THREE.Vector3(0.3, TOP + 4.3, -0.3),
    new THREE.Vector3(1.7, TOP + 5.3, 0.9), new THREE.Vector3(1.5, TOP + 6.9, 1.6), new THREE.Vector3(0.2, TOP + 7.3, 1.0), new THREE.Vector3(-0.2, TOP + 6.4, 0.5),
  ]);
  const TS = 44, RS = 5;
  const tube = new THREE.TubeGeometry(curve, TS, 0.5, RS, false);
  { const p = tube.attributes.position, c = new THREE.Vector3();
    for (let i = 0; i <= TS; i++) {
      const u = i / TS; curve.getPointAt(u, c);
      const f = 1.05 - 0.85 * Math.pow(u, 1.6);
      for (let j = 0; j <= RS; j++) { const idx = i * (RS + 1) + j; p.setXYZ(idx, c.x + (p.getX(idx) - c.x) * f, c.y + (p.getY(idx) - c.y) * f, c.z + (p.getZ(idx) - c.z) * f); }
    } }
  s.add(tube, C.deep, { top: C.turq });
  // kinetic part: a coral hoop and a cobalt gem that turn slowly inside the sun
  k.add(new THREE.TorusGeometry(1.55, 0.2, 5, 22), C.coral, { rot: [1.05, 0, 0.3] });
  k.add(new THREE.IcosahedronGeometry(0.68, 0), C.cobalt, {});
  const mobile = k.mesh(MAT.solid, {});
  mobile.position.set(0, CY, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    lamp.cyl(0.2, 0.26, 0.2, 6, Math.cos(a) * 3.15, 0.36, Math.sin(a) * 3.15, C.lampWarm);
    halos.add(Math.cos(a) * 3.1, 0.75, Math.sin(a) * 3.1, C.amber, 3.4, 0, 0);
  }
  g.add(s.mesh(), mobile, lamp.mesh(MAT.lamp, { cast: false }), halos.points());
  ud.footprint = { w: 7.4, d: 7.4 };
  ud.height = TOP + 7.5;
  ud.colliders = [{ x: 0, z: 0, w: 6.0, d: 6.0, h: 1.6 }];
  ud.update = (t) => { tickShared(t); mobile.rotation.y = t * 0.3; mobile.rotation.x = Math.sin(t * 0.21) * 0.25; };
}

// ═════════════════════════════════════════════════════════════ LIFEGUARD TOWER ══
function lifeguardTower(g, ud) {
  const s = new Kit(), lamp = new Kit(), halos = new Halos();
  const PY = 2.3, ZC = -2.3;                       // platform height; shift so the footprint (hut + ramp) is centred
  const P = (x, y, z) => [x, y, z + ZC];
  // platform + stilts
  s.box(3.8, 0.18, 4.6, 0, PY - 0.18, ZC + 0.3, C.plank);
  for (const sx of [-1, 1]) for (const [zt, zb] of [[-1.7, -2.15], [2.3, 2.75]]) {
    s.beam(P(sx * 1.55, PY - 0.18, zt), P(sx * 1.95, -0.3, zb), 0.22, C.white);
  }
  for (const sx of [-1, 1]) { s.beam(P(sx * 1.6, PY - 0.3, -1.7), P(sx * 1.9, 0.3, 2.65), 0.1, C.plankPale); s.beam(P(sx * 1.6, PY - 0.3, 2.3), P(sx * 1.9, 0.3, -2.05), 0.1, C.plankPale); }
  s.beam(P(-1.75, 1.0, -1.93), P(1.75, 1.0, -1.93), 0.1, C.plankPale);
  // hut
  s.box(3.1, 2.25, 2.7, 0, PY, ZC - 0.45, C.white, { top: C.cream });
  s.box(3.14, 0.62, 2.74, 0, PY + 0.25, ZC - 0.45, C.coral);
  s.box(1.9, 0.95, 0.1, 0, PY + 1.05, ZC + 0.9, C.glass);
  s.add(new THREE.BoxGeometry(2.1, 0.07, 0.95), C.cobalt, { at: [0, PY + 2.15, ZC + 1.32], rot: [0.5, 0, 0] });
  s.box(2.0, 0.08, 0.34, 0, PY + 0.98, ZC + 1.05, C.plankPale);
  s.box(0.1, 1.75, 0.85, 1.56, PY, ZC - 0.5, C.cobalt);
  // roof: one slope, shading the front porch
  s.add(new THREE.BoxGeometry(4.4, 0.16, 5.0), C.coral, { at: [0, PY + 2.62, ZC + 0.2], rot: [-0.14, 0, 0] });
  s.add(new THREE.BoxGeometry(4.5, 0.26, 0.16), C.white, { at: [0, PY + 2.92, ZC + 2.66], rot: [-0.14, 0, 0] });
  for (const sx of [-1, 1]) s.box(0.12, 2.75, 0.12, sx * 1.75, PY, ZC + 2.4, C.white);
  // porch rail (open in the middle for the ramp)
  for (const sx of [-1, 1]) {
    s.box(0.1, 0.9, 1.6, sx * 1.8, PY, ZC + 1.7, C.white, {});
    s.box(1.15, 0.1, 0.1, sx * 1.3, PY + 0.9, ZC + 2.48, C.white);
    s.box(1.15, 0.08, 0.08, sx * 1.3, PY + 0.45, ZC + 2.48, C.white);
  }
  // ramp down the front
  const RL = 4.9, ang = Math.atan2(PY, RL), rlen = Math.hypot(PY, RL);
  s.add(new THREE.BoxGeometry(1.3, 0.12, rlen), C.plank, { at: [0, PY / 2 - 0.1, ZC + 2.55 + RL / 2], rot: [ang, 0, 0] });
  for (const sx of [-1, 1]) {
    s.add(new THREE.BoxGeometry(0.08, 0.08, rlen), C.white, { at: [sx * 0.66, PY / 2 + 0.75, ZC + 2.55 + RL / 2], rot: [ang, 0, 0] });
    for (const u of [0.05, 0.5, 0.95]) s.box(0.08, 0.9, 0.08, sx * 0.66, PY * (1 - u) - 0.1, ZC + 2.55 + RL * u, C.white);
  }
  // life ring, rescue board, lamp, flagpole
  s.add(new THREE.TorusGeometry(0.36, 0.1, 5, 12), C.coral, { at: [-1.6, PY + 1.25, ZC - 0.3], rot: [0, Math.PI / 2, 0] });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; s.box(0.07, 0.24, 0.24, -1.66, PY + 1.13 + Math.sin(a) * 0.36, ZC - 0.3 + Math.cos(a) * 0.36, C.white); }
  s.add(new THREE.SphereGeometry(1, 8, 5), C.sun, { at: [2.2, 1.3, ZC + 0.4], rot: [0, 0, 0.2], scale: [0.07, 1.35, 0.3] });
  lamp.box(0.3, 0.12, 0.3, 0, PY + 2.5, ZC + 1.6, C.lampWarm);
  halos.add(0, PY + 2.3, ZC + 1.7, C.amber, 4, 0, 0);
  s.cyl(0.04, 0.05, 2.6, 5, -1.7, PY + 2.8, ZC - 1.4, C.white);
  // two-tone flag, both faces baked in (no double-sided material needed)
  const fk = new Kit();
  for (const [dy, col] of [[0.18, C.coral], [-0.18, C.sun]]) {
    for (const flip of [false, true]) {
      const fl = new THREE.PlaneGeometry(1.15, 0.36, 3, 1).toNonIndexed();
      fl.translate(0.575, dy, 0);
      const p = fl.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 3.2) * 0.09);
      if (flip) for (let i = 0; i < p.count; i += 3) {                   // reverse winding
        const x = p.getX(i + 1), y = p.getY(i + 1), z = p.getZ(i + 1);
        p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, x, y, z);
      }
      fl.computeVertexNormals();
      fk.add(fl, col);
    }
  }
  const flag = fk.mesh(MAT.solid, { cast: false, receive: false });
  const flagPivot = new THREE.Group();
  flagPivot.position.set(-1.7, PY + 4.95, ZC - 1.4);
  flagPivot.add(flag);
  g.add(s.mesh(), lamp.mesh(MAT.lamp, { cast: false }), flagPivot, halos.points());
  ud.footprint = { w: 4.8, d: 10 };
  ud.height = PY + 5.4;
  ud.colliders = [{ x: 0, z: ZC + 0.3, w: 4.0, d: 4.8, h: 5.2 }, { x: 0, z: ZC + 2.55 + RL / 2, w: 1.5, d: RL, h: 1.4 }];
  ud.update = (t) => { tickShared(t); flagPivot.rotation.y = -0.5 + Math.sin(t * 1.7) * 0.22 + Math.sin(t * 4.3) * 0.06; };
}

// ═══════════════════════════════════════════════════════════════════ BANDSTAND ══
function bandstand(g, ud) {
  const s = new Kit(), lamp = new Kit(), halos = new Halos();
  const R = 4.5, FY = 0.95, CH = 3.35, EY = FY + CH;
  const vert = (i, rr = R) => { const a = ((i + 0.5) / 8) * TAU + Math.PI / 2; return [Math.cos(a) * rr, Math.sin(a) * rr]; };
  s.cyl(5.5, 5.6, 0.22, 8, 0, 0, 0, C.pave, { rot: [0, Math.PI / 8, 0] });
  s.cyl(5.0, 5.0, FY - 0.3, 8, 0, 0.22, 0, C.white, { rot: [0, Math.PI / 8, 0], top: C.cream });
  s.cyl(5.06, 5.06, 0.22, 8, 0, 0.3, 0, C.terra, { rot: [0, Math.PI / 8, 0] });
  s.cyl(5.15, 5.15, 0.14, 8, 0, FY - 0.14, 0, C.plank, { rot: [0, Math.PI / 8, 0] });
  let frontBay = 0;                                  // the bay that straddles +Z stays open for the steps
  for (let i = 0; i < 8; i++) { const a = vert(i), b = vert((i + 1) % 8); if ((a[1] + b[1]) / 2 > 4 && Math.abs(a[0] + b[0]) < 0.5) frontBay = i; }
  for (let k = 0; k < 3; k++) s.box(3.0, FY - 0.22 - k * 0.26, 0.5, 0, 0.22, 4.9 + k * 0.5, C.stone);
  for (let i = 0; i < 8; i++) {
    const [x, z] = vert(i), [nx, nz] = vert((i + 1) % 8);
    s.cyl(0.11, 0.14, CH, 6, x, FY, z, C.bottle);
    s.cyl(0.24, 0.24, 0.3, 6, x, FY, z, C.bottle);
    s.cyl(0.26, 0.14, 0.26, 6, x, EY - 0.26, z, C.bottle);
    // fascia + brackets
    s.beam([x, EY + 0.12, z], [nx, EY + 0.12, nz], 0.34, C.white, { t2: 0.16 });
    s.beam([x, EY - 0.9, z], [x + (nx - x) * 0.22, EY - 0.05, z + (nz - z) * 0.22], 0.07, C.bottle);
    s.beam([nx, EY - 0.9, nz], [nx + (x - nx) * 0.22, EY - 0.05, nz + (z - nz) * 0.22], 0.07, C.bottle);
    if (i !== frontBay) {
      s.beam([x, FY + 0.95, z], [nx, FY + 0.95, nz], 0.1, C.bottle);
      s.beam([x, FY + 0.2, z], [nx, FY + 0.2, nz], 0.07, C.bottle);
      for (let b = 1; b < 5; b++) { const u = b / 5; s.box(0.05, 0.75, 0.05, x + (nx - x) * u, FY + 0.2, z + (nz - z) * u, C.bottle); }
    }
    // bulbs along the eave
    for (let b = 0; b < 5; b++) {
      const u = (b + 0.5) / 5, bx = (x + (nx - x) * u) * 1.03, bz = (z + (nz - z) * u) * 1.03, col = b % 2 ? C.lampWarm : C.lampWhite;
      lamp.add(new THREE.OctahedronGeometry(0.11, 0), col, { at: [bx, EY - 0.16, bz] });
      if (b % 2 === 0) halos.add(bx, EY - 0.16, bz, C.lampWarm, 1.5, 0.35, i * 1.1 + b);
    }
  }
  // ceiling + bell-curve roof
  s.cyl(4.95, 4.95, 0.1, 8, 0, EY + 0.26, 0, C.cream, { rot: [0, Math.PI / 8, 0] });
  const prof = [[5.45, 0], [4.7, 0.42], [3.6, 0.82], [2.5, 1.4], [1.55, 2.25], [0.85, 3.2], [0.5, 3.75]].map(([r2, y]) => new THREE.Vector2(r2, y));
  const lathe = new THREE.LatheGeometry(prof, 8);
  s.add(lathe, (x, y, z) => (Math.floor(((Math.atan2(x, z) + TAU) % TAU) / (TAU / 8)) % 2 ? C.turq : shade(C.turq, 1.16)), { at: [0, EY + 0.3, 0], rot: [0, Math.PI / 8, 0] });
  s.cyl(0.62, 0.62, 0.7, 8, 0, EY + 3.95, 0, C.white);
  s.add(new THREE.ConeGeometry(0.95, 0.95, 8), C.coral, { at: [0, EY + 5.1, 0] });
  s.cyl(0.05, 0.05, 0.9, 5, 0, EY + 5.5, 0, C.navy);
  s.add(new THREE.IcosahedronGeometry(0.26, 0), C.sun, { at: [0, EY + 6.5, 0] });
  lamp.add(new THREE.SphereGeometry(0.34, 6, 4), C.lampWarm, { at: [0, EY - 0.3, 0] });
  s.cyl(0.03, 0.03, 0.5, 4, 0, EY - 0.2, 0, C.navy);
  halos.add(0, EY - 0.3, 0, C.amber, 6.5, 0, 0);

  g.add(s.mesh(), lamp.mesh(MAT.lamp, { cast: false }), halos.points());
  ud.footprint = { w: 11.2, d: 12.4 };
  ud.height = EY + 6.8;
  ud.colliders = [{ x: 0, z: 0, w: 9.4, d: 9.4, h: FY }, { x: 0, z: 5.4, w: 3.0, d: 1.5, h: 0.6 }];
  ud.update = (t) => tickShared(t);
}

// ───────────────────────────────────────────────────────────────────── factory ──
const BUILDERS = {
  'ferris-wheel': ferrisWheel, lighthouse, pier, bridge, 'radio-tower': radioTower, 'clock-tower': clockTower,
  'harbor-crane': harborCrane, 'cargo-ship': cargoShip, 'water-tower': waterTower, 'plaza-statue': plazaStatue,
  'lifeguard-tower': lifeguardTower, bandstand,
};

export function buildLandmark(kind, opts = {}) {
  const build = BUILDERS[kind];
  const g = new THREE.Group();
  g.name = 'landmark:' + kind;
  const ud = g.userData;
  ud.kind = kind;
  ud.footprint = { w: 6, d: 6 };
  ud.colliders = [];
  ud.height = 6;
  ud.update = tickShared;
  if (!build) {
    console.warn(`[landmarks] unknown kind "${kind}"`);
    const s = new Kit();
    s.box(4, 6, 4, 0, 0, 0, C.coral);
    g.add(s.mesh());
    ud.colliders.push({ x: 0, z: 0, w: 4, d: 4, h: 6 });
    return g;
  }
  build(g, ud, opts || {});
  return g;
}
