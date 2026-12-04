// Café Marisol 96.7 — bossa nova and light jazz.
// Nylon guitar (thumb bass + syncopated chord plucks), upright bass, cross-stick clave and brushes, a flute
// melody over ii–V harmony with altered dominants, a vibraphone solo chorus and soft electric-piano comping.

import * as I from './instruments.js';
import { SCALES, progression, chordAt, voicing, makeForm, improvise, chordPcs, chordDeg, rubsUnder } from './theory.js';
import { writer, pattern, linePcs } from './compose.js';
import { hash } from '../core.js';

const form = makeForm([['intro', 4], ['A', 8], ['A', 8, { second: 1 }], ['B', 8], ['A', 8, { second: 1, both: 1 }], ['solo', 8], ['B', 8], ['A', 8, { second: 1, both: 1 }], ['outro', 4]]);
const KEYS = [5, 2, 7, 10, 0, 3];
const TITLES = ['Marisol at Noon', 'Blue Shutters', 'Sandal Weather', 'Lemon Tree Lane', 'Half Past Siesta'];
const INTRO = progression('ii9 | V13 | ii9 | V13');
const OUTRO = progression('Imaj9 | bIImaj7 | I69 | I69');

const SONGS = [
  {
    A: progression('Imaj9 | Imaj9 | ii9 | V13 | iii7 | VI7b9 | ii9 | V13'),
    B: progression('IVmaj9 | ivm6 | iii7 | VI7b9 | ii9 | bII7 | Imaj9 | ii9 V13'),
    themeA: [
      "5:3 3:1 5:3 7:1", "6:3 5:5", ".:1 4:1 6:1 1':2 6:1 4:2", "3:3 2:5",
      ".:1 5:1 7:1 2':2 7:1 5:2", "3':3 #1':5", ".:1 2':1 1':1 6:2 4:1 6:2", "5:3 7:2 2':3",
    ],
    endA: [".:1 2':1 1':1 6:2 4:1 2:2", "7,:3 2:5"],
    themeB: [
      "1':2 6:1 1':5", "1':2 b6:1 1':5", "7:2 5:1 7:5", "b7:2 5:1 #1:5",
      "2:1 4:1 6:1 1':1 3':4", "4':1 b2':1 7:1 b6:1 4:4", "3:6 .:2", ".:1 2:1 4:1 6:1 5:2 7:2",
    ],
  },
  {
    A: progression('Imaj9 | vi9 | ii9 | V13 | Imaj9 | vi9 | ii9 V13 | I69'),
    B: progression('iii7 | VI7b9 | ii9 | V13 | iii7 | VI7b9 | ii9 | V13'),
    themeA: [
      "3:2 5:1 1':5", "7:2 1':1 3':5", "2':2 1':1 6:3 4:2", "5:2 6:1 7:5",
      "3:2 5:1 1':3 3':2", "5':2 3':1 1':5", "6:1 1':1 2':2 7:1 2':1 4':2", "3':6 .:2",
    ],
    endA: null,
    themeB: [
      "5:1 7:1 2':1 5':5", "3':2 #1':1 b7:5", "4:1 6:1 1':1 4':5", "2':2 7:1 6:5",
      "5:1 7:1 2':1 5':3 3':2", "#1':3 3':2 5':3", "4':2 2':1 1':3 6:2", "7:3 2':5",
    ],
  },
];
const COMP = [
  [[0, 6, 12], [4, 10]],
  [[0, 6, 10], [2, 6, 12]],
  [[0, 4, 6, 12], [2, 6, 10, 14]],
];
const SOLO_CELLS = [[2, 2, 2, 2], [4, 2, 2], [2, 4, 2], [6, 2], [3, 3, 2], [-2, 2, 2, 2], [4, -2, 2], [8], [2, 2, 4], [1, 1, 2, 4]];
const soloCache = new Map();

