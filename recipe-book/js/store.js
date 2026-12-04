// The book's data: one family, its people, its recipes, the week's plan and the shopping list.
// Everything lives in localStorage; nothing leaves the browser unless someone shares a card.

const KEY = 'passed-down:v1';
const listeners = new Set();

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const DAY_NAMES = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
export const RELATIONS = ['grandma', 'grandpa', 'mom', 'dad', 'auntie', 'uncle', 'sibling', 'cousin', 'friend', 'me'];
export const RELATION_LABEL = { grandma: 'Grandma', grandpa: 'Grandpa', mom: 'Mom', dad: 'Dad', auntie: 'Auntie', uncle: 'Uncle', sibling: 'Sibling', cousin: 'Cousin', friend: 'Family friend', me: 'Me' };
export const RELATION_PORTRAIT = { grandma: 'grandma-bun', grandpa: 'grandpa-cap', mom: 'mom-long', dad: 'dad-beard', auntie: 'auntie-curly', uncle: 'uncle-glasses', sibling: 'sister', cousin: 'cousin', friend: 'friend', me: 'me-chef' };
export const COURSES = ['breakfast', 'main', 'side', 'soup', 'snack', 'dessert', 'drink', 'bread', 'sauce'];
export const COURSE_LABEL = { breakfast: 'Breakfast', main: 'Mains', side: 'Sides', soup: 'Soups', snack: 'Snacks', dessert: 'Sweets', drink: 'Drinks', bread: 'Breads', sauce: 'Sauces' };
export const AISLES = ['produce', 'meat', 'seafood', 'dairy', 'bakery', 'pantry', 'spices', 'drinks', 'other'];
export const AISLE_LABEL = { produce: 'Fruit and vegetables', meat: 'Butcher', seafood: 'Fish counter', dairy: 'Dairy and eggs', bakery: 'Bakery', pantry: 'Pantry', spices: 'Spices', drinks: 'Drinks', other: 'Everything else' };
export const AISLE_ICON = { produce: 'carrot', meat: 'beef', seafood: 'fish', dairy: 'milk', bakery: 'bread', pantry: 'sack', spices: 'spice-jar', drinks: 'tea', other: 'basket' };
export const SKINS = ['#F6D7BD', '#EDBE96', '#D9A066', '#C68642', '#A9693F', '#8D5B3F', '#6B4226', '#4A2E1F'];
export const HAIRS = ['#2B2A33', '#4A342A', '#7A4A2B', '#B5803E', '#D9B36A', '#9AA0A6', '#E8E3DA', '#B1452F'];

function blank() {
  return {
    v: 1,
    book: { familyName: '', country: 'XX', onboarded: false, sample: false },
    members: [],
    recipes: [],
    plan: {}, // weekKey → { mon: [recipeId…], … }
    shopping: { checked: {}, extras: [] },
    prefs: { volume: 0.35, mood: null },
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    const data = JSON.parse(raw);
    if (!data || data.v !== 1) return blank();
    const base = blank();
    return { ...base, ...data, book: { ...base.book, ...data.book }, shopping: { ...base.shopping, ...data.shopping }, prefs: { ...base.prefs, ...data.prefs } };
  } catch {
    return blank();
  }
}

export let state = load();

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not save the book', err);
  }
  for (const fn of listeners) fn(state);
}

