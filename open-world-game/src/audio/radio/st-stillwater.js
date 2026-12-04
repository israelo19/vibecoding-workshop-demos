// Becalmed 90.2 — calm piano with strings (station id: stillwater).
// A slow 12/8 piece: flowing left-hand arpeggios, a lyrical right-hand theme that returns an octave higher,
// a string section that swells in for the fuller verses, a cello counter-line in the middle sections and
// glassy bells near the end. No drums; time breathes a little at the ends of phrases.

import * as I from './instruments.js';
import { SCALES, progression, chordAt, voicing, makeForm, chordDeg, chordPcs } from './theory.js';
import { writer, linePcs } from './compose.js';
import { filter } from '../core.js';

const form = makeForm([['intro', 4], ['A', 8], ['A2', 8], ['B', 8], ['A3', 8], ['inter', 4], ['C', 8], ['A2', 8], ['coda', 4]]);
const KEYS = [2, 5, 9, 3, 7, 0];
const TITLES = ['Slack Water', 'Harbour Before Dawn', 'Paper Boats', 'The Lighthouse Keeper\'s Waltz', 'Low Cloud Over the Bay'];

const A = progression('Iadd9 | vi7 | IVmaj7 | Vsus V | iii7 | vi7 | ii9 | Vsus V');
const B = progression('IVmaj7 | V | iii7 | vi7 | IVmaj7 | V | Iadd9 | I');
const C = progression('vi | IV | I | V | vi | IV | ii7 | V7sus');
const CODA = progression('Iadd9 | IVmaj7 | Iadd9 | Iadd9');
const THEMES = [
  {
    A: ["3':6 5:3 1':3", "2':3 1':9", "6:6 1':3 3':3", "1':3 2':3 7:6", "5':6 7:3 3':3", "4':3 3':9", "1':6 6:3 4:3", "5:6 .:3 5:1 6:1 7:1"],
    B: ["1':3 6:3 4':6", "2':3 7:3 5':6", "5':3 3':3 2':3 7:3", "1':9 .:3", "1':3 6:3 4':6", "2':3 7:3 5':3 4':3", "3':12", ".:6 1':3 5:3"],
    C: ["6:6 1':3 3':3", "4':6 3':3 1':3", "5':6 3':3 1':3", "2':9 7:3", "6:3 1':3 3':3 6':3", "6':6 4':6", "4':3 2':3 1':3 6:3", "5:9 .:3"],
  },
  {
    A: ["5:3 1':3 3':6", "3':3 1':3 6:6", "1':3 4':3 3':3 1':3", "2':9 7:3", "7:3 2':3 5':6", "3':3 1':3 6:3 1':3", "4':6 2':3 6:3", "5:9 .:1 6:1 7:1"],
    B: ["6:3 1':3 3':3 4':3", "5':6 2':6", "3':3 2':3 7:3 5:3", "6:3 1':9", "6:3 1':3 3':3 4':3", "5':6 7':6", "5':12", ".:9 5:3"],
    C: ["3':6 1':3 6:3", "1':6 6:3 4:3", "3':6 1':3 5:3", "2':6 7:6", "3':3 6':3 3':3 1':3", "1':3 4':3 6':6", "6':3 4':3 2':3 1':3", "2':9 .:3"],
  },
];

// what each instrument should measure, soloed, at the bus compressor: [metric, dBFS]
const TARGETS = { piano: ['rms', -24.5], strings: ['rms', -29.5], cello: ['rms', -30], glass: ['peak', -19] };
const MIX = { piano: 0.376, strings: 0.315, cello: 0.454, glass: 0.918 };

