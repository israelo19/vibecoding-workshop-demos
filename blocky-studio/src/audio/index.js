// Pegtown audio — public entry point.
//
//   const audio = createAudio();
//   audio.unlock();                          // call from a user gesture (also auto-unlocks on the first click/key)
//   audio.setVolume({ master, music, sfx }); // each 0..1, any subset
//   audio.play('coin', { volume, rate });    // unknown names warn once and are ignored
//   audio.music.play('hub'); audio.music.stop(); audio.music.current; audio.music.tracks;
//   audio.update(dt);                        // optional per-frame nudge; an internal timer keeps the music going anyway
//
// Everything is synthesized with the Web Audio API (see synth.js, sfx.js, music.js, tracks.js). Every method is safe
// to call before unlock(): sounds are simply skipped and the requested music starts as soon as audio is running.

import { createEngine, createMixer, DEFAULT_VOLUME } from './synth.js';
import { SFX_NAMES, SFX_MIN_GAP, WIN_TO_STING, playSfx } from './sfx.js';
import { TrackPlayer, getTrack, TRACK_LIST } from './music.js';

export { SFX_NAMES };
export const TRACKS = TRACK_LIST;

const LOOKAHEAD = 0.5; // seconds of notes kept scheduled ahead of the audio clock (rides out main-thread hitches)
const LOOKAHEAD_HIDDEN = 2.2; // background tabs only get ~1 timer tick per second
const TICK_MS = 25;
const CROSSFADE = 0.9;
const STOP_FADE = 0.6;
const MAX_LIVE_SOURCES = 700; // safety valve against runaway scripts spamming play()

const clamp01 = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);

