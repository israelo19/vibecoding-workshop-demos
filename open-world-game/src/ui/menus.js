// Title screen and pause menu, plus the shared Settings and Controls panels.

import { h, clamp, humanize } from './dom.js';
import { icon } from './icons.js';

// ---------------------------------------------------------------------------------------------------
// Logo lockup: sun rising behind signwriter block lettering, over water, with a BAY plate.

export function logoSVG() {
  let rays = '';
  for (let i = 0; i <= 8; i++) {
    const a = (-180 + i * 22.5) * Math.PI / 180;
    const p = (r, da) => `${(300 + Math.cos(a + da) * r).toFixed(1)} ${(112 + Math.sin(a + da) * r).toFixed(1)}`;
    rays += `<path d="M${p(84, -0.085)}L${p(i % 2 ? 106 : 118, 0)}L${p(84, 0.085)}z"/>`;
  }
  let ink = '', blue = '';
  for (let o = 0; o <= 12; o += 2) ink += `<use href="#mb-logo-w" transform="translate(${o} ${o})"/>`;
  for (let o = 1.5; o <= 12; o += 1.5) blue += `<use href="#mb-logo-w" transform="translate(${o} ${o})"/>`;
  const wave = (y, x0, x1) => {
    let d = `M${x0} ${y}`;
    for (let x = x0; x < x1; x += 44) d += `q11 -11 22 0t22 0`;
    return d;
  };
  return `
<svg class="mb-logo__svg" viewBox="0 0 600 322" role="img" aria-label="Marlow Bay">
  <defs>
    <linearGradient id="mb-logo-face" gradientUnits="userSpaceOnUse" x1="0" y1="96" x2="0" y2="210">
      <stop offset="0" stop-color="#FFFBF1"/><stop offset=".57" stop-color="#FFFBF1"/>
      <stop offset=".57" stop-color="#EAD9A8"/><stop offset="1" stop-color="#EAD9A8"/>
    </linearGradient>
    <text id="mb-logo-w" x="296" y="210" text-anchor="middle" font-size="160" letter-spacing="4">MARLOW</text>
  </defs>
  <g class="mb-logo__sun">
    <g fill="#F7C531" stroke="#111C36" stroke-width="5" stroke-linejoin="round">${rays}</g>
    <circle cx="300" cy="112" r="72" fill="#F7C531" stroke="#111C36" stroke-width="6"/>
    <circle cx="300" cy="112" r="57" fill="none" stroke="#E3A53A" stroke-width="5"/>
  </g>
  <g class="mb-logo__water" fill="none" stroke-linecap="round">
    <path d="${wave(252, 26, 566)}" stroke="#111C36" stroke-width="14"/>
    <path d="${wave(252, 26, 566)}" stroke="#19A7A8" stroke-width="7"/>
    <path d="${wave(278, 48, 544)}" stroke="#111C36" stroke-width="14"/>
    <path d="${wave(278, 48, 544)}" stroke="#F6EFE2" stroke-width="7"/>
  </g>
  <g class="mb-logo__word" font-family="'Big Shoulders Display','Arial Narrow',sans-serif" font-weight="900">
    <g fill="#111C36" stroke="#111C36" stroke-width="10" stroke-linejoin="round">${ink}</g>
    <g fill="#2757C9">${blue}</g>
    <use href="#mb-logo-w" fill="url(#mb-logo-face)" stroke="#111C36" stroke-width="7" stroke-linejoin="round" paint-order="stroke fill"/>
  </g>
  <g class="mb-logo__bay">
    <rect x="207" y="232" width="186" height="76" rx="12" fill="#111C36" transform="translate(5 6)"/>
    <rect x="207" y="232" width="186" height="76" rx="12" fill="#EF6F57" stroke="#111C36" stroke-width="6"/>
    <rect x="215" y="240" width="170" height="60" rx="6" fill="none" stroke="#F6EFE2" stroke-width="2.500"/>
    <text x="301" y="293" text-anchor="middle" font-family="'Big Shoulders Display','Arial Narrow',sans-serif" font-weight="900" font-size="64" letter-spacing="12" fill="#F6EFE2" stroke="#111C36" stroke-width="5" stroke-linejoin="round" paint-order="stroke fill">BAY</text>
  </g>
</svg>`;
}

// ---------------------------------------------------------------------------------------------------
// Generic vertical menu of enamel plates

