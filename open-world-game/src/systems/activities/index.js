// Marlow Bay — ACTIVITIES: side gigs, shops, collectibles and stunts — the things that make the bay worth wandering.
//
//   gigs (phone job board + a marker in the world)
//     act-taxi            Okoro Cabs — endless fares with tips and streaks            (./taxi.js)
//     act-race-*          Boardwalk Sprint — three street races against three rivals  (./race.js, ./racer.js)
//     act-delivery        Mama Tide's deliveries — randomised timed drops             (./delivery.js)
//   shops                 Fresh Coat (respray), the outfitters (new look), Dex's Garage (repairs), snacks   (./shops.js)
//   out in the world      30 golden seashells, 6 stunt jumps, 5 postcard spots        (./collectibles.js)
//
// Everything is optional-dependency safe: no traffic, pedestrians, heat or missions system is needed. When
// `game.jobs` is missing a small stand-in with the same contract runs the gigs (./jobs-local.js).
// Saved under the 'activities' key of the autosave. Test hooks: window.__game.activitiesDebug.
import * as THREE from 'three';
import { makeRng, clamp, damp } from './lib.js';
import { createOverlay } from './ui.js';
import { createLocalJobs } from './jobs-local.js';
import { createCollectibles } from './collectibles.js';
import { createShops } from './shops.js';
import { createTaxi } from './taxi.js';
import { createDelivery } from './delivery.js';
import { createRaces } from './race.js';

const freshState = () => ({
  v: 1,
  taxi: { bestStreak: 0, fares: 0, earned: 0, shifts: 0 },
  race: { best: {}, wins: 0, starts: 0 },
  delivery: { runs: 0, bestLeft: 0, drops: 0 },
  shells: [], shellRewards: 0,
  stunts: {},                       // id → best distance (m)
  postcards: [],
  shop: { resprays: 0, repairs: 0, outfits: 0, snacks: 0 },
});

