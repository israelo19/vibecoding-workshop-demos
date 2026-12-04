// Pegtown audio — synthesis primitives, toy-box instruments and the mixer.
// Everything takes a BaseAudioContext, so the same code runs live and inside an OfflineAudioContext.

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- engine ---

const noiseCache = new WeakMap();
function noiseBuffer(ctx) {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    const n = Math.floor(ctx.sampleRate * 2);
    buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    const rnd = mulberry32(0x9e3779b9);
    for (let i = 0; i < n; i++) d[i] = rnd() * 2 - 1;
    noiseCache.set(ctx, buf);
  }
  return buf;
}

/** Per-context synth state. `live` counts source nodes that have been started and have not ended yet. */
export function createEngine(ctx, seed = 1) {
  return { ctx, noise: noiseBuffer(ctx), rng: mulberry32(seed), live: 0, made: 0, nz: 0 };
}

function reg(E, src, tail) {
  E.live++;
  E.made++;
  src.onended = () => {
    E.live--;
    try { tail.disconnect(); } catch (e) { /* already gone */ }
  };
}

/**
 * One enveloped oscillator: linear attack, optional hold, exponential decay to silence.
 * o: { type, to, glide, bend:[[dt,f]…], cents, a, hold, vib:{ rate, cents, decay } }
 */
