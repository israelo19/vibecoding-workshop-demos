// Passed Down — country themes, set B.
// IT Italy · FR France · GR Greece · LB Lebanon · IN India · CN China · KR Korea · JP Japan · VN Vietnam · PH Philippines
//
// Each theme: a palette, a seamless tablecloth tile (classes p1/p2/p3 fills, pl stroke), a horizontally
// repeating trim (same classes — the app weaves it as a band of the cloth colour in the pattern inks),
// a 160×160 cover emblem and a 64×64 motif in the house ink + off-register colour style.
// Everything is drawn from each kitchen's textiles, tiles, ceramics and food — never flags or symbols.

// ---------------------------------------------------------------- tiny helpers for the geometric tiles
const n = (v) => String(Math.round(v * 100) / 100);
const rep = (count, f) => Array.from({ length: count }, (_, i) => f(i)).join('');
const at = (pts, f) => pts.map(([x, y]) => f(x, y)).join('');

// ---------------------------------------------------------------- IT · majolica tile
const IT_PATTERN = (() => {
  const corners = [[0, 0], [64, 0], [0, 64], [64, 64]];
  const star = (x, y) => `<path class="p2" d="M${x} ${y - 9.5}Q${x + 1.8} ${y - 1.8} ${x + 9.5} ${y}Q${x + 1.8} ${y + 1.8} ${x} ${y + 9.5}Q${x - 1.8} ${y + 1.8} ${x - 9.5} ${y}Q${x - 1.8} ${y - 1.8} ${x} ${y - 9.5}z"/><circle class="p1" cx="${x}" cy="${y}" r="2"/>`;
  const lobes = `<path class="p1" d="M32 14.5a9 9 0 0 1 8.5 9a9 9 0 0 1 9 8.5a9 9 0 0 1-9 8.5a9 9 0 0 1-8.5 9a9 9 0 0 1-8.5-9a9 9 0 0 1-9-8.5a9 9 0 0 1 9-8.5a9 9 0 0 1 8.5-9z"/>`;
  const leaves = rep(4, (i) => `<path class="p3" transform="rotate(${i * 90} 32 32)" d="M34.5 34.5Q43 35.5 47 47Q35.5 43 34.5 34.5z"/>`);
  const mids = at([[32, 0], [32, 64], [0, 32], [64, 32]], (x, y) => `<circle class="p1" cx="${x}" cy="${y}" r="2.2"/>`);
  return { w: 64, h: 64, art: `${at(corners, star)}${leaves}${lobes}<circle class="p2" cx="32" cy="32" r="4.6"/><circle class="p1" cx="32" cy="32" r="1.7"/>${mids}` };
})();
const IT_BORDER = { w: 32, h: 16, art: `<rect class="p1" x="0" y="1" width="32" height="1.5"/><rect class="p1" x="0" y="13.5" width="32" height="1.5"/><path class="p2" d="M8 3.5L12.5 8L8 12.5L3.5 8z"/><circle class="p3" cx="24" cy="8" r="2.9"/><circle class="p1" cx="16" cy="8" r="1.3"/><circle class="p1" cx="0" cy="8" r="1.3"/><circle class="p1" cx="32" cy="8" r="1.3"/>` };
const IT_MOTIF = `<g class="spot3" transform="translate(2.5 2.5)"><path d="M32 11c6 6 7 14 0 21-7-7-6-15 0-21zM53 32c-6 6-14 7-21 0 7-7 15-6 21 0zM32 53c-6-6-7-14 0-21 7 7 6 15 0 21zM11 32c6-6 14-7 21 0-7 7-15 6-21 0z"/></g>
<g class="spot2" transform="translate(2 2.5)"><path d="M17 17c7 0 11 3 12 10-7 0-11-3-12-10zM47 17c0 7-3 11-10 12 0-7 3-11 10-12zM47 47c-7 0-11-3-12-10 7 0 11 3 12 10zM17 47c0-7 3-11 10-12 0 7-3 11-10 12z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M32 27c3 0 5 2 5 5s-2 5-5 5-5-2-5-5 2-5 5-5z"/></g>
<g class="ink"><path d="M8 9c16-2 32-2 48-1 2 16 2 32 0 48-16 2-32 2-48 0-1-16-2-31 0-47z"/><path d="M32 11c6 6 7 14 0 21-7-7-6-15 0-21zM53 32c-6 6-14 7-21 0 7-7 15-6 21 0zM32 53c-6-6-7-14 0-21 7 7 6 15 0 21zM11 32c6-6 14-7 21 0-7 7-15 6-21 0z"/><path class="solid" d="M32 29.5c1.5 0 2.5 1 2.5 2.5s-1 2.5-2.5 2.5-2.5-1-2.5-2.5 1-2.5 2.5-2.5z"/></g>`;

// ---------------------------------------------------------------- FR · vichy check with a little sprig
const FR_PATTERN = (() => {
  const dark = at([[0, 0], [48, 0], [0, 48], [48, 48]], (x, y) => `<rect class="p2" x="${x}" y="${y}" width="24" height="24"/>`);
  const light = at([[24, 24], [72, 24], [24, 72], [72, 72]], (x, y) => `<rect class="p1" x="${x}" y="${y}" width="24" height="24"/>`);
  const sprig = (x, y) => `<g transform="translate(${x} ${y})"><path class="p2" d="M-1.2 9c-.6-5-.2-9 1.6-13l1.5.7c-1.6 3.6-2 7.3-1.4 12.1zM-.5 4c-4 .5-6.5-1-7.5-4.2 3.6-.5 6.1.9 7.5 4.2zM.8.5c3.5 0 5.8-1.8 6.4-5-3.4 0-5.7 1.6-6.4 5z"/><circle class="p3" cx="2.2" cy="-6.5" r="2.7"/><circle class="p3" cx="-3.6" cy="-5.8" r="2"/><circle class="p3" cx="6.8" cy="-2.2" r="1.7"/></g>`;
  return { w: 96, h: 96, art: `${dark}${light}${sprig(36, 37)}${sprig(84, 85)}` };
})();
const FR_BORDER = { w: 16, h: 16, art: `<rect class="p3" x="0" y="1" width="16" height="1.6"/><rect class="p3" x="0" y="13.4" width="16" height="1.6"/><rect class="p1" x="0" y="4" width="4" height="4"/><rect class="p1" x="8" y="4" width="4" height="4"/><rect class="p1" x="4" y="8" width="4" height="4"/><rect class="p1" x="12" y="8" width="4" height="4"/>` };
const FR_MOTIF = `<g class="spot2" transform="translate(2.5 2.5)"><path d="M30 38c-8 1-13-2-15-9 8-1 13 2 15 9zM33 30c-1-8 2-13 9-15 1 8-2 13-9 15zM27 46c-6 4-12 3-16-2 6-4 12-3 16 2z"/></g>
<g class="spot" transform="translate(2.5 2)"><path d="M43 30c4 0 7 3 7 7s-3 7-7 7-7-3-7-7 3-7 7-7zM30 9c3 0 6 3 6 6s-3 6-6 6-6-3-6-6 3-6 6-6z"/></g>
<g class="spot3" transform="translate(2 2.5)"><path d="M17 12c3 0 5 2 5 5s-2 5-5 5-5-2-5-5 2-5 5-5z"/></g>
<g class="ink"><path d="M24 57c2-12 6-22 13-31"/><path d="M30 38c-8 1-13-2-15-9 8-1 13 2 15 9zM33 30c-1-8 2-13 9-15 1 8-2 13-9 15zM27 46c-6 4-12 3-16-2 6-4 12-3 16 2z"/><path d="M43 30c4 0 7 3 7 7s-3 7-7 7-7-3-7-7 3-7 7-7zM30 9c3 0 6 3 6 6s-3 6-6 6-6-3-6-6 3-6 6-6z"/><path class="thin" d="M17 12c3 0 5 2 5 5s-2 5-5 5-5-2-5-5 2-5 5-5zM36 39c2-3 4-5 7-6M28 21c1 3 3 5 6 6"/></g>`;