// what each instrument should measure, soloed, at the bus compressor: [metric, dBFS]
const TARGETS = { kick: ['peak', -14], rim: ['peak', -15], hat: ['peak', -25], ride: ['peak', -24], brush: ['peak', -26], shaker: ['peak', -27], bass: ['rms', -27], gtr: ['peak', -11], keys: ['peak', -17], flute: ['rms', -27.5], vibes: ['peak', -12] };
const MIX = { kick: 0.879, rim: 0.799, hat: 0.7, ride: 1.19, brush: 5.85, shaker: 1.34, bass: 0.143, gtr: 0.186, keys: 0.403, flute: 0.321, vibes: 0.409 };

function compose(c) {
  const W = writer(c, { swing: 0.5, human: 0.007 });
  const { sec, rnd } = c;
  const name = sec.name;
  const song = SONGS[c.track % SONGS.length];
  const tonic = c.ofTrack(1, KEYS);
  const scale = SCALES.major;
  const tonicMidi = 60 + tonic + (tonic > 2 ? 0 : 12);
  const prog = name === 'B' ? song.B : name === 'intro' ? INTRO : name === 'outro' ? OUTRO : song.A;
  const pb = sec.bar;
  const segs = prog[pb % prog.length];
  const ch = segs[0].chord;
  const nextCh = name === 'outro' && sec.last ? ch : chordAt(sec.last ? song.A : prog, sec.last ? 0 : pb + 1);
  const ending = name === 'outro' && sec.last;
  const introThin = name === 'intro' && sec.bar < 2;
  const clave = c.bar % 2; // two-bar rhythmic cell

  // ---- the tune for this bar, known up front so the comping can voice around it
  let melText = null, soloNotes = null;
  if (name === 'A') melText = sec.second && song.endA && sec.bar >= 6 ? song.endA[sec.bar - 6] : song.themeA[sec.bar];
  else if (name === 'B') melText = song.themeB[sec.bar];
  else if (name === 'solo') {
    const key = c.track + ':' + sec.index;
    let solo = soloCache.get(key);
    if (!solo) {
      const scalePcs = scale.map((s) => (tonic + s) % 12);
      solo = improvise(hash(4711, c.track, sec.index), {
        bars: 8, cells: SOLO_CELLS, scalePcs, lo: tonicMidi - 2, hi: tonicMidi + 19, start: tonicMidi + 7, restBias: 0.12,
        chordPcsAt: (t) => chordPcs(chordAt(prog, Math.floor(t / 16), (t % 16) / 4), tonic),
      });
      if (soloCache.size > 6) soloCache.clear();
      soloCache.set(key, solo);
    }
    soloNotes = solo.filter((n) => n.t >= sec.bar * 16 && n.t < (sec.bar + 1) * 16);
  }
  const melPcs = soloNotes ? [...new Set(soloNotes.map((n) => n.n % 12))] : linePcs(melText, { scale, base: tonicMidi });

  // ---- percussion
  if (!introThin && !ending) {
    for (const s of clave === 0 ? [0, 6, 12] : [4, 10]) W.hit('rim', s, 0.5);
    for (let s = 0; s < 16; s += 2) W.hit('hat', s, s % 4 === 2 ? 0.34 : 0.22);
    pattern(W, 'shaker', 'xoxoXoxoxoxoXoxo', 0.2);
    W.hit('kick', 0, 0.5); W.hit('kick', 6, 0.25); W.hit('kick', 8, 0.45); W.hit('kick', 14, 0.25);
    W.hit('brush', 4, 0.4); W.hit('brush', 12, 0.4);
    if (sec.last) { W.hit('rim', 13, 0.35); W.hit('rim', 14, 0.45); W.hit('rim', 15, 0.5); }
    if (sec.first && (name === 'B' || name === 'solo')) W.hit('ride', 0, 0.3);
  } else if (introThin) {
    pattern(W, 'shaker', 'xoxoXoxoxoxoXoxo', 0.14);
  }

  // ---- upright bass
  const low = (chd) => { const pc = (tonic + chd.root) % 12; return pc + (pc >= 9 ? 24 : 36); }; // A1 … G#2
  if (ending) {
    W.note('bass', 0, 14, low(ch), 0.8);
  } else if (!introThin) {
    if (segs.length > 1) {
      W.note('bass', 0, 5.5, low(segs[0].chord), 0.8);
      W.note('bass', 6, 1.5, low(segs[0].chord), 0.45);
      W.note('bass', 8, 5, low(segs[1].chord), 0.78);
    } else {
      const r = low(ch);
      W.note('bass', 0, 5.5, r, 0.82);
      W.note('bass', 6, 1.5, r, 0.45);
      W.note('bass', 8, 5, r + chordDeg(ch, 5) - (r + chordDeg(ch, 5) > 50 ? 12 : 0), 0.74);
    }
    // approach the next root by step
    const target = low(nextCh);
    W.note('bass', 14, 1.8, Math.max(28, target + (rnd() < 0.5 ? -1 : 2)), 0.55);
  }

  // ---- nylon guitar
  const style = name === 'solo' || name === 'B' ? 2 : c.ofName(30, [0, 1]);
  if (ending) {
    const v = voicing(ch, tonic, 62, { max: 5 });
    [low(ch) + 12, ...v, v[0] + 12].forEach((n, k) => W.note('gtr', k * 1.5, 14, n, 0.5 + k * 0.03));
  } else {
    for (const sg of segs) {
      const at = sg.at * 4;
      W.note('gtr', at, sg.len * 2 - 0.5, low(sg.chord) + 12, 0.5);
      if (segs.length === 1) {
        const fifth = low(sg.chord) + chordDeg(sg.chord, 5);
        W.note('gtr', 8, 6, fifth < 40 ? fifth + 12 : fifth, 0.42); // not below the guitar's low E
      }
    }
    for (const s of COMP[style][clave]) {
      const chd = s >= 14 ? nextCh : chordAt(prog, pb, s / 4); // the last off-beat anticipates the next chord
      const v = voicing(chd, tonic, 63, { rootless: true, max: 4, avoid: melPcs });
      if (s >= 14 && rubsUnder(v, melPcs)) continue; // no anticipation under a held melody note it would fight
      W.chord('gtr', s, 2.6, v.slice(-3), introThin ? 0.5 : 0.42, { strum: 0.011 });
    }
  }

  // ---- soft electric piano in the bridge and solo
  if ((name === 'B' || name === 'solo') && !sec.last) {
    const v = voicing(ch, tonic, 67, { rootless: true, max: 4, avoid: melPcs });
    if (clave === 0) W.chord('keys', 6, 4, v, 0.34, { strum: 0.015 });
    else {
      const nv = voicing(nextCh, tonic, 67, { rootless: true, max: 4, avoid: melPcs });
      if (!rubsUnder(nv, melPcs)) W.chord('keys', 14, 3, nv, 0.32, { strum: 0.015 });
    }
  }
  if (ending) W.chord('vibes', 1, 14, voicing(ch, tonic, 72, { max: 4 }), 0.4, { strum: 0.05 });

  // ---- melody
  const lineOpts = { tonic: 0, scale, base: tonicMidi, v: 0.62, mul: 2 };
  if (name === 'A') {
    W.line('flute', melText, lineOpts);
    if (sec.both) W.line('vibes', melText, { ...lineOpts, base: tonicMidi + (tonicMidi > 67 ? 0 : 12), v: 0.3 });
  } else if (name === 'B') {
    W.line('flute', melText, lineOpts);
  } else if (name === 'solo') {
    for (const n of soloNotes) W.note('vibes', n.t - sec.bar * 16, n.d, n.n, 0.55 * n.v);
  } else if (name === 'intro' && sec.bar === 3) {
    W.line('flute', ".:5 5:1 6:1 7:1", { ...lineOpts, v: 0.45 });
  } else if (name === 'outro' && sec.bar < 2) {
    W.line('flute', sec.bar === 0 ? "5:3 3:1 5:4" : "b6:3 4:1 b2:4", { ...lineOpts, v: 0.55 });
  } else if (name === 'outro' && sec.bar === 2) {
    W.line('flute', "3:8", { ...lineOpts, v: 0.5 });
  }
  return W.events;
}

