// Small DOM + formatting helpers shared by the Marlow Bay UI modules.

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const k in props) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v; // only ever used with our own icon markup
      else if (k === 'text') el.textContent = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  add(el, kids);
  return el;
}

export function add(el, kids) {
  for (const kid of kids) {
    if (kid == null || kid === false) continue;
    if (Array.isArray(kid)) add(el, kid);
    else el.appendChild(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

export function fmtMoney(n, { sign = false } = {}) {
  const v = Math.round(Number(n) || 0);
  const body = '$' + Math.abs(v).toLocaleString('en-US');
  if (v < 0) return '−' + body;
  return sign ? '+' + body : body;
}

export function fmtClock(hours) {
  let t = Number(hours);
  if (!Number.isFinite(t)) t = 12;
  t = ((t % 24) + 24) % 24;
  const hh = Math.floor(t);
  const mm = Math.floor((t - hh) * 60);
  return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
}

export function fmtTimer(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return m + ':' + (r < 10 ? '0' : '') + r;
}

// "hairStyle" -> "Hair Style", "hi-top_fade" -> "Hi-Top Fade", "#aabbcc" stays.
export function humanize(v) {
  if (v == null) return '';
  if (typeof v === 'object') v = v.label ?? v.name ?? v.id ?? v.value ?? '';
  let s = String(v);
  if (/^#?[0-9a-f]{6}$/i.test(s)) return s;
  s = s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_]+/g, ' ').trim();
  return s.replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
}

export function toCssColor(v) {
  if (typeof v === 'number') return '#' + (v & 0xffffff).toString(16).padStart(6, '0');
  if (v && typeof v === 'object') return toCssColor(v.hex ?? v.color ?? v.value ?? v.id);
  const s = String(v ?? '');
  if (/^[0-9a-f]{6}$/i.test(s)) return '#' + s;
  return s;
}

export function isColorValue(v) {
  if (v && typeof v === 'object') v = v.hex ?? v.color ?? v.value;
  if (typeof v === 'string') return /^#?[0-9a-f]{6}$/i.test(v) || /^#?[0-9a-f]{3}$/i.test(v) || /^(rgb|hsl)/i.test(v);
  return false;
}

export function luminance(css) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(css || '');
  if (!m) return 0.5;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

// Animates a number in a text node; returns a cancel function.
export function countUp(el, from, to, ms, fmt, done) {
  if (prefersReducedMotion() || ms <= 0) {
    el.textContent = fmt(to);
    if (done) done();
    return () => {};
  }
  let raf = 0;
  const t0 = performance.now();
  const step = (now) => {
    const t = clamp((now - t0) / ms, 0, 1);
    el.textContent = fmt(lerp(from, to, easeOutCubic(t)));
    if (t < 1) raf = requestAnimationFrame(step);
    else if (done) done();
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}
