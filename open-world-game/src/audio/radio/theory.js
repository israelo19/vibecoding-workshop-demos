// Marlow Bay radio — just enough music theory for the station composers.

import { rng32, hash, pick } from '../core.js';

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixo: [0, 2, 4, 5, 7, 9, 10],
};
// 1-based scale degree (may run below 1 or above 7) → semitones from the tonic
export function degSemi(scale, deg) {
  const d = deg - 1;
  const o = Math.floor(d / 7);
  return scale[((d % 7) + 7) % 7] + 12 * o;
}

const QUAL = {
  maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], sus: [0, 5, 7], sus2: [0, 2, 7],
  maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], dom7: [0, 4, 7, 10], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9],
  maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], dom9: [0, 4, 7, 10, 14], dom13: [0, 4, 7, 10, 14, 21],
  '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], '7b9': [0, 4, 7, 10, 13],
  '7sus': [0, 5, 7, 10], '69': [0, 4, 7, 9, 14],
};
const ROMAN = { i: 0, ii: 2, iii: 4, iv: 5, v: 7, vi: 9, vii: 11 };
const chordCache = new Map();
// 'ii9', 'V13', 'bVIImaj7', 'ivm6', 'VI7b9', 'Isus' … → { root (semitones above tonic), iv: intervals, minor }
export function chord(sym) {
  let c = chordCache.get(sym);
  if (c) return c;
  const m = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/.exec(sym);
  if (!m) throw new Error('bad chord symbol ' + sym);
  const minor = m[2] === m[2].toLowerCase();
  const root = (ROMAN[m[2].toLowerCase()] + (m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0) + 12) % 12;
  const s = m[3];
  let q;
  if (s === '') q = minor ? 'min' : 'maj';
  else if (s === '7') q = minor ? 'm7' : 'dom7';
  else if (s === '9') q = minor ? 'm9' : 'dom9';
  else if (s === '13') q = 'dom13';
  else if (s === 'm6') q = 'm6';
  else if (s === '6') q = minor ? 'm6' : '6';
  else if (s === 'add9') q = minor ? 'madd9' : 'add9';
  else q = s;
  if (!QUAL[q]) throw new Error('bad chord quality ' + sym);
  c = { sym, root, iv: QUAL[q], minor: QUAL[q][1] === 3, q };
  chordCache.set(sym, c);
  return c;
}
// "I | IV | ii7 V7 | I" → per bar: [{ chord, at (beats), len (beats) }]
export function progression(text, beatsPerBar = 4) {
  return text.split('|').map((bar) => {
    const syms = bar.trim().split(/\s+/);
    const len = beatsPerBar / syms.length;
    return syms.map((s, i) => ({ chord: chord(s), at: i * len, len }));
  });
}
export function chordAt(prog, bar, beat = 0) {
  const b = prog[((bar % prog.length) + prog.length) % prog.length];
  let cur = b[0];
  for (const seg of b) if (beat >= seg.at - 1e-6) cur = seg;
  return cur.chord;
}

// Chord-relative degree for bass lines and riffs: 1 3 5 7 follow the chord, 2 4 6 are its natural tensions.
export function chordDeg(ch, deg) {
  const d = ((deg - 1) % 7 + 7) % 7;
  const o = Math.floor((deg - 1) / 7);
  const iv = ch.iv;
  let s;
  switch (d) {
    case 0: s = 0; break;
    case 1: s = 2; break;
    case 2: s = iv[1]; break; // on sus chords the 'third' is the suspension itself
    case 3: s = 5; break;
    case 4: s = iv[2] ?? 7; break;
    case 5: s = 9; break;
    default: s = iv.length > 3 && (iv[3] === 10 || iv[3] === 11) ? iv[3] : 10;
  }
  return s + 12 * o;
}