export function partial(E, dest, t, freq, peak, decay, o) {
  const ctx = E.ctx;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = (o && o.type) || 'sine';
  osc.frequency.setValueAtTime(clamp(freq, 20, 16000), t);
  const a = (o && o.a) || 0.002;
  const hold = (o && o.hold) || 0;
  const end = t + a + hold + decay;
  let lfo = null;
  if (o) {
    if (o.to) osc.frequency.exponentialRampToValueAtTime(clamp(o.to, 20, 16000), t + (o.glide || decay));
    if (o.bend) for (const [dt, f] of o.bend) osc.frequency.exponentialRampToValueAtTime(clamp(f, 20, 16000), t + dt);
    if (o.cents) osc.detune.setValueAtTime(o.cents, t);
    if (o.vib) {
      lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.setValueAtTime(o.vib.rate, t);
      if (o.vib.rateTo) lfo.frequency.exponentialRampToValueAtTime(o.vib.rateTo, end);
      lg.gain.setValueAtTime(o.vib.cents, t);
      lg.gain.exponentialRampToValueAtTime(Math.max(0.5, o.vib.centsTo || 1), t + (o.vib.decay || decay));
      lfo.connect(lg);
      lg.connect(osc.detune);
      lfo.start(t);
      lfo.stop(end + 0.02);
    }
  }
  const pk = Math.max(0.0002, peak);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(pk, t + a);
  if (hold) g.gain.setValueAtTime(pk, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(end + 0.02);
  reg(E, osc, g);
  return osc;
}

/** Filtered noise burst. o: { type, f, to, glide, q, a, hold } */
export function noiseHit(E, dest, t, peak, decay, o = {}) {
  const ctx = E.ctx;
  const src = ctx.createBufferSource();
  src.buffer = E.noise;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = o.type || 'bandpass';
  f.frequency.setValueAtTime(clamp(o.f || 1000, 30, 16000), t);
  if (o.to) f.frequency.exponentialRampToValueAtTime(clamp(o.to, 30, 16000), t + (o.glide || decay));
  f.Q.value = o.q == null ? 1 : o.q;
  const g = ctx.createGain();
  const a = o.a || 0.001;
  const hold = o.hold || 0;
  const end = t + a + hold + decay;
  const pk = Math.max(0.0002, peak);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(pk, t + a);
  if (hold) g.gain.setValueAtTime(pk, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  src.connect(f);
  f.connect(g);
  g.connect(dest);
  E.nz = (E.nz + 0.2137) % 1.7;
  src.start(t, E.nz);
  src.stop(end + 0.02);
  reg(E, src, g);
}

// ----------------------------------------------------------- instruments ---
// Pitched voices share the signature (E, dest, t, freq, velocity, duration, extra).
// Struck voices ring freely unless extra.damp (seconds) caps the decay, as when a player's hand mutes the bar.

const tame = (f, knee) => (f > knee ? Math.pow(knee / f, 0.7) : 1); // keep the top octaves soft, never shrill

/** Rosewood bar + soft mallet: strong fundamental, a quick 4th-harmonic "tok", felt thud. */
export function marimba(E, dest, t, f, v = 1, d, x) {
  let dec = clamp(0.9 * Math.pow(261.6 / f, 0.42), 0.22, 1.25);
  if (x && x.damp) dec = Math.min(dec, x.damp);
  const g = v * tame(f, 1000);
  partial(E, dest, t, f, 0.5 * g, dec);
  if (f * 4 < 8000) partial(E, dest, t, f * 4, 0.15 * g * v, dec * 0.2);
  if (f * 9.2 < 9000) partial(E, dest, t, f * 9.2, 0.035 * g * v, 0.03);
  noiseHit(E, dest, t, 0.1 * g, 0.02, { f: clamp(f * 4, 1400, 3800), q: 0.9 });
}

/** Thumb piano: round tine with a brief inharmonic "plink" and a little thumbnail click. */
export function kalimba(E, dest, t, f, v = 1, d, x) {
  let dec = clamp(1.2 * Math.pow(440 / f, 0.35), 0.4, 1.6);
  if (x && x.damp) dec = Math.min(dec, x.damp);
  const g = v * tame(f, 1100);
  partial(E, dest, t, f, 0.42 * g, dec, { a: 0.003 });
  partial(E, dest, t, f * 2.005, 0.06 * g, dec * 0.45);
  if (f * 5.9 < 9000) partial(E, dest, t, f * 5.9, 0.06 * g * v, 0.07);
  noiseHit(E, dest, t, 0.05 * g, 0.014, { f: 3000, q: 1.4 });
}

/** Toy piano: struck metal rods, slightly out of tune with themselves. */
export function toyPiano(E, dest, t, f, v = 1, d, x) {
  let dec = clamp(0.75 * Math.pow(523 / f, 0.3), 0.3, 1.0);
  if (x && x.damp) dec = Math.min(dec, x.damp);
  const g = v * tame(f, 1000);
  partial(E, dest, t, f, 0.3 * g, dec, { cents: -5 });
  partial(E, dest, t, f, 0.14 * g, dec * 0.9, { cents: 7, type: 'triangle' });
  partial(E, dest, t, f * 2, 0.1 * g, dec * 0.5);
  if (f * 3 < 7000) partial(E, dest, t, f * 3, 0.04 * g * v, dec * 0.3);
  if (f * 5.3 < 9000) partial(E, dest, t, f * 5.3, 0.04 * g * v, 0.09);
  noiseHit(E, dest, t, 0.05 * g, 0.01, { f: 3600, q: 0.8 });
}

/** Music-box comb: pure, long-ringing tine. */
export function musicBox(E, dest, t, f, v = 1, d, x) {
  let dec = clamp(1.5 * Math.pow(880 / f, 0.3), 0.6, 2.0);
  if (x && x.damp) dec = Math.min(dec, x.damp);
  const g = v * tame(f, 1000);
  partial(E, dest, t, f, 0.36 * g, dec, { a: 0.0015 });
  if (f * 3 < 7000) partial(E, dest, t, f * 3, 0.03 * g, dec * 0.3);
  if (f * 6.27 < 9000) partial(E, dest, t, f * 6.27, 0.035 * g * v, 0.06);
  noiseHit(E, dest, t, 0.018 * g, 0.006, { f: 3600, q: 3 });
}

/** Little glockenspiel bar: fundamental plus the 2.76× bar mode. */
export function glock(E, dest, t, f, v = 1, d, x) {
  let dec = clamp(1.7 * Math.pow(1046 / f, 0.3), 0.7, 2.2);
  if (x && x.damp) dec = Math.min(dec, x.damp);
  const g = v * tame(f, 1000);
  partial(E, dest, t, f, 0.3 * g, dec, { a: 0.001 });
  if (f * 2.76 < 8000) partial(E, dest, t, f * 2.76, 0.085 * g, dec * 0.3);
  if (f * 5.4 < 9500) partial(E, dest, t, f * 5.4, 0.035 * g * v, 0.09);
}

/** Soft plucked wooden bass: triangle through a closing low-pass over a sine. */
export function bass(E, dest, t, f, v = 1, d = 0.3) {
  const ctx = E.ctx;
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = 'triangle';
  o2.type = 'sine';
  o1.frequency.setValueAtTime(f * 1.012, t);
  o1.frequency.exponentialRampToValueAtTime(f, t + 0.03);
  o2.frequency.setValueAtTime(f, t);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.7;
  lp.frequency.setValueAtTime(Math.min(1800, f * 12), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(380, f * 4), t + 0.22);
  const g = ctx.createGain();
  const g2 = ctx.createGain();
  const pk = 0.29 * v;
  const end = t + Math.max(0.06, d);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(pk, t + 0.006);
  g.gain.setTargetAtTime(pk * 0.2, t + 0.006, 0.28); // plucked: long notes fade on their own
  g.gain.setTargetAtTime(0, end, 0.03);
  g2.gain.value = 0.26;
  o1.connect(lp);
  lp.connect(g);
  o2.connect(g2);
  g2.connect(g);
  g.connect(dest);
  o1.start(t); o2.start(t);
  o1.stop(end + 0.25); o2.stop(end + 0.25);
  reg(E, o1, g);
  reg(E, o2, g2);
  noiseHit(E, dest, t, 0.04 * v, 0.02, { type: 'lowpass', f: 700, q: 0.5 });
}

/** Warm reed-organ pad. `f` may be one frequency or an array (a whole chord in one voice). */
export function pad(E, dest, t, f, v = 1, d = 2) {
  const ctx = E.ctx;
  const freqs = Array.isArray(f) ? f : [f];
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.4;
  lp.frequency.setValueAtTime(700, t);
  lp.frequency.linearRampToValueAtTime(1300, t + d * 0.5);
  lp.frequency.linearRampToValueAtTime(800, t + d);
  const g = ctx.createGain();
  const att = Math.min(0.7, d * 0.35);
  const pk = (0.075 * v) / Math.sqrt(freqs.length);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(pk, t + att);
  g.gain.setTargetAtTime(0, t + d, 0.3);
  lp.connect(g);
  g.connect(dest);
  const stop = t + d + 1.8;
  let first = true;
  for (const fr of freqs) {
    const a = ctx.createOscillator();
    const b = ctx.createOscillator();
    a.type = 'triangle';
    b.type = 'sine';
    a.frequency.setValueAtTime(fr, t);
    b.frequency.setValueAtTime(fr, t);
    a.detune.setValueAtTime(-6, t);
    b.detune.setValueAtTime(7, t);
    a.connect(lp);
    b.connect(lp);
    a.start(t); b.start(t);
    a.stop(stop); b.stop(stop);
    reg(E, a, first ? g : a);
    reg(E, b, b);
    first = false;
  }
}

/** Friendly ghost / singing-saw lead: sine with late vibrato and a scoop into the note. x: { from } */
export function ghost(E, dest, t, f, v = 1, d = 0.5, x) {
  const ctx = E.ctx;
  const o = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  const g = ctx.createGain();
  const g2 = ctx.createGain();
  const lfo = ctx.createOscillator();
  const lg = ctx.createGain();
  const from = (x && x.from) || f * 0.94;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.1);
  o2.frequency.setValueAtTime(from * 2, t);
  o2.frequency.exponentialRampToValueAtTime(f * 2, t + 0.1);
  lfo.frequency.value = 5.3;
  lg.gain.setValueAtTime(0, t);
  lg.gain.linearRampToValueAtTime(16, t + Math.min(0.35, d * 0.6));
  lfo.connect(lg);
  lg.connect(o.detune);
  lg.connect(o2.detune);
  const pk = 0.2 * v * tame(f, 900);
  const end = t + Math.max(0.1, d * 0.92);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(pk, t + 0.07);
  g.gain.setTargetAtTime(0, end, 0.07);
  g2.gain.value = 0.1;
  o.connect(g);
  o2.connect(g2);
  g2.connect(g);
  g.connect(dest);
  const stop = end + 0.5;
  o.start(t); o2.start(t); lfo.start(t);
  o.stop(stop); o2.stop(stop); lfo.stop(stop);
  reg(E, o, g);
  reg(E, o2, g2);
}

// ------------------------------------------------------------ percussion ---

/** Felt mallet on a wooden box. */
export function thump(E, dest, t, v = 1, f = 54) {
  partial(E, dest, t, f * 3, 0.42 * v, 0.18, { to: f, glide: 0.07, a: 0.003 });
  partial(E, dest, t, f * 3.6, 0.2 * v, 0.05, { a: 0.002 });
  noiseHit(E, dest, t, 0.2 * v, 0.035, { type: 'lowpass', f: 480, q: 0.5 });
}

/** Soft brush / paper-shaker backbeat. */
export function brush(E, dest, t, v = 1) {
  noiseHit(E, dest, t, 0.26 * v, 0.11, { f: 2600, q: 0.55, a: 0.003 });
  partial(E, dest, t, 235, 0.14 * v, 0.06, { to: 185, glide: 0.05 });
}

/** Seed shaker. */
export function shaker(E, dest, t, v = 1) {
  noiseHit(E, dest, t, 0.17 * v, 0.045, { f: 6000, q: 0.9, a: 0.006 });
}

/** Woodblock / knock. Signature differs from pitched voices: (E, dest, t, freq, velocity). */
export function woodblock(E, dest, t, f = 820, v = 1) {
  partial(E, dest, t, f * 1.06, 0.4 * v, 0.07, { to: f, glide: 0.012, a: 0.001 });
  if (f * 2.42 < 9000) partial(E, dest, t, f * 2.42, 0.11 * v, 0.03, { a: 0.001 });
  noiseHit(E, dest, t, 0.14 * v, 0.014, { f: Math.min(f * 2.4, 5500), q: 1.6 });
}

export const INSTR = { marimba, kalimba, toyPiano, musicBox, glock, bass, pad, ghost };

/** Drum-kit letters used by the music patterns. */
export const PERC = {
  k: (E, d, t, v) => thump(E, d, t, v),
  s: (E, d, t, v) => brush(E, d, t, v),
  h: (E, d, t, v) => shaker(E, d, t, v),
  w: (E, d, t, v) => woodblock(E, d, t, 930, 0.7 * v),
  l: (E, d, t, v) => woodblock(E, d, t, 610, 0.75 * v),
  c: (E, d, t, v) => woodblock(E, d, t, 1480, 0.4 * v),
  t: (E, d, t, v) => woodblock(E, d, t, 2050, 0.2 * v),
};

// ----------------------------------------------------------------- mixer ---

// Same defaults as the game's settings store, so the mix is identical whether or not setVolume() is ever called.
export const DEFAULT_VOLUME = { master: 0.8, music: 0.6, sfx: 0.9 };

function makeImpulse(ctx, seconds = 1.5) {
  const sr = ctx.sampleRate;
  const n = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const rnd = mulberry32(1234 + ch * 77);
    const pre = Math.floor(sr * (0.006 + ch * 0.0015));
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const tt = (i - pre) / sr;
      const k = 0.07 + 0.45 * Math.exp(-tt * 6); // bright early, dark and woolly late
      lp += k * (rnd() * 2 - 1 - lp);
      d[i] = lp * Math.exp(-tt * 4.8);
    }
    const taps = [[0.011, 0.5], [0.017, -0.38], [0.024, 0.3], [0.031, -0.24], [0.043, 0.18]];
    for (const [tm, gn] of taps) {
      const i = Math.floor(sr * (tm + ch * 0.0023));
      if (i < n) d[i] += gn;
    }
  }
  return buf;
}

