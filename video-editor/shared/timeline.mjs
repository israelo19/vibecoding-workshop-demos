// Cutting Room — shared timeline model.
// Pure, dependency-free, isomorphic: imported by the Node server and by the browser (/shared/timeline.mjs).
//
//   createProject()                      → a fresh empty project
//   applyOp(project, op, args)           → { project, result }   (validates, throws helpful Errors, never mutates input)
//   clipDuration(clip)                   → seconds on the timeline
//   clipStarts(project)                  → [seconds…] timeline start of each clip
//   timelineDuration(project)            → seconds
//   resolveAt(project, time)             → what is on screen / audible at a timeline time
//   LOOKS, TRANSITIONS, TEXT_STYLES, ASPECTS, LOOK_DEFS, TEXT_STYLE_DEFS, MUSIC …

// ───────────────────────────────────────────────────────────── constants

export const LOOKS = ['none', 'warm', 'cool', 'vivid', 'film', 'mono', 'noir', 'golden', 'teal-shadow', 'faded'];
export const TRANSITIONS = ['cut', 'fade', 'dissolve', 'wipe-left', 'wipe-right', 'slide-up', 'slide-left', 'zoom-in', 'flash'];
export const TEXT_STYLES = ['title', 'subtitle', 'caption', 'lower-third', 'kicker'];
export const TEXT_POSITIONS = ['center', 'top', 'bottom', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
export const TEXT_ANIMS = ['fade', 'pop', 'slide-up', 'typewriter', 'none'];
export const FITS = ['cover', 'contain'];
export const FPS_OPTIONS = [24, 25, 30, 60];

export const ASPECTS = {
  '16:9': { width: 1920, height: 1080, label: 'Landscape 16:9' },
  '9:16': { width: 1080, height: 1920, label: 'Vertical 9:16' },
  '1:1': { width: 1080, height: 1080, label: 'Square 1:1' },
  '4:5': { width: 1080, height: 1350, label: 'Portrait 4:5' },
};

export const LIMITS = {
  minClip: 0.1, // shortest clip, in source seconds and in timeline seconds
  minSpeed: 0.25,
  maxSpeed: 4,
  maxVolume: 2,
  maxZoom: 3,
  maxTransition: 3,
  defaultTransition: 0.5,
  imageDefault: 4, // default length of a still
  imageMax: 60,
  minText: 0.2,
  defaultText: 3,
  maxTextLength: 400,
};

// How a transition named in the model maps onto ffmpeg's xfade (the browser preview mirrors these).
export const TRANSITION_DEFS = {
  cut: { label: 'Cut', xfade: null },
  fade: { label: 'Fade through black', xfade: 'fadeblack' },
  dissolve: { label: 'Cross dissolve', xfade: 'fade' },
  'wipe-left': { label: 'Wipe left', xfade: 'wipeleft' },
  'wipe-right': { label: 'Wipe right', xfade: 'wiperight' },
  'slide-up': { label: 'Slide up', xfade: 'slideup' },
  'slide-left': { label: 'Slide left', xfade: 'slideleft' },
  'zoom-in': { label: 'Zoom in', xfade: 'zoomin' },
  flash: { label: 'Flash', xfade: 'fadewhite' },
};

// Each LOOK is defined once, as neutral grading parameters. The exporter (server/render.mjs) turns them into
// ffmpeg filters; the browser preview approximates them with the ready-made `css` filter string (see lookCss()).
//   brightness −1..1 (added), contrast / saturation / gamma multipliers, gain [r,g,b] channel multipliers,
//   shadows / highlights [r,g,b] colour-balance pushes (−1..1), lift 0..0.3 (raises blacks, lowers whites a touch),
//   vignette 0..1, mono (true = black & white).
export const LOOK_DEFS = {
  none: { label: 'None', css: 'none' },
  warm: {
    label: 'Warm', brightness: 0.02, contrast: 1.04, saturation: 1.1, gain: [1.07, 1.0, 0.9],
    css: 'sepia(0.22) saturate(1.25) contrast(1.04) brightness(1.03)',
  },
  cool: {
    label: 'Cool', contrast: 1.05, saturation: 0.95, gain: [0.92, 1.0, 1.1],
    css: 'saturate(0.95) contrast(1.05) hue-rotate(-8deg) brightness(1.01)',
  },
  vivid: {
    label: 'Vivid', brightness: 0.01, contrast: 1.14, saturation: 1.45,
    css: 'saturate(1.45) contrast(1.14) brightness(1.02)',
  },
  film: {
    label: 'Film', contrast: 1.08, saturation: 0.88, gamma: 1.03, gain: [1.03, 1.0, 0.95],
    shadows: [-0.04, 0.02, 0.07], highlights: [0.06, 0.02, -0.06], lift: 0.05, vignette: 0.35,
    css: 'sepia(0.16) saturate(0.95) contrast(1.06) brightness(1.02)',
  },
  mono: {
    label: 'Mono', mono: true, contrast: 1.12, brightness: 0.01,
    css: 'grayscale(1) contrast(1.12) brightness(1.02)',
  },
  noir: {
    label: 'Noir', mono: true, contrast: 1.5, brightness: -0.06, gamma: 0.9, vignette: 0.6,
    css: 'grayscale(1) contrast(1.5) brightness(0.86)',
  },
  golden: {
    label: 'Golden hour', brightness: 0.03, contrast: 1.06, saturation: 1.2, gain: [1.1, 1.0, 0.8],
    highlights: [0.1, 0.04, -0.1], vignette: 0.2,
    css: 'sepia(0.38) saturate(1.45) contrast(1.05) brightness(1.05)',
  },
  'teal-shadow': {
    label: 'Teal shadows', contrast: 1.1, saturation: 1.12,
    shadows: [-0.16, 0.04, 0.14], highlights: [0.12, 0.03, -0.1],
    css: 'saturate(1.15) contrast(1.1) hue-rotate(-6deg)',
  },
  faded: {
    label: 'Faded', contrast: 0.86, saturation: 0.72, brightness: 0.03, lift: 0.1, gain: [1.01, 1.0, 1.03],
    css: 'saturate(0.72) contrast(0.82) brightness(1.1)',
  },
};

// How far the per-clip `adjust` sliders (−1..1) push each parameter.
export const ADJUST_RANGE = { brightness: 0.3, contrast: 0.5, saturation: 1, temperature: 0.18 };

/** CSS `filter` value approximating a look plus per-clip adjustments (for the browser preview). */
export function lookCss(look = 'none', adjust = null) {
  const parts = [];
  const def = LOOK_DEFS[look];
  if (def && def.css && def.css !== 'none') parts.push(def.css);
  if (adjust) {
    const b = num(adjust.brightness, 0), c = num(adjust.contrast, 0), s = num(adjust.saturation, 0), t = num(adjust.temperature, 0);
    if (b) parts.push(`brightness(${round(1 + b * ADJUST_RANGE.brightness * 1.6, 3)})`);
    if (c) parts.push(`contrast(${round(1 + c * ADJUST_RANGE.contrast, 3)})`);
    if (s) parts.push(`saturate(${round(Math.max(0, 1 + s * ADJUST_RANGE.saturation), 3)})`);
    if (t > 0) parts.push(`sepia(${round(t * 0.45, 3)}) saturate(${round(1 + t * 0.25, 3)})`);
    if (t < 0) parts.push(`hue-rotate(${round(t * 14, 2)}deg) saturate(${round(1 + t * 0.08, 3)})`);
  }
  return parts.length ? parts.join(' ') : 'none';
}

/** Combined numeric grading parameters for a look plus per-clip adjustments. `null` when nothing changes the picture. */
export function gradeParams(look = 'none', adjust = null) {
  const d = LOOK_DEFS[look] || LOOK_DEFS.none;
  const a = adjust || {};
  const t = num(a.temperature, 0) * ADJUST_RANGE.temperature;
  const g = d.gain || [1, 1, 1];
  const params = {
    brightness: num(d.brightness, 0) + num(a.brightness, 0) * ADJUST_RANGE.brightness,
    contrast: num(d.contrast, 1) * (1 + num(a.contrast, 0) * ADJUST_RANGE.contrast),
    saturation: d.mono ? 0 : Math.max(0, num(d.saturation, 1) * (1 + num(a.saturation, 0) * ADJUST_RANGE.saturation)),
    gamma: num(d.gamma, 1),
    gain: [g[0] * (1 + t), g[1], g[2] * (1 - t)],
    shadows: d.shadows || [0, 0, 0],
    highlights: d.highlights || [0, 0, 0],
    lift: num(d.lift, 0),
    vignette: num(d.vignette, 0),
  };
  const neutral = Math.abs(params.brightness) < 1e-4 && Math.abs(params.contrast - 1) < 1e-4 && Math.abs(params.saturation - 1) < 1e-4
    && Math.abs(params.gamma - 1) < 1e-4 && params.gain.every((v) => Math.abs(v - 1) < 1e-4)
    && params.shadows.every((v) => !v) && params.highlights.every((v) => !v) && !params.lift && !params.vignette;
  return neutral ? null : params;
}

/**
 * The colour transform behind every look: [r, g, b] in 0..1 → graded [r, g, b] in 0..1.
 * The exporter bakes this into a 3D LUT; a canvas / WebGL preview can call it directly for an exact match.
 */
export function gradeColor(r, g, b, p) {
  if (!p) return [r, g, b];
  // exposure, then contrast around mid-grey, then gamma
  let c = [r, g, b];
  for (let i = 0; i < 3; i++) {
    let v = c[i] + p.brightness;
    v = (v - 0.5) * p.contrast + 0.5;
    v = v <= 0 ? 0 : v >= 1 ? 1 : v;
    if (p.gamma !== 1) v = v ** (1 / p.gamma);
    c[i] = v;
  }
  // saturation around luma
  const luma = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  for (let i = 0; i < 3; i++) c[i] = luma + (c[i] - luma) * p.saturation;
  // white balance gains, split-toning pushes weighted towards shadows / highlights
  const ws = (1 - luma) * (1 - luma), wh = luma * luma;
  for (let i = 0; i < 3; i++) {
    let v = c[i] * p.gain[i] + p.shadows[i] * ws * 0.6 + p.highlights[i] * wh * 0.6;
    if (p.lift) v = p.lift + v * (1 - p.lift * 1.35);
    c[i] = v <= 0 ? 0 : v >= 1 ? 1 : v;
  }
  return c;
}

/** Reference size for text: sizes in TEXT_STYLE_DEFS are fractions of this (so vertical video does not get giant type). */
export function textBase(width, height) { return Math.min(height, width * 0.75); }

// Text styles, described once. Sizes are fractions of textBase(width, height), multiplied by text.size.
// The exporter rasterizes these with @napi-rs/canvas (server/text.mjs); fonts live in /shared/fonts/.
// GET /api/text/<textId>.png?w=960 returns the exact export rendering as a transparent frame-sized PNG.
export const TEXT_FONTS = {
  display: {
    family: 'Bricolage Grotesque',
    files: { 500: 'bricolage-grotesque-latin-500-normal.woff2', 600: 'bricolage-grotesque-latin-600-normal.woff2', 700: 'bricolage-grotesque-latin-700-normal.woff2', 800: 'bricolage-grotesque-latin-800-normal.woff2' },
  },
  serif: { family: 'Instrument Serif', files: { 400: 'instrument-serif-latin-400-normal.woff2', '400i': 'instrument-serif-latin-400-italic.woff2' } },
};
export const TEXT_STYLE_DEFS = {
  title: {
    label: 'Title', font: 'display', weight: 800, size: 0.115, lineHeight: 1.02, tracking: -0.02,
    maxWidth: 0.84, defaultPosition: 'center', decoration: 'accent-rule', shadow: true,
  },
  subtitle: {
    label: 'Subtitle', font: 'serif', italic: true, weight: 400, size: 0.062, lineHeight: 1.15, tracking: 0,
    maxWidth: 0.74, defaultPosition: 'center', decoration: 'none', shadow: true,
  },
  caption: {
    label: 'Caption', font: 'display', weight: 600, size: 0.043, lineHeight: 1.25, tracking: 0,
    maxWidth: 0.78, defaultPosition: 'bottom', decoration: 'plate', shadow: false,
  },
  'lower-third': {
    label: 'Lower third', font: 'display', weight: 700, size: 0.05, lineHeight: 1.15, tracking: -0.005,
    maxWidth: 0.6, defaultPosition: 'bottom-left', decoration: 'accent-bar', shadow: true,
    // second line (after a newline) is set lighter and smaller
  },
  kicker: {
    label: 'Kicker', font: 'display', weight: 700, size: 0.03, lineHeight: 1.2, tracking: 0.18, uppercase: true,
    maxWidth: 0.7, defaultPosition: 'top-left', decoration: 'tag', shadow: false,
  },
};
// Intro / outro timing of text animations (seconds) — shared so preview and export agree.
export const TEXT_ANIM_DEFS = {
  none: { in: 0, out: 0 },
  fade: { in: 0.4, out: 0.35 },
  pop: { in: 0.38, out: 0.25 },
  'slide-up': { in: 0.5, out: 0.3 },
  typewriter: { in: null /* 0.045 s per character, capped at 1.6 s */, out: 0.3, perChar: 0.045, maxIn: 1.6 },
};

// Built-in music beds (synthesized by the server on first use). Usable as audio source `builtin:<id>`.
export const MUSIC = [
  { id: 'first-light', name: 'First Light', mood: 'warm, hopeful, cinematic', bpm: 84, duration: 68.571 },
  { id: 'night-drive', name: 'Night Drive', mood: 'moody synth, steady pulse', bpm: 100, duration: 76.8 },
  { id: 'paper-planes', name: 'Paper Planes', mood: 'playful, bright, bouncy', bpm: 120, duration: 64 },
  { id: 'slow-tide', name: 'Slow Tide', mood: 'calm, ambient, spacious', bpm: 66, duration: 87.273 },
  { id: 'kick-push', name: 'Kick Push', mood: 'energetic, driving, punchy', bpm: 128, duration: 60 },
];

// ───────────────────────────────────────────────────────────── helpers

function num(v, d) { return typeof v === 'number' && Number.isFinite(v) ? v : d; }
function round(v, places = 3) { const p = 10 ** places; return Math.round(v * p) / p; }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function fmt(v) { return String(round(v, 2)); }
function clone(v) {
  if (typeof structuredClone === 'function') return structuredClone(v);
  return JSON.parse(JSON.stringify(v));
}
function has(obj, key) { return obj != null && Object.prototype.hasOwnProperty.call(obj, key) && obj[key] !== undefined; }

export function createProject(name = 'Untitled cut') {
  return {
    version: 1,
    name,
    settings: { aspect: '16:9', width: ASPECTS['16:9'].width, height: ASPECTS['16:9'].height, fps: 30 },
    media: [],
    timeline: { clips: [], texts: [], audio: [] },
    seq: { m: 0, c: 0, t: 0, a: 0 },
  };
}

export function defaultClip() {
  return {
    id: '', mediaId: '', in: 0, out: 0,
    speed: 1, volume: 1, muted: false,
    look: 'none',
    adjust: { brightness: 0, contrast: 0, saturation: 0, temperature: 0 },
    fit: 'cover',
    zoom: { from: 1, to: 1 },
    transition: { type: 'cut', duration: 0 },
  };
}

export function findMedia(project, mediaId) { return (project.media || []).find((m) => m.id === mediaId) || null; }
export function findClip(project, clipId) { return project.timeline.clips.find((c) => c.id === clipId) || null; }
export function findText(project, textId) { return project.timeline.texts.find((t) => t.id === textId) || null; }
export function findAudio(project, audioId) { return project.timeline.audio.find((a) => a.id === audioId) || null; }
export function findMusic(id) { return MUSIC.find((m) => m.id === id) || null; }

/** Longest usable source time of a media item (stills can be held up to LIMITS.imageMax). */
export function mediaLength(media) {
  if (!media) return 0;
  if (media.kind === 'image') return LIMITS.imageMax; // media.duration of a still is only its default length
  return num(media.duration, 0);
}

// ───────────────────────────────────────────────────────────── time math

/** Timeline seconds a clip occupies: (out − in) / speed. */
export function clipDuration(clip) {
  const speed = num(clip.speed, 1) || 1;
  return Math.max(0, (num(clip.out, 0) - num(clip.in, 0)) / speed);
}

/**
 * The transition actually used to arrive at clip `index`. The first clip always cuts in, and an overlap can never be
 * longer than half of either neighbour (so two transitions never collide inside one clip).
 */
export function effectiveTransition(project, index) {
  const clips = project.timeline.clips;
  const clip = clips[index];
  if (!clip || index <= 0) return { type: 'cut', duration: 0 };
  const tr = clip.transition || { type: 'cut', duration: 0 };
  if (!tr.type || tr.type === 'cut' || !(tr.duration > 0)) return { type: 'cut', duration: 0 };
  const max = Math.min(clipDuration(clips[index - 1]), clipDuration(clip)) / 2;
  const duration = round(Math.min(tr.duration, max), 4);
  if (duration < 0.02) return { type: 'cut', duration: 0 };
  return { type: tr.type, duration };
}

/** Timeline start time (seconds) of every clip, in order. A non-cut transition overlaps the previous clip. */
export function clipStarts(project) {
  const clips = project.timeline.clips;
  const starts = [];
  let t = 0;
  for (let i = 0; i < clips.length; i++) {
    if (i > 0) t -= effectiveTransition(project, i).duration;
    starts.push(round(Math.max(0, t), 4));
    t = starts[i] + clipDuration(clips[i]);
  }
  return starts;
}

/** [{ id, index, start, end, duration, transition }] for every clip. */
export function clipRanges(project) {
  const starts = clipStarts(project);
  return project.timeline.clips.map((clip, index) => {
    const duration = clipDuration(clip);
    return { id: clip.id, index, start: starts[index], end: round(starts[index] + duration, 4), duration: round(duration, 4), transition: effectiveTransition(project, index) };
  });
}

export function clipRange(project, clipId) { return clipRanges(project).find((r) => r.id === clipId) || null; }

/** Total length of the edit in seconds (the main track decides; texts and music never extend it). */
export function timelineDuration(project) {
  const clips = project.timeline.clips;
  if (!clips.length) return 0;
  const starts = clipStarts(project);
  const last = clips.length - 1;
  return round(starts[last] + clipDuration(clips[last]), 4);
}

/** Where an audio item sits on the timeline: { start, end, in, sourceDuration, loop }. `end` is clipped to the edit. */
export function audioSpan(project, item) {
  const total = timelineDuration(project);
  let sourceDuration = 0;
  let loop = false;
  if (typeof item.source === 'string' && item.source.startsWith('builtin:')) {
    const track = findMusic(item.source.slice(8));
    sourceDuration = track ? track.duration : 0;
    loop = true; // built-in beds loop seamlessly
  } else {
    const media = findMedia(project, item.source);
    sourceDuration = media ? num(media.duration, 0) : 0;
  }
  const start = num(item.start, 0);
  const inPoint = num(item.in, 0);
  let length;
  if (item.out != null) length = Math.max(0, item.out - inPoint);
  else if (loop) length = Math.max(0, total - start);
  else length = Math.max(0, sourceDuration - inPoint);
  const end = Math.min(total, start + length);
  return { start, end: round(Math.max(start, end), 4), in: inPoint, sourceDuration, loop };
}

/** Opacity (0..1) of a text's built-in fade envelope at a local time — handy for previews. */
export function textEnvelope(text, localTime) {
  const def = TEXT_ANIM_DEFS[text.anim] || TEXT_ANIM_DEFS.fade;
  const dur = text.end - text.start;
  let inDur = def.in == null ? Math.min(def.maxIn, Math.max(0.2, String(text.text || '').length * def.perChar)) : def.in;
  let outDur = def.out;
  if (inDur + outDur > dur) { const k = dur / (inDur + outDur || 1); inDur *= k; outDur *= k; }
  const tIn = inDur > 0 ? clamp(localTime / inDur, 0, 1) : 1;
  const tOut = outDur > 0 ? clamp((dur - localTime) / outDur, 0, 1) : 1;
  return { in: tIn, out: tOut, inDuration: inDur, outDuration: outDur, opacity: text.anim === 'none' ? 1 : Math.min(text.anim === 'typewriter' ? 1 : tIn, tOut) };
}

/**
 * What is on screen and audible at a timeline time.
 * → {
 *     time, duration,
 *     clips: [{ clip, index, role: 'main' | 'outgoing' | 'incoming', start, end, localTime, sourceTime, progress, zoom }],
 *     transition: null | { type, duration, progress /* 0..1 *​/, fromClipId, toClipId },
 *     texts: [{ text, localTime, progress, opacity }],
 *     audio: [{ audio, sourceTime, gain /* volume × fades, before ducking *​/ }],
 *   }
 * During a transition `clips` holds the outgoing clip first, then the incoming one.
 */
export function resolveAt(project, time) {
  const clips = project.timeline.clips;
  const duration = timelineDuration(project);
  const t = clamp(num(time, 0), 0, duration);
  const out = { time: t, duration, clips: [], transition: null, texts: [], audio: [] };

  if (clips.length) {
    const starts = clipStarts(project);
    // The "current" clip is the last one that has started.
    let idx = 0;
    for (let i = 0; i < clips.length; i++) if (starts[i] <= t + 1e-9) idx = i;
    const describe = (i, role) => {
      const clip = clips[i];
      const dur = clipDuration(clip);
      const localTime = clamp(t - starts[i], 0, dur);
      const progress = dur > 0 ? localTime / dur : 0;
      const speed = num(clip.speed, 1) || 1;
      const sourceTime = clamp(clip.in + localTime * speed, clip.in, clip.out);
      const z = clip.zoom || { from: 1, to: 1 };
      return {
        clip, index: i, role, start: starts[i], end: round(starts[i] + dur, 4),
        localTime: round(localTime, 4), sourceTime: round(sourceTime, 4), progress,
        zoom: num(z.from, 1) + (num(z.to, 1) - num(z.from, 1)) * progress,
      };
    };
    const tr = effectiveTransition(project, idx);
    const into = t - starts[idx];
    if (tr.type !== 'cut' && into < tr.duration) {
      out.clips.push(describe(idx - 1, 'outgoing'), describe(idx, 'incoming'));
      out.transition = { type: tr.type, duration: tr.duration, progress: clamp(into / tr.duration, 0, 1), fromClipId: clips[idx - 1].id, toClipId: clips[idx].id };
    } else {
      out.clips.push(describe(idx, 'main'));
    }
  }

  for (const text of project.timeline.texts) {
    if (t >= text.start && t < text.end) {
      const localTime = t - text.start;
      const env = textEnvelope(text, localTime);
      out.texts.push({ text, localTime: round(localTime, 4), progress: localTime / Math.max(1e-6, text.end - text.start), opacity: env.opacity });
    }
  }

  for (const item of project.timeline.audio) {
    const span = audioSpan(project, item);
    if (t >= span.start && t < span.end) {
      const local = t - span.start;
      let sourceTime = span.in + local;
      if (span.loop && span.sourceDuration > 0) sourceTime %= span.sourceDuration;
      const fi = num(item.fadeIn, 0), fo = num(item.fadeOut, 0);
      let gain = num(item.volume, 1);
      if (fi > 0) gain *= clamp(local / fi, 0, 1);
      if (fo > 0) gain *= clamp((span.end - t) / fo, 0, 1);
      out.audio.push({ audio: item, sourceTime: round(sourceTime, 4), gain: round(gain, 4), start: span.start, end: span.end });
    }
  }
  return out;
}

// ───────────────────────────────────────────────────────────── validation

const CLIP_PROPS = ['speed', 'volume', 'muted', 'look', 'adjust', 'fit', 'zoom', 'transition'];
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

function fail(op, message) { throw new Error(`${op}: ${message}`); }

function needNumber(op, name, v) {
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) v = Number(v);
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(op, `${name} must be a number (got ${JSON.stringify(v)})`);
  return v;
}

