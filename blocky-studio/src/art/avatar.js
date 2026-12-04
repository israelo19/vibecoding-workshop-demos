// Pegtown avatars — peg dolls: a lathe-turned body, a ball head, painted clothes and face, no limbs.
// All the life comes from animateAvatar: bob, waddle-hop, squash and stretch, lean, wobble, blink.
//
// buildAvatar(look) → Group (≈2 tall, base at y=0, faces +Z); userData = { look, height, radius }
// updateLook(group, look) restyles in place (partial looks are fine, unknown values fall back to the default).
// animateAvatar(group, { state, speed, vy, grounded }, t, dt) — call every frame.
import * as THREE from 'three';
import { ToyBuilder, partGeometry, latheGeometry, prismGeometry, toyMaterial, toyGeometry, resolveColor } from './parts.js';

export const AVATAR_OPTIONS = {
  body: ['#5BA7C9', '#C8452F', '#E2A72E', '#8FB58A', '#7A4B7A', '#F5EBD7', '#E79A85', '#2F6B4F', '#2B2A33', '#E0803A', '#3E6C9E', '#F09AB8'],
  outfit: ['plain', 'stripes', 'dots', 'overalls', 'sweater', 'jersey', 'tux', 'dress', 'raincoat', 'astronaut'],
  outfitColor: ['#F5EBD7', '#2B2A33', '#C8452F', '#E2A72E', '#8FB58A', '#5BA7C9', '#7A4B7A', '#E79A85', '#2F6B4F', '#F09AB8'],
  skin: ['#E0BF8E', '#F1D3B0', '#D9A877', '#B9824F', '#8A5A3C', '#5E3B26'],
  face: ['smile', 'grin', 'wink', 'sleepy', 'surprised', 'cool', 'cat', 'determined'],
  hair: ['none', 'bowl', 'bun', 'pigtails', 'curls', 'mohawk', 'long', 'afro', 'braids'],
  hairColor: ['#5A3D2B', '#2B2A33', '#A9522E', '#E2A72E', '#F5EBD7', '#C8452F', '#5BA7C9', '#7A4B7A', '#F09AB8', '#8C8B88'],
  hat: ['none', 'beanie', 'crown', 'party', 'propeller', 'flower', 'helmet', 'cap', 'wizard', 'chef', 'headphones'],
  hatColor: ['#C8452F', '#E2A72E', '#8FB58A', '#5BA7C9', '#7A4B7A', '#F5EBD7', '#2B2A33', '#E79A85', '#2F6B4F', '#E0803A'],
  back: ['none', 'cape', 'backpack', 'wings', 'balloon', 'jetpack'],
  backColor: ['#C8452F', '#E2A72E', '#8FB58A', '#5BA7C9', '#7A4B7A', '#F5EBD7', '#2B2A33', '#E79A85', '#2F6B4F', '#F09AB8'],
};
const STATES = ['idle', 'walk', 'run', 'jump', 'fall', 'land', 'dance', 'wave', 'sit', 'dizzy', 'cheer'];
export const AVATAR_STATES = STATES;

export function defaultLook() {
  return { body: '#5BA7C9', outfit: 'overalls', outfitColor: '#F5EBD7', skin: '#E0BF8E', face: 'smile', hair: 'bowl', hairColor: '#5A3D2B', hat: 'none', hatColor: '#C8452F', back: 'none', backColor: '#E2A72E' };
}
export function randomLook(rng = Math.random) {
  const pick = (a) => a[Math.floor(rng() * a.length) % a.length];
  const O = AVATAR_OPTIONS, look = {};
  for (const k in O) look[k] = pick(O[k]);
  if (rng() < 0.4) look.hat = 'none';
  if (rng() < 0.45) look.back = 'none';
  if (look.hair === 'none' && rng() < 0.7) look.hair = pick(O.hair.slice(1));
  if (look.outfitColor === look.body) look.outfitColor = pick(O.outfitColor.filter((c) => c !== look.body));
  return look;
}
function cleanLook(look, prev) {
  const d = { ...defaultLook(), ...(prev || {}), ...(look || {}) };
  for (const k of ['outfit', 'face', 'hair', 'hat', 'back']) if (!AVATAR_OPTIONS[k].includes(d[k])) d[k] = (prev && prev[k]) || defaultLook()[k];
  return d;
}

// ---------------------------------------------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------------------------------------------
const hexStr = (c) => '#' + resolveColor(c).toString(16).padStart(6, '0');
function shade(c, k) { // k<0 darker, k>0 lighter (sRGB mix)
  const h = resolveColor(c), r = (h >> 16) & 255, g = (h >> 8) & 255, b = h & 255, t = k < 0 ? 0 : 255, a = Math.abs(k);
  const f = (v) => Math.round(v + (t - v) * a);
  return '#' + ((f(r) << 16) | (f(g) << 8) | f(b)).toString(16).padStart(6, '0');
}
const lum = (c) => { const h = resolveColor(c); return (((h >> 16) & 255) * 0.3 + ((h >> 8) & 255) * 0.55 + (h & 255) * 0.15) / 255; };
const INK = '#2B2A33', CREAM = '#F5EBD7';
function lru(map, key, make, cap) {
  let v = map.get(key);
  if (v !== undefined) { map.delete(key); map.set(key, v); return v; }
  v = make(); map.set(key, v);
  if (map.size > cap) { const k0 = map.keys().next().value, old = map.get(k0); map.delete(k0); disposeDeep(old); }
  return v;
}
function disposeDeep(o) {
  if (!o) return;
  if (o.dispose) o.dispose();
  else if (typeof o === 'object') for (const k in o) if (o[k] && o[k].dispose) o[k].dispose();
}

// ---------------------------------------------------------------------------------------------------------------
// body + head geometry (with UVs: u=0.5 is the front, v runs bottom → top)
// ---------------------------------------------------------------------------------------------------------------
const BODY_H = 1.14, HEAD_R = 0.46, HEAD_Y = 1.5, NECK_Y = 1.06;
const PROFILES = {
  peg:   [[0.41, 0], [0.51, 0.035], [0.545, 0.13], [0.54, 0.3], [0.5, 0.6], [0.455, 0.82], [0.41, 0.95], [0.33, 1.05], [0.25, 1.1], [0.2, 1.14]],
  dress: [[0.5, 0], [0.61, 0.035], [0.635, 0.12], [0.6, 0.3], [0.5, 0.6], [0.43, 0.82], [0.4, 0.95], [0.33, 1.05], [0.25, 1.1], [0.2, 1.14]],
  coat:  [[0.46, 0], [0.57, 0.035], [0.6, 0.13], [0.58, 0.3], [0.52, 0.6], [0.47, 0.82], [0.43, 0.95], [0.35, 1.05], [0.26, 1.1], [0.2, 1.14]],
  suit:  [[0.44, 0], [0.54, 0.035], [0.575, 0.13], [0.575, 0.34], [0.55, 0.62], [0.52, 0.84], [0.47, 0.97], [0.36, 1.06], [0.26, 1.1], [0.2, 1.14]],
};
const OUTFIT_PROFILE = { dress: 'dress', raincoat: 'coat', astronaut: 'suit' };
const _bodyGeo = {};
function bodyGeometry(kind) {
  if (_bodyGeo[kind]) return _bodyGeo[kind];
  const ctrl = PROFILES[kind].map((p) => new THREE.Vector2(p[0], p[1]));
  const pts = new THREE.SplineCurve(ctrl).getPoints(30).map((p) => [Math.max(p.x, 0.02), Math.max(p.y, 0)]);
  pts.unshift([0, 0]);
  const seg = 44, rows = pts.length, pos = [], nrm = [], uv = [], idx = [], edges = [];
  for (let i = 0; i < rows; i++) {
    const p = pts[i], a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, rows - 1)];
    let nx = b[1] - a[1], ny = -(b[0] - a[0]);
    if (i === 0) { nx = 0; ny = -1; }
    const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const e = p[1] < 0.2 && p[1] > 0.0 ? Math.sin(Math.PI * Math.min(1, p[1] / 0.2)) * 0.9 : 0; // worn bottom rim
    for (let s = 0; s <= seg; s++) {
      const u = s / seg, th = (u - 0.5) * Math.PI * 2, sn = Math.sin(th), cs = Math.cos(th);
      pos.push(p[0] * sn, p[1], p[0] * cs); nrm.push(nx * sn, ny, nx * cs); uv.push(u, p[1] / BODY_H); edges.push(e);
    }
  }
  for (let i = 0; i < rows - 1; i++) for (let s = 0; s < seg; s++) {
    const a = i * (seg + 1) + s, b = a + 1, c = a + seg + 2, d = a + seg + 1;
    idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  toyGeometry(g, { axis: 1, edges, seed: 31 });
  g.computeBoundingSphere();
  return (_bodyGeo[kind] = g);
}
let _headGeo = null;
function headGeometry() {
  if (_headGeo) return _headGeo;
  const seg = 40, rows = 24, pos = [], nrm = [], uv = [], idx = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows, la = (v - 0.5) * Math.PI, cl = Math.cos(la), sl = Math.sin(la);
    for (let s = 0; s <= seg; s++) {
      const u = s / seg, th = (u - 0.5) * Math.PI * 2, sn = Math.sin(th), cs = Math.cos(th);
      pos.push(HEAD_R * cl * sn, HEAD_R * sl, HEAD_R * cl * cs); nrm.push(cl * sn, sl, cl * cs); uv.push(u, v);
    }
  }
  for (let j = 0; j < rows; j++) for (let s = 0; s < seg; s++) {
    const a = j * (seg + 1) + s, b = a + 1, c = a + seg + 2, d = a + seg + 1;
    idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  toyGeometry(g, { axis: 0, bare: 0.55, seed: 57 });
  g.computeBoundingSphere();
  return (_headGeo = g);
}

