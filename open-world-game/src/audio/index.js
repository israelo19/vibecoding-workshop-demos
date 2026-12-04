// Marlow Bay — audio. Everything you hear is synthesised with the Web Audio API; there are no audio files.
//
//   const audio = createAudio();
//   audio.unlock();                      // call from a user gesture (also happens by itself on the first key/click)
//   audio.update(dt);                    // once per frame
//
// Every method is safe to call before unlock(): state (engines, ambience, radio station, volumes) is
// remembered and takes effect the moment the context exists.
//
// Graph:  radio ─▶ music ─┐
//         engines, skid, sirens, one-shots, ambience ─▶ sfx ─┴▶ master ─▶ limiter ─▶ soft clip ─▶ speakers

import { createMaster, clamp, statsOf, gain } from './core.js';
import { createEngines, buildSkid, buildEngineVoice, profileFor, ENGINE_PROFILES } from './engine.js';
import { createSfxPlayer, createSirens, renderSfx, buildSirenVoice, SFX_NAMES, SIREN_LEVEL } from './sfx.js';
import { buildAmbience } from './ambience.js';
import { createRadio, STATIONS, dispatch, stationById, tuningStatic } from './radio/index.js';

export { SFX_NAMES, STATIONS, ENGINE_PROFILES };

// Bus trims (linear). Tuned against offline renders so a full mix sits under the limiter.
const LEVEL = { engine: 0.2, fx: 0.8, ambience: 1, siren: 1, skid: 1, radio: 1 };
// Slider value → gain. The game's default settings (master 0.8, music 0.7, sfx 0.8) are the reference mix:
// master and sfx are at unity there and the radio sits 3 dB under its calibrated level. Above the defaults
// there is a few dB of extra push, which the limiter keeps safe.
const DEFAULT_VOLUME = { master: 0.8, music: 0.7, sfx: 0.8 };
const curve = (v, ref = 0.8, at = 1) => at * Math.pow(clamp(v, 0, 1.5) / ref, 1.7);
const volumeGain = { master: (v) => curve(v, 0.8, 1), music: (v) => curve(v, 0.7, 0.71), sfx: (v) => curve(v, 0.8, 1) };
const STINGER = { 'mission-start': 1.5, 'mission-pass': 2.6, 'mission-fail': 2.0 }; // seconds the radio stays ducked
const HORN_RATE = { bus: 0.72, pickup: 0.84, van: 0.86, icecream: 0.9, suv: 0.92, police: 0.94, muscle: 0.9, sedan: 1, taxi: 1.02, coupe: 1.06, roadster: 1.1, hatchback: 1.14, scooter: 1.6 };