function normalizeTransition(op, value, current) {
  if (typeof value === 'string') value = { type: value };
  if (value == null || typeof value !== 'object') fail(op, `transition must look like { type, duration } — types: ${TRANSITIONS.join(', ')}`);
  const type = has(value, 'type') ? value.type : (current ? current.type : 'cut');
  if (!TRANSITIONS.includes(type)) fail(op, `unknown transition "${type}" — use one of: ${TRANSITIONS.join(', ')}`);
  if (type === 'cut') return { type: 'cut', duration: 0 };
  let duration = has(value, 'duration') ? needNumber(op, 'transition.duration', value.duration)
    : (current && current.type !== 'cut' && current.duration > 0 ? current.duration : LIMITS.defaultTransition);
  if (duration <= 0) duration = LIMITS.defaultTransition;
  return { type, duration: round(clamp(duration, 0.1, LIMITS.maxTransition), 3) };
}

/** Apply optional clip properties from `args` onto `clip` (validating and clamping). */
function applyClipProps(op, clip, args) {
  if (has(args, 'speed')) {
    const s = needNumber(op, 'speed', args.speed);
    if (s <= 0) fail(op, `speed must be greater than 0 (got ${s}); the range is ${LIMITS.minSpeed}–${LIMITS.maxSpeed}`);
    clip.speed = round(clamp(s, LIMITS.minSpeed, LIMITS.maxSpeed), 3);
  }
  if (has(args, 'volume')) clip.volume = round(clamp(needNumber(op, 'volume', args.volume), 0, LIMITS.maxVolume), 3);
  if (has(args, 'muted')) clip.muted = !!args.muted;
  if (has(args, 'look')) {
    if (!LOOKS.includes(args.look)) fail(op, `unknown look "${args.look}" — use one of: ${LOOKS.join(', ')}`);
    clip.look = args.look;
  }
  if (has(args, 'adjust')) {
    if (args.adjust == null || typeof args.adjust !== 'object') fail(op, 'adjust must be an object like { brightness, contrast, saturation, temperature } with values from -1 to 1');
    const next = { ...clip.adjust };
    for (const key of Object.keys(args.adjust)) {
      if (!(key in ADJUST_RANGE)) fail(op, `unknown adjust key "${key}" — use brightness, contrast, saturation, temperature`);
      next[key] = round(clamp(needNumber(op, `adjust.${key}`, args.adjust[key]), -1, 1), 3);
    }
    clip.adjust = next;
  }
  if (has(args, 'fit')) {
    if (!FITS.includes(args.fit)) fail(op, `fit must be "cover" (fill the frame, cropping) or "contain" (show everything over a blurred backdrop)`);
    clip.fit = args.fit;
  }
  if (has(args, 'zoom')) {
    let z = args.zoom;
    if (typeof z === 'number') z = { from: 1, to: z };
    if (z == null || typeof z !== 'object') fail(op, 'zoom must look like { from: 1, to: 1.15 }');
    const from = has(z, 'from') ? needNumber(op, 'zoom.from', z.from) : clip.zoom.from;
    const to = has(z, 'to') ? needNumber(op, 'zoom.to', z.to) : clip.zoom.to;
    clip.zoom = { from: round(clamp(from, 1, LIMITS.maxZoom), 3), to: round(clamp(to, 1, LIMITS.maxZoom), 3) };
  }
  if (has(args, 'transition')) clip.transition = normalizeTransition(op, args.transition, clip.transition);
}

