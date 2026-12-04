// Marlow Bay audio — shared low-level helpers.
// Everything here takes an explicit BaseAudioContext so the same synth code can run against the live
// AudioContext or an OfflineAudioContext (used by the tests to analyse the output).

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const dB = (d) => Math.pow(10, d / 20);

// ---------------------------------------------------------------- deterministic randomness
export function rng32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(...nums) {
  let h = 2166136261;
  for (const n of nums) {
    h ^= (n | 0) + 0x9e3779b9;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
  }
  return h >>> 0;
}
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];

// ---------------------------------------------------------------- per-context caches
const caches = new WeakMap();
export function cacheOf(ctx) {
  let c = caches.get(ctx);
  if (!c) {
    c = { stats: { live: 0, created: 0 }, buffers: new Map(), waves: new Map(), curves: new Map() };
    caches.set(ctx, c);
  }
  return c;
}
export const statsOf = (ctx) => cacheOf(ctx).stats;

// Count every scheduled source so the tests can prove node counts do not run away.
function track(ctx, src) {
  const st = cacheOf(ctx).stats;
  st.live++;
  st.created++;
  src.onended = () => {
    st.live--;
    try { src.disconnect(); } catch { /* already gone */ }
  };
  return src;
}

// ---------------------------------------------------------------- buffers
export function noiseBuffer(ctx, color = 'white') {
  const c = cacheOf(ctx);
  const key = 'noise:' + color;
  let buf = c.buffers.get(key);
  if (buf) return buf;
  const len = Math.floor(ctx.sampleRate * 2.5);
  buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const r = rng32(hashStr(key));
  if (color === 'white') {
    for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
  } else if (color === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = r() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
  } else { // brown
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = r() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
  }
  // make the loop seamless
  const fade = Math.floor(ctx.sampleRate * 0.02);
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    d[len - fade + i] = d[len - fade + i] * (1 - k) + d[i] * k;
  }
  c.buffers.set(key, buf);
  return buf;
}

// Sparse vinyl crackle (ticks and pops), loopable.
export function crackleBuffer(ctx) {
  const c = cacheOf(ctx);
  let buf = c.buffers.get('crackle');
  if (buf) return buf;
  const len = Math.floor(ctx.sampleRate * 4);
  buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const r = rng32(771);
  let i = 0;
  while (i < len) {
    i += Math.floor(ctx.sampleRate * (0.004 + r() * r() * 0.13));
    if (i >= len - 400) break;
    const amp = (r() < 0.12 ? 0.9 : 0.25) * (0.3 + r() * 0.7) * (r() < 0.5 ? -1 : 1);
    const n = 6 + Math.floor(r() * 40);
    for (let k = 0; k < n; k++) d[i + k] += amp * Math.exp(-k / (n * 0.22)) * (k % 2 ? -0.6 : 1);
  }
  c.buffers.set('crackle', buf);
  return buf;
}

// Synthetic reverb impulse: decaying, progressively darker stereo noise.
export function reverbIR(ctx, seconds = 2, { damp = 0.5, predelay = 0.012, early = 0.5 } = {}) {
  const c = cacheOf(ctx);
  const key = `ir:${seconds}:${damp}:${predelay}:${early}`;
  let buf = c.buffers.get(key);
  if (buf) return buf;
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * (seconds + predelay));
  const pre = Math.floor(sr * predelay);
  buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const r = rng32(hashStr(key) + ch * 977);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / sr;
      const env = Math.pow(10, (-3 * t) / seconds); // -60 dB at `seconds`
      const a = clamp(0.92 - damp * (0.35 + 0.6 * (t / seconds)), 0.05, 0.95); // one-pole coefficient: darker over time
      lp += a * ((r() * 2 - 1) - lp);
      d[i] = lp * env * (t < 0.004 ? t / 0.004 : 1);
    }
    // a few discrete early reflections
    for (let k = 0; k < 7; k++) {
      const at = pre + Math.floor(sr * (0.006 + r() * 0.06));
      if (at < len) d[at] += (r() < 0.5 ? -1 : 1) * early * (0.4 + r() * 0.6);
    }
  }
  c.buffers.set(key, buf);
  return buf;
}

// ---------------------------------------------------------------- curves and waves
export function driveCurve(ctx, k = 2) {
  const c = cacheOf(ctx);
  const key = 'tanh:' + k;
  let curve = c.curves.get(key);
  if (curve) return curve;
  const n = 2048;
  curve = new Float32Array(n);
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / norm;
  }
  c.curves.set(key, curve);
  return curve;
}

// Final safety curve. The node before it applies 0.5 gain, so the curve spans input -2..2:
// transparent below 0.6, then eases into a ceiling just under full scale.
export function softClipCurve(ctx) {
  const c = cacheOf(ctx);
  let curve = c.curves.get('softclip');
  if (curve) return curve;
  const n = 8192;
  curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * 2;
    const a = Math.abs(x);
    const y = a <= 0.6 ? a : 0.6 + 0.37 * Math.tanh((a - 0.6) / 0.37);
    curve[i] = Math.sign(x) * y;
  }
  c.curves.set('softclip', curve);
  return curve;
}

