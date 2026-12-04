// Marlow Bay — environment: gradient sky dome with sun, moon and stars, paper-cut clouds, a hazy ring of
// horizon islands, a stylized animated ocean, and the sun / hemisphere lights that follow the time of day.
//
//   const env = createEnvironment({ size });           // size = map edge length in metres
//   scene.add(env.group);                               // contains sky, clouds, islands, ocean, sun, sun.target, hemi
//   env.update(timeOfDay /* 0..24 */, t /* s */, camera.position);
//   scene.fog.color.copy(env.state.fogColor); renderer.toneMappingExposure = env.state.exposure;
//
// Notes for the engine
// - Sky, clouds and islands are drawn in "backdrop space" (camera rotation only, no depth), so they can never be
//   clipped by the camera far plane. The ocean follows the camera in x/z and clamps itself to the far plane.
// - `sun` is the sun by day and the moon at night (it fades through zero in between, so nothing pops). It is placed
//   at target + state.lightDir * SUN_DISTANCE; target = the position passed to update() dropped to the ground and
//   snapped to shadow-map texels (pass the camera, or any focus point you want the shadow frustum centred on).
//   state.sunDir is the true sun direction (below the horizon at night) — use state.lightDir for the key light.
// - Sun path: rises at +X (06:00), stands toward +Z at noon, sets at −X (19:00). `sunAzimuth` (radians) rotates it.
// - Coast: createEnvironment({ size, land: [{x,z,w,d}…] }) (or env.setShore({ land, water, heightAt })) gives the ocean a
//   shore map: turquoise shelf, calmer waves, rollers and a foam fringe. Best of all pass heightAt: (x, z) → terrain
//   height (bare ground, no decks): the bed is then exact, so the fringe sits on the real waterline and the swash
//   thins over the sand. With rectangles alone the coast is only as fine as the rectangles (foam stays conservative).
// - env.waveHeight(x, z) → world-space y of the water surface at the last update (for bobbing boats).
import * as THREE from 'three';
import { setClockTime, autoNight } from './landmarks.js';

export const SEA_LEVEL = -0.6;
export const SUN_DISTANCE = 320;
export const SUNRISE = 5.75;
export const SUNSET = 19.0;

const DEG = Math.PI / 180;
const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;

// ───────────────────────────────────────────────────────────── time-of-day palette ──
// zen/mid/hor: sky gradient (hor = horizon away from the sun) · glow: horizon colour toward the sun · ga: its amount
// disc: sun disc · light/li: sunlight colour + intensity · hs/hg/hi: hemisphere sky/ground/intensity · fog
// cl/cs: cloud lit/shade · sd/ss: sea deep/shallow · isle: horizon islands · ex: suggested exposure
const NIGHT = { zen: '#050A1C', mid: '#0A1532', hor: '#16284E', glow: '#1E3160', g2: '#1E3160', ga: 0.0, disc: '#FFE9C4', light: '#FFD0A8', li: 0.0,
  hs: '#6478B8', hg: '#2A3152', hi: 1.7, fog: '#121F40', cl: '#2A3A66', cs: '#0F1938', sd: '#050F24', ss: '#0B2C4A', isle: '#0C1632', ex: 1.12 };
const KEYS = [
  { t: 0.0, ...NIGHT },
  { t: 4.7, ...NIGHT },
  { t: 5.35, zen: '#122149', mid: '#27406F', hor: '#5C6F9B', glow: '#E59C86', g2: '#C9A9B0', ga: 0.8, disc: '#FFB08A', light: '#FFB89A', li: 0.6,
    hs: '#6A7FB8', hg: '#3E4058', hi: 1.5, fog: '#56678F', cl: '#DBA3A3', cs: '#36446E', sd: '#11284A', ss: '#2A5876', isle: '#2A3A66', ex: 1.1 },
  { t: 6.0, zen: '#3567AE', mid: '#7FA5D6', hor: '#D3C2CF', glow: '#FFB47E', g2: '#FFD4B0', ga: 1.0, disc: '#FFD9A8', light: '#FFC79A', li: 2.8,
    hs: '#C6CEE8', hg: '#B4A198', hi: 1.9, fog: '#CDBFC6', cl: '#FFD8C0', cs: '#8689B3', sd: '#1E5179', ss: '#57A2AE', isle: '#6E7FA8', ex: 1.08 },
  { t: 7.5, zen: '#3A82CE', mid: '#86BCE6', hor: '#DDEBEF', glow: '#FFF1D2', g2: '#FFF1D2', ga: 0.6, disc: '#FFF4DC', light: '#FFE7C6', li: 2.6,
    hs: '#B4D6F2', hg: '#B8A98C', hi: 1.85, fog: '#D2E4EB', cl: '#FFF9EE', cs: '#AFC3DB', sd: '#0D688A', ss: '#2CB3B3', isle: '#7FA6BE', ex: 1.08 },
  { t: 12.0, zen: '#1C6BD0', mid: '#4FA4EA', hor: '#BCE2F5', glow: '#FFFFFF', g2: '#FFFFFF', ga: 0.3, disc: '#FFFDF2', light: '#FFF4E0', li: 2.9,
    hs: '#BFE0FF', hg: '#C9B994', hi: 1.9, fog: '#BFE0F0', cl: '#FFFFFF', cs: '#BFD2E6', sd: '#0A6688', ss: '#1FB6B2', isle: '#6FA0BC', ex: 1.1 },
  { t: 15.5, zen: '#2270CE', mid: '#5FACE6', hor: '#CDE6EE', glow: '#FFF2D2', g2: '#FFF2D2', ga: 0.45, disc: '#FFF8E2', light: '#FFEDCB', li: 2.9,
    hs: '#BBD9F7', hg: '#CDB78E', hi: 1.9, fog: '#C9E2EA', cl: '#FFFDF4', cs: '#B9C9DE', sd: '#0B6283', ss: '#20B0AC', isle: '#739EB8', ex: 1.1 },
  { t: 17.5, zen: '#3068BC', mid: '#8DB0D6', hor: '#F2D3B0', glow: '#FFB651', g2: '#FFD9A0', ga: 1.0, disc: '#FFF0C4', light: '#FFC788', li: 3.4,
    hs: '#BDC8F0', hg: '#E0B080', hi: 2.0, fog: '#ECCFAE', cl: '#FFDDA6', cs: '#A58CA9', sd: '#0D5470', ss: '#2BA39D', isle: '#8E85A8', ex: 1.12 },
  { t: 18.5, zen: '#34569F', mid: '#9FA4C8', hor: '#EBB5A0', glow: '#FF9A3E', g2: '#FFC890', ga: 1.0, disc: '#FFD488', light: '#FFA862', li: 2.9,
    hs: '#B7B4E0', hg: '#D69874', hi: 1.9, fog: '#E3B294', cl: '#FFB572', cs: '#8B6C97', sd: '#114565', ss: '#398C95', isle: '#7C6C9A', ex: 1.12 },
  { t: 19.0, zen: '#1F3676', mid: '#6272AE', hor: '#A88FA8', glow: '#FF7340', g2: '#F7B088', ga: 1.0, disc: '#FFA25C', light: '#FF8C5E', li: 2.0,
    hs: '#A29CD6', hg: '#C08478', hi: 1.8, fog: '#C29392', cl: '#FF9068', cs: '#5E5688', sd: '#13355C', ss: '#42748C', isle: '#5C4D85', ex: 1.1 },
  { t: 19.25, zen: '#0D1942', mid: '#233B7A', hor: '#5E6698', glow: '#F2705A', g2: '#E0A088', ga: 1.0, disc: '#FF8A50', light: '#FF9478', li: 1.5,
    hs: '#8F90D2', hg: '#A0707A', hi: 1.7, fog: '#8A6A8C', cl: '#F08A72', cs: '#3F4478', sd: '#102650', ss: '#375A82', isle: '#3F3670', ex: 1.1 },
  { t: 19.6, zen: '#0B1436', mid: '#1C2C64', hor: '#3A467E', glow: '#C85C58', g2: '#8A7A9A', ga: 0.85, disc: '#FF8A50', light: '#E98A7E', li: 0.8,
    hs: '#5E6AB4', hg: '#4A4268', hi: 1.65, fog: '#3E3D72', cl: '#8F5F86', cs: '#22275A', sd: '#0A1B3E', ss: '#1D4166', isle: '#1E2450', ex: 1.1 },
  { t: 20.3, ...NIGHT, zen: '#070E26', mid: '#0D1838', hor: '#1A2A54', glow: '#4A3562', g2: '#2E3566', ga: 0.4, fog: '#14244A' },
  { t: 21.2, ...NIGHT },
  { t: 24.0, ...NIGHT },
];
const COLOR_FIELDS = ['zen', 'mid', 'hor', 'glow', 'g2', 'disc', 'light', 'hs', 'hg', 'fog', 'cl', 'cs', 'sd', 'ss', 'isle'];
const SCALAR_FIELDS = ['ga', 'li', 'hi', 'ex'];
for (const k of KEYS) for (const f of COLOR_FIELDS) k[f] = new THREE.Color(k[f]);
const MOON_LIGHT = new THREE.Color('#9DB4E8');
const WHITE = new THREE.Color('#FFFFFF');
const MOON_GLITTER = new THREE.Color('#C4D6FF');
const MOON_INTENSITY = 1.0;