// ---------------------------------------------------------------------------------------------------------------
// painted faces (256², the front half of the head). Two frames: eyes open and a blink.
// ---------------------------------------------------------------------------------------------------------------
function drawFace(x, face, skin, blink) {
  const dark = lum(skin) < 0.42;
  const ink = dark ? '#1B1A20' : INK;
  x.fillStyle = hexStr(skin); x.fillRect(0, 0, 256, 256);
  x.lineCap = 'round'; x.lineJoin = 'round';
  x.translate(128, 142); x.scale(1.2, 1.2); x.translate(-128, -142);
  const EY = 134, EX = 28, MY = 158;
  // rosy cheeks
  for (const s of [-1, 1]) {
    const g = x.createRadialGradient(128 + s * 47, MY - 3, 2, 128 + s * 47, MY - 3, 19);
    const blush = dark ? '232,112,90' : '226,98,84';
    g.addColorStop(0, `rgba(${blush},0.62)`); g.addColorStop(0.6, `rgba(${blush},0.4)`); g.addColorStop(1, `rgba(${blush},0)`);
    x.fillStyle = g; x.beginPath(); x.arc(128 + s * 47, MY - 3, 19, 0, 7); x.fill();
  }
  const dot = (cx, cy, r = 8.5) => {
    x.fillStyle = ink; x.beginPath(); x.ellipse(cx, cy, r, r * 1.08, 0, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.92)'; x.beginPath(); x.arc(cx - r * 0.32, cy - r * 0.38, r * 0.3, 0, 7); x.fill();
  };
  const lid = (cx, cy, w = 10, up = false) => { // closed eye
    x.strokeStyle = ink; x.lineWidth = 4.6; x.beginPath();
    if (up) { x.moveTo(cx - w, cy + 3); x.quadraticCurveTo(cx, cy - 9, cx + w, cy + 3); } else { x.moveTo(cx - w, cy - 2); x.quadraticCurveTo(cx, cy + 8, cx + w, cy - 2); }
    x.stroke();
  };
  const smile = (cx, cy, w = 15, d = 11, lw = 4.6) => { x.strokeStyle = ink; x.lineWidth = lw; x.beginPath(); x.moveTo(cx - w, cy); x.quadraticCurveTo(cx, cy + d * 2, cx + w, cy); x.stroke(); };
  const brow = (cx, cy, dx, dy, lw = 4.6) => { x.strokeStyle = ink; x.lineWidth = lw; x.beginPath(); x.moveTo(cx - dx, cy - dy); x.lineTo(cx + dx, cy + dy); x.stroke(); };
  const L = 128 - EX, R = 128 + EX;
  switch (face) {
    case 'grin': {
      if (blink) { lid(L, EY); lid(R, EY); } else { dot(L, EY); dot(R, EY); }
      x.beginPath(); x.moveTo(104, MY - 7); x.lineTo(152, MY - 7); x.quadraticCurveTo(150, MY + 22, 128, MY + 22); x.quadraticCurveTo(106, MY + 22, 104, MY - 7); x.closePath();
      x.fillStyle = '#6E2420'; x.fill();
      x.save(); x.clip();
      x.fillStyle = '#FFF8EC'; x.fillRect(100, MY - 8, 56, 10);
      x.fillStyle = '#E8705A'; x.beginPath(); x.ellipse(128, MY + 23, 14, 9, 0, 0, 7); x.fill();
      x.restore();
      x.strokeStyle = ink; x.lineWidth = 4; x.stroke();
      break;
    }
    case 'wink': {
      if (blink) lid(L, EY); else dot(L, EY);
      lid(R, EY + 1, 11, true);
      smile(131, MY - 2, 15, 10);
      x.fillStyle = '#E8705A'; x.beginPath(); x.ellipse(137, MY + 13, 6.5, 7.5, 0.2, 0, 7); x.fill(); x.strokeStyle = ink; x.lineWidth = 2.6; x.stroke();
      break;
    }
    case 'sleepy': {
      lid(L, EY + 2, 11); lid(R, EY + 2, 11);
      x.strokeStyle = ink; x.lineWidth = 2.8;
      for (const cx of [L, R]) for (const k of [-1, 0, 1]) { x.beginPath(); x.moveTo(cx + k * 7, EY + 6 - Math.abs(k) * 2); x.lineTo(cx + k * 9.5, EY + 12 - Math.abs(k) * 3); x.stroke(); }
      x.fillStyle = '#6E2420'; x.beginPath(); x.ellipse(128, MY + 5, 5.5, 6.5, 0, 0, 7); x.fill(); x.strokeStyle = ink; x.lineWidth = 3.2; x.stroke();
      x.fillStyle = ink; x.font = '800 20px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'; x.globalAlpha = 0.75; x.fillText('z', 176, 104); x.font = '800 14px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'; x.fillText('z', 191, 90); x.globalAlpha = 1;
      break;
    }
    case 'surprised': {
      for (const cx of [L, R]) {
        if (blink) { lid(cx, EY, 11); continue; }
        x.fillStyle = '#FFFDF6'; x.beginPath(); x.arc(cx, EY - 2, 13, 0, 7); x.fill(); x.strokeStyle = ink; x.lineWidth = 3.6; x.stroke();
        x.fillStyle = ink; x.beginPath(); x.arc(cx, EY - 1, 5.6, 0, 7); x.fill();
        x.fillStyle = '#fff'; x.beginPath(); x.arc(cx - 2, EY - 3.4, 1.9, 0, 7); x.fill();
      }
      x.strokeStyle = ink; x.lineWidth = 4;
      for (const s of [-1, 1]) { x.beginPath(); x.moveTo(128 + s * (EX - 10), EY - 26); x.quadraticCurveTo(128 + s * EX, EY - 33, 128 + s * (EX + 11), EY - 25); x.stroke(); }
      x.fillStyle = '#6E2420'; x.beginPath(); x.ellipse(128, MY + 7, 8, 10.5, 0, 0, 7); x.fill(); x.strokeStyle = ink; x.lineWidth = 3.6; x.stroke();
      break;
    }
    case 'cool': {
      x.fillStyle = ink; x.strokeStyle = ink; x.lineWidth = 5;
      for (const s of [-1, 1]) { x.beginPath(); x.roundRect(128 + s * EX - 21, EY - 15, 42, 27, [8, 8, 14, 14]); x.fill(); }
      x.beginPath(); x.moveTo(128 - 8, EY - 9); x.quadraticCurveTo(128, EY - 14, 128 + 8, EY - 9); x.stroke();
      x.beginPath(); x.moveTo(L - 20, EY - 9); x.lineTo(34, EY - 14); x.moveTo(R + 20, EY - 9); x.lineTo(222, EY - 14); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 4;
      for (const s of [-1, 1]) { x.beginPath(); x.moveTo(128 + s * EX - 11, EY - 8); x.lineTo(128 + s * EX - 3, EY - 8); x.stroke(); }
      x.strokeStyle = ink; x.lineWidth = 4.6; x.beginPath(); x.moveTo(114, MY + 3); x.quadraticCurveTo(130, MY + 14, 146, MY - 3); x.stroke();
      break;
    }
    case 'cat': {
      for (const cx of [L, R]) {
        if (blink) { lid(cx, EY, 10); continue; }
        x.fillStyle = ink; x.beginPath(); x.ellipse(cx, EY, 7.5, 10.5, 0, 0, 7); x.fill();
        x.fillStyle = '#fff'; x.beginPath(); x.arc(cx - 2.4, EY - 4.2, 2.6, 0, 7); x.fill();
        x.strokeStyle = ink; x.lineWidth = 3.4; x.beginPath(); const s = cx < 128 ? -1 : 1; x.moveTo(cx + s * 7, EY - 7); x.lineTo(cx + s * 15, EY - 13); x.stroke();
      }
      x.fillStyle = '#D9583B'; x.beginPath(); x.moveTo(121, MY - 9); x.lineTo(135, MY - 9); x.quadraticCurveTo(128, MY + 2, 121, MY - 9); x.fill();
      x.strokeStyle = ink; x.lineWidth = 4;
      x.beginPath(); x.moveTo(128, MY - 3); x.quadraticCurveTo(128, MY + 9, 116, MY + 7); x.moveTo(128, MY - 3); x.quadraticCurveTo(128, MY + 9, 140, MY + 7); x.stroke();
      x.lineWidth = 2.6;
      for (const s of [-1, 1]) for (const k of [-1, 0, 1]) { x.beginPath(); x.moveTo(128 + s * 54, MY + k * 7); x.lineTo(128 + s * 80, MY + k * 12 - 3); x.stroke(); }
      break;
    }
    case 'determined': {
      if (blink) { lid(L, EY + 2, 9); lid(R, EY + 2, 9); } else { dot(L, EY + 2, 8); dot(R, EY + 2, 8); }
      brow(L, EY - 15, 13, -6, 6); brow(R, EY - 15, 13, 6, 6);
      x.strokeStyle = ink; x.lineWidth = 4.8; x.beginPath(); x.moveTo(115, MY + 6); x.quadraticCurveTo(128, MY + 1, 141, MY + 6); x.stroke();
      // sticking plaster
      x.save(); x.translate(176, 168); x.rotate(-0.5); x.fillStyle = '#F7E3C3'; x.strokeStyle = 'rgba(43,42,51,0.45)'; x.lineWidth = 2; x.beginPath(); x.roundRect(-13, -5.5, 26, 11, 5); x.fill(); x.stroke(); x.fillStyle = 'rgba(43,42,51,0.25)'; x.fillRect(-4, -5, 8, 10); x.restore();
      break;
    }
    default: { // smile
      if (blink) { lid(L, EY); lid(R, EY); } else { dot(L, EY); dot(R, EY); }
      smile(128, MY - 2);
    }
  }
}
const _faceCache = new Map();
function faceTextures(face, skin) {
  const key = face + '|' + hexStr(skin);
  return lru(_faceCache, key, () => {
    const out = {};
    for (const frame of ['open', 'blink']) {
      if (frame === 'blink' && (face === 'cool' || face === 'sleepy')) { out.blink = out.open; break; }
      const c = document.createElement('canvas'); c.width = c.height = 256;
      drawFace(c.getContext('2d'), face, skin, frame === 'blink');
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.repeat.set(2, 1); t.offset.set(-0.5, 0); t.anisotropy = 4;
      out[frame] = t;
    }
    return out;
  }, 40);
}

