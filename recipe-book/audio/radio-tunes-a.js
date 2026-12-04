// Passed Down — kitchen radio: tunes, part A (highlife, ethio, island, ranchera, bossa, americana,
// trattoria, musette). RB-MUSIC. Each is an original tune: an affectionate impression built from a
// scale, a rhythm and a timbre — none of them quotes an existing melody.

import {
  section, chords, tones, voicing, mkScale, strum, lead, ornament, noodle, harmBar, transpose,
  chordAt, chance, above, bassNote, SCALES,
} from './radio-score.js';

const { MAJ, PENT, HMIN } = SCALES;
const VIB = { rate: 5.4, depth: 10, delay: 0.22, fade: 0.3 };

function* run(S, fn) {
  for (let i = 0; i < S.n; i++) {
    const ev = [];
    fn(ev, i, S.mel[i], S.ch[i], S);
    yield { beats: S.beats, events: ev, tag: S.name, ch: S.ch[i] };
  }
}
const prevChord = (S, i) => (i ? S.ch[i - 1][0].c : null);

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// HIGHLIFE — "Veranda Guitars": two palm-wine guitars in G, a thumb-piano bass, a shaker and a soft
// wooden timeline. The picking guitar rolls a cycle while the other sings in thirds.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* highlife(rng) {
  const sc = mkScale(7, MAJ);
  const A = section(4,
    `b4:1.5 d5 b4:1.5 | e5:1.5 d5 c5:1.5 | b4 a4:.5 g4 b4:.5 d5 | c5:1.5 a4:1.5 -:1 |
     b4:1.5 d5 g5:1.5 | e5:1.5 g5 e5:1.5 | d5 b4:.5 g4 b4:.5 d5 | f#5 e5:.5 d5 c5:.5 a4 |
     g4:1.5 b4 d5:1.5 | e5:1.5 c5 e5:1.5 | d5:1.5 b4 g4:1.5 | a4 c5:.5 a4 f#4:.5 a4 |
     g4:1.5 b4 d5:1.5 | e5 g5:.5 e5 c5:.5 e5 | d5 b4:.5 d5 b4:.5 g4 | a4:1.5 f#4 a4:1.5`,
    `G | C | G | D7 | G | C | G | D7 | G | C | G | D7 | G | C | G | D7`, 'highlife A');
  const B = section(4,
    `e5:2.5 g5:1.5 | d5:2.5 b4:1.5 | c5:1.5 a4 c5:1.5 | b4:3 -:1 |
     e5:2.5 g5:1.5 | d5:1.5 b4 g4:1.5 | c#5:1.5 e5:.5 d5 c5 | b4:3 -:1 |
     g5:1.5 e5 c5:1.5 | d5:1.5 b4 d5:1.5 | f#5 e5:.5 d5 c5:.5 a4 | g4 b4:.5 d5:2.5 |
     e5:2.5 g5:1.5 | d5:1.5 b4 g4:1.5 | e5:1.5 c#5:.5 d5 f#4 | g4:3 -:1`,
    `C | G | D7 | G | C | G | A7:2,D7:2 | G | C | G | D7 | G | C | G | A7:2,D7:2 | G`, 'highlife B');
  const VAMP = chords(`G | C | G | D7`, 4);
  const st = { nd: { n: 74 } };

  function band(ev, bar, i, o) {
    const c = bar[0].c, c2 = chordAt(bar, 2);
    const v = voicing(c, 55, 66, 3), w = c2 !== c ? voicing(c2, 55, 66, 3) : v;
    // picking guitar: thumb on 1 and 3, two fingers rolling between
    ev.push({ b: 0, d: 1.4, v: 'nylon', n: bassNote(c, 43), vel: 0.26 * o.dyn });
    ev.push({ b: 2, d: 1.4, v: 'nylon', n: above(c2.fifth, 43), vel: 0.22 * o.dyn });
    const roll = [[0.5, v[1]], [1, v[2]], [1.5, v[0]], [2.5, w[2]], [3, w[1]], [3.5, w[2]]];
    roll.forEach(([b, n], k) => { if (!(o.thin && k % 3 === 2)) ev.push({ b, d: 0.9, v: 'nylon', n, vel: (k === 1 || k === 3 ? 0.23 : 0.17) * o.dyn, ringK: 0.5 }); });
    // thumb-piano bass: 1, the "and" of 2, 4
    ev.push({ b: 0, d: 1.2, v: 'rumba', n: bassNote(c, 43), vel: 0.52 * o.dyn });
    ev.push({ b: 1.5, d: 0.5, v: 'rumba', n: above(c.fifth, 43), vel: 0.36 * o.dyn });
    ev.push({ b: 3, d: 0.9, v: 'rumba', n: bassNote(c2, 43), vel: 0.42 * o.dyn });
    // shaker and the wooden timeline
    if (o.perc) {
      for (let k = 0; k < 8; k++) ev.push({ b: k / 2, p: k % 4 === 2 ? 'shL' : 'sh', vel: (k % 2 ? 0.2 : k % 4 === 2 ? 0.42 : 0.3) * o.dyn });
      [0, 0.75, 1.5, 2.5, 3].forEach((b, k) => ev.push({ b, p: 'wood', vel: (k === 0 ? 0.42 : 0.3) * o.dyn }));
      if (o.conga) { ev.push({ b: 1.5, p: 'conga', vel: 0.34 * o.dyn }); ev.push({ b: 3.5, p: 'conga', vel: 0.26 * o.dyn }); }
    }
  }
  function* play(S, o) {
    o = { dyn: 1, perc: true, ...o };
    yield* run(S, (ev, i, m, bar) => {
      if (o.orn) m = ornament(m, sc, rng, o.orn);
      lead(ev, m, o.leadV || 'nylon', { vel: 0.7 * o.dyn, ms: 6 });
      if (o.harm) lead(ev, harmBar(m, bar, sc, o.harm), 'nylon', { vel: 0.44 * o.dyn, ms: 12 });
      if (o.echo && m.len === 4 && m.length && m[m.length - 1].b + m[m.length - 1].d <= 3.01) {
        const ct = tones(bar[0].c, 74, 86);                    // a thumb-piano answer in the gap
        if (ct.length > 1) { const k = Math.floor(rng() * (ct.length - 1)); ev.push({ b: 3, d: 0.5, v: 'kalimba', n: ct[k + 1], vel: 0.36 }); ev.push({ b: 3.5, d: 0.5, v: 'kalimba', n: ct[k], vel: 0.3 }); }
      }
      band(ev, bar, i, o);
    });
  }
  function* vamp(bars, o) {
    for (let i = 0; i < bars; i++) {
      const ev = [], bar = VAMP[i % 4];
      if (o.solo) lead(ev, noodle(rng, mkScale(7, PENT), bar[0].c, st.nd, [[1.5, 1, 1.5], [1, 0.5, 1, 0.5, 1], [-1, 1.5, 1.5], [1.5, 2.5], [-0.5, 1, 0.5, 2]], 67, 84), 'kalimba', { vel: 0.5 });
      band(ev, bar, i, { dyn: o.dyn || 0.9, perc: o.perc !== false, thin: !o.solo && i < 2, conga: o.solo });
      yield { beats: 4, events: ev, tag: 'highlife vamp' };
    }
  }
  let cycle = 0;
  while (true) {
    yield* vamp(4, { perc: cycle > 0, dyn: 0.85 });
    yield* play(A, { dyn: 0.95 });
    yield* play(B, { harm: 'third', echo: true, conga: true });
    yield* play(A, { harm: 'third', orn: 0.5, conga: cycle % 2 === 1 });
    yield* vamp(8, { solo: true });
    yield* play(B, { harm: 'sixth', echo: true, conga: true, dyn: 1.02 });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// ETHIO — "Tizita for the Stove": a slow 6/8 in the tizita major pentatonic (C D E G A). A lyre-like
// pluck keeps the cycle, a warm vibraphone sings the long ornamented line, a soft drum underneath.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* ethio(rng) {
  const sc = mkScale(0, PENT);
  const A = section(6,
    `g5:3 a5 g5:2 | e5:3 d5 e5:2 | c5:3 d5 e5:2 | a4:4 -:2 |
     c5:2 d5 e5:2 g5 | a5:3 g5 e5:2 | d5:3 e5 d5:2 | c5:4 -:2`,
    `C | C | Am | Am | C | C | G5 | C`, 'ethio A');
  const B = section(6,
    `a5:3 c6 a5:2 | g5:3 e5:3 | g5:2 a5 g5:2 e5 | d5:3 c5:3 |
     e5:3 g5 e5:2 | d5:3 a4:3 | c5:2 d5 e5:2 d5 | c5:4 -:2`,
    `Am | Am | C | C | Am | G5 | C | C`, 'ethio B');
  const VAMP = chords(`C | Am | C | G5`, 6);
  const st = { nd: { n: 72 } };
  const lyre = (c) => {
    const r = bassNote(c, 43);
    return [r, above(c.fifth, r), r + 12, above(c.third, r + 12)];
  };
  function band(ev, bar, i, o) {
    const c = bar[0].c, k = lyre(c);
    const pat = i % 2 ? [[0, 0], [1, 1], [3, 2], [4, 3], [5, 1]] : [[0, 0], [2, 1], [3, 2], [5, 3]];
    pat.forEach(([b, x], j) => ev.push({ b, d: 2, v: 'krar', n: k[x], vel: (j === 0 ? 0.34 : 0.24) * o.dyn }));
    ev.push({ b: 0, d: 2.6, v: 'bass', n: bassNote(c, 40), vel: 0.46 * o.dyn });
    if (chance(rng, 0.6)) ev.push({ b: 3, d: 2, v: 'bass', n: above(c.fifth, 40), vel: 0.34 * o.dyn });
    if (o.drum) {
      ev.push({ b: 0, p: 'dum', vel: 0.42 * o.dyn }); ev.push({ b: 2, p: 'ka', vel: 0.3 * o.dyn });
      ev.push({ b: 3, p: 'tek', vel: 0.36 * o.dyn }); ev.push({ b: 5, p: 'ka', vel: 0.26 * o.dyn });
      if (chance(rng, 0.3)) ev.push({ b: 4, p: 'ka', vel: 0.2 * o.dyn });
    }
    if (o.pad) [above(c.root, 55), above(c.fifth, 57)].forEach((n) => ev.push({ b: 0, d: 6.05, v: 'pad', n, vel: 0.5 }));
  }
  // tizita ornaments: a quick turn from the note above before the long tones
  const turn = (ev, m, v, vel) => {
    for (const e of m) if (e.d >= 3 && chance(rng, 0.55)) {
      ev.push({ b: e.b, ms: -150, d: 0.3, v, n: e.n, vel: vel * 0.5, ringK: 0.2 });
      ev.push({ b: e.b, ms: -75, d: 0.3, v, n: sc.step(e.n, 1), vel: vel * 0.45, ringK: 0.2 });
    }
  };
  function* play(S, o) {
    o = { dyn: 1, drum: true, ...o };
    yield* run(S, (ev, i, m, bar) => {
      const v = o.leadV || 'vibes';
      const mm = o.low ? transpose(m, -12) : m;
      lead(ev, mm, v, { vel: (v === 'krar' ? 0.7 : 0.62) * o.dyn, ms: 10 });
      if (o.orn) turn(ev, mm, v, 0.7 * o.dyn);
      if (o.hum) lead(ev, transpose(m, -12), 'hum', { vel: 0.5, legato: 1, vib: { rate: 5.2, depth: 14, delay: 0.3, fade: 0.5 }, vibLong: 2 });
      band(ev, bar, i, o);
    });
  }
  function* vamp(bars, o) {
    for (let i = 0; i < bars; i++) {
      const ev = [], bar = VAMP[i % 4];
      if (o.solo) lead(ev, noodle(rng, sc, bar[0].c, st.nd, [[2, 1, 2, 1], [3, 3], [1, 1, 1, 3], [2, 1, 3], [3, 2, 1], [-1, 2, 3]], 64, 84), 'krar', { vel: 0.56 });
      band(ev, bar, i, { dyn: 0.9, drum: o.drum, pad: o.solo });
      yield { beats: 6, events: ev, tag: 'ethio vamp' };
    }
  }
  let cycle = 0;
  while (true) {
    yield* vamp(cycle ? 2 : 4, { drum: cycle > 0 });
    yield* play(A, { dyn: 0.95, drum: cycle > 0 });
    yield* play(A, { orn: true });
    yield* play(B, { orn: true, pad: true });
    yield* play(A, { orn: true, hum: true, pad: true });
    yield* vamp(4, { solo: true, drum: true });
    yield* play(B, { leadV: 'krar', low: true, pad: true, dyn: 0.95 });
    yield* play(A, { leadV: 'krar', low: true, orn: true, hum: cycle % 2 === 0 });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// ISLAND — "Guava Jelly Morning": a soft mento lilt in F. Guitar boom-chick, banjo on the off-beats,
// a rumba-box bass in two, maracas, and a little bamboo-fife answer in the second part.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* island(rng) {
  const sc = mkScale(5, MAJ);
  const A = section(4,
    `a4 c5:.5 f5:1.5 c5 | d5 f5:.5 d5:1.5 bb4 | c5 e5:.5 g5:1.5 e5 | f5:1.5 c5:.5 a4:2 |
     a4 c5:.5 f5:1.5 a5 | g5 f5:.5 d5:1.5 bb4 | c5 e5:.5 bb4:1.5 g4 | a4:1.5 g4:.5 f4:2`,
    `F | Bb | C7 | F | F | Bb | C7 | F`, 'island A');
  const B = section(4,
    `f5:2 d5 f5 | c5:2 a4 c5 | bb4:1.5 a4:.5 g4 bb4 | a4:3 -:1 |
     f5:2 d5 f5 | a5:2 f5 c5 | b4:1.5 d5:.5 f5 d5 | e5:2 c5 -:1`,
    `Bb | F | C7 | F | Bb | F | G7 | C7`, 'island B');
  const VAMP = chords(`F | Bb | C7 | F`, 4);
  function band(ev, bar, i, o) {
    const c = bar[0].c, v = voicing(c, 55, 67, 3), hi = voicing(c, 62, 74, 3);
    // guitar: boom-chick
    ev.push({ b: 0, d: 0.9, v: 'nylon', n: bassNote(c, 41), vel: 0.24 * o.dyn });
    ev.push({ b: 2, d: 0.9, v: 'nylon', n: above(c.fifth, 41), vel: 0.2 * o.dyn });
    strum(ev, 1, v, 'nylon', 0.15 * o.dyn, 0.5, 9);
    strum(ev, 3, v, 'nylon', 0.13 * o.dyn, 0.5, 9);
    // banjo: light up-strokes on the off-beats
    if (o.banjo) [0.5, 1.5, 2.5, 3.5].forEach((b, k) => { if (k % 2 || chance(rng, 0.7)) strum(ev, b, hi.slice(1), 'banjo', (k % 2 ? 0.14 : 0.1) * o.dyn, 0.25, 7, true); });
    // rumba box in two, with a pickup
    ev.push({ b: 0, d: 1.6, v: 'rumba', n: bassNote(c, 36 + 5), vel: 0.55 * o.dyn });
    ev.push({ b: 2, d: 1.2, v: 'rumba', n: above(c.fifth, 41), vel: 0.42 * o.dyn });
    if (chance(rng, 0.5)) ev.push({ b: 3.5, d: 0.5, v: 'rumba', n: above(c.fifth, 41), vel: 0.3 * o.dyn });
    if (o.perc) {
      for (let k = 0; k < 8; k++) ev.push({ b: k / 2, p: 'sh', vel: (k % 2 ? 0.22 : 0.4) * o.dyn });
      if (o.hand) { ev.push({ b: 1.5, p: 'conga', vel: 0.3 * o.dyn }); ev.push({ b: 3, p: 'conga', vel: 0.36 * o.dyn }); ev.push({ b: 3.5, p: 'conga', vel: 0.24 * o.dyn }); }
    }
  }
  function* play(S, o) {
    o = { dyn: 1, perc: true, banjo: true, ...o };
    yield* run(S, (ev, i, m, bar) => {
      if (o.orn) m = ornament(m, sc, rng, o.orn);
      const v = o.leadV || 'nylon';
      lead(ev, m, v, { vel: (v === 'banjo' ? 0.74 : 0.7) * o.dyn, ms: 6 });
      if (o.harm) lead(ev, harmBar(m, bar, sc, 'third'), v, { vel: 0.42 * o.dyn, ms: 12 });
      if (o.fife) lead(ev, m, 'flute', { vel: 0.42, legato: 0.9, vib: { rate: 5.6, depth: 8, delay: 0.25, fade: 0.3 }, vibLong: 1.5 });
      band(ev, bar, i, o);
    });
  }
  function* vamp(bars, o) {
    for (let i = 0; i < bars; i++) { const ev = []; band(ev, VAMP[i % 4], i, { dyn: 0.88, perc: o.perc, banjo: i >= 2 }); yield { beats: 4, events: ev, tag: 'island vamp' }; }
  }
  let cycle = 0;
  while (true) {
    yield* vamp(4, { perc: cycle > 0 });
    yield* play(A, { dyn: 0.95, banjo: cycle > 0 });
    yield* play(A, { harm: true, orn: 0.4 });
    yield* play(B, { fife: true, hand: true });
    yield* play(A, { leadV: 'banjo', harm: true, hand: true, banjo: false });
    yield* play(B, { fife: true, harm: true, hand: true });
    yield* play(A, { harm: true, orn: 0.6, hand: cycle % 2 === 1 });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// RANCHERA — "Vals de la Cocina": a tender waltz in G. A round bass on one, guitar strums on two and
// three, the tune sung by a guitar and then by two in thirds; a soft accordion in the second part.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* ranchera(rng) {
  const sc = mkScale(7, MAJ);
  const INTRO = section(3, `d5:2 b4 | a4:2 c5 | f#5 e5 c5 | b4:2 d5`, `G | D7 | D7 | G`, 'ranchera intro');
  const A = section(3,
    `b4:2 d5 | g5:3~ | f#5:2 e5 | c5:3~ | a4:2 c5 | f#5:3~ | e5 d5 b4 | d5:3~ |
     b4:2 d5 | g5:2 f5 | e5:3~ | e5 d5 c5 | f#5:2 e5 | d5 c5 a4 | b4:2 a4 | g4:2 d5`,
    `G | G | D7 | D7 | D7 | D7 | G | G | G | G7 | C | C | D7 | D7 | G | G`, 'ranchera A');
  const B = section(3,
    `g5:2 e5 | c5:2 e5 | d5:2 b4 | g4:2 b4 | a4 c5 e5 | d5:2 c5 | b4:3~ | d5 f5 d5 |
     e5:2 g5 | g5:2 e5 | d5:2 g5 | g#5:2 e5 | a5:2~ e5 | f#5:2 c5 | b4:2 a4 | g4:2 d5`,
    `C | C | G | G | D7 | D7 | G | G7 | C | C | G | E7 | Am | D7 | G | G`, 'ranchera B');
  const END = section(3, `f#5:2 e5 | d5 c5 a4 | b4:2 a4 | g4:3~`, `D7 | D7 | G | G`, 'ranchera end');
  function band(ev, S, bar, i, o) {
    const c = bar[0].c, same = prevChord(S, i) && prevChord(S, i).name === c.name;
    const next = S.ch[i + 1] ? S.ch[i + 1][0].c : c;
    const root = bassNote(c, 40), b1 = same && i % 2 ? above(c.fifth, 40) : root;
    ev.push({ b: 0, d: 2, v: 'bass', n: b1, vel: 0.5 * o.dyn });
    ev.push({ b: 0, d: 1.2, v: 'nylon', n: b1 + 12, vel: 0.2 * o.dyn });
    const v = voicing(c, 55, 66, 3), full = v[0] + 12 <= 69 ? [...v, v[0] + 12] : v;
    if (next !== c && i % 4 === 3 && chance(rng, 0.7)) {
      // a little bass walk into the next chord
      const to = bassNote(next, 40), dir = to > b1 ? 1 : -1;
      ev.push({ b: 1, d: 0.9, v: 'bass', n: sc.step(to, -2 * dir), vel: 0.4 * o.dyn });
      ev.push({ b: 2, d: 0.9, v: 'bass', n: sc.step(to, -dir), vel: 0.42 * o.dyn });
      strum(ev, 1, v, 'nylon', 0.15 * o.dyn, 0.5, 9);
    } else {
      strum(ev, 1, full, 'nylon', 0.17 * o.dyn, 0.6, 9);
      strum(ev, 2, full, 'nylon', 0.14 * o.dyn, 0.6, 8);
      if (chance(rng, 0.22)) strum(ev, 2.5, full.slice(-2), 'nylon', 0.08 * o.dyn, 0.3, 6, true);
    }
    if (o.acc) voicing(c, 60, 71, 3).forEach((n) => ev.push({ b: 0, d: 2.9, v: 'reed', n, vel: 0.34 * o.dyn }));
  }
  function* play(S, o) {
    o = { dyn: 1, ...o };
    yield* run(S, (ev, i, m, bar) => {
      if (o.orn) m = ornament(m, sc, rng, o.orn);
      if (o.leadV === 'reed') lead(ev, m, 'reed', { vel: 0.8 * o.dyn, legato: 0.98 });
      else lead(ev, m, 'nylon', { vel: 0.74 * o.dyn, ms: 6, vib: VIB });
      if (o.harm) lead(ev, harmBar(m, bar, sc, o.harm), o.leadV === 'reed' ? 'reed' : 'nylon', { vel: (o.leadV === 'reed' ? 0.5 : 0.46) * o.dyn, ms: 12, vib: VIB });
      band(ev, S, bar, i, o);
    });
  }
  let cycle = 0;
  while (true) {
    yield* play(INTRO, { dyn: 0.9 });
    yield* play(A, { dyn: 0.95 });
    yield* play(A, { harm: 'third' });
    yield* play(B, { harm: 'third', acc: true });
    if (cycle % 2) yield* play(A, { leadV: 'reed', harm: 'third', dyn: 0.95 });
    else yield* play(A, { harm: 'sixth', orn: 0.5, acc: true });
    yield* play(END, { harm: 'third', dyn: 0.85 });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// BOSSA — "Janela Aberta": quiet bossa nova comping in D. Thumb and fingers on a nylon guitar, a
// soft bass, a whisper of shaker, and a lazy, syncopated tune.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* bossa(rng) {
  const A = section(4,
    `-:.5 f#4 e4:.5 f#4:2 | a4:1.5 f#4 e4:1.5 | -:.5 g4 f#4:.5 g4:2 | b4:1.5 g4 f#4:1.5 |
     -:1 a4:.5 b4 c#5:1.5 | d5:1.5 c#5 b4:1.5 | -:.5 b4 a4:.5 g4:2 | -:.5 e4 g4:.5 f#4 e4 |
     -:1 a4:.5 c#5 e5:1.5 | d#5:1.5 c#5 b4:1.5 | -:1 g4:.5 b4 d5:1.5 | d5:1.5 bb4 g4:1.5 |
     -:.5 a4 f#4:.5 e4:2 | -:.5 a4 f#4:.5 d#4:2 | e4:1.5 g4 f#4 e4:.5 | d4:3 -:1`,
    `Dmaj7 | Dmaj7 | Em7 | A7 | Dmaj7 | Bm7 | Em7 | A7 | F#m7 | B7 | Em7 | Gm6 | F#m7 | B7 | Em7:2,A7:2 | D6`, 'bossa A');
  const B = section(4,
    `-:.5 b4 a4:.5 b4:2 | d5:1.5 b4 f#4:1.5 | -:.5 a4 g#4:.5 a4:2 | c#5:1.5 a4 f#4:1.5 |
     -:.5 g4 f#4:.5 g4:2 | b4:1.5 g4 e4:1.5 | -:.5 g4 f#4:.5 e4:2 | c#4:1.5 e4 g4:1.5 |
     -:.5 b4 a4:.5 b4:2 | d5:1.5 bb4 g4:1.5 | -:1 a4:.5 c#5 e5:1.5 | d5:1.5 b4 a4:1.5 |
     -:.5 g#4 b4:.5 d5:2 | e5:1.5 d5 b4:1.5 | -:.5 d5 b4:.5 g4:2 | -:.5 e4 g4:.5 f#4 e4`,
    `Gmaj7 | Gmaj7 | F#m7 | B7 | Em7 | Em7 | A7 | A7 | Gmaj7 | Gm6 | F#m7 | Bm7 | E7 | E7 | Em7 | A7`, 'bossa B');
  const VAMP = chords(`Dmaj7 | Em7:2,A7:2 | Dmaj7 | Em7:2,A7:2`, 4);
  function band(ev, bar, i, o) {
    const c = bar[0].c, c2 = chordAt(bar, 2);
    const v = voicing(c, 54, 66, 3), w = c2 !== c ? voicing(c2, 54, 66, 3) : v;
    // guitar: thumb on 1 and 3, fingers on the bossa pattern (x..x..x. | ..x..x..)
    ev.push({ b: 0, d: 1.5, v: 'nylon', n: bassNote(c, 40), vel: 0.18 * o.dyn });
    ev.push({ b: 2, d: 1.5, v: 'nylon', n: c2 !== c ? bassNote(c2, 40) : above(c.fifth, 40), vel: 0.15 * o.dyn });
    const hits = i % 2 ? [1, 2.5] : [0, 1.5, 3];
    hits.forEach((b, k) => strum(ev, b, b >= 2 ? w : v, 'nylon', (k === 0 ? 0.19 : 0.16) * o.dyn, 0.7, 5));
    if (chance(rng, 0.2)) strum(ev, 3.5, w.slice(1), 'nylon', 0.1 * o.dyn, 0.4, 5);
    // bass
    ev.push({ b: 0, d: 1.4, v: 'bass', n: bassNote(c, 40), vel: 0.33 * o.dyn });
    ev.push({ b: 1.5, d: 0.5, v: 'bass', n: above(c.fifth, 40), vel: 0.2 * o.dyn });
    ev.push({ b: 2, d: 1.4, v: 'bass', n: c2 !== c ? bassNote(c2, 40) : above(c.fifth, 40), vel: 0.3 * o.dyn });
    if (o.perc) {
      for (let k = 0; k < 8; k++) ev.push({ b: k / 2, p: 'sh', vel: (k % 4 === 2 ? 0.4 : k % 2 ? 0.2 : 0.28) * o.dyn });
      if (o.rim) (i % 2 ? [1, 2.5] : [0, 1.5, 3]).forEach((b) => ev.push({ b, p: 'rim', vel: 0.3 * o.dyn }));
    }
  }
  function* play(S, o) {
    o = { dyn: 1, perc: true, leadV: 'felt', ...o };
    yield* run(S, (ev, i, m, bar) => {
      if (o.leadV === 'vibes') lead(ev, m, 'vibes', { vel: 0.82 * o.dyn, ms: 14 });
      else lead(ev, m, 'felt', { vel: 0.68 * o.dyn, ms: 14 });
      if (o.hum) lead(ev, m, 'hum', { vel: 0.46, legato: 0.95, vib: { rate: 5, depth: 9, delay: 0.3, fade: 0.4 }, vibLong: 1.5 });
      band(ev, bar, i, o);
    });
  }
  function* vamp(bars, o) {
    for (let i = 0; i < bars; i++) { const ev = []; band(ev, VAMP[i % 4], i, { dyn: 0.9, perc: o.perc }); yield { beats: 4, events: ev, tag: 'bossa vamp' }; }
  }
  let cycle = 0;
  while (true) {
    const v = cycle % 2 ? 'vibes' : 'felt';
    yield* vamp(4, { perc: cycle > 0 });
    yield* play(A, { leadV: v, dyn: 0.95 });
    yield* play(B, { leadV: v, rim: true });
    yield* play(A, { leadV: v === 'felt' ? 'vibes' : 'felt', hum: true, rim: cycle % 2 === 1 });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// AMERICANA — "Porch Swing": fingerpicked steel-string in G. The thumb keeps an alternating bass,
// the fingers fill around a plain folk tune; a pump-organ hum joins in the second part.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* americana(rng) {
  const sc = mkScale(7, MAJ);
  const A = section(4,
    `b4:1.5 a4:.5 g4:2 | b4:1.5 d5:.5 d5:2 | e5:1.5 d5:.5 c5:2 | d5:1.5 b4:.5 g4:2 |
     b4:1.5 a4:.5 g4:2 | g4:1.5 a4:.5 b4:2 | a4:1.5 b4:.5 a4 f#4 | f#4:1.5 e4:.5 d4:2 |
     b4:1.5 a4:.5 g4:2 | b4:1.5 d5:.5 d5:2 | e5:1.5 d5:.5 c5:2 | d5:1.5 b4:.5 g4:2 |
     c5:1.5 b4:.5 a4 g4 | b4:2 a4:2 | g4:4 | -:4`,
    `G | G | C | G | G | Em | D7 | D7 | G | G | C | G | C | G:2,D7:2 | G | G`, 'americana A');
  const B = section(4,
    `e5:2 c5 e5 | e5:1.5 d5:.5 c5:2 | d5:2 b4 d5 | d5:1.5 b4:.5 g4:2 |
     a4:2 f#4 a4 | c5:1.5 b4:.5 a4:2 | b4:4 | b4 d5 f5:2 |
     e5:2 c5 e5 | e5:1.5 d5:.5 c5:2 | d5:2 b4 g4 | e4:1.5 g4:.5 b4:2 |
     c#5:2 a4 c#5 | c5:1.5 b4:.5 a4 f#4 | g4:4 | -:4`,
    `C | C | G | G | D7 | D7 | G | G7 | C | C | G | Em | A7 | D7 | G | G`, 'americana B');
  const VAMP = chords(`G | C | G | D7`, 4);
  function pickBar(ev, bar, m, o) {
    const used = new Set(m.map((e) => Math.round(e.b * 2)));
    for (let s = 0; s < 8; s++) {
      const b = s / 2, c = chordAt(bar, b);
      const root = bassNote(c, 40), alt = above(c.fifth, 43), mids = tones(c, 50, 57), mid = mids[mids.length - 1] || root + 12;
      const v = voicing(c, 55, 64, 3);
      if (s % 2 === 0) {
        const n = s === 0 ? root : s === 4 ? alt : mid;
        ev.push({ b, d: 1.1, v: 'steel', n, vel: (s === 0 ? 0.32 : s === 4 ? 0.27 : 0.2) * o.dyn });
      } else if (!used.has(s) && !(o.thin && chance(rng, 0.4)) && chance(rng, 0.85)) {
        ev.push({ b, d: 1, v: 'steel', n: s % 4 === 1 ? v[1] : v[2], vel: 0.17 * o.dyn });
      }
    }
    const c = bar[0].c, c2 = chordAt(bar, 2);
    ev.push({ b: 0, d: 1.7, v: 'bass', n: bassNote(c, 38), vel: 0.4 * o.dyn });
    ev.push({ b: 2, d: 1.5, v: 'bass', n: c2 !== c ? bassNote(c2, 38) : above(c.fifth, 38), vel: 0.32 * o.dyn });
    if (o.tap) { ev.push({ b: 1, p: 'tap', vel: 0.34 }); ev.push({ b: 3, p: 'tap', vel: 0.28 }); }
    if (o.organ) { const h = voicing(c, 57, 67, 2); h.forEach((n) => ev.push({ b: 0, d: 3.9, v: 'reedLow', n, vel: 0.5 * o.dyn })); }
  }
  function* play(S, o) {
    o = { dyn: 1, ...o };
    yield* run(S, (ev, i, m, bar) => {
      lead(ev, m, 'steel', { vel: 0.74 * o.dyn, ms: 4 });
      // hammer-ons into some of the long notes
      for (const e of m) if (e.d >= 2 && chance(rng, o.orn || 0.2)) ev.push({ b: e.b, ms: -58, d: 0.12, v: 'steel', n: sc.step(e.n, -1), vel: 0.34 * o.dyn, ringK: 0.1 });
      if (o.harm) lead(ev, harmBar(m, bar, sc, 'third'), 'steel', { vel: 0.4 * o.dyn, ms: 10 });
      if (o.mando) for (const e of m) if (e.d >= 2) ev.push({ b: e.b, d: e.d * 0.9, v: 'mandoT', n: e.n + 12, vel: 0.3 });
      pickBar(ev, bar, m, o);
    });
  }
  function* vamp(bars, o) {
    for (let i = 0; i < bars; i++) { const ev = [], m = []; m.len = 4; pickBar(ev, VAMP[i % 4], m, { dyn: 0.9, thin: i < 2 && o.thin, tap: o.tap }); yield { beats: 4, events: ev, tag: 'americana vamp' }; }
  }
  let cycle = 0;
  while (true) {
    yield* vamp(4, { thin: true, tap: cycle > 0 });
    yield* play(A, { dyn: 0.95, tap: cycle > 0 });
    yield* play(B, { organ: true, tap: true, harm: cycle % 2 === 1 });
    yield* play(A, { orn: 0.5, tap: true, harm: true, mando: cycle % 2 === 1 });
    yield* vamp(4, { tap: true });
    yield* play(B, { organ: true, tap: true, harm: true, mando: true });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// TRATTORIA — "Valzer del Sugo": a mandolin waltz, C major with an A-minor middle. Long notes
// shimmer in tremolo, the guitar goes oom-pah-pah, a second mandolin joins a third below.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* trattoria(rng) {
  const sc = mkScale(0, MAJ), scm = mkScale(9, HMIN);
  const INTRO = section(3, `-:3 | -:3 | -:3 | g5 f5 d5`, `C | G7 | C | G7`, 'trattoria intro');
  const A = section(3,
    `e5:2~ g5 | a5:2~ g5:.5 e5:.5 | f5:2~ a5 | g5:1.5 f5:.5 d5 | e5:2~ g5 | e5 a5 g5 | f5 d5 b4 | c5:3~ |
     g5:2~ e5 | c#5 e5 g5 | f5:2~ e5:.5 d5:.5 | b4 d5 f5 | e5:2~ c5 | a4 c5 f5 | e5:2~ d5 | c5:3~`,
    `C | Am | Dm | G7 | C | Am | Dm:2,G7:1 | C | Em | A7 | Dm | G7 | C | F | C/G:2,G7:1 | C`, 'trattoria A');
  const B = section(3,
    `a4:1.5 b4:.5 c5 | e5:2~ c5 | d5:1.5 c5:.5 b4 | g#4:2~ b4 | a4:1.5 b4:.5 c5 | e5:2~ a5 | g#5:1.5 f5:.5 e5 | d5:2~ b4 |
     c5:2~ f5 | a5:2~ f5 | g5:2~ e5 | c5:2 e5 | f5:1.5 e5:.5 d5 | e5:2 g#4 | a4:3~ | g4 b4 d5`,
    `Am | Am | E7 | E7 | Am | Am | E7 | E7 | F | F | C | C | Dm | E7 | Am | G7`, 'trattoria B');
  function band(ev, S, bar, i, o) {
    const c = bar[0].c, c2 = chordAt(bar, 2), same = prevChord(S, i) && prevChord(S, i).name === c.name;
    const b1 = same ? above(c.fifth, 40) : bassNote(c, 40);
    ev.push({ b: 0, d: 1.6, v: 'bass', n: b1, vel: 0.36 * o.dyn });
    ev.push({ b: 0, d: 1, v: 'nylon', n: b1 + 12, vel: 0.2 * o.dyn });
    const v = voicing(c, 55, 67, 3), w = c2 !== c ? voicing(c2, 55, 67, 3) : v;
    if (!o.quiet) {
      strum(ev, 1, v, 'nylon', 0.13 * o.dyn, 0.4, 7);
      strum(ev, 2, w, 'nylon', 0.105 * o.dyn, 0.4, 7);
    } else strum(ev, 1, v, 'nylon', 0.15 * o.dyn, 1.6, 22);
    if (o.acc) voicing(c, 57, 69, 3).forEach((n) => ev.push({ b: 0, d: 2.9, v: 'reed', n, vel: 0.32 * o.dyn }));
  }
  function* play(S, o) {
    o = { dyn: 1, ...o };
    yield* run(S, (ev, i, m, bar) => {
      lead(ev, m, 'mando', { vel: 0.76 * o.dyn, trem: 'mandoT', tremMin: 1.5, ms: 5 });
      if (o.harm) lead(ev, harmBar(m, bar, S === B ? scm : sc, 'third'), 'mando', { vel: 0.46 * o.dyn, trem: 'mandoT', tremMin: 1.5, ms: 11 });
      band(ev, S, bar, i, o);
    });
  }
  let cycle = 0;
  while (true) {
    yield* play(INTRO, { dyn: 0.9, quiet: cycle === 0 });
    yield* play(A, { dyn: 0.95 });
    yield* play(A, { harm: true });
    yield* play(B, { harm: cycle % 2 === 1, acc: true, dyn: 0.95 });
    yield* play(A, { harm: true, acc: true, dyn: 1.02 });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// MUSETTE — "Valse du Comptoir": a café waltz, D minor with an F-major trio. An accordion turns
// little arpeggios with a chromatic neighbour, the guitar keeps la pompe, the bass sits on one.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* musette(rng) {
  const scF = mkScale(5, MAJ), scD = mkScale(2, HMIN);
  const A = section(3,
    `a5 g#5:.5 a5:.5 f5:.5 d5:.5 | a4:2 d5 | g5 f#5:.5 g5:.5 e5:.5 c#5:.5 | a4:2 c#5 |
     e5:.5 g5:.5 bb5 a5:.5 g5:.5 | e5 c#5 a4 | d5:.5 e5:.5 f5:.5 e5:.5 d5:.5 a4:.5 | d5:3 |
     bb5 a5:.5 bb5:.5 g5:.5 d5:.5 | bb4:2 d5 | a5 g#5:.5 a5:.5 f5:.5 d5:.5 | a4:2 d5 |
     b4:.5 d5:.5 e5 d5:.5 b4:.5 | c#5:.5 e5:.5 g5 f5:.5 e5:.5 | d5:3 | -:2 c5`,
    `Dm | Dm | A7 | A7 | A7 | A7 | Dm | Dm | Gm | Gm | Dm | Dm | E7 | A7 | Dm | Dm:2,C7:1`, 'musette A');
  const B = section(3,
    `c5 f5 a5 | a5:2 g5:.5 f5:.5 | e5 g5 bb5 | bb5:2 a5:.5 g5:.5 | bb5 a5 g5 | e5:2 g5 | f5:2 c5 | a4:2 c5 |
     c5 f5 a5 | a5:2 f#5 | g5 bb5 a5:.5 g5:.5 | d5:2 g5 | a5:2 f5 | g5:2 e5 | f5:3 | a4 c#5 e5`,
    `F | F | C7 | C7 | C7 | C7 | F | F | F | D7 | Gm | Gm | F/C | C7 | F | A7`, 'musette B');
  const INTRO = chords(`Dm | Dm | A7 | A7`, 3);
  function band(ev, S, bar, i, o) {
    const c = bar[0].c, c2 = chordAt(bar, 2), prev = S && prevChord(S, i), same = prev && prev.name === c.name;
    const b1 = same ? above(c.fifth, 38) : bassNote(c, 38);
    ev.push({ b: 0, d: 1.5, v: 'bass', n: b1, vel: 0.4 * o.dyn });
    const v = voicing(c, 55, 67, 3), w = c2 !== c ? voicing(c2, 55, 67, 3) : v;
    strum(ev, 1, v, 'nylon', 0.17 * o.dyn, 0.28, 6);
    strum(ev, 2, w, 'nylon', 0.14 * o.dyn, 0.28, 6);
    if (o.brush) { ev.push({ b: 1, p: 'br', vel: 0.36 }); ev.push({ b: 2, p: 'br', vel: 0.28 }); }
  }
  function* play(S, o) {
    o = { dyn: 1, ...o };
    yield* run(S, (ev, i, m, bar) => {
      const low = o.low && i < 8;
      lead(ev, low ? transpose(m, -12) : m, 'accordion', { vel: (low ? 0.86 : 0.8) * o.dyn, legato: 0.97 });
      if (o.harm) lead(ev, harmBar(m, bar, S === B ? scF : scD, 'third'), 'reed', { vel: 0.56 * o.dyn, legato: 0.97, ms: 6 });
      band(ev, S, bar, i, o);
    });
  }
  let cycle = 0;
  while (true) {
    for (let i = 0; i < 4; i++) { const ev = []; band(ev, null, INTRO[i], i, { dyn: 0.9 }); yield { beats: 3, events: ev, tag: 'musette intro' }; }
    yield* play(A, { dyn: 0.95 });
    yield* play(A, { low: true, brush: true });
    yield* play(B, { harm: true, brush: true });
    yield* play(A, { brush: cycle % 2 === 0, dyn: 1.02 });
    yield* play(B, { harm: cycle % 2 === 0, low: cycle % 2 === 1, brush: true });
    cycle++;
  }
}

export const TUNES_A = [
  { id: 'highlife', name: 'Highlife', bpm: 104, swing: 0.55, gain: 0.9, make: highlife },
  { id: 'ethio', name: 'Tizita', bpm: 138, swing: 0.5, gain: 0.88, make: ethio },
  { id: 'island', name: 'Island', bpm: 106, swing: 0.56, gain: 0.95, make: island },
  { id: 'ranchera', name: 'Ranchera', bpm: 100, swing: 0.5, gain: 0.92, make: ranchera },
  { id: 'bossa', name: 'Bossa', bpm: 116, swing: 0.5, gain: 0.82, make: bossa },
  { id: 'americana', name: 'Porch', bpm: 88, swing: 0.56, gain: 1.0, make: americana },
  { id: 'trattoria', name: 'Trattoria', bpm: 116, swing: 0.5, gain: 1.12, make: trattoria },
  { id: 'musette', name: 'Musette', bpm: 120, swing: 0.5, gain: 1.0, make: musette },
];