// ---------------------------------------------------------------- GR · meander bands
const GR_PATTERN = { w: 48, h: 72, art: `<rect class="p2" x="0" y="0" width="48" height="36"/><rect class="p1" x="0" y="1" width="48" height="1.8"/><rect class="p1" x="0" y="33.2" width="48" height="1.8"/><path class="pl" d="M0 26V10H16V18H8V26H24V10H40V18H32V26H48M48 26V10"/><path class="p3" d="M12 50L15.5 54L12 58L8.5 54z"/><path class="p3" d="M36 50L39.5 54L36 58L32.5 54z"/><circle class="p1" cx="24" cy="54" r="1.6"/><circle class="p1" cx="0" cy="54" r="1.6"/><circle class="p1" cx="48" cy="54" r="1.6"/>` };
const GR_BORDER = { w: 18, h: 16, art: `<path class="pl" d="M0 13.5V2.5H12V8H6V13.5H18M18 13.5V2.5"/>` };
const GR_MOTIF = `<g class="spot" transform="translate(2.5 2.5)"><path d="M9 9h46v46H9z"/></g>
<g class="paper"><path d="M20 20h24v24H20z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M27 27h10v10H27z"/></g>
<g class="ink"><path d="M9 56V9h46v46H20V20h24v24H31V31"/></g>`;

// ---------------------------------------------------------------- LB · eight-point star tilework
const LB_STAR = 'M64 32L54.63 41.37V54.63H41.37L32 64L22.63 54.63H9.37V41.37L0 32L9.37 22.63V9.37H22.63L32 0L41.37 9.37H54.63V22.63z';
const LB_PATTERN = { w: 64, h: 64, art: `<path class="p2" d="${LB_STAR}"/><path class="pl" d="${LB_STAR}"/><path class="p1" d="M27 27h10v10H27zM32 24.9L39.1 32L32 39.1L24.9 32z"/><circle class="p2" cx="32" cy="32" r="2.2"/>${at([[0, 0], [64, 0], [0, 64], [64, 64]], (x, y) => `<path class="p3" d="M${x} ${y - 5}L${x + 5} ${y}L${x} ${y + 5}L${x - 5} ${y}z"/>`)}` };
const LB_BORDER = { w: 24, h: 16, art: `<rect class="p1" x="0" y="1" width="24" height="1.4"/><rect class="p1" x="0" y="13.6" width="24" height="1.4"/><path class="p1" d="M16.8 8L15.4 9.4V11.4H13.4L12 12.8L10.6 11.4H8.6V9.4L7.2 8L8.6 6.6V4.6H10.6L12 3.2L13.4 4.6H15.4V6.6z"/><circle class="p2" cx="12" cy="8" r="1.5"/><path class="p3" d="M0 5.5L2.5 8L0 10.5L-2.5 8zM24 5.5L26.5 8L24 10.5L21.5 8z"/>` };
const LB_MOTIF = `<g class="spot" transform="translate(2.5 2.5)"><path d="M32 8l7 7h10v10l7 7-7 7v10H39l-7 7-7-7H15V39l-7-7 7-7V15h10z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M32 22l7 3 3 7-3 7-7 3-7-3-3-7 3-7z"/></g>
<g class="ink"><path d="M32 8l7 7h10v10l7 7-7 7v10H39l-7 7-7-7H15V39l-7-7 7-7V15h10z"/><path class="thin" d="M32 22l7 3 3 7-3 7-7 3-7-3-3-7 3-7z"/><path class="solid" d="M32 29c2 0 3 1 3 3s-1 3-3 3-3-1-3-3 1-3 3-3z"/></g>`;

// ---------------------------------------------------------------- IN · block-print buti
const IN_PATTERN = (() => {
  const buti = (x, y) => `<g transform="translate(${x} ${y})"><path class="p3" d="M-1.1 13Q-1.8 6-.9 0H.9Q1.8 6 1.1 13zM0 9Q-8.5 8-10.5 0Q-3 .5 0 9zM0 9Q8.5 8 10.5 0Q3 .5 0 9z"/><path class="p2" d="M0-13.5Q-4.5-7 0-.5Q4.5-7 0-13.5zM-1-1Q-8.5-2.5-10-10Q-3.5-8.5-1-1zM1-1Q8.5-2.5 10-10Q3.5-8.5 1-1z"/><circle class="p1" cx="0" cy="0" r="2"/></g>`;
  const dot = (x, y) => `<circle class="p1" cx="${x}" cy="${y}" r="2.2"/><circle class="p2" cx="${x}" cy="${y}" r=".9"/>`;
  return { w: 64, h: 64, art: `${buti(16, 17)}${buti(48, 49)}${dot(48, 16)}${dot(16, 48)}` };
})();
const IN_BORDER = { w: 16, h: 16, art: `<rect class="p1" x="0" y="13.4" width="16" height="1.6"/><rect class="p1" x="0" y="1" width="16" height="1.6"/><path class="p2" d="M4 4.2Q.6 8.5 4 12.2Q7.4 8.5 4 4.2z"/><circle class="p3" cx="12" cy="8.5" r="2.3"/>` };
const IN_MOTIF = `<g class="spot" transform="translate(2.5 2.5)"><path d="M45 9C30 7 12 21 12 40c0 11 9 18 20 18s20-8 20-18c0-10-8-14-12-20-2-4 1-9 5-11z"/></g>
<g class="spot3" transform="translate(2 2.5)"><path d="M33 27c-6 2-10 7-10 13 0 5 4 9 9 9s10-4 10-10c0-5-4-9-9-12z"/></g>
<g class="ink"><path d="M45 9C30 7 12 21 12 40c0 11 9 18 20 18s20-8 20-18c0-10-8-14-12-20-2-4 1-9 5-11z"/><path class="thin" d="M33 27c-6 2-10 7-10 13 0 5 4 9 9 9s10-4 10-10c0-5-4-9-9-12z"/><path class="solid" d="M32 36c2 0 3.5 1.5 3.5 3.5S34 43 32 43s-3.5-1.5-3.5-3.5S30 36 32 36z"/><path class="thin" d="M18 26l-4-3M14 36l-5-1M27 16l-2-4"/></g>`;

// ---------------------------------------------------------------- CN · red lattice window with porcelain beads
const CN_PATTERN = (() => {
  const b = 3.2; // bar width
  const frame = `<rect class="p2" x="${-b / 2}" y="0" width="${b}" height="64"/><rect class="p2" x="${64 - b / 2}" y="0" width="${b}" height="64"/><rect class="p2" x="0" y="${-b / 2}" width="64" height="${b}"/><rect class="p2" x="0" y="${64 - b / 2}" width="64" height="${b}"/>`;
  const inner = `<path class="p2" fill-rule="evenodd" d="M17 17h30v30H17zM20.2 20.2v23.6h23.6V20.2z"/>`;
  const ties = `<rect class="p2" x="30.4" y="0" width="${b}" height="17"/><rect class="p2" x="30.4" y="47" width="${b}" height="17"/><rect class="p2" x="0" y="30.4" width="17" height="${b}"/><rect class="p2" x="47" y="30.4" width="17" height="${b}"/>`;
  const floret = at([[27.4, 32], [36.6, 32], [32, 27.4], [32, 36.6]], (x, y) => `<circle class="p1" cx="${x}" cy="${y}" r="2"/>`) + `<circle class="p3" cx="32" cy="32" r="1.8"/>`;
  const bead = (x, y) => `<circle class="p1" cx="${x}" cy="${y}" r="4.3"/><circle class="p3" cx="${x}" cy="${y}" r="2.4"/>`;
  return { w: 64, h: 64, art: `${frame}${inner}${ties}${floret}${at([[0, 0], [64, 0], [0, 64], [64, 64]], bead)}` };
})();
const CN_BORDER = { w: 16, h: 16, art: `<rect class="p1" x="0" y="1" width="16" height="1.5"/><path class="pl" d="M0 14.5Q0 6 8 6Q16 6 16 14.5"/><circle class="p3" cx="8" cy="11.2" r="2.3"/>` };
const CN_MOTIF = `<g class="spot2" transform="translate(2.5 2.5)"><path fill-rule="evenodd" d="M32 6c15 0 26 11 26 26S47 58 32 58 6 47 6 32 17 6 32 6zm0 7c-11 0-19 8-19 19s8 19 19 19 19-8 19-19-8-19-19-19z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M32 16c3 3 3 8 0 12-3-4-3-9 0-12zM48 32c-3 3-8 3-12 0 4-3 9-3 12 0zM32 48c-3-3-3-8 0-12 3 4 3 9 0 12zM16 32c3-3 8-3 12 0-4 3-9 3-12 0z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M32 28c2 0 4 2 4 4s-2 4-4 4-4-2-4-4 2-4 4-4z"/></g>
<g class="ink"><path d="M32 6c15 0 26 11 26 26S47 58 32 58 6 47 6 32 17 6 32 6z"/><path class="thin" d="M32 13c-11 0-19 8-19 19s8 19 19 19 19-8 19-19-8-19-19-19z"/><path class="thin" d="M32 16c3 3 3 8 0 12-3-4-3-9 0-12zM48 32c-3 3-8 3-12 0 4-3 9-3 12 0zM32 48c-3-3-3-8 0-12 3 4 3 9 0 12zM16 32c3-3 8-3 12 0-4 3-9 3-12 0z"/></g>`;

