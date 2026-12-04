// Marlow Bay — navigation data built from the layout:
//   roadGraph     directed lane edges for traffic AI (right-hand traffic)
//   sidewalkGraph walkable network for pedestrians
//   findPath      A* along road centre lines for the GPS
//
// ── roadGraph ────────────────────────────────────────────────────────────────────────────────
// roadGraph.nodes[i] = { id, x, z, kind: '4way'|'t'|'corner'|'through'|'end', major, in: [edgeId], out: [edgeId] }
// roadGraph.edges[i] = {
//   id, from: nodeId, to: nodeId,            // drive from → to
//   points: [[x, z], …],                     // lane centre line, stop line to stop line (≥ 2 points; curves have many)
//   length, heading,                         // metres; heading (rad) of the first piece (forward = (sin h, cos h))
//   speed,                                   // limit in m/s
//   lane, lanes,                             // lane index (0 = next to the centre line) of `lanes` in this direction
//   name, kind: 'street'|'avenue'|'boulevard'|'curve'|'bridge', width /* lane width */, quiet /* low-traffic */,
//   next: [{ edge: edgeId, turn: 'straight'|'left'|'right'|'uturn', points: [[x, z], …], length }]  // through the junction
// }
// roadGraph.pointAt(edge, dist) → { x, z, heading }       roadGraph.project(edge, x, z) → { dist, x, z, off }
// roadGraph.nearestEdge(x, z, heading?) → { edge, dist, x, z, off, heading } | null
//
// ── sidewalkGraph ────────────────────────────────────────────────────────────────────────────
// sidewalkGraph.nodes[i] = { id, x, z, y, links: [{ to: nodeId, edge: edgeId }] }
// sidewalkGraph.edges[i] = { id, a, b, length, crossing /* true = crosswalk over a street */, district, kind }
import { headingOf } from '../core/util.js';
import { KERB, SIDEWALK } from './layout.js';

// ------------------------------------------------------------------ polyline helpers
export function polyLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return L;
}
export function polyPointAt(pts, dist) {
  let i = 1;
  for (; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dz);
    if (dist <= l || i === pts.length - 1) {
      const t = l > 1e-6 ? Math.max(0, Math.min(1, dist / l)) : 0;
      return { x: pts[i - 1][0] + dx * t, z: pts[i - 1][1] + dz * t, heading: headingOf(dx, dz), index: i - 1 };
    }
    dist -= l;
  }
  return { x: pts[0][0], z: pts[0][1], heading: 0, index: 0 };
}
export function polyProject(pts, x, z) {
  let best = { dist: 0, x: pts[0][0], z: pts[0][1], off: Infinity, index: 0, heading: 0 }, acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0], az = pts[i - 1][1], dx = pts[i][0] - ax, dz = pts[i][1] - az;
    const l2 = dx * dx + dz * dz, l = Math.sqrt(l2);
    let t = l2 > 1e-9 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + dx * t, pz = az + dz * t, off = Math.hypot(x - px, z - pz);
    if (off < best.off) best = { dist: acc + l * t, x: px, z: pz, off, index: i - 1, heading: headingOf(dx, dz) };
    acc += l;
  }
  return best;
}
function offsetPolyline(pts, off) {
  // offset to the right of travel by `off`
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let fx = b[0] - a[0], fz = b[1] - a[1];
    const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    out.push([pts[i][0] - fz * off, pts[i][1] + fx * off]);
  }
  return out;
}
function bezier(p0, c, p2, n) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p2[1]]);
  }
  return out;
}

export function laneOffsets(seg) {
  switch (seg.kind) {
    case 'avenue': return [2.25, 5.75];
    case 'boulevard': return [2.75, 6.25];
    case 'curve': return [1.9];
    case 'bridge': return [2.0];
    default: return [1.75];
  }
}
/** Distance from the centre line to where kerbside parking sits, or 0 when the road has none. */
export function parkingOffset(seg) {
  switch (seg.kind) {
    case 'avenue': return 8.8;
    case 'boulevard': return 10.8;
    case 'street': return 4.8;
    default: return 0;
  }
}
const SETBACK = 4.2; // stop line distance from the junction box

