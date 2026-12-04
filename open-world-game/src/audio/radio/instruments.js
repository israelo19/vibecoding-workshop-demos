// Marlow Bay radio — the instrument rack. Every voice is built from oscillators, noise, filters and envelopes
// at note-on and frees itself at note-off. Signature: fn(ctx, out, t, …) with t in context seconds.

import { osc, noise, gain, filter, panner, shaper, chain, perc, adsr, wave, pluckSpectrum, mtof, reverbIR, crackleBuffer, bufferSource, clamp, softClipCurve } from '../core.js';

// ================================================================ drums
export function kick(ctx, out, t, v, { f0 = 150, f1 = 47, sweep = 0.07, decay = 0.3, click = 0.25, tone = 'sine' } = {}) {
  const g = gain(ctx, 0);
  const end = perc(g.gain, t, v, decay, 0.0015);
  const o = osc(ctx, tone, f0, t, end + 0.02);
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + sweep);
  chain(o, g, out);
  if (click > 0) {
    const cg = gain(ctx, 0);
    perc(cg.gain, t, v * click, 0.018, 0.0008);
    chain(noise(ctx, t, t + 0.05), filter(ctx, 'bandpass', 2800, 0.8), cg, out);
  }
}
export function snare(ctx, out, t, v, { tone = 185, toneDecay = 0.1, noiseDecay = 0.17, hp = 1700, lp = 9000, body = 0.55 } = {}) {
  const ng = gain(ctx, 0);
  const end = perc(ng.gain, t, v * 0.8, noiseDecay, 0.001);
  chain(noise(ctx, t, end + 0.02), filter(ctx, 'highpass', hp, 0.7), filter(ctx, 'lowpass', lp, 0.7), ng, out);
  for (const [f, lvl] of [[tone, body], [tone * 1.78, body * 0.5]]) {
    const g = gain(ctx, 0);
    perc(g.gain, t, v * lvl, toneDecay, 0.001);
    const o = osc(ctx, 'triangle', f * 1.25, t, t + toneDecay + 0.05);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.02);
    chain(o, g, out);
  }
}
export function rim(ctx, out, t, v, { f = 1750 } = {}) {
  const g = gain(ctx, 0);
  perc(g.gain, t, v * 0.6, 0.035, 0.0008);
  chain(osc(ctx, 'sine', f, t, t + 0.07), g, out);
  const g2 = gain(ctx, 0);
  perc(g2.gain, t, v * 0.45, 0.05, 0.0008);
  chain(osc(ctx, 'triangle', f * 0.26, t, t + 0.09), g2, out);
  const ng = gain(ctx, 0);
  perc(ng.gain, t, v * 0.5, 0.02, 0.0008);
  chain(noise(ctx, t, t + 0.05), filter(ctx, 'bandpass', 2600, 2), ng, out);
}
export function clap(ctx, out, t, v, { f = 1250, decay = 0.2 } = {}) {
  const g = gain(ctx, 0);
  for (let i = 0; i < 3; i++) {
    const a = t + i * 0.011;
    g.gain.setValueAtTime(0, a);
    g.gain.linearRampToValueAtTime(v * 0.7, a + 0.001);
    g.gain.setTargetAtTime(v * 0.12, a + 0.001, 0.004);
  }
  const a = t + 0.033;
  g.gain.setValueAtTime(v * 0.8, a);
  g.gain.setTargetAtTime(0, a, decay / 6.9);
  chain(noise(ctx, t, a + decay + 0.03), filter(ctx, 'bandpass', f, 1.3), filter(ctx, 'highpass', 600, 0.7), g, out);
}
export function hat(ctx, out, t, v, { open = false, decay, hp = 7200, peak = 9500 } = {}) {
  const d = decay ?? (open ? 0.28 : 0.045);
  const g = gain(ctx, 0);
  const end = perc(g.gain, t, v * 0.5, d, 0.001);
  chain(noise(ctx, t, end + 0.02), filter(ctx, 'highpass', hp, 0.8), filter(ctx, 'peaking', peak, 1.5, 6), g, out);
}
export function shaker(ctx, out, t, v, { f = 6200, len = 0.07 } = {}) {
  const g = gain(ctx, 0);
  const t0 = Math.max(0, t - 0.02);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(v * 0.4, Math.max(t, t0 + 0.002));
  g.gain.setTargetAtTime(0, Math.max(t, t0 + 0.002), len / 5);
  chain(noise(ctx, t0, t + len + 0.05), filter(ctx, 'bandpass', f, 1.1), g, out);
}
export function conga(ctx, out, t, v, { f = 210, kind = 'open' } = {}) {
  const decay = kind === 'open' ? 0.24 : kind === 'slap' ? 0.07 : 0.06;
  const g = gain(ctx, 0);
  perc(g.gain, t, v * (kind === 'mute' ? 0.5 : 0.8), decay, 0.001);
  const o = osc(ctx, 'sine', f * 1.3, t, t + decay + 0.05);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.025);
  chain(o, g, out);
  if (kind !== 'mute') {
    const ng = gain(ctx, 0);
    perc(ng.gain, t, v * (kind === 'slap' ? 0.6 : 0.2), 0.03, 0.0008);
    chain(noise(ctx, t, t + 0.06), filter(ctx, 'bandpass', kind === 'slap' ? 2600 : 1500, 1.5), ng, out);
  }
}
export function cowbell(ctx, out, t, v, { f = 560, decay = 0.16 } = {}) {
  const g = gain(ctx, 0);
  perc(g.gain, t, v * 0.35, decay, 0.001);
  const bp = filter(ctx, 'bandpass', f * 1.7, 2.5);
  osc(ctx, 'square', f, t, t + decay + 0.05).connect(bp);
  osc(ctx, 'square', f * 1.483, t, t + decay + 0.05).connect(bp);
  chain(bp, g, out);
}
export function clave(ctx, out, t, v, { f = 2350 } = {}) {
  const g = gain(ctx, 0);
  perc(g.gain, t, v * 0.5, 0.05, 0.0008);
  chain(osc(ctx, 'sine', f, t, t + 0.09), g, out);
  const g2 = gain(ctx, 0);
  perc(g2.gain, t, v * 0.15, 0.03, 0.0008);
  chain(osc(ctx, 'triangle', f * 2.7, t, t + 0.06), g2, out);
}
export function tom(ctx, out, t, v, { f = 140, decay = 0.3 } = {}) {
  const g = gain(ctx, 0);
  perc(g.gain, t, v * 0.9, decay, 0.0015);
  const o = osc(ctx, 'sine', f * 1.7, t, t + decay + 0.05);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
  chain(o, g, out);
  const ng = gain(ctx, 0);
  perc(ng.gain, t, v * 0.18, 0.04, 0.001);
  chain(noise(ctx, t, t + 0.08), filter(ctx, 'bandpass', 1800, 1), ng, out);
}
export function crash(ctx, out, t, v, { decay = 1.5, hp = 4500 } = {}) {
  const g = gain(ctx, 0);
  const end = perc(g.gain, t, v * 0.4, decay, 0.002);
  chain(noise(ctx, t, end + 0.02), filter(ctx, 'highpass', hp, 0.7), filter(ctx, 'peaking', 8200, 1, 5), g, out);
}
export function brush(ctx, out, t, v, { len = 0.12, f = 3200 } = {}) {
  const g = gain(ctx, 0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v * 0.35, t + len * 0.35);
  g.gain.setTargetAtTime(0, t + len * 0.35, len / 5);
  chain(noise(ctx, t, t + len * 2 + 0.05, 'pink'), filter(ctx, 'bandpass', f, 0.7), g, out);
}

