// Marlow Bay — the game object: boot, loop, state machine and every extension point wave-2 systems build on.
//
// ════════════════════════════════════════════════════════════════════════════════════════════════════════
//  EXTENSION POINTS  (everything below hangs off `game`; in the console and in tests it is `window.__game`)
// ════════════════════════════════════════════════════════════════════════════════════════════════════════
// At startup the engine does `import('../systems/index.js')` and calls its default export with `game`
// (a missing file is ignored). Register systems there:
//
//   export default function install(game) {
//     game.systems.add({ name: 'traffic', init(game) {…}, update(dt) {…}, lateUpdate(dt) {…} });
//   }
//
// game.systems.add({ name, init?(game), update(dt), lateUpdate?(dt) })
//     init runs once (immediately if the game is already built). update(dt) runs inside the fixed 60 Hz step
//     (dt = 1/60) while state === 'playing'; lateUpdate(dt) runs once per rendered frame with the frame's real dt,
//     after physics and before the camera/UI. game.systems.get(name) returns a registered system.
//
// game.bus.on(evt, fn) / off / once / emit — events the engine emits:
//     'game:started' { newGame }            'game:paused' / 'game:resumed'        'game:quit'
//     'player:entering-vehicle' { vehicle, hijack }   'player:enter-vehicle' { vehicle, hijack }
//     'player:exit-vehicle' { vehicle }     'player:district' { id, name, from }  'player:street' { name }
//     'player:splash' { x, z }              'player:respawn' { x, z }             'player:horn' { vehicle }
//     'vehicle:spawn' / 'vehicle:remove' { vehicle }   'vehicle:crash' { vehicle, speed, other, x, z }
//     'vehicle:land' { vehicle, speed }     'vehicle:splash' { vehicle }          'vehicle:driver-ejected' { vehicle, driver, x, z }
//     'time:hour' { hour }                  'time:night' { night: boolean }       'money' { amount, total, reason }
//     'input:interact' (E)   'input:phone' (Tab)   'gps:arrived' { x, z }   'save' { data } / 'load' { data }
//     plus everything the UI module emits ('ui:*', 'creator:*', 'phone:*', 'map:*').
//
// game.player   { pos: Vector3, heading, vehicle | null, onFoot, appearance, name, group, state,
//                 teleport(x, z, heading), enterVehicle(v), enterNearest(), exitVehicle(), emote(state, seconds) }
// game.world    see src/world/world.js — { size, districts, blocks, roads, intersections, nav: { roadGraph, sidewalkGraph },
//                 parkingSpots, pois, districtAt, streetAt, colliders, findPath, randomSidewalkPoint, randomRoadPoint,
//                 nearestRoad, heightAt(x, z, yRef), isWater, poi(id), … }  (full list at the top of world.js)
// game.vehicles see src/entities/vehicles.js — spawn(type, { x, z, heading, color }), list, nearest(x, z, radius),
//                 setDriver(v, driver), eject(v). AI cars use the same physics by writing v.controls.
// game.markers.add({ x, z, kind, radius, color, label, onEnter }) → handle.remove()      (3D ring + beam + minimap blip)
// game.markers.addBlip({ x, z, kind, label }) → mutable blip with remove()                (minimap only, e.g. police cars)
// game.gps.setDestination(x, z) / game.gps.clear()                                        (minimap route + road chevrons)
// game.hud.setObjective(text | null) · setTimer(seconds | null) · setProgress({ label, value } | null) · prompt({ key, label } | null)
// game.heat     { level: 0 } placeholder — the wanted system owns it; the HUD shows game.heat.level (0..5)
// game.money, game.addMoney(n, reason)      game.flags (plain object, saved)
// game.time     { hours /* 0..24 */, night /* 0..1 */, scale /* 1 = normal, 0 = frozen */, dayMinutes /* 24 */, set(h), rate }
//               the clock deliberately lingers through golden hour (16:30–19:30) and hurries through deep night
// game.save.register(key, { save() → json, load(json) })  — persist your own state with the autosave
// game.ui, game.audio, game.fx (smoke/puff/splash particles), game.scene, game.camera (rig: .yaw, .shake(n), .camera)
// game.state    'boot' | 'title' | 'creator' | 'playing' | 'paused';   game.inputBlocked() is true while a menu is up
// ════════════════════════════════════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { createBus, clamp, damp, makeRandom } from './util.js';
import { loadModules } from './modules.js';
import { createInput } from './input.js';
import { createCameraRig } from './camera.js';
import { createFx } from './fx.js';
import { createMarkers, createGps, createHud } from './markers.js';
import { createWorld } from '../world/world.js';
import { createVehicles } from '../entities/vehicles.js';
import { createPlayer } from '../entities/player.js';

const STEP = 1 / 60;
const SAVE_KEY = 'marlow-bay/save/v1';
const SETTINGS_KEY = 'marlow-bay/settings/v1';
const QUALITY = {
  low: { pixelRatio: 1, shadowMap: 1024, shadowRange: 48, drawDistance: 380, vehicleDistance: 150 },
  medium: { pixelRatio: 1.5, shadowMap: 2048, shadowRange: 70, drawDistance: 540, vehicleDistance: 210 },
  high: { pixelRatio: 2, shadowMap: 4096, shadowRange: 104, drawDistance: 720, vehicleDistance: 270 },
};
const PARKED_MIX = ['hatchback', 'hatchback', 'hatchback', 'sedan', 'sedan', 'sedan', 'sedan', 'coupe', 'coupe', 'roadster', 'roadster', 'muscle', 'muscle', 'suv', 'suv', 'suv', 'pickup', 'pickup', 'van', 'scooter', 'scooter', 'taxi'];