/** Validate / clamp a clip's in & out against its media. `given` says which edges the caller supplied. */
function fitClipRange(op, project, clip, given) {
  const media = findMedia(project, clip.mediaId);
  if (!media) fail(op, `media "${clip.mediaId}" does not exist — available: ${(project.media || []).map((m) => `${m.id} (${m.name})`).join(', ') || 'none yet'}`);
  const max = mediaLength(media);
  const name = media.name || media.id;
  const isImage = media.kind === 'image';
  const lenLabel = isImage ? `a still can be held for at most ${LIMITS.imageMax} s` : `${name} (${fmt(max)} s)`;
  if (clip.in < 0) clip.in = 0;
  if (max > 0) {
    if (given.in && clip.in > max - LIMITS.minClip + 1e-6) {
      fail(op, `in (${fmt(clip.in)}) is past the end of ${lenLabel}`);
    }
    if (clip.out > max + 0.12) {
      if (given.out) fail(op, `out (${fmt(clip.out)}) is past the end of ${lenLabel}`);
      clip.out = max;
    } else if (clip.out > max) clip.out = max;
  }
  if (clip.out - clip.in < LIMITS.minClip - 1e-9) {
    if (given.in && given.out) fail(op, `out (${fmt(clip.out)}) must be at least ${LIMITS.minClip} s after in (${fmt(clip.in)})`);
    // Only one edge moved (a drag): clamp it against the other edge rather than failing.
    if (given.in && !given.out) clip.in = Math.max(0, clip.out - LIMITS.minClip);
    else clip.out = Math.min(max > 0 ? max : Infinity, clip.in + LIMITS.minClip);
    if (clip.out - clip.in < LIMITS.minClip - 1e-9) clip.in = Math.max(0, clip.out - LIMITS.minClip);
  }
  clip.in = round(clip.in, 4);
  clip.out = round(clip.out, 4);
}