// ================================================================ bass
// `saw` blends a sawtooth into the filtered voice: the harmonics above ~150 Hz are what make a bass line
// readable on laptop and projector speakers that cannot reproduce its fundamental.
export function bass(ctx, out, t, m, d, v, { type = 'triangle', sub = 0.5, saw = 0, cutoff = 500, env = 3, envDecay = 0.16, q = 1.2, a = 0.004, r = 0.07, slideFrom = null, slide = 0.06, oct = 0, sus = 0.75 } = {}) {
  const f = mtof(m + 12 * oct);
  const g = gain(ctx, 0);
  const end = adsr(g.gain, t, d, { a, d: 0.12, s: sus, r, peak: v });
  const lp = filter(ctx, 'lowpass', cutoff, q);
  lp.frequency.setValueAtTime(cutoff * env, t);
  lp.frequency.setTargetAtTime(cutoff, t, envDecay / 3);
  const o = osc(ctx, type, f, t, end + 0.02);
  const s = osc(ctx, 'sine', f, t, end + 0.02);
  if (slideFrom != null) {
    const f0 = mtof(slideFrom + 12 * oct);
    for (const x of [o, s]) { x.frequency.setValueAtTime(f0, t); x.frequency.exponentialRampToValueAtTime(f, t + slide); }
  }
  chain(o, lp, g);
  chain(s, gain(ctx, sub), g);
  if (saw > 0) chain(osc(ctx, 'sawtooth', f, t, end + 0.02, 4), gain(ctx, saw), lp);
  g.connect(out);
}

