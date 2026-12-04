// Pegtown audio — offline rendering + analysis helpers (used by tests and dev/peg-audio-test.html).
// The exact same synth, mixer and scheduler code runs here inside an OfflineAudioContext.

import { createEngine, createMixer, partial, DEFAULT_VOLUME } from './synth.js';
import { playSfx } from './sfx.js';
import { TrackPlayer, getTrack } from './music.js';

const UNITY = { master: 1, music: 1, sfx: 1 };
export { DEFAULT_VOLUME, UNITY };

/** Render `seconds` of a music track through the full mix. Returns { buffer, log, live, made, dropped }. */
export async function renderTrack(id, { seconds = 60, sampleRate = 44100, seed = 7, volume = DEFAULT_VOLUME, solo, formIdx = 0 } = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const E = createEngine(ctx, seed);
  const mix = createMixer(ctx);
  mix.setVolume(volume, true);
  const player = new TrackPlayer(E, mix, getTrack(id), { seed, startTime: 0.05, fadeIn: 0.02, formIdx });
  if (solo) for (const p of Object.keys(player.bus)) if (p !== solo) player.bus[p].gain.value = 0;
  // Drive the look-ahead scheduler exactly like the live engine does, pausing the render every half second.
  const hop = 0.5;
  const ahead = 0.6;
  let peakLive = 0;
  player.scheduleUntil(hop + ahead);
  for (let t = hop; t < seconds; t += hop) {
    ctx.suspend(t).then(() => {
      player.scheduleUntil(t + hop + ahead);
      peakLive = Math.max(peakLive, E.live);
      ctx.resume();
    });
  }
  const buffer = await ctx.startRendering();
  return { buffer, log: player.log.slice(), live: E.live, peakLive, made: E.made, dropped: player.dropped, ended: player.ended, endTime: player.endTime };
}

/**
 * Render one sound effect. `repeat` plays it several times `every` seconds apart (coin combos, footsteps).
 */
export async function renderSfx(name, { seconds = 2.5, sampleRate = 44100, seed = 7, volume = DEFAULT_VOLUME, opts, repeat = 1, every = 0.2 } = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const E = createEngine(ctx, seed);
  const mix = createMixer(ctx);
  mix.setVolume(volume, true);
  const mem = {};
  for (let i = 0; i < repeat; i++) playSfx(E, mix, name, 0.02 + i * every, opts, mem);
  const buffer = await ctx.startRendering();
  return { buffer, made: E.made, mem };
}

/** Gain of the master chain for a quiet signal (should be ≈ master volume: the limiter must be transparent). */
export async function measureChainGain({ level = 0.03, sampleRate = 44100 } = {}) {
  const ctx = new OfflineAudioContext(2, sampleRate, sampleRate);
  const E = createEngine(ctx, 1);
  const mix = createMixer(ctx);
  mix.setVolume({ master: 1, music: 1, sfx: 1 }, true);
  partial(E, mix.sum, 0.01, 440, level, 0.01, { hold: 0.9, a: 0.02 });
  const buffer = await ctx.startRendering();
  const d = buffer.getChannelData(0);
  let pk = 0;
  for (let i = Math.floor(sampleRate * 0.4); i < sampleRate * 0.8; i++) pk = Math.max(pk, Math.abs(d[i]));
  return pk / level;
}

const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);

/** Level statistics for an AudioBuffer. */
export function analyse(buffer, { window = 1 } = {}) {
  const sr = buffer.sampleRate;
  const n = buffer.length;
  const chans = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) chans.push(buffer.getChannelData(c));
  let peak = 0;
  let sum = 0;
  let nan = 0;
  let hf = 0;
  let lf = 0;
  let dc = 0;
  const win = Math.max(1, Math.floor(window * sr));
  const windows = [];
  let wsum = 0;
  let wcount = 0;
  let first = -1;
  let last = -1;
  // one-pole split at ~4 kHz for a rough "how bright is this" figure
  const k = 1 - Math.exp((-2 * Math.PI * 4000) / sr);
  const lp = new Float64Array(chans.length);
  for (let i = 0; i < n; i++) {
    let frame = 0;
    for (let c = 0; c < chans.length; c++) {
      const x = chans[c][i];
      if (!Number.isFinite(x)) { nan++; continue; }
      const a = Math.abs(x);
      if (a > peak) peak = a;
      frame += x * x;
      dc += x;
      lp[c] += k * (x - lp[c]);
      const h = x - lp[c];
      hf += h * h;
      lf += lp[c] * lp[c];
      if (a > 0.001) { if (first < 0) first = i; last = i; }
    }
    sum += frame;
    wsum += frame;
    if (++wcount === win) {
      windows.push(Math.sqrt(wsum / (win * chans.length)));
      wsum = 0;
      wcount = 0;
    }
  }
  const rms = Math.sqrt(sum / (n * chans.length));
  return {
    peak, peakDb: db(peak), rms, rmsDb: db(rms), nan,
    dc: dc / (n * chans.length),
    bright: hf / (hf + lf + 1e-12), // share of energy above ~4 kHz
    windows,
    windowsDb: windows.map(db),
    start: first / sr,
    end: last / sr,
  };
}

