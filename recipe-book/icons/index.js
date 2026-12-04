// Passed Down — icon runtime.
// Loads every icon module that exists (each is optional while the set is being drawn),
// and renders icons as inline SVG that is coloured entirely by CSS custom properties.

const MODULES = [
  ['ingredients', 'INGREDIENTS'],
  ['dishes', 'DISHES'],
  ['dishes', 'COURSES'],
  ['kitchen', 'KITCHEN'],
  ['ui', 'UI'],
  ['people', 'PEOPLE'],
  ['decor', 'DECOR'],
  ['countries-a', 'COUNTRIES'],
  ['countries-b', 'COUNTRIES'],
];

export const sets = {
  INGREDIENTS: {},
  DISHES: {},
  COURSES: {},
  KITCHEN: {},
  UI: {},
  PEOPLE: {},
  DECOR: {},
  COUNTRIES: {},
};

/** Non-square art: name → [width, height] of its viewBox. Everything else is 64×64. */
export const SIZES = {
  'tape-1': [96, 24],
  'tape-2': [96, 24],
  'tape-3': [96, 24],
  'ribbon-banner': [160, 48],
  doily: [160, 160],
  'herb-divider': [240, 24],
  'wheat-divider': [240, 24],
  'coffee-ring': [120, 120],
  radio: [200, 140],
  'recipe-tin': [240, 200],
  'empty-box': [240, 180],
  'empty-week': [240, 180],
  'empty-basket': [240, 180],
  envelope: [160, 120],
  cookbook: [200, 240],
};

export const loaded = (async () => {
  const seen = new Map();
  for (const [file, exportName] of MODULES) {
    try {
      if (!seen.has(file)) seen.set(file, await import(`./${file}.js`));
      const mod = seen.get(file);
      if (mod && mod[exportName]) Object.assign(sets[exportName], mod[exportName]);
    } catch (err) {
      // Module not written yet (or mid-edit) — the app falls back gracefully.
      if (!/Failed to fetch|404|Cannot find module/i.test(String(err))) console.warn(`icons/${file}.js`, err);
    }
  }
  return sets;
})();

const ORDER = ['DISHES', 'INGREDIENTS', 'KITCHEN', 'COURSES', 'PEOPLE', 'DECOR', 'UI'];

/** Find the art for a name in any set (or a specific one). */
export function findArt(name, setName) {
  if (!name) return null;
  const pools = setName ? [setName] : ORDER;
  for (const p of pools) {
    const entry = sets[p] && sets[p][name];
    if (entry) return typeof entry === 'string' ? entry : entry.art;
  }
  return null;
}

export function hasIcon(name, setName) {
  return !!findArt(name, setName);
}

// A plain fallback mark (a little covered dish) so a missing drawing never leaves a hole.
const FALLBACK = `<g class="spot" transform="translate(2.5 2.5)"><path d="M12 40c0-11 9-19 20-19s20 8 20 19z"/></g><g class="ink"><path d="M12 40c0-11 9-19 20-19s20 8 20 19"/><path d="M7 41h50"/><path d="M29 20c0-3 6-3 6 0"/><path d="M14 46c2 4 6 6 10 6h16c4 0 8-2 10-6"/></g>`;

/**
 * Render an icon as an SVG string.
 * @param {string} name
 * @param {{ size?: number, set?: string, title?: string, cls?: string, width?: number, height?: number }} [opts]
 */
export function icon(name, opts = {}) {
  const { size = 32, set, title, cls = '' } = opts;
  const art = findArt(name, set) || FALLBACK;
  const [vw, vh] = SIZES[name] || [64, 64];
  const h = opts.height ?? size;
  const w = opts.width ?? Math.round((h * vw) / vh);
  const a11y = title ? `role="img" aria-label="${escapeAttr(title)}"` : 'aria-hidden="true"';
  // Below ~30px the print grain only muddies the drawing, so small icons are rendered flat.
  const flat = (opts.flat ?? h < 30) ? ' pd-flat' : vw > 64 || vh > 64 ? ' pd-big' : '';
  return `<svg class="pd-icon${flat} ${cls}" data-icon="${escapeAttr(name)}" viewBox="0 0 ${vw} ${vh}" width="${w}" height="${h}" ${a11y} focusable="false">${art}</svg>`;
}

