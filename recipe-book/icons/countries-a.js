// Passed Down — country themes, set A.
// XX Home · NG Nigeria · GH Ghana · ET Ethiopia · JM Jamaica · MX Mexico · SV El Salvador · BR Brazil · US United States
//
// Each theme: a palette, a seamless tablecloth tile (classes p1/p2/p3 fills, pl stroke), a horizontally
// repeating trim, a 160×160 cover emblem and a 64×64 motif in the house ink + off-register colour style.
// The cloths borrow the language of each kitchen's textiles and tiles — gingham, adire, kente, tibeb,
// madras, Talavera, añil jaspe stripes, azulejo, patchwork — never flags or symbols.
// Trims are drawn with the pattern inks, so they belong on a band of the cloth colour.

// Tiny helpers for the repetitive parts of the woven / dotted cloths (the output is plain SVG markup).
const n1 = (n) => +n.toFixed(1);
const rect = (cls, x, y, w, h) => `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
const dot = (cls, cx, cy, r) => `<circle class="${cls}" cx="${n1(cx)}" cy="${n1(cy)}" r="${r}"/>`;
const ring = (cls, cx, cy, R, count, r, phase = 0) =>
  Array.from({ length: count }, (_, i) => {
    const a = phase + (i * 2 * Math.PI) / count;
    return dot(cls, cx + R * Math.cos(a), cy + R * Math.sin(a), r);
  }).join('');
const diamond = (cls, cx, cy, rx, ry = rx) => `<path class="${cls}" d="M${cx} ${cy - ry}l${rx} ${ry}-${rx} ${ry}-${rx}-${ry}z"/>`;

/* ───────────────────────────── XX · Home ───────────────────────────── */
// Red-and-white gingham, rick-rack trim, the red enamel pot.
const XX = {
  code: 'XX', name: 'Home',
  palette: {
    ink: '#22314A', spot: '#E0432B', spot2: '#5FA97A', spot3: '#F2C14E', paper: '#FBF8EF',
    cloth: '#DB422B', pat1: '#FBF3E6', pat2: '#EB9A88', pat3: '#F2C14E',
  },
  pattern: { w: 48, h: 48, art: rect('p2', 24, 0, 24, 24) + rect('p2', 0, 24, 24, 24) + rect('p1', 24, 24, 24, 24) },
  border: {
    w: 48, h: 16,
    art: `${rect('p2', 0, 1, 48, 1.5)}${rect('p2', 0, 13.5, 48, 1.5)}<path class="pl" d="M-6 5.500l6 5 6-5 6 5 6-5 6 5 6-5 6 5 6-5 6 5"/>`,
  },
  emblem: `<g class="spot" transform="translate(3 3)"><path d="M42 72h76v29c0 12-8 20-20 20H62c-12 0-20-8-20-20z"/><path d="M30 109c-8 0-15 6-15 13s7 13 15 13 15-6 15-13-7-13-15-13z"/></g>
<g class="spot2" transform="translate(2.500 2)"><path d="M39 70c2-13 17-22 41-22s39 9 41 22z"/><path d="M30 110c-3-3-6-4-9-3 3 1 4 3 5 5zM30 110c3-3 6-4 9-3-3 1-4 3-5 5z"/><path d="M26 143c5-5 12-6 18-3-5 5-12 6-18 3zM38 148c3-4 8-5 13-3-3 4-8 5-13 3z"/></g>
<g class="spot3" transform="translate(2.500 2.500)"><path d="M132 108c-9 2-14 9-13 16 1 7 6 10 13 10s12-3 13-10c1-7-4-14-13-16z"/><path d="M58 145l45-3c0-4 5-7 11-7s11 3 11 7-5 7-11 7c-5 0-9-2-11-4l-45 4c-3 0-3-4 0-4z"/></g>
<g class="ink"><path d="M42 72v29c0 12 8 20 20 20h36c12 0 20-8 20-20V72"/><path d="M36 71h88M39 70c2-13 17-22 41-22s39 9 41 22"/><path d="M73 48c0-6 3-9 7-9s7 3 7 9"/><path d="M42 80c-9 0-15 2-15 7s6 7 15 7M118 80c9 0 15 2 15 7s-6 7-15 7"/><path class="thin" d="M52 82v16M52 104v2"/><path class="thin" d="M66 30c-4-5 4-9 0-15M80 26c-4-5 4-10 0-16M94 30c-4-5 4-9 0-15"/>
<path d="M27 110c-7 0-12 6-12 12 0 8 7 13 15 13s15-5 15-13c0-6-5-12-12-12"/><path d="M30 110c-3-3-6-4-9-3 3 1 4 3 5 5M30 110c3-3 6-4 9-3-3 1-4 3-5 5M30 110c0-3 1-5 3-7"/><path class="thin" d="M20 121c1-3 2-5 4-6"/>
<path d="M132 108c-9 2-14 9-13 16 1 7 6 10 13 10s12-3 13-10c1-7-4-14-13-16z"/><path d="M132 108c-1-4 0-7 2-10M132 108c2-3 5-4 7-4"/><path class="thin" d="M127 114c-3 5-3 12 0 17M137 114c3 5 3 12 0 17M132 113v19"/>
<path d="M103 142c0-4 5-7 11-7s11 3 11 7-5 7-11 7-11-3-11-7z"/><path d="M103 141l-45 3c-3 0-3 5 0 5l46-4"/><path class="thin" d="M109 140c2-1 5-1 8 0"/><path class="thin" d="M26 143c5-5 12-6 18-3-5 5-12 6-18 3zM27 143c6-1 11-2 16-3M38 148c3-4 8-5 13-3-3 4-8 5-13 3z"/></g>`,
  motif: `<g class="spot" transform="translate(2.500 2.500)"><path d="M32 52c-12-8-21-18-21-28 0-7 5-12 11-12 4 0 8 3 10 7 2-4 6-7 10-7 6 0 11 5 11 12 0 10-9 20-21 28z"/></g>
<g class="paper"><rect x="20" y="15" width="8" height="8"/><rect x="36" y="15" width="8" height="8"/><rect x="12" y="23" width="8" height="8"/><rect x="28" y="23" width="8" height="8"/><rect x="44" y="23" width="8" height="8"/><rect x="20" y="31" width="8" height="8"/><rect x="36" y="31" width="8" height="8"/><rect x="28" y="39" width="8" height="8"/></g>
<g class="ink"><path d="M32 52c-12-8-21-18-21-28 0-7 5-12 11-12 4 0 8 3 10 7 2-4 6-7 10-7 6 0 11 5 11 12 0 10-9 20-21 28z"/><path class="thin" stroke-dasharray="3 4.200" d="M32 58.500c-15-10-26-22-26-34.500 0-10 7-17 15-17 4 0 8 2 11 6 3-4 7-6 11-6 8 0 15 7 15 17 0 12.500-11 24.500-26 34.500z"/></g>`,
  staples: ['tomato', 'onion', 'garlic', 'carrot', 'potato', 'egg', 'butter', 'flour'],
  dishes: ['stew-bowl', 'soup-bowl', 'bread-loaf', 'pie', 'roast-chicken', 'cookies'],
  mood: 'home',
};

/* ───────────────────────────── NG · Nigeria ───────────────────────────── */
// Adire: indigo resist-dye — tied "moons" of dots and starch-drawn leaf squares. Party jollof in the blackened pot.
const ngLeaves = (cx, cy) =>
  `<path class="p2" d="M${cx + 3} ${cy - 3}q2-10 12-12-2 10-12 12zM${cx - 3} ${cy - 3}q-2-10-12-12 2 10 12 12zM${cx + 3} ${cy + 3}q2 10 12 12-2-10-12-12zM${cx - 3} ${cy + 3}q-2 10-12 12 2-10 12-12z"/>` +
  dot('p1', cx, cy, 2.2) + dot('p3', cx, cy - 14, 1.5) + dot('p3', cx, cy + 14, 1.5) + dot('p3', cx - 14, cy, 1.5) + dot('p3', cx + 14, cy, 1.5);
const ngMoon = (cx, cy) => dot('p1', cx, cy, 3) + ring('p1', cx, cy, 8.5, 8, 1.7, Math.PI / 8) + ring('p3', cx, cy, 16.5, 14, 1.6);
const ngGrid = Array.from({ length: 16 }, (_, k) => {
  const v = 1 + 6 * k;
  return dot('p2', v, 1, 1) + dot('p2', v, 49, 1) + (k % 8 ? dot('p2', 1, v, 1) + dot('p2', 49, v, 1) : '');
}).join('');
const NG = {
  code: 'NG', name: 'Nigeria',
  palette: {
    ink: '#1E2262', spot: '#D8431F', spot2: '#2E8B57', spot3: '#F2A922', paper: '#FAF4E4',
    cloth: '#1D2A6B', pat1: '#E4ECF7', pat2: '#3F5BB5', pat3: '#89A5E6',
  },
  pattern: { w: 96, h: 96, art: ngGrid + ngMoon(25, 25) + ngMoon(73, 73) + ngLeaves(73, 25) + ngLeaves(25, 73) },
  border: {
    w: 48, h: 16,
    art: `${rect('p2', 0, 0.8, 48, 1.2)}${rect('p2', 0, 14, 48, 1.2)}${dot('p1', 12, 8, 1.8)}${ring('p3', 12, 8, 4.8, 8, 0.9)}<path class="p2" d="M35 8q-4-4.500-9 0 5 4.500 9 0zM37 8q4-4.500 9 0-5 4.500-9 0z"/>${dot('p1', 36, 8, 1.2)}`,
  },
  emblem: `<g class="spot" transform="translate(3 3)"><path d="M41 50c1-13 14-26 33-28 20-2 39 9 45 28z"/><path d="M19 127c5-2 9-2 14 0 6 2 9 7 8 12-1 6-6 9-15 9s-14-3-15-9c-1-5 2-10 8-12z"/></g>
