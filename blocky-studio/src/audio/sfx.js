// Pegtown audio — the 31 sound effects. Each one is a small hand-built gesture made from the toy-box voices.
// Signature: (E, o, t, s) where o = { dry, room, hall } buses and
// s = { v: volume, p: pitch factor, ts: time scale, j(cents): random pitch factor, r(): 0..1, combo, mem }.

import { partial, noiseHit, marimba, kalimba, toyPiano, musicBox, glock, thump, woodblock } from './synth.js';

const st = (n) => Math.pow(2, n / 12);

// Coins climb this ladder while you keep collecting, then reset after a pause.
const COIN_LADDER = [0, 2, 4, 7, 9, 12, 14, 16];
export const COIN_COMBO_WINDOW = 1.3; // seconds
export const COIN_COMBO_MAX = COIN_LADDER.length - 1;

const CHIME_SET = [1046.5, 1318.5, 1174.7, 1568.0, 1396.9, 1760.0];

const WIN_UNIT = 60 / 132 / 4;
/** Seconds from the start of the 'win' phrase to the next downbeat — where a chained victory sting comes in. */
export const WIN_TO_STING = WIN_UNIT * 8;

export const SFX = {
  // ---- movement -----------------------------------------------------------
  jump(E, o, t, s) {
    const f = 340 * s.p * s.j(45);
    partial(E, o.room, t, f, 0.3 * s.v, 0.16, { to: f * 1.9, glide: 0.1, a: 0.004 });
    partial(E, o.room, t, f, 0.12 * s.v, 0.13, { to: f * 1.9, glide: 0.1, a: 0.004, type: 'triangle' });
    partial(E, o.room, t, f * 2, 0.08 * s.v, 0.09, { to: f * 3.8, glide: 0.1, a: 0.004 });
    noiseHit(E, o.dry, t, 0.07 * s.v, 0.06, { type: 'lowpass', f: 1400, to: 600, a: 0.003 });
    woodblock(E, o.dry, t, 520 * s.p * s.j(60), 0.25 * s.v);
  },

  'double-jump'(E, o, t, s) {
    const f = 430 * s.p * s.j(35);
    partial(E, o.room, t, f, 0.25 * s.v, 0.13, { to: f * 1.5, glide: 0.07, a: 0.003 });
    partial(E, o.room, t + 0.055 * s.ts, f * 1.5, 0.24 * s.v, 0.2, { to: f * 2.25, glide: 0.09, a: 0.003 });
    glock(E, o.hall, t + 0.075 * s.ts, f * 3, 0.42 * s.v);
    noiseHit(E, o.room, t, 0.05 * s.v, 0.12, { f: 900, to: 2600, glide: 0.2, q: 0.9, a: 0.07 });
  },

  land(E, o, t, s) {
    const j = s.j(80);
    partial(E, o.dry, t, 160 * s.p * j, 0.28 * s.v, 0.13, { to: 66 * s.p, glide: 0.08 });
    partial(E, o.dry, t, 440 * s.p * j, 0.2 * s.v, 0.045, { to: 300 * s.p * j, glide: 0.03 });
    noiseHit(E, o.dry, t, 0.24 * s.v, 0.06, { type: 'lowpass', f: 1100, to: 320 });
    woodblock(E, o.room, t + 0.004, 330 * s.p * j, 0.8 * s.v);
  },

  step(E, o, t, s) {
    s.mem.step = !s.mem.step;
    const f = (s.mem.step ? 560 : 468) * s.p * s.j(90);
    woodblock(E, o.dry, t, f, 0.3 * s.v * (0.8 + 0.4 * s.r()));
    noiseHit(E, o.dry, t, 0.045 * s.v, 0.03, { type: 'lowpass', f: 900 });
  },

  bounce(E, o, t, s) {
    const f = 190 * s.p * s.j(60);
    partial(E, o.room, t, f, 0.4 * s.v, 0.3, {
      bend: [[0.05, f * 2.4], [0.3, f * 1.55]], a: 0.003, vib: { rate: 21, cents: 110, decay: 0.26 },
    });
    partial(E, o.room, t, f * 2, 0.07 * s.v, 0.16, { bend: [[0.05, f * 4.8], [0.2, f * 3.1]], a: 0.003 });
    noiseHit(E, o.dry, t, 0.1 * s.v, 0.03, { type: 'lowpass', f: 650 });
  },

  whoosh(E, o, t, s) {
    noiseHit(E, o.room, t, 0.2 * s.v, 0.2, { f: 350 * s.p, to: 2200 * s.p, glide: 0.2, q: 1.4, a: 0.14 });
    noiseHit(E, o.room, t + 0.1, 0.09 * s.v, 0.22, { f: 1800 * s.p, to: 400 * s.p, glide: 0.25, q: 1.0, a: 0.08 });
  },

  boost(E, o, t, s) {
    noiseHit(E, o.room, t, 0.17 * s.v, 0.18, { f: 500, to: 3000, glide: 0.2, q: 1.6, a: 0.1 });
    partial(E, o.room, t, 180 * s.p, 0.2 * s.v, 0.14, { to: 720 * s.p, glide: 0.2, a: 0.1, type: 'triangle' });
    const ticks = [0, 0.042, 0.076, 0.102, 0.122];
    for (let i = 0; i < ticks.length; i++) {
      woodblock(E, o.dry, t + ticks[i] * s.ts, (640 + i * 95) * s.p, (0.2 + i * 0.05) * s.v);
    }
  },

  splash(E, o, t, s) {
    noiseHit(E, o.room, t, 0.26 * s.v, 0.3, { f: 2300, to: 480, glide: 0.25, q: 0.7, a: 0.004 });
    noiseHit(E, o.room, t, 0.1 * s.v, 0.12, { type: 'highpass', f: 2800, q: 0.5, a: 0.002 });
    partial(E, o.dry, t, 150 * s.p, 0.3 * s.v, 0.12, { to: 70, glide: 0.1 });
    for (let i = 0; i < 5; i++) {
      const tt = t + 0.07 + s.r() * 0.34;
      const f = (480 + s.r() * 900) * s.p;
      partial(E, o.room, tt, f, 0.13 * s.v, 0.06, { to: f * 1.9, glide: 0.05 });
    }
  },

  teleport(E, o, t, s) {
    const base = 523.25 * s.p;
    const run = [0, 2, 4, 7, 9, 12, 14, 16, 19];
    for (let i = 0; i < run.length; i++) {
      musicBox(E, o.hall, t + i * 0.034 * s.ts, base * st(run[i]), (0.4 + i * 0.045) * s.v);
    }
    noiseHit(E, o.hall, t, 0.09 * s.v, 0.12, { f: 600, to: 3600, glide: 0.3, q: 2, a: 0.28 });
    partial(E, o.room, t, 220 * s.p, 0.13 * s.v, 0.1, {
      to: 1760 * s.p, glide: 0.32, a: 0.25, vib: { rate: 14, cents: 40, decay: 0.3 },
    });
    partial(E, o.dry, t + 0.34 * s.ts, 700 * s.p, 0.2 * s.v, 0.05, { to: 1500 * s.p, glide: 0.03 });
  },

  // ---- collecting & progress ----------------------------------------------
  coin(E, o, t, s) {
    const f = 659.26 * s.p * st(COIN_LADDER[Math.min(s.combo, COIN_COMBO_MAX)]);
    marimba(E, o.room, t, f, 0.5 * s.v);
    glock(E, o.hall, t, f, 0.7 * s.v);
    glock(E, o.hall, t + 0.07 * s.ts, f * 1.4983, 0.95 * s.v);
  },

  gem(E, o, t, s) {
    const f = 783.99 * s.p * s.j(12);
    const arp = [0, 4, 7, 12];
    for (let i = 0; i < arp.length; i++) {
      const tt = t + i * 0.058 * s.ts;
      musicBox(E, o.hall, tt, f * st(arp[i]), (0.55 + i * 0.08) * s.v);
      glock(E, o.hall, tt, f * st(arp[i]), 0.4 * s.v);
    }
    glock(E, o.hall, t + 0.24 * s.ts, f * 2.006, 0.5 * s.v);
    kalimba(E, o.room, t, f * 0.5, 0.5 * s.v);
  },

  checkpoint(E, o, t, s) {
    const f = 587.33 * s.p; // D5 → A5: a rising fifth, the second note left to ring
    const t2 = t + 0.17 * s.ts;
    thump(E, o.dry, t, 0.28 * s.v);
    marimba(E, o.room, t, f, 0.9 * s.v);
    kalimba(E, o.room, t, f * 0.5, 0.5 * s.v);
    glock(E, o.hall, t, f * 2, 0.5 * s.v);
    marimba(E, o.room, t2, f * 1.4983, 1.0 * s.v);
    musicBox(E, o.hall, t2, f * 1.4983, 0.6 * s.v);
    glock(E, o.hall, t2, f * 2.9966, 0.62 * s.v);
    glock(E, o.hall, t2 + 0.09 * s.ts, f * 2.5198, 0.3 * s.v);
  },

  'power-up'(E, o, t, s) {
    const notes = [523.25, 659.26, 783.99, 1046.5, 1318.5];
    const iv = 0.064 * s.ts;
    for (let i = 0; i < notes.length; i++) {
      toyPiano(E, o.room, t + i * iv, notes[i] * s.p, (0.6 + i * 0.08) * s.v);
      marimba(E, o.room, t + i * iv, notes[i] * 0.5 * s.p, 0.45 * s.v);
    }
    glock(E, o.hall, t + notes.length * iv, 1568 * s.p, 0.7 * s.v);
    glock(E, o.hall, t + notes.length * iv + 0.05 * s.ts, 2093 * s.p, 0.45 * s.v);
  },

  chime(E, o, t, s) {
    s.mem.chime = ((s.mem.chime || 0) + 1 + Math.floor(s.r() * 2)) % CHIME_SET.length;
    const f = CHIME_SET[s.mem.chime] * s.p;
    glock(E, o.hall, t, f, 0.85 * s.v);
    glock(E, o.hall, t + 0.012, f * 1.004, 0.35 * s.v);
    musicBox(E, o.hall, t, f * 0.5, 0.5 * s.v);
  },

  pop(E, o, t, s) {
    const f = 420 * s.p * s.j(200);
    partial(E, o.dry, t, f, 0.45 * s.v, 0.055, { to: f * 2.6, glide: 0.03, a: 0.001 });
    noiseHit(E, o.dry, t, 0.09 * s.v, 0.012, { f: 2400, q: 1 });
  },

  // ---- outcomes -----------------------------------------------------------
  die(E, o, t, s) {
    // bonk → a little "wooo" → the peg clatters to rest like a dropped clothes-pin
    const p = s.p;
    woodblock(E, o.dry, t, 370 * p * s.j(60), 0.85 * s.v);
    partial(E, o.dry, t, 130 * p, 0.14 * s.v, 0.1, { to: 75 * p, glide: 0.08 });
    partial(E, o.room, t + 0.02, 520 * p, 0.2 * s.v, 0.12, { to: 170 * p, glide: 0.3, a: 0.02, hold: 0.16 });
    partial(E, o.room, t + 0.02, 1040 * p, 0.03 * s.v, 0.1, { to: 340 * p, glide: 0.3, a: 0.02, hold: 0.12 });
    const pitches = [620, 470, 740, 410, 560, 350, 500, 330];
    let dt = 0.125 * s.ts;
    let tt = t + 0.13 * s.ts;
    let vel = 0.7;
    for (let i = 0; i < pitches.length; i++) {
      const f = pitches[i] * p * s.j(120);
      woodblock(E, o.room, tt, f, vel * s.v);
      if (i % 2 === 0) marimba(E, o.room, tt, f * 0.5, vel * 0.5 * s.v);
      tt += dt;
      dt *= 0.76;
      vel *= 0.82;
    }
    thump(E, o.dry, tt + 0.03, 0.3 * s.v);
  },

  respawn(E, o, t, s) {
    noiseHit(E, o.room, t, 0.06 * s.v, 0.08, { f: 400, to: 2400, glide: 0.26, q: 1.2, a: 0.22 });
    const arp = [0, 4, 7, 12];
    for (let i = 0; i < arp.length; i++) {
      kalimba(E, o.room, t + (0.08 + i * 0.055) * s.ts, 523.25 * s.p * st(arp[i]), (0.55 + i * 0.08) * s.v);
    }
    const tp = t + 0.31 * s.ts;
    partial(E, o.dry, tp, 520 * s.p, 0.22 * s.v, 0.05, { to: 1100 * s.p, glide: 0.03 });
    glock(E, o.hall, tp, 2093 * s.p, 0.4 * s.v);
  },

  win(E, o, t, s) {
    // C–E–G pickup, up to C, a step to D, and home on a ringing E over a rolled C chord.
    // Sixteenths at 132 bpm: the same pulse as the "victory" sting, which can pick up from here (see WIN_TO_STING).
    const u = WIN_UNIT * s.ts;
    const p = s.p;
    const line = [[0, 523.25, 0.75], [1, 659.26, 0.8], [2, 783.99, 0.85], [3, 1046.5, 1.0], [5, 1174.7, 0.9], [7, 1318.5, 1.0]];
    for (const [k, f, v] of line) {
      marimba(E, o.room, t + k * u, f * p, v * s.v);
      glock(E, o.hall, t + k * u, f * p, 0.45 * v * s.v);
    }
    const chord = (tt, freqs, v) => freqs.forEach((f, i) => toyPiano(E, o.room, tt + i * 0.014, f * p, v * s.v));
    chord(t + 3 * u, [349.23, 440, 523.25], 0.45);
    chord(t + 5 * u, [392, 493.88, 587.33], 0.45);
    chord(t + 7 * u, [261.63, 329.63, 392, 523.25], 0.6);
    marimba(E, o.dry, t + 7 * u, 130.81 * p, 0.5 * s.v);
    thump(E, o.dry, t + 7 * u, 0.25 * s.v);
    const spark = [1568, 2093, 2637];
    spark.forEach((f, i) => glock(E, o.hall, t + (8.2 + i * 0.9) * u, f * p, (0.5 - i * 0.08) * s.v));
  },

  lose(E, o, t, s) {
    // four notes slumping down the stairs, the last one sagging — rueful, not harsh
    const p = s.p;
    const u = 0.25 * s.ts;
    const line = [466.16, 440, 415.3, 392];
    for (let i = 0; i < 3; i++) {
      toyPiano(E, o.room, t + i * u, line[i] * p, 0.75 * s.v);
      kalimba(E, o.room, t + i * u, line[i] * 0.5 * p, 0.35 * s.v);
      partial(E, o.room, t + i * u, line[i] * p, 0.1 * s.v, 0.12, { to: line[i] * 0.97 * p, glide: 0.2, a: 0.02, hold: 0.08 });
    }
    const t3 = t + 3 * u;
    toyPiano(E, o.room, t3, line[3] * p, 0.8 * s.v);
    marimba(E, o.room, t3, line[3] * 0.5 * p, 0.45 * s.v);
    partial(E, o.room, t3, line[3] * p, 0.16 * s.v, 0.25, {
      to: line[3] * 0.84 * p, glide: 0.6, a: 0.03, hold: 0.35, vib: { rate: 5, cents: 30, centsTo: 60, decay: 0.6 },
    });
    woodblock(E, o.dry, t3 + 0.62 * s.ts, 300 * p, 0.4 * s.v);
    thump(E, o.dry, t3 + 0.62 * s.ts, 0.3 * s.v);
  },

  error(E, o, t, s) {
    for (let i = 0; i < 2; i++) {
      const tt = t + i * 0.13 * s.ts;
      partial(E, o.dry, tt, 293.66 * s.p, 0.22 * s.v, 0.12);
      partial(E, o.dry, tt, 311.13 * s.p, 0.15 * s.v, 0.1);
      partial(E, o.dry, tt, 146.83 * s.p, 0.08 * s.v, 0.1);
      woodblock(E, o.room, tt, 370 * s.p, 0.6 * s.v);
    }
  },

  // ---- world --------------------------------------------------------------
  button(E, o, t, s) {
    woodblock(E, o.dry, t, 420 * s.p * s.j(30), 0.8 * s.v);
    thump(E, o.dry, t, 0.2 * s.v, 70);
    woodblock(E, o.room, t + 0.07 * s.ts, 1250 * s.p * s.j(30), 0.35 * s.v);
  },

  door(E, o, t, s) {
    noiseHit(E, o.room, t, 0.17 * s.v, 0.1, { f: 380, to: 1000, glide: 0.25, q: 2.5, a: 0.18 });
    partial(E, o.room, t + 0.02, 430 * s.p, 0.045 * s.v, 0.08, {
      to: 640 * s.p, glide: 0.22, a: 0.06, hold: 0.12, type: 'triangle', vib: { rate: 34, cents: 45, decay: 0.26 },
    });
    const tk = t + 0.28 * s.ts;
    woodblock(E, o.room, tk, 330 * s.p, 0.8 * s.v);
    thump(E, o.dry, tk, 0.18 * s.v, 64);
    woodblock(E, o.room, tk + 0.06 * s.ts, 470 * s.p, 0.5 * s.v);
  },

  place(E, o, t, s) {
    const j = s.j(120);
    woodblock(E, o.dry, t, 680 * s.p * j, 0.8 * s.v);
    partial(E, o.dry, t, 220 * s.p * j, 0.28 * s.v, 0.09, { to: 160 * s.p * j, glide: 0.06 });
    noiseHit(E, o.dry, t, 0.08 * s.v, 0.025, { type: 'lowpass', f: 1500 });
  },

  remove(E, o, t, s) {
    const j = s.j(120);
    partial(E, o.dry, t, 380 * s.p * j, 0.3 * s.v, 0.07, { to: 760 * s.p * j, glide: 0.045 });
    woodblock(E, o.dry, t + 0.004, 520 * s.p * j, 0.3 * s.v);
    noiseHit(E, o.room, t + 0.01, 0.07 * s.v, 0.09, { f: 1800, to: 700, q: 1, a: 0.01 });
  },

  tick(E, o, t, s) {
    s.mem.tick = !s.mem.tick;
    woodblock(E, o.dry, t, (s.mem.tick ? 1850 : 1480) * s.p, 0.36 * s.v);
  },

  countdown(E, o, t, s) {
    marimba(E, o.room, t, 440 * s.p, 0.9 * s.v);
    toyPiano(E, o.room, t, 440 * s.p, 0.5 * s.v);
    woodblock(E, o.dry, t, 880 * s.p, 0.2 * s.v);
  },

  go(E, o, t, s) {
    const p = s.p;
    marimba(E, o.room, t, 880 * p, 1.0 * s.v);
    marimba(E, o.room, t, 440 * p, 0.7 * s.v);
    toyPiano(E, o.room, t, 880 * p, 0.6 * s.v);
    glock(E, o.hall, t, 1760 * p, 0.5 * s.v);
    thump(E, o.dry, t, 0.35 * s.v);
    const run = [880, 1108.7, 1318.5, 1760];
    run.forEach((f, i) => kalimba(E, o.hall, t + (0.05 + i * 0.036) * s.ts, f * p, (0.4 + i * 0.06) * s.v));
  },

  // ---- interface ----------------------------------------------------------
  'ui-hover'(E, o, t, s) {
    const f = [1320, 1480, 1660][Math.floor(s.r() * 3)] * s.p;
    partial(E, o.dry, t, f, 0.05 * s.v, 0.04);
    woodblock(E, o.dry, t, 1900 * s.p, 0.07 * s.v);
  },

  'ui-click'(E, o, t, s) {
    const j = s.j(25);
    woodblock(E, o.dry, t, 980 * s.p * j, 0.5 * s.v);
    partial(E, o.dry, t, 490 * s.p * j, 0.12 * s.v, 0.04);
  },

  'ui-open'(E, o, t, s) {
    kalimba(E, o.room, t, 659.26 * s.p, 0.55 * s.v);
    kalimba(E, o.room, t + 0.065 * s.ts, 987.77 * s.p, 0.62 * s.v);
    noiseHit(E, o.room, t, 0.03 * s.v, 0.06, { f: 800, to: 2400, glide: 0.12, q: 1.5, a: 0.08 });
  },

  'ui-close'(E, o, t, s) {
    kalimba(E, o.room, t, 880 * s.p, 0.5 * s.v);
    kalimba(E, o.room, t + 0.065 * s.ts, 587.33 * s.p, 0.58 * s.v);
    noiseHit(E, o.room, t, 0.03 * s.v, 0.08, { f: 2200, to: 700, glide: 0.12, q: 1.5, a: 0.03 });
  },
};

