// Marlow Bay radio — station manager.
// Each station is a deterministic composer: compose(barInfo) returns the events of any bar of its endless
// broadcast. Musical time is derived from the audio clock, so an un-tuned station costs nothing yet is
// exactly where it should be when you come back to it. A look-ahead scheduler turns events into voices.

import { gain, filter, noise, osc, chain, rng32 } from '../core.js';
import { barInfo } from './compose.js';
import pawpaw from './st-pawpaw.js';
import tapedeck from './st-tapedeck.js';
import lowtide from './st-lowtide.js';
import marisol from './st-marisol.js';
import nightferry from './st-nightferry.js';
import stillwater from './st-stillwater.js';

export const STATIONS = [pawpaw, tapedeck, lowtide, marisol, nightferry, stillwater];
export const stationById = (id) => STATIONS.find((s) => s.id === id) || null;

const LOOKAHEAD = 0.45; // generous: the game loop can hitch for a few hundred ms while the city streams in

// The events of one bar, sorted, with times in beats from the bar line.
export function composeBar(station, bar) {
  const c = barInfo(station, bar);
  const evs = station.compose(c) || [];
  evs.sort((a, b) => a.t - b.t);
  return evs;
}

// Fire every event whose time falls in [t0, t1). `origin` is the context time of bar 0.
export function dispatch(station, kit, cache, t0, t1, origin) {
  const spb = 60 / station.bpm;
  const barLen = spb * (station.beats || 4);
  const first = Math.max(0, Math.floor((t0 - origin) / barLen) - 1);
  const last = Math.floor((t1 - origin) / barLen) + 1;
  for (let b = first; b <= last; b++) {
    let evs = cache.get(b);
    if (!evs) {
      evs = composeBar(station, b);
      cache.set(b, evs);
      if (cache.size > 8) for (const k of cache.keys()) { if (k < b - 3) cache.delete(k); }
    }
    const bs = origin + b * barLen;
    for (const ev of evs) {
      const at = bs + ev.t * spb + (ev.o || 0);
      if (at < t0 || at >= t1) continue;
      if (station.solo && !station.solo.includes(ev.i)) continue; // mixing aid: audition stems
      kit.play(ev, Math.max(at, 0), spb);
    }
  }
}
// When tuning in mid-bar, pick up the long notes that are already sounding (pads, held chords).
function catchUp(station, kit, cache, t0, origin) {
  const spb = 60 / station.bpm;
  const barLen = spb * (station.beats || 4);
  const b = Math.floor((t0 - origin) / barLen);
  for (const bar of [b - 1, b]) {
    if (bar < 0) continue;
    const evs = cache.get(bar) || composeBar(station, bar);
    cache.set(bar, evs);
    const bs = origin + bar * barLen;
    for (const ev of evs) {
      if (!ev.s || !ev.d) continue;
      const at = bs + ev.t * spb;
      const end = at + ev.d * spb;
      if (at < t0 && end > t0 + 0.5) kit.play({ ...ev, d: (end - t0) / spb, v: ev.v * 0.9 }, t0, spb);
    }
  }
}

// Short burst of between-stations static: swept band noise, crackle and a heterodyne whistle.
export function tuningStatic(ctx, out, t, dur = 0.5, level = 1, rnd = Math.random) {
  const g = gain(ctx, 0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.11 * level, t + 0.05);
  g.gain.setValueAtTime(0.11 * level, t + dur * 0.55);
  g.gain.linearRampToValueAtTime(0, t + dur);
  const end = t + dur + 0.05;
  const bp = filter(ctx, 'bandpass', 900, 0.7);
  const f0 = 700 + rnd() * 2500;
  bp.frequency.setValueAtTime(f0, t);
  bp.frequency.exponentialRampToValueAtTime(600 + rnd() * 3000, t + dur * 0.5);
  bp.frequency.exponentialRampToValueAtTime(900 + rnd() * 2000, t + dur);
  chain(noise(ctx, t, end, 'white'), bp, g);
  // crackle: noise chopped by a fast random-ish square
  const chop = gain(ctx, 0.5);
  chain(osc(ctx, 'square', 31 + rnd() * 40, t, end), gain(ctx, 0.5)).connect(chop.gain);
  chain(noise(ctx, t, end, 'white'), filter(ctx, 'highpass', 3000, 0.7), chop, gain(ctx, 0.35), g);
  const wh = osc(ctx, 'sine', 2600 + rnd() * 1500, t, end);
  wh.frequency.exponentialRampToValueAtTime(500 + rnd() * 600, t + dur);
  chain(wh, gain(ctx, 0.08), g);
  g.connect(out);
  return end;
}

