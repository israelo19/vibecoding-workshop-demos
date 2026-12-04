// Marlow Bay audio — vehicle engines and tyre skid.
// An engine voice is three oscillators locked to the firing frequency (fundamental, an upper order and the
// half-order that gives the lope), driven into a soft clipper and a load-dependent low-pass, plus band noise
// that is amplitude-modulated by the firing pulses (intake hiss / diesel clatter). A ConstantSource carries
// the frequency so one parameter moves every oscillator in lock-step.

import { clamp, lerp, osc, noise, constant, gain, filter, panner, shaper, chain, glide, perc, spatial, rng32, wave } from './core.js';

const BASE = {
  fIdle: 27, fMax: 190, rB: 2, rC: 0.5, wA: 'sawtooth', wB: 'square', wC: 'sawtooth', mA: 0.5, mB: 0.2, mC: 0.3, detB: 6,
  cut: [760, 3600], q: 1.0, drive: [0.7, 1.9], body: [[380, 1.2, 4], [1250, 1.4, 3]],
  noise: [0.13, 0.12], nf: [760, 2600], nq: 0.8, am: 0.9, throb: [0.25, 0.03], lump: 0.012, resp: 0.06,
  gain: 1, pops: 0.25, hp: 52, whine: null, idleBoost: 3,
};
const P = (o) => ({ ...BASE, ...o });
const FOUR = P({ fIdle: 28, fMax: 200, mB: 0.3, cut: [820, 3300], body: [[450, 1.2, 4], [1500, 1.5, 4]], gain: 0.85, pops: 0.12 });
const SEDAN = P({ fIdle: 26, fMax: 180, mB: 0.18, cut: [720, 2800], body: [[330, 1.2, 4], [1100, 1.3, 3]], gain: 0.88, pops: 0.1 });
const SIX = P({ fIdle: 30, fMax: 170, rB: 1.5, wB: 'sawtooth', mB: 0.26, mC: 0.4, cut: [640, 2800], body: [[160, 1, 5], [520, 1.2, 3]], pops: 0.3 });
const DIESEL = P({
  fIdle: 23, fMax: 120, mB: 0.22, mC: 0.45, cut: [540, 1700], drive: [1.2, 2.2], body: [[140, 1.1, 6], [700, 1.5, 3]],
  noise: [0.34, 0.2], nf: [1900, 2600], nq: 1.4, am: 0.95, throb: [0.3, 0.1], resp: 0.11, gain: 1.05, pops: 0, idleBoost: 1.9,
});
export const ENGINE_PROFILES = {
  hatchback: FOUR,
  sedan: SEDAN,
  taxi: P({ ...SEDAN, noise: [0.2, 0.13], lump: 0.02, fIdle: 25 }),
  coupe: P({
    fIdle: 31, fMax: 235, rB: 2.01, wB: 'sawtooth', mB: 0.35, cut: [860, 4000], drive: [0.9, 2.6],
    body: [[520, 1.5, 5], [1900, 2, 5]], pops: 0.7, gain: 0.95,
  }),
  roadster: P({
    fIdle: 33, fMax: 250, rB: 2.01, wB: 'sawtooth', mB: 0.38, cut: [900, 4300], drive: [0.9, 2.7],
    body: [[600, 1.6, 5], [2200, 2, 5]], pops: 0.85, gain: 0.95,
  }),
  muscle: P({
    fIdle: 36, fMax: 165, rB: 1.5, wB: 'sawtooth', mB: 0.3, mC: 0.55, cut: [600, 2600], drive: [1.1, 2.8],
    body: [[110, 1.0, 7], [320, 1.2, 4]], throb: [0.45, 0.08], lump: 0.03, noise: [0.17, 0.14], nf: [420, 1400],
    gain: 1.15, pops: 1,
  }),
  suv: SIX,
  police: P({ ...SIX, fMax: 190, drive: [0.9, 2.4], gain: 1.05, pops: 0.4 }),
  pickup: DIESEL,
  van: P({ ...DIESEL, fIdle: 25, fMax: 135, noise: [0.28, 0.18], gain: 0.95 }),
  bus: P({
    ...DIESEL, fIdle: 19, fMax: 95, cut: [440, 1300], body: [[95, 1, 8], [420, 1.3, 3]], noise: [0.36, 0.22],
    nf: [1500, 2100], resp: 0.16, gain: 1.25, whine: [1800, 5200, 0.018], idleBoost: 1.6,
  }),
  icecream: P({
    ...DIESEL, fIdle: 24, fMax: 125, noise: [0.3, 0.18], nf: [2400, 3000], am: 0.9, lump: 0.03,
    body: [[210, 1.4, 6], [900, 2, 5]], gain: 0.9,
  }),
  scooter: P({
    fIdle: 46, fMax: 290, wA: 'square', wB: 'sawtooth', mA: 0.4, mB: 0.45, mC: 0.08, hp: 140, cut: [900, 4200], q: 2.2,
    drive: [1.0, 2.2], body: [[950, 2.5, 8], [2300, 2.5, 6]], noise: [0.09, 0.07], nf: [2500, 5000], throb: [0.1, 0],
    lump: 0.02, resp: 0.04, gain: 0.6, pops: 0.15,
  }),
};
// Per-type loudness trims, written by tests/ow-audio-calibrate.mjs so every engine peaks at its target level.
const ENGINE_TRIM = { hatchback: 0.53, sedan: 0.616, taxi: 0.616, coupe: 0.559, roadster: 0.568, muscle: 0.342, suv: 0.572, police: 0.542, pickup: 0.56, van: 0.557, bus: 0.53, icecream: 0.487, scooter: 0.604 };
// full-throttle, high-rpm level each type should reach on the engine bus (dBFS RMS)
export const ENGINE_TARGETS = { hatchback: -23.5, sedan: -24, taxi: -24, coupe: -22.5, roadster: -22.5, muscle: -21, suv: -23, police: -22, pickup: -22, van: -23, bus: -21, icecream: -23.5, scooter: -25 };
const trimmed = new Map();
export function profileFor(type) {
  const key = ENGINE_PROFILES[type] ? type : 'sedan';
  let p = trimmed.get(key);
  if (!p) { p = { ...ENGINE_PROFILES[key], gain: ENGINE_PROFILES[key].gain * (ENGINE_TRIM[key] ?? 1) }; trimmed.set(key, p); }
  return p;
}
export const engineTrim = (type) => ENGINE_TRIM[type] ?? 1;

