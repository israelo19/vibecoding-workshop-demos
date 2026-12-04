// Tape Deck 88.8 — lo-fi hip-hop.
// Dusty electric piano through a wobbling tape, round sub bass, a lazy swung boom-bap kit, kalimba and
// vibraphone melodies, vinyl crackle, and the chords ducking under every kick. 80 bpm.

import * as I from './instruments.js';
import { SCALES, progression, chordAt, voicing, makeForm, improvise, chordPcs } from './theory.js';
import { writer, pattern, linePcs } from './compose.js';
import { hash, filter, gain, chain, osc } from '../core.js';

const form = makeForm([['intro', 4], ['A', 8], ['A2', 8], ['B', 8], ['A2', 8], ['break', 4], ['B', 8], ['A2', 8], ['outro', 4]]);
const KEYS = [5, 3, 7, 10, 0];
const TITLES = ['Rainy Tram Window', 'Second Cup', 'Dust on the Dial', 'Slow Tuesday', 'Laundromat Daydream', 'Paper Lanterns'];

const SONGS = [
  {
    A: progression('ii9 | V13 | Imaj9 | vi9'),
    B: progression('IVmaj9 | ivm6 | iii7 | VI7b9 | ii9 | V13 | Imaj9 | Imaj9'),
    themeA: [
      ".:4 6:2 1':2 2':3 1':1 6:4",
      ".:2 7:2 2':2 3':4 2':2 7:4",
      ".:4 5:2 7:2 2':3 7:1 5:4",
      ".:2 3:2 5:2 6:6 .:4",
      ".:4 6:2 1':2 2':3 4':1 3':4",
      ".:2 7:2 2':2 5':4 3':2 2':4",
      "3':3 2':3 7:2 5:8",
      ".:10 5:2 6:2 1':2",
    ],
    themeB: [
      "1':6 6:2 5:4 3:4",
      "1':6 b6:2 4:4 2:4",
      "2':6 7:2 5:4 3:4",
      "#1':6 .:2 3':4 #1':4",
      "2':3 1':3 6:2 4:8",
      ".:2 5:2 7:2 2':2 4':4 3':4",
      "3':8 .:2 5:2 1':4",
      null,
    ],
  },
  {
    A: progression('IVmaj9 | iii7 | ii9 | Imaj9'),
    B: progression('vi9 | V13 | IVmaj9 | iii7 | ii9 | iii7 | IVmaj9 | V13'),
    themeA: [
      "6:3 1':3 3':6 .:4",
      "5:3 7:3 2':6 .:4",
      "4:3 6:3 1':4 6:2 4:4",
      "5:2 3:2 2:4 3:8",
      "6:3 1':3 3':4 5':2 3':4",
      "5:3 7:3 2':4 5':2 2':4",
      "4':3 3':3 1':4 6:2 4:4",
      "5:8 .:8",
    ],
    themeB: null, // improvised
  },
];
const BASS = ["1:6 .:1 8?:1 .:2 5:3 .:1 3:2", "1:4 .:3 1:1 .:2 1:2 3:2 5:2", "1:7 5,:3 1:4 .:2"];
const KICKS = ['x......x..x.....', 'x.........xx....', 'x..x......x.....'];
const B_CELLS = [[6, 2], [4, 4], [-4, 2, 2], [3, 3, 2], [8], [-2, 2, 4], [2, 2, -4], [-8]];
const soloCache = new Map();

// what each instrument should measure, soloed, at the bus compressor: [metric, dBFS]
const TARGETS = { kick: ['peak', -8.5], snare: ['peak', -11], hat: ['peak', -23], bass: ['rms', -26], keys: ['rms', -30], kalimba: ['peak', -13], vibes: ['peak', -13] };
const MIX = { kick: 0.508, snare: 0.51, hat: 0.632, bass: 0.104, keys: 0.231, kalimba: 0.55, vibes: 0.862 };

