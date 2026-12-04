// Marlow Bay — HEAT: a compact driving brain with the same interface as src/systems/traffic/driver.js.
// The Harbour Patrol uses the shared traffic driver when it is installed; this one keeps the patrol on the road
// when it is not (and is what the close-quarters pursuit tactics in patrol.js are tuned against).
//
//   const driver = createChaseDriver(game, vehicle, { style: 'calm' | 'brisk' | 'racer' | 'pursuit', speed, obeyLights, avoid });
//   driver.setPath(points, { loop, stops })   follow [[x, z]…]; stops = vertex indices that are stop lines (traffic lights)
//   driver.setTarget(x, z)                    plan along roads (world.findPath), re-plan as the target moves, home in when close
//   driver.update(dt)                         once per fixed step; writes ONLY vehicle.controls
//   driver.done · driver.stuckFor (seconds without progress) · driver.speed (cap, settable) · driver.dispose()
import { clamp, angleDiff } from '../../core/util.js';

const STYLES = {
  calm: { latG: 2.6, brakeG: 4.2, cut: 6.5, limitK: 0.8, top: 15, look0: 5, lookK: 0.55, gap: 5.5, thr: 0.55, dodge: false },
  brisk: { latG: 5.2, brakeG: 6.5, cut: 7.5, limitK: 1.2, top: 24, look0: 5.5, lookK: 0.5, gap: 4, thr: 0.8, dodge: true },
  racer: { latG: 9.5, brakeG: 9.5, cut: 9, limitK: 99, top: 99, look0: 6, lookK: 0.42, gap: 2.5, thr: 1, dodge: true },
  pursuit: { latG: 8.6, brakeG: 9, cut: 9, limitK: 99, top: 99, look0: 6, lookK: 0.45, gap: 2.5, thr: 1, dodge: true },
};

const _hit = { gap: 0, speed: 0, fx: 0, who: null, person: false };

/**
 * Nearest thing in the corridor straight ahead of `v`: another vehicle, a pedestrian or the player on foot.
 * Returns a shared record { gap /* bumper distance *\/, speed /* its speed along our heading *\/, fx /* + = to our left *\/, who, person }
 * or null when the road is clear for `range` metres.
 */
export function scanAhead(game, v, range, ignore = null, people = true) {
  const sh = Math.sin(v.heading), ch = Math.cos(v.heading), x = v.pos.x, z = v.pos.z;
  let best = range, speed = 0, bfx = 0, who = null, person = false;
  const list = game.vehicles.list, lim = range + 9;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    if (o === v || o === ignore) continue;
    const dx = o.pos.x - x, dz = o.pos.z - z;
    if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue;
    const fz = dx * sh + dz * ch;
    if (fz <= 0) continue;
    const rel = Math.abs(Math.sin(o.heading - v.heading));
    const ol = o.half.l + (o.half.w - o.half.l) * rel, ow = o.half.w + (o.half.l - o.half.w) * rel;
    const gap = fz - v.half.l - ol;
    if (gap >= best) continue;
    const fx = dx * ch - dz * sh;
    if (Math.abs(fx) > v.half.w + ow + 0.3) continue;
    if (Math.abs(o.pos.y - v.pos.y) > 2.2) continue;
    best = gap; speed = o.vel.x * sh + o.vel.z * ch; bfx = fx; who = o; person = false;
  }
  if (people) {
    const peds = game.peds && game.peds.list;
    const pr = Math.min(range, 30);
    if (peds && peds.length) {
      for (let i = 0; i < peds.length; i++) {
        const p = peds[i].pos; if (!p) continue;
        const dx = p.x - x, dz = p.z - z;
        if (dx > pr || dx < -pr || dz > pr || dz < -pr) continue;
        const fz = dx * sh + dz * ch;
        if (fz <= 0) continue;
        const gap = fz - v.half.l - 0.4;
        if (gap >= best) continue;
        const fx = dx * ch - dz * sh;
        if (Math.abs(fx) > v.half.w + 0.9) continue;
        best = gap; speed = 0; bfx = fx; who = peds[i]; person = true;
      }
    }
    const pl = game.player;
    if (pl && !pl.vehicle) {
      const dx = pl.pos.x - x, dz = pl.pos.z - z, fz = dx * sh + dz * ch;
      if (fz > 0 && fz - v.half.l - 0.4 < best && Math.abs(dx * ch - dz * sh) < v.half.w + 1.0) { best = fz - v.half.l - 0.4; speed = 0; bfx = dx * ch - dz * sh; who = pl; person = true; }
    }
  }
  if (!who) return null;
  _hit.gap = best; _hit.speed = speed; _hit.fx = bfx; _hit.who = who; _hit.person = person;
  return _hit;
}

