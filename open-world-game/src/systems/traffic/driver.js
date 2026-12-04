// Marlow Bay — the driving brain. One instance drives one vehicle by writing vehicle.controls every fixed step.
// Ambient traffic, patrol cars in pursuit, scripted mission cars and race rivals all use this file.
//
//   import { createDriver } from '../traffic/driver.js';
//   const d = createDriver(game, vehicle, { style: 'calm', speed: 12, path: [[x, z], …], loop: false, obeyLights: true, avoid: true });
//   // every fixed step (inside your system's update(dt)):
//   d.update(dt);
//
// ── contract ─────────────────────────────────────────────────────────────────────────────────
// createDriver(game, vehicle, opts) → driver
//   opts.style       'calm'    under the limit, gentle inputs, big following gaps (default)
//                    'brisk'   at the limit, firmer, closer
//                    'racer'   late braking, corner-cutting lines, overtakes; does not slow for the end of its path
//                    'pursuit' fast; with setTarget it re-plans as the target moves and draws alongside instead of ramming
//   opts.speed       m/s cap (default: 11 calm, 15 brisk, the vehicle's top speed for racer/pursuit)
//   opts.path        [[x, z], …] to follow straight away (same as calling setPath)
//   opts.loop        the path is a circuit
//   opts.obeyLights  stop at red lights (default true for calm, false otherwise)
//   opts.avoid       brake for vehicles, the player on foot and pedestrians ahead (default true)
// driver.setPath(points, { loop })   follow these points in order. Corners are rounded for you; a point may carry its own
//                                    speed cap as a third element: [x, z, capMs].
// driver.setTarget(x, z)             go there along the roads (world.findPath); call it again whenever the target moves —
//                                    the route is re-planned as needed and the car homes in directly once it is close.
// driver.update(dt)                  once per fixed step; writes ONLY vehicle.controls
// driver.done                        true once the end of the path / the target has been reached
// driver.stuckFor                    seconds it has wanted to move but could not (0 while moving or waiting at a light)
// driver.dispose()                   stop driving (leaves the controls braking gently)
//
// ── extras (stable, used by the traffic system; handy for missions too) ──────────────────────
// driver.speed  (settable cap, m/s)  driver.style / driver.setStyle(name)      driver.obeyLights / driver.avoid (settable)
// driver.s                           metres travelled along the path so far (monotonic, survives appendPath)
// driver.appendPath(points)          add more points to the end of the current path (already-smooth lane geometry)
// driver.stopS                       path distance at which the car must stop and wait (Infinity = none)
// driver.lateral                     metres to drive right (+) / left (−) of the path, eased in (pulling in to a kerb)
// driver.blocked                     the vehicle / person it is currently waiting behind, or null;  driver.blockedFor seconds
// driver.dodgeMode                   2 = may pull out round stopped vehicles (default), 1 = only round empty / non-AI ones, 0 = never
// driver.dodgeLimitS                 path distance by which any such pass must be finished (Infinity = anywhere)
// driver.waiting                     'light' | 'stop' | 'obstacle' | null
// driver.speedNow, driver.offPath    current speed (m/s) and distance from the path centre line
// driverOf(vehicle)                  → the driver currently attached to a vehicle, or null
import { getSignals } from './signals.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };

// lat: cornering acceleration it plans for (m/s²) — or latK × the tyres' capacity; dec: planned braking (m/s²) — or decK × the brakes
const STYLES = {
  calm: { cap: 0.86, lat: 2.5, dec: 2.4, thr: 0.5, thrUp: 2.2, headway: 1.5, gap: 2.6, look0: 3.4, lookK: 0.62, fillet: 8.5, dodgeWait: 5, defSpeed: 11, overtake: false },
  brisk: { cap: 1, lat: 4.4, dec: 4.2, thr: 0.85, thrUp: 4, headway: 1.0, gap: 2.0, look0: 3.2, lookK: 0.55, fillet: 9.5, dodgeWait: 2.2, defSpeed: 15, overtake: false },
  racer: { cap: 1, latK: 0.72, decK: 0.7, thr: 1, thrUp: 9, headway: 0.32, gap: 1.2, look0: 3.6, lookK: 0.42, fillet: 13, dodgeWait: 0, defSpeed: Infinity, overtake: true },
  pursuit: { cap: 1, latK: 0.62, decK: 0.64, thr: 1, thrUp: 9, headway: 0.55, gap: 2.4, look0: 3.4, lookK: 0.45, fillet: 11, dodgeWait: 0, defSpeed: Infinity, overtake: true },
};

const brains = new WeakMap();
/** The driver currently attached to a vehicle (or null). */
export function driverOf(vehicle) { return brains.get(vehicle) || null; }

// scratch (sensing is synchronous, so every driver can share these)
const NS = 18;
const SX = new Float32Array(NS + 1), SZ = new Float32Array(NS + 1), DX = new Float32Array(NS + 1), DZ = new Float32Array(NS + 1);
const _pt = { x: 0, z: 0, dx: 0, dz: 1 };
const _sig = { node: null, dist: 0, state: null };
const _hit = { along: 0, lat: 0, k: 0 };

/** the physics' speed-sensitive steering lock (rad) — mirrors entities/vehicles.js */
function maxSteerAngle(spec, absF) {
  const r = Math.pow(absF / Math.max(30, spec.topSpeed * 0.85), 0.75);
  const t = r <= 0 ? 0 : r >= 1 ? 1 : r * r * (3 - 2 * r);
  return 0.62 + (0.085 - 0.62) * t;
}