// ---------------------------------------------------------------- KR · jogakbo patchwork
const KR_PATTERN = (() => {
  const u = 8; // 12 × 12 units; columns are sewn strips, each cut into uneven pieces. c: 0 cloth, 1–3 inks
  const patches = [
    [0, 0, 3, 2, 1], [0, 2, 3, 5, 0], [0, 7, 3, 1, 2], [0, 8, 3, 2, 3], [0, 10, 3, 2, 0],
    [3, 0, 2, 4, 0], [3, 4, 2, 2, 2], [3, 6, 2, 5, 1], [3, 11, 2, 1, 0],
    [5, 0, 4, 1, 3], [5, 1, 4, 4, 0], [5, 5, 4, 3, 0], [5, 8, 4, 1, 2], [5, 9, 4, 3, 0],
    [9, 0, 3, 3, 0], [9, 3, 3, 2, 1], [9, 5, 3, 1, 3], [9, 6, 3, 4, 0], [9, 10, 3, 2, 2],
  ];
  // ramie pieces sit 2.4 inside their seams so a hair of jade shows round them, like a flat-felled seam held to the light
  const fills = patches.filter((p) => p[4]).map(([x, y, w, h, c]) => {
    const d = c === 1 ? 2.4 : 0;
    return `<rect class="p${c}" x="${x * u + d}" y="${y * u + d}" width="${w * u - 2 * d}" height="${h * u - 2 * d}"/>`;
  }).join('');
  // two pieces cut on the bias, as jogakbo makers do with the last scraps
  const bias = `<path class="p1" d="M42.4 44.8V61.6H64.8z"/><path class="p3" d="M0 96V80H24z"/>`;
  const t = 0.8;
  const seamV = [0, 24, 40, 72, 96].map((x) => `<rect class="p1" x="${x - t}" y="0" width="${2 * t}" height="96"/>`).join('');
  const seamH = patches.map(([x, y, w]) => `<rect class="p1" x="${x * u}" y="${y * u - t}" width="${w * u}" height="${2 * t}"/>`).join('') + `<rect class="p1" x="0" y="${96 - t}" width="96" height="${2 * t}"/>`;
  const seamD = `<path class="p1" d="M-.44 95.33L.44 96.67L24.44 80.67L23.56 79.33zM39.52 40.64L40.48 39.36L72.48 63.36L71.52 64.64z"/>`;
  return { w: 96, h: 96, art: `${fills}${bias}${seamV}${seamH}${seamD}` };
})();
const KR_BORDER = { w: 48, h: 16, art: `<rect class="p2" x="0" y="2" width="4" height="12"/><rect class="p1" x="6" y="2" width="1.6" height="12"/><rect class="p3" x="9.5" y="2" width="5" height="12"/><rect class="p1" x="16.5" y="2" width="1.6" height="12"/><rect class="p2" x="20" y="2" width="6.5" height="12"/><rect class="p3" x="28.5" y="2" width="2.5" height="12"/><rect class="p1" x="33" y="2" width="1.6" height="12"/><rect class="p2" x="36.5" y="2" width="3" height="12"/><rect class="p3" x="41.5" y="2" width="4.5" height="12"/>` };
const KR_MOTIF = `<g class="spot" transform="translate(2.5 2.5)"><path d="M12 26c12-4 28-4 40 0 3 10 3 20 0 30-12 3-28 3-40 0-3-10-3-20 0-30z"/><path d="M32 24c-8-2-14-6-17-13 8-2 14 2 17 9 3-7 9-11 17-9-3 7-9 11-17 13z"/></g>
<g class="paper"><path d="M13 56c0-8 3-14 8-18l11 19zM52 27l-20 16V25z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M52 27l-20 16V25z"/></g>
<g class="spot3" transform="translate(2 2.5)"><path d="M13 56c0-8 3-14 8-18l11 19z"/></g>
<g class="ink"><path d="M12 26c12-4 28-4 40 0 3 10 3 20 0 30-12 3-28 3-40 0-3-10-3-20 0-30z"/><path d="M32 24c-8-2-14-6-17-13 8-2 14 2 17 9 3-7 9-11 17-9-3 7-9 11-17 13z"/><path d="M29 24c0 3 6 3 6 0"/><path class="thin" d="M12 27l20 16 20-16M32 43v14M21 38l-9 18"/></g>`;

// ---------------------------------------------------------------- JP · seigaiha waves
const JP_PATTERN = (() => {
  const R = 32;
  const arc = (cx, cy, r, ex, ey) => `M${n(cx - ex * R)} ${n(cy - ey * R)}A${n(r)} ${n(r)} 0 0 1 ${n(cx + ex * R)} ${n(cy - ey * R)}`;
  const scale = (cx, cy) => arc(cx, cy, R, 0.871, 0.491) + arc(cx, cy, (2 * R) / 3, 0.5415, 0.389) + arc(cx, cy, R / 3, 0.2748, 0.1886);
  return { w: 64, h: 32, art: `<path class="pl" d="${at([[32, 32], [32, 64], [0, 16], [64, 16], [0, 48], [64, 48]], scale)}"/>` };
})();
const JP_BORDER = { w: 16, h: 16, art: `<path class="pl" d="M0 13.5a8 8 0 0 1 16 0M4.5 13.5a3.5 3.5 0 0 1 7 0"/><circle class="p2" cx="0" cy="4.5" r="1.7"/><circle class="p2" cx="16" cy="4.5" r="1.7"/>` };
const JP_MOTIF = `<g class="spot2" transform="translate(2.5 2.5)"><path d="M7 38c2-9 8-14 16-14 4 0 7 1 10 4 2-3 6-4 9-4 8 0 13 5 15 14-3 11-13 19-25 19S10 49 7 38z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M18 56c1-7 7-12 14-12s13 5 14 12c-4 2-9 3-14 3s-10-1-14-3z"/></g>
<g class="ink"><path d="M32 6c15 0 26 11 26 26S47 58 32 58 6 47 6 32 17 6 32 6z"/><path d="M7 38c2-9 8-14 16-14s14 5 16 14M33 28c2-3 5-4 9-4 8 0 13 5 15 14"/><path d="M18 56c1-7 7-12 14-12s13 5 14 12"/><path class="thin" d="M13 40c1-6 5-10 10-10s9 4 10 10M38 32c1-1 3-2 5-2 5 0 8 4 9 10M24 56c1-4 4-6 8-6s7 2 8 6M21 21c2-5 6-8 11-8s9 3 11 8M26 22c1-3 3-4 6-4s5 1 6 4"/></g>`;

// ---------------------------------------------------------------- VN · lotus-petal cement tile
const VN_PATTERN = (() => {
  const long = rep(4, (i) => `<path class="p1" transform="rotate(${i * 90} 36 36)" d="M36 33Q28.5 22 36 9.5Q43.5 22 36 33z"/>`);
  const short = rep(4, (i) => `<path class="p3" transform="rotate(${45 + i * 90} 36 36)" d="M36 33.5Q31 26 36 17.5Q41 26 36 33.5z"/>`);
  const pad = (x, y) => `${rep(4, (i) => `<path class="p2" transform="translate(${x} ${y}) rotate(${45 + i * 90})" d="M0-3Q-5.5-9.5 0-18Q5.5-9.5 0-3z"/>`)}<circle class="p1" cx="${x}" cy="${y}" r="2.6"/>`;
  const mids = at([[36, 0], [36, 72], [0, 36], [72, 36]], (x, y) => `<circle class="p1" cx="${x}" cy="${y}" r="2.3"/>`);
  return { w: 72, h: 72, art: `${short}${long}<circle class="p2" cx="36" cy="36" r="4.2"/><circle class="p1" cx="36" cy="36" r="1.6"/>${at([[0, 0], [72, 0], [0, 72], [72, 72]], pad)}${mids}` };
})();
const VN_BORDER = { w: 16, h: 16, art: `<path class="p3" d="M-3.5 14Q-4 9 0 4.5Q4 9 3.5 14zM12.5 14Q12 9 16 4.5Q20 9 19.5 14z"/><path class="p1" d="M3.5 14Q3 7 8 1.5Q13 7 12.5 14z"/><rect class="p2" x="0" y="13.2" width="16" height="2.2"/>` };
const VN_MOTIF = `<g class="spot" transform="translate(2.5 2.5)"><path d="M32 8c7 8 9 20 5 34H27c-4-14-2-26 5-34zM13 20c9 3 15 11 16 23l-8 3C13 40 10 31 13 20zM51 20c-9 3-15 11-16 23l8 3c8-6 11-15 8-26z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M6 44c8-3 17-4 26-4s18 1 26 4c-4 8-14 13-26 13S10 52 6 44z"/></g>
<g class="ink"><path d="M32 8c7 8 9 20 5 33M32 8c-7 8-9 20-5 33"/><path d="M13 20c8 3 13 10 15 20M13 20c-3 9-1 17 4 23M51 20c-8 3-13 10-15 20M51 20c3 9 1 17-4 23"/><path d="M6 44c8-3 17-4 26-4s18 1 26 4c-4 8-14 13-26 13S10 52 6 44z"/><path class="thin" d="M21 49c7 2 15 2 22 0"/></g>`;

