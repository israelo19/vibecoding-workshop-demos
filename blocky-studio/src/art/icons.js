// Pegtown icons — one hand-cut set: bold filled shapes with rounded corners, as if snipped from coloured paper.
// icon(name, size = 20) → SVG markup string. Everything is drawn in currentColor, so the UI tints them with CSS `color`.
// Each outline is nudged by a tiny, deterministic wobble so no two edges are perfectly straight.

const f = (n) => Math.round(n * 100) / 100;
const poly = (pts) => 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const P = (s) => poly(s.trim().split(/\s+/).map((p) => p.split(',').map(Number)));
function E(cx, cy, rx, ry = rx) {
  const k = 0.5523, ox = rx * k, oy = ry * k;
  return `M${f(cx + rx)} ${f(cy)}C${f(cx + rx)} ${f(cy + oy)} ${f(cx + ox)} ${f(cy + ry)} ${f(cx)} ${f(cy + ry)}C${f(cx - ox)} ${f(cy + ry)} ${f(cx - rx)} ${f(cy + oy)} ${f(cx - rx)} ${f(cy)}C${f(cx - rx)} ${f(cy - oy)} ${f(cx - ox)} ${f(cy - ry)} ${f(cx)} ${f(cy - ry)}C${f(cx + ox)} ${f(cy - ry)} ${f(cx + rx)} ${f(cy - oy)} ${f(cx + rx)} ${f(cy)}Z`;
}
function RR(x, y, w, h, r = 1.5) {
  r = Math.min(r, w / 2, h / 2);
  return `M${f(x + r)} ${f(y)}L${f(x + w - r)} ${f(y)}Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)}L${f(x + w)} ${f(y + h - r)}Q${f(x + w)} ${f(y + h)} ${f(x + w - r)} ${f(y + h)}L${f(x + r)} ${f(y + h)}Q${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - r)}L${f(x)} ${f(y + r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}Z`;
}
const D = Math.PI / 180;
function arcBand(cx, cy, r0, r1, a0, a1, n = 10) { // angles in degrees, 0 = +x, clockwise on screen
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * D; pts.push([cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]); }
  for (let i = n; i >= 0; i--) { const a = (a0 + (a1 - a0) * i / n) * D; pts.push([cx + Math.cos(a) * r0, cy + Math.sin(a) * r0]); }
  return poly(pts);
}
function star(cx, cy, R, r, n = 5, rot = -90) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) { const a = (rot + i * 180 / n) * D, rad = i % 2 ? r : R; pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]); }
  return poly(pts);
}
function bar(x0, y0, x1, y1, w) { // a thick straight strip
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2;
  return poly([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]);
}
function gear(cx, cy, R, r, teeth) {
  const pts = [], step = 360 / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step - 90;
    for (const [da, rad] of [[-step * 0.36, r], [-step * 0.2, R], [step * 0.2, R], [step * 0.36, r]]) pts.push([cx + Math.cos((a + da) * D) * rad, cy + Math.sin((a + da) * D) * rad]);
  }
  return poly(pts);
}
function shackle(cx, cy, r0, r1, yEnd) {
  const pts = [[cx - r1, yEnd]];
  for (let i = 0; i <= 10; i++) { const a = (180 + 18 * i) * D; pts.push([cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]); }
  pts.push([cx + r1, yEnd], [cx + r0, yEnd]);
  for (let i = 10; i >= 0; i--) { const a = (180 + 18 * i) * D; pts.push([cx + Math.cos(a) * r0, cy + Math.sin(a) * r0]); }
  pts.push([cx - r0, yEnd]);
  return poly(pts);
}
const SPEAKER = P('3.4,9.6 6.8,9.6 11.4,5.4 11.4,18.6 6.8,14.4 3.4,14.4');

