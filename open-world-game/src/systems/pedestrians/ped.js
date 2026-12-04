// Marlow Bay — PEDESTRIANS: one person.
//
// Layers:   task   what they are doing when left alone   (route along pavements · go to a point · linger · hold)
//           react  short interruptions on top            (dodge · tumble · cower · flinch · sidestep · chat · emote · gesture)
// All movement is "follow a segment with a lateral offset": pavement edges come with a surveyed lane band, free moves
// build a temporary segment. Steering looks a little ahead on that line, avoids people and obstacles by sliding the
// offset sideways, and every step is resolved against world.colliders, vehicles, water and drops.
import * as THREE from 'three';
import { applyGroundSit, applyFist, applyLean } from './poses.js';

const R = 0.32, HEIGHT = 1.7, HIT_SPEED = 2.4;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const TAU = Math.PI * 2;
function angleDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; }
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const rand = (a, b) => a + Math.random() * (b - a);
const _pt = { x: 0, z: 0 };
let NEXT_ID = 1;

export class Ped {
  constructor(C, o) {
    this.C = C;
    this.id = NEXT_ID++;
    this.appearance = o.appearance;
    this.role = o.role || 'walker';
    this.scripted = !!o.scripted;
    this.behaviour = o.behaviour || 'walk';
    this.group = new THREE.Group(); this.group.name = 'ped'; this.group.rotation.order = 'YXZ';
    const y = o.y !== undefined ? o.y : C.world.heightAt(o.x, o.z, 2.2);
    this.pos = new THREE.Vector3(o.x, y, o.z);
    this.heading = o.heading || 0;
    this.onArrive = null; this.removed = false;
    // bodies (crowd LOD first; the detailed one is built when the camera gets close)
    this.crowd = null; this.full = null; this.body = null;
    this.lod = -1; this.animAcc = 0; this.simAcc = 0; this.camD = 0; this.inCone = false; this.unseenT = 0; this.seenT = 0;
    // motion
    this.spd = 0; this.vx = 0; this.vz = 0; this.vis = 0; this.gy = y; this.yOff = 0; this.tilt = 0; this.instV = 0; this.slideT = 0;
    this.vel = { x: 0, z: 0 };                                // read by the traffic brain when it brakes for people
    this.detour = 0; this.tx = o.x; this.tz = o.z; this.direct = false; this.orbit = 0; this.orbitExit = 0;
    this.cruise = o.cruise || rand(1.22, 1.62); this.laneBias = Math.random(); this.running = false;
    this.lastX = o.x; this.lastZ = o.z;
    // segment following
    this.seg = null; this.dir = 1; this.lane = 0; this.side = 0; this.sideT = 0; this.lookAhead = 1.7;
    this.fseg = { ax: 0, az: 0, bx: 0, bz: 0, ux: 0, uz: 1, len: 1, nx: 1, nz: 0, lo: -2.2, hi: 2.2, free: true, crossing: false };
    this.demand = 0; this.slow = 1; this.blocked = 0;
    // route
    this.task = null; this.route = []; this.ri = 0; this.lastNode = -1; this.prevNode = -1;
    this.xs = 0; this.xEdge = null; this.xWait = 0; this.xMin = 0; this.xMax = 0; this.crossing = false; this.finalTarget = null;
    // behaviour
    this.react = null; this.spot = null; this.partner = null; this.memo = {};
    this.near = []; this.thinkT = Math.random() * 0.2; this.age = 0;
    this.dodgeCool = 0; this.hitCool = 0; this.nudgeCool = 0; this.chatCool = rand(4, 30); this.waveCool = rand(2, 25); this.cowerCool = 0; this.bumpCool = 0; this.flinchCool = 0;
    this.look = 0; this.lookT = 0; this.glanceT = 0; this.glanceCool = rand(0, 6);
    this.gs = 0; this.gsT = 0; this.dazed = 0; this.fw = 0; this.fwT = 0; this.lw = 0; this.lwT = 0;
    this.stuckT = 0; this.stuckX = o.x; this.stuckZ = o.z; this.stuckN = 0; this.roadT = 0; this.wetT = 0; this.insideT = 0; this.hurry = 0;
    this.noCollide = false; this.wasHit = 0; this.anim = 'idle'; this.animSpeed = 0; this.shown = 'idle'; this.detached = false; this.fade = 1;
    this.sitLift = 0; this.faceT = null; this.spotCool = rand(0, 40); this.visible = true; this.losT = Math.random(); this.xHurry = false; this.xFrom = -1; this.xFace = 0; this.ejected = false; this.name = null;
    if (o.body) this.adoptBody(o.body); else this.setBody(this.buildBody(!!o.full));
    this.sync(0, true);
  }

  // ------------------------------------------------------------------ public contract
  get state() {
    const r = this.react;
    if (r) return r.kind === 'tumble' ? (r.phase < 2 ? 'tumble' : r.phase === 2 ? 'down' : r.phase === 3 ? 'getting-up' : 'gesture') : r.kind;
    const t = this.task;
    if (!t) return 'idle';
    if (t.type === 'route') return this.xs === 2 ? 'wait-cross' : this.xs === 3 ? 'cross' : this.running ? 'run' : 'walk';
    if (t.type === 'go') return this.running ? 'run' : 'walk';
    if (t.type === 'linger') return t.anim === 'talk' ? 'talk' : t.anim === 'sit' || t.anim === 'ground' ? 'sit' : 'idle';
    return t.type === 'hold' ? (this.behaviour === 'wait' ? 'wait' : 'idle') : 'idle';
  }
  get speed() { return this.vis; }
  /** Walk to a point (routes along pavements when it is far). Calls ped.onArrive(ped) when there. */
  goTo(x, z, opts = {}) {
    if (this.removed) return this;
    const C = this.C, net = C.net, p = this.pos;
    this.leaveSpot(); this.endChat();
    if (this.react && this.react.kind !== 'tumble' && this.react.kind !== 'dodge') this.react = null;
    this.cruise = opts.speed || (opts.run ? 3.4 : this.cruise);
    this.finalTarget = { x, z, face: opts.heading === undefined ? null : opts.heading };
    const d = Math.hypot(x - p.x, z - p.z);
    let path = null;
    // far, out of sight, or the straight line would mean jaywalking → go round by the pavements and crosswalks
    if (d > 22 || (d > 6 && !C.world.colliders.lineOfSight(p.x, p.z, x, z, solidAny)) || (d > 4 && !net.onRoad(p.x, p.z) && net.crossesRoad(p.x, p.z, x, z, 3.5))) {
      const ne = net.nearestEdge(p.x, p.z, 60), n1 = net.nearestNode(x, z, 80);
      if (ne && n1) {
        const e = ne.e;
        const pa = net.findPath(e.a, n1.id), pb = net.findPath(e.b, n1.id);
        const la = pa ? pathLen(net, pa) + ne.s : Infinity, lb = pb ? pathLen(net, pb) + (e.len - ne.s) : Infinity;
        path = la <= lb ? pa : pb;
        if (path && path.length >= 2 && pathLen(net, path) > d * 3 + 60) path = null;      // absurd detour: just walk
      }
    }
    if (path && path.length >= 2) {
      const first = net.N[path[0]];
      if (Math.hypot(first.x - p.x, first.z - p.z) > 1.2) this.startGo(first.x, first.z, { then: 'route', path });
      else this.startRoute(path, 1);
    } else this.startGo(x, z, { final: true, face: this.finalTarget.face });
    return this;
  }
  /** Play an animation state on the spot for a while (any character state, plus 'fist' and 'ground'). */
  emote(state, seconds = 2) {
    if (this.removed) return this;
    if (this.react && (this.react.kind === 'tumble' || this.react.kind === 'dodge')) return this;
    this.react = { kind: 'emote', state: String(state || 'wave'), t: 0, dur: Math.max(0.2, +seconds || 2) };
    return this;
  }
  remove() { this.C.removePed(this); }
  /** turn to face a point (smoothly) */
  face(x, z) { this.faceT = Math.atan2(x - this.pos.x, z - this.pos.z); return this; }

  // ------------------------------------------------------------------ bodies
  buildBody(full) {
    const M = this.C.M;
    const b = full ? M.buildCharacter(this.appearance) : M.buildCrowdCharacter(this.appearance);
    const mesh = b.userData && b.userData.mesh;
    if (mesh) { mesh.receiveShadow = false; }
    return b;
  }
  setBody(b) {
    if (this.body === b) return;
    const old = this.body;
    if (old && b.userData && old.userData && old.userData.anim) b.userData.anim = old.userData.anim;   // one animation state, two skins
    if (old) this.group.remove(old);
    this.group.add(b); this.body = b;
    if (b.userData && b.userData.lod) this.crowd = b; else this.full = b;
  }
  /** take over an existing character group (an ejected driver) as this ped's body */
  adoptBody(g) {
    const model = g.userData && g.userData.joints ? g : (g.children.find((c) => c.userData && c.userData.joints) || g);
    model.removeFromParent(); model.position.set(0, 0, 0); model.rotation.set(0, 0, 0); model.scale.set(1, 1, 1); model.visible = true;
    const old = this.body; if (old) { this.group.remove(old); disposeBody(old); }
    this.group.add(model); this.body = model;
    if (model.userData && model.userData.lod) { this.crowd = model; this.full = null; } else { this.full = model; this.crowd = null; }
  }
  dispose() {
    if (this.crowd) disposeBody(this.crowd);
    if (this.full && this.full !== this.crowd) disposeBody(this.full);
    this.crowd = this.full = this.body = null;
  }