// ---------------------------------------------------------------------------------------------- path conditioning
/** drop duplicates, undo the little back-hooks GPS lane paths have at right turns, round the corners */
function conditionPath(points, filletT, raw, closed) {
  const pts = [];
  for (const p of points) {
    if (!p) continue;
    const x = Array.isArray(p) ? +p[0] : +p.x, z = Array.isArray(p) ? +p[1] : +p.z;
    const cap = Array.isArray(p) && p.length > 2 && p[2] > 0 ? +p[2] : (p.speed > 0 ? +p.speed : Infinity);
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const l = pts[pts.length - 1];
    if (l && Math.hypot(l[0] - x, l[1] - z) < 0.35) { if (cap < l[2]) l[2] = cap; continue; }
    pts.push([x, z, cap]);
  }
  if (closed && pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.35) pts.pop();
  if (pts.length < 3) return pts;
  if (raw) { if (closed) pts.push([pts[0][0], pts[0][1], pts[0][2]]); return pts; }
  // de-hook: a short segment that runs backwards relative to both neighbours → replace by the lines' intersection
  for (let i = 1; i + 2 < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1], d = pts[i + 2];
    const mx = c[0] - b[0], mz = c[1] - b[1], ml = Math.hypot(mx, mz);
    if (ml > 9) continue;
    const ix = b[0] - a[0], iz = b[1] - a[1], ox = d[0] - c[0], oz = d[1] - c[1];
    if (mx * ix + mz * iz >= 0 || mx * ox + mz * oz >= 0) continue;
    const det = ix * -oz - iz * -ox;
    if (Math.abs(det) < 1e-3) continue;
    const t = ((c[0] - a[0]) * -oz - (c[1] - a[1]) * -ox) / det;
    pts.splice(i, 2, [a[0] + ix * t, a[1] + iz * t, Math.min(b[2], c[2])]);
  }
  // fillets (leg lengths are taken from the original corners, each fillet uses at most 48 % of a leg)
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const b = pts[i];
    if (!closed && (i === 0 || i === n - 1)) { out.push(b); continue; }
    const a = pts[(i - 1 + n) % n], c = pts[(i + 1) % n];
    let ix = b[0] - a[0], iz = b[1] - a[1], ox = c[0] - b[0], oz = c[1] - b[1];
    const li = Math.hypot(ix, iz), lo = Math.hypot(ox, oz);
    if (li < 1e-3 || lo < 1e-3) continue;
    ix /= li; iz /= li; ox /= lo; oz /= lo;
    const ang = Math.acos(clamp(ix * ox + iz * oz, -1, 1));
    if (ang < 0.3 || li < 3.2 || lo < 3.2) { out.push(b); continue; }
    const t = Math.min(filletT * Math.tan(Math.min(ang, 2.4) / 2), li * 0.48, lo * 0.48);
    const p0x = b[0] - ix * t, p0z = b[1] - iz * t, p2x = b[0] + ox * t, p2z = b[1] + oz * t;
    const m = ang > 1.1 ? 6 : 4;
    for (let k = 0; k <= m; k++) {
      const u = k / m, w = 1 - u;
      out.push([w * w * p0x + 2 * w * u * b[0] + u * u * p2x, w * w * p0z + 2 * w * u * b[1] + u * u * p2z, b[2]]);
    }
  }
  if (closed && out.length) out.push([out[0][0], out[0][1], out[0][2]]);
  return out;
}

/** shift a centre-line polyline to the right of travel (mitred joints) */
function offsetRight(pts, off) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(pts.length - 1, i + 1)];
    let ix = b[0] - a[0], iz = b[1] - a[1], ox = c[0] - b[0], oz = c[1] - b[1];
    const li = Math.hypot(ix, iz), lo = Math.hypot(ox, oz);
    if (li > 1e-6) { ix /= li; iz /= li; } else { ix = ox / (lo || 1); iz = oz / (lo || 1); }
    if (lo > 1e-6) { ox /= lo; oz /= lo; } else { ox = ix; oz = iz; }
    // right normals: (-fz, fx)
    let nx = -iz - oz, nz = ix + ox;
    const nl = Math.hypot(nx, nz);
    if (nl < 1e-4) { out.push([b[0] - iz * off, b[1] + ix * off]); continue; }
    nx /= nl; nz /= nl;
    const cosHalf = Math.max(0.45, nx * -iz + nz * ix);
    out.push([b[0] + nx * off / cosHalf, b[1] + nz * off / cosHalf]);
  }
  return out;
}

class Driver {
  constructor(game, vehicle, opts) {
    this.game = game; this.v = vehicle; this.world = game.world; this.spec = vehicle.spec;
    this.half = vehicle.half || { w: this.spec.width / 2, l: this.spec.length / 2 };
    this.wb = vehicle.wheelbase || this.spec.wheelbase || this.spec.length * 0.6;
    this.grip = 5.5 + 12.5 * (this.spec.grip ?? 0.8);
    this.rMin = this.wb / Math.tan(0.6);
    this.setStyle(opts.style || 'calm');
    this.speed = opts.speed > 0 ? +opts.speed : null;
    this.loop = !!opts.loop;
    this.obeyLights = opts.obeyLights !== undefined ? !!opts.obeyLights : this.style === 'calm';
    this.avoid = opts.avoid !== undefined ? !!opts.avoid : true;
    this.group = opts.group ?? null;                 // drivers of one group do not second-guess each other's crossing paths
    this.stopAtEnd = opts.stopAtEnd !== undefined ? !!opts.stopAtEnd : this.style !== 'racer';
    this.sig = getSignals(game);
    // path
    this.X = []; this.Z = []; this.S = []; this.CAPU = []; this.VC = []; this.PR = [];
    this.n = 0; this.i = 0; this.u = 0; this.s = 0; this.lapBase = 0; this.total = 0; this.offPath = 0;
    this.mode = 'idle'; this.done = false;
    // target following
    this.tx = 0; this.tz = 0; this.tvx = 0; this.tvz = 0; this.tStamp = -1; this.planX = 1e9; this.planZ = 1e9; this.planT = 0; this.direct = false; this.capT = Infinity; this.side = 0;
    // perception
    this.obsGap = Infinity; this.obsV = 0; this.blocked = null; this.blockedFor = 0; this.lightStop = Infinity; this.lightGo = null;
    this._senseEvery = 4; this._senseIn = (vehicle.id || 0) % 4;
    // externals
    this.stopS = Infinity; this.lateral = 0; this.bias = 0; this.dodge = 0; this.dodgeEndS = -1; this.dodgeObs = null; this.dodgeMode = 2; this.dodgeHold = 0; this.dodgeLimitS = Infinity;
    // state
    this.stuckFor = 0; this.stall = 0; this.waiting = null; this.speedNow = 0; this.rev = 0; this.revTry = 0; this.revStartS = 0; this.movedT = 0;
    this.thr = 0; this.brk = 0; this.t = 0; this.disposed = false; this.vDes = 0; this._lastRev = -9; this.offAlong = 0; this.remain = 0; this.pastEnd = false;
    brains.set(vehicle, this);
    if (opts.path && opts.path.length) this.setPath(opts.path, { loop: opts.loop });
  }

  setStyle(name) {
    const st = STYLES[name] || STYLES.calm;
    this.style = STYLES[name] ? name : 'calm'; this.st = st;
    this.lat = st.lat ?? st.latK * this.grip;
    this.dec = st.dec ?? st.decK * this.spec.brake;
    this.minGap = st.gap + this.half.l * 0.15;
    if (this.n > 1) this._profile(0);
  }