export function createAudio({ autoUnlock = true } = {}) {
  const listener = { x: 0, z: 0, heading: 0 };
  const vol = { ...DEFAULT_VOLUME };
  let ctx = null;
  let master = null;
  let timer = null;
  let lastFrame = -1e9;
  let skidAmount = 0;
  let skidVoice = null;
  let skidIdle = 0;
  let amb = null;
  let ambParams = null;
  let meters = null;

  // each subsystem gets a small shared handle whose ctx/out are filled in at unlock
  const shEngine = { ctx: null, out: null, listener };
  const shFx = { ctx: null, out: null, listener };
  const shSiren = { ctx: null, out: null, listener };
  const shRadio = { ctx: null, out: null };
  const engines = createEngines(shEngine);
  const sfx = createSfxPlayer(shFx);
  const sirens = createSirens(shSiren);
  const radio = createRadio(shRadio);
  let buses = null;

  function applyVolume(t = 0.03) {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const k of ['master', 'music', 'sfx']) master[k].gain.setTargetAtTime(volumeGain[k](vol[k]), now, t);
  }

  function unlock() {
    if (!ctx) {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return false;
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch { ctx = null; return false; }
      master = createMaster(ctx);
      for (const k of ['master', 'music', 'sfx']) master[k].gain.value = volumeGain[k](vol[k]);
      buses = {};
      for (const k of ['engine', 'fx', 'ambience', 'siren', 'skid']) {
        buses[k] = gain(ctx, LEVEL[k]);
        buses[k].connect(master.sfx);
      }
      buses.radio = gain(ctx, LEVEL.radio);
      buses.radio.connect(master.music);
      shEngine.ctx = shFx.ctx = shSiren.ctx = shRadio.ctx = ctx;
      shEngine.out = buses.engine;
      shFx.out = buses.fx;
      shSiren.out = buses.siren;
      shRadio.out = buses.radio;
      if (ambParams) { amb = buildAmbience(ctx, buses.ambience); amb.set(ambParams); }
      radio.attach();
      timer = setInterval(pump, 25);
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
    }
    if (ctx.state === 'suspended' && !(typeof document !== 'undefined' && document.hidden)) ctx.resume().catch(() => {});
    return true;
  }
  function onVisibility() {
    if (!ctx) return;
    // timers are throttled in hidden tabs, which would starve the scheduler — freeze the clock instead
    if (document.hidden) ctx.suspend().catch(() => {});
    else ctx.resume().catch(() => {});
  }
  if (autoUnlock && typeof window !== 'undefined') {
    // keep nudging on every gesture until the context is really running, then step aside
    const first = () => {
      if (ctx && ctx.state === 'running') {
        for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.removeEventListener(ev, first, true);
      } else unlock();
    };
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, first, true);
  }

  // per-frame work: things driven by game state
  function frame(dt) {
    const now = ctx.currentTime;
    engines.tick(dt);
    sirens.tick();
    if (!skidVoice && skidAmount > 0.01) skidVoice = buildSkid(ctx, buses.skid);
    if (skidVoice) {
      skidVoice.set(now, skidAmount, dt);
      skidIdle = skidAmount > 0.005 ? 0 : skidIdle + dt;
      if (skidIdle > 4) { skidVoice.stop(now); skidVoice = null; skidIdle = 0; }
    }
  }
  // scheduler pump: things driven by the audio clock
  function pump() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    radio.tick(now);
    if (amb) amb.tick(now);
    const t = performance.now();
    if (t - lastFrame > 150) frame(0.025); // nobody is calling update() (menus, pause): keep voices alive ourselves
  }

  function update(dt) {
    if (!ctx || ctx.state !== 'running') return;
    lastFrame = performance.now();
    frame(clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.1));
    radio.tick(ctx.currentTime);
  }

  const api = {
    unlock,
    get unlocked() { return !!ctx && ctx.state === 'running'; },
    setVolume(v = {}) {
      for (const k of ['master', 'music', 'sfx']) if (Number.isFinite(v[k])) vol[k] = clamp(v[k], 0, 1.5);
      applyVolume();
    },
    getVolume: () => ({ ...vol }),
    listener(x, z, heading) {
      if (Number.isFinite(x)) listener.x = x;
      if (Number.isFinite(z)) listener.z = z;
      if (Number.isFinite(heading)) listener.heading = heading;
    },
    engine: {
      start: (id, type) => engines.start(id, type),
      update: (id, state) => engines.update(id, state),
      stop: (id) => engines.stop(id),
    },
    skid(amount) { skidAmount = clamp(+amount || 0); },
    siren(id, on, x, z) { sirens.set(id, !!on, x, z); },
    play(name, opts) {
      let o = opts || {};
      if (name === 'horn' && o.rate == null) {
        // the player's own horn takes its voice from the vehicle; other cars get a spread of pitches
        const near = !Number.isFinite(o.x) || Math.hypot(o.x - listener.x, o.z - listener.z) < 5;
        const type = near ? engines.playerType() : null;
        o = { ...o, rate: type ? HORN_RATE[type] ?? 1 : 0.88 + 0.3 * Math.abs(Math.sin((o.x || 0) * 12.9898 + (o.z || 0) * 78.233)) };
      }
      const ok = sfx.play(name, o);
      if (ok && STINGER[name] && ctx && buses) {
        // stingers are in their own key: tuck the radio under them for a moment
        const now = ctx.currentTime;
        buses.radio.gain.cancelScheduledValues(now);
        buses.radio.gain.setTargetAtTime(LEVEL.radio * 0.3, now, 0.04);
        buses.radio.gain.setTargetAtTime(LEVEL.radio, now + STINGER[name], 0.25);
      }
      return ok;
    },
    ambience(params) {
      ambParams = { ...(ambParams || {}), ...(params || {}) };
      if (ctx && !amb) amb = buildAmbience(ctx, buses.ambience);
      if (amb) amb.set(ambParams);
    },
    radio,
    update,
    // ---- extras (not part of the contract) used by the audition page and tests
    sfxNames: SFX_NAMES,
    get context() { return ctx; },
    stats() {
      const s = ctx ? statsOf(ctx) : { live: 0, created: 0 };
      return { live: s.live, created: s.created, engineVoices: engines.voices(), engines: engines.count, sirens: sirens.count, sfx: sfx.active, state: ctx ? ctx.state : 'locked' };
    },
    // RMS / peak of the last ~46 ms on each bus, in linear units
    meters() {
      if (!ctx) return null;
      if (!meters) {
        meters = {};
        for (const [k, node] of [['master', master.out], ['music', master.music], ['sfx', master.sfx]]) {
          const an = ctx.createAnalyser();
          an.fftSize = 2048;
          node.connect(an);
          meters[k] = { an, buf: new Float32Array(2048), freq: new Uint8Array(1024) };
        }
      }
      const out = {};
      for (const k of Object.keys(meters)) {
        const m = meters[k];
        m.an.getFloatTimeDomainData(m.buf);
        let sum = 0, peak = 0;
        for (let i = 0; i < m.buf.length; i++) { const v = m.buf[i]; sum += v * v; if (Math.abs(v) > peak) peak = Math.abs(v); }
        out[k] = { rms: Math.sqrt(sum / m.buf.length), peak };
      }
      return out;
    },
    spectrum(bus = 'master') {
      if (!meters) api.meters();
      const m = meters && meters[bus];
      if (!m) return null;
      m.an.getByteFrequencyData(m.freq);
      return m.freq;
    },
    dispose() {
      if (timer) clearInterval(timer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
      if (ctx) ctx.close().catch(() => {});
      ctx = null;
    },
  };
  return api;
}

