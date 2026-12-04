// Passed Down — kitchen radio: tunes, part B (aegean, levant, raga, silk, hanok, koto, lotus,
// harana). RB-MUSIC. Each is an original tune: an affectionate impression built from a scale, a
// rhythm and a timbre — none of them quotes an existing melody.

import {
  section, chords, mel, voicing, mkScale, strum, lead, ornament, noodle, harmBar, transpose, gliss,
  chordAt, pick, chance, above, bassNote, SCALES,
} from './radio-score.js';

const { MAJ, MIN, HMIN, PENT } = SCALES;
const VIB = { rate: 5.4, depth: 10, delay: 0.22, fade: 0.3 };

function* run(S, fn) {
  for (let i = 0; i < S.n; i++) {
    const ev = [];
    fn(ev, i, S.mel[i], S.ch[i], S);
    yield { beats: S.beats, events: ev, tag: S.name, ch: S.ch[i] };
  }
}
const first = (m) => (m.length ? m[0] : null);

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// AEGEAN — "Seven Steps to the Harbour": a gentle 7/8 (3+2+2) in D. A bouzouki-like double-course
// pluck with tremolo on the long notes, guitar and a soft goblet drum marking the long-short-short.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* aegean(rng) {
  const sc = mkScale(2, MAJ);
  const A = section(7,
    `f#5:3 e5:2 d5:2 | f#5 g5 a5 f#5:2 d5:2 | e5:3 g5:2 e5:2 | f#5:3~ d5:2 -:2 |
     a5:3 g5:2 f#5:2 | g5 a5 b5 a5:2 g5:2 | e5 f#5 g5 f#5:2 e5:2 | d5:5~ -:2`,
    `D | D | A7 | D | D | G | A7 | D`, 'aegean A');
  const B = section(7,
    `b4:3 d5:2 f#5:2 | f#5 e5 d5 c#5:2 b4:2 | c#5:3 e5:2 c#5:2 | d5:3~ b4:2 -:2 |
     g5:3 f#5:2 e5:2 | f#5:3 a5:2 f#5:2 | e5 f#5 g5 f#5:2 e5:2 | d5:5~ -:2`,
    `Bm | Bm | F#m | Bm | G | D | A7 | D`, 'aegean B');
  const VAMP = chords(`D | G | A7 | D`, 7);
  const st = { nd: { n: 74 } };
  function band(ev, bar, i, o) {
    const c = bar[0].c, root = bassNote(c, 40), v = voicing(c, 55, 67, 3);
    ev.push({ b: 0, d: 2.6, v: 'bass', n: root, vel: 0.38 * o.dyn });
    ev.push({ b: 0, d: 2, v: 'nylon', n: root + 12, vel: 0.22 * o.dyn });
    strum(ev, 3, v, 'nylon', 0.16 * o.dyn, 0.9, 8);
    strum(ev, 5, v, 'nylon', 0.14 * o.dyn, 0.9, 8);
    if (chance(rng, 0.35)) ev.push({ b: 3, d: 1.5, v: 'bass', n: above(c.fifth, 40), vel: 0.3 * o.dyn });
    if (o.drum) {
      ev.push({ b: 0, p: 'dum', vel: 0.42 * o.dyn }); ev.push({ b: 3, p: 'tek', vel: 0.36 * o.dyn }); ev.push({ b: 5, p: 'tek', vel: 0.3 * o.dyn });
      if (chance(rng, 0.6)) ev.push({ b: 2, p: 'ka', vel: 0.22 * o.dyn });
      if (chance(rng, 0.4)) ev.push({ b: 6, p: 'ka', vel: 0.2 * o.dyn });
    }
  }
  function* play(S, o) {
    o = { dyn: 1, drum: true, ...o };
    yield* run(S, (ev, i, m, bar) => {
      if (o.orn) m = ornament(m, sc, rng, o.orn);
      lead(ev, m, 'bouzouki', { vel: 0.78 * o.dyn, trem: 'bouzoukiT', tremMin: 3, ms: 5 });
      if (o.harm) lead(ev, harmBar(m, bar, sc, 'third'), 'bouzouki', { vel: 0.46 * o.dyn, trem: 'bouzoukiT', tremMin: 3, ms: 11 });
      if (o.high) for (const e of m) if (e.d >= 2 && !e.grace) ev.push({ b: e.b, d: 0.8, v: 'mando', n: e.n + 12, vel: 0.26 });
      band(ev, bar, i, o);
    });
  }
  function* vamp(bars, o) {
    for (let i = 0; i < bars; i++) {
      const ev = [], bar = VAMP[i % 4];
      if (o.solo) lead(ev, noodle(rng, sc, bar[0].c, st.nd, [[3, 2, 2], [1, 1, 1, 2, 2], [3, 4], [2, 1, 2, 2], [3, 2, 1, 1], [-3, 2, 2]], 69, 86), 'bouzouki', { vel: 0.6, trem: null });
      band(ev, bar, i, { dyn: 0.9, drum: o.drum });
      yield { beats: 7, events: ev, tag: 'aegean vamp' };
    }
  }
  let cycle = 0;
  while (true) {
    yield* vamp(cycle ? 2 : 4, { drum: cycle > 0 });
    yield* play(A, { dyn: 0.95, drum: cycle > 0 });
    yield* play(A, { harm: true });
    yield* play(B, { harm: cycle % 2 === 1 });
    yield* play(A, { harm: true, orn: 0.4, high: true });
    yield* vamp(4, { solo: true, drum: true });
    yield* play(B, { harm: true, high: cycle % 2 === 0 });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// LEVANT — "Jasmine on the Balcony": an oud-like line in D nahawand over a soft frame-drum maqsum,
// with a breathy reed-flute answering in the second part.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* levant(rng) {
  const sc = mkScale(2, MIN);
  const A = section(4,
    `d4:1.5 e4:.5 f4 g4 | a4:2~ g4:.5 f4:.5 e4 | f4:1.5 g4:.5 a4 bb4 | a4:3~ -:1 |
     d5:1.5 c5:.5 bb4 a4 | g4:1.5 a4:.5 bb4 g4 | a4 g4:.5 f4:.5 e4 c#4 | d4:3~ -:1`,
    `D5 | D5 | D5 | D5 | D5 | G5 | A5 | D5`, 'levant A');
  const B = section(4,
    `f4 a4 c5:2~ | c5:1.5 bb4:.5 a4 g4 | a4:1.5 bb4:.5 c5 a4 | g4:3~ -:1 |
     g4 a4:.5 bb4:.5 a4 g4 | f4:1.5 e4:.5 f4 g4 | f4 e4:.5 d4:.5 c#4 e4 | d4:3~ -:1`,
    `F5 | F5 | F5 | G5 | G5 | D5 | A5 | D5`, 'levant B');
  const VAMP = chords(`D5 | D5 | G5 | D5`, 4);
  const st = { nd: { n: 65 } };
  function band(ev, bar, i, o) {
    const c = bar[0].c, root = bassNote(c, 38);
    ev.push({ b: 0, d: 2.4, v: 'oud', n: root, vel: 0.5 * o.dyn, ringK: 1.6 });
    if (chance(rng, 0.6)) ev.push({ b: 2, d: 1.5, v: 'oud', n: chance(rng, 0.5) ? root + 12 : above(c.fifth, 40), vel: 0.26 * o.dyn });
    if (o.drum) {                                  // maqsum: D T . T D . T .
      ev.push({ b: 0, p: 'dum', vel: 0.44 * o.dyn }); ev.push({ b: 0.5, p: 'tek', vel: 0.3 * o.dyn });
      ev.push({ b: 1.5, p: 'tek', vel: 0.32 * o.dyn }); ev.push({ b: 2, p: 'dum', vel: 0.38 * o.dyn }); ev.push({ b: 3, p: 'tek', vel: 0.32 * o.dyn });
      if (chance(rng, 0.5)) ev.push({ b: 3.5, p: 'ka', vel: 0.2 * o.dyn });
      if (chance(rng, 0.3)) ev.push({ b: 2.5, p: 'ka', vel: 0.18 * o.dyn });
    }
    if (o.nay) {
      const n = above(i % 2 ? c.fifth : c.root, 69);
      ev.push({ b: 0, d: 3.6, v: 'flute', n, vel: 0.5, bend: [[0, -45], [0.02, 0, 0.12]], vib: { rate: 4.6, depth: 11, delay: 0.5, fade: 0.6 } });
    }
  }
  function* play(S, o) {
    o = { dyn: 1, drum: true, ...o };
    yield* run(S, (ev, i, m, bar) => {
      if (o.orn) m = ornament(m, sc, rng, o.orn);
      if (o.nayLead) {
        lead(ev, transpose(m.filter((e) => !e.grace), 12), 'flute', { vel: 0.64, legato: 0.98, vib: { rate: 4.8, depth: 12, delay: 0.3, fade: 0.4 }, vibLong: 1.5 });
        const f = first(m); if (f && i % 2 === 0) ev.push({ b: 2.5, d: 1, v: 'oud', n: f.n, vel: 0.4 }, { b: 3, d: 1, v: 'oud', n: sc.step(f.n, 2), vel: 0.36 });
      } else {
        lead(ev, m, 'oud', { vel: 0.8 * o.dyn, trem: 'oudT', tremMin: 2, ms: 4 });
        const f = first(m); if (f && f.b === 0 && chance(rng, 0.4)) ev.push({ b: 0, d: 1.5, v: 'oud', n: f.n - 12, vel: 0.36 * o.dyn, ms: -14 });
      }
      band(ev, bar, i, o);
    });
  }
  function* taqsim(bars, o) {
    for (let i = 0; i < bars; i++) {
      const ev = [], bar = VAMP[i % 4];
      const m = noodle(rng, sc, bar[0].c, st.nd, [[1.5, 0.5, 2], [1, 1, 2], [3, 1], [-1, 1, 2], [0.5, 0.5, 1, 2], [2, 2]], 57, 74);
      m.forEach((e) => { if (e.d >= 2) e.f = '~'; });
      lead(ev, m, 'oud', { vel: 0.72, trem: 'oudT', tremMin: 2 });
      band(ev, bar, i, { dyn: 0.9, drum: o.drum });
      yield { beats: 4, events: ev, tag: 'levant taqsim' };
    }
  }
  let cycle = 0;
  while (true) {
    yield* taqsim(4, { drum: false });
    yield* play(A, { dyn: 0.95, drum: cycle > 0 });
    yield* play(A, { orn: 0.6 });
    yield* play(B, { nay: true });
    yield* play(A, { orn: 0.4, nay: cycle % 2 === 1 });
    yield* taqsim(4, { drum: true });
    yield* play(B, { nayLead: true });
    yield* play(A, { orn: 0.7 });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// RAGA — "Evening on the Ledge": a calm tanpura-like drone on D with a slow sitar-like line in the
// Kalyan/Yaman colour (raised fourth), first unmeasured and low, then a small gat over soft taps.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* raga(rng) {
  const sc = mkScale(2, [0, 2, 4, 6, 7, 9, 11]);
  const ALAP = [
    `c#4 e4 f#4:2 | e4 c#4 d4:2`, `f#4 g#4 a4:2 | g#4 f#4 e4:2`, `f#4 g#4 b4:2 | c#5 b4 a4:2`,
    `g#4 b4 c#5:2 | d5:4`, `d5 c#5 b4:2 | a4 g#4 f#4:2`, `a4 g#4 f#4 e4 | c#4 e4 d4:2`,
    `c#5 e5 d5:2 | c#5 b4 c#5 d5`, `f#4:2 e4 f#4 | g#4 f#4 e4 d4`,
  ].map((s) => mel(s));
  const GAT = mel(
    `c#4:.5 e4:.5 f#4 g#4:.5 f#4:.5 e4 | f#4:1.5 g#4:.5 a4:2 | g#4:.5 b4:.5 c#5 d5 c#5:.5 b4:.5 | a4:1.5 g#4:.5 f#4:2 |
     e5 d5:.5 c#5:.5 b4 a4 | g#4:.5 f#4:.5 e4 f#4:.5 g#4:.5 a4 | g#4:.5 f#4:.5 e4:.5 c#4:.5 e4 f#4 | e4:.5 c#4:.5 d4:3`);
  const st = { last: 62 };
  function drone(ev, dyn) {
    [[0, 57], [1, 62], [2, 62], [3, 50]].forEach(([b, n]) => ev.push({ b, d: 3, v: 'tanpura', n, vel: (n === 50 ? 0.62 : 0.5) * dyn }));
  }
  function taps(ev, dyn) {          // a keherwa-like cycle, barely touched
    const f = 587.33;
    const T = [[0, 'ge', 0.4], [0, 'na', 0.4], [0.5, 'ge', 0.22], [1, 'na', 0.34], [1.5, 'ke', 0.24], [2, 'na', 0.36], [2.5, 'ke', 0.22], [3, 'ge', 0.36], [3, 'tin', 0.36], [3.5, 'na', 0.3]];
    T.forEach(([b, p, v]) => { if (v > 0.25 || chance(rng, 0.8)) ev.push({ b, p, vel: v * dyn, f }); });
  }
  function sitar(ev, m, o) {
    for (const e of m) {
      const n = e.n + (o.tr || 0), gap = st.last - n;
      const x = { b: e.b, d: e.d, v: 'sitar', n, vel: (o.vel || 0.74) * (e.b === 0 ? 1.05 : 1), ringK: e.d >= 2 ? 1 : 0.5 };
      if (gap !== 0 && Math.abs(gap) <= 4 && chance(rng, o.meend == null ? 0.5 : o.meend)) x.bend = [[0, gap * 100], [0.03, 0, 0.075]];   // meend: slide in from the last note
      if (e.d >= 2) x.vib = { rate: 5, depth: 11, delay: 0.45, fade: 0.5 };
      ev.push(x); st.last = n;
      if (e.d >= 2 && o.chikari && e.b + 1.5 < 4) {               // the high drone strings, brushed
        ev.push({ b: e.b + 1, d: 0.4, v: 'sitar', n: 86, vel: 0.2, ringK: 0.25 });
        if (chance(rng, 0.6)) ev.push({ b: e.b + 1.5, d: 0.4, v: 'sitar', n: 86, vel: 0.16, ringK: 0.25 });
      }
    }
  }
  function* alap(phrases, o) {
    let last = -1;
    for (let k = 0; k < phrases; k++) {
      let idx = Math.floor(rng() * ALAP.length); if (idx === last) idx = (idx + 3) % ALAP.length; last = idx;
      if (k === phrases - 1) idx = chance(rng, 0.5) ? 0 : 5;        // come home to Sa
      for (const bar of ALAP[idx]) {
        const ev = []; drone(ev, 1);
        sitar(ev, bar, { tr: o.low ? -12 : 0, vel: 0.7, meend: 0.7, chikari: !o.low });
        if (o.taps) taps(ev, 0.75);
        yield { beats: 4, events: ev, tag: o.taps ? 'raga vistar' : 'raga alap' };
      }
      if (!o.taps && chance(rng, 0.5)) { const ev = []; drone(ev, 1); yield { beats: 4, events: ev, tag: 'raga alap' }; }
    }
  }
  function* gat(o) {
    for (let i = 0; i < GAT.length; i++) {
      const ev = []; drone(ev, 0.9);
      sitar(ev, o.orn ? ornament(GAT[i], sc, rng, o.orn) .filter((e) => !e.grace) : GAT[i], { vel: 0.76, chikari: true, meend: 0.4 });
      taps(ev, o.dyn || 1);
      yield { beats: 4, events: ev, tag: 'raga gat' };
    }
  }
  let cycle = 0;
  while (true) {
    { const ev = []; drone(ev, 1); yield { beats: 4, events: ev, tag: 'raga drone' }; }
    yield* alap(cycle ? 2 : 3, { low: true });
    yield* gat({ dyn: 0.85 });
    yield* gat({ orn: 0.5 });
    yield* alap(3, { taps: true });
    yield* gat({ orn: 0.3 });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// SILK — "Steam from the Clay Pot": guzheng-like plucks in D pentatonic. Sweeping glissandi open
// the phrases, the left hand rolls broken fifths, pressed notes bend up and long notes quiver.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* silk(rng) {
  const sc = mkScale(2, PENT);
  const A = section(4,
    `a4 b4 d5:2~ | e5 d5:.5 b4:.5 a4:2~ | f#4 a4 b4:1.5 a4:.5 | f#4 a4 e4:2~ |
     a4 b4 d5 e5 | f#5:2^ e5 d5 | b4 d5:.5 b4:.5 a4 f#4 | e4 f#4:.5 e4:.5 d4:2~`,
    `D | D | Bm | A5 | D | D | Bm | A5:2,D:2`, 'silk A');
  const B = section(4,
    `d5:1.5 e5:.5 f#5 a5 | b5:2^ a5 f#5 | e5 f#5:.5 e5:.5 d5 b4 | a4:3~ -:1 |
     b4 d5 e5:1.5 d5:.5 | b4 a4 f#4:2^ | e4 f#4 a4 b4:.5 a4:.5 | d5:3~ -:1`,
    `D | Bm | E5 | A5 | Bm | D | A5 | D`, 'silk B');
  const VAMP = chords(`D | Bm | D | A5`, 4);
  const BEND = [[0, -200], [0.05, 0, 0.07]];
  const QUIVER = { rate: 5.6, depth: 13, delay: 0.3, fade: 0.4 };
  function left(ev, bar, i, o) {
    for (let s = 0; s < 8; s++) {
      const b = s / 2, c = chordAt(bar, b), r = bassNote(c, 45);
      const seq = [r, r + 7, r + 12, sc.step(r + 12, 1), r + 7, r + 12, sc.step(r + 12, 2), r + 7];
      if (o.sparse && s % 2 && s !== 3) continue;
      ev.push({ b, d: 1, v: 'guzheng', n: seq[s], vel: (s === 0 ? 0.3 : s === 4 ? 0.22 : 0.15) * o.dyn, ringK: s === 0 ? 0.8 : 0.4 });
    }
  }
  function* play(S, o) {
    o = { dyn: 1, ...o };
    yield* run(S, (ev, i, m, bar) => {
      const low = o.low && i < 4, mm = low ? transpose(m, -12) : m;
      lead(ev, mm, 'guzheng', { vel: 0.76 * o.dyn, bendUp: BEND, vib: QUIVER, ms: 4 });
      for (const e of mm) if ((e.b === 0 || e.b === 2) && e.d >= 1 && !low) ev.push({ b: e.b, d: e.d, v: 'guzheng', n: e.n - 12, vel: 0.36 * o.dyn, ms: -9 });
      const f = first(mm);
      if (f && f.b === 0 && (i % 4 === 0 ? chance(rng, 0.8) : chance(rng, o.sweep || 0.12))) gliss(ev, 0, f.n, sc, 'guzheng', { k: 5 + Math.floor(rng() * 4), up: chance(rng, 0.75), vel: 0.3 * o.dyn });
      if (o.xiao) for (const e of m) if (e.d >= 2) ev.push({ b: e.b, d: e.d * 0.95, v: 'flute', n: e.n, vel: 0.5, bend: [[0, -40], [0.02, 0, 0.1]], vib: { rate: 4.6, depth: 9, delay: 0.5, fade: 0.5 } });
      left(ev, bar, i, o);
    });
  }
  function* vamp(bars, o) {
    for (let i = 0; i < bars; i++) {
      const ev = [], bar = VAMP[i % 4];
      left(ev, bar, i, { dyn: 0.95, sparse: o.sparse });
      if (i % 2 === 0) gliss(ev, 2, bassNote(bar[0].c, 69), sc, 'guzheng', { k: 8, up: i % 4 === 0, vel: 0.32, stepMs: 48 });
      if (i % 2 === 0) ev.push({ b: 2, d: 2, v: 'guzheng', n: bassNote(bar[0].c, 69), vel: 0.5, vib: QUIVER });
      yield { beats: 4, events: ev, tag: 'silk vamp' };
    }
  }
  let cycle = 0;
  while (true) {
    yield* vamp(2, { sparse: true });
    yield* play(A, { dyn: 0.95, sparse: cycle === 0 });
    yield* play(B, { xiao: cycle % 2 === 1 });
    yield* play(A, { low: true, sweep: 0.3 });
    yield* vamp(2, {});
    yield* play(B, { xiao: true, sweep: 0.3 });
    yield* play(A, { sweep: 0.25, xiao: cycle % 2 === 0, dyn: 1.02 });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// HANOK — "Ondol Afternoon": gayageum-like plucks in a spacious 12/8 gutgeori lilt (B♭ pyeongjo:
// B♭ C E♭ F G). Long notes carry a wide, slowing vibrato; an hourglass drum is only hinted at.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* hanok(rng) {
  const sc = mkScale(3, PENT);
  const A = mel(`f4:3 g4:2 f4 eb4:3 -:3 | bb4:3 c5:2^ bb4 g4:3 f4:3 | g4:2 bb4 c5:3 bb4:2 g4 f4:3 | eb4:2 f4 g4:3 f4:2 eb4 bb3:3`);
  const B = mel(`c5:3 eb5:2^ c5 bb4:3 -:3 | f5:3 eb5:2 c5 bb4:3 g4:3 | bb4:2 c5 eb5:3 c5:2^ bb4 g4:3 | f4:2 g4 bb4:3 g4:2 f4 bb3:3`);
  const SPB = 60 / 150;
  function drum(ev, dyn) {          // gutgeori, played with fingertips
    const hit = (b, p, v, ms) => ev.push({ b, p, vel: v * dyn, ms: ms || 0 });
    hit(0, 'kung', 0.44); hit(0, 'deok', 0.3);
    hit(2, 'deok', 0.16, -70); hit(2, 'deok', 0.32);
    hit(3, 'kung', 0.36);
    [0, 62, 124].forEach((ms, k) => hit(5, 'deok', 0.2 - k * 0.04, ms));
    hit(6, 'kung', 0.4);
    hit(8, 'deok', 0.14, -70); hit(8, 'deok', 0.3);
    hit(9, 'kung', 0.34);
    if (chance(rng, 0.7)) [0, 62].forEach((ms, k) => hit(11, 'deok', 0.18 - k * 0.04, ms));
  }
  function low(ev, i, dyn) {
    ev.push({ b: 0, d: 5, v: 'gayageum', n: 46, vel: 0.44 * dyn });
    ev.push({ b: 6, d: 5, v: 'gayageum', n: i % 2 ? 46 : 53, vel: 0.34 * dyn });
    if (chance(rng, 0.4)) ev.push({ b: 9, d: 2, v: 'gayageum', n: 58, vel: 0.24 * dyn });
  }
  function pluck(ev, m, o) {
    m.forEach((e, k) => {
      const n = e.n + (o.tr || 0), secs = e.d * SPB;
      const x = { b: e.b, d: e.d, v: 'gayageum', n, vel: (o.vel || 0.8) * (e.b % 6 === 0 ? 1.05 : 0.95) };
      if (e.d >= 3) x.vib = { rate: 4.8, rateTo: 3.6, depth: 34, delay: 0.22, fade: 0.45 };          // nonghyeon
      if (e.f.includes('^')) x.bend = [[0, 190], [0.035, 0, 0.05]];                                  // a tone that breaks downward
      else if (e.d >= 3 && k === m.length - 1) x.bend = [[0, 0], [secs * 0.55, -60, 0.25]];          // a tone that sinks away
      ev.push(x);
      if (o.oct && e.d >= 3 && e.b % 6 === 0) ev.push({ b: e.b, d: e.d, v: 'gayageum', n: n - 12, vel: 0.36, ms: -12 });
      if (o.flute && e.d >= 3) ev.push({ b: e.b, d: e.d * 0.9, v: 'flute', n, vel: 0.48, bend: [[0, -50], [0.02, 0, 0.14]], vib: { rate: 4.4, depth: 16, delay: 0.4, fade: 0.5 } });
    });
  }
  function* play(M, name, o) {
    o = { dyn: 1, drum: true, ...o };
    for (let i = 0; i < M.length; i++) {
      const ev = [];
      pluck(ev, M[i], o); low(ev, i, o.dyn);
      if (o.drum) drum(ev, o.dyn * 0.9);
      yield { beats: 12, events: ev, tag: name };
    }
  }
  function* breath(o) {             // a bar of room: the low string, a few high notes, the drum
    const ev = []; low(ev, 0, 0.9); if (o.drum) drum(ev, 0.8);
    const hi = [70, 72, 75, 77, 79];
    let n = pick(rng, hi);
    [[3, 3], [6, 2], [8, 1], [9, 3]].forEach(([b, d]) => { if (chance(rng, 0.75)) { ev.push({ b, d, v: 'gayageum', n, vel: 0.5, vib: d >= 3 ? { rate: 4.6, rateTo: 3.6, depth: 30, delay: 0.25, fade: 0.4 } : undefined }); n = sc.step(n, chance(rng, 0.5) ? -1 : 1); } });
    yield { beats: 12, events: ev, tag: 'hanok breath' };
  }
  let cycle = 0;
  while (true) {
    yield* breath({ drum: cycle > 0 });
    yield* play(A, 'hanok A', { drum: cycle > 0, dyn: 0.95 });
    yield* play(A, 'hanok A', { oct: true });
    yield* play(B, 'hanok B', { flute: true });
    yield* breath({ drum: true });
    yield* play(A, 'hanok A', { oct: true, flute: cycle % 2 === 1, tr: cycle % 2 ? 0 : 12, vel: 0.72 });
    yield* play(B, 'hanok B', { oct: true });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// KOTO — "Rain on the Engawa": plucks in the in scale on D (D E♭ G A B♭) with ma — room between the
// phrases. Octave pairs, a quick three-note fall, pressed bends, and a bamboo-flute breath.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* koto(rng) {
  const sc = mkScale(2, [0, 1, 5, 7, 8]);
  const A = mel(`d5:2 -:1 bb4 | a4:3 -:1 | g4 a4 bb4:2^ | a4:2 -:2 | d5 eb5 d5:2 | bb4:.5 a4:.5 g4:3 | a4:2 g4 eb4 | d4:3 -:1`);
  const B = mel(`g4 a4 d5:2 | eb5:2^ d5:2 | bb4 a4 g4 a4 | bb4:3 -:1 | d5 bb4 a4:2 | g4:1.5 a4:.5 g4 eb4 | d4 g4 a4:2 | d4:3 -:1`);
  const QUIVER = { rate: 4.8, depth: 9, delay: 0.5, fade: 0.5 };
  function phrase(ev, m, i, o) {
    m.forEach((e, k) => {
      const n = e.n + (o.tr || 0);
      const x = { b: e.b, d: e.d, v: 'koto', n, vel: (o.vel || 0.8) * (e.b === 0 ? 1.04 : 0.94) };
      if (e.f.includes('^')) x.bend = [[0, (sc.step(n, -1) - n) * 100], [0.11, 0, 0.06]];             // pluck, then press up to the note
      else if (e.d >= 2) x.vib = QUIVER;
      ev.push(x);
      if (e.d >= 2 && e.b === 0 && chance(rng, o.oct == null ? 0.6 : o.oct)) ev.push({ b: 0, d: e.d, v: 'koto', n: n - 12, vel: 0.44, ms: -16 });
      if (e.d >= 3 && k > 0 && chance(rng, 0.35)) {                                                  // a quick three-string fall into the note
        ev.push({ b: e.b, ms: -230, d: 0.3, v: 'koto', n: sc.step(n, 2), vel: 0.4, ringK: 0.3 });
        ev.push({ b: e.b, ms: -115, d: 0.3, v: 'koto', n: sc.step(n, 1), vel: 0.42, ringK: 0.3 });
      }
      if (o.flute && e.d >= 2) ev.push({ b: e.b, d: e.d * 0.92, v: 'flute', n: n, vel: 0.5, bend: [[0, -70], [0.02, 0, 0.16]], vib: { rate: 4.4, depth: 14, delay: 0.6, fade: 0.6 } });
    });
    if (i % 2 === 0 || chance(rng, 0.3)) ev.push({ b: 0, d: 4, v: 'koto', n: i % 4 === 2 ? 45 : 50, vel: 0.4, ms: 30 });
    if (o.pad) [50, 57].forEach((n) => ev.push({ b: 0, d: 4.05, v: 'pad', n, vel: 0.3 }));
  }
  function* play(M, name, o) {
    for (let i = 0; i < M.length; i++) { const ev = []; phrase(ev, M[i], i, o || {}); yield { beats: 4, events: ev, tag: name }; }
  }
  function* ma(o) {                  // a bar that is mostly room: a low string, perhaps a sweep
    const ev = [];
    ev.push({ b: 0, d: 4, v: 'koto', n: 50, vel: 0.46 }); ev.push({ b: 0, d: 4, v: 'koto', n: 38 + 12 + 7, vel: 0.3, ms: 40 });
    if (o.sweep) { gliss(ev, 2, 62, sc, 'koto', { k: 7, up: false, stepMs: 46, vel: 0.36 }); ev.push({ b: 2, d: 2, v: 'koto', n: 62, vel: 0.5, vib: QUIVER }); }
    else if (chance(rng, 0.6)) { const n = pick(rng, [74, 79, 81]); ev.push({ b: 2.5, d: 1.5, v: 'koto', n, vel: 0.4, vib: QUIVER }); }
    yield { beats: 4, events: ev, tag: 'koto ma' };
  }
  let cycle = 0;
  while (true) {
    yield* ma({ sweep: cycle > 0 });
    yield* play(A, 'koto A', { oct: 0.4 });
    yield* ma({});
    yield* play(B, 'koto B', { flute: true, pad: true });
    yield* ma({ sweep: true });
    yield* play(A, 'koto A', { tr: cycle % 2 ? 0 : -12, oct: cycle % 2 ? 0.8 : 0, vel: 0.84, flute: cycle % 2 === 1, pad: true });
    yield* play(B, 'koto B', { oct: 0.7, pad: cycle % 2 === 0 });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// LOTUS — "Bánh on the Griddle": đàn tranh-like plucks in a bright F pentatonic (F G B♭ C D) with
// pressed bends and a quick shimmer on every held note, over a moon-lute ostinato and a wood click.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* lotus(rng) {
  const sc = mkScale(5, [0, 2, 5, 7, 9]);
  const A = section(4,
    `c5:1.5 d5:.5 f5:2~ | d5 c5 bb4:.5 c5:.5 d5 | c5:1.5 bb4:.5 g4:2~ | g4 bb4 c5:2~ |
     f5:1.5 g5:.5 f5 d5 | c5 d5:.5 c5:.5 bb4:2~ | g4 bb4:.5 c5:.5 bb4 g4 | f4:3~ -:1`,
    `F5 | Bb5 | C5 | C5 | F5 | Bb5 | C5 | F5`, 'lotus A');
  const B = section(4,
    `f5 g5 bb5:2~ | g5 f5:.5 d5:.5 c5:2~ | d5 f5:.5 d5:.5 c5 bb4 | c5:3~ -:1 |
     bb4 c5:.5 d5:.5 f5 d5 | c5 bb4:.5 g4:.5 f4:2~ | g4 bb4 c5 d5:.5 c5:.5 | f4:3~ -:1`,
    `Bb5 | C5 | Bb5 | C5 | Bb5 | F5 | C5 | F5`, 'lotus B');
  const VAMP = chords(`F5 | Bb5 | F5 | C5`, 4);
  const SHIMMER = { rate: 6.8, depth: 15, delay: 0.1, fade: 0.14 };
  function lute(ev, bar, i, o) {
    const c = bar[0].c, r = bassNote(c, 48);
    const pat = i % 2 ? [[0, r, 0.3], [1, r + 7, 0.2], [1.5, r + 12, 0.2], [2.5, r + 7, 0.18], [3, r + 12, 0.22]] : [[0, r, 0.3], [1, r + 7, 0.2], [2, r + 12, 0.24], [3, r + 7, 0.2], [3.5, sc.step(r + 12, 1), 0.16]];
    pat.forEach(([b, n, v]) => ev.push({ b, d: 1, v: 'nylon', n, vel: v * o.dyn }));
    ev.push({ b: 0, d: 2.5, v: 'bass', n: bassNote(c, 41), vel: 0.34 * o.dyn });
    if (i % 2 === 1) ev.push({ b: 3, p: 'click', vel: 0.4 });
    if (o.click2 && i % 4 === 3) ev.push({ b: 2, p: 'click', vel: 0.28 });
  }
  function* play(S, o) {
    o = { dyn: 1, ...o };
    yield* run(S, (ev, i, m, bar) => {
      const mm = o.tr ? transpose(m, o.tr) : m;
      for (const e of mm) {
        const x = { b: e.b, d: e.d, v: 'dantranh', n: e.n, vel: 0.78 * o.dyn * (e.b === 0 ? 1.05 : 0.96), ms: 4 };
        if (e.d >= 1) x.vib = SHIMMER;
        if (e.f.includes('~') && chance(rng, 0.7)) x.bend = [[0, (sc.step(e.n, -1) - e.n) * 100], [0.06, 0, 0.05]];   // pressed up from the string below
        ev.push(x);
        if ((e.b === 0 || e.b === 2) && e.d >= 1) ev.push({ b: e.b, d: e.d, v: 'dantranh', n: e.n - 12, vel: 0.34 * o.dyn, ms: -8 });
      }
      const f = first(mm);
      if (f && f.b === 0 && i % 4 === 0 && chance(rng, 0.8)) gliss(ev, 0, f.n, sc, 'dantranh', { k: 6, up: i % 8 === 0, stepMs: 36, vel: 0.3 });
      if (o.flute) for (const e of m) if (e.d >= 2) ev.push({ b: e.b, d: e.d * 0.9, v: 'flute', n: e.n, vel: 0.5, bend: [[0, -60], [0.02, 0, 0.1]], vib: { rate: 5.2, depth: 12, delay: 0.3, fade: 0.4 } });
      lute(ev, bar, i, o);
    });
  }
  function* vamp(bars) {
    for (let i = 0; i < bars; i++) {
      const ev = [], bar = VAMP[i % 4];
      lute(ev, bar, i, { dyn: 0.95 });
      if (i % 2 === 1) { const t = bassNote(bar[0].c, 72); gliss(ev, 2, t, sc, 'dantranh', { k: 7, up: false, stepMs: 40, vel: 0.3 }); ev.push({ b: 2, d: 2, v: 'dantranh', n: t, vel: 0.5, vib: SHIMMER }); }
      yield { beats: 4, events: ev, tag: 'lotus vamp' };
    }
  }
  let cycle = 0;
  while (true) {
    yield* vamp(cycle ? 2 : 4);
    yield* play(A, { dyn: 0.95 });
    yield* play(B, { flute: cycle % 2 === 1 });
    yield* play(A, { flute: true, click2: true });
    yield* vamp(2);
    yield* play(B, { flute: true, click2: true });
    yield* play(A, { tr: cycle % 2 ? 0 : -12, click2: true });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// HARANA — "Sa Ilalim ng Bintana": a serenade waltz for guitar, A minor turning to A major the way
// a kundiman does. Bass on one, a rolling arpeggio, the tune on top — later in sixths, with a
// bandurria-like shimmer far above.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* harana(rng) {
  const scm = mkScale(9, HMIN), scM = mkScale(9, MAJ);
  const A = section(3,
    `e5:2 c5 | a4:2 b4:.5 c5:.5 | d5:2 f5 | e5 d5:2 | d5:2 b4 | g#4 b4 d5 | c5:2 b4 | a4:3 |
     e5:2 c5 | c#5 e5 g5 | f5:2 e5:.5 d5:.5 | d5:3 | e5:2 c5 | b4:2 g#4 | a4:3 | - e4 g#4`,
    `Am | Am | Dm | Dm | E7 | E7 | Am | Am | Am | A7 | Dm | Dm | Am/E | E7 | Am | E7`, 'harana A');
  const B = section(3,
    `e5:1.5 f#5:.5 e5 | c#5:2 a4 | d5:1.5 e5:.5 d5 | b4:2 g#4 | b4 d5 f#5 | e5:2 d5 | c#5:3 | - c#5 e5 |
     a5:2 e5 | g5:2 e5 | f#5:3 | f5:2 d5 | e5:2 c#5 | d5:2 b4 | a4:3 | -:3`,
    `A | A | E7 | E7 | E7 | E7 | A | A | A | A7 | D | Dm | A/E | E7 | A | A`, 'harana B');
  const INTRO = chords(`Am | Dm | E7 | Am`, 3);
  function guitar(ev, bar, i, o) {
    const c = bar[0].c, root = bassNote(c, 40), v = voicing(c, 52, 64, 3);
    ev.push({ b: 0, d: 2.8, v: 'nylon', n: root, vel: 0.36 * o.dyn, ringK: 1.6 });
    if (o.style === 'chords') {
      strum(ev, 1, v, 'nylon', 0.16 * o.dyn, 0.9, 16);
      strum(ev, 2, v, 'nylon', 0.13 * o.dyn, 0.9, 14);
    } else {
      [[0.5, 0], [1, 1], [1.5, 2], [2, 1], [2.5, 0]].forEach(([b, k], j) => ev.push({ b, d: 1.2, v: 'nylon', n: v[k], vel: (j === 2 ? 0.2 : 0.15) * o.dyn }));
    }
    if (o.bass) ev.push({ b: 0, d: 2, v: 'bass', n: bassNote(c, 40), vel: 0.3 * o.dyn });
  }
  function* play(S, o) {
    o = { dyn: 1, ...o };
    const sc = S === B ? scM : scm;
    yield* run(S, (ev, i, m, bar) => {
      if (o.orn) m = ornament(m, sc, rng, o.orn);
      lead(ev, m, 'nylon', { vel: 0.78 * o.dyn, ms: 8, vib: VIB, vibLong: 2 });
      if (o.harm) lead(ev, harmBar(m, bar, sc, o.harm), 'nylon', { vel: 0.46 * o.dyn, ms: 15 });
      if (o.shimmer) for (const e of m) if (e.d >= 2 && !e.grace) ev.push({ b: e.b, d: e.d * 0.9, v: 'mandoT', n: e.n + 12, vel: 0.34 });
      guitar(ev, bar, i, o);
    });
  }
  let cycle = 0;
  while (true) {
    for (let i = 0; i < 4; i++) { const ev = []; guitar(ev, INTRO[i], i, { dyn: 0.9 }); yield { beats: 3, events: ev, tag: 'harana intro' }; }
    yield* play(A, { dyn: 0.95 });
    yield* play(B, { harm: 'sixth', bass: true });
    yield* play(A, { orn: 0.5, style: cycle % 2 ? 'chords' : 'arp', harm: cycle % 2 ? 'third' : null });
    yield* play(B, { harm: 'sixth', shimmer: true, bass: true, style: 'chords', dyn: 1.02 });
    { const ev = []; strum(ev, 0, [45, 57, 61, 64, 69], 'nylon', 0.3, 3, 55); yield { beats: 3, events: ev, tag: 'harana end' }; }
    cycle++;
  }
}

export const TUNES_B = [
  { id: 'aegean', name: 'Aegean', bpm: 196, swing: 0.5, gain: 1.1, make: aegean },
  { id: 'levant', name: 'Levant', bpm: 80, swing: 0.5, gain: 1.0, make: levant },
  { id: 'raga', name: 'Raga', bpm: 72, swing: 0.5, gain: 1.12, make: raga },
  { id: 'silk', name: 'Silk', bpm: 66, swing: 0.5, gain: 1.08, make: silk },
  { id: 'hanok', name: 'Hanok', bpm: 150, swing: 0.5, gain: 1.0, make: hanok },
  { id: 'koto', name: 'Koto', bpm: 58, swing: 0.5, gain: 1.2, make: koto },
  { id: 'lotus', name: 'Lotus', bpm: 76, swing: 0.5, gain: 1.15, make: lotus },
  { id: 'harana', name: 'Harana', bpm: 84, swing: 0.5, gain: 1.0, make: harana },
];
