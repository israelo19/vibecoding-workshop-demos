// Marlow Bay audio — one-shot sound effects and the Harbour Patrol siren.
// Every effect is a small recipe of enveloped oscillators and filtered noise. The musical ones (stingers,
// pickups, UI, countdown) all live in D major so they sit together.

import { clamp, osc, noise, constant, gain, filter, panner, shaper, chain, perc, adsr, glide, spatial, rng32, mtof } from './core.js';

// ---------------------------------------------------------------- building blocks
// S = { ctx, out, r (pitch rate), k (time scale = 1/rate), rnd }
function tone(S, t, o) {
  const { ctx } = S;
  const f = o.f * S.r;
  const a = o.a ?? 0.003;
  const d = (o.d ?? 0.2) * S.k;
  const hold = o.hold != null ? o.hold * S.k : null;
  const g = gain(ctx, 0);
  const end = hold != null
    ? adsr(g.gain, t, hold, { a, d: o.dec ?? 0.08, s: o.s ?? 0.85, r: o.rel ?? 0.08, peak: o.v ?? 0.5 })
    : perc(g.gain, t, o.v ?? 0.5, d, a);
  const os = osc(ctx, o.type || 'sine', f, t, end + 0.02, o.det || 0);
  if (o.to) {
    os.frequency.setValueAtTime(f, t);
    os.frequency.exponentialRampToValueAtTime(o.to * S.r, t + (o.sweep ?? o.d ?? 0.2) * S.k);
  }
  if (o.lp) chain(os, filter(ctx, 'lowpass', o.lp, o.q ?? 0.7), g);
  else os.connect(g);
  g.connect(o.out || S.out);
  return end;
}
function burst(S, t, o) {
  const { ctx } = S;
  const a = o.a ?? 0.002;
  const d = (o.d ?? 0.15) * S.k;
  const g = gain(ctx, 0);
  const end = perc(g.gain, t, o.v ?? 0.5, d, a);
  const src = noise(ctx, t, end + 0.02, o.color || 'white');
  const f = filter(ctx, o.ft || 'bandpass', o.f * (o.fixed ? 1 : S.r), o.q ?? 1);
  if (o.to) {
    f.frequency.setValueAtTime(o.f * S.r, t);
    f.frequency.exponentialRampToValueAtTime(o.to * S.r, t + (o.sweep ?? o.d ?? 0.15) * S.k);
  }
  chain(src, f, g, o.out || S.out);
  return end;
}
// struck-metal partial cluster
function clang(S, t, f0, ratios, d, v, type = 'triangle') {
  let end = t;
  ratios.forEach((ra, i) => {
    end = Math.max(end, tone(S, t, { type, f: f0 * ra, d: d * (1 - i * 0.12), v: v * (1 - i * 0.1), a: 0.002 }));
  });
  return end;
}
// small bell voice for the musical cues
function bell(S, t, m, d, v) {
  const f = mtof(m);
  tone(S, t, { f, d, v });
  tone(S, t, { f: f * 2.0, d: d * 0.5, v: v * 0.28 });
  tone(S, t, { f: f * 3.01, d: d * 0.25, v: v * 0.13 });
  return tone(S, t, { type: 'triangle', f, d: d * 0.6, v: v * 0.35 });
}
// soft brass-like chord tone
function brass(S, t, m, hold, v, { bend = 0, cut = 2200 } = {}) {
  const { ctx } = S;
  const f = mtof(m) * S.r;
  const g = gain(ctx, 0);
  const end = adsr(g.gain, t, hold, { a: 0.03, d: 0.15, s: 0.75, r: 0.16, peak: v });
  const lp = filter(ctx, 'lowpass', 500, 1.2);
  lp.frequency.setValueAtTime(500, t);
  lp.frequency.linearRampToValueAtTime(cut, t + 0.05);
  lp.frequency.setTargetAtTime(cut * 0.55, t + 0.05, 0.2);
  for (const det of [-7, 7]) {
    const o = osc(ctx, 'sawtooth', f, t, end + 0.02, det);
    if (bend) {
      o.frequency.setValueAtTime(f, t + hold * 0.25);
      o.frequency.exponentialRampToValueAtTime(f * Math.pow(2, bend / 12), t + hold);
    }
    o.connect(lp);
  }
  chain(lp, g, S.out);
  return end;
}
const D = { D2: 38, A2: 45, D3: 50, F3: 53, A3: 57, D4: 62, Fs4: 66, G4: 67, A4: 69, B4: 71, Bb4: 70, C5: 72, Cs5: 73, D5: 74, E5: 76, Fs5: 78, G5: 79, A5: 81, D6: 86, Fs6: 90, A6: 93, D7: 98, Fs7: 102 };

