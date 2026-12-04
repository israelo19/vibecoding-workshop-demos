// Marlow Bay — the job framework behind `game.jobs`.
//
//   game.jobs.register(def)      def = { id, title, giver, blurb, reward, kind, repeatable, order, available?(game), start(ctx) }
//                                extras: requires: [ids] (all must be completed first), hidden: true (never listed),
//                                        rules: { sea: 'fail' | 'ignore', busted: 'fail' | 'ignore' }
//   game.jobs.list()             → [{ id, title, giver, blurb, reward, kind, done, repeatable, order, active, best, failed }]
//   game.jobs.start(id, opts?)   → ctx | null      (one job at a time; opts.force replaces the running one)
//   game.jobs.abort(reason?)     quietly ends the running job (no pay, nothing left behind)
//   game.jobs.active             the running job's ctx, or null
//   game.jobs.completed          Set of ids
//
// The ctx handed to def.start(ctx) OWNS everything the job creates. Whatever happens — pass, fail, abort, the
// player quitting to the title — every marker, blip, GPS route, timer, spawned vehicle and person, bus listener
// and per-step callback made through ctx is removed. Jobs are written as small async scripts:
//
//   async start(ctx) {
//     await ctx.say({ speaker: 'Mama Tide', lines: ['…'] });
//     ctx.objective('Ride to the fish market');
//     await ctx.arrive({ x, z, label: 'Fish market', vehicleOnly: true });
//     ctx.pass({ subtitle: 'Fresh as it gets' });
//   }
//
// Contract: game, active, objective, timer, addTime, timeLeft, progress, marker, blip, gps, prompt, say, toast,
//           spawnVehicle, spawnPed, every, after, on, pass, fail, cleanup
// Extras:   def, id, elapsed, vars, step(name), wait(s), waitFor(pred), arrive(opts), board(vehicle), needVehicle(v), lookAt(x, z), keep(thing),
//           call({ speaker, lines }) (non-blocking captions while driving), actor(opts), driver(vehicle, opts), rules(o)
// A promise returned by a ctx helper simply never settles once the job has ended, so a script stops where it stands.
//
// Bus: 'job:registered' { id } · 'job:started' { id } · 'job:step' { id, step, index } · 'job:passed' { id, reward, time }
//      'job:failed' { id, reason, aborted? } · 'job:ended' { id, outcome } · 'job:new' { ids }
import { createSimpleDriver } from './simple-driver.js';

