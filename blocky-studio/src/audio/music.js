// Pegtown audio — generative music player.
// Tunes live in tracks.js as chords + melodies + pattern strings; this module turns them into note events bar by bar
// (choosing arrangements, ornaments, answers, fills and approach notes as it goes) and schedules them a short way
// ahead against the AudioContext clock.

import { INSTR, PERC, mtof, mulberry32 } from './synth.js';
import { TRACK_DEFS } from './tracks.js';

// ----------------------------------------------------------------- theory ---

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const mod12 = (n) => ((n % 12) + 12) % 12;

function pcOf(name) {
  let p = PC[name[0]];
  if (name[1] === '#') p += 1;
  else if (name[1] === 'b') p -= 1;
  return mod12(p);
}

export function noteToMidi(n) {
  const m = /^([A-G][#b]?)(-?\d)$/.exec(n);
  if (!m) return null;
  let p = PC[m[1][0]];
  if (m[1][1] === '#') p += 1;
  else if (m[1][1] === 'b') p -= 1;
  return p + 12 * (parseInt(m[2], 10) + 1);
}

const QUAL = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10],
  sus4: [0, 5, 7], sus2: [0, 2, 7], '7sus4': [0, 5, 7, 10], dim: [0, 3, 6], m7b5: [0, 3, 6, 10],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], add9: [0, 4, 7, 14], 9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14], 'maj7#11': [0, 4, 7, 11, 18],
};

export function parseChord(sym, problems) {
  const m = /^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(sym);
  if (!m || !(m[2] in QUAL)) {
    if (problems) problems.push(`unknown chord "${sym}"`);
    return { sym, root: 0, iv: QUAL[''], bass: 0 };
  }
  return { sym, root: pcOf(m[1]), iv: QUAL[m[2]], bass: m[3] ? pcOf(m[3]) : pcOf(m[1]) };
}

function parseMelodyBar(str, problems, where) {
  const notes = [];
  let step = 0;
  if (!str) return notes;
  for (const tok of str.trim().split(/\s+/)) {
    const [n, l] = tok.split('/');
    const len = l ? parseFloat(l) : 2;
    if (n !== '-') {
      const midi = noteToMidi(n);
      if (midi == null) { if (problems) problems.push(`${where}: bad note "${tok}"`); } else notes.push({ step, len, midi });
    }
    step += len;
  }
  if (step !== 16 && problems) problems.push(`${where}: bar adds up to ${step} steps, not 16`);
  return notes;
}

function compile(def) {
  const problems = [];
  const sections = {};
  for (const [name, s] of Object.entries(def.sections)) {
    const bars = [];
    let prev = null;
    s.chords.split('|').forEach((cell, i) => {
      const syms = cell.trim().split(/\s+/).filter(Boolean);
      const chords = syms[0] === '%' && prev ? prev : syms.map((x) => parseChord(x, problems));
      prev = chords;
      bars.push({ chords, mel: parseMelodyBar(s.mel && s.mel[i], problems, `${def.id}.${name} bar ${i + 1}`) });
    });
    if (s.mel && s.mel.length !== bars.length) problems.push(`${def.id}.${name}: ${s.mel.length} melody bars for ${bars.length} chord bars`);
    sections[name] = { name, bars, arrs: s.arrs };
    for (const arr of s.arrs) {
      for (const part of ['bass', 'comp', 'arp', 'perc']) {
        const key = arr[part];
        if (!key || (part === 'arp' && key === 'twinkle')) continue;
        const pat = def.patterns[part] && def.patterns[part][key];
        if (!pat) { problems.push(`${def.id}.${name}: missing ${part} pattern "${key}"`); continue; }
        for (const p of typeof pat === 'string' ? [pat] : Object.values(pat)) {
          if (p.length !== 16) problems.push(`${def.id}: ${part} pattern "${key}" has ${p.length} steps`);
        }
      }
      for (const part of ['lead', 'dbl', 'answer']) {
        if (arr[part] && !INSTR[arr[part][0]]) problems.push(`${def.id}.${name}: unknown instrument "${arr[part][0]}"`);
      }
    }
  }
  for (const [s] of def.form) if (!sections[s]) problems.push(`${def.id}: form names unknown section "${s}"`);
  return { ...def, sections, problems };
}