  // ------------------------------------------------------------------ tasks
  startRoute(nodes, startIndex = 1) {
    const net = this.C.net;
    this.route = nodes; this.ri = startIndex; this.xs = 0; this.crossing = false;
    this.task = this.task && this.task.type === 'route' ? this.task : { type: 'route' };
    this.task.type = 'route';
    if (nodes.length < 2 || startIndex >= nodes.length) { this.task = null; return; }
    const e = net.edgeBetween(nodes[startIndex - 1], nodes[startIndex]);
    if (!e) { this.task = null; return; }
    this.prevNode = nodes[startIndex - 1];
    if (e.crossing) {
      const n = net.N[nodes[startIndex - 1]];
      // only wait at the kerb if we are actually standing at it (not already half way over)
      if (Math.hypot(n.x - this.pos.x, n.z - this.pos.z) < 4) this.toKerb(e, nodes[startIndex - 1]);
      else { this.setSeg(e, nodes[startIndex - 1]); this.xs = 3; this.crossing = true; }
    } else this.setSeg(e, nodes[startIndex - 1]);
  }
  startGo(x, z, o = {}) {
    const p = this.pos, f = this.fseg;
    f.ax = p.x; f.az = p.z; f.bx = x; f.bz = z;
    const dx = x - p.x, dz = z - p.z, len = Math.hypot(dx, dz) || 1e-3;
    f.ux = dx / len; f.uz = dz / len; f.len = len; f.nx = f.uz; f.nz = -f.ux; f.lo = -(o.band || 2.2); f.hi = o.band || 2.2;
    this.seg = f; this.dir = 1; this.lane = 0; this.side = 0; this.sideT = 0; this.detour = 0;
    this.task = { type: 'go', final: !!o.final, face: o.face === undefined ? null : o.face, then: o.then || null, path: o.path || null, spot: o.spot || null, r: o.r || 0.22, linger: o.linger || null, t: 0, max: len / Math.max(0.6, this.cruise) * 2.5 + 6 };
    this.xs = 0; this.crossing = false;
  }
  startLinger(dur, anim = 'idle', face = null, o = {}) {
    this.task = { type: 'linger', t: 0, dur, anim, face, lookBase: o.look === undefined ? null : o.look, sway: Math.random() * 10, spot: o.spot || null, wave: o.wave || 0 };
    this.spd = 0;
  }
  startHold() { this.task = { type: 'hold', t: 0 }; this.spd = 0; this.anchor = { x: this.pos.x, z: this.pos.z, heading: this.heading }; }

  setSeg(e, fromNode) {
    const net = this.C.net;
    net.survey(e);
    this.seg = e; this.dir = fromNode === e.a ? 1 : -1;
    const w = e.hi - e.lo, mid = (e.lo + e.hi) / 2;
    const rdot = -(e.uz * this.dir) * e.nx + (e.ux * this.dir) * e.nz;                 // right-of-travel · n
    this.lane = clamp(mid + (rdot >= 0 ? 1 : -1) * w * (0.08 + 0.36 * this.laneBias), e.lo, e.hi);
    this.side *= 0.4; this.sideT = 0; this.detour = 0;
  }
  toKerb(e, node) {
    const net = this.C.net, n = net.N[node];
    net.survey(e);
    const dir = node === e.a ? 1 : -1;
    const lane = clamp((this.laneBias - 0.5) * 2.0, e.lo, e.hi);
    const kx = n.x + e.ux * dir * 0.85 + e.nx * lane, kz = n.z + e.uz * dir * 0.85 + e.nz * lane;
    const p = this.pos, f = this.fseg;
    f.ax = p.x; f.az = p.z; f.bx = kx; f.bz = kz;
    const dx = kx - p.x, dz = kz - p.z, len = Math.hypot(dx, dz) || 1e-3;
    f.ux = dx / len; f.uz = dz / len; f.len = len; f.nx = f.uz; f.nz = -f.ux; f.lo = -1.2; f.hi = 1.2;
    this.seg = f; this.dir = 1; this.lane = 0; this.side = 0; this.sideT = 0;
    this.xs = 1; this.xEdge = e; this.xFrom = node; this.xWait = 0; this.xMin = rand(0.35, 1.5); this.xMax = rand(20, 34);
    this.xFace = Math.atan2(e.ux * dir, e.uz * dir);
  }