<g class="spot2" transform="translate(2.500 2)"><path d="M52 37c4-7 12-9 19-6-4 7-12 9-19 6z"/><path d="M48 131c4-2 8-2 12 0 5 2 8 6 7 11-1 5-5 8-13 8s-12-3-13-8c-1-5 2-9 7-11z"/><path d="M19 127c2-3 4-4 7-4s5 1 7 4c-2-1-5 0-7 1-2-1-5-2-7-1z"/></g>
<g class="spot3" transform="translate(2.500 2.500)"><path d="M98 36L134 6c3-2 6 1 4 4l-36 30z"/><path d="M74 132C92 140 124 138 142 124l4-2 2 4-3 2c-4 13-16 21-30 22-22 1-40-4-44-13l-5-6 3-3z"/></g>
<g class="ink"><path class="solid" d="M35 51c13 7 77 7 90 0 5 8 8 18 8 28 0 14-6 25-16 33-12 4-62 4-74 0-10-8-16-19-16-33 0-10 3-20 8-28z"/><path d="M41 50c1-13 14-26 33-28 20-2 39 9 45 28"/><path d="M30 62c-7-2-12 0-12 5s5 7 11 6M130 62c7-2 12 0 12 5s-5 7-11 6"/><path class="thin" d="M58 41l3 2M73 31l3-1M86 33l2 2M97 42l3-1M66 46l3 1M90 46l3 1M79 40l2 2"/><path class="thin" d="M52 37c4-7 12-9 19-6-4 7-12 9-19 6zM53 37c6-1 12-3 17-6"/><path d="M98 36L134 6c3-2 6 1 4 4l-36 30"/><path class="thin" d="M50 28c-4-5 4-8 0-14M62 20c-4-5 4-8 0-14"/>
<path d="M19 127c-6 2-9 7-8 12 1 6 6 9 15 9s14-3 15-9c1-5-2-10-8-12"/><path d="M19 127c2-3 4-4 7-4s5 1 7 4c-2-1-5 0-7 1-2-1-5-2-7-1z"/><path d="M26 123c0-3-1-5-3-6"/><path class="thin" d="M21 132c-1 4-1 8 0 11M31 132c1 4 1 8 0 11"/>
<path d="M48 131c-5 2-8 6-7 11 1 5 5 8 13 8s12-3 13-8c1-5-2-9-7-11"/><path d="M48 131c2-2 4-3 6-3s4 1 6 3c-2-1-4 0-6 1-2-1-4-2-6-1z"/><path d="M54 128c0-3 1-5 3-6"/><path class="thin" d="M54 134v12"/>
<path d="M74 132C92 140 124 138 142 124M71 137c4 9 22 14 44 13 14-1 26-9 30-22M142 124l4-2 2 4-3 2M74 132l-5-4-3 3 5 6"/><path class="thin" d="M80 141c18 6 42 4 58-9"/></g>
<g class="paper"><path d="M39 58c13 6 69 6 82 0l-1 3c-13 5-67 5-80 0z"/><path d="M36 74c-2 9 0 20 6 28l2-2c-5-8-7-17-5-25z"/></g>`,
  motif: `<g class="spot2" transform="translate(2 2)"><path d="M29 29C27 20 21 15 13 13c2 8 7 14 16 16zM35 29c2-9 8-14 16-16-2 8-7 14-16 16zM29 35c-2 9-8 14-16 16 2-8 7-14 16-16zM35 35c2 9 8 14 16 16-2-8-7-14-16-16z"/></g>
<g class="spot" transform="translate(2 2.500)"><path d="M32 26.500c3 0 5.500 2.500 5.500 5.500s-2.500 5.500-5.500 5.500-5.500-2.500-5.500-5.500 2.500-5.500 5.500-5.500z"/></g>
<g class="ink"><path d="M9 9c15-1 31-1 46 0 1 15 1 31 0 46-15 1-31 1-46 0-1-15-1-31 0-46z"/><path class="thin" d="M29 29C27 20 21 15 13 13c2 8 7 14 16 16zM35 29c2-9 8-14 16-16-2 8-7 14-16 16zM29 35c-2 9-8 14-16 16 2-8 7-14 16-16zM35 35c2 9 8 14 16 16-2-8-7-14-16-16z"/><path d="M32 26.500c3 0 5.500 2.500 5.500 5.500s-2.500 5.500-5.500 5.500-5.500-2.500-5.500-5.500 2.500-5.500 5.500-5.500z"/><circle class="solid" cx="32" cy="14.500" r="1.800"/><circle class="solid" cx="32" cy="49.500" r="1.800"/><circle class="solid" cx="14.500" cy="32" r="1.800"/><circle class="solid" cx="49.500" cy="32" r="1.800"/></g>`,
  staples: ['rice', 'tomato', 'scotch-bonnet', 'plantain', 'yam', 'onion', 'beans', 'leafy-greens'],
  dishes: ['rice-pot', 'fufu-and-soup', 'skewers', 'fried-plantain', 'stew-bowl', 'fried-dough'],
  mood: 'highlife',
};

/* ───────────────────────────── GH · Ghana ───────────────────────────── */
// Kente strip-weave: warp-striped lengths alternating with weft-faced blocks. Fufu and soup, mortar and pestle.
const ghBlock = (ox, oy) =>
  rect('p1', ox, oy + 2, 48, 4) + rect('p2', ox, oy + 9, 48, 5) +
  [8, 24, 40].map((dx) => diamond('p1', ox + dx, oy + 24, 7) + diamond('p3', ox + dx, oy + 24, 3)).join('') +
  rect('p2', ox, oy + 34, 48, 5) + rect('p1', ox, oy + 42, 48, 4);
const ghWarp = (ox, oy) =>
  rect('p3', ox + 6, oy, 6, 48) + rect('p2', ox + 15, oy, 2, 48) + rect('p3', ox + 21, oy, 6, 48) + rect('p2', ox + 31, oy, 2, 48) + rect('p3', ox + 36, oy, 6, 48);
const GH = {
  code: 'GH', name: 'Ghana',
  palette: {
    ink: '#173B2A', spot: '#B8362A', spot2: '#2F8A58', spot3: '#EDB021', paper: '#FBF2D9',
    cloth: '#C58F18', pat1: '#6B1F22', pat2: '#2C6E49', pat3: '#A87812',
  },
  pattern: { w: 96, h: 96, art: ghBlock(0, 0) + ghWarp(0, 48) + ghWarp(48, 0) + ghBlock(48, 48) },
  border: {
    w: 48, h: 16,
    art: `${rect('p1', 0, 0, 48, 2.5)}${rect('p1', 0, 13.5, 48, 2.5)}${diamond('p1', 12, 8, 7, 4)}${diamond('p3', 12, 8, 3, 1.7)}${diamond('p1', 36, 8, 7, 4)}${diamond('p3', 36, 8, 3, 1.7)}${rect('p2', 22, 4.5, 4, 7)}${rect('p2', 46, 4.5, 2, 7)}${rect('p2', 0, 4.5, 2, 7)}`,
  },
  emblem: `<g class="spot3" transform="translate(3 3)"><path d="M20 54c0-4 11-7 25-7s25 3 25 7c-2 18-7 32-13 43 4 8 7 18 8 30-8 4-32 4-40 0 1-12 4-22 8-30-6-11-11-25-13-43z"/><path d="M44 54L84 6c2-2 6 1 4 4L48 58z"/></g>
<g class="spot" transform="translate(2.500 2.500)"><path d="M25 54c0-2 9-4 20-4s20 2 20 4-9 4-20 4-20-2-20-4z"/><path d="M62 110c0-6 19-10 42-10s42 4 42 10-19 10-42 10-42-4-42-10z"/><path d="M10 139c0-5 5-7 12-6 14 2 28 8 38 16-12 2-28 1-40-2-7-2-10-4-10-8z"/></g>
<g class="spot2" transform="translate(2.500 2)"><path d="M117 17l8-1 2 11c13 5 22 22 22 41l-2 5-6 1c-1-12-6-24-13-32 1 10-1 26-7 40l-6 1-3-3c-3-14-2-28 3-41-9 9-16 21-18 36l-6-1-2-5c0-20 11-37 26-42z"/></g>
<g class="paper"><path d="M84 111c0-12 8-21 20-21s20 9 20 21c-6 4-34 4-40 0z"/><path d="M126 107c0-3 3-5 7-5s7 2 7 4-3 5-7 5-7-1-7-4z"/><path d="M10 139c0-3 2-6 5-6s4 3 4 6-1 6-4 6-5-3-5-6z"/></g>
<g class="ink"><path d="M20 54c0-4 11-7 25-7s25 3 25 7-11 7-25 7-25-3-25-7z"/><path d="M20 55c2 18 7 32 13 42-4 8-7 18-8 30M70 55c-2 18-7 32-13 42 4 8 7 18 8 30M25 127c8 4 32 4 40 0"/><path class="thin" d="M31 92c8 3 20 3 28 0M33 100c7 2 17 2 24 0"/><path class="thin" d="M27 71l5 6 5-6 5 6 5-6 5 6 5-6 5 6"/><path d="M44 54L84 6c2-2 6 1 4 4L48 58"/>
<path d="M115 27C100 32 89 49 89 69l2 5 6 1c2-15 9-27 18-36M115 39c-5 13-6 27-3 41l3 3 6-1c6-14 8-30 7-40M127 27c13 5 22 22 22 41l-2 5-6 1c-1-12-6-24-13-32M115 27l2-10 8-1 2 11"/><path class="thin" d="M95 66c3-13 10-24 20-33M117 78c-1-12 0-26 3-38M144 66c-2-12-9-24-19-33"/>
<path class="solid" d="M62 110c10 13 74 13 84 0-1 17-9 29-22 34-10 3-30 3-40 0-13-5-21-17-22-34z"/><path d="M62 110c0-6 19-10 42-10s42 4 42 10"/><path d="M84 110c0-12 8-21 20-21s20 9 20 21"/><path class="thin" d="M91 101c2-4 5-7 9-8"/><path class="thin" d="M126 107c0-3 3-5 7-5s7 2 7 4-3 5-7 5-7-1-7-4zM131 105l3 3"/>
<path d="M10 139c0-5 5-7 12-6 14 2 28 8 38 16-12 2-28 1-40-2-7-2-10-4-10-8z"/><path class="thin" d="M10 139c0-3 2-6 5-6s4 3 4 6-1 6-4 6-5-3-5-6zM28 136c-2 4-2 8 0 11M38 140c-2 3-2 6 0 8M48 145c-1 2-1 3 0 4"/></g>
<g class="paper"><path d="M72 124c3 8 8 14 14 18l1-2c-6-4-10-9-12-17z"/></g>`,
  motif: `<g class="spot3" transform="translate(2.500 2.500)"><path d="M11 12h42v40H11z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M11 12h42v8H11zM11 44h42v8H11z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M32 23l12 9-12 9-12-9z"/></g>
