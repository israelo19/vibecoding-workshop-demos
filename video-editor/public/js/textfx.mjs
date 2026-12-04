// Text overlays for the program monitor.
// This is a browser port of the exporter's rasterizer (server/text.mjs): same fonts (served from /shared/fonts),
// same layout, wrapping, decorations and animation curves, drawn onto a canvas over the picture — so a title in
// the preview lands where it will in the exported MP4. Keep the two files in step.
import { TEXT_STYLE_DEFS, TEXT_ANIM_DEFS, textBase } from '../../shared/timeline.mjs';

const FONTS = {
  'CR Display 500': 'bricolage-grotesque-latin-500-normal.woff2',
  'CR Display 600': 'bricolage-grotesque-latin-600-normal.woff2',
  'CR Display 700': 'bricolage-grotesque-latin-700-normal.woff2',
  'CR Display 800': 'bricolage-grotesque-latin-800-normal.woff2',
  'CR Serif Italic': 'instrument-serif-latin-400-italic.woff2',
  'CR Serif': 'instrument-serif-latin-400-normal.woff2',
};
let fontsPromise = null;
let fontEpoch = 0;
/** Load the overlay fonts once. Resolves when every face that could be fetched is ready. */
export function loadTextFonts() {
  if (fontsPromise) return fontsPromise;
  fontsPromise = Promise.all(Object.entries(FONTS).map(async ([family, file]) => {
    try {
      const face = new FontFace(family, `url(${new URL(`../../shared/fonts/${file}`, import.meta.url).href}) format("woff2")`);
      await face.load();
      document.fonts.add(face);
    } catch (err) {
      console.warn(`[cutting-room] overlay font ${file} did not load; falling back`, err?.message || err);
    }
  })).then(() => { fontEpoch++; layoutCache.clear(); });
  return fontsPromise;
}
export const textFontEpoch = () => fontEpoch;

const FALLBACK = '"Helvetica Neue", "Arial Unicode MS", "Apple Color Emoji", sans-serif';
function fontFor(def, px, weightOverride) {
  if (def.font === 'serif') return `${px}px "${def.italic ? 'CR Serif Italic' : 'CR Serif'}", Georgia, serif`;
  const w = weightOverride || def.weight || 700;
  const pick = w >= 750 ? 800 : w >= 650 ? 700 : w >= 550 ? 600 : 500;
  return `${px}px "CR Display ${pick}", ${FALLBACK}`;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };

