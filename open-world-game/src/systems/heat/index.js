// Marlow Bay — HEAT: the wanted level and the Harbour Patrol.
//
// ── contract ─────────────────────────────────────────────────────────────────────────────────
// game.heat = {
//   level                 0..5 float — whole lamps are the wanted level, the fraction is suspicion building to the next
//   wanted                true while patrol cars are looking for the player (level ≥ 1)
//   add(amount, reason, { silent, toast }?)     raise (or with a negative amount lower) the level; works at any time
//   set(level, reason, { silent, toast }?)      jump straight to a level — missions use this to script a chase
//   clear(reason)                               wipe it: 'respray' (Fresh Coat) gets its own dispatcher line
// }
// Bus: 'heat:changed' { level, reason } · 'heat:busted' { fine, level } · 'heat:escaped' { reason, seconds, peak }
//
// ── extras ───────────────────────────────────────────────────────────────────────────────────
// game.heat.stars (whole lamps) · .state 'clear' | 'suspicious' | 'hot' | 'cooling' | 'busted' · .cooling · .seen
// game.heat.lastSeen { x, z } · .units (live cruisers) · .stats { busted, escapes, longestEscape }
// A vehicle with tags.noHeat (or tags.mission) can be taken without the patrol caring; tags.noImpound / tags.mission /
// tags.keep survive a bust (left at the kerb outside Harbour Patrol HQ instead of being towed away).
// A reason of 'silent' | 'quiet' | 'script' | 'mission' | 'debug' (or { silent: true }) suppresses the dispatcher toast.
//
// ── how it plays ─────────────────────────────────────────────────────────────────────────────
// Offences raise the level, each with a ceiling of its own (small things alone stop at 1–2); a patrol car that sees it
// counts for more. While wanted, staying reckless in view of a cruiser (speeding, pavements, wrong way, more crashes)
// fills a mayhem meter that escalates the chase. The patrol knows where the player is only while a cruiser can see them
// (or for a few seconds after a witnessed offence). Out of sight → cooling: lamps turn amber and pulse, the minimap shows
// the search circle, the cruisers comb the last sighting, and the level steps down lamp by lamp to an all-clear.
// Stopped next to a cruiser for three seconds → Busted: banner, fine, impound, a word from Sergeant Bram at the station.
// Files: patrol.js (cruisers, pursuit tactics, dispatcher, roadblocks) · chase.js (fallback driving brain) ·
//        lights.js (lightbar halos) · hudfx.js (cooling lamps, bust fuse, minimap search circle) · lines.js (all the words)
// Test hooks: window.__game.heatDebug — see the bottom of this file.
import { clamp, angleDiff } from '../../core/util.js';
import { DISPATCH, BRAM, BUSTED_SUB, BUSTED_SUB_FOOT, makePicker, fill } from './lines.js';
import { createChaseDriver } from './chase.js';
import { createPatrol } from './patrol.js';
import { createHudFx } from './hudfx.js';

const FINES = [0, 60, 130, 230, 360, 520];
const GRACE = 2.6;                 // seconds out of sight before the patrol admits it has lost you
const BUST_TIME = 3;

