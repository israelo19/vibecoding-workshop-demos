// Marlow Bay — TRAFFIC: the cars that make the city feel inhabited.
//
// game.traffic = {
//   density,                    0..1, settable (how busy the streets are; also scaled by the quality setting)
//   cars,                       Set of AI-driven civilian vehicles currently alive
//   release(vehicle),           stop driving this car (the player took it, a mission wants it); safe for any vehicle
//   adopt(vehicle),             start ambient lane-driving this vehicle from where it stands → true when taken on
//   signalAt(x, z, heading),    'green' | 'amber' | 'red' | null — the traffic light an approach on that heading faces
//   // extras
//   count, target,              how many are alive / wanted right now
//   isTraffic(vehicle),         true while this system is driving it
//   busRoutes,                  [{ name, edges, stops: [{ x, z }] }]
// }
// Each AI vehicle carries v.ai = { traffic: true, kind: 'car' | 'bus', … } and a seated v.driver = { group, name, traffic: true }.
// Taking a car: 'player:entering-vehicle' releases it at once; the engine ejects the driver ('vehicle:driver-ejected') and
// PEDESTRIANS walks them off (if nobody adopts the driver they shrink away after ~11 s). A car the player leaves on the
// road is adopted back after 30 s once the player is 55 m away and not looking (tags other than `owned` keep us off).
// Test hooks: window.__game.trafficDebug — counts(), perf(reset?), report(), cars(), spawnNear(type?, dist?), spawnOn(edgeId, dist, type?),
//             fill(), clear(), drawPaths(on) (magenta lines: every car's planned path).
//
// How it works: every car follows lane edges of world.nav.roadGraph with the shared driving brain (driver.js). At each
// real junction a car asks for its path through the box; conflicting paths are never granted together (lights decide at
// signalled junctions, road class + first-come elsewhere, nobody enters a box they cannot leave), which is what keeps the
// city from gridlocking. Cars appear on lanes the camera cannot see and are withdrawn once far away or long out of view.
import * as THREE from 'three';
import { createDriver, driverOf } from './driver.js';
import { getSignals } from './signals.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// what drives where (weights)
const MIX = {
  downtown: { sedan: 22, taxi: 20, hatchback: 14, suv: 9, coupe: 8, van: 8, muscle: 3, scooter: 6, pickup: 3, roadster: 3 },
  oldtown: { hatchback: 22, sedan: 15, scooter: 13, taxi: 9, van: 8, pickup: 6, suv: 7, coupe: 6, roadster: 5, muscle: 2 },
  strand: { scooter: 17, roadster: 17, hatchback: 13, coupe: 10, sedan: 10, taxi: 10, suv: 7, muscle: 6, icecream: 2, van: 3 },
  docks: { pickup: 28, van: 26, sedan: 11, suv: 10, hatchback: 8, taxi: 4, muscle: 4, scooter: 2 },
  heights: { suv: 23, sedan: 22, hatchback: 15, coupe: 10, roadster: 6, muscle: 6, pickup: 6, scooter: 6, van: 3 },
  park: { hatchback: 18, sedan: 18, suv: 14, scooter: 12, roadster: 10, coupe: 8, taxi: 8, van: 4 },
  point: { roadster: 22, coupe: 16, scooter: 14, suv: 14, sedan: 12, hatchback: 12, muscle: 8 },
};
const BRISK = { taxi: 0.45, coupe: 0.3, roadster: 0.3, muscle: 0.35, scooter: 0.25, hatchback: 0.12, sedan: 0.1 };
// clockwise loops (right turns only, kerb lane all the way round) given by the junctions where the bus turns
const BUS_ROUTES = [
  { name: 'Strand Loop', corners: [[90, 70], [90, 250], [-180, 250], [-180, 70]], buses: 2 },
  { name: 'Harbour Loop', corners: [[360, 70], [360, 250], [90, 250], [90, 70]], buses: 1 },
  { name: 'Parkside Loop', corners: [[90, -200], [90, 70], [-180, 70], [-180, -200]], buses: 1 },
];
const QUALITY_SCALE = { low: 0.68, medium: 0.86, high: 1 };

