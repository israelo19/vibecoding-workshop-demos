// Marlow Bay — a small path-following driver, used for scripted mission cars until (or unless) the shared
// driving brain in ../traffic/driver.js is available. Same surface as that one:
//
//   const d = createSimpleDriver(game, vehicle, { style, speed, path, loop });
//   d.setPath(points, { loop }) · d.setTarget(x, z) · d.update(dt) · d.done · d.stuckFor · d.dispose()
//
// It only ever writes vehicle.controls.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angleDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; return d; };

const STYLE = {
  calm: { corner: 5.5, look: 9, cap: 11 },
  brisk: { corner: 7, look: 10, cap: 15 },
  racer: { corner: 9.5, look: 12, cap: 30 },
  pursuit: { corner: 9, look: 11, cap: 28 },
};

export function createSimpleDriver(game, vehicle, opts = {}) {
  const st = STYLE[opts.style] || STYLE.calm;
  const d = {
    vehicle, done: false, stuckFor: 0, speed: opts.speed || st.cap, style: opts.style || 'calm',
    path: null, index: 0, loop: false, target: null,
  };
  let replan = 0, reverse = 0, lastX = vehicle.pos.x, lastZ = vehicle.pos.z, probe = 0;

  d.setPath = (points, o = {}) => {
    d.path = points && points.length ? points.map((p) => (Array.isArray(p) ? [p[0], p[1]] : [p.x, p.z])) : null;
    d.index = 0; d.loop = !!o.loop; d.done = !d.path; d.target = null;
    // start from the closest point ahead rather than doubling back to the first one
    if (d.path && d.path.length > 2 && !o.fromStart) {
      let best = 0, bd = Infinity;
      for (let i = 0; i < d.path.length; i++) { const q = d.path[i], dist = Math.hypot(q[0] - vehicle.pos.x, q[1] - vehicle.pos.z); if (dist < bd) { bd = dist; best = i; } }
      d.index = Math.min(d.path.length - 1, best + (bd < 8 ? 1 : 0));
    }
  };
  d.setTarget = (x, z) => {
    if (x === null || x === undefined) { d.target = null; return; }
    if (!d.target) { d.target = { x, z }; replan = 0; } else { d.target.x = x; d.target.z = z; }
    d.done = false;
  };
  function plan() {
    const t = d.target;
    const pts = game.world.findPath([vehicle.pos.x, vehicle.pos.z], [t.x, t.z]) || [];
    d.path = pts.length > 1 ? pts.slice(1) : [[t.x, t.z]];
    d.index = 0;
  }

  d.update = (dt) => {
    const c = vehicle.controls, v = vehicle;
    if (d.target) {
      replan -= dt;
      const dist = Math.hypot(d.target.x - v.pos.x, d.target.z - v.pos.z);
      if (replan <= 0) { replan = dist < 60 ? 0.5 : 1.2; plan(); }
      if (dist < 26) { d.path = [[d.target.x, d.target.z]]; d.index = 0; }   // close: home in directly
    }
    if (!d.path || d.done) { c.throttle = 0; c.steer = 0; c.brake = 1; c.handbrake = 0; return; }

    // advance along the path
    let guard = 0;
    while (guard++ < 8) {
      const q = d.path[d.index];
      const dist = Math.hypot(q[0] - v.pos.x, q[1] - v.pos.z);
      const last = d.index >= d.path.length - 1;
      if (dist > (last && !d.loop ? 4.5 : st.look)) break;
      if (last) {
        if (d.loop) d.index = 0;
        else if (!d.target) { d.done = true; c.throttle = 0; c.steer = 0; c.brake = 1; return; }
        break;
      }
      d.index++;
    }
    const q = d.path[d.index];
    const want = Math.atan2(q[0] - v.pos.x, q[1] - v.pos.z);
    const err = angleDiff(v.heading, want);
    const dist = Math.hypot(q[0] - v.pos.x, q[1] - v.pos.z);

    // stuck → back out for a moment
    probe -= dt;
    if (probe <= 0) {
      probe = 0.5;
      const moved = Math.hypot(v.pos.x - lastX, v.pos.z - lastZ);
      lastX = v.pos.x; lastZ = v.pos.z;
      if (moved < 0.5 && reverse <= 0) d.stuckFor += 0.5; else if (moved > 1.2) d.stuckFor = 0;
      if (d.stuckFor >= 1.5 && reverse <= 0) { reverse = 1.5; d.stuckFor = 0; }
    }
    if (reverse > 0) {
      reverse -= dt;
      c.throttle = -0.8; c.brake = 0; c.handbrake = 0; c.steer = clamp(2.2 * err, -1, 1);
      return;
    }

    // speed: slow for the corner ahead (look at the angle to the point after next) and for the final stop
    let cap = Math.min(d.speed, v.spec.topSpeed * 0.95);
    const turn = Math.abs(err);
    let next = 0;
    if (d.index < d.path.length - 1) { const n = d.path[d.index + 1]; next = Math.abs(angleDiff(want, Math.atan2(n[0] - q[0], n[1] - q[1]))); }
    const cornerSoon = next > 0.5 && dist < 10 + Math.abs(v.speed) * 1.4;
    if (turn > 0.35 || cornerSoon) cap = Math.min(cap, st.corner + (turn > 0.9 ? -2 : 0));
    if (!d.loop && !d.target && d.index >= d.path.length - 1) cap = Math.min(cap, Math.max(3, dist * 0.6));
    const sp = v.speed;
    c.steer = clamp(-2.4 * err, -1, 1);
    c.handbrake = 0;
    if (sp > cap + 1.5) { c.throttle = 0; c.brake = clamp((sp - cap) / 6, 0.2, 1); }
    else { c.brake = 0; c.throttle = sp < cap ? clamp((cap - sp) / 4, 0.25, 1) : 0; }
  };
  d.dispose = () => { d.path = null; d.done = true; };

  if (opts.path) d.setPath(opts.path, { loop: opts.loop });
  return d;
}