// ---------------------------------------------------------------------------------------------------------------
// painted outfits (512×256 wrapping the body: x=256 front, x=128 / 384 the sides, x=0|512 the back; y=0 neck, y=256 base)
// ---------------------------------------------------------------------------------------------------------------
function drawOutfit(x, look) {
  const B = hexStr(look.body), A = hexStr(look.outfitColor), S = hexStr(look.skin);
  const W = 512, H = 256;
  x.lineCap = 'round'; x.lineJoin = 'round';
  const fill = (c, y0 = 0, y1 = H) => { x.fillStyle = c; x.fillRect(0, y0, W, y1 - y0); };
  const both = (fn) => { fn(0); fn(-W); fn(W); }; // draw wrapping the back seam
  const arms = (sleeve, hand = S, cuff = null, top = 62, len = 108) => {
    for (const cx of [128, 384]) {
      x.fillStyle = shade(sleeve, -0.16); x.beginPath(); x.ellipse(cx, top + len / 2 + 2, 21, len / 2 + 3, 0, 0, 7); x.fill();
      x.fillStyle = sleeve; x.beginPath(); x.ellipse(cx, top + len / 2, 18, len / 2, 0, 0, 7); x.fill();
      if (cuff) { x.fillStyle = cuff; x.beginPath(); x.roundRect(cx - 18, top + len - 24, 36, 13, 5); x.fill(); }
      x.fillStyle = shade(hand, -0.14); x.beginPath(); x.arc(cx, top + len + 3, 14.5, 0, 7); x.fill();
      x.fillStyle = hand; x.beginPath(); x.arc(cx, top + len + 1, 13, 0, 7); x.fill();
    }
  };
  const circ = (cx, cy, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
  const buttonDot = (cx, cy, r, c) => { circ(cx, cy + 1.5, r, shade(c, -0.3)); circ(cx, cy, r, c); circ(cx - r * 0.3, cy - r * 0.3, r * 0.28, 'rgba(255,255,255,0.5)'); };
  switch (look.outfit) {
    case 'stripes': {
      fill(B);
      for (let y = 30, i = 0; y < H; y += 26, i++) if (i % 2 === 0) { x.fillStyle = A; x.fillRect(0, y, W, 26); }
      fill(shade(B, -0.12), 0, 26);
      arms(B, S, A);
      break;
    }
    case 'dots': {
      fill(B);
      for (let r = 0; r < 7; r++) for (let c = 0; c < 8; c++) circ(c * 64 + (r % 2 ? 32 : 0), 34 + r * 36, 10.5, A);
      for (let r = 0; r < 7; r++) if (r % 2 === 0) circ(512, 34 + r * 36, 10.5, A);
      fill(shade(B, -0.1), 0, 20);
      arms(shade(B, -0.06), S, A);
      break;
    }
    case 'overalls': {
      fill(A);
      for (let i = 0; i < 9; i++) { x.fillStyle = shade(A, -0.07); x.fillRect(0, 34 + i * 14, W, 3); } // shirt stripes
      arms(A, S, shade(A, -0.14));
      fill(B, 150, H);
      x.fillStyle = B;
      x.beginPath(); x.roundRect(256 - 60, 84, 120, 80, [16, 16, 0, 0]); x.fill();
      both((o) => { x.beginPath(); x.roundRect(o - 62, 96, 124, 70, [16, 16, 0, 0]); x.fill(); });
      // straps
      x.strokeStyle = B; x.lineWidth = 21;
      x.beginPath(); x.moveTo(256 - 46, 94); x.lineTo(256 - 74, 0); x.moveTo(256 + 46, 94); x.lineTo(256 + 74, 0); x.stroke();
      both((o) => { x.beginPath(); x.moveTo(o - 48, 104); x.lineTo(o - 100, 0); x.moveTo(o + 48, 104); x.lineTo(o + 100, 0); x.stroke(); });
      buttonDot(256 - 44, 100, 9, '#E2A72E'); buttonDot(256 + 44, 100, 9, '#E2A72E');
      // pocket + stitching
      x.strokeStyle = shade(B, 0.38); x.lineWidth = 3; x.setLineDash([7, 6]);
      x.beginPath(); x.roundRect(256 - 30, 116, 60, 40, [4, 4, 14, 14]); x.stroke();
      x.beginPath(); x.moveTo(0, 158); x.lineTo(256 - 62, 158); x.moveTo(256 + 62, 158); x.lineTo(W, 158); x.stroke();
      x.beginPath(); x.moveTo(256, 176); x.lineTo(256, 232); x.stroke();
      // two patch pockets on the seat
      both((o) => { for (const sgn of [-1, 1]) { x.beginPath(); x.roundRect(o + sgn * 46 - 22, 176, 44, 40, [3, 3, 12, 12]); x.stroke(); } });
      x.setLineDash([]);
      fill(shade(B, 0.22), 232, H); x.fillStyle = shade(B, -0.12); x.fillRect(0, 230, W, 4);
      break;
    }
    case 'sweater': {
      fill(B);
      const rib = (y0, y1) => { fill(shade(B, -0.08), y0, y1); x.strokeStyle = shade(B, 0.14); x.lineWidth = 4; for (let i = 0; i < 43; i++) { x.beginPath(); x.moveTo(i * 12 + 4, y0 + 3); x.lineTo(i * 12 + 4, y1 - 3); x.stroke(); } };
      rib(0, 40); rib(224, H);
      // fair-isle band
      fill(shade(B, -0.1), 84, 144);
      x.strokeStyle = A; x.lineWidth = 7; x.beginPath();
      for (let i = 0; i <= 16; i++) { const px = i * 32, py = i % 2 ? 100 : 128; if (i === 0) x.moveTo(px, py); else x.lineTo(px, py); }
      x.stroke();
      for (let i = 0; i < 16; i++) { circ(i * 32 + 16, 92, 4, CREAM); circ(i * 32, 137, 4, CREAM); circ(i * 32 + 16, 114, 4.4, A); }
      x.fillStyle = CREAM; for (let i = 0; i < 32; i++) { x.fillRect(i * 16 + 3, 150, 9, 4); x.fillRect(i * 16 + 3, 76, 9, 4); }
      arms(B, S, shade(B, -0.14));
      break;
    }
    case 'jersey': {
      fill(B);
      fill(A, 0, 54); fill(CREAM, 54, 60);
      fill(A, 222, 234); fill(CREAM, 238, 244);
      x.fillStyle = A; x.fillRect(118, 54, 20, 180); x.fillRect(374, 54, 20, 180);
      // collar V
      x.fillStyle = CREAM; x.beginPath(); x.moveTo(256 - 34, 0); x.lineTo(256, 52); x.lineTo(256 + 34, 0); x.lineTo(256 + 20, 0); x.lineTo(256, 34); x.lineTo(256 - 20, 0); x.closePath(); x.fill();
      const n = String(look.number ?? ((resolveColor(look.body) + resolveColor(look.outfitColor) * 7) % 23 + 1));
      x.font = '900 104px ui-rounded, "Arial Rounded MT Bold", "Avenir Next", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      const numCol = lum(B) > 0.62 ? INK : CREAM;
      const num = (cx) => { x.lineWidth = 12; x.strokeStyle = shade(B, -0.3); x.strokeText(n, cx, 146); x.fillStyle = numCol; x.fillText(n, cx, 144); };
      num(256); num(0); num(512);
      arms(A, S, CREAM);
      break;
    }
    case 'tux': {
      fill(B);
      // shirt front
      x.fillStyle = '#FFFDF6'; x.beginPath(); x.moveTo(256 - 46, 0); x.lineTo(256 + 46, 0); x.lineTo(256 + 10, 170); x.lineTo(256 - 10, 170); x.closePath(); x.fill();
      // lapels
      x.fillStyle = shade(B, lum(B) < 0.3 ? 0.2 : -0.22);
      for (const s of [-1, 1]) { x.beginPath(); x.moveTo(256 + s * 46, 0); x.lineTo(256 + s * 76, 0); x.lineTo(256 + s * 66, 60); x.lineTo(256 + s * 44, 78); x.lineTo(256 + s * 52, 96); x.lineTo(256 + s * 9, 172); x.closePath(); x.fill(); }
      for (const y of [84, 108, 132]) circ(256, y, 4.6, INK);
      // bow tie
      x.fillStyle = A; x.beginPath(); x.moveTo(256, 46); x.lineTo(256 - 30, 30); x.lineTo(256 - 30, 62); x.closePath(); x.fill(); x.beginPath(); x.moveTo(256, 46); x.lineTo(256 + 30, 30); x.lineTo(256 + 30, 62); x.closePath(); x.fill();
      circ(256, 46, 8, shade(A, -0.2));
      // pocket square + jacket buttons + tails
      x.fillStyle = A; x.beginPath(); x.moveTo(318, 96); x.lineTo(330, 84); x.lineTo(340, 96); x.lineTo(350, 86); x.lineTo(352, 104); x.lineTo(318, 104); x.closePath(); x.fill();
      buttonDot(256 + 22, 184, 6.5, shade(B, 0.3)); buttonDot(256 + 22, 208, 6.5, shade(B, 0.3));
      x.strokeStyle = shade(B, lum(B) < 0.3 ? 0.18 : -0.2); x.lineWidth = 4;
      x.beginPath(); x.moveTo(256, 172); x.lineTo(256, H); x.stroke();
      both((o) => { x.beginPath(); x.moveTo(o, 150); x.lineTo(o, H); x.stroke(); });
      arms(B, S, '#FFFDF6');
      break;
    }
    case 'dress': {
      fill(B);
      fill(shade(B, -0.1), 0, 112);
      // little flowers on the skirt
      for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {
        const cx = c * 64 + (r % 2 ? 32 : 0), cy = 152 + r * 30;
        for (let k = 0; k < 5; k++) circ(cx + Math.cos(k * 1.257) * 6, cy + Math.sin(k * 1.257) * 6, 4.2, CREAM);
        circ(cx, cy, 3.4, A);
      }
      // scalloped hem
      for (let i = 0; i <= 16; i++) circ(i * 32, 256, 20, A);
      for (let i = 0; i <= 16; i++) circ(i * 32, 258, 13, shade(A, 0.3));
      // sash and bow
      fill(A, 106, 126); fill(shade(A, -0.15), 124, 127);
      x.fillStyle = A; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(206 + s * 17, 114, 17, 12, s * 0.35, 0, 7); x.fill(); x.beginPath(); x.moveTo(206, 118); x.lineTo(206 + s * 16, 162); x.lineTo(206 + s * 4, 160); x.closePath(); x.fill(); }
      circ(206, 115, 7.5, shade(A, -0.18));
      // collar
      x.fillStyle = CREAM; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(256 + s * 30, 30, 32, 19, s * 0.3, 0, 7); x.fill(); }
      fill(S, 0, 14);
      // puff sleeves and bare arms
      arms(S, S, null, 78, 92);
      for (const cx of [128, 384]) { x.fillStyle = shade(B, -0.2); x.beginPath(); x.ellipse(cx, 74, 27, 23, 0, 0, 7); x.fill(); x.fillStyle = shade(B, 0.08); x.beginPath(); x.ellipse(cx, 71, 25, 21, 0, 0, 7); x.fill(); }
      break;
    }
    case 'raincoat': {
      fill(B);
      fill(shade(B, -0.12), 0, 34); fill(shade(B, 0.14), 34, 40);
      x.strokeStyle = shade(B, -0.2); x.lineWidth = 5; x.beginPath(); x.moveTo(256, 40); x.lineTo(256, 228); x.stroke();
      for (const y of [72, 116, 160]) {
        x.strokeStyle = shade(B, -0.3); x.lineWidth = 3; x.beginPath(); x.moveTo(256 - 24, y); x.lineTo(256 + 24, y); x.stroke();
        x.fillStyle = shade(A, -0.25); x.beginPath(); x.roundRect(256 - 13, y - 5, 26, 13, 6); x.fill();
        x.fillStyle = A; x.beginPath(); x.roundRect(256 - 13, y - 7, 26, 12, 6); x.fill();
      }
      for (const s of [-1, 1]) { x.strokeStyle = shade(B, -0.22); x.lineWidth = 4; x.beginPath(); x.roundRect(256 + s * 62 - 22, 172, 44, 34, [4, 4, 12, 12]); x.stroke(); x.fillStyle = shade(B, -0.1); x.beginPath(); x.roundRect(256 + s * 62 - 25, 166, 50, 15, 6); x.fill(); }
      // a hood folded down the back, and a storm flap
      both((o) => {
        x.fillStyle = shade(B, -0.16); x.beginPath(); x.moveTo(o - 92, 34); x.quadraticCurveTo(o, 150, o + 92, 34); x.closePath(); x.fill();
        x.fillStyle = shade(B, 0.1); x.beginPath(); x.moveTo(o - 74, 34); x.quadraticCurveTo(o, 122, o + 74, 34); x.closePath(); x.fill();
        x.strokeStyle = shade(B, -0.22); x.lineWidth = 4; x.beginPath(); x.moveTo(o - 70, 176); x.quadraticCurveTo(o, 196, o + 70, 176); x.stroke();
      });
      // wellies
      fill(A, 228, H); fill(shade(A, 0.3), 228, 235); fill(shade(A, -0.25), 250, H);
      arms(B, S, shade(B, -0.2));
      break;
    }
    case 'astronaut': {
      fill(B);
      fill('#B7BDC6', 0, 30); fill('#7F8894', 26, 31); fill('#DADFE5', 6, 11);
      fill(A, 46, 58); fill(A, 154, 170); fill(shade(A, -0.2), 168, 171); fill(A, 204, 214);
      fill('#8C939C', 234, H); fill('#6F7680', 250, H); fill('#B7BDC6', 234, 239);
      // chest pack
      x.fillStyle = shade('#59616E', -0.25); x.beginPath(); x.roundRect(256 - 52, 76, 104, 66, 12); x.fill();
      x.fillStyle = '#59616E'; x.beginPath(); x.roundRect(256 - 52, 72, 104, 64, 12); x.fill();
      x.fillStyle = '#20252C'; x.beginPath(); x.roundRect(256 - 42, 82, 48, 24, 5); x.fill();
      x.strokeStyle = '#7BE08F'; x.lineWidth = 3; x.beginPath(); x.moveTo(256 - 36, 96); x.lineTo(256 - 26, 96); x.lineTo(256 - 20, 87); x.lineTo(256 - 12, 101); x.lineTo(256 - 6, 94); x.lineTo(256 + 2, 94); x.stroke();
      buttonDot(256 + 22, 90, 6.5, '#C8452F'); buttonDot(256 + 40, 90, 6.5, '#E2A72E'); buttonDot(256 + 22, 110, 6.5, '#5BA7C9'); buttonDot(256 + 40, 110, 6.5, '#F5EBD7');
      x.fillStyle = '#B7BDC6'; x.fillRect(256 - 42, 114, 48, 6); x.fillRect(256 - 42, 124, 30, 6);
      // hose
      x.strokeStyle = '#8C939C'; x.lineWidth = 9; x.beginPath(); x.moveTo(256 + 52, 120); x.quadraticCurveTo(350, 150, 340, 40); x.stroke();
      x.strokeStyle = '#B7BDC6'; x.lineWidth = 3; x.beginPath(); x.moveTo(256 + 52, 118); x.quadraticCurveTo(348, 146, 338, 40); x.stroke();
      arms(B, '#8C939C', A);
      // mission patch on the shoulder
      circ(128, 86, 12, CREAM); circ(128, 86, 8.5, '#C8452F'); circ(128, 86, 3.6, '#E2A72E');
      break;
    }
    default: { // plain
      fill(B);
      fill(shade(B, -0.12), 0, 26); fill(shade(B, -0.1), 238, H);
      both((o) => { x.strokeStyle = shade(B, -0.14); x.lineWidth = 4; x.beginPath(); x.moveTo(o, 30); x.lineTo(o, 236); x.stroke(); }); // back seam
      arms(shade(B, -0.07), S, null);
      // a little heart badge
      x.fillStyle = shade(A, -0.25); x.beginPath(); x.arc(256 + 44, 99, 15, 0, 7); x.fill();
      x.fillStyle = A; x.beginPath(); x.arc(256 + 44, 97, 15, 0, 7); x.fill();
      x.fillStyle = lum(A) > 0.6 ? '#C8452F' : CREAM;
      x.beginPath(); x.moveTo(300, 105); x.bezierCurveTo(288, 96, 292, 87, 300, 93); x.bezierCurveTo(308, 87, 312, 96, 300, 105); x.fill();
    }
  }
}
const _outfitCache = new Map();
function outfitTexture(look) {
  const key = [look.outfit, hexStr(look.body), hexStr(look.outfitColor), hexStr(look.skin), look.number ?? ''].join('|');
  return lru(_outfitCache, key, () => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    drawOutfit(c.getContext('2d'), look);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
    return t;
  }, 48);
}