const COMPILED = new Map();
export function getTrack(id) {
  if (!COMPILED.has(id)) {
    const def = TRACK_DEFS.find((d) => d.id === id);
    if (!def) return null;
    COMPILED.set(id, compile(def));
  }
  return COMPILED.get(id);
}

export const TRACK_LIST = TRACK_DEFS.map((d) => ({ id: d.id, name: d.name }));

/** Notation problems across every track (empty when the data is well-formed). */
export function validateTracks() {
  return TRACK_DEFS.flatMap((d) => getTrack(d.id).problems);
}

const chordAt = (bar, step) => (bar.chords.length > 1 && step >= 8 ? bar.chords[1] : bar.chords[0]);

function voicing(chord, center, tr, n = 4) {
  let iv = chord.iv;
  if (iv.length > n) iv = [iv[0], iv[1], ...iv.slice(iv.length - (n - 2))];
  const lo = center - 6;
  return iv.map((i) => lo + mod12(chord.root + i + tr - lo)).sort((a, b) => a - b);
}

function ladder(chord, base, tr) {
  const pcs = new Set(chord.iv.slice(0, 4).map((i) => mod12(chord.root + i + tr)));
  const out = [];
  for (let m = base; out.length < 12 && m < base + 60; m++) if (pcs.has(mod12(m))) out.push(m);
  return out;
}

// ------------------------------------------------------------------ player ---

const PARTS = ['lead', 'dbl', 'comp', 'arp', 'bass', 'perc', 'pad'];
const MIX = { lead: 1.0, dbl: 0.9, comp: 0.55, arp: 0.6, bass: 1.0, perc: 0.95, pad: 0.8 };
const PAN = { lead: 0, dbl: 0.18, comp: -0.28, arp: 0.3, bass: 0, perc: 0.08, pad: 0 };
const REV = { lead: 0.2, dbl: 0.32, comp: 0.14, arp: 0.26, bass: 0.02, perc: 0.1, pad: 0.3 };
const FILLS = ['w.l.wwll', 'ww.ll.ws', 'w.w.llss', '..w.l.ww', 'wlw.wwls', 's.s.ssww'];
const VEL = { X: 1, x: 0.7, o: 0.36 };
const STAB = { damp: 0.28 }; // comping chords are muted short so they never smear

export class TrackPlayer {
  constructor(E, mix, def, { seed = 1, startTime = 0, fadeIn = 0.05, formIdx = 0, startBar = 0 } = {}) {
    this.E = E;
    this.ctx = E.ctx;
    this.def = def;
    this.rng = mulberry32(seed);
    this.stepDur = 60 / def.bpm / 4;
    this.barDur = this.stepDur * 16;
    this.form = def.form.map(([s, v, tr]) => ({ s, v: v || 0, tr: tr || 0 }));
    this.formIdx = Math.min(formIdx, this.form.length - 1);
    this.pass = 0;
    this.barInSec = 0;
    this.barCount = 0;
    this.nextBarTime = startTime;
    this.startTime = startTime;
    this.queue = [];
    this.qi = 0;
    this.ended = false;
    this.endTime = Infinity;
    this.stopAt = Infinity;
    this.dropped = 0;
    this.log = [];
    this.lastLeadEnd = -1;
    this.lastLeadF = 0;
    this._buildBuses(mix, startTime, fadeIn);
    this._enterSection();
    this.barInSec = Math.min(startBar, this.sec.bars.length - 1);
  }

