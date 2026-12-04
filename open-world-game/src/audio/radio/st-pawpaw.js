// Radio Pawpaw 98.1 — sunny highlife-flavoured guitar band.
// Palm-muted picking guitar, a twin lead in parallel thirds, bouncing bass, horn stabs in the chorus and a
// percussion section (shaker, clave, congas, bell) around a light kit. 116 bpm, bright major keys.

import * as I from './instruments.js';
import { SCALES, progression, chordAt, voicing, makeForm, improvise, chordPcs } from './theory.js';
import { writer, pattern } from './compose.js';
import { hash, filter } from '../core.js';

const form = makeForm([['intro', 4], ['A', 8], ['A2', 8], ['B', 8], ['A2', 8], ['break', 4], ['solo', 8], ['B', 8], ['A2', 8], ['outro', 4]]);
const KEYS = [7, 9, 0, 2, 5];
const TITLES = ['Pawpaw Morning', 'Ferry to Tamarind Quay', 'Sweet Plantain', 'Mama Odile\'s Veranda', 'Harbour Lights Highlife', 'Kite Season'];

const SONGS = [
  {
    A: progression('I | IV | V | I | I | IV | V | I V'),
    B: progression('IV | I | V | I | IV | I | ii V | I'),
    themeA: [
      ".:2 3:1 5:1 6:2 5:1 3:1 5:3 6:1 5:4",
      ".:2 4:1 6:1 1':2 6:1 4:1 6:3 1':1 6:4",
      ".:2 5:1 7:1 2':2 1':1 7:1 2':2 7:2 5:2 6:2",
      "5:3 3:3 1:6 .:4",
      ".:2 3:1 5:1 6:2 5:1 3:1 5:3 6:1 5:4",
      ".:2 4:1 6:1 1':2 6:1 4:1 6:3 1':1 2':4",
      "2':2 1':2 7:2 6:2 5:2 6:2 7:2 2':2",
      "1':3 5:3 1':6 .:4",
    ],
    themeB: [
      ".:10 1':2 2':2 3':2",
      "3':3 2':1 1':2 6:2 5:4 .:4",
      ".:10 7:2 1':2 2':2",
      "2':3 1':1 6:2 5:2 3:4 .:4",
      ".:10 1':2 2':2 3':2",
      "5':3 3':1 2':2 1':2 6:4 .:4",
      "2:2 4:2 6:2 1':2 7:2 2':2 4':2 2':2",
      "1':8 .:8",
    ],
  },
  {
    A: progression('I | vi | IV | V | I | vi | IV V | I'),
    B: progression('IV | V | iii | vi | ii | V | I | I V'),
    themeA: [
      "1':3 6:1 5:2 3:2 5:4 .:4",
      "3:2 5:2 6:4 .:2 5:1 6:1 1':4",
      "6:3 1':1 6:2 4:2 6:4 .:2 5:2",
      "7:3 2':1 7:2 5:2 2':6 .:2",
      "1':3 6:1 5:2 3:2 5:4 .:4",
      "3:2 5:2 6:4 .:2 1':1 2':1 3':4",
      "4':2 3':2 1':2 6:2 7:2 1':2 2':2 7:2",
      "1':6 .:2 5:2 3:2 1:4",
    ],
    themeB: [
      "6:3 1':3 4':4 .:2 1':2 6:2",
      "7:3 2':3 5':4 .:2 2':2 7:2",
      "5:2 7:2 3':4 2':2 7:2 5:4",
      "6:2 1':2 3':6 .:6",
      "4:2 6:2 2':4 1':2 6:2 4:4",
      "5:2 7:2 2':4 4':2 2':2 7:4",
      "1':3 3':3 5':6 .:4",
      "3':2 1':2 5:4 7:2 2':2 5:4",
    ],
  },
];
const BASS = [
  '1:3 1:3 5:2 8:3 5:3 3:2',
  '1:2 .:1 1:1 3:2 5:2 6:3 5:3 3:2',
  '1:3 5,:3 1:2 3:3 5:3 5,:2',
];
const BASS_HALF = '1:3 1:3 5:2';
const PICK = [
  [[0, 0], [2, 2], [3, 1], [5, 2], [6, 3], [8, 1], [10, 2], [11, 3], [13, 2], [14, 1]],
  [[0, 0], [1, 2], [3, 3], [4, 2], [6, 1], [7, 2], [9, 3], [10, 2], [12, 0], [14, 2], [15, 3]],
  [[0, 0], [2, 1], [3, 2], [5, 3], [6, 2], [8, 0], [9, 2], [11, 1], [12, 3], [14, 2]],
];
const SOLO_CELLS = [[1, 1, 2], [2, 1, 1], [3, 1], [2, 2], [1, 1, 1, 1], [3, 3, 2], [4], [-2, 2], [1, 2, 1], [6, 2]];
const soloCache = new Map();

