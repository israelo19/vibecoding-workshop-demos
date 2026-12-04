// Night Ferry 105.5 — synth-funk for night drives.
// Tight kit with claps and open hats, a squelchy syncopated synth bass, clavinet chanks and muted scratches,
// electric piano and a ducking pad, brass stabs in the chorus, a gliding lead with its own theme and an
// arpeggio that carries the breakdown. 108 bpm, dorian/minor keys.

import * as I from './instruments.js';
import { SCALES, progression, chordAt, voicing, makeForm, improvise, chordPcs } from './theory.js';
import { writer, pattern, linePcs } from './compose.js';
import { hash, gain, filter } from '../core.js';

const form = makeForm([['intro', 4], ['A', 8], ['A2', 8], ['B', 8], ['A2', 8], ['break', 8], ['B', 8], ['B', 8, { adlib: 1 }], ['outro', 4]]);
const KEYS = [4, 2, 6, 7, 9, 11];
const TITLES = ['Night Ferry', 'Tail Lights on Coral Road', 'Glovebox Mixtape', 'Midnight at the Marina', 'Two A.M. Tollbooth'];

const RIFF_I = "5:1 .:1 7:1 1':2 .:1 7:1 5:1 .:2 4:1 5:1 .:1 3:1 .:1 1:1";
const SONGS = [
  {
    scale: SCALES.dorian,
    A: progression('i9 | IV13 | i9 | bVII'),
    B: progression('bVImaj7 | bVII | i9 | i9 | bVImaj7 | bVII | v7 | V7b9'),
    themeA: [
      ".:2 5:1 7:1 1':3 7:1 5:2 4:1 5:3 .:2",
      ".:2 4:1 6:1 1':3 6:1 4:2 3:1 4:3 .:2",
      "5:2 7:2 1':2 2':2 3':4 2':2 1':2",
      "2':6 7:2 .:4 5:1 7:1 2':2",
      ".:2 5:1 7:1 1':3 7:1 5:2 4:1 5:3 .:2",
      ".:2 4:1 6:1 1':3 6:1 4:2 3:1 4:3 .:2",
      "5':2 3':2 2':2 1':2 7:2 5:2 7:2 1':2",
      "7:8 .:8",
    ],
    brassB: [null, null, RIFF_I, ".:8 5:1 7:1 1':2 3':4", null, null, "5:2 5:1 7:2 5:1 2':2 .:2 2':1 7:1 5:2 .:2", "5:2 #7:2 2':2 4':2 5':8"],
  },
  {
    scale: SCALES.minor,
    A: progression('i9 | bVImaj7 | bVII | v7'),
    B: progression('iv9 | v7 | i9 | i9 | iv9 | v7 | bVImaj7 | bVII'),
    themeA: [
      "1':3 7:1 5:2 3:2 5:4 .:4",
      "1':3 6:1 5:2 3:2 6:6 .:2",
      "2':3 7:1 4:2 2:2 4:4 5:2 7:2",
      "2':4 7:2 5:2 7:6 .:2",
      "1':3 7:1 5:2 3:2 5:4 .:2 5:1 7:1",
      "1':3 3':1 1':2 6:2 3':6 .:2",
      "4':3 2':1 7:2 4:2 2':4 4':2 2':2",
      "5':6 4':2 2':8",
    ],
    brassB: [null, null, RIFF_I, ".:8 5:1 7:1 1':2 3':4", null, null, "3':3 1':3 6:2 5:8", "4:2 7:2 2':2 4':2 2':8"],
  },
];
const BASS = [
  '1:2 .:1 1:1 8:1 .:1 7:1 8:1 .:2 1:1 3:1 4:1 #4:1 5:1 7:1',
  '1:3 8:1 .:2 1:1 1:1 .:2 5,:1 7,:1 1:2 .:1 8:1',
  '1:1 .:1 8:1 1:1 .:2 7:1 5:1 .:2 4:1 5:1 .:1 7,:1 .:1 1:1',
];
const BASS_B = '1:2 8:2 1:2 8:2 1:2 8:2 1:1 8:1 7:1 5:1';
const CLAV = ['..m.x.m...mx..mx', 'x.m..xm.x.m..x.m', '..x.m.x.m..xm.x.'];
const LEAD_CELLS = [[1, 1, 2], [2, 1, 1], [3, 1], [2, 2], [1, 1, 1, 1], [4], [6, 2], [-2, 1, 1], [3, 3, 2], [-4]];
const soloCache = new Map();

