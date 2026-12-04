// Passed Down — kitchen radio: the music itself. RB-MUSIC.
// Every tune is an original composition written for this project as note data and small generative
// rules (see radio-score.js for the notation). This file holds 'home' and the list of moods.

import {
  PROBLEMS, section, chords, tones, voicing, mkScale, strum, lead, ornament, noodle,
  chordAt, clamp, chance, above, nearest, bassNote, SCALES,
} from './radio-score.js';
import { TUNES_A } from './radio-tunes-a.js';
import { TUNES_B } from './radio-tunes-b.js';

export { PROBLEMS };
const { MAJ, PENT } = SCALES;

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// HOME — "Windowsill Waltz": a gently swinging lullaby-waltz in F. AABA with an intro, a tag and a
// little improvised interlude; each chorus is led by a different instrument.
// ═══════════════════════════════════════════════════════════════════════════════════════════════
function* home(rng) {
  const sc = mkScale(5, MAJ), pent = mkScale(5, PENT);
  const A = section(3,
    `c5:1.5 a4:.5 f4 | a4:2 c5 | d5:1.5 c5:.5 bb4 | a4:3 |
     f4 a4 d5 | c5:2 bb4 | a4 g4 e4 | g4:3 |
     c5:1.5 a4:.5 f4 | a4:2 c5 | d5:1.5 e5:.5 f5 | f5:2 db5 |
     c5:2 a4 | bb4 g4 e4 | f4:3 | -:3`,
    `F | F | Bb | F | Dm | Gm7 | C7 | C7 | F | F/A | Bb | Bbm6 | F/C | C7 | F | F:2,C7:1`, 'home A');
  // the second time round the tune turns upward and leaves the door open for the bridge
  const A2 = section(3,
    `c5:1.5 a4:.5 f4 | a4:2 c5 | d5:1.5 c5:.5 bb4 | a4:3 |
     f4 a4 d5 | c5:2 bb4 | a4 g4 e4 | g4:3 |
     c5:1.5 a4:.5 f4 | a4:2 c5 | d5:1.5 e5:.5 f5 | f5:2 db5 |
     c5:2 f5 | e5 d5 bb4 | a4:3 | -:3`,
    `F | F | Bb | F | Dm | Gm7 | C7 | C7 | F | F/A | Bb | Bbm6 | F/C | C7 | F | F7`, 'home A');
  const B = section(3,
    `d5 f5 d5 | bb4:2 d5 | c5 f5 c5 | a4:2 c5 |
     bb4 d5 bb4 | g4:2 bb4 | a4 c5 f5 | eb5:3 |
     d5:1.5 e5:.5 f5 | g5:2 f5 | f5 c5 a4 | c5:2 a4 |
     bb4:1.5 a4:.5 g4 | b4 d5 f5 | e5:2 c5 | d5:2 bb4`,
    `Bb | Bb | F/A | F | Gm7 | C7 | F | F7 | Bb | Bbm6 | F/A | D7 | Gm7 | G7 | C7 | C7`, 'home B');
  const INTRO = section(3, `-:3 | -:1 a5 f5 | d5:2 -:1 | -:2 c5`, `F | Dm | Gm7 | C7`, 'home intro');
  const TAG = section(3, `c5:2 a4 | bb4 g4 e4 | f4:3 | -:3`, `F/C | C7 | F | F6`, 'home tag');
  const LOOSE = chords(`F | Dm | Bb | C7 | F/A | Dm | Gm7:2,C7:1 | F`, 3);

  const st = { hum: 65, nd: { n: 72 } };

  function comp(ev, bar, i, n, o) {
    const c = bar[0].c, cLast = chordAt(bar, 2);
    const same = o.prev && o.prev.name === c.name;
    // upright bass
    if (!o.noBass) {
      const root = bassNote(c, 41);
      const b1 = same && c.bass === c.root && chance(rng, 0.7) ? above(c.fifth, 41) : root;
      ev.push({ b: 0, d: 2.2, v: 'bass', n: b1, vel: 0.5 * o.dyn });
      if (cLast !== c) ev.push({ b: 2, d: 0.9, v: 'bass', n: bassNote(cLast, 41), vel: 0.4 * o.dyn });
      else if (chance(rng, o.walk || 0.22)) ev.push({ b: 2, d: 0.9, v: 'bass', n: above(c.fifth, 41), vel: 0.36 * o.dyn });
    }
    // chords
    const v = voicing(c, 52, 64, 3), v2 = cLast !== c ? voicing(cLast, 52, 64, 3) : v;
    const cv = o.compV;
    if (o.style === 'held') {
      strum(ev, 1, v, cv, 0.21 * o.dyn, 1.8, 16);
      if (cLast !== c) strum(ev, 2, v2, cv, 0.18 * o.dyn, 0.9, 14);
    } else if (o.style === 'arp') {
      const up = [bassNote(c, 48), ...v];
      [0.5, 1, 1.5, 2, 2.5].forEach((b, k) => ev.push({ b, d: 1.2, v: cv, n: up[(k + 1) % up.length], vel: (k % 2 ? 0.15 : 0.19) * o.dyn }));
    } else {
      strum(ev, 1, v, cv, 0.2 * o.dyn, 0.8, 13);
      if (!(o.thin && chance(rng, 0.35))) strum(ev, 2, v2.slice(chance(rng, 0.3) ? 1 : 0), cv, 0.16 * o.dyn, 0.8, 11, chance(rng, 0.25));
    }
    // brushes
    if (o.brush) {
      ev.push({ b: 0, p: 'sw', vel: 0.55 * o.dyn });
      ev.push({ b: 1, p: 'br', vel: 0.5 * o.dyn });
      ev.push({ b: 2, p: 'br', vel: 0.4 * o.dyn });
      if (chance(rng, 0.3)) ev.push({ b: 2.5, p: 'br', vel: 0.22 * o.dyn });
    }
    if (o.pad) voicing(c, 57, 69, 3).forEach((p) => ev.push({ b: 0, d: 3.05, v: 'pad', n: p, vel: 0.5 * o.dyn }));
    if (o.hum) {
      const opts = [c.third, c.seventh != null ? c.seventh : c.fifth].map((p) => nearest(p, st.hum));
      let h = opts.reduce((a, x) => (Math.abs(x - st.hum) < Math.abs(a - st.hum) ? x : a), opts[0]);
      h = clamp(h, 57, 70); st.hum = h;
      ev.push({ b: 0, d: 2.85, v: 'hum', n: h, vel: 0.42 * o.dyn, vib: { rate: 4.8, depth: 9, delay: 0.5, fade: 0.6 } });
    }
  }

  function* play(S, o) {
    o = { dyn: 1, compV: 'nylon', style: 'oom', leadV: 'felt', brush: true, ...o };
    for (let i = 0; i < S.n; i++) {
      const ev = [], bar = S.ch[i];
      let m = S.mel[i];
      if (o.orn) m = ornament(m, sc, rng, o.orn);
      const lv = o.leadV;
      if (lv === 'musicbox') {
        lead(ev, m, 'musicbox', { vel: 0.6 * o.dyn, tr: 12 });
        lead(ev, m, 'vibes', { vel: 0.3 * o.dyn });
      } else if (lv === 'nylon') {
        lead(ev, m, 'nylon', { vel: 0.74 * o.dyn, ms: 8 });
      } else if (lv) {
        lead(ev, m, 'felt', { vel: 0.66 * o.dyn, ms: 6 });
      }
      if (o.dbl && i >= (o.dblFrom || 0)) lead(ev, m, o.dbl, { vel: 0.3 * o.dyn, tr: 12, ms: 10 });
      // a small answer in the gaps where the tune holds a long note
      if (o.answer && m.length <= 1 && (!m[0] || m[0].d >= 3) && chance(rng, 0.75)) {
        const c = bar[0].c, ct = tones(c, 69, 84).filter((x) => sc.has(x));
        if (ct.length >= 3) {
          const s0 = Math.floor(rng() * (ct.length - 2)), up = chance(rng, 0.6);
          const seq = up ? [ct[s0], ct[s0 + 1], ct[s0 + 2]] : [ct[s0 + 2], ct[s0 + 1], ct[s0]];
          [1, 1.5, 2].forEach((b, k) => ev.push({ b, d: 0.6, v: o.answer, n: seq[k], vel: (0.34 - k * 0.03) * o.dyn }));
        }
      }
      comp(ev, bar, i, S.n, { ...o, prev: i ? S.ch[i - 1][0].c : null });
      yield { beats: 3, events: ev, tag: S.name, ch: bar };
    }
  }

  function* interlude(o) {
    const rhythms = [[1, 1, 1], [2, 1], [1.5, 0.5, 1], [-1, 1, 1], [1, 0.5, 0.5, 1], [3], [-1, 2], [1, 2]];
    for (let i = 0; i < LOOSE.length; i++) {
      const ev = [], bar = LOOSE[i];
      const m = i === LOOSE.length - 1 ? [{ b: 0, d: 3, n: clamp(nearest(5, st.nd.n), 69, 84), f: '' }] : noodle(rng, pent, bar[0].c, st.nd, rhythms, 69, 86);
      lead(ev, m, o.v, { vel: 0.5 });
      comp(ev, bar, i, LOOSE.length, { dyn: 0.9, compV: o.compV, style: i % 2 ? 'oom' : 'held', brush: true, pad: true, walk: 0.5, prev: i ? LOOSE[i - 1][0].c : null });
      yield { beats: 3, events: ev, tag: 'home interlude' };
    }
  }

  let cycle = 0;
  while (true) {
    const kind = cycle % 3;                       // 0 felt piano · 1 guitar · 2 music box
    const leadV = ['felt', 'nylon', 'musicbox'][kind];
    const compV = kind === 1 ? 'felt' : 'nylon';
    yield* play(INTRO, { leadV: 'musicbox', compV, dyn: 0.85, style: 'held', brush: cycle > 0, thin: true });
    yield* play(A, { leadV, compV, dyn: 0.95, brush: kind !== 2, thin: true });
    yield* play(A2, { leadV, compV, orn: 0.5, answer: kind === 2 ? 'kalimba' : 'musicbox', dyn: 1 });
    yield* play(B, { leadV: kind === 0 ? 'nylon' : kind === 1 ? 'felt' : 'musicbox', compV: kind === 0 ? 'felt' : compV, style: 'held', pad: true, dyn: 1, walk: 0.5 });
    yield* play(A, { leadV, compV, orn: 0.8, hum: true, dbl: kind === 2 ? null : 'musicbox', dblFrom: 8, dyn: 1.03 });
    yield* play(TAG, { leadV, compV, dyn: 0.8, style: 'held', hum: true });
    if (cycle % 2 === 0 || chance(rng, 0.4)) yield* interlude({ v: kind === 2 ? 'vibes' : 'kalimba', compV });
    cycle++;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// Order follows the MUSIC MOODS list in the spec; a mood missing here falls back to 'home'.
const ORDER = ['home', 'highlife', 'ethio', 'island', 'ranchera', 'bossa', 'americana', 'trattoria', 'musette', 'aegean', 'levant', 'raga', 'silk', 'hanok', 'koto', 'lotus', 'harana'];
const ALL = [{ id: 'home', name: 'Home', bpm: 92, swing: 0.58, gain: 0.9, make: home }, ...TUNES_A, ...TUNES_B];
export const MOODS = ORDER.map((id) => ALL.find((m) => m.id === id)).filter(Boolean);
export const MOOD_BY_ID = Object.fromEntries(MOODS.map((m) => [m.id, m]));