/** Render raw art (emblems, motifs) with an explicit viewBox. */
export function artSvg(art, { vw = 64, vh = 64, width, height, cls = '', title } = {}) {
  const a11y = title ? `role="img" aria-label="${escapeAttr(title)}"` : 'aria-hidden="true"';
  const dims = `${width ? `width="${width}"` : ''} ${height ? `height="${height}"` : ''}`;
  const big = vw > 64 || vh > 64 ? ' pd-big' : '';
  return `<svg class="pd-icon${big} ${cls}" viewBox="0 0 ${vw} ${vh}" ${dims} ${a11y} focusable="false">${art || FALLBACK}</svg>`;
}

/**
 * The CSS every page needs for the icon classes. Injected once by the app and the gallery.
 *
 * The "printed on paper" look lives here, not in the drawings: colour shapes are pressed through
 * #pd-press (edges go slightly ragged and the ink breaks up into grain so paper shows through) and
 * multiplied onto whatever stock is underneath; the line goes through #pd-line (a dry, slightly
 * wandering pen/litho line). Small icons (< 30px) skip the filters — the grain would only blur them.
 */
export const ICON_CSS = `
.pd-icon { display:inline-block; vertical-align:middle; overflow:visible; flex:none; }
.pd-icon .ink { fill:none; stroke:var(--ink); stroke-width:2.6; stroke-linecap:round; stroke-linejoin:round; filter:url(#pd-line); }
.pd-icon .ink .thin, .pd-icon .thin { stroke-width:2; }
.pd-icon .ink .solid, .pd-icon .solid { fill:var(--ink); stroke:none; }
.pd-icon .spot, .pd-icon .spot2, .pd-icon .spot3, .pd-icon .skin, .pd-icon .hair { stroke:none; filter:url(#pd-press); mix-blend-mode:multiply; }
.pd-icon .spot { fill:var(--spot); }
.pd-icon .spot2 { fill:var(--spot2); }
.pd-icon .spot3 { fill:var(--spot3); }
.pd-icon .paper { fill:var(--ground, var(--paper)); stroke:none; }
.pd-icon .skin { fill:var(--skin, var(--paper)); }
.pd-icon .hair { fill:var(--hair, var(--ink)); }
.pd-icon .p1 { fill:var(--pat1); stroke:none; }
.pd-icon .p2 { fill:var(--pat2); stroke:none; }
.pd-icon .p3 { fill:var(--pat3); stroke:none; }
.pd-icon .pl { fill:none; stroke:var(--pat1); stroke-width:2.4; stroke-linecap:round; stroke-linejoin:round; }
.pd-icon.pd-big .ink { filter:url(#pd-line-big); }
.pd-icon.pd-big .spot, .pd-icon.pd-big .spot2, .pd-icon.pd-big .spot3, .pd-icon.pd-big .skin, .pd-icon.pd-big .hair { filter:url(#pd-press-big); }
.pd-icon.pd-flat .ink, .pd-icon.pd-flat .spot, .pd-icon.pd-flat .spot2, .pd-icon.pd-flat .spot3, .pd-icon.pd-flat .skin, .pd-icon.pd-flat .hair { filter:none; }
.pd-on-dark .pd-icon .spot, .pd-on-dark .pd-icon .spot2, .pd-on-dark .pd-icon .spot3, .pd-on-dark .pd-icon .skin, .pd-on-dark .pd-icon .hair { mix-blend-mode:normal; }
`;