// ---------------------------------------------------------------- one engine voice
export function buildEngineVoice(ctx, out, p, { lite = false, t0 = ctx.currentTime } = {}) {
  const cs = constant(ctx, p.fIdle, t0);
  // exhaust pulse: harmonics fall off more slowly than a sawtooth so a 27 Hz idle still purrs on small speakers
  const pulse = wave(ctx, 'exhaust', () => Array.from({ length: 56 }, (_, k) => Math.pow(k + 1, -0.8)));
  const oA = osc(ctx, p.wA === 'sawtooth' ? pulse : p.wA, 0, t0);
  const oB = osc(ctx, p.wB, 0, t0, null, p.detB);
  const oC = osc(ctx, p.wC, 0, t0);
  cs.connect(oA.frequency);
  chain(cs, gain(ctx, p.rB)).connect(oB.frequency);
  chain(cs, gain(ctx, p.rC)).connect(oC.frequency);

  const pre = gain(ctx, p.drive[0]);
  chain(oA, gain(ctx, p.mA), pre);
  chain(oB, gain(ctx, p.mB), pre);
  chain(oC, gain(ctx, p.mC), pre);
  const sh = shaper(ctx, 1.6, lite ? 'none' : '2x');
  const lp = filter(ctx, 'lowpass', p.cut[0], p.q);
  const hp = filter(ctx, 'highpass', p.hp, 0.7);
  const b1 = filter(ctx, 'peaking', p.body[0][0], p.body[0][1], p.body[0][2]);
  const b2 = filter(ctx, 'peaking', p.body[1][0], p.body[1][1], p.body[1][2]);
  const throb = gain(ctx, 1);
  const vg = gain(ctx, 0);
  const pan = panner(ctx, 0);
  chain(pre, sh, lp, hp, b1, b2, throb, vg, pan, out);

  // firing-pulse modulated noise: hiss on petrol engines, clatter on diesels
  const ns = noise(ctx, t0, null, 'white');
  const nbp = filter(ctx, 'bandpass', p.nf[0], p.nq);
  const ng = gain(ctx, p.noise[0]);
  const amG = gain(ctx, p.noise[0] * p.am);
  chain(ns, nbp, ng, b1);
  chain(oA, amG).connect(ng.gain);
  // half-order lope on the whole voice
  const throbG = gain(ctx, p.throb[0]);
  chain(oC, throbG).connect(throb.gain);

  let wh = null;
  if (p.whine && !lite) {
    wh = { o: osc(ctx, 'sine', p.whine[0], t0), g: gain(ctx, 0) };
    chain(wh.o, wh.g, vg);
  }
  const sources = [cs, oA, oB, oC, ns];
  if (wh) sources.push(wh.o);

  return {
    profile: p,
    lite,
    // r = rpm 0..1, th = throttle 0..1, wob = idle lumpiness -1..1, level = final loudness, far = 0 near … 1 distant
    apply(t, r, th, wob, level, panV = 0, far = 0, tc = 0.045) {
      const f = lerp(p.fIdle, p.fMax, r) * (1 + wob * p.lump * (1 - r) * (1 - r) * 4);
      glide(cs.offset, f, t, tc);
      const load = 0.5 + 0.5 * th;
      glide(lp.frequency, lerp(p.cut[0], p.cut[1], Math.pow(r, 0.85)) * (0.5 + 0.5 * load) * (1 - 0.6 * far), t, tc);
      glide(pre.gain, lerp(p.drive[0], p.drive[1], th) * (0.75 + 0.25 * r), t, tc);
      const n = lerp(p.noise[0], p.noise[1], Math.max(r, th * (0.3 + 0.7 * r))) * (1 - 0.5 * far);
      glide(ng.gain, n, t, tc);
      glide(amG.gain, n * p.am, t, tc);
      glide(nbp.frequency, lerp(p.nf[0], p.nf[1], r), t, tc);
      glide(throbG.gain, lerp(p.throb[0], p.throb[1], Math.min(1, r * 1.6)), t, tc);
      // The low-pass strips most of the energy at low revs, so make that up: an idle should sit roughly
      // 8 dB under full throttle, not 25.
      const loud = (0.72 + 0.28 * r) * (0.74 + 0.26 * th) * lerp(p.idleBoost, 1, Math.sqrt(r));
      glide(vg.gain, p.gain * loud * level, t, tc);
      glide(pan.pan, panV, t, 0.08);
      if (wh) {
        glide(wh.o.frequency, lerp(p.whine[0], p.whine[1], r), t, 0.12);
        glide(wh.g.gain, p.whine[2] * r * (0.3 + 0.7 * th), t, 0.12);
      }
    },
    // exhaust pop for lift-off burble
    pop(t, amt, rnd) {
      const end = t + 0.16;
      const src = noise(ctx, t, end, 'white');
      const bp = filter(ctx, 'bandpass', 110 + rnd * 190, 1.3);
      const g = gain(ctx, 0);
      perc(g.gain, t, amt * 2.2, 0.06 + rnd * 0.07, 0.003);
      chain(src, bp, g, b1);
      const th = osc(ctx, 'sine', 95 + rnd * 40, t, end);
      th.frequency.exponentialRampToValueAtTime(48, t + 0.08);
      const tg = gain(ctx, 0);
      perc(tg.gain, t, amt * 0.9, 0.09, 0.003);
      chain(th, tg, b1);
    },
    // starter motor: a quick stuttering whirr before the engine catches
    crank(t, len = 0.34) {
      const end = t + len + 0.08;
      const g = gain(ctx, 0);
      const lvl = 0.4 * p.gain;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(lvl, t + 0.02);
      g.gain.setValueAtTime(lvl, t + len);
      g.gain.linearRampToValueAtTime(0, t + len + 0.05);
      const chop = gain(ctx, 0.55);
      chain(osc(ctx, 'square', 12.5, t, end), gain(ctx, 0.45)).connect(chop.gain);
      const whirr = osc(ctx, 'sawtooth', 78, t, end);
      whirr.frequency.linearRampToValueAtTime(104, t + len);
      chain(whirr, filter(ctx, 'lowpass', 900, 1.5), chop);
      chain(noise(ctx, t, end, 'white'), filter(ctx, 'bandpass', 1700, 1.2), gain(ctx, 0.35), chop);
      chain(chop, g, pan);
    },
    release(t, fade = 0.18, die = false) {
      vg.gain.cancelScheduledValues(t);
      vg.gain.setTargetAtTime(0, t, fade / 4);
      if (die) { cs.offset.cancelScheduledValues(t); cs.offset.setTargetAtTime(p.fIdle * 0.45, t, fade / 2.5); } // revs sag as it is switched off
      for (const s of sources) s.stop(t + fade * 1.6);
    },
  };
}