  _buildBuses(mix, t0, fadeIn) {
    const ctx = this.ctx;
    const def = this.def;
    const lvl = def.gain == null ? 1 : def.gain;
    this.level = lvl;
    this.out = ctx.createGain();
    this.outW = ctx.createGain();
    for (const g of [this.out, this.outW]) {
      g.gain.setValueAtTime(0, Math.max(0, t0 - 0.01));
      g.gain.linearRampToValueAtTime(lvl, t0 + fadeIn);
    }
    this.out.connect(mix.musicIn);
    this.outW.connect(mix.musicWet);
    this.bus = {};
    this.nodes = [this.out, this.outW];
    for (const p of PARTS) {
      const g = ctx.createGain();
      g.gain.value = (def.mix && def.mix[p] != null ? def.mix[p] : MIX[p]);
      const pan = ctx.createStereoPanner();
      pan.pan.value = def.pan && def.pan[p] != null ? def.pan[p] : PAN[p];
      const send = ctx.createGain();
      send.gain.value = def.rev && def.rev[p] != null ? def.rev[p] : REV[p];
      g.connect(pan);
      pan.connect(this.out);
      g.connect(send);
      send.connect(this.outW);
      this.bus[p] = g;
      this.nodes.push(g, pan, send);
    }
    if (def.delay) {
      const d = ctx.createDelay(2);
      d.delayTime.value = (60 / def.bpm) * def.delay.beats;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = def.delay.lp || 2600;
      const fb = ctx.createGain();
      fb.gain.value = def.delay.fb;
      const pan = ctx.createStereoPanner();
      pan.pan.value = -0.3;
      d.connect(lp);
      lp.connect(fb);
      fb.connect(d);
      lp.connect(pan);
      pan.connect(this.out);
      const wet = ctx.createGain();
      wet.gain.value = 0.3;
      lp.connect(wet);
      wet.connect(this.outW);
      this.nodes.push(d, lp, fb, pan, wet);
      for (const p of def.delay.parts) {
        const s = ctx.createGain();
        s.gain.value = def.delay.mix;
        this.bus[p].connect(s);
        s.connect(d);
        this.nodes.push(s);
      }
    }
  }

  /** Fade out and stop planning new notes after the fade. */
  fadeOut(t, dur = 0.8) {
    for (const g of [this.out, this.outW]) {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(this.level, t);
      g.gain.linearRampToValueAtTime(0, t + dur);
    }
    this.stopAt = t + dur;
  }

  dispose() {
    for (const n of this.nodes) { try { n.disconnect(); } catch (e) { /* ok */ } }
    this.nodes = [];
    this.queue = [];
    this.ended = true;
  }

  /** True once a non-looping track has played out, or a stopped one has finished fading. */
  finished(now) {
    if (now > this.stopAt + 0.1) return true;
    return this.ended && now > this.endTime + (this.def.tail || 2);
  }

  info() {
    return {
      id: this.def.id, section: this.sec.name, variation: this.fe.v, transpose: this.tr,
      bar: this.barInSec, barCount: this.barCount, pass: this.pass,
    };
  }

  // ---- position ------------------------------------------------------------

  _enterSection() {
    const fe = this.form[this.formIdx];
    this.fe = fe;
    this.sec = this.def.sections[fe.s];
    this.arr = this.sec.arrs[fe.v % this.sec.arrs.length];
    this.tr = fe.tr;
    this.barInSec = 0;
  }

  _advance() {
    this.barInSec++;
    if (this.barInSec < this.sec.bars.length) return;
    this.formIdx++;
    if (this.formIdx >= this.form.length) {
      if (this.def.loop === false) {
        this.ended = true;
        this.endTime = this.nextBarTime;
        return;
      }
      this.pass++;
      this.formIdx = this.def.loopFrom || 0;
      // later passes: same tune, freshly dealt arrangements
      for (let i = this.formIdx; i < this.form.length; i++) {
        const fe = this.form[i];
        const n = this.def.sections[fe.s].arrs.length;
        if (n > 1) {
          let v = Math.floor(this.rng() * n);
          if (v === fe.v) v = (v + 1) % n;
          fe.v = v;
        }
      }
    }
    this._enterSection();
  }

  _peekNext() {
    if (this.barInSec + 1 < this.sec.bars.length) return { bar: this.sec.bars[this.barInSec + 1], tr: this.tr };
    let fi = this.formIdx + 1;
    if (fi >= this.form.length) {
      if (this.def.loop === false) return null;
      fi = this.def.loopFrom || 0;
    }
    const fe = this.form[fi];
    return { bar: this.def.sections[fe.s].bars[0], tr: fe.tr };
  }

  stepTime(step) {
    const s = this.def.swing;
    if (!s || s === 0.5 || step < 0) return step * this.stepDur;
    const beat = Math.floor(step / 4);
    const x = step / 4 - beat;
    const w = x < 0.5 ? x * 2 * s : s + (x - 0.5) * 2 * (1 - s);
    return (beat + w) * 4 * this.stepDur;
  }

