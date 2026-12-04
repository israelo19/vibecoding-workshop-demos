// Marlow Bay audio — the ambience bed.
// Continuous layers (air, surf, city hum, night insects) crossfade towards targets derived from
// ambience({ district, night, nearWater, traffic }); on top of them sparse, randomly timed events
// (gulls, songbirds, crickets, harbour clanks, a far ship horn, passing traffic) are scheduled with a look-ahead.

import { clamp, osc, noise, gain, filter, panner, chain, perc, glide, reverbIR, rng32 } from './core.js';

const HUM = { downtown: 1, oldtown: 0.5, strand: 0.3, docks: 0.55, heights: 0.2, park: 0.12 };
const CRICKET = { downtown: 0.2, oldtown: 0.55, strand: 0.6, docks: 0.3, heights: 0.9, park: 1 };
const BIRDS = { downtown: 0.1, oldtown: 0.4, strand: 0.15, docks: 0.05, heights: 0.7, park: 1 };
const TOWN = { downtown: 0.4, oldtown: 1, strand: 0.6, docks: 0.2, heights: 0.8, park: 0.6 }; // small signs of life

export function ambienceTargets({ district = 'oldtown', night = 0, nearWater = 0, traffic = 0.3, off = false } = {}) {
  if (off) return { air: 0, surf: 0, gulls: 0, hum: 0, whoosh: 0, crickets: 0, birds: 0, harbour: 0, lap: 0, town: 0 };
  const n = clamp(+night || 0);
  const w = clamp(nearWater === true ? 1 : +nearWater || 0);
  const tr = clamp(+traffic || 0);
  const docks = district === 'docks';
  const strand = district === 'strand';
  return {
    air: 0.5 + (district === 'heights' ? 0.3 : strand ? 0.2 : 0),
    surf: w * (strand ? 1 : docks ? 0.45 : 0.75),
    gulls: clamp(w * (strand || docks ? 1 : 0.6) + (docks ? 0.3 : 0)) * (1 - 0.88 * n),
    hum: (HUM[district] ?? 0.4) * (0.5 + 0.5 * tr) * (1 - 0.35 * n),
    whoosh: tr * (0.3 + 0.7 * (HUM[district] ?? 0.4)),
    crickets: n * (CRICKET[district] ?? 0.5),
    birds: (1 - n) * (1 - n) * (BIRDS[district] ?? 0.3),
    harbour: docks ? 1 : w * 0.22,
    lap: w * (docks ? 1 : 0.4),
    town: (1 - 0.75 * n) * (TOWN[district] ?? 0.5),
  };
}
const KEYS = ['air', 'surf', 'gulls', 'hum', 'whoosh', 'crickets', 'birds', 'harbour', 'lap', 'town'];

