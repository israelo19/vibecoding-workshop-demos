// Passed Down — kitchen radio: notation and arranging helpers shared by the tunes. RB-MUSIC.
// Pure JS (no Web Audio) so the tunes can be checked in Node.
//
// A mood is { id, name, bpm, swing, gain, make(rng) } where make() returns a generator of bars:
//   { beats, events: [ { b, d, v, n, vel, … } | { b, p, vel } ] }
// b = beat offset in the bar, d = length in beats, v = voice name (radio-synth VOICES), n = MIDI
// note, p = percussion kind, ms = extra offset in milliseconds (strums, grace notes, glissandi),
// bend / vib / trem = pitch and tremolo gestures (see radio-synth tone()).

export const PROBLEMS = [];     // filled if a tune fails its own sanity checks (read by the tests)

// ── notation helpers ───────────────────────────────────────────────────────────────────────────
export const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export function pitch(s) {
  const m = /^([a-g])([#b]?)(\d)$/.exec(s);
  if (!m) { PROBLEMS.push('bad pitch ' + s); return 60; }
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

// "c5:1.5 a4:.5 f4 | a4:2 c5"  → bars of { b, d, n, f }.  '-' is a rest, 'e5+c5' sounds together,
// trailing flags: ~ (tremolo / vibrato), ^ (bend up into the note), ! (accent), . (short)
export function mel(src) {
  return src.split('|').map((barSrc) => {
    const out = []; let b = 0;
    for (const tok of barSrc.trim().split(/\s+/)) {
      if (!tok) continue;
      const m = /^((?:[a-g][#b]?\d)(?:\+[a-g][#b]?\d)*|-)(?::([\d.]+))?([~^!.]*)$/.exec(tok);
      if (!m) { PROBLEMS.push('bad melody token "' + tok + '"'); continue; }
      const d = m[2] ? parseFloat(m[2]) : 1;
      if (m[1] !== '-') for (const p of m[1].split('+')) out.push({ b, d, n: pitch(p), f: m[3] || '' });
      b += d;
    }
    out.len = Math.round(b * 1000) / 1000;
    return out;
  });
}

export const QUAL = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 6: [0, 4, 7, 9],
  m6: [0, 3, 7, 9], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], sus: [0, 5, 7], '7sus': [0, 5, 7, 10],
  9: [0, 4, 7, 10, 14], maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], add9: [0, 4, 7, 14], aug: [0, 4, 8],
  5: [0, 7], 69: [0, 4, 7, 9, 14], '7b9': [0, 4, 7, 10, 13], 13: [0, 4, 7, 10, 21],
};
export function chord(name) {
  const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(name);
  if (!m || !QUAL[m[3]]) { PROBLEMS.push('bad chord ' + name); return chord('C'); }
  const pc = (l, a) => (PC[l.toLowerCase()] + (a === '#' ? 1 : a === 'b' ? 11 : 0)) % 12;
  const root = pc(m[1], m[2]), ivs = QUAL[m[3]];
  const third = ivs.find((i) => i === 3 || i === 4);
  const sev = ivs.find((i) => i === 10 || i === 11 || i === 9);
  return {
    name, root, bass: m[4] ? pc(m[4], m[5]) : root, ivs,
    pcs: ivs.map((i) => (root + i) % 12),
    third: third != null ? (root + third) % 12 : (root + ivs[1]) % 12,
    seventh: sev != null ? (root + sev) % 12 : null,
    fifth: (root + (ivs.includes(6) ? 6 : ivs.includes(8) ? 8 : 7)) % 12,
    minor: ivs.includes(3),
  };
}
// "F | Gm7:2,C7:1 | …" → bars of [{ b, c }]
export function chords(src, beats) {
  return src.split('|').map((barSrc) => {
    const parts = barSrc.trim().split(',').map((s) => s.trim()).filter(Boolean);
    let b = 0; const out = [];
    for (const p of parts) {
      const [nm, len] = p.split(':');
      out.push({ b, c: chord(nm) });
      b += len ? parseFloat(len) : beats / parts.length;
    }
    return out;
  });
}
export function section(beats, melSrc, chSrc, name) {
  const m = mel(melSrc), c = chords(chSrc, beats);
  if (m.length !== c.length) PROBLEMS.push(`${name}: ${m.length} melody bars vs ${c.length} chord bars`);
  m.forEach((bar, i) => { if (bar.len !== beats) PROBLEMS.push(`${name}: bar ${i + 1} has ${bar.len} beats, wants ${beats}`); });
  return { name, beats, mel: m, ch: c, n: Math.min(m.length, c.length) };
}

export const chordAt = (bar, b) => { let c = bar[0].c; for (const x of bar) if (x.b <= b + 1e-6) c = x.c; return c; };
export const pcOf = (n) => ((Math.round(n) % 12) + 12) % 12;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];
export const chance = (rng, p) => rng() < p;

// all chord tones in [lo, hi]
export function tones(c, lo, hi) {
  const out = [];
  for (let n = lo; n <= hi; n++) if (c.pcs.includes(pcOf(n))) out.push(n);
  return out;
}
// lowest note ≥ lo with the given pitch class
export const above = (pc, lo) => { let n = lo; while (pcOf(n) !== pc) n++; return n; };
export const nearest = (pc, target) => { const a = above(pc, Math.round(target) - 6); return a; };
export const bassNote = (c, lo) => above(c.bass, lo);
// a close three/four-note voicing in [lo, hi] that keeps the third and seventh
export function voicing(c, lo, hi, n = 3) {
  const want = [c.third, c.seventh, c.fifth, c.root].filter((x) => x != null);
  for (const p of c.pcs) if (!want.includes(p)) want.push(p);
  const mid = (lo + hi) / 2, out = [];
  for (const p of want) {
    if (out.length >= n) break;
    let best = null, bd = 99;
    for (let m = lo; m <= hi; m++) if (pcOf(m) === p && !out.includes(m)) { const d = Math.abs(m - mid - 0.1); if (d < bd) { bd = d; best = m; } }
    if (best != null) out.push(best);
  }
  return out.sort((a, b) => a - b);
}

export const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], HMIN = [0, 2, 3, 5, 7, 8, 11];
export const PENT = [0, 2, 4, 7, 9];
export function mkScale(root, ivs) {
  const pcs = ivs.map((i) => (root + i) % 12), list = [];
  for (let m = 24; m < 108; m++) if (pcs.includes(m % 12)) list.push(m);
  const idx = (m) => { let best = 0, bd = 99; for (let i = 0; i < list.length; i++) { const d = Math.abs(list[i] - m); if (d < bd) { bd = d; best = i; } } return best; };
  return { pcs, list, idx, has: (m) => pcs.includes(pcOf(m)), step: (m, k) => list[clamp(idx(m) + k, 0, list.length - 1)] };
}

// ── arranging helpers ──────────────────────────────────────────────────────────────────────────
export function strum(out, b, notes, v, vel, d, ms = 12, up = false, extra) {
  const ns = up ? notes.slice().reverse() : notes;
  ns.forEach((n, k) => out.push({ b, d, v, n, vel: vel * (1 - k * 0.05), ms: k * ms, ringK: 0.5, ...(extra || {}) }));
}

// write a melody bar for a voice. o: vel, tr (transpose), legato, ms, trem (voice used for '~' notes),
// vib (vibrato for '~' notes, or for every note of at least vibLong beats), bendUp (for '^' notes)
export function lead(out, bar, v, o = {}) {
  const base = o.vel == null ? 0.62 : o.vel;
  for (const e of bar) {
    const n = e.n + (o.tr || 0);
    let vel = base * (e.b === 0 ? 1.06 : 1) * (1 + (n - 67) * 0.005);
    if (e.f.includes('!')) vel *= 1.15;
    if (e.grace) { out.push({ b: e.b, ms: -62 + (o.ms || 0), d: 0.14, v, n, vel: vel * 0.5, ringK: 0.2 }); continue; }
    if (e.soft) vel *= 0.82;
    let d = e.d * (o.legato == null ? 0.96 : o.legato);
    if (e.f.includes('.')) d = Math.min(d, 0.3);
    const ev = { b: e.b, d, v, n, vel, ms: o.ms || 0, role: 'lead' };
    if (e.f.includes('~') && o.trem && e.d >= (o.tremMin || 1)) { ev.v = o.trem; ev.vel = vel * 0.92; }
    if (o.vib && (e.f.includes('~') || (o.vibLong && e.d >= o.vibLong))) ev.vib = o.vib;
    if (e.f.includes('^') && o.bendUp) ev.bend = o.bendUp;
    out.push(ev);
  }
}

// light decoration of a single-line melody bar: passing eighths and grace notes
export function ornament(bar, sc, rng, p) {
  const out = [];
  for (let k = 0; k < bar.length; k++) {
    const e = bar[k], nx = bar[k + 1];
    if (nx && nx.b > e.b && e.d >= 1 && e.d <= 2 && rng() < p * 0.4) {
      const gap = nx.n - e.n; let pn = null;
      if (Math.abs(gap) >= 3 && Math.abs(gap) <= 5) pn = sc.step(e.n, gap > 0 ? 1 : -1);
      else if (gap === 0) pn = sc.step(e.n, 1);
      if (pn != null && sc.has(pn)) {
        out.push({ ...e, d: e.d - 0.5 });
        out.push({ b: e.b + e.d - 0.5, d: 0.5, n: pn, f: '', soft: 1 });
        continue;
      }
    }
    if (e.d >= 1.5 && sc.has(e.n) && rng() < p * 0.3) out.push({ b: e.b, d: 0.12, n: sc.step(e.n, 1), f: '', grace: 1 });
    out.push(e);
  }
  out.len = bar.len;
  return out;
}

// a small improvised bar: starts on a chord tone near where the last one ended, then walks the scale
export function noodle(rng, sc, c, st, rhythms, lo, hi) {
  const r = pick(rng, rhythms), out = [];
  let b = 0;
  r.forEach((d, k) => {
    if (d < 0) { b -= d; return; }
    let n;
    if (k === 0 || st.n == null) {
      const ct = tones(c, lo, hi).filter((x) => sc.has(x));
      const near = ct.length ? ct.reduce((a, x) => (Math.abs(x - (st.n || (lo + hi) / 2)) < Math.abs(a - (st.n || (lo + hi) / 2)) ? x : a), ct[0]) : (lo + hi) >> 1;
      n = near;
      if (st.n != null && n === st.n && ct.length > 1) n = pick(rng, ct.filter((x) => Math.abs(x - st.n) <= 7 && x !== st.n).concat([n]));
    } else {
      const dir = st.n > hi - 3 ? -1 : st.n < lo + 3 ? 1 : (rng() < 0.5 + (st.dir || 0) * 0.2 ? 1 : -1);
      n = sc.step(st.n, dir * (rng() < 0.75 ? 1 : 2)); st.dir = dir;
    }
    n = clamp(n, lo, hi); st.n = n;
    out.push({ b, d, n, f: '' }); b += d;
  });
  return out;
}


// the note a singer's friend would add under a melody note: a third or sixth below, on the chord
export function harm(n, c, sc, pref = 'third') {
  if (c && c.pcs.includes(pcOf(n))) {
    const ivs = pref === 'sixth' ? [8, 9, 3, 4] : [3, 4, 8, 9];
    for (const iv of ivs) if (c.pcs.includes(pcOf(n - iv))) return n - iv;
  }
  let h = sc.step(n, pref === 'sixth' ? -5 : -2);
  // never sit a semitone above a chord tone (the "avoid" note) — settle onto the chord tone instead
  if (c && !c.pcs.includes(pcOf(h)) && c.pcs.includes(pcOf(h - 1))) h -= 1;
  return h;
}
export function harmBar(bar, chBar, sc, pref) {
  const out = bar.filter((e) => !e.grace).map((e) => ({ ...e, n: harm(e.n, chordAt(chBar, e.b), sc, pref) }));
  out.len = bar.len;
  return out;
}
export function transpose(bar, semis) { const out = bar.map((e) => ({ ...e, n: e.n + semis })); out.len = bar.len; return out; }

// a quick run across the strings that lands on `target` at beat b (zither glissando)
export function gliss(out, b, target, sc, v, o = {}) {
  const k = o.k || 7, up = o.up !== false, stepMs = o.stepMs || 42, vel = o.vel || 0.3;
  for (let i = k; i >= 1; i--) {
    const n = sc.step(target, up ? -i : i);
    if (n > 93 || n < 43) continue;
    out.push({ b, ms: -i * stepMs + (o.ms || 0), d: 0.3, v, n, vel: vel * (0.55 + 0.45 * (k - i) / k), ringK: 0.45 });
  }
}
export const SCALES = { MAJ, MIN, HMIN, PENT };
