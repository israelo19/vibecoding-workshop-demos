// Marlow Bay radio — helpers the station composers share: a per-bar event writer with swing and
// humanisation, and seeded choices that stay fixed for a whole track or section.

import { rng32, hash, pick } from '../core.js';
import { phrase, noteOf, riffNote } from './theory.js';

// Everything a composer needs to know about one bar of a station's endless broadcast.
export function barInfo(station, bar) {
  const form = station.form;
  const track = Math.floor(bar / form.bars);
  const bt = bar - track * form.bars;
  const sec = form.at(bt);
  const seed = station.seed;
  return {
    bar, track, bt, sec,
    rnd: rng32(hash(seed, bar, 11)),
    // stable choices: per track, per section occurrence, per section name (so repeats of 'A' match)
    ofTrack: (key, arr) => pick(rng32(hash(seed, track, key, 3)), arr),
    ofSection: (key, arr) => pick(rng32(hash(seed, track, sec.index, key, 5)), arr),
    ofName: (key, arr) => pick(rng32(hash(seed, track, sec.name.charCodeAt(0), key, 9)), arr),
    trackRnd: (key) => rng32(hash(seed, track, key, 13)),
    sectionRnd: (key) => rng32(hash(seed, track, sec.index, key, 17)),
  };
}

// Event writer for one bar. Times are grid steps; swing delays the off-steps; `human` is seconds of jitter.
export function writer(c, { grid = 16, beats = 4, swing = 0.5, human = 0.005 } = {}) {
  const events = [];
  const stepBeats = beats / grid;
  const rnd = c.rnd;
  const at = (step) => {
    const whole = Math.abs(step - Math.round(step)) < 1e-6;
    const s = whole && Math.round(step) % 2 === 1 ? step + (2 * swing - 1) : step;
    return s * stepBeats;
  };
  const jit = (lay = 0, amt = 1) => lay + (rnd() - 0.5) * 2 * human * amt;
  const W = {
    events, rnd, stepBeats, at,
    // percussive hit
    hit(i, step, v = 0.8, x) {
      if (v <= 0) return;
      events.push({ t: at(step), i, v: v * (0.9 + rnd() * 0.2), o: jit(x && x.lay), ...x });
    },
    // pitched note; dur in steps
    note(i, step, dur, n, v = 0.7, x) {
      if (v <= 0 || n == null) return;
      events.push({ t: at(step), i, n, d: dur * stepBeats, v: v * (0.92 + rnd() * 0.16), o: jit(x && x.lay), ...x });
    },
    // several notes at once, optionally rolled (strum seconds between successive notes; negative = downward)
    chord(i, step, dur, notes, v = 0.6, x = {}) {
      const strum = x.strum || 0;
      const order = strum < 0 ? notes.slice().reverse() : notes;
      const base = jit(x.lay);
      order.forEach((n, k) => {
        events.push({ t: at(step), i, n, d: dur * stepBeats, v: v * (0.9 + rnd() * 0.2) * (x.top && k === order.length - 1 ? 1.15 : 1), ...x, o: base + Math.abs(strum) * k });
      });
    },
    // a scale-degree phrase string (see theory.phrase); mul scales its step durations onto this grid
    // `pcsAt(step)`: optional chord pitch classes; a harmony note that would sit a semitone above a chord
    // tone (the 4th over a major triad…) slips down one more scale step onto the chord instead.
    line(i, text, { tonic, scale, base = 60, v = 0.7, mul = 1, shift = 0, harm = 0, hv = 0.6, x, map, pcsAt = null } = {}) {
      if (!text) return;
      for (const p of phrase(text)) {
        const n = noteOf(p, tonic, scale, base);
        const step = p.t * mul + shift;
        const ev = { ...x };
        W.note(i, step, Math.max(0.5, p.d * mul - 0.15), map ? map(n, p) : n, v * p.acc, ev);
        if (harm) {
          // diatonic parallel line `harm` scale steps away (−2 = a third below)
          let hn = noteOf({ ...p, deg: p.deg + harm }, tonic, scale, base);
          if (pcsAt) {
            const pcs = pcsAt(step);
            const rub = (m) => pcs.some((pc) => (((m - pc) % 12) + 12) % 12 === 1);
            if (rub(hn)) {
              const alt = noteOf({ ...p, deg: p.deg + harm + (harm < 0 ? -1 : 1) }, tonic, scale, base);
              if (!rub(alt)) hn = alt;
            }
          }
          W.note(i, step, Math.max(0.5, p.d * mul - 0.15), hn, v * p.acc * hv, { ...x, lay: 0.004 });
        }
      }
    },
    // a chord-relative riff string
    // `snap`: optional list of pitch classes; riff notes outside it are nudged onto the scale
    riff(i, text, ch, { tonic, base = 36, v = 0.8, mul = 1, shift = 0, x, gate = 0.85, snap = null, floor = 28 } = {}) {
      if (!text) return;
      for (const p of phrase(text)) {
        let n = riffNote(p, ch, tonic, base);
        if (snap && !snap.includes(((n % 12) + 12) % 12)) n += snap.includes((((n + 1) % 12) + 12) % 12) ? 1 : -1;
        while (n < floor) n += 12; // nothing below a bass guitar's low E
        W.note(i, p.t * mul + shift, Math.max(0.4, p.d * mul * gate), n, v * p.acc, { ...x });
      }
    },
  };
  return W;
}

// Pitch classes a phrase string will sound (optionally with its parallel harmony line) — handed to
// voicing({ avoid }) so the accompaniment can stay clear of the tune.
export function linePcs(text, { scale, base = 60, harm = 0 } = {}) {
  const pcs = new Set();
  if (!text) return [];
  for (const p of phrase(text)) {
    pcs.add((((noteOf(p, 0, scale, base)) % 12) + 12) % 12);
    if (harm) pcs.add((((noteOf({ ...p, deg: p.deg + harm }, 0, scale, base)) % 12) + 12) % 12);
  }
  return [...pcs];
}

// 16-step pattern strings: 'x' = hit, 'X' = accent, 'o' = soft/ghost, '.' = rest.
export function pattern(W, i, text, v = 0.8, x) {
  const s = text.replace(/[\s|]/g, '');
  for (let k = 0; k < s.length; k++) {
    const ch = s[k];
    if (ch === '.') continue;
    const vel = ch === 'X' ? v * 1.2 : ch === 'o' ? v * 0.45 : v;
    W.hit(i, (k * 16) / s.length, vel, x);
  }
}

export { pick, rng32, hash };