function hexToRgb(hex) {
  let h = String(hex || '#ffffff').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function luminance(hex) { const [r, g, b] = hexToRgb(hex); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

let measureCtx = null;
function widthOf(str, font, trackingPx) {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = font;
  measureCtx.letterSpacing = `${trackingPx}px`;
  return measureCtx.measureText(str).width;
}

function greedyWrap(words, maxWidth, font, tracking) {
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (line && widthOf(test, font, tracking) > maxWidth) { lines.push(line); line = word; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}
function balancedWrap(paragraph, maxWidth, font, tracking) {
  const words = paragraph.split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const base = greedyWrap(words, maxWidth, font, tracking);
  if (base.length < 2) return base;
  let lo = (maxWidth / base.length) * 0.8, hi = maxWidth, best = base;
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2;
    const attempt = greedyWrap(words, mid, font, tracking);
    if (attempt.length <= base.length) { best = attempt; hi = mid; } else lo = mid;
  }
  return best;
}

export function layoutText(text, { width, height }) {
  const def = TEXT_STYLE_DEFS[text.style] || TEXT_STYLE_DEFS.title;
  const base = textBase(width, height);
  const scale = clamp(Number(text.size) || 1, 0.4, 3);
  const px = Math.max(8, Math.round(base * def.size * scale));
  const tracking = px * (def.tracking || 0);
  const position = text.position || def.defaultPosition;
  const align = position.endsWith('left') ? 'left' : position.endsWith('right') ? 'right' : 'center';
  const vAlign = position.startsWith('top') ? 'top' : position.startsWith('bottom') ? 'bottom' : 'middle';
  const marginX = Math.round(width * 0.06);
  const marginY = Math.round(base * 0.075);
  const maxWidth = Math.min(width - marginX * 2, width * def.maxWidth);
  let raw = String(text.text || '');
  if (def.uppercase) raw = raw.toUpperCase();
  const paragraphs = raw.split('\n').map((s) => s.trim()).filter((s, i, a) => s || a.length === 1);

  const color = text.color || '#ffffff';
  const accent = text.accent || '#F2C230';
  const lines = [];
  const style = text.style;

  if (style === 'lower-third') {
    paragraphs.forEach((para, i) => {
      const lpx = i === 0 ? px : Math.round(px * 0.6);
      const font = i === 0 ? fontFor(def, lpx, 700) : fontFor(def, lpx, 500);
      const tr = i === 0 ? tracking : lpx * 0.01;
      for (const str of balancedWrap(para, maxWidth, font, tr)) {
        lines.push({ str, font, px: lpx, tracking: tr, color, alpha: i === 0 ? 1 : 0.86, step: lpx * (i === 0 ? def.lineHeight : 1.3) });
      }
    });
  } else {
    const font = fontFor(def, px);
    for (const para of paragraphs) {
      for (const str of balancedWrap(para, maxWidth, font, tracking)) lines.push({ str, font, px, tracking, color, alpha: 1, step: px * def.lineHeight });
    }
  }
  for (const line of lines) line.width = widthOf(line.str, line.font, line.tracking) - (line.tracking > 0 ? line.tracking : 0);

  const textW = Math.max(1, ...lines.map((l) => l.width));
  const textH = lines.reduce((s, l) => s + l.step, 0);

  let padL = 0, padR = 0, padT = 0, padB = 0;
  if (style === 'caption') { padL = padR = px * 0.62; padT = px * 0.36; padB = px * 0.4; }
  if (style === 'kicker') { padL = padR = px * 0.85; padT = px * 0.5; padB = px * 0.5; }
  if (style === 'lower-third') { const bar = px * 0.14, gap = px * 0.42; if (align === 'right') padR = bar + gap; else padL = bar + gap; padT = padB = px * 0.08; }
  if (style === 'title') padB = px * 0.34;

  const boxW = textW + padL + padR;
  const boxH = textH + padT + padB;
  let boxX = align === 'left' ? marginX : align === 'right' ? width - marginX - boxW : (width - boxW) / 2;
  let boxY = vAlign === 'top' ? marginY : vAlign === 'bottom' ? height - marginY - boxH : (height - boxH) / 2;
  if (style === 'title' && vAlign === 'middle') boxY += px * 0.1;
  boxX = Math.round(boxX); boxY = Math.round(boxY);

  let y = boxY + padT;
  for (const line of lines) {
    const inner = textW;
    line.x = boxX + padL + (align === 'left' ? 0 : align === 'right' ? inner - line.width : (inner - line.width) / 2);
    line.top = y;
    line.baseline = y + line.step / 2 + line.px * 0.34;
    y += line.step;
  }

  const deco = [];
  if (style === 'title') {
    const rw = Math.max(px * 0.9, Math.min(textW * 0.22, px * 1.6)), rh = Math.max(3, px * 0.075);
    const rx = align === 'left' ? boxX : align === 'right' ? boxX + boxW - rw : boxX + (boxW - rw) / 2;
    deco.push({ kind: 'rect', x: rx, y: boxY + padT + textH + px * 0.14, w: rw, h: rh, r: rh / 2, fill: accent, layer: 'over' });
  } else if (style === 'caption') {
    deco.push({ kind: 'rect', x: boxX, y: boxY, w: boxW, h: boxH, r: px * 0.34, fill: 'rgba(14,14,16,0.8)', layer: 'under', hug: { padL, padR, padT, padB } });
  } else if (style === 'kicker') {
    deco.push({ kind: 'rect', x: boxX, y: boxY, w: boxW, h: boxH, r: px * 0.3, fill: accent, layer: 'under', hug: { padL, padR, padT, padB } });
    const ink = luminance(accent) > 0.55 ? '#141415' : '#ffffff';
    for (const line of lines) line.color = ink;
  } else if (style === 'lower-third') {
    const bar = px * 0.14;
    const bx = align === 'right' ? boxX + boxW - bar : boxX;
    // a soft, edgeless pool of shade behind the block so it reads on bright footage
    deco.push({ kind: 'scrim', cx: boxX + boxW / 2, cy: boxY + boxH / 2, rx: boxW * 0.62 + px * 2.2, ry: boxH * 0.75 + px * 1.3, layer: 'under' });
    deco.push({ kind: 'rect', x: bx, y: boxY, w: bar, h: boxH, r: bar / 2, fill: accent, layer: 'over' });
  }

  return {
    style, def, px, align, lines, deco, color, accent,
    box: { x: boxX, y: boxY, w: boxW, h: boxH },
    center: { x: boxX + boxW / 2, y: boxY + boxH / 2 },
    chars: lines.reduce((s, l) => s + l.str.length, 0),
  };
}

function drawDeco(ctx, d) {
  if (d.kind === 'rect') {
    ctx.fillStyle = d.fill;
    roundRect(ctx, d.x, d.y, d.w, d.h, d.r || 0);
    ctx.fill();
  } else if (d.kind === 'scrim') {
    ctx.save();
    ctx.translate(d.cx, d.cy); ctx.scale(d.rx, d.ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(0,0,0,0.32)'); g.addColorStop(0.5, 'rgba(0,0,0,0.16)'); g.addColorStop(0.8, 'rgba(0,0,0,0.04)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
}

function drawStatic(ctx, layout, { chars = Infinity, decoAlpha = 1 } = {}) {
  const { def, lines, deco, px } = layout;
  ctx.save();
  ctx.globalAlpha *= decoAlpha;
  for (const d of deco) {
    if (d.layer !== 'under') continue;
    if (d.hug && chars < layout.chars) {
      // typewriter: the plate grows with the words instead of waiting, empty, for them
      let left = chars, x0 = Infinity, x1 = -Infinity, bottom = d.y;
      for (const line of lines) {
        if (left <= 0) break;
        const str = left >= line.str.length ? line.str : line.str.slice(0, Math.floor(left));
        left -= line.str.length;
        if (!str) continue;
        x0 = Math.min(x0, line.x); x1 = Math.max(x1, line.x + widthOf(str, line.font, line.tracking));
        bottom = line.top + line.step;
      }
      if (x1 > x0) drawDeco(ctx, { ...d, x: x0 - d.hug.padL, w: x1 - x0 + d.hug.padL + d.hug.padR, h: bottom + d.hug.padB - d.y });
    } else drawDeco(ctx, d);
  }
  ctx.restore();

  let left = chars;
  for (const line of lines) {
    if (left <= 0) break;
    const str = left >= line.str.length ? line.str : line.str.slice(0, Math.max(0, Math.floor(left)));
    left -= line.str.length;
    if (!str) continue;
    ctx.save();
    ctx.font = line.font;
    ctx.letterSpacing = `${line.tracking}px`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.globalAlpha *= line.alpha;
    if (def.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.42)';
      ctx.shadowBlur = line.px * 0.32;
      ctx.shadowOffsetY = line.px * 0.035;
      ctx.fillStyle = line.color;
      ctx.fillText(str, line.x, line.baseline);
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = line.px * 0.05;
      ctx.shadowOffsetY = line.px * 0.03;
    }
    ctx.fillStyle = line.color;
    ctx.fillText(str, line.x, line.baseline);
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha *= decoAlpha;
  for (const d of deco) {
    if (d.layer !== 'over') continue;
    if (def.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = px * 0.12; ctx.shadowOffsetY = px * 0.02; }
    drawDeco(ctx, d);
  }
  ctx.restore();
}

export function animTiming(text) {
  const def = TEXT_ANIM_DEFS[text.anim] || TEXT_ANIM_DEFS.fade;
  const dur = Math.max(0.05, text.end - text.start);
  let inDur = def.in == null ? clamp(String(text.text || '').length * def.perChar, 0.25, def.maxIn) : def.in;
  let outDur = def.out;
  if (inDur + outDur > dur * 0.9) { const k = (dur * 0.9) / (inDur + outDur); inDur *= k; outDur *= k; }
  return { inDur, outDur, dur };
}

const layoutCache = new Map();
function cachedLayout(text, width, height) {
  const key = `${text.id}|${width}x${height}|${text.text}|${text.style}|${text.position}|${text.size}|${text.color}|${text.accent}`;
  let L = layoutCache.get(key);
  if (!L) {
    if (layoutCache.size > 200) layoutCache.clear();
    L = layoutText(text, { width, height });
    layoutCache.set(key, L);
  }
  return L;
}

/** Draw a text item into a frame-sized context at `localTime` seconds since its start (null = hold state). */
export function drawText(ctx, text, { width, height, localTime = null }) {
  const L = cachedLayout(text, width, height);
  const anim = text.anim || 'fade';
  let pIn = 1, pOut = 1;
  if (localTime != null && anim !== 'none') {
    const { inDur, outDur, dur } = animTiming(text);
    pIn = inDur > 0 ? clamp(localTime / inDur, 0, 1) : 1;
    pOut = outDur > 0 ? clamp((dur - localTime) / outDur, 0, 1) : 1;
  }
  ctx.save();
  let alpha = 1, chars = Infinity, decoAlpha = 1;
  const cx = L.center.x, cy = L.center.y;
  if (anim === 'fade') {
    alpha = easeOutCubic(pIn);
  } else if (anim === 'pop') {
    const s = pIn >= 1 ? 1 : 0.8 + 0.2 * easeOutBack(pIn);
    alpha = clamp(pIn * 2.5, 0, 1);
    ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy);
  } else if (anim === 'slide-up') {
    const e = easeOutCubic(pIn);
    alpha = clamp(pIn * 1.8, 0, 1);
    ctx.translate(0, (1 - e) * L.px * 0.9);
  } else if (anim === 'typewriter') {
    chars = pIn >= 1 ? Infinity : Math.floor(pIn * L.chars + 0.001);
    decoAlpha = clamp(pIn * 6, 0, 1);
  }
  if (pOut < 1) {
    alpha *= pOut * pOut * (3 - 2 * pOut);
    if (anim === 'pop') { const s = 0.96 + 0.04 * pOut; ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy); }
    if (anim === 'slide-up') ctx.translate(0, -(1 - pOut) * L.px * 0.35);
  }
  ctx.globalAlpha = clamp(alpha, 0, 1);
  if (ctx.globalAlpha > 0.003) drawStatic(ctx, L, { chars, decoAlpha });
  ctx.restore();
  return L;
}