  // ------------------------------------------------------------------------------------------ paths
  setPath(points, { loop = false, raw = false } = {}) {
    this.loop = !!loop && points && points.length > 2;
    const fillet = Math.max(this.st.fillet, this.rMin * 1.75);
    const pts = conditionPath(points || [], fillet, raw, this.loop);
    this.mode = 'path';
    this._load(pts);
    return this;
  }

  /** append already-smooth points (lane geometry) to the current path */
  appendPath(points) {
    if (this.n < 1) return this.setPath(points, { raw: true });
    const from = this.n - 1;
    for (const p of points) {
      const x = +p[0], z = +p[1], l = this.n - 1;
      if (Math.hypot(this.X[l] - x, this.Z[l] - z) < 0.35) continue;
      this.X.push(x); this.Z.push(z); this.CAPU.push(p.length > 2 && p[2] > 0 ? +p[2] : Infinity); this.S.push(0); this.VC.push(Infinity); this.PR.push(0);
      this.n++;
    }
    this._measure(from); this._profile(Math.max(0, this.i - 1));
    this.done = false;
    return this;
  }

  _load(pts) {
    const n = pts.length;
    this.X.length = this.Z.length = this.S.length = this.CAPU.length = this.VC.length = this.PR.length = n;
    for (let k = 0; k < n; k++) { this.X[k] = pts[k][0]; this.Z[k] = pts[k][1]; this.CAPU[k] = pts[k][2] ?? Infinity; }
    this.n = n; this.i = 0; this.u = 0; this.done = false;
    this.lapBase = this.s;                 // keep `s` monotonic across re-plans
    if (n) this.S[0] = 0;
    this._measure(0); this._profile(0);
    this._senseIn = 0; this.dodge = 0; this.dodgeEndS = -1; this.dodgeObs = null;
    if (n > 1) this._nearestSegment(0, Math.min(n - 2, 6));
  }

  _measure(from) {
    const { X, Z, S, VC } = this, n = this.n;
    for (let k = Math.max(1, from); k < n; k++) S[k] = S[k - 1] + Math.hypot(X[k] - X[k - 1], Z[k] - Z[k - 1]);
    this.total = n ? S[n - 1] - S[0] : 0;
    // curvature caps (Menger curvature of each interior vertex)
    for (let k = Math.max(1, from - 1); k < n; k++) {
      let a = k - 1, c = k + 1;
      if (c >= n) { if (this.loop && n > 3) c = 1; else { VC[k] = Infinity; continue; } }
      const abx = X[k] - X[a], abz = Z[k] - Z[a], bcx = X[c] - X[k], bcz = Z[c] - Z[k];
      const cross = Math.abs(abx * bcz - abz * bcx), lab = Math.hypot(abx, abz), lbc = Math.hypot(bcx, bcz), lac = Math.hypot(X[c] - X[a], Z[c] - Z[a]);
      const kap = lab * lbc * lac > 1e-6 ? (2 * cross) / (lab * lbc * lac) : 0;
      VC[k] = kap > 1e-4 ? Math.max(2.2, Math.sqrt(this.lat / kap)) : Infinity;
    }
    if (from === 0) VC[0] = this.loop && n > 3 ? VC[n - 1] : Infinity;
  }

  /** backward pass: the fastest speed at every point from which each later corner can still be made */
  _profile(from) {
    const { S, VC, CAPU, PR } = this, n = this.n, cap = this.st.cap, dec = this.dec;
    if (n < 2) return;
    const end = this.loop ? Math.min(VC[n - 1], CAPU[n - 1] * cap) : this.stopAtEnd ? 0 : Math.min(VC[n - 1], CAPU[n - 1] * cap);
    PR[n - 1] = end;
    for (let pass = 0; pass < (this.loop ? 2 : 1); pass++) {
      if (pass === 1) PR[n - 1] = Math.min(PR[n - 1], PR[0]);
      for (let k = n - 2; k >= from; k--) {
        const lim = Math.min(VC[k], CAPU[k] * cap);
        PR[k] = Math.min(lim, Math.sqrt(PR[k + 1] * PR[k + 1] + 2 * dec * (S[k + 1] - S[k])));
      }
    }
  }

  _trim() {
    const cut = this.i - 6;
    if (cut < 12 || this.loop) return;
    this.X.splice(0, cut); this.Z.splice(0, cut); this.S.splice(0, cut); this.CAPU.splice(0, cut); this.VC.splice(0, cut); this.PR.splice(0, cut);
    this.n -= cut; this.i -= cut;
  }

  _nearestSegment(a, b) {
    const { X, Z } = this, x = this.v.pos.x, z = this.v.pos.z;
    let best = this.i, bd = Infinity;
    for (let k = a; k <= b && k < this.n - 1; k++) {
      const dx = X[k + 1] - X[k], dz = Z[k + 1] - Z[k], l2 = dx * dx + dz * dz;
      const t = l2 > 1e-9 ? clamp(((x - X[k]) * dx + (z - Z[k]) * dz) / l2, 0, 1) : 0;
      const d = (x - X[k] - dx * t) ** 2 + (z - Z[k] - dz * t) ** 2;
      if (d < bd - 0.01) { bd = d; best = k; }
    }
    this.i = best;
  }

  /** move the progress cursor forward to where the vehicle is */
  _advance() {
    const { X, Z, S } = this, x = this.v.pos.x, z = this.v.pos.z, n = this.n;
    let i = this.i, u = 0, guard = 0, dx = 0, dz = 0, l2 = 1;
    for (;;) {
      dx = X[i + 1] - X[i]; dz = Z[i + 1] - Z[i]; l2 = dx * dx + dz * dz;
      u = l2 > 1e-9 ? ((x - X[i]) * dx + (z - Z[i]) * dz) / l2 : 1;
      if (u < 1 || ++guard > 24) break;
      if (i < n - 2) i++;
      else if (this.loop) { i = 0; this.lapBase += this.total; }
      else break;
    }
    this.i = i;
    const uc = clamp(u, 0, 1), l = Math.sqrt(l2);
    this.u = uc;
    this.s = this.lapBase + S[i] + uc * l;
    this.offPath = l > 1e-6 ? ((x - X[i]) * -dz + (z - Z[i]) * dx) / l : 0;      // + = right of the path
    this.pastEnd = !this.loop && i >= n - 2 && u >= 1;
    this.remain = (1 - uc) * l;
  }