export function createRadio(sh) {
  // sh: { ctx, out } — null until the audio is unlocked
  const stations = STATIONS.map((s) => ({ id: s.id, name: s.name, genre: s.genre }));
  const rnd = rng32((Date.now() & 0xffffff) ^ 0x5eed);
  // how far into its broadcast each station already is when the audio clock starts
  const offsets = STATIONS.map((s) => {
    const barLen = (60 / s.bpm) * (s.beats || 4);
    return (4 + Math.floor(rnd() * s.form.bars * 3)) * barLen + rnd() * barLen;
  });
  let index = -1;
  let live = null; // { st, kit, g, cache, cursor, origin }
  let staticUntil = 0;

  function retire(l, now, fade = 0.22) {
    l.g.gain.cancelScheduledValues(now);
    l.g.gain.setTargetAtTime(0, now, fade / 3);
    const ctx = sh.ctx;
    setTimeout(() => {
      l.kit.dispose(ctx.currentTime + 0.05);
      setTimeout(() => { try { l.g.disconnect(); } catch { /* gone */ } }, 400);
    }, 2600);
  }
  function startLive(i, now, withStatic) {
    const ctx = sh.ctx;
    const st = STATIONS[i];
    const g = gain(ctx, 0);
    g.connect(sh.out);
    const begin = now + (withStatic ? 0.22 : 0.03);
    const kit = st.build(ctx, g, now);
    g.gain.setValueAtTime(0, begin);
    g.gain.linearRampToValueAtTime(1, begin + (withStatic ? 0.4 : 0.15));
    const origin = -offsets[i]; // context time of bar 0 (the context clock starts at 0)
    live = { st, kit, g, cache: new Map(), cursor: begin, origin, i };
    catchUp(st, kit, live.cache, begin, origin);
  }
  function apply(prevIndex) {
    const ctx = sh.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (live) { retire(live, now); live = null; }
    const changing = prevIndex !== index;
    if (changing && now > staticUntil - 0.25) {
      const dur = index < 0 ? 0.22 : 0.55;
      staticUntil = tuningStatic(ctx, sh.out, now + 0.01, dur, index < 0 ? 0.6 : 1, rnd);
    }
    if (index >= 0) startLive(index, now, changing);
  }
  function setIndex(i) {
    const prev = index;
    index = i;
    if (prev !== index) apply(prev);
    return api.current;
  }

  const api = {
    stations,
    get current() { return index < 0 ? null : stations[index]; },
    tune(id) {
      if (id == null || id === false) return setIndex(-1);
      const i = typeof id === 'number' ? id : stations.findIndex((s) => s.id === id || s.name === id);
      return i < 0 || i >= stations.length ? api.current : setIndex(i);
    },
    next() { return setIndex(index + 1 >= stations.length ? -1 : index + 1); },
    prev() { return setIndex(index < 0 ? stations.length - 1 : index - 1); },
    // called once the context exists
    attach() { if (index >= 0 && !live) startLive(index, sh.ctx.currentTime, false); },
    tick(now) {
      if (!live) return;
      const until = now + LOOKAHEAD;
      if (live.cursor < now) live.cursor = now; // fell behind (tab was throttled): skip, never burst
      if (until > live.cursor) {
        dispatch(live.st, live.kit, live.cache, live.cursor, until, live.origin);
        live.cursor = until;
      }
    },
    // where the tuned station is in its piece — for the audition page
    info() {
      if (!live || !sh.ctx) return null;
      const st = live.st;
      const barLen = (60 / st.bpm) * (st.beats || 4);
      const bar = Math.floor((sh.ctx.currentTime - live.origin) / barLen);
      const c = barInfo(st, bar);
      return { id: st.id, bar, track: c.track, section: c.sec.name, sectionBar: c.sec.bar, sectionLen: c.sec.len, bpm: st.bpm, title: st.title ? st.title(c) : null };
    },
    reset() { if (live && sh.ctx) { retire(live, sh.ctx.currentTime, 0.05); live = null; } },
  };
  return api;
}
