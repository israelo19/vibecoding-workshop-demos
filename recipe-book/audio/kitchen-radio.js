// Passed Down — the kitchen radio (background music). RB-MUSIC.
//
//   import { createKitchenRadio } from './audio/kitchen-radio.js';
//   const radio = createKitchenRadio();
//   button.onclick = () => radio.toggle();          // start() needs a user gesture
//   radio.setMood('highlife'); radio.setVolume(0.35);
//   radio.onChange(({ playing, mood }) => …);       // returns an unsubscribe function
//   requestAnimationFrame(() => dial(radio.level()));
//
// A small radio on the windowsill: every note is synthesized live with the Web Audio API and every
// tune is an original written for this book (see radio-moods.js). Nothing here ever throws; with no
// Web Audio the radio is a silent no-op that still tracks `playing` and `mood`.
//
// level() is the radio's programme level (0..1) measured before the volume knob, so a dial keeps
// moving at quiet volumes; it is 0 when stopped or when the volume is 0.

import { createSynth, VOICES, makeRng, clamp } from './radio-synth.js';
import { MOODS, MOOD_BY_ID } from './radio-moods.js';

const HORIZON = 1.5;        // seconds of music kept scheduled ahead of the clock
const TICK_MS = 120;
const volGain = (v) => Math.pow(clamp(v, 0, 1), 1.3);   // 0.35 → about −12 dB: quiet

// One tune playing into its own fader, so moods can crossfade.
function createPlayer(S, mood, seed, startAt, only) {
  const ctx = S.ctx, rng = makeRng(seed);
  const bus = ctx.createGain(); bus.gain.value = 0; bus.connect(S.input);
  let gen = null;
  try { gen = mood.make(makeRng(seed ^ 0x2f6e2b1)); } catch (e) { gen = null; }
  const swing = mood.swing || 0.5, trim = mood.gain == null ? 1 : mood.gain;
  const hum = mood.human == null ? 0.006 : mood.human;
  const drift = rng() * 6.28;
  let tBar = startAt, barIdx = 0, dead = false, tag = '';

  const swung = (b) => {
    if (swing === 0.5) return b;
    const i = Math.floor(b), f = b - i;
    return i + (f < 0.5 ? f * (swing / 0.5) : swing + (f - 0.5) * ((1 - swing) / 0.5));
  };

  function pump(until) {
    let guard = 0;
    while (!dead && tBar < until && guard++ < 48) {
      let bar = null;
      try { bar = gen ? gen.next().value : null; } catch (e) { bar = null; gen = null; }
      if (!bar || !(bar.beats > 0)) bar = { beats: 4, events: [] };
      tag = bar.tag || tag;
      const bpm = (bar.bpm || mood.bpm || 90) * (1 + 0.011 * Math.sin(barIdx * 0.47 + drift));
      const spb = 60 / bpm;
      const evs = bar.events || [];
      for (let i = 0; i < evs.length; i++) {
        const e = evs[i];
        if (only && !only.includes(e.v || e.p)) continue;
        try {
          const t = tBar + (e.straight ? e.b : swung(e.b)) * spb + (e.ms || 0) / 1000 + (rng() - 0.5) * 2 * hum;
          const vel = clamp((e.vel == null ? 0.5 : e.vel) * (0.93 + rng() * 0.14), 0, 1.2) * trim;
          if (e.p) S.perc(bus, t, e.p, vel, e);
          else S.tone(bus, t, e.n, vel, (e.d || 1) * spb, VOICES[e.v], e);
        } catch (err) { /* a bad note is skipped, the tune goes on */ }
      }
      tBar += bar.beats * spb; barIdx++;
    }
  }
  function fadeTo(v, tau, at) {
    const t = Math.max(at == null ? ctx.currentTime : at, ctx.currentTime);
    try { bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(v, t, tau); } catch (e) { /* ignore */ }
  }
  function dispose() { dead = true; try { bus.disconnect(); } catch (e) { /* ignore */ } }
  return { id: mood.id, pump, fadeTo, dispose, bus, get bars() { return barIdx; }, get section() { return tag; } };
}