// ---------------------------------------------------------------- engine manager
const MAX_AI_VOICES = 4;

export function createEngines(sh) {
  // sh: { ctx, out, listener } — ctx/out are null until the audio is unlocked
  const entries = new Map();
  const rnd = rng32(90210);
  let allocTimer = 0;

  function start(id, type) {
    let e = entries.get(id);
    if (e) {
      if (e.type !== type) { dropVoice(e); e.type = type; e.profile = profileFor(type); }
      return;
    }
    e = {
      id, type, profile: profileFor(type), rpm: 0, throttle: 0, x: 0, z: 0, isPlayer: false, hasPos: false,
      srpm: 0, sth: 0, wob: 0, burble: 0, lastTh: 0, voice: null, fresh: 99, age: 0, popAt: 0, flared: false,
    }; // fresh = seconds since the last update(); a started-but-never-updated engine stays silent
    entries.set(id, e);
  }
  function update(id, s) {
    const e = entries.get(id);
    if (!e || !s) return;
    if (Number.isFinite(s.rpm)) e.rpm = clamp(s.rpm);
    if (Number.isFinite(s.throttle)) e.throttle = clamp(s.throttle);
    if (Number.isFinite(s.x) && Number.isFinite(s.z)) { e.x = s.x; e.z = s.z; e.hasPos = true; }
    if (s.isPlayer != null) e.isPlayer = !!s.isPlayer;
    e.fresh = 0;
  }
  function dropVoice(e, fade = 0.2, die = false) {
    if (e.voice && sh.ctx) e.voice.release(sh.ctx.currentTime, fade, die);
    e.voice = null;
  }
  function stop(id) {
    const e = entries.get(id);
    if (!e) return;
    dropVoice(e, e.isPlayer ? 0.45 : 0.3, e.isPlayer);
    entries.delete(id);
  }

  function place(e) {
    if (e.isPlayer || !e.hasPos) return { gain: e.isPlayer ? 1 : 0.5, pan: 0, dist: 0 };
    return spatial(sh.listener, e.x, e.z, { ref: 6, max: 70, rolloff: 1.7 });
  }

  function allocate() {
    const ctx = sh.ctx;
    const ai = [];
    for (const e of entries.values()) {
      if (e.fresh > 1.5) { dropVoice(e); continue; } // not updated lately: its owner forgot it, so stay quiet
      if (e.isPlayer) {
        if (e.voice && e.voice.lite) dropVoice(e, 0.1); // an AI car the player just took over: give it the full voice
        if (!e.voice) {
          e.voice = buildEngineVoice(ctx, sh.out, e.profile);
          e.age = 0;
          if (!e.flared) { e.voice.crank(ctx.currentTime + 0.01); e.age = -0.3; } // turn the key first
        }
        continue;
      }
      const s = place(e);
      if (s.gain < 0.012) { dropVoice(e); continue; }
      ai.push({ e, score: s.gain * (0.6 + 0.4 * e.sth) * (e.voice ? 1.3 : 1) });
    }
    ai.sort((a, b) => b.score - a.score);
    ai.forEach(({ e }, i) => {
      if (i < MAX_AI_VOICES) {
        if (!e.voice) { e.voice = buildEngineVoice(ctx, sh.out, e.profile, { lite: true }); e.age = 0; }
      } else dropVoice(e);
    });
  }

  function tick(dt) {
    const ctx = sh.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    allocTimer -= dt;
    for (const e of entries.values()) e.fresh += dt;
    if (allocTimer <= 0) { allocTimer = 0.12; allocate(); }
    for (const e of entries.values()) {
      const p = e.profile;
      const k = 1 - Math.exp(-dt / p.resp);
      e.srpm += (e.rpm - e.srpm) * k;
      e.sth += (e.throttle - e.sth) * (1 - Math.exp(-dt / 0.05));
      e.wob += (rnd() - 0.5) * dt * 14;
      e.wob *= Math.exp(-dt * 2.5);
      e.wob = clamp(e.wob, -1, 1);
      if (!e.voice) { e.lastTh = e.throttle; continue; }
      e.age += dt;
      const s = place(e);
      const level = e.isPlayer ? 1 : s.gain * 1.1;
      const far = e.isPlayer ? 0 : clamp(s.dist / 60);
      // a small rev flare as a freshly started player engine catches
      if (e.age >= 0.5) e.flared = true; // only the first start gets the flare, not every return from the pause menu
      const flare = e.isPlayer && !e.flared ? clamp(0.5 - e.age, 0, 0.5) * 0.5 : 0;
      e.voice.apply(now, clamp(e.srpm + flare), e.sth, e.wob, level * clamp(e.age / 0.25), s.pan, far);
      // lift-off burble: throttle snapped shut at speed
      if (e.isPlayer && p.pops > 0) {
        if (e.lastTh > 0.55 && e.throttle < 0.2 && e.srpm > 0.4) e.burble = Math.max(e.burble, p.pops * clamp(e.srpm * 1.2));
        if (e.burble > 0.02) {
          e.popAt -= dt;
          if (e.popAt <= 0) {
            e.voice.pop(now + 0.01 + rnd() * 0.03, e.burble * (0.35 + rnd() * 0.65) * 0.28, rnd());
            e.popAt = 0.045 + rnd() * 0.16;
          }
          e.burble *= Math.exp(-dt * 2.2);
          if (e.throttle > 0.3) e.burble = 0;
        }
      }
      e.lastTh = e.throttle;
    }
  }

  function reset() {
    for (const e of entries.values()) dropVoice(e, 0.05);
  }

  function playerType() {
    for (const e of entries.values()) if (e.isPlayer && e.fresh < 1.5) return e.type;
    return null;
  }

  return { start, update, stop, tick, reset, playerType, get count() { return entries.size; }, voices: () => [...entries.values()].filter((e) => e.voice).length };
}