function menuList(ctx, items, onPick) {
  const el = h('nav', { class: 'mb-menu', role: 'menu' });
  const buttons = items.map((it, i) => {
    const b = h('button', { class: 'mb-btn', type: 'button', role: 'menuitem', dataset: { id: it.id } },
      h('span', { class: 'mb-btn__ic', html: icon(it.icon) }),
      h('span', { class: 'mb-btn__label', text: it.label }),
      h('span', { class: 'mb-btn__go', html: icon('chevR') }));
    b.style.setProperty('--i', i);
    b.addEventListener('click', () => { api.index = i; onPick(it, b); });
    b.addEventListener('pointermove', (e) => { if ((e.movementX || e.movementY) && document.activeElement !== b) { api.index = i; b.focus({ preventScroll: true }); ctx.sound('ui-move'); } });
    b.addEventListener('focus', () => { api.index = i; });
    el.appendChild(b);
    return b;
  });
  const api = {
    el, buttons, items, index: 0,
    focus(i = api.index) { api.index = clamp(i, 0, buttons.length - 1); buttons[api.index].focus({ preventScroll: true }); },
    move(d) { api.focus((api.index + d + buttons.length) % buttons.length); ctx.sound('ui-move'); },
    setLabel(id, text) { const b = buttons.find((x) => x.dataset.id === id); if (b) b.querySelector('.mb-btn__label').textContent = text; },
  };
  return api;
}

// ---------------------------------------------------------------------------------------------------
// Settings panel

const SETTING_DEFS = [
  { re: /^(master|mastervolume|volume|mastervol)$/i, label: 'Master volume', icon: 'volume', type: 'slider' },
  { re: /^music/i, label: 'Radio & music', icon: 'note', type: 'slider' },
  { re: /^(sfx|effects|sound)/i, label: 'Sound effects', icon: 'sfx', type: 'slider' },
  { re: /quality|graphics|detail/i, label: 'Picture quality', icon: 'quality', type: 'choice', options: ['low', 'medium', 'high'] },
  { re: /sens/i, label: 'Camera sensitivity', icon: 'camera', type: 'slider', min: 0.2, max: 2, fmt: (v) => v.toFixed(1) + '×' },
  { re: /invert/i, label: 'Invert camera Y', icon: 'invert', type: 'toggle' },
];
export const DEFAULT_SETTINGS = { master: 0.8, music: 0.7, sfx: 0.8, quality: 'high', sensitivity: 1, invertY: false };

function defFor(key, value) {
  const d = SETTING_DEFS.find((x) => x.re.test(key));
  if (d) {
    if (d.type === 'choice' && typeof value !== 'string') return null;
    return d;
  }
  if (typeof value === 'boolean') return { label: humanize(key), icon: 'gear', type: 'toggle' };
  if (typeof value === 'number') return { label: humanize(key), icon: 'gear', type: 'slider', min: 0, max: value > 1 ? Math.max(2, value * 2) : 1 };
  return null;
}

