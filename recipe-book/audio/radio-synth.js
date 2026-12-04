// Passed Down — kitchen radio: the instruments and the "small radio on the windowsill" signal chain.
// RB-MUSIC. Works on a live AudioContext and on an OfflineAudioContext (used by the tests).
// Everything here is synthesized; there are no samples.

export const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function makeRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── timbres ────────────────────────────────────────────────────────────────────────────────────
// Harmonic recipes (amplitude of harmonic 1, 2, 3 …). Each note is one or two of these with
// different decay rates, which gives a spectrum that mellows as it rings — no per-note filters.
const WAVES = {
  soft:   [1, 0.3, 0.1, 0.04, 0.015],
  felt:   [1, 0.5, 0.22, 0.1, 0.05, 0.025, 0.012],
  hammer: [0.2, 0.45, 0.5, 0.4, 0.3, 0.22, 0.15, 0.1, 0.07, 0.05],
  nylon:  [1, 0.62, 0.38, 0.2, 0.13, 0.08, 0.05, 0.035, 0.02],
  pluck:  [0.1, 0.3, 0.45, 0.5, 0.42, 0.36, 0.3, 0.24, 0.18, 0.14, 0.1, 0.07],
  steel:  [1, 0.8, 0.58, 0.42, 0.3, 0.22, 0.16, 0.12, 0.09, 0.06, 0.045, 0.03],
  silk:   [1, 0.7, 0.3, 0.22, 0.1, 0.07, 0.03],
  reed:   [1, 0.5, 0.62, 0.3, 0.34, 0.16, 0.16, 0.08, 0.07, 0.035, 0.03],
  bass:   [1, 0.62, 0.36, 0.15, 0.07, 0.03],
  buzz:   [1, 0.9, 0.8, 0.7, 0.6, 0.52, 0.45, 0.38, 0.32, 0.27, 0.22, 0.18, 0.14, 0.11, 0.09, 0.07],
  hollow: [1, 0.04, 0.36, 0.03, 0.13, 0.02, 0.05],
  pick:   [1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6, 1 / 7],   // tremolo LFO shape: quick rise, slow fall
};