// ================================================================ plucked strings
const STEEL = (ctx) => wave(ctx, 'steel', pluckSpectrum(0.13, 1.05));
const NYLON = (ctx) => wave(ctx, 'nylon', pluckSpectrum(0.27, 1.5, 28));
export function pluck(ctx, out, t, m, d, v, { kind = 'steel', bright = 5200, dark = 900, fdecay = 0.22, decay = 1.6, r = 0.06, chorus = 5, a = 0.002 } = {}) {
  const f = mtof(m);
  const g = gain(ctx, 0);
  const off = t + Math.max(d, 0.02);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  g.gain.setTargetAtTime(0, t + a, decay / 6.9);
  g.gain.setTargetAtTime(0, off, r / 4);
  const end = Math.min(off + r * 1.8, t + a + decay);
  const lp = filter(ctx, 'lowpass', bright, 0.9);
  lp.frequency.setValueAtTime(Math.min(16000, bright * (0.6 + 0.6 * v)), t);
  lp.frequency.setTargetAtTime(dark, t, fdecay / 3);
  const w = kind === 'steel' ? STEEL(ctx) : NYLON(ctx);
  osc(ctx, w, f, t, end + 0.02, -chorus).connect(lp);
  if (chorus) osc(ctx, w, f, t, end + 0.02, chorus).connect(lp);
  chain(lp, g, out);
}