export default function install(game) {
  const { world, bus, M } = game;
  const G = world.nav.roadGraph, edges = G.edges, gnodes = G.nodes;
  const sig = getSignals(game);
  const rng = mulberry(20241);
  const cars = new Set();            // vehicles (public)
  const list = [];                   // car records
  let now = 0, tick = 0, started = false, fillBurst = false;

  // ================================================================================================ road data
  const bez = (p0, c, p2, n) => { const out = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p2[1]]); } return out; };
  const polyLen = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
  const roadClass = (e) => (e.kind === 'avenue' || e.kind === 'boulevard' ? 2 : 1);
  const isJunction = (n) => n.kind === '4way' || n.kind === 't';

  /** the way through a node from one lane edge to another */
  function makeLink(e, c) {
    const o = edges[c.edge];
    let pts = c.points, inTrim = 0, outTrim = 0;
    if ((c.turn === 'left' || c.turn === 'right') && e.points.length === 2 && o.points.length === 2) {
      // tight corners get a wider sweep: start the turn a little earlier and finish it a little later
      const p0 = e.points[1], p2 = o.points[0];
      const fx = Math.sin(e.endHeading), fz = Math.cos(e.endHeading), gx = Math.sin(o.heading), gz = Math.cos(o.heading);
      const det = fx * -gz - fz * -gx;
      if (Math.abs(det) > 0.05) {
        const t = ((p2[0] - p0[0]) * -gz - (p2[1] - p0[1]) * -gx) / det;
        const cx = p0[0] + fx * t, cz = p0[1] + fz * t;
        const legOut = Math.hypot(p2[0] - cx, p2[1] - cz);
        const ext = 8.4 - Math.min(t, legOut);
        if (t > 0.5 && ext > 0.4) {
          inTrim = Math.min(ext, e.length * 0.3); outTrim = Math.min(ext, o.length * 0.3);
          pts = bez([p0[0] - fx * inTrim, p0[1] - fz * inTrim], [cx, cz], [p2[0] + gx * outTrim, p2[1] + gz * outTrim], 8);
        }
      }
    }
    const len = polyLen(pts);
    // samples for conflict tests
    const smp = []; let acc = 0;
    smp.push(pts[0]);
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dz), n = Math.max(1, Math.round(l / 1.4));
      for (let k = 1; k <= n; k++) smp.push([pts[i - 1][0] + (dx * k) / n, pts[i - 1][1] + (dz * k) / n]);
      acc += l;
    }
    return { id: 0, from: e, to: o, turn: c.turn, pts, len, inTrim, outTrim, node: e.to, smp, cls: roadClass(e), rank: c.turn === 'left' ? 1 : c.turn === 'uturn' ? 2 : 0, cap: Math.min(e.speed, o.speed), J: null, idx: 0 };
  }
  const edgeLinks = edges.map((e) => e.next.map((c) => makeLink(e, c)));
  const junctions = new Map();
  for (const n of gnodes) {
    if (!isJunction(n)) continue;
    const J = { id: n.id, x: n.x, z: n.z, signal: sig.isSignalNode(n.id), links: [], q: [], conf: null };
    for (const inId of n.in) for (const l of edgeLinks[inId]) { l.J = J; l.idx = J.links.length; J.links.push(l); }
    junctions.set(n.id, J);
  }
  function conflicts(J, a, b) {
    if (a === b) return false;
    if (a.from === b.from) return false;                         // same lane in: they simply follow each other
    if (!J.conf) J.conf = new Int8Array(J.links.length * J.links.length);
    const k = a.idx * J.links.length + b.idx;
    let c = J.conf[k];
    if (c === 0) {
      c = -1;
      if (a.to === b.to) c = 1;
      else {
        outer: for (const p of a.smp) for (const q of b.smp) { const dx = p[0] - q[0], dz = p[1] - q[1]; if (dx * dx + dz * dz < 2.7 * 2.7) { c = 1; break outer; } }
      }
      J.conf[k] = c; J.conf[b.idx * J.links.length + a.idx] = c;
    }
    return c > 0;
  }
  const endish = edges.map((e) => gnodes[e.to].kind === 'end' || e.quiet);
  const edgeDistrict = edges.map((e) => { const p = G.pointAt(e, e.length / 2); return world.districtAt(p.x, p.z) || 'downtown'; });
  const occ = edges.map(() => []);                               // car records per edge

  /** lane points of an edge between two distances, each carrying a speed cap */
  function edgePiece(e, d0, d1, cap, out = []) {
    const pts = e.points;
    if (pts.length === 2) {
      const dx = (pts[1][0] - pts[0][0]) / e.length, dz = (pts[1][1] - pts[0][1]) / e.length;
      out.push([pts[0][0] + dx * d0, pts[0][1] + dz * d0, cap], [pts[0][0] + dx * d1, pts[0][1] + dz * d1, cap]);
      return out;
    }
    const a = G.pointAt(e, d0); out.push([a.x, a.z, cap]);
    let acc = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (acc > d0 + 0.5 && acc < d1 - 0.5) out.push([pts[i][0], pts[i][1], cap]);
    }
    const b = G.pointAt(e, d1); out.push([b.x, b.z, cap]);
    return out;
  }

  // spawn samples in a coarse grid
  const CELL = 64, cells = new Map();
  const ckey = (ix, iz) => (ix + 512) * 2048 + (iz + 512);
  for (const e of edges) {
    if (e.length < 34) continue;
    const w = e.quiet ? 0.12 : gnodes[e.to].kind === 'end' || gnodes[e.from].kind === 'end' ? 0.1 : e.kind === 'street' ? 0.75 : e.kind === 'curve' ? 0.5 : 1;
    for (let d = 13; d < e.length - 17; d += 11) {
      const p = G.pointAt(e, d), k = ckey(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push({ e, d, x: p.x, z: p.z, h: p.heading, w });
    }
  }

  // ---- bus routes
  const nodeNear = (x, z) => { let b = null, bd = 1e9; for (const n of gnodes) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; b = n; } } return bd < 20 ? b : null; };
  const busRoutes = [];
  const busStopList = world.busStops || [];
  for (const def of BUS_ROUTES) {
    const corners = def.corners.map((c) => nodeNear(c[0], c[1]));
    if (corners.some((c) => !c)) continue;
    const cset = new Set(corners.map((c) => c.id));
    // first edge: the kerb lane arriving at corner 0 from the direction of the last corner
    const c0 = corners[0], cl = corners[corners.length - 1];
    const want = Math.atan2(c0.x - cl.x, c0.z - cl.z);
    let e = null;
    for (const id of c0.in) { const q = edges[id]; if (q.lane === q.lanes - 1 && Math.abs(angDiff(q.endHeading, want)) < 0.3) e = q; }
    if (!e) continue;
    const route = { name: def.name, edges: [], next: new Map(), stops: [], stopAt: new Map(), buses: def.buses, live: 0 };
    const first = e;
    let ok = true;
    for (let guard = 0; guard < 80; guard++) {
      route.edges.push(e);
      const turn = cset.has(e.to) ? 'right' : 'straight';
      const l = edgeLinks[e.id].find((q) => q.turn === turn);
      if (!l) { ok = false; break; }
      route.next.set(e.id, l);
      e = l.to;
      if (e === first) break;
    }
    if (!ok || e !== first) continue;
    for (const re of route.edges) {
      for (const s of busStopList) {
        if (Math.abs(angDiff(s.heading, re.heading)) > 0.5) continue;
        const pr = G.project(re, s.x, s.z);
        if (pr.off > 11 || pr.dist < 16 || pr.dist > re.length - 14) continue;
        route.stopAt.set(re.id, { dist: pr.dist, x: s.x, z: s.z });
        route.stops.push({ x: s.x, z: s.z, edge: re.id });
      }
    }
    busRoutes.push(route);
  }

  // ================================================================================================ drivers (people)
  const driverPool = [];
  function makeDriverGroup() {
    const g = M.buildCrowdCharacter(M.randomAppearance(rng));
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    return g;
  }
  function takeDriverGroup() { const g = driverPool.pop() || makeDriverGroup(); g.scale.setScalar(1); g.visible = true; return g; }
  function prewarm() {
    let n = 0;
    const stepFn = () => { for (let k = 0; k < 3 && driverPool.length < 40; k++, n++) driverPool.push(makeDriverGroup()); if (driverPool.length < 40 && n < 60) setTimeout(stepFn, 30); };
    setTimeout(stepFn, 200);
  }
  const fading = [];                 // ejected drivers nobody adopted: { d, t }

  // ================================================================================================ visibility
  const frustum = new THREE.Frustum(), projM = new THREE.Matrix4(), sphere = new THREE.Sphere();
  const view = { x: 0, z: 0, px: 0, pz: 0, vx: 0, vz: 0, far: 270 };
  const tall = (c) => c.tag === 'building' && c.y1 > 7 && !c.soft;
  function updateView() {
    const cam = game.camera.camera;
    projM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projM);
    view.x = cam.position.x; view.z = cam.position.z;
    const pv = game.player.vehicle, pp = pv ? pv.pos : game.player.pos;
    view.px = pp.x; view.pz = pp.z;
    view.vx = pv ? pv.vel.x : 0; view.vz = pv ? pv.vel.z : 0;
    view.far = game.quality.vehicleDistance || 270;
  }
  /** could the camera be showing something at (x, z)? */
  function canSee(x, z, r = 5) {
    const dx = x - view.x, dz = z - view.z, d2 = dx * dx + dz * dz;
    if (d2 > (view.far + r) * (view.far + r)) return false;
    if (d2 < 30 * 30) return true;
    sphere.center.set(x, 1.2, z); sphere.radius = r;
    if (!frustum.intersectsSphere(sphere)) return false;
    if (d2 > 45 * 45) {
      const col = world.colliders;
      // two rays (either side of the spot) must both be blocked by something tall for it to count as hidden
      const d = Math.sqrt(d2), nx = (-dz / d) * 2.2, nz = (dx / d) * 2.2;
      if (!col.lineOfSight(view.x, view.z, x + nx, z + nz, tall) && !col.lineOfSight(view.x, view.z, x - nx, z - nz, tall)) return false;
    }
    return true;
  }

  // ================================================================================================ cars
  function pickType(district) {
    const mix = MIX[district] || MIX.downtown;
    let total = 0; for (const k in mix) if (M.VEHICLE_SPECS[k]) total += mix[k];
    let r = rng() * total;
    for (const k in mix) { if (!M.VEHICLE_SPECS[k]) continue; r -= mix[k]; if (r <= 0) return k; }
    return 'sedan';
  }
  function chooseLink(car, e) {
    const ls = edgeLinks[e.id];
    if (!ls.length) return null;
    if (car.route) { const l = car.route.next.get(e.id); if (l) return l; car.route = null; car.kind = 'car'; }
    if (ls.length === 1) return ls[0];
    const end = gnodes[e.to];
    const far = Math.hypot(end.x - view.px, end.z - view.pz) > 130;
    let total = 0; const w = chooseW;
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i];
      let k = l.turn === 'straight' ? 5 : l.turn === 'left' ? 2 : l.turn === 'right' ? 2.6 : 0.03;
      if (endish[l.to.id]) k *= l.to.quiet ? 0.2 : 0.04;
      if (car.long && l.turn !== 'straight' && l.to.kind === 'street') k *= 0.15;          // big vehicles keep to big roads
      if (far) { const dot = Math.sin(l.to.heading) * (view.px - end.x) + Math.cos(l.to.heading) * (view.pz - end.z); k *= dot > 20 ? 2.6 : dot < -20 ? 0.45 : 1; }
      w[i] = k; total += k;
    }
    let r = rng() * total;
    for (let i = 0; i < ls.length; i++) { r -= w[i]; if (r <= 0) return ls[i]; }
    return ls[0];
  }
  const chooseW = new Float32Array(8);

  /** put the next stretch (junction + following edge) on the end of the car's path */
  function extend(car) {
    const d = car.d, cur = car.cur;
    if (!cur.link) { car.nxt = null; return; }
    const l = cur.link, cap = l.cap * car.speedF * (l.turn === 'straight' ? 1 : 0.9);
    const lp = extendBuf; lp.length = 0;
    for (const p of l.pts) lp.push([p[0], p[1], cap]);
    d.appendPath(lp);
    cur.linkEndS = d.endS;
    const e = l.to, link2 = chooseLink(car, e);
    const d1 = e.length - (link2 ? link2.inTrim : 0);
    lp.length = 0;
    edgePiece(e, l.outTrim, d1, e.speed * car.speedF, lp);
    d.appendPath(lp);
    car.nxt = { edge: e, link: link2, startS: d.endS - d1, stopS: d.endS, linkEndS: Infinity, J: link2 ? link2.J : null };
  }
  const extendBuf = [];

  function setEdge(car, e) {
    if (car.onEdge === e) return;
    if (car.onEdge) { const a = occ[car.onEdge.id], i = a.indexOf(car); if (i >= 0) a.splice(i, 1); }
    car.onEdge = e;
    if (e) occ[e.id].push(car);
  }

  /** start a vehicle lane-driving from edge `e` at distance `dist` */
  function startOn(car, e, dist, lead) {
    const v = car.v, d = car.d;
    const link = chooseLink(car, e);
    const d1 = e.length - (link ? link.inTrim : 0);
    const pts = [];
    if (lead) pts.push([v.pos.x, v.pos.z, 6]);
    edgePiece(e, Math.min(dist, d1 - 2), d1, e.speed * car.speedF, pts);
    d.setPath(pts, { raw: !lead });
    car.cur = { edge: e, link, startS: d.endS - d1, stopS: d.endS, linkEndS: Infinity, J: link ? link.J : null };
    car.jn = null;
    setEdge(car, e);
    extend(car);
    setBusStop(car);
    hold(car);
  }

  function hold(car) {
    // stop line for the junction ahead (unless we already hold its grant), and the bus stop if one is due
    const cur = car.cur, d = car.d;
    let s = Infinity;
    if (cur.J && !(car.jn && car.jn.granted)) s = cur.stopS - car.v.half.l - 0.9;
    if (car.stop && car.stop.s < s) s = car.stop.s;
    d.stopS = s;
  }

  function addCar(v, kind, route) {
    const spec = v.spec;
    const style = kind === 'bus' ? 'calm' : rng() < (BRISK[v.type] || 0.06) ? 'brisk' : 'calm';
    const d = createDriver(game, v, { style, speed: 40, obeyLights: false, avoid: true, group: 'traffic', stopAtEnd: true });
    Object.defineProperty(d, 'endS', { get() { return this.lapBase + (this.n ? this.S[this.n - 1] : 0); }, configurable: true });
    const car = {
      traffic: true, kind, v, d, route: route || null, long: spec.length > 6, speedF: kind === 'bus' ? 0.98 : style === 'brisk' ? 0.92 + rng() * 0.1 : 0.97 + rng() * 0.17,
      cur: null, nxt: null, jn: null, leaving: [], onEdge: null, stop: null, stopDone: -1,
      unseen: 0, seenT: 0, honkT: 4 + rng() * 6, honks: 0, far: false, voiced: false, vd: 0, born: now, off: 0, dead: false, recycle: 0, phase: (v.id || 0) & 3, stoppedAt: 0,
    };
    v.ai = car; v.controls.handbrake = 0; v.wake();
    if (!v.driver) game.vehicles.setDriver(v, { group: takeDriverGroup(), name: kind === 'bus' ? 'Bus driver' : 'Driver', traffic: true });
    cars.add(v); list.push(car);
    if (route) route.live++;
    return car;
  }

  function dropCar(car, { remove = false, keepDriver = false } = {}) {
    if (car.dead) return;
    car.dead = true;
    const v = car.v;
    const i = list.indexOf(car); if (i >= 0) list.splice(i, 1);
    cars.delete(v);
    setEdge(car, null);
    if (car.jn) leaveJunction(car.jn);
    for (const jn of car.leaving) leaveJunction(jn);
    car.leaving.length = 0; car.jn = null;
    if (car.route) car.route.live--;
    if (car.voiced) { car.voiced = false; const vi = voiced.indexOf(car); if (vi >= 0) voiced.splice(vi, 1); if (game.audio && game.audio.engine) game.audio.engine.stop(v.id); }
    car.d.dispose();
    if (v.ai === car) v.ai = null;
    if (remove) {
      const drv = v.driver;
      if (drv && drv.traffic && drv.group) { game.vehicles.setDriver(v, null); if (!keepDriver) { drv.group.removeFromParent(); driverPool.push(drv.group); } }
      if (!v.removed) v.dispose();
      try { if (v.ud && typeof v.ud.dispose === 'function') v.ud.dispose(); } catch (err) { /* ignore */ }
    } else {
      v.controls.throttle = 0; v.controls.steer = 0; v.controls.brake = 1;
    }
  }

  // ================================================================================================ junctions
  function leaveJunction(jn) { const q = jn.J.q, i = q.indexOf(jn); if (i >= 0) q.splice(i, 1); }
  /** does waiting entry a go before waiting entry b? (a strict order, so two cars never wait for each other) */
  function goesBefore(a, b) {
    const sa = a.stoppedAt > 0 && now - a.stoppedAt > 7, sb = b.stoppedAt > 0 && now - b.stoppedAt > 7;
    if (sa !== sb) return sa;
    if (!sa) {
      if (a.link.cls !== b.link.cls) return a.link.cls > b.link.cls;
      if (a.link.rank !== b.link.rank) return a.link.rank < b.link.rank;
    }
    if (a.t !== b.t) return a.t < b.t;
    return a.car.v.id < b.car.v.id;
  }
  function exitFree(car, e) {
    const need = car.v.half.l * 2 + 3.2, arr = occ[e.id];
    for (let i = 0; i < arr.length; i++) {
      const q = arr[i];
      if (q === car) continue;
      const tail = q.d.s - q.cur.startS - q.v.half.l;
      if (tail < need && q.v.speed < 2.5) return false;
    }
    // anything else squatting in the first few metres of that lane (a car the player left there, say)
    const p0 = e.points[0], hx = Math.sin(e.heading), hz = Math.cos(e.heading), vl = game.vehicles.list;
    for (let i = 0; i < vl.length; i++) {
      const o = vl[i];
      if (o.ai && o.ai.traffic) continue;
      const dx = o.pos.x - p0[0], dz = o.pos.z - p0[1];
      if (dx > 30 || dx < -30 || dz > 30 || dz < -30) continue;
      const along = dx * hx + dz * hz, lat = dx * -hz + dz * hx;
      if (along > -o.half.l - 1 && along < need + o.half.l && Math.abs(lat) < o.half.w + car.v.half.w + 0.4 && Math.abs(o.speed) < 1.5) {
        // …but if it is plainly not going anywhere, stop waiting for it: go in and drive round it
        const jn = car.jn;
        if (jn && jn.stoppedAt > 0 && now - jn.stoppedAt > 5) continue;
        return false;
      }
    }
    return true;
  }
  function lightAllows(car, link) {
    const st = sig.state(link.from.endHeading);
    if (st === 'green') return true;
    const v = car.v, dStop = car.cur.stopS - v.half.l - 0.9 - car.d.s;
    if (dStop < -1.4) return true;                               // already over the line: clear the box
    if (st === 'red') return false;
    return (v.speed * v.speed) / (2 * Math.max(dStop, 0.3)) > 3.3;      // amber: only if stopping would be harsh
  }
  function sitsOn(o, link, hw) {
    const r = o.bound + hw + 0.6, r2 = r * r, smp = link.smp;
    for (let i = 0; i < smp.length; i++) { const dx = smp[i][0] - o.pos.x, dz = smp[i][1] - o.pos.z; if (dx * dx + dz * dz < r2) return true; }
    return false;
  }
  function tryGrant(car) {
    const jn = car.jn, J = jn.J, link = jn.link;
    if (J.signal && !lightAllows(car, link)) { jn.reason = 'light'; return false; }
    const q = J.q;
    for (let i = 0; i < q.length; i++) {
      const o = q[i];
      if (o === jn || !conflicts(J, link, o.link)) continue;
      if (o.granted) {
        // it has died in there (boxed in by the player, say): go, but only if our way through does not run over where it sits
        if (now - o.gt > 18 && Math.abs(o.car.v.speed) < 0.3 && jn.stoppedAt > 0 && now - jn.stoppedAt > 9 && !sitsOn(o.car.v, link, car.v.half.w)) continue;
        jn.reason = 'conflict'; return false;
      }
      if (o.reason === 'exit' || (J.signal && sig.state(o.link.from.endHeading) === 'red')) continue;   // it cannot go anyway
      if (goesBefore(o, jn)) { jn.reason = 'conflict'; return false; }
    }
    if (!exitFree(car, link.to)) { jn.reason = 'exit'; return false; }
    jn.granted = true; jn.gt = now; jn.reason = null;
    return true;
  }

  // ================================================================================================ per-step driving
  function stepCar(car, dt) {
    const d = car.d, v = car.v;
    d.update(dt);
    const s = d.s;
    let cur = car.cur;
    // released junction boxes
    while (car.leaving.length && s >= car.leaving[0].releaseS) leaveJunction(car.leaving.shift());
    // onto the next edge
    if (cur.link && s >= cur.linkEndS - 0.3 && car.nxt) {
      if (car.jn) { car.jn.releaseS = cur.linkEndS + v.half.l + 0.8; car.leaving.push(car.jn); car.jn = null; }
      car.cur = cur = car.nxt;
      car.stoppedAt = 0;
      setEdge(car, cur.edge);
      extend(car);
      setBusStop(car);
      hold(car);
    }
    // the junction ahead
    if (cur.J) {
      const jn = car.jn;
      const dLine = cur.stopS - v.half.l - 0.9 - s;
      d.dodgeMode = dLine < 32 ? 1 : 2;                              // no pulling out round a queue at a junction
      d.dodgeLimitS = dLine > -1 ? cur.stopS - 7 : Infinity;         // …and be back in lane before the stop line
      if (!jn) {
        const sp = v.speed > 0 ? v.speed : 0;
        if (dLine < (cur.link.cls > 1 ? sp * 4 + 22 : sp * 2.4 + 10)) {
          car.jn = { car, J: cur.J, link: cur.link, t: now, granted: false, gt: 0, reason: null, releaseS: Infinity, stoppedAt: 0 };
          cur.J.q.push(car.jn);
        }
      } else if ((++car.phase & 3) === 0) {
        if (!jn.granted) {
          if (jn.stoppedAt === 0 && dLine < 3.5 && v.speed < 0.4) jn.stoppedAt = now;
          tryGrant(car);                                                 // (a car pushed over its line ignores the light but still waits for the box)
          if (jn.granted) hold(car);
        } else if (cur.J.signal && dLine > 0.6 && !lightAllows(car, jn.link) && (v.speed * v.speed) / (2 * dLine) < 4.2) {
          jn.granted = false; jn.reason = 'light'; hold(car);            // the light changed and there is still room to stop; otherwise we are committed
        }
      }
    }
    else { d.dodgeMode = 2; d.dodgeLimitS = Infinity; }
    // bus stops
    const stop = car.stop;
    if (stop) {
      const ds = stop.s - s;
      if (stop.state === 0) {
        if (ds < 34) d.lateral = stop.pull;
        if (ds < 1.2 && v.speed < 0.25) { stop.state = 1; stop.dwell = 5.5 + rng() * 3; }
      } else if (stop.state === 1) {
        stop.dwell -= dt;
        if (stop.dwell <= 0) { stop.state = 2; stop.s = Infinity; car.stopDone = cur.edge.id; stop.clearS = s + 16; hold(car); }
      } else if (s > stop.clearS) { d.lateral = 0; car.stop = null; }
    }
  }
  /** the bus stop on the edge a bus has just joined, if it still lies ahead */
  function setBusStop(car) {
    car.stop = null;
    if (!car.route) return;
    const cur = car.cur, st = car.route.stopAt.get(cur.edge.id);
    if (!st || car.stopDone === cur.edge.id) return;
    const s = cur.startS + st.dist - 2.2;
    if (s - car.d.s < 26) return;                                  // too close to pull in gracefully: skip this one
    car.stop = { s, dwell: 0, state: 0, pull: pullIn(st, cur.edge), clearS: 0 };
  }
  /** how far towards the kerb a bus can tuck in at a stop (less if something is parked there) */
  function pullIn(st, e) {
    const vl = game.vehicles.list;
    for (let i = 0; i < vl.length; i++) {
      const o = vl[i];
      if (o.ai && o.ai.traffic) continue;
      if (Math.hypot(o.pos.x - st.x, o.pos.z - st.z) < 19 && G.project(e, o.pos.x, o.pos.z).off > 2) return 0.25;
    }
    return 1.7;
  }

  // ================================================================================================ spawning
  function laneClear(x, z, h, self) {
    const hx = Math.sin(h), hz = Math.cos(h), vl = game.vehicles.list;
    for (let i = 0; i < vl.length; i++) {
      const o = vl[i];
      if (o === self) continue;
      const dx = o.pos.x - x, dz = o.pos.z - z;
      if (dx > 32 || dx < -32 || dz > 32 || dz < -32) continue;
      const along = dx * hx + dz * hz, lat = dx * -hz + dz * hx;
      const reach = o.half.l + 15;
      if (Math.abs(lat) < o.half.w + 1.5 && along > -reach && along < reach) return false;
      if (dx * dx + dz * dz < (o.bound + 3.5) * (o.bound + 3.5)) return false;
    }
    return true;
  }
  function spawnAt(smp, type, route) {
    const spec = M.VEHICLE_SPECS[type] || M.VEHICLE_SPECS.sedan;
    const color = spec.colors[Math.floor(rng() * spec.colors.length)];
    const v = game.vehicles.spawn(type, { x: smp.x, z: smp.z, heading: smp.h, color, parked: false, seed: Math.floor(rng() * 9999) });
    const car = addCar(v, route ? 'bus' : 'car', route);
    startOn(car, smp.e, smp.d, false);
    const sp = Math.min(smp.e.speed * 0.7, car.d.PR[0] || 6);
    v.vel.set(Math.sin(smp.h) * sp, 0, Math.cos(smp.h) * sp); v.speed = sp;
    return car;
  }
  function trySpawn(rMin, rMax, anywhere = false) {
    // look a little ahead of a moving player so there is always traffic where they are going
    const lead = clamp(Math.hypot(view.vx, view.vz) * 2.2, 0, 70), vl = Math.hypot(view.vx, view.vz) || 1;
    const cx = view.px + (view.vx / vl) * lead, cz = view.pz + (view.vz / vl) * lead;
    for (let attempt = 0; attempt < 10; attempt++) {
      const a = rng() * TAU, r = Math.sqrt(rMin * rMin + rng() * (rMax * rMax - rMin * rMin));
      const bucket = cells.get(ckey(Math.floor((cx + Math.sin(a) * r) / CELL), Math.floor((cz + Math.cos(a) * r) / CELL)));
      if (!bucket) continue;
      const smp = bucket[Math.floor(rng() * bucket.length)];
      if (rng() > smp.w) continue;
      const dp = Math.hypot(smp.x - view.px, smp.z - view.pz);
      if (dp < rMin || dp > rMax + 40) continue;
      if (!anywhere && canSee(smp.x, smp.z, 6)) continue;                      // never pop into view (except the first moments of a session)
      if (!laneClear(smp.x, smp.z, smp.h, null)) continue;
      // buses first, where a route wants one
      for (const route of busRoutes) {
        if (route.live >= route.buses || !route.next.has(smp.e.id)) continue;
        if (list.some((c) => c.route === route && Math.hypot(c.v.pos.x - smp.x, c.v.pos.z - smp.z) < 260)) continue;
        return spawnAt(smp, 'bus', route);
      }
      if (smp.e.lanes > 1 && smp.e.lane === 0 && rng() < 0.15) continue;      // keep the kerb lane a touch busier
      return spawnAt(smp, pickType(edgeDistrict[smp.e.id]), null);
    }
    return null;
  }
  function target() {
    const q = QUALITY_SCALE[game.settings && game.settings.quality] ?? 1;
    return Math.round((8 + 30 * clamp(+api.density || 0, 0, 1)) * q * (api.density <= 0 ? 0 : 1));
  }

  // ================================================================================================ public API
  function release(vehicle) {
    if (!vehicle) return false;
    const car = vehicle.ai && vehicle.ai.traffic ? vehicle.ai : null;
    if (car && !car.dead) { dropCar(car, { remove: false }); return true; }
    const d = driverOf(vehicle);
    if (d && d.group === 'traffic') d.dispose();
    abandoned.delete(vehicle);
    return false;
  }
  function adopt(vehicle) {
    if (!vehicle || vehicle.removed || vehicle.sunk) return false;
    if (vehicle.ai && vehicle.ai.traffic) return true;
    if (vehicle.driver === game.player || game.player.vehicle === vehicle) return false;
    const ne = G.nearestEdge(vehicle.pos.x, vehicle.pos.z, vehicle.heading);
    if (!ne || ne.off > 16) return false;
    let e = ne.edge, dist = ne.dist;
    if (Math.abs(angDiff(vehicle.heading, ne.heading)) > 1.7) {                   // facing the wrong way: use the lane that runs our way
      const alt = G.nearestEdge(vehicle.pos.x + Math.sin(vehicle.heading) * 3, vehicle.pos.z + Math.cos(vehicle.heading) * 3, vehicle.heading);
      if (alt && Math.abs(angDiff(vehicle.heading, alt.heading)) < 1.7) { e = alt.edge; dist = alt.dist; }
    }
    abandoned.delete(vehicle);
    vehicle.controls.handbrake = 0; vehicle.controls.brake = 0; vehicle.hold = false;
    const car = addCar(vehicle, 'car', null);
    car.adopted = true;
    const lead = ne.off > 0.6 || Math.abs(angDiff(vehicle.heading, ne.heading)) > 0.25;
    startOn(car, e, Math.min(dist + (lead ? 9 : 0.5), e.length - 3), lead);
    return true;
  }
  const api = {
    density: 0.75, cars, release, adopt,
    signalAt: (x, z, heading) => sig.at(x, z, heading),
    isTraffic: (v) => !!(v && v.ai && v.ai.traffic && !v.ai.dead),
    busRoutes: busRoutes.map((r) => ({ name: r.name, edges: r.edges.map((e) => e.id), stops: r.stops })),
    get count() { return list.length; },
    get target() { return target(); },
  };
  game.traffic = api;

  // ================================================================================================ events
  const abandoned = new Map();       // vehicle → time the player left it
  /** tags other systems put on cars they care about keep us away ('owned' just means the player has driven it) */
  function adoptable(v) { const t = v.tags; if (!t) return true; for (const k in t) if (t[k] && k !== 'owned') return false; return true; }
  bus.on('player:entering-vehicle', ({ vehicle }) => { if (vehicle) { release(vehicle); abandoned.delete(vehicle); } });
  bus.on('player:enter-vehicle', ({ vehicle }) => { if (vehicle) { release(vehicle); abandoned.delete(vehicle); } });
  bus.on('player:exit-vehicle', ({ vehicle }) => { if (vehicle && !vehicle.removed) abandoned.set(vehicle, now); });
  bus.on('vehicle:remove', ({ vehicle }) => {
    abandoned.delete(vehicle);
    const car = vehicle && vehicle.ai && vehicle.ai.traffic ? vehicle.ai : null;
    if (car && !car.dead) dropCar(car, { remove: true });
  });
  bus.on('vehicle:splash', ({ vehicle }) => { const car = vehicle && vehicle.ai && vehicle.ai.traffic ? vehicle.ai : null; if (car) car.recycle = 1; });
  bus.on('vehicle:driver-ejected', ({ driver }) => { if (driver && driver.traffic && driver.group) fading.push({ d: driver, t: 0 }); });
  bus.on('game:started', () => { started = true; fillBurst = true; clearAll(); });
  bus.on('game:quit', () => { clearAll(); started = false; });
  bus.on('player:teleport', () => { fillBurst = true; });
  bus.on('player:respawn', () => { fillBurst = true; });
  function clearAll() { for (const car of [...list]) dropCar(car, { remove: true }); for (const J of junctions.values()) J.q.length = 0; abandoned.clear(); }

  // ================================================================================================ engine notes
  // The audio module mixes at most four AI engines, so only the nearest few cars get a voice (the engine itself only
  // feeds the player's car). A voice that is not updated falls silent by itself after 1.5 s.
  const voiced = [];
  let voiceT = 0;
  function updateVoices(dt) {
    const audio = game.audio;
    if (!audio || !audio.engine) return;
    voiceT -= dt;
    if (voiceT <= 0) {
      voiceT = 0.3;
      // keep the four nearest within 60 m (a voiced car hangs on to 70 m so voices do not flicker)
      for (let i = voiced.length - 1; i >= 0; i--) {
        const c = voiced[i], dx = c.v.pos.x - view.px, dz = c.v.pos.z - view.pz;
        c.vd = dx * dx + dz * dz;
        if (c.dead || c.vd > 70 * 70) { if (!c.dead) audio.engine.stop(c.v.id); c.voiced = false; voiced.splice(i, 1); }
      }
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c.voiced || c.far) continue;
        const dx = c.v.pos.x - view.px, dz = c.v.pos.z - view.pz, d2 = dx * dx + dz * dz;
        if (d2 > 60 * 60) continue;
        c.vd = d2;
        if (voiced.length < 4) { voiced.push(c); c.voiced = true; audio.engine.start(c.v.id, c.v.type); continue; }
        let w = 0;
        for (let k = 1; k < voiced.length; k++) if (voiced[k].vd > voiced[w].vd) w = k;
        if (voiced[w].vd > d2 * 1.5 + 60) { audio.engine.stop(voiced[w].v.id); voiced[w].voiced = false; voiced[w] = c; c.voiced = true; audio.engine.start(c.v.id, c.v.type); }
      }
    }
    for (let i = 0; i < voiced.length; i++) {
      const v = voiced[i].v, st = voiceState;
      st.rpm = v.rpm; st.throttle = Math.abs(v.controls.throttle); st.x = v.pos.x; st.z = v.pos.z;
      audio.engine.update(v.id, st);
    }
  }
  const voiceState = { rpm: 0, throttle: 0, x: 0, z: 0, isPlayer: false };

  // ================================================================================================ system
  const perf = { upd: 0, updN: 0, late: 0, lateN: 0, updMax: 0, lateMax: 0, spawned: 0, removed: 0, recycled: 0, honks: 0, adopted: 0 };
  let rr = 0, spawnT = 0, slowT = 0, honkAt = 0;

  function update(dt) {
    const t0 = performance.now();
    now += dt; tick++;
    for (let i = 0; i < list.length; i++) {
      const car = list[i];
      if (car.far) { if ((tick + i) & 1) continue; stepCar(car, dt * 2); }
      else stepCar(car, dt);
    }
    const ms = performance.now() - t0;
    perf.upd += ms; perf.updN++; if (ms > perf.updMax) perf.updMax = ms;
  }

  function manage(car, dt) {
    const v = car.v, d = car.d;
    const dx = v.pos.x - view.px, dz = v.pos.z - view.pz, dist = Math.hypot(dx, dz);
    car.far = dist > 115;
    const seen = canSee(v.pos.x, v.pos.z, v.bound + 1.5);
    if (seen) { car.unseen = 0; car.seenT += dt; } else { car.unseen += dt; car.seenT = 0; }
    // the person at the wheel is only worth drawing up close
    const drv = v.driver;
    if (drv && drv.traffic && drv.group) { const show = dist < 85; if (drv.group.visible !== show) drv.group.visible = show; }
    // withdraw
    const lost = Math.abs(d.offPath) > 9 || !car.cur || (!car.cur.link && d.done);
    const stuck = d.stuckFor > 9 || lost || car.recycle > 0 || v.health < 35 || v.sunk;
    let gone = false;
    if (dist > 235 && (!seen || dist > view.far)) gone = true;
    else if (!seen && car.unseen > 6 && dist > 190) gone = true;
    else if (!seen && stuck && car.unseen > 1.2 && dist > 38) gone = true;
    else if (list.length > target() + 2 && !seen && car.unseen > 2 && dist > 60) gone = true;
    else if (car.recycle > 0 && (car.recycle += dt) > 2.4 && world.isWater(v.pos.x, v.pos.z)) gone = true;      // it went into the sea: let it sink
    if (gone) { if (stuck) perf.recycled++; perf.removed++; dropCar(car, { remove: true }); return; }
    // a short honk when someone has been in the way for a while
    car.honkT -= dt;
    if (d.waiting === 'obstacle' && d.blockedFor > 3.5 && car.honkT <= 0 && dist < 75) {
      const b = d.blocked, bd = b && b.circles ? driverOf(b) : null;
      const rude = b && (b === game.player || b.driver === game.player || (b.circles && !bd && b.ai) || (bd && bd.stuckFor > 6));
      if (rude && now > honkAt && car.honks < 3) { v.horn(); perf.honks++; car.honks++; car.honkT = 6 + rng() * 8; honkAt = now + 2.5 + rng() * 3; } else car.honkT = 1.5;
    } else if (car.honks && v.speed > 3) car.honks = 0;
  }

  function lateUpdate(dt) {
    const t0 = performance.now();
    if (!started) { started = true; fillBurst = true; }
    updateView();
    // look after a few cars each frame
    const n = Math.min(list.length, Math.max(3, Math.ceil(list.length / 8)));
    for (let k = 0; k < n; k++) { if (!list.length) break; rr = (rr + 1) % list.length; manage(list[rr], dt * (list.length / n)); }
    // top up
    const want = target();
    spawnT -= dt;
    if (list.length < want) {
      if (fillBurst) { const fresh = now - burstT < 0.6; for (let k = 0; k < 3 && list.length < want; k++) if (trySpawn(fresh ? 58 : 48, 150, fresh)) perf.spawned++; }
      else if (spawnT <= 0) { spawnT = list.length < want * 0.6 ? 0.05 : 0.22; if (trySpawn(62, 150)) perf.spawned++; }
    } else fillBurst = false;
    if (fillBurst && (now - burstT > 3)) fillBurst = false;
    if (!fillBurst) burstT = now;
    // cars the player walked away from
    slowT -= dt;
    if (slowT <= 0) {
      slowT = 1;
      for (const [v, t] of abandoned) {
        if (v.removed || v.driver || (v.ai && !v.ai.traffic)) { abandoned.delete(v); continue; }
        if (now - t < 30 || list.length > want + 3) continue;
        if (v.spec.class === 'emergency' || v.locked || v.health < 30 || !adoptable(v)) continue;
        const dist = Math.hypot(v.pos.x - view.px, v.pos.z - view.pz);
        if (dist < 55 || canSee(v.pos.x, v.pos.z, v.bound + 2)) continue;
        const ne = G.nearestEdge(v.pos.x, v.pos.z);
        if (!ne || ne.off > 12 || world.blockAt(v.pos.x, v.pos.z) || !world.layout.inHull(v.pos.x, v.pos.z)) { if (now - t > 240) abandoned.delete(v); continue; }
        if (adopt(v)) perf.adopted++;
      }
    }
    // ejected drivers nobody took over: let them wander off, then quietly go
    for (let i = fading.length - 1; i >= 0; i--) {
      const f = fading[i], g = f.d.group;
      f.t += dt;
      if (f.d.adopted || !g || !g.parent) { fading.splice(i, 1); continue; }
      if (game.peds && f.t < 2.5) continue;
      if (f.t > 11) {
        const k = 1 - (f.t - 11) / 0.7;
        if (k <= 0) { g.removeFromParent(); g.scale.setScalar(1); driverPool.push(g); fading.splice(i, 1); } else g.scale.setScalar(k);
      }
    }
    updateVoices(dt);
    if (debugLines) drawDebug();
    const ms = performance.now() - t0;
    perf.late += ms; perf.lateN++; if (ms > perf.lateMax) perf.lateMax = ms;
  }
  let burstT = 0;

  // ================================================================================================ debug
  let debugLines = null;
  function drawDebug() {
    const pos = debugLines.geometry.attributes.position; let n = 0;
    for (const car of list) {
      const d = car.d;
      for (let k = Math.max(0, d.i); k < d.n - 1 && n < pos.count - 2; k++) { pos.setXYZ(n++, d.X[k], 0.4, d.Z[k]); pos.setXYZ(n++, d.X[k + 1], 0.4, d.Z[k + 1]); }
    }
    debugLines.geometry.setDrawRange(0, n); pos.needsUpdate = true;
  }
  const debug = {
    counts() {
      const by = {}; let moving = 0, waiting = 0, stuck = 0, seen = 0, near = 0;
      for (const c of list) { by[c.v.type] = (by[c.v.type] || 0) + 1; if (c.v.speed > 1) moving++; if (c.d.waiting) waiting++; if (c.d.stuckFor > 6) stuck++; if (c.unseen === 0) seen++; if (!c.far) near++; }
      return { total: list.length, target: target(), moving, waiting, stuck, seen, near, byType: by, buses: busRoutes.map((r) => r.live), drivers: driverPool.length };
    },
    perf(reset = false) {
      const r = { updateMs: +(perf.upd / Math.max(1, perf.updN)).toFixed(4), lateMs: +(perf.late / Math.max(1, perf.lateN)).toFixed(4), updateMax: +perf.updMax.toFixed(2), lateMax: +perf.lateMax.toFixed(2), steps: perf.updN, frames: perf.lateN, spawned: perf.spawned, removed: perf.removed, recycled: perf.recycled, honks: perf.honks, adopted: perf.adopted, cars: list.length };
      if (reset) { perf.upd = perf.updN = perf.late = perf.lateN = perf.updMax = perf.lateMax = 0; }
      return r;
    },
    spawnNear(type, dist = 40) {
      updateView();
      const p = game.player, h = p.vehicle ? p.vehicle.heading : p.heading;
      const ne = G.nearestEdge(view.px + Math.sin(h) * dist, view.pz + Math.cos(h) * dist);
      if (!ne) return null;
      const e = ne.edge, d = clamp(ne.dist, 4, e.length - 8), pt = G.pointAt(e, d);
      return spawnAt({ e, d, x: pt.x, z: pt.z, h: pt.heading }, type || pickType(edgeDistrict[e.id]), null).v;
    },
    spawnOn(edgeId, dist, type) { const e = edges[edgeId], pt = G.pointAt(e, dist); const route = type === 'bus' ? busRoutes.find((r) => r.next.has(e.id)) : null; return spawnAt({ e, d: dist, x: pt.x, z: pt.z, h: pt.heading }, type || 'sedan', route || null).v; },
    fill() { updateView(); let n = 0; for (let k = 0; k < 400 && list.length < target(); k++) if (trySpawn(48, 150)) n++; return n; },
    clear() { clearAll(); },
    drawPaths(on = true) {
      if (on && !debugLines) {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6000 * 3), 3));
        debugLines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xff3ea5, depthTest: false })); debugLines.frustumCulled = false; debugLines.renderOrder = 50;
        game.scene.add(debugLines);
      } else if (!on && debugLines) { debugLines.removeFromParent(); debugLines.geometry.dispose(); debugLines = null; }
    },
    cars() {
      return list.map((c) => ({ id: c.v.id, type: c.v.type, kind: c.kind, x: +c.v.pos.x.toFixed(1), z: +c.v.pos.z.toFixed(1), speed: +c.v.speed.toFixed(1), waiting: c.d.waiting, reason: c.jn ? (c.jn.granted ? 'granted' : c.jn.reason) : null, stuck: +c.d.stuckFor.toFixed(1), blockedFor: +c.d.blockedFor.toFixed(1), blockedBy: c.d.blocked ? (c.d.blocked.id ?? 'person') : null, off: +c.d.offPath.toFixed(1), edge: c.cur ? c.cur.edge.id : null, turn: c.cur && c.cur.link ? c.cur.link.turn : null, unseen: +c.unseen.toFixed(1), far: c.far, health: Math.round(c.v.health) }));
    },
    /** health check for soak tests */
    report() {
      let stuck = 0, offRoad = 0, pavement = 0, wet = 0, waitingLong = 0;
      for (const c of list) {
        const v = c.v;
        if (c.d.stuckFor > 8) stuck++;
        if (Math.abs(c.d.offPath) > 3.2) offRoad++;
        if (world.layout.inHull(v.pos.x, v.pos.z) && world.blockAt(v.pos.x, v.pos.z)) pavement++;
        if (world.isWater(v.pos.x, v.pos.z)) wet++;
        if (c.jn && !c.jn.granted && c.jn.stoppedAt > 0 && now - c.jn.stoppedAt > 25) waitingLong++;
      }
      return { cars: list.length, stuck, offRoad, pavement, wet, waitingLong };
    },
    junctions, list, busRoutes, edgeLinks, sig, view, canSee, updateView,
  };
  game.trafficDebug = debug;

  game.systems.add({ name: 'traffic', init() { prewarm(); }, update, lateUpdate });
}