// ---------------------------------------------------------------- the one-shots
// Each returns the context time at which it has fully finished.
export const SFX = {
  'door-open'(S, t) {
    burst(S, t, { f: 2600, q: 3, d: 0.03, v: 0.5 });
    burst(S, t + 0.045, { f: 1900, q: 3, d: 0.03, v: 0.32 });
    tone(S, t + 0.03, { f: 140, to: 85, d: 0.09, v: 0.5 });
    return burst(S, t + 0.06, { f: 500, to: 950, q: 2, d: 0.2, v: 0.14, a: 0.03 });
  },
  'door-close'(S, t) {
    tone(S, t, { f: 108, to: 55, d: 0.17, v: 0.95 });
    burst(S, t, { ft: 'lowpass', f: 900, d: 0.07, v: 0.6 });
    burst(S, t + 0.012, { f: 3000, q: 2, d: 0.02, v: 0.28 });
    return burst(S, t + 0.04, { f: 1600, q: 4, d: 0.1, v: 0.14 });
  },
  'crash-light'(S, t) {
    const f0 = 320 + S.rnd() * 110;
    burst(S, t, { f: 1800, q: 0.8, d: 0.09, v: 0.75 });
    burst(S, t, { ft: 'highpass', f: 4000, d: 0.03, v: 0.3 });
    tone(S, t, { f: 165, to: 70, d: 0.12, v: 0.75 });
    return clang(S, t + 0.004, f0, [1, 1.47, 2.09, 2.56], 0.24, 0.17);
  },
  'crash-heavy'(S, t) {
    const { ctx } = S;
    tone(S, t, { f: 88, to: 32, d: 0.6, sweep: 0.3, v: 1.0 });
    // crunch: driven noise through a falling low-pass
    const g = gain(ctx, 0);
    const end = perc(g.gain, t, 0.8, 0.5 * S.k, 0.003);
    const lp = filter(ctx, 'lowpass', 2600, 0.8);
    lp.frequency.setValueAtTime(2600, t);
    lp.frequency.exponentialRampToValueAtTime(280, t + 0.42 * S.k);
    chain(noise(ctx, t, end + 0.02, 'white'), gain(ctx, 2.5), shaper(ctx, 3, 'none'), lp, g, S.out);
    burst(S, t, { ft: 'highpass', f: 3500, d: 0.05, v: 0.4 });
    clang(S, t + 0.005, 180 + S.rnd() * 60, [1, 1.31, 1.83, 2.44, 3.17], 0.7, 0.15);
    // glass and debris settling
    let last = end;
    const n = 12 + Math.floor(S.rnd() * 5);
    for (let i = 0; i < n; i++) {
      const at = t + 0.03 + S.rnd() * S.rnd() * 0.75;
      last = Math.max(last, tone(S, at, { f: 2500 + S.rnd() * 4500, d: 0.05 + S.rnd() * 0.09, v: 0.04 + S.rnd() * 0.06 }));
    }
    for (let i = 0; i < 5; i++) {
      last = Math.max(last, burst(S, t + 0.1 + S.rnd() * 0.6, { f: 1800 + S.rnd() * 1600, q: 3, d: 0.05, v: 0.12 }));
    }
    return last;
  },
  scrape(S, t) {
    const { ctx } = S;
    const g = gain(ctx, 0);
    const d = 0.26 * S.k;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.42, t + 0.03);
    g.gain.setTargetAtTime(0, t + 0.08, d / 4);
    const end = t + d + 0.25;
    const src = noise(ctx, t, end, 'white');
    const mix = gain(ctx, 1);
    chain(src, filter(ctx, 'bandpass', (1900 + S.rnd() * 500) * S.r, 2.5), mix);
    chain(src, filter(ctx, 'bandpass', (3100 + S.rnd() * 600) * S.r, 4), gain(ctx, 0.6), mix);
    // grit: the panel chattering against the surface
    const grit = gain(ctx, 0.6);
    const lfo = osc(ctx, 'square', 38 + S.rnd() * 24, t, end);
    chain(lfo, gain(ctx, 0.4)).connect(grit.gain);
    chain(mix, grit, filter(ctx, 'lowpass', 5200, 0.6), g, S.out);
    tone(S, t, { type: 'sawtooth', f: 1240 + S.rnd() * 260, to: 1100 + S.rnd() * 300, d: 0.2, v: 0.035, a: 0.03, lp: 3000 });
    return end;
  },
  horn(S, t) {
    const { ctx } = S;
    const g = gain(ctx, 0);
    const end = adsr(g.gain, t, 0.34 * S.k, { a: 0.012, d: 0.05, s: 0.9, r: 0.07, peak: 0.42 });
    const mix = gain(ctx, 0.5);
    for (const [f, det] of [[392, -5], [392, 6], [494, -4], [494, 5]]) {
      osc(ctx, 'sawtooth', f * S.r, t, end + 0.02, det).connect(mix);
    }
    chain(mix, shaper(ctx, 1.5, 'none'), filter(ctx, 'peaking', 1250 * S.r, 1.2, 7), filter(ctx, 'lowpass', 3200, 0.7), g, S.out);
    return end;
  },
  cash(S, t) {
    burst(S, t, { f: 900, q: 1, d: 0.05, v: 0.45 });
    burst(S, t + 0.03, { ft: 'highpass', f: 3500, d: 0.016, v: 0.3 });
    tone(S, t, { f: 180, to: 110, d: 0.06, v: 0.3 });
    bell(S, t + 0.075, D.D7, 0.45, 0.2);
    const end = bell(S, t + 0.175, D.Fs7, 0.7, 0.22);
    for (let i = 0; i < 6; i++) tone(S, t + 0.1 + S.rnd() * 0.28, { f: 4200 + S.rnd() * 3200, d: 0.05, v: 0.035 });
    return end;
  },
  pickup(S, t) {
    [D.D6, D.Fs6, D.A6].forEach((m, i) => {
      tone(S, t + i * 0.055, { type: 'triangle', f: mtof(m), d: 0.16, v: 0.24 });
      tone(S, t + i * 0.055, { f: mtof(m) * 2, d: 0.1, v: 0.07 });
    });
    return burst(S, t + 0.11, { ft: 'highpass', f: 6500, d: 0.08, v: 0.05, fixed: true });
  },
  checkpoint(S, t) {
    burst(S, t, { f: 800, to: 3200, q: 1.2, d: 0.22, v: 0.08, a: 0.04 });
    bell(S, t, D.A5, 0.22, 0.26);
    tone(S, t + 0.1, { type: 'triangle', f: mtof(D.D5), d: 0.5, v: 0.12 });
    return bell(S, t + 0.1, D.D6, 0.6, 0.3);
  },
  'mission-start'(S, t) {
    const s = 0.125;
    [[D.D4, 0], [D.A4, 1], [D.D5, 2], [D.Fs5, 4], [D.A5, 5]].forEach(([m, i]) => {
      tone(S, t + i * s, { type: 'triangle', f: mtof(m), d: 0.22, v: 0.3 });
      tone(S, t + i * s, { type: 'square', f: mtof(m), d: 0.09, v: 0.06, lp: 2400 });
    });
    tone(S, t, { f: mtof(D.D2), d: 0.5, v: 0.5 });
    tone(S, t + 6 * s, { f: mtof(D.D2), d: 1.0, v: 0.55 });
    let end = t;
    for (const m of [D.D4, D.A4, D.D5, D.Fs5]) end = brass(S, t + 6 * s, m, 0.75, 0.085);
    bell(S, t + 6 * s, D.D6, 0.9, 0.12);
    return end;
  },
  'mission-pass'(S, t) {
    const lead = [[D.A4, 0, 0.14], [D.D5, 0.2, 0.1], [D.Fs5, 0.36, 0.1], [D.A5, 0.52, 0.2]];
    for (const [m, at, h] of lead) {
      brass(S, t + at, m, h, 0.16, { cut: 2600 });
      bell(S, t + at, m + 12, 0.25, 0.08);
    }
    for (const m of [D.G4, D.B4, D.D5, D.G5]) brass(S, t + 0.8, m, 0.26, 0.09);
    for (const m of [D.A4, D.Cs5, D.E5, D.A5]) brass(S, t + 1.12, m, 0.26, 0.09);
    let end = t;
    for (const m of [D.D4, D.Fs4, D.A4, D.D5, D.Fs5, D.A5]) end = brass(S, t + 1.44, m, 1.25, 0.075, { cut: 2800 });
    [D.D6, D.Fs6, D.A6, D.D7].forEach((m, i) => bell(S, t + 1.46 + i * 0.07, m, 1.0, 0.1));
    for (const at of [0.8, 1.12, 1.44]) {
      tone(S, t + at, { f: mtof(at === 1.12 ? D.A2 : at === 0.8 ? 43 : D.D2) * 2, to: mtof(at === 1.12 ? D.A2 : at === 0.8 ? 43 : D.D2), sweep: 0.03, d: at === 1.44 ? 1.1 : 0.4, v: 0.5 });
      burst(S, t + at, { ft: 'lowpass', f: 400, d: 0.1, v: 0.3, fixed: true });
    }
    burst(S, t + 1.44, { ft: 'highpass', f: 5000, d: 1.1, v: 0.07, a: 0.01, fixed: true });
    return end;
  },
  'mission-fail'(S, t) {
    [[D.D5, 0], [D.C5, 0.22], [D.Bb4, 0.44], [D.A4, 0.66]].forEach(([m, at]) => {
      brass(S, t + at, m, 0.17, 0.2, { cut: 1300 });
      brass(S, t + at, m - 12, 0.17, 0.12, { cut: 900 });
    });
    let end = t;
    for (const m of [D.D3, D.F3, D.A3, D.D4]) end = brass(S, t + 0.92, m, 1.15, 0.13, { bend: -1.2, cut: 1100 });
    tone(S, t + 0.92, { f: mtof(D.D2), to: mtof(D.D2) * 0.93, sweep: 1.1, d: 1.3, v: 0.5 });
    return end;
  },
  'ui-move'(S, t) {
    burst(S, t, { ft: 'highpass', f: 5000, d: 0.012, v: 0.06, fixed: true });
    return tone(S, t, { f: mtof(D.Fs6), d: 0.05, v: 0.14 });
  },
  'ui-select'(S, t) {
    tone(S, t, { type: 'triangle', f: mtof(D.A5), d: 0.08, v: 0.22 });
    tone(S, t + 0.055, { type: 'triangle', f: mtof(D.D6), d: 0.16, v: 0.24 });
    return tone(S, t + 0.055, { f: mtof(D.D7), d: 0.1, v: 0.05 });
  },
  'ui-back'(S, t) {
    tone(S, t, { type: 'triangle', f: mtof(D.Fs5), d: 0.08, v: 0.2 });
    return tone(S, t + 0.055, { type: 'triangle', f: mtof(D.D5), d: 0.15, v: 0.2 });
  },
  footstep(S, t) {
    const j = 0.85 + S.rnd() * 0.3;
    burst(S, t, { ft: 'lowpass', f: 650 * j, d: 0.05, v: 0.32 });
    tone(S, t, { f: 98 * j, to: 60, d: 0.045, v: 0.25 });
    return burst(S, t + 0.004, { f: 2100 * j, q: 1.5, d: 0.014, v: 0.07 });
  },
  jump(S, t) {
    tone(S, t, { f: 210, to: 430, sweep: 0.12, d: 0.15, v: 0.2, a: 0.01 });
    return burst(S, t, { f: 900, to: 2600, q: 1.2, d: 0.13, v: 0.12, a: 0.02 });
  },
  land(S, t) {
    tone(S, t, { f: 125, to: 55, d: 0.14, v: 0.6 });
    burst(S, t, { ft: 'lowpass', f: 700, d: 0.075, v: 0.45 });
    return burst(S, t + 0.02, { f: 2400, q: 1.2, d: 0.06, v: 0.07 });
  },
  splash(S, t) {
    burst(S, t, { ft: 'lowpass', f: 1800, d: 0.09, v: 0.7 });
    tone(S, t, { f: 92, to: 45, d: 0.22, v: 0.5 });
    burst(S, t + 0.01, { f: 2300, to: 480, q: 0.9, d: 0.75, sweep: 0.6, v: 0.5, a: 0.02 });
    let end = burst(S, t + 0.05, { ft: 'highpass', f: 5000, d: 0.55, v: 0.15, a: 0.06, fixed: true });
    const n = 7 + Math.floor(S.rnd() * 3);
    for (let i = 0; i < n; i++) {
      const f = 320 + S.rnd() * 620;
      end = Math.max(end, tone(S, t + 0.16 + S.rnd() * 0.8, { f, to: f * 1.7, sweep: 0.05, d: 0.06, v: 0.1, a: 0.004 }));
    }
    return end;
  },
  'siren-chirp'(S, t) {
    const { ctx } = S;
    const g = gain(ctx, 0);
    const bp = filter(ctx, 'bandpass', 1300, 0.9);
    let end = t;
    for (const at of [0, 0.2]) {
      const a = t + at * S.k;
      const o = osc(ctx, 'sawtooth', 600 * S.r, a, a + 0.2 * S.k);
      o.frequency.setValueAtTime(600 * S.r, a);
      o.frequency.exponentialRampToValueAtTime(1380 * S.r, a + 0.13 * S.k);
      o.connect(bp);
      g.gain.setValueAtTime(0, a);
      g.gain.linearRampToValueAtTime(0.3, a + 0.012);
      g.gain.setTargetAtTime(0, a + 0.13 * S.k, 0.012);
      end = a + 0.22 * S.k;
    }
    chain(bp, g, S.out);
    return end;
  },
  'phone-buzz'(S, t) {
    const { ctx } = S;
    const g = gain(ctx, 0);
    let end = t;
    for (const at of [0, 0.3]) {
      const a = t + at;
      g.gain.setValueAtTime(0, a);
      g.gain.linearRampToValueAtTime(0.3, a + 0.01);
      g.gain.setTargetAtTime(0, a + 0.19, 0.012);
      end = a + 0.27;
    }
    const mix = gain(ctx, 0.6);
    osc(ctx, 'triangle', 158 * S.r, t, end).connect(mix);
    chain(osc(ctx, 'square', 316 * S.r, t, end), gain(ctx, 0.15), mix);
    chain(noise(ctx, t, end, 'white'), filter(ctx, 'bandpass', 2600, 3), gain(ctx, 0.12), mix);
    const am = gain(ctx, 0.7);
    chain(osc(ctx, 'square', 27, t, end), gain(ctx, 0.3)).connect(am.gain);
    chain(mix, am, filter(ctx, 'lowpass', 1500, 0.7), g, S.out);
    return end;
  },
  countdown(S, t) {
    tone(S, t, { f: mtof(D.A5), hold: 0.11, rel: 0.07, v: 0.26 });
    return tone(S, t, { type: 'triangle', f: mtof(D.A4), hold: 0.11, rel: 0.07, v: 0.16 });
  },
  go(S, t) {
    tone(S, t, { f: mtof(D.A5), to: mtof(D.D6), sweep: 0.04, hold: 0.42, rel: 0.25, v: 0.26 });
    tone(S, t, { f: mtof(D.A6), hold: 0.42, rel: 0.25, v: 0.1 });
    tone(S, t, { type: 'triangle', f: mtof(D.D5), hold: 0.42, rel: 0.25, v: 0.2 });
    return tone(S, t, { type: 'triangle', f: mtof(D.Fs5), hold: 0.42, rel: 0.25, v: 0.1 });
  },
};
export const SFX_NAMES = Object.keys(SFX);