// A voice is a few layers. Layer fields: w (wave name) or type, ratio, det (cents), g (gain),
// a (attack s), d (decay time-constant s), s (sustain 0..1), vb (velocity→brightness exponent),
// kb (keyboard tracking of gain; negative = quieter when low).
// Voice fields: level, ring (seconds the note is left to ring before it is damped; absent = held
// for its written length), r (release time-constant), kd (how much lower notes ring longer).
export const VOICES = {
  felt: { level: 0.3, ring: 1.5, kd: 0.45, r: 0.2, layers: [
    { w: 'felt', g: 0.85, a: 0.011, d: 0.72 },
    { w: 'soft', det: 4, g: 0.4, a: 0.013, d: 0.8 },        // a second string, a hair sharp
    { w: 'hammer', g: 0.34, a: 0.006, d: 0.09, vb: 1.3 },
  ] },
  musicbox: { level: 0.2, ring: 1.3, kd: 0.2, r: 0.25, layers: [
    { type: 'sine', g: 1, a: 0.002, d: 0.5 },
    { type: 'sine', ratio: 2, g: 0.16, a: 0.002, d: 0.22 },
    { type: 'sine', ratio: 6.27, g: 0.06, a: 0.001, d: 0.04 },
  ] },
  kalimba: { level: 0.25, ring: 0.9, kd: 0.25, r: 0.15, layers: [
    { type: 'sine', g: 1, a: 0.003, d: 0.36 },
    { type: 'sine', ratio: 2.0, g: 0.14, a: 0.002, d: 0.12 },
    { type: 'sine', ratio: 5.4, g: 0.09, a: 0.001, d: 0.035 },
  ] },
  vibes: { level: 0.22, ring: 1.8, kd: 0.2, r: 0.3, layers: [
    { type: 'sine', g: 1, a: 0.005, d: 1.1 },
    { type: 'sine', ratio: 4, g: 0.1, a: 0.002, d: 0.18 },
    { w: 'soft', g: 0.25, a: 0.004, d: 0.4 },
  ] },
  nylon: { level: 0.27, ring: 1.0, kd: 0.4, r: 0.12, layers: [
    { w: 'nylon', g: 1, a: 0.004, d: 0.55 },
    { w: 'pluck', g: 0.32, a: 0.002, d: 0.06, vb: 1.4 },
  ] },
  steel: { level: 0.22, ring: 1.2, kd: 0.4, r: 0.14, layers: [
    { w: 'steel', g: 0.9, a: 0.003, d: 0.75 },
    { w: 'pluck', g: 0.36, a: 0.002, d: 0.09, vb: 1.3 },
  ] },
  mando: { level: 0.17, ring: 0.5, kd: 0.2, r: 0.08, layers: [
    { w: 'steel', g: 0.8, a: 0.002, d: 0.26 },
    { w: 'steel', det: 9, g: 0.6, a: 0.004, d: 0.24 },
    { w: 'pluck', g: 0.3, a: 0.001, d: 0.04 },
  ] },
  mandoT: { level: 0.14, r: 0.07, trem: { rate: 11.5, depth: 0.8 }, layers: [
    { w: 'nylon', g: 0.85, a: 0.004, d: 0.6, s: 0.8 },
    { w: 'steel', det: 9, g: 0.4, a: 0.006, d: 0.5, s: 0.6 },
  ] },
  bouzouki: { level: 0.17, ring: 0.8, kd: 0.3, r: 0.1, layers: [
    { w: 'steel', g: 0.85, a: 0.002, d: 0.42 },
    { w: 'steel', det: 7, g: 0.6, a: 0.004, d: 0.38 },
    { w: 'pluck', g: 0.3, a: 0.001, d: 0.05 },
  ] },
  bouzoukiT: { level: 0.14, r: 0.08, trem: { rate: 10.5, depth: 0.75 }, layers: [
    { w: 'nylon', g: 0.85, a: 0.004, d: 0.6, s: 0.8 },
    { w: 'steel', det: 7, g: 0.45, a: 0.006, d: 0.5, s: 0.6 },
  ] },
  oud: { level: 0.24, ring: 0.7, kd: 0.45, r: 0.1, layers: [
    { w: 'nylon', g: 1, a: 0.003, d: 0.4 },
    { w: 'nylon', det: 6, g: 0.65, a: 0.005, d: 0.36 },
    { w: 'pluck', g: 0.26, a: 0.001, d: 0.035 },
  ] },
  oudT: { level: 0.17, r: 0.08, trem: { rate: 9.5, depth: 0.7 }, layers: [
    { w: 'nylon', g: 1, a: 0.004, d: 0.5, s: 0.8 },
    { w: 'nylon', det: 6, g: 0.65, a: 0.006, d: 0.5, s: 0.8 },
  ] },
  sitar: { level: 0.19, ring: 2.2, kd: 0.3, r: 0.3, layers: [
    { w: 'steel', g: 0.8, a: 0.003, d: 0.9 },
    { w: 'buzz', g: 0.34, a: 0.004, d: 0.32 },             // the bright twang fades into the string
  ] },
  tanpura: { level: 0.072, ring: 3.2, kd: 0.1, r: 0.9, layers: [
    { w: 'nylon', g: 0.75, a: 0.04, d: 1.7 },
    { w: 'buzz', g: 0.24, a: 0.26, d: 0.6 },               // the buzz blooms after the pluck, then goes
  ] },
  guzheng: { level: 0.2, ring: 2.0, kd: 0.5, r: 0.3, layers: [
    { w: 'steel', g: 0.9, a: 0.002, d: 0.85 },
    { w: 'pluck', g: 0.42, a: 0.001, d: 0.08, vb: 1.3 },
  ] },
  koto: { level: 0.23, ring: 2.0, kd: 0.45, r: 0.3, layers: [
    { w: 'nylon', g: 0.9, a: 0.002, d: 0.62 },
    { w: 'pluck', g: 0.55, a: 0.001, d: 0.05, vb: 1.2 },
  ] },
  gayageum: { level: 0.27, ring: 1.8, kd: 0.45, r: 0.3, layers: [
    { w: 'silk', g: 1, a: 0.004, d: 0.5 },
    { w: 'pluck', g: 0.24, a: 0.002, d: 0.045 },
  ] },
  dantranh: { level: 0.19, ring: 1.5, kd: 0.4, r: 0.25, layers: [
    { w: 'steel', g: 0.8, a: 0.002, d: 0.58 },
    { w: 'pluck', g: 0.4, a: 0.001, d: 0.06 },
  ] },
  krar: { level: 0.23, ring: 0.9, kd: 0.35, r: 0.12, layers: [
    { w: 'nylon', g: 0.9, a: 0.003, d: 0.42 },
    { w: 'pluck', g: 0.42, a: 0.001, d: 0.07 },
  ] },
  banjo: { level: 0.18, ring: 0.45, kd: 0.2, r: 0.07, layers: [
    { w: 'steel', g: 0.8, a: 0.002, d: 0.2 },
    { w: 'pluck', g: 0.5, a: 0.001, d: 0.06 },
  ] },
  reed: { level: 0.1, r: 0.06, layers: [
    { w: 'reed', g: 0.6, a: 0.045, d: 0.35, s: 0.82 },
    { w: 'reed', det: 13, g: 0.5, a: 0.06, d: 0.35, s: 0.82 },
  ] },
  accordion: { level: 0.125, r: 0.06, layers: [          // three reeds, tuned "wet"
    { w: 'reed', g: 0.6, a: 0.04, d: 0.35, s: 0.84 },
    { w: 'reed', det: 14, g: 0.5, a: 0.055, d: 0.35, s: 0.84 },
    { w: 'reed', det: -9, g: 0.3, a: 0.05, d: 0.35, s: 0.84 },
  ] },
  reedLow: { level: 0.085, r: 0.07, layers: [
    { w: 'hollow', g: 0.7, a: 0.05, d: 0.3, s: 0.8 },
    { w: 'reed', det: 6, g: 0.3, a: 0.06, d: 0.3, s: 0.8 },
  ] },
  pad: { level: 0.07, r: 0.5, layers: [
    { w: 'soft', g: 0.6, a: 0.5, d: 1.2, s: 0.85 },
    { w: 'soft', det: 8, g: 0.5, a: 0.65, d: 1.2, s: 0.85 },
  ] },
  flute: { level: 0.12, r: 0.12, layers: [
    { w: 'soft', g: 1, a: 0.07, d: 0.6, s: 0.85 },
    { type: 'sine', ratio: 2, g: 0.16, a: 0.02, d: 0.09 },  // a little chiff as the breath starts
  ] },
  hum: { level: 0.1, r: 0.14, layers: [
    { w: 'hollow', g: 1, a: 0.09, d: 0.5, s: 0.8 },
  ] },
  bass: { level: 0.28, ring: 0.45, kd: 0.2, r: 0.1, layers: [
    { w: 'bass', g: 1, a: 0.012, d: 0.5 },
    { type: 'sine', ratio: 2, g: 0.22, a: 0.005, d: 0.09 },
  ] },
  rumba: { level: 0.3, ring: 0.4, kd: 0.15, r: 0.1, layers: [
    { w: 'bass', g: 0.9, a: 0.005, d: 0.26 },
    { type: 'sine', ratio: 3.9, g: 0.1, a: 0.001, d: 0.03 },
  ] },
};