export function update(fn) {
  fn(state);
  save();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function resetBook() {
  state = blank();
  save();
}

export function replaceState(next) {
  state = { ...blank(), ...next, v: 1 };
  save();
}

export const uid = (prefix = 'id') => `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;

export const memberById = (id) => state.members.find((m) => m.id === id) || null;
export const recipeById = (id) => state.recipes.find((r) => r.id === id) || null;
export const recipesFrom = (memberId) => state.recipes.filter((r) => r.from === memberId);

export function bookTitle() {
  const n = (state.book.familyName || '').trim();
  return n ? `The ${n} family cookbook` : 'Our family cookbook';
}

/* ---------- sample families ---------- */

const familyCache = new Map();

export async function loadFamily(code) {
  const cc = String(code || 'XX').toLowerCase();
  if (familyCache.has(cc)) return familyCache.get(cc);
  let fam = null;
  try {
    fam = (await import(`../data/families/${cc}.js`)).default;
  } catch {
    fam = null;
  }
  if (!fam || !Array.isArray(fam.recipes) || !fam.recipes.length) {
    fam = cc === 'xx' ? null : await loadFamily('xx');
  }
  familyCache.set(cc, fam);
  return fam;
}

/** Fill the book with the sample family for a country. */
export async function useSampleFamily(code, { keepName = false } = {}) {
  const fam = await loadFamily(code);
  if (!fam) return false;
  const now = Date.now();
  update((s) => {
    s.members = fam.members.map((m) => ({ ...m }));
    s.recipes = fam.recipes.map((r, i) => ({
      ...r,
      ingredients: r.ingredients.map((x) => ({ ...x })),
      steps: [...r.steps],
      tags: [...(r.tags || [])],
      createdAt: now - i * 60000,
    }));
    s.plan = {};
    s.shopping = { checked: {}, extras: [] };
    s.book.sample = true;
    if (!keepName || !s.book.familyName) s.book.familyName = fam.family?.name || s.book.familyName;
  });
  return true;
}

/* ---------- the week ---------- */

export function weekKey(d = new Date()) {
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (date.getDay() + 6) % 7; // Monday = 0
  date.setDate(date.getDate() - dow);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function weekDates(key) {
  const [y, m, d] = key.split('-').map(Number);
  return DAYS.map((_, i) => new Date(y, m - 1, d + i));
}

export function shiftWeek(key, by) {
  const [y, m, d] = key.split('-').map(Number);
  return weekKey(new Date(y, m - 1, d + by * 7));
}

export function planFor(key) {
  const p = state.plan[key] || {};
  const out = {};
  for (const day of DAYS) out[day] = (p[day] || []).filter((id) => recipeById(id));
  return out;
}

export function addToPlan(key, day, recipeId) {
  update((s) => {
    s.plan[key] = s.plan[key] || {};
    s.plan[key][day] = s.plan[key][day] || [];
    if (!s.plan[key][day].includes(recipeId)) s.plan[key][day].push(recipeId);
  });
}

export function removeFromPlan(key, day, recipeId) {
  update((s) => {
    if (!s.plan[key] || !s.plan[key][day]) return;
    s.plan[key][day] = s.plan[key][day].filter((id) => id !== recipeId);
  });
}

export function plannedRecipes(key) {
  const p = planFor(key);
  const out = [];
  for (const day of DAYS) for (const id of p[day]) out.push({ day, recipe: recipeById(id) });
  return out;
}

/* ---------- sharing a single card ---------- */

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64) {
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeCard(recipe) {
  const member = memberById(recipe.from);
  const { createdAt, updatedAt, ...r } = recipe;
  const payload = { v: 1, country: state.book.country, family: state.book.familyName, member, recipe: r };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeCard(str) {
  try {
    const data = JSON.parse(fromBase64Url(str));
    if (!data || !data.recipe || !data.recipe.title) return null;
    return data;
  } catch {
    return null;
  }
}

/** Paste a shared card into this book. Returns the new recipe id. */
export function importCard(card) {
  const id = uid('r');
  update((s) => {
    let memberId = null;
    if (card.member) {
      const existing = s.members.find((m) => m.name === card.member.name && m.relation === card.member.relation);
      if (existing) memberId = existing.id;
      else {
        memberId = uid('m');
        s.members.push({ ...card.member, id: memberId });
      }
    }
    s.recipes.unshift({ ...card.recipe, id, from: memberId, favorite: false, createdAt: Date.now() });
    s.book.sample = false;
    s.book.onboarded = true;
  });
  return id;
}
