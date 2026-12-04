// Marlow Bay — HEAT: the Harbour Patrol's cruisers.
//
// Two cruisers always roam the streets near the player as ordinary careful traffic. When the player is wanted the
// dispatcher sends more (1 → 6 with the level), each appearing out of sight on a road that leads towards the player.
// A cruiser is in one of these modes:
//   patrol   calm lane driving on a random walk of the road graph (lights off)
//   chase    wanted: by road to where the player is (or was last seen); once it can see the player and is close it
//            switches to its own close-quarters steering — a slot behind, beside or ahead of the player — to box them in
//            rather than ram them. With no line of sight it searches the streets around the last sighting.
//   leave    stood down: lights off, drives away calmly and is removed once nobody can see it
// Roadblocks (level 4–5) are two parked cruisers nose to nose with cones and barriers, placed on the road the player
// is predicted to take.
import { clamp, angleDiff, makeRandom } from '../../core/util.js';
import { scanAhead } from './chase.js';
import { createLightbars } from './lights.js';

const QUOTA = [0, 1, 2, 3, 4, 6];
const AMBIENT = 2, MAX_UNITS = 9, RING = 175;
const HL = 2.4, HW = 0.95;                       // cruiser half extents
const NAMES = ['Pell', 'Okafor', 'Dunmore', 'Vasquez', 'Tully', 'Adeyemi', 'Marsh', 'Quill', 'Hartigan', 'Nwosu'];
const SOLID = (c) => !c.soft && c.y1 > 0.6;
// How good the patrol is at each level: share of the player's top speed and acceleration they may use, and how stale
// (seconds) their picture of the player is when steering round them. Low levels can be outrun and out-turned.
const SKILL = [0.78, 0.78, 0.84, 0.9, 0.96, 1.0], LAG = [0.5, 0.5, 0.42, 0.34, 0.26, 0.18];
const HIST = 64;