// minimum seconds between retriggers of the same effect (the game may call play() every frame)
const MIN_GAP = { scrape: 0.11, footstep: 0.06, horn: 0.3, 'crash-light': 0.07, 'crash-heavy': 0.15, 'ui-move': 0.03, splash: 0.15, 'siren-chirp': 0.3, 'phone-buzz': 0.4, land: 0.08, jump: 0.08 };
const MUSICAL = new Set(['cash', 'pickup', 'checkpoint', 'mission-start', 'mission-pass', 'mission-fail', 'ui-move', 'ui-select', 'ui-back', 'countdown', 'go']);
const MAX_ACTIVE = 28;
// level trims from offline measurements: big hits stay under the limiter, small cues stay audible over music
const GAIN = { 'crash-heavy': 0.56, 'crash-light': 0.85, 'door-close': 0.7, horn: 0.7, scrape: 1.8, 'ui-move': 1.9, 'ui-select': 1.7, 'ui-back': 1.8, pickup: 1.7, cash: 1.35, 'siren-chirp': 1.6, 'phone-buzz': 1.9, countdown: 1.3 };

// Render one effect into `out` at time t. Shared by the live player and the offline test renderer.
export function renderSfx(ctx, out, name, t, { rate = 1, volume = 1, pan = 0, rnd = Math.random } = {}) {
  const fn = SFX[name];
  if (!fn) return { end: t, nodes: [] };
  const g = gain(ctx, volume * (GAIN[name] ?? 1));
  const p = panner(ctx, pan);
  chain(g, p, out);
  const jitter = MUSICAL.has(name) ? 1 : 0.96 + rnd() * 0.08;
  const r = clamp(rate, 0.25, 4) * jitter;
  const end = fn({ ctx, out: g, r, k: 1 / clamp(rate, 0.25, 4), rnd }, t);
  return { end, nodes: [g, p] };
}

