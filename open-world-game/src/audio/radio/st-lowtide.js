// Low Tide Dub 101.3 — roots reggae and dub.
// One-drop drums, a deep melodic bass line, off-beat guitar skank and organ bubble, a melodica theme and
// horn answers swimming in tape echo; the 'dub' section strips the band back to drum, bass and echo throws.

import * as I from './instruments.js';
import { SCALES, progression, chordAt, voicing, makeForm } from './theory.js';
import { writer, pattern } from './compose.js';
import { filter } from '../core.js';

const form = makeForm([['intro', 4], ['A', 8], ['A2', 8], ['B', 8], ['dub', 8], ['A2', 8], ['B', 8], ['outro', 4]]);
const KEYS = [9, 7, 4, 2, 11];
const TITLES = ['Low Tide Rockers', 'Mangrove Steppers', 'Salt on the Wire', 'Quarter Moon Dub', 'Breakwater Version'];

const SONGS = [
  {
    A: progression('i | bVII | i | bVII'),
    B: progression('bVI | bVII | i | i'),
    themeA: [
      "5:6 .:2 3:2 4:2 5:4",
      "4:6 .:2 2:4 7,:4",
      "1:2 3:2 5:4 .:2 5:2 7:2 5:2",
      "4:8 .:8",
      "5:6 .:2 7:2 1':2 7:4",
      "4:6 .:2 2':2 1':2 7:4",
      "5:4 3:4 1:8",
      null,
    ],
    themeB: [
      ".:2 6:2 1':2 3':6 .:4",
      ".:2 7:2 2':2 4':6 .:4",
      "5':3 3':3 1':10",
      null,
      ".:2 6:2 1':2 3':6 .:4",
      ".:2 7:2 2':2 4':6 .:4",
      "5':3 4':3 3':2 1':8",
      null,
    ],
  },
  {
    A: progression('i | iv | i | v'),
    B: progression('iv | iv | i | i | iv | v | i | i'),
    themeA: [
      "1':6 .:2 7:2 5:2 3:4",
      "4:6 .:2 6:2 4:2 1:4",
      "3:2 5:2 1':4 .:2 7:2 5:4",
      "5:6 2:2 .:8",
      "1':6 .:2 3':2 1':2 5:4",
      "4:6 .:2 6:2 1':2 6:4",
      "5:3 7:3 5:2 3:8",
      "5:8 .:8",
    ],
    themeB: [
      ".:2 4:2 6:2 1':6 .:4",
      "1':3 6:3 4:10",
      ".:2 3:2 5:2 1':6 .:4",
      null,
      ".:2 4:2 6:2 1':6 .:4",
      "2':3 7:3 5:10",
      "1':8 .:8",
      null,
    ],
  },
];
const RIFFS = [
  ['1:3 1:1 .:2 5,:2 7,:2 1:2 .:4', '1:2 .:2 1:1 3:1 .:2 5:2 3:2 1:2 7,:2'],
  ['1:4 .:2 8:1 7:1 5:2 .:2 3:2 1:2', '1:3 1:1 .:2 5,:2 7,:2 1:2 .:4'],
  ['1:2 .:1 1:1 .:2 3:2 5:2 .:2 5:1 3:1 1:2', '1:6 .:2 5,:2 7,:2 1:4'],
];

// what each instrument should measure, soloed, at the bus compressor: [metric, dBFS]
const TARGETS = { kick: ['peak', -8], rim: ['peak', -11], throw: ['peak', -13], hat: ['peak', -22], crash: ['peak', -21], timb: ['peak', -13], bass: ['rms', -24.5], skank: ['peak', -12], skankThrow: ['peak', -13], organ: ['peak', -19], melodica: ['rms', -28], horns: ['rms', -29] };
const MIX = { kick: 0.536, rim: 0.68, throw: 0.578, hat: 0.43, crash: 1.13, timb: 0.737, bass: 0.0868, skank: 0.355, skankThrow: 0.32, organ: 0.582, melodica: 0.389, horns: 0.518, melodicaEcho: 1 };

