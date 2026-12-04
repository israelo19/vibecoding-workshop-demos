// Passed Down — boot, routing, the table top (navigation + kitchen radio).
import { loaded, injectIconCss, icon, hasIcon } from '../icons/index.js';
import { $, $$, esc, closeSlip } from './dom.js';
import { state, update, bookTitle } from './store.js';
import { applyTheme, currentTheme } from './theme.js';
import { ui } from './views/parts.js';
import { coverView, bookView, recipeView, sharedCardView } from './views/book.js';
import { editorView } from './views/editor.js';
import { weekView, listView } from './views/week.js';
import { familyView } from './views/family.js';
import { cookView } from './views/cook.js';

const ROUTES = [
  [/^\/?$/, (ctx) => (state.book.onboarded ? bookView(ctx) : coverView(ctx)), () => (state.book.onboarded ? 'book' : 'cover')],
  [/^\/cover$/, coverView, 'cover'],
  [/^\/book(?:\/([\w-]+))?$/, bookView, 'book'],
  [/^\/recipe\/([\w-]+)$/, recipeView, 'book'],
  [/^\/edit\/([\w-]+)$/, editorView, 'book'],
  [/^\/week$/, weekView, 'week'],
  [/^\/list$/, listView, 'list'],
  [/^\/family$/, familyView, 'family'],
  [/^\/cook\/([\w-]+)$/, cookView, 'cook'],
  [/^\/card\/(.+)$/, sharedCardView, 'card'],
];

const viewEl = $('#view');
let cleanup = null;
let lastPath = null;

function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function parse() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  return { path, query: new URLSearchParams(qs) };
}

function render() {
  const { path, query } = parse();
  let match = null;
  for (const [re, view, section] of ROUTES) {
    const m = re.exec(path);
    if (m) {
      match = { view, params: m.slice(1), section: typeof section === 'function' ? section() : section };
      break;
    }
  }
  if (!match) return go('#/');

  // A new book has to be set up before anything else (shared cards are the exception).
  if (!state.book.onboarded && !['cover', 'card'].includes(match.section)) return go('#/cover');

  if (cleanup) {
    try { cleanup(); } catch {}
    cleanup = null;
  }
  closeSlip();

  const ctx = { params: match.params, query, go, rerender: render };
  const out = match.view(ctx);
  const samePage = lastPath === path;
  const scrolls = samePage ? $$('.page-scroll, .drawer-list, .notepad', viewEl).map((el) => el.scrollTop) : [];

  const holder = document.createElement('div');
  holder.className = `view ${out.cls || ''}${samePage ? '' : ' is-entering'}`;
  holder.innerHTML = out.html;
  viewEl.replaceChildren(holder);
  if (out.mount) cleanup = out.mount(holder) || null;

  if (samePage) $$('.page-scroll, .drawer-list, .notepad', viewEl).forEach((el, i) => (el.scrollTop = scrolls[i] || 0));
  else window.scrollTo(0, 0);
  lastPath = path;

  document.body.dataset.section = match.section;
  document.title = `${out.title ? `${out.title} | ` : ''}${bookTitle()} | Passed Down`;
  drawNav(match.section);
}

/* ---------- the table top: brand, the four places, the radio ---------- */

function drawNav(section) {
  const nav = $('#nav');
  const places = [
    ['book', '#/book', 'book', 'The book'],
    ['week', '#/week', 'calendar', 'This week'],
    ['list', '#/list', 'basket', 'Shopping list'],
    ['family', '#/family', 'family', 'Our family'],
  ];
  const show = state.book.onboarded && section !== 'cook';
  nav.hidden = !show;
  nav.innerHTML = places
    .map(([id, href, glyph, label]) => `<a class="tag${section === id ? ' is-on' : ''}" href="${href}" ${section === id ? 'aria-current="page"' : ''}>${ui(glyph, 22)}<span>${label}</span></a>`)
    .join('');
  $('#brand').setAttribute('href', state.book.onboarded ? '#/cover' : '#/');
}