// ------------------------------------------------------------------ road graph
export function buildRoadGraph(layout) {
  const { nodes: lnodes, segments } = layout;
  const nodes = lnodes.map((n) => ({ id: n.id, x: n.x, z: n.z, kind: n.kind, major: !!n.major, in: [], out: [], hx: n.hx, hz: n.hz }));
  const edges = [];

  const nodeInset = (n, seg) => {
    // how far the junction box reaches along this segment + stop line setback
    const half = seg.axis === 'x' ? n.hz : seg.axis === 'z' ? n.hx : 0;
    const through = n.kind === 'through' || n.kind === 'corner' || n.kind === 'end';
    return half + (through ? 0.5 : SETBACK);
  };

  for (const seg of segments) {
    const A = lnodes[seg.a], B = lnodes[seg.b];
    let centre;
    if (seg.axis === 'curve') {
      centre = seg.pts.map((p) => [p[0], p[1]]);
      // trim a little off both ends for the stop lines
      centre[0] = [centre[0][0] - 1, centre[0][1]];
      centre[centre.length - 1] = [centre[centre.length - 1][0] - 1, centre[centre.length - 1][1]];
    } else {
      const dx = seg.x1 - seg.x0, dz = seg.z1 - seg.z0, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
      const ia = nodeInset(A, seg), ib = B.deadEnd ? 6 : nodeInset(B, seg);
      centre = [[seg.x0 + ux * ia, seg.z0 + uz * ia], [seg.x1 - ux * ib, seg.z1 - uz * ib]];
    }
    const offs = laneOffsets(seg);
    seg.edges = { fwd: [], back: [] };
    for (const dir of [1, -1]) {
      const base = dir === 1 ? centre : centre.slice().reverse();
      offs.forEach((off, lane) => {
        const points = offsetPolyline(base, off);
        const e = {
          id: edges.length, seg: seg.id, dir, from: dir === 1 ? seg.a : seg.b, to: dir === 1 ? seg.b : seg.a,
          points, length: polyLength(points), heading: headingOf(points[1][0] - points[0][0], points[1][1] - points[0][1]),
          speed: seg.speed, lane, lanes: offs.length, name: seg.name, kind: seg.kind, width: 3.5, quiet: !!seg.quiet, next: [],
        };
        const last = points.length - 1;
        e.endHeading = headingOf(points[last][0] - points[last - 1][0], points[last][1] - points[last - 1][1]);
        edges.push(e);
        nodes[e.from].out.push(e.id); nodes[e.to].in.push(e.id);
        (dir === 1 ? seg.edges.fwd : seg.edges.back).push(e.id);
      });
    }
  }

  // junction connections
  const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  for (const n of nodes) {
    for (const inId of n.in) {
      const e = edges[inId];
      const p0 = e.points[e.points.length - 1];
      const cands = [];
      for (const outId of n.out) {
        const o = edges[outId];
        const turnAngle = wrap(o.heading - e.endHeading); // + = left (heading increases turning left)
        let turn = 'straight';
        if (o.seg === e.seg) turn = 'uturn';
        else if (turnAngle > 0.6) turn = 'left';
        else if (turnAngle < -0.6) turn = 'right';
        cands.push({ o, turn });
      }
      const hasOther = cands.some((c) => c.turn !== 'uturn');
      for (const { o, turn } of cands) {
        if (turn === 'uturn') { if (hasOther || o.lane !== 0 || e.lane !== 0) continue; }
        else if (turn === 'straight') {
          const want = e.lanes === o.lanes ? e.lane : e.lanes < o.lanes ? o.lanes - 1 : 0;
          if (o.lane !== want) continue;
        } else if (turn === 'right') { if (e.lane !== e.lanes - 1 || o.lane !== o.lanes - 1) continue; }
        else if (turn === 'left') { if (e.lane !== 0 || o.lane !== 0) continue; }
        const p2 = o.points[0];
        let pts;
        if (turn === 'straight') pts = [p0, p2];
        else if (turn === 'uturn') {
          // turnaround loop (traffic circles anticlockwise, i.e. keeps turning left)
          const fx = Math.sin(e.endHeading), fz = Math.cos(e.endHeading), lx = fz, lz = -fx, R = 9;
          const cx = (p0[0] + p2[0]) / 2 + fx * 9, cz = (p0[1] + p2[1]) / 2 + fz * 9;
          pts = [p0];
          for (let k = 0; k <= 10; k++) {
            const phi = -0.7 + (k / 10) * (Math.PI + 1.4);
            pts.push([cx - lx * R * Math.cos(phi) + fx * R * Math.sin(phi), cz - lz * R * Math.cos(phi) + fz * R * Math.sin(phi)]);
          }
          pts.push(p2);
        } else {
          // control point: where the incoming line meets the outgoing line
          const fx = Math.sin(e.endHeading), fz = Math.cos(e.endHeading), gx = Math.sin(o.heading), gz = Math.cos(o.heading);
          const det = fx * -gz - fz * -gx;
          let c;
          if (Math.abs(det) > 0.05) {
            const rx = p2[0] - p0[0], rz = p2[1] - p0[1];
            const t = (rx * -gz - rz * -gx) / det;
            c = [p0[0] + fx * t, p0[1] + fz * t];
          } else c = [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2];
          pts = bezier(p0, c, p2, 6);
        }
        e.next.push({ edge: o.id, turn, points: pts, length: polyLength(pts) });
      }
    }
  }

  // coarse spatial index for nearestEdge
  const GRID = 40, buckets = new Map();
  const bkey = (ix, iz) => (ix + 64) * 256 + (iz + 64);
  for (const e of edges) {
    const seen = new Set();
    const total = e.length, steps = Math.max(1, Math.ceil(total / 15));
    for (let s = 0; s <= steps; s++) {
      const p = polyPointAt(e.points, (total * s) / steps);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const k = bkey(Math.floor(p.x / GRID) + ox, Math.floor(p.z / GRID) + oz);
        if (seen.has(k)) continue; seen.add(k);
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(e.id);
      }
    }
  }
  function nearestEdge(x, z, heading) {
    let list = buckets.get(bkey(Math.floor(x / GRID), Math.floor(z / GRID)));
    if (!list || !list.length) list = edges.map((e) => e.id);
    let best = null;
    for (const id of list) {
      const e = edges[id], pr = polyProject(e.points, x, z);
      let score = pr.off;
      if (heading !== undefined) score += Math.abs(wrap(pr.heading - heading)) * 6;
      if (!best || score < best.score) best = { edge: e, dist: pr.dist, x: pr.x, z: pr.z, off: pr.off, heading: pr.heading, score };
    }
    return best;
  }

  const totalLength = edges.reduce((a, e) => a + (e.quiet ? 0 : e.length), 0);
  return {
    nodes, edges, totalLength, nearestEdge,
    pointAt: (edge, dist) => polyPointAt((typeof edge === 'number' ? edges[edge] : edge).points, dist),
    project: (edge, x, z) => polyProject((typeof edge === 'number' ? edges[edge] : edge).points, x, z),
  };
}