function compose(c) {
  const W = writer(c, { swing: 0.62, human: 0.007 });
  const { sec, rnd } = c;
  const name = sec.name;
  const song = SONGS[c.track % SONGS.length];
  const tonic = c.ofTrack(1, KEYS);
  const scale = SCALES.minor;
  const scalePcs = scale.map((s) => (tonic + s) % 12);
  const tonicMidi = 60 + tonic + (tonic > 5 ? 0 : 12);
  const prog = name === 'B' ? song.B : song.A;
  const pb = sec.bar;
  const ch = chordAt(prog, pb);
  const dub = name === 'dub';
  const intro = name === 'intro';
  const ending = name === 'outro' && sec.last;
  const outroThin = name === 'outro' && sec.bar >= 2;
  const steppers = name === 'B';

  // ---- drums
  const riddim = !intro || sec.bar >= 1; // the intro adds the drums in bar 2 and the bass in bar 3
  if (riddim && !outroThin) {
    if (steppers) pattern(W, 'kick', 'x...x...x...x...', 0.85);
    else W.hit('kick', 8, 0.95);
    if (dub && sec.bar % 2 === 1) W.hit('throw', 8, 0.7); // snare flung into the echo
    else W.hit('rim', 8, 0.75);
    if (!dub || sec.bar !== 2) { // one bar of the dub drops the hats; the bass sits out a different one
      for (let s = 0; s < 16; s += 2) W.hit('hat', s, s % 4 === 2 ? 0.55 : 0.32);
      if (rnd() < 0.4) W.hit('hat', 3, 0.2);
      if (rnd() < 0.4) W.hit('hat', 11, 0.2);
      if (!dub && rnd() < 0.25) W.hit('hat', 14, 0.45, { open: true });
    }
    if (sec.first && name !== 'A') W.hit('crash', 0, 0.4);
  } else if (intro) {
    for (let s = 0; s < 16; s += 2) W.hit('hat', s, s % 4 === 2 ? 0.45 : 0.25);
    [[12, 300], [13.33, 240], [14.67, 190]].forEach(([s, f], k) => W.hit('timb', s, 0.5 + k * 0.08, { f }));
  }
  if ((sec.last && !ending && name !== 'outro') || (intro && sec.last)) {
    // timbale-style roll in triplets
    const roll = c.ofSection(40, [0, 1]);
    if (roll === 0) [[10, 300], [11, 300], [12, 300], [13.33, 240], [14.67, 190]].forEach(([s, f], k) => W.hit('timb', s, 0.45 + k * 0.08, { f }));
    else [[12, 320], [12.67, 320], [13.33, 260], [14, 260], [14.67, 200], [15.33, 200]].forEach(([s, f], k) => W.hit('timb', s, 0.4 + k * 0.07, { f }));
  }

  // ---- bass: the tune within the tune
  const riffSet = RIFFS[c.ofTrack(20, [0, 1, 2])];
  const bassBase = ((tonic + ch.root) % 12) > 7 ? 24 : 36;
  if (ending) W.note('bass', 0, 12, (tonic % 12) + (tonic % 12 > 7 ? 24 : 36), 0.9);
  else if (!(intro && sec.bar < 2) && !(dub && sec.bar === 6)) {
    W.riff('bass', riffSet[pb % 2], ch, { tonic, base: bassBase, v: 0.92, snap: scalePcs, gate: 0.9 });
  }

  // ---- skank and bubble
  const sk = voicing(ch, tonic, 65, { max: 3 });
  const lowHand = voicing(ch, tonic, 55, { max: 3 });
  if (ending) {
    W.chord('skankThrow', 2, 0.7, sk, 0.5, { strum: -0.006 });
  } else if (dub) {
    if (sec.bar % 2 === 1) W.chord('skankThrow', 14, 0.7, sk, 0.5, { strum: -0.006 });
    if (sec.bar >= 6) for (const s of [2, 6, 10, 14]) W.chord('skank', s, 0.7, sk, 0.4, { strum: -0.006 });
  } else {
    for (const s of [2, 6, 10, 14]) {
      W.chord('skank', s, 0.7, sk, 0.5, { strum: -0.006 });
      W.chord('organ', s, 0.7, sk, 0.3);
      W.chord('organ', s + 1, 0.6, lowHand.slice(0, 2), 0.2);
    }
  }

  // ---- melodica theme and horn answers
  const lineOpts = { tonic: 0, scale, base: tonicMidi, v: 0.6 };
  if (name === 'A2') W.line('melodica', song.themeA[sec.bar], lineOpts);
  else if (name === 'B') W.line('horns', song.themeB[sec.bar], { ...lineOpts, base: tonicMidi - 12, v: 0.55, harm: sec.bar >= 4 ? 2 : 0, hv: 0.8 });
  else if (dub && sec.bar % 4 === 0) W.line('melodica', song.themeA[sec.bar === 0 ? 0 : 4], { ...lineOpts, v: 0.5, x: { echo: 1 } });
  else if (name === 'A' && sec.bar === 7) W.line('melodica', ".:8 5:2 7:2 1':4", { ...lineOpts, v: 0.45 });
  else if (name === 'outro' && sec.bar < 2) W.line('melodica', song.themeA[sec.bar === 0 ? 6 : 3] || song.themeA[6], { ...lineOpts, v: 0.5, x: { echo: 1 } });
  return W.events;
}