  /** point `d` metres ahead of the cursor along the path (extends the last segment beyond the end) */
  _ahead(d, out) {
    const { X, Z, S } = this, n = this.n;
    let i = this.i, rem = d + this.u * (S[i + 1] - S[i]);
    for (let guard = 0; guard < 400; guard++) {
      const L = S[i + 1] - S[i];
      if (rem <= L || (i >= n - 2 && !this.loop)) {
        const dx = X[i + 1] - X[i], dz = Z[i + 1] - Z[i], inv = L > 1e-6 ? 1 / L : 0, t = rem * inv;
        out.x = X[i] + dx * t; out.z = Z[i] + dz * t; out.dx = dx * inv; out.dz = dz * inv; out.i = i;
        return out;
      }
      rem -= L; i++;
      if (i >= n - 1) i = 0;
    }
    return out;
  }

  // ------------------------------------------------------------------------------------------ going to a target
  setTarget(x, z) {
    const now = this.t;
    if (this.tStamp >= 0 && now > this.tStamp) {
      const dt = Math.max(1 / 60, now - this.tStamp), k = Math.min(1, dt * 4);
      this.tvx += ((x - this.tx) / dt - this.tvx) * k; this.tvz += ((z - this.tz) / dt - this.tvz) * k;
      if (Math.hypot(x - this.tx, z - this.tz) > 30) { this.tvx = 0; this.tvz = 0; }
    }
    if (now !== this.tStamp || this.tStamp < 0) this.tStamp = now;
    this.tx = +x; this.tz = +z;
    if (this.mode !== 'target') { this.mode = 'target'; this.planT = 0; this.planX = 1e9; this.done = false; }
    return this;
  }

  _plan(dt) {
    const v = this.v, x = v.pos.x, z = v.pos.z, tx = this.tx, tz = this.tz;
    const dist = Math.hypot(tx - x, tz - z);
    this.planT -= dt;
    const pursuit = this.style === 'pursuit';
    const moved = Math.hypot(tx - this.planX, tz - this.planZ);
    const strayed = this.n > 1 && Math.abs(this.offPath) > 14;
    if (this.planT > 0 && !(moved > Math.max(6, dist * 0.2) && this.planT < (this.direct ? 0.22 : 0.9)) && !strayed && this.n > 1) return;
    const world = this.world;
    const near = dist < 34 && world.colliders.lineOfSight(x, z, tx, tz);
    this.planX = tx; this.planZ = tz;
    if (near) {
      this.direct = true; this.planT = 0.25;
      const ts = Math.hypot(this.tvx, this.tvz);
      if (pursuit && ts > 2.5) {
        // draw alongside: aim beside the target, a little ahead, and match its speed as we get level
        const ux = this.tvx / ts, uz = this.tvz / ts;
        const rx = x - tx, rz = z - tz;
        const off = this.half.w + 2.9, lead = Math.min(7, ts * 0.35);
        // which side? stay on the one we are on if it is clear road, else the other, else tuck in behind
        let side = this.side || (rx * -uz + rz * ux >= 0 ? 1 : -1);
        if (!this._sideClear(tx, tz, ux, uz, off * side)) side = this._sideClear(tx, tz, ux, uz, -off * side) ? -side : 0;
        this.side = side || this.side;
        const level = (tx - x) * ux + (tz - z) * uz;                    // + = we are behind it
        if (side === 0) {
          const back = this.half.l + 7;
          this.capT = Math.max(3, ts + clamp((level - back) * 0.8, -4, 10));
          this._load([[x, z, Infinity], [tx - ux * back, tz - uz * back, Infinity], [tx + ux * 6, tz + uz * 6, Infinity]]);
          this.done = false;
        } else {
          const ax = tx + -uz * off * side + ux * lead, az = tz + ux * off * side + uz * lead;
          this.capT = Math.max(4, ts + clamp((level + lead) * 0.85, -5, 14));
          this._load([[x, z, Infinity], [ax, az, Infinity], [ax + ux * 22, az + uz * 22, Infinity]]);
          this.done = Math.abs(level) < 3.2;
        }
      } else {
        const stand = pursuit ? this.half.l + 3.4 : 0;
        const k = dist > 0.01 ? Math.max(0, dist - stand) / dist : 0;
        this.capT = Infinity;
        if (dist < Math.max(3.2, stand + 1.2)) { this.done = true; this.n = 0; return; }
        this._load([[x, z, Infinity], [x + (tx - x) * k, z + (tz - z) * k, Infinity]]);
        this.done = false;
      }
      return;
    }
    this.direct = false; this.capT = Infinity; this.done = false;
    this.planT = pursuit ? 1.1 : 2.4;
    let centre = null;
    try { centre = world.findPath([x, z], [tx, tz], { lane: false }); } catch (err) { centre = null; }
    if (!centre || centre.length < 2) centre = [[x, z], [tx, tz]];
    const lane = offsetRight(centre, 2.0);
    const pts = [[x, z]];
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    for (let k = 0; k < lane.length; k++) {
      const p = lane[k];
      if (k < lane.length - 1) {
        const dx = p[0] - x, dz = p[1] - z, d = Math.hypot(dx, dz);
        if (d < 3.5) continue;
        if (k === 0 && d < 12 && dx * fx + dz * fz < 0) continue;      // the snapped start point is behind us
      }
      pts.push(p);
    }
    const last = pts[pts.length - 1];
    if (Math.hypot(last[0] - tx, last[1] - tz) > 3.5 && Math.hypot(centre[centre.length - 1][0] - tx, centre[centre.length - 1][1] - tz) < 1) { /* target is on the road: the lane point is the goal */ }
    else if (Math.hypot(last[0] - tx, last[1] - tz) > 3.5) pts.push([tx, tz]);
    this.setPath(pts, { loop: false });
    this.mode = 'target';
  }

  /** is the strip `off` metres to the right (+) / left (−) of a target moving along (ux, uz) drivable just ahead? */
  _sideClear(tx, tz, ux, uz, off) {
    const world = this.world, hw = this.half.w, list = this.game.vehicles.list, v = this.v;
    for (let k = 0; k < 3; k++) {
      const px = tx - uz * off + ux * k * 9, pz = tz + ux * off + uz * k * 9;
      if (world.layout && world.layout.inHull(px, pz) ? !!world.blockAt(px, pz) : world.isWater(px, pz)) return false;
      if (!world.colliders.isFree(px, pz, hw + 0.2, v.pos.y, 1.5)) return false;
      for (let n = 0; n < list.length; n++) {
        const o = list[n];
        if (o === v || Math.abs(o.speed) > 2.5) continue;               // moving traffic is the perception code's business
        const dx = o.pos.x - px, dz = o.pos.z - pz, r = hw + o.bound + 0.3;
        if (dx * dx + dz * dz < r * r) return false;
      }
    }
    return true;
  }