const moodOf = (id) => MOOD_BY_ID[id] || MOOD_BY_ID.home;

export function createKitchenRadio() {
  const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  const subs = new Set();
  let ctx = null, S = null, player = null, fading = [];
  let playing = false, mood = 'home', volume = 0.35;
  let timer = null, suspendTimer = null, seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;

  const emit = () => { subs.forEach((fn) => { try { fn({ playing, mood }); } catch (e) { /* listener's problem */ } }); };

  // If start() ran without a user gesture (say, restoring "music on" at page load) the browser
  // keeps the context suspended; the first tap or key press then lets the radio begin.
  let unlocking = false;
  const wake = () => { try { if (ctx && playing && ctx.state !== 'running' && ctx.resume) { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } } catch (e) { /* ignore */ } };
  const unlock = () => {
    wake();
    if (!ctx || ctx.state === 'running' || !playing) {
      unlocking = false;
      ['pointerdown', 'keydown', 'touchend'].forEach((t) => window.removeEventListener(t, unlock, true));
    }
  };
  const armUnlock = () => {
    if (unlocking || typeof window === 'undefined' || !window.addEventListener) return;
    unlocking = true;
    ['pointerdown', 'keydown', 'touchend'].forEach((t) => window.addEventListener(t, unlock, true));
  };

  function ensure() {
    if (S) return true;
    if (!AC) return false;
    try {
      ctx = new AC({ latencyHint: 'playback' });
      S = createSynth(ctx, { seed });
      S.volume.gain.value = volGain(volume);
      return true;
    } catch (e) {
      try { if (ctx && ctx.close) ctx.close(); } catch (err) { /* ignore */ }
      ctx = null; S = null; return false;
    }
  }
  function tick() {
    if (!S || !player) return;
    try {
      const until = ctx.currentTime + HORIZON;
      player.pump(until);
      for (const f of fading) f.p.pump(Math.min(until, f.until));
      fading = fading.filter((f) => { if (ctx.currentTime > f.until + 0.2) { f.p.dispose(); return false; } return true; });
    } catch (e) { /* keep the radio alive */ }
  }
  function newPlayer(fadeTau) {
    const p = createPlayer(S, moodOf(mood), (seed = (seed * 1664525 + 1013904223) >>> 0), ctx.currentTime + 0.12);
    p.fadeTo(1, fadeTau);
    return p;
  }

  const radio = {
    moods: MOODS.map((m) => ({ id: m.id, name: m.name })),
    get playing() { return playing; },
    get mood() { return mood; },
    get volume() { return volume; },

    start() {
      try {
        if (playing) { wake(); return; }
        if (!ensure()) { playing = true; emit(); return; }      // silent, but the UI state still works
        playing = true;
        clearTimeout(suspendTimer); suspendTimer = null;
        if (ctx.state !== 'running') { wake(); armUnlock(); }
        if (player && player.id !== mood) { player.dispose(); player = null; }
        fading.forEach((f) => f.p.dispose()); fading = [];
        if (!player) { player = newPlayer(0.05); }
        const t = ctx.currentTime;
        S.fade.gain.cancelScheduledValues(t);
        S.fade.gain.setTargetAtTime(1, t, 0.5);                   // ≈ 2 s fade in
        clearInterval(timer); timer = setInterval(tick, TICK_MS); tick();
        emit();
      } catch (e) { /* never throw */ }
    },

    stop() {
      try {
        if (!playing) return;
        playing = false;
        if (S) {
          const t = ctx.currentTime;
          S.fade.gain.cancelScheduledValues(t);
          S.fade.gain.setTargetAtTime(0, t, 0.3);                 // ≈ 1.5 s fade out
          clearTimeout(suspendTimer);
          suspendTimer = setTimeout(() => {
            suspendTimer = null;
            if (playing) return;
            clearInterval(timer); timer = null;
            try { S.fade.gain.cancelScheduledValues(ctx.currentTime); S.fade.gain.setValueAtTime(0, ctx.currentTime); } catch (e) { /* ignore */ }
            try { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
          }, 1700);
        }
        emit();
      } catch (e) { /* never throw */ }
    },

    toggle() { if (playing) radio.stop(); else radio.start(); return playing; },

    setMood(id) {
      try {
        const next = moodOf(id).id;
        if (next === mood) return;
        mood = next;
        if (S && playing && player) {
          const t = ctx.currentTime;
          player.fadeTo(0, 0.75);                                 // ≈ 3 s crossfade
          fading.push({ p: player, until: t + 3.6 });
          player = newPlayer(0.75);
          tick();
        }
        emit();
      } catch (e) { /* never throw */ }
    },

    setVolume(v) {
      try {
        v = Number(v);
        volume = clamp(isFinite(v) ? v : 0.35, 0, 1);
        if (S) S.volume.gain.setTargetAtTime(volGain(volume), ctx.currentTime, 0.04);
      } catch (e) { /* never throw */ }
    },

    onChange(fn) {
      if (typeof fn !== 'function') return () => {};
      subs.add(fn);
      return () => { subs.delete(fn); };
    },

    level() {
      try {
        if (!S || volume <= 0 || (ctx.state !== 'running')) return 0;
        return S.level();
      } catch (e) { return 0; }
    },

    // for the dev page and the tests only
    _debug() {
      return S ? { state: ctx.state, time: ctx.currentTime, voices: S.stats().voices, made: S.stats().made, fading: fading.length, bars: player ? player.bars : 0, section: player ? player.section : '' } : { state: 'none', time: 0, voices: 0, made: 0, fading: 0, bars: 0, section: '' };
    },
  };
  return radio;
}

export const KITCHEN_RADIO_MOODS = MOODS.map((m) => ({ id: m.id, name: m.name }));

// Render the radio into an AudioBuffer without playing it (the tests listen this way).
// opts: { mood, seconds, sampleRate, seed, volume, switches: [{ at, mood }], dry (skip the fade-in),
//         only: [voice names] (solo some instruments), noBed (no hiss/crackle) }
export async function renderKitchenRadio(opts = {}) {
  const OAC = typeof window !== 'undefined' ? (window.OfflineAudioContext || window.webkitOfflineAudioContext) : null;
  if (!OAC) return null;
  const seconds = opts.seconds || 30, sr = opts.sampleRate || 44100;
  const ctx = new OAC(2, Math.ceil(seconds * sr), sr);
  const S = createSynth(ctx, { seed: opts.seed || 7, makeup: opts.makeup, noBed: opts.noBed });
  S.volume.gain.value = opts.volume == null ? 1 : volGain(opts.volume);
  S.fade.gain.setValueAtTime(0, 0);
  S.fade.gain.setTargetAtTime(1, 0, opts.dry ? 0.01 : 0.5);
  let seed = (opts.seed || 7) >>> 0;
  let player = createPlayer(S, moodOf(opts.mood), seed, 0.12, opts.only);
  player.fadeTo(1, 0.05, 0);
  let fading = [];
  const switches = (opts.switches || []).slice().sort((a, b) => a.at - b.at);
  const stats = { maxVoices: 0, made: 0 };
  const step = () => {
    const now = ctx.currentTime;
    while (switches.length && switches[0].at <= now + 1e-3) {
      const sw = switches.shift();
      player.fadeTo(0, 0.75); fading.push({ p: player, until: now + 3.6 });
      seed = (seed * 1664525 + 1013904223) >>> 0;
      player = createPlayer(S, moodOf(sw.mood), seed, now + 0.12); player.fadeTo(1, 0.75);
    }
    player.pump(now + HORIZON);
    for (const f of fading) f.p.pump(Math.min(now + HORIZON, f.until));
    fading = fading.filter((f) => { if (now > f.until + 0.2) { f.p.dispose(); return false; } return true; });
    const s = S.stats(); stats.maxVoices = Math.max(stats.maxVoices, s.voices); stats.made = s.made;
  };
  for (let t = 1; t < seconds; t += 1) {
    ctx.suspend(t).then(() => { try { step(); } catch (e) { /* ignore */ } ctx.resume(); });
  }
  step();
  const buffer = await ctx.startRendering();
  buffer.radioStats = stats;
  return buffer;
}