// what each instrument should measure, soloed, at the bus compressor: [metric, dBFS]
const TARGETS = { kick: ['peak', -9], snare: ['peak', -11], rim: ['peak', -14], hat: ['peak', -22], shaker: ['peak', -25], clave: ['peak', -19], bell: ['peak', -23], conga: ['peak', -15], tom: ['peak', -12], crash: ['peak', -19], bass: ['rms', -26.5], rgtr: ['peak', -16], lead: ['peak', -11], brass: ['rms', -29], organ: ['rms', -36] };
const MIX = { kick: 0.574, snare: 0.87, rim: 0.837, hat: 0.422, shaker: 0.729, clave: 0.818, bell: 1.08, conga: 0.404, tom: 0.772, crash: 0.55, bass: 0.127, rgtr: 0.268, lead: 0.297, brass: 0.384, organ: 0.397 };

function compose(c) {
  const W = writer(c, { swing: 0.52, human: 0.006 });
  const { sec, rnd } = c;
  const name = sec.name;
  const song = SONGS[c.track % SONGS.length];
  const tonic = c.ofTrack(1, KEYS);
  const scale = SCALES.major;
  const tonicMidi = tonic + (tonic < 5 ? 72 : 60);
  const prog = name === 'B' ? song.B : song.A;
  const short = sec.len === 4;
  const pb = short ? 4 + sec.bar : sec.bar; // 4-bar sections ride the back half of the A changes
  const ch = chordAt(prog, pb, 0);
  const segs = prog[pb % prog.length];
  const ending = name === 'outro' && sec.last;
  const introThin = name === 'intro' && sec.bar < 2;
  const brk = name === 'break';
  const full = !introThin && !ending;
  const lift = name === 'B' || name === 'solo' || name === 'A2';

  // ---- drums and percussion
  if (ending) {
    W.hit('kick', 0, 0.9); W.hit('crash', 0, 0.7); W.hit('conga', 0, 0.7, { kind: 'open' });
  } else {
    pattern(W, 'shaker', 'XoxoXoxoXoxoXoxo', introThin ? 0.3 : 0.42);
    pattern(W, 'clave', 'x..x..x...x.x...', 0.5);
    if (full) {
      pattern(W, 'kick', name === 'B' ? 'x...x...x...x...' : 'x......ox.....o.', 0.8);
      if (name === 'B' || name === 'solo') { W.hit('snare', 4, 0.5); W.hit('snare', 12, 0.55); W.hit('snare', 10, 0.18); }
      else pattern(W, 'rim', '....x.....o.x...', 0.6);
      pattern(W, 'hat', 'x.x.x.x.x.x.x.x.', 0.4);
      if (c.bar % 2 === 1) W.hit('hat', 14, 0.5, { open: true });
    }
    if (lift || brk) {
      const alt = c.bar % 2 === 1;
      [[0, 'mute', 0.25], [2, 'mute', 0.2], [4, 'slap', 0.45], [6, 'mute', 0.2], [8, 'mute', 0.25], [10, 'mute', 0.2], [12, 'open', 0.6], [14, 'open', 0.55]]
        .forEach(([s, kind, v]) => W.hit('conga', s, v * (brk ? 1.25 : 1), { kind, f: kind === 'open' && s === 14 ? 178 : 215 }));
      if (alt) { W.hit('conga', 11, 0.4, { kind: 'open', f: 215 }); W.hit('conga', 15, 0.45, { kind: 'open', f: 160 }); }
      pattern(W, 'bell', '..x...x...x.x...', 0.32);
    }
    if (sec.first && name !== 'intro') W.hit('crash', 0, 0.55);
    if (sec.last && full) {
      // section-end fill: rolling congas into toms
      const fill = c.ofSection(40, [0, 1, 2]);
      if (fill === 0) [[10, 190], [11, 190], [12, 150], [13, 150], [14, 118], [15, 118]].forEach(([s, f], k) => W.hit('tom', s, 0.4 + k * 0.07, { f }));
      else if (fill === 1) [[8, 'slap'], [9.5, 'open'], [11, 'open'], [12, 'slap'], [13, 'open'], [14, 'open'], [15, 'open']].forEach(([s, kind], k) => W.hit('conga', s, 0.5 + k * 0.05, { kind, f: 230 - k * 12 }));
      else [12, 13, 14, 15].forEach((s, k) => W.hit('snare', s, 0.3 + k * 0.1));
    }
  }

  // ---- bass
  const bassBase = (r) => (((tonic + r) % 12) > 7 ? 24 : 36);
  if (ending) {
    W.note('bass', 0, 10, bassBase(0) + (tonic % 12), 0.9);
  } else if (!introThin) {
    if (segs.length > 1) {
      segs.forEach((sg, k) => W.riff('bass', BASS_HALF, sg.chord, { tonic, base: bassBase(sg.chord.root), shift: k * 8, v: 0.85 }));
    } else {
      const riff = brk ? BASS[0] : BASS[c.ofName(20, [0, 1, 2])];
      W.riff('bass', riff, ch, { tonic, base: bassBase(ch.root), v: 0.85 });
    }
  }

  // ---- rhythm guitar: palm-muted picking; chorus switches to off-beat chops
  const vox = (chd) => {
    const v = voicing(chd, tonic, 62, { max: 4 });
    if (v.length < 4) v.push(v[0] + 12);
    return v;
  };
  if (ending) {
    W.chord('rgtr', 0, 8, vox(chordAt(song.A, 0)), 0.5, { strum: 0.018, open: 1 });
  } else if (!(brk && sec.bar < 2)) {
    if (name === 'B') {
      for (const s of [2, 6, 10, 14]) W.chord('rgtr', s, 1, vox(chordAt(prog, pb, s / 4)).slice(1), 0.42, { strum: -0.008 });
      if (rnd() < 0.5) W.chord('rgtr', 15, 0.8, vox(chordAt(prog, pb, 3.5)).slice(1), 0.3, { strum: -0.008 });
    } else {
      const pat = PICK[c.ofName(30, [0, 1, 2])];
      for (const [s, k] of pat) {
        const v = vox(chordAt(prog, pb, s / 4));
        W.note('rgtr', s, 1.2, v[k], k === 3 ? 0.52 : k === 0 ? 0.46 : 0.38);
      }
    }
  }

  // ---- horns and organ lift the chorus
  if (name === 'B' && !sec.last) {
    if (sec.bar % 2 === 0) {
      const hv = voicing(ch, tonic, 67, { max: 3 });
      [[0, 2], [3, 1], [6, 3]].forEach(([s, d]) => W.chord('brass', s, d, hv, 0.5));
    }
  } else if (name === 'B' && sec.last) {
    const hv = voicing(ch, tonic, 67, { max: 3 });
    W.chord('brass', 0, 2, hv, 0.55); W.chord('brass', 6, segs.length > 1 ? 1.6 : 5, hv, 0.6);
    if (segs.length > 1) W.chord('brass', 8, 4, voicing(segs[1].chord, tonic, 67, { max: 3 }), 0.55);
  }
  if ((name === 'B' || name === 'solo') && !ending) {
    for (const sg of segs) W.chord('organ', sg.at * 4, sg.len * 4 - 0.5, voicing(sg.chord, tonic, 60, { max: 3 }), 0.3, { s: 1 });
  }

  // ---- lead guitar
  const lineOpts = { tonic: 0, scale, base: tonicMidi, v: 0.62, pcsAt: (step) => chordPcs(chordAt(prog, pb, Math.min(3.99, step / 4)), tonic) };
  if (name === 'A' || name === 'A2') {
    W.line('lead', song.themeA[sec.bar], { ...lineOpts, harm: name === 'A2' ? -2 : 0, hv: 0.7 });
  } else if (name === 'B') {
    W.line('lead', song.themeB[sec.bar], { ...lineOpts, harm: sec.bar >= 4 ? -2 : 0, hv: 0.65 });
  } else if (name === 'outro' && !ending) {
    W.line('lead', song.themeA[4 + sec.bar], { ...lineOpts, harm: -2, hv: 0.7 });
  } else if (ending) {
    [0, 4, 7, 12].forEach((iv, k) => W.note('lead', k * 0.5, 10, tonicMidi + iv, 0.5));
  } else if (name === 'solo') {
    const key = c.track + ':' + sec.index;
    let solo = soloCache.get(key);
    if (!solo) {
      const scalePcs = scale.map((s) => (tonic + s) % 12);
      solo = improvise(hash(1201, c.track, sec.index), {
        bars: 8, cells: SOLO_CELLS, scalePcs, lo: tonicMidi - 3, hi: tonicMidi + 21, start: tonicMidi + 7,
        chordPcsAt: (t) => chordPcs(chordAt(prog, Math.floor(t / 16), (t % 16) / 4), tonic),
      });
      if (soloCache.size > 6) soloCache.clear();
      soloCache.set(key, solo);
    }
    for (const n of solo) {
      if (n.t >= sec.bar * 16 && n.t < (sec.bar + 1) * 16) W.note('lead', n.t - sec.bar * 16, Math.max(0.6, n.d - 0.1), n.n, 0.6 * n.v);
    }
  } else if (name === 'intro' && sec.bar === 3) {
    W.line('lead', ".:10 5:2 6:2 1':2", { ...lineOpts, v: 0.5 }); // pick-up into the tune
  }
  return W.events;
}