<g class="ink"><path d="M11 12c14-1 28-1 42 0 1 13 1 27 0 40-14 1-28 1-42 0-1-13-1-27 0-40z"/><path class="thin" d="M11 20h42M11 44h42"/><path d="M32 23l12 9-12 9-12-9z"/><path class="solid" d="M32 28.500l4.500 3.500-4.500 3.500-4.500-3.500z"/><path class="thin" d="M14 28v8M50 28v8"/></g>`,
  staples: ['plantain', 'cassava', 'tomato', 'ginger', 'scotch-bonnet', 'peanuts', 'fish', 'corn'],
  dishes: ['fufu-and-soup', 'fried-plantain', 'whole-fish', 'rice-pot', 'stew-bowl', 'fried-dough'],
  mood: 'highlife',
};

/* ───────────────────────────── ET · Ethiopia ───────────────────────────── */
// Tibeb: the woven diamond band at the edge of cotton shemma, on roasted-coffee brown. A mesob of injera and a jebena.
const etBand = [16, 48, 80].map((cx) => diamond('p3', cx, 24, 13) + diamond('p2', cx, 24, 8) + diamond('p1', cx, 24, 3)).join('');
const ET = {
  code: 'ET', name: 'Ethiopia',
  palette: {
    ink: '#3A2114', spot: '#B8321E', spot2: '#2E7D6B', spot3: '#E6A417', paper: '#F9F1DE',
    cloth: '#3B2217', pat1: '#F3E6CC', pat2: '#C13F22', pat3: '#E5A823',
  },
  pattern: {
    w: 96, h: 96,
    art: `${rect('p3', 0, 3, 96, 1.5)}${rect('p1', 0, 7, 96, 1.5)}${rect('p1', 0, 39.5, 96, 1.5)}${rect('p3', 0, 43.5, 96, 1.5)}${etBand}<path class="p1" d="M28 8.500h8l-4 5zM60 8.500h8l-4 5zM0 8.500h4l-4 5zM96 8.500h-4l4 5zM28 39.500h8l-4-5zM60 39.500h8l-4-5zM0 39.500h4l-4-5zM96 39.500h-4l4-5z"/>${diamond('p3', 12, 64, 3)}${diamond('p3', 60, 64, 3)}${diamond('p2', 36, 80, 3)}${diamond('p2', 84, 80, 3)}`,
  },
  border: {
    w: 48, h: 16,
    art: `${rect('p1', 0, 1.5, 48, 1.2)}${rect('p1', 0, 13.3, 48, 1.2)}${[8, 24, 40].map((cx) => diamond('p3', cx, 8, 6.5, 4.2) + diamond('p2', cx, 8, 3, 2)).join('')}${dot('p1', 0, 8, 1.1)}${dot('p1', 16, 8, 1.1)}${dot('p1', 32, 8, 1.1)}${dot('p1', 48, 8, 1.1)}`,
  },
  emblem: `<g class="spot3" transform="translate(3 3)"><path d="M10 60c0-17 24-30 54-30s54 13 54 30-24 30-54 30-54-13-54-30z"/><path d="M33 85c4 12 10 22 19 29-6 8-10 19-12 32 8 4 40 4 48 0-2-13-6-24-12-32 9-7 15-17 19-29z"/><path d="M124 143c0-2 5-3 12-3s12 1 12 3-5 4-12 4-12-2-12-4z"/></g>
<g class="paper"><path d="M17 60c0-14 21-25 47-25s47 11 47 25-21 25-47 25-47-11-47-25z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M48 60c0-6 7-10 15-10s15 4 15 10-7 9-15 9-15-3-15-9z"/><path d="M44 43c0-3 4-5 8-5s8 2 8 5-4 5-8 5-8-2-8-5z"/><path d="M52 126l5 6-5 6-5-6zM64 126l5 6-5 6-5-6zM76 126l5 6-5 6-5-6z"/><path d="M12 106c8 2 15 10 20 26-9-5-17-12-22-20-1-3 0-5 2-6z"/><path d="M9 139c9-2 19 2 26 10-9 1-19-1-25-5-2-2-2-4-1-5z"/><path d="M101 138h12l-1 4h-10z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M82 60c0-4 4-7 10-7s10 3 10 7-4 7-10 7-10-3-10-7z"/><path d="M52 112c6 2 18 2 24 0l1 5c-7 2-19 2-26 0z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M24 60c0-4 4-7 10-7s10 3 10 7-4 7-10 7-10-3-10-7z"/><path d="M131 84c0-4 2-6 5-6s5 2 5 6z"/></g>
<g class="paper"><path d="M64 58c0-2.500 2.500-4.300 5.500-4.300s5.500 1.800 5.500 4.300-2.500 4.300-5.500 4.300-5.500-1.800-5.500-4.300z"/></g>
<g class="ink"><path d="M10 60c0-17 24-30 54-30s54 13 54 30-24 30-54 30-54-13-54-30z"/><path class="thin" d="M17 60c0-14 21-25 47-25s47 11 47 25-21 25-47 25-47-11-47-25z"/>
<path class="thin" d="M48 60c0-6 7-10 15-10s15 4 15 10-7 9-15 9-15-3-15-9zM64 58c0-2.500 2.500-4.300 5.500-4.300s5.500 1.800 5.500 4.300-2.500 4.300-5.500 4.300-5.500-1.800-5.500-4.300zM24 60c0-4 4-7 10-7s10 3 10 7-4 7-10 7-10-3-10-7zM82 60c0-4 4-7 10-7s10 3 10 7-4 7-10 7-10-3-10-7zM44 43c0-3 4-5 8-5s8 2 8 5-4 5-8 5-8-2-8-5zM70 43c0-3 4-5 8-5s8 2 8 5-4 5-8 5-8-2-8-5z"/>
<path class="thin" d="M40 76c0-3 2-5 5-5h8c3 0 4 2 4 5s-1 5-4 5h-8c-3 0-5-2-5-5zM53 73c2 1 2 5 0 6M72 76c0-3 2-5 5-5h8c3 0 4 2 4 5s-1 5-4 5h-8c-3 0-5-2-5-5zM85 73c2 1 2 5 0 6"/>
<circle class="solid" cx="30" cy="47" r="1"/><circle class="solid" cx="100" cy="49" r="1"/><circle class="solid" cx="24" cy="70" r="1"/><circle class="solid" cx="104" cy="71" r="1"/><circle class="solid" cx="64" cy="79" r="1"/><circle class="solid" cx="64" cy="40" r="1"/>
<path d="M33 86c4 11 10 21 19 28-6 8-10 19-12 32M95 86c-4 11-10 21-19 28 6 8 10 19 12 32M40 146c8 4 40 4 48 0"/><path class="thin" d="M52 112c6 2 18 2 24 0M51 117c7 2 19 2 26 0"/><path class="thin" d="M40 96l6 6 6-6 6 6 6-6 6 6 6-6 6 6 6-6"/><path class="thin" d="M52 126l5 6-5 6-5-6zM64 126l5 6-5 6-5-6zM76 126l5 6-5 6-5-6z"/>
<path class="solid" d="M119 124c0-10 7-17 17-17s17 7 17 17-7 17-17 17-17-7-17-17zM131 109c1-7 1-14 0-21l-3-4h16l-3 4c-1 7-1 14 0 21zM121 117l-12-16 4-3 11 13z"/><path d="M141 92c8-1 12 6 10 19"/><path class="thin" d="M131 84c0-4 2-6 5-6s5 2 5 6"/><path d="M124 143c0-2 5-3 12-3s12 1 12 3-5 4-12 4-12-2-12-4z"/>
<path class="thin" d="M100 134h14l-2 10c0 2-10 2-10 0zM97 147h20"/>
<path d="M12 106c8 2 15 10 20 26-9-5-17-12-22-20-1-3 0-5 2-6zM12 106c-2-2-3-5-2-8"/><path d="M9 139c9-2 19 2 26 10-9 1-19-1-25-5-2-2-2-4-1-5zM9 139c-1 0-2-2-2-4"/>
<path class="thin" d="M50 24c-4-5 4-8 0-14M64 20c-4-5 4-8 0-14M78 24c-4-5 4-8 0-14"/></g>
<g class="paper"><path d="M125 118c-1 5 0 10 3 14l2-1c-3-4-4-8-3-12z"/></g>`,
  motif: `<g class="spot2" transform="translate(1.500 1.500)"><path d="M8 8h11L8 19zM56 8v11L45 8zM56 56H45l11-11zM8 56V45l11 11z"/></g>