// ------------------------------------------------------------------ sidewalk graph
export function buildSidewalkGraph(layout, extraPaths = []) {
  const nodes = [], edges = [];
  const INSET = SIDEWALK / 2;
  const addNode = (x, z, y = KERB, block = -1) => { const n = { id: nodes.length, x, z, y, block, links: [] }; nodes.push(n); return n; };
  const addEdge = (a, b, props = {}) => {
    if (a.id === b.id || a.links.some((l) => l.to === b.id)) return null;
    const e = { id: edges.length, a: a.id, b: b.id, length: Math.hypot(a.x - b.x, a.z - b.z), crossing: false, kind: 'sidewalk', district: null, ...props };
    edges.push(e); a.links.push({ to: b.id, edge: e.id }); b.links.push({ to: a.id, edge: e.id });
    return e;
  };

  const rings = layout.blocks.filter((b) => b.kind !== 'strip');
  const xsAll = new Set(), zsAll = new Set();
  for (const b of rings) if (b.grid) { xsAll.add(b.x0 + INSET); xsAll.add(b.x1 - INSET); zsAll.add(b.z0 + INSET); zsAll.add(b.z1 - INSET); }
  const index = new Map();
  const ikey = (x, z) => `${Math.round(x * 2)}|${Math.round(z * 2)}`;
  for (const b of rings) {
    const x0 = b.x0 + INSET, x1 = b.x1 - INSET, z0 = b.z0 + INSET, z1 = b.z1 - INSET;
    // perimeter points: corners plus (for long frame blocks) points aligned with the facing grid corners
    const top = [x0, x1], right = [z0, z1];
    if (!b.grid) {
      for (const x of xsAll) if (x > x0 + 4 && x < x1 - 4) top.push(x);
      for (const z of zsAll) if (z > z0 + 4 && z < z1 - 4) right.push(z);
    }
    top.sort((p, q) => p - q); right.sort((p, q) => p - q);
    const ring = [];
    for (const x of top) ring.push([x, z0]);
    for (const z of right.slice(1)) ring.push([x1, z]);
    for (const x of top.slice(0, -1).reverse()) ring.push([x, z1]);
    for (const z of right.slice(1, -1).reverse()) ring.push([x0, z]);
    const rn = ring.map(([x, z]) => { const n = addNode(x, z, KERB, b.id); index.set(ikey(x, z), n); return n; });
    for (let i = 0; i < rn.length; i++) addEdge(rn[i], rn[(i + 1) % rn.length], { district: b.district });
    b.ring = rn.map((n) => n.id);
  }
  // crosswalks: join ring nodes that face each other straight across a street
  const ringNodes = nodes.slice();
  for (const n of ringNodes) {
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      let best = null;
      for (const m of ringNodes) {
        if (m.block === n.block) continue;
        const ax = (m.x - n.x) * dx + (m.z - n.z) * dz, perp = Math.abs((m.x - n.x) * dz) + Math.abs((m.z - n.z) * dx);
        if (perp > 0.3 || ax < 6 || ax > 34) continue;
        if (!best || ax < best.ax) best = { m, ax };
      }
      if (best) addEdge(n, best.m, { crossing: true, kind: 'crosswalk', district: layout.blocks[n.block].district });
    }
  }
  // extra walkable paths (park paths, pier, plaza…): [{ points: [[x, z, y?]…], district, kind, connect }]
  for (const path of extraPaths) {
    let prev = null; const made = [];
    for (const p of path.points) {
      const n = addNode(p[0], p[1], p[2] !== undefined ? p[2] : KERB, -1);
      if (prev) addEdge(prev, n, { district: path.district, kind: path.kind || 'path' });
      prev = n; made.push(n);
    }
    if (path.loop && made.length > 2) addEdge(made[made.length - 1], made[0], { district: path.district, kind: path.kind || 'path' });
    for (const end of path.connect === false ? [] : [made[0], made[made.length - 1]]) {
      let best = null;
      for (const m of nodes) {
        if (made.includes(m)) continue;
        const d = Math.hypot(m.x - end.x, m.z - end.z);
        if (d < 45 && (!best || d < best.d)) best = { m, d };
      }
      if (best) addEdge(end, best.m, { district: path.district, kind: path.kind || 'path' });
    }
  }
  const totalLength = edges.reduce((a, e) => a + e.length, 0);
  return { nodes, edges, totalLength };
}