// Harmonic-amplitude wavetable, cached by name.
export function wave(ctx, name, harmonics) {
  const c = cacheOf(ctx);
  let w = c.waves.get(name);
  if (w) return w;
  const amps = typeof harmonics === 'function' ? harmonics() : harmonics;
  const real = new Float32Array(amps.length + 1);
  const imag = new Float32Array(amps.length + 1);
  for (let i = 0; i < amps.length; i++) imag[i + 1] = amps[i];
  w = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  c.waves.set(name, w);
  return w;
}
// A string plucked at fraction p of its length: amplitude_n = sin(n·π·p) / n^roll
export const pluckSpectrum = (p, roll, n = 40) => () => {
  const a = [];
  for (let k = 1; k <= n; k++) a.push(Math.sin(k * Math.PI * p) / Math.pow(k, roll));
  return a;
};

// ---------------------------------------------------------------- node helpers
export function osc(ctx, type, freq, t0, t1, detune = 0) {
  const o = ctx.createOscillator();
  if (typeof type === 'string') o.type = type;
  else o.setPeriodicWave(type);
  o.frequency.value = freq;
  if (detune) o.detune.value = detune;
  o.start(t0);
  if (t1 != null) o.stop(t1);
  return track(ctx, o);
}
export function noise(ctx, t0, t1, color = 'white', rate = 1) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer(ctx, color);
  s.loop = true;
  if (rate !== 1) s.playbackRate.value = rate;
  // deterministic-but-varied start offset
  const off = ((t0 * 7.31 + cacheOf(ctx).stats.created * 0.137) % 2.3 + 2.3) % 2.3;
  s.start(t0, off);
  if (t1 != null) s.stop(t1);
  return track(ctx, s);
}
export function bufferSource(ctx, buffer, t0, t1, { loop = true, rate = 1, offset = 0 } = {}) {
  const s = ctx.createBufferSource();
  s.buffer = buffer;
  s.loop = loop;
  s.playbackRate.value = rate;
  s.start(t0, offset);
  if (t1 != null) s.stop(t1);
  return track(ctx, s);
}
export function constant(ctx, value, t0 = 0) {
  const s = ctx.createConstantSource();
  s.offset.value = value;
  s.start(t0);
  return track(ctx, s);
}
export function gain(ctx, v = 1) {
  const g = ctx.createGain();
  g.gain.value = v;
  return g;
}
export function filter(ctx, type, freq, q = 0.707, gainDb = 0) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  if (gainDb) f.gain.value = gainDb;
  return f;
}
export function panner(ctx, pan = 0) {
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  return p;
}
export function shaper(ctx, k = 2, oversample = '2x') {
  const w = ctx.createWaveShaper();
  w.curve = driveCurve(ctx, k);
  w.oversample = oversample;
  return w;
}
export function chain(...nodes) {
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
  return nodes[nodes.length - 1];
}

// ---------------------------------------------------------------- envelopes
// Percussive: 0 → peak in `a`, then exponential fall reaching -60 dB after `decay`.
export function perc(param, t, peak, decay, a = 0.002) {
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + a);
  param.setTargetAtTime(0, t + a, decay / 6.9);
  return t + a + decay;
}
// Attack / decay-to-sustain / release for a note of known length. Returns the time the voice may stop.
export function adsr(param, t, dur, { a = 0.005, d = 0.1, s = 0.7, r = 0.1, peak = 1 } = {}) {
  const off = Math.max(t + dur, t + a + 0.005);
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + a);
  param.setTargetAtTime(peak * s, t + a, Math.max(0.001, d / 3));
  param.setTargetAtTime(0, off, Math.max(0.001, r / 4));
  return off + r * 1.75;
}
// Smooth, zipper-free parameter move used by everything driven from the game loop.
export function glide(param, value, t, tc = 0.05) {
  param.setTargetAtTime(value, t, tc);
}

// ---------------------------------------------------------------- positional
// Listener heading θ ⇒ forward = (sin θ, 0, cos θ); with +Y up the listener's RIGHT is (-cos θ, 0, sin θ).
export function spatial(listener, x, z, { ref = 7, max = 110, rolloff = 1.5 } = {}) {
  const dx = x - listener.x;
  const dz = z - listener.z;
  const dist = Math.hypot(dx, dz);
  if (dist >= max) return { gain: 0, pan: 0, dist };
  let g = 1 / (1 + Math.pow(dist / ref, rolloff));
  const edge = clamp((max - dist) / (max * 0.25));
  g *= edge;
  let pan = 0;
  if (dist > 0.5) {
    const rx = -Math.cos(listener.heading);
    const rz = Math.sin(listener.heading);
    pan = ((dx * rx + dz * rz) / dist) * 0.75 * clamp(dist / 6);
  }
  return { gain: g, pan, dist };
}

// ---------------------------------------------------------------- master chain
// Chrome's DynamicsCompressor adds automatic make-up gain; this undoes it so quiet signals pass at unity
// (measured with tests/ow-audio-calibrate.mjs master).
const LIMITER_TRIM = 0.834;
export function createMaster(ctx, dest = ctx.destination) {
  const music = gain(ctx, 1);
  const sfx = gain(ctx, 1);
  const master = gain(ctx, 1);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -4;
  limiter.knee.value = 4;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.14;
  const trim = gain(ctx, 0.5 * LIMITER_TRIM); // 0.5 feeds the soft clipper (its curve spans ±2)
  const clip = ctx.createWaveShaper();
  clip.curve = softClipCurve(ctx);
  clip.oversample = 'none';
  music.connect(master);
  sfx.connect(master);
  chain(master, limiter, trim, clip, dest);
  return { ctx, music, sfx, master, limiter, out: clip };
}