export async function createGame({ canvas, uiRoot, onProgress = () => {} }) {
  const bus = createBus();
  const game = {
    bus, state: 'boot', money: 250, flags: {}, heat: { level: 0 }, elapsed: 0, frame: 0,
    settings: { master: 0.8, music: 0.7, sfx: 0.8, quality: 'high', sensitivity: 1, invertY: false },
    quality: { ...QUALITY.high }, canvas,
  };
  try { Object.assign(game.settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (err) { /* ignore */ }

  // ---------------------------------------------------------------- modules + renderer
  onProgress(0.05, 'Unpacking the bay');
  const M = await loadModules();
  game.M = M;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  game.renderer = renderer;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xcfe6ee, 200, 800);
  game.scene = scene;

  const input = createInput(canvas, { isBlocked: () => game.ui && game.ui.blocking });
  game.input = input;
  const rig = createCameraRig(game);
  game.camera = rig;
  scene.add(rig.camera);

  // ---------------------------------------------------------------- systems registry
  const systems = [];
  let built = false;
  game.systems = {
    list: systems,
    add(sys) {
      if (!sys || typeof sys !== 'object') return sys;
      systems.push(sys);
      // (mark it initialised so the boot loop below never runs init a second time)
      if (built && typeof sys.init === 'function' && !sys._inited) { sys._inited = true; try { sys.init(game); } catch (err) { console.error(`[systems] ${sys.name || '?'} init failed`, err); } }
      return sys;
    },
    get: (name) => systems.find((s) => s.name === name) || null,
    remove(sys) { const i = systems.indexOf(sys); if (i >= 0) systems.splice(i, 1); },
  };
  const runSystems = (fn, dt) => {
    for (const s of systems) {
      if (typeof s[fn] !== 'function' || s.disabled) continue;
      try { s[fn](dt); } catch (err) { s._errors = (s._errors || 0) + 1; if (s._errors < 4) console.error(`[systems] ${s.name || '?'}.${fn} threw`, err); if (s._errors > 120) s.disabled = true; }
    }
  };

  // ---------------------------------------------------------------- world
  await nextFrame();
  onProgress(0.2, 'Laying streets');
  const world = createWorld(M, { onStep: () => {} });
  game.world = world;
  scene.add(world.group);
  await nextFrame();
  onProgress(0.75, 'Raising the sun');

  const env = M.createEnvironment({ size: world.size, land: world.landRects, heightAt: world.groundAt });
  game.env = env;
  scene.add(env.group);
  if (env.sun) {
    env.sun.castShadow = true;
    env.sun.shadow.bias = -0.00035; env.sun.shadow.normalBias = 0.05;
    env.sun.shadow.camera.near = 20; env.sun.shadow.camera.far = 760;
  }

  // engine-side night helpers: a cool sky fill so streets stay readable, a soft lantern round the player on foot,
  // and one real headlight for the car being driven (all always present → no shader recompiles)
  const nightFill = new THREE.HemisphereLight(0x6f8fd8, 0x2b2742, 0);
  const lantern = new THREE.PointLight(0xffdcae, 0, 17, 1.4);
  const headlight = new THREE.SpotLight(0xfff0cf, 0, 60, 0.52, 0.7, 1.1);
  scene.add(nightFill, lantern, headlight, headlight.target);
  function setShadowRange(r) {
    const sh = env.sun && env.sun.shadow; if (!sh) return;
    const c = sh.camera; c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- time of day
  // A full day takes `dayMinutes` real minutes, but not evenly: the clock lingers through golden hour and dusk
  // (the hero look) and hurries through the small hours.
  const paceAt = (h) => {
    const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const golden = sm(16.0, 16.6, h) * (1 - sm(19.4, 20.0, h));
    const deep = h >= 12 ? sm(22.0, 23.0, h) : 1 - sm(4.0, 5.0, h);
    return 1 + golden * (0.34 - 1) + deep * (2.3 - 1);
  };
  let paceNorm = 0;
  for (let i = 0; i < 480; i++) paceNorm += 1 / paceAt((i + 0.5) / 20) / 480;   // mean of 1/pace → keeps the cycle at dayMinutes
  const time = {
    hours: 17.5, scale: 1, dayMinutes: 24, lastHour: 17, night: 0, wasNight: false, paceAt,
    /** game-hours advanced per real second right now */
    get rate() { return (24 / (this.dayMinutes * 60)) * paceAt(this.hours) * paceNorm * this.scale; },
    set(h) { this.hours = ((h % 24) + 24) % 24; this.lastHour = Math.floor(this.hours); lastNightSent = -1; },
  };
  game.time = time;
  let lastNightSent = -1;

  // ---------------------------------------------------------------- entities, fx, markers, hud
  game.audio = M.createAudio();
  game.ui = M.createUI({ root: uiRoot, bus });
  game.fx = createFx(game); scene.add(game.fx.group);
  game.vehicles = createVehicles(game); scene.add(game.vehicles.group);
  game.player = createPlayer(game); scene.add(game.player.group);
  game.player.setAppearance(M.defaultAppearance());
  game.markers = createMarkers(game); scene.add(game.markers.group);
  game.gps = createGps(game); scene.add(game.gps.group);
  game.hud = createHud();
  const player = game.player, vehicles = game.vehicles, ui = game.ui, audio = game.audio;

  game.inputBlocked = () => game.state !== 'playing' || !!ui.blocking;
  game.addMoney = (n, reason = '') => {
    n = Math.round(+n || 0); if (!n) return game.money;
    game.money = Math.max(0, game.money + n);
    ui.toast(`${n > 0 ? '+' : '−'}$${Math.abs(n)}${reason ? ' · ' + reason : ''}`, { kind: n > 0 ? 'money' : 'warn' });
    if (n > 0) audio.play('cash');
    bus.emit('money', { amount: n, total: game.money, reason });
    return game.money;
  };

  // ---------------------------------------------------------------- quality + resize
  // Dynamic resolution: if the frame rate sags, render at a lower pixel ratio (never below 1) and creep back up
  // when there is headroom. Keeps the game smooth on big retina canvases without the player touching settings.
  const dyn = { scale: 1, slow: 0, fast: 0, hold: 0, backoff: 12 };
  const maxPixelRatio = () => Math.min(window.devicePixelRatio || 1, game.quality.pixelRatio);
  function setResolutionScale(k) {
    const max = maxPixelRatio(), min = Math.min(1, max);
    const pr = Math.max(min, Math.min(max, max * k));
    dyn.scale = pr / max;
    if (Math.abs(renderer.getPixelRatio() - pr) > 0.01) { renderer.setPixelRatio(pr); resize(); }
  }
  function adaptResolution(rawDt) {
    if (game.settings.dynamicResolution === false || document.hidden || rawDt > 0.25) return;
    const max = maxPixelRatio();
    if (max <= 1.01 || game.state === 'boot') return;
    if (dyn.hold > 0) { dyn.hold -= rawDt; return; }
    if (rawDt > 1 / 48) { dyn.slow += rawDt; dyn.fast = 0; } else if (rawDt < 1 / 57) { dyn.fast += rawDt; dyn.slow = Math.max(0, dyn.slow - rawDt * 0.5); }
    if (dyn.slow > 0.9 && renderer.getPixelRatio() > 1.01) {
      setResolutionScale(dyn.scale * 0.84); dyn.slow = 0; dyn.fast = 0; dyn.hold = 1.2; dyn.backoff = Math.min(60, dyn.backoff * 1.5);
    } else if (dyn.fast > dyn.backoff && dyn.scale < 0.999) {
      setResolutionScale(Math.min(1, dyn.scale * 1.1)); dyn.fast = 0; dyn.slow = 0; dyn.hold = 1.2;
    }
  }
  game.resolution = dyn;

  function applyQuality(name) {
    const q = QUALITY[name] || QUALITY.high;
    game.settings.quality = QUALITY[name] ? name : 'high';
    Object.assign(game.quality, q);
    dyn.scale = 1; dyn.slow = 0; dyn.fast = 0; dyn.backoff = 12;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    const sh = env.sun && env.sun.shadow;
    if (sh) {
      if (sh.mapSize.x !== q.shadowMap) { sh.mapSize.set(q.shadowMap, q.shadowMap); if (sh.map) { sh.map.dispose(); sh.map = null; } }
      setShadowRange(game.state === 'title' ? 640 : q.shadowRange);
    }
    world.setDrawDistance(q.drawDistance);
    resize();
  }
  function resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    renderer.setSize(w, h, false);
    rig.camera.aspect = w / h;
    if (rig.viewOffsetPx) rig.setViewShift(rig.viewOffsetPx, w, h);
    rig.camera.updateProjectionMatrix();
    game.viewport = { w, h };
  }
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(document.documentElement);
  applyQuality(game.settings.quality);
  rig.sensitivity = +game.settings.sensitivity || 1; rig.invertY = !!game.settings.invertY;
  audio.setVolume({ master: game.settings.master, music: game.settings.music, sfx: game.settings.sfx });

  // ---------------------------------------------------------------- parked cars
  const parkRng = makeRandom(777);
  function spawnParked() {
    const spots = world.parkingSpots, taken = [];
    const free = (s) => taken.every((t) => Math.hypot(t.x - s.x, t.z - s.z) > 8.5);
    const put = (s, type) => {
      const spec = M.VEHICLE_SPECS[type] || M.VEHICLE_SPECS.sedan;
      const color = spec.colors[Math.floor(parkRng() * spec.colors.length)];
      taken.push(s); s.used = true;
      return vehicles.spawn(type, { x: s.x, z: s.z, heading: s.heading + (parkRng() - 0.5) * 0.024, color });
    };
    const near = (x, z, filter = () => true) => spots.filter((s) => !s.used && filter(s)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    // a welcome car by the spawn, the taxi rank, the patrol car
    const a = near(52, 262, (s) => s.kind === 'kerb' && s.z > 250); if (a) put(a, 'roadster');
    const b = near(-20, 240, (s) => s.kind === 'kerb'); if (b) put(b, 'scooter');
    const taxi = world.poi('taxi'); if (taxi) for (let i = 0; i < 2; i++) { const s = near(taxi.x, taxi.z, (q) => free(q)); if (s) put(s, 'taxi'); }
    const pol = world.poi('police'); if (pol) { const s = near(pol.x, pol.z, (q) => free(q)); if (s) put(s, 'police'); }
    const ice = near(-60, 262, (s) => s.kind === 'kerb' && s.z > 250 && free(s)); if (ice) put(ice, 'icecream');
    const bus1 = near(96, -120, (s) => s.kind === 'kerb' && free(s) && s.road === 'Marlow Avenue'); if (bus1) put(bus1, 'bus');
    // the rest: spread over every district
    const byDistrict = {};
    for (const s of spots) (byDistrict[s.district] = byDistrict[s.district] || []).push(s);
    const want = { strand: 11, oldtown: 9, downtown: 10, heights: 9, docks: 5, park: 2 };
    for (const [d, n] of Object.entries(want)) {
      const pool = byDistrict[d] || []; let placed = 0;
      for (let guard = 0; guard < 400 && placed < n && pool.length; guard++) {
        const s = pool[Math.floor(parkRng() * pool.length)];
        if (s.used || !free(s)) continue;
        if (s.kind === 'driveway' && parkRng() < 0.3) continue;
        let type = PARKED_MIX[Math.floor(parkRng() * PARKED_MIX.length)];
        if (type === 'taxi' && parkRng() < 0.6) type = 'sedan';
        if (d === 'docks' && parkRng() < 0.6) type = parkRng() < 0.5 ? 'pickup' : 'van';
        if (s.kind === 'driveway' && (type === 'van' || type === 'taxi')) type = 'suv';
        put(s, type); placed++;
      }
    }
  }
  spawnParked();
  await nextFrame();
  onProgress(0.9, 'Tuning the radio');

  // ---------------------------------------------------------------- static blips + map
  ui.setMap(world.mapData);
  const BLIP_KIND = { garage: 'garage', 'paint-shop': 'paint-shop', 'clothing-shop': 'clothing-shop', home: 'home', 'race-start': 'race' };
  for (const p of world.pois) if (BLIP_KIND[p.kind]) game.markers.addBlip({ x: p.x, z: p.z, kind: BLIP_KIND[p.kind], label: p.label });

  // ---------------------------------------------------------------- save / load
  const saveHooks = new Map();
  game.save = {
    register(key, hook) { saveHooks.set(key, hook); if (pendingExtra && pendingExtra[key] !== undefined && hook.load) { try { hook.load(pendingExtra[key]); } catch (err) { console.warn(err); } } },
    has: () => { try { return !!localStorage.getItem(SAVE_KEY); } catch (err) { return false; } },
    peek: () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (err) { return null; } },
    write() {
      if (game.state !== 'playing' && game.state !== 'paused') return null;
      const v = player.vehicle, lv = player.lastVehicle;
      const at = v ? v.pos : player.pos;
      const data = {
        v: 1, savedAt: Date.now(), name: player.name, appearance: player.appearance, money: game.money,
        pos: { x: +at.x.toFixed(2), z: +at.z.toFixed(2), heading: +(v ? v.heading : player.heading).toFixed(3) },
        // the car being driven, or the one last driven if it is still where it was left
        vehicle: v ? { type: v.type, color: v.color, health: Math.round(v.health), inside: true }
          : (lv && !lv.removed && !lv.driver && !lv.ai ? { type: lv.type, color: lv.color, health: Math.round(lv.health), inside: false, x: +lv.pos.x.toFixed(2), z: +lv.pos.z.toFixed(2), heading: +lv.heading.toFixed(3) } : null),
        time: +time.hours.toFixed(3), flags: game.flags, extra: {},
      };
      for (const [k, h] of saveHooks) { try { if (h.save) data.extra[k] = h.save(); } catch (err) { console.warn('[save] hook failed', k, err); } }
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (err) { console.warn('[save] could not write', err); }
      bus.emit('save', { data });
      return data;
    },
    clear() { try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* ignore */ } },
  };
  let pendingExtra = null, autosaveT = 0;
  const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(game.settings)); } catch (err) { /* ignore */ } };
  window.addEventListener('beforeunload', () => game.save.write());
  document.addEventListener('visibilitychange', () => { if (document.hidden) game.save.write(); });

  // ---------------------------------------------------------------- state machine
  const SPAWN = { x: 46, z: 275, heading: -2.2 };
  const CREATOR_SPOT = { x: 34, z: 285.5, heading: -2.35 };
  let creatorMode = 'new', resumeFrom = null, quietBanners = false;

  function setFlyover(on) { world.setDrawDistance(on ? 2300 : game.quality.drawDistance); setShadowRange(on ? 640 : game.quality.shadowRange); }
  function showTitle() {
    game.state = 'title';
    ui.hideHUD();
    player.group.visible = false;
    setFlyover(true);
    time.set(17.6);
    rig.setViewShift(0, game.viewport.w, game.viewport.h);
    ui.showTitle({ hasSave: game.save.has() });
    if (player.vehicle) { audio.engine.stop(player.vehicle.id); audio.skid(0); }
    radioOff();
  }
  function showCreator(mode) {
    creatorMode = mode;
    game.state = 'creator';
    ui.hideHUD();
    setFlyover(false);
    if (mode === 'new') {
      if (player.vehicle) player.forceOut();
      player.setAppearance(M.defaultAppearance());
      player.teleport(CREATOR_SPOT.x, CREATOR_SPOT.z, CREATOR_SPOT.heading);
      time.set(17.6);
    } else {
      resumeFrom = { vehicle: player.vehicle };
      if (player.vehicle) { player.vehicle.controls.handbrake = 1; }
    }
    player.group.visible = true; player.snap();
    rig.resetCreator(player.heading);
    const shift = Math.round(Math.min(game.viewport.w * 0.3, 440 * (ui.scale || 1)) / 2);
    rig.setViewShift(shift, game.viewport.w, game.viewport.h);
    ui.showCreator({ appearance: { ...player.appearance }, options: M.APPEARANCE_OPTIONS, name: mode === 'new' ? '' : player.name });
  }
  function startPlaying({ newGame = false, data = null, quiet = false } = {}) {
    rig.setViewShift(0, game.viewport.w, game.viewport.h);
    setFlyover(false);
    player.group.visible = true;
    if (data) {
      player.name = data.name || 'Newcomer';
      player.setAppearance({ ...M.defaultAppearance(), ...(data.appearance || {}) });
      game.money = +data.money || 0; game.flags = data.flags || {};
      time.set(+data.time || 17.5);
      if (player.vehicle) player.forceOut();
      const p = data.pos || SPAWN;
      const sv = data.vehicle;
      if (sv && sv.inside !== false) {
        for (let k = 0, c; k < 3 && (c = vehicles.nearest(p.x, p.z, 4)); k++) c.dispose();     // make room on the spot
        const v = vehicles.spawn(sv.type, { x: p.x, z: p.z, heading: p.heading, color: sv.color || undefined, parked: false });
        v.health = sv.health || 100;
        player.teleport(p.x, p.z, p.heading);
        player.enterVehicle(v, { instant: true });
      } else {
        player.teleport(p.x, p.z, p.heading);
        if (sv && Number.isFinite(sv.x)) {
          // their car is where they left it (unless something is already parked on that spot)
          const clash = vehicles.nearest(sv.x, sv.z, 3.2);
          if (clash) clash.dispose();
          const v = vehicles.spawn(sv.type, { x: sv.x, z: sv.z, heading: sv.heading || 0, color: sv.color || undefined });
          v.health = sv.health || 100; player.lastVehicle = v;
        }
      }
      pendingExtra = data.extra || null;
      if (pendingExtra) for (const [k, h] of saveHooks) if (pendingExtra[k] !== undefined && h.load) { try { h.load(pendingExtra[k]); } catch (err) { console.warn(err); } }
      bus.emit('load', { data });
    } else if (newGame) {
      if (player.vehicle) player.forceOut();
      game.money = 250; game.flags = {};
      player.teleport(SPAWN.x, SPAWN.z, SPAWN.heading);
      time.set(17.5);
    }
    player.snap(); rig.lookBehind(player.heading); rig.snap();
    game.state = 'playing';
    lastDistrict = null;
    ui.showHUD();
    bus.emit('game:started', { newGame: !!newGame });
    if (newGame && !quiet) ui.banner({ kind: 'title', title: 'Marlow Bay', subtitle: `Welcome, ${player.name}` });
    quietBanners = quiet;
  }
  function pause() {
    if (game.state !== 'playing' || ui.blocking) return;
    const st = game.settings;
    ui.showPause({ settings: { master: st.master, music: st.music, sfx: st.sfx, quality: st.quality, sensitivity: st.sensitivity, invertY: st.invertY } });
    if (!ui.blocking) return;                         // the UI refused (key bounce)
    game.state = 'paused';
    game.save.write();
    bus.emit('game:paused');
  }
  function resume() { if (game.state === 'paused') { game.state = 'playing'; bus.emit('game:resumed'); } }

  bus.on('ui:new-game', () => { showCreator('new'); });          // the old save is only replaced once the new game actually starts
  bus.on('ui:continue', () => { const d = game.save.peek(); if (d) startPlaying({ data: d }); else showCreator('new'); });
  bus.on('creator:change', (e) => { if (e && e.appearance) player.setAppearance(e.appearance); if (e && e.name !== undefined && game.state === 'creator') player.name = e.name || player.name; });
  bus.on('creator:done', (e) => {
    if (game.state !== 'creator') return;
    if (e && e.appearance) player.setAppearance(e.appearance);
    player.name = (e && e.name && String(e.name).trim()) || player.name || 'Newcomer';
    if (creatorMode === 'new') { game.save.clear(); startPlaying({ newGame: true }); game.save.write(); }
    else { rig.setViewShift(0, game.viewport.w, game.viewport.h); game.state = 'playing'; ui.showHUD(); rig.snap(); if (resumeFrom && resumeFrom.vehicle) resumeFrom.vehicle.controls.handbrake = 0; game.save.write(); }
  });
  bus.on('ui:resume', resume);
  bus.on('ui:edit-character', () => { if (game.state === 'paused') game.state = 'playing'; if (player.vehicle) { ui.toast('Step out of the vehicle first', { kind: 'warn' }); return; } showCreator('edit'); });
  bus.on('ui:quit', () => { game.save.write(); bus.emit('game:quit'); showTitle(); });
  bus.on('ui:sound', (e) => { if (e && e.name) audio.play(e.name); });
  bus.on('ui:setting', (e) => {
    if (!e || !e.key) return;
    game.settings[e.key] = e.value;
    if (e.key === 'quality') applyQuality(e.value);
    else if (e.key === 'sensitivity') rig.sensitivity = +e.value || 1;
    else if (e.key === 'invertY') rig.invertY = !!e.value;
    else audio.setVolume({ master: game.settings.master, music: game.settings.music, sfx: game.settings.sfx });
    saveSettings();
  });

  // ---------------------------------------------------------------- one-shot keys
  let radioStation = null;
  input.onFirstGesture(() => audio.unlock());
  input.onAction((code) => {
    if (game.state !== 'playing') return;
    switch (code) {
      case 'Escape': case 'KeyP': pause(); break;
      case 'KeyF': if (player.state === 'driving') player.exitVehicle(); else if (player.state === 'foot') player.enterNearest(); break;
      case 'KeyE': bus.emit('input:interact'); break;
      case 'Tab': bus.emit('input:phone'); break;
      case 'KeyM': ui.toggleMap(); break;
      case 'KeyC': rig.cycle(); break;
      case 'KeyH': if (player.vehicle) { player.vehicle.horn(); bus.emit('player:horn', { vehicle: player.vehicle }); } break;
      case 'KeyR': if (player.vehicle) nextRadio(); break;
      default: break;
    }
  });
  // Radio: music from the first time you sit in a car; after that it remembers your station — or that you turned it off.
  const stationInfo = () => { const c = audio.radio.current; const st = c && typeof c === 'object' ? c : (audio.radio.stations || []).find((q) => q.id === c) || null; return st ? { id: st.id, name: st.name, genre: st.genre } : null; };
  function showStation() { const st = stationInfo(); radioStation = st ? { name: st.name, genre: st.genre } : null; ui.radioChanged(radioStation); }
  function nextRadio() {
    audio.radio.next();
    const st = stationInfo();
    game.settings.radio = st ? st.id : null;          // null = switched off on purpose
    saveSettings(); showStation();
  }
  function radioOn() {
    let want = game.settings.radio;
    const stations = audio.radio.stations || [];
    if (want === undefined) want = stations.some((q) => q.id === 'pawpaw') ? 'pawpaw' : stations[0] ? stations[0].id : null;
    else if (want !== null && !stations.some((q) => q.id === want)) want = stations[0] ? stations[0].id : null;
    audio.radio.tune(want);
    showStation();
  }
  function radioOff() { audio.radio.tune(null); radioStation = null; ui.radioChanged(null); }

  // ---------------------------------------------------------------- audio + feedback wiring
  bus.on('player:enter-vehicle', ({ vehicle }) => {
    vehicle._eng = false;
    audio.engine.start(vehicle.id, vehicle.type);
    rig.lastManual = -10;
    radioOn();
  });
  bus.on('player:exit-vehicle', ({ vehicle }) => { audio.engine.stop(vehicle.id); audio.skid(0); radioOff(); });
  bus.on('vehicle:crash', ({ vehicle, speed, x, z }) => {
    const mine = vehicle === player.vehicle;
    audio.play(speed > 9 ? 'crash-heavy' : 'crash-light', { x, z, volume: clamp(speed / 14, 0.3, 1) });
    if (mine) rig.shake(clamp(speed / 22, 0.12, 0.8));
    if (game.fx && speed > 6) game.fx.burst(x, vehicle.pos.y + 0.6, z, 0xf7c531, 8, 4);
  });
  bus.on('vehicle:land', ({ vehicle, speed }) => {
    if (vehicle === player.vehicle) rig.shake(clamp(speed / 26, 0.1, 0.6));
    audio.play('land', { x: vehicle.pos.x, z: vehicle.pos.z, volume: clamp(speed / 12, 0.3, 1), rate: 0.7 });
    for (let i = 0; i < 6; i++) game.fx.puff(vehicle.pos.x + (Math.random() - 0.5) * 2, vehicle.pos.y + 0.2, vehicle.pos.z + (Math.random() - 0.5) * 2, 0xd9dadb, 0.35, 1.2);
  });

  // falling in the sea: splash, fade, back on shore
  const fadeEl = document.getElementById('fade');
  let respawning = false;
  function dunk(x, z, vehicle) {
    if (respawning) return;
    respawning = true;
    audio.play('splash', { x, z });
    game.fx.splash(x, z);
    if (fadeEl) fadeEl.style.opacity = '1';
    setTimeout(() => {
      const safe = vehicle ? world.nearestRoad(x, z) : world.safePointNear(player.lastSafe().x, player.lastSafe().z);
      if (vehicle) {
        vehicle.sunk = false;
        vehicle.teleport(safe.x, safe.z, safe.heading);
        vehicle.damage(18);
        if (player.vehicle === vehicle) { player.pos.copy(vehicle.pos); rig.lookBehind(vehicle.heading); }
      } else { player.teleport(safe.x, safe.z, safe.heading); rig.lookBehind(safe.heading); }
      rig.snap();
      bus.emit('player:respawn', { x: safe.x, z: safe.z });
      ui.toast(vehicle ? 'Fished out — mind the edge' : 'Back on dry land', { kind: 'info' });
      if (fadeEl) fadeEl.style.opacity = '0';
      respawning = false;
    }, 620);
  }
  bus.on('player:splash', ({ x, z }) => { if (game.state === 'playing' && player.state === 'foot') dunk(x, z, null); });
  bus.on('vehicle:splash', ({ vehicle }) => {
    if (vehicle === player.vehicle) dunk(vehicle.pos.x, vehicle.pos.z, vehicle);
    else {
      game.fx.splash(vehicle.pos.x, vehicle.pos.z); audio.play('splash', { x: vehicle.pos.x, z: vehicle.pos.z });
      if (!vehicle.driver && !vehicle.ai) setTimeout(() => { const r = world.nearestRoad(vehicle.pos.x, vehicle.pos.z); vehicle.sunk = false; vehicle.teleport(r.x, r.z, r.heading); }, 900);
      else vehicle.sunk = false;
    }
  });

  // ---------------------------------------------------------------- per-frame helpers
  let lastDistrict = null, lastStreet = '', districtT = 0, ambienceT = 0;
  const uiState = { money: 0, heat: 0, speed: null, vehicleName: null, district: '', street: '', clock: 0, objective: null, timer: null, progress: null, prompt: null, player: { x: 0, z: 0, heading: 0 }, blips: [], route: null, radio: null };
  const focus = new THREE.Vector3(), camDir = new THREE.Vector3();

  function updateEnvironment(dt, frameT) {
    if (game.state === 'playing') time.hours = (time.hours + dt * time.rate) % 24;
    const hr = Math.floor(time.hours);
    if (hr !== time.lastHour) { time.lastHour = hr; bus.emit('time:hour', { hour: hr }); }
    // the shadow frustum follows the player (pushed a little towards where the camera looks)
    rig.camera.getWorldDirection(camDir);
    const ahead = game.state === 'playing' || game.state === 'paused' ? game.quality.shadowRange * 0.45 : 0;
    const base = game.state === 'title' ? rig.camera.position : player.group.position;
    const px = player.vehicle ? player.vehicle.group.position.x : base.x, pz = player.vehicle ? player.vehicle.group.position.z : base.z;
    if (game.state === 'title') focus.set(-20, rig.camera.position.y, -20);
    else focus.set(px + camDir.x * ahead, rig.camera.position.y, pz + camDir.z * ahead);
    env.update(time.hours, frameT, focus);
    const st = env.state;
    time.night = st.night;
    renderer.toneMappingExposure = (st.exposure || 1) * (1 + st.night * 0.2);
    nightFill.intensity = st.night * 0.9;
    const v = player.vehicle;
    lantern.intensity = st.night * (v ? 5 : 13);
    lantern.position.set(px, (v ? v.group.position.y : player.group.position.y) + 2.7, pz);
    if (v && st.night > 0.3) {
      const sh = Math.sin(v.heading), ch = Math.cos(v.heading);
      headlight.intensity = 420 * Math.min(1, (st.night - 0.3) * 4);
      headlight.position.set(px + sh * (v.half.l - 0.2), v.group.position.y + 0.85, pz + ch * (v.half.l - 0.2));
      headlight.target.position.set(px + sh * 26, v.group.position.y - 0.6, pz + ch * 26);
    } else headlight.intensity = 0;
    scene.fog.color.copy(st.fogColor);
    const dd = world.drawDistance;
    scene.fog.near = dd * 0.42; scene.fog.far = dd * 1.08;
    if (Math.abs(st.night - lastNightSent) > 0.015) { lastNightSent = st.night; M.setNight(st.night); }
    const isNight = st.night > 0.5;
    if (isNight !== time.wasNight) { time.wasNight = isNight; bus.emit('time:night', { night: isNight }); }
    // ocean sits outside the far-plane culling the environment does on its own
  }

  function updateHud(dt) {
    const v = player.vehicle;
    const px = player.pos.x, pz = player.pos.z;
    districtT -= dt;
    if (districtT <= 0) {
      districtT = 0.35;
      const id = world.districtAt(px, pz);
      if (id !== lastDistrict) {
        const from = lastDistrict; lastDistrict = id;
        const name = world.districtName(id);
        uiState.district = name;
        bus.emit('player:district', { id, name, from });
        if (from && game.state === 'playing' && !quietBanners) { const d = world.districts.find((q) => q.id === id); ui.banner({ kind: 'district', title: name, subtitle: d ? d.blurb : '' }); }
      }
      const street = world.streetAt(px, pz);
      if (street !== lastStreet) { lastStreet = street; uiState.street = street; bus.emit('player:street', { name: street }); }
    }
    uiState.money = game.money; uiState.heat = game.heat ? +game.heat.level || 0 : 0;
    uiState.speed = v ? Math.abs(v.speed) * 3.6 : null;
    uiState.vehicleName = v ? v.label : null;
    uiState.clock = time.hours;
    const hs = game.hud.state;
    uiState.objective = hs.objective; uiState.timer = hs.timer; uiState.progress = hs.progress;
    // contextual prompt (systems can override through game.hud.prompt)
    let prompt = hs.prompt;
    if (!prompt && game.state === 'playing' && !ui.blocking) {
      if (player.state === 'foot') { const nv = player.nearestVehicle(); if (nv) prompt = { key: 'F', label: nv.driver ? `Take the ${nv.label}` : `Drive ${nv.label}` }; }
      else if (player.state === 'driving' && Math.abs(v.speed) < 1.5 && game.elapsed - enterT < 6) prompt = { key: 'F', label: 'Get out' };
    }
    uiState.prompt = prompt;
    uiState.player.x = v ? v.group.position.x : player.group.position.x; uiState.player.z = v ? v.group.position.z : player.group.position.z;
    uiState.player.heading = v ? v.heading : player.heading;
    uiState.blips.length = 0; game.markers.collectBlips(uiState.blips);
    uiState.route = game.gps.route;
    uiState.radio = radioStation;
    ui.update(uiState);
  }
  let enterT = -100;
  bus.on('player:enter-vehicle', () => { enterT = game.elapsed; });

  function updateAudio(dt) {
    const v = player.vehicle;
    const lx = v ? v.pos.x : player.pos.x, lz = v ? v.pos.z : player.pos.z;
    audio.listener(lx, lz, rig.yaw);
    if (v) { audio.engine.update(v.id, { rpm: v.rpm, throttle: Math.abs(v.controls.throttle), x: v.pos.x, z: v.pos.z, isPlayer: true }); audio.skid(v.airborne ? 0 : Math.max(v.slip, v.spin > 0.25 ? 0.5 : 0)); }
    // AI-driven cars nearby get an engine note too (the audio module keeps only the closest few audible)
    for (const o of vehicles.list) {
      if (o === v || !o.ai || (o.tags && o.tags.engineAudio === false)) { if (o._eng && o !== v) { o._eng = false; audio.engine.stop(o.id); } continue; }
      const d2 = (o.pos.x - lx) * (o.pos.x - lx) + (o.pos.z - lz) * (o.pos.z - lz);
      if (d2 < 70 * 70) {
        if (!o._eng) { o._eng = true; audio.engine.start(o.id, o.type); }
        audio.engine.update(o.id, { rpm: o.rpm, throttle: Math.abs(o.controls.throttle), x: o.pos.x, z: o.pos.z, isPlayer: false });
      } else if (o._eng && d2 > 85 * 85) { o._eng = false; audio.engine.stop(o.id); }
    }
    ambienceT -= dt;
    if (ambienceT <= 0) {
      ambienceT = 0.5;
      const nearWater = clamp(1 - world.terrain.landDist(lx, lz) / 90, 0, 1);
      audio.ambience({ district: lastDistrict || 'strand', night: time.night, nearWater, traffic: clamp(vehicles.list.filter((o) => o.ai && Math.hypot(o.pos.x - lx, o.pos.z - lz) < 80).length / 8, 0, 1) });
    }
    audio.update(dt);
  }

  // ---------------------------------------------------------------- main loop
  const perf = { frames: [], ms: [], calls: 0, tris: 0, last: performance.now() };
  let acc = 0, raf = 0, frameT = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const rawDt = (now - perf.last) / 1000; perf.last = now;
    const dt = Math.min(rawDt, 0.1);
    const t0 = performance.now();
    adaptResolution(rawDt);
    frameT += dt; game.frame++;
    const look = input.consumeLook();
    let alpha = 1;

    if (game.state === 'playing') {
      game.elapsed += dt;
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 5) {
        player.update(STEP);
        vehicles.update(STEP);
        runSystems('update', STEP);
        acc -= STEP; steps++;
      }
      if (steps === 5) acc = 0;
      alpha = acc / STEP;
      autosaveT += dt;
      if (autosaveT > 20) { autosaveT = 0; game.save.write(); }
    } else acc = 0;

    if (game.state === 'playing' || game.state === 'paused') {
      const fdt = game.state === 'paused' ? 0 : dt;
      vehicles.visuals(frameT, fdt, alpha, time.night, rig.camera.position);
      player.visuals(frameT, fdt, alpha);
      vehicles.updateBystanders(frameT, fdt);
      if (game.state === 'playing') runSystems('lateUpdate', dt);
      rig.update(fdt || 0.0001, ui.blocking ? null : look);
      game.markers.update(frameT, fdt, rig.camera.position);
      game.gps.update(frameT, fdt);
    } else if (game.state === 'creator') {
      vehicles.visuals(frameT, dt, 1, time.night, rig.camera.position);
      player.visuals(frameT, dt, 1);
      if (creatorMode === 'new' && Math.floor(frameT / 7) % 2 === 0 && frameT % 7 < 0.05) player.emote('wave', 1.8);
      rig.updateCreator(dt, look, player.group.position);
    } else {
      vehicles.visuals(frameT, dt, 1, time.night, rig.camera.position);
      rig.updateFlyover(dt);
    }

    updateEnvironment(game.state === 'paused' ? 0 : dt, frameT);
    world.update(frameT, game.state === 'paused' ? 0 : dt, rig.camera.position);
    game.fx.update(game.state === 'paused' ? 0 : dt, rig.camera, game.viewport.h, time.night);
    if (game.state === 'playing' || game.state === 'paused') updateHud(dt);
    updateAudio(dt);

    renderer.info.reset();
    renderer.render(scene, rig.camera);
    perf.calls = renderer.info.render.calls; perf.tris = renderer.info.render.triangles;
    perf.frames.push(rawDt); perf.ms.push(performance.now() - t0);
    if (perf.frames.length > 240) { perf.frames.shift(); perf.ms.shift(); }
  }

  // ---------------------------------------------------------------- wave-2 systems
  built = true;
  try {
    const mod = await import(new URL('../systems/index.js', import.meta.url).href);
    if (mod && typeof mod.default === 'function') await mod.default(game);
  } catch (err) {
    // a missing file is fine (the game simply has no wave-2 systems); anything else is worth a warning
    if (!/Failed to fetch dynamically imported module|error loading dynamically imported module|404/i.test(String(err && err.message))) console.warn('[systems] src/systems/index.js failed:', err);
  }
  for (const s of systems) if (typeof s.init === 'function' && !s._inited) { s._inited = true; try { s.init(game); } catch (err) { console.error(`[systems] ${s.name || '?'} init failed`, err); } }

  // ---------------------------------------------------------------- go
  game.showTitle = showTitle; game.showCreator = showCreator; game.startPlaying = startPlaying; game.pause = pause; game.resume = resume;
  game.applyQuality = applyQuality; game.perf = perf;
  game.stats = () => {
    const n = perf.frames.length || 1;
    const avg = perf.frames.reduce((a, b) => a + b, 0) / n, ms = perf.ms.reduce((a, b) => a + b, 0) / n;
    const sorted = perf.frames.slice().sort((a, b) => a - b);
    return { fps: +(1 / avg).toFixed(1), frameMs: +ms.toFixed(2), worstMs: +((sorted[Math.floor(n * 0.99)] || 0) * 1000).toFixed(1), drawCalls: perf.calls, triangles: perf.tris, vehicles: vehicles.list.length, state: game.state };
  };
  game.resetStats = () => { perf.frames.length = 0; perf.ms.length = 0; };
  env.update(time.hours, 0, rig.camera.position);
  M.setNight(env.state.night);
  showTitle();
  onProgress(1, 'Ready');
  raf = requestAnimationFrame((t) => { perf.last = t; frame(t); });
  return game;
}

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
