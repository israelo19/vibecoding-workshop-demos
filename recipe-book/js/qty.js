// Quantities as a cook writes them ("1 1/2", "2–3", "½", "a pinch") — parsed, scaled and written back nicely.

const UNICODE = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875 };

function parseOne(s) {
  s = s.trim();
  if (!s) return null;
  let total = 0;
  let any = false;
  for (const part of s.split(/\s+/)) {
    if (UNICODE[part] != null) {
      total += UNICODE[part];
      any = true;
    } else if (/^\d+\/\d+$/.test(part)) {
      const [a, b] = part.split('/').map(Number);
      if (!b) return null;
      total += a / b;
      any = true;
    } else if (/^\d+[¼½¾⅓⅔⅛⅜⅝⅞]$/.test(part)) {
      total += Number(part.slice(0, -1)) + UNICODE[part.slice(-1)];
      any = true;
    } else if (/^\d*\.?\d+$/.test(part)) {
      total += Number(part);
      any = true;
    } else {
      return null;
    }
  }
  return any ? total : null;
}

/** → { lo, hi } numbers, or null when the quantity is words ("to taste"). */
export function parseQty(str) {
  const s = String(str ?? '').trim();
  if (!s) return null;
  const range = s.split(/\s*(?:–|—|-|to)\s*/);
  if (range.length === 2) {
    const lo = parseOne(range[0]);
    const hi = parseOne(range[1]);
    if (lo != null && hi != null) return { lo, hi };
  }
  const one = parseOne(s);
  return one == null ? null : { lo: one, hi: one };
}

const FRACTIONS = [
  [1 / 8, '1/8'],
  [1 / 4, '1/4'],
  [1 / 3, '1/3'],
  [3 / 8, '3/8'],
  [1 / 2, '1/2'],
  [5 / 8, '5/8'],
  [2 / 3, '2/3'],
  [3 / 4, '3/4'],
  [7 / 8, '7/8'],
];

export function formatNumber(n) {
  if (!isFinite(n) || n <= 0) return '';
  if (n >= 20) return String(Math.round(n));
  const whole = Math.floor(n + 1e-6);
  const frac = n - whole;
  if (frac < 0.06) return String(whole || (n > 0 ? '1/8' : ''));
  if (frac > 0.94) return String(whole + 1);
  let best = FRACTIONS[0];
  for (const f of FRACTIONS) if (Math.abs(f[0] - frac) < Math.abs(best[0] - frac)) best = f;
  return whole ? `${whole} ${best[1]}` : best[1];
}

export function formatQty(q) {
  if (!q) return '';
  const lo = formatNumber(q.lo);
  const hi = formatNumber(q.hi);
  return lo === hi || !hi ? lo : `${lo}–${hi}`;
}

/** Scale a written quantity; words pass through untouched. */
export function scaleQty(str, factor) {
  if (!factor || Math.abs(factor - 1) < 1e-6) return String(str ?? '');
  const q = parseQty(str);
  if (!q) return String(str ?? '');
  return formatQty({ lo: q.lo * factor, hi: q.hi * factor });
}

const UNIT_ALIASES = {
  cups: 'cup',
  tablespoons: 'tbsp',
  tablespoon: 'tbsp',
  tbsps: 'tbsp',
  teaspoons: 'tsp',
  teaspoon: 'tsp',
  tsps: 'tsp',
  pounds: 'lb',
  pound: 'lb',
  lbs: 'lb',
  ounces: 'oz',
  ounce: 'oz',
  cloves: 'clove',
  cans: 'can',
  pieces: 'piece',
  bunches: 'bunch',
  sprigs: 'sprig',
  grams: 'g',
  gram: 'g',
  kilograms: 'kg',
  liters: 'l',
  litres: 'l',
  milliliters: 'ml',
};

export function normUnit(u) {
  const s = String(u ?? '').trim().toLowerCase().replace(/\.$/, '');
  return UNIT_ALIASES[s] || s;
}

export function pluralUnit(unit, qtyStr) {
  const q = parseQty(qtyStr);
  const many = q ? q.hi > 1 : false;
  const u = String(unit ?? '').trim();
  if (!u) return '';
  const one = { cups: 'cup', cloves: 'clove', cans: 'can', pieces: 'piece', bunches: 'bunch', sprigs: 'sprig', pinches: 'pinch', slices: 'slice', sticks: 'stick', leaves: 'leaf', stalks: 'stalk', heads: 'head' };
  const plural = { cup: 'cups', clove: 'cloves', can: 'cans', piece: 'pieces', bunch: 'bunches', sprig: 'sprigs', pinch: 'pinches', slice: 'slices', stick: 'sticks', leaf: 'leaves', stalk: 'stalks', head: 'heads' };
  if (many && plural[u]) return plural[u];
  if (!many && one[u]) return one[u];
  return u;
}

/**
 * Fold a week's worth of ingredients into one shopping list.
 * @param {{ recipe: object, factor?: number }[]} uses
 * @returns {{ key, item, icon, aisle, amount, from: string[] }[]}
 */
export function mergeIngredients(uses) {
  const map = new Map();
  for (const { recipe, factor = 1 } of uses) {
    for (const ing of recipe.ingredients || []) {
      const item = String(ing.item || '').trim();
      if (!item) continue;
      const base = item.toLowerCase().replace(/\s*\(.*?\)\s*/g, ' ').replace(/,.*$/, '').trim();
      const unit = normUnit(ing.unit);
      // "onion" and "onions" are the same thing to buy; keep whichever spelling is the plural.
      const stem = base.replace(/ies$/, 'y').replace(/oes$/, 'o').replace(/([^s])s$/, '$1');
      const key = `${ing.icon || ''}|${stem}`;
      if (!map.has(key)) map.set(key, { key, item: base, icon: ing.icon, aisle: ing.aisle || 'pantry', parts: new Map(), words: [], from: [] });
      const row = map.get(key);
      if (base.length > row.item.length) row.item = base;
      const q = parseQty(ing.qty);
      if (q) {
        const cur = row.parts.get(unit) || { lo: 0, hi: 0, unit: ing.unit || '' };
        cur.lo += q.lo * factor;
        cur.hi += q.hi * factor;
        row.parts.set(unit, cur);
      } else if (ing.qty && !row.words.includes(ing.qty)) {
        row.words.push(ing.qty);
      }
      if (!row.from.includes(recipe.title)) row.from.push(recipe.title);
    }
  }
  return [...map.values()].map((row) => {
    const amounts = [...row.parts.values()].map((p) => {
      const txt = formatQty(p);
      return `${txt} ${pluralUnit(p.unit, txt)}`.trim();
    });
    return { key: row.key, item: row.item, icon: row.icon, aisle: row.aisle, amount: [...amounts, ...row.words].join(' + '), from: row.from };
  });
}