// ---------------------------------------------------------------- tyre skid
const SKID_LEVEL = 0.15;
export function buildSkid(ctx, out, t0 = ctx.currentTime) {
  const ns = noise(ctx, t0, null, 'white');
  const amp = gain(ctx, 0);
  const lp = filter(ctx, 'lowpass', 3600, 0.6);
  const hp = filter(ctx, 'highpass', 320, 0.7);
  // scrub: the broad rubber hiss
  const scrub = filter(ctx, 'bandpass', 1050, 0.9);
  const scrubG = gain(ctx, 0);
  chain(ns, scrub, scrubG, lp);
  // squeal: two narrow resonances on the noise plus a faint triangle at the same pitch
  const sq1 = filter(ctx, 'bandpass', 1150, 16);
  const sq2 = filter(ctx, 'bandpass', 1750, 20);
  const sqG = gain(ctx, 0);
  chain(ns, sq1, sqG);
  chain(ns, sq2, gain(ctx, 0.55), sqG);
  const tri = osc(ctx, 'triangle', 1150, t0);
  chain(tri, gain(ctx, 0.022), sqG);
  sqG.connect(lp);
  chain(lp, hp, amp, out);
  let wob = 0;
  const rnd = rng32(4242);
  return {
    set(t, amount, dt = 0.016) {
      const a = clamp(amount);
      wob += (rnd() - 0.5) * dt * 9;
      wob = clamp(wob * Math.exp(-dt * 1.8), -1, 1);
      const f = (980 + 420 * a) * (1 + wob * 0.05);
      glide(sq1.frequency, f, t, 0.06);
      glide(sq2.frequency, f * 1.52, t, 0.06);
      glide(tri.frequency, f, t, 0.06);
      glide(scrub.frequency, 850 + 500 * a, t, 0.08);
      glide(scrubG.gain, Math.pow(a, 0.6) * 0.9, t, 0.07);
      const s = clamp((a - 0.22) / 0.6);
      glide(sqG.gain, s * s * (3 - 2 * s) * 5.5, t, 0.09);
      glide(amp.gain, a > 0.001 ? SKID_LEVEL * (0.45 + 0.55 * a) : 0, t, 0.07);
    },
    stop(t) {
      amp.gain.setTargetAtTime(0, t, 0.03);
      ns.stop(t + 0.3);
      tri.stop(t + 0.3);
    },
  };
}
