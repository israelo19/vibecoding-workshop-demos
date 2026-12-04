// Character creator panel. Built generically from the `options` object (same shape as
// APPEARANCE_OPTIONS): every key becomes a group of option tiles or colour swatches, sorted
// into tabs by name. The 3D character itself is rendered by the engine to the left.

import { h, humanize, toCssColor, isColorValue, luminance } from './dom.js';
import { icon, pictogram } from './icons.js';
import { keyHint } from './menus.js';

const TABS = [
  { id: 'body', label: 'Body', icon: 'body', re: /^(build|skin|body|height|age|shape|frame)/i },
  { id: 'hair', label: 'Hair', icon: 'hair', re: /^hair/i },
  { id: 'face', label: 'Face', icon: 'face', re: /facial|beard|brow|eye|glasses|face|mouth|nose|makeup/i },
  { id: 'tops', label: 'Tops', icon: 'top', re: /^(top|shirt|jacket|torso|outer)/i },
  { id: 'bottoms', label: 'Bottoms', icon: 'bottom', re: /^(bottom|pants|legs|trouser)/i },
  { id: 'shoes', label: 'Shoes', icon: 'shoe', re: /^(shoe|feet|foot|sock)/i },
  { id: 'extras', label: 'Extras', icon: 'extras', re: /./ },
];

const LABELS = {
  build: 'Build', skin: 'Skin tone', hairStyle: 'Hair style', hairColor: 'Hair colour', facialHair: 'Facial hair',
  top: 'Top', topColor: 'Top colour', bottom: 'Bottoms', bottomColor: 'Bottoms colour', shoes: 'Shoes', shoeColor: 'Shoe colour',
  hat: 'Hat', hatColor: 'Hat colour', glasses: 'Glasses', extra: 'Extra',
};
const labelFor = (key) => LABELS[key] || humanize(key).replace(/Color\b/, 'colour');

const optValue = (o) => (o && typeof o === 'object' ? (o.id ?? o.value ?? o.name ?? o.hex ?? o.color) : o);
const optName = (o) => (o && typeof o === 'object' ? (o.label ?? o.name ?? o.id ?? o.value) : o);

function isSwatchList(key, list) {
  if (!list.length) return false;
  if (list.every((o) => isColorValue(optValue(o)))) return true;
  return /colou?r|skin|tone/i.test(key) && list.every((o) => typeof optValue(o) === 'number');
}

const sameValue = (a, b, colour) => {
  if (colour) return toCssColor(a).toLowerCase() === toCssColor(b).toLowerCase();
  return a === b || String(a) === String(b);
};