// ---------------------------------------------------------------------------------------------------------------
// carved hair, hats and back items (merged, vertex-coloured; cached per style + colours)
// ---------------------------------------------------------------------------------------------------------------
const ballG = (d) => partGeometry('ball', [d, d, d]);
const cylG = (d, h) => partGeometry('cylinder', [d, h, d]);
const coneG = (d, h) => partGeometry('cone', [d, h, d]);
function capProfile(R, lat0, n = 9, lip = 0.05) {
  const pts = [[(R - lip) * Math.cos(lat0), (R - lip) * Math.sin(lat0) - lip * 0.25], [R * Math.cos(lat0) + lip * 0.12, R * Math.sin(lat0) - lip * 0.3]];
  for (let i = 0; i <= n; i++) { const a = lat0 + (Math.PI / 2 - lat0) * i / n; pts.push([i === n ? 0 : R * Math.cos(a), R * Math.sin(a)]); }
  return pts;
}
const _capGeo = {};
const capG = (R, lat0) => _capGeo[R + '|' + lat0] || (_capGeo[R + '|' + lat0] = latheGeometry(capProfile(R, lat0), { segments: 30 }));
const _latheMemo = {};
const lathe = (name, pts, seg = 28) => _latheMemo[name] || (_latheMemo[name] = latheGeometry(pts, { segments: seg }));
// a thick arc cut from a plank: annular sector r0..r1 between angles a0..a1, extruded `depth`
function arcSlab(name, r0, r1, a0, a1, depth, plane = 'xy', n = 16) {
  if (_latheMemo[name]) return _latheMemo[name];
  const poly = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; poly.push([Math.cos(a) * r1, Math.sin(a) * r1]); }
  for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; poly.push([Math.cos(a) * r0, Math.sin(a) * r0]); }
  return (_latheMemo[name] = prismGeometry(poly, depth, { plane, bevel: Math.min(0.035, (r1 - r0) * 0.4) }));
}