  // ------------------------------------------------------------------------------------------ perception
  /** where (along / across the sampled corridor) a world point sits; returns false when it is not near it */
  _locate(px, pz, K, step) {
    let bk = 0, bd = Infinity;
    for (let k = 0; k <= K; k++) { const ex = px - SX[k], ez = pz - SZ[k], d = ex * ex + ez * ez; if (d < bd) { bd = d; bk = k; } }
    const ex = px - SX[bk], ez = pz - SZ[bk];
    _hit.along = bk * step + ex * DX[bk] + ez * DZ[bk];
    _hit.lat = ex * -DZ[bk] + ez * DX[bk];           // + = right of travel
    _hit.k = bk;
    return bd;
  }

  _sense() {
    const v = this.v, game = this.game, st = this.st;
    const x = v.pos.x, z = v.pos.z, sp = Math.max(0, v.speed), hw = this.half.w, hl = this.half.l;
    // ---- lights
    if (this.obeyLights && this.n > 1) {
      this._ahead(0, _pt);
      const heading = Math.atan2(_pt.dx, _pt.dz);
      this.sig.ahead(x, z, heading, _sig, Math.max(25, (sp * sp) / (2 * this.dec) + 18));
      let stop = Infinity;
      if (_sig.node) {
        const d = _sig.dist - hl - 0.9;
        if (d > -1.2) {
          if (_sig.state === 'red') { if (this.lightGo !== _sig.node || d > 3) stop = Math.max(0, d); }
          else if (_sig.state === 'amber') {
            if (this.lightGo !== _sig.node && (sp * sp) / (2 * Math.max(d, 0.3)) < this.dec * 1.5) stop = Math.max(0, d); else this.lightGo = _sig.node;
          } else this.lightGo = null;
        }
      } else this.lightGo = null;
      this.lightStop = stop;
    } else this.lightStop = Infinity;

    if (!this.avoid || this.n < 2) { this.obsGap = Infinity; this.blocked = null; return; }
    // ---- corridor samples
    const D = clamp((sp * sp) / (2 * this.dec) + sp * st.headway + this.minGap + hl + 7, 13, 70);
    const K = NS, step = D / K;
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    SX[0] = x; SZ[0] = z; DX[0] = fx; DZ[0] = fz;
    const lat = this.bias;
    for (let k = 1; k <= K; k++) {
      this._ahead(k * step - this.offAlong, _pt);
      // blend from the car's own line onto the path over the first few samples
      SX[k] = _pt.x - _pt.dz * lat; SZ[k] = _pt.z + _pt.dx * lat; DX[k] = _pt.dx; DZ[k] = _pt.dz;
    }
    const margin = 0.3 + sp * 0.018;
    let gap = Infinity, gv = 0, who = null;
    let dodgeLo = 0, dodgeHi = 0, dodgeAlong = 0;
    const list = game.vehicles.list, myId = v.id;
    for (let n = 0; n < list.length; n++) {
      const o = list[n];
      if (o === v) continue;
      const ox = o.pos.x - x, oz = o.pos.z - z, reach = D + o.bound + 2;
      if (ox > reach || ox < -reach || oz > reach || oz < -reach) continue;
      if (Math.abs(o.pos.y - v.pos.y) > 2.5) continue;
      const so = Math.sin(o.heading), co = Math.cos(o.heading);
      const corr = hw + o.radius + (o === this.dodgeObs ? 0.1 : margin);      // squeeze past the thing we pulled out for
      let inCorr = false, oGap = Infinity, lo = Infinity, hi = -Infinity, oAlong = 0, ok = 0;
      for (let c = 0; c < o.circles.length; c++) {
        const off = o.circles[c];
        const d2 = this._locate(o.pos.x + so * off, o.pos.z + co * off, K, step);
        if (d2 > (corr + step) * (corr + step) + 9) continue;
        if (_hit.lat < lo) lo = _hit.lat; if (_hit.lat > hi) hi = _hit.lat;
        // whatever the path says, never drive the nose into something right in front of it
        const bx = ox + so * off, bz = oz + co * off, b0 = bx * fx + bz * fz - hl - o.radius;
        if (b0 > -0.5 && b0 < 1.6 + sp * 0.35 && Math.abs(bx * fz - bz * fx) < hw + o.radius * 0.7) {
          if (b0 < oGap) { oGap = Math.max(0, b0); oAlong = b0 + hl + o.radius; ok = 0; }
          inCorr = true;
          continue;
        }
        if (_hit.along < hl * 0.35) continue;                         // level with us or behind
        if (_hit.lat > -corr && _hit.lat < corr) {
          const g = _hit.along - hl - o.radius;
          if (g < oGap) { oGap = g; oAlong = _hit.along; ok = _hit.k; }
          inCorr = true;
        }
      }
      if (inCorr) {
        if (oGap < gap) {
          gap = oGap; who = o;
          gv = Math.max(0, o.vel.x * DX[ok] + o.vel.z * DZ[ok]);
          dodgeLo = lo; dodgeHi = hi; dodgeAlong = oAlong;
        }
        continue;
      }
      // crossing traffic: will it be in our way when we get there?
      const os2 = o.vel.x * o.vel.x + o.vel.z * o.vel.z;
      if (os2 < 1.2) continue;
      const ob = brains.get(o);
      if (ob && !ob.disposed && ((this.group !== null && ob.group === this.group) || o.id > myId)) continue;   // they give way to us
      const rr = hw + o.bound * 0.72 + 0.7;
      for (let j = 1; j <= 5; j++) {
        const t = j * 0.45, al = sp * t + 0.8 * t * t;
        if (al > D) break;
        const k = Math.min(K, Math.round(al / step));
        const ex = o.pos.x + o.vel.x * t - SX[k], ez = o.pos.z + o.vel.z * t - SZ[k];
        if (ex * ex + ez * ez < rr * rr) {
          const g = al - hl - 2.2;
          if (g < gap) { gap = Math.max(0.3, g); gv = 0; who = o; dodgeLo = dodgeHi = 0; dodgeAlong = -1; }
          break;
        }
      }
    }
    // ---- people: the player on foot and pedestrians
    const pl = game.player;
    if (pl && !pl.vehicle && pl.pos) {
      const g = this._person(pl.pos.x, pl.pos.z, pl.vel ? pl.vel.x : 0, pl.vel ? pl.vel.z : 0, pl.pos.y, D, K, step, sp);
      if (g < gap) { gap = g; gv = 0; who = pl; dodgeAlong = -1; }
    }
    const peds = game.peds && game.peds.list;
    if (peds) {
      const arr = Array.isArray(peds) ? peds : null;
      if (arr) {
        for (let n = 0; n < arr.length; n++) {
          const p = arr[n], pp = p && (p.pos || (p.group && p.group.position));
          if (!pp) continue;
          const ox = pp.x - x, oz = pp.z - z;
          if (ox > D + 3 || ox < -D - 3 || oz > D + 3 || oz < -D - 3) continue;
          let pvx = 0, pvz = 0;
          if (p.vel) { pvx = p.vel.x || 0; pvz = p.vel.z || 0; }
          else if (p.state === 'walk' || p.state === 'run' || p.state === 'cross' || p.state === 'flee') { const ps = p.speed > 0 ? p.speed : p.state === 'walk' ? 1.4 : 3.2; pvx = Math.sin(p.heading || 0) * ps; pvz = Math.cos(p.heading || 0) * ps; }
          const g = this._person(pp.x, pp.z, pvx, pvz, pp.y ?? v.pos.y, D, K, step, sp);
          if (g < gap) { gap = g; gv = 0; who = p; dodgeAlong = -1; }
        }
      } else if (typeof peds.forEach === 'function') {
        peds.forEach((p) => {
          const pp = p && (p.pos || (p.group && p.group.position));
          if (!pp) return;
          const g = this._person(pp.x, pp.z, 0, 0, pp.y ?? v.pos.y, D, K, step, sp);
          if (g < gap) { gap = g; gv = 0; who = p; dodgeAlong = -1; }
        });
      }
    }
    this.obsGap = gap; this.obsV = gv;
    if (who !== this.blocked) { this.blocked = who; if (!who) this.blockedFor = 0; }

    // ---- going round something that is not going to move (or, for racers, anything slower)
    if (this.dodge !== 0) {
      if (this.s > this.dodgeEndS) { this.dodge = 0; this.dodgeObs = null; }
      else if (who === this.dodgeObs && who && gap < 7 && sp < 1.2 && Math.abs(this.bias - this.lateral - this.dodge) < 0.3) {
        // pulled out but still not clear of it (the first guess was made from further back, perhaps mid-corner): measure again
        if (!this._tryDodge(who, dodgeLo + lat, dodgeHi + lat, dodgeAlong, K, step, D)) { this.dodge = 0; this.dodgeObs = null; this.dodgeHold = this.t + 3; }
      }
    } else if (this.dodgeMode > 0 && who && who.circles && dodgeAlong > 0 && gap < 26 && this.t > this.dodgeHold) {
      const ob = brains.get(who);
      const empty = !who.driver && !who.ai && !who.hold;
      const dead = ob ? ob.stuckFor > 7 : false;
      const slow = Math.abs(who.speed) < 0.4;
      let go = false;
      if (st.overtake) go = gv < sp - 1.5 || slow;
      else if (slow && empty) go = true;
      else if (slow && !ob) go = this.blockedFor > st.dodgeWait * 2.4;        // somebody sitting in a stopped car
      else if (slow && dead) go = this.blockedFor > st.dodgeWait;
      // a driver who pulled out to pass something and got caught half-way is poking into our lane: ease round their nose
      const poking = !!ob && !ob.disposed && slow && (ob.dodge !== 0 || ob.dodgeHold > ob.t || Math.abs(ob.bias - ob.lateral) > 0.4);
      if (poking && this.blockedFor > 2.5) go = true;
      if (go && (this.dodgeMode > 1 || empty || !ob || poking)) this._tryDodge(who, dodgeLo + lat, dodgeHi + lat, dodgeAlong, K, step, D, poking);
    }
  }