// ---------------------------------------------------------------- PH · banig weave
const PH_PATTERN = (() => {
  const c = 12; // 8 × 8 plaited cells; a dyed diamond is woven into each repeat
  let art = '';
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const d = Math.abs(i - 4) + Math.abs(j - 4);
    const k = d === 3 ? 2 : d <= 1 ? 3 : 1;
    art += (i + j) % 2 === 0
      ? `<rect class="p${k}" x="${i * c - 0.5}" y="${j * c + 1.5}" width="${c + 1}" height="9" rx="1"/>`
      : `<rect class="p${k}" x="${i * c + 1.5}" y="${j * c - 0.5}" width="9" height="${c + 1}" rx="1"/>`;
  }
  return { w: 96, h: 96, art };
})();
const PH_BORDER = { w: 16, h: 16, art: `<rect class="p1" x="0" y="1" width="16" height="1.4"/><rect class="p1" x="0" y="13.6" width="16" height="1.4"/><path class="p2" d="M0 4L4 8.5L8 4L12 8.5L16 4V7.5L12 12L8 7.5L4 12L0 7.5z"/><path class="p3" d="M4 3.5L5.8 5.5L4 7.5L2.2 5.5zM12 3.5L13.8 5.5L12 7.5L10.2 5.5z"/>` };
const PH_MOTIF = `<g class="spot" transform="translate(2.5 2.5)"><path fill-rule="evenodd" d="M32 6l26 26-26 26L6 32zm0 13L19 32l13 13 13-13z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M32 24l8 8-8 8-8-8z"/></g>
<g class="ink"><path d="M32 6l26 26-26 26L6 32z"/><path d="M32 19l13 13-13 13-13-13z"/><path class="thin" d="M19 19l6.5 6.5M45 19l-6.5 6.5M45 45l-6.5-6.5M19 45l6.5-6.5"/><path class="solid" d="M32 29.5l2.5 2.5-2.5 2.5-2.5-2.5z"/></g>`;