export function createCreator(ctx) {
  let el = null, state = null;

  function emitChange() {
    ctx.emit('creator:change', { appearance: { ...state.appearance }, name: state.nameInput.value.trim() });
  }

  function select(group, index, { silent } = {}) {
    const o = group.list[index];
    if (o === undefined) return;
    group.index = index;
    state.appearance[group.key] = group.byIndex ? index : optValue(o);
    group.items.forEach((b, i) => {
      const on = i === index;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    if (group.readout) group.readout.textContent = group.swatch ? '' : humanize(optName(o));
    if (!silent) { ctx.sound('ui-select'); emitChange(); }
  }

  function buildGroup(key, list) {
    const swatch = isSwatchList(key, list);
    const cur = state.appearance[key];
    let index = list.findIndex((o) => sameValue(optValue(o), cur, swatch));
    let byIndex = false;
    if (index < 0 && Number.isInteger(cur) && cur >= 0 && cur < list.length && !swatch && typeof optValue(list[0]) !== 'number') { index = cur; byIndex = true; }
    const group = { key, list, swatch, byIndex, index, items: [], readout: null };
    const grid = h('div', { class: swatch ? 'mb-swatches' : 'mb-tiles', role: 'radiogroup', 'aria-label': labelFor(key) });
    list.forEach((o, i) => {
      let b;
      if (swatch) {
        const css = toCssColor(optValue(o));
        b = h('button', { class: 'mb-swatch' + (luminance(css) > 0.62 ? ' is-light' : ''), type: 'button', role: 'radio', title: css, 'aria-label': `${labelFor(key)} ${i + 1}` },
          h('span', { class: 'mb-swatch__tick', html: icon('check') }));
        b.style.setProperty('--c', css);
      } else {
        const name = humanize(optName(o));
        b = h('button', { class: 'mb-tile', type: 'button', role: 'radio', title: name },
          h('span', { class: 'mb-tile__pic', html: pictogram(key, String(optName(o))) }),
          h('span', { class: 'mb-tile__name', text: name }));
      }
      b.addEventListener('click', () => select(group, i));
      group.items.push(b);
      grid.appendChild(b);
    });
    group.grid = grid;
    for (const b of group.items) b._group = group;
    const section = h('section', { class: 'mb-optgroup' },
      h('header', { class: 'mb-optgroup__head' }, h('h3', { text: labelFor(key) }), (group.readout = h('span', { class: 'mb-optgroup__val' }))),
      grid);
    select(group, Math.max(0, index), { silent: true });
    if (index < 0) { group.items.forEach((b) => { b.classList.remove('is-on'); b.setAttribute('aria-checked', 'false'); }); group.readout.textContent = ''; state.appearance[key] = cur; }
    return { group, section };
  }

  function showTab(id, focus) {
    state.tab = id;
    for (const t of state.tabs) {
      const on = t.id === id;
      t.button.classList.toggle('is-on', on);
      t.button.setAttribute('aria-selected', String(on));
      t.button.tabIndex = on ? 0 : -1;
      t.page.hidden = !on;
    }
    state.body.scrollTop = 0;
    if (focus) state.tabs.find((t) => t.id === id).button.focus({ preventScroll: true });
  }

  function stepTab(d) {
    const i = state.tabs.findIndex((t) => t.id === state.tab);
    const n = state.tabs[(i + d + state.tabs.length) % state.tabs.length];
    ctx.sound('ui-move');
    showTab(n.id, true);
  }

  function randomize() {
    for (const t of state.tabs) for (const g of t.groups) {
      if (!g.list.length) continue;
      select(g, Math.floor(Math.random() * g.list.length), { silent: true });
    }
    ctx.sound('ui-select');
    emitChange();
    state.dice.classList.remove('is-roll');
    void state.dice.offsetWidth;
    state.dice.classList.add('is-roll');
  }

  function done() {
    const name = state.nameInput.value.trim() || state.fallbackName;
    const appearance = { ...state.appearance };
    ctx.sound('ui-select');
    close();
    ctx.emit('creator:done', { appearance, name });
  }

  const modal = {
    name: 'creator',
    onKey(e) {
      const inInput = document.activeElement === state.nameInput;
      if (e.code === 'Tab') {
        // keep focus inside the panel
        const f = [...el.querySelectorAll('button, input, [tabindex="0"]')].filter((n) => n.tabIndex >= 0 && n.offsetParent !== null);
        if (!f.length) return true;
        let i = f.indexOf(document.activeElement);
        i = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length;
        f[i].focus();
        return true;
      }
      if (inInput) {
        if (e.code === 'Enter' || e.code === 'Escape') { state.nameInput.blur(); state.tabs.find((t) => t.id === state.tab).button.focus(); return true; }
        return false; // typing
      }
      if (e.code === 'KeyQ' || e.code === 'BracketLeft' || e.code === 'PageUp') { stepTab(-1); return true; }
      if (e.code === 'KeyE' || e.code === 'BracketRight' || e.code === 'PageDown') { stepTab(1); return true; }
      if (document.activeElement && document.activeElement.classList.contains('mb-tab')) {
        if (e.code === 'ArrowRight' || e.code === 'ArrowDown') { stepTab(1); return true; }
        if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') { stepTab(-1); return true; }
      }
      if (e.code === 'KeyR' && !e.repeat) { randomize(); return true; }
      const group = document.activeElement && document.activeElement._group;
      if (group && e.code.startsWith('Arrow')) {
        // roving selection inside a tile / swatch grid
        const i = group.items.indexOf(document.activeElement);
        let cols = 1;
        const top0 = group.items[0].offsetTop;
        while (cols < group.items.length && group.items[cols].offsetTop === top0) cols++;
        const j = e.code === 'ArrowRight' ? i + 1 : e.code === 'ArrowLeft' ? i - 1 : e.code === 'ArrowDown' ? i + cols : i - cols;
        if (j >= 0 && j < group.items.length) { group.items[j].focus(); select(group, j); }
        return true;
      }
      return false; // Enter / Space activate the focused button natively
    },
    close: () => close(),
  };

  function close() {
    if (!el) return;
    const node = el;
    el = null;
    ctx.popModal(modal);
    node.classList.add('is-out');
    setTimeout(() => node.remove(), 280);
  }

  function show({ appearance, options, name } = {}) {
    if (el) { el.remove(); ctx.popModal(modal); el = null; }
    const opts = options && typeof options === 'object' ? options : {};
    state = { appearance: { ...(appearance || {}) }, tabs: [], tab: null, fallbackName: name || 'Newcomer' };

    // sort keys into tabs
    const buckets = new Map(TABS.map((t) => [t.id, []]));
    for (const key of Object.keys(opts)) {
      if (!Array.isArray(opts[key]) || !opts[key].length) continue;
      const tab = TABS.find((t) => t.re.test(key));
      buckets.get(tab.id).push(key);
    }

    const tablist = h('div', { class: 'mb-tabs', role: 'tablist', 'aria-label': 'Character sections' });
    const body = h('div', { class: 'mb-creator__body' });
    state.body = body;
    for (const t of TABS) {
      const keys = buckets.get(t.id);
      if (!keys.length) continue;
      const page = h('div', { class: 'mb-creator__page', role: 'tabpanel', hidden: true });
      const groups = [];
      for (const key of keys) {
        const { group, section } = buildGroup(key, opts[key]);
        groups.push(group);
        page.appendChild(section);
      }
      const button = h('button', { class: 'mb-tab', type: 'button', role: 'tab', title: t.label },
        h('span', { class: 'mb-tab__ic', html: icon(t.icon) }), h('span', { class: 'mb-tab__label', text: t.label }));
      button.addEventListener('click', () => { if (state.tab !== t.id) ctx.sound('ui-move'); showTab(t.id); });
      tablist.appendChild(button);
      body.appendChild(page);
      state.tabs.push({ ...t, button, page, groups });
    }

    const nameInput = h('input', { class: 'mb-field__input', type: 'text', maxlength: '18', spellcheck: 'false', autocomplete: 'off', placeholder: 'Your name', 'aria-label': 'Character name' });
    nameInput.value = name || '';
    nameInput.addEventListener('input', emitChange);
    state.nameInput = nameInput;
    const dice = h('span', { class: 'mb-dice__ic', html: icon('dice') });
    state.dice = dice;
    const rnd = h('button', { class: 'mb-dice', type: 'button', title: 'Randomize (R)' }, dice, h('span', { class: 'mb-dice__label', text: 'Randomize' }));
    rnd.addEventListener('click', randomize);
    const start = h('button', { class: 'mb-btn mb-btn--go', type: 'button' }, h('span', { class: 'mb-btn__label', text: 'Start in Marlow Bay' }), h('span', { class: 'mb-btn__go', html: icon('chevR') }));
    start.addEventListener('click', done);

    el = h('div', { class: 'mb-creator' },
      h('aside', { class: 'mb-creator__panel', 'aria-label': 'Character creator' },
        h('header', { class: 'mb-creator__head' },
          h('div', { class: 'mb-creator__stub' },
            h('span', { class: 'mb-creator__kicker', text: 'Marlow Bay Ferry \u00b7 Arrivals card' }),
            h('h1', { class: 'mb-creator__title', text: 'New in town' })),
          rnd,
          h('label', { class: 'mb-field' }, h('span', { class: 'mb-field__label', text: 'Name' }), nameInput)),
        tablist,
        body,
        h('footer', { class: 'mb-creator__foot' }, start),
        h('div', { class: 'mb-hints mb-creator__hints' }, keyHint(['Q', 'E'], 'Section'), keyHint(['R'], 'Randomize'), keyHint(['Tab'], 'Next field'))));
    ctx.root.appendChild(el);
    ctx.pushModal(modal);
    if (state.tabs.length) showTab(state.tabs[0].id);
    (state.tabs[0] ? state.tabs[0].button : start).focus({ preventScroll: true });
  }

  return { show, close, get open() { return !!el; } };
}