  scaleStep(midi, n) {
    const scale = this.def.scale;
    let m = midi;
    const dir = n < 0 ? -1 : 1;
    for (let k = Math.abs(n); k > 0; ) {
      m += dir;
      if (scale.includes(mod12(m))) k--;
    }
    return m;
  }

  bassNote(pc) {
    const low = this.def.bassLow || 40;
    let m = 36 + mod12(pc);
    while (m < low) m += 12;
    return m;
  }

  // ---- scheduling ----------------------------------------------------------

  /** Create audio nodes for every planned event that starts before `limit` (seconds, context time). */
  scheduleUntil(limit) {
    const now = this.ctx.currentTime;
    const lim = Math.min(limit, this.stopAt);
    // after a long stall, hop over whole bars that are already in the past
    while (!this.ended && this.qi >= this.queue.length && this.nextBarTime + this.barDur < now) {
      this.nextBarTime += this.barDur;
      this.barCount++;
      this._advance();
    }
    for (;;) {
      if (this.qi >= this.queue.length) {
        if (this.ended || this.nextBarTime >= lim) break;
        this._planBar();
        continue;
      }
      const ev = this.queue[this.qi];
      if (ev.t >= lim) break;
      this.qi++;
      if (ev.t < now + 0.004) {
        if (ev.t < now - 0.05) { this.dropped++; continue; }
        ev.t = now + 0.004;
      }
      if (ev.perc) PERC[ev.perc](this.E, this.bus.perc, ev.t, ev.v);
      else INSTR[ev.inst](this.E, this.bus[ev.bus], ev.t, ev.f, ev.v, ev.d, ev.x);
    }
  }

  _planBar() {
    const sec = this.sec;
    const arr = this.arr;
    const bi = this.barInSec;
    const bar = sec.bars[bi];
    const C = {
      t0: this.nextBarTime, bi, bar, arr, tr: this.tr, ev: [],
      nBars: sec.bars.length, last: bi === sec.bars.length - 1, next: this._peekNext(),
    };
    const on = (part) => arr[part] && !(arr.from && arr.from[part] > bi);
    if (on('lead') && bar.mel.length) this._lead(C);
    if (on('bass')) this._bass(C);
    if (on('comp')) this._comp(C);
    if (on('arp')) this._arp(C);
    if (on('pad')) this._pad(C);
    if (on('perc')) this._perc(C);
    C.ev.sort((a, b) => a.t - b.t);
    this.queue = C.ev;
    this.qi = 0;
    this.log.push({ bar: this.barCount, bi, t: C.t0, section: sec.name, v: this.fe.v, tr: this.tr, pass: this.pass, events: C.ev.length });
    if (this.log.length > 400) this.log.shift();
    this.nextBarTime = C.t0 + this.barDur;
    this.barCount++;
    this._advance();
  }

  _add(C, bus, inst, step, midi, v, len, x, loose) {
    const jitter = loose ? (this.rng() - 0.5) * 0.008 : 0;
    C.ev.push({ t: C.t0 + this.stepTime(step) + jitter, bus, inst, f: mtof(midi), v, d: len * this.stepDur, x });
  }

  // ---- parts ---------------------------------------------------------------

  _vary(notes, level, C) {
    const rng = this.rng;
    const out = [];
    for (const n of notes) {
      if (level >= 2 && n.len === 4 && n.step % 4 === 0 && rng() < 0.28) {
        // quarter → two eighths with a neighbour tone
        out.push({ step: n.step, len: 2, midi: n.midi });
        out.push({ step: n.step + 2, len: 2, midi: this.scaleStep(n.midi, rng() < 0.6 ? 1 : -1), v: 0.7 });
        continue;
      }
      out.push(n);
      if (n.len >= 4 && n.step > 0 && rng() < 0.26) {
        out.push({ step: n.step - 0.45, len: 0.45, midi: this.scaleStep(n.midi, 1), v: 0.5 }); // grace note
      }
      if (level >= 2 && n.len >= 8 && rng() < 0.45) {
        out.push({ step: n.step + n.len / 2, len: n.len / 2, midi: n.midi, v: 0.55 }); // re-strike a long note
      }
    }
    // pickup run into the next bar when this one ends with breathing room
    const last = notes[notes.length - 1];
    const end = last ? last.step + last.len : 0;
    const nextMel = C.next && C.next.bar.mel[0];
    if (16 - end >= 4 && nextMel && nextMel.step === 0 && rng() < 0.5) {
      const target = nextMel.midi + (C.next.tr - C.tr);
      if (this.def.bpm >= 96) {
        out.push({ step: 14, len: 1, midi: this.scaleStep(target, -2), v: 0.55 });
        out.push({ step: 15, len: 1, midi: this.scaleStep(target, -1), v: 0.62 });
      } else {
        out.push({ step: 14, len: 2, midi: this.scaleStep(target, -1), v: 0.55 });
      }
    }
    return out;
  }