// ================================================================ keys
// FM electric piano: sine carrier, a 1:1 modulator whose index decays (the bark) and a short high tine.
export function epiano(ctx, out, t, m, d, v, { bark = 1.6, decay = 2.6, r = 0.14, tine = 0.35 } = {}) {
  const f = mtof(m);
  const g = gain(ctx, 0);
  const off = t + Math.max(d, 0.03);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.004);
  g.gain.setTargetAtTime(0, t + 0.004, decay / 6.9);
  g.gain.setTargetAtTime(0, off, r / 4);
  const end = Math.min(off + r * 1.8, t + decay);
  const car = osc(ctx, 'sine', f, t, end + 0.02);
  const mod = osc(ctx, 'sine', f, t, end + 0.02);
  const mg = gain(ctx, 0);
  const idx = f * bark * (0.35 + 0.65 * v);
  mg.gain.setValueAtTime(idx, t);
  mg.gain.setTargetAtTime(idx * 0.18, t, 0.11);
  chain(mod, mg).connect(car.frequency);
  if (tine > 0) {
    const tm = osc(ctx, 'sine', f * 13.01, t, t + 0.12);
    const tg = gain(ctx, 0);
    perc(tg.gain, t, f * tine * v, 0.06, 0.001);
    chain(tm, tg).connect(car.frequency);
  }
  chain(car, g, out);
}
// Soft felt piano: additive wavetable with a closing low-pass and a two-stage decay.
const PIANO = (ctx) => wave(ctx, 'piano', [1, 0.62, 0.36, 0.21, 0.13, 0.085, 0.05, 0.035, 0.024, 0.016, 0.01, 0.007]);
export function piano(ctx, out, t, m, d, v, { r = 0.3, bright = 1 } = {}) {
  const f = mtof(m);
  const g = gain(ctx, 0);
  const off = t + Math.max(d, 0.05);
  const long = clamp(3.4 - (m - 48) * 0.035, 1.2, 4);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.006);
  g.gain.setTargetAtTime(v * 0.45, t + 0.006, 0.09);
  g.gain.setTargetAtTime(0, t + 0.28, long / 4);
  g.gain.setTargetAtTime(0, off, r / 4);
  const end = Math.min(off + r * 1.8, t + long * 1.6);
  const lp = filter(ctx, 'lowpass', 2000, 0.6);
  lp.frequency.setValueAtTime((900 + 4200 * v) * bright, t);
  lp.frequency.setTargetAtTime(650 * bright + f * 0.8, t, 0.35);
  const w = PIANO(ctx);
  osc(ctx, w, f, t, end + 0.02, -2.5).connect(lp);
  osc(ctx, w, f * 1.0006, t, end + 0.02, 2.5).connect(lp);
  chain(lp, g, out);
  const hg = gain(ctx, 0);
  perc(hg.gain, t, v * 0.12, 0.03, 0.001);
  chain(noise(ctx, t, t + 0.06, 'pink'), filter(ctx, 'lowpass', 900 + f, 0.7), hg, out);
}
// Drawbar organ: one wavetable oscillator per note with a key click.
export function organ(ctx, out, t, m, d, v, { bars = 'reggae', click = 0.25 } = {}) {
  const tables = {
    reggae: [0.9, 0.55, 0.42, 0.12, 0, 0.1],
    full: [1, 0.7, 0.5, 0.35, 0.2, 0.25, 0, 0.18],
    soft: [1, 0.3, 0.12],
  };
  const f = mtof(m);
  const g = gain(ctx, 0);
  const end = adsr(g.gain, t, d, { a: 0.006, d: 0.05, s: 0.85, r: 0.03, peak: v });
  chain(osc(ctx, wave(ctx, 'organ:' + bars, tables[bars] || tables.soft), f, t, end + 0.02), g, out);
  if (click > 0) {
    const cg = gain(ctx, 0);
    perc(cg.gain, t, v * click, 0.012, 0.0008);
    chain(noise(ctx, t, t + 0.04), filter(ctx, 'bandpass', 2400, 1.2), cg, out);
  }
}
export function vibes(ctx, out, t, m, d, v, { decay = 2.4, r = 0.25 } = {}) {
  const f = mtof(m);
  const off = t + Math.max(d, 0.08);
  for (const [ratio, lvl, dec] of [[1, 1, decay], [4, 0.22, decay * 0.3], [10, 0.06, 0.09]]) {
    const g = gain(ctx, 0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v * lvl, t + 0.003);
    g.gain.setTargetAtTime(0, t + 0.003, dec / 6.9);
    g.gain.setTargetAtTime(0, off, r / 4);
    const end = Math.min(off + r * 1.8, t + dec);
    chain(osc(ctx, 'sine', f * ratio, t, end + 0.02), g, out);
  }
}
export function kalimba(ctx, out, t, m, d, v, { decay = 0.9 } = {}) {
  const f = mtof(m);
  const g = gain(ctx, 0);
  const end = perc(g.gain, t, v, decay, 0.002);
  chain(osc(ctx, 'sine', f, t, end + 0.02), g, out);
  const g2 = gain(ctx, 0);
  perc(g2.gain, t, v * 0.3, 0.07, 0.001);
  chain(osc(ctx, 'sine', f * 5.42, t, t + 0.12), g2, out);
  const g3 = gain(ctx, 0);
  perc(g3.gain, t, v * 0.25, decay * 0.4, 0.002);
  chain(osc(ctx, 'triangle', f * 2, t, t + decay * 0.4 + 0.05), g3, out);
}
export function glass(ctx, out, t, m, d, v, { decay = 3.2 } = {}) {
  const f = mtof(m);
  for (const [ratio, lvl, dec] of [[1, 1, decay], [2.76, 0.3, decay * 0.45], [5.4, 0.12, decay * 0.2]]) {
    const g = gain(ctx, 0);
    const end = perc(g.gain, t, v * lvl, dec, 0.004);
    chain(osc(ctx, 'sine', f * ratio, t, end + 0.02), g, out);
  }
}

