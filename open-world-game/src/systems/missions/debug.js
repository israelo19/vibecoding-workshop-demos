// Marlow Bay — test hooks for the job system: window.__game.jobsDebug
//
//   start(id)            start any job now (replaces a running one, ignores unlock order)   → true | false
//   state()              { active, step, steps, objective, timer, progress, prompt, waits, counts, completed, money, … }
//   skip()               satisfy whatever the running job is waiting for, the honest way: be at the marker, be in
//                        the car, close the dialogue. Returns the label of what it skipped (or null).
//   skipTo(step)         → Promise<boolean>: keep skipping until the job reports that step
//   complete()           pass the running job with its normal reward          fail(reason) / abort()
//   world()              counts of everything a job could leave behind: markers, blips, vehicles, actors, bus listeners…
//   autopilot(on, opts)  drive (or walk) the player towards the job's current destination using VIRTUAL INPUT only
//                        opts: { speed, style, simple, to: { x, z, r }, follow: 'van' | vehicleId, gap }
//   unlock(...ids)       mark jobs as completed (to reach later story jobs)   reset()   intro()
import { createSimpleDriver } from './simple-driver.js';

export function createDebug(game, jobs, parts = {}) {
  const { bus } = game;

  // count bus listeners from here on (the engine's own bus keeps no tally)
  const live = new Map();
  const on0 = bus.on.bind(bus), off0 = bus.off.bind(bus);
  bus.on = (evt, fn) => { if (!live.has(evt)) live.set(evt, new Set()); live.get(evt).add(fn); on0(evt, fn); return () => bus.off(evt, fn); };
  bus.off = (evt, fn) => { const s = live.get(evt); if (s) s.delete(fn); off0(evt, fn); };
  const listeners = () => { let n = 0; for (const s of live.values()) n += s.size; return n; };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let sharedDriver = null;
  import('../traffic/driver.js').then((m) => { if (m && typeof m.createDriver === 'function') sharedDriver = m.createDriver; }).catch(() => {});

  function state() {
    const ctx = jobs.active, hs = game.hud.state;
    return {
      active: ctx ? ctx.id : null,
      step: ctx ? ctx.steps[ctx.steps.length - 1] || null : null,
      steps: ctx ? [...ctx.steps] : [],
      elapsed: ctx ? +ctx.elapsed.toFixed(2) : 0,
      objective: hs.objective, timer: hs.timer, progress: hs.progress ? { ...hs.progress } : null, prompt: hs.prompt ? { ...hs.prompt } : null,
      waits: ctx ? ctx._waits.map((w) => w.label) : [],
      counts: ctx ? ctx._counts : null,
      completed: [...jobs.completed], money: game.money, lastFailed: jobs.lastFailed,
      dialogue: game.ui.el ? game.ui.el.dataset.modal || '' : '',
      caption: parts.captions && parts.captions.current ? parts.captions.current.text : null,
      heat: game.heat ? +game.heat.level || 0 : 0,
      clock: +game.elapsed.toFixed(1),
      player: { x: +game.player.pos.x.toFixed(1), z: +game.player.pos.z.toFixed(1), y: +game.player.pos.y.toFixed(2), vehicle: game.player.vehicle ? game.player.vehicle.type : null, state: game.player.state, speed: game.player.vehicle ? +game.player.vehicle.speed.toFixed(1) : 0 },
    };
  }

  function world() {
    const ctx = jobs.active;
    return {
      // things still tagged as belonging to a job (must all be 0 once a job has ended and its car has been left behind)
      jobMarkers: game.markers.list.filter((m) => m.job).length, jobBlips: game.markers.blips.filter((b) => b.job).length,
      jobVehicles: game.vehicles.list.filter((v) => v.tags && (v.tags.job || v.tags.scripted)).length,
      jobActors: parts.actors ? parts.actors.list.length - Object.keys((parts.story && parts.story.givers) || {}).length - jobs._lingerers.length : 0,
      jobPeds: game.peds && Array.isArray(game.peds.list) ? game.peds.list.filter((p) => p && p.job && !p.removed).length : 0,
      jobVehicleIds: ctx ? game.vehicles.list.filter((v) => v.tags && v.tags.job === ctx.id).map((v) => v.id) : [],
      markers: game.markers.list.length, blips: game.markers.blips.length, vehicles: game.vehicles.list.length,
      actors: parts.actors ? parts.actors.list.length : 0, peds: game.peds && game.peds.list ? (game.peds.list.length ?? game.peds.list.size ?? 0) : 0,
      listeners: listeners(), gps: !!game.gps.dest, orphans: jobs._orphans.length, lingerers: jobs._lingerers.length,
      objective: game.hud.state.objective, timer: game.hud.state.timer, progress: game.hud.state.progress, prompt: game.hud.state.prompt,
      timeScale: game.time.scale,
      giversHidden: Object.values((parts.story && parts.story.givers) || {}).filter((g) => g.actor && g.actor.hidden).length,
    };
  }

  function skip() {
    const ctx = jobs.active;
    if (!ctx) return null;
    const w = ctx._waits[ctx._waits.length - 1];
    if (!w) return null;
    if (typeof w.cheat === 'function') { try { w.cheat(); } catch (err) { console.warn('[jobsDebug] skip failed', err); } }
    return w.label;
  }
  async function skipTo(step, { timeout = 30000 } = {}) {
    const t0 = performance.now();
    while (performance.now() - t0 < timeout) {
      const ctx = jobs.active;
      if (!ctx) return false;
      if (ctx.steps.includes(step)) return true;
      skip();
      await sleep(140);
    }
    return false;
  }

  // ---------------------------------------------------------------- autopilot (virtual input only: real physics, real rules)
  // A driving brain works out throttle / brake / steer for the player's car; those are fed back in as VIRTUAL INPUT, so the
  // player entity drives exactly as it does from the keyboard (the brain's own writes to v.controls are overwritten by it).
  let pilot = null;
  function dropBrain() {
    if (pilot && pilot.brain && pilot.brain.dispose) { try { pilot.brain.dispose(); } catch (err) { /* ignore */ } }
    if (pilot) { pilot.brain = null; pilot.v = null; }
  }
  const offRoad = (x, z, margin = 1.5) => { const r = game.world.nearestRoad(x, z); return !r || r.dist > (r.width || 12) / 2 + margin; };
  function target() {
    if (pilot && pilot.to) return pilot.to;
    const ctx = jobs.active;
    if (pilot && pilot.follow && !pilot.follow.removed) return { x: pilot.follow.pos.x, z: pilot.follow.pos.z, r: 4, follow: pilot.follow };
    if (ctx) { const w = ctx._waits[ctx._waits.length - 1]; if (w && w.at) return w.at(); }
    if (game.gps.dest) return { x: game.gps.dest.x, z: game.gps.dest.z, r: 5 };
    return null;
  }
  function tickPilot(dt) {
    const p = game.player, v = p.vehicle, t = target();
    if (pilot.v && pilot.v !== v) dropBrain();
    if (!t || game.ui.blocking) { game.input.set({}); return; }
    if (!v) {
      if (p.state !== 'foot') { game.input.set({}); return; }
      let dx = t.x - p.pos.x, dz = t.z - p.pos.z;
      const d = Math.hypot(dx, dz) || 1, yaw = game.camera.yaw;
      if (d < (t.board ? 1.3 : 1.2)) { game.input.set({}); return; }
      // walked into a palm or a bin? sidestep for a moment
      pilot.walkT = (pilot.walkT || 0) + dt;
      if (pilot.walkT > 0.6) { const moved = Math.hypot(p.pos.x - (pilot.wx ?? p.pos.x), p.pos.z - (pilot.wz ?? p.pos.z)); pilot.wx = p.pos.x; pilot.wz = p.pos.z; pilot.walkT = 0; if (moved < 0.5) pilot.side = 0.9; }
      if (pilot.side > 0) { pilot.side -= dt; const ox = dx; dx = dx * 0.2 - dz; dz = dz * 0.2 + ox; }
      const dl = Math.hypot(dx, dz) || 1; dx = (dx / dl) * d; dz = (dz / dl) * d;
      const f = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d, r = (-dx * Math.cos(yaw) + dz * Math.sin(yaw)) / d;
      game.input.set({ forward: Math.max(0, f), back: Math.max(0, -f), right: Math.max(0, r), left: Math.max(0, -r), run: d > 6 ? 1 : 0 });
      return;
    }
    if (!pilot.brain) {
      pilot.v = v;
      const opts = { style: pilot.style || 'brisk', speed: pilot.speed || 17, obeyLights: false, avoid: true };
      if (sharedDriver && !pilot.simple) { pilot.brain = sharedDriver(game, v, opts); pilot.c = v.controls; pilot.kind = 'traffic/driver.js'; }
      else {
        const shim = { pos: v.pos, spec: v.spec, controls: { throttle: 0, brake: 0, steer: 0, handbrake: 0 }, get heading() { return v.heading; }, get speed() { return v.speed; } };
        pilot.brain = createSimpleDriver(game, shim, opts); pilot.c = shim.controls; pilot.kind = 'simple-driver.js';
      }
    }
    const brain = pilot.brain, c = pilot.c;
    const d = Math.hypot(t.x - v.pos.x, t.z - v.pos.z);
    // off the road network at both ends (the pier, the quay): the road planner would detour via the nearest street, so aim straight
    const direct = d < 260 && offRoad(t.x, t.z) && offRoad(v.pos.x, v.pos.z, 6) && game.world.colliders.lineOfSight(v.pos.x, v.pos.z, t.x, t.z, (c) => c.tag === 'building' || c.tag === 'landmark');
    if (direct) {
      if (pilot.mode !== 'direct' || Math.hypot(t.x - pilot.tx, t.z - pilot.tz) > 2) { pilot.mode = 'direct'; pilot.tx = t.x; pilot.tz = t.z; brain.setPath([[v.pos.x, v.pos.z], [t.x, t.z]]); }
    } else { pilot.mode = 'road'; brain.setTarget(t.x, t.z); }
    brain.update(dt);
    let thr = c.throttle, brk = c.brake, steer = c.steer;
    let berr = (Math.atan2(t.x - v.pos.x, t.z - v.pos.z) - v.heading) % (Math.PI * 2);
    if (berr > Math.PI) berr -= Math.PI * 2; else if (berr < -Math.PI) berr += Math.PI * 2;
    const onRoadNow = !offRoad(v.pos.x, v.pos.z);
    if (t.follow) {
      // tail it: hang back at `gap` metres, matching its speed
      const gap = pilot.gap || 34, fs = Math.abs(t.follow.speed);
      if (d < gap - 6) { thr = 0; brk = 1; }
      else if (d < gap + 12) { const cap = fs + (d - gap) * 0.3; if (v.speed > cap) { thr = 0; brk = v.speed > cap + 2 ? 1 : 0; } }
    } else if (d < (t.board ? 8 : Math.max(2.5, (t.r || 5) * 0.5))) { thr = 0; brk = 1; }
    else if (d < 18 && t.stop) { const cap = Math.max(3, d * 0.55); if (v.speed > cap) { thr = 0; brk = 1; } }
    // facing the wrong way: swing round going forwards — a three-point turn if the street is narrow. This beats everything
    // above (you cannot tail or park facing backwards).
    const mayTurn = !direct && d > (t.follow ? 14 : 9);
    if (!pilot.ut && Math.abs(berr) > 1.9 && mayTurn) pilot.ut = { phase: 'fwd', t: 0 };
    if (pilot.ut) {
      const ut = pilot.ut;
      ut.t += dt;
      if (Math.abs(berr) < 0.6) pilot.ut = null;
      else if (ut.phase === 'fwd') {
        thr = v.speed > 6 ? 0 : 0.6; brk = v.speed > 9 ? 1 : 0; steer = berr > 0 ? -1 : 1;
        if (ut.t > 0.9 && Math.abs(v.speed) < 0.4) { ut.phase = 'rev'; ut.t = 0; }     // nose against a wall → back off, wheel the other way
      } else {
        thr = -0.7; brk = 0; steer = berr > 0 ? 1 : -1;
        if (ut.t > 1.25) { ut.phase = 'fwd'; ut.t = 0; }
      }
    }
    // sat still for ages behind something that is never going to move (a jam, a parked patrol car): back off, then go round
    const holding = t.follow ? d < (pilot.gap || 34) + 12 : d < Math.max(9, (t.r || 5) + 3);
    if (Math.abs(v.speed) < 0.5 && !holding && !pilot.ut) pilot.stillT = (pilot.stillT || 0) + dt; else if (Math.abs(v.speed) > 2) pilot.stillT = 0;
    if (pilot.stillT > (t.follow ? 2.2 : 5) && !pilot.shove) { pilot.shove = { t: onRoadNow ? 0 : 3.2, side: Math.random() < 0.5 ? -1 : 1 }; pilot.stillT = 0; pilot.shoves = (pilot.shoves || 0) + 1; }   // off-road: just stop waiting, no backing about
    if (pilot.shove) {
      const sh = pilot.shove;
      sh.t += dt;
      if (brain.avoid !== undefined) brain.avoid = false;
      if (sh.t < 1.3) { thr = -0.75; brk = 0; steer = sh.side; }                       // back out, wheel over
      else if (sh.t < 3.2) { thr = 0.7; brk = 0; steer = -sh.side * (sh.t < 2.2 ? 1 : 0.2); }   // swing round it
      else if (sh.t > 7) { pilot.shove = null; if (brain.avoid !== undefined) brain.avoid = true; }
    }
    // keyboard semantics: "back" brakes while rolling forwards but REVERSES from a standstill, so holding still is the handbrake's job
    const rev = thr < 0, braking = !rev && brk > 0.05;
    let forward = rev ? 0 : Math.max(0, thr), back = rev ? -thr : 0, handbrake = 0;
    if (braking) {
      forward = 0;
      if (v.speed > 1.5) back = 1;
      else if (v.speed < -1.5) { forward = 1; back = 1; }
      else handbrake = 1;
    }
    pilot.out = { thr: +(+thr).toFixed(2), brk: +(+brk).toFixed(2), d: +d.toFixed(1) };
    game.input.set({ forward, back, left: Math.max(0, -steer), right: Math.max(0, steer), handbrake });
  }
  const sys = game.systems.add({ name: 'jobs-debug', update(dt) { if (pilot) tickPilot(dt); } });

  return {
    list: () => jobs.list(),
    ids: () => jobs.defs.map((d) => d.id),
    start: (id, opts = {}) => !!jobs.start(id, { force: true, ...opts }),
    state, world, skip, skipTo,
    complete: (o) => { const ctx = jobs.active; if (!ctx) return false; ctx.pass(o || {}); return true; },
    fail: (reason = 'Debug fail') => { const ctx = jobs.active; if (!ctx) return false; ctx.fail(reason); return true; },
    abort: (reason) => jobs.abort(reason),
    unlock: (...ids) => { for (const id of ids.flat()) { jobs.completed.add(id); jobs.markSeen(id); } return [...jobs.completed]; },
    reset: () => { jobs.reset(); for (const p of [parts.story, parts.intro]) if (p && p.reset) p.reset(); },
    intro: () => parts.intro && parts.intro.play && parts.intro.play(),
    autopilot(on = true, opts = {}) {
      dropBrain();
      if (!on) { pilot = null; game.input.set(null); return false; }
      pilot = {
        style: opts.style, speed: opts.speed, simple: !!opts.simple, to: opts.to || null, gap: opts.gap, brain: null, v: null,
        follow: opts.follow ? game.vehicles.list.find((v) => v.id === opts.follow || (v.tags && v.tags.job && v.type === opts.follow)) || null : null,
      };
      return true;
    },
    get pilot() {
      if (!pilot) return null;
      const b = pilot.brain || {}, bl = b.blocked;
      return { kind: pilot.kind || null, following: !!pilot.follow, shoves: pilot.shoves || 0, mode: pilot.mode || null, turning: pilot.ut ? pilot.ut.phase : null, shoving: !!pilot.shove,
        brain: { waiting: b.waiting ?? null, blocked: bl ? (bl.type || (bl === game.player ? 'player' : 'person')) + (bl.id !== undefined ? '#' + bl.id : '') : null, vDes: b.vDes !== undefined ? +(+b.vDes).toFixed(1) : null, stuckFor: b.stuckFor !== undefined ? +(+b.stuckFor).toFixed(1) : null, done: !!b.done, n: b.n ?? null, direct: b.direct ?? null, thr: b.thr !== undefined ? +(+b.thr).toFixed(2) : null, brk: b.brk !== undefined ? +(+b.brk).toFixed(2) : null, rev: b.rev !== undefined ? +(+b.rev).toFixed(2) : null, disposed: !!b.disposed, obsGap: Number.isFinite(b.obsGap) ? +b.obsGap.toFixed(1) : null },
        out: pilot.out || null };
    },
    phone: () => jobs.phone.boardJobs(),
    stats: () => jobs.phone.statRows(),
    perf: () => { const m = game.systems.get('missions'); return m && m.perf ? { avgMs: m.perf.n ? +(m.perf.ms / m.perf.n).toFixed(4) : 0, steps: m.perf.n } : null; },
    _sys: sys,
  };
}