// ---------------------------------------------------------------- offline rendering (tests / analysis)
// Renders through the same synth code and (by default) the same master chain as the live game.
//   { station: 'pawpaw', seconds: 60, startBar: 0 }
//   { sfx: 'crash-heavy', rate: 1 }
//   { engine: 'muscle', seconds: 8 }          // idle → rev → lift-off sweep, or pass script(t) → { rpm, throttle }
//   { skid: true, seconds: 4 } · { siren: true, seconds: 6 } · { ambience: { district, night, … }, seconds: 20 }
//   { tuning: true }
export async function renderOffline(spec, { sampleRate = 44100, throughMaster = true, volume = DEFAULT_VOLUME } = {}) {
  const seconds = spec.seconds ?? (spec.sfx ? 3.6 : spec.tuning ? 1 : 8);
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  let musicIn = ctx.destination, sfxIn = ctx.destination;
  if (throughMaster) {
    const m = createMaster(ctx);
    for (const k of ['master', 'music', 'sfx']) m[k].gain.value = volumeGain[k](volume[k] ?? DEFAULT_VOLUME[k]);
    musicIn = m.music;
    sfxIn = m.sfx;
  }
  const bus = (k, to) => { const g = gain(ctx, LEVEL[k]); g.connect(to); return g; };
  if (spec.station) {
    // Feed the offline context one second at a time (suspend → schedule → resume), exactly like the live
    // look-ahead scheduler; scheduling a whole minute of voices up front makes Chrome's renderer crawl.
    const st = stationById(spec.station);
    const kit = st.build(ctx, bus('radio', musicIn), 0);
    const origin = -(spec.startBar ?? 0) * (60 / st.bpm) * (st.beats || 4);
    const cache = new Map();
    const STEP = 1, AHEAD = 0.1;
    dispatch(st, kit, cache, 0, STEP + AHEAD, origin);
    for (let t = STEP; t < seconds; t += STEP) {
      ctx.suspend(t).then(() => { dispatch(st, kit, cache, t + AHEAD, t + STEP + AHEAD, origin); ctx.resume(); });
    }
  } else if (spec.sfx) {
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    renderSfx(ctx, bus('fx', sfxIn), spec.sfx, 0.05, { rate: spec.rate ?? 1, volume: spec.volume ?? 1, rnd });
  } else if (spec.engine) {
    const v = buildEngineVoice(ctx, bus('engine', sfxIn), profileFor(spec.engine), { t0: 0 });
    const script = spec.script || ((t) => {
      const k = t / seconds;
      if (k < 0.2) return { rpm: 0, throttle: 0 }; // idle
      if (k < 0.6) return { rpm: (k - 0.2) / 0.4, throttle: 1 }; // pull through the range under load
      if (k < 0.8) return { rpm: 1 - (k - 0.6) / 0.2 * 0.6, throttle: 0 }; // lift off
      return { rpm: 0.4 - (k - 0.8) / 0.2 * 0.4, throttle: 0.15 };
    });
    let wob = 0, lastTh = 0, burble = 0, seed = 99;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let t = 0; t < seconds; t += 1 / 60) {
      const s = script(t);
      wob = clamp((wob + (rnd() - 0.5) * 0.23) * 0.96, -1, 1);
      v.apply(t, s.rpm, s.throttle, wob, Math.min(1, t / 0.2));
      const p = profileFor(spec.engine);
      if (lastTh > 0.55 && s.throttle < 0.2 && s.rpm > 0.4) burble = p.pops;
      if (burble > 0.03 && rnd() < 0.18) v.pop(t + 0.01, burble * (0.35 + rnd() * 0.65) * 0.28, rnd());
      burble *= 0.964;
      lastTh = s.throttle;
    }
  } else if (spec.skid) {
    const v = buildSkid(ctx, bus('skid', sfxIn), 0);
    for (let t = 0; t < seconds; t += 1 / 60) {
      const k = t / seconds;
      v.set(t, spec.amount ?? (k < 0.5 ? k * 2 : (1 - k) * 2), 1 / 60);
    }
  } else if (spec.siren) {
    const v = buildSirenVoice(ctx, bus('siren', sfxIn), 0);
    v.schedule(seconds);
    v.place(0, SIREN_LEVEL * (spec.level ?? 0.6), 0, 0); // 0.6 ≈ a patrol car about ten metres away
  } else if (spec.ambience) {
    const a = buildAmbience(ctx, bus('ambience', sfxIn), { t0: 0, seed: spec.seed ?? 2024 });
    a.set(spec.ambience);
    a.snap();
    a.tick(0, 1.1);
    for (let t = 1; t < seconds; t += 1) ctx.suspend(t).then(() => { a.tick(t, 1.1); ctx.resume(); });
  } else if (spec.tuning) {
    tuningStatic(ctx, bus('radio', musicIn), 0.05, 0.55, 1, () => 0.5);
  }
  const buf = await ctx.startRendering();
  return { sampleRate, seconds, channels: [buf.getChannelData(0), buf.getChannelData(1)], created: statsOf(ctx).created };
}