const HAIR = {
  bowl(b, c) { b.add(capG(0.5, 0.1), { color: c, rot: [-0.3, 0, 0] }); },
  bun(b, c, L) {
    b.add(capG(0.49, 0.22), { color: c, rot: [-0.36, 0, 0] });
    b.add(ballG(0.44), { color: c, pos: [0, 0.5, -0.2] });
    b.add(partGeometry('ring', [0.32, 0.1, 0.32]), { color: L.outfitColor, pos: [0, 0.37, -0.15], rot: [-0.38, 0, 0] });
  },
  pigtails(b, c, L) {
    b.add(capG(0.49, 0.18), { color: c, rot: [-0.3, 0, 0] });
    for (const s of [-1, 1]) {
      b.add(ballG(0.36), { color: c, pos: [s * 0.56, 0.02, -0.08] });
      b.add(ballG(0.27), { color: c, pos: [s * 0.62, -0.25, -0.08] });
      b.add(ballG(0.15), { color: L.outfitColor, pos: [s * 0.47, 0.14, -0.05] });
    }
  },
  curls(b, c) {
    const n = 46;
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 1.25, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996;
      const px = Math.cos(a) * r, pz = Math.sin(a) * r;
      if (pz > 0.2 && y < 0.5) continue;       // keep the face clear
      if (y < -0.05 && pz > -0.25) continue;   // and the ears-forward area
      b.add(ballG(0.3 + (i % 3) * 0.035), { color: c, pos: [px * 0.43, y * 0.43, pz * 0.43] });
    }
  },
  mohawk(b, c) {
    for (let i = 0; i < 7; i++) {
      const a = -1.25 + i * 0.36, d = 0.36 - Math.abs(i - 2.6) * 0.035;
      b.add(ballG(d), { color: c, pos: [0, Math.cos(a) * 0.5, Math.sin(a) * 0.5], scale: [0.36, 1.5, 1.05], rot: [a, 0, 0] });
    }
  },
  long(b, c) {
    b.add(capG(0.5, 0.12), { color: c, rot: [-0.26, 0, 0] });
    b.add(arcSlab('longhair', 0.4, 0.535, Math.PI / 2 - 1.72, Math.PI / 2 + 1.72, 0.86, 'xz', 18), { color: c, pos: [0, -0.3, 0] });
  },
  afro(b, c) {
    b.add(ballG(1.16), { color: c, pos: [0, 0.24, -0.2] });
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      b.add(ballG(0.4), { color: c, pos: [Math.cos(a) * 0.5, 0.26 + Math.sin(a) * 0.5, -0.12 - 0.1 * Math.abs(Math.cos(a))] });
    }
  },
  braids(b, c, L) {
    b.add(capG(0.49, 0.16), { color: c, rot: [-0.28, 0, 0] });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) b.add(ballG(0.21 - i * 0.02), { color: c, pos: [s * (0.46 - i * 0.012), -0.2 - i * 0.165, 0.1], scale: [1, 1.12, 1] });
      b.add(ballG(0.13), { color: L.outfitColor, pos: [s * 0.42, -0.86, 0.1] });
      b.add(coneG(0.16, 0.16), { color: c, pos: [s * 0.42, -0.97, 0.1], rot: [Math.PI, 0, 0] });
    }
  },
};
const HAT = {
  beanie(b, c) {
    b.add(lathe('beanie-dome', [[0.5, 0.2], [0.505, 0.32], [0.45, 0.5], [0.31, 0.63], [0.13, 0.69], [0, 0.7]]), { color: c, rot: [-0.14, 0, 0] });
    b.add(lathe('beanie-brim', [[0.45, 0.06], [0.54, 0.09], [0.555, 0.17], [0.54, 0.26], [0.48, 0.29]]), { color: shade(c, lum(c) > 0.7 ? -0.14 : 0.3), rot: [-0.14, 0, 0] });
    b.add(ballG(0.26), { color: CREAM, pos: [0, 0.76, -0.1] });
  },
  crown(b, c) {
    b.add(lathe('crown-band', [[0.3, 0.36], [0.4, 0.36], [0.44, 0.58], [0.4, 0.58]]), { color: c });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.add(coneG(0.2, 0.26), { color: c, pos: [Math.sin(a) * 0.4, 0.69, Math.cos(a) * 0.4] });
      b.add(ballG(0.1), { color: '#F5EBD7', pos: [Math.sin(a) * 0.4, 0.83, Math.cos(a) * 0.4] });
      const a2 = a + Math.PI / 5;
      b.add(ballG(0.11), { color: i % 2 ? '#5BA7C9' : '#C8452F', pos: [Math.sin(a2) * 0.428, 0.47, Math.cos(a2) * 0.428] });
    }
  },
  party(b, c) {
    const tilt = [0.12, 0, 0.22];
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...tilt));
    const put = (geo, color, p) => { const v = new THREE.Vector3(...p).applyMatrix4(m); b.add(geo, { color, pos: [v.x, v.y, v.z], rot: tilt }); };
    put(coneG(0.62, 0.86), c, [0, 0.76, 0]);
    put(partGeometry('ring', [0.66, 0.1, 0.66]), CREAM, [0, 0.36, 0]);
    put(ballG(0.17), '#E2A72E', [0, 1.2, 0]);
    for (let i = 0; i < 7; i++) { const a = i * 2.4, h = 0.46 + (i % 4) * 0.13, rr = 0.3 * (1 - (h - 0.34) / 0.86) + 0.012; put(ballG(0.085), i % 2 ? CREAM : '#E2A72E', [Math.sin(a) * rr, h, Math.cos(a) * rr]); }
  },
  propeller(b, c) {
    b.add(lathe('prop-dome', [[0.48, 0.14], [0.5, 0.2], [0.47, 0.38], [0.35, 0.54], [0.16, 0.62], [0, 0.63]]), { color: c });
    for (let i = 0; i < 3; i++) b.add(arcSlab('prop-stripe', 0.47, 0.515, 0.36, Math.PI - 0.36, 0.09, 'xy', 12), { color: shade(c, lum(c) > 0.7 ? -0.2 : 0.4), rot: [0, (i / 3) * Math.PI, 0], pos: [0, 0.115, 0] });
    b.add(cylG(0.08, 0.16), { color: '#E2A72E', pos: [0, 0.7, 0] });
  },
  flower(b, c) {
    const tilt = [0.3, 0, -0.5], m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...tilt));
    const put = (geo, color, p, scale) => { const v = new THREE.Vector3(...p).applyMatrix4(m); b.add(geo, { color, pos: [v.x, v.y, v.z], rot: tilt, scale }); };
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; put(ballG(0.3), c, [Math.cos(a) * 0.22, 0.52, Math.sin(a) * 0.22], [1, 0.45, 1]); }
    put(ballG(0.24), lum(c) > 0.55 && resolveColor(c) !== 0xF5EBD7 ? '#6B4530' : '#E2A72E', [0, 0.56, 0], [1, 0.7, 1]);
    put(ballG(0.26), '#6FAE5C', [-0.3, 0.44, 0.06], [1.2, 0.3, 0.6]);
  },
  helmet(b, c) {
    b.add(lathe('helmet', [[0.47, -0.06], [0.545, -0.03], [0.55, 0.1], [0.52, 0.28], [0.41, 0.46], [0.22, 0.57], [0, 0.6]], 32), { color: c, rot: [-0.1, 0, 0] });
    b.add(arcSlab('helmet-ridge', 0.5, 0.63, 0.25, Math.PI - 0.5, 0.13, 'zy', 14), { color: CREAM, rot: [-0.1, 0, 0] });
    b.add(partGeometry('block', [0.74, 0.07, 0.3]), { color: shade(c, -0.2), pos: [0, 0.05, 0.5], rot: [0.22, 0, 0] });
  },
  cap(b, c) {
    b.add(lathe('cap-dome', [[0.47, 0.1], [0.5, 0.15], [0.49, 0.32], [0.39, 0.5], [0.2, 0.6], [0, 0.62]]), { color: c, rot: [-0.12, 0, 0] });
    b.add(partGeometry('cylinder', [0.74, 0.06, 0.74]), { color: shade(c, lum(c) > 0.7 ? -0.2 : -0.14), pos: [0, 0.2, 0.46], rot: [0.2, 0, 0], scale: [1, 1, 0.92] });
    b.add(ballG(0.1), { color: CREAM, pos: [0, 0.63, -0.07] });
    b.add(partGeometry('cylinder', [0.24, 0.05, 0.24]), { color: CREAM, pos: [0, 0.38, 0.415], rot: [Math.PI / 2 - 0.45, 0, 0] });
  },
  wizard(b, c) {
    b.add(partGeometry('cylinder', [1.36, 0.07, 1.36]), { color: c, pos: [0, 0.3, 0], rot: [-0.08, 0, 0] });
    b.add(lathe('wiz-cone', [[0.42, 0.28], [0.4, 0.36], [0.27, 0.78], [0.17, 1.02], [0.1, 1.14], [0, 1.16]]), { color: c, rot: [-0.08, 0, 0] });
    b.add(coneG(0.24, 0.42), { color: c, pos: [0.0, 1.24, -0.2], rot: [-0.95, 0, 0] });
    b.add(lathe('wiz-band', [[0.405, 0.33], [0.43, 0.34], [0.405, 0.46], [0.375, 0.46]]), { color: '#E2A72E', rot: [-0.08, 0, 0] });
    b.add(partGeometry('star', [0.26, 0.26, 0.08]), { color: '#F5EBD7', pos: [0, 0.68, 0.33], rot: [-0.38, 0, 0.2] });
    b.add(partGeometry('star', [0.16, 0.16, 0.07]), { color: '#F5EBD7', pos: [0.21, 0.52, 0.31], rot: [-0.3, 0.5, -0.2] });
  },
  chef(b, c) {
    b.add(lathe('chef-band', [[0.36, 0.24], [0.43, 0.25], [0.44, 0.52], [0.4, 0.53]]), { color: '#FBF8F1' });
    b.add(lathe('chef-trim', [[0.43, 0.25], [0.455, 0.26], [0.455, 0.33], [0.43, 0.34]]), { color: c });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.add(ballG(0.44), { color: '#FBF8F1', pos: [Math.sin(a) * 0.3, 0.7, Math.cos(a) * 0.3] }); }
    b.add(ballG(0.56), { color: '#FBF8F1', pos: [0, 0.78, 0] });
  },
  headphones(b, c) {
    b.add(arcSlab('phones-band', 0.5, 0.58, -0.12, Math.PI + 0.12, 0.13, 'xy', 18), { color: INK });
    b.add(arcSlab('phones-pad', 0.485, 0.52, 1.1, Math.PI - 1.1, 0.16, 'xy', 8), { color: c });
    for (const s of [-1, 1]) {
      b.add(cylG(0.4, 0.17), { color: c, pos: [s * 0.52, -0.06, 0], rot: [0, 0, Math.PI / 2] });
      b.add(cylG(0.28, 0.06), { color: CREAM, pos: [s * 0.615, -0.06, 0], rot: [0, 0, Math.PI / 2] });
      b.add(cylG(0.34, 0.1), { color: INK, pos: [s * 0.44, -0.06, 0], rot: [0, 0, Math.PI / 2] });
    }
  },
};
const HAT_LIFT = { afro: 0.2, curls: 0.07, bun: 0.03, mohawk: 0.02 };
const _accCache = new Map();
function accessory(kind, style, color, L) {
  const table = kind === 'hair' ? HAIR : HAT;
  if (!table[style]) return null;
  const key = kind + '|' + style + '|' + hexStr(color) + '|' + (kind === 'hair' ? hexStr(L.outfitColor) : '');
  return lru(_accCache, key, () => { const b = new ToyBuilder(); table[style](b, hexStr(color), L); return b.geometry(); }, 90);
}
const accMaterial = () => toyMaterial('paint', 0xffffff, { vertexColors: true });