function buildClip(op, project, args) {
  if (args == null || typeof args !== 'object') fail(op, 'a clip needs at least { mediaId }');
  if (!has(args, 'mediaId')) fail(op, 'mediaId is required');
  const media = findMedia(project, args.mediaId);
  if (!media) fail(op, `media "${args.mediaId}" does not exist — available: ${(project.media || []).map((m) => `${m.id} (${m.name})`).join(', ') || 'none yet'}`);
  if (media.kind === 'audio') fail(op, `${media.name} is audio-only — add it with add_audio instead of add_clip`);
  if (media.status === 'error') fail(op, `${media.name} failed to import (${media.error || 'unknown error'})`);
  const clip = defaultClip();
  clip.mediaId = media.id;
  const given = { in: has(args, 'in'), out: has(args, 'out') };
  clip.in = given.in ? needNumber(op, 'in', args.in) : 0;
  if (given.out) clip.out = needNumber(op, 'out', args.out);
  else if (media.kind === 'image') clip.out = clip.in + LIMITS.imageDefault;
  else clip.out = num(media.duration, 0);
  if (!given.out && !(clip.out > 0)) fail(op, `${media.name} has no known duration yet — wait for it to finish importing`);
  fitClipRange(op, project, clip, given);
  applyClipProps(op, clip, args);
  return clip;
}