export function buildAmbience(ctx, out, { seed = 2024, t0 = ctx.currentTime } = {}) {
  const rnd = rng32(seed);
  const bus = gain(ctx, 1.1);
  bus.connect(out);
  const send = gain(ctx, 1);
  const conv = ctx.createConvolver();
  conv.buffer = reverbIR(ctx, 2.4, { damp: 0.6, predelay: 0.03, early: 0.2 });
  chain(send, conv, gain(ctx, 0.5), bus);

  const lvl = {}; // smoothed layer levels (JS side, used by the event generators)
  const tgt = {};
  for (const k of KEYS) { lvl[k] = 0; tgt[k] = 0; }

  // ---- continuous beds
  const sources = [];
  const src = (color) => { const s = noise(ctx, t0, null, color); sources.push(s); return s; };
  // air: soft wideband wind
  const airG = gain(ctx, 0);
  const airF = filter(ctx, 'lowpass', 1300, 0.5);
  const breeze = gain(ctx, 0.8);
  chain(src('pink'), airF, breeze, airG, bus);
  // the breeze comes and goes
  const airLfo = osc(ctx, 'sine', 0.11, t0);
  chain(airLfo, gain(ctx, 0.2)).connect(breeze.gain);
  const airLfo2 = osc(ctx, 'sine', 0.043, t0);
  chain(airLfo2, gain(ctx, 280)).connect(airF.frequency);
  // surf: swell + foam, shaped per wave by the scheduler
  const surfG = gain(ctx, 0);
  const swellF = filter(ctx, 'lowpass', 500, 0.6);
  const swellG = gain(ctx, 0.25);
  const foamG = gain(ctx, 0.02);
  const surfPan = panner(ctx, 0);
  chain(src('pink'), swellF, swellG, surfPan);
  chain(src('white'), filter(ctx, 'highpass', 2600, 0.6), filter(ctx, 'lowpass', 7500, 0.6), foamG, surfPan);
  chain(surfPan, surfG, bus);
  // city hum: low rumble + mid 'air conditioning' band
  const humG = gain(ctx, 0);
  const humDrift = gain(ctx, 0.85);
  chain(src('brown'), filter(ctx, 'lowpass', 150, 0.7), gain(ctx, 1.2), humDrift);
  chain(src('pink'), filter(ctx, 'bandpass', 480, 0.45), gain(ctx, 0.42), humDrift);
  chain(humDrift, humG, bus);
  // the hum breathes slowly so it never reads as a static tone
  const humLfo = osc(ctx, 'sine', 0.07, t0);
  sources.push(humLfo);
  chain(humLfo, gain(ctx, 0.15)).connect(humDrift.gain);
  // night insects: a narrow shimmering band with fast tremolo
  const bugG = gain(ctx, 0);
  const bugAM = gain(ctx, 0.55);
  const bugLfo = osc(ctx, 'sine', 21, t0);
  sources.push(bugLfo, airLfo, airLfo2);
  chain(bugLfo, gain(ctx, 0.45)).connect(bugAM.gain);
  chain(src('white'), filter(ctx, 'bandpass', 5600, 9), bugAM, bugG, bus);

  // ---- event voices
  const ev = (panV, wet) => {
    const g = gain(ctx, 1);
    const p = panner(ctx, panV);
    chain(g, p, bus);
    if (wet) chain(p, gain(ctx, wet), send);
    return g;
  };
  function blip(o, t, { type = 'sine', f, to, sweep, d, v, a = 0.004 }) {
    const g = gain(ctx, 0);
    const end = perc(g.gain, t, v, d, a);
    const os = osc(ctx, type, f, t, end + 0.02);
    if (to) { os.frequency.setValueAtTime(f, t); os.frequency.exponentialRampToValueAtTime(to, t + (sweep ?? d)); }
    chain(os, g, o);
    return end;
  }
  function hiss(o, t, { color = 'white', ft = 'bandpass', f, to, q = 1, d, v, a = 0.004 }) {
    const g = gain(ctx, 0);
    const end = perc(g.gain, t, v, d, a);
    const fl = filter(ctx, ft, f, q);
    if (to) { fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(to, t + d * 0.9); }
    chain(noise(ctx, t, end + 0.02, color), fl, g, o);
    return end;
  }

  function gull(t, level) {
    const o = ev(rnd() * 1.6 - 0.8, 0.6);
    const base = 1250 + rnd() * 500;
    const calls = 2 + Math.floor(rnd() * 4);
    const v = 0.075 * level * (0.4 + rnd() * 0.6);
    let at = t;
    for (let i = 0; i < calls; i++) {
      const len = 0.16 + rnd() * 0.12;
      const g = gain(ctx, 0);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(v, at + 0.03);
      g.gain.setTargetAtTime(0, at + len * 0.6, len * 0.15);
      const os = osc(ctx, 'sawtooth', base, at, at + len + 0.3);
      os.frequency.setValueAtTime(base * 0.8, at);
      os.frequency.linearRampToValueAtTime(base * (1.5 + rnd() * 0.2), at + len * 0.3);
      os.frequency.linearRampToValueAtTime(base * (0.95 - i * 0.03), at + len);
      chain(os, filter(ctx, 'bandpass', base * 1.9, 3), g, o);
      at += len + 0.07 + rnd() * 0.1 + (i === 0 && rnd() < 0.4 ? 0.2 : 0);
    }
  }
  function cricket(t, level, voice) {
    const o = ev(voice.pan, 0.15);
    const pulses = 3 + (rnd() < 0.4 ? 1 : 0);
    const g = gain(ctx, 0);
    const v = 0.011 * level * voice.vol;
    for (let i = 0; i < pulses; i++) {
      const a = t + i * 0.021;
      g.gain.setValueAtTime(0, a);
      g.gain.linearRampToValueAtTime(v, a + 0.004);
      g.gain.setTargetAtTime(0, a + 0.009, 0.003);
    }
    const end = t + pulses * 0.021 + 0.03;
    chain(osc(ctx, 'sine', voice.f, t, end), g, o);
  }
  function bird(t, level) {
    const o = ev(rnd() * 1.6 - 0.8, 0.35);
    const style = Math.floor(rnd() * 3);
    const base = 2600 + rnd() * 1800;
    const v = 0.03 * level * (0.4 + rnd() * 0.6);
    const n = 2 + Math.floor(rnd() * 5);
    let at = t;
    for (let i = 0; i < n; i++) {
      if (style === 0) blip(o, at, { f: base, to: base * 1.35, sweep: 0.05, d: 0.07, v });
      else if (style === 1) blip(o, at, { f: base * 1.3, to: base * 0.85, sweep: 0.07, d: 0.09, v });
      else { blip(o, at, { f: base, to: base * 1.2, sweep: 0.03, d: 0.04, v }); blip(o, at + 0.05, { f: base * 1.25, d: 0.05, v: v * 0.8 }); }
      at += 0.09 + rnd() * 0.07 + (style === 2 ? 0.06 : 0);
    }
  }
  function clank(t, level) {
    const o = ev(rnd() * 1.4 - 0.7, 0.9);
    const f0 = 190 + rnd() * 260;
    const v = 0.06 * level * (0.4 + rnd() * 0.6);
    [1, 1.52, 2.31, 2.92, 4.1].forEach((r, i) => blip(o, t, { type: 'triangle', f: f0 * r, d: 0.9 - i * 0.14, v: v * (1 - i * 0.15), a: 0.002 }));
    hiss(o, t, { f: 1500, q: 0.8, d: 0.05, v: v * 1.2 });
    if (rnd() < 0.35) clankEcho(t + 0.18 + rnd() * 0.2, f0, v * 0.5, o);
  }
  function clankEcho(t, f0, v, o) {
    [1, 1.52, 2.31].forEach((r, i) => blip(o, t, { type: 'triangle', f: f0 * r, d: 0.5 - i * 0.1, v, a: 0.002 }));
  }
  function chain_rattle(t, level) {
    const o = ev(rnd() * 1.4 - 0.7, 0.6);
    const n = 5 + Math.floor(rnd() * 6);
    let at = t;
    for (let i = 0; i < n; i++) {
      hiss(o, at, { f: 2400 + rnd() * 1800, q: 5, d: 0.035, v: 0.03 * level * (0.4 + rnd() * 0.6) });
      at += 0.03 + rnd() * 0.07;
    }
  }
  function shipHorn(t, level) {
    const o = ev(rnd() * 0.8 - 0.4, 1.2);
    const g = gain(ctx, 0);
    const len = 1.8 + rnd() * 0.8;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05 * level, t + 0.25);
    g.gain.setTargetAtTime(0, t + len, 0.25);
    const lp = filter(ctx, 'lowpass', 420, 0.8);
    for (const f of [98, 98.7, 123.5]) osc(ctx, 'sawtooth', f, t, t + len + 1.6).connect(lp);
    chain(lp, g, o);
  }
  function buoyBell(t, level) {
    const o = ev(rnd() * 1.4 - 0.7, 0.9);
    const v = 0.016 * level;
    const f = 1320 + rnd() * 80;
    const hits = rnd() < 0.5 ? 1 : 2;
    for (let i = 0; i < hits; i++) {
      const at = t + i * (0.5 + rnd() * 0.3);
      blip(o, at, { f, d: 1.6, v });
      blip(o, at, { f: f * 2.76, d: 0.7, v: v * 0.35 });
      blip(o, at, { f: f * 5.4, d: 0.25, v: v * 0.15 });
    }
  }
  function lapWave(t, level) {
    const o = ev(rnd() * 1.2 - 0.6, 0.1);
    const f = 380 + rnd() * 500;
    hiss(o, t, { color: 'pink', f, to: f * (1.3 + rnd() * 0.6), q: 1.4, d: 0.35 + rnd() * 0.3, v: 0.16 * level * (0.4 + rnd() * 0.6), a: 0.09 });
    if (rnd() < 0.4) blip(o, t + 0.12, { f: 240 + rnd() * 200, to: 520 + rnd() * 200, sweep: 0.05, d: 0.06, v: 0.02 * level });
  }
  // --- little signs of life for the quieter streets
  function bikeBell(t, level) {
    const o = ev(rnd() * 1.6 - 0.8, 0.5);
    const v = 0.014 * level * (0.5 + rnd() * 0.5);
    const f = 2050 + rnd() * 300;
    for (let i = 0; i < 2; i++) {
      const at = t + i * 0.16;
      blip(o, at, { f, d: 0.5, v });
      blip(o, at, { f: f * 1.26, d: 0.35, v: v * 0.6 });
      blip(o, at, { f: f * 2.41, d: 0.12, v: v * 0.3 });
    }
  }
  function dog(t, level) {
    const o = ev(rnd() * 1.6 - 0.8, 1.1);
    const v = 0.03 * level * (0.4 + rnd() * 0.6);
    const pitch = 330 + rnd() * 160;
    const barks = 2 + Math.floor(rnd() * 3);
    let at = t;
    for (let i = 0; i < barks; i++) {
      const g = gain(ctx, 0);
      perc(g.gain, at, v, 0.13, 0.008);
      const os = osc(ctx, 'sawtooth', pitch * 1.25, at, at + 0.2);
      os.frequency.exponentialRampToValueAtTime(pitch * 0.8, at + 0.1);
      chain(os, filter(ctx, 'bandpass', 760 + rnd() * 200, 2.2), g, o);
      hiss(o, at, { f: 1200, q: 1, d: 0.07, v: v * 0.5 });
      at += 0.26 + rnd() * 0.22 + (i === 1 && rnd() < 0.5 ? 0.3 : 0);
    }
  }
  function chimes(t, level) {
    const o = ev(rnd() * 1.4 - 0.7, 0.8);
    const set = [1568, 1760, 2093, 2349, 2637, 3136];
    const n = 3 + Math.floor(rnd() * 4);
    let at = t;
    for (let i = 0; i < n; i++) {
      const f = set[Math.floor(rnd() * set.length)];
      const v = 0.008 * level * (0.4 + rnd() * 0.6);
      blip(o, at, { f, d: 1.4, v });
      blip(o, at, { f: f * 2.76, d: 0.5, v: v * 0.3 });
      at += 0.12 + rnd() * 0.5;
    }
  }
  function whoosh(t, level) {
    const dir = rnd() < 0.5 ? -1 : 1;
    const g = gain(ctx, 0);
    const p = panner(ctx, -0.8 * dir);
    const len = 2.2 + rnd() * 1.6;
    const v = 0.05 * level * (0.4 + rnd() * 0.6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + len * 0.5);
    g.gain.linearRampToValueAtTime(0, t + len);
    p.pan.setValueAtTime(-0.8 * dir, t);
    p.pan.linearRampToValueAtTime(0.8 * dir, t + len);
    const f = filter(ctx, 'bandpass', 260, 0.7);
    const top = 520 + rnd() * 380;
    f.frequency.setValueAtTime(260, t);
    f.frequency.linearRampToValueAtTime(top, t + len * 0.5);
    f.frequency.linearRampToValueAtTime(220, t + len);
    chain(noise(ctx, t, t + len + 0.05, 'pink'), f, g, p, bus);
  }

  // ---- surf waves
  let waveAt = t0 + 0.3;
  function surfWave(t) {
    const rise = 1.5 + rnd() * 1.1;
    const fall = 3.2 + rnd() * 1.6;
    const peak = 0.65 + rnd() * 0.35;
    swellG.gain.setTargetAtTime(peak, t, rise / 3);
    swellF.frequency.setTargetAtTime(1500 + rnd() * 1400, t, rise / 2.5);
    swellG.gain.setTargetAtTime(0.22, t + rise, fall / 3);
    swellF.frequency.setTargetAtTime(420, t + rise, fall / 3);
    foamG.gain.setTargetAtTime(0.16 * peak, t + rise * 0.75, 0.25);
    foamG.gain.setTargetAtTime(0.015, t + rise + 0.5, fall / 3.2);
    surfPan.pan.setTargetAtTime(rnd() * 0.8 - 0.4, t, 2);
    return rise + fall * (0.55 + rnd() * 0.5);
  }

  // ---- stochastic generators: { key, next, every(level) → seconds, fire(t, level) }
  const crickets = [
    { f: 4300, pan: -0.6, vol: 1, next: 0, rate: 0.52 },
    { f: 4720, pan: 0.5, vol: 0.7, next: 0, rate: 0.61 },
    { f: 3980, pan: 0.1, vol: 0.5, next: 0, rate: 0.83 },
  ];
  const gens = [
    { key: 'gulls', next: t0 + 1 + rnd() * 3, every: (l) => (3.5 + rnd() * 9) / (0.35 + l), fire: gull },
    { key: 'birds', next: t0 + 0.5 + rnd() * 2, every: (l) => (1.2 + rnd() * 5) / (0.3 + l), fire: bird },
    { key: 'harbour', next: t0 + 1.5 + rnd() * 3, every: (l) => (2.5 + rnd() * 7) / (0.3 + l), fire: (t, l) => (rnd() < 0.3 ? chain_rattle(t, l) : clank(t, l)) },
    { key: 'harbour', next: t0 + 12 + rnd() * 20, every: () => 35 + rnd() * 50, fire: shipHorn, min: 0.5 },
    { key: 'harbour', next: t0 + 4 + rnd() * 8, every: () => 9 + rnd() * 16, fire: buoyBell },
    { key: 'lap', next: t0 + 0.4, every: (l) => (0.5 + rnd() * 1.6) / (0.4 + l), fire: lapWave },
    { key: 'whoosh', next: t0 + 2 + rnd() * 3, every: (l) => (2.5 + rnd() * 6) / (0.25 + l), fire: whoosh },
    { key: 'town', next: t0 + 3 + rnd() * 8, every: (l) => (9 + rnd() * 16) / (0.3 + l), fire: bikeBell, min: 0.25 },
    { key: 'town', next: t0 + 6 + rnd() * 14, every: (l) => (16 + rnd() * 30) / (0.3 + l), fire: dog, min: 0.3 },
    { key: 'town', next: t0 + 5 + rnd() * 10, every: (l) => (12 + rnd() * 22) / (0.3 + l), fire: chimes, min: 0.45 },
  ];

  let lastT = t0;
  return {
    levels: lvl,
    set(params) { Object.assign(tgt, ambienceTargets(params)); },
    // advance the bed: smooth levels up to `now`, schedule events in [now, now + ahead)
    tick(now, ahead = 0.4) {
      const dt = Math.max(0, now - lastT);
      lastT = now;
      const k = 1 - Math.exp(-dt / 1.3);
      for (const key of KEYS) lvl[key] += (tgt[key] - lvl[key]) * k;
      glide(airG.gain, 0.2 * lvl.air, now, 0.4);
      glide(surfG.gain, 0.4 * lvl.surf, now, 0.4);
      glide(humG.gain, 0.24 * lvl.hum, now, 0.4);
      glide(bugG.gain, 0.4 * lvl.crickets, now, 0.4);
      const until = now + ahead;
      while (waveAt < until) waveAt += surfWave(Math.max(waveAt, now));
      for (const g of gens) {
        if (g.next >= until) continue;
        const l = lvl[g.key];
        if (l > (g.min ?? 0.04)) g.fire(Math.max(g.next, now + 0.01), l);
        g.next = Math.max(g.next, now) + (l > 0.04 ? g.every(l) : 0.7);
      }
      for (const c of crickets) {
        if (c.next >= until) continue;
        if (lvl.crickets > 0.04) cricket(Math.max(c.next, now + 0.01), lvl.crickets, c);
        c.next = Math.max(c.next, now) + c.rate * (0.9 + rnd() * 0.25) + (rnd() < 0.08 ? 1.5 + rnd() * 2 : 0);
      }
    },
    // jump the smoothed levels straight to their targets (offline rendering)
    snap() { for (const key of KEYS) lvl[key] = tgt[key]; },
    stop(t) {
      bus.gain.setTargetAtTime(0, t, 0.05);
      for (const s of sources) s.stop(t + 0.4);
    },
  };
}
