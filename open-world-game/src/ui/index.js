// Marlow Bay UI — DOM/SVG/canvas overlay on top of the 3D canvas.
//
//   const ui = createUI({ root: document.getElementById('ui-root'), bus });
//
// Contract (see the shared spec): blocking, showTitle, showCreator, showHUD, hideHUD, update,
// setMap, toast, banner, showDialogue, showPhone, showPause, toggleMap, radioChanged.
// Extras: hideTitle/hideCreator/hidePhone/hidePause/hideMap/closeAll, mapOpen, scale, ready,
//         resize, destroy.
// Optional inputs beyond the contract (all safe to omit):
//   showTitle({ hasSave, settings })     settings pre-fills the title's Settings panel
//   setMap({ ..., districts: [{ id, name, color }] })   display names / colours for district ids
//   state.district may be an id ("oldtown") or a display name ("Old Town")
//   showDialogue lines may be strings or { speaker, text }
//   creator options may be strings, hex strings, 0xRRGGBB numbers or { id, label } objects
//   banner() returns a Promise that resolves when the banner has left the screen
//
// Events emitted on the bus:
//   ui:new-game · ui:continue · ui:resume · ui:setting {key,value} · ui:edit-character · ui:quit
//   creator:change {appearance,name} · creator:done {appearance,name}
//   phone:start-job {id} · phone:close · map:open · map:close
//   ui:sound {name:'ui-move'|'ui-select'|'ui-back'}   (the engine plays the actual sounds)
//
// While ui.blocking is true the UI owns the keyboard. It handles keydown in the capture phase on
// window and does NOT stop propagation — the game is expected to ignore keys while ui.blocking
// (e.g. createInput(canvas, { isBlocked: () => ui.blocking })). A key that closes the last screen
// keeps ui.blocking true until that key event has finished dispatching, so the same Esc / M / Tab
// press is never seen by the game as a fresh action.
// Map convention: +X east, +Z south (north is −Z).

import { h, clamp } from './dom.js';
import { createMapRenderer } from './map.js';
import { createHUD } from './hud.js';
import { createBanners, createDialogue } from './overlays.js';
import { createTitle, createPause, DEFAULT_SETTINGS } from './menus.js';
import { createCreator } from './creator.js';
import { createPhone } from './phone.js';
import { createFullMap } from './fullmap.js';

const DESIGN_W = 1440, DESIGN_H = 900;
let cssPromise = null;

function loadStylesheet() {
  if (cssPromise) return cssPromise;
  cssPromise = new Promise((resolve) => {
    const existing = document.querySelector('link[data-mb-ui]');
    if (existing) { resolve(); return; }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./ui.css', import.meta.url).href;
    link.dataset.mbUi = '1';
    link.addEventListener('load', () => resolve());
    link.addEventListener('error', () => resolve());
    document.head.appendChild(link);
  });
  return cssPromise;
}