// ------------------------------------------------------------------ GPS path finding (A* over junctions)
export function createPathFinder(layout) {
  const { nodes, segments } = layout;
  const segPts = segments.map((s) => (s.axis === 'curve' ? s.pts : [[s.x0, s.z0], [s.x1, s.z1]]));
  const segLen = segPts.map(polyLength);
  const adj = nodes.map(() => []);
  for (const s of segments) { adj[s.a].push({ to: s.b, seg: s.id }); adj[s.b].push({ to: s.a, seg: s.id }); }

  function nearestRoad(x, z) {
    let best = null;
    for (const s of segments) {
      const pr = polyProject(segPts[s.id], x, z);
      if (!best || pr.off < best.dist) best = { segment: s, name: s.name, x: pr.x, z: pr.z, dist: pr.off, along: pr.dist, heading: pr.heading, index: pr.index, kind: s.kind, width: s.width };
    }
    return best;
  }

  function slice(pts, d0, d1) {
    // sub-polyline between distances d0 and d1 (d0 may be > d1 → reversed)
    const rev = d0 > d1, a = Math.min(d0, d1), b = Math.max(d0, d1), out = [];
    let acc = 0;
    const pa = polyPointAt(pts, a), pb = polyPointAt(pts, b);
    out.push([pa.x, pa.z]);
    for (let i = 1; i < pts.length - 1; i++) {
      acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (acc > a + 0.01 && acc < b - 0.01) out.push([pts[i][0], pts[i][1]]);
    }
    out.push([pb.x, pb.z]);
    return rev ? out.reverse() : out;
  }

  /**
   * Route along the road network. By default the polyline keeps to the right-hand (inner) lane of each street in
   * the direction of travel, so GPS chevrons sit where you should drive; pass { lane: false } for centre lines.
   */
  function findPath(from, to, opts = {}) {
    const lane = opts.lane !== false;
    const fx = Array.isArray(from) ? from[0] : from.x, fz = Array.isArray(from) ? from[1] : from.z;
    const tx = Array.isArray(to) ? to[0] : to.x, tz = Array.isArray(to) ? to[1] : to.z;
    const S = nearestRoad(fx, fz), G = nearestRoad(tx, tz);
    if (!S || !G) return [[fx, fz], [tx, tz]];
    const out = [];
    const push = (p) => { const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - p[0], l[1] - p[1]) > 0.5) out.push([p[0], p[1]]); };
    // In lane mode each stretch stops short of the junction box at either end, so consecutive stretches join with a
    // diagonal across the junction (a natural turn) instead of doubling back at the corner.
    const nodeTrim = (id) => Math.max(nodes[id].hx || 0, nodes[id].hz || 0) + 2.5;
    const piece = (pts, seg, startNode = -1, endNode = -1) => {
      const L = polyLength(pts);
      if (pts.length < 2 || L < 0.6) return;
      let cut = pts;
      if (lane && (startNode >= 0 || endNode >= 0)) {
        let a = startNode >= 0 ? nodeTrim(startNode) : 0, b = endNode >= 0 ? nodeTrim(endNode) : 0;
        if (a + b > L - 1) { const k = Math.max(0, (L - 1) / (a + b)); a *= k; b *= k; }
        cut = slice(pts, a, L - b);
        if (cut.length < 2 || polyLength(cut) < 0.3) return;
      }
      for (const p of lane ? offsetPolyline(cut, laneOffsets(seg)[0]) : cut) push(p);
    };
    if (S.dist > 4) push([fx, fz]);
    if (S.segment.id === G.segment.id) {
      piece(slice(segPts[S.segment.id], S.along, G.along), S.segment);
    } else {
      const g = new Float64Array(nodes.length).fill(Infinity), prev = new Int32Array(nodes.length).fill(-1), prevSeg = new Int32Array(nodes.length).fill(-1);
      const closed = new Uint8Array(nodes.length);
      const h = (n) => Math.hypot(nodes[n].x - G.x, nodes[n].z - G.z);
      const open = [];
      const seed = (n, cost) => { if (cost < g[n]) { g[n] = cost; open.push(n); } };
      seed(S.segment.a, S.along); seed(S.segment.b, segLen[S.segment.id] - S.along);
      const goalCost = (n) => (n === G.segment.a ? G.along : n === G.segment.b ? segLen[G.segment.id] - G.along : Infinity);
      let bestGoal = -1, bestTotal = Infinity;
      while (open.length) {
        let bi = 0;
        for (let i = 1; i < open.length; i++) if (g[open[i]] + h(open[i]) < g[open[bi]] + h(open[bi])) bi = i;
        const n = open.splice(bi, 1)[0];
        if (closed[n]) continue;
        closed[n] = 1;
        if (g[n] + h(n) >= bestTotal) break;
        const gc = goalCost(n);
        if (gc < Infinity && g[n] + gc < bestTotal) { bestTotal = g[n] + gc; bestGoal = n; }
        for (const { to: m, seg } of adj[n]) {
          if (closed[m]) continue;
          const c = g[n] + segLen[seg];
          if (c < g[m]) { g[m] = c; prev[m] = n; prevSeg[m] = seg; open.push(m); }
        }
      }
      if (bestGoal < 0) return [[fx, fz], [tx, tz]];
      const chain = [];
      for (let n = bestGoal; n >= 0; n = prev[n]) chain.push(n);
      chain.reverse();
      const first = chain[0];
      piece(slice(segPts[S.segment.id], S.along, first === S.segment.a ? 0 : segLen[S.segment.id]), S.segment, -1, first);
      for (let i = 1; i < chain.length; i++) {
        const seg = segments[prevSeg[chain[i]]];
        const pts = segPts[seg.id];
        piece(seg.a === chain[i - 1] ? pts : pts.slice().reverse(), seg, chain[i - 1], chain[i]);
      }
      piece(slice(segPts[G.segment.id], bestGoal === G.segment.a ? 0 : segLen[G.segment.id], G.along), G.segment, bestGoal, -1);
    }
    if (G.dist > 4 || out.length < 2) push([tx, tz]);
    if (out.length < 2) out.push([tx, tz]);
    return out;
  }

  return { findPath, nearestRoad };
}