// Harmonics get spread-out phases (so a rich tone is not a spiky sawtooth) and every recipe is scaled
// to the power of a plain sine, which keeps the voices' levels comparable.
function buildWave(ctx, amps, keepShape) {
  const n = amps.length + 1;
  const real = new Float32Array(n), imag = new Float32Array(n);
  if (keepShape) {
    for (let i = 0; i < amps.length; i++) imag[i + 1] = amps[i];
    return ctx.createPeriodicWave(real, imag);
  }
  let e = 0;
  for (let i = 0; i < amps.length; i++) e += amps[i] * amps[i];
  const k = 1 / Math.sqrt(e || 1);
  for (let i = 0; i < amps.length; i++) {
    const ph = Math.PI * i * (i + 1) / amps.length;
    real[i + 1] = amps[i] * k * Math.cos(ph); imag[i + 1] = amps[i] * k * Math.sin(ph);
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: true });
}

// A short, warm room: a few early reflections and a tail that darkens as it decays.
function makeRoomIR(ctx, rng) {
  const sr = ctx.sampleRate, len = Math.floor(sr * 0.62);
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0, low = 0, e = 0;
    const aLow = 1 - Math.exp(-2 * Math.PI * 240 / sr);       // keep the room out of the low-mids (no boom)
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t / 0.095) * Math.min(1, t / 0.006);
      const a = 0.4 * Math.exp(-t / 0.2) + 0.16;               // the tail darkens as it decays
      lp += a * ((rng() * 2 - 1) - lp);
      low += aLow * (lp - low);
      d[i] = (lp - low) * env;
    }
    const taps = ch === 0 ? [0.0071, 0.0134, 0.0213, 0.0317] : [0.0089, 0.0157, 0.0241, 0.0293];
    taps.forEach((tt, k) => {
      const i = Math.floor(tt * sr), g = 0.5 * Math.pow(0.72, k) * (k % 2 ? -1 : 1);
      for (let j = 0; j < 24 && i + j < len; j++) d[i + j] += g * Math.exp(-j / 6) * (j < 2 ? 0.6 : 1) * 0.25;
    });
    for (let i = 0; i < len; i++) e += d[i] * d[i];
    const k = 1 / Math.sqrt(e || 1);
    for (let i = 0; i < len; i++) d[i] *= k;
  }
  return buf;
}