  /** decide what to do next when the current task is over */
  plan() {
    if (this.removed) return;
    const C = this.C, net = C.net, p = this.pos;
    this.running = false; this.finalTarget = null;
    if (this.memo.storm) { this.memo.storm--; if (!this.memo.storm) this.cruise = rand(1.3, 1.6); }
    if (this.scripted && this.behaviour !== 'walk') { this.startHold(); return; }
    const role = this.role;
    if (role === 'beach' || role === 'worker') { if (this.planSpots(role === 'beach' ? 'beach' : 'dock')) return; }
    // anyone else walks the pavements
    let from = this.lastNode, prev = this.prevNode;
    const here = from >= 0 ? net.N[from] : null;
    // (a node that sits inside something — the fountain, the kiosk at the end of the pier — counts as reached at its rim)
    if (!here || Math.hypot(here.x - p.x, here.z - p.z) > Math.max(3.2, net.ring[from] + 2.4) || Math.abs(here.y - p.y) > 1.2) {
      // off the network: join the nearest edge
      const ne = net.nearestEdge(p.x, p.z, 70);
      if (!ne || Math.abs((ne.e.y0 + ne.e.y1) / 2 - p.y) > 2.5) {
        const n = net.nearestNode(p.x, p.z, 120);
        if (n) {
          const d = Math.hypot(p.x - n.x, p.z - n.z) || 1, rim = net.ring[n.id] > 0 ? net.ring[n.id] + 0.5 : 0;
          this.lastNode = n.id; this.prevNode = -1;
          this.startGo(n.x + ((p.x - n.x) / d) * rim, n.z + ((p.z - n.z) / d) * rim, { then: 'plan' });
        } else this.startLinger(rand(4, 9));
        return;
      }
      const e = net.survey(ne.e);
      if (ne.d > 1.6) {
        // walk to a clear point on that pavement (not one that is inside a shelter or a kiosk)
        const off = clamp(0.4, e.lo, e.hi);
        for (const ds of JOIN_STEPS) {
          const sj = ne.s + ds; if (sj < 0.5 || sj > e.len - 0.5) continue;
          const jx = e.ax + e.ux * sj + e.nx * off, jz = e.az + e.uz * sj + e.nz * off;
          if (!C.world.colliders.isFree(jx, jz, R + 0.06, p.y, HEIGHT)) continue;
          this.memo.join = e; this.startGo(jx, jz, { then: 'join' }); return;
        }
      }
      this.joinEdge(e);
      return;
    }
    const jog = role === 'jogger';
    // sometimes the walk has a destination nearby: a bench, the bus stop, the pier rail
    if (role === 'walker' && !this.scripted && !this.memo.storm && this.spotCool <= 0 && Math.random() < 0.34 && this.planVisit()) return;
    // …or the walk is over: home, the office, a shop — in through a front door
    if (role === 'walker' && !this.scripted && !this.memo.storm && this.age > 25 && Math.random() < 0.16 && this.planGoIn()) return;
    if (!jog && !this.scripted && Math.random() < 0.2 && !net.onRoad(p.x, p.z)) { this.startLinger(rand(1.6, 5), 'idle', null); this.memo.paused = true; return; }
    const opts = jog ? JOG_OPTS : C.night > 0.5 ? NIGHT_OPTS : WALK_OPTS;
    const nodes = net.wander(from, prev, jog ? rand(260, 520) : rand(110, 300), opts, []);
    if (nodes.length < 2) { this.startLinger(rand(3, 8)); return; }
    this.startRoute(nodes, 1);
  }
  joinEdge(e) {
    const net = this.C.net, p = this.pos, jog = this.role === 'jogger';
    // head for whichever end we are roughly facing (or a coin toss)
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const fwd = fx * e.ux + fz * e.uz;
    const toB = Math.abs(fwd) > 0.3 ? fwd > 0 : Math.random() < 0.5;
    const a = toB ? e.a : e.b, b = toB ? e.b : e.a;
    const rest = net.wander(b, a, jog ? rand(260, 520) : rand(90, 280), jog ? JOG_OPTS : this.C.night > 0.5 ? NIGHT_OPTS : WALK_OPTS, []);
    rest.unshift(a);
    this.startRoute(rest, 1);
  }
  /** pick a free bench / bus stop / rail place within a short walk and go there */
  planVisit() {
    const C = this.C, net = C.net, p = this.pos, pl = C.player;
    const cand = net.spotsNear(p.x, p.z, 58, _spots);
    let pick = null, total = 0;
    for (const s of cand) {
      if (s.taken || s.kind === 'beach' || s.kind === 'dock') continue;
      if (Math.abs(s.y - p.y) > 2.5) continue;
      let w = C.spotOpen(s.kind); if (w <= 0) continue;
      w *= 1 / (1 + pl.dist(s.x, s.z) / 35);                  // the ones near the player fill first
      total += w; if (Math.random() * total < w) pick = s;
    }
    if (!pick) { this.spotCool = 20; return false; }
    this.visit(pick);
    return true;
  }
  /** walk up to a nearby front door and go inside (they are gone once the wall hides them) */
  planGoIn() {
    const C = this.C, p = this.pos, doors = C.net.doors;
    let pick = null, n = 0;
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i], dx = d.x - p.x, dz = d.z - p.z;
      if (dx > 32 || dx < -32 || dz > 32 || dz < -32 || C.t - d.used < 10) continue;
      if (dx * dx + dz * dz < 9 || C.net.crossesRoad(p.x, p.z, d.x, d.z)) continue;
      if (!C.world.colliders.lineOfSight(p.x, p.z, d.x, d.z, solidAny)) continue;
      if (Math.random() * ++n < 1) pick = d;
    }
    if (!pick) return false;
    const d = pick; d.used = C.t;
    this.startGo(d.x, d.z, { band: 1.2, then: (q) => {
      if (Math.hypot(q.pos.x - d.x, q.pos.z - d.z) > 0.8) return;          // never made it to the doorstep: carry on walking
      q.noCollide = true; q.goingIn = true;
      q.startGo(d.ix, d.iz, { band: 0.2, then: (r) => {
        // only vanish once the wall really hides them
        if (!C.world.colliders.isFree(r.pos.x, r.pos.z, 0.12, r.pos.y, 1.7)) { C.counters.wentIn++; C.removePed(r); } else { r.goingIn = false; r.noCollide = false; }
      } });
    } });
    return true;
  }
  visit(s) {
    const tx = s.exitX !== undefined ? s.exitX : s.x, tz = s.exitZ !== undefined ? s.exitZ : s.z;
    this.goTo(tx, tz, { heading: s.heading, speed: this.cruise });
    s.taken = this; this.spot = s; this.spotCool = rand(60, 140);
  }
  /** beach people and dock hands drift between their spots */
  planSpots(kind) {
    const C = this.C, net = C.net, p = this.pos;
    const cand = net.spotsNear(p.x, p.z, kind === 'beach' ? 46 : 55, _spots);
    let pick = null, n = 0;
    for (const s of cand) {
      if (s.kind !== kind || s.taken || s === this.spot) continue;
      const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < 4) continue;
      if (!C.world.colliders.lineOfSight(p.x, p.z, s.x, s.z, solidAny) || net.crossesRoad(p.x, p.z, s.x, s.z)) continue;
      { const ox = -(s.z - p.z) / d * 0.45, oz = (s.x - p.x) / d * 0.45; if (!C.world.colliders.lineOfSight(p.x + ox, p.z + oz, s.x + ox, s.z + oz, solidAny) || !C.world.colliders.lineOfSight(p.x - ox, p.z - oz, s.x - ox, s.z - oz, solidAny)) continue; }
      const w = 1 / (1 + C.player.dist(s.x, s.z) / 30); n += w;
      if (Math.random() * n < w) pick = s;
    }
    if (!pick) { if (this.task && this.task.type === 'linger') { this.task.t = 0; this.task.dur = rand(8, 20); return true; } return false; }
    this.leaveSpot(); pick.taken = this; this.spot = pick;
    this.cruise = this.memo.pace || this.cruise;
    this.startGo(pick.x, pick.z, { final: true, face: pick.heading, spot: pick, band: 1.6 });
    return true;
  }
  leaveSpot(ghost = false) { if (this.spot) { if (this.spot.taken === this) this.spot.taken = null; this.spot = null; } if (!ghost) this.noCollide = false; this.sitLift = 0; }

  // ------------------------------------------------------------------ per-step update
  update(dt) {
    const C = this.C, p = this.pos;
    this.age += dt;
    if (this.dodgeCool > 0) this.dodgeCool -= dt; if (this.hitCool > 0) this.hitCool -= dt; if (this.nudgeCool > 0) this.nudgeCool -= dt;
    if (this.chatCool > 0) this.chatCool -= dt; if (this.waveCool > 0) this.waveCool -= dt; if (this.cowerCool > 0) this.cowerCool -= dt; if (this.bumpCool > 0) this.bumpCool -= dt; if (this.flinchCool > 0) this.flinchCool -= dt;
    if (this.glanceCool > 0) this.glanceCool -= dt; if (this.hurry > 0) this.hurry -= dt; if (this.spotCool > 0) this.spotCool -= dt;
    this.thinkT -= dt;
    if (this.thinkT <= 0) { this.thinkT = this.camD < 55 ? 0.11 : 0.24; this.think(); }

    this.anim = 'idle'; this.animSpeed = 0; this.gsT = 0; this.fwT = 0; this.lwT = 0;
    if (this.react) this.updateReact(dt);
    else if (this.task) this.updateTask(dt);
    else this.plan();

    // vehicles: bumps and shoves
    if (this.near.length && !this.detached) this.vehicleContact(dt);

    // ground + measured speed (so nobody ever slides without the legs moving, or walks on the spot)
    const moved = Math.hypot(p.x - this.lastX, p.z - this.lastZ);
    const v = dt > 0 ? moved / dt : 0;
    this.vis += (Math.min(v, 9) - this.vis) * damp(12, dt); this.instV = v;
    if (dt > 0) { const k = damp(10, dt); this.vx += ((p.x - this.lastX) / dt - this.vx) * k; this.vz += ((p.z - this.lastZ) / dt - this.vz) * k; this.vel.x = this.vx; this.vel.z = this.vz; }
    // test metric: time spent gliding with the legs still (should stay ~0)
    const sh = this.shown;
    this.slideT = v > 0.55 && sh !== 'walk' && sh !== 'run' && sh !== 'jump' && sh !== 'stumble' && sh !== 'fall' && !(this.react && this.react.kind === 'tumble') ? this.slideT + dt : 0;
    this.lastX = p.x; this.lastZ = p.z;
    if (!(this.react && this.react.kind === 'tumble' && this.react.phase === 0)) {
      this.gy = C.world.heightAt(p.x, p.z, p.y + 0.35);
      const rate = this.noCollide ? 6 : 16;
      p.y += (this.gy + (this.sitLift || 0) - p.y) * damp(rate, dt);
    }
    // overlays ease in and out
    this.gs += clamp(this.gsT - this.gs, -4 * dt, 4.5 * dt); this.fw += clamp(this.fwT - this.fw, -5 * dt, 6 * dt); this.lw += clamp(this.lwT - this.lw, -3 * dt, 3 * dt);
    this.look += (this.lookT - this.look) * damp(6, dt);
    if (this.faceT !== undefined && this.faceT !== null) { const d = angleDiff(this.heading, this.faceT); this.heading += clamp(d, -5 * dt, 5 * dt); if (Math.abs(d) < 0.02) this.faceT = null; }

    // audits (cheap): time spent on asphalt / inside something / in the sea
    const road = C.net.onRoad(p.x, p.z);
    this.roadT = road ? this.roadT + dt : 0;
    if (road && !this.crossing && this.xs !== 3 && !this.react && this.task && this.task.type !== 'hold' && this.roadT > 1.5) this.hurry = 1.5;
    this.audit(dt);
  }

  audit(dt) {
    // stuck = wants to move but is not getting anywhere
    const C = this.C, p = this.pos;
    const wantsMove = !this.react && this.task && (this.task.type === 'go' || (this.task.type === 'route' && this.xs !== 2));
    this.stuckT += dt;
    if (this.stuckT >= 1) {
      const d = Math.hypot(p.x - this.stuckX, p.z - this.stuckZ);
      if (wantsMove && d < 0.3 * this.stuckT) this.stuckN++; else this.stuckN = 0;
      this.stuckX = p.x; this.stuckZ = p.z; this.stuckT = 0;
      if (this.stuckN >= 2) this.unstick();
    }
  }
  unstick() {
    const C = this.C, net = C.net, t = this.task;
    C.counters.unstuck++;
    if (this.stuckN === 2) { this.sideT = -this.sideT || (Math.random() < 0.5 ? 0.9 : -0.9); this.side = this.sideT * 0.5; return; }
    if (t && t.type === 'route') {
      if (this.stuckN === 3 || this.stuckN === 5) {
        // turn round: walk back the way we came and choose another way
        const back = this.route[this.ri - 1], to = this.route[this.ri];
        if (back !== undefined && to !== undefined && this.xs === 0) {
          const nodes = net.wander(back, to, rand(80, 200), WALK_OPTS, []);
          nodes.unshift(to);
          this.startRoute(nodes, 1); this.stuckN = this.stuckN === 3 ? 3 : 5; this.sideT = 0;
          return;
        }
      }
    } else if (t && t.type === 'go') {
      if (this.stuckN >= 4) {
        if (t.final) { this.stuckN = 0; this.arriveGo(t, Math.hypot(this.seg.bx - this.pos.x, this.seg.bz - this.pos.z)); return; }
        this.leaveSpot(); this.task = null; this.noCollide = false; this.lastNode = -1; this.stuckN = 0;
        if (typeof t.then === 'function') { const fn = t.then; fn(this); if (!this.task && !this.react) this.plan(); } else this.plan();
        return;
      }
    }
    if (this.stuckN >= 7) {
      // hopeless: stand a moment (never tread on the spot), then start over from the nearest pavement
      this.stuckN = 0; this.lastNode = -1; this.xs = 0; this.crossing = false;
      if (!this.scripted && !this.inCone) { C.removePed(this); return; }
      this.startLinger(rand(2, 4));
    }
  }

  updateTask(dt) {
    const t = this.task, C = this.C;
    switch (t.type) {
      case 'route': {
        if (this.xs === 2) {                                   // waiting at the kerb
          this.xWait += dt; this.spd = 0;
          const d = angleDiff(this.heading, this.xFace); this.heading += clamp(d, -4 * dt, 4 * dt);
          this.lookT = 0.75 * Math.sin(this.age * 1.3 + this.id);            // look both ways
          break;
        }
        const e = this.seg, p = this.pos;
        const s = (p.x - e.ax) * e.ux + (p.z - e.az) * e.uz, rem = this.dir > 0 ? e.len - s : s;
        if (this.xs === 0 && this.roundabout(dt, rem)) break;
        if (this.xs === 1) {                                   // last steps to the kerb
          this.xWait += dt;
          if (rem < 0.22 || this.xWait > 4) { this.xs = 2; this.spd = 0; this.xWait = 0; break; }
          this.follow(dt, this.cruise, true); break;
        }
        if (rem < 1.1) { this.arriveNode(); break; }
        let want = this.cruise * (this.xs === 3 ? 1.16 : 1);
        this.running = this.role === 'jogger' && this.cruise > 2.6;
        if (this.hurry > 0 || (this.xs === 3 && this.xHurry)) { want = Math.max(want, 3.5); this.running = true; }
        this.follow(dt, want, false);
        break;
      }
      case 'go': {
        const e = this.seg, p = this.pos;
        const s = (p.x - e.ax) * e.ux + (p.z - e.az) * e.uz, rem = e.len - s;
        const dEnd = Math.hypot(e.bx - p.x, e.bz - p.z);
        t.t += dt;
        if (dEnd < t.r || (rem < 0.05 && dEnd < 0.8) || t.t > t.max) { this.arriveGo(t, dEnd); break; }
        let want = this.cruise; this.running = want > 2.6;
        if (this.hurry > 0) { want = Math.max(want, 3.5); this.running = true; }
        this.follow(dt, want, true);
        break;
      }
      case 'linger': {
        t.t += dt; this.spd = 0;
        if (t.face !== null && t.face !== undefined) { const d = angleDiff(this.heading, t.face); this.heading += clamp(d, -4.5 * dt, 4.5 * dt); }
        this.anim = t.anim === 'ground' || t.anim === 'lean' ? 'idle' : t.anim;
        if (t.slide && t.spot) {
          // turn their back to the seat, then lower themselves onto it
          const sp = t.spot, p = this.pos, turned = Math.abs(angleDiff(this.heading, t.face)) < 0.5;
          if (!turned) this.anim = 'idle';
          else {
            const dx = sp.x - p.x, dz = sp.z - p.z, d = Math.hypot(dx, dz), st = Math.min(d, 1.5 * dt);
            if (d > 0.02) { p.x += (dx / d) * st; p.z += (dz / d) * st; } else t.slide = false;
          }
          t.t = 0;
        }
        if (t.anim === 'ground') this.gsT = 1; else if (t.anim === 'lean') this.lwT = 1;
        if (t.wave > 0) { t.wave -= dt; this.anim = 'wave'; }
        if (t.lookBase !== null) this.lookT = clamp(angleDiff(this.heading, t.lookBase), -1, 1) * (0.5 + 0.5 * Math.sin(this.age * 0.4 + t.sway) > 0.35 ? 1 : 0);
        if (t.t >= t.dur) this.endLinger(t);
        break;
      }
      default: {                                               // hold (scripted stand / wait)
        t.t += dt; this.spd = 0;
        if (t.wave > 0) { t.wave -= dt; this.anim = 'wave'; }
      }
    }
  }
  endLinger(t) {
    const C = this.C, s = this.spot;
    if (this.memo.paused) { this.memo.paused = false; this.task = null; this.plan(); return; }
    if (s && (s.pose === 'sit' || s.pose === 'ground')) {
      // get up: step off the bench first
      if (this.role === 'beach' || this.role === 'worker') { this.task = null; this.plan(); return; }
      const ex = s.exitX !== undefined ? s.exitX : s.x + Math.sin(s.heading) * 0.6, ez = s.exitZ !== undefined ? s.exitZ : s.z + Math.cos(s.heading) * 0.6;
      this.leaveSpot(true);                                  // stay a ghost until clear of the bench
      this.role = 'walker'; this.lastNode = -1;
      this.startGo(ex, ez, { then: 'plan', band: 0.5 });
      return;
    }
    if (this.role === 'beach' || this.role === 'worker') { this.task = null; this.plan(); return; }
    this.leaveSpot();
    if (this.role !== 'walker' && this.role !== 'jogger') { this.role = 'walker'; this.lastNode = -1; }
    this.task = null; this.plan();
  }
  /** the node ahead is inside something (the fountain): walk round it to the bearing of the next node */
  roundabout(dt, rem) {
    const net = this.C.net, id = this.route[this.ri], R = net.ring[id];
    if (!(R > 0)) { this.orbit = 0; return false; }
    const n = net.N[id], p = this.pos, rx = p.x - n.x, rz = p.z - n.z, d = Math.hypot(rx, rz);
    if (!this.orbit) {
      if (d > R + 1.3) return false;
      const nextId = this.route[this.ri + 1];
      if (nextId === undefined) { this.arriveNode(); return true; }        // the walk ends here, at the rim
      const m = net.N[nextId];
      this.orbitExit = Math.atan2(m.x - n.x, m.z - n.z);
      const turn = angleDiff(Math.atan2(rx, rz), this.orbitExit);
      this.orbit = Math.abs(turn) > 2.6 ? (this.laneBias < 0.5 ? 1 : -1) : turn >= 0 ? 1 : -1;
    }
    const ang = Math.atan2(rx, rz), left = angleDiff(ang, this.orbitExit);
    if (Math.abs(left) < 0.3) { this.orbit = 0; this.arriveNode(); return true; }
    const r = R + 0.14, ta = ang + this.orbit * Math.min(0.55, 1.6 / r);
    this.detour = 0;
    this.steer(n.x + Math.sin(ta) * r, n.z + Math.cos(ta) * r, this.cruise, dt, false);
    return true;
  }
  arriveNode() {
    const net = this.C.net;
    this.lastNode = this.route[this.ri]; this.prevNode = this.route[this.ri - 1];
    if (this.xs === 3) { this.xs = 0; this.crossing = false; this.xHurry = false; }
    this.ri++;
    if (this.ri >= this.route.length) {
      const fin = this.finalTarget;
      this.task = null;
      if (fin) { this.startGo(fin.x, fin.z, { final: true, face: fin.face }); return; }
      this.plan(); return;
    }
    const e = net.edgeBetween(this.route[this.ri - 1], this.route[this.ri]);
    if (!e) { this.task = null; this.plan(); return; }
    if (e.crossing) this.toKerb(e, this.route[this.ri - 1]); else this.setSeg(e, this.route[this.ri - 1]);
  }
  arriveGo(t, dEnd) {
    const C = this.C;
    this.spd = 0;
    if (t.then === 'route') { this.task = null; this.startRoute(t.path, 1); return; }
    if (t.then === 'join') { this.task = null; const e = this.memo.join; this.memo.join = null; if (e) this.joinEdge(e); else this.plan(); return; }
    if (t.then === 'plan') { this.task = null; this.noCollide = false; this.plan(); return; }
    if (typeof t.then === 'function') { this.task = null; const fn = t.then; fn(this); if (!this.task && !this.react) this.plan(); return; }
    if (t.spot) {
      const s = t.spot;
      if (dEnd > 1.5) { this.leaveSpot(); this.task = null; this.plan(); return; }      // could not get there
      this.settle(s); return;
    }
    if (t.final && this.spot && this.spot.taken === this && !this.scripted) {
      this.finalTarget = null;
      if (dEnd > 1.6) { this.leaveSpot(); this.task = null; this.plan(); return; }
      this.settle(this.spot); return;
    }
    if (t.final) {
      const fin = this.finalTarget; this.finalTarget = null;
      if (t.face !== null) this.faceT = t.face;
      if (this.scripted) this.startHold(); else { this.task = null; this.startLinger(rand(2, 5)); }
      const cb = this.onArrive;
      if (typeof cb === 'function') { try { cb(this); } catch (err) { console.warn('[peds] onArrive threw', err); } }
      if (this.scripted || typeof cb === 'function') C.game.bus.emit('ped:arrived', { ped: this, x: this.pos.x, z: this.pos.z, reached: dEnd < 1.5, target: fin });
      return;
    }
    this.task = null; this.plan();
  }
  /** take up a spot: stand, lean on the rail, sit on the bench or on the sand */
  settle(s, instant = false) {
    const C = this.C, k = s.kind;
    s.taken = this; this.spot = s;
    let dur = rand(25, 70), anim = 'idle';
    if (s.pose === 'sit') { anim = 'sit'; this.noCollide = true; dur = rand(40, 130); }
    else if (s.pose === 'ground') { anim = 'ground'; dur = rand(45, 150); }
    else if (k === 'pier') { anim = Math.random() < 0.7 ? 'lean' : 'idle'; dur = rand(25, 80); }
    else if (k === 'bus') dur = rand(40, 120);
    else if (k === 'dock') dur = rand(8, 26);
    else if (k === 'beach') dur = rand(14, 40);
    else if (k === 'kiosk') dur = rand(12, 40);
    else if (k === 'view') dur = rand(14, 45);
    if (instant) { this.pos.x = s.x; this.pos.z = s.z; this.heading = s.heading; }
    this.sitLift = s.pose === 'sit' ? Math.max(0, s.y - C.world.heightAt(s.x, s.z, s.y + 0.4)) : 0;
    if (instant) { this.pos.y = C.world.heightAt(s.x, s.z, s.y + 0.4) + this.sitLift; if (anim === 'ground') this.gs = 1; if (anim === 'lean') this.lw = 1; dur *= rand(0.3, 1); }
    this.startLinger(dur, anim, s.heading, { look: s.look, spot: s });
    if (s.pose === 'sit' && !instant) this.task.slide = true;
    if (k === 'kiosk' || k === 'dock') this.task.social = true;
  }

  // ------------------------------------------------------------------ movement primitives
  /** where to steer: a point a little ahead on the segment at our lateral offset → this.tx / this.tz / this.direct */
  aim(final) {
    const e = this.seg, dir = this.dir, p = this.pos;
    const s = (p.x - e.ax) * e.ux + (p.z - e.az) * e.uz;
    const rem = dir > 0 ? e.len - s : s;
    let off = this.lane + this.side;
    const lo = e.lo - 0.45, hi = e.hi + 0.45;
    off = off < lo ? lo : off > hi ? hi : off;
    const look = Math.min(Math.max(rem, 0), this.lookAhead);
    const sT = s + dir * look;
    this.tx = e.ax + e.ux * sT + e.nx * off; this.tz = e.az + e.uz * sT + e.nz * off; this.direct = false;
    if (final && rem < 1.0 && Math.abs(this.sideT) < 0.2) { this.tx = dir > 0 ? e.bx : e.ax; this.tz = dir > 0 ? e.bz : e.az; this.direct = true; }
  }
  follow(dt, want, final) {
    this.side += clamp(this.sideT - this.side, -1.5 * dt, 1.5 * dt);
    this.aim(final);
    this.steer(this.tx, this.tz, want, dt, this.direct);
  }
  steer(tx, tz, want, dt, direct) {
    const p = this.pos, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d < 1e-4) return;
    const det = this.detour;
    const dh = angleDiff(this.heading, Math.atan2(dx, dz) + det);
    const turn = (this.running ? 7.5 : 5.2) * dt;
    this.heading += clamp(dh, -turn, turn);
    const align = Math.cos(dh);
    let target = want * (align > 0.8 ? 1 : align < 0.15 ? 0.1 : 0.1 + ((align - 0.15) / 0.65) * 0.9) * this.slow;
    if (direct) target = Math.min(target, d * 3.5 + 0.12);
    this.spd += clamp(target - this.spd, -8 * dt, 3.4 * dt);
    const step = Math.min(this.spd * dt, direct ? d : 9);
    if (step <= 0) return;
    if (direct && det === 0 && Math.abs(dh) < 0.5) this.tryMove((dx / d) * step, (dz / d) * step);
    else this.tryMove(Math.sin(this.heading) * step, Math.cos(this.heading) * step);
    this.anim = this.running ? 'run' : 'walk';
  }
  /** move by (mx, mz) unless that would put us in the sea or off a drop; slides along walls. → true if moved */
  tryMove(mx, mz) {
    const C = this.C, w = C.world, p = this.pos;
    _pt.x = p.x + mx; _pt.z = p.z + mz;
    if (!this.noCollide) w.colliders.resolveCircle(_pt, R, p.y, HEIGHT);
    const h = w.heightAt(_pt.x, _pt.z, p.y + 0.35);
    if (h < p.y - 0.75 && !this.ejecting) return false;                                   // a drop (pier edge, quay)
    if (h < w.seaLevel + 0.16 && w.isWater(_pt.x, _pt.z)) return false;                   // the sea
    p.x = _pt.x; p.z = _pt.z;
    return true;
  }

  // ------------------------------------------------------------------ thinking (≈ 9 Hz near, 4 Hz far)
  think() {
    const t = this.task;
    this.scanVehicles();
    if (this.react) return;
    if (!t) return;
    if (t.type === 'route' || t.type === 'go') {
      if (this.xs === 2) { this.checkCross(); return; }
      if (this.noCollide) { this.sideT = 0; this.detour = 0; this.slow = 1; this.demand = 0; }      // stepping out of a doorway / off a bench
      else this.avoid();
      if (t.type === 'route' && this.xs === 0) this.social();
    } else this.idleThink(t);
    this.glance();
  }

  scanVehicles() {
    const C = this.C, p = this.pos, near = this.near;
    near.length = 0;
    let threat = null, threatT = 9, threatLat = 0;
    const veh = C.veh;
    for (let i = 0; i < veh.length; i++) {
      const V = veh[i], dx = p.x - V.x, dz = p.z - V.z;
      const lim = 13 + V.speed * 1.5;
      if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue;
      if (Math.abs(V.y - p.y) > 2.2) continue;
      if (dx * dx + dz * dz < 196) near.push(V);
      if (V.speed < 3.2 || this.dodgeCool > 0) continue;
      const ux = V.vx / V.speed, uz = V.vz / V.speed;
      const along = dx * ux + dz * uz;
      // (traffic brakes for people, so only an imminent AI car makes anyone jump; the player's car gets more respect)
      if (along < -V.hl * 0.5 || along > V.speed * (V.isPlayer ? 1.3 : 0.8) + V.hl + 1.2) continue;
      const lat = ux * dz - uz * dx;
      // the corridor the car will sweep, a little wider when it is turning
      if (Math.abs(lat) > V.hw + 0.8 + Math.min(0.8, Math.abs(V.yaw) * along * 0.25)) continue;
      const tta = Math.max(0, along - V.hl) / V.speed;
      if (tta < threatT) { threat = V; threatT = tta; threatLat = lat; }
    }
    if (threat) {
      const r = this.react;
      if (r && (r.kind === 'tumble' || r.kind === 'dodge')) return;
      this.startDodge(threat, threatT, threatLat);
    }
  }

  startDodge(V, tta, lat, quiet = false) {
    const C = this.C, p = this.pos, w = C.world;
    const ux = V.vx / V.speed, uz = V.vz / V.speed;
    const px = -uz, pz = ux;                                  // +lat side
    let side = lat >= 0 ? 1 : -1;
    let need = Math.max(0.8, V.hw + 1.25 - Math.abs(lat));
    const ok = (sd, dist) => { const x = p.x + px * sd * dist, z = p.z + pz * sd * dist; return w.colliders.isFree(x, z, R, p.y, HEIGHT) && !(w.isWater(x, z) && w.heightAt(x, z, p.y + 0.3) < w.seaLevel + 0.2) && w.heightAt(x, z, p.y + 0.3) > p.y - 0.7; };
    if (Math.abs(lat) < 0.25) {
      // dead centre: go for whichever side is pavement, else the freer one
      const a = ok(1, need), b = ok(-1, need);
      const ra = C.net.onRoad(p.x + px * need, p.z + pz * need), rb = C.net.onRoad(p.x - px * need, p.z - pz * need);
      side = a && (!b || (!ra && rb) || (ra === rb && Math.random() < 0.5)) ? 1 : -1;
    }
    if (!ok(side, need)) {
      const other = V.hw + 1.25 + Math.abs(lat);
      if (ok(-side, other) && tta * 6 > other * 0.6) { side = -side; need = other; }
      else need = Math.min(need, 0.9);                         // nowhere to go: flatten against the wall
    }
    this.leaveSpot(); this.endChat();
    const jump = tta < 0.8;
    this.react = { kind: 'dodge', t: 0, delay: jump ? rand(0.04, 0.1) : rand(0.1, 0.24), dx: px * side, dz: pz * side, dist: need, moved: 0, speed: jump ? 6.4 : 3.7, jump, V, rest: 0, restDur: rand(0.7, 1.3), close: tta < 0.5 };
    this.dodgeCool = 2.4; this.xHurry = this.xs === 3; this.sitLift = 0;
    if (quiet) { this.react.close = false; this.react.quiet = true; return; }
    C.counters.dodges++;
    C.game.bus.emit('ped:scared', { ped: this, x: p.x, z: p.z, vehicle: V.v, reason: 'near-miss' });
  }

  /** contact with vehicles this step: a real bump sends them tumbling, a slow one just shoves */
  vehicleContact(dt) {
    const p = this.pos, near = this.near;
    for (let i = 0; i < near.length; i++) {
      const V = near[i], dx = p.x - V.x, dz = p.z - V.z, b = V.bound + 0.6;
      if (dx > b || dx < -b || dz > b || dz < -b || V.frame !== this.C.frame) continue;
      if (Math.abs(V.y - (p.y - (this.sitLift || 0))) > 1.5) continue;
      const lx = dx * V.c - dz * V.s, lz = dx * V.s + dz * V.c;
      const ex = V.hw + R * 0.85, ez = V.hl + R * 0.85 + (V.fwd > 0 ? V.fwd * dt : 0);
      const ax = Math.abs(lx), az = Math.abs(lz);
      if (ax >= ex || az >= ez) continue;
      // rounded corners
      const cx = ax - (V.hw - 0.35), cz = az - (V.hl - 0.35);
      if (cx > 0 && cz > 0 && cx * cx + cz * cz > (0.35 + R * 0.85) * (0.35 + R * 0.85)) continue;
      const approaching = V.vx * dx + V.vz * dz > 0;
      if (V.speed > HIT_SPEED && approaching) {
        if (this.hitCool <= 0) this.knock(V, lx);
        continue;
      }
      // shove out through the nearest side
      const px = ex - ax, pz = ez - az;
      let ox = 0, oz = 0;
      if (px < pz) ox = (lx < 0 ? -1 : 1) * px; else oz = (lz < 0 ? -1 : 1) * pz;
      const wx = ox * V.c + oz * V.s, wz = -ox * V.s + oz * V.c;
      if (this.react && this.react.kind === 'tumble') { p.x += wx; p.z += wz; continue; }
      if (this.noCollide) { this.leaveSpot(); this.task = null; this.sitLift = 0; }
      this.tryMove(wx, wz) || (p.x += wx * 0.5, p.z += wz * 0.5);
      if (V.speed > 0.7 && approaching && this.nudgeCool <= 0 && !this.react) {
        this.nudgeCool = 3;
        this.endChat();
        this.C.counters.nudges++;
        this.react = { kind: 'gesture', gesture: V.isPlayer && Math.random() < 0.5 ? 'fist' : 'talk', t: 0, dur: rand(1.1, 1.7), target: V.v, step: 0.35, dx: wx, dz: wz, then: (q) => q.resume() };
        this.C.game.bus.emit('ped:nudged', { ped: this, vehicle: V.v, speed: V.speed, x: p.x, z: p.z });
      }
    }
  }

  knock(V, lx) {
    const C = this.C, p = this.pos, sp = V.speed;
    // thrown ahead of the car and off to the side they were nearer
    const sd = lx >= 0 ? 1 : -1, ax = V.c * sd, az = -V.s * sd;
    let kx = V.vx * 0.66 + ax * 2.0, kz = V.vz * 0.66 + az * 2.0;
    const k = Math.hypot(kx, kz), want = clamp(k, 3.2, 10);
    kx = (kx / k) * want; kz = (kz / k) * want;
    this.leaveSpot(); this.endChat(); this.sitLift = 0;
    this.react = { kind: 'tumble', phase: 0, t: 0, vx: kx, vz: kz, vy: sp > 5.5 ? Math.min(5.4, 2.4 + sp * 0.2) : 1.7, spin: (Math.random() < 0.5 ? -1 : 1) * rand(3, 7), V: V.v, downT: rand(1.7, 2.6), hard: sp > 5.5, total: 0 };
    this.hitCool = 0.75; this.dodgeCool = 3; this.wasHit++; this.spd = 0; this.yOff = Math.max(0, this.yOff); this.gs = Math.min(this.gs, 0.3); this.noCollide = false;
    C.counters.hits++;
    C.game.audio.play('land', { x: p.x, z: p.z, volume: clamp(sp / 11, 0.4, 1), rate: 0.78 });
    if (C.game.fx) for (let i = 0; i < 4; i++) C.game.fx.puff(p.x + rand(-0.3, 0.3), p.y + 0.5, p.z + rand(-0.3, 0.3), 0xe8dfcf, 0.4, 0.8);
    C.game.bus.emit('ped:hit', { ped: this, vehicle: V.v, speed: sp, x: p.x, z: p.z });
  }

  /** people and obstacles ahead → slide sideways within the lane band, slow down if it is tight */
  avoid() {
    const C = this.C, p = this.pos, e = this.seg; if (!e) return;
    const h = this.heading, fx = Math.sin(h), fz = Math.cos(h), lx = fz, lz = -fx;
    let demand = 0, slow = 1;
    const mvx = fx * this.spd, mvz = fz * this.spd, agents = C.agents;
    for (let i = 0; i < agents.length; i++) {
      const q = agents[i]; if (q === this) continue;
      const rx = q.pos.x - p.x, rz = q.pos.z - p.z;
      if (rx > 3.5 || rx < -3.5 || rz > 3.5 || rz < -3.5) continue;
      if (q.pos.y - p.y > 1.2 || q.pos.y - p.y < -1.2) continue;
      const ahead = rx * fx + rz * fz; if (ahead < -0.25 || ahead > 3.3) continue;
      const lat = rx * lx + rz * lz;
      const cvx = mvx - q.vx, cvz = mvz - q.vz, closing = cvx * fx + cvz * fz;
      if (closing < 0.1) continue;
      const ttc = Math.max(0, ahead - 0.62) / closing; if (ttc > 2.7) continue;
      const latAt = lat - (cvx * lx + cvz * lz) * ttc;
      if (latAt > 0.95 || latAt < -0.95) continue;
      demand += (latAt > 0.07 ? -1 : latAt < -0.07 ? 1 : -1) * (0.35 + 0.65 * (1 - ttc / 2.7));
      if (ahead < 1.1 && lat < 0.5 && lat > -0.5) slow = Math.min(slow, clamp((ahead - 0.4) / 0.7, q.spd > 0.4 || q.isPlayer ? 0.45 : 0.3, 1));
    }
    demand = clamp(demand, -1, 1);
    // convert "to my left" into the segment's offset axis
    const k = (lx * e.nx + lz * e.nz) >= 0 ? 1 : -1;
    const lo = e.lo - this.lane - 0.3, hi = e.hi - this.lane + 0.3;
    let sideT = this.sideT;
    if (demand !== 0) sideT = clamp(this.side + demand * k * 0.85, lo, hi);
    // obstacles on the line we intend to walk
    const s = (p.x - e.ax) * e.ux + (p.z - e.az) * e.uz, dir = this.dir;
    const free = (off, ahead) => {
      const sa = s + dir * ahead;
      if (sa < -0.5 || sa > e.len + 0.5) return true;
      return C.freeAt(e.ax + e.ux * sa + e.nx * off, e.az + e.uz * sa + e.nz * off, R + 0.05, p.y, this);
    };
    const want = this.lane + sideT;
    if (this.orbit) { this.sideT = 0; this.demand = demand; this.slow = slow; this.detour = 0; return; }
    if (free(want, 0.75) && free(want, 1.55)) {
      if (demand === 0 && sideT !== 0) {
        const relaxed = this.lane + sideT * 0.45;
        if (free(relaxed, 0.1) && free(relaxed, 0.8) && free(relaxed, 1.6)) sideT = Math.abs(sideT) < 0.12 ? 0 : sideT * 0.45;
      }
      this.blocked = 0;
    } else {
      const pref = demand !== 0 ? (demand * k > 0 ? 1 : -1) : (want > (e.lo + e.hi) / 2 ? -1 : 1);
      let found = false;
      for (let n = 1; n <= 8 && !found; n++) {
        for (let q = 0; q < 2 && !found; q++) {
          const off = want + (q ? -pref : pref) * n * 0.38;
          if (off < e.lo - 0.75 || off > e.hi + 0.75) continue;
          if (free(off, 0.75) && free(off, 1.55)) { sideT = off - this.lane; found = true; }
        }
      }
      if (!found) { this.blocked += 0.11; slow = Math.min(slow, 0.35); } else this.blocked = 0;
    }
    this.sideT = sideT; this.demand = demand; this.slow = slow;
    // something between us and where we are steering (a bench between us and our lane, a parked car, a shelter):
    // swing round it — try the nearest clear direction either side, remembering which way we went last time
    this.aim(this.task && (this.task.type === 'go' || this.xs === 1));
    const dx = this.tx - p.x, dz = this.tz - p.z, d = Math.hypot(dx, dz);
    if (d > 0.35) {
      const ux = dx / d, uz = dz / d, reach = Math.min(0.85, d);
      // (people on the pavement do not step out into the road to get round something)
      const keepOff = !e.crossing && !e.free && !C.net.onRoad(p.x, p.z);
      if (C.freeAt(p.x + ux * reach, p.z + uz * reach, R + 0.03, p.y, this)) this.detour = 0;
      else {
        const committed = this.detour !== 0, first = this.detour < 0 ? -1 : this.detour > 0 ? 1 : (this.id & 1 ? 1 : -1);
        let found = 0;
        const clear = (a) => {
          const ca = Math.cos(a), sa = Math.sin(a), rx = ux * ca + uz * sa, rz = uz * ca - ux * sa;
          return C.freeAt(p.x + rx * 0.85, p.z + rz * 0.85, R + 0.03, p.y, this) && !(keepOff && C.net.onRoad(p.x + rx * 1.1, p.z + rz * 1.1));
        };
        if (committed) {
          // already going round one way: keep to it (flip-flopping in front of a fountain gets nobody anywhere)
          for (let n = 1; n <= 5 && !found; n++) if (clear(first * n * 0.5)) found = first * n * 0.5;
          for (let n = 1; n <= 4 && !found; n++) if (clear(-first * n * 0.5)) found = -first * n * 0.5;
        } else {
          for (let n = 1; n <= 4 && !found; n++) for (let q = 0; q < 2 && !found; q++) { const a = (q ? -first : first) * n * 0.5; if (clear(a)) found = a; }
        }
        this.detour = found ? found * 1.15 : first * 2.0;
      }
    } else this.detour = 0;
  }

  /** is it safe to step out? traffic lights first (when there are any), then a look at what is coming */
  checkCross() {
    const C = this.C, e = this.xEdge, net = C.net;
    if (!e) { this.xs = 0; this.task = null; return; }
    const to = net.N[this.xFrom === e.a ? e.b : e.a];
    const speed = this.cruise * 1.16;
    let safe = true, sig = null;
    const info = net.crossInfo(e);
    const traffic = C.game.traffic;
    if (info.major && traffic && typeof traffic.signalAt === 'function') {
      try { sig = traffic.signalAt(info.px, info.pz, info.heading); } catch (err) { sig = null; }
      // cars on this road have the light: wait for it (but not for ever, in case nobody is driving the lights)
      if ((sig === 'green' || sig === 'amber') && this.xWait < this.xMax * 0.8) safe = false;
    }
    if (safe) {
      // drivers brake for people on the road, so what matters is anything that could not stop in time
      const T = Math.min(e.len / speed + 1.0, sig === 'red' ? 3.0 : 4.6);
      const veh = C.veh, ax = this.pos.x, az = this.pos.z, bx = to.x, bz = to.z;
      for (let i = 0; i < veh.length && safe; i++) {
        const V = veh[i];
        const dx = V.x - e.mx, dz = V.z - e.mz, reach = e.len * 0.5 + 4 + V.speed * T;
        if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
        if (V.speed < 1.1) { if (segSegDist(V.x - V.s * V.hl, V.z - V.c * V.hl, V.x + V.s * V.hl, V.z + V.c * V.hl, ax, az, bx, bz) < V.hw + 0.7) safe = false; continue; }
        if (sig === 'red') {
          // queuing up to a red light on this road: they will stop at the line (unless they are already on top of it)
          const along = -(dx * info.rx + dz * info.rz);
          if ((V.vx * info.rx + V.vz * info.rz) / V.speed > 0.8 && along > 5 + V.speed * 0.9) continue;
        }
        if (segSegDist(V.x, V.z, V.x + V.vx * T, V.z + V.vz * T, ax, az, bx, bz) < V.hw + 1.6) safe = false;
      }
    }
    if (safe && this.xWait >= this.xMin) {
      this.xs = 3; this.crossing = true; this.xHurry = false;
      this.setSeg(e, this.xFrom);
      this.side = 0; this.sideT = 0;
      C.counters.crossings++;
      return;
    }
    if (this.xWait > this.xMax) {
      // given up: walk on along this side instead
      this.xs = 0; this.lastNode = this.xFrom; C.counters.crossGiveUps++;
      const nodes = net.wander(this.xFrom, -1, rand(90, 220), NOCROSS_FIRST, []);
      if (nodes.length >= 2 && this.finalTarget === null) this.startRoute(nodes, 1); else { this.xWait = 0; this.xMax = rand(20, 30); this.xs = 2; }
    }
  }

  /** little social moments while walking: stop to chat with someone coming the other way, wave at the player */
  social() {
    const C = this.C, p = this.pos;
    if (this.scripted || this.role === 'jogger' || this.hurry > 0) return;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const pl = C.player;
    if (this.waveCool <= 0 && C.waveGlobal <= 0 && pl.near && this.camD < 30) {
      const dx = pl.x - p.x, dz = pl.z - p.z, d = Math.hypot(dx, dz);
      if (d > 2.6 && d < 9 && (dx * fx + dz * fz) / d > 0.55 && pl.speed < 4.5 && !C.net.onRoad(p.x, p.z)) {
        if (Math.random() < 0.3) { this.waveAt(pl.x, pl.z); C.waveGlobal = rand(7, 16); return; }
        this.waveCool = rand(5, 12);
      }
    }
    if (this.chatCool > 0 || C.net.onRoad(p.x, p.z)) return;
    const e = this.seg; if (!e || e.free || e.hi - e.lo < 1.3) return;
    const agents = C.agents;
    for (let i = 0; i < agents.length; i++) {
      const q = agents[i];
      if (q === this || q.isPlayer || q.react || q.scripted || q.chatCool > 0 || !q.task || q.task.type !== 'route' || q.xs !== 0 || q.role === 'jogger') continue;
      const rx = q.pos.x - p.x, rz = q.pos.z - p.z, d2 = rx * rx + rz * rz;
      if (d2 > 6.2 || d2 < 0.7) continue;
      const ahead = rx * fx + rz * fz; if (ahead < 0.6) continue;
      if (Math.sin(q.heading) * fx + Math.cos(q.heading) * fz > -0.5) continue;       // only people coming towards us
      this.chatCool = rand(8, 16);
      if (Math.random() < C.chatChance(e.district)) { this.startChat(q); }
      return;
    }
  }
  waveAt(x, z) {
    this.waveCool = rand(30, 70);
    this.C.counters.waves++;
    this.react = { kind: 'emote', state: 'wave', t: 0, dur: rand(1.5, 2.2), faceX: x, faceZ: z, turn: 0.6 };
  }
  startChat(q, dur = rand(6, 15)) {
    const chat = { a: this, b: q, t: 0, dur, turn: Math.random() < 0.5, swap: rand(1.8, 3.5) };
    this.react = { kind: 'chat', chat, t: 0 }; q.react = { kind: 'chat', chat, t: 0 };
    this.partner = q; q.partner = this;
    this.chatCool = q.chatCool = dur + rand(40, 90);
    this.C.counters.chats++;
  }
  endChat() {
    const r = this.react;
    if (r && r.kind === 'chat') {
      const o = r.chat.a === this ? r.chat.b : r.chat.a;
      this.react = null; this.partner = null;
      if (o && o.react && o.react.kind === 'chat' && o.react.chat === r.chat) { o.react = null; o.partner = null; }
    }
  }
  idleThink(t) {
    const C = this.C, p = this.pos, pl = C.player;
    if (t.type === 'hold') {
      // scripted people who are waiting hail the player when they come near
      if (this.behaviour === 'wait' && pl.dist(p.x, p.z) < 20 && this.waveCool <= 0) { this.waveCool = rand(3.5, 6); t.wave = rand(1.4, 2); this.faceT = Math.atan2(pl.x - p.x, pl.z - p.z); }
      else if (this.behaviour === 'stand' && pl.dist(p.x, p.z) < 7 && this.faceT == null && Math.random() < 0.2) this.lookT = clamp(angleDiff(this.heading, Math.atan2(pl.x - p.x, pl.z - p.z)), -1, 1);
      return;
    }
    // standing next to someone who is also standing → they talk
    if (t.anim === 'idle' || t.anim === 'talk') {
      let mate = null;
      const agents = C.agents;
      for (let i = 0; i < agents.length; i++) {
        const q = agents[i];
        if (q === this || q.isPlayer || q.react || !q.task || q.task.type !== 'linger') continue;
        const d2 = (q.pos.x - p.x) ** 2 + (q.pos.z - p.z) ** 2;
        if (d2 < 3.4) { mate = q; break; }
      }
      if (mate && (t.social || mate.task.social) && (mate.task.anim === 'idle' || mate.task.anim === 'talk')) {
        // take turns: one talks, the other listens; face each other
        const phase = Math.floor((C.t + Math.min(this.id, mate.id) * 1.7) / 3.4) % 2;
        t.anim = (phase === 0) === (this.id < mate.id) ? 'talk' : 'idle';
        t.face = Math.atan2(mate.pos.x - p.x, mate.pos.z - p.z); t.lookBase = null;
      } else if (t.anim === 'talk') t.anim = 'idle';
    }
    // someone on the beach or the pier spots the player and waves
    if (this.waveCool <= 0 && C.waveGlobal <= 0 && pl.near && t.anim !== 'sit' && (t.anim !== 'ground' || Math.random() < 0.5)) {
      const d = pl.dist(p.x, p.z);
      if (d > 2.5 && d < 8 && Math.random() < 0.06) { t.wave = rand(1.4, 2.0); this.waveCool = rand(40, 90); C.waveGlobal = rand(7, 16); C.counters.waves++; this.lookT = clamp(angleDiff(this.heading, Math.atan2(pl.x - p.x, pl.z - p.z)), -1.1, 1.1); this.glanceT = 2; }
    }
  }
  glance() {
    const C = this.C, p = this.pos, pl = C.player, t = this.task;
    if (this.glanceT > 0) { this.glanceT -= 0.12; if (this.glanceT <= 0) { this.lookT = 0; this.glanceCool = rand(5, 12); } return; }
    if (t && t.type === 'linger' && t.lookBase !== null) return;
    if (this.xs === 2) return;
    if (this.camD > 24 || this.glanceCool > 0) { if (!(t && t.type === 'route' && this.xs === 2)) this.lookT = 0; return; }
    const dx = pl.x - p.x, dz = pl.z - p.z, d = Math.hypot(dx, dz);
    if (d < 7.5 && d > 0.8) {
      const a = angleDiff(this.heading, Math.atan2(dx, dz));
      if (Math.abs(a) < 1.35 && Math.random() < 0.3) { this.lookT = clamp(a, -1.1, 1.1); this.glanceT = rand(1.0, 2.2); }
    }
  }

  // ------------------------------------------------------------------ reactions
  updateReact(dt) {
    const r = this.react, C = this.C, p = this.pos;
    r.t += dt;
    switch (r.kind) {
      case 'dodge': {
        if (r.t < r.delay) { this.anim = 'idle'; break; }
        if (r.moved < r.dist) {
          const step = Math.min(r.speed * dt, r.dist - r.moved + 0.01);
          const ok = this.tryMove(r.dx * step, r.dz * step);
          r.moved += ok ? step : r.dist;
          const d = angleDiff(this.heading, Math.atan2(r.dx, r.dz)); this.heading += clamp(d, -13 * dt, 13 * dt);
          const k = clamp(r.moved / r.dist, 0, 1);
          if (r.jump) { this.yOff = Math.sin(k * Math.PI) * 0.3; this.anim = 'jump'; } else this.anim = 'run';
          this.animSpeed = r.speed;
          break;
        }
        this.yOff = 0;
        // catch their balance and look at what nearly got them
        r.rest += dt;
        const v = r.V && r.V.v;
        if (v && !v.removed) { const d = angleDiff(this.heading, Math.atan2(v.pos.x - p.x, v.pos.z - p.z)); this.heading += clamp(d, -6 * dt, 6 * dt); }
        this.anim = r.jump && r.rest < 0.45 ? 'stumble' : r.close && r.rest < 0.9 ? 'cower' : 'idle';
        if (r.rest >= r.restDur) {
          this.react = null;
          if (v && !r.quiet && C.player.vehicle === v && Math.random() < 0.4) this.react = { kind: 'gesture', gesture: 'fist', t: 0, dur: rand(1.2, 1.8), target: v, step: 0, dx: 0, dz: 0, then: (q) => q.resume() };
          else this.resume();
        }
        break;
      }
      case 'tumble': this.updateTumble(r, dt); break;
      case 'cower': {
        this.anim = r.t < r.dur ? 'cower' : 'idle';
        if (r.t >= r.dur) { const d = angleDiff(this.heading, Math.atan2(r.x - p.x, r.z - p.z)); this.heading += clamp(d, -4 * dt, 4 * dt); }
        if (r.t >= r.dur + r.after) this.react = null;
        break;
      }
      case 'flinch': {
        this.anim = r.t < r.dur ? 'cower' : 'idle';
        if (r.t > r.dur * 0.5) { const d = angleDiff(this.heading, Math.atan2(r.x - p.x, r.z - p.z)); this.heading += clamp(d, -6 * dt, 6 * dt); }
        if (r.t >= r.dur + r.after) this.react = null;
        break;
      }
      case 'sidestep': {
        if (r.moved < r.dist) {
          const step = Math.min(2.4 * dt, r.dist - r.moved + 0.005);
          r.moved += this.tryMove(r.dx * step, r.dz * step) ? step : r.dist;
          this.anim = 'walk'; this.animSpeed = 1.6;
        } else this.anim = r.say ? 'talk' : 'idle';
        this.lookT = clamp(angleDiff(this.heading, Math.atan2(C.player.x - p.x, C.player.z - p.z)), -1.1, 1.1);
        if (r.t >= r.dur) { this.react = null; this.lookT = 0; }
        break;
      }
      case 'emote': {
        const st = r.state;
        if (r.faceX !== undefined) { const d = angleDiff(this.heading, Math.atan2(r.faceX - p.x, r.faceZ - p.z)); this.heading += clamp(d * (r.turn || 1), -4 * dt, 4 * dt); this.lookT = clamp(angleDiff(this.heading, Math.atan2(r.faceX - p.x, r.faceZ - p.z)), -1, 1); }
        if (st === 'fist') { this.anim = 'talk'; this.fwT = r.t < r.dur - 0.25 ? 1 : 0; }
        else if (st === 'ground') { this.anim = 'idle'; this.gsT = r.t < r.dur - 0.3 ? 1 : 0; }
        else this.anim = st;
        this.spd = 0;
        if (r.t >= r.dur) { this.react = null; this.fwT = 0; if (st === 'ground') this.gsT = 0; this.lookT = 0; }
        break;
      }
      case 'chat': {
        const c = r.chat, other = c.a === this ? c.b : c.a;
        if (!other || other.removed || !other.react || other.react.chat !== c) { this.react = null; this.partner = null; break; }
        if (c.a === this) { c.t += dt; c.swap -= dt; if (c.swap <= 0) { c.turn = !c.turn; c.swap = rand(1.8, 3.6); } }
        const d = angleDiff(this.heading, Math.atan2(other.pos.x - p.x, other.pos.z - p.z)); this.heading += clamp(d, -4 * dt, 4 * dt);
        // settle at a comfortable distance
        const dist = Math.hypot(other.pos.x - p.x, other.pos.z - p.z);
        if (dist < 0.85 && dist > 0.01) { const k = Math.min(0.6 * dt, (0.85 - dist) * 0.5); this.tryMove(-(other.pos.x - p.x) / dist * k, -(other.pos.z - p.z) / dist * k); }
        this.spd = 0;
        const mine = (c.a === this) === c.turn;
        this.anim = c.t > c.dur - 1.4 ? 'wave' : mine ? 'talk' : 'idle';
        if (c.t >= c.dur) { this.react = null; this.partner = null; }
        break;
      }
      case 'gesture': {
        // angry (or just indignant) at a vehicle
        const v = r.target;
        if (r.step > 0) { const st = Math.min(1.8 * dt, r.step); r.step -= st; const l = Math.hypot(r.dx, r.dz) || 1; this.tryMove((r.dx / l) * st, (r.dz / l) * st); }
        if (v && v.pos) { const d = angleDiff(this.heading, Math.atan2(v.pos.x - p.x, v.pos.z - p.z)); this.heading += clamp(d, -6 * dt, 6 * dt); }
        if (r.stumble && r.t < r.stumble) this.anim = 'stumble';
        else { this.anim = 'talk'; this.fwT = r.gesture === 'fist' && r.t < r.dur - 0.25 ? 1 : 0; }
        this.spd = 0;
        if (r.t >= r.dur) { this.react = null; this.fwT = 0; if (r.then) r.then(this); }
        break;
      }
      default: this.react = null;
    }
  }

  updateTumble(r, dt) {
    const C = this.C, p = this.pos, w = C.world;
    r.total += dt;
    if (r.phase === 0) {                                        // knocked off their feet
      this.yOff += r.vy * dt; r.vy -= 17 * dt;
      const bx = p.x, bz = p.z;
      if (!this.tryMove(r.vx * dt, r.vz * dt)) { r.vx *= -0.2; r.vz *= -0.2; }
      else if (Math.abs(p.x - bx - r.vx * dt) + Math.abs(p.z - bz - r.vz * dt) > 0.02) { r.vx *= 0.55; r.vz *= 0.55; }      // glanced off a wall
      this.gy = w.heightAt(p.x, p.z, p.y + 0.35); p.y += (this.gy - p.y) * damp(16, dt);
      this.heading += r.spin * dt; r.spin *= 1 - Math.min(1, 2.2 * dt);
      this.tilt += (-1.05 - this.tilt) * damp(7, dt);
      this.anim = r.hard ? 'fall' : 'stumble';
      if (this.yOff <= 0 && r.vy < 0) { this.yOff = 0; r.phase = 1; r.t = 0; if (r.hard) C.game.audio.play('land', { x: p.x, z: p.z, volume: 0.5, rate: 1.1 }); }
    } else if (r.phase === 1) {                                 // skid on their backside
      const k = Math.exp(-5.5 * dt); r.vx *= k; r.vz *= k;
      if (!this.tryMove(r.vx * dt, r.vz * dt)) { r.vx = 0; r.vz = 0; }
      this.tilt += (-0.75 - this.tilt) * damp(6, dt);
      this.gsT = 1; this.dazed = 1; this.anim = 'idle';
      if (Math.hypot(r.vx, r.vz) < 0.7 || r.t > 0.8) { r.phase = 2; r.t = 0; }
    } else if (r.phase === 2) {                                 // sitting up, seeing stars
      this.tilt += (0 - this.tilt) * damp(5, dt);
      this.gsT = 1; this.dazed = 1; this.anim = 'idle';
      if (r.t > r.downT) { r.phase = 3; r.t = 0; }
    } else if (r.phase === 3) {                                 // up they get
      this.tilt += (0 - this.tilt) * damp(10, dt);
      this.gsT = 0; this.anim = 'idle';
      const v = r.V; if (v && v.pos && !v.removed) { const d = angleDiff(this.heading, Math.atan2(v.pos.x - p.x, v.pos.z - p.z)); this.heading += clamp(d, -5 * dt, 5 * dt); }
      if (r.t > 0.75) { r.phase = 4; r.t = 0; this.dazed = 0; this.tilt = 0; }
    } else {                                                    // …and shake a fist at the car
      const v = r.V; if (v && v.pos && !v.removed) { const d = angleDiff(this.heading, Math.atan2(v.pos.x - p.x, v.pos.z - p.z)); this.heading += clamp(d, -6 * dt, 6 * dt); }
      this.anim = 'talk'; this.fwT = r.t < 1.55 ? 1 : 0;
      if (r.t > 1.85) { this.react = null; this.fwT = 0; this.hurry = C.net.onRoad(p.x, p.z) ? 4 : 0; this.resume(); }
    }
  }
  /** pick the thread back up after being knocked or scared out of position */
  resume() {
    const t = this.task, p = this.pos;
    if (this.scripted && this.behaviour !== 'walk' && (!t || t.type === 'hold')) {
      // scripted people go back to where they were told to stand
      const a = this.anchor;
      if (a && Math.hypot(a.x - p.x, a.z - p.z) > 0.5) { this.startGo(a.x, a.z, { then: (q) => { q.startHold(); q.faceT = a.heading; } }); return; }
      if (!t) this.startHold();
      return;
    }
    if (!t || t.type === 'linger' || t.type === 'hold' || (t.type === 'go' && t.spot)) { this.leaveSpot(); this.lastNode = -1; this.task = null; this.plan(); return; }
    if (t.type === 'route' && (this.xs === 1 || this.xs === 2)) { this.xs = 0; this.lastNode = -1; this.task = null; this.plan(); }
  }

  // reactions triggered by the manager ------------------------------------------------------
  cower(x, z, dur = rand(1.3, 2.4)) {
    if (this.cowerCool > 0 || (this.react && this.react.kind !== 'chat' && this.react.kind !== 'emote')) return false;
    this.endChat(); this.cowerCool = 9;
    if (this.noCollide) return false;                          // seated people just look up
    this.react = { kind: 'cower', t: 0, dur, after: rand(0.8, 1.6), x, z };
    return true;
  }
  flinch(x, z) {
    if (this.react || this.flinchCool > 0) return false;
    this.flinchCool = 3;
    this.react = { kind: 'flinch', t: 0, dur: rand(0.4, 0.6), after: rand(0.9, 1.5), x, z };
    return true;
  }
  /** the player walked into us */
  sidestep(px, pz, pvx, pvz) {
    if (this.bumpCool > 0 || this.react || this.noCollide) return false;
    const p = this.pos; let dx = p.x - px, dz = p.z - pz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    // step across the player's line of travel, to the side we are already on
    const sp = Math.hypot(pvx, pvz);
    if (sp > 0.3) { const ux = pvx / sp, uz = pvz / sp, side = ux * dz - uz * dx >= 0 ? 1 : -1; dx = -uz * side * 0.85 + dx * 0.3; dz = ux * side * 0.85 + dz * 0.3; const l = Math.hypot(dx, dz); dx /= l; dz /= l; }
    this.bumpCool = 2.2;
    this.react = { kind: 'sidestep', t: 0, dur: rand(0.9, 1.5), dx, dz, dist: 0.62, moved: 0, say: Math.random() < 0.45 };
    this.C.counters.sidesteps++;
    return true;
  }

  // ------------------------------------------------------------------ visuals
  /** write transform + (at its LOD rate) animate. t = clock, dt = time since this ped was last animated */
  sync(dt, force) {
    const g = this.group, p = this.pos;
    if (this.detached) return;
    g.position.set(p.x, p.y + this.yOff, p.z);
    g.rotation.set(this.tilt, this.heading, 0);
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt * 3.2); const k = this.fade * this.fade * (3 - 2 * this.fade); g.scale.set(0.82 + 0.18 * k, k, 0.82 + 0.18 * k); if (this.fade >= 1) g.scale.set(1, 1, 1); }
    if (!force && dt <= 0) return;
    const C = this.C, body = this.body;
    let state = this.anim, speed = this.animSpeed || this.vis;
    if (state === 'walk' || state === 'run') {
      if (this.vis < 0.22) state = 'idle';                     // not actually getting anywhere: stand, don't tread air
      else if (state === 'walk' && this.vis > 2.7) state = 'run';
      else if (state === 'run' && this.vis < 2.2) state = 'walk';
      speed = this.vis;
    }
    C.M.animateCharacter(body, { state, speed, steer: 0, look: this.look }, C.t + this.id * 1.37, dt);
    if (this.gs > 0.001) applyGroundSit(body, this.gs, C.t + this.id, this.dazed);
    if (this.fw > 0.001) applyFist(body, this.fw, C.t + this.id);
    if (this.lw > 0.001) applyLean(body, this.lw, C.t + this.id);
    this.shown = state;
  }
}