function compose(c) {
  const W = writer(c, { swing: 0.6, human: 0.009 });
  const { sec, rnd } = c;
  const name = sec.name;
  const song = SONGS[c.track % SONGS.length];
  const tonic = c.ofTrack(1, KEYS);
  const scale = SCALES.major;
  const tonicMidi = 60 + tonic + (tonic > 4 ? 0 : 12);
  const prog = name === 'B' ? song.B : song.A;
  const pb = sec.bar;
  const ch = chordAt(prog, pb);
  const ending = name === 'outro' && sec.last;
  const drumsOn = name !== 'intro' && !(name === 'break' && sec.bar < 3) && !(name === 'outro' && sec.bar >= 2);

  // ---- tape tone moves: close the filter for the break, open it on the way out
  if (name === 'break' && sec.first) W.events.push({ t: 0, i: 'tone', v: 700, d: 3 });
  if (name === 'break' && sec.last) W.events.push({ t: 2, i: 'tone', v: 6200, d: 2 });
  if (name === 'intro' && sec.first) W.events.push({ t: 0, i: 'tone', v: 1500, d: 0.1 });
  if (name === 'intro' && sec.bar === 2) W.events.push({ t: 0, i: 'tone', v: 6200, d: 7 });

  // ---- drums
  if (drumsOn) {
    const k = KICKS[(c.ofName(10, [0, 1, 2]) + (c.bar % 4 === 3 ? 1 : 0)) % 3];
    pattern(W, 'kick', k, 0.9);
    W.hit('snare', 4, 0.7, { lay: 0.016 });
    W.hit('snare', 12, 0.75, { lay: 0.02 });
    if (rnd() < 0.35) W.hit('snare', 15, 0.16);
    if (rnd() < 0.25) W.hit('snare', 9, 0.12);
    for (let s = 0; s < 16; s += 2) W.hit('hat', s, s % 4 === 2 ? 0.5 : 0.36);
    for (const s of [3, 7, 11, 15]) if (rnd() < 0.3) W.hit('hat', s, 0.2);
    if (rnd() < 0.22) W.hit('hat', 14, 0.4, { open: true });
    if (sec.last) {
      // fills: a lazy snare flam and a hat roll
      W.hit('snare', 13, 0.3); W.hit('snare', 14, 0.45); W.hit('snare', 15, 0.55);
      for (const s of [12, 12.5, 13, 13.5]) W.hit('hat', s, 0.3);
    }
  } else if (name === 'intro' && sec.bar >= 2) {
    for (let s = 0; s < 16; s += 2) W.hit('hat', s, 0.3);
    if (sec.last) { W.hit('snare', 12, 0.4); W.hit('snare', 14, 0.5); W.hit('snare', 15, 0.6); }
  } else if (name === 'break' && sec.last) {
    W.hit('kick', 10, 0.8); W.hit('snare', 12, 0.5); W.hit('snare', 13, 0.35); W.hit('snare', 14, 0.6); W.hit('snare', 15, 0.7);
  }

  // ---- bass
  const bassBase = ((tonic + ch.root) % 12) > 6 ? 24 : 36;
  if (ending) W.note('bass', 0, 14, (tonic % 12) + (tonic % 12 > 7 ? 24 : 36), 0.8);
  else if (name === 'intro' && sec.bar < 2) { /* keys alone */ }
  else if (name === 'break' && sec.bar < 3) W.riff('bass', '1:10 .:6', ch, { tonic, base: bassBase, v: 0.75 });
  else W.riff('bass', BASS[(c.ofName(20, [0, 1, 2]) + (sec.bar % 4 === 3 ? 1 : 0)) % 3], ch, { tonic, base: bassBase, v: 0.85 });

  // ---- what the melody will play this bar (so the keys can voice around it)
  const getSolo = () => {
    const key = c.track + ':' + sec.index;
    let solo = soloCache.get(key);
    if (!solo) {
      const pent = [0, 2, 4, 7, 9].map((s) => (tonic + s) % 12);
      solo = improvise(hash(808, c.track, sec.index), {
        bars: 8, cells: B_CELLS, scalePcs: pent, lo: tonicMidi - 2, hi: tonicMidi + 17, start: tonicMidi + 7, restBias: 0.1,
        chordPcsAt: (t) => chordPcs(chordAt(prog, Math.floor(t / 16)), tonic),
      });
      if (soloCache.size > 6) soloCache.clear();
      soloCache.set(key, solo);
    }
    return solo.filter((n) => n.t >= sec.bar * 16 && n.t < (sec.bar + 1) * 16);
  };
  let melText = null, soloNotes = null;
  if (name === 'A2' || (name === 'outro' && sec.bar < 3)) melText = song.themeA[sec.bar];
  else if (name === 'B' && song.themeB) melText = song.themeB[sec.bar];
  else if (name === 'B') soloNotes = getSolo();
  else if (name === 'break' && sec.bar === 1) melText = ".:8 5:2 6:2 1':4";
  const melPcs = soloNotes ? [...new Set(soloNotes.map((n) => n.n % 12))] : linePcs(melText, { scale, base: tonicMidi });

  // ---- keys: rootless voicings, lazily rolled
  const v4 = voicing(ch, tonic, 61, { rootless: true, max: 4, avoid: melPcs });
  const nextV = voicing(chordAt(prog, pb + 1), tonic, 61, { rootless: true, max: 4 });
  if (ending) {
    W.chord('keys', 0, 15, voicing(chordAt(song.A, song === SONGS[0] ? 2 : 3), tonic, 61, { rootless: true, max: 4 }), 0.55, { strum: 0.045, s: 1 });
  } else {
    const comp = c.ofName(30, [0, 1, 2]);
    const st = { strum: 0.022, lay: 0.008 };
    if (comp === 0) {
      W.chord('keys', 0, 6, v4, 0.55, { ...st, s: 1 });
      W.chord('keys', 7, 2, v4.slice(2), 0.32, st);
      W.chord('keys', 10, 5, v4, 0.46, st);
    } else if (comp === 1) {
      W.chord('keys', 0, 3, v4, 0.52, st);
      W.chord('keys', 3, 5, v4, 0.44, st);
      W.chord('keys', 10, 4, v4, 0.48, st);
    } else {
      W.chord('keys', 0, 11, v4, 0.55, { ...st, s: 1 });
      W.chord('keys', 14, 2.5, nextV, 0.4, st);
    }
    if (rnd() < 0.3) W.note('keys', 13, 2, v4[v4.length - 1] + 12, 0.25); // a stray top-note echo
  }

  // ---- melody
  const lineOpts = { tonic: 0, scale, base: tonicMidi, v: 0.6 };
  if (name === 'A2') {
    W.line('kalimba', song.themeA[sec.bar], lineOpts);
  } else if (name === 'B') {
    if (song.themeB) W.line('vibes', song.themeB[sec.bar], { ...lineOpts, v: 0.5 });
    else for (const n of soloNotes) W.note('vibes', n.t - sec.bar * 16, n.d, n.n, 0.5 * n.v);
  } else if (name === 'outro' && sec.bar < 3) {
    W.line('kalimba', song.themeA[sec.bar], { ...lineOpts, v: 0.5 });
  } else if (name === 'break' && sec.bar === 1) {
    W.line('kalimba', melText, { ...lineOpts, v: 0.4 });
  }
  return W.events;
}