export function createUI({ root, bus } = {}) {
  const host = root || document.getElementById('ui-root') || document.body;
  const el = h('div', { class: 'mb-ui' });
  el.style.visibility = 'hidden'; // until the stylesheet has arrived
  host.appendChild(el);

  const emit = (evt, data) => { if (bus && typeof bus.emit === 'function') bus.emit(evt, data); };
  const sound = (name) => emit('ui:sound', { name });

  // ---- scale: the UI is authored for a 1440×900 stage and scaled uniformly to the window -------------
  let scale = 1;
  function resize() {
    const w = window.innerWidth || DESIGN_W, hgt = window.innerHeight || DESIGN_H;
    scale = clamp(Math.min(w / DESIGN_W, hgt / DESIGN_H), 0.5, 1.6);
    el.style.width = (w / scale).toFixed(2) + 'px';
    el.style.height = (hgt / scale).toFixed(2) + 'px';
    el.style.transform = scale === 1 ? '' : `scale(${scale.toFixed(4)})`;
    if (hud) hud.resize();
  }

  // ---- modal stack: whatever is on top owns the keyboard ---------------------------------------------
  const stack = [];
  let justClosed = { code: '', at: -1e9 };
  let hold = false; // true for the remainder of a key event that closed the last modal
  function syncModals() {
    el.classList.toggle('is-blocking', stack.length > 0);
    const has = (n) => stack.some((m) => m.name === n);
    hud.setFlag('has-phone', has('phone'));
    hud.setFlag('has-dialogue', has('dialogue'));
    hud.setFlag('is-dimmed', has('pause') || has('map'));
    el.dataset.modal = stack.length ? stack[stack.length - 1].name : '';
  }
  function pushModal(m) {
    const i = stack.indexOf(m);
    if (i >= 0) stack.splice(i, 1);
    stack.push(m);
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    syncModals();
  }
  function popModal(m) {
    const i = stack.indexOf(m);
    if (i >= 0) stack.splice(i, 1);
    if (!stack.length && el.contains(document.activeElement) && document.activeElement.blur) document.activeElement.blur();
    syncModals();
  }
  function onKeyDown(e) {
    if (!stack.length) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return; // browser shortcuts stay with the browser
    const before = stack.length;
    const top = stack[before - 1];
    let used = false;
    try { used = !!top.onKey(e); } catch (err) { console.error(err); }
    if (used) e.preventDefault();
    if (stack.length < before) {
      justClosed = { code: e.code, at: performance.now() };
      if (!stack.length) { hold = true; setTimeout(() => { hold = false; }, 0); }
    }
  }
  // A key that just closed a screen must not immediately reopen one through the engine's own handler.
  const bounced = (code) => justClosed.code === code && performance.now() - justClosed.at < 120;
  window.addEventListener('keydown', onKeyDown, true);

  // ---- shared context --------------------------------------------------------------------------------
  let lastState = null;
  let hud = null;
  const map = createMapRenderer();
  const ctx = {
    root: el, bus, emit, sound, map,
    settings: { ...DEFAULT_SETTINGS },
    pushModal, popModal,
    scale: () => scale,
    lastState: () => lastState,
  };

  hud = createHUD(ctx);
  const banners = createBanners(ctx);
  const dialogue = createDialogue(ctx);
  const title = createTitle(ctx);
  const pause = createPause(ctx);
  const creator = createCreator(ctx);
  const phone = createPhone(ctx);
  const fullmap = createFullMap(ctx);

  resize();
  window.addEventListener('resize', resize);

  // Stay hidden until the stylesheet and both font families are in (or 1.5 s, whichever is first),
  // so nothing ever paints unstyled or in a fallback face.
  const ready = loadStylesheet().then(() => {
    if (!document.fonts || !document.fonts.load) return undefined;
    const fonts = Promise.all([
      document.fonts.load('900 40px "Big Shoulders Display"'),
      document.fonts.load('500 16px "Barlow Semi Condensed"'),
      document.fonts.load('600 16px "Barlow Semi Condensed"'),
      document.fonts.load('700 16px "Barlow Semi Condensed"'),
    ]).catch(() => undefined);
    return Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))]);
  }).then(() => { el.style.visibility = ''; });

  const closeMenus = ({ keepDialogue = false } = {}) => {
    title.close(); pause.close(); creator.close();
    if (phone.open) phone.close();
    if (fullmap.open) fullmap.close();
    if (!keepDialogue) dialogue.close();
  };

  const ui = {
    get blocking() { return stack.length > 0 || hold; },
    get mapOpen() { return fullmap.open; },
    get scale() { return scale; },
    ready,
    el,

    showTitle(opts = {}) { closeMenus(); banners.clear(); title.show(opts); },
    hideTitle() { title.close(); },

    showCreator(opts = {}) { closeMenus(); creator.show(opts); },
    hideCreator() { creator.close(); },

    showHUD() { hud.show(); },
    hideHUD() { hud.hide(); },

    update(state) {
      if (state) lastState = state;
      hud.update(state);
      if (phone.open) phone.tick(state);
    },

    setMap(data) { map.setData(data || {}); },

    toast(text, opts = {}) { hud.toast(text, opts || {}); },
    banner(opts = {}) { return banners.banner(opts || {}); },

    showDialogue(opts = {}) {
      if (phone.open) phone.close();
      if (fullmap.open) fullmap.close();
      return dialogue.show(opts || {});
    },

    showPhone(opts = {}) {
      if (bounced('Tab')) return;
      if (fullmap.open) fullmap.close();
      phone.show(opts || {});
    },
    hidePhone() { phone.close(true); },

    showPause(opts = {}) {
      if (bounced('Escape')) return;
      if (phone.open) phone.close();
      if (fullmap.open) fullmap.close();
      pause.show(opts || {});
    },
    hidePause() { pause.close(); },

    toggleMap() {
      if (bounced('KeyM')) return;
      if (!fullmap.open && phone.open) phone.close();
      fullmap.toggle();
    },
    hideMap() { fullmap.close(); },

    radioChanged(station) { hud.radioChanged(station || null); },

    closeAll() { closeMenus(); },
    resize,
    destroy() {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', resize);
      closeMenus();
      banners.clear();
      el.remove();
    },
  };
  return ui;
}
