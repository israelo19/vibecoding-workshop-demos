// Marlow Bay — vehicles: arcade physics shared by the player and (in wave 2) AI traffic.
//
// ── Entity API ───────────────────────────────────────────────────────────────────────────────
// const v = game.vehicles.spawn(type, { x, z, heading, color })      // type ∈ VEHICLE_SPECS
// v = { id, type, spec, group, pos: Vector3, heading, vel: Vector3, speed /* signed forward m/s */,
//       controls: { throttle, brake, steer, handbrake }, driver, ai, health, dispose() }
//
// Driving a vehicle = writing v.controls every tick (the player does exactly this too):
//   throttle  -1..1   + drives forward, − drives in reverse
//   brake      0..1   slows the car whichever way it is rolling (never reverses)
//   steer     -1..1   +1 = full RIGHT, −1 = full LEFT.  NB headings grow anticlockwise seen from above
//                     (forward = (sin h, cos h)), so to aim at a target heading use
//                     steer = clamp(-k * angleDiff(v.heading, targetHeading), -1, 1)      (k ≈ 2)
//                     or call v.steerToward(x, z) which does this for a world point.
//   handbrake  0..1   locks the rear wheels: big slides
// A vehicle with no driver and no `ai` object is held on its handbrake by the physics (whatever v.controls says),
// falls asleep once it stops (zero cost) and wakes when hit.
// Set v.ai = { … your state … } (any truthy object) to keep it simulated; set v.driver = { group?, name? } to show
// someone at the wheel (game.vehicles.setDriver(v, driver) seats driver.group in the 'drive' pose).
//
// game.vehicles.list                               all vehicles
// game.vehicles.nearest(x, z, radius, filter?)     closest vehicle within radius (or null)
// game.vehicles.setDriver(v, driver | null)        seat / remove an NPC driver
// game.vehicles.eject(v)                           the driver climbs out at the door and steps aside → emits
//                                                  'vehicle:driver-ejected' { vehicle, driver, x, z }
//   After an eject the engine walks driver.group a few steps clear of the door and has it wave at the departing car.
//   Set driver.adopted = true (or re-parent driver.group) to take the character over; otherwise it is removed once
//   the player has gone. Doors/seats come from the model: v.ud.doors[i].exit, v.ud.seats[i].position (local space).
// Other fields: v.siren (bool — flashes the lightbar and drives game.audio.siren for you), v.horn(), v.slip (0..1 tyre slide), v.airborne, v.rpm (0..1), v.teleport(x, z, h),
//               v.doorPoint(i) / v.seatPoint(i) world positions, v.repair(), v.setColor(hex), v.color, v.locked, v.tags = {}
// Events on game.bus: 'vehicle:spawn' { vehicle }, 'vehicle:remove' { vehicle }, 'vehicle:crash' { vehicle, speed, other, x, z },
//                     'vehicle:land' { vehicle, speed }, 'vehicle:splash' { vehicle }
import * as THREE from 'three';
import { clamp, lerp, smoothstep, angleDiff, damp } from '../core/util.js';

const GRAVITY = 21;
const _v = new THREE.Vector3();
const _p = { x: 0, z: 0 };