// ================================================================ sustained voices
// `vib`: an optional shared LFO node (output in cents) connected to every oscillator's detune.
export function pad(ctx, out, t, m, d, v, { type = 'sawtooth', det = 9, cutoff = 1400, q = 0.7, a = 0.35, r = 0.7, sweep = 0, vib = null, sus = 0.9 } = {}) {
  const f = mtof(m);
  const g = gain(ctx, 0);
  const end = adsr(g.gain, t, d, { a, d: 0.3, s: sus, r, peak: v });
  const lp = filter(ctx, 'lowpass', cutoff, q);
  if (sweep) {
    lp.frequency.setValueAtTime(cutoff * 0.5, t);
    lp.frequency.linearRampToValueAtTime(cutoff * (1 + sweep), t + Math.max(a, d * 0.5));
    lp.frequency.setTargetAtTime(cutoff, t + Math.max(a, d * 0.5), 0.4);
  }
  for (const dt of [-det, det]) {
    const o = osc(ctx, type, f, t, end + 0.02, dt);
    if (vib) {
      vib.connect(o.detune);
      o.addEventListener('ended', () => { try { vib.disconnect(o.detune); } catch { /* already gone */ } });
    }
    o.connect(lp);
  }
  chain(lp, g, out);
}
export function brass(ctx, out, t, m, d, v, { cut = 2600, a = 0.025, r = 0.09, det = 8, fall = 0 } = {}) {
  const f = mtof(m);
  const g = gain(ctx, 0);
  const end = adsr(g.gain, t, d, { a, d: 0.12, s: 0.8, r, peak: v });
  const lp = filter(ctx, 'lowpass', 500, 1.4);
  lp.frequency.setValueAtTime(450, t);
  lp.frequency.linearRampToValueAtTime(cut * (0.6 + 0.4 * v), t + a + 0.02);
  lp.frequency.setTargetAtTime(cut * 0.5, t + a + 0.02, 0.18);
  for (const dt of [-det, det]) {
    const o = osc(ctx, 'sawtooth', f, t, end + 0.02, dt);
    if (fall) {
      o.frequency.setValueAtTime(f, t + d * 0.6);
      o.frequency.exponentialRampToValueAtTime(f * Math.pow(2, -fall / 12), t + d + r);
    }
    o.connect(lp);
  }
  chain(lp, g, out);
}
// Monophonic lead with glide and delayed vibrato.
export function lead(ctx, out, t, m, d, v, { type = 'sawtooth', type2 = 'square', mix2 = 0.35, cutoff = 2400, q = 2, env = 1.8, a = 0.012, r = 0.08, from = null, glideT = 0.05, vibRate = 5.6, vibDepth = 14, vibDelay = 0.18, sus = 0.85 } = {}) {
  const f = mtof(m);
  const g = gain(ctx, 0);
  const end = adsr(g.gain, t, d, { a, d: 0.1, s: sus, r, peak: v });
  const lp = filter(ctx, 'lowpass', cutoff, q);
  lp.frequency.setValueAtTime(cutoff * env, t);
  lp.frequency.setTargetAtTime(cutoff, t, 0.09);
  const o1 = osc(ctx, type, f, t, end + 0.02, -4);
  const o2 = osc(ctx, type2, f, t, end + 0.02, 5);
  if (from != null && from !== m) {
    const f0 = mtof(from);
    for (const o of [o1, o2]) { o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f, t + glideT); }
  }
  if (vibDepth > 0 && d > vibDelay + 0.08) {
    const l = osc(ctx, 'sine', vibRate, t, end + 0.02);
    const lg = gain(ctx, 0);
    lg.gain.setValueAtTime(0, t + vibDelay);
    lg.gain.linearRampToValueAtTime(vibDepth, t + vibDelay + 0.2);
    l.connect(lg);
    lg.connect(o1.detune);
    lg.connect(o2.detune);
  }
  o1.connect(lp);
  chain(o2, gain(ctx, mix2), lp);
  chain(lp, g, out);
}
export function flute(ctx, out, t, m, d, v, { breath = 0.12, a = 0.045, r = 0.1 } = {}) {
  const f = mtof(m);
  const g = gain(ctx, 0);
  const end = adsr(g.gain, t, d, { a, d: 0.1, s: 0.85, r, peak: v });
  const o1 = osc(ctx, 'sine', f, t, end + 0.02);
  const o2 = osc(ctx, 'triangle', f, t, end + 0.02);
  const o3 = osc(ctx, 'sine', f * 2, t, end + 0.02);
  if (d > 0.3) {
    const l = osc(ctx, 'sine', 5.1, t, end + 0.02);
    const lg = gain(ctx, 0);
    lg.gain.setValueAtTime(0, t + 0.15);
    lg.gain.linearRampToValueAtTime(11, t + 0.4);
    l.connect(lg);
    for (const o of [o1, o2, o3]) lg.connect(o.detune);
  }
  o1.connect(g);
  chain(o2, gain(ctx, 0.3), g);
  chain(o3, gain(ctx, 0.16), g);
  // breath: band noise around the second harmonic, strongest in the chiff of the attack
  const bg = gain(ctx, 0);
  bg.gain.setValueAtTime(0, t);
  bg.gain.linearRampToValueAtTime(breath * 2.2, t + 0.02);
  bg.gain.setTargetAtTime(breath, t + 0.02, 0.05);
  chain(noise(ctx, t, end + 0.02, 'white'), filter(ctx, 'bandpass', Math.min(9000, f * 2.2), 2.5), bg, g);
  g.connect(out);
}
export function melodica(ctx, out, t, m, d, v, { a = 0.03, r = 0.09 } = {}) {
  const f = mtof(m);
  const g = gain(ctx, 0);
  const end = adsr(g.gain, t, d, { a, d: 0.12, s: 0.8, r, peak: v });
  const mix = gain(ctx, 1);
  const o1 = osc(ctx, 'square', f, t, end + 0.02, -6);
  const o2 = osc(ctx, 'sawtooth', f, t, end + 0.02, 6);
  if (d > 0.35) {
    const l = osc(ctx, 'sine', 5.4, t, end + 0.02);
    const lg = gain(ctx, 0);
    lg.gain.setValueAtTime(0, t + 0.2);
    lg.gain.linearRampToValueAtTime(12, t + 0.45);
    l.connect(lg);
    lg.connect(o1.detune);
    lg.connect(o2.detune);
  }
  chain(o1, gain(ctx, 0.5), mix);
  chain(o2, gain(ctx, 0.4), mix);
  chain(mix, filter(ctx, 'peaking', 1350, 1.4, 7), filter(ctx, 'lowpass', 3000, 0.7), g, out);
}
// Clavinet / wah-guitar stab: pulse into a sweeping band-pass.
export function clav(ctx, out, t, m, d, v, { f0 = 650, f1 = 2600, q = 3.5, sweep = 0.07 } = {}) {
  const f = mtof(m);
  const g = gain(ctx, 0);
  const end = adsr(g.gain, t, d, { a: 0.003, d: 0.07, s: 0.5, r: 0.04, peak: v });
  const bp = filter(ctx, 'bandpass', f0, q);
  bp.frequency.setValueAtTime(f0, t);
  bp.frequency.exponentialRampToValueAtTime(f1, t + sweep * (0.6 + 0.4 * v));
  bp.frequency.setTargetAtTime(f0 * 1.4, t + sweep, 0.1);
  osc(ctx, 'square', f, t, end + 0.02).connect(bp);
  chain(osc(ctx, 'sawtooth', f, t, end + 0.02, 7), gain(ctx, 0.5), bp);
  chain(bp, g, out);
}
// Muted guitar scratch: a pitched 'chick' with no sustain.
export function scratch(ctx, out, t, v, { f = 1900 } = {}) {
  const g = gain(ctx, 0);
  perc(g.gain, t, v * 0.5, 0.035, 0.001);
  chain(noise(ctx, t, t + 0.07), filter(ctx, 'bandpass', f, 3), g, out);
  const g2 = gain(ctx, 0);
  perc(g2.gain, t, v * 0.12, 0.03, 0.001);
  chain(osc(ctx, 'square', f * 0.11, t, t + 0.06), filter(ctx, 'bandpass', f * 0.6, 2), g2, out);
}