export function createSfxPlayer(sh) {
  const last = new Map();
  const rnd = rng32(1357);
  let active = 0;
  return {
    play(name, { x, z, volume = 1, rate = 1 } = {}) {
      const ctx = sh.ctx;
      if (!ctx || !SFX[name]) return false;
      const now = ctx.currentTime;
      const gap = MIN_GAP[name] ?? 0.02;
      if (now - (last.get(name) ?? -9) < gap || active >= MAX_ACTIVE) return false;
      let pan = 0;
      let vol = Number.isFinite(volume) ? clamp(volume, 0, 2) : 1;
      if (Number.isFinite(x) && Number.isFinite(z)) {
        const s = spatial(sh.listener, x, z, { ref: 9, max: 120, rolloff: 1.5 });
        if (s.gain < 0.004) return false;
        vol *= s.gain;
        pan = s.pan;
      }
      last.set(name, now);
      const { end, nodes } = renderSfx(ctx, sh.out, name, now + 0.008, { rate: Number.isFinite(rate) ? rate : 1, volume: vol, pan, rnd });
      active++;
      setTimeout(() => {
        active--;
        for (const n of nodes) { try { n.disconnect(); } catch { /* gone */ } }
      }, Math.max(50, (end - now) * 1000 + 150));
      return true;
    },
    get active() { return active; },
  };
}