function build(ctx, out, t0) {
  const spb = 60 / 80;
  const tone = filter(ctx, 'lowpass', 6200, 0.5);
  const mx = I.createMixer(ctx, out, {
    reverb: 1.6, damp: 0.65, revLevel: 0.45, delayTime: spb * 0.75, feedback: 0.3, delayLevel: 0.5, delayLP: 2000,
    comp: { ratio: 4, attack: 0.006, release: 0.25 }, level: station.level, drive: station.drive,
    tone: [tone, filter(ctx, 'highpass', 38, 0.7)],
  });
  // the keys and bass duck under the kick
  const pump = gain(ctx, 1);
  pump.connect(mx.dry);
  // tape wow and flutter on the keys: a short delay line whose length drifts
  const wow = ctx.createDelay(0.05);
  wow.delayTime.value = 0.012;
  const l1 = mx.own(osc(ctx, 'sine', 0.53, t0));
  const l2 = mx.own(osc(ctx, 'sine', 6.3, t0));
  chain(l1, gain(ctx, 0.0013)).connect(wow.delayTime);
  chain(l2, gain(ctx, 0.00012)).connect(wow.delayTime);
  const ch = {
    kick: mx.channel({ vol: 0.95 }),
    snare: mx.channel({ vol: 0.6, rev: 0.16, inserts: [filter(ctx, 'lowpass', 5200, 0.7)] }),
    hat: mx.channel({ vol: 0.34, pan: 0.15, inserts: [filter(ctx, 'lowpass', 8500, 0.7)] }),
    bass: mx.channel({ vol: 0.8, to: pump }),
    keys: mx.channel({ vol: 0.5, pan: -0.08, rev: 0.22, inserts: [wow, I.shaper(ctx, 1.2, 'none'), filter(ctx, 'lowpass', 3400, 0.6)], to: pump }),
    kalimba: mx.channel({ vol: 0.5, pan: 0.2, rev: 0.3, dly: 0.3 }),
    vibes: mx.channel({ vol: 0.42, pan: -0.2, rev: 0.35, dly: 0.25 }),
    bed: mx.channel({ vol: 1 }),
  };
  const o = I.outputs(ctx, MIX, { kick: ch.kick, snare: ch.snare, hat: ch.hat, bass: ch.bass, keys: ch.keys, kalimba: ch.kalimba, vibes: ch.vibes });
  if (!station.solo) for (const s of I.vinyl(ctx, ch.bed.input, t0, 1)) mx.own(s);
  const duck = (t) => {
    pump.gain.setTargetAtTime(0.5, t, 0.006);
    pump.gain.setTargetAtTime(1, t + 0.06, 0.09);
  };
  const table = {
    kick: (t, e) => { I.kick(ctx, o.kick, t, e.v, { f0: 120, f1: 43, sweep: 0.09, decay: 0.42, click: 0.12 }); duck(t); },
    snare: (t, e) => I.snare(ctx, o.snare, t, e.v, { tone: 170, noiseDecay: 0.2, hp: 1100, lp: 6000, body: 0.7 }),
    hat: (t, e) => I.hat(ctx, o.hat, t, e.v, { open: e.open, decay: e.open ? 0.22 : 0.05, hp: 6000, peak: 8000 }),
    bass: (t, e, s) => I.bass(ctx, o.bass, t, e.n, e.d * s, e.v, { type: 'triangle', sub: 0.9, saw: 0.25, cutoff: 420, env: 2, envDecay: 0.2, r: 0.1 }),
    keys: (t, e, s) => I.epiano(ctx, o.keys, t, e.n, e.d * s, e.v, { bark: 1.3, decay: 2.8 }),
    kalimba: (t, e) => I.kalimba(ctx, o.kalimba, t, e.n, 0, e.v, { decay: 1.0 }),
    vibes: (t, e, s) => I.vibes(ctx, o.vibes, t, e.n, e.d * s, e.v, { decay: 2.2 }),
    tone: (t, e, s) => {
      tone.frequency.cancelScheduledValues(t);
      tone.frequency.setTargetAtTime(e.v, t, Math.max(0.03, (e.d * s) / 3));
    },
  };
  return { play(ev, t, s) { const f = table[ev.i]; if (f) f(t, ev, s); }, dispose: (t) => mx.dispose(t), mixer: mx };
}

const station = {
  id: 'tapedeck', name: 'Tape Deck 88.8', genre: 'Lo-fi Hip-Hop', bpm: 80, beats: 4, seed: 0x7a9e, level: 1.269, drive: 1,
  form, compose, build, targets: TARGETS, mix: MIX, title: (c) => TITLES[c.track % TITLES.length],
};
export default station;