// ================================================================ mixer
// A station's console: dry bus, reverb and tempo delay sends, bus compressor, make-up gain.
// Gain staging: `drive` trims the summed mix so it meets the compressor around -22 dBFS RMS (a few dB of
// gain reduction on peaks — glue, not squash); `level` is the make-up that brings every station to the same
// loudness. Both are calibrated per station from offline renders (tests/ow-audio-calibrate.mjs).
export const MIX_DEBUG = { bypass: false }; // calibration only: take the compressor out of the path
export function createMixer(ctx, out, { reverb = 1.8, damp = 0.5, revLevel = 0.5, delayTime = 0.3, feedback = 0.35, delayLevel = 0.5, delayLP = 2600, delayHP = 300, comp = {}, level = 1, drive = 1, tone = null } = {}) {
  const pre = gain(ctx, drive); // everything lands here before the bus compressor
  const dry = gain(ctx, 1);
  dry.connect(pre);
  const rev = gain(ctx, 1);
  const conv = ctx.createConvolver();
  conv.buffer = reverbIR(ctx, reverb, { damp });
  chain(rev, conv, gain(ctx, revLevel), pre);
  const dly = gain(ctx, 1);
  const delay = ctx.createDelay(2);
  delay.delayTime.value = delayTime;
  const fb = gain(ctx, feedback);
  const dlp = filter(ctx, 'lowpass', delayLP, 0.6);
  const dhp = filter(ctx, 'highpass', delayHP, 0.6);
  chain(dly, delay, dlp, dhp, fb, delay);
  const dOut = gain(ctx, delayLevel);
  dhp.connect(dOut);
  dOut.connect(pre);
  chain(dOut, gain(ctx, 0.25), rev);

  const cmp = ctx.createDynamicsCompressor();
  cmp.threshold.value = comp.threshold ?? -17;
  cmp.knee.value = comp.knee ?? 8;
  cmp.ratio.value = MIX_DEBUG.bypass ? 1 : comp.ratio ?? 3;
  cmp.attack.value = comp.attack ?? 0.008;
  cmp.release.value = comp.release ?? 0.2;
  const makeup = gain(ctx, MIX_DEBUG.bypass ? 1 : level);
  let last = pre;
  if (tone) for (const f of tone) { last.connect(f); last = f; }
  // after the make-up a soft clipper rounds off the drum transients the compressor's attack lets through,
  // so every station leaves its console with the same ceiling
  const ceil = ctx.createWaveShaper();
  ceil.curve = softClipCurve(ctx);
  chain(last, cmp, makeup, gain(ctx, 0.5), ceil, out);

  const nodes = [pre, dry, rev, conv, dly, delay, fb, dlp, dhp, dOut, cmp, makeup];
  const stoppers = [];
  return {
    ctx, dry, rev, dly, pre, delay, fb, makeup,
    // a channel strip: gain → (inserts) → pan → dry, with post-fader sends
    channel({ vol = 1, pan = 0, rev: rs = 0, dly: ds = 0, inserts = [], to = null } = {}) {
      const input = gain(ctx, vol);
      let node = input;
      for (const ins of inserts) { node.connect(ins); node = ins; }
      const p = panner(ctx, pan);
      node.connect(p);
      p.connect(to || dry);
      const strip = { input, pan: p, revSend: null, dlySend: null };
      if (rs > 0 || rs === 0) { strip.revSend = gain(ctx, rs); p.connect(strip.revSend); strip.revSend.connect(rev); }
      if (ds > 0 || ds === 0) { strip.dlySend = gain(ctx, ds); p.connect(strip.dlySend); strip.dlySend.connect(dly); }
      nodes.push(input, p, strip.revSend, strip.dlySend, ...inserts);
      return strip;
    },
    // long-running helpers (LFOs, crackle) register here so dispose() can stop them
    own(src) { stoppers.push(src); return src; },
    dispose(t) {
      for (const s of stoppers) { try { s.stop(t); } catch { /* already stopped */ } }
      if (typeof ctx.suspend !== 'function' || ctx.constructor.name === 'OfflineAudioContext') return; // offline: nothing to tidy
      const ms = Math.max(0, (t - ctx.currentTime) * 1000) + 200;
      setTimeout(() => { for (const n of nodes) { try { n && n.disconnect(); } catch { /* gone */ } } }, ms);
    },
  };
}