function compose(c) {
  const W = writer(c, { grid: 12, swing: 0.5, human: 0.011 });
  const { sec, rnd } = c;
  const name = sec.name;
  const tonic = c.ofTrack(1, KEYS);
  const theme = THEMES[c.track % THEMES.length];
  const scale = SCALES.major;
  const tonicMidi = 60 + tonic + (tonic > 7 ? -12 : 0);
  const prog = name === 'B' ? B : name === 'C' ? C : name === 'coda' ? CODA : A;
  const pb = sec.bar;
  const segs = prog[pb % prog.length];
  const ending = name === 'coda' && sec.last;
  const sparse = name === 'intro' || name === 'inter' || name === 'coda';
  // phrase-end breath: the last bar of every four leans back a touch
  const breathe = (step) => (sec.bar % 4 === 3 ? Math.pow(step / 12, 2) * 0.045 : 0);
  // phrase dynamics: swell to the third bar, relax in the fourth
  const dyn = [0.9, 1, 1.1, 0.92][sec.bar % 4] * (name === 'B' || name === 'A3' ? 1.08 : name === 'intro' ? 0.85 : 1);

  const themed = { A: theme.A, A2: theme.A, A3: theme.A, B: theme.B, C: theme.C }[name];
  const melText = themed ? themed[sec.bar]
    : name === 'intro' && sec.bar === 3 ? ".:9 5:1 6:1 7:1"
    : name === 'inter' ? [".:6 5:3 1':3", "3':9 .:3", ".:6 4:3 6:3", "2':9 .:3"][sec.bar]
    : name === 'coda' && sec.bar < 3 ? ["3':6 5:3 1':3", "6:6 1':6", "3':9 .:3"][sec.bar] : null;
  const melPcs = linePcs(melText, { scale, base: tonicMidi });

  // ---- left hand
  const bassOf = (chd) => { const pc = (tonic + chd.root) % 12; return pc + (pc > 7 ? 24 : 36); };
  if (ending) {
    const r = bassOf(segs[0].chord);
    [r, r + 7, r + 12, r + 16, r + 19, r + 24, r + 26, r + 28].forEach((n, k) => W.note('piano', k * 0.75, 12, n, 0.34 + k * 0.02, { lay: k * 0.012 }));
  } else {
    for (const sg of segs) {
      const r = bassOf(sg.chord);
      const d3 = chordDeg(sg.chord, 3), d5 = chordDeg(sg.chord, 5);
      // colour note at the top of the arpeggio: a 7th sits under the octave, a 9th goes above the 10th
      // colour note at the top of the arpeggio: the chord's 7th — unless the tune is a semitone above it
      const seventh = sg.chord.iv.find((i) => i === 10 || i === 11);
      const top = seventh && !melPcs.includes((tonic + sg.chord.root + seventh + 1) % 12) ? seventh : 12;
      const half = [r, r + d5, r + 12, r + 12 + d3, r + 12 + d5, r + 12 + d3];
      const half2 = [r + d5, r + 12, r + 12 + d3, r + 12 + d5, r + 12 + top, r + 12 + d5];
      const from = Math.round(sg.at * 3);
      const len = Math.round(sg.len * 3);
      for (let k = 0; k < len; k++) {
        const step = from + k;
        const pat = segs.length > 1 ? half : (k < 6 ? half : half2);
        const n = pat[k % 6];
        if (sparse && k % 6 > 3) continue;
        const long = sparse && k % 6 === 3;
        W.note('piano', step, long ? 3 : k % 6 === 0 ? 5 : 2.4, n, (k % 6 === 0 ? 0.44 : 0.3 + 0.03 * Math.sin(k)) * dyn, { lay: breathe(step) });
      }
    }
  }

  // ---- strings
  const strings = name === 'A2' || name === 'B' || name === 'A3' || name === 'inter' || name === 'C';
  if (strings) {
    for (const sg of segs) {
      const v = voicing(sg.chord, tonic, 62, { plain: true, max: 4, avoid: melPcs });
      W.chord('strings', sg.at * 3, sg.len * 3 - 0.3, v, (name === 'inter' ? 0.5 : 0.4) * dyn, { s: 1, lay: 0.02 });
      if (name === 'B' || name === 'A3') W.note('strings', sg.at * 3, sg.len * 3 - 0.3, v[v.length - 1] + 12, 0.24 * dyn, { s: 1 });
    }
  }
  if (ending) W.chord('strings', 0, 11, voicing(segs[0].chord, tonic, 62, { plain: true, max: 4 }), 0.36, { s: 1 });

  // ---- cello counter-line: the chord tone nearest a slowly falling guide, with a passing step out
  if (name === 'B' || name === 'C') {
    const guide = (b) => 57 + tonic % 5 - ((b % 8) < 4 ? (b % 4) : 3 - (b % 4)) * 2;
    const near = (b) => {
      const pcs = chordPcs(chordAt(prog, b), tonic).slice(0, 3); // root, third or fifth — never the 7th under the tune
      let best = 55, bd = 99;
      for (let n = 45; n <= 64; n++) if (pcs.includes(n % 12) && Math.abs(n - guide(b)) < bd) { bd = Math.abs(n - guide(b)); best = n; }
      return best;
    };
    const n0 = near(pb), n1 = near(pb + 1);
    W.note('cello', 0, 8.6, n0, 0.5 * dyn, { s: 1 });
    if (!sec.last && n1 !== n0) {
      const pcs = scale.map((s) => (tonic + s) % 12);
      let pass = n0 + Math.sign(n1 - n0);
      while (!pcs.includes(((pass % 12) + 12) % 12)) pass += Math.sign(n1 - n0);
      const here = chordPcs(segs[segs.length - 1].chord, tonic);
      const rubs = here.some((pc) => (((pass - pc) % 12) + 12) % 12 === 1);
      if (!rubs && pass !== n1) W.note('cello', 9, 2.8, pass, 0.4 * dyn, { lay: breathe(9) });
    }
  }

  // ---- right hand: the theme
  const lineOpts = { tonic: 0, scale, base: tonicMidi, v: 0.6 * dyn, x: {} };
  if (themed) {
    const up = name === 'A3' ? 12 : 0;
    W.line('piano', themed[sec.bar], { ...lineOpts, base: tonicMidi + up, map: (n) => n });
    if (name === 'A2') W.line('piano', themed[sec.bar], { ...lineOpts, base: tonicMidi + 12, v: 0.26 * dyn });
    if (name === 'A3') W.line('glass', themed[sec.bar], { ...lineOpts, base: tonicMidi + 12, v: 0.16 });
  } else if (melText) {
    W.line('piano', melText, { ...lineOpts, v: name === 'coda' ? 0.48 : 0.42 });
  }

  // ---- bells
  if (name === 'A3' || name === 'coda' || name === 'inter') {
    const pcs = chordPcs(segs[segs.length - 1].chord, tonic).slice(0, 3).filter((pc) => !melPcs.includes((pc + 1) % 12) && !melPcs.includes((pc + 11) % 12));
    for (const step of pcs.length ? [2, 5, 8, 11] : []) {
      if (rnd() < 0.3) {
        let n = 84 + Math.floor(rnd() * 12);
        while (!pcs.includes(n % 12)) n++;
        W.note('glass', step, 6, n, 0.14 + rnd() * 0.08);
      }
    }
  }
  return W.events;
}