const HANG = () => new Promise(() => {});
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createJobs(game, { captions = null, actors = null } = {}) {
  const { bus } = game;
  const defs = new Map();
  const completed = new Set();
  const data = freshData();
  let active = null;
  let sharedDriver = null;           // createDriver from ../traffic/driver.js once (if) it loads
  const orphans = [];                // job vehicles the player was sitting in when the job ended: removed once left behind
  const lingerers = [];              // people who stay on after a job is passed (the party on Lantern Point) until the player leaves
  let newTimer = 0, quietNew = 0;

  function freshData() {
    return { best: {}, seen: new Set(), counts: {}, lastFailed: null, stats: { earned: 0, jobsDone: 0, jobsFailed: 0, driven: 0, walked: 0, topSpeed: 0 } };
  }

  // the shared driving brain is optional: fall back to our own simple path follower until it exists
  import('../traffic/driver.js').then((m) => { if (m && typeof m.createDriver === 'function') sharedDriver = m.createDriver; }).catch(() => {});

  const warn = (...a) => console.warn('[jobs]', ...a);
  const toast = (text, kind = 'info') => { try { game.ui.toast(text, { kind }); } catch (err) { /* ignore */ } };
  const play = (name, opts) => { try { game.audio.play(name, opts); } catch (err) { /* ignore */ } };

  // ------------------------------------------------------------------------------------------ registry
  function register(def) {
    if (!def || !def.id || typeof def.start !== 'function') { warn('register: a job needs an id and start(ctx)', def); return null; }
    const d = {
      title: String(def.id), giver: '', blurb: '', reward: 0, kind: 'odd-job', repeatable: false, order: 100,
      ...def,
    };
    defs.set(d.id, d);
    newTimer = Math.min(newTimer, 0.5);
    bus.emit('job:registered', { id: d.id });
    return d;
  }
  function unregister(id) { if (active && active.id === id) abort('removed'); return defs.delete(id); }

  function isAvailable(def) {
    if (!def || def.hidden) return false;
    if (Array.isArray(def.requires)) for (const r of def.requires) if (!completed.has(r)) return false;
    if (typeof def.available === 'function') { try { if (!def.available(game)) return false; } catch (err) { return false; } }
    return true;
  }
  const isDone = (def) => completed.has(def.id) && !def.repeatable;

  function describe(def) {
    return {
      id: def.id, title: def.title, giver: def.giver, blurb: def.blurb, reward: def.reward, kind: def.kind,
      done: isDone(def), repeatable: !!def.repeatable, order: def.order,
      active: !!active && active.id === def.id, best: data.best[def.id] ?? null, failed: data.lastFailed === def.id,
      times: data.counts[def.id] || 0,
    };
  }
  /** every job the player can see right now: open ones first (by `order`), finished one-offs after them */
  function list() {
    const out = [];
    for (const def of defs.values()) {
      if (def.hidden) continue;
      if (isDone(def) || isAvailable(def)) out.push(describe(def));
    }
    out.sort((a, b) => (a.done - b.done) || (a.order - b.order) || String(a.title).localeCompare(String(b.title)));
    return out;
  }

  // ------------------------------------------------------------------------------------------ start / end
  function start(id, opts = {}) {
    const def = defs.get(id);
    if (!def) { warn('start: unknown job', id); return null; }
    if (game.state !== 'playing' && !opts.force) return null;
    if (active) {
      if (opts.force) abort('replaced');
      else { toast(`Finish "${active.def.title}" first — or abandon it from the phone`, 'warn'); return null; }
    }
    if (!opts.force && (isDone(def) || !isAvailable(def))) return null;
    const ctx = makeCtx(def, opts);
    active = ctx;
    data.seen.add(def.id);
    if (data.lastFailed === def.id) data.lastFailed = null;
    bus.emit('job:started', { id: def.id });
    if (!opts.silent) play('mission-start');
    let r;
    try { r = def.start(ctx); } catch (err) { crash(ctx, err); return null; }
    if (r && typeof r.then === 'function') r.then(null, (err) => crash(ctx, err));
    return ctx.active ? ctx : null;
  }
  function crash(ctx, err) {
    console.error(`[jobs] "${ctx.id}" threw`, err);
    if (ctx.active) ctx.fail('Something went sideways');
  }
  function abort(reason = 'Abandoned') {
    const ctx = active;
    if (!ctx) return false;
    ctx._end('aborted');
    bus.emit('job:failed', { id: ctx.id, reason, aborted: true });
    bus.emit('job:ended', { id: ctx.id, outcome: 'aborted', reason });
    return true;
  }

  // ------------------------------------------------------------------------------------------ ctx
  function makeCtx(def, startOpts) {
    const res = { markers: [], blips: [], vehicles: [], peds: [], offs: [], tickers: [], timers: [], cleanups: [], drivers: [], waits: [] };
    const rules = { sea: 'fail', busted: 'fail', ...(def.rules || {}) };
    let timeLeft = null, onExpire = null, gpsSet = false, saying = 0, need = null;
    const guard = (fn, what) => (...args) => { try { return fn(...args); } catch (err) { console.error(`[jobs] "${def.id}" ${what} threw`, err); if (ctx.active) ctx.fail('Something went sideways'); return undefined; } };
    const drop = (arr, item) => { const i = arr.indexOf(item); if (i >= 0) arr.splice(i, 1); };

    const ctx = {
      game, def, id: def.id, active: true, elapsed: 0, steps: [], vars: {}, opts: startOpts || {},

      // ---- HUD
      objective(text) { if (ctx.active) game.hud.setObjective(text || null); },
      timer(seconds, expire) {
        if (!ctx.active) return;
        if (seconds === null || seconds === undefined) { timeLeft = null; onExpire = null; game.hud.setTimer(null); return; }
        timeLeft = Math.max(0, +seconds || 0); onExpire = typeof expire === 'function' ? expire : null;
        game.hud.setTimer(timeLeft);
      },
      addTime(seconds) { if (ctx.active && timeLeft !== null) { timeLeft = Math.max(0, timeLeft + (+seconds || 0)); game.hud.setTimer(timeLeft); } },
      get timeLeft() { return timeLeft; },
      progress(label, value) { if (!ctx.active) return; game.hud.setProgress(label === null || label === undefined ? null : { label, value: clamp(+value || 0, 0, 1) }); },
      prompt(p) { if (ctx.active) setPrompt('job', p || null); },
      toast(text, kind = 'info') { if (ctx.active) toast(text, kind); },

      // ---- world furniture
      marker(opts = {}) {
        if (!ctx.active) return dead();
        const h = game.markers.add({ kind: 'dest', ...opts, onEnter: opts.onEnter ? guard(opts.onEnter, 'marker.onEnter') : null, onExit: opts.onExit ? guard(opts.onExit, 'marker.onExit') : null });
        const remove = h.remove;
        h.job = def.id;
        h.remove = () => { remove(); drop(res.markers, h); };
        res.markers.push(h);
        return h;
      },
      blip(opts = {}) {
        if (!ctx.active) return dead();
        const b = game.markers.addBlip({ kind: 'mission', ...opts });
        const remove = b.remove;
        b.job = def.id;
        b.remove = () => { remove(); drop(res.blips, b); };
        res.blips.push(b);
        return b;
      },
      gps(x, z, opts = {}) {
        if (!ctx.active) return;
        if (x === null || x === undefined) { if (gpsSet) game.gps.clear(); gpsSet = false; return; }
        const onMarker = res.markers.some((m) => !m.removed && m.blip && Math.hypot(m.x - x, m.z - z) < 4);
        game.gps.setDestination(x, z, { blip: !onMarker, ...opts });
        gpsSet = true;
      },

      // ---- talk
      say(o = {}) {
        if (!ctx.active) return HANG();
        const w = wait('say', () => { try { game.ui.closeAll && game.ui.closeAll(); } catch (err) { /* ignore */ } });
        saying++;
        return new Promise((resolve) => {
          Promise.resolve(game.ui.showDialogue({ speaker: o.speaker || def.giver, lines: o.lines || [] })).then(() => {
            saying = Math.max(0, saying - 1); unwait(w);
            if (ctx.active) resolve();
          });
        });
      },
      /** non-blocking captions (a call over the phone speaker) — safe while driving; resolves after the last line */
      call(o = {}) {
        if (!ctx.active) return HANG();
        const lines = Array.isArray(o.lines) ? o.lines : [o.lines];
        if (!captions) { for (const l of lines) toast(`${o.speaker || def.giver}: ${l}`); return Promise.resolve(); }
        return new Promise((resolve) => { captions.show({ speaker: o.speaker || def.giver, lines, seconds: o.seconds, owner: ctx }).then(() => { if (ctx.active) resolve(); }); });
      },

      // ---- things in the world
      spawnVehicle(type, opts = {}) {
        if (!ctx.active) return null;
        const v = game.vehicles.spawn(type, opts);
        v.tags = v.tags || {}; v.tags.job = def.id; v.tags.scripted = true;
        if (opts.mission !== false) v.tags.mission = true;        // the Harbour Patrol does not treat getting into it as theft
        res.vehicles.push({ v, keep: !!opts.keep });
        return v;
      },
      spawnPed(opts = {}) {
        if (!ctx.active) return null;
        let ped = null;
        if (game.peds && typeof game.peds.spawn === 'function' && !opts.actor) { try { ped = game.peds.spawn({ behaviour: 'stand', ...opts }); } catch (err) { ped = null; } }
        if (!ped && actors) ped = actors.spawn(opts);
        if (ped && typeof ped === 'object') { try { ped.job = def.id; } catch (err) { /* frozen: fine */ } }
        if (ped) res.peds.push({ ped, keep: !!opts.keep, linger: !!opts.linger });
        return ped;
      },
      /** from now on this vehicle / person outlives the job (the car you won, the friend who stays) */
      keep(thing) {
        for (const e of res.vehicles) if (e.v === thing) e.keep = true;
        for (const e of res.peds) if (e.ped === thing) e.keep = true;
      },
      /** a named cast member standing somewhere (always our own lightweight actor: never wanders, never flees) */
      actor(opts = {}) {
        if (!ctx.active || !actors) return null;
        const a = actors.spawn(opts);
        if (a) res.peds.push({ ped: a, keep: !!opts.keep, linger: !!opts.linger });
        return a;
      },
      /** drive `vehicle` with the shared driving brain (or our fallback); updated every step, disposed with the job */
      driver(vehicle, opts = {}) {
        if (!ctx.active || !vehicle) return null;
        try { game.traffic && game.traffic.release && game.traffic.release(vehicle); } catch (err) { /* ignore */ }
        let d = null;
        if (sharedDriver && !opts.simple) { try { d = sharedDriver(game, vehicle, opts); } catch (err) { warn('shared driver failed, using the simple one', err); d = null; } }
        if (!d) d = createSimpleDriver(game, vehicle, opts);
        if (!vehicle.ai) vehicle.ai = { job: def.id };
        vehicle.controls.handbrake = 0; vehicle.wake && vehicle.wake();
        const entry = { d, vehicle, paused: false };
        res.drivers.push(entry);
        d.pause = (on = true) => { entry.paused = !!on; if (on) { vehicle.controls.throttle = 0; vehicle.controls.steer = 0; vehicle.controls.brake = 1; } };
        d.release = () => { drop(res.drivers, entry); try { d.dispose && d.dispose(); } catch (err) { /* ignore */ } vehicle.controls.throttle = 0; vehicle.controls.brake = 1; vehicle.controls.steer = 0; };
        return d;
      },

      // ---- time and events
      every(fn) {
        if (!ctx.active) return () => {};
        const t = { fn: guard(fn, 'every()') };
        res.tickers.push(t);
        return () => drop(res.tickers, t);
      },
      after(seconds, fn) {
        if (!ctx.active) return () => {};
        const t = { t: Math.max(0, +seconds || 0), fn: guard(fn, 'after()') };
        res.timers.push(t);
        return () => drop(res.timers, t);
      },
      on(evt, fn) {
        if (!ctx.active) return () => {};
        const g = guard(fn, `on('${evt}')`);
        bus.on(evt, g);
        const entry = { evt, g };
        res.offs.push(entry);
        return () => { bus.off(evt, g); drop(res.offs, entry); };
      },
      cleanup(fn) { if (typeof fn === 'function') { if (ctx.active) res.cleanups.push(fn); else { try { fn(); } catch (err) { /* ignore */ } } } },

      // ---- script helpers
      /** swing the camera round to face a place (so a newcomer is looking at what the objective talks about) */
      lookAt(x, z) {
        if (!ctx.active) return;
        const p = game.player, from = p.vehicle ? p.vehicle.pos : p.pos;
        try { game.camera.lookBehind(Math.atan2(x - from.x, z - from.z)); } catch (err) { /* ignore */ }
      },
      /** name the beat the job is on (tests and the debug hooks follow these) */
      step(name) { if (!ctx.active) return; ctx.steps.push(name); bus.emit('job:step', { id: def.id, step: name, index: ctx.steps.length - 1 }); },
      rules(o) { Object.assign(rules, o || {}); },
      wait(seconds) {
        if (!ctx.active) return HANG();
        return new Promise((resolve) => {
          let cancel = null;
          const w = wait('wait', () => { if (cancel) cancel(); unwait(w); resolve(); });
          cancel = ctx.after(seconds, () => { unwait(w); resolve(); });
        });
      },
      waitFor(pred, o = {}) {
        if (!ctx.active) return HANG();
        return new Promise((resolve) => {
          const w = wait(o.label || 'waitFor', o.cheat || null);
          if (typeof o.at === 'function') w.at = o.at;
          const stop = ctx.every((dt) => { const r = pred(dt); if (r) { stop(); unwait(w); resolve(r); } });
        });
      },
      /**
       * A destination: marker + GPS; resolves when the player is inside it.
       * opts: x, z, radius, kind, label, color, vehicleOnly, footOnly, vehicle (must be driving this one),
       *       stop (true | m/s: must have slowed down), gps (default true), sound (default 'checkpoint'), heading (for the debug skip),
       *       via { x, z } — for a place that is NOT on a road (the end of the pier): the GPS leads to this point first
       *       (the way in), then hands over to the marker's beam, instead of drawing a route back to the nearest street
       */
      arrive(o = {}) {
        if (!ctx.active) return HANG();
        return new Promise((resolve) => {
          const m = ctx.marker({ x: o.x, z: o.z, y: o.y, radius: o.radius || 5, kind: o.kind || 'dest', label: o.label || '', color: o.color, beam: o.beam, vehicleOnly: !!(o.vehicleOnly || o.vehicle), footOnly: !!o.footOnly });
          let viaDone = !o.via;
          if (o.gps !== false) { if (o.via) ctx.gps(o.via.x, o.via.z, { label: o.label, blip: false }); else ctx.gps(o.x, o.z, { label: o.label }); }
          const w = wait(`arrive:${o.label || ''}`, () => cheatTo(o.x, o.z, o.heading, o));
          w.at = () => (viaDone ? { x: o.x, z: o.z, r: o.radius || 5, stop: !!o.stop } : { x: o.via.x, z: o.via.z, r: 7, stop: false, via: true });
          const stop = ctx.every(() => {
            if (!viaDone) {
              const q = game.player.vehicle ? game.player.vehicle.pos : game.player.pos;
              const dv = Math.hypot(q.x - o.via.x, q.z - o.via.z), df = Math.hypot(q.x - o.x, q.z - o.z);
              if (dv < 13 || df < Math.hypot(o.via.x - o.x, o.via.z - o.z)) { viaDone = true; if (o.gps !== false) ctx.gps(null); }
            }
            if (!m.inside) return;
            const pv = game.player.vehicle;
            if (o.vehicle && pv !== o.vehicle) return;
            if (o.stop && pv && Math.abs(pv.speed) > (o.stop === true ? 3.5 : +o.stop)) return;
            stop(); unwait(w); m.remove();
            if (o.gps !== false) ctx.gps(null);
            if (o.sound !== false) play(o.sound || 'checkpoint');
            resolve(m);
          });
        });
      },
      /** resolves once the player is at the wheel of `vehicle` */
      board(vehicle, o = {}) {
        if (!ctx.active) return HANG();
        const b = o.blip === false ? null : ctx.blip({ x: vehicle.pos.x, z: vehicle.pos.z, kind: o.kind || 'pickup', label: o.label || vehicle.label });
        return ctx.waitFor(() => {
          if (b) { b.x = vehicle.pos.x; b.z = vehicle.pos.z; }
          const w = res.waits[res.waits.length - 1];
          if (w && !w.at) w.at = () => { const door = vehicle.doorPoint(0); return { x: door.x, z: door.z, r: 3, board: vehicle }; };
          if (vehicle.removed) { ctx.fail(o.lost || `The ${vehicle.label} is gone`); return false; }
          if (game.player.vehicle !== vehicle) return false;
          if (b) b.remove();
          return true;
        }, { label: `board:${vehicle.type}`, cheat: () => cheatInto(vehicle) });
      },
      /**
       * From now on the job needs this vehicle: it fails if the vehicle is destroyed/removed or abandoned
       * (out of it for `grace` seconds, or more than `leash` metres away). Call with null to lift the rule.
       */
      needVehicle(vehicle, o = {}) {
        if (need && need.blip) need.blip.remove();
        need = vehicle ? { v: vehicle, grace: o.grace ?? 30, leash: o.leash ?? 140, away: 0, blip: null, saved: null, lost: o.lost || `You lost the ${vehicle.label}`, left: o.left || `You walked away from the ${vehicle.label}`, hint: o.hint || `Get back in the ${vehicle.label}` } : null;
      },

      // ---- endings
      pass(o = {}) {
        if (!ctx.active) return;
        const reward = Math.max(0, Math.round(o.reward ?? def.reward ?? 0));
        const time = ctx.elapsed;
        ctx._end('passed');
        const first = !completed.has(def.id);
        completed.add(def.id);
        data.counts[def.id] = (data.counts[def.id] || 0) + 1;
        data.stats.jobsDone++;
        const prev = data.best[def.id];
        const record = prev === undefined || time < prev;
        if (record) data.best[def.id] = +time.toFixed(2);
        try { game.ui.banner({ kind: 'mission-pass', title: o.title || def.title, subtitle: o.subtitle || (def.giver ? `${def.giver} is happy` : ''), reward }); } catch (err) { warn(err); }
        play('mission-pass');
        if (reward) { data.stats.earned += reward; game.addMoney(reward, def.title); }
        bus.emit('job:passed', { id: def.id, reward, time, first, record: record && prev !== undefined });
        bus.emit('job:ended', { id: def.id, outcome: 'passed' });
        quietNew = 5.5; newTimer = 0;               // let the banner breathe before the phone buzzes with what's next
        try { game.save.write(); } catch (err) { /* ignore */ }
      },
      fail(reason = 'It all went sideways') {
        if (!ctx.active) return;
        ctx._end('failed');
        data.stats.jobsFailed++;
        data.lastFailed = def.id;
        try { game.ui.banner({ kind: 'mission-fail', title: def.title, subtitle: String(reason) }); } catch (err) { warn(err); }
        play('mission-fail');
        bus.emit('job:failed', { id: def.id, reason: String(reason) });
        bus.emit('job:ended', { id: def.id, outcome: 'failed', reason: String(reason) });
        retryHint = { t: 4.2, title: def.title };
      },

      // ---- internals
      _end(outcome) {
        if (!ctx.active) return;
        ctx.active = false; ctx.outcome = outcome;
        if (active === ctx) active = null;
        for (let i = res.cleanups.length - 1; i >= 0; i--) { try { res.cleanups[i](outcome); } catch (err) { warn('cleanup threw', err); } }
        res.cleanups.length = 0;
        for (const e of res.offs) bus.off(e.evt, e.g);
        res.offs.length = 0; res.tickers.length = 0; res.timers.length = 0; res.waits.length = 0;
        for (const e of res.drivers) { try { e.d.dispose && e.d.dispose(); } catch (err) { /* ignore */ } }
        res.drivers.length = 0;
        for (const m of [...res.markers]) { try { m.remove(); } catch (err) { /* ignore */ } }
        for (const b of [...res.blips]) { try { b.remove(); } catch (err) { /* ignore */ } }
        res.markers.length = 0; res.blips.length = 0;
        if (gpsSet) { try { game.gps.clear(); } catch (err) { /* ignore */ } gpsSet = false; }
        for (const { ped, keep, linger } of res.peds) {
          if (keep) continue;
          if (linger && outcome === 'passed') lingerers.push(ped);           // stays for the celebration, leaves once the player has
          else { try { ped.remove(); } catch (err) { /* ignore */ } }
        }
        res.peds.length = 0;
        for (const { v, keep } of res.vehicles) releaseVehicle(v, keep);
        res.vehicles.length = 0;
        need = null;
        game.hud.setObjective(null); game.hud.setTimer(null); game.hud.setProgress(null);
        setPrompt('job', null);
        if (captions) captions.clear(ctx);
        timeLeft = null; onExpire = null;
      },
      _tick(dt) {
        ctx.elapsed += dt;
        // countdown (held while a dialogue box is up — nobody should lose a job to a conversation)
        if (timeLeft !== null && !saying) {
          timeLeft -= dt;
          if (timeLeft <= 0) {
            timeLeft = 0; game.hud.setTimer(0);
            const fn = onExpire; onExpire = null; timeLeft = null; game.hud.setTimer(null);
            if (fn) guard(fn, 'timer expiry')(); else ctx.fail('Out of time');
            if (!ctx.active) return;
          } else game.hud.setTimer(timeLeft);
        }
        for (let i = res.timers.length - 1; i >= 0; i--) {
          const t = res.timers[i];
          t.t -= dt;
          if (t.t <= 0) { res.timers.splice(i, 1); t.fn(); if (!ctx.active) return; }
        }
        const ticks = res.tickers;
        for (let i = 0; i < ticks.length; i++) { const t = ticks[i]; t.fn(dt); if (!ctx.active) return; if (ticks[i] !== t) i--; }
        for (let i = 0; i < res.drivers.length; i++) {
          const e = res.drivers[i];
          if (e.vehicle.removed) { res.drivers.splice(i--, 1); continue; }
          if (e.paused || e.vehicle.driver === game.player) continue;
          try { e.d.update(dt); } catch (err) { if (!e.warned) { e.warned = true; warn('driver.update threw', err); } }
        }
        if (need) tickNeed(dt);
      },
      get _rules() { return rules; },
      get _waits() { return res.waits; },
      get _counts() { return { markers: res.markers.length, blips: res.blips.length, vehicles: res.vehicles.length, peds: res.peds.length, listeners: res.offs.length, tickers: res.tickers.length, timers: res.timers.length, drivers: res.drivers.length, cleanups: res.cleanups.length }; },
    };

    function dead() { return { remove() {}, set() { return this; }, x: 0, z: 0, inside: false, removed: true }; }
    function wait(label, cheat) { const w = { label, cheat }; res.waits.push(w); return w; }
    function unwait(w) { drop(res.waits, w); }

    function tickNeed(dt) {
      const n = need, v = n.v, p = game.player;
      if (v.removed) { ctx.fail(n.lost); return; }
      if (p.vehicle === v || (p.state === 'entering')) {
        if (n.away > 0) { n.away = 0; if (n.blip) { n.blip.remove(); n.blip = null; } if (n.saved !== null) { game.hud.setObjective(n.saved); n.saved = null; } }
        return;
      }
      if (n.away === 0) {
        n.saved = game.hud.state.objective; game.hud.setObjective(n.hint);
        n.blip = ctx.blip({ x: v.pos.x, z: v.pos.z, kind: 'pickup', label: v.label });
      }
      if (!game.ui.blocking) n.away += dt;            // nobody loses their car to a conversation
      if (n.blip) { n.blip.x = v.pos.x; n.blip.z = v.pos.z; }
      const d = Math.hypot(p.pos.x - v.pos.x, p.pos.z - v.pos.z);
      if (n.away > n.grace || d > n.leash) ctx.fail(n.left);
    }

    // debug/test helpers: satisfy the current wait the honest way (be there, be in the car)
    function cheatInto(vehicle) {
      const p = game.player;
      if (p.vehicle === vehicle) return;
      if (p.vehicle) p.forceOut();
      if (p.state !== 'foot') return;
      const d = vehicle.doorPoint(0);
      p.teleport(d.x, d.z, vehicle.heading);
      p.enterVehicle(vehicle, { instant: true });
    }
    function cheatTo(x, z, heading, o = {}) {
      const p = game.player;
      if (o.vehicle && p.vehicle !== o.vehicle) cheatInto(o.vehicle);
      if (o.vehicleOnly && !p.vehicle) { const v = game.vehicles.nearest(p.pos.x, p.pos.z, 600, (q) => !q.locked && !q.driver && !q.sunk); if (v) cheatInto(v); }
      if (o.footOnly && p.vehicle) { p.vehicle.vel.set(0, 0, 0); p.vehicle.speed = 0; p.forceOut(); }
      const h = heading ?? (p.vehicle ? p.vehicle.heading : p.heading);
      p.teleport(x, z, h);
      const y = o.y ?? game.world.heightAt(x, z, Infinity);
      if (p.vehicle) { p.vehicle.pos.y = y; p.vehicle.prev.y = y; p.pos.copy(p.vehicle.pos); } else { p.pos.y = y; p.snap(); }
      try { game.camera.lookBehind(h); game.camera.snap(); } catch (err) { /* ignore */ }
    }
    ctx._cheatTo = cheatTo; ctx._cheatInto = cheatInto;

    // rules every job gets for free
    ctx.on('heat:busted', () => { if (rules.busted === 'fail') ctx.fail('Busted by the Harbour Patrol'); });
    ctx.on('player:splash', () => { if (rules.sea === 'fail') ctx.fail('You went for a swim instead'); });
    ctx.on('vehicle:splash', ({ vehicle }) => {
      if (rules.sea !== 'fail') return;                  // forgiving jobs let the bay fish the car out and carry on
      if (vehicle === game.player.vehicle) ctx.fail('That was the sea. The job did not involve the sea.');
      else if (need && vehicle === need.v) ctx.fail(`The ${vehicle.label} is at the bottom of the bay`);
    });
    return ctx;
  }

  function releaseVehicle(v, keep) {
    if (!v || v.removed) return;
    if (v.tags) { delete v.tags.job; delete v.tags.scripted; delete v.tags.mission; }
    const p = game.player;
    const npc = v.driver && v.driver !== p;
    if (npc) { try { game.vehicles.setDriver(v, null); } catch (err) { v.driver = null; } }
    if (v.ai && v.ai.job) v.ai = null;
    if (p.vehicle !== v && !keep) { v.dispose(); return; }
    if (p.vehicle !== v) { v.controls.throttle = 0; v.controls.steer = 0; v.controls.brake = 0.6; v.controls.handbrake = 1; }
    if (!keep) orphans.push(v);
  }
  function tickOrphans() {
    const p = game.player;
    for (let i = orphans.length - 1; i >= 0; i--) {
      const v = orphans[i];
      if (v.removed || v.ai || (v.driver && v.driver !== p)) { orphans.splice(i, 1); continue; }     // gone, or somebody else's now
      if (p.vehicle === v || p.state === 'entering') continue;
      if (Math.hypot(p.pos.x - v.pos.x, p.pos.z - v.pos.z) > 90) { orphans.splice(i, 1); v.dispose(); }
    }
  }

  function tickLingerers(force) {
    const p = game.player;
    for (let i = lingerers.length - 1; i >= 0; i--) {
      const a = lingerers[i], q = a.pos || (a.group && a.group.position);
      if (force || a.removed || !q || Math.hypot(p.pos.x - q.x, p.pos.z - q.z) > 150) { lingerers.splice(i, 1); try { a.remove(); } catch (err) { /* ignore */ } }
    }
  }

  // ------------------------------------------------------------------------------------------ prompts
  // layers share the HUD prompt chip: the running job's own prompt beats "talk to …", which beats another system's
  // prompt (jobs.setHint — shops and the like), which beats a tutorial hint
  const prompts = { job: null, talk: null, ext: null, hint: null };
  let shownPrompt = null;
  function setPrompt(layer, p) {
    prompts[layer] = p ? { key: p.key, label: p.label } : null;
    const top = prompts.job || prompts.talk || prompts.ext || prompts.hint;
    const id = top ? `${top.key}\u0001${top.label}` : null;
    if (id === shownPrompt) return;
    shownPrompt = id;
    game.hud.prompt(top);
  }

  // ------------------------------------------------------------------------------------------ new-job buzz
  let retryHint = null;
  function checkNew(silent = false) {
    const fresh = [];
    for (const def of defs.values()) {
      if (def.hidden || data.seen.has(def.id) || isDone(def) || !isAvailable(def)) continue;
      data.seen.add(def.id);
      fresh.push(def);
    }
    if (!fresh.length || silent) return fresh;
    fresh.sort((a, b) => a.order - b.order);
    play('phone-buzz');
    if (fresh.length === 1) toast(`New job: "${fresh[0].title}"${fresh[0].giver ? ' — ' + fresh[0].giver : ''} · Tab`, 'info');
    else toast(`${fresh.length} new jobs on your phone — "${fresh[0].title}" and more · Tab`, 'info');
    bus.emit('job:new', { ids: fresh.map((d) => d.id) });
    return fresh;
  }

  // ------------------------------------------------------------------------------------------ per-step
  function update(dt) {
    const p = game.player, v = p.vehicle;
    if (v) { const s = Math.abs(v.speed); data.stats.driven += s * dt; if (s > data.stats.topSpeed) data.stats.topSpeed = s; }
    else if (p.state === 'foot') data.stats.walked += (p.moveSpeed || 0) * dt;
    if (active) active._tick(dt);
    if (orphans.length) tickOrphans();
    if (lingerers.length) tickLingerers(false);
    if (retryHint) { retryHint.t -= dt; if (retryHint.t <= 0) { if (!active) toast(`Tab — have another go at "${retryHint.title}"`, 'info'); retryHint = null; } }
    if (quietNew > 0) { quietNew -= dt; return; }
    newTimer -= dt;
    if (newTimer <= 0) { newTimer = 2; if (!active && !game.ui.blocking) checkNew(false); }
  }

  // ------------------------------------------------------------------------------------------ save / load / reset
  function reset() {
    if (active) abort('reset');
    tickLingerers(true);
    completed.clear();
    const f = freshData();
    data.best = f.best; data.seen = f.seen; data.counts = f.counts; data.lastFailed = null; data.stats = f.stats;
    retryHint = null;
  }
  function save() {
    return { v: 1, completed: [...completed], best: { ...data.best }, seen: [...data.seen], counts: { ...data.counts }, lastFailed: data.lastFailed, stats: { ...data.stats } };
  }
  function load(json) {
    if (!json || typeof json !== 'object') return;
    if (active) abort('load');
    completed.clear();
    for (const id of json.completed || []) completed.add(id);
    data.best = { ...(json.best || {}) };
    data.seen = new Set(json.seen || []);
    data.counts = { ...(json.counts || {}) };
    data.lastFailed = json.lastFailed || null;
    data.stats = { ...freshData().stats, ...(json.stats || {}) };
  }

  const jobs = {
    register, unregister, list, start, abort,
    get active() { return active; },
    completed,
    // extras
    get(id) { return defs.get(id) || null; },
    get defs() { return [...defs.values()]; },
    isAvailable: (id) => isAvailable(defs.get(id)),
    get best() { return data.best; },
    get stats() { return data.stats; },
    get lastFailed() { return data.lastFailed; },
    markSeen(id) { data.seen.add(id); },
    /** hold the "new job" buzz for a while (a call or a banner is on screen) */
    hush(seconds) { quietNew = Math.max(quietNew, +seconds || 0); },
    checkNew, setPrompt, setHint: (p) => setPrompt('ext', p), update, save, load, reset,
    _orphans: orphans, _lingerers: lingerers,
  };
  return jobs;
}