function build(ctx, out, t0) {
  const spb = 60 / 72;
  const mx = I.createMixer(ctx, out, {
    reverb: 2.4, damp: 0.55, revLevel: 0.5, delayTime: spb * 0.75, feedback: 0.5, delayLevel: 0.6, delayLP: 1800, delayHP: 420,
    comp: { ratio: 3.5, attack: 0.006, release: 0.25 }, level: station.level, drive: station.drive,
  });
  const ch = {
    kick: mx.channel({ vol: 1.0 }),
    rim: mx.channel({ vol: 0.6, rev: 0.25 }),
    throw: mx.channel({ vol: 0.5, rev: 0.4, dly: 0.9 }),
    hat: mx.channel({ vol: 0.36, pan: 0.2 }),
    bass: mx.channel({ vol: 0.95 }),
    skank: mx.channel({ vol: 0.5, pan: -0.3, rev: 0.2, inserts: [filter(ctx, 'highpass', 350, 0.7)] }),
    skankThrow: mx.channel({ vol: 0.5, pan: -0.3, rev: 0.3, dly: 0.85, inserts: [filter(ctx, 'highpass', 350, 0.7)] }),
    organ: mx.channel({ vol: 0.26, pan: 0.3, rev: 0.2 }),
    melodica: mx.channel({ vol: 0.4, pan: 0.1, rev: 0.3, dly: 0.4 }),
    melodicaEcho: mx.channel({ vol: 0.36, pan: 0.1, rev: 0.4, dly: 0.9 }),
    horns: mx.channel({ vol: 0.36, pan: -0.1, rev: 0.3, dly: 0.3 }),
  };
  const o = I.outputs(ctx, MIX, { melodicaEcho: ch.melodicaEcho, kick: ch.kick, rim: ch.rim, throw: ch.throw, hat: ch.hat, crash: ch.hat, timb: ch.rim, bass: ch.bass, skank: ch.skank, skankThrow: ch.skankThrow, organ: ch.organ, melodica: ch.melodica, horns: ch.horns });
  const skank = (dest) => (t, e, s) => I.pluck(ctx, dest, t, e.n, e.d * s, e.v, { bright: 4200, dark: 1300, fdecay: 0.05, decay: 0.22, chorus: 4 });
  const table = {
    kick: (t, e) => I.kick(ctx, o.kick, t, e.v, { f0: 110, f1: 44, sweep: 0.1, decay: 0.4, click: 0.1 }),
    rim: (t, e) => { I.rim(ctx, o.rim, t, e.v); I.snare(ctx, o.rim, t, e.v * 0.4, { tone: 240, noiseDecay: 0.12 }); },
    throw: (t, e) => I.snare(ctx, o.throw, t, e.v, { tone: 230, noiseDecay: 0.16 }),
    hat: (t, e) => I.hat(ctx, o.hat, t, e.v, { open: e.open, decay: e.open ? 0.25 : 0.04 }),
    crash: (t, e) => I.crash(ctx, o.crash, t, e.v, { decay: 1.6 }),
    timb: (t, e) => I.tom(ctx, o.timb, t, e.v, { f: e.f, decay: 0.16 }),
    bass: (t, e, s) => I.bass(ctx, o.bass, t, e.n, e.d * s, e.v, { type: 'triangle', sub: 1.0, saw: 0.22, cutoff: 380, env: 1.8, envDecay: 0.2, r: 0.09, sus: 0.9 }),
    skank: skank(o.skank),
    skankThrow: skank(o.skankThrow),
    organ: (t, e, s) => I.organ(ctx, o.organ, t, e.n, e.d * s, e.v, { bars: 'reggae', click: 0.2 }),
    melodica: (t, e, s) => I.melodica(ctx, e.echo ? o.melodicaEcho : o.melodica, t, e.n, e.d * s, e.v),
    horns: (t, e, s) => I.brass(ctx, o.horns, t, e.n, e.d * s, e.v, { cut: 1900, a: 0.035, fall: e.d * s > 1.2 ? 0.5 : 0 }),
  };
  return { play(ev, t, s) { const f = table[ev.i]; if (f) f(t, ev, s); }, dispose: (t) => mx.dispose(t), mixer: mx };
}

const station = {
  id: 'lowtide', name: 'Low Tide Dub 101.3', genre: 'Dub Reggae', bpm: 72, beats: 4, seed: 0xd0b5, level: 1.286, drive: 1,
  form, compose, build, targets: TARGETS, mix: MIX, title: (c) => TITLES[c.track % TITLES.length],
};
export default station;