export default async function install(game) {
  const { bus } = game;
  const params = new URLSearchParams(location.search);

  // the shared driving brain (TRAFFIC's) — or our own when that system is not installed
  let trafficDriver = null;
  if (params.get('heatdriver') !== 'own') {
    try { const mod = await import('../traffic/driver.js'); if (mod && typeof mod.createDriver === 'function') trafficDriver = mod.createDriver; } catch (err) { trafficDriver = null; }
  }
  let useOwn = !trafficDriver;
  function makeDriver(vehicle, opts) {
    if (!useOwn && trafficDriver) { try { return trafficDriver(game, vehicle, opts); } catch (err) { console.warn('[heat] traffic driver refused, using our own', err); } }
    return createChaseDriver(game, vehicle, opts);
  }

  const S = {
    value: 0, wanted: false, stars: 0, hot: false, cooling: false, coolT: 0, coolNeed: 0, busting: false, cornered: false,
    lastSeen: { x: 0, z: 0, heading: 0, speed: 0, t: -99 }, informedUntil: -1, disguised: false, vision: 88, searchR: 60, seen: false,
    bust: 0, wantedSince: 0, peak: 0, mayhem: 0, mayhemCap: 0, calmT: 99, startedAt: 0, contact: false,
    spNow: 0, velX: 0, velZ: 0, pedT: -9, crashT: -9, ramT: -9, reckT: -9, toastT: -9, handsT: -99, lostT: -99, swapT: -99,
    reck: { speeding: 0, pavement: 0, 'wrong-way': 0 }, reckTick: 0, lastVehicle: null,
  };
  const stats = { busted: 0, escapes: 0, longestEscape: 0, bram: 0 };
  const pick = makePicker();
  let patrol = null, hudfx = null, world = null, player = null, graph = null, lastSeenBlip = null, bustTimers = [];
  const now = () => game.elapsed;

  // ---------------------------------------------------------------------------------------------- talking
  function context(extra) {
    const v = player.vehicle, x = player.pos.x, z = player.pos.z;
    let street = '', district = '';
    try { street = world.streetAt(x, z) || ''; district = world.districtName(world.districtAt(x, z)) || ''; } catch (err) { /* ignore */ }
    return { car: v ? v.label : 'pedestrian', street, district, kmh: v ? `${Math.round(Math.abs(v.speed) * 3.6)} km/h` : '', ...(extra || {}) };
  }
  function say(kind, extra, { force = false, tone = 'warn' } = {}) {
    if (!force && now() - S.toastT < 1.7) return false;
    const list = DISPATCH[kind] || DISPATCH.generic;
    S.toastT = now();
    try { game.ui.toast(fill(pick(list, kind), context(extra)), { kind: tone }); } catch (err) { /* no UI */ }
    return true;
  }
  const chirp = () => { try { game.audio.play('siren-chirp', { x: player.pos.x, z: player.pos.z }); } catch (err) { /* ignore */ } };

  // ---------------------------------------------------------------------------------------------- the level
  function sync() { S.wanted = S.value >= 1; S.stars = Math.floor(S.value + 1e-6); }
  function markSeen() {
    const v = player.vehicle, ls = S.lastSeen;
    ls.x = player.pos.x; ls.z = player.pos.z; ls.t = now();
    if (v) { const sp = Math.hypot(v.vel.x, v.vel.z); ls.speed = sp; ls.heading = sp > 2 ? Math.atan2(v.vel.x, v.vel.z) : v.heading; } else { ls.speed = player.moveSpeed || 0; ls.heading = player.heading; }
  }
  /** somebody told the patrol where the player is: they know for the next few seconds without having to look */
  function inform(seconds = 8) { S.informedUntil = Math.max(S.informedUntil, now() + seconds); S.disguised = false; markSeen(); }
  function endCooling() { if (!S.cooling) return; S.cooling = false; S.coolT = 0; if (hudfx) hudfx.setCooling(false); if (lastSeenBlip) { lastSeenBlip.remove(); lastSeenBlip = null; } }

  function raise(to, reason, { line = null, ctx = null, silent = false, toast = null } = {}) {
    const before = S.value, starsBefore = S.stars, was = S.wanted;
    to = clamp(+to || 0, 0, 5);
    if (to <= before + 1e-6) return before;
    S.value = to; sync();
    S.calmT = 0;
    if (S.wanted) {
      // until the first cruiser has actually laid eyes on the player, callers keep the dispatcher posted
      if (!was) { S.wantedSince = now(); S.peak = 0; S.mayhem = 0; S.mayhemCap = 0; S.bust = 0; S.contact = false; }
      inform(S.contact ? 5 : 26);
      if (S.cooling) endCooling();
      S.peak = Math.max(S.peak, S.stars);
    }
    bus.emit('heat:changed', { level: S.value, reason: reason || '' });
    const rose = S.stars > starsBefore;
    if (!silent) {
      if (toast) { try { game.ui.toast(String(toast), { kind: 'warn' }); S.toastT = now(); } catch (err) { /* ignore */ } }
      else say(line || 'generic', ctx, { force: rose });
    }
    if (rose) chirp();
    return S.value;
  }
  function finish(reason, { quiet = false } = {}) {
    const was = S.wanted, before = S.value;
    S.value = 0; sync();
    S.hot = false; S.seen = false; S.bust = 0; S.mayhem = 0; S.disguised = false; S.cornered = false; S.informedUntil = -1;
    endCooling(); showBust(0);
    if (before > 0) bus.emit('heat:changed', { level: 0, reason: reason || '' });
    if (was && reason !== 'busted') {
      const seconds = Math.max(0, now() - S.wantedSince);
      stats.escapes++; stats.longestEscape = Math.max(stats.longestEscape, Math.round(seconds));
      if (!quiet) say(reason === 'respray' ? 'respray' : 'clear', null, { force: true, tone: 'info' });
      bus.emit('heat:escaped', { reason: reason || 'escaped', seconds, peak: S.peak });
    }
  }
  function lower(to, reason) {
    to = clamp(+to || 0, 0, 5);
    if (to >= S.value) return S.value;
    if (S.wanted && to < 1) { finish(reason || 'escaped'); return 0; }
    S.value = to; sync();
    bus.emit('heat:changed', { level: S.value, reason: reason || '' });
    return S.value;
  }
  const QUIET = /^(silent|quiet|script|mission|debug|load)$/i;
  const heat = {
    get level() { return S.value; },
    set level(v) { heat.set(v, 'set'); },
    get wanted() { return S.wanted; },
    get stars() { return S.stars; },
    get cooling() { return S.cooling; },
    get seen() { return S.seen; },
    get state() { return S.busting ? 'busted' : !S.wanted ? (S.value > 0 ? 'suspicious' : 'clear') : S.cooling ? 'cooling' : 'hot'; },
    get lastSeen() { return S.lastSeen; },
    get units() { return patrol ? patrol.units : []; },
    stats,
    add(amount, reason = '', o = {}) {
      amount = +amount || 0;
      if (amount < 0) return lower(S.value + amount, reason);
      return raise(S.value + amount, reason, { line: DISPATCH[reason] ? reason : 'generic', silent: !!(o && o.silent) || QUIET.test(String(reason)), toast: o && o.toast });
    },
    set(level, reason = '', o = {}) {
      level = clamp(+level || 0, 0, 5);
      if (level < S.value) return lower(level, reason || 'set');
      return raise(level, reason, { line: DISPATCH[reason] ? reason : 'generic', silent: !!(o && o.silent) || QUIET.test(String(reason)), toast: o && o.toast });
    },
    clear(reason = '') { finish(reason || 'cleared', { quiet: QUIET.test(String(reason)) }); },
  };
  game.heat = heat;

  // ---------------------------------------------------------------------------------------------- offences
  function addMayhem(points, cap) {
    if (!S.wanted) return;
    S.mayhem += points; S.mayhemCap = Math.max(S.mayhemCap, cap);
    const need = 13 + 3 * S.stars;
    if (S.mayhem < need) return;
    S.mayhem = 0;
    const cap2 = S.mayhemCap; S.mayhemCap = 0;
    if (S.stars < cap2) raise(S.stars + 1, 'escalate', { line: 'escalate' });
  }
  /** something the town would ring the patrol about. `cap` is the most this kind of thing can do on its own. */
  function offence(kind, amount, cap, { line = kind, ctx = null, mayhem = 5, mcap = 4 } = {}) {
    if (game.state !== 'playing' || S.busting) return false;
    S.calmT = 0;
    if (S.value >= cap - 1e-6) {
      if (S.wanted) { inform(S.contact ? 5 : 26); addMayhem(mayhem, mcap); }
      return false;
    }
    raise(Math.min(cap, S.value + amount), kind, { line, ctx });
    return true;
  }
  const witnesses = (r = 24) => { try { return (game.peds && typeof game.peds.countNear === 'function' ? game.peds.countNear(player.pos.x, player.pos.z, r) : 0) | 0; } catch (err) { return 0; } };

  bus.on('player:entering-vehicle', (e) => { if (e && e.vehicle && patrol && (patrol.unitOf(e.vehicle) || (e.vehicle.tags && e.vehicle.tags.roadblock))) patrol.release(e.vehicle); });
  bus.on('player:enter-vehicle', (e) => {
    const v = e && e.vehicle;
    if (!v || !patrol) return;
    v.tags = v.tags || {};
    const first = !v.tags.owned;
    v.tags.owned = true;
    if (game.state !== 'playing') { S.lastVehicle = v; return; }
    // a different car while nobody is looking: the patrol is still hunting the old one
    if (S.wanted && !S.hot && S.lastVehicle !== v) { S.disguised = true; if (now() - S.swapT > 30) { S.swapT = now(); say('swap', null, { tone: 'info' }); } }
    S.lastVehicle = v;
    if (v.tags.noHeat || v.tags.mission) return;
    const cop = patrol.watcher(60), isCop = patrol.isPatrolCar(v);
    if (e.hijack) {
      const line = isCop ? 'hijack-police' : v.type === 'bus' ? 'hijack-bus' : v.type === 'icecream' ? 'hijack-icecream' : v.type === 'taxi' ? 'hijack-taxi' : 'hijack';
      if (isCop) offence('hijack-police', 2, 3, { line, mayhem: 8, mcap: 5 });
      else if (cop) offence('hijack', 1.5, 3, { line, mayhem: 6 });
      else offence('hijack', 1, 2, { line, mayhem: 6 });
    } else if (first) {
      const peds = witnesses(22);
      if (isCop && (cop || peds >= 1)) offence('theft', 1, 2, { line: 'hijack-police' });
      else if (cop) offence('theft', 1, 2, { line: 'theft' });
      else if (peds >= 2 && now() - S.startedAt > 40) offence('theft', 0.5, 1, { line: 'theft' });
    }
  });
  bus.on('ped:hit', (e) => {
    const pv = player && player.vehicle;
    if (!pv || !e || e.vehicle !== pv || !patrol) return;
    if (now() - S.pedT < 1.2) return;
    S.pedT = now();
    const hard = (+e.speed || 0) > 9, cop = patrol.watcher(60);
    if (cop) offence('ped', hard ? 1.5 : 1.25, 3, { mayhem: 7, mcap: 5 });
    else offence('ped', hard ? 1 : 0.75, 2, { mayhem: 7, mcap: 5 });
  });
  bus.on('vehicle:crash', (e) => {
    const pv = player && player.vehicle;
    if (!pv || !e || !e.other || !patrol) return;
    if (e.vehicle !== pv && e.other !== pv) return;
    const other = e.vehicle === pv ? e.other : e.vehicle;
    // was the player the one doing the hitting? (speed and direction from just before the impact)
    const dx = other.pos.x - pv.pos.x, dz = other.pos.z - pv.pos.z, d = Math.hypot(dx, dz) || 1;
    const into = S.spNow > 0.5 ? (S.velX * dx + S.velZ * dz) / (S.spNow * d) : 0;
    const impact = +e.speed || 0;
    if (patrol.isPatrolCar(other)) {
      // ramming a cruiser only counts when the player was the one doing most of the closing
      const u = patrol.unitOf(other);
      const mine = S.spNow * into, theirs = u ? Math.max(0, -(u.pvx * dx + u.pvz * dz) / d) : 0;
      if (impact >= 5 && S.spNow > 8 && into > 0.5 && mine > theirs * 1.5 && now() - S.ramT > 6 && (other.ai || other.driver || other.tags.roadblock)) { S.ramT = now(); offence('ram', 1, 5, { mayhem: 8, mcap: 5 }); }
      return;
    }
    if (impact < 5 || S.spNow < 5 || into < 0.2) return;
    if (now() - S.crashT < 1.5) return;
    S.crashT = now();
    const cop = patrol.watcher(60);
    if (cop) offence('crash', 1, 2);
    else if (other.driver || other.ai) offence('crash', 0.5, 2);
    else if (witnesses(24) >= 1) offence('crash', 0.34, 1);
  });

  function recklessTick(k) {
    const pv = player.vehicle, R = S.reck;
    let kind = null, ctx = null;
    if (pv) {
      const sp = Math.hypot(pv.vel.x, pv.vel.z);
      if (sp > 6.5 && patrol.watcher(52)) {
        const x = pv.pos.x, z = pv.pos.z, ne = graph.nearestEdge(x, z);
        const limit = ne && ne.off < 13 ? ne.edge.speed : 13;
        if (world.layout.inHull(x, z) && world.blockAt(x, z) && !(ne && ne.off < 3)) kind = 'pavement';
        else if (ne && ne.off < 1.5 && pv.speed > 8 && Math.abs(angleDiff(Math.atan2(pv.vel.x, pv.vel.z), ne.heading)) > 2.4) kind = 'wrong-way';
        else if (sp > Math.max(limit * 1.7, limit + 9)) { kind = 'speeding'; ctx = { kmh: `${Math.round(sp * 3.6)} km/h` }; }
      }
    }
    for (const key in R) R[key] = key === kind ? R[key] + k : Math.max(0, R[key] - k * 0.6);
    if (!kind) return;
    if (S.wanted) { addMayhem(k, 3); return; }
    if (R[kind] >= 1.25 && now() - S.reckT > 5) { S.reckT = now(); R[kind] = 0; offence(kind, 1, 1, { ctx }); }
  }

  // ---------------------------------------------------------------------------------------------- busted
  function showBust(v) { if (hudfx) hudfx.setBust(v); }
  function bustCheck(dt) {
    const pv = player.vehicle;
    let pressed = false, close = 0;
    const units = patrol.units;
    if (pv) {
      const sp = Math.hypot(pv.vel.x, pv.vel.z), slow = Math.abs(pv.speed) < 2.3 && sp < 2.6;
      let tight = 0;
      const reach = pv.half.l + 8.2;                              // a cruiser parked in its slot beside, behind or across the nose
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (u.mode !== 'chase' || u.dist > reach + 2) continue;
        close++;
        if (u.dist < reach && Math.abs(u.v.speed) < 6) { tight++; if (slow) pressed = true; }
      }
      if (tight >= 2 && sp < 4.6) pressed = true;                 // hemmed in and barely rolling counts as stopped
      S.cornered = sp < 4 && close >= 1;
    } else {
      S.cornered = false;
      // on foot: within reach of the officer in a cruiser that has pulled up beside you
      for (let i = 0; i < units.length; i++) { const u = units[i]; if (u.mode === 'chase' && u.dist < 7.8 && Math.abs(u.v.speed) < 3) pressed = true; }
    }
    if (pressed) {
      S.bust += dt;
      if (S.bust > 0.5 && now() - S.handsT > 12) { S.handsT = now(); say('hands-up', null, { force: true }); chirp(); }
    } else S.bust = Math.max(0, S.bust - dt * 0.7);
    showBust(S.bust / BUST_TIME);
    if (S.bust >= BUST_TIME) bust();
  }
  function later(ms, fn) { const id = setTimeout(() => { bustTimers = bustTimers.filter((q) => q !== id); try { fn(); } catch (err) { console.warn('[heat] bust sequence', err); } }, ms); bustTimers.push(id); }
  function bust() {
    if (S.busting || game.state !== 'playing') return false;
    S.busting = true; S.bust = 0; showBust(0);
    const level = Math.max(1, S.stars), v = player.vehicle, label = v ? v.label : '';
    const fine = Math.min(Math.max(0, Math.round(game.money)), FINES[level] || 60);
    player.enabled = false;
    if (v) { v.controls.throttle = 0; v.controls.brake = 1; }
    const sub = fill(pick(v ? BUSTED_SUB : BUSTED_SUB_FOOT, v ? 'bsub' : 'bsubf'), { car: label });
    try { game.ui.banner({ kind: 'busted', title: 'Busted', subtitle: sub, reward: fine }); } catch (err) { /* ignore */ }
    chirp();
    const fade = document.getElementById('fade');
    later(2300, () => { if (fade) { fade.style.background = '#111C36'; fade.style.opacity = '1'; } });
    later(2800, () => {
      if (game.state !== 'playing' && game.state !== 'paused') { S.busting = false; player.enabled = true; if (fade) { fade.style.opacity = '0'; fade.style.background = ''; } return; }
      patrol.reset();
      const st = world.poi('police');
      const hx = st ? Math.sin(st.heading) : 0, hz = st ? Math.cos(st.heading) : 1;
      // the car is impounded (a few special ones are left at the kerb outside the station instead)
      const pv = player.vehicle;
      if (pv) {
        player.forceOut();
        if (pv.tags && (pv.tags.noImpound || pv.tags.mission || pv.tags.keep) && st) {
          const r = world.nearestRoad(st.x + hx * 12, st.z + hz * 12);
          pv.teleport(r ? r.x + hx * -3.2 : st.x + hx * 9, r ? r.z + hz * -3.2 : st.z + hz * 9, r ? r.heading : st.heading + Math.PI / 2);
          pv.controls.handbrake = 1;
        } else pv.dispose();
      }
      let x = st ? st.x + hx * 3.4 : player.pos.x, z = st ? st.z + hz * 3.4 : player.pos.z;
      if (st && !world.colliders.isFree(x, z, 0.5)) { const s = world.safePointNear(st.x + hx * 7, st.z + hz * 7); x = s.x; z = s.z; }
      player.teleport(x, z, st ? st.heading : player.heading);
      try { game.camera.lookBehind(st ? st.heading + Math.PI : player.heading); game.camera.snap(); } catch (err) { /* ignore */ }
      try { game.time.set(game.time.hours + 1); } catch (err) { /* ignore */ }
      stats.busted++;
      finish('busted');
      if (fine > 0) game.addMoney(-fine, 'Harbour Patrol fine');
      bus.emit('heat:busted', { fine, level, vehicle: label || null });
    });
    later(3350, () => { if (fade) fade.style.opacity = '0'; player.enabled = true; S.busting = false; });
    later(3800, () => { if (fade) fade.style.background = ''; });
    later(4300, () => {
      if (game.state !== 'playing' || (game.ui && game.ui.blocking)) return;
      const lines = BRAM[stats.bram % BRAM.length]; stats.bram++;
      try { player.emote('talk', 3); const p = game.ui.showDialogue({ speaker: 'Sergeant Bram', lines }); if (p && p.catch) p.catch(() => {}); } catch (err) { /* ignore */ }
    });
    return true;
  }

  // ---------------------------------------------------------------------------------------------- per step
  function step(dt) {
    const pv = player.vehicle;
    S.vision = (S.disguised ? 24 : S.cooling ? 64 : 88) * (pv ? 1 : S.disguised ? 1 : 0.6) * (game.time && game.time.night > 0.6 ? 0.85 : 1);
    S.searchR = clamp(55 + S.coolT * 2.4, 55, 135);
    patrol.update(dt);

    S.reckTick -= dt;
    if (S.reckTick <= 0) { S.reckTick = 0.25; recklessTick(0.25); }

    if (S.wanted && !S.busting) {
      const eye = patrol.seeing();
      S.seen = !!eye;
      if (eye) {
        markSeen();
        if (!S.contact) { S.contact = true; S.informedUntil = Math.min(S.informedUntil, now() + 2); }
      } else if (now() < S.informedUntil) markSeen();
      const hot = S.seen || now() < S.informedUntil || now() - S.lastSeen.t < GRACE;
      if (hot) {
        if (S.cooling) {
          const long = S.coolT > 5;
          endCooling();
          if (S.seen) { S.disguised = false; if (long) { say('spotted'); chirp(); } }
        }
      } else if (!S.cooling) {
        S.cooling = true; S.coolT = 0; S.coolNeed = 11 + 3 * S.stars;
        hudfx.setCooling(true);
        if (now() - S.lostT > 20) { S.lostT = now(); say('lost', null, { tone: 'info' }); }
        if (!lastSeenBlip) lastSeenBlip = game.markers.addBlip({ x: S.lastSeen.x, z: S.lastSeen.z, kind: 'poi', label: 'Last seen' });
      }
      S.hot = hot;
      if (S.cooling) {
        if (lastSeenBlip) { lastSeenBlip.x = S.lastSeen.x; lastSeenBlip.z = S.lastSeen.z; }
        S.coolT += dt * (S.disguised ? 2.6 : 1);
        if (S.coolT >= S.coolNeed) {
          if (S.stars <= 1) finish('escaped');
          else { S.value = S.stars - 1; sync(); S.coolT = 0; S.coolNeed = 8; S.mayhem = 0; bus.emit('heat:changed', { level: S.value, reason: 'cooling' }); say('cooldown', null, { tone: 'info' }); }
        }
      }
      if (S.wanted) bustCheck(dt);
    } else if (!S.wanted) {
      S.hot = false; S.seen = false; S.cornered = false;
      if (S.value > 0 && !S.busting) {
        // suspicion that never became a chase fades on its own
        S.calmT += dt;
        if (S.calmT > 7) { S.value = Math.max(0, S.value - dt / 22); if (S.value < 0.03) { S.value = 0; bus.emit('heat:changed', { level: 0, reason: 'forgotten' }); } sync(); }
      }
    }
    // remember how the player was moving, for the crash handlers (they fire before this, during the physics step)
    if (pv) { S.velX = pv.vel.x; S.velZ = pv.vel.z; S.spNow = Math.hypot(pv.vel.x, pv.vel.z); } else S.spNow = 0;
  }

  // ---------------------------------------------------------------------------------------------- plumbing
  const perf = { ms: 0, frames: 0, idleMs: 0, idleFrames: 0, wantedMs: 0, wantedFrames: 0, worst: 0, acc: 0 };
  function resetAll() {
    for (const id of bustTimers) clearTimeout(id);
    bustTimers = [];
    const fade = document.getElementById('fade');
    if (S.busting && fade) { fade.style.opacity = '0'; fade.style.background = ''; }
    if (S.busting && player) player.enabled = true;
    S.busting = false;
    const before = S.value;
    S.value = 0; sync(); S.hot = false; S.seen = false; S.bust = 0; S.mayhem = 0; S.disguised = false; S.informedUntil = -1; S.lastVehicle = null; S.calmT = 99;
    endCooling(); showBust(0);
    if (patrol) patrol.reset();
    if (before > 0) bus.emit('heat:changed', { level: 0, reason: 'reset' });
  }
  bus.on('game:started', () => { resetAll(); S.startedAt = now(); if (player.vehicle) { player.vehicle.tags.owned = true; S.lastVehicle = player.vehicle; } });
  bus.on('game:quit', resetAll);
  // the player jumped somewhere else (a mission, a respawn): nobody saw where to — the trail goes cold from the old spot
  bus.on('player:teleport', (e) => {
    if (!patrol) return;
    patrol.blind();
    if (S.wanted && e && Math.hypot(e.x - S.lastSeen.x, e.z - S.lastSeen.z) > 120) { S.lastSeen.t = -99; S.informedUntil = -1; S.seen = false; }
  });

  game.systems.add({
    name: 'heat',
    init() {
      world = game.world; player = game.player; graph = world.nav.roadGraph;
      hudfx = createHudFx(game);
      patrol = createPatrol(game, S, { say, makeDriver });
      if (game.save && game.save.register) {
        game.save.register('heat', {
          save: () => ({ busted: stats.busted, escapes: stats.escapes, longestEscape: stats.longestEscape, bram: stats.bram }),
          load: (d) => { if (d && typeof d === 'object') for (const k of ['busted', 'escapes', 'longestEscape', 'bram']) stats[k] = Math.max(0, Math.round(+d[k] || 0)); },
        });
      }
    },
    update(dt) {
      const t0 = performance.now();
      step(dt);
      perf.acc += performance.now() - t0;
    },
    lateUpdate(dt) {
      const t0 = performance.now();
      patrol.late(dt);
      hudfx.update(dt, S.cooling ? { x: S.lastSeen.x, z: S.lastSeen.z, r: S.searchR } : null);
      const ms = perf.acc + (performance.now() - t0);
      perf.acc = 0; perf.ms += ms; perf.frames++;
      if (ms > perf.worst) perf.worst = ms;
      if (S.wanted) { perf.wantedMs += ms; perf.wantedFrames++; } else { perf.idleMs += ms; perf.idleFrames++; }
    },
  });

  // ---------------------------------------------------------------------------------------------- test hooks
  game.heatDebug = {
    S, stats,
    get patrol() { return patrol; },
    set(level) { return heat.set(level, 'debug'); },
    add(n, reason) { return heat.add(n, reason || 'debug'); },
    clear(reason) { return heat.clear(reason || 'debug'); },
    offence,
    /** drop a cruiser at (x, z) — or let the dispatcher pick a hidden spot when no position is given */
    spawnCruiser({ x, z, heading = 0, mode = 'chase' } = {}) {
      if (!patrol) return null;
      patrol.P.x = player.pos.x; patrol.P.z = player.pos.z;
      const at = Number.isFinite(x) && Number.isFinite(z) ? { x, z, heading } : patrol.findSpawn({ min: 110, max: 260 }) || patrol.findSpawn({ min: 110, max: 400, relax: true });
      return at ? patrol.spawnUnit(at, mode) : null;
    },
    forceBusted: () => bust(),
    bust: () => bust(),
    roadblock: (force = true) => patrol && patrol.placeRoadblock(force),
    predictRoute: () => patrol && patrol.predictRoute(),
    useOwnDriver(on = true) { useOwn = !!on || !trafficDriver; for (const u of patrol.units) { const m = u.mode; u.mode = null; patrol.setMode(u, m); } return useOwn; },
    get driver() { return useOwn ? 'heat/chase.js' : 'traffic/driver.js'; },
    state() {
      return {
        level: +S.value.toFixed(2), stars: S.stars, state: heat.state, wanted: S.wanted, hot: S.hot, seen: S.seen, cooling: S.cooling, coolT: +S.coolT.toFixed(1), coolNeed: S.coolNeed,
        disguised: S.disguised, bust: +S.bust.toFixed(2), mayhem: +S.mayhem.toFixed(1), busting: S.busting, driver: useOwn ? 'own' : 'traffic',
        lastSeen: { x: Math.round(S.lastSeen.x), z: Math.round(S.lastSeen.z) }, roadblocks: patrol.blocks.map((b) => ({ x: Math.round(b.x), z: Math.round(b.z), passed: b.passed, cars: b.cars.length, name: b.name })),
        units: patrol.units.map((u) => ({ id: u.id, mode: u.mode, role: u.role, direct: u.direct, sees: u.sees, dist: Math.round(u.dist), x: Math.round(u.v.pos.x), z: Math.round(u.v.pos.z), speed: +u.v.speed.toFixed(1), siren: !!u.v.siren, searching: u.searching, stuck: +(u.driver ? u.driver.stuckFor || 0 : 0).toFixed(1) })),
      };
    },
    perf(reset = false) {
      const r = { avgMs: +(perf.ms / Math.max(1, perf.frames)).toFixed(4), idleMs: +(perf.idleMs / Math.max(1, perf.idleFrames)).toFixed(4), wantedMs: +(perf.wantedMs / Math.max(1, perf.wantedFrames)).toFixed(4), worstMs: +perf.worst.toFixed(3), frames: perf.frames, idleFrames: perf.idleFrames, wantedFrames: perf.wantedFrames };
      if (reset) { perf.ms = perf.frames = perf.idleMs = perf.idleFrames = perf.wantedMs = perf.wantedFrames = perf.worst = 0; }
      return r;
    },
  };
}