function buildText(op, project, args, current) {
  if (args == null || typeof args !== 'object') fail(op, 'a text needs at least { text, start, end }');
  const text = current ? { ...current } : {
    id: '', text: '', start: 0, end: 0, style: 'title', position: null, color: '#ffffff', accent: '#F2C230', size: 1, anim: 'fade',
  };
  if (has(args, 'text')) {
    if (typeof args.text !== 'string') fail(op, 'text must be a string');
    text.text = args.text.replace(/\r\n?/g, '\n').slice(0, LIMITS.maxTextLength);
  }
  if (!text.text.trim()) fail(op, 'text is empty — give it some words');
  if (has(args, 'style')) {
    if (!TEXT_STYLES.includes(args.style)) fail(op, `unknown text style "${args.style}" — use one of: ${TEXT_STYLES.join(', ')}`);
    text.style = args.style;
  }
  if (has(args, 'position')) {
    if (!TEXT_POSITIONS.includes(args.position)) fail(op, `unknown position "${args.position}" — use one of: ${TEXT_POSITIONS.join(', ')}`);
    text.position = args.position;
  }
  if (!text.position) text.position = TEXT_STYLE_DEFS[text.style].defaultPosition;
  if (has(args, 'anim')) {
    if (!TEXT_ANIMS.includes(args.anim)) fail(op, `unknown text animation "${args.anim}" — use one of: ${TEXT_ANIMS.join(', ')}`);
    text.anim = args.anim;
  }
  for (const key of ['color', 'accent']) {
    if (has(args, key)) {
      if (typeof args[key] !== 'string' || !HEX.test(args[key])) fail(op, `${key} must be a hex colour like #ffffff (got ${JSON.stringify(args[key])})`);
      text[key] = args[key];
    }
  }
  if (has(args, 'size')) text.size = round(clamp(needNumber(op, 'size', args.size), 0.4, 3), 3);
  const hadStart = has(args, 'start'), hadEnd = has(args, 'end');
  const prevLen = current ? current.end - current.start : LIMITS.defaultText;
  if (hadStart) text.start = Math.max(0, needNumber(op, 'start', args.start));
  if (hadEnd) text.end = needNumber(op, 'end', args.end);
  else if (has(args, 'duration')) text.end = text.start + needNumber(op, 'duration', args.duration);
  else if (hadStart || !current) text.end = text.start + prevLen; // moving the start keeps the length
  if (text.end - text.start < LIMITS.minText) {
    if (hadStart && hadEnd) fail(op, `end (${fmt(text.end)}) must be at least ${LIMITS.minText} s after start (${fmt(text.start)})`);
    if (hadStart && !hadEnd) text.start = Math.max(0, text.end - LIMITS.minText);
    text.end = Math.max(text.end, text.start + LIMITS.minText);
  }
  text.start = round(text.start, 4);
  text.end = round(text.end, 4);
  return text;
}