function makeHiss(ctx, rng) {
  const sr = ctx.sampleRate, len = Math.floor(sr * 2.7);
  const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
  let b0 = 0, b1 = 0;
  for (let i = 0; i < len; i++) {            // gently pink
    const w = rng() * 2 - 1;
    b0 = 0.985 * b0 + 0.06 * w; b1 = 0.8 * b1 + 0.25 * w;
    d[i] = (b0 + b1 + 0.2 * w) * 0.5;
  }
  const f = Math.floor(sr * 0.05);           // seamless loop
  for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[len - f + i] * (1 - k); }
  return buf;
}

function makeCrackle(ctx, rng) {
  const sr = ctx.sampleRate, secs = 9.3, len = Math.floor(sr * secs);
  const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
  const pops = Math.floor(secs * 7);
  for (let p = 0; p < pops; p++) {
    const i0 = Math.floor(rng() * (len - 400));
    const big = rng() < 0.07;
    const amp = (big ? 0.5 + rng() * 0.5 : 0.08 + rng() * rng() * 0.35) * (rng() < 0.5 ? -1 : 1);
    const tau = sr * (0.00012 + rng() * (big ? 0.0006 : 0.0003));
    const n = Math.min(380, Math.floor(tau * 7));
    for (let j = 0; j < n; j++) d[i0 + j] += amp * Math.exp(-j / tau) * (j === 0 ? 0.6 : 1);
  }
  return buf;
}