// ---------------------------------------------------------------- cover emblems (160 × 160 still lifes)
const IT_EMBLEM = `<g class="spot" transform="translate(3 3)"><path d="M32 66c0 15 2 27 5 37 2 8 7 11 15 11h52c8 0 13-3 15-11 3-10 5-22 5-37-9 13-83 13-92 0z"/><path d="M40 64c0-4 17-8 38-8s38 4 38 8-17 8-38 8-38-4-38-8z"/></g>
<g class="spot3" transform="translate(2.5 2.5)"><path d="M98 62L133 20c3-3 7-4 10-1s2 7-1 10L108 66z"/><path d="M104 136l36-13 10 13v13l-46-2z"/></g>
<g class="spot2" transform="translate(2.5 2)"><path d="M36 146c-13-1-21-10-22-23 12 1 21 10 22 23zM38 144c-7-10-6-21 1-30 7 9 7 20-1 30zM40 146c3-11 11-18 22-19-1 11-9 19-22 19z"/></g>
<g class="ink"><path d="M32 64c0-7 20-12 46-12s46 5 46 12-20 12-46 12-46-5-46-12z"/><path d="M32 65c0 16 2 28 5 38 2 8 7 11 15 11h52c8 0 13-3 15-11 3-10 5-22 5-38"/><path d="M33 78c-10-2-16 1-16 7s6 9 17 7M123 78c10-2 16 1 16 7s-6 9-17 7"/><path d="M98 62L133 20c3-3 7-4 10-1s2 7-1 10L108 66"/><path class="thin" d="M41 66c5 4 18 6 37 6s32-2 37-6M58 62c2-2 5-2 7 0M80 66c2-2 5-2 7 0"/><path class="thin" d="M52 40c-5-6 5-10 0-16M70 36c-5-6 5-10 0-16M88 40c-5-6 5-10 0-16"/><path d="M36 146c-13-1-21-10-22-23 12 1 21 10 22 23zM38 144c-7-10-6-21 1-30 7 9 7 20-1 30zM40 146c3-11 11-18 22-19-1 11-9 19-22 19z"/><path class="thin" d="M34 144L21 130M38 141l1-19M42 145l14-13"/><path d="M81 124c-3 6-12 9-12 17 0 6 5 9 12 9s12-3 12-9c0-8-9-11-12-17zM81 124c0-3 1-5 3-7"/><path class="thin" d="M77 133c-2 5-2 10 0 15M85 133c2 5 2 10 0 15"/><path d="M104 136l36-13 10 13zM104 136v11l46 2v-13"/><path class="thin" d="M117 140c2 0 3 1 3 3s-1 3-3 3-3-1-3-3 1-3 3-3zM135 141c1.5 0 2.5 1 2.5 2.5s-1 2.5-2.5 2.5-2.5-1-2.5-2.5 1-2.5 2.5-2.5z"/></g>`;
const FR_EMBLEM = `<g class="spot2" transform="translate(3 3)"><path d="M25 70c2-15 18-24 38-24s36 9 38 24z"/><path d="M24 73h78c0 16-1 25-4 32-2 6-7 9-14 9H42c-7 0-12-3-14-9-3-7-4-16-4-32z"/></g>
<g class="spot" transform="translate(3 2.5)"><path d="M107 142C113 104 123 60 137 24c2-6 10-6 13 0C140 62 131 106 123 146c-2 6-13 5-16-4z"/></g>
<g class="spot3" transform="translate(2.5 2.5)"><path d="M24 128l6-6h24v11l-6 6H24z"/><path d="M56 46c-1-5 1-9 7-9s8 4 7 9z"/></g>
<g class="ink"><path d="M24 72c0 16 1 26 4 33 2 6 7 9 14 9h42c7 0 12-3 14-9 3-7 4-17 4-33"/><path d="M20 71c28-2 58-2 86 0"/><path d="M25 70c2-15 18-24 38-24s36 9 38 24"/><path d="M56 46c-1-5 1-9 7-9s8 4 7 9"/><path d="M24 78c-8-1-13 1-13 5s5 6 13 5M102 78c8-1 13 1 13 5s-5 6-13 5"/><path class="thin" d="M38 61c5-5 12-8 20-8M35 84v14M35 103v1"/><path class="thin" d="M50 28c-4-5 4-8 0-13M63 24c-4-5 4-8 0-13M76 28c-4-5 4-8 0-13"/><path d="M107 142C113 104 123 60 137 24c2-6 10-6 13 0C140 62 131 106 123 146c-2 6-13 5-16-4z"/><path class="thin" d="M111 128c5-2 10-6 14-12M116 104c5-2 10-6 14-12M121.5 80c5-2 10-6 14-12M128.5 56c5-2 10-6 13-12"/><path d="M24 128h24v11H24zM24 128l6-6h24l-6 6M54 122v11l-6 6"/><path d="M13 141c0 4 11 7 25 7s25-3 25-7M13 141c1-2 4-4 9-5M63 141c-1-2-3-3-7-4"/><path d="M77 127c5 0 9 6 9 12s-4 10-9 10-9-4-9-10 4-12 9-12zM88 133c2-3 4-4 6-4 4 0 7 5 7 10s-3 9-7 9c-3 0-5-1-6-3"/><path class="thin" d="M73 134c1-2 2-3 4-4"/></g>`;
const GR_EMBLEM = `<g class="spot" transform="translate(3 3)"><path fill-rule="evenodd" d="M12 112c0-15 30-27 68-27s68 12 68 27-30 27-68 27-68-12-68-27zm13-2c0 10 25 19 55 19s55-9 55-19-25-19-55-19-55 9-55 19z"/></g>
<g class="spot2" transform="translate(2.5 2.5)"><path d="M42 103c0-4 3-6 7-5.5h10c4-.5 7 1.5 7 5.5s-3 6-7 5.5H49c-4 .5-7-1.5-7-5.5zM68 100c0-4 3-6 7-5.5h10c4-.5 7 1.5 7 5.5s-3 6-7 5.5H75c-4 .5-7-1.5-7-5.5zM94 103c0-4 3-6 7-5.5h10c4-.5 7 1.5 7 5.5s-3 6-7 5.5h-10c-4 .5-7-1.5-7-5.5zM54 116c0-4 3-6 7-5.5h10c4-.5 7 1.5 7 5.5s-3 6-7 5.5H61c-4 .5-7-1.5-7-5.5zM81 116c0-4 3-6 7-5.5h10c4-.5 7 1.5 7 5.5s-3 6-7 5.5H88c-4 .5-7-1.5-7-5.5z"/><path d="M112 43Q106 32.5 94 30Q100 40.5 112 43zM124 52Q131 43 128 32Q121 41 124 52zM138 66Q149 61.5 152 50Q141 54.5 138 66zM116 45Q108 52.5 98 50Q105.5 42.5 116 45z"/></g>
<g class="spot3" transform="translate(2.5 2)"><path d="M24 52c0-4 3-6 6-6h12c3 0 6 2 6 6v30c0 2-2 4-4 4H28c-2 0-4-2-4-4z"/><path d="M61 68c0-9 7-15 15-15s15 6 15 15-7 15-15 15-15-6-15-15z"/><path d="M113 122c2-8 9-12 17-11-1 8-8 13-17 11zM30 120c-2-7 2-13 9-15 3 7-1 14-9 15z"/></g>
<g class="ink"><path d="M12 112c0-15 30-27 68-27s68 12 68 27-30 27-68 27-68-12-68-27z"/><path class="thin" d="M25 110c0-10 25-19 55-19s55 9 55 19-25 19-55 19-55-9-55-19z"/><path d="M42 103c0-4 3-6 7-5.5h10c4-.5 7 1.5 7 5.5s-3 6-7 5.5H49c-4 .5-7-1.5-7-5.5zM68 100c0-4 3-6 7-5.5h10c4-.5 7 1.5 7 5.5s-3 6-7 5.5H75c-4 .5-7-1.5-7-5.5zM94 103c0-4 3-6 7-5.5h10c4-.5 7 1.5 7 5.5s-3 6-7 5.5h-10c-4 .5-7-1.5-7-5.5zM54 116c0-4 3-6 7-5.5h10c4-.5 7 1.5 7 5.5s-3 6-7 5.5H61c-4 .5-7-1.5-7-5.5zM81 116c0-4 3-6 7-5.5h10c4-.5 7 1.5 7 5.5s-3 6-7 5.5H88c-4 .5-7-1.5-7-5.5z"/><path class="thin" d="M49 98.5c2 4 6 7 11 8M75 95.5c2 4 6 7 11 8M101 98.5c2 4 6 7 11 8M61 111.5c2 4 6 7 11 8M88 111.5c2 4 6 7 11 8"/><path class="thin" d="M117 119c3-3 6-5 10-5M33 116c0-4 2-6 5-8"/><path d="M113 122c2-8 9-12 17-11-1 8-8 13-17 11zM30 120c-2-7 2-13 9-15 3 7-1 14-9 15z"/><path d="M24 52c0-4 3-6 6-6h12c3 0 6 2 6 6v30c0 2-2 4-4 4H28c-2 0-4-2-4-4zM32 46V34h8v12M30 34h12M34 34c0-4 4-4 4 0"/><path class="thin" d="M29 60h14v13H29z"/><path d="M61 68c0-9 7-15 15-15s15 6 15 15-7 15-15 15-15-6-15-15z"/><path class="thin" d="M66 68c0-6 4-10 10-10s10 4 10 10-4 10-10 10-10-4-10-10zM76 58v20M67.5 63l17 10M84.5 63l-17 10"/><path d="M148 80c-8-18-24-34-50-44"/><path d="M112 43Q106 32.5 94 30Q100 40.5 112 43zM124 52Q131 43 128 32Q121 41 124 52zM138 66Q149 61.5 152 50Q141 54.5 138 66zM116 45Q108 52.5 98 50Q105.5 42.5 116 45z"/><path class="thin" d="M124 51l-3 5M140 68l-3 5"/><path class="solid" d="M119 55c3 0 5 3 5 6.5s-2 6.5-5 6.5-5-3-5-6.5 2-6.5 5-6.5zM135 72c3 0 5 3 5 6.5s-2 6.5-5 6.5-5-3-5-6.5 2-6.5 5-6.5z"/></g>`;
const LB_EMBLEM = `<g class="spot" transform="translate(3 3)"><path d="M16 110c1 14 14 31 56 31s55-17 56-31c-10 15-102 15-112 0z"/><path d="M54 141v5h36v-5z"/><path d="M36 34c-14-2-25 8-25 22s10 25 25 25 25-11 25-25-11-24-25-22zM30 34l-3-10 6 4 3-7 3 7 6-4-3 10z"/><path d="M96 100c2 0 3 1 3 3s-1 3-3 3-3-1-3-3 1-3 3-3zM104 108c2 0 3 1 3 3s-1 3-3 3-3-1-3-3 1-3 3-3zM90 110c1.5 0 2.5 1 2.5 2.5s-1 2.5-2.5 2.5-2.5-1-2.5-2.5 1-2.5 2.5-2.5z"/></g>
<g class="spot3" transform="translate(2.5 2.5)"><path d="M97 44c1 4 3 7 7 10-6 9-9 20-9 32h38c0-12-3-23-9-32 3-3 5-6 5-10z"/><path d="M50 108c5-4 20-5 28-1-5 5-21 5-28 1z"/></g>
<g class="spot2" transform="translate(2.5 2)"><path d="M80 46c-5-3-6-9-2-14 5 3 6 9 2 14zM79 60c-7 1-12-3-13-9 7-1 12 3 13 9zM80 58c2-7 8-10 14-8-2 7-8 10-14 8zM78 76c-7 2-13-2-14-8 7-2 12 2 14 8zM79 74c3-6 9-9 15-6-3 6-9 9-15 6z"/></g>
<g class="ink"><path d="M16 108c0-9 25-17 56-17s56 8 56 17-25 17-56 17-56-8-56-17z"/><path d="M16 109c1 14 14 32 56 32s55-18 56-32M54 141v5h36v-5"/><path class="thin" d="M32 106c8-7 32-10 50-6 14 3 13 10-2 12-15 2-30-1-30-5 0-3 8-4 17-3"/><path class="thin" d="M40 114c2 0 3 1 3 2.5s-1 2.5-3 2.5-3-1-3-2.5 1-2.5 3-2.5zM110 104c2 0 3 1 3 2.5s-1 2.5-3 2.5-3-1-3-2.5 1-2.5 3-2.5zM58 117c2 0 3 1 3 2.5s-1 2.5-3 2.5-3-1-3-2.5 1-2.5 3-2.5z"/><path d="M36 34c-14-2-25 8-25 22s10 25 25 25 25-11 25-25-11-24-25-22zM30 34l-3-10 6 4 3-7 3 7 6-4-3 10"/><path class="thin" d="M19 53c2-6 6-10 11-12"/><path d="M97 44c1 4 3 7 7 10-6 9-9 20-9 32h38c0-12-3-23-9-32 3-3 5-6 5-10zM97 44l-5-2"/><path d="M124 55l26-25c3-2 6 2 4 5l-25 25"/><path class="thin" d="M101 62c8 2 18 2 26 0M108 35c-3-4 3-7 0-11M118 35c-3-4 3-7 0-11"/><path d="M78 88c-1-14 0-28 2-42"/><path d="M80 46c-5-3-6-9-2-14 5 3 6 9 2 14zM79 60c-7 1-12-3-13-9 7-1 12 3 13 9zM80 58c2-7 8-10 14-8-2 7-8 10-14 8zM78 76c-7 2-13-2-14-8 7-2 12 2 14 8zM79 74c3-6 9-9 15-6-3 6-9 9-15 6z"/></g>`;
const IN_EMBLEM = `<g class="spot3" transform="translate(3 3)"><path d="M12 48c2 18 18 29 46 29s44-11 46-29c-8 11-84 11-92 0z"/><path d="M102 112c0-4 6-7.5 14-7.5s14 3.5 14 7.5-6 7.5-14 7.5-14-3.5-14-7.5zM51 98c0-4 6-7.5 14-7.5s14 3.5 14 7.5-6 7.5-14 7.5-14-3.5-14-7.5z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M19 46c0-4 17-7 39-7s39 3 39 7-17 7-39 7-39-3-39-7z"/><path d="M85 126c0-4 6-7.5 14-7.5s14 3.5 14 7.5-6 7.5-14 7.5-14-3.5-14-7.5zM34 112c0-4 6-7.5 14-7.5s14 3.5 14 7.5-6 7.5-14 7.5-14-3.5-14-7.5z"/></g>
<g class="paper"><path d="M48 46c4-4 14-5 20-2 3 2 1 5-4 5-4 0-6-2-3-3-5-1-9-1-13 0z"/></g>
<g class="spot2" transform="translate(2.5 2)"><path d="M51 126c0-4 6-7.5 14-7.5s14 3.5 14 7.5-6 7.5-14 7.5-14-3.5-14-7.5zM85 98c0-4 6-7.5 14-7.5s14 3.5 14 7.5-6 7.5-14 7.5-14-3.5-14-7.5z"/><path d="M122 69Q112 68 108 59Q118 60 122 69zM125 63Q137 66 143 76Q131 74 125 63zM129 55Q119 52 116 42Q126 45 129 55zM133 49Q145 51 152 60Q139 59 133 49zM138 42Q130 37 130 27Q138 32 138 42zM143 35Q151 31 152 21Q144 26 143 35z"/></g>
<g class="ink"><path d="M12 46c0-6 20-10 46-10s46 4 46 10-20 10-46 10-46-4-46-10z"/><path d="M12 47c2 18 18 30 46 30s44-12 46-30M46 77h24"/><path d="M13 47c-7 0-9-4-8-8s5-5 10-3M103 47c7 0 9-4 8-8s-5-5-10-3"/><path class="thin" d="M30 46c2-2 5-2 7 0M78 48c2-2 5-2 7 0M44 28c-4-5 4-8 0-13M58 24c-4-5 4-8 0-13M72 28c-4-5 4-8 0-13"/><path d="M24 112c0-16 26-29 58-29s58 13 58 29-26 29-58 29-58-13-58-29z"/><path d="M24 113v8c0 16 26 29 58 29s58-13 58-29v-8"/><path class="thin" d="M29 112c0-14 24-25 53-25s53 11 53 25-24 25-53 25-53-11-53-25z"/><path class="thin" d="M102 112c0-4 6-7.5 14-7.5s14 3.5 14 7.5-6 7.5-14 7.5-14-3.5-14-7.5zM85 126c0-4 6-7.5 14-7.5s14 3.5 14 7.5-6 7.5-14 7.5-14-3.5-14-7.5zM51 126c0-4 6-7.5 14-7.5s14 3.5 14 7.5-6 7.5-14 7.5-14-3.5-14-7.5zM34 112c0-4 6-7.5 14-7.5s14 3.5 14 7.5-6 7.5-14 7.5-14-3.5-14-7.5zM51 98c0-4 6-7.5 14-7.5s14 3.5 14 7.5-6 7.5-14 7.5-14-3.5-14-7.5zM85 98c0-4 6-7.5 14-7.5s14 3.5 14 7.5-6 7.5-14 7.5-14-3.5-14-7.5zM68 112c0-4 6-7.5 14-7.5s14 3.5 14 7.5-6 7.5-14 7.5-14-3.5-14-7.5z"/><path class="solid" d="M76 111a1.6 1.6 0 1 0 .1 0zM82 114a1.6 1.6 0 1 0 .1 0zM87 110a1.6 1.6 0 1 0 .1 0zM81 108a1.4 1.4 0 1 0 .1 0z"/><path d="M118 78c6-16 14-32 28-46"/><path d="M122 69Q112 68 108 59Q118 60 122 69zM125 63Q137 66 143 76Q131 74 125 63zM129 55Q119 52 116 42Q126 45 129 55zM133 49Q145 51 152 60Q139 59 133 49zM138 42Q130 37 130 27Q138 32 138 42zM143 35Q151 31 152 21Q144 26 143 35z"/></g>`;
const CN_EMBLEM = `<g class="spot3" transform="translate(3 3)"><path d="M12 72c0-8 17-14 38-14s38 6 38 14v44c0 5-17 9-38 9s-38-4-38-9z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M100 66c0-10 9-17 22-17s22 7 22 17-9 18-22 18-22-8-22-18z"/><path d="M101 62c-5-1-8-5-10-11l-4 2c3 10 8 17 16 19z"/><path d="M119 49c-2-3-1-6 3-6s5 3 3 6z"/><path d="M113 97c0 8 3 12 10 12s10-4 10-12z"/></g>
<g class="spot2" transform="translate(2.5 2)"><path d="M94 132c0-5 12-9 28-9s28 4 28 9-12 9-28 9-28-4-28-9z"/></g>
<g class="paper"><path d="M99 131c1-7 5-10 10-10s8 3 9 10zM115 128c1-7 5-10 10-10s8 3 9 10zM129 133c1-7 5-10 10-10s8 3 9 10z"/></g>
<g class="ink"><path d="M12 80v36c0 5 17 9 38 9s38-4 38-9V80"/><path d="M12 102c0 5 17 9 38 9s38-4 38-9M12 80c0 5 17 9 38 9s38-4 38-9"/><path d="M12 80v-8c0-8 17-14 38-14s38 6 38 14v8"/><path class="thin" d="M12 72c0 5 17 9 38 9s38-4 38-9M22 66c8-3 17-5 28-5M60 61c7 1 13 2 19 5M44 58c0-5 12-5 12 0"/><path class="thin" d="M28 88v15M72 88v15M28 110v13M72 110v13"/><path class="thin" d="M36 44c-4-5 4-8 0-14M50 40c-4-5 4-8 0-14M64 44c-4-5 4-8 0-14"/><path d="M100 66c0-10 9-17 22-17s22 7 22 17-9 18-22 18-22-8-22-18z"/><path d="M101 62c-5-1-8-5-10-11M103 72c-8-2-13-9-16-19"/><path d="M143 58c8-2 12 2 12 8s-5 10-12 9M119 49c-2-3-1-6 3-6s5 3 3 6"/><path class="thin" d="M108 53c5-3 23-3 28 0M112 84h20M88 46c-2-4 2-6 0-10"/><path d="M94 132c0 5 12 9 28 9s28-4 28-9M94 132c1-3 3-5 6-6M150 132c0-2-1-3-3-4"/><path d="M99 131c1-7 5-10 10-10s8 3 9 10zM115 128c1-7 5-10 10-10s8 3 9 10zM129 133c1-7 5-10 10-10s8 3 9 10z"/><path class="thin" d="M105 124l1 3M109 122v3M113 124l-1 3M121 121l1 3M125 119v3M129 121l-1 3M135 126l1 3M139 124v3M143 126l-1 3"/><path d="M113 97c0 8 3 12 10 12s10-4 10-12zM113 97c0-2 4-3.5 10-3.5s10 1.5 10 3.5"/><path class="thin" d="M30 63l5 8M42 61l5 9M54 61l4 9M66 62l3 8"/><path d="M10 139l74-5M10 146l74-9"/></g>`;
const KR_EMBLEM = `<g class="spot" transform="translate(3 3)"><path d="M34 48c-13 6-22 17-22 31 0 18 9 35 22 49h48c13-14 22-31 22-49 0-14-9-25-22-31z"/><path d="M28 46c3-9 15-14 30-14s27 5 30 14zM51 32c0-4 3-6 7-6s7 2 7 6z"/></g>
<g class="spot3" transform="translate(2.5 2.5)"><path d="M98 113c1 14 9 22 26 22s25-8 26-22c-6 6-46 6-52 0zM114 135v5h20v-5z"/></g>
<g class="spot2" transform="translate(2.5 2)"><path d="M116 40c0-10 2-18 5-23 2-3 6-3 8 0 1-4 6-4 7 0 2-3 6-3 8 0 3 5 5 13 5 23-4 4-8-3-11 2-3-6-8-6-11 0-3-5-7 2-11-2z"/></g>
<g class="ink"><path d="M34 48c-13 6-22 17-22 31 0 18 9 35 22 49h48c13-14 22-31 22-49 0-14-9-25-22-31"/><path d="M31 47c16-2 38-2 54 0"/><path d="M28 46c3-9 15-14 30-14s27 5 30 14M51 32c0-4 3-6 7-6s7 2 7 6"/><path class="thin" d="M20 72c6 5 12-5 19 0s12-5 19 0 12-5 19 0 12-5 19 0M17 92c27 4 55 4 82 0"/><path d="M98 112c0-4 11-6 26-6s26 2 26 6-11 6-26 6-26-2-26-6z"/><path d="M98 113c1 14 9 22 26 22s25-8 26-22M114 135v5h20v-5"/><path d="M100 110c2-12 11-18 24-18s22 6 24 18"/><path class="thin" d="M110 104l3-2M119 98l3 1M128 101l2-2M136 105l2 1M121 106l2-1M118 86c-3-4 3-7 0-11M130 86c-3-4 3-7 0-11"/><path d="M124 64c-5-9-8-20-8-32 0-7 2-12 5-15 2-3 6-3 8 0 1-4 6-4 7 0 2-3 6-3 8 0 3 3 5 8 5 15 0 12-3 23-8 32-5 3-12 3-17 0z"/><path class="thin" d="M132.5 64V36M126.5 63c-3-7-4-14-4-20M138.5 63c3-7 4-14 4-20"/><path d="M14 143c0-3 4-5 8-5s8 2 8 5-4 5-8 5-8-2-8-5zM30 143h62"/><path class="thin" d="M36 150h60M36 154h60"/></g>`;
const JP_EMBLEM = `<g class="spot2" transform="translate(3 3)"><path d="M16 76c3-18 20-28 46-28s43 10 46 28z"/><path d="M52 48c-1-5 2-8 10-8s11 3 10 8z"/><path d="M20 140c0-3 4-5 8-5s8 2 8 5-4 5-8 5-8-2-8-5z"/></g>
<g class="spot3" transform="translate(2.5 2.5)"><path d="M14 80h96c-1 16-14 28-48 28S15 96 14 80zM40 108v4h44v-4z"/><path d="M126 62c0 11 2 19 5 25h13c3-6 5-14 5-25z"/></g>
<g class="spot" transform="translate(2.5 2)"><path d="M104 123c1 13 9 21 24 21s23-8 24-21c-6 6-42 6-48 0zM119 144v4h18v-4z"/></g>
<g class="ink"><path d="M10 78c34-2 70-2 104 0"/><path d="M14 80c1 16 14 28 48 28s47-12 48-28M40 108v4h44v-4"/><path d="M16 76c3-18 20-28 46-28s43 10 46 28"/><path d="M52 48c-1-5 2-8 10-8s11 3 10 8"/><path d="M14 82c-5-1-8 1-8 4s3 5 9 4M110 82c5-1 8 1 8 4s-3 5-9 4"/><path class="thin" d="M27 69c9-8 21-12 35-12s26 4 35 12M22 92c26 5 54 5 80 0"/><path class="thin" d="M40 34c-3-5 3-8 0-13M52 30c-3-5 3-8 0-13"/><path d="M126 62c0 11 2 19 5 25h13c3-6 5-14 5-25zM126 62c0-2 5-3.5 11.5-3.5s11.5 1.5 11.5 3.5"/><path class="thin" d="M128 72c4 2 7-2 10 0s6-2 9 0"/><path d="M104 122c0-4 10-6 24-6s24 2 24 6-10 6-24 6-24-2-24-6z"/><path d="M104 123c1 13 9 21 24 21s23-8 24-21M119 144v4h18v-4"/><path d="M106 120c2-11 10-17 22-17s20 6 22 17"/><path class="thin" d="M115 113l3-2M124 108l3 1M133 111l2-2M140 115l2 1M126 115l2-1"/><path d="M20 140c0-3 4-5 8-5s8 2 8 5-4 5-8 5-8-2-8-5z"/><path d="M12 136l86-7M12 142l86-3"/></g>`;
const VN_EMBLEM = `<g class="spot" transform="translate(3 3)"><path d="M16 77c2 26 22 45 60 45s58-19 60-45c-10 16-110 16-120 0z"/><path d="M56 122l-2 8h44l-2-8z"/><path d="M40 146c6-3 12-3 18 1-6 4-12 3-18-1zM56 68c2 0 4 1 4 3s-2 3-4 3-4-1-4-3 2-3 4-3zM66 75c2 0 4 1 4 3s-2 3-4 3-4-1-4-3 2-3 4-3z"/></g>
<g class="spot3" transform="translate(2.5 2.5)"><path d="M23 74c0-6 24-11.5 53-11.5s53 5.5 53 11.5-24 11.5-53 11.5-53-5.5-53-11.5z"/></g>
<g class="paper"><path d="M90 73c2-6 8-9 14-7-2 6-8 9-14 7zM85 69c-1-6 3-11 9-12 1 6-3 11-9 12z"/><path d="M24 70A13.5 13.5 0 0 1 44 52z"/></g>
<g class="spot2" transform="translate(2.5 2)"><path d="M90 73c2-6 8-9 14-7-2 6-8 9-14 7zM85 69c-1-6 3-11 9-12 1 6-3 11-9 12z"/><path d="M24 70A13.5 13.5 0 0 1 44 52z"/><path d="M14 137c0-7 5-12 12-12s12 5 12 12-5 12-12 12-12-5-12-12z"/><path d="M140 134Q150 130 152 120Q142 124 140 134zM136 130Q128 138 118 138Q126 130 136 130zM130 125Q138 120 138 110Q130 115 130 125z"/></g>
<g class="ink"><path d="M16 74c0-8 27-15 60-15s60 7 60 15-27 15-60 15-60-7-60-15z"/><path d="M16 76c2 26 22 46 60 46s58-20 60-46M56 122l-2 8h44l-2-8"/><path class="thin" d="M26 98c30 13 70 13 100 0"/><path class="thin" d="M36 76c8-5 14 5 22 0M44 82c8-4 14 4 22 0s14 4 22 0M98 80c6-3 12 3 18-1"/><path class="thin" d="M90 73c2-6 8-9 14-7-2 6-8 9-14 7zM85 69c-1-6 3-11 9-12 1 6-3 11-9 12z"/><path d="M24 70A13.5 13.5 0 0 1 44 52z"/><path class="thin" d="M28 64A8 8 0 0 1 39 54M34 61l-5-9M34 61l-10 1"/><path d="M103 70L144 14M110 73L152 20"/><path class="thin" d="M40 46c-4-5 4-8 0-14M56 42c-4-5 4-8 0-14M72 46c-4-5 4-8 0-14"/><path d="M14 137c0-7 5-12 12-12s12 5 12 12-5 12-12 12-12-5-12-12z"/><path class="thin" d="M19 137c0-4 3-7 7-7s7 3 7 7-3 7-7 7-7-3-7-7zM26 130v14M20 133.5l12 7M32 133.5l-12 7"/><path d="M40 146c6-3 12-3 18 1-6 4-12 3-18-1z"/><path d="M148 148c-6-10-14-18-26-25"/><path d="M140 134Q150 130 152 120Q142 124 140 134zM136 130Q128 138 118 138Q126 130 136 130zM130 125Q138 120 138 110Q130 115 130 125z"/></g>`;
const PH_EMBLEM = `<g class="spot2" transform="translate(3 3)"><path d="M6 126c18-20 54-30 96-30 22 0 39 5 49 12-12 24-45 40-87 42-28 1-48-6-58-24z"/><path d="M30 12Q40 5 51 10Q40 17 30 12z"/></g>
<g class="paper"><path d="M24 58c0-6 22-11 50-11s50 5 50 11c-3 24-21 44-50 44S27 82 24 58z"/></g>
<g class="spot" transform="translate(2.5 2.5)"><path d="M32 58c4-13 20-21 42-21s38 8 42 21c-10 9-74 9-84 0z"/><path d="M24 62c3 23 21 40 50 40s47-17 50-40c-10 13-90 13-100 0z"/></g>
<g class="spot2" transform="translate(2.5 2.5)"><path d="M24 62c3 23 21 40 50 40s47-17 50-40c-10 13-90 13-100 0z"/></g>
<g class="spot3" transform="translate(2.5 2)"><path d="M106 44L140 12c3-3 7-3 9-1s2 6-1 9L114 50z"/><path d="M13 30c0-5 4-9 9-9s9 4 9 9-4 9-9 9-9-4-9-9zM33 26c0-4 4-8 8-8s8 4 8 8-4 8-8 8-8-4-8-8z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M48 47c3-4 8-4 10-1-3 4-8 4-10 1zM78 42c4-3 9-2 10 2-4 3-9 2-10-2zM64 55c3-3 7-3 9 0-3 3-7 3-9 0z"/></g>
<g class="ink"><path d="M96 96.3c2-.2 4-.3 6-.3 22 0 39 5 49 12-12 24-45 40-87 42-28 1-48-6-58-24C15.9 115 31.2 107 50 102"/><path class="thin" d="M8 126c42-10 94-16 141-18M34 120c2-5 6-9 12-12M110 109c2-3 5-6 10-8M132 107c2-2 4-4 7-5M40 123c0 6 2 12 7 17M64 119c0 7 3 14 8 20M90 115c1 7 4 14 9 19M116 112c1 6 4 11 8 15"/><path d="M24 58c0 6 22 11 50 11s50-5 50-11M24 58c1-2 4-4 8-5M124 58c-1-2-4-4-8-5"/><path d="M24 60c3 24 21 42 50 42s47-18 50-42"/><path d="M25 56c-9-1-13-5-11-9s8-4 13 0M123 56c9-1 13-5 11-9s-8-4-13 0"/><path d="M32 58c4-13 20-21 42-21s38 8 42 21"/><path class="thin" d="M44 53c6-6 12 4 18-2s12 4 18-2 12 4 18-2M54 44c6-5 12 3 18-1s10 3 16 0M38 80c7 9 18 15 30 16"/><path d="M106 44L140 12c3-3 7-3 9-1s2 6-1 9L114 50"/><path d="M13 30c0-5 4-9 9-9s9 4 9 9-4 9-9 9-9-4-9-9zM33 26c0-4 4-8 8-8s8 4 8 8-4 8-8 8-8-4-8-8z"/><path d="M30 12c-3 3-5 6-7 9M30 12c4 1 7 3 9 6M30 12Q40 5 51 10Q40 17 30 12z"/></g>`;