function build(ctx, out, t0) {
  const spb = 60 / 116;
  const mx = I.createMixer(ctx, out, {
    reverb: 1.4, damp: 0.45, revLevel: 0.5, delayTime: spb * 0.75, feedback: 0.22, delayLevel: 0.5,
    comp: { ratio: 3.5, attack: 0.006, release: 0.2 }, level: station.level, drive: station.drive,
  });
  const ch = {
    kick: mx.channel({ vol: 0.85 }),
    snare: mx.channel({ vol: 0.55, rev: 0.18 }),
    hat: mx.channel({ vol: 0.42, pan: 0.2 }),
    shaker: mx.channel({ vol: 0.45, pan: -0.3 }),
    perc: mx.channel({ vol: 0.5, pan: 0.3, rev: 0.16 }),
    conga: mx.channel({ vol: 0.55, pan: -0.18, rev: 0.14 }),
    bass: mx.channel({ vol: 0.74 }),
    rgtr: mx.channel({ vol: 0.5, pan: -0.36, rev: 0.12 }),
    lead: mx.channel({ vol: 0.56, pan: 0.24, rev: 0.22, dly: 0.16, inserts: [filter(ctx, 'peaking', 2600, 1, 3)] }),
    brass: mx.channel({ vol: 0.34, pan: 0.08, rev: 0.26 }),
    organ: mx.channel({ vol: 0.2, pan: -0.1, rev: 0.3 }),
  };
  const o = I.outputs(ctx, MIX, { kick: ch.kick, snare: ch.snare, rim: ch.snare, hat: ch.hat, shaker: ch.shaker, clave: ch.perc, bell: ch.perc, conga: ch.conga, tom: ch.conga, crash: ch.hat, bass: ch.bass, rgtr: ch.rgtr, lead: ch.lead, brass: ch.brass, organ: ch.organ });
  const table = {
    kick: (t, e) => I.kick(ctx, o.kick, t, e.v, { f0: 135, f1: 52, decay: 0.24, click: 0.3 }),
    snare: (t, e) => I.snare(ctx, o.snare, t, e.v, { tone: 205, noiseDecay: 0.15 }),
    rim: (t, e) => I.rim(ctx, o.rim, t, e.v),
    hat: (t, e) => I.hat(ctx, o.hat, t, e.v, { open: e.open, decay: e.open ? 0.2 : 0.04 }),
    shaker: (t, e) => I.shaker(ctx, o.shaker, t, e.v),
    clave: (t, e) => I.clave(ctx, o.clave, t, e.v),
    bell: (t, e) => I.cowbell(ctx, o.bell, t, e.v, { f: 610 }),
    conga: (t, e) => I.conga(ctx, o.conga, t, e.v, { kind: e.kind, f: e.f }),
    tom: (t, e) => I.tom(ctx, o.tom, t, e.v, { f: e.f }),
    crash: (t, e) => I.crash(ctx, o.crash, t, e.v, { decay: 1.3 }),
    bass: (t, e, s) => I.bass(ctx, o.bass, t, e.n, e.d * s, e.v, { type: 'triangle', sub: 0.6, saw: 0.35, cutoff: 700, env: 2.6, envDecay: 0.14 }),
    rgtr: (t, e, s) => I.pluck(ctx, o.rgtr, t, e.n, e.d * s, e.v, e.open
      ? { bright: 5200, dark: 1200, fdecay: 0.4, decay: 2.2 }
      : { bright: 3400, dark: 650, fdecay: 0.07, decay: 0.34, chorus: 3 }),
    lead: (t, e, s) => I.pluck(ctx, o.lead, t, e.n, e.d * s, e.v, { bright: 7000, dark: 1500, fdecay: 0.3, decay: 1.5, chorus: 6 }),
    brass: (t, e, s) => I.brass(ctx, o.brass, t, e.n, e.d * s, e.v, { cut: 2500 }),
    organ: (t, e, s) => I.organ(ctx, o.organ, t, e.n, e.d * s, e.v, { bars: 'soft', click: 0 }),
  };
  return { play(ev, t, s) { const f = table[ev.i]; if (f) f(t, ev, s); }, dispose: (t) => mx.dispose(t), mixer: mx };
}

const station = {
  id: 'pawpaw', name: 'Radio Pawpaw 98.1', genre: 'Highlife', bpm: 116, beats: 4, seed: 0x9a11, level: 1.491, drive: 1,
  form, compose, build, targets: TARGETS, mix: MIX, title: (c) => TITLES[c.track % TITLES.length],
};
export default station;