  _lead(C) {
    const { arr, bar, tr } = C;
    const rng = this.rng;
    const [inst, oct = 0, lv = 1] = arr.lead;
    const notes = arr.var ? this._vary(bar.mel, arr.var, C) : bar.mel;
    for (const n of notes) {
      let v = n.v;
      if (v == null) {
        v = n.step === 0 ? 1 : n.step % 8 === 0 ? 0.94 : n.step % 4 === 0 ? 0.88 : 0.8;
        if (n.len >= 6) v += 0.04;
      }
      v *= 0.84 + rng() * 0.08;
      const m = n.midi + tr + oct;
      let x;
      if (inst === 'ghost') {
        const t = C.t0 + this.stepTime(n.step);
        if (this.lastLeadF && t - this.lastLeadEnd < 0.25) x = { from: this.lastLeadF };
        this.lastLeadF = mtof(m);
        this.lastLeadEnd = t + n.len * this.stepDur;
      }
      this._add(C, 'lead', inst, n.step, m, v * lv, n.len, x, true);
      if (arr.dbl) {
        const [di, doct = 0, dv = 0.45] = arr.dbl;
        this._add(C, 'dbl', di, n.step, n.midi + tr + doct, v * dv, n.len, undefined, true);
      }
    }
    if (arr.answer) this._answer(C);
  }

  _answer(C) {
    const { arr, bar, tr } = C;
    const rng = this.rng;
    if (rng() > 0.72) return;
    let cursor = 0;
    let gap = null;
    for (const n of bar.mel) {
      if (n.step - cursor >= 4) gap = [cursor, n.step];
      cursor = Math.max(cursor, n.step + n.len);
    }
    if (16 - cursor >= 4) gap = [cursor, 16];
    if (!gap) return;
    const [inst, oct = 0, lv = 0.5] = arr.answer;
    const lad = ladder(chordAt(bar, gap[0]), 74 + oct, tr);
    const count = Math.min(3, Math.floor((gap[1] - gap[0]) / 2));
    const up = rng() < 0.6;
    let idx = up ? Math.floor(rng() * 2) : 3 + Math.floor(rng() * 2);
    const start = gap[1] - gap[0] > count * 2 ? gap[0] + 2 : gap[0];
    for (let i = 0; i < count; i++) {
      this._add(C, 'dbl', inst, start + i * 2, lad[Math.max(0, Math.min(lad.length - 1, idx))], lv * (0.8 + 0.1 * i), 2, undefined, true);
      idx += up ? 1 : -1;
    }
  }

  _bass(C) {
    const { arr, bar, tr } = C;
    const def = this.def;
    const pat = def.patterns.bass[arr.bass];
    const inst = def.inst.bass || 'bass';
    const stac = def.bassStac || 0.85;
    const low = def.bassLow || 40;
    for (let s = 0; s < 16; s++) {
      const ch = pat[s];
      if (ch === '.' || ch === '-') continue;
      let len = 1;
      while (s + len < 16 && pat[s + len] === '-') len++;
      const chord = chordAt(bar, s);
      const base = this.bassNote(chord.bass + tr);
      const root = this.bassNote(chord.root + tr);
      let m = base;
      if (ch === '8') m = base + 12;
      else if (ch === '5') { m = root + chord.iv[2]; if (m > low + 14) m -= 12; }
      else if (ch === '3') { m = root + chord.iv[1]; if (m > low + 14) m -= 12; }
      else if (ch === '7') { m = root + (chord.iv[3] || chord.iv[2]); if (m > low + 14) m -= 12; }
      else if (ch === 'a') {
        const nx = C.next ? this.bassNote(chordAt(C.next.bar, 0).bass + C.next.tr) : base;
        if (nx === base) m = base + 7 > low + 14 ? base - 5 : base + 7;
        else m = this.scaleStep(nx - tr, nx > base ? -1 : 1) + tr;
      }
      const v = s === 0 ? 1 : s % 4 === 0 ? 0.88 : 0.78;
      const dur = Math.max(0.5, len * stac);
      this._add(C, 'bass', inst, s, m, v, dur, inst === 'bass' ? undefined : { damp: Math.max(0.16, dur * this.stepDur * 2.2) });
    }
  }