function build(ctx, out, t0) {
  const mx = I.createMixer(ctx, out, {
    reverb: 3.4, damp: 0.5, revLevel: 0.7, delayTime: 0.45, feedback: 0.25, delayLevel: 0.3, delayLP: 2200,
    comp: { ratio: 2.5, attack: 0.02, release: 0.4 }, level: station.level, drive: station.drive,
  });
  const ch = {
    piano: mx.channel({ vol: 0.7, pan: -0.05, rev: 0.4 }),
    strings: mx.channel({ vol: 0.3, pan: 0.1, rev: 0.55, inserts: [filter(ctx, 'peaking', 1300, 0.9, 3)] }),
    cello: mx.channel({ vol: 0.34, pan: -0.25, rev: 0.5 }),
    glass: mx.channel({ vol: 0.4, pan: 0.3, rev: 0.7, dly: 0.35 }),
  };
  const o = I.outputs(ctx, MIX, { piano: ch.piano, strings: ch.strings, cello: ch.cello, glass: ch.glass });
  const vib = I.lfo(ctx, 5.2, 7, t0);
  mx.own(vib.src);
  const table = {
    piano: (t, e, s) => I.piano(ctx, o.piano, t, e.n, e.d * s, e.v, { r: 0.5 }),
    strings: (t, e, s) => I.pad(ctx, o.strings, t, e.n, e.d * s, e.v, { det: 8, cutoff: 1900, a: 0.7, r: 1.1, sweep: 0.3, vib: vib.out }),
    cello: (t, e, s) => I.pad(ctx, o.cello, t, e.n, e.d * s, e.v, { det: 4, cutoff: 1100, q: 1.2, a: 0.22, r: 0.4, sweep: 0.4, vib: vib.out }),
    glass: (t, e) => I.glass(ctx, o.glass, t, e.n, 0, e.v, { decay: 3 }),
  };
  return { play(ev, t, s) { const f = table[ev.i]; if (f) f(t, ev, s); }, dispose: (t) => mx.dispose(t), mixer: mx };
}

const station = {
  id: 'stillwater', name: 'Becalmed 90.2', genre: 'Piano & Strings', bpm: 66, beats: 4, seed: 0xca1a, level: 1.444, drive: 1,
  form, compose, build, targets: TARGETS, mix: MIX, title: (c) => TITLES[c.track % TITLES.length],
};
export default station;
