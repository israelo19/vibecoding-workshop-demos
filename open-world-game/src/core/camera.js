// Marlow Bay — third-person orbit-follow camera.
// Drag to orbit, wheel to zoom, C cycles near/far. It eases back behind the player when they move or drive,
// never clips through buildings (ray-casts the collision world), adds a gentle FOV kick with speed and can shake.
import * as THREE from 'three';
import { clamp, lerp, angleDiff, damp, smoothstep } from './util.js';

const ZOOMS = [{ foot: 4.6, car: 7.2 }, { foot: 7.5, car: 11.5 }, { foot: 3.0, car: 5.2 }];

export function createCameraRig(game) {
  const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.3, 2600);
  camera.rotation.order = 'YXZ';
  const rig = {
    camera, yaw: Math.PI, pitch: 0.2, dist: 5.2, zoomIndex: 0, zoomScale: 1, mode: 'follow',
    shakeAmt: 0, fovBase: 58, lastManual: -10, time: 0, viewOffsetPx: 0, sensitivity: 1, invertY: false,
  };
  const target = new THREE.Vector3(), smoothTarget = new THREE.Vector3(), desired = new THREE.Vector3();
  let curDist = 5, reverseT = 0, firstFrame = true, lookAhead = 0;
  const solid = (c) => (c.tag === 'building' || c.tag === 'landmark' || c.tag === 'wall') && c.y1 > 2.2;

  rig.cycle = () => { rig.zoomIndex = (rig.zoomIndex + 1) % ZOOMS.length; rig.zoomScale = 1; };
  rig.shake = (amount) => { rig.shakeAmt = Math.min(1, rig.shakeAmt + amount); };
  rig.snap = () => { firstFrame = true; };
  rig.lookBehind = (heading) => { rig.yaw = heading; rig.lastManual = -10; };

  function blockedDist(tx, ty, tz, dirx, diry, dirz, want) {
    // march the horizontal ray; the camera only cares about things taller than the ray at that point
    const hl = Math.hypot(dirx, dirz);
    if (hl < 1e-4) return want;
    const world = game.world;
    let best = want;
    const sx = -dirz / hl, sz = dirx / hl;
    for (const off of [0, -0.45, 0.45]) {
      const hit = world.colliders.raycast(tx + sx * off, tz + sz * off, dirx, dirz, want * hl + 0.4, (c) => solid(c));
      if (!hit) continue;
      const along = hit.dist / hl;
      const yAt = ty + diry * along;
      if (hit.collider.y1 < yAt - 0.3) continue;       // ray passes above it
      best = Math.min(best, Math.max(0.6, along - 0.35));
    }
    return best;
  }

  rig.update = (dt, look) => {
    rig.time += dt;
    const p = game.player, v = p.vehicle;
    const inCar = !!v;
    // --- manual orbit
    if (look && (look.dx || look.dy)) {
      rig.yaw -= look.dx * 0.0052 * rig.sensitivity;
      rig.pitch = clamp(rig.pitch + look.dy * 0.004 * rig.sensitivity * (rig.invertY ? -1 : 1), -0.32, 1.25);
      rig.lastManual = rig.time;
    }
    if (look && look.dragging) rig.lastManual = rig.time;
    if (look && look.wheel) rig.zoomScale = clamp(rig.zoomScale * Math.exp(look.wheel * 0.0011), 0.55, 2.3);

    // --- follow target
    const g = p.group;
    if (inCar) {
      const vg = v.group.position;
      target.set(vg.x, vg.y + v.height * 0.62 + 0.55, vg.z);
    } else target.set(g.position.x, g.position.y + 1.5, g.position.z);
    if (firstFrame) smoothTarget.copy(target);
    smoothTarget.x += (target.x - smoothTarget.x) * damp(22, dt);
    smoothTarget.z += (target.z - smoothTarget.z) * damp(22, dt);
    smoothTarget.y += (target.y - smoothTarget.y) * damp(inCar ? 9 : 12, dt);

    // --- ease back behind
    const idle = rig.time - rig.lastManual;
    const speed = inCar ? Math.abs(v.speed) : p.moveSpeed;
    if (rig.mode === 'follow' && idle > (inCar ? 0.9 : 1.6)) {
      let behind = null, rate = 0;
      if (inCar) {
        const moving = Math.hypot(v.vel.x, v.vel.z);
        if (v.speed < -2.5) reverseT += dt; else reverseT = Math.max(0, reverseT - dt * 3);
        const base = moving > 4 ? lerp(v.heading, Math.atan2(v.vel.x, v.vel.z), 0) : v.heading;
        behind = reverseT > 0.8 ? v.heading + Math.PI : base;
        // look a little into the slide so drifts feel readable
        if (moving > 6 && reverseT < 0.8) behind += clamp(angleDiff(v.heading, Math.atan2(v.vel.x, v.vel.z)), -0.6, 0.6) * 0.45;
        rate = 1.6 + smoothstep(1, 14, speed) * 3.4;
        rig.pitch += ((rig.zoomIndex === 2 ? 0.16 : 0.2) - rig.pitch) * damp(1.2, dt);
      } else if (speed > 0.6) {
        behind = p.heading; rate = 0.9 + smoothstep(2, 6, speed) * 0.8;
        // don't fight the player when they walk towards the camera
        if (Math.abs(angleDiff(rig.yaw, behind)) > 2.3) rate = 0;
        rig.pitch += (0.2 - rig.pitch) * damp(0.5, dt);
      }
      if (behind !== null && rate > 0) rig.yaw += angleDiff(rig.yaw, behind) * damp(rate, dt);
    }

    // --- desired position
    const z = ZOOMS[rig.zoomIndex];
    const base = (inCar ? z.car * (0.8 + Math.max(v.half.l, 2) * 0.1) : z.foot) * rig.zoomScale;
    const want = base + (inCar ? smoothstep(8, 45, speed) * 1.6 : 0);
    const cp = Math.cos(rig.pitch), sp = Math.sin(rig.pitch);
    const dx = -Math.sin(rig.yaw) * cp, dy = sp, dz = -Math.cos(rig.yaw) * cp;       // from target to camera
    let allowed = blockedDist(smoothTarget.x, smoothTarget.y, smoothTarget.z, dx, dy, dz, want);
    if (firstFrame) curDist = allowed;
    curDist += (allowed - curDist) * (allowed < curDist ? damp(26, dt) : damp(3.2, dt));
    curDist = Math.min(curDist, allowed + 0.6);
    desired.set(smoothTarget.x + dx * curDist, smoothTarget.y + dy * curDist, smoothTarget.z + dz * curDist);
    const floor = game.world.heightAt(desired.x, desired.z, desired.y + 2) + 0.45;
    if (desired.y < floor) desired.y = floor;
    if (desired.y < game.world.seaLevel + 0.7) desired.y = game.world.seaLevel + 0.7;

    camera.position.copy(desired);
    // look slightly ahead of the car
    lookAhead += ((inCar ? smoothstep(4, 40, speed) * 2.2 : 0) - lookAhead) * damp(3, dt);
    const lx = smoothTarget.x + (inCar ? Math.sin(v.heading) * lookAhead : 0), lz = smoothTarget.z + (inCar ? Math.cos(v.heading) * lookAhead : 0);
    camera.lookAt(lx, smoothTarget.y + (inCar ? 0.1 : 0.05), lz);

    // --- shake + fov
    if (rig.shakeAmt > 0.001) {
      const s = rig.shakeAmt * rig.shakeAmt, t = rig.time * 43;
      camera.position.x += Math.sin(t * 1.3) * 0.22 * s; camera.position.y += Math.sin(t * 1.7 + 1) * 0.18 * s;
      camera.rotation.z += Math.sin(t * 2.1 + 2) * 0.022 * s;
      rig.shakeAmt = Math.max(0, rig.shakeAmt - dt * 1.9);
    }
    const fov = rig.fovBase + (inCar ? smoothstep(10, 55, speed) * 15 : smoothstep(3, 6.5, speed) * 4);
    if (camera.near !== 0.3) { camera.near = 0.3; camera.updateProjectionMatrix(); }
    if (Math.abs(camera.fov - fov) > 0.02) { camera.fov += (fov - camera.fov) * damp(4, dt); camera.updateProjectionMatrix(); }
    firstFrame = false;
  };

  /** slow aerial drift over the bay for the title screen */
  rig.updateFlyover = (dt) => {
    rig.time += dt;
    // sweep slowly back and forth over the bay, always looking in from the sea
    const a = -0.35 + Math.sin(rig.time * 0.028 + 0.9) * 0.62;
    const r = 610 + Math.sin(rig.time * 0.041) * 40, h = 138 + Math.sin(rig.time * 0.033 + 1) * 22;
    camera.position.set(-10 + Math.sin(a) * r, h, 40 + Math.cos(a) * r);
    camera.lookAt(-40 + Math.sin(a) * 60, 14, -30);
    if (camera.fov !== 46 || camera.near !== 3) { camera.fov = 46; camera.near = 3; camera.updateProjectionMatrix(); }
    firstFrame = true;
  };

  /** turntable framing for the character creator: the UI panel covers the right-hand side */
  const creator = { yaw: 0.5, pitch: 0.06, dist: 4.1 };
  rig.resetCreator = (heading) => { creator.yaw = heading + Math.PI + 0.42; creator.pitch = 0.07; creator.dist = 4.1; };
  rig.updateCreator = (dt, look, focus) => {
    rig.time += dt;
    if (look) {
      creator.yaw -= look.dx * 0.006;
      creator.pitch = clamp(creator.pitch + look.dy * 0.003, -0.12, 0.5);
      if (look.wheel) creator.dist = clamp(creator.dist * Math.exp(look.wheel * 0.001), 2.2, 6);
    }
    const cp = Math.cos(creator.pitch), sp = Math.sin(creator.pitch);
    const ty = focus.y + 0.98;
    camera.position.set(focus.x - Math.sin(creator.yaw) * cp * creator.dist, ty + sp * creator.dist + 0.1, focus.z - Math.cos(creator.yaw) * cp * creator.dist);
    camera.lookAt(focus.x, ty, focus.z);
    if (camera.fov !== 38 || camera.near !== 0.3) { camera.fov = 38; camera.near = 0.3; camera.updateProjectionMatrix(); }
    firstFrame = true;
  };

  /** shift the picture left so the subject sits in the part of the screen the creator panel leaves free */
  rig.setViewShift = (px, w, h) => {
    if (px) camera.setViewOffset(w, h, px, 0, w, h); else camera.clearViewOffset();
    rig.viewOffsetPx = px;
  };

  return rig;
}