  _comp(C) {
    const { arr, bar, tr } = C;
    const def = this.def;
    const pat = def.patterns.comp[arr.comp];
    const inst = arr.compInst || def.inst.comp;
    for (let s = 0; s < 16; s++) {
      const ch = pat[s];
      if (ch === '.' || ch === '-') continue;
      const notes = voicing(chordAt(bar, s), def.compCenter || 62, tr);
      if (ch === 'r') {
        const gap = 0.032 / this.stepDur; // rolled upward, ~32 ms per note
        notes.forEach((m, i) => this._add(C, 'comp', inst, s + i * gap, m, 0.6 + i * 0.06, 4));
      } else {
        const v = VEL[ch] || 0.7;
        notes.forEach((m, i) => this._add(C, 'comp', inst, s, m, v * (i === notes.length - 1 ? 0.8 : 0.66), 2, STAB, true));
      }
    }
  }

  _arp(C) {
    const { arr, bar, tr } = C;
    const def = this.def;
    const rng = this.rng;
    const inst = arr.arpInst || def.inst.arp;
    const base = def.arpBase || 60;
    if (arr.arp === 'twinkle') {
      const used = new Set();
      const n = 2 + Math.floor(rng() * 3);
      for (let i = 0; i < n; i++) {
        const s = Math.floor(rng() * 8) * 2;
        if (used.has(s)) continue;
        used.add(s);
        const lad = ladder(chordAt(bar, s), base + 12, tr);
        this._add(C, 'arp', inst, s, lad[1 + Math.floor(rng() * 6)], 0.4 + rng() * 0.3, 4, undefined, true);
      }
      return;
    }
    const pat = def.patterns.arp[arr.arp];
    let lad = null;
    let ladChord = null;
    for (let s = 0; s < 16; s++) {
      const ch = pat[s];
      if (ch === '.') continue;
      const chord = chordAt(bar, s);
      if (chord !== ladChord) { lad = ladder(chord, base, tr); ladChord = chord; }
      const idx = Math.min(lad.length - 1, parseInt(ch, 10) || 0);
      const v = (s % 4 === 0 ? 0.74 : 0.6) * (0.9 + rng() * 0.2);
      this._add(C, 'arp', inst, s, lad[idx], v, 2, undefined, true);
    }
  }

  _pad(C) {
    const { bar, tr } = C;
    const n = bar.chords.length;
    const span = 16 / n;
    bar.chords.forEach((chord, i) => {
      const freqs = voicing(chord, this.def.padCenter || 58, tr).map(mtof);
      C.ev.push({ t: C.t0 + this.stepTime(i * span), bus: 'pad', inst: 'pad', f: freqs, v: 0.9, d: span * this.stepDur * 1.02 });
    });
  }

  _perc(C) {
    const { arr } = C;
    const rng = this.rng;
    const kit = this.def.patterns.perc[arr.perc];
    const fill = arr.fill && C.last;
    for (const key in kit) {
      const pat = kit[key];
      for (let s = 0; s < 16; s++) {
        const ch = pat[s];
        if (ch === '.') continue;
        if (fill && s >= 8 && key !== 'k') continue;
        let v = (VEL[ch] || 0.7) * (0.88 + rng() * 0.2);
        if (key === 'h' && s % 4 === 0) v *= 0.8; // let the off-beats lift
        C.ev.push({ t: C.t0 + this.stepTime(s), bus: 'perc', perc: key, v });
      }
    }
    if (fill) {
      const f = FILLS[Math.floor(rng() * FILLS.length)];
      for (let i = 0; i < 8; i++) {
        if (f[i] === '.') continue;
        C.ev.push({ t: C.t0 + this.stepTime(8 + i), bus: 'perc', perc: f[i], v: 0.5 + i * 0.07 });
      }
    }
  }
}