// ---------------------------------------------------------------- the themes
export const COUNTRIES = {
  IT: {
    code: 'IT', name: 'Italy',
    palette: { ink: '#1E3278', spot: '#E0492A', spot2: '#4C9140', spot3: '#F5C92B', paper: '#FCF7E6', cloth: '#EEC84A', pat1: '#FFF8E3', pat2: '#2748A6', pat3: '#4C9140' },
    pattern: IT_PATTERN, border: IT_BORDER, emblem: IT_EMBLEM, motif: IT_MOTIF,
    staples: ['tomato', 'basil', 'garlic', 'olive-oil', 'pasta', 'cheese', 'lemon', 'wine'],
    dishes: ['pasta-plate', 'pizza', 'meatballs', 'casserole', 'ice-cream', 'coffee-cup'],
    mood: 'trattoria',
  },
  FR: {
    code: 'FR', name: 'France',
    palette: { ink: '#22427F', spot: '#C4673A', spot2: '#7BA6D8', spot3: '#F4D874', paper: '#FBF7EC', cloth: '#7095CE', pat1: '#DCE7F3', pat2: '#5079BC', pat3: '#F4D874' },
    pattern: FR_PATTERN, border: FR_BORDER, emblem: FR_EMBLEM, motif: FR_MOTIF,
    staples: ['butter', 'bread', 'cheese', 'egg', 'cream', 'wine', 'thyme', 'mustard'],
    dishes: ['casserole', 'bread-loaf', 'omelette', 'pie', 'pancakes', 'roast-chicken'],
    mood: 'musette',
  },
  GR: {
    code: 'GR', name: 'Greece',
    palette: { ink: '#0F4066', spot: '#CB5C39', spot2: '#728C3A', spot3: '#EBC550', paper: '#FAF8F1', cloth: '#2168A8', pat1: '#F7F4EA', pat2: '#1B5C9A', pat3: '#E08A5C' },
    pattern: GR_PATTERN, border: GR_BORDER, emblem: GR_EMBLEM, motif: GR_MOTIF,
    staples: ['olive-oil', 'olive', 'lemon', 'cheese', 'tomato', 'cucumber', 'yogurt', 'honey'],
    dishes: ['stuffed-leaves', 'salad-bowl', 'skewers', 'whole-fish', 'casserole', 'baklava'],
    mood: 'aegean',
  },
  LB: {
    code: 'LB', name: 'Lebanon',
    palette: { ink: '#3D1E2E', spot: '#B5294B', spot2: '#6F8440', spot3: '#D8A53E', paper: '#FBF4E6', cloth: '#7A1E40', pat1: '#DBAA4C', pat2: '#6A1636', pat3: '#93A050' },
    pattern: LB_PATTERN, border: LB_BORDER, emblem: LB_EMBLEM, motif: LB_MOTIF,
    staples: ['chickpeas', 'parsley', 'lemon', 'olive-oil', 'mint', 'pomegranate', 'sesame', 'garlic'],
    dishes: ['hummus-plate', 'flatbread', 'salad-bowl', 'stuffed-leaves', 'skewers', 'baklava'],
    mood: 'levant',
  },
  IN: {
    code: 'IN', name: 'India',
    palette: { ink: '#2E2260', spot: '#C4442C', spot2: '#1C8480', spot3: '#EFAA1C', paper: '#FCF5E3', cloth: '#D7831F', pat1: '#FFF2D2', pat2: '#B53A27', pat3: '#17706E' },
    pattern: IN_PATTERN, border: IN_BORDER, emblem: IN_EMBLEM, motif: IN_MOTIF,
    staples: ['turmeric', 'cumin', 'cardamom', 'chili', 'ginger', 'lentils', 'rice', 'cilantro'],
    dishes: ['curry-bowl', 'flatbread', 'samosa', 'rice-pot', 'pickle-jar', 'tea-pot'],
    mood: 'raga',
  },
  CN: {
    code: 'CN', name: 'China',
    palette: { ink: '#25262E', spot: '#C8322C', spot2: '#3E9A7C', spot3: '#E6B347', paper: '#FAF7EE', cloth: '#BE3B2A', pat1: '#F6F0E4', pat2: '#A22F22', pat3: '#2B4DA5' },
    pattern: CN_PATTERN, border: CN_BORDER, emblem: CN_EMBLEM, motif: CN_MOTIF,
    staples: ['ginger', 'scallion', 'garlic', 'soy-sauce', 'rice', 'bok-choy', 'star-anise', 'tofu'],
    dishes: ['dumplings', 'steamer-basket', 'stir-fry', 'noodle-bowl', 'hotpot', 'tea-pot'],
    mood: 'silk',
  },
  KR: {
    code: 'KR', name: 'Korea',
    palette: { ink: '#47273F', spot: '#D9682E', spot2: '#72B09E', spot3: '#EBC758', paper: '#FAF6EC', cloth: '#7FB89C', pat1: '#F1EAD8', pat2: '#E59D70', pat3: '#A888AE' },
    pattern: KR_PATTERN, border: KR_BORDER, emblem: KR_EMBLEM, motif: KR_MOTIF,
    staples: ['cabbage', 'chili', 'garlic', 'sesame', 'scallion', 'rice', 'soy-sauce', 'radish'],
    dishes: ['rice-bowl', 'stew-bowl', 'pickle-jar', 'grilled-meat', 'dumplings', 'noodle-bowl'],
    mood: 'hanok',
  },
  JP: {
    code: 'JP', name: 'Japan',
    palette: { ink: '#1B2748', spot: '#D6452F', spot2: '#4E73AC', spot3: '#E5C778', paper: '#F9F5E9', cloth: '#1E2B50', pat1: '#8E9CC4', pat2: '#D6452F', pat3: '#E5C778' },
    pattern: JP_PATTERN, border: JP_BORDER, emblem: JP_EMBLEM, motif: JP_MOTIF,
    staples: ['rice', 'soy-sauce', 'fish', 'tofu', 'radish', 'mushroom', 'scallion', 'sesame'],
    dishes: ['sushi', 'bento', 'noodle-bowl', 'rice-bowl', 'hotpot', 'tea-pot'],
    mood: 'koto',
  },
  VN: {
    code: 'VN', name: 'Vietnam',
    palette: { ink: '#1C4433', spot: '#D2567F', spot2: '#4FA05A', spot3: '#E6BC40', paper: '#FCF6EC', cloth: '#D88298', pat1: '#FBEFE3', pat2: '#3F8A55', pat3: '#B5506E' },
    pattern: VN_PATTERN, border: VN_BORDER, emblem: VN_EMBLEM, motif: VN_MOTIF,
    staples: ['lime', 'lemongrass', 'mint', 'cilantro', 'chili', 'bean-sprouts', 'rice', 'sauce-bottle'],
    dishes: ['noodle-bowl', 'spring-rolls', 'sandwich', 'rice-bowl', 'soup-bowl', 'coffee-cup'],
    mood: 'lotus',
  },
  PH: {
    code: 'PH', name: 'Philippines',
    palette: { ink: '#4B2E83', spot: '#C67C1D', spot2: '#4F9E52', spot3: '#E3D84E', paper: '#FBF6E6', cloth: '#3F8752', pat1: '#74B36C', pat2: '#DDA63A', pat3: '#7E57A6' },
    pattern: PH_PATTERN, border: PH_BORDER, emblem: PH_EMBLEM, motif: PH_MOTIF,
    staples: ['garlic', 'vinegar', 'soy-sauce', 'rice', 'coconut-milk', 'lime', 'bay-leaf', 'mango'],
    dishes: ['stew-bowl', 'noodle-bowl', 'spring-rolls', 'rice-pot', 'skewers', 'flan'],
    mood: 'harana',
  },
};