export function createChaseDriver(game, vehicle, opts = {}) {
  const world = game.world, graph = world.nav.roadGraph, v = vehicle;
  let st = STYLES[opts.style] || STYLES.calm;
  let pts = [], n = 0, total = 0, loop = false, seg = 0, stops = null, stopK = 0;
  const cum = [], vc = [];
  let target = null, goal = null, replanT = 0, direct = false, losT = 0, td = 0;
  let reverseT = 0, reverseSteer = 0, stillT = 0, waitT = 0, dodgeT = 0, dodgeDir = 1, limit = 14, limitT = 0, sigT = 0, sigAt = Infinity, tick = 0;
  let obGap = Infinity, obSpeed = 0, obPerson = false;

  const d = {
    vehicle: v, speed: opts.speed === undefined || opts.speed === null ? Infinity : +opts.speed,
    obeyLights: !!opts.obeyLights, avoid: opts.avoid !== false, ignore: opts.ignore || null,
    done: true, stuckFor: 0, own: true,
    get style() { return opts.style || 'calm'; },
    set style(s) { if (STYLES[s]) { opts.style = s; st = STYLES[s]; } },
    get target() { return target; },
    get direct() { return direct; },
    get remaining() { return n >= 2 ? total - (cum[seg] || 0) : 0; },
    setPath, setTarget, update, dispose,
  };

  function load(points, lp) {
    pts = points || []; n = pts.length; loop = !!lp && n > 2; seg = 0; total = 0; stopK = 0; sigAt = Infinity;
    if (loop) { pts = pts.concat([pts[0]]); n++; }
    cum.length = n; vc.length = n;
    for (let i = 0; i < n; i++) { cum[i] = total; if (i < n - 1) total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); }
    for (let j = 0; j < n; j++) {
      vc[j] = Infinity;
      if (j === 0 || j === n - 1) continue;
      const ax = pts[j][0] - pts[j - 1][0], az = pts[j][1] - pts[j - 1][1], bx = pts[j + 1][0] - pts[j][0], bz = pts[j + 1][1] - pts[j][1];
      const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      if (la < 1e-3 || lb < 1e-3) continue;
      const th = Math.abs(angleDiff(Math.atan2(ax, az), Math.atan2(bx, bz)));
      if (th < 0.03) continue;
      const t = Math.min(st.cut, Math.max(1, Math.min(la, lb) * 0.5 + 0.6));
      const R = t / Math.tan(Math.min(1.5, th / 2));
      vc[j] = Math.max(3, Math.sqrt(st.latG * R));
    }
    // start where we are, not at the first point
    let bi = 0, bd = Infinity;
    for (let i = 0; i < n - 1; i++) { const q = segDist2(i); if (q < bd - 0.01) { bd = q; bi = i; } if (!loop && i >= 8 && bd < 400) break; }
    seg = bi;
  }

  let _t = 0;
  function segDist2(i) {
    const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0] - ax, bz = pts[i + 1][1] - az, l2 = bx * bx + bz * bz;
    let t = l2 > 1e-6 ? ((v.pos.x - ax) * bx + (v.pos.z - az) * bz) / l2 : 1;
    _t = t; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ax + bx * t - v.pos.x, ez = az + bz * t - v.pos.z;
    return ex * ex + ez * ez;
  }

  function setPath(points, o = {}) {
    target = null; goal = null; direct = false;
    load(points, o && o.loop);
    stops = (o && o.stops) || null;
    d.done = n < 2; stillT = 0; waitT = 0;
  }
  function setTarget(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    if (!target) { target = { x, z }; replanT = 0; losT = 0; n = 0; goal = null; }
    else { target.x = x; target.z = z; }
    d.done = false;
  }
  function plan() {
    replanT = 1.1 + Math.random() * 0.7;
    let route = null;
    try { route = world.findPath([v.pos.x, v.pos.z], [target.x, target.z]); } catch (err) { route = null; }
    if (!route || route.length < 2) route = [[v.pos.x, v.pos.z], [target.x, target.z]];
    load(route, false); stops = null;
    goal = { x: target.x, z: target.z };
  }
  function stop(c, hard = 0.7) { c.throttle = 0; c.brake = hard; c.steer = 0; c.handbrake = 0; }

  function update(dt) {
    if (v.removed) return;
    const c = v.controls;
    tick++;
    if (reverseT > 0) {
      reverseT -= dt; d.stuckFor += dt;
      c.throttle = -0.85; c.brake = 0; c.handbrake = 0; c.steer = reverseSteer;
      if (reverseT <= 0) stillT = 0;
      return;
    }
    const px = v.pos.x, pz = v.pos.z, asp = Math.abs(v.speed);
    let cap = Math.min(d.speed, st.top);
    if (st.limitK < 50) {
      limitT -= dt;
      if (limitT <= 0) { limitT = 0.8; const ne = graph.nearestEdge(px, pz, v.heading); limit = ne && ne.off < 14 ? ne.edge.speed : 11; }
      cap = Math.min(cap, limit * st.limitK);
    }
    let lx = 0, lz = 0, allow = cap, s = 0, lh = v.heading;

    if (target) {
      const tdx = target.x - px, tdz = target.z - pz; td = Math.hypot(tdx, tdz);
      if (td < (opts.arrive || 5)) { d.done = true; stop(c); return; }
      losT -= dt;
      if (losT <= 0) { losT = 0.3; direct = td < 36 && world.colliders.lineOfSight(px, pz, target.x, target.z); }
      replanT -= dt;
      if (!direct && (n < 2 || replanT <= 0 || (goal && Math.hypot(goal.x - target.x, goal.z - target.z) > Math.max(9, td * 0.14)))) plan();
    }
    if (target && direct) {
      lx = target.x; lz = target.z; lh = Math.atan2(lx - px, lz - pz);
      if (opts.stopAtTarget !== false) allow = Math.min(allow, Math.sqrt(2 * st.brakeG * 0.6 * Math.max(0, td - 4)) + 1.5);
    } else if (n >= 2) {
      for (let k = 0; k < 4 && seg < n - 2; k++) {
        const here = segDist2(seg), tr = _t;
        if (tr >= 1 || segDist2(seg + 1) + 0.2 < here) seg++; else break;
      }
      segDist2(seg);
      const tcl = _t < 0 ? 0 : _t > 1 ? 1 : _t;
      s = cum[seg] + (cum[seg + 1] - cum[seg]) * tcl;
      if (loop && seg >= n - 2 && tcl >= 0.98) { seg = 0; s = 0; stopK = 0; }
      const endDist = total - s;
      // look-ahead point
      const L = clamp(st.look0 + asp * st.lookK, 5, 28);
      let want = s + L, i = seg;
      if (loop && want > total) { want -= total; i = 0; }
      while (i < n - 2 && cum[i + 1] < want) i++;
      const segLen = cum[i + 1] - cum[i], k = segLen > 1e-6 ? clamp((want - cum[i]) / segLen, 0, 1) : 1;
      lx = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k; lz = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k;
      lh = Math.atan2(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      // corners ahead
      const scan = (asp * asp) / (2 * st.brakeG) + 16;
      for (let j = seg + 1; j < n - 1; j++) {
        const dj = cum[j] - s;
        if (dj > scan) break;
        const lim = vc[j];
        if (lim < allow) { const a = Math.sqrt(lim * lim + 2 * st.brakeG * Math.max(0, dj - 3)); if (a < allow) allow = a; }
      }
      if (!loop) {
        if (!target) {
          allow = Math.min(allow, Math.sqrt(2 * st.brakeG * 0.6 * Math.max(0, endDist - 2)) + 0.4);
          if (endDist < 2.6) { d.done = true; stop(c); return; }
        } else if (endDist < L) { lx = target.x; lz = target.z; }
      }
      // traffic lights
      if (d.obeyLights && stops && game.traffic && typeof game.traffic.signalAt === 'function') {
        while (stopK < stops.length && cum[stops[stopK]] - s < -1.5) { stopK++; sigAt = Infinity; }
        sigT -= dt;
        if (sigT <= 0 && stopK < stops.length) {
          sigT = 0.25;
          const j = stops[stopK], dj = cum[j] - s;
          sigAt = Infinity;
          if (dj < 60 && j > 0) {
            let sig = null;
            try { sig = game.traffic.signalAt(pts[j][0], pts[j][1], Math.atan2(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1])); } catch (err) { sig = null; }
            if (sig === 'red' || (sig === 'amber' && dj > (asp * asp) / (2 * st.brakeG) + 2)) sigAt = cum[j];
          }
        }
        if (sigAt < Infinity) allow = Math.min(allow, Math.sqrt(2 * st.brakeG * 0.6 * Math.max(0, sigAt - s - 1.2)));
      }
    } else { d.done = !target; stop(c); return; }

    // things in the way
    let waiting = false;
    if (d.avoid) {
      if ((tick & 1) === 0 || obGap < 12) {
        const o = scanAhead(game, v, Math.min(70, (asp * asp) / (2 * st.brakeG) + 9 + asp * 0.5), d.ignore, (tick & 7) === 0 || obPerson);
        if (o) {
          obGap = o.gap; obSpeed = Math.max(0, o.speed); obPerson = o.person;
          if (st.dodge || waitT > 4) { dodgeDir = o.fx > 0.15 ? -1 : 1; dodgeT = o.person ? 1.2 : 0.7; }
        } else { obGap = Infinity; obPerson = false; }
      }
      if (obGap < Infinity) {
        const g = obPerson ? Math.max(st.gap, 3.5) : st.gap;
        let a = obSpeed + Math.sqrt(2 * st.brakeG * 0.7 * Math.max(0, obGap - g));
        if (st.dodge && !obPerson && obGap > 1.2) a = Math.max(a, Math.min(cap, 7));
        if (a < allow) allow = a;
        if (allow < 1 && asp < 1) { waiting = true; waitT += dt; }
      }
    }
    if (!waiting) waitT = Math.max(0, waitT - dt * 2);
    if (sigAt < Infinity && allow < 1) waiting = true;
    if (dodgeT > 0) { dodgeT -= dt; const off = dodgeDir * 2.7; lx += Math.cos(lh) * off; lz += -Math.sin(lh) * off; }

    // steer
    const err = angleDiff(v.heading, Math.atan2(lx - px, lz - pz)), aerr = Math.abs(err);
    c.steer = clamp(-2.4 * err, -1, 1);
    if (aerr > 0.55) allow = Math.min(allow, 7 + 20 * Math.max(0, 1 - (aerr - 0.55) / 1.1));
    if (aerr > 2.1 && asp < 3.5 && !waiting) { reverseT = 0.9 + Math.random() * 0.4; reverseSteer = err > 0 ? 1 : -1; return; }

    // throttle / brake
    const dv = allow - v.speed;
    c.handbrake = 0;
    if (dv > 0.4) { c.throttle = clamp(dv * 0.4, 0.14, st.thr); c.brake = 0; }
    else if (dv < -1) { c.throttle = 0; c.brake = clamp(-dv * 0.2, 0.08, 1); }
    else { c.throttle = allow > 1 ? 0.1 : 0; c.brake = allow < 0.5 ? 0.6 : 0; }

    // stuck?
    if (allow > 2 && asp < 0.7 && !waiting) { stillT += dt; d.stuckFor += dt; }
    else { stillT = Math.max(0, stillT - dt * 3); if (asp > 3) d.stuckFor = 0; }
    if (stillT > 1.1) { reverseT = 1.0 + Math.random() * 0.7; reverseSteer = err > 0 ? 1 : -1; stillT = 0; }
  }

  function dispose() { const c = v.controls; if (c && !v.removed) { c.throttle = 0; c.steer = 0; c.brake = 0.4; } d.done = true; target = null; n = 0; }

  if (opts.path) setPath(opts.path, { loop: opts.loop });
  return d;
}