export function createPatrol(game, S, hooks) {
  const world = game.world, graph = world.nav.roadGraph, colliders = world.colliders;
  const rng = makeRandom(20251);
  const units = [], blocks = [], officerPool = [];
  let nextUnit = 1, officerN = 0, spawnCool = 0, ambientCool = 0, blockCool = 6, manageT = 0, roleT = 0, lateT = 0, gapSide = 1;
  const P = { x: 0, z: 0, y: 0, heading: 0, speed: 0, fx: 0, fz: 1, lx: 1, lz: 0, hl: 0.4, hw: 0.4, veh: null, onFoot: true, top: 12 };
  const cam = { x: 0, z: 0 };
  let bars = null;
  try { bars = createLightbars(game); } catch (err) { bars = null; }
  // the player as the cruisers perceive them in close pursuit: a fraction of a second ago
  const Q = { x: 0, z: 0, speed: 0, fx: 0, fz: 1, lx: 1, lz: 0 };
  const hx = new Float32Array(HIST), hz = new Float32Array(HIST), hh = new Float32Array(HIST), hs = new Float32Array(HIST);
  let hi = 0, hn = 0, thrLimit = 1;

  // ---------------------------------------------------------------------------------------------- helpers
  function refreshPlayer() {
    const pl = game.player, v = pl.vehicle;
    P.veh = v; P.onFoot = !v;
    if (v) {
      P.x = v.pos.x; P.z = v.pos.z; P.y = v.pos.y;
      const sp = Math.hypot(v.vel.x, v.vel.z);
      P.speed = sp; P.heading = sp > 3 ? Math.atan2(v.vel.x, v.vel.z) : v.heading;
      P.hl = v.half.l; P.hw = v.half.w; P.top = v.spec.topSpeed;
    } else {
      P.x = pl.pos.x; P.z = pl.pos.z; P.y = pl.pos.y; P.speed = pl.moveSpeed || 0; P.heading = pl.heading; P.hl = 0.4; P.hw = 0.4; P.top = 12;
    }
    P.fx = Math.sin(P.heading); P.fz = Math.cos(P.heading); P.lx = P.fz; P.lz = -P.fx;
    const c = game.camera && game.camera.camera ? game.camera.camera.position : null;
    cam.x = c ? c.x : P.x; cam.z = c ? c.z : P.z;
    hi = (hi + 1) % HIST; hx[hi] = P.x; hz[hi] = P.z; hh[hi] = P.heading; hs[hi] = P.speed; if (hn < HIST) hn++;
    const back = Math.min(hn - 1, Math.round(LAG[clamp(S.stars, 0, 5)] * 60)), k = (hi - back + HIST) % HIST;
    // (a teleport or a change of car makes the old picture meaningless)
    if (Math.abs(hx[k] - P.x) + Math.abs(hz[k] - P.z) > 40) { Q.x = P.x; Q.z = P.z; Q.speed = P.speed; Q.fx = P.fx; Q.fz = P.fz; }
    else { Q.x = hx[k]; Q.z = hz[k]; Q.speed = hs[k]; Q.fx = Math.sin(hh[k]); Q.fz = Math.cos(hh[k]); }
    Q.lx = Q.fz; Q.lz = -Q.fx;
  }
  const vehDist = () => (game.quality && game.quality.vehicleDistance) || 210;
  /** true when neither the player nor the camera could see a car standing at (x, z) */
  function hidden(x, z) {
    const d = Math.hypot(x - P.x, z - P.z);
    if (d > vehDist() + 4) return true;
    if (d < 30) return false;
    return !colliders.lineOfSight(P.x, P.z, x, z) && !colliders.lineOfSight(cam.x, cam.z, x, z);
  }
  function clearOfVehicles(x, z, r) {
    const list = game.vehicles.list;
    for (let i = 0; i < list.length; i++) { const o = list[i]; if (Math.abs(o.pos.x - x) < r && Math.abs(o.pos.z - z) < r) return false; }
    return true;
  }

  function officer() {
    if (officerPool.length) return officerPool.pop();
    const M = game.M, r = makeRandom(4100 + officerN * 53);
    let app;
    try { app = M.randomAppearance ? M.randomAppearance(r) : M.defaultAppearance(); } catch (err) { app = M.defaultAppearance(); }
    app = { ...app, top: 'shirt', topColor: '#2757C9', bottom: 'jeans', bottomColor: '#111C36', shoes: 'boots', shoeColor: '#3B4048', hat: 'cap', hatColor: '#2757C9', glasses: r() < 0.3 ? 'shades' : 'none', extra: 'none' };
    let group = null;
    try { group = (M.buildCrowdCharacter || M.buildCharacter)(app); } catch (err) { group = null; }
    return { group, name: 'Officer ' + NAMES[officerN++ % NAMES.length], appearance: app, patrol: true };
  }

  // ---------------------------------------------------------------------------------------------- units
  function makeUnit(v, mode) {
    v.ai = v.ai || { patrol: true }; v.tags.patrol = true; v.controls.handbrake = 0; v.wake();
    if (!v.driver) { const o = officer(); try { game.vehicles.setDriver(v, o); } catch (err) { v.driver = o; } }
    const u = {
      id: nextUnit++, v, driver: null, mode: null, role: 'tail', sees: false, los: false, seesT: -99, losT: Math.random() * 0.2, dist: 999,
      blip: game.markers.addBlip({ x: v.pos.x, z: v.pos.z, kind: 'police', label: 'Harbour Patrol' }),
      cap: 30, direct: false, lane: false, kept: false, waitT: 0, pedTries: 0, honked: false, dodgeT: 0, dodgeDir: 1, side: 1, revT: 0, revSteer: 0, stillT: 0, whiskT: 0, wf: Infinity, wBias: 0, hold: false,
      pvx: 0, pvz: 0, goal: null, goalT: 0, searching: false, walkEnd: null, walkT: 0, sirenOn: false, born: game.elapsed, lastX: v.pos.x, lastZ: v.pos.z, idleT: 0,
    };
    units.push(u);
    setMode(u, mode);
    look(u);
    return u;
  }
  function spawnUnit(at, mode) {
    const v = game.vehicles.spawn('police', { x: at.x, z: at.z, heading: at.heading, parked: false });
    const go = mode === 'chase' ? 12 : 6;
    v.vel.set(Math.sin(at.heading) * go, 0, Math.cos(at.heading) * go); v.speed = go;
    return makeUnit(v, mode);
  }
  function setMode(u, mode) {
    if (u.mode === mode && u.driver) return;
    if (u.driver) { try { u.driver.dispose(); } catch (err) { /* ignore */ } }
    u.mode = mode; u.direct = false; u.goal = null; u.searching = false; u.walkEnd = null; u.revT = 0; u.stillT = 0;
    const style = mode === 'chase' ? 'pursuit' : 'calm';
    u.driver = hooks.makeDriver(u.v, { style, obeyLights: mode !== 'chase', avoid: true, group: 'patrol', stopAtEnd: mode !== 'chase' });
    u.v.siren = mode === 'chase';
    if (mode !== 'chase') siren(u, false);
  }
  function siren(u, on) {
    if (u.sirenOn === on && !on) return;
    u.sirenOn = on;
    try { game.audio.siren(u.v.id, on, u.v.pos.x, u.v.pos.z); } catch (err) { /* ignore */ }
  }
  function removeUnit(u, keepVehicle = false) {
    const i = units.indexOf(u); if (i >= 0) units.splice(i, 1);
    if (u.driver) { try { u.driver.dispose(); } catch (err) { /* ignore */ } u.driver = null; }
    if (u.blip) { u.blip.remove(); u.blip = null; }
    u.sirenOn = true; siren(u, false);
    const v = u.v;
    v.siren = false; v.ai = null;
    if (keepVehicle || v.removed) return;
    const d = v.driver;
    if (d && d.patrol) { try { game.vehicles.setDriver(v, null); } catch (err) { v.driver = null; } if (d.group) officerPool.push(d); }
    v.dispose();
  }
  const unitOf = (vehicle) => units.find((u) => u.v === vehicle) || null;
  /** the player is taking this cruiser: stop driving it (the engine ejects the officer) */
  function release(vehicle) {
    const u = unitOf(vehicle);
    if (u) removeUnit(u, true);
    for (const b of blocks) { const i = b.cars.indexOf(vehicle); if (i >= 0) b.cars.splice(i, 1); }
    vehicle.siren = false;
    try { game.audio.siren(vehicle.id, false, 0, 0); } catch (err) { /* ignore */ }
  }

  // ---------------------------------------------------------------------------------------------- where to appear
  function findSpawn({ min = 130, max = 260, prefer = null, relax = false } = {}) {
    let best = null, bestScore = -Infinity;
    const vd = vehDist();
    for (const node of graph.nodes) {
      const dx = node.x - P.x, dz = node.z - P.z, d = Math.hypot(dx, dz);
      if (d < min || d > max) continue;
      let hid = null;
      for (const eid of node.out) {
        const e = graph.edges[eid];
        if (e.length < 26 || e.kind === 'bridge') continue;
        const hx = Math.sin(e.heading), hz = Math.cos(e.heading);
        const toP = -(dx * hx + dz * hz) / d;
        if (toP < 0.1) continue;
        const pt = graph.pointAt(e, Math.min(12, e.length * 0.3));
        if (hid === null) hid = d > vd + 4 || (relax && d > 205) || hidden(pt.x, pt.z);
        if (!hid) break;
        if (!clearOfVehicles(pt.x, pt.z, 8)) continue;
        let score = toP * 1.4 - Math.abs(d - (min + max) * 0.5) / 90 + rng() * 0.7 - (e.quiet ? 0.4 : 0);
        const bx = dx / d, bz = dz / d;
        if (prefer) score += 1.6 * (bx * prefer.x + bz * prefer.z);
        for (const u of units) {                    // come from somewhere the others are not
          if (u.dist > 400) continue;
          const ux = u.v.pos.x - P.x, uz = u.v.pos.z - P.z, ud = Math.hypot(ux, uz) || 1;
          score -= Math.max(0, (ux * bx + uz * bz) / ud) * 0.5;
        }
        if (score > bestScore) { bestScore = score; best = { x: pt.x, z: pt.z, heading: pt.heading }; }
      }
    }
    return best;
  }

  // ---------------------------------------------------------------------------------------------- ambient patrol
  function chooseNext(e, away) {
    let best = null, bw = -1;
    for (const nx of e.next) {
      const o = graph.edges[nx.edge], node = graph.nodes[o.to];
      let w = nx.turn === 'straight' ? 3 : nx.turn === 'uturn' ? 0.04 : 1.4;
      if (o.quiet) w *= 0.45;
      const d = Math.hypot(node.x - P.x, node.z - P.z);
      w *= away ? 0.25 + d / 220 : Math.exp(-Math.abs(d - RING) / 130);
      const r = w * (0.3 + rng());
      if (r > bw) { bw = r; best = nx; }
    }
    return best;
  }
  function buildWalk(u, length, away) {
    const v = u.v, ne = graph.nearestEdge(v.pos.x, v.pos.z, v.heading);
    if (!ne) return null;
    let e = ne.edge;
    const pts = [], stops = [];
    const push = (x, z) => { const l = pts[pts.length - 1]; if (!l || Math.hypot(l[0] - x, l[1] - z) > 0.4) pts.push([x, z]); };
    const d0 = clamp(ne.dist, 0, Math.max(0, e.length - 1));
    const p0 = graph.pointAt(e, d0);
    push(p0.x, p0.z);
    let run = 0;
    for (let i = 1; i < e.points.length; i++) {
      run += Math.hypot(e.points[i][0] - e.points[i - 1][0], e.points[i][1] - e.points[i - 1][1]);
      if (run > d0 + 0.5) push(e.points[i][0], e.points[i][1]);
    }
    let acc = e.length - d0;
    for (let guard = 0; guard < 40 && acc < length; guard++) {
      const nx = chooseNext(e, away);
      if (!nx) break;
      stops.push(pts.length - 1);
      for (const p of nx.points) push(p[0], p[1]);
      e = graph.edges[nx.edge];
      for (const p of e.points) push(p[0], p[1]);
      acc += nx.length + e.length;
    }
    if (pts.length < 2) return null;
    return { pts, stops };
  }
  function patrolStep(u, dt) {
    const v = u.v;
    u.walkT -= dt;
    const end = u.walkEnd;
    if (!end || u.driver.done || (u.walkT <= 0 && Math.hypot(end[0] - v.pos.x, end[1] - v.pos.z) < 70)) {
      const w = buildWalk(u, 520, u.mode === 'leave');
      u.walkT = 2;
      if (w) { u.driver.setPath(w.pts, { stops: w.stops }); u.walkEnd = w.pts[w.pts.length - 1]; }
      else if (!end) { u.driver.setTarget(P.x + (rng() - 0.5) * 300, P.z + (rng() - 0.5) * 300); u.walkEnd = [v.pos.x, v.pos.z]; u.walkT = 6; }
    }
    u.driver.update(dt);
  }

  // ---------------------------------------------------------------------------------------------- pursuit
  function look(u) {
    const v = u.v, dx = v.pos.x - P.x, dz = v.pos.z - P.z, d = Math.hypot(dx, dz);
    u.dist = d;
    if (d > 110) { u.los = false; u.sees = false; return; }
    u.los = d < 8 || colliders.lineOfSight(v.pos.x, v.pos.z, P.x, P.z);
    u.sees = u.los && d < S.vision;
    if (u.sees) u.seesT = game.elapsed;
  }
  function slot(u, out) {
    const ps = Q.speed, pad = S.cornered ? 1.7 : 0.35, L = P.hl + HL, W = P.hw + HW;
    let sx = 0, sz = 0;
    switch (u.role) {
      case 'flank': sx = (W + 0.9 + pad) * u.side; sz = 0.6 + Math.min(4, ps * 0.12); break;
      case 'front': sx = 0; sz = L + 1.6 + pad + ps * 0.4; break;
      case 'wing': sx = 5.4 * u.side; sz = -(L + 8 + ps * 0.3); break;
      default: sx = 0; sz = -(L + 1.1 + pad + ps * 0.22);
    }
    out.x = sx; out.z = sz;
    return out;
  }
  const _s = { x: 0, z: 0 };
  function whiskers(u) {
    const v = u.v, h = v.heading, len = 7 + Math.abs(v.speed) * 0.55, x = v.pos.x, z = v.pos.z;
    const f = colliders.raycast(x, z, Math.sin(h), Math.cos(h), len + 6, SOLID);
    u.wf = f ? f.dist : Infinity;
    const l = colliders.raycast(x, z, Math.sin(h + 0.42), Math.cos(h + 0.42), len, SOLID), r = colliders.raycast(x, z, Math.sin(h - 0.42), Math.cos(h - 0.42), len, SOLID);
    u.wBias = clamp(((r ? r.dist : len) - (l ? l.dist : len)) / len, -1, 1) * 0.9;
  }

  /** close quarters: steer for a slot around the player. Returns false when the road driver should take over. */
  function directStep(u, dt) {
    const v = u.v, c = v.controls, ux = v.pos.x, uz = v.pos.z, usp = v.speed, ausp = Math.abs(usp);
    if (u.revT > 0) { u.revT -= dt; c.throttle = -0.85; c.brake = 0; c.handbrake = 0; c.steer = u.revSteer; return true; }
    const dxp = ux - P.x, dzp = uz - P.z;
    // where we are in the player's frame — as we perceive them (a moment ago) and as they really are (for not hitting them)
    const dxq = ux - Q.x, dzq = uz - Q.z;
    const rx = dxq * Q.lx + dzq * Q.lz, rz = dxq * Q.fx + dzq * Q.fz;
    const rxNow = dxp * P.lx + dzp * P.lz, rzNow = dxp * P.fx + dzp * P.fz;
    let ax, az, want, hold = false, ignore = null;

    if (P.onFoot) {
      // pull up short of someone on foot — never run them down
      ax = P.x; az = P.z;
      const d = Math.hypot(dxp, dzp);
      want = Math.min(u.cap, 18, Math.sqrt(2 * 6 * Math.max(0, d - 5.2)));
      hold = d < 6.2;
    } else {
      slot(u, _s);
      // at speed the cruisers hold formation along the player's line of travel; at a crawl they simply go to their slot
      u.lane = u.lane ? Q.speed > 6.5 : Q.speed > 10;
      const clear = P.hw + HW + 0.75, overlap = P.hl + HL + 0.8;
      const facing = Math.sin(v.heading) * Q.fx + Math.cos(v.heading) * Q.fz;
      if (!u.lane) {
        const lead = P.speed * 0.6;
        let sx = _s.x, sz = _s.z + lead;
        const ds = Math.hypot(P.x + P.lx * sx + P.fx * sz - ux, P.z + P.lz * sx + P.fz * sz - uz);
        // a slot on the far end of their car: go round by the side we are on, not through them
        if (Math.abs(_s.x) < clear && (_s.z > 0 ? rzNow < overlap : rzNow > -overlap)) {
          sx = (rxNow >= 0 ? 1 : -1) * (clear + 1.4);
          sz = _s.z > 0 ? Math.min(rzNow + 7, _s.z + lead) : Math.max(rzNow - 7, _s.z + lead);
        }
        ax = P.x + P.lx * sx + P.fx * sz; az = P.z + P.lz * sx + P.fz * sz;
        want = Math.min(u.cap, 22, P.speed * 0.9 + Math.sqrt(2 * 5.5 * Math.max(0, ds - 0.7)));
        if (u.role === 'front' && ds < 4 && P.speed > 3) want = Math.max(0, P.speed - 3);   // in place ahead of them: ease them to a stop
        // close enough is good enough: a car cannot park on a pin, and circling for the perfect spot looks daft
        const off = Math.abs(angleDiff(v.heading, Math.atan2(ax - ux, az - uz)));
        hold = P.speed < 1.6 && (ds < 2.2 || (ds < 3.8 && off > 1.1) || (ds < 4 && u.hold));
      } else if (facing < -0.25 && rz > -(overlap + 3)) {
        // coming the other way: a head-on block would be a coin toss, not a chase — keep to our own side, slow right
        // down and swing round behind them as they go by
        const side = (rxNow >= 0 ? 1 : -1) * Math.max(Math.abs(rxNow), clear + 1.2);
        const pz2 = rzNow - 14;
        ax = P.x + P.lx * side + P.fx * pz2; az = P.z + P.lz * side + P.fz * pz2;
        want = Math.min(u.cap, rzNow > 40 ? 16 : 8);
      } else {
        let laneX = _s.x;
        if (Math.abs(_s.x) < clear) {                              // a slot on the player's own line: go round, not through
          const there = _s.z > 0 ? rz > overlap : rz < -overlap;
          if (!there) laneX = (rx >= 0 ? 1 : -1) * clear;
        }
        const la = clamp(5 + ausp * 0.42, 6, 18);
        ax = Q.x + Q.lx * laneX + Q.fx * (rz + la); az = Q.z + Q.lz * laneX + Q.fz * (rz + la);
        const ez = _s.z - rz;
        want = Q.speed + clamp(ez * 0.85, -8, 11);
        if (ez > 28) want = u.cap;
        if (ez < 0) want = Math.max(want, Q.speed * 0.5);                               // ahead of our slot: let them come to us, do not park
        // in place ahead of them: brake-check, gently
        if (u.role === 'front' && Math.abs(ez) < 4 && Math.abs(rx) < 1.6) want = Math.min(want, Math.max(4, Q.speed - 2.5));
        // never punt them from behind (judged on where they really are)
        if (Math.abs(rxNow) < clear * 0.9 && rzNow < 0 && -rzNow - (P.hl + HL) < 4 + ausp * 0.25 && usp > P.speed + 1) want = Math.min(want, Math.max(0, P.speed - 1));
        want = clamp(want, 0, u.cap);
        ignore = Math.abs(rxNow) < clear * 0.9 && rzNow < 0 ? null : P.veh;
      }
    }
    u.hold = hold;
    if (hold) { c.throttle = 0; c.brake = 1; c.handbrake = ausp < 0.5 ? 1 : 0; c.steer = 0; u.stillT = 0; return true; }

    const err = angleDiff(v.heading, Math.atan2(ax - ux, az - uz)), aerr = Math.abs(err);
    let steer = -2.6 * err;
    if (aerr > 0.5) want = Math.min(want, 8 + 22 * Math.max(0, 1 - (aerr - 0.5) / 1.1));
    if (aerr > 2.0 && ausp < 4 && Math.hypot(ax - ux, az - uz) > 6) { u.revT = 0.95; u.revSteer = err > 0 ? 1 : -1; return true; }
    const raw = want;                                   // what we would do on an empty road
    u.whiskT -= dt;
    if (u.whiskT <= 0) { u.whiskT = 0.13; whiskers(u); }
    if (u.wf < Infinity) want = Math.min(want, Math.sqrt(2 * 8 * Math.max(0, u.wf - v.half.l - 1.2)) + 1.5);
    steer += u.wBias;
    let blockSide = 0;
    const o = scanAhead(game, v, Math.min(50, (ausp * ausp) / 16 + 8), ignore, true);
    if (o && o.who === P.veh && o.gap < 2.6 && P.speed < 2 && !u.lane) {
      // nose to their bodywork and they are not moving: this is as boxed-in as it gets
      u.hold = true; u.stillT = 0;
      c.throttle = 0; c.brake = 1; c.steer = 0; c.handbrake = ausp < 0.5 ? 1 : 0;
      return true;
    }
    if (o) {
      const g = o.person ? 3.6 : 2.2;
      const a = Math.max(0, o.speed) + Math.sqrt(2 * 8 * Math.max(0, o.gap - g));
      blockSide = o.fx > 0 ? 1 : -1;
      if (u.dodgeT > 0 && !o.person && o.gap > 0.4) want = Math.min(want, Math.max(a, 3));       // squeezing past
      else want = Math.min(want, a);
      if (!o.person && o.gap < 14) steer += o.fx > 0 ? 0.55 : -0.55;
      if (o.person && a < 1 && raw > 2 && (ausp < 1 || u.waitT > 0.3)) {
        // someone is standing in the road: a blip of the horn, then edge round them (backing up first if they are on the bumper)
        u.waitT += dt;
        if (u.waitT > 0.8 && !u.honked) { u.honked = true; try { v.horn(); } catch (err2) { /* ignore */ } }
        // (after backing off once already, walking pace round them is fine — nobody is going anywhere otherwise)
        if (u.waitT > (u.pedTries ? 0.9 : 1.6) && (o.gap > 0.9 || u.pedTries > 0)) { want = Math.min(raw, 2.1); steer = o.fx > 0 ? 1 : -1; }
        else if (u.waitT > 2.4) { u.waitT = 0; u.pedTries++; u.revT = 0.9; u.revSteer = o.fx > 0 ? -1 : 1; u.dodgeT = 2.6; u.dodgeDir = o.fx > 0 ? 1 : -1; return true; }
      } else if (!o.person || a > 1) { u.waitT = 0; u.honked = false; }
    } else { u.waitT = 0; u.honked = false; if (ausp > 6) u.pedTries = 0; }
    if (u.dodgeT > 0) { u.dodgeT -= dt; steer += u.dodgeDir * 0.75; }
    // wanted to go, did not: back out, swing the nose away from whatever it is and try round the other side
    if (raw > 2 && ausp < 0.7 && !(o && o.person)) u.stillT += dt; else u.stillT = Math.max(0, u.stillT - dt * 2.5);
    if (u.stillT > 1.15) {
      const away = blockSide || (u.wBias > 0 ? 1 : u.wBias < 0 ? -1 : rng() < 0.5 ? 1 : -1);       // + = thing is on our left
      u.revT = 0.8 + rng() * 0.8; u.revSteer = -away; u.stillT = 0; u.dodgeT = 2.6; u.dodgeDir = away;
      return true;
    }
    c.steer = clamp(steer, -1, 1); c.handbrake = 0;
    // facing the wrong way with speed on: handbrake the tail round
    if (aerr > 1.45 && usp > 7) { c.throttle = 0; c.brake = 0; c.handbrake = 1; c.steer = err > 0 ? -1 : 1; return true; }
    const dv = want - usp;
    if (dv > 0.4) { c.throttle = clamp(dv * 0.45, 0.15, thrLimit); c.brake = 0; }
    else if (dv < -0.8) { c.throttle = 0; c.brake = clamp(-dv * 0.22, 0.1, 1); }
    else { c.throttle = want > 1 ? 0.12 : 0; c.brake = want < 0.4 ? 0.7 : 0; }
    return true;
  }

  function searchGoal(u) {
    const ls = S.lastSeen;
    u.goalT = 14;
    if (!u.searching) {
      // first: where they were last seen, nudged the way they were heading
      u.searching = true;
      const k = Math.min(55, ls.speed * 2.5) * (0.4 + rng() * 0.6);
      const r = world.nearestRoad(ls.x + Math.sin(ls.heading) * k, ls.z + Math.cos(ls.heading) * k);
      u.goal = r ? { x: r.x, z: r.z } : { x: ls.x, z: ls.z };
      return;
    }
    const R = S.searchR || 90;
    let pick = null, n = 0;
    for (const node of graph.nodes) {
      const d = Math.hypot(node.x - ls.x, node.z - ls.z);
      if (d > R || Math.hypot(node.x - u.v.pos.x, node.z - u.v.pos.z) < 30) continue;
      n++;
      if (rng() < 1 / n) pick = node;
    }
    u.goal = pick ? { x: pick.x, z: pick.z } : { x: ls.x + (rng() - 0.5) * R, z: ls.z + (rng() - 0.5) * R };
  }

  function limit(u, cap) {
    const v = u.v, c = v.controls;
    if (c.throttle > thrLimit && u.dist < 160) c.throttle = thrLimit;
    if (v.speed > cap + 0.5) { c.throttle = 0; if (v.speed > cap + 3) c.brake = Math.max(c.brake, 0.3); }
  }

  function chaseStep(u, dt) {
    const v = u.v;
    if (S.hot) {
      u.searching = false; u.goal = null;
      const can = u.sees && u.dist < (u.direct ? 78 : 62);
      if (can || (u.direct && game.elapsed - u.seesT < 0.7 && u.dist < 78)) {
        if (!u.direct) { u.direct = true; u.revT = 0; u.stillT = 0; u.whiskT = 0; }
        if (directStep(u, dt)) return;
      }
      u.direct = false;
      u.driver.speed = u.dist > 130 ? Math.max(u.cap, 36) : u.cap;
      u.driver.setTarget(P.x, P.z);
      u.driver.update(dt);
      limit(u, u.dist > 130 ? Math.max(u.cap, 36) : u.cap);
      // right behind a stopped player with nothing in between: the road driver has arrived
      if (u.driver.done && u.dist < 12) { v.controls.throttle = 0; v.controls.brake = 1; }
      return;
    }
    // lost them: go to where they were last seen, then comb the streets around it
    u.direct = false;
    u.goalT -= dt;
    if (!u.goal || u.goalT <= 0 || u.driver.done || u.driver.stuckFor > 4 || Math.hypot(u.goal.x - v.pos.x, u.goal.z - v.pos.z) < 12) searchGoal(u);
    const cap = u.searching && S.coolT > 3 ? 16 : 26;
    u.driver.speed = cap;
    u.driver.setTarget(u.goal.x, u.goal.z);
    u.driver.update(dt);
    limit(u, cap);
  }

  const near = [];
  function assignRoles() {
    const stars = clamp(S.stars, 1, 5), seats = Math.min(3, stars);
    near.length = 0;
    for (const u of units) if (u.mode === 'chase') { if (u.dist < 90) near.push(u); else { u.role = 'wing'; } }
    near.sort((a, b) => a.dist - b.dist);
    // each cruiser takes the place it is best positioned for; one side of the player is always left open
    let tail = false, front = false, fl = false, fr = false, used = 0;
    const slow = !P.onFoot && P.speed < 4;
    // with the player stopped, whoever already has a place round the car keeps it (no musical chairs)
    if (slow) {
      for (let i = 0; i < near.length; i++) {
        const u = near[i];
        u.kept = false;
        if (u.dist > 26 || used >= seats) continue;
        if (u.role === 'front' && !front) { front = true; u.kept = true; used++; }
        else if (u.role === 'tail' && !tail) { tail = true; u.kept = true; used++; }
        else if (u.role === 'flank' && stars >= 2 && (u.side > 0 ? !fl : !fr)) { if (u.side > 0) fl = true; else fr = true; u.kept = true; used++; }
      }
    }
    for (let i = 0; i < near.length; i++) {
      const u = near[i];
      if (slow && u.kept) continue;
      const rx = (u.v.pos.x - P.x) * P.lx + (u.v.pos.z - P.z) * P.lz, rz = (u.v.pos.x - P.x) * P.fx + (u.v.pos.z - P.z) * P.fz;
      const side = rx >= 0 ? 1 : -1, arx = Math.abs(rx);
      u.side = side;
      let role = 'wing';
      if (used < seats) {
        const wantFront = rz > arx + 1 && stars >= 2, wantTail = rz < -arx - 1;
        const flankFree = side > 0 ? !fl : !fr;
        if (slow && !front) role = 'front';                                     // they have stopped: pull across their nose, where they can see us
        else if (wantFront && !front) role = 'front';
        else if (wantTail && !tail) role = 'tail';
        else if (flankFree && stars >= 2) role = 'flank';
        else if (!tail) role = 'tail';
        else if (!front && stars >= 2 && rz > -2) role = 'front';
        else if (stars >= 2 && (side > 0 ? !fr : !fl)) { role = 'flank'; u.side = -side; }
      }
      if (role === 'tail') tail = true; else if (role === 'front') front = true; else if (role === 'flank') { if (u.side > 0) fl = true; else fr = true; }
      if (role !== 'wing') used++;
      u.role = role;
    }
    // what they are allowed: a little less car than the player has at low levels, a match at the top
    const k = SKILL[stars], cap = clamp(P.top * k, 20, 56);
    thrLimit = P.veh ? clamp((P.veh.spec.accel * (k + 0.1)) / 9.6, 0.4, 1) : 0.8;
    for (const u of units) u.cap = cap;
  }

  // ---------------------------------------------------------------------------------------------- roadblocks
  const kits = [];
  function kit() {
    let k = kits.find((q) => !q.used);
    if (!k) {
      const M = game.M;
      k = { used: false, cones: [], barriers: [] };
      for (let i = 0; i < 9; i++) { let g = null; try { g = M.buildProp('cone', { seed: 300 + i }); } catch (err) { g = null; } if (g) { g.visible = false; game.scene.add(g); k.cones.push({ g, x: 0, z: 0, y: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, wx: 0, wz: 0, down: false, fly: false }); } }
      for (let i = 0; i < 6; i++) { let g = null; try { g = M.buildProp('barrier', { seed: 320 + i }); } catch (err) { g = null; } if (g) { g.visible = false; game.scene.add(g); k.barriers.push({ g, col: null }); } }
      kits.push(k);
    }
    k.used = true;
    return k;
  }
  function predictRoute() {
    if (!P.veh || P.speed < 7) return null;
    const ne = graph.nearestEdge(P.x, P.z, P.heading);
    if (!ne || ne.off > 10) return null;
    let e = ne.edge, d = ne.dist, acc = 0;
    const want = clamp(P.speed * 7, 150, 250);
    for (let guard = 0; guard < 14; guard++) {
      const rem = e.length - d;
      if (acc + rem >= want - 30 && e.length >= 64 && e.kind !== 'bridge') {
        const at = clamp(d + Math.max(26, want - acc), 26, e.length - 26);
        return { edge: e, at, ahead: acc + (at - d) };
      }
      acc += rem;
      const nx = e.next.find((q) => q.turn === 'straight') || e.next.find((q) => q.turn !== 'uturn') || e.next[0];
      if (!nx) return null;
      acc += nx.length; e = graph.edges[nx.edge]; d = 0;
      if (acc > 420) return null;
    }
    return null;
  }
  function placeRoadblock(force = false, where = null) {
    const pr = where || predictRoute();
    if (!pr) return null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const at = clamp(pr.at + (attempt === 1 ? 10 : attempt === 2 ? -10 : 0), 20, pr.edge.length - 20);
      const lp = graph.pointAt(pr.edge, at);
      const road = world.nearestRoad(lp.x, lp.z);
      if (!road || road.dist > 9) continue;
      const cx = road.x, cz = road.z, hr = lp.heading, half = (road.width || 12) / 2;
      const d = Math.hypot(cx - P.x, cz - P.z);
      if (!force && (d < 115 || !hidden(cx, cz))) continue;
      if (blocks.some((b) => Math.hypot(b.x - cx, b.z - cz) < 150)) continue;
      const fx = Math.sin(hr), fz = Math.cos(hr), axx = Math.cos(hr), azz = -Math.sin(hr);     // F = travel, A = left of travel
      // anything parked or driving right where the cars will stand?
      let busy = false;
      for (const o of game.vehicles.list) { const ox = o.pos.x - cx, oz = o.pos.z - cz; if (Math.abs(ox * fx + oz * fz) < 5.5 && Math.abs(ox * axx + oz * azz) < half + 1) { busy = true; break; } }
      if (busy) continue;
      const tilt = 0.24, tt = Math.tan(tilt);
      const b = { x: cx, z: cz, heading: hr, fx, fz, half, cars: [], kit: kit(), born: game.elapsed, passed: false, joined: false, blip: game.markers.addBlip({ x: cx, z: cz, kind: 'police', label: 'Roadblock' }), name: road.name };
      for (const sgn of [1, -1]) {
        let nx = -axx * sgn - fx * tt, nz = -azz * sgn - fz * tt; const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;       // nose direction
        const px = cx - nx * (HL + 0.3), pz = cz - nz * (HL + 0.3);
        const v = game.vehicles.spawn('police', { x: px, z: pz, heading: Math.atan2(nx, nz) });
        v.siren = true; v.tags.patrol = true; v.tags.roadblock = true;
        b.cars.push(v);
      }
      const edge = (2 * HL + 0.3) * Math.cos(tilt) + 0.25;
      gapSide = -gapSide;
      let bi = 0;
      for (const sgn of [1, -1]) {
        let a = edge + 0.2 + (sgn === gapSide ? 3.5 : 0);
        for (; a + 2.0 <= half + 0.3 && bi < b.kit.barriers.length; a += 2.15) {
          const br = b.kit.barriers[bi++], x = cx + axx * sgn * (a + 1) + fx * 0.9, z = cz + azz * sgn * (a + 1) + fz * 0.9;
          br.g.position.set(x, world.heightAt(x, z, 1), z); br.g.rotation.set(0, hr + Math.PI, 0); br.g.visible = true;
          br.col = colliders.addBox(x, z, 2.0, 0.5, { rot: hr, y0: -1, y1: 1.15, tag: 'prop' });
        }
      }
      for (; bi < b.kit.barriers.length; bi++) b.kit.barriers[bi].g.visible = false;
      b.kit.cones.forEach((cn, i) => {
        let a, back;
        if (i < 7) { a = (i - 3) * 1.5; back = 4.4 + (3 - Math.abs(i - 3)) * 0.9; }
        else { a = gapSide * (edge + (i === 7 ? 0.35 : Math.min(3.4, half - edge - 0.2))); back = 0.4; }
        cn.x = cx + axx * a - fx * back; cn.z = cz + azz * a - fz * back; cn.y = world.heightAt(cn.x, cn.z, 1);
        cn.vx = cn.vy = cn.vz = cn.rx = cn.rz = cn.wx = cn.wz = 0; cn.down = false; cn.fly = false;
        cn.g.position.set(cn.x, cn.y, cn.z); cn.g.rotation.set(0, i * 1.3, 0); cn.g.visible = true;
      });
      blocks.push(b);
      return b;
    }
    return null;
  }
  function removeBlock(b) {
    const i = blocks.indexOf(b); if (i >= 0) blocks.splice(i, 1);
    for (const v of b.cars) { v.siren = false; if (!v.removed && game.player.vehicle !== v && !unitOf(v)) v.dispose(); }
    for (const br of b.kit.barriers) { br.g.visible = false; if (br.col) { colliders.remove(br.col); br.col = null; } }
    for (const cn of b.kit.cones) cn.g.visible = false;
    b.kit.used = false;
    if (b.blip) b.blip.remove();
  }
  function blocksManage(wanted, stars) {
    for (const b of [...blocks]) {
      const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), along = dx * b.fx + dz * b.fz;
      if (along > 14) b.passed = true;
      // once the player is through, the two cruisers join the chase
      if (b.passed && !b.joined && wanted && S.hot && d < 120) {
        b.joined = true;
        for (const v of b.cars) if (!v.removed && !unitOf(v) && game.player.vehicle !== v && units.length < MAX_UNITS) makeUnit(v, 'chase');
        b.cars.length = 0;
      }
      const hid = d > 60 && hidden(b.x, b.z);
      if (d > 430 || (hid && (!wanted || (b.passed && d > 150) || game.elapsed - b.born > 120))) removeBlock(b);
    }
    if (!wanted || stars < 4 || !S.hot) { blockCool = Math.max(blockCool, 4); return; }
    blockCool -= 0.5;
    if (blockCool <= 0 && blocks.filter((b) => !b.passed).length < (stars >= 5 ? 2 : 1)) {
      const b = placeRoadblock(false);
      if (b) { blockCool = stars >= 5 ? 11 : 16; hooks.say('roadblock', { street: b.name }); }
      else blockCool = 1.5;
    }
  }
  function conesUpdate(dt) {
    for (const b of blocks) {
      if (Math.abs(P.x - b.x) > 90 || Math.abs(P.z - b.z) > 90) continue;
      const cones = b.kit.cones;
      const list = game.vehicles.list;
      for (let k = 0; k < list.length; k++) {
        const o = list[k];
        if (!o.awake || Math.abs(o.pos.x - b.x) > 24 || Math.abs(o.pos.z - b.z) > 24) continue;
        const sp = Math.hypot(o.vel.x, o.vel.z);
        if (sp < 1.5) continue;
        const sh = Math.sin(o.heading), ch = Math.cos(o.heading);
        for (const cn of cones) {
          if (cn.fly || cn.down) continue;
          const dx = cn.x - o.pos.x, dz = cn.z - o.pos.z, fz = dx * sh + dz * ch, fx = dx * ch - dz * sh;
          if (Math.abs(fz) > o.half.l + 0.2 || Math.abs(fx) > o.half.w + 0.2) continue;
          cn.fly = true; cn.vx = o.vel.x * 0.7 + (Math.random() - 0.5) * 3; cn.vz = o.vel.z * 0.7 + (Math.random() - 0.5) * 3; cn.vy = 3.2 + sp * 0.16;
          cn.wx = (Math.random() - 0.5) * 14; cn.wz = (Math.random() - 0.5) * 14;
          try { game.audio.play('scrape', { x: cn.x, z: cn.z, volume: 0.5, rate: 1.5 }); } catch (err) { /* ignore */ }
        }
      }
      for (const cn of cones) {
        if (!cn.fly) continue;
        cn.vy -= 21 * dt; cn.x += cn.vx * dt; cn.z += cn.vz * dt; cn.y += cn.vy * dt; cn.rx += cn.wx * dt; cn.rz += cn.wz * dt;
        const gy = world.heightAt(cn.x, cn.z, cn.y + 0.5);
        if (cn.y <= gy + 0.12) {
          cn.y = gy + 0.12;
          if (cn.vy < -2.5) { cn.vy *= -0.35; cn.vx *= 0.6; cn.vz *= 0.6; cn.wx *= 0.5; cn.wz *= 0.5; }
          else { cn.fly = false; cn.down = true; cn.rx = Math.PI / 2; cn.rz = Math.random() * 6.28; cn.y = gy + 0.14; }
        }
        cn.g.position.set(cn.x, cn.y, cn.z); cn.g.rotation.set(cn.rx, 0, cn.rz);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- the dispatcher
  function manage() {
    const stars = S.stars, wanted = S.wanted && !S.busting;
    let chasing = 0, calm = 0;
    for (const u of units) { if (u.mode === 'chase') chasing++; else if (u.mode === 'patrol') calm++; }
    const quota = wanted ? QUOTA[clamp(stars, 0, 5)] : 0;
    spawnCool -= 0.5; ambientCool -= 0.5;
    if (wanted) {
      for (const u of units) {
        if (chasing >= quota) break;
        if ((u.mode === 'patrol' || u.mode === 'leave') && u.dist < 300) { setMode(u, 'chase'); chasing++; }
      }
      // (no reinforcements while the trail is cold: the dispatcher does not know where to send them)
      if (chasing < quota && spawnCool <= 0 && units.length < MAX_UNITS && S.hot) {
        // the first comes from wherever is closest; later ones try to get ahead of the player
        const prefer = P.speed < 8 ? null : chasing % 3 === 2 ? { x: -P.fx, z: -P.fz } : { x: P.fx, z: P.fz };
        const at = findSpawn({ min: 120, max: 250, prefer }) || findSpawn({ min: 150, max: 330, prefer, relax: true });
        if (at) { spawnUnit(at, 'chase'); spawnCool = 1.5; chasing++; } else spawnCool = 0.5;
      }
      if (chasing > quota) {
        let far = null;
        for (const u of units) if (u.mode === 'chase' && (!far || u.dist > far.dist)) far = u;
        if (far) setMode(far, calm < AMBIENT ? 'patrol' : 'leave');
      }
    } else {
      for (const u of units) if (u.mode === 'chase') { if (calm < AMBIENT) { setMode(u, 'patrol'); calm++; } else setMode(u, 'leave'); }
      if (calm < AMBIENT && ambientCool <= 0 && !S.busting) {
        const at = findSpawn({ min: 160, max: 330 }) || findSpawn({ min: 200, max: 420, relax: true });
        if (at) spawnUnit(at, 'patrol');
        ambientCool = at ? 1 : 3;
      }
    }
    for (const u of [...units]) {
      const v = u.v, x = v.pos.x, z = v.pos.z;
      if (v.removed) { removeUnit(u, true); continue; }
      const moved = Math.hypot(x - u.lastX, z - u.lastZ);
      u.lastX = x; u.lastZ = z;
      u.idleT = moved < 0.6 && !u.hold ? u.idleT + 0.5 : 0;
      const wet = v.pos.y < world.seaLevel + 0.05 && world.isWater(x, z);
      const lost = (u.driver && u.driver.stuckFor > 7) || u.idleT > (u.mode === 'chase' ? 9 : 40);
      if (wet) removeUnit(u);
      else if (u.dist > (u.mode === 'chase' ? 560 : 470) && (u.mode !== 'chase' || S.hot || Math.hypot(x - S.lastSeen.x, z - S.lastSeen.z) > 320)) removeUnit(u);
      else if ((u.mode === 'leave' || lost) && u.dist > 80 && hidden(x, z)) removeUnit(u);
    }
    if (wanted) assignRoles();
    blocksManage(wanted, stars);
  }

  // ---------------------------------------------------------------------------------------------- per step / per frame
  function update(dt) {
    refreshPlayer();
    if (S.busting) {
      // the arrest: everybody stands still with the lights going
      for (let i = 0; i < units.length; i++) { const u = units[i], c = u.v.controls; if (u.mode !== 'chase' || u.v.removed) { if (!u.v.removed) patrolStep(u, dt); continue; } c.throttle = 0; c.steer = 0; c.brake = 1; c.handbrake = Math.abs(u.v.speed) < 0.5 ? 1 : 0; }
      return;
    }
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u.v.removed) continue;
      u.pvx = u.v.vel.x; u.pvz = u.v.vel.z;          // how it was moving before the next physics step (who hit whom?)
      u.losT -= dt;
      if (u.losT <= 0) { u.losT = 0.2; look(u); }
      if (u.mode === 'chase') chaseStep(u, dt); else patrolStep(u, dt);
    }
    manageT -= dt;
    if (manageT <= 0) { manageT = 0.5; manage(); }
    else if (S.wanted) { roleT -= dt; if (roleT <= 0) { roleT = 0.25; assignRoles(); } }
  }
  function late(dt) {
    lateT -= dt;
    const tick = lateT <= 0;
    if (tick) lateT = 0.12;
    for (let i = 0; i < units.length; i++) {
      const u = units[i], v = u.v;
      if (u.blip) { u.blip.x = v.pos.x; u.blip.z = v.pos.z; }
      if (tick) {
        const loud = u.mode === 'chase' && (S.hot || S.coolT < 5) && u.dist < 280;
        if (loud || u.sirenOn) siren(u, loud);
      }
    }
    if (blocks.length) conesUpdate(dt);
    if (bars) {
      const night = (game.time && game.time.night) || 0;
      bars.begin();
      for (let i = 0; i < units.length; i++) if (units[i].v.siren) bars.add(units[i].v, night);
      for (let i = 0; i < blocks.length; i++) for (const v of blocks[i].cars) if (v.siren && !v.removed) bars.add(v, night);
      bars.end();
    }
  }

  function reset() {
    for (const u of [...units]) removeUnit(u);
    for (const b of [...blocks]) removeBlock(b);
    spawnCool = 0; ambientCool = 1; blockCool = 6;
  }

  return {
    units, blocks, P,
    update, late, manage, reset, release, unitOf, spawnUnit, makeUnit, setMode, removeUnit, findSpawn, placeRoadblock, removeBlock, predictRoute, hidden,
    /** any cruiser that can see the player right now */
    seeing() { for (let i = 0; i < units.length; i++) if (units[i].sees && !units[i].v.removed) return units[i]; return null; },
    /** nearest cruiser with a clear view of the player within `range` (a witness in uniform) */
    watcher(range = 55) { let best = null; for (let i = 0; i < units.length; i++) { const u = units[i]; if (u.los && u.dist < range && (!best || u.dist < best.dist)) best = u; } return best; },
    nearest() { let best = null; for (let i = 0; i < units.length; i++) { const u = units[i]; if (!best || u.dist < best.dist) best = u; } return best; },
    /** the player jumped somewhere else (a mission, a respawn): whatever the cruisers thought they saw is stale */
    blind() { for (const u of units) { u.sees = false; u.los = false; u.losT = 0; u.direct = false; } hn = 0; },
    isPatrolCar: (v) => !!(v && (v.type === 'police' || (v.tags && v.tags.patrol))),
    count(mode) { let n = 0; for (const u of units) if (!mode || u.mode === mode) n++; return n; },
  };
}