// One trim gain per instrument in front of its channel strip. The trims come from each station's MIX
// table, which tests/ow-audio-calibrate.mjs writes after measuring every instrument soloed against the
// station's TARGETS — that is how the balance is set without ears in the loop.
export function outputs(ctx, mix, routes) {
  const o = {};
  for (const [name, strip] of Object.entries(routes)) {
    o[name] = gain(ctx, mix[name] ?? 1);
    o[name].connect(strip.input || strip);
  }
  return o;
}

// Looping vinyl crackle + hiss bed (lo-fi station).
export function vinyl(ctx, out, t0, level = 1) {
  const c = bufferSource(ctx, crackleBuffer(ctx), t0, null, { loop: true });
  const cg = gain(ctx, 0.12 * level);
  chain(c, filter(ctx, 'highpass', 900, 0.7), filter(ctx, 'lowpass', 6500, 0.7), cg, out);
  const h = noise(ctx, t0, null, 'pink');
  chain(h, filter(ctx, 'highpass', 1800, 0.6), gain(ctx, 0.008 * level), out);
  const rumble = noise(ctx, t0, null, 'brown');
  chain(rumble, filter(ctx, 'lowpass', 90, 0.7), gain(ctx, 0.03 * level), out);
  return [c, h, rumble];
}
export function lfo(ctx, rate, depth, t0, type = 'sine') {
  const o = osc(ctx, type, rate, t0);
  const g = gain(ctx, depth);
  o.connect(g);
  return { src: o, out: g };
}
export { shaper };
