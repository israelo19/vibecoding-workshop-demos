// The platformer controller. Deterministic, fixed-step, tuned for precise hops:
// quick acceleration, firm friction, coyote time, jump buffering, variable jump height, air control, double jump.
import { distanceToPart, contact } from './collide.js';

const WALK_Y = 0.7; // surfaces with normal.y above this can be stood on (≈45°)
const SKIN = 0.06;
const STEP_H = 0.6; // ledges up to this tall are walked onto without jumping
const TAU = Math.PI * 2;

function approach(v, target, maxDelta) {
  const d = target - v;
  if (d > maxDelta) return v + maxDelta;
  if (d < -maxDelta) return v - maxDelta;
  return target;
}
function angleDelta(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export class Player {
  constructor(engine) {
    this.engine = engine;
    this.radius = 0.5;
    this.height = 2.0;
    this.sphereY = [0.5, 1.0, 1.5];
    this.candidates = [];
    this.pt = { x: 0, y: 0, z: 0 };
    this.pv = { x: 0, y: 0, z: 0 };
    this.resetTuning();
    this.resetState(0, 3, 0, 0);
  }

  resetTuning() {
    this.speed = 10;
    this.jumpPower = 20;
    this.doubleJump = false;
    this.frozen = false;
    this.airControl = 1;
  }

  resetState(x, y, z, facingDeg) {
    this.x = x; this.y = y; this.z = z;
    this.prevX = x; this.prevY = y; this.prevZ = z;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.ex = 0; this.ez = 0; // external horizontal velocity (conveyors, knocks, inherited platform motion)
    this.yaw = (facingDeg || 0) * Math.PI / 180;
    this.prevYaw = this.yaw;
    this.grounded = false;
    this.groundPart = null;
    this.groundSlippery = false;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.jumpsUsed = 0;
    this.jumpHeldLast = false;
    this.jumping = false; // rising because of a jump (variable height applies)
    this.dead = false;
    this.deadTimer = 0;
    this.landTimer = 0;
    this.airTime = 0;
    this.state = 'idle';
    this.moveSpeed = 0;
    this.stepTimer = 0;
    this.emote = null; this.emoteTimer = 0;
    this.crush = 0;
  }

  get centerY() { return this.y + 1.0; }
  // conveniences for tests and tools (window.__pegtown.player)
  get pos() { return { x: this.x, y: this.y, z: this.z }; }
  get onGround() { return this.grounded; }

  teleport(x, y, z, keepVelocity = false) {
    this.x = x; this.y = y; this.z = z;
    this.prevX = x; this.prevY = y; this.prevZ = z;
    if (!keepVelocity) { this.vx = this.vy = this.vz = 0; this.ex = this.ez = 0; }
    this.grounded = false; this.groundPart = null; this.coyote = 0;
  }

  /* ------------------------------------------------------------------ collision */

  // Push the three body spheres out of solid parts. Returns flags about what was hit.
  collide() {
    const world = this.engine.world;
    const r = this.radius;
    const cand = this.candidates;
    world.query(this.x - r - 0.4, this.y - 0.5, this.z - r - 0.4, this.x + r + 0.4, this.y + this.height + 0.4, this.z + r + 0.4, cand);
    let ground = null, groundNy = 0, ceil = false, bounced = null, killed = false, wallPart = null, pushed = false, lowWall = false;
    for (let iter = 0; iter < 4; iter++) {
      let any = false;
      for (let i = 0; i < cand.length; i++) {
        const part = cand[i];
        if (!part.solid || part.destroyed) continue;
        for (let s = 0; s < 3; s++) {
          const cy = this.y + this.sphereY[s];
          const d = distanceToPart(part, this.x, cy, this.z);
          if (d >= r + SKIN) continue;
          if (iter === 0) {
            if (part.wantsTouch) world.noteTouch(part);
            if (part.kill) killed = true;
          }
          const nx = contact.nx, ny = contact.ny, nz = contact.nz;
          if (s === 0 && ny > WALK_Y && d < r + 0.02) {
            // standing contact (within a hair of the surface)
            if (!ground || ny > groundNy) { ground = part; groundNy = ny; }
            if (part.bounce > 0) bounced = part;
          }
          if (d >= r) continue;
          const depth = r - d;
          any = true;
          if (depth > 0.002) pushed = true;
          if (s === 0 && ny > WALK_Y) {
            this.y += depth / ny;
          } else if (ny < -WALK_Y) {
            this.y -= depth / -ny;
            ceil = true;
            if (this.vy > 0) this.vy = 0;
            if (part.dynamic && part.vy < 0 && this.vy > part.vy) this.vy = part.vy;
          } else {
            const hl = Math.sqrt(nx * nx + nz * nz);
            let hx, hz;
            if (hl > 0.5) {
              hx = nx / hl; hz = nz / hl;
              const push = depth / hl;
              this.x += hx * push; this.z += hz * push;
            } else {
              this.x += nx * depth; this.y += ny * depth; this.z += nz * depth;
              hx = hl > 1e-6 ? nx / hl : 0; hz = hl > 1e-6 ? nz / hl : 0;
            }
            wallPart = part;
            // a low obstacle (kerb, pad, stair) may be stepped onto: remember that we hit one
            if (s === 0 && cy - ny * d - this.y < STEP_H + 0.04) lowWall = true;
            // lose the velocity going into the wall
            let vn = this.vx * hx + this.vz * hz;
            if (vn < 0) { this.vx -= vn * hx; this.vz -= vn * hz; }
            vn = this.ex * hx + this.ez * hz;
            if (vn < 0) { this.ex -= vn * hx; this.ez -= vn * hz; }
            if (part.dynamic) {
              // a moving part shoves the player along with it (sweeper bars, pistons)
              const pv = world.pointVelocity(part, this.x, cy, this.z, this.pv);
              const pn = pv.x * hx + pv.z * hz;
              if (pn > 0.5) {
                const have = (this.vx + this.ex) * hx + (this.vz + this.ez) * hz;
                const want = pn * 1.15 + 1.5;
                if (have < want) { this.ex += (want - have) * hx; this.ez += (want - have) * hz; }
                if (pn > 5 && this.grounded && this.vy < 5) { this.vy = 5; this.shoved = true; }
              }
            }
            if (part.bounce > 0 && !this.bumpCooldown) {
              const b = part.bounce * 0.55;
              this.ex += hx * b; this.ez += hz * b;
              if (this.vy < part.bounce * 0.3) this.vy = part.bounce * 0.3;
              this.bumpCooldown = 8;
              this.engine.sfx('bounce');
              this.jumping = false;
            }
          }
        }
      }
      if (!any) break;
    }
    this.hit.ground = ground; this.hit.groundNy = groundNy; this.hit.ceil = ceil;
    this.hit.bounced = bounced; this.hit.killed = killed; this.hit.wall = wallPart;
    this.hit.pushed = pushed; this.hit.lowWall = lowWall;
    return this.hit;
  }

  // Classic step-up: lift, move, drop. Returns the part we ended up standing on, or null (state untouched).
  tryStepUp(bx, by, bz, dx, dz, bvx, bvz, bex, bez) {
    const sx = this.x, sy = this.y, sz = this.z, svx = this.vx, svy = this.vy, svz = this.vz, sex = this.ex, sez = this.ez;
    const restore = () => { this.x = sx; this.y = sy; this.z = sz; this.vx = svx; this.vy = svy; this.vz = svz; this.ex = sex; this.ez = sez; return null; };
    this.x = bx; this.y = by + STEP_H; this.z = bz;
    if (this.collide().pushed) return restore(); // no headroom
    this.vx = bvx; this.vz = bvz; this.ex = bex; this.ez = bez; this.vy = 0;
    // reach far enough over the lip for the feet to land on top, however slowly we were going
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return restore();
    const reach = Math.max(len, 0.3) / len;
    dx *= reach; dz *= reach;
    this.x += dx; this.z += dz;
    this.collide();
    // settle down gently, so the first thing the feet meet is the top of the kerb
    let hit = null;
    for (let k = 0; k < 7; k++) {
      this.y -= (STEP_H + 0.05) / 7;
      hit = this.collide();
      if (hit.ground) break;
    }
    if (!hit.ground || this.y < by + 0.03 || this.y > by + STEP_H + 0.03) return restore();
    const before = (sx - bx) * dx + (sz - bz) * dz, after = (this.x - bx) * dx + (this.z - bz) * dz;
    if (after <= before + 1e-5) return restore();
    this.vy = 0;
    return hit.ground;
  }

  // Non-solid parts that still care about being touched (zones, kill volumes, ghost bounce pads).
  senseTriggers() {
    const world = this.engine.world;
    const r = this.radius;
    const cand = world.query(this.x - r, this.y, this.z - r, this.x + r, this.y + this.height, this.z + r, this.candidates);
    let killed = false;
    for (let i = 0; i < cand.length; i++) {
      const part = cand[i];
      if (part.solid || !part.sensor || part.destroyed) continue;
      let touching = false;
      for (let s = 0; s < 3 && !touching; s++) {
        if (distanceToPart(part, this.x, this.y + this.sphereY[s], this.z) < r) touching = true;
      }
      if (!touching) continue;
      if (part.wantsTouch) world.noteTouch(part);
      if (part.kill) killed = true;
      if (part.bounce > 0 && this.vy < part.bounce * 0.5) {
        this.vy = part.bounce; this.jumping = false; this.jumpsUsed = 1; this.grounded = false;
        this.engine.sfx('bounce');
      }
    }
    return killed;
  }

  /* ------------------------------------------------------------------ step */

  step(dt, input) {
    const engine = this.engine;
    const world = engine.world;
    this.prevX = this.x; this.prevY = this.y; this.prevZ = this.z; this.prevYaw = this.yaw;
    if (this.bumpCooldown) this.bumpCooldown--;
    if (this.emoteTimer > 0) { this.emoteTimer -= dt; if (this.emoteTimer <= 0) this.emote = null; }

    if (this.dead) {
      this.deadTimer -= dt;
      if (this.deadTimer <= 0) engine.respawnPlayer();
      return;
    }

    // nothing has been built (yet): wait in mid-air instead of falling and respawning forever
    if (world.partCount === 0) { this.vx = this.vy = this.vz = 0; this.ex = this.ez = 0; this.state = 'idle'; this.moveSpeed = 0; return; }

    const g = engine.game.gravity;
    const wasGrounded = this.grounded;
    let platVX = 0, platVY = 0, platVZ = 0;

    // --- ride whatever we are standing on
    const gp = this.groundPart;
    if (wasGrounded && gp && !gp.destroyed) {
      if (gp.dynamic) {
        const pt = this.pt; pt.x = this.x; pt.y = this.y; pt.z = this.z;
        const dyaw = world.carryPoint(gp, pt);
        platVX = (pt.x - this.x) / dt; platVY = (pt.y - this.y) / dt; platVZ = (pt.z - this.z) / dt;
        this.x = pt.x; this.y = pt.y; this.z = pt.z;
        this.yaw += dyaw;
      }
      if (gp.conveyor) {
        const c = gp.conveyor;
        this.x += c[0] * dt; this.y += c[1] * dt; this.z += c[2] * dt;
        platVX += c[0]; platVZ += c[2];
      }
    }

    // --- input
    const locked = this.frozen || engine.game.over || engine.inputLocked;
    let wishX = 0, wishZ = 0, jumpHeld = false;
    if (!locked && input) {
      wishX = input.x; wishZ = input.z; jumpHeld = input.jump;
      const l = Math.hypot(wishX, wishZ);
      if (l > 1) { wishX /= l; wishZ /= l; }
    }
    const jumpPressed = jumpHeld && !this.jumpHeldLast;
    this.jumpHeldLast = jumpHeld;

    // --- horizontal velocity
    const hasInput = wishX !== 0 || wishZ !== 0;
    const tx = wishX * this.speed, tz = wishZ * this.speed;
    let accel;
    if (this.grounded) {
      if (this.groundSlippery) accel = hasInput ? 9 : 2.2;
      else if (hasInput) {
        // turning around is snappier than starting off
        const dot = this.vx * tx + this.vz * tz;
        accel = dot < 0 ? 130 : 85;
      } else accel = 75;
    } else accel = (hasInput ? 46 : 8) * this.airControl;
    const dvx = tx - this.vx, dvz = tz - this.vz;
    const dl = Math.hypot(dvx, dvz);
    const maxD = accel * dt;
    if (dl <= maxD || dl === 0) { this.vx = tx; this.vz = tz; }
    else { this.vx += (dvx / dl) * maxD; this.vz += (dvz / dl) * maxD; }

    // external velocity bleeds off (fast on the ground, slowly in the air)
    const decay = this.grounded ? (this.groundSlippery ? 0.6 : 9) : 0.7;
    const k = Math.exp(-decay * dt);
    this.ex *= k; this.ez *= k;
    if (Math.abs(this.ex) < 0.01) this.ex = 0;
    if (Math.abs(this.ez) < 0.01) this.ez = 0;

    // --- jumping
    if (jumpPressed) this.jumpBuffer = 0.13;
    else if (this.jumpBuffer > 0) this.jumpBuffer -= dt;
    if (this.coyote > 0) this.coyote -= dt;
    let jumped = false;
    if (this.jumpBuffer > 0 && this.jumpPower > 0) {
      if (this.grounded || this.coyote > 0) {
        this.vy = this.jumpPower + Math.max(0, platVY);
        this.ex += platVX; this.ez += platVZ;
        this.jumpsUsed = 1; this.jumping = true; jumped = true;
        this.grounded = false; this.groundPart = null; this.coyote = 0; this.jumpBuffer = 0;
        engine.sfx('jump');
        engine.fxBurst('dust', this.x, this.y + 0.1, this.z, { count: 6 });
      } else if (this.doubleJump && this.jumpsUsed < 2) {
        this.vy = this.jumpPower * 0.92;
        this.jumpsUsed = 2; this.jumping = true; jumped = true; this.jumpBuffer = 0;
        engine.sfx('double-jump');
        engine.fxBurst('poof', this.x, this.y + 0.2, this.z, { count: 8, scale: 0.6 });
      }
    }

    // --- gravity (lighter while rising with the button held = variable jump height)
    if (!this.grounded || jumped) {
      let gs = 1;
      if (this.vy > 0) { if (this.jumping && !jumpHeld) gs = 2.6; }
      else gs = 1.25;
      this.vy -= g * gs * dt;
      if (this.vy < -60) this.vy = -60;
      if (this.vy <= 0) this.jumping = false;
    } else {
      this.vy -= g * dt; // keeps us pressed onto the ground; cancelled by the ground contact
    }

    // --- move and collide, in small sub-steps so nothing tunnels
    const mvx = this.vx + this.ex, mvz = this.vz + this.ez;
    const dist = Math.max(Math.abs(mvx), Math.abs(this.vy), Math.abs(mvz)) * dt;
    const n = Math.min(8, Math.max(1, Math.ceil(dist / 0.22)));
    const sdt = dt / n;
    let ground = null, killed = false, bounced = null, hitCeil = false, impact = 0, lowWall = false;
    this.shoved = false;
    const bx = this.x, by = this.y, bz = this.z, bvx = this.vx, bvz = this.vz, bex = this.ex, bez = this.ez;
    for (let i = 0; i < n; i++) {
      this.x += (this.vx + this.ex) * sdt; this.y += this.vy * sdt; this.z += (this.vz + this.ez) * sdt;
      const vyBefore = this.vy;
      const hit = this.collide();
      if (hit.killed) killed = true;
      if (hit.ceil) hitCeil = true;
      if (hit.lowWall) lowWall = true;
      ground = null;
      if (hit.ground && this.vy <= 1.5) {
        ground = hit.ground;
        if (hit.bounced) bounced = hit.bounced;
        if (this.vy < 0) { if (-vyBefore > impact) impact = -vyBefore; this.vy = 0; }
      }
    }

    // --- walked into a kerb / pad / stair: step up onto it
    if (lowWall && !jumped && !this.shoved && (wasGrounded || ground) && this.vy <= 0.01 && (mvx !== 0 || mvz !== 0)) {
      const stepped = this.tryStepUp(bx, by, bz, mvx * dt, mvz * dt, bvx, bvz, bex, bez);
      if (stepped) ground = stepped;
    }

    // --- stick to the ground when walking down slopes and over small lips
    if (!ground && wasGrounded && !jumped && !this.shoved && this.vy <= 0) {
      const sx = this.x, sy = this.y, sz = this.z, svy = this.vy;
      this.y -= 0.36;
      const hit = this.collide();
      if (hit.ground) { ground = hit.ground; this.vy = 0; if (hit.bounced) bounced = hit.bounced; if (hit.killed) killed = true; }
      else { this.x = sx; this.y = sy; this.z = sz; this.vy = svy; this.collide(); }
    }

    if (this.senseTriggers()) killed = true;

    // A bounce pad touched during ANY sub-step must fire, even if the last sub-step slid off its edge
    // (fast, off-centre landings on rounded pads used to lose the bounce).
    if (bounced && !ground) ground = bounced;

    // --- ground state
    if (ground) {
      if (!wasGrounded) {
        this.landTimer = 0.16;
        if (impact > 9 || this.airTime > 0.25) {
          engine.sfx('land', { volume: Math.min(1, 0.35 + impact / 40) });
          engine.fxBurst('dust', this.x, this.y + 0.05, this.z, { count: 8 });
        }
      }
      this.grounded = true; this.groundPart = ground; this.groundSlippery = !!ground.slippery;
      this.jumpsUsed = 0; this.jumping = false; this.airTime = 0;
      this.crush = hitCeil ? this.crush + 1 : 0;
      if (bounced) {
        this.vy = bounced.bounce; this.grounded = false; this.groundPart = null; this.jumpsUsed = 1; this.jumping = false;
        this.coyote = 0;
        engine.sfx('bounce');
        engine.fxBurst('dust', this.x, this.y + 0.05, this.z, { count: 10 });
        engine.squashPart(bounced);
      }
    } else {
      if (wasGrounded && !jumped) this.coyote = 0.11;
      if (wasGrounded && !jumped && gp && !gp.destroyed) {
        // walked off a moving platform: keep its momentum
        this.ex += platVX; this.ez += platVZ;
      }
      this.grounded = false; this.groundPart = null; this.groundSlippery = false;
      this.airTime += dt;
      this.crush = 0;
    }
    if (this.landTimer > 0) this.landTimer -= dt;

    // --- facing
    if (hasInput) {
      const target = Math.atan2(wishX, wishZ);
      const d = angleDelta(this.yaw, target);
      const maxTurn = 16 * dt;
      this.yaw += Math.abs(d) < maxTurn ? d : Math.sign(d) * maxTurn;
    }

    // --- footsteps
    this.moveSpeed = Math.hypot(this.vx, this.vz);
    if (this.grounded && this.moveSpeed > 2) {
      this.stepTimer -= dt * (this.moveSpeed / 10);
      if (this.stepTimer <= 0) { this.stepTimer = 0.27; engine.sfx('step', { volume: 0.35, rate: 0.92 + ((world.stepIndex * 7919) % 100) / 600 }); }
    } else this.stepTimer = 0.1;

    // --- animation state
    if (this.emote) this.state = this.emote;
    else if (!this.grounded) this.state = this.vy > 1 ? 'jump' : 'fall';
    else if (this.landTimer > 0 && this.moveSpeed < 3) this.state = 'land';
    else if (this.moveSpeed > this.speed * 0.75) this.state = 'run';
    else if (this.moveSpeed > 0.6) this.state = 'walk';
    else this.state = 'idle';

    // --- hazards
    if (killed || this.crush > 6) { engine.killPlayer(killed ? 'hazard' : 'squash'); return; }
    if (this.y < world.fallY) engine.killPlayer('fall');
  }
}

Player.prototype.hit = { ground: null, groundNy: 0, ceil: false, bounced: null, killed: false, wall: null, pushed: false, lowWall: false };