// what each instrument should measure, soloed, at the bus compressor: [metric, dBFS]
const TARGETS = { kick: ['peak', -8.5], snare: ['peak', -10.5], clap: ['peak', -15], hat: ['peak', -21], crash: ['peak', -19], tom: ['peak', -12], bass: ['rms', -26.5], clav: ['peak', -15], scratch: ['peak', -21], keys: ['rms', -32], pad: ['rms', -32], arp: ['peak', -16], brass: ['rms', -29], lead: ['rms', -28] };
const MIX = { kick: 0.487, snare: 0.54, clap: 2.62, hat: 0.605, crash: 0.968, tom: 0.795, bass: 0.159, clav: 1.01, scratch: 3.6, keys: 0.377, pad: 0.281, arp: 0.672, brass: 0.382, lead: 0.546 };

function compose(c) {
  const W = writer(c, { swing: 0.54, human: 0.004 });
  const { sec, rnd } = c;
  const name = sec.name;
  const song = SONGS[c.track % SONGS.length];
  const tonic = c.ofTrack(1, KEYS);
  const scale = song.scale;
  const tonicMidi = 60 + tonic + (tonic > 6 ? 0 : 12);
  const prog = name === 'B' ? song.B : song.A;
  const pb = sec.bar;
  const ch = chordAt(prog, pb);
  const brk = name === 'break';
  const rise = brk && sec.bar >= 4;
  const ending = name === 'outro' && sec.last;
  const intro = name === 'intro';
  const chorus = name === 'B';

  // ---- drums
  if (ending) {
    W.hit('kick', 0, 0.95); W.hit('crash', 0, 0.6); W.hit('clap', 0, 0.6);
  } else if (brk && !rise) {
    W.hit('kick', 0, 0.85); W.hit('kick', 10, 0.7);
    for (let s = 0; s < 16; s += 2) W.hit('hat', s, 0.28);
  } else if (rise) {
    pattern(W, 'kick', 'x...x...x...x...', 0.85);
    for (let s = 0; s < 16; s++) W.hit('hat', s, s % 2 ? 0.2 : 0.36);
    if (sec.bar >= 6) { W.hit('snare', 4, 0.5); W.hit('snare', 12, 0.55); }
    if (sec.last) for (let s = 8; s < 16; s++) W.hit('snare', s, 0.25 + (s - 8) * 0.07);
  } else {
    if (chorus || intro) pattern(W, 'kick', 'x...x...x...x...', 0.9);
    else pattern(W, 'kick', c.bar % 2 ? 'x......x..x..x..' : 'x......x..x.....', 0.9);
    if (!intro || sec.bar >= 2) {
      W.hit('snare', 4, 0.75); W.hit('snare', 12, 0.8);
      if (name !== 'A') { W.hit('clap', 4, 0.5); W.hit('clap', 12, 0.55); }
      if (rnd() < 0.4) W.hit('snare', 15, 0.16);
      if (rnd() < 0.3) W.hit('snare', 9, 0.13);
      if (rnd() < 0.25) W.hit('snare', 7, 0.12);
    }
    const openAt = chorus ? [2, 6, 10, 14] : [c.bar % 2 ? 14 : 6];
    for (let s = 0; s < 16; s++) {
      if (openAt.includes(s)) W.hit('hat', s, 0.5, { open: true });
      else W.hit('hat', s, s % 4 === 0 ? 0.42 : s % 2 ? 0.2 : 0.32);
    }
    if (sec.first && !intro) W.hit('crash', 0, 0.5);
    if (sec.last) {
      const fill = c.ofSection(40, [0, 1]);
      if (fill === 0) [[12, 190], [13, 160], [14, 130], [15, 105]].forEach(([s, f], k) => W.hit('tom', s, 0.5 + k * 0.08, { f }));
      else { W.hit('snare', 13, 0.4); W.hit('snare', 14, 0.55); W.hit('snare', 15, 0.7); }
    }
  }

  // ---- bass
  const bassBase = ((tonic + ch.root) % 12) > 7 ? 24 : 36;
  if (ending) W.note('bass', 0, 6, (tonic % 12) + (tonic % 12 > 7 ? 24 : 36), 0.9);
  else if (brk && !rise) W.riff('bass', '1:12 .:2 8:2', ch, { tonic, base: bassBase, v: 0.7 });
  else if (intro && sec.bar < 2) { /* drums alone */ }
  else if (chorus || rise) W.riff('bass', BASS_B, ch, { tonic, base: bassBase, v: 0.85, gate: 0.7 });
  else W.riff('bass', BASS[(c.ofName(20, [0, 1, 2]) + (pb % 4 === 3 ? 1 : 0)) % 3], ch, { tonic, base: bassBase, v: 0.88, gate: 0.75 });

  // ---- the lead / brass line for this bar, known up front so the chords can voice around it
  const brassLine = chorus ? song.brassB[sec.bar] : null;
  const brassHarm = ch.q === '7b9' ? 0 : 2;
  let soloNotes = null;
  if (chorus && sec.adlib) {
    const key = c.track + ':' + sec.index;
    let solo = soloCache.get(key);
    if (!solo) {
      const scalePcs = scale.map((s) => (tonic + s) % 12);
      solo = improvise(hash(1977, c.track, sec.index), {
        bars: 8, cells: LEAD_CELLS, scalePcs, lo: tonicMidi, hi: tonicMidi + 19, start: tonicMidi + 7, restBias: 0.18,
        chordPcsAt: (t) => chordPcs(chordAt(prog, Math.floor(t / 16)), tonic),
      });
      if (soloCache.size > 6) soloCache.clear();
      soloCache.set(key, solo);
    }
    soloNotes = solo.filter((n) => n.t >= sec.bar * 16 && n.t < (sec.bar + 1) * 16);
  }
  const themeText = name === 'A2' ? song.themeA[sec.bar] : name === 'outro' && !ending ? song.themeA[4 + sec.bar] : null;
  const melPcs = [...new Set([
    ...linePcs(themeText, { scale, base: tonicMidi }),
    ...linePcs(brassLine, { scale, base: tonicMidi, harm: brassHarm }),
    ...(soloNotes ? soloNotes.map((n) => n.n % 12) : []),
  ])];
  // one voicing feeds every chordal part so they can never rub against each other; the 9ths only come
  // out in the verses, where the electric piano has the harmony to itself
  const thick = chorus || brk;
  const kv = voicing(ch, tonic, 63, { rootless: true, plain: thick, max: 4, avoid: melPcs });

  // ---- clav chanks and scratches
  const cv = kv.slice(-3);
  if (!ending && !brk && !(intro && sec.bar < 2)) {
    const pat = CLAV[(c.ofName(30, [0, 1, 2]) + (chorus ? 1 : 0)) % 3];
    for (let s = 0; s < 16; s++) {
      if (pat[s] === 'x') W.chord('clav', s, 0.9, cv, 0.5);
      else if (pat[s] === 'm') W.hit('scratch', s, 0.42);
    }
  }

  // ---- electric piano, pad, arpeggio
  if (ending) {
    W.chord('keys', 0, 12, voicing(chordAt(song.A, 0), tonic, 62, { rootless: true, max: 4 }), 0.6, { strum: 0.02, s: 1 });
  } else if (!intro) {
    W.chord('keys', 0, brk ? 15 : 7, kv, 0.46, { strum: 0.012, s: 1 });
    if (!brk) W.chord('keys', 10, 5, kv, 0.36, { strum: 0.012 });
  }
  if (chorus || brk) W.chord('pad', 0, 15.5, kv, 0.4, { s: 1 });
  if (brk) {
    const av = kv.map((n) => n + 12);
    const order = [0, 1, 2, 3, 2, 1];
    const stepSize = rise ? 1 : 2;
    for (let s = 0, k = 0; s < 16; s += stepSize, k++) {
      W.note('arp', s, stepSize * 0.9, av[order[k % 6] % av.length] + (k % 12 >= 6 && rise ? 12 : 0), 0.36 + (rise ? sec.bar - 4 : 0) * 0.03);
    }
  }

  // ---- brass
  if (chorus) {
    const line = brassLine;
    if (line) W.line('brass', line, { tonic: 0, scale, base: tonicMidi - 12, v: 0.6, harm: brassHarm, hv: 0.85, pcsAt: () => chordPcs(ch, tonic) });
    else {
      const bv = kv.slice(-3);
      [[0, 1], [3, 1], [6, 4]].forEach(([s, d]) => W.chord('brass', s, d, bv, 0.55));
    }
  }

  // ---- lead synth
  const before = W.events.length;
  const lineOpts = { tonic: 0, scale, base: tonicMidi, v: 0.6 };
  if (themeText) W.line('lead', themeText, lineOpts);
  else if (soloNotes) {
    for (const n of soloNotes) W.note('lead', n.t - sec.bar * 16, n.d, n.n, 0.58 * n.v);
  } else if (ending) W.note('lead', 0, 10, tonicMidi + 12, 0.5);
  // legato: slide into notes that follow closely
  const leadEvs = W.events.slice(before).filter((e) => e.i === 'lead').sort((a, b) => a.t - b.t);
  for (let k = 1; k < leadEvs.length; k++) {
    const p = leadEvs[k - 1];
    if (leadEvs[k].t - (p.t + p.d) < 0.3) leadEvs[k].from = p.n;
  }
  return W.events;
}