class Vehicle {
  constructor(mgr, id, type, opts) {
    const M = mgr.M;
    this.mgr = mgr; this.id = id; this.type = type;
    this.spec = M.VEHICLE_SPECS[type] || M.VEHICLE_SPECS.sedan;
    this.group = M.buildVehicle(type, { color: opts.color, seed: opts.seed ?? id * 7 + 3 });
    this.group.rotation.order = 'YXZ';
    const ud = this.group.userData;
    this.ud = ud;
    this.half = ud.half || { w: this.spec.width / 2, l: this.spec.length / 2 };
    this.height = ud.height || this.spec.height;
    this.wheelbase = this.spec.wheelbase || this.spec.length * 0.6;
    this.twoWheel = (ud.wheels || []).length === 2;
    this.pos = new THREE.Vector3(opts.x || 0, 0, opts.z || 0);
    this.pos.y = mgr.world.heightAt(this.pos.x, this.pos.z, opts.y !== undefined ? opts.y : Infinity);   // on top of decks/bridges by default
    this.heading = opts.heading || 0;
    this.vel = new THREE.Vector3();
    this.speed = 0; this.yawRate = 0; this.lat = 0;
    this.controls = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
    this.driver = null; this.ai = null; this.health = 100;
    this.steer = 0; this.slip = 0; this.spin = 0; this.airborne = false; this.rpm = 0; this.gear = 1;
    this.siren = false; this.sirenT = 0; this.locked = false; this.tags = {};
    this.awake = true; this.restT = 0; this.crashCool = 0; this.scrapeCool = 0;
    this.vyTrack = 0; this.roll = 0; this.pitch = 0; this.rollV = 0; this.pitchV = 0; this.tPitch = 0; this.tRoll = 0; this.wheelRot = 0;
    this.longAcc = 0; this.latAcc = 0; this.smokeT = 0; this.dustT = 0;
    this.prev = { x: this.pos.x, y: this.pos.y, z: this.pos.z, h: this.heading };
    this.lights = { head: -1, brake: -1, reverse: -1, siren: -1 };
    // collision circles along the body
    const r = Math.max(0.35, this.half.w * 0.96), n = Math.max(1, Math.round(this.half.l / r));
    this.radius = r; this.circles = [];
    const span = Math.max(0, this.half.l - r);
    for (let i = 0; i < n; i++) this.circles.push(n === 1 ? 0 : -span + (2 * span * i) / (n - 1));
    this.bound = Math.hypot(this.half.w, this.half.l) + 0.2;
    this.color = ud.color || opts.color || null;
    // the model's additive headlight / tail-light pool on the ground (hidden while the car is in the air)
    this.glowMesh = null;
    this.group.traverse((o) => { if (!this.glowMesh && o.isMesh && o.material && o.material.isMeshBasicMaterial && o.material.blending === THREE.AdditiveBlending && o.material.map) this.glowMesh = o; });
    this.sync(1);
  }

  get label() { return this.spec.label || this.type; }
  get forward() { return _v.set(Math.sin(this.heading), 0, Math.cos(this.heading)); }

  /** world position of a point given in the vehicle's local frame */
  local(lx, lz, out = {}) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    out.x = this.pos.x + lx * c + lz * s; out.z = this.pos.z - lx * s + lz * c; out.y = this.pos.y;
    return out;
  }
  doorPoint(i = 0) { const d = (this.ud.doors && this.ud.doors[i] && this.ud.doors[i].exit) || { x: (i ? -1 : 1) * (this.half.w + 0.75), z: 0 }; return this.local(d.x, d.z); }
  seatPoint(i = 0) { const s = (this.ud.seats && this.ud.seats[i] && this.ud.seats[i].position) || { x: 0, y: 0.6, z: 0 }; const p = this.local(s.x, s.z); p.y = this.pos.y + s.y; return p; }
  teleport(x, z, heading = this.heading) {
    this.pos.set(x, this.mgr.world.heightAt(x, z, Infinity), z); this.heading = heading; this.vel.set(0, 0, 0); this.speed = 0; this.yawRate = 0; this.lat = 0;
    this.airborne = false; this.prev.x = x; this.prev.y = this.pos.y; this.prev.z = z; this.prev.h = heading; this.wake(); this.sync(1);
  }
  wake() { this.awake = true; this.restT = 0; }
  repair() { this.health = 100; }
  horn() { this.mgr.game.audio.play('horn', { x: this.pos.x, z: this.pos.z }); this.mgr.game.bus.emit('vehicle:horn', { vehicle: this }); }
  /** convenience for AI: steer towards a world point; returns the signed heading error */
  steerToward(x, z, gain = 2.2) {
    const err = angleDiff(this.heading, Math.atan2(x - this.pos.x, z - this.pos.z));
    this.controls.steer = clamp(-gain * err, -1, 1);
    return err;
  }
  damage(amount) { this.health = Math.max(5, this.health - amount); }
  /** repaint (paint shop); the colour is saved with the player's car */
  setColor(hex) {
    if (typeof this.ud.setColor === 'function') { try { this.ud.setColor(hex); } catch (err) { /* ignore */ } }
    this.color = this.ud.color || hex;
    return this.color;
  }
  dispose() { this.mgr.remove(this); }

  /** push the visual group to the (interpolated) transform */
  sync(alpha) {
    const p = this.prev, g = this.group;
    g.position.set(lerp(p.x, this.pos.x, alpha), lerp(p.y, this.pos.y, alpha), lerp(p.z, this.pos.z, alpha));
    g.rotation.y = p.h + angleDiff(p.h, this.heading) * alpha;
    g.rotation.x = this.tPitch; g.rotation.z = this.tRoll;
  }
}

