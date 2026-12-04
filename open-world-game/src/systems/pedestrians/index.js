// Marlow Bay — PEDESTRIANS (wave 2). Installs `game.peds` and the people of the city.
//
// ── Contract ─────────────────────────────────────────────────────────────────────────────────
// game.peds = {
//   density,                                    // 0..1, settable — how busy the pavements are
//   list,                                       // live pedestrians (ambient + scripted)
//   spawn({ x, z, appearance, behaviour, heading }),   // behaviour: 'walk' | 'stand' | 'wait'  → ped (never auto-despawned)
//   nearest(x, z, radius = 12),                 // → ped | null
//   countNear(x, z, radius = 30),               // → number of people who could see something happen there (line of sight)
// }
// ped = { id, group, pos: Vector3, heading, state, appearance, goTo(x, z, { run, speed, heading }?), emote(state, seconds),
//         remove(), onArrive, face(x, z), vel: { x, z }, speed, behaviour, role, scripted }
//   · ped.group is a stable wrapper Group (the detailed / crowd bodies are swapped inside it). If someone re-parents
//     it (e.g. seats it in a vehicle) the system leaves that ped alone until it is back under the pedestrians root.
//   · 'stand' and 'wait' people stay put until goTo() (and walk back to their mark if a car makes them jump);
//     a 'wait' person hails the player when they come near.
//   · goTo() routes along pavements and crosswalks; ped.onArrive(ped) fires on arrival ('ped:arrived' on the bus too).
//   · emote() takes any character state plus 'fist' (shake a fist) and 'ground' (sit on the ground).
//   · ped.state: idle · walk · run · wait-cross · cross · talk · sit · wait · chat · dodge · tumble · down · getting-up ·
//                cower · flinch · sidestep · emote · gesture
// Extras: game.peds.clear(), .repopulate(), .enabled, .stats(), .witnesses(x, z, radius) → ped[]
//
// ── How the crowd is kept honest ─────────────────────────────────────────────────────────────
// · Nobody appears in view: people are added far down the street being looked along (they walk into the scene), round
//   corners, close behind the camera, or by stepping out of a front door; they leave when unseen, or by going indoors.
// · All work happens once per rendered frame (lateUpdate): near people every frame, far ones every 2nd / 4th frame
//   with the accumulated time; animation at a rate that suits their size on screen. Measured ≈ 0.2–0.3 ms per frame
//   with ~57 people (see pedsDebug.stats().perf).
// · A ped's animation always follows its measured ground speed, so no sliding and no walking on the spot.
//
// ── Bus ──────────────────────────────────────────────────────────────────────────────────────
// emits   'ped:hit'    { ped, vehicle, speed, x, z }           a vehicle knocked someone over (they get up; PG)
//         'ped:scared' { ped, x, z, vehicle?, reason }         reason: 'near-miss' | 'crash'
//         'ped:nudged' { ped, vehicle, speed, x, z }           pushed by a crawling car (no tumble)
//         'ped:arrived' { ped, x, z, reached, target }
// listens 'vehicle:driver-ejected' (the driver becomes a pedestrian who rants at the car, then storms off),
//         'player:horn' / 'vehicle:horn', 'vehicle:crash', 'game:quit'
//
// Test hooks: window.__game.pedsDebug — see the bottom of this file.
import * as THREE from 'three';
import { createWalkNet } from './walknet.js';
import { Ped } from './ped.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length) % arr.length];
const TAU = Math.PI * 2;

// how lively each district is through the day: [03:00, 07:30, 13:00, 18:00, 21:00]
const HK = [3, 7.5, 13, 18, 21];
const DISTRICT_LIFE = {
  downtown: [0.2, 0.9, 1, 0.85, 0.5], oldtown: [0.4, 0.7, 0.95, 1, 0.9], strand: [0.48, 0.6, 1, 1, 0.85],
  heights: [0.06, 0.5, 0.42, 0.5, 0.2], docks: [0.1, 0.7, 0.7, 0.45, 0.16], park: [0.04, 0.8, 0.8, 0.8, 0.14], point: [0.04, 0.1, 0.15, 0.2, 0.08],
};
const DAY_CURVE = [[0, 0.3], [4.5, 0.28], [6.5, 0.6], [8.5, 0.9], [11, 1], [19.5, 1], [21, 0.8], [22.5, 0.5], [24, 0.3]];

