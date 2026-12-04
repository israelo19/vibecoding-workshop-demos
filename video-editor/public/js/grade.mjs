// Looks + per-clip adjust for the preview, as an SVG filter built from the shared grade math.
//
// The exporter bakes gradeColor() into a 3D LUT. Here the same parameters become three colour-filter stages:
//   1. per-channel table: exposure → contrast → gamma            (exact)
//   2. saturation matrix around luma                             (exact)
//   3. per-channel table: gain, split-toning, lift               (toning is keyed on each channel's own level
//      instead of the pixel's luma — exact for greys and mono looks, very close elsewhere)
// which is far closer to the export than chained CSS filter functions, and still cheap for the compositor.
import { gradeParams } from '../../shared/timeline.mjs';

const NS = 'http://www.w3.org/2000/svg';
const N = 17;
const clamp01 = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const fmt = (a) => a.map((v) => v.toFixed(4)).join(' ');

function stages(p) {
  const A = [];
  for (let i = 0; i < N; i++) {
    let v = i / (N - 1) + p.brightness;
    v = clamp01((v - 0.5) * p.contrast + 0.5);
    if (p.gamma !== 1) v = v ** (1 / p.gamma);
    A.push(v);
  }
  const C = [0, 1, 2].map((ch) => {
    const out = [];
    for (let i = 0; i < N; i++) {
      const v = i / (N - 1);
      const ws = (1 - v) * (1 - v), wh = v * v;
      let o = v * p.gain[ch] + p.shadows[ch] * ws * 0.6 + p.highlights[ch] * wh * 0.6;
      if (p.lift) o = p.lift + o * (1 - p.lift * 1.35);
      out.push(clamp01(o));
    }
    return out;
  });
  return { A, C, saturation: p.saturation };
}

function defsRoot() {
  let root = document.getElementById('fx-defs-root');
  if (!root) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
    svg.style.cssText = 'position:absolute;pointer-events:none';
    root = document.createElementNS(NS, 'defs');
    root.id = 'fx-defs-root';
    svg.append(root);
    document.body.append(svg);
  }
  return root;
}

function build(id) {
  const f = document.createElementNS(NS, 'filter');
  f.id = id;
  f.setAttribute('color-interpolation-filters', 'sRGB');
  f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', '1'); f.setAttribute('height', '1');
  const mk = (name) => document.createElementNS(NS, name);
  const a = mk('feComponentTransfer'), sat = mk('feColorMatrix'), c = mk('feComponentTransfer');
  sat.setAttribute('type', 'saturate');
  for (const t of [a, c]) for (const ch of ['R', 'G', 'B']) { const fn = mk('feFunc' + ch); fn.setAttribute('type', 'table'); t.append(fn); }
  f.append(a, sat, c);
  defsRoot().append(f);
  return { f, a, sat, c };
}

function write(parts, p) {
  const s = stages(p);
  [...parts.a.children].forEach((fn) => fn.setAttribute('tableValues', fmt(s.A)));
  parts.sat.setAttribute('values', String(+s.saturation.toFixed(4)));
  [...parts.c.children].forEach((fn, i) => fn.setAttribute('tableValues', fmt(s.C[i])));
}

/** A filter element that can be re-pointed at any look/adjust — one per monitor layer. */
export function createGrade(id) {
  let parts = null, key = '';
  return {
    /** → { filter: CSS `filter` value, vignette: 0..1 } */
    set(look, adjust) {
      const p = gradeParams(look, adjust);
      if (!p) return { filter: 'none', vignette: 0 };
      const k = JSON.stringify([look, adjust]);
      if (k !== key) {
        key = k;
        if (!parts) parts = build(id);
        write(parts, p);
      }
      return { filter: `url(#${id})`, vignette: p.vignette || 0 };
    },
  };
}

const fixed = new Map();
/** CSS `filter` value for a look with no adjustments (shared, built once) — for thumbnails and pickers. */
export function lookFilter(look) {
  if (fixed.has(look)) return fixed.get(look);
  const p = gradeParams(look, null);
  let value = 'none';
  if (p) {
    const id = `look-${look}`;
    write(build(id), p);
    value = `url(#${id})`;
  }
  fixed.set(look, value);
  return value;
}