function build(ctx, out, t0) {
  const spb = 60 / 132;
  const mx = I.createMixer(ctx, out, {
    reverb: 1.9, damp: 0.5, revLevel: 0.45, delayTime: spb * 1.5, feedback: 0.18, delayLevel: 0.4,
    comp: { ratio: 3, attack: 0.006, release: 0.25 }, level: station.level, drive: station.drive,
  });
  const ch = {
    kick: mx.channel({ vol: 0.6 }),
    rim: mx.channel({ vol: 0.5, pan: 0.2, rev: 0.2 }),
    hat: mx.channel({ vol: 0.3, pan: -0.2 }),
    shaker: mx.channel({ vol: 0.4, pan: 0.32 }),
    bass: mx.channel({ vol: 0.85 }),
    gtr: mx.channel({ vol: 0.62, pan: -0.25, rev: 0.2 }),
    keys: mx.channel({ vol: 0.36, pan: 0.3, rev: 0.25 }),
    flute: mx.channel({ vol: 0.42, pan: 0.06, rev: 0.34, dly: 0.1 }),
    vibes: mx.channel({ vol: 0.42, pan: 0.18, rev: 0.34, dly: 0.12 }),
  };
  const o = I.outputs(ctx, MIX, { kick: ch.kick, rim: ch.rim, hat: ch.hat, ride: ch.hat, brush: ch.hat, shaker: ch.shaker, bass: ch.bass, gtr: ch.gtr, keys: ch.keys, flute: ch.flute, vibes: ch.vibes });
  // gentle vibraphone tremolo
  const trem = I.lfo(ctx, 4.6, 0.18, t0);
  mx.own(trem.src);
  trem.out.connect(ch.vibes.input.gain);
  const table = {
    kick: (t, e) => I.kick(ctx, o.kick, t, e.v, { f0: 105, f1: 50, sweep: 0.05, decay: 0.2, click: 0.1 }),
    rim: (t, e) => I.rim(ctx, o.rim, t, e.v),
    hat: (t, e) => I.hat(ctx, o.hat, t, e.v, { decay: 0.035, hp: 8000 }),
    ride: (t, e) => I.crash(ctx, o.ride, t, e.v, { decay: 1.1, hp: 6000 }),
    brush: (t, e) => I.brush(ctx, o.brush, t, e.v, { len: 0.11 }),
    shaker: (t, e) => I.shaker(ctx, o.shaker, t, e.v, { f: 6800, len: 0.05 }),
    bass: (t, e, s) => I.bass(ctx, o.bass, t, e.n, e.d * s, e.v, { type: 'triangle', sub: 0.7, saw: 0.3, cutoff: 560, env: 2.2, envDecay: 0.12, r: 0.12, sus: 0.6 }),
    gtr: (t, e, s) => I.pluck(ctx, o.gtr, t, e.n, e.d * s, e.v, { kind: 'nylon', bright: 3600, dark: 800, fdecay: 0.25, decay: 1.5, chorus: 2, r: 0.09 }),
    keys: (t, e, s) => I.epiano(ctx, o.keys, t, e.n, e.d * s, e.v, { bark: 0.9, decay: 2.2, tine: 0.2 }),
    flute: (t, e, s) => I.flute(ctx, o.flute, t, e.n, e.d * s, e.v),
    vibes: (t, e, s) => I.vibes(ctx, o.vibes, t, e.n, e.d * s, e.v, { decay: 2.6 }),
  };
  return { play(ev, t, s) { const f = table[ev.i]; if (f) f(t, ev, s); }, dispose: (t) => mx.dispose(t), mixer: mx };
}

const station = {
  id: 'marisol', name: 'Café Marisol 96.7', genre: 'Bossa Jazz', bpm: 132, beats: 4, seed: 0xb055, level: 1.349, drive: 1,
  form, compose, build, targets: TARGETS, mix: MIX, title: (c) => TITLES[c.track % TITLES.length],
};
export default station;