<g class="spot3" transform="translate(2.500 2.500)"><path d="M32 8l24 24-24 24L8 32z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M32 19l13 13-13 13-13-13z"/></g>
<g class="ink"><path d="M32 7c8 9 16 17 25 25-9 8-17 16-25 25-8-9-16-17-25-25 9-8 17-16 25-25z"/><path class="thin" d="M32 19l13 13-13 13-13-13z"/><path class="solid" d="M32 27l5 5-5 5-5-5z"/></g>`,
  staples: ['lentils', 'chili', 'onion', 'garlic', 'ginger', 'turmeric', 'leafy-greens', 'coffee'],
  dishes: ['flatbread', 'stew-bowl', 'curry-bowl', 'samosa', 'porridge-bowl', 'coffee-cup'],
  mood: 'ethio',
};

/* ───────────────────────────── JM · Jamaica ───────────────────────────── */
// Madras "bandana" plaid. Rice and peas in the dutch pot with a whole scotch bonnet and thyme on top.
const jmHatchH = [8, 12, 16, 20, 24].map((y) => rect('p3', 0, y, 96, 2)).join('');
const jmHatchV = [8, 12, 16, 20, 24].map((x) => rect('p3', x, 0, 2, 96)).join('');
const JM = {
  code: 'JM', name: 'Jamaica',
  palette: {
    ink: '#4A152D', spot: '#E2472B', spot2: '#2F8F55', spot3: '#F6C02A', paper: '#FDF6E6',
    cloth: '#C9302C', pat1: '#FBF1DC', pat2: '#F2BE22', pat3: '#7A1626',
  },
  pattern: {
    w: 96, h: 96,
    art: `${jmHatchH}${jmHatchV}${rect('p3', 8, 8, 18, 18)}${rect('p3', 0, 82, 96, 2)}${rect('p3', 82, 0, 2, 96)}${rect('p2', 0, 66, 96, 3)}${rect('p2', 66, 0, 3, 96)}${rect('p1', 0, 42, 96, 2)}${rect('p1', 0, 47, 96, 2)}${rect('p1', 42, 0, 2, 96)}${rect('p1', 47, 0, 2, 96)}`,
  },
  border: {
    w: 48, h: 16,
    art: `${rect('p3', 0, 1.5, 48, 2)}${rect('p3', 0, 12.5, 48, 2)}${rect('p1', 0, 7.2, 48, 1.6)}${rect('p2', 10, 0, 3, 16)}${rect('p2', 34, 0, 3, 16)}${rect('p1', 21, 0, 1.6, 16)}${rect('p1', 24.4, 0, 1.6, 16)}${rect('p1', 45, 0, 1.6, 16)}${rect('p1', 0.4, 0, 1.6, 16)}`,
  },
  emblem: `<g class="spot3" transform="translate(2.500 2.500)"><path d="M51 37c4-1.500 10-1.500 14 0 5 1 8 5 7 10-1 6-6 8-14 8s-13-2-14-8c-1-5 2-9 7-10z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M51 37c2-2 4-3 7-3s5 1 7 3c-2-1-5 0-7 1.500-2-1.500-5-2.500-7-1.500z"/><ellipse cx="80" cy="49" rx="3.200" ry="1.700" transform="rotate(-50 80 49)"/><ellipse cx="78" cy="56" rx="3.200" ry="1.700" transform="rotate(50 78 56)"/><ellipse cx="87" cy="51" rx="3.200" ry="1.700" transform="rotate(-45 87 51)"/><ellipse cx="85" cy="59" rx="3.200" ry="1.700" transform="rotate(55 85 59)"/><ellipse cx="94" cy="54" rx="3.200" ry="1.700" transform="rotate(-40 94 54)"/><ellipse cx="92" cy="62" rx="3.200" ry="1.700" transform="rotate(60 92 62)"/><ellipse cx="101" cy="59" rx="3.200" ry="1.700" transform="rotate(-35 101 59)"/>
<path d="M61 139c15-5 31-9 48-11-11 9-27 15-44 17 15-1 30 1 44 5-16 2-33 0-48-4z"/></g>
<g class="spot" transform="translate(2 2)"><ellipse cx="40" cy="64" rx="3.400" ry="2.200" transform="rotate(-25 40 64)"/><ellipse cx="53" cy="66" rx="3.400" ry="2.200" transform="rotate(15 53 66)"/><ellipse cx="67" cy="63" rx="3.400" ry="2.200" transform="rotate(-10 67 63)"/><ellipse cx="80" cy="68" rx="3.400" ry="2.200" transform="rotate(30 80 68)"/><ellipse cx="95" cy="69" rx="3.400" ry="2.200" transform="rotate(-20 95 69)"/><ellipse cx="122" cy="143" rx="3.800" ry="2.500" transform="rotate(-25 122 143)"/><ellipse cx="133" cy="146" rx="3.800" ry="2.500" transform="rotate(15 133 146)"/><ellipse cx="143" cy="141" rx="3.800" ry="2.500" transform="rotate(-40 143 141)"/></g>
<g class="ink"><path class="solid" d="M24 74c10 12 82 12 92 0 2 6 3 12 3 18 0 15-9 28-23 34-12 4-38 4-50 0-14-6-25-19-25-34 0-6 1-12 3-18z"/><path d="M30 72c1-9 7-17 17-22M70 46c21 1 38 12 40 26"/><path d="M23 80c-7-1-11 2-11 6s4 7 10 6"/>
<path class="thin" d="M36 58l3 1M47 56l3-1M60 61l3 1M74 58l3 1M88 66l3 1M102 67l2 2M60 70l3-1M72 69l3 1M46 70l2-1"/>
<path d="M51 37c-5 1-8 5-7 10 1 6 6 8 14 8s13-2 14-8c1-5-2-9-7-10"/><path d="M51 37c2-2 4-3 7-3s5 1 7 3c-2-1-5 0-7 1.500-2-1.500-5-2.500-7-1.500z"/><path d="M58 34c0-3 1-6 4-7"/><path class="thin" d="M53 42c-1 3-1 7 0 10M63 42c1 3 1 7 0 10"/>
<path class="thin" d="M75 51c10 2 20 6 29 12"/><path class="thin" d="M86 36c-4-5 4-8 0-14M98 42c-4-5 4-8 0-13"/>
<path d="M17 140c14-1 30-1 44-1 15-5 31-9 48-11-11 9-27 15-44 17 15-1 30 1 44 5-16 2-33 0-48-4-14 0-30 1-44 1M17 140c-4 0-6 2-6 3.500s2 3.500 6 3.500"/><path class="thin" d="M11 142l-3-2M11 144h-4M11 146l-3 2"/></g>
<g class="paper" transform="rotate(10 127 104)"><path d="M113 104c0-15 6-27 14-27s14 12 14 27-6 27-14 27-14-12-14-27z"/></g>
<g class="ink" transform="rotate(10 127 104)"><path d="M113 104c0-15 6-27 14-27s14 12 14 27-6 27-14 27-14-12-14-27z"/><path class="thin" d="M119 104c0-11 4-20 8-20s8 9 8 20-4 20-8 20-8-9-8-20z"/><circle class="solid" cx="126.500" cy="104" r="3"/></g>
<g class="paper"><path d="M30 80c13 6 67 6 80 0l-1 3c-13 5-65 5-78 0z"/><path d="M28 92c0 10 5 20 13 26l2-2c-7-6-11-14-12-23z"/></g>`,
  motif: `<g class="spot" transform="translate(2.500 2.500)"><path d="M11 13h42v42H11z"/></g>
<g class="paper"><rect x="21" y="13" width="2.500" height="43"/><rect x="26" y="13" width="2.500" height="43"/><rect x="11" y="23" width="43" height="2.500"/><rect x="11" y="28" width="43" height="2.500"/><rect x="38" y="13" width="7" height="43"/><rect x="11" y="40" width="43" height="7"/></g>
<g class="spot3" transform="translate(1 1)"><rect x="38" y="13" width="6" height="42"/><rect x="11" y="40" width="42" height="6"/></g>
<g class="ink"><path d="M12 14l4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4-4 4-4-4-4 4-4-4-4 4-4-4-4 4-4-4-4 4-4-4-4-4 4-4-4-4 4-4-4-4 4-4-4-4 4-4-4-4 4-4z"/><path class="thin" d="M33 15v38M13 35h38"/></g>`,
  staples: ['scotch-bonnet', 'thyme', 'scallion', 'coconut', 'plantain', 'rice', 'beans', 'ginger'],
  dishes: ['rice-pot', 'grilled-meat', 'curry-bowl', 'empanada', 'fried-plantain', 'whole-fish'],
  mood: 'island',
};

/* ───────────────────────────── MX · Mexico ───────────────────────────── */
// Talavera tile in cobalt, cream and marigold. A clay comal of tortillas, a molcajete of guacamole, limes and chile.
const mxCorner = (cx, cy, sx, sy) =>
  dot('p3', cx, cy, 22) + dot('p2', cx, cy, 5) +
  [22.5, 67.5].map((deg) => dot('p1', cx + sx * 14 * Math.cos((deg * Math.PI) / 180), cy + sy * 14 * Math.sin((deg * Math.PI) / 180), 1.5)).join('');
const MX = {
  code: 'MX', name: 'Mexico',
  palette: {
    ink: '#1B2F7A', spot: '#E0257A', spot2: '#3A9B5C', spot3: '#F5A70F', paper: '#FDF6E2',
    cloth: '#2444A8', pat1: '#FBF2DC', pat2: '#F2A516', pat3: '#4B6BD0',
  },
  pattern: {
    w: 96, h: 96,
    art: `${mxCorner(0, 0, 1, 1)}${mxCorner(96, 0, -1, 1)}${mxCorner(0, 96, 1, -1)}${mxCorner(96, 96, -1, -1)}