  /** gap to a person standing in (or walking into) the corridor */
  _person(px, pz, pvx, pvz, py, D, K, step, sp) {
    const v = this.v;
    if (Math.abs(py - v.pos.y) > 2.2) return Infinity;
    const ox = px - v.pos.x, oz = pz - v.pos.z;
    if (ox > D + 3 || ox < -D - 3 || oz > D + 3 || oz < -D - 3) return Infinity;
    const hw = this.half.w, hl = this.half.l;
    let best = Infinity;
    for (let j = 0; j <= 3; j++) {
      const t = j * 0.5;
      if (j > 0 && pvx * pvx + pvz * pvz < 0.2) break;
      const d2 = this._locate(px + pvx * t, pz + pvz * t, K, step);
      const corr = hw + 0.5 + (j === 0 ? 0.45 : 0.25);
      if (d2 > (corr + step) * (corr + step) + 4) continue;
      if (_hit.along < hl * 0.6 || _hit.lat < -corr || _hit.lat > corr) continue;
      // someone stepping in further up the road only matters if we would arrive about then
      if (j > 0 && Math.abs(_hit.along - hl - sp * t) > 5 + sp * 0.4) continue;
      const g = _hit.along - hl - 0.45 - 1.1;
      if (g < best) best = g;
    }
    return best < 0.3 && best > -3 ? 0.3 : best;
  }