export function createVehicles(game) {
  const { world, M, bus } = game;
  const list = [];
  const group = new THREE.Group(); group.name = 'vehicles';
  let nextId = 1;
  const bystanders = [];
  const mgr = { game, world, M, list, group };

  function spawn(type, opts = {}) {
    if (!M.VEHICLE_SPECS[type]) type = 'sedan';
    const v = new Vehicle(mgr, nextId++, type, opts);
    list.push(v); group.add(v.group);
    if (opts.parked !== false && !opts.driver) v.awake = false;       // nobody aboard → the physics holds it on the handbrake
    bus.emit('vehicle:spawn', { vehicle: v });
    return v;
  }
  function remove(v) {
    const i = list.indexOf(v);
    if (i < 0) return;
    list.splice(i, 1);
    if (game.player && game.player.vehicle === v) game.player.forceOut();
    game.audio.engine.stop(v.id);
    if (v.siren) game.audio.siren(v.id, false, v.pos.x, v.pos.z);
    group.remove(v.group);
    if (typeof v.ud.dispose === 'function') { try { v.ud.dispose(); } catch (err) { /* ignore */ } }
    v.removed = true;
    bus.emit('vehicle:remove', { vehicle: v });
  }
  mgr.remove = remove;

  function nearest(x, z, radius = 8, filter) {
    let best = null, bd = radius * radius;
    for (const v of list) {
      if (filter && !filter(v)) continue;
      const dx = v.pos.x - x, dz = v.pos.z - z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  // ---------------------------------------------------------------- drivers
  function seat(v, charGroup, seatIndex = 0) {
    const ud = v.ud, s = (ud.seats && ud.seats[seatIndex] && ud.seats[seatIndex].position) || new THREE.Vector3(0, 0.6, 0);
    const parent = ud.body || v.group;
    parent.add(charGroup);
    charGroup.rotation.set(0, 0, 0);
    charGroup.userData.seat = { vehicle: v, x: s.x, y: s.y, z: s.z, index: seatIndex };
    M.animateCharacter(modelOf(charGroup), { state: 'drive', speed: 0, steer: 0, seat: ud.seats && ud.seats[seatIndex], vehicle: v.group }, 0, 0.016);
    placeSeated(charGroup);
  }
  /** the group that carries userData.joints (the player wraps its model in an outer group) */
  function modelOf(g) {
    if (g.userData && g.userData.joints) return g;
    for (const c of g.children) if (c.userData && c.userData.joints) return c;
    return g;
  }
  /** keep a seated character's hips on the seat point whatever its sitting pose looks like */
  function placeSeated(charGroup) {
    const st = charGroup.userData.seat; if (!st) return;
    const j = modelOf(charGroup).userData.joints;
    let hipY = 0.5, hipZ = 0;
    if (j && j.hips) { hipY = j.hips.position.y; hipZ = j.hips.position.z; if (j.hips.parent && j.hips.parent !== charGroup) { hipY += j.hips.parent.position.y; hipZ += j.hips.parent.position.z; } }
    charGroup.position.set(st.x, st.y - hipY, st.z - hipZ);
  }
  function setDriver(v, driver) {
    if (v.driver && v.driver.group && v.driver.group.userData.seat) { v.driver.group.userData.seat = null; v.driver.group.removeFromParent(); }
    v.driver = driver || null;
    if (driver && driver.group) seat(v, driver.group, 0);
    if (driver) v.wake();
  }
  /** The current driver gets out at the door and steps aside. */
  function eject(v, { side = 0 } = {}) {
    const d = v.driver;
    if (!d || d === game.player) return null;
    const doors = v.ud.doors || [];
    if (!doors[side]) side = 0;
    // step aside along the door's own exit direction (the bus opens on the kerb side, cars on both)
    const ex = (doors[side] && doors[side].exit) || { x: v.half.w + 0.75, z: 0 };
    const out = ex.x >= 0 ? 1 : -1;
    const door = v.doorPoint(side), away = v.local(out * (v.half.w + 3.2), ex.z - 1.4);
    v.driver = null;
    v.controls.throttle = 0; v.controls.steer = 0; v.controls.brake = 0; v.controls.handbrake = 0;
    const info = { vehicle: v, driver: d, x: door.x, z: door.z, heading: v.heading };
    if (d.group) {
      d.group.userData.seat = null;
      game.scene.add(d.group);
      d.group.position.set(door.x, world.heightAt(door.x, door.z, v.pos.y + 1), door.z);
      d.group.rotation.set(0, Math.atan2(away.x - door.x, away.z - door.z), 0);
      bystanders.push({ driver: d, group: d.group, tx: away.x, tz: away.z, t: 0, vehicle: v });
    }
    if (typeof d.onEjected === 'function') { try { d.onEjected(info); } catch (err) { console.warn(err); } }
    bus.emit('vehicle:driver-ejected', info);
    return info;
  }
  function updateBystanders(t, dt) {
    for (let i = bystanders.length - 1; i >= 0; i--) {
      const b = bystanders[i];
      if (b.driver.adopted || b.group.parent !== game.scene) { bystanders.splice(i, 1); continue; }   // a wave-2 system took over
      b.t += dt;
      const dx = b.tx - b.group.position.x, dz = b.tz - b.group.position.z, d = Math.hypot(dx, dz);
      if (d > 0.15 && b.t < 4) {
        const sp = Math.min(2.6, d * 3) * dt;
        b.group.position.x += (dx / d) * sp; b.group.position.z += (dz / d) * sp;
        b.group.position.y = world.heightAt(b.group.position.x, b.group.position.z, b.group.position.y);
        b.group.rotation.y = Math.atan2(dx, dz);
        M.animateCharacter(modelOf(b.group), { state: 'walk', speed: 2.4 }, t, dt);
      } else {
        // turn to watch their car drive off
        const want = Math.atan2(b.vehicle.pos.x - b.group.position.x, b.vehicle.pos.z - b.group.position.z);
        b.group.rotation.y += angleDiff(b.group.rotation.y, want) * damp(5, dt);
        M.animateCharacter(modelOf(b.group), { state: b.t < 7 ? 'wave' : 'idle', speed: 0 }, t, dt);
      }
      if (b.t > 14) {
        const dp = Math.hypot(b.group.position.x - game.player.pos.x, b.group.position.z - game.player.pos.z);
        if (dp > 45 || b.t > 40) { b.group.removeFromParent(); bystanders.splice(i, 1); }
      }
    }
  }

  // ---------------------------------------------------------------- physics
  const SURF = { road: 1, kerb: 0.97, soft: 0.72 };
  function surfaceGrip(v) { return world.layout.inHull(v.pos.x, v.pos.z) ? SURF.road : (v.pos.y > 0.5 ? SURF.road : SURF.soft); }

  function step(v, dt) {
    const spec = v.spec, c = v.controls;
    v.prev.x = v.pos.x; v.prev.y = v.pos.y; v.prev.z = v.pos.z; v.prev.h = v.heading;
    if (v.crashCool > 0) v.crashCool -= dt;
    if (v.scrapeCool > 0) v.scrapeCool -= dt;
    const occupied = !!(v.driver || v.ai);
    let thr = clamp(+c.throttle || 0, -1, 1), brk = clamp(+c.brake || 0, 0, 1), hb = clamp(+c.handbrake || 0, 0, 1);
    const steerIn = clamp(+c.steer || 0, -1, 1);
    if (!occupied) { thr = 0; brk = Math.max(brk, 0.35); hb = 1; }
    if (v.hold) { thr = 0; brk = 1; v.holdT = (v.holdT || 0) + dt; if (v.holdT > 7) { v.hold = false; v.holdT = 0; } } else v.holdT = 0;   // someone is getting in: stand still

    const sh = Math.sin(v.heading), ch = Math.cos(v.heading);
    let fwd = v.vel.x * sh + v.vel.z * ch;          // forward speed
    let lat = v.vel.x * ch - v.vel.z * sh;          // leftward speed
    const absF = Math.abs(fwd);
    const hurt = v.health < 20 ? 0.72 : 1;
    const top = spec.topSpeed * hurt;
    const grounded = !v.airborne;
    const surf = surfaceGrip(v);
    const gripAcc = (4.6 + 10.4 * spec.grip) * surf;          // lateral capacity, m/s²
    let longAcc = 0;

    if (grounded) {
      // --- engine / brakes
      if (thr > 0) {
        const f = fwd < 0 ? 1 : Math.max(0, 1 - Math.pow(absF / top, 2.2));
        let a = spec.accel * thr * f * (fwd < 0 ? 1.4 : 1) * (0.85 + 0.25 * smoothstep(0, 8, absF));
        const lim = (6.5 + 9 * spec.grip) * surf;
        v.spin = a > lim && absF < 9 ? (a - lim) / spec.accel : 0;
        longAcc += Math.min(a, lim);
      } else if (thr < 0) {
        const topR = Math.min(13, top * 0.32);
        const f = fwd > 0 ? 1 : Math.max(0, 1 - Math.pow(absF / topR, 2));
        longAcc += spec.accel * 0.75 * thr * f; v.spin = 0;
      } else v.spin = 0;
      const brakeAcc = spec.brake * brk + (hb ? spec.brake * 0.38 * hb : 0) + (thr === 0 ? 0.35 + absF * 0.018 : absF * 0.004) + (surf < 0.9 ? 0.9 + absF * 0.03 : 0);
      const dv = brakeAcc * dt;
      const before = fwd;
      fwd += longAcc * dt;
      if (Math.abs(fwd) <= dv) fwd = brk > 0 || hb > 0 || thr === 0 ? 0 : fwd; else fwd -= Math.sign(fwd) * dv;
      v.longAcc = (fwd - before) / dt;

      // --- steering (speed sensitive) and yaw
      const rate = Math.abs(steerIn) > Math.abs(v.steer) ? 5.5 : 8.5;
      v.steer += clamp(steerIn - v.steer, -rate * dt, rate * dt);
      const maxAngle = lerp(0.62, 0.085, smoothstep(0, 1, Math.pow(absF / Math.max(30, spec.topSpeed * 0.85), 0.75)));
      const steerAngle = v.steer * maxAngle;
      let yawTarget = -(fwd / v.wheelbase) * Math.tan(steerAngle);
      const sliding = Math.abs(lat) > 1.6 + absF * 0.05;
      // handbrake: the tail steps out — more rotation, far less sideways bite
      const hbSlide = hb > 0.5 && absF > 6;
      let capacity = gripAcc * (hbSlide ? 0.4 : 1) * (sliding ? 0.84 : 1) * (brk > 0.7 && absF > 8 ? 0.85 : 1) * (v.spin > 0.2 ? 0.8 : 1);
      const yawLimit = (gripAcc * (hbSlide ? 1.6 : 1.24)) / Math.max(absF, 4);
      yawTarget = clamp(yawTarget, -yawLimit, yawLimit);
      if (hbSlide) yawTarget *= 1.28;
      // a sliding car wants to point where it is going (lets you catch a drift by easing off)
      if (sliding && absF > 3) yawTarget += clamp(lat / Math.max(absF, 6), -0.5, 0.5) * 1.25 * (1 - Math.abs(v.steer) * 0.65);
      v.yawRate += (yawTarget - v.yawRate) * Math.min(1, (hbSlide ? 6 : 10) * dt);
      v.heading += v.yawRate * dt;

      // --- lateral grip: bleed sideways velocity, limited by the tyres
      // (rotate the velocity into the new heading frame first)
      const sh2 = Math.sin(v.heading), ch2 = Math.cos(v.heading);
      const wx = sh * fwd + ch * lat, wz = ch * fwd - sh * lat;
      fwd = wx * sh2 + wz * ch2; lat = wx * ch2 - wz * sh2;
      const latBefore = lat;
      const maxD = capacity * dt;
      const kill = clamp(-lat, -maxD, maxD);
      lat += kill;
      if (Math.abs(lat) < 0.02) lat = 0;
      // scrubbing sideways costs speed
      if (Math.abs(lat) > 1) fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), Math.abs(lat) * 0.55 * dt * (thr > 0.5 ? 0.35 : 1));
      v.latAcc = v.yawRate * fwd;
      v.slip = clamp((Math.abs(latBefore) - 1.2) / 6, 0, 1) * (absF > 2 || Math.abs(latBefore) > 3 ? 1 : 0);
      if (hb > 0.5 && absF > 4) v.slip = Math.max(v.slip, 0.35);
      if (v.spin > 0.15) v.slip = Math.max(v.slip, Math.min(0.6, v.spin));
      v.vel.x = sh2 * fwd + ch2 * lat; v.vel.z = ch2 * fwd - sh2 * lat;
    } else {
      // airborne: ballistic, gently keeps rotating
      v.heading += v.yawRate * dt; v.yawRate *= 1 - 0.6 * dt; v.slip = 0; v.spin = 0;
      v.steer += clamp(steerIn - v.steer, -6 * dt, 6 * dt);
      v.longAcc = 0; v.latAcc = 0;
    }
    v.speed = fwd; v.lat = lat;

    // --- integrate
    v.pos.x += v.vel.x * dt; v.pos.z += v.vel.z * dt;

    // --- static world collision (circles along the body)
    const sh3 = Math.sin(v.heading), ch3 = Math.cos(v.heading);
    let hitN = 0;
    for (let i = 0; i < v.circles.length; i++) {
      const off = v.circles[i];
      _p.x = v.pos.x + sh3 * off; _p.z = v.pos.z + ch3 * off;
      const ox = _p.x, oz = _p.z;
      const hit = world.colliders.resolveCircle(_p, v.radius, v.pos.y, v.height, VEH_OPTS);
      if (!hit.hit) continue;
      hitN++;
      const px = _p.x - ox, pz = _p.z - oz;
      v.pos.x += px; v.pos.z += pz;
      const nx = hit.nx, nz = hit.nz;
      const vn = v.vel.x * nx + v.vel.z * nz;
      if (vn < 0) {
        const impact = -vn;
        v.vel.x -= (1 + (impact > 3 ? 0.22 : 0)) * vn * nx; v.vel.z -= (1 + (impact > 3 ? 0.22 : 0)) * vn * nz;
        const fr = 1 - Math.min(0.35, impact * 0.022);
        v.vel.x *= fr; v.vel.z *= fr;
        // spin away from the wall according to which end touched
        const pushLeft = nx * ch3 - nz * sh3;
        v.yawRate += clamp(off * pushLeft * impact * 0.045, -1.6, 1.6);
        v.heading += clamp((off * (px * ch3 - pz * sh3)) / (v.half.l * v.half.l + 1) * 0.5, -0.05, 0.05);
        crash(v, impact, null, v.pos.x - nx * v.half.w, v.pos.z - nz * v.half.w);
      }
    }
    if (hitN) { v.speed = v.vel.x * Math.sin(v.heading) + v.vel.z * Math.cos(v.heading); }

    // --- ground follow / air
    const fz = v.wheelbase * 0.5;
    const yRef = v.pos.y + 0.25;
    const hf = world.heightAt(v.pos.x + sh3 * fz, v.pos.z + ch3 * fz, yRef), hr = world.heightAt(v.pos.x - sh3 * fz, v.pos.z - ch3 * fz, yRef);
    const gy = (hf + hr) / 2;
    if (!v.airborne) {
      const predicted = v.pos.y + v.vyTrack * dt;
      if (gy < predicted - 0.07 - Math.abs(v.vyTrack) * dt * 0.5 && (v.vyTrack > 1.2 || gy < v.pos.y - 0.3)) { v.airborne = true; v.vel.y = v.vyTrack; v.pos.y = predicted; }
      else {
        const dy = gy - v.pos.y;
        v.vyTrack = lerp(v.vyTrack, clamp(dy / dt, -12, 12), 0.35);
        v.pos.y = gy;
      }
    }
    if (v.airborne) {
      v.vel.y -= GRAVITY * dt; v.pos.y += v.vel.y * dt;
      if (v.pos.y <= gy) {
        const impact = -v.vel.y;
        v.pos.y = gy; v.vel.y = 0; v.vyTrack = 0; v.airborne = false;
        v.pitchV -= clamp(impact * 0.02, 0, 0.25);
        if (impact > 3.5) { bus.emit('vehicle:land', { vehicle: v, speed: impact }); if (impact > 9) v.damage((impact - 9) * 2.2); }
      }
    }
    v.gy = gy; v.hf = hf; v.hr = hr;

    // --- water
    if (v.pos.y < world.seaLevel + 0.05 && world.isWater(v.pos.x, v.pos.z) && !v.sunk) {
      v.sunk = true;
      bus.emit('vehicle:splash', { vehicle: v });
    }

    // --- rpm for the engine note (fake 5-speed box)
    const a = Math.abs(v.speed), span = Math.max(6, top / 5);
    v.gear = Math.min(5, 1 + Math.floor(a / span));
    const inGear = (a - (v.gear - 1) * span) / span;
    const target = occupied ? clamp(0.16 + 0.62 * clamp(inGear, 0, 1) + 0.2 * Math.abs(thr) + v.spin * 0.3, 0, 1) : 0;
    v.rpm += (target - v.rpm) * Math.min(1, 7 * dt);

    // --- sleep
    if (!occupied && a < 0.08 && Math.abs(v.lat) < 0.08 && !v.airborne) {
      v.restT += dt;
      if (v.restT > 0.6) { v.awake = false; v.vel.set(0, 0, 0); v.speed = 0; v.yawRate = 0; v.slip = 0; v.prev.x = v.pos.x; v.prev.y = v.pos.y; v.prev.z = v.pos.z; v.prev.h = v.heading; }
    } else v.restT = 0;
  }
  const VEH_OPTS = { vehicle: true };

  function crash(v, impact, other, x, z) {
    if (impact < 1.6) {
      if (impact > 0.2 && Math.abs(v.speed) > 5 && v.scrapeCool <= 0) { v.scrapeCool = 0.35; game.audio.play('scrape', { x, z, volume: clamp(Math.abs(v.speed) / 25, 0.2, 0.8) }); }
      return;
    }
    if (v.crashCool > 0) return;
    v.crashCool = 0.3;
    v.damage(Math.max(0, impact - 3) * 1.25);
    bus.emit('vehicle:crash', { vehicle: v, speed: impact, other: other || null, x, z });
  }

  function collideVehicles() {
    for (let i = 0; i < list.length; i++) {
      const A = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const B = list[j];
        if (!A.awake && !B.awake) continue;
        const dx = A.pos.x - B.pos.x, dz = A.pos.z - B.pos.z, lim = A.bound + B.bound;
        if (dx > lim || dx < -lim || dz > lim || dz < -lim || dx * dx + dz * dz > lim * lim) continue;
        if (Math.abs(A.pos.y - B.pos.y) > Math.min(A.height, B.height) * 0.9) continue;
        // deepest circle pair
        const sa = Math.sin(A.heading), ca = Math.cos(A.heading), sb = Math.sin(B.heading), cb = Math.cos(B.heading);
        let best = 0, nx = 0, nz = 0, offA = 0, offB = 0, cx = 0, cz = 0;
        for (const oa of A.circles) {
          const ax = A.pos.x + sa * oa, az = A.pos.z + ca * oa;
          for (const ob of B.circles) {
            const bx = B.pos.x + sb * ob, bz = B.pos.z + cb * ob;
            const ex = ax - bx, ez = az - bz, d = Math.hypot(ex, ez), pen = A.radius + B.radius - d;
            if (pen > best) { best = pen; nx = d > 1e-4 ? ex / d : 1; nz = d > 1e-4 ? ez / d : 0; offA = oa; offB = ob; cx = (ax + bx) / 2; cz = (az + bz) / 2; }
          }
        }
        if (best <= 0) continue;
        const mA = A.spec.mass || 1200, mB = B.spec.mass || 1200, inv = 1 / (mA + mB);
        A.pos.x += nx * best * mB * inv; A.pos.z += nz * best * mB * inv;
        B.pos.x -= nx * best * mA * inv; B.pos.z -= nz * best * mA * inv;
        const rvx = A.vel.x - B.vel.x, rvz = A.vel.z - B.vel.z, vrel = rvx * nx + rvz * nz;
        if (vrel < 0) {
          const jimp = (-(1 + 0.25) * vrel) / (1 / mA + 1 / mB);
          A.vel.x += (jimp / mA) * nx; A.vel.z += (jimp / mA) * nz;
          B.vel.x -= (jimp / mB) * nx; B.vel.z -= (jimp / mB) * nz;
          const pl = nx * ca - nz * sa, pl2 = -(nx * cb - nz * sb);
          A.yawRate += clamp(offA * pl * (jimp / mA) * 0.06, -1.5, 1.5);
          B.yawRate += clamp(offB * pl2 * (jimp / mB) * 0.06, -1.5, 1.5);
          const impact = -vrel;
          if (!B.awake) { B.wake(); }
          if (!A.awake) { A.wake(); }
          A.speed = A.vel.x * sa + A.vel.z * ca; B.speed = B.vel.x * sb + B.vel.z * cb;
          crash(A, impact * (mB * inv) * 2, B, cx, cz);
          crash(B, impact * (mA * inv) * 2, A, cx, cz);
        } else { if (!B.awake && best > 0.02) B.wake(); if (!A.awake && best > 0.02) A.wake(); }
      }
    }
  }

  function update(dt) {
    for (const v of list) if (v.awake || v.driver || v.ai) { v.awake = true; step(v, dt); }
    collideVehicles();
  }

  // ---------------------------------------------------------------- visuals
  function visuals(t, dt, alpha, night, camPos) {
    const headOn = night > 0.32;
    for (const v of list) {
      const dxc = v.pos.x - camPos.x, dzc = v.pos.z - camPos.z, d2 = dxc * dxc + dzc * dzc;
      const visible = d2 < game.quality.vehicleDistance * game.quality.vehicleDistance;
      if (v.group.visible !== visible) v.group.visible = visible;
      if (!visible) continue;
      const ud = v.ud, near = d2 < 70 * 70;
      if (v.awake) {
        // body lean: spring towards the load transfer
        const k = v.twoWheel ? -1 : 1;
        const rollT = v.twoWheel ? clamp(-v.latAcc * 0.035, -0.5, 0.5) : clamp(v.latAcc * 0.0085, -0.085, 0.085) + clamp(v.lat * 0.012, -0.05, 0.05);
        const pitchT = clamp(-v.longAcc * 0.0052, -0.05, 0.06) * (v.twoWheel ? 0.6 : 1);
        v.rollV += ((rollT - v.roll) * 90 - v.rollV * 13) * dt; v.roll += v.rollV * dt;
        v.pitchV += ((pitchT - v.pitch) * 110 - v.pitchV * 12) * dt; v.pitch += v.pitchV * dt;
        v.roll = clamp(v.roll, -0.6, 0.6); v.pitch = clamp(v.pitch, -0.2, 0.2);
        if (ud.body) { ud.body.rotation.z = v.roll * (k > 0 ? 1 : 1); ud.body.rotation.x = v.pitch; }
        // terrain pitch (ramps, kerbs) + a little nose-down in the air
        const tp = v.airborne ? v.tPitch + (0.1 - v.tPitch) * damp(1.5, dt) : Math.atan2((v.hr ?? v.pos.y) - (v.hf ?? v.pos.y), v.wheelbase);
        v.tPitch += (tp - v.tPitch) * damp(14, dt);
        // wheels
        const wr = v.spec.wheelRadius || 0.35;
        v.wheelRot += (v.speed / wr) * dt * (1 + v.spin * 2.5);
        const wheels = ud.wheels || [], hbLock = v.controls.handbrake > 0.5 && Math.abs(v.speed) > 1;
        for (let i = 0; i < wheels.length; i++) {
          const rear = v.twoWheel ? i === 1 : i >= 2;
          if (!(rear && hbLock)) wheels[i].rotation.x = v.wheelRot;
        }
        const maxAngle = lerp(0.55, 0.12, smoothstep(0, 30, Math.abs(v.speed)));
        for (const p of ud.steer || []) p.rotation.y = -v.steer * maxAngle;
      }
      v.sync(v.awake ? alpha : 1);
      // lights
      const occupied = !!(v.driver || v.ai);
      const L = v.lights;
      const head = headOn && occupied ? 1 : 0, brake = occupied && (v.controls.brake > 0.1 || (v.controls.throttle < 0 && v.speed > 1)) ? 1 : 0, rev = occupied && v.speed < -0.4 && v.controls.throttle < 0 ? 1 : 0;
      if (v.siren) v.sirenT += dt; else v.sirenT = 0;
      if (v.siren || v._sirenOn) {
        v._sirenT = (v._sirenT || 0) - dt;
        if (v.siren !== !!v._sirenOn || v._sirenT <= 0) { v._sirenOn = v.siren; v._sirenT = 0.15; game.audio.siren(v.id, v.siren, v.pos.x, v.pos.z); }
      }
      if (ud.setLights && (L.head !== head || L.brake !== brake || L.reverse !== rev || v.siren || L.siren !== 0)) {
        L.head = head; L.brake = brake; L.reverse = rev; L.siren = v.siren ? v.sirenT : 0;
        try { ud.setLights({ head, brake, reverse: rev, siren: v.siren ? Math.max(0.001, v.sirenT) : 0 }); } catch (err) { /* ignore */ }
      }
      if (v.glowMesh) { const show = (head || brake || v.siren) && !v.airborne; if (v.glowMesh.visible !== !!show) v.glowMesh.visible = !!show; }
      // seated driver animation
      const d = v.driver;
      if (d && d.group && d.group.userData.seat && near) {
        M.animateCharacter(modelOf(d.group), { state: 'drive', speed: Math.abs(v.speed), steer: v.steer, seat: ud.seats && ud.seats[0], vehicle: v.group }, t, dt);
        placeSeated(d.group);
      }
      // effects
      if (near && game.fx) {
        if (v.health < 45) {
          v.smokeT -= dt;
          if (v.smokeT <= 0) {
            v.smokeT = v.health < 20 ? 0.07 : 0.16;
            const p = v.local(0, v.half.l * 0.72);
            game.fx.smoke(p.x, v.pos.y + v.height * 0.55, p.z, v.health < 20 ? 0.16 : 0.42, v.health < 20 ? 1.1 : 0.7);
          }
        }
        if ((v.slip > 0.3 || v.spin > 0.25) && !v.airborne && Math.abs(v.speed) + Math.abs(v.lat) > 3) {
          v.dustT -= dt;
          if (v.dustT <= 0) {
            v.dustT = 0.05;
            const soft = !world.layout.inHull(v.pos.x, v.pos.z) && v.pos.y < 0.5;
            const p = v.local((Math.random() - 0.5) * v.half.w * 1.6, -v.half.l * 0.7);
            game.fx.puff(p.x, v.pos.y + 0.15, p.z, soft ? 0xe2d2a6 : 0xd9dadb, soft ? 0.5 : 0.32 * Math.max(v.slip, v.spin), 0.9);
          }
          if (game.fx.skid && !v.twoWheel) game.fx.skid(v);
        } else if (v.skidOn) { v.skidOn = false; }
      }
    }
  }

  return { list, group, spawn, remove, nearest, setDriver, eject, seat, placeSeated, update, visuals, updateBystanders, bystanders };
}
