// Marlow Bay — the player: third-person on-foot controller, plus getting in and out of vehicles.
//
// game.player = { pos: Vector3, heading, vehicle | null, onFoot, appearance, name, group, state,
//                 teleport(x, z, heading), enterVehicle(v), enterNearest(), exitVehicle(), setAppearance(a) }
// state: 'foot' | 'entering' | 'driving' | 'exiting'
// Events: 'player:enter-vehicle' { vehicle, hijack }, 'player:exit-vehicle' { vehicle }, 'player:jump', 'player:land',
//         'player:splash' { x, z }
import * as THREE from 'three';
import { clamp, lerp, angleDiff, damp, smoothstep } from '../core/util.js';

const RADIUS = 0.34, HEIGHT = 1.75, WALK = 2.9, RUN = 6.4, GRAVITY = 21, JUMP = 6.4;
const _p = { x: 0, z: 0 };

export function createPlayer(game) {
  const { world, M, bus, input } = game;
  const group = new THREE.Group(); group.name = 'player';
  let model = null;
  const player = {
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), heading: 0, vehicle: null, name: 'Newcomer', appearance: null, group,
    state: 'foot', onGround: true, anim: 'idle', moveSpeed: 0, seatT: 0, enabled: true,
    get onFoot() { return this.vehicle === null; },
    get model() { return model; },
  };
  const prev = { x: 0, y: 0, z: 0, h: 0 };
  let visY = 0, stepDist = 0, airT = 0, seq = null, lastSafe = { x: 0, z: 0, heading: 0 }, safeT = 0, emote = null, splashed = false;

  player.setAppearance = (a) => {
    player.appearance = a ? { ...a } : M.defaultAppearance();
    if (!model) {
      model = M.buildCharacter(player.appearance);
      model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      group.add(model);
    } else M.updateAppearance(model, player.appearance);
  };
  player.teleport = (x, z, heading = player.heading) => {
    if (player.vehicle) {
      player.vehicle.teleport(x, z, heading);
      player.pos.copy(player.vehicle.pos);
    } else {
      player.pos.set(x, world.heightAt(x, z, Infinity), z);
      player.vel.set(0, 0, 0); player.onGround = true; visY = player.pos.y;
    }
    player.heading = heading;
    prev.x = player.pos.x; prev.y = player.pos.y; prev.z = player.pos.z; prev.h = heading;
    lastSafe = { x, z, heading }; splashed = false;
    bus.emit('player:teleport', { x, z, heading });
  };
  player.emote = (state, seconds = 1.6) => { emote = { state, t: seconds }; };

  // ---------------------------------------------------------------- vehicles
  const nearestVehicle = () => game.vehicles.nearest(player.pos.x, player.pos.z, 7.5, (v) => !v.locked && !v.sunk);
  player.nearestVehicle = nearestVehicle;
  player.enterNearest = () => { const v = nearestVehicle(); return v ? player.enterVehicle(v) : false; };

  player.enterVehicle = (v, { instant = false } = {}) => {
    if (!v || player.vehicle || player.state !== 'foot' || v.removed) return false;
    const hijack = !!(v.driver && v.driver !== player);
    v.hold = true; v.wake();
    bus.emit('player:entering-vehicle', { vehicle: v, hijack });
    seq = { kind: 'enter', v, phase: 'walk', t: 0, hijack, stuck: 0 };
    player.state = 'entering';
    if (instant) finishEnter(seq);
    return true;
  };

  function finishEnter(s) {
    const v = s.v;
    if (v.driver && v.driver !== player) game.vehicles.eject(v, { side: 1 });
    v.hold = false; player.lastVehicle = v;
    player.vehicle = v; v.driver = player; v.wake();
    v.controls.handbrake = 0; v.controls.brake = 0; v.controls.throttle = 0; v.controls.steer = 0;
    group.position.set(0, 0, 0); group.rotation.set(0, 0, 0);
    game.vehicles.seat(v, group, 0);
    player.state = 'driving'; seq = null; player.vel.set(0, 0, 0);
    game.audio.play('door-close', { x: v.pos.x, z: v.pos.z });
    bus.emit('player:enter-vehicle', { vehicle: v, hijack: s.hijack });
  }

  function findExit(v) {
    const cands = [];
    const doors = v.ud.doors || [];
    for (let i = 0; i < Math.max(2, doors.length); i++) cands.push(v.doorPoint(i));
    const hw = v.half.w + 0.9, hl = v.half.l + 0.9;
    for (const [lx, lz] of [[hw, -1.2], [-hw, -1.2], [hw, 1.2], [-hw, 1.2], [0, -hl], [0, hl], [hw + 1, 0], [-hw - 1, 0], [hw + 1.5, -hl], [-hw - 1.5, -hl]]) cands.push(v.local(lx, lz));
    for (const c of cands) {
      const y = world.heightAt(c.x, c.z, v.pos.y + 0.6);
      if (Math.abs(y - v.pos.y) > 1.2) continue;
      if (world.isWater(c.x, c.z) && y < world.seaLevel + 0.2) continue;
      if (!world.colliders.isFree(c.x, c.z, RADIUS + 0.05, y, HEIGHT)) continue;
      if (game.vehicles.list.some((o) => o !== v && Math.hypot(o.pos.x - c.x, o.pos.z - c.z) < o.bound && hitsVehicle(o, c.x, c.z))) continue;
      return { x: c.x, y, z: c.z };
    }
    const d = v.doorPoint(0);
    return { x: d.x, y: world.heightAt(d.x, d.z, v.pos.y + 0.6), z: d.z };
  }
  function hitsVehicle(o, x, z) {
    const s = Math.sin(o.heading), c = Math.cos(o.heading);
    for (const off of o.circles) if (Math.hypot(o.pos.x + s * off - x, o.pos.z + c * off - z) < o.radius + RADIUS) return true;
    return false;
  }

  player.exitVehicle = () => {
    const v = player.vehicle;
    if (!v || player.state !== 'driving') return false;
    if (Math.abs(v.speed) > 9) { game.ui.toast('Slow down to hop out', { kind: 'warn' }); return false; }
    const spot = findExit(v);
    const from = v.seatPoint(0);
    group.userData.seat = null;
    game.scene.add(group);
    group.rotation.set(0, v.heading, 0);
    player.vehicle = null; v.driver = null;
    v.controls.throttle = 0; v.controls.steer = 0; v.controls.brake = 0; v.controls.handbrake = 0;   // an empty car is braked by the physics
    player.state = 'exiting';
    seq = { kind: 'exit', v, t: 0, from: { x: from.x, y: v.pos.y + 0.25, z: from.z }, to: spot };
    player.pos.set(from.x, v.pos.y, from.z); player.heading = v.heading; player.vel.set(0, 0, 0);
    prev.x = player.pos.x; prev.y = player.pos.y; prev.z = player.pos.z; prev.h = player.heading; visY = player.pos.y;
    game.audio.play('door-open', { x: v.pos.x, z: v.pos.z });
    bus.emit('player:exit-vehicle', { vehicle: v });
    return true;
  };
  /** used when the vehicle is removed from under the player */
  player.forceOut = () => {
    const v = player.vehicle; if (!v) return;
    group.userData.seat = null; game.scene.add(group); group.rotation.set(0, v.heading, 0);
    player.vehicle = null; v.driver = null; player.state = 'foot'; seq = null;
    player.pos.copy(v.pos); player.heading = v.heading; visY = player.pos.y;
    bus.emit('player:exit-vehicle', { vehicle: v });
  };

  // ---------------------------------------------------------------- simulation
  function collide() {
    _p.x = player.pos.x; _p.z = player.pos.z;
    world.colliders.resolveCircle(_p, RADIUS, player.pos.y, HEIGHT);
    // vehicles are solid too
    for (const v of game.vehicles.list) {
      const dx = _p.x - v.pos.x, dz = _p.z - v.pos.z, lim = v.bound + RADIUS;
      if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue;
      if (player.pos.y > v.pos.y + v.height * 0.8 || player.pos.y + HEIGHT < v.pos.y) continue;
      const s = Math.sin(v.heading), c = Math.cos(v.heading);
      for (const off of v.circles) {
        const cx = v.pos.x + s * off, cz = v.pos.z + c * off;
        const ex = _p.x - cx, ez = _p.z - cz, d = Math.hypot(ex, ez), pen = v.radius * 0.97 + RADIUS - d;
        if (pen > 0) { const nx = d > 1e-4 ? ex / d : 1, nz = d > 1e-4 ? ez / d : 0; _p.x += nx * pen; _p.z += nz * pen; }
      }
    }
    player.pos.x = _p.x; player.pos.z = _p.z;
  }

  function moveOnFoot(dt, mx, mz, run, jump) {
    const len = Math.hypot(mx, mz);
    const wading = !world.layout.inHull(player.pos.x, player.pos.z) && player.pos.y < world.seaLevel + 0.08;
    const target = len > 0.05 ? (run ? RUN : WALK) * (wading ? 0.55 : 1) : 0;
    const tx = len > 0.05 ? (mx / len) * target : 0, tz = len > 0.05 ? (mz / len) * target : 0;
    const acc = player.onGround ? 14 : 3.5;
    player.vel.x += clamp(tx - player.vel.x, -acc * dt * 1.6, acc * dt * 1.6);
    player.vel.z += clamp(tz - player.vel.z, -acc * dt * 1.6, acc * dt * 1.6);
    if (len > 0.05) player.heading += angleDiff(player.heading, Math.atan2(mx, mz)) * Math.min(1, 13 * dt);
    if (jump && player.onGround) { player.vel.y = JUMP; player.onGround = false; airT = 0; game.audio.play('jump', { x: player.pos.x, z: player.pos.z, volume: 0.6 }); bus.emit('player:jump'); }
    if (!player.onGround) player.vel.y -= GRAVITY * dt;
    player.pos.x += player.vel.x * dt; player.pos.z += player.vel.z * dt; player.pos.y += player.vel.y * dt;
    collide();
    const gy = world.heightAt(player.pos.x, player.pos.z, player.pos.y);
    if (player.onGround) {
      if (gy < player.pos.y - 0.42) { player.onGround = false; airT = 0; }
      else player.pos.y = gy;
    } else {
      airT += dt;
      if (player.pos.y <= gy && player.vel.y <= 0) {
        const impact = -player.vel.y;
        player.pos.y = gy; player.vel.y = 0; player.onGround = true;
        if (airT > 0.18) { game.audio.play('land', { x: player.pos.x, z: player.pos.z, volume: clamp(impact / 12, 0.25, 1) }); bus.emit('player:land', { speed: impact }); }
      }
    }
    player.moveSpeed = Math.hypot(player.vel.x, player.vel.z);
    // footsteps
    if (player.onGround && player.moveSpeed > 0.6) {
      stepDist += player.moveSpeed * dt;
      const stride = player.moveSpeed > 4.2 ? 1.25 : 0.78;
      if (stepDist > stride) { stepDist = 0; game.audio.play('footstep', { x: player.pos.x, z: player.pos.z, volume: player.moveSpeed > 4.2 ? 0.55 : 0.35, rate: 0.92 + Math.random() * 0.16 }); }
    }
    // the sea
    if (player.pos.y < world.seaLevel + 0.12 && world.isWater(player.pos.x, player.pos.z)) {
      if (!splashed) { splashed = true; bus.emit('player:splash', { x: player.pos.x, z: player.pos.z }); }
    } else if (player.onGround) {
      splashed = false;
      safeT -= dt;
      if (safeT <= 0 && player.pos.y > world.seaLevel + 0.5) { safeT = 0.5; lastSafe = { x: player.pos.x, z: player.pos.z, heading: player.heading }; }
    }
  }
  player.lastSafe = () => lastSafe;

  function update(dt) {
    prev.x = player.pos.x; prev.y = player.pos.y; prev.z = player.pos.z; prev.h = player.heading;
    const st = player.enabled ? input.state : null;
    if (player.state === 'driving') {
      const v = player.vehicle, c = v.controls;
      input.consumeJump();                                   // Space is the handbrake in a car, not a queued jump
      if (st && !game.inputBlocked()) {
        const f = st.forward, b = st.back;
        if (f && b) { c.throttle = 0; c.brake = 1; }
        else if (b) { if (v.speed > 1.2) { c.brake = 1; c.throttle = 0; } else { c.brake = 0; c.throttle = -b; } }
        else { c.brake = 0; c.throttle = f; }
        c.steer = st.right - st.left; c.handbrake = st.handbrake ? 1 : 0;
      } else { c.throttle = 0; c.steer = 0; c.brake = 0.6; c.handbrake = 0; }
      return;
    }
    if (player.state === 'entering' && seq) { updateEnter(dt); return; }
    if (player.state === 'exiting' && seq) {
      seq.t += dt;
      const k = smoothstep(0, 1, seq.t / 0.38);
      player.pos.set(lerp(seq.from.x, seq.to.x, k), lerp(seq.from.y, seq.to.y, k) + Math.sin(k * Math.PI) * 0.12, lerp(seq.from.z, seq.to.z, k));
      if (seq.t >= 0.38) {
        player.pos.set(seq.to.x, seq.to.y, seq.to.z); player.state = 'foot'; player.onGround = true;
        game.audio.play('door-close', { x: seq.v.pos.x, z: seq.v.pos.z }); seq = null;
      }
      return;
    }
    // on foot
    let mx = 0, mz = 0, run = false, jump = false;
    if (st && !game.inputBlocked()) {
      const yaw = game.camera.yaw;
      const f = st.forward - st.back, r = st.right - st.left;
      mx = Math.sin(yaw) * f - Math.cos(yaw) * r; mz = Math.cos(yaw) * f + Math.sin(yaw) * r;
      run = !!st.run; jump = input.consumeJump();
    } else input.consumeJump();
    moveOnFoot(dt, mx, mz, run, jump);
  }

  function updateEnter(dt) {
    const s = seq, v = s.v;
    s.t += dt;
    if (v.removed) { player.state = 'foot'; seq = null; return; }
    if (s.phase === 'walk') {
      // choose a target: the driver's door, routed round the nearer end of the car when we are on the far side
      const dx = player.pos.x - v.pos.x, dz = player.pos.z - v.pos.z, sh = Math.sin(v.heading), ch = Math.cos(v.heading);
      const lx = dx * ch - dz * sh, lz = dx * sh + dz * ch;
      const door = v.doorPoint(0);
      const dl = (v.ud.doors && v.ud.doors[0] && v.ud.doors[0].exit) || { x: v.half.w + 0.75, z: 0 };
      const sideSign = dl.x >= 0 ? 1 : -1;
      const hw = v.half.w + 0.85, hl = v.half.l + 0.85;
      let tx = door.x, tz = door.z;
      if (lx * sideSign < v.half.w + 0.15) {
        const end = (Math.abs(lz) > 0.3 ? Math.sign(lz) : 1) * hl;
        const w = Math.abs(lz) > v.half.l + 0.4 ? v.local(sideSign * hw, end) : v.local(-sideSign * hw, end);
        tx = w.x; tz = w.z;
      }
      const ex = tx - player.pos.x, ez = tz - player.pos.z, d = Math.hypot(ex, ez);
      const dDoor = Math.hypot(door.x - player.pos.x, door.z - player.pos.z);
      if (dDoor < 0.4 || s.t > 3.2 || (s.stuck > 0.5 && dDoor < 2.2)) {
        s.phase = 'getin'; s.t = 0;
        s.from = { x: player.pos.x, y: player.pos.y, z: player.pos.z, h: player.heading };
        game.audio.play('door-open', { x: v.pos.x, z: v.pos.z });
        if (s.hijack && v.driver && v.driver !== player) game.vehicles.eject(v, { side: 1 });
        return;
      }
      const before = { x: player.pos.x, z: player.pos.z };
      moveOnFoot(dt, ex / (d || 1), ez / (d || 1), d > 1.4, false);
      const moved = Math.hypot(player.pos.x - before.x, player.pos.z - before.z);
      s.stuck = moved < 0.6 * dt ? s.stuck + dt : 0;
      return;
    }
    // get-in beat: slide from the door into the seat
    const seat = v.seatPoint(0), k = smoothstep(0, 1, s.t / 0.5);
    const door = v.doorPoint(0);
    const fx = s.t < 0.12 ? lerp(s.from.x, door.x, s.t / 0.12) : door.x, fz = s.t < 0.12 ? lerp(s.from.z, door.z, s.t / 0.12) : door.z;
    player.pos.set(lerp(fx, seat.x, k), lerp(s.from.y, v.pos.y + 0.22, k) + Math.sin(k * Math.PI) * 0.1, lerp(fz, seat.z, k));
    player.heading += angleDiff(player.heading, lerp(Math.atan2(seat.x - door.x, seat.z - door.z), v.heading, k) ) * Math.min(1, 14 * dt);
    player.moveSpeed = 0;
    if (s.t >= 0.5) finishEnter(s);
  }

  // ---------------------------------------------------------------- visuals
  function visuals(t, dt, alpha) {
    if (!model) return;
    if (player.state === 'driving') {
      const v = player.vehicle;
      player.pos.copy(v.pos); player.heading = v.heading;
      return; // the vehicle manager animates the seated driver
    }
    const x = lerp(prev.x, player.pos.x, alpha), z = lerp(prev.z, player.pos.z, alpha), y = lerp(prev.y, player.pos.y, alpha);
    visY += (y - visY) * (player.onGround && player.state === 'foot' ? damp(20, dt) : 1);
    group.position.set(x, visY, z);
    group.rotation.y = prev.h + angleDiff(prev.h, player.heading) * alpha;
    let state = 'idle';
    if (player.state === 'entering' && seq && seq.phase === 'getin') state = seq.t > 0.25 ? 'sit' : 'walk';
    else if (player.state === 'exiting') state = 'walk';
    else if (!player.onGround) state = player.vel.y > 0.5 ? 'jump' : 'fall';
    else if (player.moveSpeed > 4.4) state = 'run';
    else if (player.moveSpeed > 0.35) state = 'walk';
    else if (emote) { state = emote.state; emote.t -= dt; if (emote.t <= 0) emote = null; }
    if (state !== 'idle' && emote && state !== emote.state) emote = null;
    player.anim = state;
    M.animateCharacter(model, { state, speed: player.moveSpeed, steer: 0 }, t, dt);
  }

  player.update = update; player.visuals = visuals;
  player.snap = () => { prev.x = player.pos.x; prev.y = player.pos.y; prev.z = player.pos.z; prev.h = player.heading; visY = player.pos.y; };
  return player;
}
