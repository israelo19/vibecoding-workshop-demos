// Marlow Bay — PEDESTRIANS: the walk network.
// Wraps world.nav.sidewalkGraph with what walkers need: per-edge geometry + a surveyed "lane band" (the strip beside
// the edge centre line that is actually free of lamp posts, shelters and walls), crosswalk info for traffic checks,
// spatial lookups, random purposeful routes, A* for goTo(), and the places where people hang about
// (benches, bus stops, pier rails, the sand, the quay, chat corners).
const PED_R = 0.32;

export function createWalkNet(game) {
  const world = game.world, layout = world.layout, colliders = world.colliders;
  const sg = world.nav.sidewalkGraph, N = sg.nodes;
  const onRoad = (x, z) => layout.inHull(x, z) && !layout.blockAt(x, z);
  const KERB = world.kerb || 0.15;

  // ------------------------------------------------------------------ edges
  const E = sg.edges.map((e) => {
    const a = N[e.a], b = N[e.b];
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1e-3, ux = dx / len, uz = dz / len;
    let nx = uz, nz = -ux;                                   // left of a→b
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    let crossing = !!e.crossing, ring = false, blockKind = null, bad = false;
    if (crossing && layout.blockAt(mx, mz)) crossing = false;
    if (!crossing) {
      // a non-crossing edge must never lead over asphalt (odd connector links): sample it
      const elevated = Math.max(a.y, b.y) > 0.6;
      for (let k = 1; k < 8 && !bad; k++) {
        const x = a.x + dx * (k / 8), z = a.z + dz * (k / 8);
        if (onRoad(x, z)) bad = true;
        else if (!elevated && world.isWater(x, z)) bad = true;
      }
      if (e.kind === 'sidewalk' && a.block >= 0 && a.block === b.block) {
        const blk = layout.blocks[a.block];
        if (blk) {
          if ((blk.x - mx) * nx + (blk.z - mz) * nz < 0) { nx = -nx; nz = -nz; }   // n points into the block
          ring = true; blockKind = blk.kind;
        }
      }
    }
    return {
      id: e.id, a: e.a, b: e.b, ax: a.x, az: a.z, bx: b.x, bz: b.z, ux, uz, len, nx, nz, lo: -0.5, hi: 0.5,
      surveyed: false, crossing, kind: e.kind, district: e.district || layout.districtAt(mx, mz), ring, blockKind, bad,
      y0: a.y, y1: b.y, cross: null, lit: null, mx, mz,
    };
  });
  // adjacency with resolved references
  const links = N.map((n) => n.links.map((l) => ({ to: l.to, e: E[l.edge] })).filter((l) => !l.e.bad));
  // a few path nodes sit in the middle of something solid (the park fountain is the hub of the promenade):
  // walkers treat those as a roundabout of this radius instead of a point to step on
  const ring = new Float32Array(N.length);
  {
    const hit = [];
    for (const n of N) {
      hit.length = 0;
      colliders.queryCircle(n.x, n.z, 0.5, hit);
      let r = 0;
      for (const c of hit) {
        if (c.y1 < n.y + 0.25 || c.y0 > n.y + 1.7) continue;
        const cr = c.shape === 'circle' ? c.r : Math.hypot(c.hw, c.hd);
        r = Math.max(r, Math.hypot(c.x - n.x, c.z - n.z) + cr + 0.36);
      }
      ring[n.id] = r > 8 ? 0 : r;
    }
  }

  // ------------------------------------------------------------------ lane survey (lazy, cached per edge)
  const BIN = 0.3, _near = [];
  const blockedLen = new Float32Array(64), blockedN = new Uint8Array(64);
  function survey(e) {
    if (e.surveyed) return e;
    e.surveyed = true;
    if (e.crossing) { e.lo = -1.25; e.hi = 1.25; return e; }
    let out = 1.25, inn = 1.25;                              // metres along −n / +n that are walkable at all
    if (e.ring) {
      out = 1.3;
      inn = e.blockKind === 'boardwalk' ? 9.5 : e.blockKind === 'plaza' ? 5 : e.blockKind === 'apron' ? 5 : 1.55;
    } else if (e.kind === 'pier') { out = inn = 3.3; }
    else if (e.kind === 'plaza') { out = inn = 2.6; }
    const nb = Math.min(64, Math.ceil((out + inn) / BIN));
    blockedLen.fill(0); blockedN.fill(0);
    // gather colliders near the edge once, then project each on the edge frame
    const pad = Math.max(out, inn) + 1.2;
    _near.length = 0;
    colliders.queryBox(e.mx, e.mz, Math.abs(e.bx - e.ax) + pad * 2, Math.abs(e.bz - e.az) + pad * 2, _near);
    const y = Math.min(e.y0, e.y1);
    for (const c of _near) {
      if (c.y1 < y + 0.25 || c.y0 > Math.max(e.y0, e.y1) + 1.7) continue;
      const rx = c.x - e.ax, rz = c.z - e.az;
      const al = rx * e.ux + rz * e.uz, lat = rx * e.nx + rz * e.nz;
      let eu, en;
      if (c.shape === 'circle') { eu = en = c.r; }
      else {
        // local X axis in world = (c, −s), local Z axis = (s, c)
        eu = c.hw * Math.abs(e.ux * c.c - e.uz * c.s) + c.hd * Math.abs(e.ux * c.s + e.uz * c.c);
        en = c.hw * Math.abs(e.nx * c.c - e.nz * c.s) + c.hd * Math.abs(e.nx * c.s + e.nz * c.c);
      }
      const a0 = Math.max(0, al - eu - PED_R), a1 = Math.min(e.len, al + eu + PED_R);
      if (a1 <= a0) continue;
      const l0 = lat - en - PED_R - 0.04, l1 = lat + en + PED_R + 0.04;
      const b0 = Math.max(0, Math.floor((l0 + out) / BIN)), b1 = Math.min(nb - 1, Math.floor((l1 + out) / BIN));
      for (let k = b0; k <= b1; k++) { blockedLen[k] += a1 - a0; if (blockedN[k] < 250) blockedN[k]++; }
    }
    // widest run of bins that only has the odd small obstacle; ties go to the run nearest the centre line
    const maxLen = Math.min(7.5, e.len * 0.22), ok = (k) => blockedN[k] <= 2 && blockedLen[k] <= maxLen;
    let best = null;
    for (let k = 0; k < nb; k++) {
      if (!ok(k)) continue;
      let j = k; while (j + 1 < nb && ok(j + 1)) j++;
      const lo = -out + k * BIN, hi = -out + (j + 1) * BIN, w = hi - lo;
      const centre = Math.min(Math.abs(lo), Math.abs(hi), lo < 0 && hi > 0 ? 0 : 99);
      const score = Math.min(w, 3) - centre * 0.8;
      if (!best || score > best.score) best = { lo, hi, score };
      k = j;
    }
    if (best) { e.lo = best.lo + 0.05; e.hi = best.hi - 0.05; if (e.hi - e.lo < 0.2) { const m = (best.lo + best.hi) / 2; e.lo = m - 0.1; e.hi = m + 0.1; } }
    else { e.lo = -0.3; e.hi = 0.6; }
    return e;
  }

  // ------------------------------------------------------------------ crosswalk info (lazy)
  function crossInfo(e) {
    if (e.cross) return e.cross;
    let best = null, bd = Infinity;
    for (const j of world.intersections) { const d = (j.x - e.mx) ** 2 + (j.z - e.mz) ** 2; if (d < bd) { bd = d; best = j; } }
    // the road runs perpendicular to the crossing; "towards the junction" picks its sign
    let rx = -e.uz, rz = e.ux;
    if (best && (best.x - e.mx) * rx + (best.z - e.mz) * rz < 0) { rx = -rx; rz = -rz; }
    e.cross = { major: !!(best && best.major), rx, rz, px: e.mx - rx * 9, pz: e.mz - rz * 9, heading: Math.atan2(rx, rz), jx: best ? best.x : e.mx, jz: best ? best.z : e.mz };
    return e.cross;
  }
  /** is the pavement along this edge on a broad, bright street (used at night) */
  function isLit(e) {
    if (e.lit !== null) return e.lit;
    if (e.kind === 'pier' || e.kind === 'plaza' || e.blockKind === 'boardwalk' || e.blockKind === 'plaza') return (e.lit = true);
    const r = world.nearestRoad(e.mx, e.mz);
    return (e.lit = !!(r && (r.kind === 'avenue' || r.kind === 'boulevard') && r.dist < 16));
  }

  // ------------------------------------------------------------------ spatial lookups
  const CELL = 48, nodeCells = new Map(), edgeCells = new Map();
  const ck = (ix, iz) => (ix + 256) * 1024 + (iz + 256);
  for (const n of N) { const k = ck(Math.floor(n.x / CELL), Math.floor(n.z / CELL)); if (!nodeCells.has(k)) nodeCells.set(k, []); nodeCells.get(k).push(n); }
  for (const e of E) {
    if (e.bad || e.crossing) continue;
    const steps = Math.max(1, Math.ceil(e.len / (CELL * 0.5))), seen = new Set();
    for (let s = 0; s <= steps; s++) {
      const k = ck(Math.floor((e.ax + (e.bx - e.ax) * (s / steps)) / CELL), Math.floor((e.az + (e.bz - e.az) * (s / steps)) / CELL));
      if (seen.has(k)) continue; seen.add(k);
      if (!edgeCells.has(k)) edgeCells.set(k, []); edgeCells.get(k).push(e);
    }
  }
  function nearestNode(x, z, maxD = 70, yRef = null) {
    let best = null, bd = maxD * maxD;
    const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL), R = Math.ceil(maxD / CELL);
    for (let ox = -R; ox <= R; ox++) for (let oz = -R; oz <= R; oz++) {
      const arr = nodeCells.get(ck(ix + ox, iz + oz)); if (!arr) continue;
      for (const n of arr) {
        if (!links[n.id].length) continue;
        if (yRef !== null && Math.abs(n.y - yRef) > 1.0) continue;
        const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n; }
      }
    }
    return best;
  }
  const _ne = { e: null, s: 0, x: 0, z: 0, d: 0 };
  /** nearest walkable (non-crossing) edge → { e, s (distance from a), x, z, d } or null */
  function nearestEdge(x, z, maxD = 45) {
    let be = null, bd = maxD * maxD, bs = 0;
    const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL), R = Math.ceil(maxD / CELL);
    for (let ox = -R; ox <= R; ox++) for (let oz = -R; oz <= R; oz++) {
      const arr = edgeCells.get(ck(ix + ox, iz + oz)); if (!arr) continue;
      for (const e of arr) {
        let s = (x - e.ax) * e.ux + (z - e.az) * e.uz; s = s < 0 ? 0 : s > e.len ? e.len : s;
        const px = e.ax + e.ux * s, pz = e.az + e.uz * s, d = (px - x) ** 2 + (pz - z) ** 2;
        if (d < bd) { bd = d; be = e; bs = s; }
      }
    }
    if (!be) return null;
    _ne.e = be; _ne.s = bs; _ne.x = be.ax + be.ux * bs; _ne.z = be.az + be.uz * bs; _ne.d = Math.sqrt(bd);
    return _ne;
  }

  // ------------------------------------------------------------------ routes
  /**
   * A purposeful stroll: from `from` (coming from `prev`, or −1) keep going mostly straight for about `dist` metres.
   * opts: { cross (0..1 willingness to use crosswalks), kinds (Set of edge kinds to stay on), district (stay inside),
   *         night (prefer lit streets) }  → array of node ids starting with `from`
   */
  function wander(from, prev, dist, opts = {}, out = []) {
    out.length = 0; out.push(from);
    let cur = from, last = prev, total = 0, pdx = 0, pdz = 0;
    if (prev >= 0) { pdx = N[from].x - N[prev].x; pdz = N[from].z - N[prev].z; const l = Math.hypot(pdx, pdz) || 1; pdx /= l; pdz /= l; }
    const cross = opts.cross === undefined ? 0.45 : opts.cross;
    for (let guard = 0; guard < 40 && total < dist; guard++) {
      const ls = links[cur];
      let sum = 0; const w = _w; w.length = 0;
      for (const l of ls) {
        let k = 1;
        const e = l.e, m = N[l.to];
        if (l.to === last) k = ls.length > 1 ? 0.02 : 1;
        if (out.length > 2 && out.indexOf(l.to) >= 0) k *= 0.05;
        if (e.crossing) k *= cross * (guard === 0 && opts.noFirstCross ? 0 : 1);
        if (opts.kinds && !opts.kinds.has(e.kind)) k *= opts.kindsStrict ? 0 : 0.03;
        if (opts.district && e.district !== opts.district) k *= 0.06;
        if (opts.night && !e.crossing && !isLit(e)) k *= 0.4;
        if (pdx || pdz) { const dx = (m.x - N[cur].x) / e.len, dz = (m.z - N[cur].z) / e.len; k *= 0.3 + 0.7 * Math.max(0, dx * pdx + dz * pdz) + (e.crossing ? 0.25 : 0); }
        w.push(k); sum += k;
      }
      if (sum <= 1e-6) break;
      let pick = Math.random() * sum, idx = 0;
      for (; idx < w.length - 1; idx++) { pick -= w[idx]; if (pick <= 0) break; }
      const l = ls[idx], m = N[l.to];
      pdx = (m.x - N[cur].x) / l.e.len; pdz = (m.z - N[cur].z) / l.e.len;
      total += l.e.len; last = cur; cur = l.to; out.push(cur);
    }
    // never end a route in the middle of the road: if the last hop is a crosswalk that is fine (it ends on a kerb)
    return out;
  }
  const _w = [];
  function edgeBetween(a, b) { const ls = links[a]; for (let i = 0; i < ls.length; i++) if (ls[i].to === b) return ls[i].e; return null; }

  /** A* over the pavement graph → node ids (inclusive) or null */
  const gScore = new Float32Array(N.length), came = new Int32Array(N.length), closed = new Uint8Array(N.length);
  function findPath(from, to) {
    if (from === to) return [from];
    gScore.fill(Infinity); came.fill(-1); closed.fill(0);
    const open = [from]; gScore[from] = 0;
    const tx = N[to].x, tz = N[to].z, h = (i) => Math.hypot(N[i].x - tx, N[i].z - tz);
    while (open.length) {
      let bi = 0, bf = Infinity;
      for (let i = 0; i < open.length; i++) { const f = gScore[open[i]] + h(open[i]); if (f < bf) { bf = f; bi = i; } }
      const cur = open.splice(bi, 1)[0];
      if (cur === to) break;
      if (closed[cur]) continue; closed[cur] = 1;
      for (const l of links[cur]) {
        if (closed[l.to]) continue;
        const g = gScore[cur] + l.e.len + (l.e.crossing ? 14 : 0);
        if (g < gScore[l.to]) { gScore[l.to] = g; came[l.to] = cur; open.push(l.to); }
      }
    }
    if (came[to] < 0) return null;
    const path = [];
    for (let n = to; n >= 0; n = came[n]) { path.push(n); if (n === from) break; }
    return path.reverse();
  }

  // ------------------------------------------------------------------ places to be
  const spots = [];   // { kind, x, z, y, heading, pose, taken: null | ped, group }
  const addSpot = (s) => { s.taken = null; s.id = spots.length; spots.push(s); return s; };
  const groundOK = (x, z, r = 0.4, y = KERB) => colliders.isFree(x, z, r, y, 1.7) && !onRoad(x, z);
  function buildSpots() {
    // benches: found by their collider footprint (soft 1.8 × 0.62 box)
    for (const c of colliders.all) {
      if (c.shape !== 'box' || !c.soft || Math.abs(c.hw - 0.9) > 0.012 || Math.abs(c.hd - 0.31) > 0.012) continue;
      const fx = c.s, fz = c.c, lx = c.c, lz = -c.s, heading = Math.atan2(fx, fz);
      const y = c.y0 + 0.5;
      const frontX = c.x + fx * 1.0, frontZ = c.z + fz * 1.0;
      if (onRoad(c.x, c.z) || !colliders.isFree(frontX, frontZ, 0.35, y, 1.7) || onRoad(frontX, frontZ)) continue;
      if (!nearestNode(c.x, c.z, 40)) continue;
      const pair = spots.length;
      for (const sx of [-0.43, 0.43]) addSpot({ kind: 'bench', x: c.x + lx * sx + fx * 0.05, z: c.z + lz * sx + fz * 0.05, y: y + 0.07, heading, pose: 'sit', exitX: c.x + lx * sx + fx * 0.95, exitZ: c.z + lz * sx + fz * 0.95, group: pair });
    }
    // kiosks and food carts (they serve towards +Z): a customer at the counter, a friend beside them
    // fountains: people stop to look at the water
    for (const c of colliders.all) {
      if (c.tag !== 'prop' || c.soft) continue;
      if (c.shape === 'box' && ((Math.abs(c.hw - 1.25) < 0.012 && Math.abs(c.hd - 1.05) < 0.012) || (Math.abs(c.hw - 1.05) < 0.012 && Math.abs(c.hd - 0.6) < 0.012))) {
        const fx = c.s, fz = c.c, lx = c.c, lz = -c.s, y = c.y0 + 0.5, g = spots.length;
        for (const [sx, sz] of [[0.1, c.hd + 0.75], [-0.85, c.hd + 1.15]]) {
          const x = c.x + lx * sx + fx * sz, z = c.z + lz * sx + fz * sz;
          if (groundOK(x, z, 0.36, y) && nearestNode(x, z, 45)) addSpot({ kind: 'kiosk', x, z, y, heading: Math.atan2(c.x - x, c.z - z), pose: 'stand', group: g });
        }
      } else if (c.shape === 'circle' && Math.abs(c.r - 3.15) < 0.012) {
        const y = c.y0 + 0.5;
        for (let i = 0; i < 5; i++) {
          const a = i * 1.2566 + 0.5, x = c.x + Math.sin(a) * (c.r + 1.55), z = c.z + Math.cos(a) * (c.r + 1.55);      // (clear of the people walking round the rim)
          if (groundOK(x, z, 0.36, y)) addSpot({ kind: 'view', x, z, y, heading: Math.atan2(c.x - x, c.z - z), pose: 'stand', group: -1 });
        }
      }
    }
    // the plaza sculpture draws a few onlookers
    if (layout.plaza) {
      const b = layout.plaza;
      for (let i = 0; i < 7; i++) {
        const a = i * 0.8976 + 0.3, r = 12.6 + (i % 3) * 0.7, x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r;
        if (groundOK(x, z, 0.4)) addSpot({ kind: 'view', x, z, y: KERB, heading: Math.atan2(b.x - x, b.z - z), pose: 'stand', group: -1 });
      }
    }
    // bus stops: two standing out front, one on the shelter bench
    for (const b of world.busStops || []) {
      const r = world.nearestRoad(b.x, b.z); if (!r) continue;
      let fx = r.x - b.x, fz = r.z - b.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
      const lx = fz, lz = -fx, heading = Math.atan2(fx, fz), g = spots.length;
      const look = Math.atan2(-Math.sin(b.heading), -Math.cos(b.heading));          // where the bus comes from
      for (const [sx, sz] of [[-1.0, 1.12], [0.75, 1.3], [-2.4, 0.9]]) {
        const x = b.x + lx * sx + fx * sz, z = b.z + lz * sx + fz * sz;
        if (groundOK(x, z, 0.34)) addSpot({ kind: 'bus', x, z, y: KERB, heading, look, pose: 'stand', group: g });
      }
      addSpot({ kind: 'bus', x: b.x + lx * 0.55 - fx * 0.3, z: b.z + lz * 0.55 - fz * 0.3, y: KERB + 0.09, heading, look, pose: 'sit', exitX: b.x + lx * 0.55 + fx * 1.2, exitZ: b.z + lz * 0.55 + fz * 1.2, group: g });
    }
    // the pier: along both rails and at the far end, looking out to sea
    const P = world.pier;
    if (P) {
      const hw = P.w / 2 - 0.62;
      for (let z = P.z0 + 12, i = 0; z < P.z1 - 7; z += 7.5, i++) {
        const sd = i % 2 ? 1 : -1, x = P.x + sd * hw, zz = z + ((i * 37) % 5) * 0.5;
        if (colliders.isFree(x, zz, 0.36, P.y, 1.7)) addSpot({ kind: 'pier', x, z: zz, y: P.y, heading: sd > 0 ? Math.PI / 2 : -Math.PI / 2, pose: 'stand', group: -1 });
      }
      for (const dx of [-2.6, -0.8, 1.2, 3.0]) { const x = P.x + dx, z = P.z1 - 0.75; if (colliders.isFree(x, z, 0.36, P.y, 1.7)) addSpot({ kind: 'pier', x, z, y: P.y, heading: 0, pose: 'stand', group: -1 }); }
    }
    // the sand: towels and paddlers between the boardwalk and the waterline
    {
      let seed = 4711; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      let n = 0;
      for (let guard = 0; guard < 900 && n < 64; guard++) {
        const x = -450 + rnd() * 900, z = 294 + rnd() * 40;
        if (layout.inHull(x, z) || world.isWater(x, z)) continue;
        const h = world.heightAt(x, z, 1);
        if (h < world.seaLevel + 0.22 || h > 0.6) continue;
        if (P && Math.abs(x - P.x) < 8) continue;
        if (x > 70 && x < 160 && z < 328) continue;                            // funfair deck
        if (!colliders.isFree(x, z, 1.0, h, 1.7)) continue;
        const wet = h < world.seaLevel + 0.42;
        addSpot({ kind: 'beach', x, z, y: h, heading: (rnd() - 0.5) * 0.9, pose: wet ? 'stand' : rnd() < 0.62 ? 'ground' : 'stand', group: -1 }); n++;
      }
    }
    // the quay: places a dock hand would stand — by the stacks, at the bollards, under the cranes
    {
      const a = layout.apron;
      let seed = 9917; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      let n = 0;
      for (let guard = 0; guard < 700 && n < 46; guard++) {
        const x = a.x0 + 4 + rnd() * (a.w - 8), z = a.z0 + 14 + rnd() * (a.d - 60);
        if (z > 165 && z < 225 && x < a.x0 + 18) continue;                    // stunt-ramp run-up
        if (!colliders.isFree(x, z, 0.9, KERB, 1.7) || world.isWater(x, z)) continue;
        // prefer standing next to something (a stack, a crane leg)
        const beside = !colliders.isFree(x, z, 2.6, KERB, 1.7);
        if (!beside && rnd() < 0.6) continue;
        addSpot({ kind: 'dock', x, z, y: KERB, heading: rnd() * Math.PI * 2, pose: 'stand', group: -1 }); n++;
      }
    }
  }
  buildSpots();
  // spots by coarse cell for the spawner
  const spotCells = new Map(), SCELL = 80;
  for (const s of spots) { const k = ck(Math.floor(s.x / SCELL), Math.floor(s.z / SCELL)); if (!spotCells.has(k)) spotCells.set(k, []); spotCells.get(k).push(s); }
  function spotsNear(x, z, radius, out = []) {
    out.length = 0;
    const R = Math.ceil(radius / SCELL), ix = Math.floor(x / SCELL), iz = Math.floor(z / SCELL), r2 = radius * radius;
    for (let ox = -R; ox <= R; ox++) for (let oz = -R; oz <= R; oz++) {
      const arr = spotCells.get(ck(ix + ox, iz + oz)); if (!arr) continue;
      for (const s of arr) if ((s.x - x) ** 2 + (s.z - z) ** 2 < r2) out.push(s);
    }
    return out;
  }

  // ------------------------------------------------------------------ front doors
  // People can step out of buildings: they start just inside the wall behind the door and walk out through it, so
  // nobody is ever seen appearing. A door qualifies when there is a real, tall wall right behind its doorstep.
  const doors = [];
  {
    const wall = (c) => !c.soft && c.tag === 'building' && c.y1 > 2.6;
    for (const b of world.buildings || []) {
      if (!b.door || b.style === 'parking-garage' || b.style === 'gas-station' || b.style === 'beach-bar') continue;
      const fx = Math.sin(b.rot), fz = Math.cos(b.rot), x = b.door.x, z = b.door.z;
      if (onRoad(x, z) || !colliders.isFree(x, z, 0.4, KERB, 1.7)) continue;
      const hit = colliders.raycast(x, z, -fx, -fz, 3.6, wall);
      if (!hit || hit.dist < 0.25) continue;
      const ix = x - fx * (hit.dist + 0.8), iz = z - fz * (hit.dist + 0.8);
      if (colliders.isFree(ix, iz, 0.3, KERB, 1.7)) continue;               // thin wall / open shed: not a place to hide
      if (!colliders.lineOfSight(x, z, x + fx * 1.2, z + fz * 1.2, (c) => c.y1 > 0.4)) continue;
      doors.push({ x, z, ix, iz, fx, fz, heading: Math.atan2(fx, fz), district: b.district || layout.districtAt(x, z), style: b.style, used: -99, wallDist: hit.dist });
    }
  }

  /** does the straight line a→b step onto asphalt? (`tail` metres at the b end are not checked) */
  function crossesRoad(ax, az, bx, bz, tail = 0) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 1.4);
    for (let i = 1; i < n; i++) { const t = i / n; if ((1 - t) * d < tail) break; if (onRoad(ax + (bx - ax) * t, az + (bz - az) * t)) return true; }
    return false;
  }

  return { N, E, links, ring, doors, crossesRoad, survey, crossInfo, isLit, nearestNode, nearestEdge, wander, edgeBetween, findPath, spots, spotsNear, onRoad, groundOK, PED_R };
}