function buildAudio(op, project, args, current) {
  if (args == null || typeof args !== 'object') fail(op, 'an audio item needs at least { source }');
  const item = current ? { ...current } : { id: '', source: '', start: 0, in: 0, out: null, volume: 0.6, fadeIn: 0.5, fadeOut: 1.5, duck: true };
  if (has(args, 'source')) item.source = args.source;
  if (typeof item.source !== 'string' || !item.source) fail(op, 'source is required — a media id, or "builtin:<trackId>" for the built-in music');
  let sourceDuration;
  if (item.source.startsWith('builtin:')) {
    const track = findMusic(item.source.slice(8));
    if (!track) fail(op, `unknown built-in track "${item.source}" — available: ${MUSIC.map((m) => `builtin:${m.id}`).join(', ')}`);
    sourceDuration = Infinity; // loops
  } else {
    const media = findMedia(project, item.source);
    if (!media) fail(op, `audio source "${item.source}" does not exist — use a media id or one of: ${MUSIC.map((m) => `builtin:${m.id}`).join(', ')}`);
    if (media.kind === 'image') fail(op, `${media.name} is a still image and has no sound`);
    if (media.kind === 'video' && media.hasAudio === false) fail(op, `${media.name} has no audio track`);
    sourceDuration = num(media.duration, 0) || Infinity;
  }
  if (has(args, 'start')) item.start = round(Math.max(0, needNumber(op, 'start', args.start)), 4);
  if (has(args, 'in')) item.in = round(Math.max(0, needNumber(op, 'in', args.in)), 4);
  if (has(args, 'out') || args.out === null) item.out = args.out == null ? null : needNumber(op, 'out', args.out);
  if (Number.isFinite(sourceDuration)) {
    if (item.in > sourceDuration - 0.05) fail(op, `in (${fmt(item.in)}) is past the end of the source (${fmt(sourceDuration)} s)`);
    if (item.out != null && item.out > sourceDuration) item.out = round(sourceDuration, 4);
  }
  if (item.out != null && item.out - item.in < 0.05) fail(op, `out (${fmt(item.out)}) must be after in (${fmt(item.in)})`);
  if (item.out != null) item.out = round(item.out, 4);
  if (has(args, 'volume')) item.volume = round(clamp(needNumber(op, 'volume', args.volume), 0, LIMITS.maxVolume), 3);
  if (has(args, 'fadeIn')) item.fadeIn = round(clamp(needNumber(op, 'fadeIn', args.fadeIn), 0, 20), 3);
  if (has(args, 'fadeOut')) item.fadeOut = round(clamp(needNumber(op, 'fadeOut', args.fadeOut), 0, 20), 3);
  if (has(args, 'duck')) item.duck = !!args.duck;
  return item;
}

function nextId(project, prefix) {
  if (!project.seq) project.seq = { m: 0, c: 0, t: 0, a: 0 };
  const lists = { c: project.timeline.clips, t: project.timeline.texts, a: project.timeline.audio, m: project.media || [] };
  let n = num(project.seq[prefix], 0);
  for (const item of lists[prefix] || []) {
    const m = /^[a-z](\d+)$/.exec(item.id || '');
    if (m) n = Math.max(n, Number(m[1]));
  }
  n += 1;
  project.seq[prefix] = n;
  return `${prefix}${n}`;
}

function clipIndexOrFail(op, project, clipId) {
  if (!clipId) fail(op, 'clipId is required');
  const index = project.timeline.clips.findIndex((c) => c.id === clipId);
  if (index < 0) fail(op, `clip "${clipId}" does not exist — clips on the timeline: ${project.timeline.clips.map((c) => c.id).join(', ') || 'none'}`);
  return index;
}

// ───────────────────────────────────────────────────────────── ops

export const OPS = [
  'add_clip', 'remove_clip', 'move_clip', 'duplicate_clip', 'trim_clip', 'split_clip', 'update_clip',
  'add_text', 'update_text', 'remove_text',
  'add_audio', 'update_audio', 'remove_audio',
  'set_settings', 'set_name', 'clear_timeline', 'set_timeline',
];

