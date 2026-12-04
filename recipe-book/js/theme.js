// Dressing the book for where the family is from: palette, tablecloth, trim, paper.
import { sets, paperTexture, ICON_CSS } from '../icons/index.js';

const GINGHAM = `<rect class="p1" x="0" y="0" width="24" height="48" fill-opacity=".34"/><rect class="p1" x="0" y="0" width="48" height="24" fill-opacity=".34"/>`;

// Used until (or unless) icons/countries-a.js provides its own XX.
const FALLBACK_HOME = {
  code: 'XX',
  name: 'Home',
  palette: { ink: '#22314A', spot: '#E0432B', spot2: '#5FA97A', spot3: '#F2C14E', paper: '#FBF8EF', cloth: '#F6EEE0', pat1: '#E0432B', pat2: '#E0432B', pat3: '#F2C14E' },
  pattern: { w: 48, h: 48, art: GINGHAM },
  border: { w: 16, h: 16, art: `<rect class="p1" x="0" y="0" width="8" height="8"/><rect class="p1" x="8" y="8" width="8" height="8"/>` },
  emblem: null,
  motif: null,
  staples: ['tomato', 'onion', 'garlic', 'butter', 'egg', 'flour', 'lemon', 'thyme'],
  dishes: ['roast-chicken', 'soup-bowl', 'pancakes', 'bread-loaf', 'pie'],
  mood: 'home',
};

export function country(code) {
  return sets.COUNTRIES[code] || sets.COUNTRIES.XX || FALLBACK_HOME;
}

export function hasCountry(code) {
  return !!sets.COUNTRIES[code];
}

/** Home first, then the rest by name. */
export function countryList() {
  const all = { XX: FALLBACK_HOME, ...sets.COUNTRIES };
  const list = Object.entries(all).map(([code, c]) => ({ ...c, code }));
  return list.sort((a, b) => (a.code === 'XX' ? -1 : b.code === 'XX' ? 1 : String(a.name).localeCompare(String(b.name))));
}

function classCss(p) {
  return `.p1{fill:${p.pat1}}.p2{fill:${p.pat2}}.p3{fill:${p.pat3}}.pl{fill:none;stroke:${p.pat1};stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}` +
    `.ink{fill:none;stroke:${p.ink};stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}.thin{stroke-width:2}.solid{fill:${p.ink};stroke:none}` +
    `.spot{fill:${p.spot}}.spot2{fill:${p.spot2}}.spot3{fill:${p.spot3}}.paper{fill:${p.paper}}`;
}

function svgUri(svg) {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** The tablecloth: the country's pattern tile on its cloth colour, with a woven-fabric tooth. */
export function clothImage(c, scale = 1.5) {
  const p = c.palette;
  const pat = c.pattern || FALLBACK_HOME.pattern;
  const w = pat.w * scale;
  const h = pat.h * scale;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${pat.w} ${pat.h}"><style>${classCss(p)}</style><rect width="${pat.w}" height="${pat.h}" fill="${p.cloth}"/>${pat.art}</svg>`;
  return { image: svgUri(svg), size: `${w}px ${h}px` };
}

export function borderImage(c, height = 16) {
  const p = c.palette;
  const b = c.border || FALLBACK_HOME.border;
  const scale = height / b.h;
  // Trims are woven bands: drawn in the pattern inks on the cloth colour, exactly as the tablecloth is.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${b.w * scale}" height="${height}" viewBox="0 0 ${b.w} ${b.h}"><style>${classCss(p)}</style><rect width="${b.w}" height="${b.h}" fill="${p.cloth}"/>${b.art}</svg>`;
  return { image: svgUri(svg), size: `${b.w * scale}px ${height}px` };
}

/** Linen-ish weave laid over the cloth so it reads as fabric, not a flat fill. */
function weaveImage() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="6" height="6"><path d="M0 0h3v3H0zM3 3h3v3H3z" fill="#000" fill-opacity=".045"/><path d="M3 0h3v3H3zM0 3h3v3H0z" fill="#fff" fill-opacity=".05"/></svg>`;
  return svgUri(svg);
}

function combImage(p) {
  // One loop of the plastic comb binding; tiles vertically down the gutter.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="46" height="30" viewBox="0 0 46 30"><rect x="5" y="10" width="36" height="11" rx="5.500" fill="${p.paper}" stroke="${p.ink}" stroke-width="2.4"/><path d="M10 13.500h20" stroke="${p.ink}" stroke-opacity=".25" stroke-width="2" stroke-linecap="round"/><circle cx="5.500" cy="15.500" r="3.200" fill="${p.ink}" fill-opacity=".85"/><circle cx="40.500" cy="15.500" r="3.200" fill="${p.ink}" fill-opacity=".85"/></svg>`;
  return svgUri(svg);
}

function mix(hexA, hexB, t) {
  const a = hexA.replace('#', '');
  const b = hexB.replace('#', '');
  const ch = (h, i) => parseInt(h.slice(i, i + 2), 16);
  const out = [0, 2, 4].map((i) => Math.round(ch(a, i) * (1 - t) + ch(b, i) * t));
  return `#${out.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

let current = null;

export function applyTheme(code) {
  const c = country(code);
  const p = { ...FALLBACK_HOME.palette, ...c.palette };
  const root = document.documentElement;
  const set = (k, v) => root.style.setProperty(k, v);
  for (const k of ['ink', 'spot', 'spot2', 'spot3', 'paper', 'cloth', 'pat1', 'pat2', 'pat3']) set(`--${k}`, p[k]);
  const card = mix(p.paper, '#ffffff', 0.55);
  set('--card', card);
  set('--rule', mix(p.paper, p.ink, 0.16));
  set('--ink-soft', mix(p.ink, p.paper, 0.32));
  set('--ink-faint', mix(p.ink, p.paper, 0.62));
  set('--tint', mix(p.paper, p.spot, 0.12));
  set('--tint2', mix(p.paper, p.spot2, 0.2));
  set('--tint3', mix(p.paper, p.spot3, 0.3));

  const cloth = clothImage({ ...c, palette: p });
  set('--cloth-img', `${weaveImage()}, ${cloth.image}`);
  set('--cloth-size', `6px 6px, ${cloth.size}`);
  const border = borderImage({ ...c, palette: p }, 26);
  set('--trim-img', border.image);
  set('--trim-size', border.size);
  set('--paper-img', paperTexture(p.paper));
  set('--card-img', paperTexture(card, { strength: 0.75 }));
  set('--comb-img', combImage(p));
  root.dataset.country = c.code || code;
  current = { ...c, palette: p, code: c.code || code };
  return current;
}

export function currentTheme() {
  return current || applyTheme('XX');
}

/** A stand-alone SVG string for a country's emblem with its own colours baked in (for the picker). */
export function swatchStyle(c) {
  const p = { ...FALLBACK_HOME.palette, ...c.palette };
  return `--ink:${p.ink};--spot:${p.spot};--spot2:${p.spot2};--spot3:${p.spot3};--paper:${p.paper};--cloth:${p.cloth};--pat1:${p.pat1};--pat2:${p.pat2};--pat3:${p.pat3}`;
}

export function clothStyle(c) {
  const p = { ...FALLBACK_HOME.palette, ...c.palette };
  const cloth = clothImage({ ...c, palette: p }, 0.75);
  return `background-color:${p.cloth};background-image:${cloth.image};background-size:${cloth.size}`;
}

export { ICON_CSS };