/** Per-sound level trim so the set sits together (calibrated from offline renders). */
export const SFX_TRIM = {
  jump: 2.5, 'double-jump': 1.6, land: 2.6, step: 12, bounce: 2.7, whoosh: 3.3, boost: 2.0, splash: 3.0,
  teleport: 0.78, coin: 0.73, gem: 0.78, checkpoint: 0.78, 'power-up': 0.85, chime: 1.16, pop: 3.5,
  die: 1.3, respawn: 0.89, win: 0.78, lose: 1.0, error: 1.2, button: 3.3, door: 1.6, place: 2.8, remove: 3.2,
  tick: 2.6, countdown: 1.23, go: 1.0, 'ui-hover': 2.6, 'ui-click': 2.75, 'ui-open': 0.68, 'ui-close': 0.78,
};

/** Minimum spacing between retriggers of the same sound, in seconds. */
export const SFX_MIN_GAP = { step: 0.06, 'ui-hover': 0.05, tick: 0.04, coin: 0.035 };

export const SFX_NAMES = Object.keys(SFX);

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Build one sound at context time `t` into the mixer's sfx buses. `mem` is a plain object that carries
 * state between calls (coin combo, left/right foot, …). Shared by the live engine and offline renders.
 */
export function playSfx(E, mix, name, t, opts, mem) {
  const fn = SFX[name];
  if (!fn) return false;
  const volume = clamp(num(opts && opts.volume, 1), 0, 2);
  if (volume <= 0) return false;
  const rate = clamp(num(opts && opts.rate, 1), 0.25, 4);
  if (name === 'coin') {
    const quick = t - num(mem.coinLast, -99) < COIN_COMBO_WINDOW;
    mem.coinCombo = quick ? Math.min(num(mem.coinCombo, 0) + 1, COIN_COMBO_MAX) : 0;
    mem.coinLast = t;
  }
  const r = E.rng;
  fn(E, mix.sfx, t, {
    v: volume * (SFX_TRIM[name] || 1),
    p: rate,
    ts: clamp(1 / rate, 0.5, 2),
    r,
    j: (cents) => Math.pow(2, ((r() * 2 - 1) * cents) / 1200),
    combo: mem.coinCombo || 0,
    mem,
  });
  return true;
}