function build(ctx, out, t0) {
  const spb = 60 / 108;
  const mx = I.createMixer(ctx, out, {
    reverb: 1.7, damp: 0.4, revLevel: 0.42, delayTime: spb * 0.75, feedback: 0.35, delayLevel: 0.5, delayLP: 3200,
    comp: { ratio: 4, attack: 0.006, release: 0.18 }, level: station.level, drive: station.drive,
  });
  const pump = gain(ctx, 1);
  pump.connect(mx.dry);
  const ch = {
    kick: mx.channel({ vol: 0.95 }),
    snare: mx.channel({ vol: 0.6, rev: 0.16 }),
    clap: mx.channel({ vol: 0.42, rev: 0.25, pan: 0.05 }),
    hat: mx.channel({ vol: 0.34, pan: 0.18 }),
    bass: mx.channel({ vol: 0.74 }),
    clav: mx.channel({ vol: 0.34, pan: -0.34, rev: 0.12, dly: 0.08 }),
    scratch: mx.channel({ vol: 0.3, pan: 0.36 }),
    keys: mx.channel({ vol: 0.42, pan: 0.12, rev: 0.2 }),
    pad: mx.channel({ vol: 0.3, rev: 0.3, to: pump }),
    arp: mx.channel({ vol: 0.36, pan: -0.15, rev: 0.25, dly: 0.5 }),
    brass: mx.channel({ vol: 0.34, pan: 0.1, rev: 0.22 }),
    lead: mx.channel({ vol: 0.36, pan: -0.05, rev: 0.25, dly: 0.3, inserts: [filter(ctx, 'highpass', 300, 0.7)] }),
  };
  const o = I.outputs(ctx, MIX, { kick: ch.kick, snare: ch.snare, clap: ch.clap, hat: ch.hat, crash: ch.hat, tom: ch.snare, bass: ch.bass, clav: ch.clav, scratch: ch.scratch, keys: ch.keys, pad: ch.pad, arp: ch.arp, brass: ch.brass, lead: ch.lead });
  // slow auto-pan on the electric piano
  const ap = I.lfo(ctx, 0.31, 0.45, t0);
  mx.own(ap.src);
  ap.out.connect(ch.keys.pan.pan);
  const duck = (t) => {
    pump.gain.setTargetAtTime(0.4, t, 0.005);
    pump.gain.setTargetAtTime(1, t + 0.05, 0.08);
  };
  const table = {
    kick: (t, e) => { I.kick(ctx, o.kick, t, e.v, { f0: 165, f1: 50, sweep: 0.06, decay: 0.24, click: 0.4 }); duck(t); },
    snare: (t, e) => I.snare(ctx, o.snare, t, e.v, { tone: 200, noiseDecay: 0.15, hp: 2000 }),
    clap: (t, e) => I.clap(ctx, o.clap, t, e.v),
    hat: (t, e) => I.hat(ctx, o.hat, t, e.v, { open: e.open, decay: e.open ? 0.16 : 0.035, hp: 8000 }),
    crash: (t, e) => I.crash(ctx, o.crash, t, e.v, { decay: 1.5 }),
    tom: (t, e) => I.tom(ctx, o.tom, t, e.v, { f: e.f, decay: 0.26 }),
    bass: (t, e, s) => I.bass(ctx, o.bass, t, e.n, e.d * s, e.v, { type: 'sawtooth', sub: 0.75, cutoff: 360, env: 5.5, envDecay: 0.1, q: 4, r: 0.04, sus: 0.8 }),
    clav: (t, e, s) => I.clav(ctx, o.clav, t, e.n, e.d * s, e.v),
    scratch: (t, e) => I.scratch(ctx, o.scratch, t, e.v),
    keys: (t, e, s) => I.epiano(ctx, o.keys, t, e.n, e.d * s, e.v, { bark: 1.5, decay: 2.4 }),
    pad: (t, e, s) => I.pad(ctx, o.pad, t, e.n, e.d * s, e.v, { det: 11, cutoff: 1500, sweep: 0.6, a: 0.25, r: 0.5 }),
    arp: (t, e, s) => I.pluck(ctx, o.arp, t, e.n, e.d * s, e.v, { bright: 5200, dark: 900, fdecay: 0.12, decay: 0.5, chorus: 7 }),
    brass: (t, e, s) => I.brass(ctx, o.brass, t, e.n, e.d * s, e.v, { cut: 3000, a: 0.012, r: 0.06 }),
    lead: (t, e, s) => I.lead(ctx, o.lead, t, e.n, e.d * s, e.v, { from: e.from, cutoff: 2200, q: 2.5, glideT: 0.045 }),
  };
  return { play(ev, t, s) { const f = table[ev.i]; if (f) f(t, ev, s); }, dispose: (t) => mx.dispose(t), mixer: mx };
}

const station = {
  id: 'nightferry', name: 'Night Ferry 105.5', genre: 'Synth-Funk', bpm: 108, beats: 4, seed: 0xf0c5, level: 1.254, drive: 1,
  form, compose, build, targets: TARGETS, mix: MIX, title: (c) => TITLES[c.track % TITLES.length],
};
export default station;