<path class="p3" d="M48 44C38 34 40 18 48 10c8 8 10 24 0 34zM52 48c10-10 26-8 34 0-8 8-24 10-34 0zM48 52c10 10 8 26 0 34-8-8-10-24 0-34zM44 48c-10 10-26 8-34 0 8-8 24-10 34 0z"/>
<path class="p1" d="M48 38c-3-6-3-14 0-20 3 6 3 14 0 20zM58 48c6-3 14-3 20 0-6 3-14 3-20 0zM48 58c3 6 3 14 0 20-3-6-3-14 0-20zM38 48c-6 3-14 3-20 0 6-3 14-3 20 0z"/>
<path class="p2" d="M52 44q2-10 12-12-2 10-12 12zM44 44q-2-10-12-12 2 10 12 12zM52 52q2 10 12 12-2-10-12-12zM44 52q-2 10-12 12 2-10 12-12z"/>${dot('p1', 48, 48, 5)}${dot('p2', 48, 48, 2.5)}`,
  },
  border: {
    w: 48, h: 16,
    art: `${rect('p1', 0, 13.2, 48, 1.4)}<path class="pl" d="M1 13a7 7 0 0 1 14 0M17 13a7 7 0 0 1 14 0M33 13a7 7 0 0 1 14 0"/>${dot('p2', 8, 10.5, 2)}${dot('p2', 24, 10.5, 2)}${dot('p2', 40, 10.5, 2)}${dot('p3', 0, 3.5, 1.6)}${dot('p3', 16, 3.5, 1.6)}${dot('p3', 32, 3.5, 1.6)}${dot('p3', 48, 3.5, 1.6)}`,
  },
  emblem: `<g class="spot3" transform="translate(3 3)"><path d="M32 60c0-11 25-20 56-20s56 9 56 20v4c-4 12-28 20-56 20s-52-8-56-20z"/></g>
<g class="spot" transform="translate(3 3)"><path d="M32 61c8 13 104 13 112 0v3c-4 12-28 20-56 20s-52-8-56-20z"/><path d="M84 142c16-6 44-6 64 2-20 6-46 6-62 3-3-1-4-3-2-5z"/></g>
<g class="paper"><path d="M43 56c0-4.700 9.400-8.500 21-8.500s21 3.800 21 8.500-9.400 8.500-21 8.500-21-3.800-21-8.500zM87 54c0-4.700 9.400-8.500 21-8.500s21 3.800 21 8.500-9.400 8.500-21 8.500-21-3.800-21-8.500z"/></g>
<g class="ink"><path d="M32 60c0-11 25-20 56-20s56 9 56 20-25 20-56 20-56-9-56-20z"/><path d="M33 64c4 12 28 20 55 20s51-8 55-20"/><path class="thin" d="M43 56c0-4.700 9.400-8.500 21-8.500s21 3.800 21 8.500-9.400 8.500-21 8.500-21-3.800-21-8.500zM87 54c0-4.700 9.400-8.500 21-8.500s21 3.800 21 8.500-9.400 8.500-21 8.500-21-3.800-21-8.500z"/><circle class="solid" cx="53" cy="55" r="1.100"/><circle class="solid" cx="60" cy="51.500" r="0.900"/><circle class="solid" cx="57" cy="60" r="1"/><circle class="solid" cx="71" cy="53" r="1.100"/><circle class="solid" cx="99" cy="52" r="1.100"/><circle class="solid" cx="107" cy="49.500" r="0.900"/><circle class="solid" cx="115" cy="52" r="1"/><circle class="solid" cx="121" cy="56" r="1.100"/><circle class="solid" cx="111" cy="57" r="0.900"/></g>
<g class="paper"><path d="M65 67c0-4.700 9.400-8.500 21-8.500s21 3.800 21 8.500-9.400 8.500-21 8.500-21-3.800-21-8.500z"/></g>
<g class="spot2" transform="translate(2.500 2.500)"><path d="M16 111c4-9 14-13 26-13s22 4 26 13c-8 6-44 6-52 0z"/><path d="M92 114c0-7 5-12 12-12s12 5 12 12-5 12-12 12-12-5-12-12z"/><path d="M121 119c0-6 5-11 11-11s11 5 11 11-5 11-11 11-11-5-11-11z"/><path d="M84 142c-3-1-5-3-6-6l4-1c1 2 2 4 4 5z"/></g>
<g class="spot2" transform="translate(1.500 1.500)"><path d="M27 39c-4-1-7-4-6-9 3 0 5 1 6 3 1-2 3-3 6-3 1 5-2 8-6 9zM17 56c-4 1-8-1-9-5 2-2 5-2 7-1-1-2 0-5 2-6 3 3 3 8 0 12zM21 58c1-4 4-7 8-6 1 3 0 5-2 6 2 1 3 3 2 5-4 0-7-2-8-5z"/></g>
<g class="paper"><path d="M124.500 119c0-4 3.500-7.500 7.500-7.500s7.500 3.500 7.500 7.500-3.500 7.500-7.500 7.500-7.500-3.500-7.500-7.500z"/><circle cx="31" cy="107" r="1.800"/><circle cx="53" cy="108" r="1.800"/><circle cx="43" cy="103" r="1.600"/></g>
<g class="ink"><path class="thin" d="M65 67c0-4.700 9.400-8.500 21-8.500s21 3.800 21 8.500-9.400 8.500-21 8.500-21-3.800-21-8.500z"/><circle class="solid" cx="75" cy="66" r="1.100"/><circle class="solid" cx="82" cy="63" r="0.900"/><circle class="solid" cx="86" cy="70" r="1.100"/><circle class="solid" cx="93" cy="64" r="1"/><circle class="solid" cx="98" cy="69" r="1.100"/><path class="thin" d="M70 32c-4-5 4-8 0-14M88 28c-4-5 4-8 0-14M106 32c-4-5 4-8 0-14"/>
<path class="thin" d="M19 72c0-12 3-23 8-33M18 62c-1-3-1-5-1-7M20 60c1-2 1-2 1-2"/><path class="thin" d="M27 39c-4-1-7-4-6-9 3 0 5 1 6 3 1-2 3-3 6-3 1 5-2 8-6 9zM17 56c-4 1-8-1-9-5 2-2 5-2 7-1-1-2 0-5 2-6 3 3 3 8 0 12zM21 58c1-4 4-7 8-6 1 3 0 5-2 6 2 1 3 3 2 5-4 0-7-2-8-5z"/>
<path class="solid" d="M12 112c8 10 52 10 60 0-1 14-11 24-30 24s-29-10-30-24zM19 128l-3 14h9l3-9zM65 128l3 14h-9l-3-9zM37 135l-1 9h11l-1-9z"/><path d="M17 110c3-8 13-12 25-12s22 4 25 12"/><path d="M27 100L15 86c-2-3 0-7 4-7 3 0 5 1 6 3l9 15"/><path class="thin" d="M36 107l3 1M47 105l3-1M58 106l2 1"/>
<path d="M92 114c0-7 5-12 12-12s12 5 12 12-5 12-12 12-12-5-12-12z"/><path class="thin" d="M114 107l3-2M97 110c1-2 3-4 5-4"/>
<path d="M121 119c0-6 5-11 11-11s11 5 11 11-5 11-11 11-11-5-11-11z"/><path class="thin" d="M132 112v14M126 115.500l12 7M126 122.500l12-7"/>
<path d="M84 142c16-6 44-6 64 2-20 6-46 6-62 3-3-1-4-3-2-5zM84 142c-3-1-5-3-6-6"/><path class="thin" d="M94 142c12-3 28-3 42 0"/></g>
<g class="paper"><circle cx="24" cy="122" r="1.300"/><circle cx="33" cy="128" r="1.300"/><circle cx="44" cy="130" r="1.300"/><circle cx="54" cy="127" r="1.300"/><circle cx="61" cy="121" r="1.300"/><circle cx="39" cy="123" r="1.300"/><circle cx="49" cy="122" r="1.300"/></g>`,
  motif: `<g class="spot" transform="translate(2 2)"><path d="M32 28c-6-6-6-14 0-20 6 6 6 14 0 20zM36 32c6-6 14-6 20 0-6 6-14 6-20 0zM32 36c6 6 6 14 0 20-6-6-6-14 0-20zM28 32c-6 6-14 6-20 0 6-6 14-6 20 0z"/></g>