// ---------------------------------------------------------------- Harbour Patrol siren
// An original pattern: four hi-lo steps a fourth apart, then one long rise-and-fall wail.
const SIREN_CYCLE = 2.6;
function scheduleSirenCycle(freq, t) {
  const hi = 932, lo = 698;
  for (let i = 0; i < 4; i++) {
    freq.setValueAtTime(i % 2 ? lo : hi, t + i * 0.32);
  }
  freq.setValueAtTime(620, t + 1.28);
  freq.exponentialRampToValueAtTime(1280, t + 1.98);
  freq.exponentialRampToValueAtTime(640, t + 2.6);
}
export function buildSirenVoice(ctx, out, t0 = ctx.currentTime) {
  const cs = constant(ctx, 700, t0);
  const a = osc(ctx, 'sawtooth', 0, t0);
  const b = osc(ctx, 'square', 0, t0, null, 9);
  cs.connect(a.frequency);
  cs.connect(b.frequency);
  const mix = gain(ctx, 1);
  chain(a, gain(ctx, 0.55), mix);
  chain(b, gain(ctx, 0.25), mix);
  const horn = filter(ctx, 'bandpass', 1150, 0.8);
  const lp = filter(ctx, 'lowpass', 4200, 0.7);
  const vg = gain(ctx, 0);
  const pan = panner(ctx, 0);
  chain(mix, horn, lp, vg, pan, out);
  let next = t0;
  return {
    schedule(until) {
      while (next < until) { scheduleSirenCycle(cs.offset, next); next += SIREN_CYCLE; }
    },
    place(t, level, panV, far) {
      glide(vg.gain, level, t, 0.08);
      glide(pan.pan, panV, t, 0.1);
      glide(lp.frequency, 4200 - 2800 * far, t, 0.2);
    },
    release(t) {
      vg.gain.cancelScheduledValues(t);
      vg.gain.setTargetAtTime(0, t, 0.05);
      for (const s of [cs, a, b]) s.stop(t + 0.4);
    },
  };
}