function samplePalette(h, out) {
  let i = 0;
  while (i < KEYS.length - 2 && h >= KEYS[i + 1].t) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const f = clamp((h - a.t) / (b.t - a.t), 0, 1);
  for (const c of COLOR_FIELDS) out[c].copy(a[c]).lerp(b[c], f);
  for (const s of SCALAR_FIELDS) out[s] = a[s] + (b[s] - a[s]) * f;
  return out;
}

// ─────────────────────────────────────────────────────────────── celestial paths ──
const MAX_SUN_ELEV = 64 * DEG;
const DAY_LEN = SUNSET - SUNRISE;
const NIGHT_LEN = 24 - DAY_LEN;
function sunDirection(h, azOffset, out) {
  let elev, az;
  if (h >= SUNRISE && h <= SUNSET) {
    const f = (h - SUNRISE) / DAY_LEN;
    elev = MAX_SUN_ELEV * Math.pow(Math.sin(Math.PI * f), 1.25);
    az = Math.PI * f;
  } else {
    const g = ((h < SUNRISE ? h + 24 : h) - SUNSET) / NIGHT_LEN;
    elev = -MAX_SUN_ELEV * Math.pow(Math.sin(Math.PI * g), 1.25);
    az = Math.PI + Math.PI * g;
  }
  az += azOffset;
  const ce = Math.cos(elev);
  return out.set(Math.cos(az) * ce, Math.sin(elev), Math.sin(az) * ce);
}
const MOONRISE = 18.3, MOON_UP = 12.1, MAX_MOON_ELEV = 34 * DEG;
function moonDirection(h, azOffset, out) {
  const f = (((h - MOONRISE) % 24) + 24) % 24 / MOON_UP;      // 0..1 above the horizon, 1..1.98 below
  const period = 24 / MOON_UP;
  const elev = f <= 1 ? MAX_MOON_ELEV * Math.pow(Math.sin(Math.PI * f), 0.8)
    : -25 * DEG * Math.sin(Math.PI * (f - 1) / (period - 1));
  const az = (Math.PI * 2 * f) / period + azOffset;
  const ce = Math.cos(elev);
  return out.set(Math.cos(az) * ce, Math.sin(elev), Math.sin(az) * ce);
}

// ─────────────────────────────────────────────────────────────────────── shaders ──
const GLSL_COMMON = /* glsl */ `
uniform vec3 uZen, uMid, uHor, uGlow, uGlow2, uSeaDeep;
uniform vec3 uSunDir;
uniform float uGlowAmt, uHaloAmt;
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3) { p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
vec3 skyGradient(vec3 d) {
  float y = clamp(d.y, 0.0, 1.0);
  float e = 1.0 - smoothstep(0.0, 0.42, y);
  float tMid = 1.0 - e * e;
  float tZen = smoothstep(0.10, 0.92, y);
  vec3 c = mix(uHor, uMid, tMid);
  c = mix(c, uZen, tZen);
  vec2 sH = normalize(uSunDir.xz + vec2(1e-5, 0.0));
  vec2 dH = normalize(d.xz + vec2(1e-5, 0.0));
  float az = dot(dH, sH) * 0.5 + 0.5;
  float lobe = az * az * (0.3 + 0.7 * az);
  float low = exp(-y * 6.5);
  vec3 g = mix(uGlow, uGlow2, smoothstep(0.0, 0.2, y));          // hot at the horizon, paler above: no muddy purples
  c = mix(c, g, clamp(uGlowAmt * lobe * low, 0.0, 1.0));
  float cs = max(dot(normalize(d), uSunDir), 0.0);
  c += uGlow2 * (uGlowAmt * uHaloAmt * 0.2 * pow(cs, 9.0));
  return c;
}
vec3 seaFar(vec3 d) {
  vec3 h = skyGradient(normalize(vec3(d.x, 0.03, d.z)));
  return mix(uSeaDeep, h, 0.5) * 0.97;
}
vec3 dither(vec3 c) { return c + (hash12(gl_FragCoord.xy) - 0.5) * (1.6 / 255.0); }
`;