const handlers = {
  add_clip(p, args) {
    const clip = buildClip('add_clip', p, args);
    clip.id = nextId(p, 'c');
    const clips = p.timeline.clips;
    let index = clips.length;
    if (has(args, 'index') && args.index !== null) index = clamp(Math.round(needNumber('add_clip', 'index', args.index)), 0, clips.length);
    clips.splice(index, 0, clip);
    return { clipId: clip.id, index, duration: round(clipDuration(clip), 3) };
  },

  remove_clip(p, args) {
    const index = clipIndexOrFail('remove_clip', p, args && args.clipId);
    const [removed] = p.timeline.clips.splice(index, 1);
    return { clipId: removed.id, index };
  },

  move_clip(p, args) {
    const from = clipIndexOrFail('move_clip', p, args && args.clipId);
    if (!has(args, 'index')) fail('move_clip', 'index is required (0 = first)');
    const clips = p.timeline.clips;
    const to = clamp(Math.round(needNumber('move_clip', 'index', args.index)), 0, clips.length - 1);
    const [clip] = clips.splice(from, 1);
    clips.splice(to, 0, clip);
    return { clipId: clip.id, from, index: to };
  },

  duplicate_clip(p, args) {
    const index = clipIndexOrFail('duplicate_clip', p, args && args.clipId);
    const copy = clone(p.timeline.clips[index]);
    copy.id = nextId(p, 'c');
    copy.transition = { type: 'cut', duration: 0 };
    p.timeline.clips.splice(index + 1, 0, copy);
    return { clipId: copy.id, index: index + 1 };
  },

  trim_clip(p, args) {
    const index = clipIndexOrFail('trim_clip', p, args && args.clipId);
    const clip = p.timeline.clips[index];
    const given = { in: has(args, 'in'), out: has(args, 'out') };
    if (!given.in && !given.out) fail('trim_clip', 'give a new in and/or out (source seconds)');
    if (given.in) clip.in = needNumber('trim_clip', 'in', args.in);
    if (given.out) clip.out = needNumber('trim_clip', 'out', args.out);
    fitClipRange('trim_clip', p, clip, given);
    return { clipId: clip.id, in: clip.in, out: clip.out, duration: round(clipDuration(clip), 3) };
  },

  split_clip(p, args) {
    const index = clipIndexOrFail('split_clip', p, args && args.clipId);
    if (!has(args, 'at')) fail('split_clip', 'at is required (timeline seconds)');
    const at = needNumber('split_clip', 'at', args.at);
    const clip = p.timeline.clips[index];
    const start = clipStarts(p)[index];
    const dur = clipDuration(clip);
    const local = at - start;
    const margin = LIMITS.minClip / (clip.speed || 1) >= dur / 2 ? dur / 2 : Math.max(0.04, LIMITS.minClip / (clip.speed || 1));
    if (local < margin - 1e-6 || local > dur - margin + 1e-6) {
      fail('split_clip', `${fmt(at)} s is not inside clip ${clip.id}, which runs ${fmt(start)}–${fmt(start + dur)} s on the timeline (splits need at least ${fmt(margin)} s on each side)`);
    }
    const cut = round(clip.in + local * (clip.speed || 1), 4);
    const second = clone(clip);
    second.id = nextId(p, 'c');
    second.in = cut;
    second.transition = { type: 'cut', duration: 0 };
    clip.out = cut;
    // A slow zoom continues across the split instead of restarting.
    const z = clip.zoom || { from: 1, to: 1 };
    if (z.from !== z.to) {
      const mid = round(z.from + (z.to - z.from) * (local / dur), 3);
      clip.zoom = { from: z.from, to: mid };
      second.zoom = { from: mid, to: z.to };
    }
    p.timeline.clips.splice(index + 1, 0, second);
    return { clipIds: [clip.id, second.id], index, at: round(at, 4), sourceTime: cut };
  },

  update_clip(p, args) {
    const index = clipIndexOrFail('update_clip', p, args && args.clipId);
    const clip = p.timeline.clips[index];
    for (const key of Object.keys(args)) {
      if (key === 'clipId' || key === 'in' || key === 'out' || key === 'mediaId') continue;
      if (!CLIP_PROPS.includes(key)) fail('update_clip', `unknown clip property "${key}" — you can set: ${CLIP_PROPS.join(', ')}, in, out`);
    }
    if (has(args, 'mediaId') && args.mediaId !== clip.mediaId) {
      const media = findMedia(p, args.mediaId);
      if (!media) fail('update_clip', `media "${args.mediaId}" does not exist`);
      if (media.kind === 'audio') fail('update_clip', `${media.name} is audio-only`);
      clip.mediaId = media.id;
      if (!has(args, 'in') && !has(args, 'out')) { clip.in = 0; clip.out = media.kind === 'image' ? LIMITS.imageDefault : num(media.duration, 0); }
    }
    const given = { in: has(args, 'in'), out: has(args, 'out') };
    if (given.in) clip.in = needNumber('update_clip', 'in', args.in);
    if (given.out) clip.out = needNumber('update_clip', 'out', args.out);
    if (given.in || given.out || has(args, 'mediaId')) fitClipRange('update_clip', p, clip, given);
    applyClipProps('update_clip', clip, args);
    return { clipId: clip.id, duration: round(clipDuration(clip), 3) };
  },

  add_text(p, args) {
    if (!has(args, 'text')) fail('add_text', 'text is required');
    const text = buildText('add_text', p, args, null);
    text.id = nextId(p, 't');
    p.timeline.texts.push(text);
    p.timeline.texts.sort((a, b) => a.start - b.start);
    return { textId: text.id, start: text.start, end: text.end };
  },

  update_text(p, args) {
    const id = args && args.textId;
    if (!id) fail('update_text', 'textId is required');
    const index = p.timeline.texts.findIndex((t) => t.id === id);
    if (index < 0) fail('update_text', `text "${id}" does not exist — texts on the timeline: ${p.timeline.texts.map((t) => t.id).join(', ') || 'none'}`);
    const next = buildText('update_text', p, args, p.timeline.texts[index]);
    p.timeline.texts[index] = next;
    p.timeline.texts.sort((a, b) => a.start - b.start);
    return { textId: id, start: next.start, end: next.end };
  },

  remove_text(p, args) {
    const id = args && args.textId;
    if (!id) fail('remove_text', 'textId is required');
    const index = p.timeline.texts.findIndex((t) => t.id === id);
    if (index < 0) fail('remove_text', `text "${id}" does not exist — texts on the timeline: ${p.timeline.texts.map((t) => t.id).join(', ') || 'none'}`);
    p.timeline.texts.splice(index, 1);
    return { textId: id };
  },

  add_audio(p, args) {
    const item = buildAudio('add_audio', p, args, null);
    item.id = nextId(p, 'a');
    p.timeline.audio.push(item);
    return { audioId: item.id };
  },

  update_audio(p, args) {
    const id = args && args.audioId;
    if (!id) fail('update_audio', 'audioId is required');
    const index = p.timeline.audio.findIndex((a) => a.id === id);
    if (index < 0) fail('update_audio', `audio "${id}" does not exist — audio on the timeline: ${p.timeline.audio.map((a) => a.id).join(', ') || 'none'}`);
    p.timeline.audio[index] = buildAudio('update_audio', p, args, p.timeline.audio[index]);
    return { audioId: id };
  },

  remove_audio(p, args) {
    const id = args && args.audioId;
    if (!id) fail('remove_audio', 'audioId is required');
    const index = p.timeline.audio.findIndex((a) => a.id === id);
    if (index < 0) fail('remove_audio', `audio "${id}" does not exist — audio on the timeline: ${p.timeline.audio.map((a) => a.id).join(', ') || 'none'}`);
    p.timeline.audio.splice(index, 1);
    return { audioId: id };
  },

  set_settings(p, args) {
    if (args == null || typeof args !== 'object' || (!has(args, 'aspect') && !has(args, 'fps'))) fail('set_settings', `give an aspect (${Object.keys(ASPECTS).join(', ')}) and/or fps (${FPS_OPTIONS.join(', ')})`);
    if (has(args, 'aspect')) {
      const a = ASPECTS[args.aspect];
      if (!a) fail('set_settings', `unknown aspect "${args.aspect}" — use one of: ${Object.keys(ASPECTS).join(', ')}`);
      p.settings.aspect = args.aspect;
      p.settings.width = a.width;
      p.settings.height = a.height;
    }
    if (has(args, 'fps')) {
      const fps = needNumber('set_settings', 'fps', args.fps);
      if (!FPS_OPTIONS.includes(fps)) fail('set_settings', `fps must be one of ${FPS_OPTIONS.join(', ')}`);
      p.settings.fps = fps;
    }
    return { settings: { ...p.settings } };
  },

  set_name(p, args) {
    const name = args && typeof args.name === 'string' ? args.name.trim().slice(0, 80) : '';
    if (!name) fail('set_name', 'name is required');
    p.name = name;
    return { name };
  },

  clear_timeline(p) {
    const removed = { clips: p.timeline.clips.length, texts: p.timeline.texts.length, audio: p.timeline.audio.length };
    p.timeline = { clips: [], texts: [], audio: [] };
    return { removed };
  },

  set_timeline(p, args) {
    if (args == null || typeof args !== 'object') fail('set_timeline', 'expected { clips: […], texts: […], audio: […] }');
    const result = {};
    const wrap = (list, i, fn) => {
      try { return fn(); } catch (err) { throw new Error(String(err.message).replace(/^set_timeline: /, `set_timeline: ${list}[${i}]: `)); }
    };
    for (const key of ['clips', 'texts', 'audio']) {
      if (has(args, key) && !Array.isArray(args[key])) fail('set_timeline', `${key} must be an array`);
    }
    if (has(args, 'clips')) {
      const clips = args.clips.map((c, i) => wrap('clips', i, () => buildClip('set_timeline', p, c)));
      p.timeline.clips = [];
      for (const clip of clips) { clip.id = nextId(p, 'c'); p.timeline.clips.push(clip); }
      result.clipIds = clips.map((c) => c.id);
    }
    if (has(args, 'texts')) {
      const texts = args.texts.map((t, i) => wrap('texts', i, () => {
        if (!has(t, 'text')) fail('set_timeline', 'text is required');
        return buildText('set_timeline', p, t, null);
      }));
      p.timeline.texts = [];
      for (const text of texts) { text.id = nextId(p, 't'); p.timeline.texts.push(text); }
      p.timeline.texts.sort((a, b) => a.start - b.start);
      result.textIds = texts.map((t) => t.id);
    }
    if (has(args, 'audio')) {
      const audio = args.audio.map((a, i) => wrap('audio', i, () => buildAudio('set_timeline', p, a, null)));
      p.timeline.audio = [];
      for (const item of audio) { item.id = nextId(p, 'a'); p.timeline.audio.push(item); }
      result.audioIds = audio.map((a) => a.id);
    }
    if (!has(args, 'clips') && !has(args, 'texts') && !has(args, 'audio')) fail('set_timeline', 'give at least one of clips, texts, audio');
    return result;
  },
};