const DEFS = {
  'play': () => P('7.2,4.6 19.2,12 7.2,19.4'),
  'stop': () => RR(5.6, 5.6, 12.8, 12.8, 2.6),
  'code': () => P('9.2,6.2 3.2,12 9.2,17.8 10.9,15.9 6.9,12 10.9,8.1') + P('14.8,6.2 20.8,12 14.8,17.8 13.1,15.9 17.1,12 13.1,8.1'),
  'book': () => P('3.2,5.6 10.9,7.4 10.9,20 3.2,18.3') + P('13.1,7.4 20.8,5.6 20.8,18.3 13.1,20') + P('5.3,9 8.9,9.8 8.9,11 5.3,10.2') + P('15.1,9.8 18.7,9 18.7,10.2 15.1,11'),
  'save': () => P('4.2,4.2 16.2,4.2 19.8,7.8 19.8,19.8 4.2,19.8') + RR(7.6, 4.2, 6.4, 4.6, 0.6) + RR(7.4, 12.6, 9.2, 5.4, 1),
  'reset': () => [arcBand(12, 12.4, 5.3, 8.3, -35, 232, 16), P('12.4,1.8 18.8,5.9 12.6,10.4')],
  'home': () => P('12,3.4 21.2,11.6 18.4,11.6 18.4,20.2 5.6,20.2 5.6,11.6 2.8,11.6') + RR(10, 13.6, 4, 6.6, 0.9),
  'settings': () => gear(12, 12, 9.6, 7.2, 8) + E(12, 12, 3.3),
  'sound-on': () => SPEAKER + arcBand(11.6, 12, 3.9, 5.5, -42, 42, 6) + arcBand(11.6, 12, 7.3, 8.9, -42, 42, 8),
  'sound-off': () => [SPEAKER + bar(14.6, 9.2, 20.4, 14.8, 1.7), bar(20.4, 9.2, 14.6, 14.8, 1.7)],
  'music': () => [E(7, 17.6, 3, 2.5) + E(17, 15.6, 3, 2.5), P('8.5,5.4 19.6,3 19.6,15.6 18,15.6 18,7.6 10,9.3 10,17.6 8.5,17.6')],
  'avatar': () => E(12, 7.2, 4.3) + 'M6 21C6 15 7.6 12.5 12 12.5C16.4 12.5 18 15 18 21Z',
  'dice': () => RR(4, 4, 16, 16, 3.6) + E(8.4, 8.4, 1.55) + E(15.6, 8.4, 1.55) + E(12, 12, 1.55) + E(8.4, 15.6, 1.55) + E(15.6, 15.6, 1.55),
  'check': () => P('3.8,12.6 6.7,9.8 10,13.1 17.3,5.6 20.2,8.4 10,18.8'),
  'x': () => P('5,7.5 7.5,5 12,9.5 16.5,5 19,7.5 14.5,12 19,16.5 16.5,19 12,14.5 7.5,19 5,16.5 9.5,12'),
  'plus': () => P('10.1,4 13.9,4 13.9,10.1 20,10.1 20,13.9 13.9,13.9 13.9,20 10.1,20 10.1,13.9 4,13.9 4,10.1 10.1,10.1'),
  'trash': () => [P('5.8,9 18.2,9 17.1,20.6 6.9,20.6') + RR(9.2, 11.6, 1.5, 6.2, 0.7) + RR(13.3, 11.6, 1.5, 6.2, 0.7), RR(4.2, 5.2, 15.6, 2.2, 1), RR(9.6, 3, 4.8, 2.6, 0.9)],
  'copy': () => P('9,3.6 20.2,3.6 20.2,16.2 17.6,16.2 17.6,6.2 9,6.2') + RR(3.8, 8.2, 11.6, 12.4, 2),
  'share': () => [E(17.8, 5.6, 3) + E(6.2, 12, 3) + E(17.8, 18.4, 3), bar(6.2, 12, 17.8, 5.6, 1.5), bar(6.2, 12, 17.8, 18.4, 1.5)],
  'trophy': () => ['M7.2 3.8L16.8 3.8C16.8 10.6 15.4 13.4 12 13.4C8.6 13.4 7.2 10.6 7.2 3.8Z', arcBand(7.6, 7.2, 2.4, 3.9, 80, 280, 8) + arcBand(16.4, 7.2, 2.4, 3.9, -100, 100, 8), RR(11, 13, 2, 4.6, 0.4), RR(7.4, 17.5, 9.2, 3.1, 1.1)],
  'clock': () => E(12, 12, 9.2) + P('11,6.4 13,6.4 13,11.3 16.7,13.4 15.7,15.1 11,12.5'),
  'coin': () => E(12, 12, 9.2) + E(12, 12, 6.9) + E(12, 12, 5.5) + star(12, 12.2, 3.3, 1.55),
  'heart': () => 'M12 20.6C4.2 14.8 2.4 10.6 4.4 7.1C6.4 3.8 10.4 4.2 12 7.3C13.6 4.2 17.6 3.8 19.6 7.1C21.6 10.6 19.8 14.8 12 20.6Z',
  'flag': () => RR(4.4, 2.8, 2.5, 18.6, 1.1) + P('7.6,4 20.4,6.3 16.6,9.6 20.4,13 7.6,13.8'),
  'star': () => star(12, 12.7, 9.6, 4.7),
  'bolt': () => P('13.6,2.4 5.4,13.3 10.9,13.3 9.4,21.6 18.6,9.9 12.7,9.9'),
  'arrow-left': () => P('2.8,12 11.2,4.4 11.2,9.3 21,9.3 21,14.7 11.2,14.7 11.2,19.6'),
  'arrow-right': () => P('21.2,12 12.8,4.4 12.8,9.3 3,9.3 3,14.7 12.8,14.7 12.8,19.6'),
  'expand': () => P('3.6,3.6 10,3.6 10,6.3 6.3,6.3 6.3,10 3.6,10') + P('20.4,3.6 20.4,10 17.7,10 17.7,6.3 14,6.3 14,3.6') + P('3.6,20.4 3.6,14 6.3,14 6.3,17.7 10,17.7 10,20.4') + P('20.4,20.4 14,20.4 14,17.7 17.7,17.7 17.7,14 20.4,14'),
  'collapse': () => P('10.3,10.3 3.8,10.3 3.8,7.6 7.6,7.6 7.6,3.8 10.3,3.8') + P('13.7,10.3 13.7,3.8 16.4,3.8 16.4,7.6 20.2,7.6 20.2,10.3') + P('10.3,13.7 10.3,20.2 7.6,20.2 7.6,16.4 3.8,16.4 3.8,13.7') + P('13.7,13.7 20.2,13.7 20.2,16.4 16.4,16.4 16.4,20.2 13.7,20.2'),
  'wand': () => [bar(3.8, 20.2, 13.6, 10.4, 2.7), star(16.6, 7.4, 5.2, 2.3) + star(6.4, 6, 2.5, 1, 4, 0) + star(19.6, 17.6, 2.2, 0.9, 4, 0)],
  'bug': () => [E(12, 6.2, 2.9), E(12, 14.2, 5.4, 6.4) + RR(11.4, 9.6, 1.2, 9.4, 0.5), bar(7.6, 11.4, 3.4, 9.4, 1.5) + bar(6.8, 14.4, 2.8, 14.4, 1.5) + bar(7.6, 17.4, 3.6, 19.6, 1.5) + bar(16.4, 11.4, 20.6, 9.4, 1.5) + bar(17.2, 14.4, 21.2, 14.4, 1.5) + bar(16.4, 17.4, 20.4, 19.6, 1.5) + bar(10.6, 4.2, 8.6, 2.2, 1.2) + bar(13.4, 4.2, 15.4, 2.2, 1.2)],
  'lightbulb': () => 'M12 2.8C16 2.8 18.8 5.7 18.8 9.2C18.8 11.9 17.2 13.3 15.7 15.3L8.3 15.3C6.8 13.3 5.2 11.9 5.2 9.2C5.2 5.7 8 2.8 12 2.8Z' + RR(9, 16.9, 6, 1.9, 0.9) + RR(9.9, 19.6, 4.2, 1.8, 0.9),
  'keyboard': () => RR(2.4, 6.2, 19.2, 11.8, 2.5) + [5, 8.3, 11.6, 14.9].map((x) => RR(x, 8.6, 1.9, 1.7, 0.4)).join('') + RR(18.2, 8.6, 1.2, 1.7, 0.4) + [4.6, 7.9, 11.2, 14.5, 17.4].map((x) => RR(x, 11.3, 1.9, 1.7, 0.4)).join('') + RR(7.6, 14.2, 8.8, 1.7, 0.5),
  'mouse': () => RR(6.4, 2.8, 11.2, 18.4, 5.6) + RR(11.1, 5.8, 1.8, 4.2, 0.9),
  'camera': () => [RR(2.8, 7, 18.4, 12.6, 2.6) + E(12, 13.3, 4.1) + E(12, 13.3, 1.9) + RR(16.8, 9, 1.9, 1.5, 0.5), P('8,7.4 9.5,4.4 14.5,4.4 16,7.4')],
  'block': () => P('12,2.8 20.2,7.1 12,11.4 3.8,7.1') + P('3.8,9.2 11.1,13 11.1,21.2 3.8,17.4') + P('12.9,13 20.2,9.2 20.2,17.4 12.9,21.2'),
  'paint': () => [bar(20.4, 3.6, 12.6, 11.4, 2.9), 'M10.2 11.2L12.8 13.8C12 17 9.6 21 3.6 20.6C5.6 18.8 5 16.6 6.6 14.2C7.6 12.8 8.9 11.9 10.2 11.2Z'],
  'lock': () => [RR(4.8, 10.6, 14.4, 10.4, 2.5) + E(12, 14.5, 1.7) + RR(11.3, 16.4, 1.4, 2.2, 0.4), shackle(12, 8.9, 3.3, 5.5, 11.4)],
  'eye': () => 'M2.2 12C6 5.8 18 5.8 21.8 12C18 18.2 6 18.2 2.2 12Z' + E(12, 12, 4) + E(12, 12, 1.8),
  // ---- extras beyond the required forty (handy for HUD stats and menus)
  'pause': () => RR(5.8, 4.6, 4.4, 14.8, 1.5) + RR(13.8, 4.6, 4.4, 14.8, 1.5),
  'gem': () => P('7.2,4 16.8,4 21.2,9.6 12,20.8 2.8,9.6') + P('8.4,10.6 15.6,10.6 12,16.8') + P('9.6,5.8 14.4,5.8 12,8.6'),
  'key': () => [E(7.6, 12, 4.8) + E(7.2, 12, 1.9), RR(11.6, 10.8, 9.6, 2.4, 0.7), RR(16, 13.4, 1.9, 2.8, 0.4) + RR(19, 13.4, 1.9, 2.2, 0.4)],
  'skull': () => 'M12 3C17 3 20 6.4 20 10.8C20 13.4 18.9 15 17.4 16L17.4 19.4Q17.4 20.6 16.2 20.6L7.8 20.6Q6.6 20.6 6.6 19.4L6.6 16C5.1 15 4 13.4 4 10.8C4 6.4 7 3 12 3Z' + E(8.7, 11, 2.2) + E(15.3, 11, 2.2) + P('12,13.4 13.3,15.8 10.7,15.8') + RR(9.5, 17.8, 0.9, 2.9, 0.3) + RR(11.55, 17.8, 0.9, 2.9, 0.3) + RR(13.6, 17.8, 0.9, 2.9, 0.3),
  'info': () => E(12, 12, 9.2) + E(12, 7.5, 1.55) + RR(10.8, 10.4, 2.4, 7.4, 0.8),
  'menu': () => RR(4, 5.4, 16, 3, 1.3) + RR(4, 10.5, 16, 3, 1.3) + RR(4, 15.6, 16, 3, 1.3),
  'arrow-up': () => P('12,2.8 19.6,11.2 14.7,11.2 14.7,21 9.3,21 9.3,11.2 4.4,11.2'),
  'arrow-down': () => P('12,21.2 19.6,12.8 14.7,12.8 14.7,3 9.3,3 9.3,12.8 4.4,12.8'),
  'fire': () => 'M12 2.4C13 6 17.9 8.4 17.9 13.8C17.9 17.7 15.3 20.9 12 20.9C8.7 20.9 6.1 17.7 6.1 13.8C6.1 11.4 7.3 9.6 8.8 8.2C9.2 10.2 10 11.2 11 11.6C10.4 8.4 10.8 5 12 2.4Z' + 'M12 13.6C13.4 15 14.1 15.9 14.1 17.1C14.1 18.3 13.2 19.2 12 19.2C10.8 19.2 9.9 18.3 9.9 17.1C9.9 15.9 10.6 15 12 13.6Z',
};
export const ICON_NAMES = Object.keys(DEFS);

function wobble(d, seed) {
  let s = seed, i = 0;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return ((s >>> 8) & 0xffff) / 65535 - 0.5; };
  return d.replace(/-?\d+(?:\.\d+)?/g, (m) => {
    i++;
    return String(f(parseFloat(m) + rand() * 0.34));
  });
}
const _cache = new Map();
function pathFor(name) {
  let d = _cache.get(name);
  if (d === undefined) {
    const make = DEFS[name] || DEFS.block;
    let seed = 7;
    for (let i = 0; i < name.length; i++) seed = (Math.imul(seed, 31) + name.charCodeAt(i)) | 0;
    const parts = make();
    d = (Array.isArray(parts) ? parts : [parts]).map((p, i) => `<path d="${wobble(p, seed + i * 977)}"/>`).join('');
    _cache.set(name, d);
  }
  return d;
}

/** → SVG markup string (currentColor). Unknown names fall back to the block icon. */
export function icon(name, size = 20) {
  const key = String(name || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  const s = Number.isFinite(+size) ? +size : 20;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="peg-icon" data-icon="${key}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" focusable="false">${pathFor(key)}</svg>`;
}