<g class="spot3" transform="translate(2 2)"><path d="M35 29c1-6 5-10 11-11-1 6-5 10-11 11zM29 29c-1-6-5-10-11-11 1 6 5 10 11 11zM35 35c1 6 5 10 11 11-1-6-5-10-11-11zM29 35c-1 6-5 10-11 11 1-6 5-10 11-11z"/></g>
<g class="spot2" transform="translate(1.500 1.500)"><circle cx="32" cy="32" r="4.500"/></g>
<g class="ink"><path d="M32 28c-6-6-6-14 0-20 6 6 6 14 0 20zM36 32c6-6 14-6 20 0-6 6-14 6-20 0zM32 36c6 6 6 14 0 20-6-6-6-14 0-20zM28 32c-6 6-14 6-20 0 6-6 14-6 20 0z"/><path class="thin" d="M35 29c1-6 5-10 11-11-1 6-5 10-11 11zM29 29c-1-6-5-10-11-11 1 6 5 10 11 11zM35 35c1 6 5 10 11 11-1-6-5-10-11-11zM29 35c-1 6-5 10-11 11 1-6 5-10 11-11z"/><circle class="solid" cx="32" cy="32" r="2"/><circle class="solid" cx="11" cy="11" r="1.600"/><circle class="solid" cx="53" cy="11" r="1.600"/><circle class="solid" cx="11" cy="53" r="1.600"/><circle class="solid" cx="53" cy="53" r="1.600"/></g>`,
  staples: ['corn', 'tortilla', 'chili', 'lime', 'avocado', 'tomato', 'beans', 'cilantro'],
  dishes: ['taco', 'tamale', 'soup-bowl', 'flan', 'hot-sauce', 'pitcher'],
  mood: 'ranchera',
};

/* ───────────────────────────── SV · El Salvador ───────────────────────────── */
// Añil: indigo-dyed woven stripes with stepped jaspe (ikat) zigzags. Pupusas on the comal, a jar of curtido, salsa roja.
const svZig = (cx, dir) =>
  [0, 3, 6, 9, 6, 3, 0, -3, -6, -9, -6, -3].map((dx, i) => rect('p1', cx + dir * dx - 2.5, i * 4 + 1.2, 5, 1.6)).join('');
const SV = {
  code: 'SV', name: 'El Salvador',
  palette: {
    ink: '#17395C', spot: '#C8402F', spot2: '#6FA341', spot3: '#F3C63F', paper: '#F9F5E8',
    cloth: '#1F4670', pat1: '#E6EEF2', pat2: '#F0C445', pat3: '#3A6C9E',
  },
  pattern: {
    w: 96, h: 48,
    art: `${svZig(15, 1)}${rect('p2', 33, 0, 2, 48)}${rect('p3', 40, 0, 16, 48)}${rect('p1', 43, 0, 1.5, 48)}${rect('p1', 51.5, 0, 1.5, 48)}${rect('p2', 61, 0, 2, 48)}${svZig(81, -1)}`,
  },
  border: {
    w: 48, h: 16,
    art: `${rect('p2', 0, 0.8, 48, 1.2)}${rect('p2', 0, 14, 48, 1.2)}${Array.from({ length: 16 }, (_, i) => rect('p1', i * 3, [10, 8, 6, 4, 4, 6, 8, 10][i % 8], 3, 2.4)).join('')}`,
  },
  emblem: `<g class="spot" transform="translate(3 3)"><path d="M32 116c0-10.500 25-19 56-19s56 8.500 56 19v4c-4 11-28 19-56 19s-52-8-56-19z"/><path d="M100 70c0-3.500 9-6 20-6s20 2.500 20 6-9 6-20 6-20-2.500-20-6z"/></g>
<g class="spot3" transform="translate(2.500 2.500)"><path d="M24 18h28c2 0 3 1 3 3v6H21v-6c0-2 1-3 3-3z"/><path d="M127 68l19-22c2-2 5 0 3 3l-17 21z"/></g>
<g class="spot" transform="translate(1.500 1.500)"><path d="M22 50l10 4-1 2.500-10-4zM44 44l9 5-1.500 2.500-9-5zM30 70l11-3 .800 2.500-11 3zM46 62l8 6-1.800 2.200-8-6zM22 84l10-4 1 2.500-10 4zM42 82l10 3-.800 2.500-10-3z"/></g>
<g class="spot2" transform="translate(1.500 1.500)"><path d="M20 42c5-3 10 3 15 0s8-2 10 0l-1 3c-3-2-6-1-9 1-5 3-10-3-14 0zM28 58c5-3 10 3 15 0s8-2 12 1l-1 3c-4-3-7-2-10 0-5 3-10-3-15 0zM20 76c5-3 9 2 14-1s9-1 11 1l-1 3c-3-2-6-2-9 0-5 3-10-2-14 0zM36 90c4-2 8 1 12-1s6-1 8 0l-1 3c-2-1-4-1-6 0-4 2-8-1-12 1z"/>
<path d="M96 40c2-7 8-10 15-9-2 7-8 10-15 9zM118 30c3-6 9-8 15-6-3 6-9 8-15 6z"/><ellipse cx="108" cy="24" rx="2" ry="4.500" transform="rotate(-20 108 24)"/><ellipse cx="113" cy="21" rx="2" ry="4.500" transform="rotate(5 113 21)"/><ellipse cx="103" cy="27" rx="2" ry="4.500" transform="rotate(-40 103 27)"/><ellipse cx="134" cy="14" rx="2" ry="4.500" transform="rotate(-10 134 14)"/><ellipse cx="139" cy="13" rx="2" ry="4.500" transform="rotate(15 139 13)"/><ellipse cx="144" cy="15" rx="2" ry="4.500" transform="rotate(40 144 15)"/></g>
<g class="paper"><path d="M45 112c0-4.500 8.500-8 19-8s19 3.500 19 8v3c0 4.500-8.500 8-19 8s-19-3.500-19-8zM87 108c0-4.500 8.500-8 19-8s19 3.500 19 8v3c0 4.500-8.500 8-19 8s-19-3.500-19-8z"/></g>
<g class="spot3" transform="translate(1.500 1.500)"><path d="M45 112c0-4.500 8.500-8 19-8s19 3.500 19 8v3c0 4.500-8.500 8-19 8s-19-3.500-19-8zM87 108c0-4.500 8.500-8 19-8s19 3.500 19 8v3c0 4.500-8.500 8-19 8s-19-3.500-19-8z"/></g>
<g class="spot" transform="translate(1.500 1.500)"><path d="M54 110c3-2 8-2 10 0s-1 4-5 4-7-2-5-4zM68 113c2-1 6-1 7 1s-2 3-4 3-4-3-3-4zM96 105c3-2 8-1 9 1s-2 4-5 3-6-2-4-4zM110 109c2-1 6-1 7 1s-2 3-4 3-4-3-3-4z"/></g>
<g class="ink"><path d="M32 116c0-10.500 25-19 56-19s56 8.500 56 19-25 19-56 19-56-8.500-56-19z"/><path d="M33 120c4 11 28 19 55 19s51-8 55-19"/>
<path class="thin" d="M45 112c0-4.500 8.500-8 19-8s19 3.500 19 8-8.500 8-19 8-19-3.500-19-8zM45 112v3c0 4.500 8.500 8 19 8s19-3.500 19-8v-3M87 108c0-4.500 8.500-8 19-8s19 3.500 19 8-8.500 8-19 8-19-3.500-19-8zM87 108v3c0 4.500 8.500 8 19 8s19-3.500 19-8v-3"/>
<path d="M21 27v-6c0-2 1-3 3-3h28c2 0 3 1 3 3v6M21 27h34"/><path class="thin" d="M22 22.500h32"/><path d="M23 27c0 4-7 6-7 14v46c0 5 3 8 8 8h28c5 0 8-3 8-8V41c0-8-7-10-7-14"/><path class="thin" d="M55 46v26M55 78v4"/>
<path d="M100 70c0-3.500 9-6 20-6s20 2.500 20 6-9 6-20 6-20-2.500-20-6z"/><path d="M100 70c1 11 8 19 20 19s19-8 20-19"/><path class="thin" d="M104 80c8 3 24 3 32 0"/><path d="M127 68l19-22c2-2 5 0 3 3l-17 21"/>
<path class="thin" d="M80 48c12-2 26-8 36-18 8-6 18-10 28-12"/><path class="thin" d="M96 40c2-7 8-10 15-9-2 7-8 10-15 9zM118 30c3-6 9-8 15-6-3 6-9 8-15 6z"/>
<path class="thin" d="M72 92c-4-5 4-8 0-14M84 88c-4-5 4-8 0-14"/></g>
<g class="paper"><path d="M71 125c0-4.500 8.500-8 19-8s19 3.500 19 8v3c0 4.500-8.500 8-19 8s-19-3.500-19-8z"/></g>
<g class="spot3" transform="translate(1.500 1.500)"><path d="M71 125c0-4.500 8.500-8 19-8s19 3.500 19 8v3c0 4.500-8.500 8-19 8s-19-3.500-19-8z"/></g>
<g class="spot" transform="translate(1.500 1.500)"><path d="M80 123c3-2 8-2 10 0s-1 4-5 4-7-2-5-4zM95 126c2-1 6-1 7 1s-2 3-4 3-4-3-3-4z"/></g>
<g class="ink"><path class="thin" d="M71 125c0-4.500 8.500-8 19-8s19 3.500 19 8-8.500 8-19 8-19-3.500-19-8zM71 125v3c0 4.500 8.500 8 19 8s19-3.500 19-8v-3"/></g>`,
  motif: `<g class="spot" transform="translate(2.500 2.500)"><path d="M29 8h6v6h6v6h6v6h6v12h-6v6h-6v6h-6v6h-6v-6h-6v-6h-6v-6h-6V26h6v-6h6v-6h6z"/></g>