const MAX_SIRENS = 2;
export const SIREN_LEVEL = 0.4; // loud enough to cut through the radio when the patrol car is on your tail
export function createSirens(sh) {
  const entries = new Map();
  return {
    set(id, on, x, z) {
      let e = entries.get(id);
      if (!on) {
        if (e) { if (e.voice && sh.ctx) e.voice.release(sh.ctx.currentTime); entries.delete(id); }
        return;
      }
      if (!e) { e = { id, x: 0, z: 0, hasPos: false, voice: null }; entries.set(id, e); }
      if (Number.isFinite(x) && Number.isFinite(z)) { e.x = x; e.z = z; e.hasPos = true; }
    },
    tick() {
      const ctx = sh.ctx;
      if (!ctx || !entries.size) return;
      const now = ctx.currentTime;
      const list = [...entries.values()].map((e) => ({ e, s: e.hasPos ? spatial(sh.listener, e.x, e.z, { ref: 14, max: 260, rolloff: 1.4 }) : { gain: 0.6, pan: 0, dist: 10 } }));
      list.sort((p, q) => q.s.gain * (q.e.voice ? 1.25 : 1) - p.s.gain * (p.e.voice ? 1.25 : 1));
      list.forEach(({ e, s }, i) => {
        if (i < MAX_SIRENS && s.gain > 0.004) {
          if (!e.voice) e.voice = buildSirenVoice(ctx, sh.out, now + 0.02);
          e.voice.schedule(now + 0.5);
          e.voice.place(now, s.gain * SIREN_LEVEL, s.pan, clamp(s.dist / 200));
        } else if (e.voice) { e.voice.release(now); e.voice = null; }
      });
    },
    reset() {
      for (const e of entries.values()) { if (e.voice && sh.ctx) e.voice.release(sh.ctx.currentTime); e.voice = null; }
    },
    get count() { return entries.size; },
  };
}