const BACKDROP_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position.z = 0.0;
}`;

const SKY_FRAG = /* glsl */ `
${GLSL_COMMON}
uniform vec3 uMoonDir, uSunDisc, uMoonCol;
uniform float uStars, uTime, uSunSize, uSunVis, uMoonVis;
varying vec3 vDir;
float starLayer(vec3 d, float scale, float cut) {
  vec3 p = d * scale;
  vec3 ip = floor(p);
  vec3 fp = p - ip - 0.5;
  float h = hash13(ip);
  if (h < cut) return 0.0;
  vec3 off = vec3(hash13(ip + 11.1), hash13(ip + 23.7), hash13(ip + 37.3)) - 0.5;
  float r = length(fp - off * 0.6);
  float mag = (h - cut) / (1.0 - cut);
  float size = mix(0.07, 0.17, mag * mag);
  float tw = 0.72 + 0.28 * sin(uTime * (1.2 + 3.0 * hash13(ip + 5.0)) + h * 400.0);
  return smoothstep(size, size * 0.25, r) * (0.4 + 0.6 * mag) * tw;
}
float starField(vec3 d) {
  // a sparse layer of bright stars over a finer dusting that thickens along a tilted band (a paper Milky Way)
  float band = 1.0 - smoothstep(0.0, 0.42, abs(dot(d, normalize(vec3(0.35, 0.55, -0.76)))));
  return starLayer(d, 96.0, 0.972) + starLayer(d, 210.0, mix(0.985, 0.94, band)) * 0.55;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = skyGradient(d);
  float above = smoothstep(-0.004, 0.012, d.y);
  if (uStars > 0.002 && d.y > 0.0) {
    float s = starField(d) * uStars * smoothstep(0.02, 0.3, d.y);
    col += vec3(0.92, 0.95, 1.0) * s;
  }
  // moon: a cream paper disc with a soft terminator and two flat maria
  float cm = dot(d, uMoonDir);
  if (cm > 0.95 && uMoonVis > 0.002) {
    vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir));
    vec3 my = cross(uMoonDir, mx);
    vec2 q = vec2(dot(d, mx), dot(d, my)) / 0.036;
    float r = length(q);
    float disc = 1.0 - smoothstep(0.96, 1.0, r);
    float lit = 1.0 - smoothstep(1.0, 1.05, length(q - vec2(0.42, -0.2)) / 1.12);
    float maria = (1.0 - smoothstep(0.24, 0.27, length(q - vec2(-0.28, 0.3)))) + (1.0 - smoothstep(0.3, 0.33, length(q - vec2(0.3, -0.25))))
      + (1.0 - smoothstep(0.13, 0.15, length(q - vec2(0.38, 0.42))));
    vec3 mc = uMoonCol * (1.0 - 0.09 * clamp(maria, 0.0, 1.0));
    mc = mix(mix(col, uMoonCol, 0.16), mc, lit);
    col = mix(col, mc, disc * uMoonVis * above);
    float ang = acos(clamp(cm, -1.0, 1.0));
    col += uMoonCol * (exp(-ang * 26.0) * 0.22 * uMoonVis * (1.0 - disc)) * above;
  }
  // sun: flat disc + two-lobe halo
  float cs = dot(d, uSunDir);
  if (cs > 0.6 && uSunVis > 0.002) {
    float ang = acos(clamp(cs, -1.0, 1.0));
    float disc = 1.0 - smoothstep(uSunSize - 0.0016, uSunSize + 0.0016, ang);
    float halo = clamp(exp(-ang * 9.0) * 0.4 + exp(-ang * 34.0) * 0.55, 0.0, 0.92);
    col = mix(col, mix(uGlow, uSunDisc, 0.75), halo * uSunVis);
    col = mix(col, uSunDisc, disc * uSunVis * above);
  }
  col = mix(seaFar(d), col, smoothstep(-0.006, 0.002, d.y));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb = dither(gl_FragColor.rgb);
}`;

const CLOUD_VERT = /* glsl */ `
attribute vec4 aInfo;   // x: height in cloud 0..1 · y: tone (0 body, 1 highlight) · z: drift (rad/s) · w: seed
uniform float uTime;
varying vec3 vDir;
varying vec4 vInfo;
void main() {
  float a = uTime * aInfo.z;
  float c = cos(a), s = sin(a);
  vec3 p = vec3(position.x * c - position.z * s, position.y, position.x * s + position.z * c);
  vDir = p;
  vInfo = aInfo;
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.0);
  gl_Position.z = 0.0;
}`;

const CLOUD_FRAG = /* glsl */ `
${GLSL_COMMON}
uniform vec3 uCloudLit, uCloudShade;
uniform float uCloudAmt;
varying vec3 vDir;
varying vec4 vInfo;
void main() {
  vec3 d = normalize(vDir);
  float ly = vInfo.x, tone = vInfo.y;
  vec2 sH = normalize(uSunDir.xz + vec2(1e-5, 0.0));
  vec2 dH = normalize(d.xz + vec2(1e-5, 0.0));
  float az = dot(dH, sH) * 0.5 + 0.5;
  float lit = mix(smoothstep(-0.15, 1.05, ly) * 0.62, 1.0, tone);
  vec3 c = mix(uCloudShade, uCloudLit, lit);
  // low sun: clouds toward the sun burn with the horizon glow, strongest on their undersides and rims
  float warm = uGlowAmt * az * az * mix(0.55 * (1.0 - ly * 0.6), 0.42, tone);
  c = mix(c, uGlow * 1.04 + 0.03, clamp(warm, 0.0, 1.0));
  // aerial perspective: sink into the sky gradient near the horizon
  vec3 sky = skyGradient(d);
  float haze = exp(-max(d.y, 0.0) * 8.0) * 0.72;
  c = mix(c, sky, clamp(haze + (1.0 - uCloudAmt), 0.0, 1.0));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb = dither(gl_FragColor.rgb);
}`;

const ISLE_VERT = /* glsl */ `
attribute vec4 aInfo;   // x: azimuth offset from the summit (rad) · y: layer haze 0..1 · z: summit elevation (rad) · w: fold slant (rad)
varying vec3 vDir;
varying vec4 vInfo;
void main() {
  vDir = position;
  vInfo = aInfo;
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position.z = 0.0;
}`;

const ISLE_FRAG = /* glsl */ `
${GLSL_COMMON}
uniform vec3 uIsle, uLightCol;
uniform float uLightAmt;
varying vec3 vDir;
varying vec4 vInfo;
void main() {
  vec3 d = normalize(vDir);
  vec2 dH = normalize(d.xz + vec2(1e-5, 0.0));
  vec2 sH = normalize(uSunDir.xz + vec2(1e-5, 0.0));
  // folded-paper hills: a slanted crease runs down from the summit; the flank turned toward the sun is lighter
  float hN = clamp(asin(clamp(d.y, -1.0, 1.0)) / vInfo.z, 0.0, 1.0);
  float side = smoothstep(-0.0012, 0.0012, vInfo.x - vInfo.w * (1.0 - hN));
  vec2 tangent = vec2(-dH.y, dH.x);
  float sunSide = step(0.0, dot(tangent, sH));
  float lit = mix(1.0 - side, side, sunSide);
  vec3 c = uIsle * (0.9 + 0.16 * hN);
  c = mix(c * 0.93, c + uLightCol * 0.16, lit * uLightAmt);
  vec3 air = skyGradient(vec3(d.x, 0.035, d.z));
  float haze = vInfo.y + (1.0 - vInfo.y) * 0.6 * (1.0 - smoothstep(0.0, 0.014, d.y));
  c = mix(c, air, clamp(haze, 0.0, 0.97));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb = dither(gl_FragColor.rgb);
}`;

const GLSL_WAVES = /* glsl */ `
uniform float uTime;
float waveH(vec2 p) {
  float h = 0.50 * sin(dot(vec2(0.94, 0.34), p) * 0.16 + uTime * 0.85);
  h += 0.28 * sin(dot(vec2(-0.56, 0.83), p) * 0.29 - uTime * 1.10 + 1.3);
  h += 0.14 * sin(dot(vec2(0.31, -0.95), p) * 0.57 + uTime * 1.55 + 4.1);
  h += 0.08 * sin(dot(vec2(-0.87, -0.49), p) * 1.05 + uTime * 2.20 + 2.2);
  return h;
}
float waveL(vec2 p) {
  float h = 0.50 * sin(dot(vec2(0.94, 0.34), p) * 0.16 + uTime * 0.85);
  h += 0.30 * sin(dot(vec2(-0.56, 0.83), p) * 0.27 - uTime * 1.10 + 1.3);
  h += 0.17 * sin(dot(vec2(0.31, -0.95), p) * 0.45 + uTime * 1.45 + 4.1);
  return h;
}`;

const OCEAN_VERT = /* glsl */ `
${GLSL_WAVES}
uniform vec3 uOrigin;      // camera x/z + sea level
uniform float uWaveAmp, uUseShore;
uniform vec4 uShoreRect;
uniform sampler2D uShore;
varying vec3 vWorld;
void main() {
  vec3 w = position + uOrigin;
  float r = length(position.xz);
  float amp = uWaveAmp * (1.0 - smoothstep(60.0, 260.0, r));
  if (uUseShore > 0.5 && r < 300.0) {              // waves settle as they reach the coast
    vec2 uv = (w.xz - uShoreRect.xy) * uShoreRect.zw;
    if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) amp *= mix(1.0, 0.42, smoothstep(0.02, 0.4, texture2D(uShore, uv).b));
  }
  w.y += waveH(w.xz) * amp;
  vWorld = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999);     // never clipped by the far plane
}`;

const OCEAN_FRAG = /* glsl */ `
${GLSL_COMMON}
${GLSL_WAVES}
uniform vec3 uSeaShallow, uLightDir, uLightCol, uFoam, uOrigin;
uniform float uLightAmt, uGlitter, uMapR, uHazeDist, uUseShore, uShoreExact;
uniform vec4 uShoreRect;   // minX, minZ, 1/width, 1/depth
uniform sampler2D uShore;
varying vec3 vWorld;
const float CELL = 1.9;
vec2 fromSkew(vec2 s) { return vec2(s.x + s.y * 0.5, s.y * 0.8660254); }
// Flat normal of the world-anchored triangle under p. The lattice is gently warped so it never reads as a grid,
// and heights come from waves several cells long so neighbouring facets differ only a little.
vec3 facetNormal(vec2 p, float cell, float amp) {
  vec2 q = p / cell;
  q += 0.42 * vec2(sin(q.y * 0.83 + 1.3) + 0.6 * sin(q.y * 0.31 + q.x * 0.17), sin(q.x * 0.77 + 2.1) + 0.6 * sin(q.x * 0.29 - q.y * 0.13 + 0.7));
  vec2 s = vec2(q.x - q.y * 0.57735027, q.y * 1.15470054);
  vec2 i = floor(s);
  vec2 f = s - i;
  vec2 a, b, c;
  if (f.x + f.y < 1.0) { a = i; b = i + vec2(1.0, 0.0); c = i + vec2(0.0, 1.0); }
  else { a = i + vec2(1.0, 1.0); b = i + vec2(0.0, 1.0); c = i + vec2(1.0, 0.0); }
  vec2 pa = fromSkew(a), pb = fromSkew(b), pc = fromSkew(c);
  float k = 3.0;                                   // lattice units → wave domain
  vec3 A = vec3(pa.x, waveL(pa * k) * amp / k, pa.y);
  vec3 B = vec3(pb.x, waveL(pb * k) * amp / k, pb.y);
  vec3 C = vec3(pc.x, waveL(pc * k) * amp / k, pc.y);
  vec3 n = normalize(cross(B - A, C - A));
  return n.y < 0.0 ? -n : n;
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec2 p = vWorld.xz;

  // low-poly facets near the camera (two sizes, chosen by pixel footprint), melting into a calm mirror far away
  float fw = max(fwidth(p.x), fwidth(p.y));
  float fineAmt = 1.0 - smoothstep(0.22, 0.62, fw / CELL);
  float coarseAmt = 1.0 - smoothstep(0.22, 0.62, fw / (CELL * 3.7));
  vec3 N = vec3(0.0, 1.0, 0.0);
  if (coarseAmt > 0.002) {
    vec3 Nc = facetNormal(p + 31.0, CELL * 3.7, 1.0);
    if (fineAmt > 0.002) Nc = mix(Nc, facetNormal(p, CELL, 1.05), fineAmt);
    N = normalize(mix(N, Nc, mix(0.1, 1.0, coarseAmt)));
  }
  vec3 Nsoft = normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.72));

  // water body colour: turquoise shallows → deep sea
  float shoreM = 99.0;                              // approx metres from the coast (shore map only)
  float bedY = uOrigin.y - 4.0;                      // sea-bed height under this fragment
  float r = length(p) / uMapR + 0.1 * sin(p.x * 0.0031 + 1.7) * sin(p.y * 0.0027);
  float shallow = (1.0 - smoothstep(0.8, 1.7, r)) * 0.72;
  if (uUseShore > 0.5) {
    vec2 uv = (p - uShoreRect.xy) * uShoreRect.zw;
    if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
      vec4 sm = texture2D(uShore, uv);
      shoreM = (0.5 - sm.b) * 40.0;
      bedY = uOrigin.y + (sm.r - 0.5) * 4.0;
      shallow = max(shallow, smoothstep(0.0, 0.5, sm.g));
      shallow = max(shallow, 1.0 - smoothstep(0.3, 1.9, vWorld.y - bedY));
    }
  }
  float h = waveH(p);
  vec3 body = mix(uSeaDeep, uSeaShallow, clamp(shallow + h * 0.05, 0.0, 1.0));
  float ndl = max(dot(N, uLightDir), 0.0);
  body *= 0.84 + 0.26 * ndl * uLightAmt;

  // sky reflection
  float ndv = max(dot(Nsoft, V), 0.0);
  float fres = 0.04 + 0.72 * pow(1.0 - ndv, 4.0);
  vec3 R = reflect(-V, Nsoft);
  R.y = abs(R.y) + 0.02;
  vec3 col = mix(body, skyGradient(normalize(R)), fres);

  // sun / moon glitter: crisp flashing facets up close, a soft shimmering road toward the horizon
  vec3 H = normalize(uLightDir + V);
  float nh = max(dot(N, H), 0.0);
  float sparkle = pow(nh, mix(90.0, 380.0, fineAmt)) * mix(0.5, 1.5, fineAmt);
  float road = pow(max(dot(normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.3)), H), 0.0), 52.0) * 0.42;
  road *= 0.7 + 0.6 * vnoise(p * 0.06 + uTime * 0.15);
  col += uLightCol * (sparkle + road) * uGlitter;

  // shore: thin rollers travel in; with an exact bed the swash thins to pale glass over the sand and a foam fringe
  // rides its leading edge with lace behind; with a coarse coast a soft lacy wash covers the surf zone instead.
  if (uUseShore > 0.5 && shoreM < 22.0) {
    float depth = vWorld.y - bedY;
    float n1 = vnoise(p * 0.3 + vec2(uTime * 0.07, -uTime * 0.05));
    float n2 = vnoise(p * 1.1 - vec2(uTime * 0.11, uTime * 0.06));
    float ph = fract(shoreM / 7.5 + uTime * 0.11 + (n1 - 0.5) * 0.6);
    float roll = smoothstep(0.0, 0.06, ph) * (1.0 - smoothstep(0.06, 0.2, ph));
    roll *= smoothstep(0.38, 0.62, n2) * (1.0 - smoothstep(5.0, 19.0, shoreM)) * smoothstep(1.5, 4.0, shoreM);
    float foam = roll * 0.55;
    if (uShoreExact > 0.5) {
      float thin = 1.0 - smoothstep(0.0, 0.45, depth);
      col = mix(col, mix(uSeaShallow, uFoam, 0.45), thin * 0.55);
      float fringe = 1.0 - smoothstep(0.035, 0.08 + 0.07 * n1, depth);
      float lace = (1.0 - smoothstep(0.1, 0.42, depth)) * smoothstep(0.5, 0.68, n2 + (n1 - 0.5) * 0.4);
      foam = max(foam * smoothstep(0.25, 0.7, depth), max(fringe, lace * 0.7));
    } else {
      float surf = 1.0 - smoothstep(1.0, 7.5, abs(shoreM + 1.0 + sin(uTime * 0.5 + p.x * 0.04 + p.y * 0.03)));
      col = mix(col, mix(uSeaShallow, uFoam, 0.4), surf * 0.4);
      foam = max(foam, surf * smoothstep(0.42, 0.7, n2 * 0.75 + n1 * 0.45) * 0.75);
    }
    col = mix(col, uFoam, clamp(foam, 0.0, 1.0));
  }

  // distance haze into the horizon colour the sky paints below its own horizon → seamless edge of the world
  float hz = 1.0 - exp(-pow(dist / uHazeDist, 1.5));
  col = mix(col, seaFar(-V), hz);

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb = dither(gl_FragColor.rgb);
}`;

// ───────────────────────────────────────────────────────────────────── geometry ──
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Paper-cut clouds: each is a flat-bottomed union of discs (body tone) with a smaller inset copy (highlight tone),
// laid on the inside of a unit sphere. Far bank first, near cumulus last, so painter's order is baked into the mesh.
function buildCloudGeometry(seed = 7) {
  const rnd = mulberry(seed);
  const pos = [], info = [];
  const R = 1000;
  const center = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), v = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  function cloud(az, elev, halfW, aspect, lobes, drift) {
    const ce = Math.cos(elev);
    center.set(Math.cos(az) * ce, Math.sin(elev), Math.sin(az) * ce);
    right.crossVectors(UP, center).normalize();
    up.crossVectors(center, right).normalize();
    const cseed = rnd();
    // lobes in local units: x ∈ [-1, 1], flat base at y = 0
    const discs = [];
    for (let i = 0; i < lobes; i++) {
      const u = lobes === 1 ? 0 : (i / (lobes - 1)) * 2 - 1;
      const x = u * 0.72 + (rnd() - 0.5) * 0.16;
      const bell = Math.pow(1 - u * u, 0.7);
      const r = (0.15 + 0.26 * bell) * (0.78 + rnd() * 0.44);
      discs.push({ x, y: r * (0.25 + rnd() * 0.5), r });
    }
    discs.push({ x: -0.8, y: 0.02, r: 0.13 }, { x: 0.8, y: 0.02, r: 0.13 });
    let top = 0;
    for (const d of discs) top = Math.max(top, d.y + d.r);
    const push = (lx, ly, tone) => {
      const y = Math.max(ly, 0) * aspect;
      v.copy(center).addScaledVector(right, lx * halfW).addScaledVector(up, y * halfW).normalize().multiplyScalar(R);
      pos.push(v.x, v.y, v.z);
      info.push(clamp(Math.max(ly, 0) / top, 0, 1), tone, drift, cseed);
    };
    const SEG = 14;
    for (let tone = 0; tone < 2; tone++) {
      const k = tone ? 0.76 : 1, lift = tone ? 0.1 : 0, shift = tone ? 0.02 : 0;
      // base slab so the bottom reads as one clean edge
      const x0 = tone ? -0.7 : -0.8, x1 = tone ? 0.7 : 0.8, y1 = tone ? 0.24 : 0.13, y0 = tone ? 0.15 : 0;
      push(x0, y0, tone); push(x1, y0, tone); push(x1, y1, tone);
      push(x0, y0, tone); push(x1, y1, tone); push(x0, y1, tone);
      for (const d of discs) {
        const r = d.r * k, cx = d.x + shift, cy = d.y + lift;
        if (tone && r < 0.11) continue;
        const floor = tone ? 0.15 : 0;
        for (let s = 0; s < SEG; s++) {
          const a0 = (s / SEG) * Math.PI * 2, a1 = ((s + 1) / SEG) * Math.PI * 2;
          push(cx, Math.max(cy, floor), tone);
          push(cx + Math.cos(a0) * r, Math.max(cy + Math.sin(a0) * r, floor), tone);
          push(cx + Math.cos(a1) * r, Math.max(cy + Math.sin(a1) * r, floor), tone);
        }
      }
    }
  }
  // far horizon bank: long thin streaks that catch the sunset
  const TAU = Math.PI * 2;
  let n = 15;
  for (let i = 0; i < n; i++) cloud((i + rnd() * 0.7) / n * TAU, (2.6 + rnd() * 3.4) * DEG, (4.5 + rnd() * 5.5) * DEG, 0.34 + rnd() * 0.14, 4 + Math.floor(rnd() * 3), 0.0011);
  n = 10;
  for (let i = 0; i < n; i++) cloud((i + 0.2 + rnd() * 0.6) / n * TAU, (8.5 + rnd() * 6) * DEG, (5.5 + rnd() * 5.5) * DEG, 0.5 + rnd() * 0.2, 5 + Math.floor(rnd() * 3), 0.002);
  n = 6;
  for (let i = 0; i < n; i++) cloud((i + 0.1 + rnd() * 0.8) / n * TAU, (19 + rnd() * 11) * DEG, (8 + rnd() * 6) * DEG, 0.62 + rnd() * 0.2, 6 + Math.floor(rnd() * 3), 0.0034);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  return g;
}

// Horizon islands: three rings of folded-paper ridgelines with open sea between them.
function buildIsleGeometry(seed, sunsetAz) {
  const rnd = mulberry(seed);
  const pos = [], info = [];
  const R = 1000;
  const BASE = -2.2 * DEG;
  function island(az0, halfW, peak, haze) {
    const steps = Math.max(4, Math.round((halfW * 2) / (1.3 * DEG)));
    const pts = [];
    const lean = (rnd() - 0.5) * 0.7;                                     // summit off-centre
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * 2 - 1;
      const v = clamp((u - lean) / (u < lean ? 1 + lean : 1 - lean), -1, 1);
      const env = Math.pow(Math.max(0, 1 - Math.abs(v) ** 1.6), 0.8);
      const jag = i === 0 || i === steps ? 0 : 0.72 + rnd() * 0.28;
      pts.push({ az: az0 + u * halfW + (i > 0 && i < steps ? (rnd() - 0.5) * 0.5 * DEG : 0), e: peak * env * jag });
    }
    let top = pts[0];
    for (const q of pts) if (q.e > top.e) top = q;
    const slant = (rnd() < 0.5 ? -1 : 1) * halfW * (0.18 + rnd() * 0.3);
    const put = (az, elev) => {
      const ce = Math.cos(elev);
      pos.push(Math.cos(az) * ce * R, Math.sin(elev) * R, Math.sin(az) * ce * R);
      info.push(az - top.az, haze, Math.max(top.e, 1e-4), slant);
    };
    for (let i = 0; i < steps; i++) {
      const a = pts[i], b = pts[i + 1];
      put(a.az, BASE); put(b.az, BASE); put(b.az, b.e);
      put(a.az, BASE); put(b.az, b.e); put(a.az, a.e);
    }
  }
  const TAU = Math.PI * 2;
  const gap = (az) => {                                   // keep the sunset lane open
    const d = Math.abs((((az - sunsetAz) % TAU) + TAU + Math.PI) % TAU - Math.PI);
    return d < 11 * DEG;
  };
  const layers = [
    { n: 11, w: [5, 11], p: [0.8, 1.7], haze: 0.8 },
    { n: 8, w: [4, 9], p: [0.9, 2.3], haze: 0.64 },
    { n: 6, w: [2.5, 6], p: [0.7, 1.7], haze: 0.46 },
  ];
  for (const L of layers) {
    for (let i = 0; i < L.n; i++) {
      const az = ((i + rnd() * 0.8) / L.n) * TAU;
      const hw = (L.w[0] + rnd() * (L.w[1] - L.w[0])) * DEG;
      const pk = (L.p[0] + rnd() * (L.p[1] - L.p[0])) * DEG;
      if (gap(az) || gap(az - hw) || gap(az + hw)) continue;
      island(az, hw, pk, L.haze);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  return g;
}

// Ocean disc: polar grid, fine around the camera and stretching out to the horizon.
function buildOceanGeometry(radius = 9000, rings = 80, segs = 144) {
  const pos = new Float32Array((rings * segs + 1) * 3);
  const idx = [];
  const k = 6.6, denom = Math.exp(k) - 1;
  let o = 3;
  for (let i = 1; i <= rings; i++) {
    const r = (radius * (Math.exp((k * i) / rings) - 1)) / denom;
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2 + (i % 2) * (Math.PI / segs);
      pos[o++] = Math.cos(a) * r; pos[o++] = 0; pos[o++] = Math.sin(a) * r;
    }
  }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + ((j + 1) % segs), 1 + j);
  for (let i = 1; i < rings; i++) {
    const a0 = 1 + (i - 1) * segs, b0 = 1 + i * segs;
    for (let j = 0; j < segs; j++) {
      const j1 = (j + 1) % segs;
      idx.push(a0 + j, a0 + j1, b0 + j, a0 + j1, b0 + j1, b0 + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// Shore map (RGBA8, one texel ≈ 3.4 m): R = sea-bed height relative to sea level (±2 m), G = wide-blurred land
// mask (the turquoise shelf), B = tight-blurred land mask (≈ distance to the coast, for rollers and calmer waves).
// With heightAt(x, z) the bed is exact; with only land/water rectangles it is estimated from the coast distance.
function buildShoreTexture(size, { land, water, heightAt }, seaLevel, beachSlope) {
  const N = 512, span = size * 1.25, half = size / 2;
  const toWorld = (i) => -span / 2 + ((i + 0.5) / N) * span;
  const px = (v) => ((v + span / 2) / span) * N;
  const sharp = document.createElement('canvas');
  sharp.width = sharp.height = N;
  const sctx = sharp.getContext('2d', { willReadFrequently: true });
  let bed = null;
  if (typeof heightAt === 'function') {
    bed = new Float32Array(N * N);
    const img = sctx.createImageData(N, N), d = img.data;
    for (let j = 0; j < N; j++) {
      const z = toWorld(j);
      for (let i = 0; i < N; i++) {
        const x = toWorld(i), k = j * N + i;
        let h = Math.abs(x) > half || Math.abs(z) > half ? seaLevel - 4 : +heightAt(x, z);
        if (!Number.isFinite(h)) h = seaLevel - 4;
        bed[k] = h;
        const v = h > seaLevel ? 255 : 0;
        d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = v; d[k * 4 + 3] = 255;
      }
    }
    sctx.putImageData(img, 0, 0);
  } else {
    sctx.fillStyle = '#000';
    sctx.fillRect(0, 0, N, N);
    // A raster-style mask (many strips of one depth, sampled at cell corners) sits half a cell too far along +x/+z.
    const strips = land && land.length > 40 && land.every((r) => Math.abs(r.d - land[0].d) < 1e-6) ? land[0].d / 2 : 0;
    const draw = (rects, style, nudge = 0) => {
      sctx.fillStyle = style;
      for (const r of rects) sctx.fillRect(px(r.x - r.w / 2 - nudge), px(r.z - r.d / 2 - nudge), (r.w / span) * N, (r.d / span) * N);
    };
    if (land && land.length) draw(land, '#fff', strips); else draw([{ x: 0, z: 0, w: size, d: size }], '#fff');
    if (water && water.length) draw(water, '#000');
  }
  const blurred = (metres) => {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#000';
    x.fillRect(0, 0, N, N);
    x.filter = `blur(${(metres / span) * N}px)`;
    x.drawImage(sharp, 0, 0);
    return x.getImageData(0, 0, N, N).data;
  };
  const tight = blurred(16), wide = blurred(70);
  const out = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    let h;
    if (bed) h = bed[k];
    else { const m = (0.5 - tight[k * 4] / 255) * 40; h = seaLevel + (m > 0 ? -0.11 * m : -beachSlope * m); }
    out[k * 4] = Math.round(clamp(0.5 + (h - seaLevel) / 4, 0, 1) * 255);
    out[k * 4 + 1] = wide[k * 4];
    out[k * 4 + 2] = tight[k * 4];
    out[k * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(out, N, N, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return { tex, rect: new THREE.Vector4(-span / 2, -span / 2, 1 / span, 1 / span), exact: !!bed };
}

// ────────────────────────────────────────────────────────────────── environment ──
export function createEnvironment({ size = 1400, seed = 11, sunAzimuth = -0.35, seaLevel = SEA_LEVEL, land = null, water = null, heightAt = null, beachSlope = 0.024,
  driveLandmarks = true } = {}) {
  const group = new THREE.Group();
  group.name = 'environment';

  const U = {
    uZen: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() }, uGlow2: { value: new THREE.Color() }, uGlowAmt: { value: 0 }, uHaloAmt: { value: 1 }, uSeaDeep: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 },
  };
  const skyU = { ...U, uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uSunDisc: { value: new THREE.Color() },
    uMoonCol: { value: new THREE.Color('#F7F1DE') }, uStars: { value: 0 }, uSunSize: { value: 0.03 }, uSunVis: { value: 1 }, uMoonVis: { value: 0 } };
  const cloudU = { ...U, uCloudLit: { value: new THREE.Color() }, uCloudShade: { value: new THREE.Color() }, uCloudAmt: { value: 1 } };
  const isleU = { ...U, uIsle: { value: new THREE.Color() }, uLightCol: { value: new THREE.Color() }, uLightAmt: { value: 1 } };
  const oceanU = { ...U, uSeaShallow: { value: new THREE.Color() }, uLightDir: { value: new THREE.Vector3(0, 1, 0) },
    uLightCol: isleU.uLightCol, uLightAmt: isleU.uLightAmt, uFoam: { value: new THREE.Color('#F6EFE2') }, uGlitter: { value: 1 },
    uMapR: { value: size * 0.5 }, uShoreExact: { value: 0 }, uHazeDist: { value: 2400 }, uUseShore: { value: 0 }, uShoreRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uShore: { value: null }, uOrigin: { value: new THREE.Vector3(0, seaLevel, 0) }, uWaveAmp: { value: 0.24 } };

  const backdrop = { depthTest: false, depthWrite: false, fog: false, toneMapped: false };
  const sky = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2),
    new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: BACKDROP_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, ...backdrop }));
  sky.name = 'sky';
  sky.renderOrder = -1000;
  const clouds = new THREE.Mesh(buildCloudGeometry(seed),
    new THREE.ShaderMaterial({ uniforms: cloudU, vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, side: THREE.DoubleSide, ...backdrop }));
  clouds.name = 'clouds';
  clouds.renderOrder = -999;
  const isles = new THREE.Mesh(buildIsleGeometry(seed + 5, Math.PI + sunAzimuth),
    new THREE.ShaderMaterial({ uniforms: isleU, vertexShader: ISLE_VERT, fragmentShader: ISLE_FRAG, side: THREE.DoubleSide, ...backdrop }));
  isles.name = 'islands';
  isles.renderOrder = -998;
  const ocean = new THREE.Mesh(buildOceanGeometry(),
    new THREE.ShaderMaterial({ uniforms: oceanU, vertexShader: OCEAN_VERT, fragmentShader: OCEAN_FRAG, fog: false, toneMapped: false }));
  ocean.name = 'ocean';
  ocean.renderOrder = 5;                                   // after the opaque world so early-z saves the fill
  const _cam = new THREE.Vector3();
  ocean.onBeforeRender = (renderer, scene, camera) => {
    _cam.setFromMatrixPosition(camera.matrixWorld);
    oceanU.uOrigin.value.set(_cam.x, seaLevel, _cam.z);
    oceanU.uHazeDist.value = 2400 + Math.max(0, _cam.y - 10) * 16;   // from high up the haze line backs off
  };
  for (const m of [sky, clouds, isles, ocean]) {
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.castShadow = m.receiveShadow = false;
  }
  group.add(sky, clouds, isles, ocean);

  const sun = new THREE.DirectionalLight(0xfff1d6, 3);
  sun.name = 'sun';
  sun.castShadow = true;
  const hemi = new THREE.HemisphereLight(0xbfe3ff, 0xd9c7a0, 1);
  hemi.name = 'hemi';
  group.add(sun, sun.target, hemi);

  const state = {
    night: 0, sunDir: new THREE.Vector3(0, 1, 0), fogColor: new THREE.Color(), exposure: 1,
    // extras
    moonDir: new THREE.Vector3(0, 1, 0), lightDir: new THREE.Vector3(0, 1, 0), lightColor: new THREE.Color(), lightIntensity: 0,
    skyColor: new THREE.Color(), horizonColor: new THREE.Color(), stars: 0, timeOfDay: 12, seaLevel,
  };

  const pal = { ga: 0, li: 0, hi: 1, ex: 1 };
  for (const f of COLOR_FIELDS) pal[f] = new THREE.Color();
  const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _tgt = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  let lastT = 0;

  function setShore({ land: l = null, water: w = null, heightAt: hf = null } = {}) {
    if (oceanU.uShore.value) oceanU.uShore.value.dispose();
    if ((!l || !l.length) && (!w || !w.length) && typeof hf !== 'function') { oceanU.uShore.value = null; oceanU.uUseShore.value = 0; return; }
    const { tex, rect, exact } = buildShoreTexture(size, { land: l, water: w, heightAt: hf }, seaLevel, beachSlope);
    oceanU.uShore.value = tex;
    oceanU.uShoreRect.value.copy(rect);
    oceanU.uUseShore.value = 1;
    oceanU.uShoreExact.value = exact ? 1 : 0;
  }
  if (land || water || heightAt) setShore({ land, water, heightAt });

  function update(timeOfDay = 12, t = 0, cameraPosition = null) {
    const h = (((+timeOfDay || 0) % 24) + 24) % 24;
    t = +t || 0;
    lastT = t;
    samplePalette(h, pal);
    sunDirection(h, sunAzimuth, state.sunDir);
    moonDirection(h, sunAzimuth, state.moonDir);
    const sunElev = Math.asin(clamp(state.sunDir.y, -1, 1)) / DEG;
    const moonElev = Math.asin(clamp(state.moonDir.y, -1, 1)) / DEG;

    const night = smooth(-sunElev, -4, 5.5);              // 0 while the sun is up → 1 once it is well under
    const stars = smooth(-sunElev, 1, 10);
    const sunLight = 1 - smooth(-sunElev, 5, 6.5);        // sunlight / afterglow share of the key light
    const moonLight = smooth(-sunElev, 8, 12) * smooth(moonElev, 1, 8);

    // sky uniforms
    U.uZen.value.copy(pal.zen); U.uMid.value.copy(pal.mid); U.uHor.value.copy(pal.hor); U.uGlow.value.copy(pal.glow);
    U.uGlowAmt.value = pal.ga; U.uGlow2.value.copy(pal.g2); U.uHaloAmt.value = smooth(sunElev, -6, 6); U.uSeaDeep.value.copy(pal.sd); U.uSunDir.value.copy(state.sunDir); U.uTime.value = t;
    skyU.uMoonDir.value.copy(state.moonDir);
    skyU.uSunDisc.value.copy(pal.disc);
    skyU.uStars.value = stars;
    skyU.uSunSize.value = 0.029 + 0.016 * (1 - smooth(sunElev, 0, 30));
    skyU.uSunVis.value = smooth(sunElev, -6, -1.5);
    skyU.uMoonVis.value = smooth(moonElev, -3, 2) * (0.3 + 0.7 * night);
    cloudU.uCloudLit.value.copy(pal.cl); cloudU.uCloudShade.value.copy(pal.cs);
    cloudU.uCloudAmt.value = 1 - 0.25 * night;
    isleU.uIsle.value.copy(pal.isle);
    oceanU.uSeaShallow.value.copy(pal.ss);
    oceanU.uFoam.value.copy(pal.cl).lerp(WHITE, 0.45 * (1 - night));

    // key light: sun → afterglow → (dark gap) → moon
    const L = state.lightDir;
    let intensity;
    if (sunLight > 0 || moonLight <= 0) {
      L.copy(state.sunDir); L.y = Math.max(L.y, Math.sin(12 * DEG)); L.normalize();
      intensity = pal.li * sunLight;
      state.lightColor.copy(pal.light);
    } else {
      L.copy(state.moonDir); L.y = Math.max(L.y, Math.sin(18 * DEG)); L.normalize();
      intensity = MOON_INTENSITY * moonLight;
      state.lightColor.copy(MOON_LIGHT);
    }
    state.lightIntensity = intensity;
    sun.color.copy(state.lightColor);
    sun.intensity = intensity;
    hemi.color.copy(pal.hs);
    hemi.groundColor.copy(pal.hg);
    hemi.intensity = pal.hi;

    // shader-side light (ocean glitter, island facets) — uses the true disc direction so the glitter sits under it
    const moonMode = !(sunLight > 0 || moonLight <= 0);
    oceanU.uLightDir.value.copy(moonMode ? state.moonDir : state.sunDir);
    if (oceanU.uLightDir.value.y < 0.02) { oceanU.uLightDir.value.y = 0.02; oceanU.uLightDir.value.normalize(); }
    isleU.uLightCol.value.copy(moonMode ? MOON_GLITTER : pal.disc);
    isleU.uLightAmt.value = moonMode ? moonLight * 0.5 : sunLight * smooth(sunElev, -6, 3);
    const lowSun = 1 - smooth(sunElev, 8, 45);
    oceanU.uGlitter.value = moonMode ? moonLight * 0.72 : smooth(sunElev, -4, 1.5) * (0.5 + 0.75 * lowSun);

    // shadows follow the given position (the ocean re-centres itself on whichever camera renders it)
    const cx = cameraPosition ? cameraPosition.x : 0, cz = cameraPosition ? cameraPosition.z : 0;

    _tgt.set(cx, 0, cz);
    const sc = sun.shadow && sun.shadow.camera;
    if (sc && sc.isOrthographicCamera && sun.shadow.mapSize.x > 0) {  // snap to shadow texels → no shimmer when moving
      const tx = (sc.right - sc.left) / sun.shadow.mapSize.x, ty = (sc.top - sc.bottom) / sun.shadow.mapSize.y;
      if (tx > 0 && ty > 0) {
        _x.crossVectors(UP, L).normalize();
        _y.crossVectors(L, _x);
        const px = Math.round(_tgt.dot(_x) / tx) * tx, py = Math.round(_tgt.dot(_y) / ty) * ty, pz = _tgt.dot(L);
        _tgt.set(0, 0, 0).addScaledVector(_x, px).addScaledVector(_y, py).addScaledVector(L, pz);
      }
    }
    sun.target.position.copy(_tgt);
    sun.position.copy(_tgt).addScaledVector(L, SUN_DISTANCE);
    sun.target.updateMatrixWorld();

    state.night = night;
    state.stars = stars;
    state.timeOfDay = h;
    state.fogColor.copy(pal.fog);
    state.exposure = pal.ex;
    state.skyColor.copy(pal.zen);
    state.horizonColor.copy(pal.hor);

    if (driveLandmarks) { setClockTime(h); autoNight(night); }
  }

  function waveHeight(x, z, t = lastT) {
    let h = 0.5 * Math.sin((0.94 * x + 0.34 * z) * 0.16 + t * 0.85);
    h += 0.28 * Math.sin((-0.56 * x + 0.83 * z) * 0.29 - t * 1.1 + 1.3);
    h += 0.14 * Math.sin((0.31 * x - 0.95 * z) * 0.57 + t * 1.55 + 4.1);
    h += 0.08 * Math.sin((-0.87 * x - 0.49 * z) * 1.05 + t * 2.2 + 2.2);
    return seaLevel + h * oceanU.uWaveAmp.value;
  }

  update(17.5, 0, null);
  return { group, sun, hemi, update, state, setShore, waveHeight, sky, clouds, islands: isles, ocean };
}