// Close-position voicing inside a fixed 12-semitone window around `center`: every chord lands in the same
// register, which gives smooth voice-leading for free.
//   rootless: leave the root to the bass (4+ note chords)
//   plain:    no 9ths/13ths, and no root on 7th chords — for pads and stabs that share the space
//   avoid:    pitch classes of the tune in this bar; chord notes a semitone under any of them are left out,
//             the way an accompanist keeps out of the singer's way
export function voicing(ch, tonic, center = 60, { rootless = false, max = 4, plain = false, avoid = null } = {}) {
  let ivs = ch.iv.slice();
  if (plain) {
    const rich = ivs.length > 3;
    ivs = ivs.filter((i) => i < 12);
    if (rich && ivs.length > 3) ivs = ivs.filter((i) => i !== 0);
  }
  if (rootless && ivs.length > 3) ivs = ivs.filter((i) => i % 12 !== 0);
  if (avoid && avoid.length) {
    const kept = ivs.filter((iv) => !avoid.includes((tonic + ch.root + iv + 1) % 12));
    if (kept.length >= 2) ivs = kept;
  }
  while (ivs.length > max) {
    const k = ivs.indexOf(7);
    if (k >= 0) ivs.splice(k, 1);
    else ivs.splice(ivs.length > 4 ? ivs.length - 1 : 0, 1);
  }
  const out = ivs.map((iv) => {
    let n = ((tonic + ch.root + iv) % 12) + 12 * Math.floor(center / 12);
    while (n < center - 6) n += 12;
    while (n >= center + 6) n -= 12;
    return n;
  });
  // Open up semitone clusters: a major 7th sitting right under its root (or a 9th under the minor 3rd)
  // is lifted an octave, turning the rub of a minor 2nd into the glow of a major 7th.
  for (let pass = 0; pass < 4; pass++) {
    out.sort((a, b) => a - b);
    let moved = false;
    for (let i = 0; i < out.length - 1 && !moved; i++) {
      if (out[i + 1] - out[i] === 1) { out[i] += 12; moved = true; }
    }
    if (!moved) break;
  }
  return out.sort((a, b) => a - b);
}
export const chordPcs = (ch, tonic) => ch.iv.map((iv) => (tonic + ch.root + iv) % 12);
// does any of these notes sit a semitone under one of the tune's pitch classes?
export const rubsUnder = (notes, melPcs) => notes.some((n) => melPcs.includes((n + 1) % 12));