/** Shared SVG filters. One hidden <svg> per document; every inline icon references it. */
export const ICON_DEFS = `
<svg id="pd-icon-defs" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false">
  <defs>
    <!-- Regions are in the icon's own units (userSpaceOnUse): a bounding-box region would clip thin strokes. -->
    <filter id="pd-press" filterUnits="userSpaceOnUse" x="-8" y="-8" width="80" height="80" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="4" result="warp"/>
      <feDisplacementMap in="SourceGraphic" in2="warp" scale="2.6" xChannelSelector="R" yChannelSelector="G" result="shape"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.62" numOctaves="3" seed="9" result="fine"/>
      <feColorMatrix in="fine" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7.5 5.45" result="grain"/>
      <feComposite in="shape" in2="grain" operator="in"/>
    </filter>
    <filter id="pd-line" filterUnits="userSpaceOnUse" x="-8" y="-8" width="80" height="80" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="2" result="warp"/>
      <feDisplacementMap in="SourceGraphic" in2="warp" scale="1.5" xChannelSelector="R" yChannelSelector="G" result="shape"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="14" result="fine"/>
      <feColorMatrix in="fine" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -6 4.9" result="dry"/>
      <feComposite in="shape" in2="dry" operator="in"/>
    </filter>
    <!-- The same press for the large illustrations (up to 260 units across). -->
    <filter id="pd-press-big" filterUnits="userSpaceOnUse" x="-10" y="-10" width="280" height="270" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="4" result="warp"/>
      <feDisplacementMap in="SourceGraphic" in2="warp" scale="2.6" xChannelSelector="R" yChannelSelector="G" result="shape"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.62" numOctaves="3" seed="9" result="fine"/>
      <feColorMatrix in="fine" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7.5 5.45" result="grain"/>
      <feComposite in="shape" in2="grain" operator="in"/>
    </filter>
    <filter id="pd-line-big" filterUnits="userSpaceOnUse" x="-10" y="-10" width="280" height="270" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="2" result="warp"/>
      <feDisplacementMap in="SourceGraphic" in2="warp" scale="1.5" xChannelSelector="R" yChannelSelector="G" result="shape"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="14" result="fine"/>
      <feColorMatrix in="fine" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -6 4.9" result="dry"/>
      <feComposite in="shape" in2="dry" operator="in"/>
    </filter>
  </defs>
</svg>`;

export function injectIconCss(doc = document) {
  if (!doc.getElementById('pd-icon-css')) {
    const style = doc.createElement('style');
    style.id = 'pd-icon-css';
    style.textContent = ICON_CSS;
    doc.head.appendChild(style);
  }
  if (!doc.getElementById('pd-icon-defs') && doc.body) {
    doc.body.insertAdjacentHTML('afterbegin', ICON_DEFS);
  }
}

/**
 * A paper-stock texture as a CSS background-image value (fibres + tooth), tinted to a paper colour.
 * Usage: el.style.backgroundImage = paperTexture('#FBF8EF')
 */
export function paperTexture(hex = '#FBF8EF', { strength = 1 } = {}) {
  const a = (0.07 * strength).toFixed(3);
  const b = (0.05 * strength).toFixed(3);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320">
<filter id="t" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="5" stitchTiles="stitch"/><feColorMatrix type="matrix" values="0 0 0 0 0.25  0 0 0 0 0.2  0 0 0 0 0.12  0 0 0 ${a} 0"/></filter>
<filter id="f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.35" numOctaves="2" seed="21" stitchTiles="stitch"/><feColorMatrix type="matrix" values="0 0 0 0 0.3  0 0 0 0 0.22  0 0 0 0 0.1  0 0 0 ${b} 0"/></filter>
<rect width="320" height="320" fill="${hex}"/><rect width="320" height="320" filter="url(#f)"/><rect width="320" height="320" filter="url(#t)"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function escapeAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** Match free text ("2 ripe plum tomatoes") to an ingredient icon name. */
export function matchIngredient(text) {
  // Fold accents first ("jalapeño" → "jalapeno", "crème" → "creme") so typed diacritics still match.
  const t = ` ${String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z\s-]/g, ' ')} `;
  let best = null;
  let bestLen = 0;
  for (const [name, entry] of Object.entries(sets.INGREDIENTS)) {
    const words = [name.replace(/-/g, ' '), ...((entry && entry.words) || [])];
    for (const w of words) {
      if (!w) continue;
      if (t.includes(` ${w} `) || t.includes(` ${w}s `) || t.includes(` ${w}es `)) {
        if (w.length > bestLen) {
          best = name;
          bestLen = w.length;
        }
      }
    }
  }
  return best;
}
