// Marlow Bay — small shared helpers (seeded RNG, maths, event bus).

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

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Wraps an rng with convenience helpers. */
export function makeRandom(seed) {
  const rng = mulberry32(typeof seed === 'string' ? hashString(seed) : seed);
  rng.range = (a, b) => a + (b - a) * rng();
  rng.int = (a, b) => Math.floor(a + (b - a + 1) * rng());
  rng.pick = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];
  rng.chance = (p) => rng() < p;
  rng.sign = () => (rng() < 0.5 ? -1 : 1);
  rng.fork = (salt) => makeRandom(((rng() * 4294967296) ^ hashString(String(salt))) >>> 0);
  return rng;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
/** Shortest signed angle from a to b. */
export function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
  return d;
}
export function lerpAngle(a, b, t) { return a + angleDiff(a, b) * t; }
/** Frame-rate independent exponential approach factor. */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
/** heading θ ⇒ forward = (sin θ, cos θ) in (x, z). */
export const headingOf = (dx, dz) => Math.atan2(dx, dz);

export function createBus() {
  const map = new Map();
  return {
    on(evt, fn) { if (!map.has(evt)) map.set(evt, new Set()); map.get(evt).add(fn); return () => this.off(evt, fn); },
    off(evt, fn) { map.get(evt)?.delete(fn); },
    once(evt, fn) { const off = this.on(evt, (d) => { off(); fn(d); }); return off; },
    emit(evt, data) {
      const set = map.get(evt);
      if (!set) return;
      for (const fn of [...set]) {
        try { fn(data); } catch (err) { console.warn(`[bus] handler for "${evt}" threw`, err); }
      }
    },
  };
}