<g class="paper"><path d="M32 23l9 9-9 9-9-9z"/></g>
<g class="spot3" transform="translate(1 1)"><path d="M32 24l8 8-8 8-8-8z"/></g>
<g class="ink"><path d="M29 8h6v6h6v6h6v6h6v12h-6v6h-6v6h-6v6h-6v-6h-6v-6h-6v-6h-6V26h6v-6h6v-6h6z"/><path class="thin" d="M32 24l8 8-8 8-8-8z"/><circle class="solid" cx="32" cy="32" r="1.800"/></g>`,
  staples: ['corn', 'beans', 'cheese', 'cabbage', 'tomato', 'plantain', 'cassava', 'coffee'],
  dishes: ['flatbread', 'pickle-jar', 'tamale', 'fried-plantain', 'soup-bowl', 'empanada'],
  mood: 'ranchera',
};

/* ───────────────────────────── BR · Brazil ───────────────────────────── */
// Azulejo: blue-and-white painted tile. Moqueca in the black clay panela, rice, lime, coconut and malagueta.
const brPetals = (cx, cy, sx, sy) =>
  [22.5, 67.5].map((deg) => {
    const a = (deg * Math.PI) / 180, ux = Math.cos(a) * sx, uy = Math.sin(a) * sy;
    const P = (r, k = 0) => `${n1(cx + r * ux - k * uy)} ${n1(cy + r * uy + k * ux)}`;
    return `M${P(9)}Q${P(17, 9)} ${P(25)}Q${P(17, -9)} ${P(9)}z`;
  }).join('');
const BR = {
  code: 'BR', name: 'Brazil',
  palette: {
    ink: '#3B1D52', spot: '#EE6B2F', spot2: '#7FB432', spot3: '#F6C833', paper: '#FAF8F0',
    cloth: '#2F5FA6', pat1: '#DEE8F1', pat2: '#1F447F', pat3: '#9DBCE6',
  },
  pattern: {
    w: 96, h: 96,
    art: `<path class="p1" fill-rule="evenodd" d="M0 0h96v96H0zM0 0h29a29 29 0 0 1-29 29z${brPetals(0, 0, 1, 1)}M96 0v29a29 29 0 0 1-29-29z${brPetals(96, 0, -1, 1)}M96 96h-29a29 29 0 0 1 29-29z${brPetals(96, 96, -1, -1)}M0 96v-29a29 29 0 0 1 29 29z${brPetals(0, 96, 1, -1)}M48 44C38 35 40 21 48 13c8 8 10 22 0 31zM52 48c9-10 23-8 31 0-8 8-22 10-31 0zM48 52c10 9 8 23 0 31-8-8-10-22 0-31zM44 48c-9 10-23 8-31 0 8-8 22-10 31 0z"/>${dot('p1', 0, 0, 6)}${dot('p1', 96, 0, 6)}${dot('p1', 0, 96, 6)}${dot('p1', 96, 96, 6)}
<path class="p3" d="M48 38c-3-5-3-12 0-18 3 6 3 13 0 18zM58 48c5-3 12-3 18 0-6 3-13 3-18 0zM48 58c3 5 3 12 0 18-3-6-3-13 0-18zM38 48c-5 3-12 3-18 0 6-3 13-3 18 0z"/>
<path class="p3" d="M37 37q-2-8-10-10 2 8 10 10zM59 37q2-8 10-10-2 8-10 10zM37 59q-2 8-10 10 2-8 10-10zM59 59q2 8 10 10-2-8-10-10z"/>${dot('p2', 48, 48, 3)}`,
  },
  border: {
    w: 48, h: 16,
    art: `${rect('p1', 0, 1, 48, 1.4)}${rect('p1', 0, 13.6, 48, 1.4)}<path class="pl" d="M-12 11c6 0 6-6 12-6s6 6 12 6 6-6 12-6 6 6 12 6 6-6 12-6 6 6 12 6"/>${dot('p3', 0, 10.5, 1.5)}${dot('p3', 24, 10.5, 1.5)}${dot('p3', 48, 10.5, 1.5)}${dot('p3', 12, 5.5, 1.5)}${dot('p3', 36, 5.5, 1.5)}`,
  },
  emblem: `<g class="spot" transform="translate(3 3)"><path d="M22 84c0-7 24-13 54-13s54 6 54 13-24 13-54 13-54-6-54-13z"/><path d="M64 135c7-1 15 3 21 10-8 1-16-2-21-6-1-2-1-3 0-4zM109 133c-7 0-14 5-18 12 8 0 15-3 19-8 1-2 0-4-1-4z"/><path d="M115 136c0-8.500 6.500-15 15-15s15 6.500 15 15-6.500 15-15 15-15-6.500-15-15z"/></g>
<g class="spot2" transform="translate(3 3)"><path d="M115 136c0-8.500 6.500-15 15-15s15 6.500 15 15-6.500 15-15 15-15-6.500-15-15z"/></g>
<g class="paper"><path d="M47 87c-1-7 5-12 12-12s12 4 11 9c-3 0-4-1-5-2-1-2-4-3-7-3s-5 2-5 4c0 1 0 3-1 4zM110 90c1-7-5-12-12-12s-12 4-11 9c3 0 4-1 5-2 1-2 4-3 7-3s5 2 5 4c0 1 0 3 1 4z"/><ellipse cx="78" cy="77" rx="6.500" ry="4"/><ellipse cx="78" cy="90" rx="6.500" ry="4"/><path d="M119 136c0-6 5-11 11-11s11 5 11 11-5 11-11 11-11-5-11-11z"/></g>
<g class="spot2" transform="translate(2.500 2.500)"><ellipse cx="78" cy="77" rx="6" ry="3.800"/><path d="M34 84c2-2 5-2 7 0-2 2-5 2-7 0zM114 82c2-2 5-2 7 0-2 2-5 2-7 0zM95 73c2-1 4-1 6 0-2 1.500-4 1.500-6 0z"/><path d="M17 138c0-6 5-11 11-11s11 5 11 11-5 11-11 11-11-5-11-11z"/><path d="M42 140c0-5.500 4.500-10 10-10s10 4.500 10 10-4.500 10-10 10-10-4.500-10-10z"/></g>
<g class="spot3" transform="translate(2.500 2.500)"><ellipse cx="78" cy="90" rx="6" ry="3.800"/><path d="M39 83L13 33c-1-3 3-6 5-3l27 49z"/><path d="M108 56c8 5 32 5 40 0-1 10-8 17-20 17s-19-7-20-17z"/></g>
<g class="paper"><ellipse cx="78" cy="77" rx="3" ry="1.800"/><ellipse cx="78" cy="90" rx="3" ry="1.800"/><path d="M45 140c0-4 3-7 7-7s7 3 7 7-3 7-7 7-7-3-7-7z"/></g>
<g class="ink"><path class="solid" d="M22 84c10 15 98 15 108 0 0 15-9 28-26 34-14 4-42 4-56 0-17-6-26-19-26-34z"/><path d="M22 84c0-7 24-13 54-13s54 6 54 13"/><path d="M22 86c-6-2-11 0-11 4s4 6 10 5M130 86c6-2 11 0 11 4s-4 6-10 5"/>
<path class="thin" d="M47 87c-1-7 5-12 12-12s12 4 11 9c-3 0-4-1-5-2-1-2-4-3-7-3s-5 2-5 4c0 1 0 3-1 4zM54 76.500l1.500 3.500M62 75.500l-1 3.500M67 78l-2.500 2.500M110 90c1-7-5-12-12-12s-12 4-11 9c3 0 4-1 5-2 1-2 4-3 7-3s5 2 5 4c0 1 0 3 1 4zM103 79.500l-1.500 3.500M95 78.500l1 3.500M90 81l2.500 2.500"/><path class="thin" d="M71.500 77c0-2.200 3-4 6.500-4s6.500 1.800 6.500 4-3 4-6.500 4-6.500-1.800-6.500-4zM71.500 90c0-2.200 3-4 6.500-4s6.500 1.800 6.500 4-3 4-6.500 4-6.500-1.800-6.500-4z"/>
<path d="M39 83L13 33c-1-3 3-6 5-3l27 49"/><path class="thin" d="M70 62c-4-5 4-8 0-14M84 58c-4-5 4-8 0-14M98 62c-4-5 4-8 0-14"/>
<path d="M108 56c0-3.500 9-6 20-6s20 2.500 20 6c-1 10-8 17-20 17s-19-7-20-17z"/><path d="M110 55c2-9 9-14 18-14s16 5 18 14"/><path class="thin" d="M108 56c8 5 32 5 40 0M120 47l2 1M129 45l2 1M136 49l2 1M125 51l2 1"/>
<path d="M17 138c0-6 5-11 11-11s11 5 11 11-5 11-11 11-11-5-11-11z"/><path class="thin" d="M37 132l3-2M21 134c1-2 3-4 5-4"/><path d="M42 140c0-5.500 4.500-10 10-10s10 4.500 10 10-4.500 10-10 10-10-4.500-10-10z"/><path class="thin" d="M52 134v12M47 137l10 6M47 143l10-6"/>
<path d="M64 135c7-1 15 3 21 10-8 1-16-2-21-6-1-2-1-3 0-4zM64 135c-2-1-3-3-3-5M109 133c-7 0-14 5-18 12 8 0 15-3 19-8 1-2 0-4-1-4zM109 133c1-2 2-3 4-4"/>
<path d="M115 136c0-8.500 6.500-15 15-15s15 6.500 15 15-6.500 15-15 15-15-6.500-15-15z"/><path class="thin" d="M119 136c0-6 5-11 11-11s11 5 11 11-5 11-11 11-11-5-11-11zM125 136c0-3 2-5 5-5s5 2 5 5-2 5-5 5-5-2-5-5z"/></g>
<g class="paper"><path d="M30 96c3 8 10 14 18 18l1-2c-7-4-13-9-16-17z"/></g>`,
  motif: `<g class="spot" transform="translate(2 2)"><path d="M32 29c-8-5-10-13-6-18 3-4 9-4 12 0 4 5 2 13-6 18zM35 32c5-8 13-10 18-6 4 3 4 9 0 12-5 4-13 2-18-6zM32 35c8 5 10 13 6 18-3 4-9 4-12 0-4-5-2-13 6-18zM29 32c-5 8-13 10-18 6-4-3-4-9 0-12 5-4 13-2 18 6z"/></g>