function disposeBody(b) {
  const u = b && b.userData; if (!u) return;
  try { if (u.mesh && u.mesh.geometry) u.mesh.geometry.dispose(); if (u.skeleton && u.skeleton.dispose) u.skeleton.dispose(); } catch (err) { /* ignore */ }
}
const solidAny = (c) => c.y1 > 0.45;
function pathLen(net, path) { let L = 0; for (let i = 1; i < path.length; i++) { const e = net.edgeBetween(path[i - 1], path[i]); L += e ? e.len : 0; } return L; }
const _spots = [];
const JOIN_STEPS = [0, 2.5, -2.5, 5, -5, 8, -8];
const WALK_OPTS = { cross: 0.5 }, NIGHT_OPTS = { cross: 0.35, night: true }, NOCROSS_FIRST = { cross: 0.4, noFirstCross: true };
const JOG_OPTS = { cross: 0, kinds: new Set(['path']), kindsStrict: false, district: 'park' };

/** shortest distance between segments p1→p2 and p3→p4 (2D) */
export function segSegDist(x1, z1, x2, z2, x3, z3, x4, z4) {
  const ux = x2 - x1, uz = z2 - z1, vx = x4 - x3, vz = z4 - z3, wx = x1 - x3, wz = z1 - z3;
  const a = ux * ux + uz * uz, b = ux * vx + uz * vz, c = vx * vx + vz * vz, d = ux * wx + uz * wz, e = vx * wx + vz * wz;
  const D = a * c - b * b;
  let sN, sD = D, tN, tD = D;
  if (D < 1e-8) { sN = 0; sD = 1; tN = e; tD = c; }
  else {
    sN = b * e - c * d; tN = a * e - b * d;
    if (sN < 0) { sN = 0; tN = e; tD = c; } else if (sN > sD) { sN = sD; tN = e + b; tD = c; }
  }
  if (tN < 0) { tN = 0; if (-d < 0) sN = 0; else if (-d > a) sN = sD; else { sN = -d; sD = a; } }
  else if (tN > tD) { tN = tD; if (-d + b < 0) sN = 0; else if (-d + b > a) sN = sD; else { sN = -d + b; sD = a; } }
  const sc = Math.abs(sN) < 1e-9 ? 0 : sN / sD, tc = Math.abs(tN) < 1e-9 ? 0 : tN / tD;
  const dx = wx + sc * ux - tc * vx, dz = wz + sc * uz - tc * vz;
  return Math.hypot(dx, dz);
}
