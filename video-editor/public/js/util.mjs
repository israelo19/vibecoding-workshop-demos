// Small DOM + formatting helpers shared by every view.

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const round = (v, step = 0.001) => Math.round(v / step) * step;
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** h('div.foo', { onclick, dataset: {…}, html }, child, …) */
export function h(spec, attrs, ...children) {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    children.unshift(attrs);
    attrs = null;
  }
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, children);
  return el;
}
function append(el, kids) {
  for (const c of kids) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** 00:12:07 — minutes : seconds : frames (hours appear only when needed). */
export function timecode(sec, fps = 30) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const total = Math.round(sec * fps);
  const f = total % fps;
  const s = Math.floor(total / fps) % 60;
  const m = Math.floor(total / fps / 60) % 60;
  const hr = Math.floor(total / fps / 3600);
  const p = (n) => String(n).padStart(2, '0');
  return (hr ? p(hr) + ':' : '') + `${p(m)}:${p(s)}:${p(f)}`;
}

/** 0:12.4 style for labels and chips. */
export function clock(sec, digits = 1) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  const whole = Math.floor(s);
  const frac = digits ? (s - whole).toFixed(digits).slice(1) : '';
  return `${m}:${String(whole).padStart(2, '0')}${frac}`;
}

/** 2.4 s / 1:05 for durations. */
export function dur(sec) {
  if (!Number.isFinite(sec)) return '–';
  if (sec < 60) return `${sec.toFixed(sec < 10 ? 1 : 0)} s`;
  const m = Math.floor(sec / 60);
  return `${m}:${String(Math.round(sec - m * 60)).padStart(2, '0')}`;
}

export function debounce(fn, ms = 150) {
  let t;
  const wrapped = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  wrapped.flush = (...a) => { clearTimeout(t); fn(...a); };
  wrapped.cancel = () => clearTimeout(t);
  return wrapped;
}

export function rafThrottle(fn) {
  let queued = false, lastArgs;
  return (...a) => {
    lastArgs = a;
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; fn(...lastArgs); });
  };
}

export class Emitter {
  constructor() { this._m = new Map(); }
  on(type, fn) {
    if (!this._m.has(type)) this._m.set(type, new Set());
    this._m.get(type).add(fn);
    return () => this._m.get(type)?.delete(fn);
  }
  emit(type, payload) {
    const set = this._m.get(type);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(payload); } catch (err) { console.error(`[emit ${type}]`, err); }
    }
  }
}

export const isTyping = (el = document.activeElement) => {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || el.isContentEditable) return true;
  if (tag === 'INPUT') return !['range', 'checkbox', 'radio', 'button', 'color', 'file'].includes(el.type);
  return tag === 'SELECT';
};

export const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const modKey = (e) => (isMac ? e.metaKey : e.ctrlKey);

/**
 * Pointer-drag helper. `onStart` may return false to refuse.
 * Movement below `threshold` px is reported as a click via `onClick`.
 */
export function drag(el, { onStart, onMove, onEnd, onClick, threshold = 3, cursor } = {}) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const sx = e.clientX, sy = e.clientY;
    let started = false, ctx;
    const move = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!started) {
        if (Math.hypot(dx, dy) < threshold) return;
        ctx = onStart ? onStart(e, ev) : {};
        if (ctx === false) { cleanup(); return; }
        started = true;
        if (cursor) document.documentElement.style.setProperty('--drag-cursor', cursor), document.documentElement.classList.add('dragging');
      }
      onMove && onMove(ev, { dx, dy, ctx, start: e });
    };
    const up = (ev) => {
      cleanup();
      if (started) onEnd && onEnd(ev, { dx: ev.clientX - sx, dy: ev.clientY - sy, ctx, start: e, cancelled: ev.type === 'pointercancel' });
      else if (ev.type === 'pointerup') onClick && onClick(ev, e);
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      document.documentElement.classList.remove('dragging');
    };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
  });
}

export function toast(message, { kind = 'info', ms = 3200 } = {}) {
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = h('div.toast', { class: `toast-${kind}`, role: 'status' }, message);
  host.append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => {
    el.classList.remove('in');
    setTimeout(() => el.remove(), 260);
  }, ms);
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function fileSize(bytes) {
  if (bytes > 1e9) return (bytes / 1e9).toFixed(1) + ' GB';
  if (bytes > 1e6) return (bytes / 1e6).toFixed(1) + ' MB';
  return Math.max(1, Math.round(bytes / 1e3)) + ' KB';
}