// back items: return { static geometry builder, extras }
function buildBack(style, color, L) {
  const c = hexStr(color), out = { parts: [] };
  const b = new ToyBuilder();
  if (style === 'backpack') {
    b.add(partGeometry('block', [0.6, 0.62, 0.3], 'bouncy'), { color: c, pos: [0, 0.6, -0.6] });
    b.add(partGeometry('block', [0.62, 0.24, 0.33], 'bouncy'), { color: shade(c, -0.18), pos: [0, 0.82, -0.61] });
    b.add(partGeometry('block', [0.38, 0.22, 0.12], 'bouncy'), { color: shade(c, 0.22), pos: [0, 0.46, -0.77] });
    b.add(partGeometry('block', [0.1, 0.14, 0.06]), { color: '#E2A72E', pos: [0, 0.74, -0.79] });
    for (const s of [-1, 1]) b.add(arcSlab('pack-strap', 0.4, 0.47, -0.3, Math.PI * 0.86, 0.1, 'zy', 14), { color: shade(c, -0.25), pos: [s * 0.24, 0.72, -0.07], scale: [1, 0.8, 1.0] });
    b.add(partGeometry('star', [0.16, 0.16, 0.05]), { color: CREAM, pos: [0.36, 0.38, -0.6], rot: [0, 1.57, 0.3] });
  } else if (style === 'jetpack') {
    for (const s of [-1, 1]) {
      b.add(cylG(0.28, 0.6), { color: c, pos: [s * 0.18, 0.64, -0.6] });
      b.add(ballG(0.28), { color: c, pos: [s * 0.18, 0.94, -0.6] });
      b.add(coneG(0.3, 0.2), { color: INK, pos: [s * 0.18, 0.27, -0.6] });
      b.add(partGeometry('ring', [0.32, 0.07, 0.32]), { color: '#E2A72E', pos: [s * 0.18, 0.74, -0.6] });
    }
    b.add(partGeometry('block', [0.3, 0.34, 0.16]), { color: '#59616E', pos: [0, 0.66, -0.52] });
    b.add(ballG(0.09), { color: '#C8452F', pos: [0, 0.74, -0.44] });
    for (const s of [-1, 1]) b.add(arcSlab('pack-strap', 0.4, 0.47, -0.3, Math.PI * 0.86, 0.1, 'zy', 14), { color: INK, pos: [s * 0.24, 0.72, -0.07], scale: [1, 0.8, 1.0] });
  } else if (style === 'cape') {
    b.add(partGeometry('ring', [0.92, 0.13, 0.92]), { color: c, pos: [0, 0.99, 0] });
    b.add(ballG(0.14), { color: '#E2A72E', pos: [0, 0.99, 0.43] });
  } else if (style === 'balloon') {
    b.add(partGeometry('ring', [0.9, 0.05, 0.9]), { color: CREAM, pos: [0, 0.86, 0] });
  } else if (style === 'wings') {
    b.add(ballG(0.2), { color: c, pos: [0, 0.82, -0.47], scale: [1.4, 1.2, 0.7] });
  }
  out.geometry = b.count ? b.geometry() : null;
  return out;
}
function capeGeometry() {
  if (_latheMemo.cape) return _latheMemo.cape;
  const NU = 14, NV = 9, pos = [], idx = [];
  for (let j = 0; j <= NV; j++) {
    const v = j / NV, y = -0.02 - v * 0.9, rad = 0.43 + v * 0.27 + 0.02 * Math.sin(v * 3);
    for (let i = 0; i <= NU; i++) {
      const u = i / NU, a = (u - 0.5) * (2.9 + v * 0.5);
      const fold = 0.035 * v * Math.cos(u * Math.PI * 5);
      pos.push(Math.sin(a) * (rad + fold), y + 0.07 * v * (1 - Math.cos(a)), -Math.cos(a) * (rad + fold));
    }
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 2, d = a + NU + 1; idx.push(a, c, b, a, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  toyGeometry(g, { axis: 1, seed: 9 });
  return (_latheMemo.cape = g);
}

// ---------------------------------------------------------------------------------------------------------------
// build / restyle
// ---------------------------------------------------------------------------------------------------------------
let _ids = 0;
export function buildAvatar(look) {
  const g = new THREE.Group(); g.name = 'avatar';
  const rig = new THREE.Group(); rig.name = 'rig'; g.add(rig);
  const body = new THREE.Mesh(bodyGeometry('peg'), toyMaterial('paint', 0xffffff)); body.name = 'body';
  body.castShadow = true; body.receiveShadow = true; rig.add(body);
  const headPivot = new THREE.Group(); headPivot.position.y = NECK_Y; rig.add(headPivot);
  const headGroup = new THREE.Group(); headGroup.position.y = HEAD_Y - NECK_Y; headPivot.add(headGroup);
  const head = new THREE.Mesh(headGeometry(), toyMaterial('paint', 0xffffff)); head.name = 'head';
  head.castShadow = true; head.receiveShadow = true; headGroup.add(head);
  const backPivot = new THREE.Group(); backPivot.name = 'back'; rig.add(backPivot);
  const id = ++_ids;
  g.userData = {
    look: null, height: 2, radius: 0.6,
    _n: { rig, body, head, headPivot, headGroup, backPivot, hair: null, hat: null, back: [], cape: null, balloon: null, wings: null, prop: null, flame: null, stars: null },
    _anim: {
      state: 'idle', w: Object.fromEntries(STATES.map((s) => [s, s === 'idle' ? 1 : 0])), gait: id * 1.7, sq: 0, sqV: 0, grounded: true, vy: 0,
      blinkAt: 1 + (id * 0.618) % 3, blinkEnd: 0, blinking: false, seed: id * 12.9898, cape: 0.1, capeV: 0, bal: 0, balV: 0, flame: 0, propA: 0, lastT: null, rx: 0, face: null,
    },
  };
  updateLook(g, look || defaultLook());
  return g;
}

function clearNode(n) { if (n && n.parent) n.parent.remove(n); }

export function updateLook(group, look) {
  const U = group.userData, N = U._n;
  if (!N) return group;
  const prev = U.look, L = cleanLook(look, prev);
  U.look = L;
  const ch = (...keys) => !prev || keys.some((k) => prev[k] !== L[k]);

  if (ch('outfit', 'body', 'outfitColor', 'skin', 'number')) {
    N.body.geometry = bodyGeometry(OUTFIT_PROFILE[L.outfit] || 'peg');
    N.body.material = toyMaterial('paint', 0xffffff, { map: outfitTexture(L) });
  }
  if (ch('face', 'skin')) {
    const tex = faceTextures(L.face, L.skin);
    U._anim.face = tex;
    N.head.material = toyMaterial('paint', 0xffffff, { map: tex.open, roughness: 0.62 });
    U._anim.matOpen = N.head.material;
    U._anim.matBlink = tex.blink === tex.open ? N.head.material : toyMaterial('paint', 0xffffff, { map: tex.blink, roughness: 0.62 });
    U._anim.blinking = false;
  }
  if (ch('hair', 'hairColor', 'outfitColor')) {
    clearNode(N.hair); N.hair = null;
    const geo = accessory('hair', L.hair, L.hairColor, L);
    if (geo) { N.hair = new THREE.Mesh(geo, accMaterial()); N.hair.castShadow = true; N.hair.receiveShadow = true; N.headGroup.add(N.hair); }
  }
  if (ch('hat', 'hatColor', 'hair')) {
    clearNode(N.hat); N.hat = null; clearNode(N.prop); N.prop = null;
    const geo = accessory('hat', L.hat, L.hatColor, L);
    if (geo) {
      N.hat = new THREE.Mesh(geo, accMaterial()); N.hat.castShadow = true; N.hat.receiveShadow = true;
      N.hat.position.y = L.hat === 'headphones' ? 0 : (HAT_LIFT[L.hair] || 0);
      if (L.hat === 'headphones' && L.hair === 'afro') N.hat.scale.set(1.12, 1.3, 1.12);
      N.headGroup.add(N.hat);
      if (L.hat === 'propeller') {
        const pb = new ToyBuilder();
        pb.add(partGeometry('block', [0.34, 0.035, 0.13]), { color: '#C8452F', pos: [0.2, 0, 0], rot: [0.35, 0, 0] });
        pb.add(partGeometry('block', [0.34, 0.035, 0.13]), { color: '#5BA7C9', pos: [-0.2, 0, 0], rot: [-0.35, 0, 0] });
        pb.add(ballG(0.11), { color: '#E2A72E' });
        N.prop = pb.mesh(); N.prop.position.y = 0.8 + N.hat.position.y; N.headGroup.add(N.prop);
      }
    }
  }
  if (ch('back', 'backColor')) {
    for (const m of N.back) clearNode(m);
    N.back = []; N.cape = N.balloon = N.wings = N.flame = null;
    if (L.back !== 'none') {
      const c = hexStr(L.backColor);
      const built = lru(_accCache, 'back|' + L.back + '|' + c, () => buildBack(L.back, c, L), 90);
      const add = (mesh, parent = N.backPivot) => { mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); if (parent === N.backPivot) N.back.push(mesh); return mesh; };
      if (built.geometry) add(new THREE.Mesh(built.geometry, accMaterial()));
      if (L.back === 'cape') {
        const cape = new THREE.Mesh(capeGeometry(), toyMaterial('fabric', c, { side: THREE.DoubleSide }));
        cape.position.set(0, 1.0, 0); N.cape = add(cape);
      } else if (L.back === 'balloon') {
        const piv = new THREE.Group(); piv.position.set(0, 0.86, -0.44); N.backPivot.add(piv); N.back.push(piv);
        const sb = new ToyBuilder();
        sb.add(cylG(0.03, 1.5), { color: CREAM, pos: [0, 0.75, 0] });
        const str = sb.mesh(); str.castShadow = false; piv.add(str);
        const bb = new ToyBuilder();
        bb.add(partGeometry('ball', [0.78, 0.9, 0.78], 'bouncy'), { color: c, pos: [0, 1.9, 0] });
        bb.add(coneG(0.14, 0.12), { color: shade(c, -0.2), pos: [0, 1.42, 0] });
        const bal = bb.mesh('bouncy'); bal.castShadow = true; piv.add(bal);
        N.balloon = piv;
      } else if (L.back === 'wings') {
        N.wings = [];
        for (const s of [-1, 1]) {
          const piv = new THREE.Group(); piv.position.set(s * 0.1, 0.84, -0.46); N.backPivot.add(piv); N.back.push(piv);
          const wb = new ToyBuilder();
          const feather = (len, w, ang, px, py, col) => wb.add(partGeometry('ball', [len, w, 0.09]), { color: col, pos: [s * (px + Math.cos(ang) * len * 0.42), py + Math.sin(ang) * len * 0.42, 0], rot: [0, 0, s * ang] });
          feather(0.95, 0.36, 0.62, 0.02, 0.02, c); feather(0.84, 0.34, 0.2, 0.03, -0.05, shade(c, lum(c) > 0.6 ? -0.07 : 0.14)); feather(0.66, 0.3, -0.28, 0.02, -0.12, c); feather(0.44, 0.24, -0.75, 0.0, -0.18, shade(c, lum(c) > 0.6 ? -0.1 : 0.2));
          const w = wb.mesh(); w.castShadow = true; piv.add(w); piv.userData.side = s;
          N.wings.push(piv);
        }
      } else if (L.back === 'jetpack') {
        const fb = new ToyBuilder();
        for (const s of [-1, 1]) fb.add(coneG(0.22, 0.5), { pos: [s * 0.18, -0.25, 0], rot: [Math.PI, 0, 0] });
        const fl = new THREE.Mesh(fb.geometry(), toyMaterial('neon', '#F0A040'));
        fl.position.set(0, 0.2, -0.6); fl.visible = false; N.flame = add(fl); fl.castShadow = false;
      }
    }
  }
  return group;
}

// ---------------------------------------------------------------------------------------------------------------
// animation
// ---------------------------------------------------------------------------------------------------------------
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
let _starGeo = null;
function dizzyStars(N) {
  if (!_starGeo) {
    const b = new ToyBuilder();
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; b.add(partGeometry('star', [0.24, 0.24, 0.08]), { color: i === 1 ? '#F5EBD7' : '#E2A72E', pos: [Math.cos(a) * 0.52, Math.sin(a * 2) * 0.05, Math.sin(a) * 0.52], rot: [0, -a + Math.PI / 2, 0] }); }
    _starGeo = b.geometry();
  }
  const m = new THREE.Mesh(_starGeo, accMaterial()); m.position.y = HEAD_Y - NECK_Y + 0.62; m.castShadow = false;
  N.headPivot.add(m);
  return m;
}