export function createAudio() {
  let ctx = null;
  let E = null;
  let mix = null;
  let timer = null;
  let taps = null;
  let player = null; // the track that should be audible
  const fading = []; // tracks on their way out
  let wanted = null; // id requested through music.play()
  const vol = { ...DEFAULT_VOLUME };
  const warned = new Set();
  const lastPlayed = Object.create(null);
  const mem = {};
  let lastWinAt = -99; // context time of the latest 'win' phrase
  let forceInit = false; // forceUnlock() was used: skip the wait-for-gesture guard
  let pausedByPage = false; // suspended because the tab is hidden

  const warnOnce = (key, msg) => {
    if (warned.has(key)) return;
    warned.add(key);
    console.warn(msg);
  };

  function init() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    ctx = new AC({ latencyHint: 'interactive' });
    E = createEngine(ctx, (Math.random() * 0x7fffffff) | 0);
    mix = createMixer(ctx);
    mix.setVolume(vol, true);
    timer = setInterval(tick, TICK_MS);
  }

  function unlock() {
    try {
      if (!ctx) {
        // Before the first user gesture the browser would only create a suspended context and log an autoplay
        // warning, so wait: the gesture listeners below call unlock() again the moment the player interacts.
        const ua = typeof navigator !== 'undefined' ? navigator.userActivation : null;
        if (ua && !ua.hasBeenActive && !forceInit) return;
        init();
      }
      if (ctx && ctx.state !== 'running' && ctx.state !== 'closed' && !pausedByPage) {
        const p = ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
    } catch (err) {
      warnOnce('init', `[audio] could not start audio: ${err && err.message}`);
    }
  }

  const listeners = [];
  const listen = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts);
    listeners.push(() => target.removeEventListener(type, fn, opts));
  };
  if (typeof window !== 'undefined' && window.addEventListener) {
    // Belt and braces: any real gesture (re)starts audio, even if the app forgets to call unlock().
    const onGesture = () => {
      if (!ctx || ctx.state !== 'running') unlock();
    };
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) listen(window, ev, onGesture, { capture: true, passive: true });
    // Hush while the tab is hidden; the music picks up exactly where it stopped.
    listen(document, 'visibilitychange', () => {
      if (!ctx || ctx.state === 'closed') return;
      if (document.hidden) {
        pausedByPage = true;
        ctx.suspend().catch(() => {});
      } else if (pausedByPage) {
        pausedByPage = false;
        ctx.resume().catch(() => {});
      }
    });
  }

  function setVolume(v) {
    if (!v || typeof v !== 'object') return;
    const next = {};
    for (const k of ['master', 'music', 'sfx']) {
      if (v[k] !== undefined) next[k] = vol[k] = clamp01(v[k], vol[k]);
    }
    try { if (mix) mix.setVolume(next); } catch (err) { /* keep going */ }
  }

  function play(name, opts) {
    try {
      if (!SFX_NAMES.includes(name)) {
        warnOnce('sfx:' + name, `[audio] unknown sound "${name}" — ignored`);
        return;
      }
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const gap = SFX_MIN_GAP[name] || 0.03;
      if (now - (lastPlayed[name] || -1) < gap) return;
      if (E.live > MAX_LIVE_SOURCES) return;
      lastPlayed[name] = now;
      if (playSfx(E, mix, name, now + 0.008, opts, mem) && (name === 'win' || name === 'lose')) {
        mix.duck(0.5, 1.3, 0.9);
        if (name === 'win') lastWinAt = now + 0.008;
      }
    } catch (err) {
      warnOnce('play:' + name, `[audio] "${name}" failed: ${err && err.message}`);
    }
  }

  function tick() {
    try {
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      if ((player ? player.def.id : null) !== wanted) {
        const hadMusic = !!player;
        const def = wanted ? getTrack(wanted) : null;
        const sting = !!def && def.loop === false; // a one-shot must land with its attack intact
        if (player) {
          player.fadeOut(now, !wanted ? STOP_FADE : sting ? 0.3 : CROSSFADE);
          fading.push(player);
          player = null;
        }
        if (def) {
          // play('win') followed by music.play('victory') is one gesture: the phrase becomes the sting's pickup bar
          // and the sting enters on the next downbeat, instead of two fanfares talking over each other.
          const chained = sting && def.id === 'victory' && now - lastWinAt < 0.6;
          const startTime = chained ? lastWinAt + WIN_TO_STING : now + (sting ? 0.1 : hadMusic ? 0.2 : 0.06);
          if (chained) mix.duck(0.5, Math.max(0.02, startTime - now - 0.15), 0.2);
          player = new TrackPlayer(E, mix, def, {
            seed: (Math.random() * 0x7fffffff) | 0,
            startTime,
            startBar: chained ? 1 : 0,
            fadeIn: hadMusic && !sting ? 0.35 : 0.03,
          });
        }
      }
      const ahead = typeof document !== 'undefined' && document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD;
      if (player) {
        player.scheduleUntil(now + ahead);
        if (player.finished(now)) { // a one-shot sting (victory) has rung out
          player.dispose();
          player = null;
          wanted = null;
        }
      }
      for (let i = fading.length - 1; i >= 0; i--) {
        const p = fading[i];
        p.scheduleUntil(now + ahead);
        if (now > p.stopAt + 0.3) {
          p.dispose();
          fading.splice(i, 1);
        }
      }
    } catch (err) {
      warnOnce('tick', `[audio] music scheduler error: ${err && err.message}`);
    }
  }

  const music = {
    tracks: TRACK_LIST.map((t) => ({ ...t })),
    /** Start (or crossfade to) a track by id. Asking for the track that is already playing does nothing. */
    play(id) {
      if (!TRACK_LIST.some((t) => t.id === id)) {
        warnOnce('music:' + id, `[audio] unknown music track "${id}" — ignored`);
        return;
      }
      wanted = id;
      tick();
    },
    stop() {
      wanted = null;
      tick();
    },
    /** id of the requested track, or null. A finished one-shot (victory) resets this to null. */
    get current() {
      return wanted;
    },
  };

  function update() {
    tick();
  }

  /** Analyser taps for level meters (created on first use). Not part of the game contract. */
  function meters() {
    if (!ctx) return null;
    if (!taps) {
      taps = {};
      for (const [k, node] of [['music', mix.musicBus], ['sfx', mix.sfxBus], ['master', mix.master]]) {
        const a = ctx.createAnalyser();
        a.fftSize = 2048;
        node.connect(a);
        taps[k] = a;
      }
    }
    return taps;
  }

  return {
    unlock, setVolume, play, music, update,
    // extras (dev tools / tests)
    meters,
    get volume() { return { ...vol }; },
    get debug() {
      return {
        ctx, engine: E, mixer: mix, player, fading: fading.length, mem,
        state: ctx ? ctx.state : 'none',
        live: E ? E.live : 0,
        made: E ? E.made : 0,
        now: ctx ? ctx.currentTime : 0,
        info: player ? player.info() : null,
      };
    },
    /** Start audio without waiting for a gesture (tests, or pages allowed to autoplay). */
    forceUnlock() {
      forceInit = true;
      unlock();
    },
    dispose() {
      if (timer) clearInterval(timer);
      timer = null;
      listeners.splice(0).forEach((off) => off());
      if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
    },
  };
}