/**
 * Apply one edit. Returns a NEW project (version + 1) and an op-specific result; the input is never mutated.
 * Throws an Error with a human-readable message when the op or its arguments are invalid.
 */
export function applyOp(project, op, args = {}) {
  const handler = handlers[op];
  if (!handler) throw new Error(`Unknown op "${op}" — available ops: ${OPS.join(', ')}`);
  const next = clone(project);
  if (!next.timeline) next.timeline = { clips: [], texts: [], audio: [] };
  for (const key of ['clips', 'texts', 'audio']) if (!Array.isArray(next.timeline[key])) next.timeline[key] = [];
  if (!Array.isArray(next.media)) next.media = [];
  const result = handler(next, args || {}) || {};
  next.version = num(project.version, 0) + 1;
  result.timelineDuration = timelineDuration(next);
  return { project: next, result };
}

/** A short human label for an op — "Trim clip c3 to 2.4 s" — used in history and agent activity. */
export function describeOp(op, args = {}, result = {}) {
  const a = args || {};
  switch (op) {
    case 'add_clip': return `Add clip from ${a.mediaId}`;
    case 'remove_clip': return `Remove clip ${a.clipId}`;
    case 'move_clip': return `Move clip ${a.clipId} to position ${Number(a.index) + 1}`;
    case 'duplicate_clip': return `Duplicate clip ${a.clipId}`;
    case 'trim_clip': return `Trim clip ${a.clipId}${result && result.duration != null ? ` to ${fmt(result.duration)} s` : ''}`;
    case 'split_clip': return `Split clip ${a.clipId} at ${fmt(Number(a.at) || 0)} s`;
    case 'update_clip': return `Update clip ${a.clipId}`;
    case 'add_text': return `Add text “${String(a.text || '').slice(0, 32)}”`;
    case 'update_text': return `Update text ${a.textId}`;
    case 'remove_text': return `Remove text ${a.textId}`;
    case 'add_audio': return `Add audio ${a.source}`;
    case 'update_audio': return `Update audio ${a.audioId}`;
    case 'remove_audio': return `Remove audio ${a.audioId}`;
    case 'set_settings': return `Set ${a.aspect ? `aspect ${a.aspect}` : `fps ${a.fps}`}`;
    case 'set_name': return `Rename to “${a.name}”`;
    case 'clear_timeline': return 'Clear the timeline';
    case 'set_timeline': return 'Rebuild the timeline';
    default: return op;
  }
}