  _tryDodge(o, lo, hi, along, K, step, D, squeeze = false) {
    const v = this.v, world = this.world, hw = this.half.w, list = this.game.vehicles.list;
    const need = hw + o.radius + (squeeze ? 0.45 : 0.75);
    const options = [lo - need, hi + need];                       // pass on the left first (towards the crown of the road)
    if (Math.abs(options[1]) < Math.abs(options[0]) - 1.5) options.reverse();
    const passLen = along + o.bound + this.half.l + 4;
    if (this.s + passLen > this.dodgeLimitS + (squeeze ? 6 : 0)) return false;        // not enough road before the junction to get back in lane
    for (const off of options) {
      if (Math.abs(off) > 5.2) continue;
      const shift = off - this.bias;                              // samples already carry the current bias
      let free = true;
      // the road itself: stay off pavements and away from walls
      for (let k = 2; k <= K && free; k += 2) {
        if (k * step > passLen + 4) break;
        const px = SX[k] - DZ[k] * shift, pz = SZ[k] + DX[k] * shift;
        if (world.layout && world.layout.inHull(px, pz) ? (world.blockAt(px, pz) && !this.st.overtake) : (world.isWater(px, pz) || Math.abs(off) > 3.8)) free = false;
        else if (!world.colliders.isFree(px, pz, hw + 0.25, v.pos.y, 1.5)) free = false;
      }
      // other traffic in that strip, now and for as long as the pass will take (oncoming cars close fast)
      for (let n = 0; n < list.length && free; n++) {
        const q = list[n];
        if (q === v || q === o) continue;
        const qx = q.pos.x - v.pos.x, qz = q.pos.z - v.pos.z, reach = passLen + 95;
        if (qx > reach || qx < -reach || qz > reach || qz < -reach) continue;
        const moving = q.vel.x * q.vel.x + q.vel.z * q.vel.z > 0.3;
        for (let j = 0; j <= 5 && free; j++) {
          const t = j * 1.5;
          this._locate(q.pos.x + q.vel.x * t, q.pos.z + q.vel.z * t, K, step);
          const l = _hit.lat - shift;
          if (l > -(hw + q.radius + 0.6) && l < hw + q.radius + 0.6 && _hit.along > -3 && _hit.along < passLen + 8) free = false;
          if (!moving) break;
        }
      }
      if (!free) continue;
      this.dodge = off; this.dodgeObs = o; this.dodgeEndS = this.s + passLen;
      if (along - this.half.l - o.radius < 4.5 && Math.abs(v.speed) < 0.5 && !this.rev && this._rearClear(4)) { this.rev = 1.1; this.revTry++; this.revStartS = this.s; }   // make room to swing out
      return true;
    }
    return false;
  }

  /** nothing (vehicle, the player, a wall) within `room` metres behind the tail? */
  _rearClear(room) {
    const v = this.v, hl = this.half.l, hw = this.half.w, sh = Math.sin(v.heading), ch = Math.cos(v.heading);
    const list = this.game.vehicles.list;
    for (let n = 0; n < list.length; n++) {
      const o = list[n];
      if (o === v) continue;
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, reach = hl + room + o.bound;
      if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
      const so = Math.sin(o.heading), co = Math.cos(o.heading);
      for (let c = 0; c < o.circles.length; c++) {
        const ex = dx + so * o.circles[c], ez = dz + co * o.circles[c];
        const along = ex * sh + ez * ch, lat = ex * ch - ez * sh;
        if (along < 0 && along > -(hl + room + o.radius) && Math.abs(lat) < hw + o.radius + 0.25) return false;
      }
    }
    const pl = this.game.player;
    if (pl && !pl.vehicle) {
      const ex = pl.pos.x - v.pos.x, ez = pl.pos.z - v.pos.z, along = ex * sh + ez * ch, lat = ex * ch - ez * sh;
      if (along < 0 && along > -(hl + room + 0.6) && Math.abs(lat) < hw + 0.7) return false;
    }
    return this.world.colliders.isFree(v.pos.x - sh * (hl + room * 0.6), v.pos.z - ch * (hl + room * 0.6), hw, v.pos.y, 1.5);
  }