/* ---------- kitchen radio ---------- */

let radio = null;
let radioReady = null;

async function getRadio() {
  if (radio) return radio;
  if (!radioReady) {
    radioReady = import('../audio/kitchen-radio.js')
      .then((mod) => {
        radio = mod.createKitchenRadio();
        radio.setVolume(state.prefs.volume ?? 0.35);
        radio.onChange(() => drawRadio());
        return radio;
      })
      .catch(() => null);
  }
  return radioReady;
}

function moodForBook() {
  return state.prefs.mood || currentTheme().mood || 'home';
}

function drawRadio() {
  const el = $('#radio');
  const playing = !!(radio && radio.playing);
  const moods = radio?.moods || [];
  const mood = radio?.mood || moodForBook();
  const moodName = moods.find((m) => m.id === mood)?.name || '';
  const art = hasIcon('radio', 'DECOR') ? icon('radio', { height: 58, set: 'DECOR' }) : ui(playing ? 'music-on' : 'music-off', 34);
  el.classList.toggle('is-playing', playing);
  el.innerHTML = `
    <button type="button" class="radio-btn" data-act="toggle" aria-pressed="${playing}" aria-label="${playing ? 'Turn the kitchen radio off' : 'Turn the kitchen radio on'}">
      ${art}
      <span class="notes" aria-hidden="true"><i>${ui('music-on', 18)}</i><i>${ui('music-on', 14)}</i><i>${ui('music-on', 16)}</i></span>
    </button>
    <div class="radio-panel">
      <span class="typed radio-state">${playing ? esc(moodName || 'Playing') : 'Kitchen radio'}</span>
      <input type="range" min="0" max="1" step="0.01" value="${state.prefs.volume ?? 0.35}" aria-label="Radio volume" data-act="volume">
      ${moods.length > 1 ? `<button type="button" class="round quiet" data-act="next-mood" aria-label="Next station" title="Next station">${ui('forward', 16)}</button>` : ''}
    </div>`;
}

function wireRadio() {
  const el = $('#radio');
  el.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    const r = await getRadio();
    if (!r) return;
    if (t.dataset.act === 'toggle') {
      if (!r.playing) r.setMood(moodForBook());
      r.toggle();
      drawRadio();
    }
    if (t.dataset.act === 'next-mood') {
      const ids = r.moods.map((m) => m.id);
      const next = ids[(ids.indexOf(r.mood) + 1) % ids.length];
      update((s) => (s.prefs.mood = next));
      r.setMood(next);
      if (!r.playing) r.start();
      drawRadio();
    }
  });
  el.addEventListener('input', async (e) => {
    if (e.target.dataset.act !== 'volume') return;
    const v = Number(e.target.value);
    state.prefs.volume = v;
    const r = await getRadio();
    if (r) r.setVolume(v);
  });
  el.addEventListener('change', (e) => {
    if (e.target.dataset.act === 'volume') update((s) => (s.prefs.volume = Number(e.target.value)));
  });
}

/** When the book changes country the station follows, unless the cook chose one by hand. */
let themedCountry = null;
function followTheme() {
  if (themedCountry === state.book.country) return;
  themedCountry = state.book.country;
  if (state.prefs.mood) update((s) => (s.prefs.mood = null));
  if (radio && radio.playing) radio.setMood(currentTheme().mood || 'home');
  drawRadio();
}

/* ---------- boot ---------- */

async function boot() {
  injectIconCss();
  await loaded;
  applyTheme(state.book.country);
  themedCountry = state.book.country;
  wireRadio();
  drawRadio();
  window.addEventListener('hashchange', render);
  render();
  document.documentElement.classList.add('is-ready');
  new MutationObserver(followTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-country'] });
  // Warm the radio module so the first click starts instantly.
  getRadio().then(() => drawRadio());
}

boot();

// Handy for testing from the console.
window.__passedDown = { state: () => state, go, render, applyTheme };