/**
 * Rough perceived loudness: RMS after an A-weighting-like tilt (two 300 Hz high-passes), in 100 ms windows.
 * Returns { max: loudest window (dB), mean: average over windows above the −55 dB gate (dB) }.
 */
export function loudness(buffer, window = 0.1) {
  const sr = buffer.sampleRate;
  const k = 1 - Math.exp((-2 * Math.PI * 300) / sr);
  const win = Math.floor(window * sr);
  const acc = new Float64Array(Math.ceil(buffer.length / win));
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    let a = 0, b = 0;
    for (let i = 0; i < d.length; i++) {
      a += k * (d[i] - a);
      const h1 = d[i] - a;
      b += k * (h1 - b);
      const h2 = h1 - b;
      acc[(i / win) | 0] += h2 * h2;
    }
  }
  let max = 0, sum = 0, cnt = 0;
  for (let i = 0; i < acc.length; i++) {
    const p = acc[i] / (win * buffer.numberOfChannels);
    if (p > max) max = p;
    if (p > 3.2e-6) { sum += p; cnt++; }
  }
  return { max: 10 * Math.log10(max + 1e-12), mean: 10 * Math.log10(sum / Math.max(1, cnt) + 1e-12) };
}

/** Largest sample-to-sample jump — a click detector for envelopes. */
export function maxStep(buffer) {
  let m = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 1; i < d.length; i++) {
      const s = Math.abs(d[i] - d[i - 1]);
      if (s > m) m = s;
    }
  }
  return m;
}

/**
 * Coarse timbre fingerprint per time window: energy in low / mid / high bands (dB). Used to check that a track
 * really changes between sections instead of looping four bars.
 */
export function bandProfile(buffer, window = 2) {
  const sr = buffer.sampleRate;
  const d = buffer.getChannelData(0);
  const d2 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : d;
  const k1 = 1 - Math.exp((-2 * Math.PI * 300) / sr);
  const k2 = 1 - Math.exp((-2 * Math.PI * 1500) / sr);
  const win = Math.floor(window * sr);
  const out = [];
  let a = 0, b = 0, lo = 0, mid = 0, hi = 0, c = 0;
  for (let i = 0; i < d.length; i++) {
    const x = (d[i] + d2[i]) * 0.5;
    a += k1 * (x - a);
    b += k2 * (x - b);
    lo += a * a;
    mid += (b - a) * (b - a);
    hi += (x - b) * (x - b);
    if (++c === win) {
      out.push([db(Math.sqrt(lo / win) + 1e-6), db(Math.sqrt(mid / win) + 1e-6), db(Math.sqrt(hi / win) + 1e-6)]);
      lo = mid = hi = 0;
      c = 0;
    }
  }
  return out;
}

/** Fundamental-frequency estimate of the loudest part of a buffer via zero crossings of a low-passed copy. */
export function roughPitch(buffer, from = 0, to = 0.12) {
  const sr = buffer.sampleRate;
  const d = buffer.getChannelData(0);
  const i0 = Math.floor(from * sr);
  const i1 = Math.min(d.length, Math.floor(to * sr));
  let lp = 0;
  let prev = 0;
  let crossings = 0;
  let firstX = -1;
  let lastX = -1;
  const k = 1 - Math.exp((-2 * Math.PI * 3000) / sr);
  for (let i = i0; i < i1; i++) {
    lp += k * (d[i] - lp);
    if (prev <= 0 && lp > 0) { crossings++; if (firstX < 0) firstX = i; lastX = i; }
    prev = lp;
  }
  if (crossings < 2) return 0;
  return ((crossings - 1) * sr) / (lastX - firstX);
}

/** Encode an AudioBuffer as a 16-bit WAV Blob (for listening to offline renders from the dev page). */
export function toWav(buffer) {
  const ch = buffer.numberOfChannels;
  const n = buffer.length;
  const bytes = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) bytes.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); bytes.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, ch, true);
  bytes.setUint32(24, buffer.sampleRate, true); bytes.setUint32(28, buffer.sampleRate * ch * 2, true);
  bytes.setUint16(32, ch * 2, true); bytes.setUint16(34, 16, true); str(36, 'data'); bytes.setUint32(40, n * ch * 2, true);
  const data = [];
  for (let c = 0; c < ch; c++) data.push(buffer.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const x = Math.max(-1, Math.min(1, data[c][i]));
      bytes.setInt16(o, x * 32767, true);
      o += 2;
    }
  }
  return new Blob([bytes], { type: 'audio/wav' });
}