/** states: idle, walk, run, jump, fall, land, dance, wave, sit, dizzy, cheer. speed in units/s, vy vertical velocity. */
export function animateAvatar(group, s = {}, t = 0, dt = 1 / 60) {
  const U = group.userData, A = U && U._anim, N = U && U._n;
  if (!A) return;
  dt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.05);
  const state = STATES.includes(s.state) ? s.state : 'idle';
  const speed = Math.abs(+s.speed || 0), vy = +s.vy || 0, grounded = s.grounded !== false;
  const W = A.w;

  // --- transitions → impulses on the squash spring
  if (state !== A.state) {
    if (state === 'jump') { A.sq = Math.min(A.sq, -0.1); A.sqV += 5.4; } // a two-frame crouch, then the spring throws it into a stretch
    else if (state === 'land') A.sqV -= 3.4 + Math.min(3.2, Math.abs(A.vy) * 0.2);
    A.state = state;
  }
  if (grounded && !A.grounded && state !== 'land') A.sqV -= 2.6 + Math.min(3, Math.abs(A.vy) * 0.2);
  if (!grounded && A.grounded && vy > 0.5 && state !== 'jump') A.sqV += 3.2;
  A.grounded = grounded; A.vy = vy;

  // --- blend weights
  const k = 1 - Math.exp(-dt * 12), kFast = 1 - Math.exp(-dt * 22);
  for (let i = 0; i < STATES.length; i++) { const n = STATES[i]; W[n] += ((n === state ? 1 : 0) - W[n]) * (n === 'jump' || n === 'fall' || n === 'land' ? kFast : k); }

  // --- gait
  const wr = W.run, ww = W.walk;
  const rate = (7.4 + Math.min(speed, 8) * 0.36) * (1 - wr) + (10.8 + Math.min(speed, 14) * 0.3) * wr;
  A.gait += dt * rate * Math.min(1, ww + wr + 0.25);
  const sg = Math.sin(A.gait), cg = Math.cos(A.gait), hop = Math.abs(sg);

  let y = 0, sy = 0, rx = 0, ry = 0, rz = 0, hx = 0, hy = 0, hz = 0, px = 0;
  let w;
  w = W.idle; sy += w * 0.02 * Math.sin(t * 2.3 + A.seed); rz += w * 0.028 * Math.sin(t * 1.15 + A.seed); hz += w * 0.05 * Math.sin(t * 0.9 + 1 + A.seed); hy += w * 0.16 * Math.sin(t * 0.5 + A.seed * 2); hx += w * 0.03 * Math.sin(t * 1.3);
  w = ww; y += w * 0.15 * hop; rz += w * 0.15 * sg; sy += w * (-0.075 + 0.16 * hop); rx += w * 0.07; ry += w * 0.13 * cg; hz -= w * 0.08 * sg; px -= w * 0.05 * sg;
  w = wr; y += w * 0.21 * hop; rz += w * 0.09 * sg; sy += w * (-0.11 + 0.22 * hop); rx += w * 0.25; ry += w * 0.09 * cg; hx -= w * 0.13; hz -= w * 0.05 * sg;
  w = W.jump; sy += w * (0.05 + clamp(vy * 0.02, -0.04, 0.2)); rx -= w * 0.08; hx -= w * 0.16;
  w = W.fall; sy += w * clamp(-vy * 0.012, 0, 0.15); rx += w * 0.1; rz += w * 0.05 * Math.sin(t * 11); hx += w * 0.15; ry += w * 0.06 * Math.sin(t * 7);
  w = W.land; hx += w * 0.14;
  if (W.dance > 0.001) { w = W.dance; const b = t * Math.PI * 2 * 1.9; y += w * 0.17 * Math.abs(Math.sin(b / 2)); rz += w * 0.2 * Math.sin(b / 2); ry += w * 0.75 * Math.sin(b / 4); sy += w * 0.07 * Math.sin(b); hz -= w * 0.15 * Math.sin(b / 2); hx += w * 0.08 * Math.sin(b); px += w * 0.12 * Math.sin(b / 4); }
  if (W.wave > 0.001) { w = W.wave; rz += w * (0.24 + 0.1 * Math.sin(t * 11)); hz += w * (0.14 + 0.14 * Math.sin(t * 11 + 0.6)); y += w * 0.05 * Math.abs(Math.sin(t * 5.5)); ry -= w * 0.2; sy += w * 0.03 * Math.sin(t * 11); }
  w = W.sit; sy -= w * 0.14; rx -= w * 0.09; hx += w * (0.07 + 0.03 * Math.sin(t * 1.2)); hz += w * 0.05 * Math.sin(t * 0.8);
  if (W.dizzy > 0.001) { w = W.dizzy; rz += w * 0.2 * Math.sin(t * 4.6); rx += w * 0.2 * Math.cos(t * 4.6); hz += w * 0.3 * Math.sin(t * 4.6 + 1.2); hx += w * 0.16 * Math.cos(t * 4.6 + 1.2); hy += w * 0.5 * Math.sin(t * 2.3); sy -= w * 0.03; }
  if (W.cheer > 0.001) { w = W.cheer; const c = Math.abs(Math.sin(t * 7.2)); y += w * 0.44 * c; sy += w * (-0.12 + 0.27 * c); rz += w * 0.08 * Math.sin(t * 3.6); hx -= w * 0.26; ry += w * 0.16 * Math.sin(t * 3.6); }

  // --- squash spring
  A.sqV += (-170 * A.sq - 13 * A.sqV) * dt; A.sq += A.sqV * dt;
  A.sq = clamp(A.sq, -0.42, 0.42);
  const S = clamp(1 + sy + A.sq, 0.58, 1.5), SX = 1 / Math.sqrt(S);
  A.rx += (rx - A.rx) * (1 - Math.exp(-dt * 10));

  const rig = N.rig;
  rig.position.set(px, y, 0);
  rig.rotation.set(A.rx, ry, rz);
  rig.scale.set(SX, S, SX);
  // the ball head squashes less than the body, and lags a touch
  const hs = 0.6;
  N.headPivot.scale.set(1 + (1 / SX - 1) * hs, 1 + (1 / S - 1) * hs, 1 + (1 / SX - 1) * hs);
  N.headPivot.rotation.set(hx - A.sqV * 0.012, hy, hz);

  // --- blink
  if (A.matBlink !== A.matOpen) {
    if (!A.blinking && (t >= A.blinkAt || A.blinkAt - t > 9)) { A.blinking = true; A.blinkEnd = t + 0.13; N.head.material = A.matBlink; }
    else if (A.blinking && (t >= A.blinkEnd || A.blinkEnd - t > 1)) {
      A.blinking = false; N.head.material = A.matOpen;
      const r = Math.abs(Math.sin(t * 91.7 + A.seed) * 43758.5453) % 1;
      A.blinkAt = t + (r < 0.18 ? 0.28 : 2.2 + r * 3.6);
    }
  }

  // --- secondary motion
  const moving = ww + wr;
  if (N.cape) {
    const target = 0.1 + moving * Math.min(speed, 10) * 0.085 + clamp(-vy * 0.045, -0.12, 0.75) * (grounded ? 0 : 1) + W.dance * 0.3 + W.cheer * 0.35 * hopish(t);
    A.capeV += ((target - A.cape) * 60 - A.capeV * 9) * dt; A.cape += A.capeV * dt;
    N.cape.rotation.x = clamp(A.cape, -0.1, 1.5) + 0.035 * Math.sin(t * 8.5 + A.seed) * (0.4 + moving);
    N.cape.rotation.z = 0.05 * Math.sin(t * 4.2 + A.seed) * (0.3 + moving) - rz * 0.4;
  }
  if (N.balloon) {
    const target = -0.25 - moving * Math.min(speed, 10) * 0.06 + clamp(vy * 0.03, -0.3, 0.3);
    A.balV += ((target - A.bal) * 26 - A.balV * 4.2) * dt; A.bal += A.balV * dt;
    N.balloon.rotation.x = A.bal - A.rx * 0.8;
    N.balloon.rotation.z = 0.1 * Math.sin(t * 1.3 + A.seed) - rz * 0.9;
  }
  if (N.wings) {
    const air = grounded ? 0 : 1, f = Math.sin(t * (grounded ? 3.2 + moving * 5 : 19) + A.seed) * (0.14 + air * 0.4 + W.cheer * 0.3) + 0.25;
    for (const p of N.wings) p.rotation.y = p.userData.side * (0.3 - f);
  }
  if (N.prop) { A.propA += dt * (grounded ? 7 + moving * 14 : 34); N.prop.rotation.y = A.propA; }
  if (N.flame) {
    const on = !grounded || state === 'jump' || state === 'fall' ? 1 : 0;
    A.flame += (on - A.flame) * (1 - Math.exp(-dt * 14));
    N.flame.visible = A.flame > 0.03;
    if (N.flame.visible) N.flame.scale.set(0.8 + 0.2 * A.flame, A.flame * (0.85 + 0.25 * Math.sin(t * 43) + 0.1 * Math.sin(t * 71)), 0.8 + 0.2 * A.flame);
  }
  if (W.dizzy > 0.03) {
    if (!N.stars) N.stars = dizzyStars(N);
    N.stars.visible = true; N.stars.rotation.y = t * 4.2; N.stars.scale.setScalar(Math.min(1, W.dizzy * 1.2));
  } else if (N.stars) N.stars.visible = false;
}
function hopish(t) { return Math.abs(Math.sin(t * 7.2)); }