// ── the synth ──────────────────────────────────────────────────────────────────────────────────
export function createSynth(ctx, opts = {}) {
  const rng = makeRng((opts.seed || 1) ^ 0x51ed27);
  const waves = {};
  const wave = (name) => waves[name] || (waves[name] = buildWave(ctx, WAVES[name] || WAVES.soft, name === 'pick'));
  const keep = [];           // long-lived sources (LFOs, noise beds)
  let active = 0, made = 0;

  const G = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const BQ = (type, f, q, gain) => {
    const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f;
    if (q != null) b.Q.value = q; if (gain != null) b.gain.value = gain; return b;
  };
  const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; };

  // The radio itself is one little speaker: mono.
  const input = G(1);
  input.channelCount = 1; input.channelCountMode = 'explicit';

  // wow & flutter — a slowly wandering short delay bends the pitch of everything a few cents.
  const wow = ctx.createDelay(0.1); wow.delayTime.value = 0.016;
  const lfo = (hz, depth) => {
    const o = ctx.createOscillator(); o.frequency.value = hz;
    const g = G(depth); o.connect(g); g.connect(wow.delayTime); o.start(); keep.push(o);
  };
  lfo(0.29, 0.00115); lfo(0.67, 0.0004); lfo(5.4, 0.000018);

  // saturation: a slightly lopsided tanh, like a small amplifier working gently.
  const shaper = ctx.createWaveShaper();
  {
    const n = 2049, c = new Float32Array(n), k = 1.25, b = 0.09, off = Math.tanh(k * b);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = (Math.tanh(k * (x + b)) - off) / k; }
    shaper.curve = c; shaper.oversample = '2x';
  }
  const hpIn = BQ('highpass', 95, 0.6);
  const drive = G(1.5), undrive = G(1 / 1.5);
  const hp = BQ('highpass', 125, 0.7);
  const lp1 = BQ('lowpass', 6800, 0.6), lp2 = BQ('lowpass', 7200, 0.75);
  const body = BQ('peaking', 330, 0.8, 1.5);        // a little wooden-cabinet warmth
  const nose = BQ('peaking', 1400, 0.6, 3.2);       // small-speaker mid
  const soften = BQ('highshelf', 4000, null, -2.5);
  const radioOut = G(1);
  chain(input, wow, hpIn, drive, shaper, undrive, hp, lp1, lp2, body, nose, soften, radioOut);

  // the bed: hiss and a few crackles, mixed very low, coloured by the same speaker.
  const bed = G(opts.noBed ? 0 : 1);
  {
    const hiss = ctx.createBufferSource(); hiss.buffer = makeHiss(ctx, rng); hiss.loop = true;
    const hb = BQ('bandpass', 2600, 0.35), hg = G(0.02);
    chain(hiss, hb, hg, bed); hiss.start(); keep.push(hiss);
    const cr = ctx.createBufferSource(); cr.buffer = makeCrackle(ctx, rng); cr.loop = true;
    const cg = G(0.045);
    chain(cr, cg, bed); cr.start(); keep.push(cr);
    bed.connect(hp);
  }

  // the room the radio sits in (this is where it becomes stereo)
  const conv = ctx.createConvolver(); conv.normalize = false; conv.buffer = makeRoomIR(ctx, rng);
  const wet = G(0.18), dry = G(0.92), mix = G(1);
  radioOut.connect(dry); dry.connect(mix);
  chain(radioOut, conv, wet, mix);

  // soft limiter: a gentle compressor to catch stacked peaks, then a tanh ceiling.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -15; comp.knee.value = 9; comp.ratio.value = 6;
  comp.attack.value = 0.006; comp.release.value = 0.22;
  const makeup = G(opts.makeup != null ? opts.makeup : 0.62);
  const ceiling = ctx.createWaveShaper();
  {
    const n = 2049, c = new Float32Array(n), top = 0.84;
    for (let i = 0; i < n; i++) { const x = ((i / (n - 1)) * 2 - 1) * 2; c[i] = top * Math.tanh(x / top); }
    ceiling.curve = c;                              // input range is [-2, 2] via the 0.5 pre-gain below
  }
  const pre = G(0.5);
  const fade = G(0);
  const volume = G(0.2);
  let analyser = null, abuf = null;
  try { analyser = ctx.createAnalyser(); analyser.fftSize = 512; analyser.smoothingTimeConstant = 0; abuf = new Float32Array(512); } catch (e) { analyser = null; }
  chain(mix, comp, makeup, pre, ceiling, fade, volume, ctx.destination);
  if (analyser) fade.connect(analyser);

  // ── notes ──
  function tone(bus, t, midi, vel, dur, P, o) {
    if (!P || !(vel > 0) || !isFinite(midi) || !isFinite(t)) return;
    o = o || {};
    const now = ctx.currentTime;
    if (t < now + 0.002) t = now + 0.002;
    dur = Math.max(0.03, dur || 0.2);
    const f = midiHz(midi);
    if (!(f > 20 && f < 9000)) return;
    const human = (rng() - 0.5) * 5;               // nobody frets or tunes to the cent
    const kt = Math.pow(2, (60 - midi) / 12);
    const dScale = Math.pow(kt, P.kd || 0) * (o.dk || 1);
    const rel = (o.rel || P.r || 0.1);
    const hold = P.ring ? Math.max(dur, P.ring * (o.ringK || 1)) : dur;
    const trem = o.trem || P.trem;
    const nodes = [];
    let dest = bus, last = null, lastStop = 0;

    if (trem) {
      const tg = G(1 - trem.depth * 0.5);
      const lo = ctx.createOscillator(); lo.setPeriodicWave(wave('pick'));
      lo.frequency.value = trem.rate * (0.96 + rng() * 0.08);
      const lg = G(trem.depth * 0.5);
      lo.connect(lg); lg.connect(tg.gain); tg.connect(bus);
      lo.start(t); lo.stop(t + hold + rel * 6 + 0.05);
      nodes.push(tg, lg); dest = tg;
    }
    let vibGain = null;
    if (o.vib) {
      const v = o.vib, lo = ctx.createOscillator();
      lo.frequency.value = v.rate || 5;
      if (v.rateTo) { lo.frequency.setValueAtTime(v.rate || 5, t + (v.delay || 0)); lo.frequency.linearRampToValueAtTime(v.rateTo, t + hold); }
      vibGain = G(0);
      const vd = v.delay || 0;
      vibGain.gain.setValueAtTime(0, t + vd);
      vibGain.gain.linearRampToValueAtTime(v.depth || 15, t + vd + (v.fade || 0.25));
      lo.connect(vibGain); lo.start(t); lo.stop(t + hold + rel * 6 + 0.05);
      nodes.push(vibGain);
    }
    for (let i = 0; i < P.layers.length; i++) {
      const L = P.layers[i];
      const osc = ctx.createOscillator(), g = ctx.createGain();
      if (L.w) osc.setPeriodicWave(wave(L.w)); else osc.type = L.type || 'sine';
      osc.frequency.value = f * (L.ratio || 1);
      const det = (L.det || 0) + (o.cents || 0) + human;
      if (o.bend && o.bend.length) {
        // [[offsetSeconds, cents, timeConstant], …] — first entry is the starting pitch
        osc.detune.setValueAtTime(det + o.bend[0][1], t);
        for (let k = 1; k < o.bend.length; k++) {
          osc.detune.setTargetAtTime(det + o.bend[k][1], t + o.bend[k][0], o.bend[k][2] || 0.03);
        }
      } else osc.detune.value = det;
      if (vibGain) vibGain.connect(osc.detune);
      let peak = vel * P.level * L.g;
      if (L.vb) peak *= Math.pow(clamp(vel * 1.4, 0.05, 1.4), L.vb - 1);
      if (L.kb) peak *= Math.pow(kt, L.kb);
      const a = L.a || 0.004, d = Math.max(0.01, (L.d || 0.3) * dScale), s = L.s || 0;
      g.gain.value = 0;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      g.gain.setTargetAtTime(peak * s, t + a, d);
      g.gain.setTargetAtTime(0, t + Math.max(hold, a), rel);
      const stop = s > 0 ? t + hold + rel * 6 : Math.min(t + a + d * 7, t + hold + rel * 6);
      osc.connect(g); g.connect(dest);
      osc.start(t); osc.stop(stop + 0.02);
      nodes.push(g);
      if (stop >= lastStop) { lastStop = stop; last = osc; }
    }
    active++; made++;
    last.onended = () => {
      active--;
      for (let i = 0; i < nodes.length; i++) { try { nodes[i].disconnect(); } catch (e) { /* gone */ } }
    };
  }

  // ── percussion ──
  let noiseBuf = null;
  const noise = () => {
    if (noiseBuf) return noiseBuf;
    const len = Math.floor(ctx.sampleRate * 1.5);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = rng() * 2 - 1;
    return noiseBuf;
  };
  function nz(bus, t, type, freq, q, a, d, g) {
    const src = ctx.createBufferSource(); src.buffer = noise();
    const f = BQ(type, freq, q), e = G(0);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.setTargetAtTime(0, t + a, d);
    chain(src, f, e, bus);
    const life = a + d * 7 + 0.02;
    src.start(t, rng() * 1.0, life + 0.05); src.stop(t + life);
    active++; made++;
    src.onended = () => { active--; try { f.disconnect(); e.disconnect(); } catch (err) { /* gone */ } };
  }
  function sn(bus, t, f0, f1, tau, a, d, g, w) {
    const o = ctx.createOscillator(), e = G(0);
    if (w) o.setPeriodicWave(wave(w));
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.setTargetAtTime(f1, t, tau || 0.04);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.setTargetAtTime(0, t + a, d);
    o.connect(e); e.connect(bus);
    o.start(t); o.stop(t + a + d * 7.5 + 0.02);
    active++; made++;
    o.onended = () => { active--; try { e.disconnect(); } catch (err) { /* gone */ } };
  }
  function perc(bus, t, kind, vel, o) {
    if (!(vel > 0) || !isFinite(t)) return;
    const now = ctx.currentTime;
    if (t < now + 0.002) t = now + 0.002;
    const v = vel;
    const f = (o && o.f) || 0;
    switch (kind) {
      case 'sw':   nz(bus, t, 'bandpass', 3100, 0.8, 0.05, 0.1, 0.14 * v); break;                 // brush sweep
      case 'br':   nz(bus, t, 'bandpass', 3700, 0.9, 0.006, 0.04, 0.19 * v); break;              // brush tap
      case 'sh':   nz(bus, t, 'bandpass', 5200, 1.4, 0.008, 0.028, 0.26 * v); break;              // shaker
      case 'shL':  nz(bus, t, 'bandpass', 4800, 1.2, 0.012, 0.06, 0.26 * v); break;
      case 'tap':  sn(bus, t, 180, 140, 0.03, 0.002, 0.045, 0.13 * v, 'bass'); nz(bus, t, 'bandpass', 900, 1, 0.001, 0.012, 0.03 * v); break;
      case 'dum':  sn(bus, t, 158, 108, 0.05, 0.003, 0.15, 0.2 * v, 'bass'); nz(bus, t, 'lowpass', 520, 0.7, 0.001, 0.018, 0.05 * v); break;
      case 'tek':  nz(bus, t, 'bandpass', 2400, 2.4, 0.001, 0.028, 0.2 * v); sn(bus, t, 640, 600, 0.02, 0.001, 0.022, 0.08 * v); break;
      case 'ka':   nz(bus, t, 'bandpass', 3000, 2, 0.001, 0.02, 0.3 * v); break;
      case 'na':   sn(bus, t, f || 392, 0, 0, 0.001, 0.1, 0.09 * v); sn(bus, t, (f || 392) * 2.01, 0, 0, 0.001, 0.06, 0.03 * v); nz(bus, t, 'bandpass', 2100, 1.5, 0.001, 0.008, 0.03 * v); break;
      case 'tin':  sn(bus, t, f || 392, 0, 0, 0.001, 0.26, 0.075 * v); sn(bus, t, (f || 392) * 2.01, 0, 0, 0.001, 0.13, 0.025 * v); break;
      case 'ge':   sn(bus, t, 112, 150, 0.035, 0.004, 0.2, 0.15 * v, 'bass'); break;
      case 'ke':   nz(bus, t, 'bandpass', 520, 1.2, 0.001, 0.02, 0.4 * v); break;
      case 'wood': sn(bus, t, 1250, 0, 0, 0.001, 0.02, 0.09 * v); sn(bus, t, 3200, 0, 0, 0.001, 0.007, 0.03 * v); break;
      case 'rim':  nz(bus, t, 'bandpass', 1750, 4, 0.001, 0.016, 0.3 * v); sn(bus, t, 880, 0, 0, 0.001, 0.012, 0.08 * v); break;
      case 'click': sn(bus, t, 1650, 0, 0, 0.001, 0.028, 0.07 * v); sn(bus, t, 2480, 0, 0, 0.001, 0.016, 0.035 * v); break;
      case 'conga': sn(bus, t, 235, 205, 0.03, 0.002, 0.1, 0.16 * v, 'soft'); nz(bus, t, 'bandpass', 1200, 1.2, 0.001, 0.01, 0.03 * v); break;
      case 'kung': sn(bus, t, 150, 118, 0.05, 0.003, 0.17, 0.18 * v, 'bass'); break;
      case 'deok': nz(bus, t, 'bandpass', 1500, 3, 0.001, 0.022, 0.25 * v); sn(bus, t, 520, 500, 0.02, 0.001, 0.028, 0.1 * v); break;
      case 'bell': sn(bus, t, f || 880, 0, 0, 0.002, 0.08, 0.03 * v); sn(bus, t, (f || 880) * 1.48, 0, 0, 0.002, 0.05, 0.016 * v); break;
      default: break;
    }
  }

  // ── meter ──
  let lvl = 0, lvlAt = 0;
  function level() {
    if (!analyser) return 0;
    analyser.getFloatTimeDomainData(abuf);
    let s = 0;
    for (let i = 0; i < abuf.length; i++) s += abuf[i] * abuf[i];
    const db = 10 * Math.log10(s / abuf.length + 1e-12);
    const target = clamp((db + 46) / 34, 0, 1);            // −46 dB … −12 dB → 0 … 1
    const nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const dt = clamp((nowMs - lvlAt) / 1000, 0, 0.25); lvlAt = nowMs;
    const k = 1 - Math.exp(-dt / (target > lvl ? 0.03 : 0.22));
    lvl += (target - lvl) * k;
    return lvl < 0.004 ? 0 : lvl;
  }

  return {
    ctx, input, fade, volume, tone, perc, level,
    stats: () => ({ voices: active, made }),
    dispose() { keep.forEach((n) => { try { n.stop(); n.disconnect(); } catch (e) { /* gone */ } }); try { volume.disconnect(); } catch (e) { /* gone */ } },
  };
}