  // ------------------------------------------------------------------------------------------ the step
  update(dt) {
    const v = this.v;
    if (this.disposed || !v || v.removed) return;
    const c = v.controls, st = this.st, spec = this.spec;
    this.t += dt;
    if (this.mode === 'target') this._plan(dt);
    const sp = v.speed, av = Math.abs(sp);
    this.speedNow = av;
    if (this.n < 2 || this.mode === 'idle') {
      c.throttle = 0; c.steer = 0; c.handbrake = 0; c.brake = av > 0.3 ? 0.6 : 1;
      this.waiting = null; this.stuckFor = 0; this.stall = 0; this.vDes = 0;
      return;
    }
    this._advance();
    if (this.i > 30) this._trim();
    this.offAlong = 0;

    // ---- perception (staggered; dead-reckoned in between)
    if (--this._senseIn <= 0) {
      this._senseIn = av < 0.3 && this.obsGap === Infinity && this.lightStop === Infinity ? this._senseEvery * 2 : this._senseEvery;
      this._sense();
    } else {
      if (this.obsGap < Infinity) this.obsGap -= (sp - this.obsV) * dt;
      if (this.lightStop < Infinity) this.lightStop = Math.max(0, this.lightStop - sp * dt);
    }

    // ---- how fast
    const X = this.X, Z = this.Z, S = this.S, i = this.i;
    let cap = Math.min(this.speed ?? st.defSpeed, spec.topSpeed * 0.97, this.capT);
    const pc = Math.min(this.CAPU[i], this.CAPU[i + 1]);
    if (pc < cap) cap = pc;
    cap *= st.cap;
    const dec = this.dec;
    let vDes = Math.min(cap, Math.sqrt(this.PR[i + 1] * this.PR[i + 1] + 2 * dec * this.remain));
    let waiting = null, aNeed = 0;
    // wandering off the line (after a knock, or a path that starts off to one side): ease back on
    const off = Math.abs(this.offPath - this.bias);
    if (off > 2.5) vDes = Math.min(vDes, Math.max(4, cap * (1 - Math.min(0.6, (off - 2.5) * 0.08))));
    // stop points
    let dStop = this.stopS - this.s;
    let why = 'stop';
    if (this.lightStop < dStop) { dStop = this.lightStop; why = 'light'; }
    if (dStop < Infinity) {
      const lim = dStop > 0.35 ? Math.sqrt(2 * dec * (dStop - 0.25)) : 0;
      if (lim < vDes) { vDes = lim; if (lim < 0.4) waiting = why; aNeed = dStop > 0.2 ? (av * av) / (2 * dStop) : spec.brake; }
    }
    // obstacles
    if (this.avoid && this.obsGap < Infinity) {
      // held up by people on foot for a while: edge forward instead of sitting a car's length back (they stop stepping out)
      const creep = this.blockedFor > 5 && this.blocked && !this.blocked.circles;
      const free = this.obsGap - (creep ? 0.25 : this.minGap), vo = this.obsV;
      let lim = free > 0.2 ? Math.min(Math.sqrt(vo * vo + 2 * dec * free), Math.max(free / st.headway, vo * 0.92 - 0.4)) : 0;
      if (creep && lim > 1.25) lim = 1.25;
      if (lim < vDes) {
        vDes = lim;
        if (lim < 0.4) waiting = 'obstacle';
        if (av > vo) aNeed = Math.max(aNeed, ((av - vo) * (av - vo)) / (2 * Math.max(0.25, this.obsGap - 0.6)));
      }
    }
    if (this.pastEnd) { vDes = 0; aNeed = Math.max(aNeed, dec); if (this.mode === 'path') this.done = true; }   // racers cross the line flat out, then pull up
    else if (this.mode === 'path' && !this.loop && this.stopAtEnd && this.S[this.n - 1] - (this.s - this.lapBase) < 1.2 && av < 0.6) this.done = true;
    this.vDes = vDes; this.waiting = waiting;
    if (waiting === 'obstacle' && av < 0.4) this.blockedFor += dt; else if (av > 1.2 || !this.blocked) this.blockedFor = 0;

    // ---- steering: pure pursuit on a point ahead
    const wantLat = this.lateral + this.dodge;
    if (this.bias !== wantLat) { const r = (0.75 + av * (this.dodge !== 0 ? 0.12 : 0.05)) * dt; this.bias += clamp(wantLat - this.bias, -r, r); }
    const L = clamp(st.look0 + st.lookK * av, Math.max(2.8, this.wb * 1.15), 28);
    this._ahead(L, _pt);
    const gx = _pt.x - _pt.dz * this.bias - v.pos.x, gz = _pt.z + _pt.dx * this.bias - v.pos.z;
    const sh = Math.sin(v.heading), ch = Math.cos(v.heading);
    const fwd = gx * sh + gz * ch, left = gx * ch - gz * sh, d2 = gx * gx + gz * gz;
    const lock = maxSteerAngle(spec, av);
    let steer;
    if (fwd < 0.2) steer = left >= 0 ? -1 : 1;
    else steer = clamp(-Math.atan((2 * left / Math.max(d2, 1)) * this.wb) / lock, -1, 1);
    // if we cannot turn tightly enough for what is coming, slow right down (long vehicles, tight corners)
    if (Math.abs(steer) > 0.92 && av > 2.5) vDes = Math.min(vDes, Math.max(2.2, av - 4 * dt * 60 * 0.05));

    // ---- stuck → back out and re-aim
    const wants = vDes > 1 && !waiting;
    if (this.rev > 0) {
      this.rev -= dt;
      const backed = this.revStartS - this.s;
      let stop = this.rev <= 0 || backed > 4;
      if (!stop && this.rev < 0.75 && av < 0.15) stop = true;           // something behind us
      if (!stop && (this._revTick = (this._revTick | 0) + 1) % 6 === 0 && !this._rearClear(1.6)) stop = true;
      if (stop) { this.rev = 0; this.movedT = 0; }
      else {
        c.throttle = -0.75; c.brake = sp > 0.6 ? 0.8 : 0; c.handbrake = 0;
        c.steer = (this.revTry % 3 === 0 ? 0.35 : 1) * -steer;
        this.thr = 0; this.brk = 0;
        this.stall += dt; this.stuckFor = this.stall;
        return;
      }
    }
    if (wants && av < 0.35) {
      this.stall += dt; this.movedT = 0;
      if (this.stall > 1.7 + Math.min(3, this.revTry * 0.4) && this.stall - this._lastRev > 2.6) { this._lastRev = this.stall; if (this._rearClear(4.5)) { this.rev = 1.25 + (this.revTry % 2) * 0.5; this.revTry++; this.revStartS = this.s; } }
    } else if (av > 1.5 || waiting) {
      this.movedT += dt;
      if (this.movedT > 0.8 || waiting) { this.stall = 0; this._lastRev = -9; if (this.movedT > 4) this.revTry = 0; }
    }
    // what the outside world sees: time spent failing to get anywhere (walls, or something that will not move out of the way)
    let sf = this.stall;
    if (waiting === 'obstacle') {
      // queued behind another driver: we are only as stuck as they are (a queue at a red light is not stuck)
      const b = this.blocked, ob = b && b.circles ? brains.get(b) : null;
      sf = Math.max(sf, ob && !ob.disposed ? Math.max(ob.stuckFor, this.blockedFor - 28) : this.blockedFor - 4);
    }
    this.stuckFor = sf > 0 ? sf : 0;

    // nose to nose with someone while pulled out: give the pass up and drop back into our own lane
    if (this.dodge !== 0 && waiting === 'obstacle' && this.blockedFor > 2.2) {
      const b = this.blocked, ob = b && b.circles ? brains.get(b) : null;
      if (b === this.dodgeObs ? this.blockedFor > 5 : (!ob || ob.blocked === v || this.blockedFor > 6)) {
        this.dodge = 0; this.dodgeObs = null; this.dodgeHold = this.t + 6;
        if (this._rearClear(5)) { this.rev = 2.4; this.revTry = 1; this.revStartS = this.s; }
      }
    }

    // ---- pedals
    let thrT = 0, brkT = 0;
    const err = vDes - sp;
    if (vDes < 0.3) {
      if (av < 0.5) brkT = 1;
      else brkT = clamp(Math.max(aNeed, dec * 0.7, av * 1.4) / spec.brake, 0.12, 1);
    } else if (err > 0) {
      thrT = clamp(err * 0.5 + (av < 1.2 ? 0.22 : 0.04), 0, st.thr);
    } else {
      const a = Math.max(-err * 2.2 + (err < -0.15 ? dec * 0.55 : 0), aNeed > dec * 1.15 ? aNeed : 0);
      if (a > 0.55 + av * 0.02) brkT = clamp(a / spec.brake, 0.06, 1);
    }
    if (sp < -0.5 && vDes > 0.3) { thrT = Math.max(thrT, 0.5); brkT = 0; }
    this.thr += clamp(thrT - this.thr, -8 * dt, st.thrUp * dt);
    this.brk += clamp(brkT - this.brk, -5 * dt, (aNeed > dec * 1.3 ? 30 : 7) * dt);
    c.throttle = brkT > 0 ? 0 : this.thr;
    c.brake = thrT > 0 ? 0 : this.brk;
    c.steer = steer; c.handbrake = 0;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (brains.get(this.v) === this) brains.delete(this.v);
    const c = this.v && this.v.controls;
    if (c) { c.throttle = 0; c.steer = 0; c.brake = 0.5; }
    this.blocked = null;
  }
}

export function createDriver(game, vehicle, opts = {}) {
  const old = brains.get(vehicle);
  if (old) old.dispose();
  return new Driver(game, vehicle, opts || {});
}

export const DRIVER_STYLES = Object.keys(STYLES);