<g class="spot2" transform="translate(1.500 1.500)"><path d="M37 27c1-5 4-8 9-9-1 5-4 8-9 9zM27 27c-1-5-4-8-9-9 1 5 4 8 9 9zM37 37c1 5 4 8 9 9-1-5-4-8-9-9zM27 37c-1 5-4 8-9 9 1-5 4-8 9-9z"/></g>
<g class="spot3" transform="translate(1 1)"><circle cx="32" cy="32" r="3.500"/></g>
<g class="ink"><path d="M32 29c-8-5-10-13-6-18 3-4 9-4 12 0 4 5 2 13-6 18zM35 32c5-8 13-10 18-6 4 3 4 9 0 12-5 4-13 2-18-6zM32 35c8 5 10 13 6 18-3 4-9 4-12 0-4-5-2-13 6-18zM29 32c-5 8-13 10-18 6-4-3-4-9 0-12 5-4 13-2 18 6z"/><path class="thin" d="M7 17c5 0 10-5 10-10M47 7c0 5 5 10 10 10M57 47c-5 0-10 5-10 10M17 57c0-5-5-10-10-10"/><circle class="solid" cx="32" cy="32" r="1.600"/></g>`,
  staples: ['beans', 'rice', 'cassava', 'lime', 'coconut', 'shrimp', 'mango', 'coffee'],
  dishes: ['stew-bowl', 'grilled-meat', 'skewers', 'flan', 'empanada', 'smoothie'],
  mood: 'bossa',
};

/* ───────────────────────────── US · United States ───────────────────────────── */
// A farmhouse patchwork quilt: sawtooth stars and hand-quilted blocks. Skillet cornbread, a lattice pie, a blue canning jar.
const usStar = (ox, oy) =>
  `<path class="p1" d="M${ox + 14} ${oy + 14}h10l-10-10zM${ox + 24} ${oy + 14}h10v-10zM${ox + 14} ${oy + 34}h10l-10 10zM${ox + 24} ${oy + 34}h10v10zM${ox + 14} ${oy + 14}v10l-10-10zM${ox + 14} ${oy + 24}v10h-10zM${ox + 34} ${oy + 14}v10l10-10zM${ox + 34} ${oy + 24}v10h10z"/>` +
  rect('p2', ox + 14, oy + 14, 20, 20) + rect('p1', ox + 21, oy + 21, 6, 6);
const usQuilted = (ox, oy) =>
  `<path class="p3" fill-rule="evenodd" d="M${ox + 24} ${oy + 6}l18 18-18 18-18-18zM${ox + 24} ${oy + 9}l15 15-15 15-15-15z"/>` + diamond('p2', ox + 24, oy + 24, 5) + diamond('p1', ox + 24, oy + 24, 1.5);
const US = {
  code: 'US', name: 'United States',
  palette: {
    ink: '#2C2A30', spot: '#B7372C', spot2: '#5B84B1', spot3: '#F2CD60', paper: '#F9F3E3',
    cloth: '#983128', pat1: '#F6E7BC', pat2: '#4E6F96', pat3: '#7A241E',
  },
  pattern: {
    w: 96, h: 96,
    art: `${rect('p3', 0, 0, 96, 1.5)}${rect('p3', 0, 48, 96, 1.5)}${rect('p3', 0, 0, 1.5, 96)}${rect('p3', 48, 0, 1.5, 96)}${usStar(0.75, 0.75)}${usStar(48.75, 48.75)}${usQuilted(48.75, 0.75)}${usQuilted(0.75, 48.75)}`,
  },
  border: {
    w: 48, h: 16,
    art: `${[0, 12, 24, 36].map((ox, i) => `<path class="${i % 2 ? 'p2' : 'p1'}" d="M${ox + 1.5} 3.500l9 4.500-9 4.500z"/>`).join('')}${[1, 7, 13, 19, 25, 31, 37, 43].map((x) => rect('p1', x, 0.6, 3, 1) + rect('p1', x, 14.4, 3, 1)).join('')}`,
  },
  emblem: `<g class="spot3" transform="translate(3 3)"><path d="M14 112c0-7.500 20-13.500 44-13.500s44 6 44 13.500-20 13.500-44 13.500-44-6-44-13.500z"/><path d="M76 62c0-6 16-11 36-11s36 5 36 11-16 11-36 11-36-5-36-11z"/><path d="M32 14l3 3 3-5 3 5 3-3c0 7-3 10-6 10s-6-3-6-10z"/></g>
<g class="paper"><path d="M83 62c0-4.500 13-8 29-8s29 3.500 29 8-13 8-29 8-29-3.500-29-8z"/><path d="M48 105l10-3 7 4-10 4z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M83 62c0-4.500 13-8 29-8s29 3.500 29 8-13 8-29 8-29-3.500-29-8z"/><path d="M134 92c-7-3-13 2-13 10 0 8 5 13 13 13s13-5 13-13c0-8-6-13-13-10z"/><path d="M14 20l3 3 3-5 3 5 3-3c0 7-3 10-6 10s-6-3-6-10zM46 24l3 3 3-5 3 5 3-3c0 7-3 10-6 10s-6-3-6-10z"/></g>
<g class="spot2" transform="translate(2.500 2.500)"><path d="M76 63c8 9 64 9 72 0-2 10-16 17-36 17s-34-7-36-17z"/><path d="M23 58c-3 2-4 5-4 9v22c0 4 2 6 6 6h20c4 0 6-2 6-6V67c0-4-1-7-4-9z"/></g>
<g class="paper"><path d="M95 56h3.500l10 12.500h-3.500zM107 55h3.500l10 14.500h-3.500zM119 56h3.500l9 11h-3.500zM105.500 56h-3.500l-9 12h3.500zM117.500 55h-3.500l-10 14.500h3.500zM129.500 56h-3.500l-10 12.500h3.500z"/></g>
<g class="ink"><path class="solid" d="M12 112c8 16 84 16 92 0l-3 10c-8 12-78 12-86 0zM100 114l44 14c4 1 6 4 5 7s-5 4-8 3l-44-14zM58 112h44c-2 5-10 9-22 12z"/><path d="M12 112c0-8.500 21-15 46-15s46 6.500 46 15"/><path d="M13 110c-5-1-7 1-7 3s2 4 6 4"/><path class="thin" d="M15 112h43M36 101l22 11M80 101l-22 11M58 112l-21 12"/><path class="thin" d="M48 105l10-3 7 4-10 4z"/>
<path d="M76 62c0-6 16-11 36-11s36 5 36 11-16 11-36 11-36-5-36-11z"/><path d="M76 63c2 10 16 17 36 17s34-7 36-17"/><path class="thin" d="M83 62c0-4.500 13-8 29-8s29 3.500 29 8-13 8-29 8-29-3.500-29-8z"/><path class="thin" d="M100 44c-4-5 4-8 0-14M114 40c-4-5 4-8 0-14M128 44c-4-5 4-8 0-14"/>
<path d="M134 92c-7-3-13 2-13 10 0 8 5 13 13 13s13-5 13-13c0-8-6-13-13-10zM134 92c0-3 1-5 3-7"/><path class="thin" d="M126 99c1-2 2-3 4-4"/>
<path d="M24 58v-4h22v4M23 58c-3 2-4 5-4 9v22c0 4 2 6 6 6h20c4 0 6-2 6-6V67c0-4-1-7-4-9z"/><path class="thin" d="M24 56h22M46 68v16"/>
<path class="thin" d="M32 54c-2-9-6-17-11-24M35 54c0-11 1-20 3-30M38 54c3-7 8-14 13-20"/><path class="thin" d="M14 20l3 3 3-5 3 5 3-3c0 7-3 10-6 10s-6-3-6-10zM32 14l3 3 3-5 3 5 3-3c0 7-3 10-6 10s-6-3-6-10zM46 24l3 3 3-5 3 5 3-3c0 7-3 10-6 10s-6-3-6-10z"/><path class="thin" d="M33 46c-4-2-6-6-6-11 4 2 6 6 6 11zM37 44c3-3 5-7 4-12-3 3-5 7-4 12z"/></g>
<g class="paper"><ellipse cx="141" cy="133" rx="3" ry="2"/><path d="M24 118c8 6 22 9 36 9v-2c-13 0-26-3-34-8z"/></g>`,
  motif: `<g class="spot3" transform="translate(2 2)"><path d="M8 8h12v12H8zM44 8h12v12H44zM8 44h12v12H8zM44 44h12v12H44z"/></g>
<g class="spot" transform="translate(2 2)"><path d="M20 20h12L20 8zM32 20h12V8zM20 44h12L20 56zM32 44h12v12zM20 20v12L8 20zM20 32v12H8zM44 20v12l12-12zM44 32v12h12z"/></g>
<g class="spot2" transform="translate(2 2)"><path d="M20 20h24v24H20z"/></g>
<g class="ink"><path d="M8 8c16-1 32-1 48 0 1 16 1 32 0 48-16 1-32 1-48 0-1-16-1-32 0-48z"/><path class="thin" d="M20 8v12h24V8M20 56V44h24v12M8 20h12v24H8M56 20H44v24h12"/><path class="thin" d="M20 8l12 12 12-12M20 56l12-12 12 12M8 20l12 12-12 12M56 20L44 32l12 12"/><path class="solid" d="M32 27l5 5-5 5-5-5z"/></g>`,
  staples: ['corn', 'apple', 'butter', 'potato', 'egg', 'flour', 'pumpkin', 'milk'],
  dishes: ['pie', 'pancakes', 'casserole', 'burger', 'cookies', 'roast-chicken'],
  mood: 'americana',
};

export const COUNTRIES = { XX, NG, GH, ET, JM, MX, SV, BR, US };