export default function install(game) {
  if (game.activities) return;
  const A = {
    game, THREE, M: game.M, world: game.world, state: freshState(), rng: makeRng((Date.now() ^ 0x5eed) >>> 0),
    group: new THREE.Group(), sessions: [], parts: {}, time: 0, timeScale: 1, cine: null, ready: false,
    perf: { update: 0, late: 0, steps: 0, frames: 0, max: 0 },
  };
  A.group.name = 'activities';
  game.activities = A;
  const local = createLocalJobs(game);
  A.jobs = () => game.jobs || local;
  A.jobActive = () => { const j = A.jobs(); return j ? j.active : null; };
  A.toast = (text, kind = 'info') => { try { game.ui.toast(text, { kind }); } catch (err) { /* ignore */ } };
  A.play = (name, opts) => { try { game.audio.play(name, opts); } catch (err) { /* ignore */ } };
  A.pay = (n, reason) => game.addMoney(n, reason);
  /** take money for something; returns false (with a toast) when the player is short */
  A.charge = (n, what) => {
    n = Math.round(n);
    if (n <= 0) return true;
    if (game.money < n) { A.toast(`You're $${n - game.money} short for ${what}`, 'warn'); A.play('ui-back'); return false; }
    game.addMoney(-n, what);
    return true;
  };
  A.startJob = (id, opts = {}) => { const j = A.jobs(); return j ? j.start(id, opts) : null; };

  // ---------------------------------------------------------------- ambient prompt (one owner at a time)
  let promptOwner = null, promptKey = '', promptFn = null;
  /** show a key prompt; `onPress` runs when the player presses E while this owner holds the prompt */
  A.prompt = (owner, p, onPress) => {
    if (!p) { if (promptOwner !== owner) return; promptOwner = null; promptKey = ''; promptFn = null; }
    else {
      const k = `${p.key}|${p.label}`;
      promptFn = onPress || null;
      if (promptOwner === owner && promptKey === k) return;
      promptOwner = owner; promptKey = k;
    }
    const jobs = game.jobs;
    if (jobs && typeof jobs.setHint === 'function') jobs.setHint(p || null); else game.hud.prompt(p || null);
  };
  A.promptOwner = () => promptOwner;
  game.bus.on('input:interact', () => {
    if (!promptOwner || !promptFn || game.state !== 'playing' || game.ui.blocking || (A.ui && A.ui.panel.open)) return;
    // another system's prompt is on top of ours (a job giver, a running job): E belongs to them
    const shown = game.hud.state && game.hud.state.prompt;
    if (shown && `${shown.key}|${shown.label}` !== promptKey) return;
    try { promptFn(); } catch (err) { console.warn('[activities] interact', err); }
  });

  // ---------------------------------------------------------------- sessions: things that need ticking right now
  A.addSession = (s) => { if (!A.sessions.includes(s)) A.sessions.push(s); return s; };
  A.removeSession = (s) => { const i = A.sessions.indexOf(s); if (i >= 0) A.sessions.splice(i, 1); };

  // vehicles we spawned that should slip away once nobody is looking (race rivals after the flag)
  const lingering = [];
  A.linger = (v, seconds = 18) => { if (v && !v.removed) lingering.push({ v, t: seconds }); };
  A.purgeLingering = () => { for (const l of lingering.splice(0)) removeVehicle(l.v); };
  function removeVehicle(v) {
    if (!v || v.removed) return;
    try { if (v.driver && v.driver !== game.player) game.vehicles.setDriver(v, null); } catch (err) { v.driver = null; }
    v.ai = null;
    if (game.player.vehicle === v) return;                  // the player took it: theirs now
    v.dispose();
  }
  A.removeVehicle = removeVehicle;
  function tickLingering(dt) {
    const p = game.player.pos;
    for (let i = lingering.length - 1; i >= 0; i--) {
      const l = lingering[i], v = l.v;
      if (v.removed || game.player.vehicle === v) { lingering.splice(i, 1); continue; }
      l.t -= dt;
      const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z);
      if (d > 110 || l.t <= 0) {
        if (d < 110 && game.fx) for (let k = 0; k < 5; k++) game.fx.puff(v.pos.x, v.pos.y + 0.6, v.pos.z, 0xf6efe2, 0.5, 1.6);
        lingering.splice(i, 1); removeVehicle(v);
      }
    }
  }

  // ---------------------------------------------------------------- scripted driving (tests): steers the player's car through game.input
  let auto = null;
  A.autoDrive = (x, z, speed = 14, stopWithin = 3) => {
    if (auto) A.removeSession(auto);
    const h = { done: false, t: 0, x, z };
    const finish = () => { h.done = true; game.input.set({}); A.removeSession(h); if (auto === h) auto = null; };
    h.cancel = finish;
    h.update = (dt) => {
      const v = game.player.vehicle; h.t += dt;
      if (!v || h.t > 45) { finish(); return; }
      const dx = x - v.pos.x, dz = z - v.pos.z, d = Math.hypot(dx, dz), sp = v.speed;
      let e = Math.atan2(dx, dz) - v.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
      const steer = clamp(-2.4 * e, -1, 1);
      const brakeDist = (sp * sp) / (2 * v.spec.brake * 0.6) + stopWithin * 0.4;
      let fwd = 0, back = 0;
      if (d < stopWithin || d < brakeDist) { if (sp > 1.4) back = 1; else if (d > stopWithin) fwd = 0.45; }
      else if (sp < speed) fwd = 1;
      if (d < stopWithin && Math.abs(sp) < 0.7) { finish(); return; }
      game.input.set({ forward: fwd, back, left: steer < 0 ? -steer : 0, right: steer > 0 ? steer : 0 });
    };
    auto = h; A.addSession(h);
    return h;
  };

  // ---------------------------------------------------------------- fade, slow motion, camera override
  const fadeEl = () => document.getElementById('fade');
  A.fade = (fn, ms = 240) => {
    const el = fadeEl();
    if (!el) { fn(); return; }
    el.style.opacity = '1';
    setTimeout(() => { try { fn(); } finally { el.style.opacity = '0'; } }, ms);
  };
  let slow = null;
  /** a slow-motion beat: physics runs at `scale` for `seconds` of real time, easing back out */
  A.slowmo = (scale = 0.35, seconds = 0.9) => { slow = { scale, t: seconds, total: seconds }; };
  A.slowmoOff = () => { slow = null; A.timeScale = 1; };

  let hooked = false;
  function hookEngine() {
    if (hooked) return; hooked = true;
    // The engine has no time-scale or camera-override hook, so both are wrapped here at run time (no engine edits):
    const vehicles = game.vehicles, vUpdate = vehicles.update;
    vehicles.update = (dt) => vUpdate(A.timeScale === 1 ? dt : dt * A.timeScale);
    const rig = game.camera, rUpdate = rig.update;
    rig.update = (dt, look) => { rUpdate(dt, look); if (A.cine) { try { A.cine(dt, rig.camera, rig); } catch (err) { console.warn('[activities] camera', err); A.cine = null; } } };
    // phone stats: whoever opens the phone, our counts ride along at the end of the stats page
    const ui = game.ui, showPhone = ui.showPhone;
    if (typeof showPhone === 'function') {
      ui.showPhone = (opts = {}) => {
        let stats = opts.stats;
        try {
          const rows = A.statRows();
          if (Array.isArray(stats)) stats = [...stats, ...rows];
          else if (stats && typeof stats === 'object') { stats = { ...stats }; for (const r of rows) stats[r.label] = r.value; }
          else stats = rows;
        } catch (err) { /* keep theirs */ }
        return showPhone.call(ui, { ...opts, stats });
      };
    }
  }

  A.statRows = () => {
    const s = A.state, P = A.parts, rows = [];
    const C = P.collect;
    rows.push({ label: 'Golden seashells', value: `${s.shells.length} / ${C ? C.shellCount : 30}` });
    rows.push({ label: 'Stunt jumps landed', value: `${Object.keys(s.stunts).length} / ${C ? C.stuntCount : 6}` });
    const far = Math.max(0, ...Object.values(s.stunts));
    if (far > 0) rows.push({ label: 'Longest jump', value: `${far.toFixed(1)} m` });
    rows.push({ label: 'Postcards framed', value: `${s.postcards.length} / ${C ? C.postcardCount : 5}` });
    if (s.taxi.fares) { rows.push({ label: 'Cab fares driven', value: s.taxi.fares }); rows.push({ label: 'Best cab streak', value: s.taxi.bestStreak }); }
    if (P.races) for (const r of P.races.routes) if (s.race.best[r.id]) rows.push({ label: `Best · ${r.name}`, value: P.races.fmt(s.race.best[r.id]) });
    if (s.race.wins) rows.push({ label: 'Street races won', value: s.race.wins });
    if (s.delivery.runs) rows.push({ label: "Mama Tide's runs", value: s.delivery.runs });
    return rows;
  };
  A.summary = () => `Seashells ${A.state.shells.length}/30 · Stunts ${Object.keys(A.state.stunts).length}/6 · Postcards ${A.state.postcards.length}/5`;

  // ---------------------------------------------------------------- lifecycle
  let inited = false, partList = [];
  function init() {
    if (inited) return; inited = true; sys._inited = true;
    A.world = game.world; A.M = game.M;
    game.scene.add(A.group);
    A.ui = createOverlay(game);
    hookEngine();
    const build = (name, fn) => { try { A.parts[name] = fn(A); } catch (err) { console.error(`[activities] ${name} failed to start`, err); A.parts[name] = null; } };
    build('collect', createCollectibles);
    build('shops', createShops);
    build('taxi', createTaxi);
    build('delivery', createDelivery);
    build('races', createRaces);
    partList = Object.values(A.parts).filter(Boolean);
    registerJobs();
    game.save.register('activities', { save: () => JSON.parse(JSON.stringify(A.state)), load: (json) => loadState(json) });
    game.bus.on('game:started', ({ newGame } = {}) => { if (newGame) loadState(null); });
    game.bus.on('game:quit', () => { endEverything(); });
    game.bus.on('systems:ready', () => { registerJobs(); if (!game.jobs) local.wirePhone(A.statRows); });
    A.ready = true;
    installDebug();
  }

  let registeredOn = null;
  function registerJobs() {
    const jobs = A.jobs();
    if (!jobs || registeredOn === jobs) return;
    registeredOn = jobs;
    for (const part of Object.values(A.parts)) if (part && part.jobs) for (const def of part.jobs) { try { jobs.register(def); } catch (err) { console.warn('[activities] could not register', def.id, err); } }
  }

  function loadState(json) {
    endEverything();
    const f = freshState();
    if (json && typeof json === 'object') {
      for (const k of Object.keys(f)) {
        if (json[k] === undefined) continue;
        if (Array.isArray(f[k])) f[k] = Array.isArray(json[k]) ? json[k].slice() : f[k];
        else if (f[k] && typeof f[k] === 'object') f[k] = { ...f[k], ...json[k] };
        else f[k] = json[k];
      }
    }
    A.state = f;
    for (const part of Object.values(A.parts)) if (part && part.refresh) { try { part.refresh(); } catch (err) { console.warn(err); } }
  }

  /** stop anything of ours that is in flight (quit to title, load, new game) */
  function endEverything() {
    const j = A.jobActive();
    if (j && String(j.id || '').startsWith('act-')) { try { A.jobs().abort('reset'); } catch (err) { /* ignore */ } }
    for (const part of Object.values(A.parts)) if (part && part.stop) { try { part.stop(); } catch (err) { console.warn(err); } }
    A.purgeLingering();
    A.cine = null; A.slowmoOff();
    if (A.ui) A.ui.closeAll();
    A.prompt(promptOwner, null);
  }
  A.endEverything = endEverything;

  function update(dt) {
    const t0 = performance.now();
    A.time += dt;
    if (local && !game.jobs) local.update(dt);
    for (let i = 0; i < partList.length; i++) { const part = partList[i]; if (part.update) part.update(dt); }
    const S = A.sessions;
    for (let i = 0; i < S.length; i++) { const s = S[i]; if (s.update) s.update(dt); if (S[i] !== s) i--; }
    if (lingering.length) tickLingering(dt);
    const ms = performance.now() - t0;
    A.perf.update += ms; A.perf.steps++;
  }
  function lateUpdate(dt) {
    const t0 = performance.now();
    if (slow) {
      slow.t -= dt;
      if (slow.t <= 0) { slow = null; A.timeScale = 1; }
      else { const k = Math.min(1, slow.t / 0.25); A.timeScale += ((1 - (1 - slow.scale) * k) - A.timeScale) * damp(14, dt); }
    } else if (A.timeScale !== 1) A.timeScale = 1;
    for (let i = 0; i < partList.length; i++) { const part = partList[i]; if (part.late) part.late(dt); }
    const S = A.sessions;
    for (let i = 0; i < S.length; i++) { const s = S[i]; if (s.late) s.late(dt); if (S[i] !== s) i--; }
    const ms = performance.now() - t0;
    A.perf.late += ms; A.perf.frames++;
    if (ms > A.perf.max) A.perf.max = ms;
  }

  // ---------------------------------------------------------------- test hooks
  function installDebug() {
    const P = A.parts;
    const dbg = {
      get state() { return A.state; },
      summary: A.summary, statRows: A.statRows,
      perf() { const p = A.perf, f = Math.max(1, p.frames); return { perFrameMs: +((p.update + p.late) / f).toFixed(4), updateMs: +(p.update / Math.max(1, p.steps)).toFixed(4), lateMs: +(p.late / f).toFixed(4), worstLateMs: +p.max.toFixed(3), frames: p.frames, steps: p.steps }; },
      perfReset() { const p = A.perf; p.update = p.late = p.steps = p.frames = p.max = 0; },
      jobs: () => A.jobs().list().filter((j) => String(j.id).startsWith('act-')),
      start: (id, opts) => !!A.startJob(id, { force: true, ...opts }),
      abort: () => A.jobs().abort('debug'),
      active: () => { const j = A.jobActive(); return j ? j.id : null; },
      usingLocalJobs: () => !game.jobs,
      /** what of ours is still alive in the world — every count should be 0 when nothing is running */
      leftovers() {
        const out = { sessions: A.sessions.length, lingering: lingering.length, cine: A.cine ? 1 : 0, timeScale: A.timeScale === 1 ? 0 : 1, panel: A.ui.panel.open ? 1 : 0 };
        for (const [k, part] of Object.entries(P)) if (part && part.leftovers) Object.assign(out, part.leftovers());
        return out;
      },
      purge: () => A.purgeLingering(),
      reset: () => loadState(null),
      /** scripted input helper: steer the player's car to (x, z) through game.input and stop there */
      driveTo(x, z, { speed = 14, stopWithin = 3 } = {}) { A.autoDrive(x, z, speed, stopWithin); return true; },
      driving: () => !!auto,
      ui: A.ui,
    };
    for (const [k, part] of Object.entries(P)) if (part && part.debug) dbg[k] = part.debug;
    game.activitiesDebug = dbg;
  }

  const sys = { name: 'activities', init, update, lateUpdate, perf: A.perf };
  game.systems.add(sys);
}