export default function install(game) {
  const { world, M, bus } = game;
  const net = createWalkNet(game);
  const colliders = world.colliders, layout = world.layout;
  const root = new THREE.Group(); root.name = 'pedestrians';
  game.scene.add(root);

  const list = [];
  const counters = { spawned: 0, removed: 0, hits: 0, dodges: 0, nudges: 0, crossings: 0, crossGiveUps: 0, chats: 0, waves: 0, sidesteps: 0, unstuck: 0, cowers: 0, ejected: 0, popIns: 0, doors: 0, wentIn: 0 };
  let density = 0.92, enabled = true, frame = 0, burst = true, lastPX = null, lastPZ = 0, crashCool = 0;
  const playerAgent = { pos: game.player.pos, vx: 0, vz: 0, isPlayer: true };
  const C = {
    game, M, world, net, t: 0, night: 0, hour: 12, veh: [], agents: [], counters, waveGlobal: 4,
    player: { x: 0, z: 0, vx: 0, vz: 0, speed: 0, near: false, vehicle: null, dist(x, z) { return Math.hypot(this.x - x, this.z - z); } },
    cam: { x: 0, z: 0, fx: 0, fz: 1, cos: 0.6 },
    removePed, freeAt,
    chatChance: (d) => (d === 'oldtown' ? 0.5 : d === 'strand' ? 0.45 : d === 'downtown' ? 0.24 : 0.32),
    /** how inviting a kind of spot is right now (0 = nobody goes there) */
    spotOpen: (k) => { const night = C.night > 0.5; return k === 'bench' ? (night ? 0.3 : 0.8) : k === 'bus' ? (night ? 0.3 : 0.9) : k === 'pier' ? (night ? 0.5 : 1) : k === 'beach' ? (night ? 0.05 : 1) : k === 'kiosk' ? (night ? 0.25 : 1) : k === 'view' ? (night ? 0.3 : 0.8) : night ? 0.08 : 0.9; },
  };

  // ------------------------------------------------------------------ helpers
  function freeAt(x, z, r, y, ped) {
    if (!colliders.isFree(x, z, r, y, 1.7)) return false;
    const near = ped.near;
    for (let i = 0; i < near.length; i++) {
      const V = near[i], dx = x - V.x, dz = z - V.z;
      const lx = dx * V.c - dz * V.s, lz = dx * V.s + dz * V.c;
      if (lx < V.hw + r && lx > -V.hw - r && lz < V.hl + r && lz > -V.hl - r) return false;
    }
    return true;
  }
  const interp = (keys, h) => { for (let i = 1; i < keys.length; i++) if (h <= keys[i][0]) { const a = keys[i - 1], b = keys[i]; return lerp(a[1], b[1], (h - a[0]) / (b[0] - a[0])); } return keys[keys.length - 1][1]; };
  function districtLife(d) {
    const arr = DISTRICT_LIFE[d] || DISTRICT_LIFE.downtown, h = C.hour;
    for (let i = 0; i < HK.length; i++) {
      const h0 = HK[i], h1 = i + 1 < HK.length ? HK[i + 1] : HK[0] + 24, hh = h < HK[0] ? h + 24 : h;
      if (hh >= h0 && hh <= h1) return lerp(arr[i], arr[(i + 1) % HK.length], (hh - h0) / (h1 - h0));
    }
    return arr[2];
  }
  const qualityFactor = () => (game.settings.quality === 'low' ? 0.62 : game.settings.quality === 'medium' ? 0.85 : 1);
  // 45–60 people around the player by day in the busy districts (scaled by density and the quality setting), thinning
  // out in the quiet ones and at night
  let areaLife = 1;
  const targetCount = () => Math.round(62 * clamp(density, 0, 1) * qualityFactor() * interp(DAY_CURVE, C.hour) * (0.4 + 0.6 * areaLife));
  const farReveal = () => (game.settings.quality === 'low' ? 98 : game.settings.quality === 'medium' ? 108 : 118);

  const occluder = (c) => !c.soft && c.y1 > 5 && c.y1 - c.y0 > 4.5 && (c.tag === 'building' || c.tag === 'landmark');
  const inCone = (x, z) => { const dx = x - C.cam.x, dz = z - C.cam.z, d = Math.hypot(dx, dz); return d < 2.5 || (dx * C.cam.fx + dz * C.cam.fz) / d > C.cam.cos; };
  /** could the player see someone appear at (x, z)? */
  function hidden(x, z) {
    const cx = C.cam.x, cz = C.cam.z, dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d < 20) return false;
    if ((dx * C.cam.fx + dz * C.cam.fz) / d <= C.cam.cos) return true;
    if (d > farReveal()) return true;
    const px = -dz / d * 0.7, pz = dx / d * 0.7;
    return !colliders.lineOfSight(cx, cz, x, z, occluder) && !colliders.lineOfSight(cx, cz, x + px, z + pz, occluder) && !colliders.lineOfSight(cx, cz, x - px, z - pz, occluder);
  }
  function crowdAt(x, z, r) { let n = 0; const r2 = r * r; for (let i = 0; i < list.length; i++) { const p = list[i].pos; if ((p.x - x) ** 2 + (p.z - z) ** 2 < r2) n++; } return n; }

  // ------------------------------------------------------------------ looks
  const O = M.APPEARANCE_OPTIONS || {};
  const has = (k, v) => Array.isArray(O[k]) && O[k].includes(v);
  function dress(a, k, choices) { const v = pick(choices); if (has(k, v)) a[k] = v; }
  function makeLook(kind) {
    const a = M.randomAppearance();
    switch (kind) {
      case 'beach':
        dress(a, 'bottom', ['shorts', 'shorts', 'skirt', 'shorts']); dress(a, 'top', ['tank', 'tee', 'crop', 'tank', 'vest']);
        dress(a, 'shoes', ['sandals', 'sandals', 'barefoot', 'barefoot']); dress(a, 'hat', ['none', 'none', 'sunhat', 'bucket', 'cap', 'sunhat']);
        if (Math.random() < 0.5) dress(a, 'glasses', ['shades', 'wrap']); dress(a, 'extra', ['none', 'none', 'none', 'chain', 'earrings']);
        a.topColor = pick(['#F6EFE2', '#EF6F57', '#19A7A8', '#F7C531', '#E3A53A', '#2757C9']); a.bottomColor = pick(['#EAD9A8', '#F6EFE2', '#C9573A', '#2F4B7C', '#1F7A55', '#6B3E75']);
        break;
      case 'jogger':
        dress(a, 'bottom', ['shorts', 'joggers', 'shorts']); dress(a, 'top', ['tank', 'tee', 'tee', 'crop']); dress(a, 'shoes', ['sneakers']);
        dress(a, 'hat', ['none', 'none', 'cap', 'bandana']); dress(a, 'extra', ['headphones', 'none', 'none']); dress(a, 'glasses', ['none', 'none', 'wrap']);
        a.topColor = pick(['#EF6F57', '#19A7A8', '#F7C531', '#F6EFE2', '#2757C9']); a.shoeColor = pick(['#F6EFE2', '#EF6F57', '#F7C531', '#19A7A8']);
        if (['long', 'locs', 'braids', 'curls'].includes(a.hairStyle) && Math.random() < 0.6) dress(a, 'hairStyle', ['ponytail', 'bun', 'puffs']);
        break;
      case 'docker':
        dress(a, 'top', ['vest', 'vest', 'tee', 'shirt']); dress(a, 'bottom', ['cargo', 'cargo', 'jeans']); dress(a, 'shoes', ['boots']);
        dress(a, 'hat', ['helmet', 'helmet', 'helmet', 'beanie', 'cap']); dress(a, 'extra', ['none']); dress(a, 'glasses', ['none', 'none', 'wrap']);
        a.topColor = pick(['#F7C531', '#F7C531', '#EF6F57', '#E3A53A']); a.bottomColor = pick(['#3B4048', '#2F4B7C', '#6E4526', '#111C36']);
        a.hatColor = pick(['#F7C531', '#F6EFE2', '#EF6F57', '#F7C531']); a.shoeColor = pick(['#3B4048', '#6E4526']);
        break;
      case 'office':
        dress(a, 'top', ['shirt', 'shirt', 'jacket', 'jacket', 'vest']); dress(a, 'bottom', ['jeans', 'wide', 'skirt', 'jeans', 'cargo']); dress(a, 'shoes', ['loafers', 'loafers', 'boots', 'sneakers']);
        dress(a, 'hat', ['none', 'none', 'none', 'fedora']); dress(a, 'extra', ['none', 'crossbody', 'crossbody', 'backpack', 'scarf']);
        a.topColor = pick(['#F6EFE2', '#2757C9', '#0B5F74', '#111C36', '#3B4048', '#6B3E75', '#C9573A']); a.bottomColor = pick(['#111C36', '#3B4048', '#2F4B7C', '#C7BFAE', '#6E4526']);
        break;
      case 'elder':
        a.hairColor = pick(['#8E8E93', '#EDE7DC', '#EDE7DC', '#8E8E93']); dress(a, 'hat', ['none', 'fedora', 'sunhat', 'none', 'bucket']);
        dress(a, 'top', ['shirt', 'shirt', 'vest', 'jacket']); dress(a, 'bottom', ['wide', 'jeans', 'skirt', 'cargo']); dress(a, 'shoes', ['loafers', 'sandals', 'loafers']);
        if (Math.random() < 0.6) dress(a, 'glasses', ['round', 'square']); if (a.facialHair !== 'none' && Math.random() < 0.5) dress(a, 'facialHair', ['moustache', 'beard']);
        if (['mohawk', 'quiff', 'puffs'].includes(a.hairStyle)) dress(a, 'hairStyle', ['crop', 'bun', 'bob', 'bald', 'fade']);
        break;
      default: break;
    }
    if (a.hairStyle === 'headwrap') a.hat = 'none';
    return a;
  }

  // ------------------------------------------------------------------ create / remove
  /** test metric: did someone just appear in plain view at a distance where it would be noticed? */
  function notePop(x, z, isBurst) {
    if (isBurst) return;
    const d = Math.hypot(x - C.cam.x, z - C.cam.z);
    if (d < farReveal() - 12 && inCone(x, z) && colliders.lineOfSight(C.cam.x, C.cam.z, x, z, occluder)) counters.popIns++;
  }
  function createPed(o) {
    const ped = new Ped(C, o);
    root.add(ped.group);
    list.push(ped);
    counters.spawned++;
    return ped;
  }
  function removePed(ped) {
    if (!ped || ped.removed) return;
    ped.removed = true;
    ped.leaveSpot(); ped.endChat();
    const i = list.indexOf(ped); if (i >= 0) list.splice(i, 1);
    ped.group.removeFromParent();
    ped.dispose();
    counters.removed++;
  }

  function spawnWalkerOnEdge(e, s, isBurst) {
    net.survey(e);
    const d = e.district, day = C.night < 0.5;
    const off = lerp(e.lo, e.hi, Math.random());
    const x = e.ax + e.ux * s + e.nx * off, z = e.az + e.uz * s + e.nz * off;
    const y = world.heightAt(x, z, lerp(e.y0, e.y1, s / e.len) + 0.5);
    if (!placeOK(x, z, y, isBurst)) return 0;
    const seen = inCone(x, z);
    // who is this?
    const r = Math.random();
    let look = 'any', role = 'walker', cruise = rand(1.2, 1.6);
    if (e.kind === 'path' && d === 'park' && day && r < 0.5) { look = 'jogger'; role = 'jogger'; cruise = rand(2.9, 3.6); }
    else if (d === 'docks' && r < 0.62) { look = 'docker'; cruise = rand(1.25, 1.55); }
    else if ((e.blockKind === 'boardwalk' || e.kind === 'pier') && r < 0.6) { look = 'beach'; cruise = rand(1.02, 1.4); if (day && e.blockKind === 'boardwalk' && r < 0.34 && kindCount.beach < targetCount() * 0.4) role = 'beach'; }
    else if (r > 0.88) { look = 'elder'; cruise = rand(0.88, 1.1); }
    else if (d === 'downtown') { if (r < 0.45) look = 'office'; cruise = rand(1.4, 1.82); }
    else if (d === 'oldtown' || d === 'strand') cruise = rand(1.1, 1.5);
    // a pair having a chat, tucked to the building side of the pavement
    const pairChance = role === 'walker' && look !== 'elder' && look !== 'jogger' ? (d === 'oldtown' || d === 'strand' ? 0.17 : d === 'heights' ? 0.06 : 0.11) : 0;
    if (Math.random() < pairChance && e.hi - e.lo > 1.2 && !e.crossing) {
      const o2 = e.hi - rand(0.05, 0.3) > e.lo ? e.hi - rand(0.05, 0.3) : e.hi, gap = rand(0.88, 1.02);
      const ax = e.ax + e.ux * s + e.nx * o2, az = e.az + e.uz * s + e.nz * o2, bx = ax + e.ux * gap, bz = az + e.uz * gap;
      if (placeOK(ax, az, y, isBurst) && placeOK(bx, bz, y, isBurst) && s + gap < e.len) {
        const h = Math.atan2(e.ux, e.uz), dur = rand(14, 46);
        const A = createPed({ x: ax, z: az, y, heading: h, appearance: makeLook(look), role: 'walker', cruise });
        const B = createPed({ x: bx, z: bz, y, heading: h + Math.PI, appearance: makeLook(Math.random() < 0.5 ? look : 'any'), role: 'walker', cruise: rand(1.15, 1.55) });
        for (const p of [A, B]) { p.startLinger(dur + rand(0, 0.6), 'talk', p.heading); p.task.social = true; p.chatCool = dur + rand(30, 60); p.fade = seen && !isBurst ? 0 : 1; }
        notePop(ax, az, isBurst);
        return 2;
      }
    }
    // most people who appear out of sight are on their way towards where the player is
    const towardB = Math.hypot(e.bx - C.player.x, e.bz - C.player.z) < Math.hypot(e.ax - C.player.x, e.az - C.player.z);
    const goB = Math.random() < 0.72 ? towardB : !towardB;
    const p = createPed({ x, z, y, heading: Math.atan2(e.ux, e.uz) + (goB ? 0 : Math.PI), appearance: makeLook(look), role, cruise });
    p.fade = seen && !isBurst ? 0 : 1;
    notePop(x, z, isBurst);
    p.plan();
    return 1;
  }
  function placeOK(x, z, y, isBurst) {
    const pd = C.player.dist(x, z);
    if (pd < (isBurst ? 5 : 20)) return false;
    if (net.onRoad(x, z) || (world.isWater(x, z) && y < world.seaLevel + 0.3)) return false;
    if (!colliders.isFree(x, z, 0.42, y, 1.7)) return false;
    if (!isBurst && !hidden(x, z)) return false;
    if (crowdAt(x, z, 4.5) >= 2) return false;
    for (let i = 0; i < C.veh.length; i++) { const V = C.veh[i]; if (Math.abs(V.x - x) < V.bound + 0.6 && Math.abs(V.z - z) < V.bound + 0.6) return false; }
    return true;
  }

  const _cand = [];
  const kindCount = { beach: 0, dock: 0, bench: 0, bus: 0, pier: 0, kiosk: 0, view: 0 };
  function spawnAtSpot(fx, fz, isBurst, radius = 0) {
    const cand = net.spotsNear(fx, fz, radius || (isBurst ? 115 : farReveal() + 25), _cand);
    if (!cand.length) return 0;
    const target = targetCount(), night = C.night > 0.5, h = C.hour;
    for (let tries = 0; tries < 5; tries++) {
      let s = cand[Math.floor(Math.random() * cand.length)];
      if (isBurst) {
        // when the streets fill at a cut, the places right around the player fill first
        for (let k = 0; k < 3; k++) { const o = cand[Math.floor(Math.random() * cand.length)]; if (!o.taken && (s.taken || C.player.dist(o.x, o.z) < C.player.dist(s.x, s.z))) s = o; }
      }
      if (s.taken) continue;
      const k = s.kind;
      let w = 1, cap = 0.2;
      if (k === 'beach') { w = night ? 0.05 : h < 9 ? 0.45 : h > 19 ? 0.4 : 1; cap = 0.42; }
      else if (k === 'dock') { w = night ? 0.08 : 0.9; cap = 0.3; }
      else if (k === 'bench') { w = night ? 0.3 : 0.75; cap = 0.2; }
      else if (k === 'bus') { w = night ? 0.3 : 0.9; cap = 0.16; }
      else if (k === 'pier') { w = night ? 0.5 : 0.95; cap = 0.2; }
      else if (k === 'kiosk') { w = night ? 0.25 : 1; cap = 0.14; }
      else if (k === 'view') { w = night ? 0.3 : 0.8; cap = 0.14; }
      if (k !== 'beach' && k !== 'dock' && k !== 'pier') w *= districtLife(layout.districtAt(s.x, s.z));
      if (Math.random() > w || kindCount[k] >= Math.max(2, target * cap)) continue;
      if (C.player.dist(s.x, s.z) < (isBurst ? 4 : 20)) continue;
      if (!isBurst && !hidden(s.x, s.z)) continue;
      if (s.pose !== 'sit' && !colliders.isFree(s.x, s.z, 0.34, s.y, 1.7)) continue;
      if (crowdAt(s.x, s.z, 0.7) > 0) continue;
      const look = k === 'beach' ? 'beach' : k === 'dock' ? 'docker' : k === 'pier' && Math.random() < 0.45 ? 'beach' : Math.random() < 0.16 ? 'elder' : 'any';
      const role = k === 'beach' ? 'beach' : k === 'dock' ? 'worker' : k === 'bus' ? 'waiter' : k === 'bench' ? 'sitter' : k === 'kiosk' ? 'customer' : 'gazer';
      const p = createPed({ x: s.x, z: s.z, y: world.heightAt(s.x, s.z, s.y + 0.4), heading: s.heading, appearance: makeLook(look), role, cruise: k === 'beach' ? rand(0.95, 1.3) : rand(1.15, 1.55) });
      p.memo.pace = p.cruise;
      p.settle(s, true);
      if (k === 'dock' || k === 'kiosk') p.task.social = true;
      const seen = inCone(s.x, s.z);
      p.fade = seen && !isBurst ? 0 : 1;
      notePop(s.x, s.z, isBurst);
      return 1;
    }
    return 0;
  }

  /** someone comes out of a front door (fine in full view: they walk out through it) */
  function spawnAtDoor() {
    const doors = net.doors, pl = C.player;
    if (!doors.length) return 0;
    for (let tries = 0; tries < 6; tries++) {
      const d = doors[Math.floor(Math.random() * doors.length) % doors.length];
      const dx = d.x - pl.x, dz = d.z - pl.z;
      if (dx > 105 || dx < -105 || dz > 105 || dz < -105) continue;
      const dist = Math.hypot(dx, dz);
      if (dist < 15 || dist > 105 || C.t - d.used < 14) continue;
      let w = districtLife(d.district) * (inCone(d.x, d.z) ? 1 : 0.3);
      if (C.night > 0.5) w *= 0.6;
      if (Math.random() > w) continue;
      if (crowdAt(d.x, d.z, 3.2) > 0 || !colliders.isFree(d.x, d.z, 0.4, world.kerb, 1.7)) continue;
      let blocked = false;
      for (let i = 0; i < C.veh.length && !blocked; i++) { const V = C.veh[i]; if (Math.abs(V.x - d.x) < V.bound + 1 && Math.abs(V.z - d.z) < V.bound + 1) blocked = true; }
      if (blocked) continue;
      emergeFrom(d);
      return 1;
    }
    return 0;
  }
  function emergeFrom(d) {
    d.used = C.t;
    const r = Math.random(), dd = d.district;
    let look = 'any', cruise = rand(1.2, 1.6);
    if (dd === 'docks' && r < 0.6) look = 'docker';
    else if (r > 0.88) { look = 'elder'; cruise = rand(0.9, 1.1); }
    else if (dd === 'downtown') { if (r < 0.45) look = 'office'; cruise = rand(1.4, 1.8); }
    else if (dd === 'strand' && r < 0.4) look = 'beach';
    const p = createPed({ x: d.ix, z: d.iz, y: world.heightAt(d.x, d.z, 1), heading: d.heading, appearance: makeLook(look), role: 'walker', cruise });
    p.noCollide = true; p.fade = 1; p.fromDoor = true;
    p.startGo(d.x + d.fx * 0.5, d.z + d.fz * 0.5, { then: 'plan', band: 0.3 });
    counters.doors++;
    return p;
  }

  let nBack = 0;                                    // ambient people outside the view cone (counted every frame)
  function spawnAmbient(isBurst) {
    const pl = C.player, cam = C.cam, far = farReveal();
    if (isBurst) {
      // a cut: fill the streets round the player at once, in view is fine
      if (Math.random() < 0.42) { const n = spawnAtSpot(pl.x, pl.z, true); if (n) return n; }
      const a = Math.random() * TAU, r = lerp(5, 96, Math.pow(Math.random(), 1.45));
      const ne = net.nearestEdge(pl.x + Math.cos(a) * r, pl.z + Math.sin(a) * r, 40);
      if (!ne) return 0;
      const e = ne.e;
      let w = districtLife(e.district); if (C.night > 0.5 && !net.isLit(e)) w *= 0.3;
      if (Math.random() > w) return 0;
      return spawnWalkerOnEdge(e, clamp(ne.s + rand(-6, 6), 1.2, e.len - 1.2), true);
    }
    // Steady state. People are only ever added where the player cannot see them appear, and most of the budget goes
    // where it will be seen next: far down the view (they walk into the scene, or are already sitting there when the
    // player arrives), round a corner in front, and a few close behind for when the camera swings round.
    const target = targetCount(), backHeavy = nBack > target * (pl.speed > 1 ? 0.28 : 0.42);
    if (Math.random() < 0.26) { const n = spawnAtDoor(); if (n) return n; }
    const r0 = Math.random();
    let mode = r0 < (backHeavy ? 0.78 : 0.58) ? 0 : r0 < 0.9 || backHeavy ? 1 : 2;
    let x = 0, z = 0;
    if (mode === 0) {
      // far ahead and in plain view: down the street being driven or looked along (narrow), or anywhere in the open
      // (wide). A spot behind buildings out there would never be seen, so those are skipped.
      const half = Math.acos(clamp(cam.cos, -1, 1)) * 0.92, look = Math.atan2(cam.fx, cam.fz);
      const base = pl.speed > 3 && pl.vx * cam.fx + pl.vz * cam.fz > 0 ? Math.atan2(pl.vx, pl.vz) : look;
      let ok = false;
      for (let k = 0; k < 3 && !ok; k++) {
        const a = Math.random() < 0.6 ? base + (Math.random() + Math.random() - 1) * 0.17 : look + half * (Math.random() + Math.random() - 1);
        const rr = far + 3 + Math.random() * 34 + Math.min(40, pl.speed * 1.6);
        x = cam.x + Math.sin(a) * rr; z = cam.z + Math.cos(a) * rr;
        const ne = net.nearestEdge(x, z, 30);
        if (!ne || !inCone(ne.x, ne.z)) continue;
        if (!colliders.lineOfSight(cam.x, cam.z, ne.x, ne.z, occluder)) continue;
        x = ne.x; z = ne.z; ok = true;
      }
      if (!ok) mode = 1;
    }
    if (mode === 1) {
      // out of sight nearby — biased to where the player is heading, so the next corner has people round it
      const lead = clamp(pl.speed * 3.5, 0, 70), sp = pl.speed || 1;
      const a = Math.random() * TAU, rr = lerp(22, 92, Math.pow(Math.random(), 1.3));
      x = pl.x + (pl.vx / sp) * lead + Math.cos(a) * rr; z = pl.z + (pl.vz / sp) * lead + Math.sin(a) * rr;
      if (backHeavy && !inCone(x, z)) return 0;
    } else if (mode === 2) {
      const a = Math.atan2(-cam.fx, -cam.fz) + rand(-1.2, 1.2), rr = rand(22, 46);
      x = pl.x + Math.sin(a) * rr; z = pl.z + Math.cos(a) * rr;
    }
    if (Math.random() < 0.3) { const n = spawnAtSpot(x, z, false, 30); if (n) return n; }
    const ne = net.nearestEdge(x, z, 40);
    if (!ne) return 0;
    const e = ne.e;
    let w = districtLife(e.district); if (C.night > 0.5 && !net.isLit(e)) w *= 0.3;
    if (Math.random() > w * 1.15) return 0;
    return spawnWalkerOnEdge(e, clamp(ne.s + rand(-6, 6), 1.2, e.len - 1.2), false);
  }

  function ambientCount() { let n = 0; for (let i = 0; i < list.length; i++) if (!list[i].scripted) n++; return n; }
  function recount() { for (const k in kindCount) kindCount[k] = 0; for (let i = 0; i < list.length; i++) { const s = list[i].spot; if (s && kindCount[s.kind] !== undefined) kindCount[s.kind]++; } }

  // ------------------------------------------------------------------ public API
  function spawn(o = {}) {
    const behaviour = o.behaviour === 'stand' || o.behaviour === 'wait' ? o.behaviour : 'walk';
    let x = +o.x || 0, z = +o.z || 0;
    const y = world.heightAt(x, z, o.y !== undefined ? o.y + 0.5 : 2.5);
    const pt = { x, z }; colliders.resolveCircle(pt, 0.34, y, 1.7); x = pt.x; z = pt.z;
    const appearance = o.appearance ? { ...M.randomAppearance(), ...o.appearance } : makeLook('any');
    const ped = createPed({ x, z, y, heading: +o.heading || 0, appearance, role: 'walker', scripted: true, behaviour, full: true });
    ped.name = o.name || null;
    ped.fade = inCone(x, z) && C.player.dist(x, z) < 160 ? 0 : 1;
    if (behaviour === 'walk') ped.plan(); else ped.startHold();
    return ped;
  }
  function nearest(x, z, radius = 12) {
    let best = null, bd = radius * radius;
    for (let i = 0; i < list.length; i++) { const p = list[i]; if (p.detached) continue; const dx = p.pos.x - x, dz = p.pos.z - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = p; } }
    return best;
  }
  const sightBlock = (c) => !c.soft && c.y1 > 2.2 && c.y1 - c.y0 > 1.6;
  function witnesses(x, z, radius = 30, out = []) {
    const r2 = radius * radius;
    for (let i = 0; i < list.length; i++) {
      const p = list[i]; if (p.detached) continue;
      const dx = p.pos.x - x, dz = p.pos.z - z, d2 = dx * dx + dz * dz;
      if (d2 > r2) continue;
      if (p.react && p.react.kind === 'tumble' && p.react.phase < 3) continue;       // too busy seeing stars
      if (d2 > 36 && !colliders.lineOfSight(x, z, p.pos.x, p.pos.z, sightBlock)) continue;
      out.push(p);
    }
    return out;
  }
  const _wit = [];
  function countNear(x, z, radius = 30) { _wit.length = 0; return witnesses(x, z, radius, _wit).length; }
  function clear(all = false) { for (let i = list.length - 1; i >= 0; i--) if (all || !list[i].scripted) removePed(list[i]); }
  function repopulate() { clear(false); burst = true; }

  const api = {
    get density() { return density; }, set density(v) { density = clamp(+v || 0, 0, 1); },
    get enabled() { return enabled; }, set enabled(v) { enabled = !!v; if (!enabled) clear(false); else burst = true; },
    list, spawn, nearest, countNear, witnesses, clear, repopulate,
    stats: () => stats(),
  };
  game.peds = api;

  // ------------------------------------------------------------------ world events
  function modelOf(g) { if (g.userData && g.userData.joints) return g; for (const c of g.children) if (c.userData && c.userData.joints) return c; return g; }
  bus.on('vehicle:driver-ejected', (e) => {
    if (!e || !e.driver || e.driver === game.player) return;
    try { adoptDriver(e); } catch (err) { console.warn('[peds] could not adopt the ejected driver', err); }
  });
  function adoptDriver({ vehicle, driver, x, z }) {
    const g = driver.group || null;
    driver.adopted = true;                                       // tells the engine's bystander code to let go
    let px = x, pz = z, heading = vehicle ? vehicle.heading : 0, appearance = driver.appearance || null, body = null;
    if (g) {
      px = g.position.x; pz = g.position.z; heading = g.rotation.y;
      const m = modelOf(g);
      if (!appearance && m.userData && m.userData.appearance) appearance = m.userData.appearance;
      // it is the same person who was at the wheel: their model becomes this pedestrian's body (traffic and the
      // engine both let go of an adopted driver), with a detailed twin built when the camera is close
      if (m.userData && m.userData.joints && m.userData.mesh) body = m;
      g.removeFromParent(); g.scale.set(1, 1, 1);
    }
    const ped = createPed({ x: px, z: pz, heading, appearance: appearance ? { ...appearance } : makeLook('any'), role: 'walker', body, full: true, cruise: rand(1.3, 1.6) });
    ped.ejected = true; ped.fade = 1; ped.name = driver.name || null;
    counters.ejected++;
    // 1 — stumble clear of the door, round on the car and shake a fist
    let ax = px - vehicle.pos.x, az = pz - vehicle.pos.z; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
    ped.react = {
      kind: 'gesture', gesture: 'fist', t: 0, dur: rand(1.9, 2.5), target: vehicle, step: 1.3, dx: ax, dz: az, stumble: 0.5,
      then: (p) => {
        // 2 — back off to the nearest pavement (smartly, if that means crossing a lane)
        const ne = net.nearestEdge(p.pos.x, p.pos.z, 45);
        const rant = (q) => {
          // 3 — one more piece of their mind from the kerb, then 4 — storm off away from the car
          q.react = { kind: 'gesture', gesture: Math.random() < 0.6 ? 'fist' : 'talk', t: 0, dur: rand(1.6, 2.6), target: vehicle, step: 0, dx: 0, dz: 0, then: (r) => stormOff(r, vehicle) };
        };
        if (ne && ne.d > 1.2 && ne.d < 30) {
          const e = net.survey(ne.e), off = clamp(0.5, e.lo, e.hi);
          p.cruise = 2.0; p.hurry = net.onRoad(p.pos.x, p.pos.z) ? 2.5 : 0;
          p.startGo(ne.x + e.nx * off, ne.z + e.nz * off, { then: rant, band: 1.5 });
        } else rant(p);
      },
    };
  }
  function stormOff(p, vehicle) {
    p.cruise = rand(1.95, 2.2); p.memo.storm = 2; p.lastNode = -1; p.task = null;
    p.heading = Math.atan2(p.pos.x - vehicle.pos.x, p.pos.z - vehicle.pos.z);          // joinEdge heads the way we face
    const ne = net.nearestEdge(p.pos.x, p.pos.z, 60);
    if (ne && ne.d < 2.5) {
      // pick the end of this pavement that takes them away from the car
      const e = ne.e, da = Math.hypot(e.ax - vehicle.pos.x, e.az - vehicle.pos.z), db = Math.hypot(e.bx - vehicle.pos.x, e.bz - vehicle.pos.z);
      p.heading = Math.atan2(e.ux, e.uz) + (db >= da ? 0 : Math.PI);
      p.joinEdge(e);
    } else p.plan();
  }

  function honk(vehicle, loud) {
    if (!vehicle || !enabled) return;
    const s = Math.sin(vehicle.heading), c = Math.cos(vehicle.heading), vx = vehicle.pos.x, vz = vehicle.pos.z;
    const sp = Math.max(4, Math.hypot(vehicle.vel.x, vehicle.vel.z));
    const V = { v: vehicle, x: vx, z: vz, vx: s * sp, vz: c * sp, speed: sp, hw: vehicle.half.w, hl: vehicle.half.l, isPlayer: vehicle === game.player.vehicle };
    for (let i = 0; i < list.length; i++) {
      const p = list[i]; if (p.detached) continue;
      const dx = p.pos.x - vx, dz = p.pos.z - vz, d = Math.hypot(dx, dz);
      if (d > (loud ? 24 : 11) || Math.abs(p.pos.y - vehicle.pos.y) > 3) continue;
      const along = dx * s + dz * c, lat = s * dz - c * dx;
      const r = p.react;
      if (along > 0 && along < 15 && Math.abs(lat) < V.hw + 0.95 && !(r && (r.kind === 'tumble' || r.kind === 'dodge')) && p.dodgeCool <= 0) p.startDodge(V, 1.2, lat, true);
      else if (d > 1.5) p.flinch(vx, vz);
    }
  }
  bus.on('player:horn', (e) => honk(e && e.vehicle, true));
  bus.on('vehicle:horn', (e) => { if (e && e.vehicle && e.vehicle !== game.player.vehicle) honk(e.vehicle, false); });
  bus.on('vehicle:crash', (e) => {
    if (!e || !enabled || e.speed < 5.5 || crashCool > 0) return;
    crashCool = 0.5;
    const involved = e.vehicle === game.player.vehicle || e.other === game.player.vehicle;
    for (let i = 0; i < list.length; i++) {
      const p = list[i]; if (p.detached) continue;
      const d = Math.hypot(p.pos.x - e.x, p.pos.z - e.z);
      if (d < (involved ? 17 : 12)) {
        if (p.cower(e.x, e.z)) { counters.cowers++; bus.emit('ped:scared', { ped: p, x: p.pos.x, z: p.pos.z, vehicle: e.vehicle, reason: 'crash' }); }
      } else if (d < 34 && !p.react) { let a = (Math.atan2(e.x - p.pos.x, e.z - p.pos.z) - p.heading) % TAU; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; p.lookT = clamp(a, -1.1, 1.1); p.glanceT = 2.2; }
    }
  });
  bus.on('game:quit', () => { clear(false); burst = true; lastPX = null; });

  // ------------------------------------------------------------------ frame
  const perf = { frames: 0, lateMs: 0, lateMax: 0, updMs: 0, updCalls: 0, hist: [] };
  const vehSnap = new WeakMap(), _dir = new THREE.Vector3();
  function context(dt) {
    const pl = game.player, v = pl.vehicle, P = C.player;
    C.t += dt; C.frame = frame; C.hour = game.time.hours; C.night = game.time.night || 0;
    P.x = v ? v.pos.x : pl.pos.x; P.z = v ? v.pos.z : pl.pos.z; P.vx = v ? v.vel.x : pl.vel.x; P.vz = v ? v.vel.z : pl.vel.z;
    P.speed = Math.hypot(P.vx, P.vz); P.vehicle = v || null; P.near = pl.state === 'foot';
    playerAgent.vx = pl.vel.x; playerAgent.vz = pl.vel.z;
    const cam = game.camera.camera;
    cam.getWorldDirection(_dir);
    const l = Math.hypot(_dir.x, _dir.z);
    C.cam.x = cam.position.x; C.cam.z = cam.position.z;
    if (l > 0.05) { C.cam.fx = _dir.x / l; C.cam.fz = _dir.z / l; }
    const halfH = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect);
    C.cam.cos = Math.cos(Math.min(1.45, halfH + 0.17));
    // vehicles
    const out = C.veh; let n = 0;
    const vl = game.vehicles.list;
    for (let i = 0; i < vl.length; i++) {
      const q = vl[i], dx = q.pos.x - P.x, dz = q.pos.z - P.z;
      if (dx > 250 || dx < -250 || dz > 250 || dz < -250 || q.removed) continue;
      let V = vehSnap.get(q); if (!V) { V = {}; vehSnap.set(q, V); }
      V.v = q; V.frame = frame; V.x = q.pos.x; V.z = q.pos.z; V.y = q.pos.y; V.s = Math.sin(q.heading); V.c = Math.cos(q.heading);
      V.hw = q.half.w; V.hl = q.half.l; V.vx = q.vel.x; V.vz = q.vel.z; V.speed = Math.hypot(q.vel.x, q.vel.z); V.fwd = q.speed || 0; V.yaw = q.yawRate || 0;
      V.bound = q.bound || Math.hypot(V.hw, V.hl); V.isPlayer = q === v;
      out[n++] = V;
    }
    out.length = n;
    // everyone walkers must steer round
    const ag = C.agents; ag.length = 0;
    for (let i = 0; i < list.length; i++) if (!list[i].detached) ag.push(list[i]);
    if (P.near) ag.push(playerAgent);
  }

  const mobile = (p) => { const t = p.task, r = p.react; if (r) return r.kind === 'dodge' || r.kind === 'sidestep'; return !!t && (t.type === 'go' || (t.type === 'route' && p.xs !== 2)); };
  function separate() {
    const n = list.length, D = 0.62, D2 = D * D;
    for (let i = 0; i < n; i++) {
      const a = list[i]; if (a.detached || a.noCollide) continue;
      const ar = a.react; if (ar && ar.kind === 'tumble' && ar.phase < 2) continue;
      const ax = a.pos.x, az = a.pos.z;
      for (let j = i + 1; j < n; j++) {
        const b = list[j];
        const dx = b.pos.x - ax; if (dx > D || dx < -D) continue;
        const dz = b.pos.z - az; if (dz > D || dz < -D) continue;
        const d2 = dx * dx + dz * dz; if (d2 >= D2 || b.detached || b.noCollide) continue;
        if (Math.abs(b.pos.y - a.pos.y) > 1) continue;
        const d = Math.sqrt(d2); let nx, nz;
        if (d > 1e-3) { nx = dx / d; nz = dz / d; } else { const q = Math.random() * TAU; nx = Math.cos(q); nz = Math.sin(q); }
        let wa = mobile(a) ? 1 : 0, wb = mobile(b) ? 1 : 0; if (wa + wb === 0) wa = wb = 1;
        const push = (D - d) * 0.5 / (wa + wb);
        if (wa) a.tryMove(-nx * push * wa, -nz * push * wa);
        if (wb) b.tryMove(nx * push * wb, nz * push * wb);
      }
    }
    // the player on foot: people give way, with a small reaction if they were walked into
    const P = C.player;
    if (P.near) {
      const px = game.player.pos.x, pz = game.player.pos.z, py = game.player.pos.y;
      for (let i = 0; i < n; i++) {
        const a = list[i]; if (a.detached) continue;
        const dx = a.pos.x - px; if (dx > 0.7 || dx < -0.7) continue;
        const dz = a.pos.z - pz; if (dz > 0.7 || dz < -0.7) continue;
        const d = Math.hypot(dx, dz); if (d >= 0.66 || Math.abs(a.pos.y - py) > 1.2) continue;
        const moving = P.speed > 0.5 && (P.vx * dx + P.vz * dz) > 0;
        if (moving) a.sidestep(px, pz, P.vx, P.vz);
        if (!a.noCollide && d > 1e-3 && !(a.react && a.react.kind === 'tumble')) a.tryMove((dx / d) * (0.66 - d) * 0.5, (dz / d) * (0.66 - d) * 0.5);
      }
    }
  }

  function lateUpdate(dt) {
    if (!enabled) return;
    const t0 = performance.now();
    frame++;
    context(dt);
    if (C.waveGlobal > 0) C.waveGlobal -= dt;
    if (crashCool > 0) crashCool -= dt;
    if ((frame & 15) === 1 || burst) { const life = clamp(districtLife(layout.districtAt(C.player.x, C.player.z)), 0, 1); areaLife = burst || lastPX === null ? life : areaLife + (life - areaLife) * 0.04; }
    const P = C.player;
    // a cut (new game, teleport, respawn) → fill the streets at once, in view is fine
    if (lastPX === null || Math.hypot(P.x - lastPX, P.z - lastPZ) > 55) { if (lastPX !== null) clear(false); burst = true; }
    lastPX = P.x; lastPZ = P.z;

    // ---- population
    const target = targetCount();
    let have = ambientCount();
    if ((frame & 31) === 0) recount();
    if (burst) {
      burst = false; recount();
      for (let guard = 0; guard < 900 && have < target; guard++) { const n = spawnAmbient(true); have += n; }
      for (let i = 0; i < list.length; i++) { const p = list[i]; if (!p.scripted) { p.age = rand(0, 30); if (p.task && p.task.type === 'linger') p.task.t = rand(0, p.task.dur * 0.6); } }
    } else if (have < target) {
      const tries = Math.min(4, 1 + ((target - have) >> 3));
      for (let k = 0; k < tries; k++) { const n = spawnAmbient(false); if (n) { have += n; break; } }
    }

    separate();

    // ---- everyone
    const shadowR = (game.quality.shadowRange || 70) + 12, cam = C.cam;
    const backHeavy = nBack > target * (P.speed > 1 ? 0.28 : 0.42);
    let back = 0;
    let closestNeed = null, closestD = 1e9;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      if (p.group.parent !== root) { p.detached = true; continue; }
      if (p.detached) { p.detached = false; p.pos.x = p.group.position.x; p.pos.z = p.group.position.z; }
      const dx = p.pos.x - cam.x, dz = p.pos.z - cam.z, d = Math.hypot(dx, dz);
      p.camD = d;
      p.inCone = d < 2.5 || (dx * cam.fx + dz * cam.fz) / d > cam.cos;
      // truly visible = in the view cone and not behind a building (a ray every second or so)
      p.losT -= dt;
      if (p.losT <= 0) { p.losT = 0.7 + (p.id % 7) * 0.05; p.visible = p.inCone && (d < 14 || colliders.lineOfSight(cam.x, cam.z, p.pos.x, p.pos.z, occluder)); }
      if (!p.inCone) p.visible = false;
      if (p.visible) { p.unseenT = 0; p.seenT += dt; } else { p.unseenT += dt; p.seenT = 0; }
      if (!p.inCone && !p.scripted) back++;
      // simulate (near: every frame; far: every 2nd / 4th with the accumulated time)
      const every = p.react || p.near.length ? 1 : d < 42 ? 1 : d < 88 ? 2 : 4;
      p.simAcc += dt;
      if (every === 1 || (frame + p.id) % every === 0) { p.update(Math.min(p.simAcc, 0.1)); p.simAcc = 0; if (p.removed) continue; }
      // level of detail
      const wantFull = d < (p.body === p.full ? 46 : 38);        // the detailed body costs little: swap where nobody can tell
      if (wantFull && !p.full) { if (d < closestD) { closestD = d; closestNeed = p; } }
      else if (p.full && p.crowd && p.full !== p.crowd) { const b = wantFull ? p.full : p.crowd; if (p.body !== b) p.setBody(b); }
      const mesh = p.body && p.body.userData.mesh;
      if (mesh) { const cs = d < shadowR; if (mesh.castShadow !== cs) mesh.castShadow = cs; }
      // animate at a rate that suits how big they are on screen
      const ae = !p.inCone ? (d < 12 ? 2 : 6) : d < 34 ? 1 : d < 66 ? 2 : d < 110 ? 3 : 5;
      p.animAcc += dt;
      if (ae === 1 || (frame + p.id) % ae === 0 || p.fade < 1) { p.sync(Math.min(p.animAcc, 0.1)); p.animAcc = 0; } else p.sync(0);
      // retire people the player can't see any more
      if (!p.scripted && ((frame + p.id) & 15) === 0) {
        const pd = P.dist(p.pos.x, p.pos.z);
        if (pd > farReveal() + 80) removePed(p);
        else if (!p.visible && !p.inCone && p.ejected) { if (d > 90) removePed(p); }
        else if (!p.visible) {
          const u = p.unseenT;
          if (!p.inCone) {
            // behind the player: keep the ones close by (the camera may swing round), let the rest go
            if ((u > 4 && pd > (backHeavy ? 40 : 75)) || (u > 30 && pd > 28 && d > 28) || (have > target + 2 && d > 34 && u > 2)) { removePed(p); have--; back--; }
          } else if ((u > 6 && pd > 98) || (u > 22 && pd > 58) || (u > 50 && pd > 30 && d > 30) || (have > target + 2 && d > 34 && u > 2)) { removePed(p); have--; }
        }
      }
    }
    nBack = back;
    if (closestNeed && !closestNeed.removed) { const p = closestNeed; p.full = p.buildBody(true); p.setBody(p.full); }

    const ms = performance.now() - t0;
    perf.frames++; perf.lateMs += ms; if (ms > perf.lateMax) perf.lateMax = ms;
    if (perf.hist.length < 600) perf.hist.push(ms);
  }

  game.systems.add({
    name: 'pedestrians',
    update() { perf.updCalls++; },         // all the work happens once per rendered frame (smooth motion, bounded cost)
    lateUpdate(dt) { lateUpdate(dt); },
  });

  // ------------------------------------------------------------------ stats + test hooks
  function stats() {
    const byRole = {}, byState = {}, byDistrict = {};
    let full = 0, scripted = 0;
    for (const p of list) {
      byRole[p.role] = (byRole[p.role] || 0) + 1; const s = p.state; byState[s] = (byState[s] || 0) + 1;
      const d = layout.districtAt(p.pos.x, p.pos.z); byDistrict[d] = (byDistrict[d] || 0) + 1;
      if (p.body && p.body === p.full && p.full !== p.crowd) full++; if (p.scripted) scripted++;
    }
    const sorted = perf.hist.slice().sort((a, b) => a - b);
    return {
      count: list.length, scripted, target: targetCount(), density, hour: +C.hour.toFixed(2), full, byRole, byState, byDistrict, counters: { ...counters },
      perf: { frames: perf.frames, avgMs: perf.frames ? +(perf.lateMs / perf.frames).toFixed(3) : 0, p95Ms: sorted.length ? +sorted[Math.floor(sorted.length * 0.95)].toFixed(3) : 0, maxMs: +perf.lateMax.toFixed(2), fixedCalls: perf.updCalls },
      spots: net.spots.length,
    };
  }
  /** what a soak test asserts on: people who are stuck, loitering on asphalt, inside things, or wet */
  function audit() {
    const out = { n: list.length, stuck: 0, inRoad: 0, inRoadLong: 0, inCollider: 0, inWater: 0, sliding: 0, treading: 0, ids: [] };
    for (const p of list) {
      if (p.detached) continue;
      const x = p.pos.x, z = p.pos.z, y = p.pos.y;
      const tumbling = p.react && (p.react.kind === 'tumble' || p.react.kind === 'dodge');
      let bad = null;
      if (p.stuckN >= 3) { out.stuck++; bad = 'stuck'; }
      if (net.onRoad(x, z)) {
        const legit = p.xs === 3 || p.crossing || tumbling || (p.react && p.react.kind === 'gesture') || p.scripted || p.ejected;
        if (!legit) { out.inRoad++; bad = 'road'; }
        if (p.roadT > 28) { out.inRoadLong++; bad = 'road-long'; }
      }
      if (!p.noCollide && !tumbling && !colliders.isFree(x, z, 0.16, y - (p.sitLift || 0), 1.7)) { out.inCollider++; bad = 'collider'; }
      if (world.isWater(x, z) && y < world.seaLevel + 0.1) { out.inWater++; bad = 'water'; }
      const moving = Math.hypot(p.vx, p.vz);
      if (p.slideT > 0.3) { out.sliding++; bad = bad || 'sliding'; }
      if ((p.shown === 'walk' || p.shown === 'run') && moving < 0.12 && p.vis < 0.12) { out.treading++; bad = bad || 'treading'; }
      if (bad) out.ids.push({ id: p.id, bad, x: +x.toFixed(1), z: +z.toFixed(1), state: p.state, role: p.role, task: p.task && p.task.type, xs: p.xs, roadT: +p.roadT.toFixed(1), stuckN: p.stuckN });
    }
    return out;
  }
  game.pedsDebug = {
    stats, audit, net, C, perf,
    resetPerf() { perf.frames = 0; perf.lateMs = 0; perf.lateMax = 0; perf.hist.length = 0; perf.updCalls = 0; },
    resetCounters() { for (const k in counters) counters[k] = 0; },
    repopulate, clear,
    list: () => list.map((p) => ({ id: p.id, x: +p.pos.x.toFixed(1), z: +p.pos.z.toFixed(1), y: +p.pos.y.toFixed(2), state: p.state, role: p.role, anim: p.shown, d: +p.camD.toFixed(0), scripted: p.scripted })),
    get: (id) => list.find((p) => p.id === id) || null,
    nearestTo: (x, z, r = 50) => nearest(x, z, r),
    /** put n walkers on the pavement nearest (x, z) regardless of visibility (for scripted tests) */
    seed(x, z, n = 6) { const made = []; for (let i = 0; i < n * 8 && made.length < n; i++) { const ne = net.nearestEdge(x + rand(-12, 12), z + rand(-12, 12), 40); if (!ne) continue; const before = list.length; spawnWalkerOnEdge(ne.e, clamp(ne.s, 1, ne.e.len - 1), true); for (let k = before; k < list.length; k++) made.push(list[k].id); } return made; },
    /** stand someone exactly here (tests for bumps and dodges) */
    place(x, z, behaviour = 'stand', heading = 0) { return spawn({ x, z, behaviour, heading }).id; },
    setDensity(v) { api.density = v; },
    /** make someone step out of door i (see net.doors) right now */
    emerge(i) { const d = net.doors[i]; return d ? emergeFrom(d).id : null; },
    /** test camera: spectate({ x, y, z, tx, ty, tz }) | spectate({ follow: pedId, dist, height, angle }) | spectate(null) */
    spectate(o) {
      const rig = game.camera, cam = rig.camera;
      if (!rig._pedsOrig) rig._pedsOrig = rig.update;
      if (!o) { rig.update = rig._pedsOrig; return; }
      rig.update = (dt, look) => {
        rig._pedsOrig(dt, look);
        if (o.follow !== undefined) {
          const p = list.find((q) => q.id === o.follow); if (!p) return;
          const a = (o.angle || 0) + (o.relative ? p.heading : 0), d = o.dist || 6;
          cam.position.set(p.pos.x + Math.sin(a) * d, p.pos.y + (o.height || 2.2), p.pos.z + Math.cos(a) * d);
          cam.lookAt(p.pos.x, p.pos.y + 1.0, p.pos.z);
        } else { cam.position.set(o.x, o.y, o.z); cam.lookAt(o.tx, o.ty, o.tz); }
      };
    },
    honk: (v) => honk(v || game.player.vehicle, true),
  };
}
