// Marlow Bay — ACTIVITIES: our own small racing brain. Race rivals normally use the shared driver
// (src/systems/traffic/driver.js, style 'racer'); this one stands in when that file is missing or misbehaves, and it
// also powers the test autopilot that drives the player's car through game.input.
//
//   const d = createRacer(game, vehicle, { path: [[x, z], …], speed, controls })
//   d.update(dt)   once per fixed step — writes vehicle.controls (or opts.controls when given)
//   d.s, d.done, d.stuckFor, d.speed (cap, settable), d.lateral (m right of the line, settable), d.offPath, d.dispose()
import { clamp, angleDiff, roundAndResample, curvatureAt } from './lib.js';

export function createRacer(game, vehicle, opts = {}) {
  const v = vehicle, spec = v.spec;
  const P = opts.sampled || roundAndResample(opts.path || [], opts.radius || 10, 2.5, false);
  const n = P.n, pts = P.pts, step = P.step;
  const grip = 5.5 + 12.5 * (spec.grip ?? 0.8);
  const aLat = grip * (opts.latK ?? 0.7), aBrk = spec.brake * (opts.decK ?? 0.62);
  // speed profile: corner limits, then a backwards pass so it brakes in time
  const prof = new Float32Array(n);
  for (let i = 0; i < n; i++) { const k = curvatureAt(P, i); prof[i] = k > 1e-4 ? Math.sqrt(aLat / k) : 999; }
  for (let i = n - 2; i >= 0; i--) prof[i] = Math.min(prof[i], Math.sqrt(prof[i + 1] * prof[i + 1] + 2 * aBrk * step));
  const out = opts.controls || v.controls;
  const d = {
    s: 0, done: false, stuckFor: 0, speed: opts.speed > 0 ? +opts.speed : spec.topSpeed, lateral: 0, offPath: 0, i: 0, total: P.length,
    fallback: true, disposed: false,
  };
  let lat = 0, rev = 0, revSign = 1, tickN = (v.id || 0) % 3, obsBrake = 0, dodge = 0, age = 0;

  function nearest() {
    let i = d.i, best = Infinity, bi = i;
    const hi = Math.min(n - 1, i + 14);
    for (let k = Math.max(0, i - 2); k <= hi; k++) { const dx = pts[k * 2] - v.pos.x, dz = pts[k * 2 + 1] - v.pos.z, q = dx * dx + dz * dz; if (q < best) { best = q; bi = k; } }
    d.i = bi; d.offPath = Math.sqrt(best); d.s = P.s[bi];
  }
  /** look for something solid in the lane ahead: sets obsBrake (0..1) and nudges `dodge` */
  function sense(sp) {
    obsBrake = 0;
    const sh = Math.sin(v.heading), ch = Math.cos(v.heading), reach = 7 + sp * 0.75;
    let want = 0;
    for (const o of game.vehicles.list) {
      if (o === v || o.removed) continue;
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z;
      if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
      const along = dx * sh + dz * ch, side = dx * ch - dz * sh;       // side > 0 = to our left
      if (along < 1.5 || along > reach) continue;
      const clear = v.half.w + (o.half ? Math.max(o.half.w, Math.abs(Math.sin(o.heading - v.heading)) * o.half.l) : 1) + 0.5;
      if (Math.abs(side) > clear + 1.2) continue;
      const closing = sp - (o.vel.x * sh + o.vel.z * ch);
      if (Math.abs(side) < clear && closing > 1) obsBrake = Math.max(obsBrake, clamp(1.25 - (along - v.half.l - 2) / (closing * 0.9 + 3), 0, 1));
      want = side > 0 ? 1 : -1;                                        // pass on the other side (lateral is + to the right)
    }
    dodge += (want * 2.6 - dodge) * 0.3;
  }

  d.update = (dt) => {
    if (d.disposed || v.removed) return;
    age += dt;
    nearest();
    const sp = Math.abs(v.speed);
    if (d.i >= n - 2) { d.done = true; out.throttle = 0; out.brake = 1; out.steer = 0; out.handbrake = 0; return; }
    if (++tickN % 3 === 0 && opts.avoid !== false) sense(sp);
    // unstick: back out with the wheels turned the other way
    if (rev > 0) {
      rev -= dt;
      out.throttle = -1; out.brake = 0; out.steer = revSign; out.handbrake = 0;
      return;
    }
    lat += (clamp(d.lateral + dodge, -4.5, 4.5) - lat) * Math.min(1, 2.2 * dt);
    const la = clamp(3.4 + sp * 0.4, 4.5, 24);
    const j = Math.min(n - 1, d.i + Math.max(1, Math.round(la / step))), jp = Math.max(0, j - 1);
    let fx = pts[j * 2] - pts[jp * 2], fz = pts[j * 2 + 1] - pts[jp * 2 + 1];
    const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    const tx = pts[j * 2] - fz * lat, tz = pts[j * 2 + 1] + fx * lat;        // right of travel = (−fz, fx)
    const err = angleDiff(v.heading, Math.atan2(tx - v.pos.x, tz - v.pos.z));
    out.steer = clamp(-2.3 * err, -1, 1);
    // speed: what the line allows a little ahead of where we are
    const ahead = Math.min(n - 1, d.i + 1 + Math.round((sp * 0.12) / step));
    let vt = Math.min(d.speed, prof[ahead]);
    if (Math.abs(err) > 0.75) vt = Math.min(vt, 9);
    if (obsBrake > 0) vt = Math.min(vt, sp * (1 - obsBrake * 0.6));
    if (sp > vt + 0.7) { out.throttle = 0; out.brake = clamp((sp - vt) / 4.5, 0.15, 1); }
    else { out.brake = 0; out.throttle = clamp((vt - sp) / 2.5 + 0.2, 0, 1); }
    out.handbrake = 0;
    if (age > 2 && sp < 0.9 && out.throttle > 0.3 && !v.hold) {
      d.stuckFor += dt;
      if (d.stuckFor > 1.3) { rev = 1.15; revSign = out.steer > 0 ? -1 : 1; d.stuckFor = 0.4; }
    } else if (sp > 2) d.stuckFor = 0;
  };
  d.dispose = () => { d.disposed = true; if (!opts.controls && !v.removed) { v.controls.throttle = 0; v.controls.steer = 0; v.controls.brake = 0.7; } };
  /** put the car back on the line at its current progress (used when it is hopelessly wedged) */
  d.rescue = () => {
    const i = Math.min(n - 2, d.i + 2), h = Math.atan2(pts[(i + 1) * 2] - pts[i * 2], pts[(i + 1) * 2 + 1] - pts[i * 2 + 1]);
    v.teleport(pts[i * 2], pts[i * 2 + 1], h); d.stuckFor = 0; rev = 0;
  };
  return d;
}