function softClipCurve() {
  // Input is pre-scaled by 0.5, so the curve spans ±2.0 full-scale: linear up to 0.7, then a rounded shoulder to 0.98.
  const n = 4097;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = ((i / (n - 1)) * 2 - 1) * 2;
    const a = Math.abs(u);
    const y = a <= 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28);
    c[i] = Math.sign(u) * y;
  }
  return c;
}

/** Compressor make-up compensation measured in Chrome for the settings below (keeps quiet signals at unity). */
const LIMITER_TRIM = 0.789;
/** Internal bus balance (user volumes multiply on top): keeps the music sitting under the effects. */
const MUSIC_BASE = 0.85;
const SFX_BASE = 1.3;

/**
 * Bus layout: music (dry + reverb send) and sfx (dry / room / hall) → sum → gentle limiter → soft clip → master.
 */
export function createMixer(ctx, destination = ctx.destination) {
  const G = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };

  const sum = G(1);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 6;
  limiter.ratio.value = 10;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.16;
  const trim = G(LIMITER_TRIM * 0.5);
  const clip = ctx.createWaveShaper();
  clip.curve = softClipCurve();
  const master = G(DEFAULT_VOLUME.master);
  sum.connect(limiter);
  limiter.connect(trim);
  trim.connect(clip);
  clip.connect(master);
  master.connect(destination);

  const reverb = ctx.createConvolver();
  reverb.buffer = makeImpulse(ctx);
  const revOut = G(1.25);
  reverb.connect(revOut);
  revOut.connect(sum);

  // music
  const musicIn = G(MUSIC_BASE), musicWet = G(MUSIC_BASE);
  const duck = G(1), duckW = G(1);
  const musicVol = G(DEFAULT_VOLUME.music), musicVolW = G(DEFAULT_VOLUME.music);
  const shelf = ctx.createBiquadFilter(); // leave air for the sfx
  shelf.type = 'highshelf';
  shelf.frequency.value = 5200;
  shelf.gain.value = -1;
  musicIn.connect(duck); duck.connect(musicVol); musicVol.connect(shelf); shelf.connect(sum);
  musicWet.connect(duckW); duckW.connect(musicVolW); musicVolW.connect(reverb);

  // sfx
  const sfxVol = G(DEFAULT_VOLUME.sfx), sfxVolW = G(DEFAULT_VOLUME.sfx);
  const dry = G(SFX_BASE), room = G(SFX_BASE), hall = G(SFX_BASE);
  const roomSend = G(0.16), hallSend = G(0.42);
  dry.connect(sfxVol); room.connect(sfxVol); hall.connect(sfxVol);
  room.connect(roomSend); hall.connect(hallSend);
  roomSend.connect(sfxVolW); hallSend.connect(sfxVolW);
  sfxVol.connect(sum);
  sfxVolW.connect(reverb);

  const vol = { ...DEFAULT_VOLUME };
  const glide = (param, v) => {
    const now = ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(v, now, 0.025);
  };

  return {
    ctx, sum, master, limiter,
    musicIn, musicWet, musicBus: musicVol, sfxBus: sfxVol,
    sfx: { dry, room, hall },
    vol,
    setVolume(v, immediate = false) {
      const set = (param, x) => (immediate ? param.setValueAtTime(x, ctx.currentTime) : glide(param, x));
      if (v.master != null) { vol.master = v.master; set(master.gain, v.master); }
      if (v.music != null) { vol.music = v.music; set(musicVol.gain, v.music); set(musicVolW.gain, v.music); }
      if (v.sfx != null) { vol.sfx = v.sfx; set(sfxVol.gain, v.sfx); set(sfxVolW.gain, v.sfx); }
    },
    /** Current duck gain (1 = not ducked). */
    get ducking() { return duck.gain.value; },
    /** Dip the music under a stinger, then let it swell back. */
    duck(depth = 0.5, hold = 1.4, release = 0.9) {
      const now = ctx.currentTime;
      for (const p of [duck.gain, duckW.gain]) {
        p.cancelScheduledValues(now);
        p.setTargetAtTime(depth, now, 0.03);
        p.setTargetAtTime(1, now + hold, release / 3);
      }
    },
  };
}