// ---------------------------------------------------------------- phrase notation
// Tokens "<acc><degree><octave marks><!|?>:<duration>", rests are "." — e.g. "5:2 6:1 1':3 .:2 b7,:4 3!:2"
//   degree 1–7 in the song's scale, ' raises and , lowers an octave, b/# alter by a semitone,
//   ! accents and ? ghosts the note, duration is in grid steps.
const phraseCache = new Map();
export function phrase(text) {
  let p = phraseCache.get(text);
  if (p) return p;
  p = [];
  let t = 0;
  for (const tok of text.trim().split(/\s+/)) {
    const m = /^(\.|([b#]?)([1-9])([',]*)([!?]?)):([\d.]+)$/.exec(tok);
    if (!m) throw new Error('bad phrase token "' + tok + '" in "' + text + '"');
    const d = parseFloat(m[6]);
    if (m[1] !== '.') {
      let oct = 0;
      for (const ch of m[4]) oct += ch === "'" ? 1 : -1;
      p.push({ t, d, deg: +m[3], alt: m[2] === 'b' ? -1 : m[2] === '#' ? 1 : 0, oct, acc: m[5] === '!' ? 1.25 : m[5] === '?' ? 0.55 : 1 });
    }
    t += d;
  }
  p.len = t;
  phraseCache.set(text, p);
  return p;
}
// scale-relative phrase note → MIDI
export const noteOf = (n, tonic, scale, base = 60) => base + tonic + degSemi(scale, n.deg) + n.alt + 12 * n.oct;
// chord-relative riff note → MIDI
export const riffNote = (n, ch, tonic, base = 36) => base + ((tonic + ch.root) % 12) + chordDeg(ch, n.deg) + n.alt + 12 * n.oct;

// ---------------------------------------------------------------- song form helpers
// form: [['intro', 4], ['A', 8], …] → lookup for any bar of the track
export function makeForm(sections) {
  const table = [];
  let at = 0;
  sections.forEach(([name, len, opts], index) => {
    table.push({ name, len, start: at, index, ...(opts || {}) });
    at += len;
  });
  return {
    bars: at,
    sections: table,
    at(barInTrack) {
      for (const s of table) {
        if (barInTrack < s.start + s.len) {
          const bar = barInTrack - s.start;
          return { ...s, bar, first: bar === 0, last: bar === s.len - 1, next: table[(s.index + 1) % table.length] };
        }
      }
      return null;
    },
  };
}

// ---------------------------------------------------------------- improvised lines
// A constrained random walk with motif repetition: rhythm comes from a vocabulary of cells (durations in
// steps, negative = rest); pitches move mostly by step through `scalePcs` and land on chord tones whenever a
// note is long or falls on a strong beat. Returns [{ t (steps), d, n (MIDI), v }].
export function improvise(seed, { bars, stepsPerBar = 16, cells, scalePcs, chordPcsAt, lo = 60, hi = 84, start, strong = 8, restBias = 0.15 }) {
  const rnd = rng32(seed);
  const ladder = [];
  for (let n = lo; n <= hi; n++) if (scalePcs.includes(n % 12)) ladder.push(n);
  let idx = ladder.findIndex((n) => n >= (start ?? (lo + hi) / 2));
  if (idx < 0) idx = Math.floor(ladder.length / 2);
  const out = [];
  let motif = null; // { rhythm: [...], moves: [...] }
  let leapBack = 0;
  for (let bar = 0; bar < bars; bar++) {
    const reuse = motif && rnd() < 0.55 && bar % 2 === 1;
    const rhythm = [];
    const moves = [];
    if (reuse) {
      rhythm.push(...motif.rhythm);
      moves.push(...motif.moves);
    } else {
      let fill = 0;
      while (fill < stepsPerBar) {
        const cell = pick(rnd, cells);
        for (const d of cell) {
          if (fill + Math.abs(d) > stepsPerBar) { rhythm.push(-(stepsPerBar - fill)); fill = stepsPerBar; break; }
          rhythm.push(rnd() < restBias && d > 0 && d <= 2 ? -d : d);
          fill += Math.abs(d);
        }
      }
      for (let i = 0; i < rhythm.length; i++) {
        const r = rnd();
        let mv = r < 0.42 ? 1 : r < 0.8 ? -1 : r < 0.88 ? 2 : r < 0.95 ? -2 : r < 0.975 ? 3 : -3;
        if (leapBack) { mv = -Math.sign(leapBack); leapBack = 0; } else if (Math.abs(mv) >= 2) leapBack = mv;
        moves.push(mv);
      }
      motif = { rhythm: rhythm.slice(), moves: moves.slice() };
    }
    let t = bar * stepsPerBar;
    const lastBar = bar === bars - 1;
    for (let i = 0; i < rhythm.length; i++) {
      const d = rhythm[i];
      if (d < 0) { t += -d; continue; }
      idx += moves[i];
      if (idx < 1) idx += 3;
      if (idx > ladder.length - 2) idx -= 3;
      idx = Math.max(0, Math.min(ladder.length - 1, idx));
      const isStrong = t % strong === 0 || d >= 4 || (lastBar && i === rhythm.length - 1);
      if (isStrong) {
        const pcs = chordPcsAt(t);
        let best = idx, bd = 99;
        for (let k = Math.max(0, idx - 2); k <= Math.min(ladder.length - 1, idx + 2); k++) {
          if (pcs.includes(ladder[k] % 12) && Math.abs(k - idx) < bd) { bd = Math.abs(k - idx); best = k; }
        }
        idx = best;
      }
      else if (d >= 2) {
        // a held note a semitone above a chord tone (the 4th over a major chord…) steps on
        const pcs = chordPcsAt(t);
        const rub = (k) => pcs.some((pc) => (((ladder[k] - pc) % 12) + 12) % 12 === 1);
        if (rub(idx)) {
          const dir = moves[i] >= 0 ? 1 : -1;
          if (idx + dir >= 0 && idx + dir < ladder.length && !rub(idx + dir)) idx += dir;
          else if (idx - dir >= 0 && idx - dir < ladder.length && !rub(idx - dir)) idx -= dir;
        }
      }
      out.push({ t, d, n: ladder[idx], v: (t % strong === 0 ? 1 : 0.82) * (0.9 + rnd() * 0.2) });
      t += d;
    }
  }
  return out;
}

export { rng32, hash, pick };