function settingsPanel(ctx, onBack) {
  const rows = [];
  const list = h('div', { class: 'mb-set__list' });
  const order = Object.keys(ctx.settings).sort((a, b) => {
    const ia = SETTING_DEFS.findIndex((x) => x.re.test(a)), ib = SETTING_DEFS.findIndex((x) => x.re.test(b));
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });

  const commit = (row, value, quiet) => {
    if (row.value === value) return;
    row.value = value;
    ctx.settings[row.key] = value;
    row.paint();
    if (!quiet) ctx.sound('ui-move');
    ctx.emit('ui:setting', { key: row.key, value });
  };

  for (const key of order) {
    const value = ctx.settings[key];
    const def = defFor(key, value);
    if (!def) continue;
    const row = { key, def, value };
    const head = h('div', { class: 'mb-set__head' }, h('span', { class: 'mb-set__ic', html: icon(def.icon) }), h('span', { class: 'mb-set__label', text: def.label }));
    let control;
    if (def.type === 'slider') {
      const min = def.min ?? 0, max = def.max ?? 1, steps = def.min != null ? 18 : 20;
      const fill = h('div', { class: 'mb-slider__fill' });
      const knob = h('div', { class: 'mb-slider__knob' });
      const track = h('div', { class: 'mb-slider__track' }, fill, knob);
      const val = h('span', { class: 'mb-slider__val' });
      control = h('div', { class: 'mb-slider' }, track, val);
      const snap = (v) => Math.round(clamp((v - min) / (max - min), 0, 1) * steps) / steps * (max - min) + min;
      row.paint = () => {
        const t = clamp((row.value - min) / (max - min), 0, 1);
        fill.style.transform = `scaleX(${t})`;
        knob.style.left = (t * 100).toFixed(1) + '%';
        val.textContent = def.fmt ? def.fmt(row.value) : String(Math.round(t * 100));
        el.setAttribute('aria-valuenow', String(+row.value.toFixed(2)));
      };
      row.adjust = (d) => commit(row, +snap(row.value + d * (max - min) / steps).toFixed(3));
      row.enter = () => {};
      const fromPointer = (e) => {
        const r = track.getBoundingClientRect();
        commit(row, +snap(min + clamp((e.clientX - r.left) / r.width, 0, 1) * (max - min)).toFixed(3), true);
      };
      track.addEventListener('pointerdown', (e) => { track.setPointerCapture(e.pointerId); fromPointer(e); el.focus({ preventScroll: true }); });
      track.addEventListener('pointermove', (e) => { if (track.hasPointerCapture(e.pointerId)) fromPointer(e); });
    } else if (def.type === 'toggle') {
      const state = h('span', { class: 'mb-switch__state' });
      const sw = h('div', { class: 'mb-switch' }, h('span', { class: 'mb-switch__knob' }));
      control = h('div', { class: 'mb-switchwrap' }, state, sw);
      row.paint = () => { sw.classList.toggle('is-on', !!row.value); state.textContent = row.value ? 'On' : 'Off'; el.setAttribute('aria-checked', String(!!row.value)); };
      row.adjust = (d) => commit(row, d > 0);
      row.enter = () => commit(row, !row.value);
      control.addEventListener('click', () => { commit(row, !row.value); el.focus({ preventScroll: true }); });
    } else {
      const opts = def.options.includes(String(value)) ? def.options : [...def.options, String(value)];
      const segs = opts.map((o) => {
        const b = h('span', { class: 'mb-seg__opt', text: humanize(o) });
        b.addEventListener('click', () => { commit(row, o); el.focus({ preventScroll: true }); });
        return b;
      });
      control = h('div', { class: 'mb-seg' }, segs);
      row.paint = () => segs.forEach((s, i) => s.classList.toggle('is-on', opts[i] === row.value));
      row.adjust = (d) => commit(row, opts[clamp(opts.indexOf(row.value) + d, 0, opts.length - 1)]);
      row.enter = () => commit(row, opts[(opts.indexOf(row.value) + 1) % opts.length]);
    }
    const el = h('div', {
      class: 'mb-set mb-set--' + def.type, tabindex: '0',
      role: def.type === 'slider' ? 'slider' : def.type === 'toggle' ? 'switch' : 'group', 'aria-label': def.label,
    }, head, control);
    if (def.type === 'slider') { el.setAttribute('aria-valuemin', String(def.min ?? 0)); el.setAttribute('aria-valuemax', String(def.max ?? 1)); }
    row.el = el;
    row.paint();
    rows.push(row);
    list.appendChild(el);
  }

  const back = h('button', { class: 'mb-btn mb-btn--small', type: 'button' }, h('span', { class: 'mb-btn__ic', html: icon('chevL') }), h('span', { class: 'mb-btn__label', text: 'Back' }));
  back.addEventListener('click', onBack);
  const el = h('section', { class: 'mb-panel mb-panel--settings' },
    h('span', { class: 'mb-rivet is-tl' }), h('span', { class: 'mb-rivet is-tr' }), h('span', { class: 'mb-rivet is-bl' }), h('span', { class: 'mb-rivet is-br' }),
    h('header', { class: 'mb-panel__head' }, h('span', { class: 'mb-panel__ic', html: icon('gear') }), h('h2', { text: 'Settings' })),
    list,
    h('footer', { class: 'mb-panel__foot' }, back, h('div', { class: 'mb-hints' }, keyHint(['←', '→'], 'Adjust'), keyHint(['Esc'], 'Back'))));

  const focusables = () => [...rows.map((r) => r.el), back];
  const indexOfFocus = () => focusables().indexOf(document.activeElement);
  return {
    el,
    focusFirst() { (rows[0] ? rows[0].el : back).focus({ preventScroll: true }); },
    onKey(e) {
      const f = focusables();
      let i = indexOfFocus();
      const row = rows[i];
      switch (e.code) {
        case 'ArrowDown': case 'KeyS': case 'Tab': {
          const d = e.code === 'Tab' && e.shiftKey ? -1 : 1;
          i = (Math.max(i, d > 0 ? -1 : 0) + d + f.length) % f.length; f[i].focus({ preventScroll: true }); ctx.sound('ui-move'); return true;
        }
        case 'ArrowUp': case 'KeyW': i = (Math.max(i, 0) - 1 + f.length) % f.length; f[i].focus({ preventScroll: true }); ctx.sound('ui-move'); return true;
        case 'ArrowLeft': case 'KeyA': if (row) row.adjust(-1); return true;
        case 'ArrowRight': case 'KeyD': if (row) row.adjust(1); return true;
        case 'Enter': case 'NumpadEnter': case 'Space': if (row) row.enter(); else onBack(); return true;
        case 'Escape': case 'Backspace': onBack(); return true;
        default: return false;
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------------
// Controls reference with drawn keycaps

export function keycap(label, cls = '') {
  const wide = String(label).length > 1;
  return h('kbd', { class: 'mb-key' + (wide ? ' is-wide' : '') + (cls ? ' ' + cls : ''), text: label });
}
export function keyHint(keys, label) {
  return h('span', { class: 'mb-hint' }, keys.map((k) => keycap(k, 'is-small')), h('span', { class: 'mb-hint__label', text: label }));
}

const CONTROLS = [
  { keys: 'wasd', label: 'Walk · steer', note: 'Arrow keys work too' },
  { keys: ['Shift'], label: 'Run' },
  { keys: ['Space'], label: 'Jump · handbrake' },
  { keys: ['F'], label: 'Get in · get out' },
  { keys: ['E'], label: 'Talk · interact' },
  { keys: ['H'], label: 'Horn' },
  { keys: ['R'], label: 'Next radio station' },
  { keys: ['C'], label: 'Change camera' },
  { keys: ['M'], label: 'Map' },
  { keys: ['Tab'], label: 'Phone · gig board' },
  { keys: ['Esc'], label: 'Pause' },
];

function controlsPanel(ctx, onBack) {
  const grid = h('div', { class: 'mb-controls' });
  for (const c of CONTROLS) {
    const caps = c.keys === 'wasd'
      ? h('span', { class: 'mb-wasd' }, keycap('W'), keycap('A'), keycap('S'), keycap('D'))
      : h('span', { class: 'mb-caps' }, c.keys.map((k) => keycap(k)));
    grid.appendChild(h('div', { class: 'mb-control' + (c.keys === 'wasd' ? ' is-tall' : '') }, caps,
      h('span', { class: 'mb-control__text' }, h('span', { class: 'mb-control__label', text: c.label }), c.note ? h('span', { class: 'mb-control__note', text: c.note }) : null)));
  }
  const back = h('button', { class: 'mb-btn mb-btn--small', type: 'button' }, h('span', { class: 'mb-btn__ic', html: icon('chevL') }), h('span', { class: 'mb-btn__label', text: 'Back' }));
  back.addEventListener('click', onBack);
  const el = h('section', { class: 'mb-panel mb-panel--controls' },
    h('span', { class: 'mb-rivet is-tl' }), h('span', { class: 'mb-rivet is-tr' }), h('span', { class: 'mb-rivet is-bl' }), h('span', { class: 'mb-rivet is-br' }),
    h('header', { class: 'mb-panel__head' }, h('span', { class: 'mb-panel__ic', html: icon('keyboard') }), h('h2', { text: 'Controls' })),
    grid,
    h('footer', { class: 'mb-panel__foot' }, back, h('div', { class: 'mb-hints' }, keyHint(['Esc'], 'Back'))));
  return {
    el,
    focusFirst() { back.focus({ preventScroll: true }); },
    onKey(e) {
      if (['Escape', 'Backspace', 'Enter', 'NumpadEnter', 'Space'].includes(e.code)) { onBack(); return true; }
      return ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code);
    },
  };
}

// ---------------------------------------------------------------------------------------------------
// Screen shell shared by title + pause

function createMenuScreen(ctx, kind) {
  let el = null, menu = null, panel = null, panelHost = null, quitArmed = false, closing = 0;

  function closePanel(silent) {
    if (!panel) return;
    panel.el.remove();
    panel = null;
    el.classList.remove('has-panel');
    if (!silent) ctx.sound('ui-back');
    menu.focus();
  }
  function openPanel(which) {
    if (panel) closePanel(true);
    panel = which === 'settings' ? settingsPanel(ctx, () => closePanel()) : controlsPanel(ctx, () => closePanel());
    panelHost.appendChild(panel.el);
    el.classList.add('has-panel');
    panel.focusFirst();
  }

  function pick(it) {
    if (it.id !== 'quit' && quitArmed) { quitArmed = false; menu.setLabel('quit', 'Quit to title'); }
    switch (it.id) {
      case 'new': ctx.sound('ui-select'); close(); ctx.emit('ui:new-game'); break;
      case 'continue': ctx.sound('ui-select'); close(); ctx.emit('ui:continue'); break;
      case 'resume': ctx.sound('ui-back'); close(); ctx.emit('ui:resume'); break;
      case 'edit': ctx.sound('ui-select'); close(); ctx.emit('ui:edit-character'); break;
      case 'quit':
        if (!quitArmed) { quitArmed = true; menu.setLabel('quit', 'Sure? Press again'); ctx.sound('ui-move'); }
        else { ctx.sound('ui-select'); close(); ctx.emit('ui:quit'); }
        break;
      case 'settings': case 'controls': ctx.sound('ui-select'); openPanel(it.id); break;
      default: break;
    }
  }

  const modal = {
    name: kind,
    onKey(e) {
      if (panel) return panel.onKey(e);
      switch (e.code) {
        case 'ArrowDown': case 'KeyS': menu.move(1); return true;
        case 'ArrowUp': case 'KeyW': menu.move(-1); return true;
        case 'Tab': menu.move(e.shiftKey ? -1 : 1); return true;
        case 'Enter': case 'NumpadEnter': case 'Space': if (!e.repeat) pick(menu.items[menu.index]); return true;
        case 'Escape': case 'KeyP':
          if (kind === 'pause' && !e.repeat) { ctx.sound('ui-back'); close(); ctx.emit('ui:resume'); }
          return true;
        default: return false;
      }
    },
    close: () => close(),
  };

  function close() {
    if (!el) return;
    const node = el;
    el = null; panel = null; quitArmed = false;
    ctx.popModal(modal);
    node.classList.add('is-out');
    clearTimeout(closing);
    closing = setTimeout(() => node.remove(), 260);
  }

  function show(opts = {}) {
    if (el) { el.remove(); ctx.popModal(modal); el = null; }
    if (opts.settings && typeof opts.settings === 'object') {
      for (const k of Object.keys(ctx.settings)) delete ctx.settings[k];
      Object.assign(ctx.settings, opts.settings);
    }
    const items = kind === 'title'
      ? [
        ...(opts.hasSave ? [{ id: 'continue', label: 'Continue', icon: 'ticket' }] : []),
        { id: 'new', label: 'New game', icon: 'play' },
        { id: 'controls', label: 'Controls', icon: 'keyboard' },
        { id: 'settings', label: 'Settings', icon: 'gear' },
      ]
      : [
        { id: 'resume', label: 'Resume', icon: 'play' },
        { id: 'settings', label: 'Settings', icon: 'gear' },
        { id: 'controls', label: 'Controls', icon: 'keyboard' },
        { id: 'edit', label: 'Edit character', icon: 'person' },
        { id: 'quit', label: 'Quit to title', icon: 'door' },
      ];
    menu = menuList(ctx, items, pick);
    panelHost = h('div', { class: 'mb-screen__panel' });
    const hints = h('div', { class: 'mb-hints mb-screen__hints' }, keyHint(['↑', '↓'], 'Choose'), keyHint(['Enter'], 'Select'), kind === 'pause' ? keyHint(['Esc'], 'Resume') : null);
    if (kind === 'title') {
      el = h('div', { class: 'mb-screen mb-title' },
        h('div', { class: 'mb-title__vignette' }),
        h('div', { class: 'mb-screen__col' },
          h('div', { class: 'mb-logo', html: logoSVG() }, h('div', { class: 'mb-logo__strap' }, h('span', { text: 'Port city' }), h('i'), h('span', { text: 'Odd jobs' }), h('i'), h('span', { text: 'Fast cars' }))),
          menu.el, hints),
        panelHost);
    } else {
      el = h('div', { class: 'mb-screen mb-pause' },
        h('div', { class: 'mb-pause__dim' }),
        h('div', { class: 'mb-screen__col' },
          h('div', { class: 'mb-pause__head' }, h('span', { class: 'mb-pause__kicker', text: 'Marlow Bay' }), h('h1', { class: 'mb-pause__title', text: 'Paused' })),
          menu.el, hints),
        panelHost);
    }
    ctx.root.appendChild(el);
    ctx.pushModal(modal);
    menu.focus(0);
  }

  return { show, close, get open() { return !!el; } };
}

export function createTitle(ctx) { return createMenuScreen(ctx, 'title'); }
export function createPause(ctx) { return createMenuScreen(ctx, 'pause'); }