// Level / spectrum summary of a rendered buffer, per time window. Used by the tests to prove a station is
// not silent, not clipping and not static.
export function analyse(render, { window = 2 } = {}) {
  const [L, R] = render.channels;
  const sr = render.sampleRate;
  const n = L.length;
  let peak = 0, sum = 0, nan = 0;
  for (let i = 0; i < n; i++) {
    const a = L[i], b = R[i];
    if (!(a === a) || !(b === b)) { nan++; continue; }
    const m = Math.max(Math.abs(a), Math.abs(b));
    if (m > peak) peak = m;
    sum += (a * a + b * b) / 2;
  }
  const rms = Math.sqrt(sum / n);
  const win = Math.floor(window * sr);
  const windows = [];
  for (let s = 0; s + win <= n; s += win) {
    let e = 0, lowE = 0, midE = 0, hiE = 0, zc = 0, lp = 0, prev = 0, pk = 0;
    for (let i = s; i < s + win; i++) {
      const v = (L[i] + R[i]) * 0.5;
      e += v * v;
      lp += 0.03 * (v - lp); // ~200 Hz one-pole
      lowE += lp * lp;
      midE += (v - lp) * (v - lp); // what a small speaker reproduces
      const h = v - prev; // crude high-pass
      hiE += h * h;
      if ((v >= 0) !== (prev >= 0)) zc++;
      prev = v;
      if (Math.abs(v) > pk) pk = Math.abs(v);
    }
    windows.push({ t: s / sr, rms: Math.sqrt(e / win), low: Math.sqrt(lowE / win), mid: Math.sqrt(midE / win), high: Math.sqrt(hiE / win), zcr: zc / win * sr / 2, peak: pk });
  }
  const dbf = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
  return { peak, rms, peakDb: dbf(peak), rmsDb: dbf(rms), nan, windows };
}
