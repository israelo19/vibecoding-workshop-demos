// Marlow Bay — assembles the city: layout → ground → buildings/props/landmarks → nav + collision.
//
// ── game.world ───────────────────────────────────────────────────────────────────────────────────────────
// Compass: north = −Z, south = +Z, east = +X. Metres. Streets are y = 0, kerbed blocks y = 0.15, sea level −0.6.
//   size                 1400 (the map is ±700 on both axes; land is roughly x −640…530, z −610…590)
//   districts            [{ id, name, blurb, color }]   ids: downtown, oldtown, strand, docks, heights, park, point
//   blocks               [{ id, x, z, w, d, district, kind, name }]          kerbed city blocks (centre + full size)
//   roads                [{ x, z, w, d, name, kind }]                         street rectangles (Corniche = many small ones)
//   intersections        [{ id, x, z, w, d, kind: '4way'|'t'|'corner'|'through', major, arms: { n, s, e, w } }]
//   nav.roadGraph        directed lane edges for traffic (see nav.js for the exact shape)
//   nav.sidewalkGraph    walkable network for pedestrians (see nav.js)
//   parkingSpots         [{ x, z, heading, kind: 'kerb'|'driveway', district, road, used }]   used = a car was parked here at boot
//   pois                 [{ id, kind, x, z, heading, label, road: { x, z, heading, name }, building?, vehicleSpot?, bays?, canopy? }]
//                          x/z = just outside the door; heading = the way the building faces (towards its street);
//                          vehicleSpot { x, z, heading } / bays [{ x, z, w, d, heading }] / canopy { x, z, w, d, clearance }
//                          are the buildings module's drive-in data in world space (garage, paint-shop, taxi-depot, gas-station).
//                          kinds: home, garage, paint-shop, clothing-shop, police-station, diner, taxi-depot, gas-station,
//                          market, parking-garage, beach-bar, race-start, dock, stunt, poi.   world.poi(id) looks one up:
//                          home, garage ("Dex's Garage"), paint, clothing, police, diner, mama-tide, taxi ("Okoro Cabs"), gas,
//                          gas-heights, market, parking, beachbar, beachbar-east, race-start, dock, dock-north, pier, ferris,
//                          lighthouse, viewpoint, park, ramp-1…3.
//   buildings            [{ style, x, z, rot, width, depth, height, door: { x, z }, district, poi }]
//   districtAt(x, z) → id      districtName(id) → 'Old Town'      streetAt(x, z) → 'Bay Avenue'
//   nearestRoad(x, z) → { name, x, z, dist, heading, kind, width, segment }
//   colliders            static collision (see colliders.js): queryCircle, queryBox, raycast, lineOfSight, resolveCircle, isFree
//   findPath(from, to, { lane = true }) → [[x, z], …]     A* along the streets; keeps to the right-hand lane by default
//   randomSidewalkPoint(rng?) → { x, z, y, edge, node, district }      randomRoadPoint(rng?) → { x, z, heading, edge, dist }
//   heightAt(x, z, yRef?)      ground height incl. ramps / pier / bridge (only if yRef is up at their level; omit for "top")
//   groundAt(x, z)             bare ground (street 0, block 0.15, terrain/beach outside the street grid)
//   isWater(x, z)   safePointNear(x, z) → { x, z, heading }   blockAt(x, z)   ramps [{ x, z, heading, w, l, h }]   busStops
//   pier { x, z0, z1, w, y }   bridge { x, z0, z1, w, y }   mapData (what the minimap was given)   stats
import * as THREE from 'three';
import { buildLayout, DISTRICTS, KERB, SEA_LEVEL, SIZE, HULL } from './layout.js';
import { createColliders } from './colliders.js';
import { createTerrain, buildGround, Geo, PAL } from './ground.js';
import { buildRoadGraph, buildSidewalkGraph, createPathFinder, polyPointAt, polyLength } from './nav.js';
import { populate, INST_CELL } from './populate.js';
import { batchStatic, cullByDistance } from '../core/batch.js';
import { makeRandom } from '../core/util.js';

const STEP_UP = 0.55;

export function createWorld(M, { onStep = () => {} } = {}) {
  const t0 = performance.now();
  const layout = buildLayout();
  const colliders = createColliders();
  const terrain = createTerrain(layout);
  const group = new THREE.Group(); group.name = 'world';
  const decals = new Geo();
  const ground = buildGround(layout, decals);
  group.add(terrain.mesh, ground.group);
  onStep('ground');

  // ---------------------------------------------------------------- heights
  /** height patches: ramps, bridge and pier decks, medians — { x, z, c, s, hw, hl, y0, y1 } */
  const patches = [];
  for (const m of ground.medians) patches.push({ x: (m.x0 + m.x1) / 2, z: m.z, c: 1, s: 0, hw: (m.x1 - m.x0) / 2, hl: 1, y0: KERB + 0.03, y1: KERB + 0.03 });
  /** base ground: street = 0, kerbed block = KERB, terrain outside the street hull */
  function groundAt(x, z) {
    if (layout.inHull(x, z)) return layout.blockAt(x, z) ? KERB : 0;
    return terrain.heightAt(x, z);
  }
  /**
   * Height of the highest surface at (x, z) that something standing at height yRef could be on
   * (ramps, the pier and the bridge are only "there" if you are already up at their level).
   */
  function heightAt(x, z, yRef = Infinity) {
    let h = groundAt(x, z);
    for (let i = 0; i < patches.length; i++) {
      const p = patches[i];
      const dx = x - p.x, dz = z - p.z;
      if (dx > p.r || dx < -p.r || dz > p.r || dz < -p.r) continue;
      const lx = dx * p.c - dz * p.s, lz = dx * p.s + dz * p.c;
      if (lx > p.hw || lx < -p.hw || lz > p.hl || lz < -p.hl) continue;
      const ph = p.y0 + (p.y1 - p.y0) * (lz + p.hl) / (2 * p.hl);
      if (ph > h && ph <= yRef + STEP_UP) h = ph;
    }
    return h;
  }
  const isWater = (x, z) => !layout.inHull(x, z) && terrain.heightAt(x, z) < SEA_LEVEL - 0.12;

  // ---------------------------------------------------------------- populate
  const pop = populate({ layout, M, colliders, decals, patches, heightAt: groundAt, terrain, seaLevel: SEA_LEVEL, corSamples: ground.corSamples, medians: ground.medians });
  for (const p of patches) p.r = Math.hypot(p.hw, p.hl) + 0.5;
  onStep('city');

  // decks: funfair slab, pier ramp, bridge approach ramps
  {
    const g = new Geo(), paint = new Geo();
    for (const d of pop.decks) {
      if (d.kind === 'slab') {
        const n = Math.max(1, Math.round((d.x1 - d.x0) / 1.6)), tones = [0xc79a63, 0xc29460, 0xcda069, 0xbf915c, 0xc79a63];
        for (let i = 0; i < n; i++) g.rect(d.x0 + ((d.x1 - d.x0) * i) / n, d.z0, d.x0 + ((d.x1 - d.x0) * (i + 1)) / n, d.z1, d.y, tones[(i * 7 + (i >> 2)) % tones.length]);
        g.wall([[d.x0, d.z0], [d.x1, d.z0], [d.x1, d.z1], [d.x0, d.z1]], -1.6, d.y, PAL.kerb);
        continue;
      }
      const x0 = d.x - d.w / 2, x1 = d.x + d.w / 2, road = d.kind === 'road-ramp';
      const top = road ? PAL.asphalt : d.color, side = road ? PAL.concrete : PAL.kerb, base = -2.2;
      g.quadUp([x0, d.y0, d.z0], [x0, d.y1, d.z1], [x1, d.y1, d.z1], [x1, d.y0, d.z0], top);
      // side walls (triangular) + parapets
      for (const [x, sgn] of [[x0, -1], [x1, 1]]) {
        const a = [x, d.y0, d.z0], b = [x, d.y1, d.z1], c = [x, base, d.z1], e = [x, base, d.z0];
        if (sgn < 0) g.quad(a, b, c, e, side); else g.quad(b, a, e, c, side);
        const px0 = x + (sgn < 0 ? -0.35 : 0), px1 = px0 + 0.35, ph = road ? 0.95 : 0.0;
        if (ph > 0) {
          g.quadUp([px0, d.y0 + ph, d.z0], [px0, d.y1 + ph, d.z1], [px1, d.y1 + ph, d.z1], [px1, d.y0 + ph, d.z0], PAL.white);
          g.quad([px0, d.y0 + ph, d.z0], [px0, d.y1 + ph, d.z1], [px0, base, d.z1], [px0, base, d.z0], sgn < 0 ? PAL.white : PAL.pavement);
          g.quad([px1, d.y1 + ph, d.z1], [px1, d.y0 + ph, d.z0], [px1, base, d.z0], [px1, base, d.z1], sgn < 0 ? PAL.pavement : PAL.white);
          g.quad([px0, d.y0 + ph, d.z0], [px0, base, d.z0], [px1, base, d.z0], [px1, d.y0 + ph, d.z0], PAL.white);
          g.quad([px1, d.y1 + ph, d.z1], [px1, base, d.z1], [px0, base, d.z1], [px0, d.y1 + ph, d.z1], PAL.white);
        }
      }
      // end walls under the high end
      const hi = d.y1 > d.y0 ? d.z1 : d.z0, hy = Math.max(d.y0, d.y1);
      if (d.y1 > d.y0) g.quad([x1, hy, hi], [x0, hy, hi], [x0, base, hi], [x1, base, hi], side);
      else g.quad([x0, hy, hi], [x1, hy, hi], [x1, base, hi], [x0, base, hi], side);
      if (road) {
        const lift = 0.03;
        const ln = (cx, w, col) => paint.quadUp([cx - w / 2, d.y0 + lift, d.z0], [cx - w / 2, d.y1 + lift, d.z1], [cx + w / 2, d.y1 + lift, d.z1], [cx + w / 2, d.y0 + lift, d.z0], col);
        ln(d.x, 0.18, PAL.yellow); ln(x0 + 0.9, 0.14, PAL.white); ln(x1 - 0.9, 0.14, PAL.white);
      }
    }
    if (g.count) {
      const m = new THREE.Mesh(g.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }));
      m.name = 'decks'; m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
    }
    if (paint.count) {
      const m = new THREE.Mesh(paint.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 }));
      m.name = 'deck-paint'; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
    }
  }
  if (pop.pond) {
    const g = new Geo(); g.poly(pop.pond.pts, pop.pond.y, PAL.water);
    const m = new THREE.Mesh(g.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 }));
    m.name = 'pond'; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  ground.finishDecals();

  // ---------------------------------------------------------------- meshes: batched statics, instanced props, landmarks
  const batched = batchStatic(pop.statics, { cell: 170, name: 'city' });
  group.add(batched.group, batched.leftovers);
  const cullables = [...batched.group.children];
  for (const root of batched.leftovers.children) { root.userData.chunk = { x: root.position.x, z: root.position.z, r: 30 }; cullables.push(root); }
  // small street furniture: merged per 120 m cell and only drawn close by
  const small = batchStatic(pop.smallStatics, { cell: 120, name: 'street-furniture' });
  group.add(small.group, small.leftovers);
  for (const m of small.group.children) { m.userData.chunk.max = 210; cullables.push(m); }
  for (const root of small.leftovers.children) { root.userData.chunk = { x: root.position.x, z: root.position.z, r: 4, max: 210 }; cullables.push(root); }
  onStep('batch');

  const instGroup = new THREE.Group(); instGroup.name = 'props-instanced';
  let seed = 11;
  const NO_SHADOW = new Set(['bike-rack', 'hydrant', 'trashcan', 'mailbox', 'bollard', 'bench', 'planter', 'fence', 'cone', 'barrier', 'buoy', 'bush', 'traffic-light']);
  for (const [key, matrices] of pop.instances) {
    const [kind, cx, cz] = key.split('|');
    const obj = M.buildInstanced(kind, matrices, { seed: seed++ });
    const noShadow = NO_SHADOW.has(kind);
    obj.traverse((o) => {
      o.matrixAutoUpdate = false;
      if (o.isInstancedMesh) { if (noShadow) o.castShadow = false; o.computeBoundingSphere?.(); }
    });
    obj.updateMatrixWorld(true);
    obj.userData.chunk = { x: (+cx + 0.5) * INST_CELL, z: (+cz + 0.5) * INST_CELL, r: INST_CELL * 0.72, frac: 0.6 };
    cullables.push(obj);
    instGroup.add(obj);
  }
  group.add(instGroup);

  const landmarkGroup = new THREE.Group(); landmarkGroup.name = 'landmarks';
  const updatables = [];
  for (const lm of pop.landmarks) {
    landmarkGroup.add(lm);
    lm.userData.chunk = { x: lm.position.x, z: lm.position.z, r: 90 };
    if (lm.userData && typeof lm.userData.update === 'function') updatables.push(lm);
  }
  group.add(landmarkGroup);
  onStep('props');

  // ---------------------------------------------------------------- navigation
  const roadGraph = buildRoadGraph(layout);
  const sidewalkGraph = buildSidewalkGraph(layout, pop.paths);
  const finder = createPathFinder(layout);
  const navRng = makeRandom(9001);
  const busyEdges = roadGraph.edges.filter((e) => !e.quiet);
  function randomRoadPoint(rng = navRng) {
    let pick = rng() * roadGraph.totalLength, e = busyEdges[0];
    for (const c of busyEdges) { pick -= c.length; if (pick <= 0) { e = c; break; } }
    const dist = rng() * e.length, p = polyPointAt(e.points, dist);
    return { x: p.x, z: p.z, heading: p.heading, edge: e, dist };
  }
  function randomSidewalkPoint(rng = navRng) {
    let pick = rng() * sidewalkGraph.totalLength, e = sidewalkGraph.edges[0];
    for (const c of sidewalkGraph.edges) { pick -= c.length; if (pick <= 0) { e = c; break; } }
    const a = sidewalkGraph.nodes[e.a], b = sidewalkGraph.nodes[e.b], t = rng();
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, edge: e, node: t < 0.5 ? a : b, district: e.district };
  }
  function nearestRoad(x, z) { return finder.nearestRoad(x, z); }
  // every POI also knows the nearest point on the road network (handy for GPS targets and drop-offs)
  for (const p of pop.pois) { const r = finder.nearestRoad(p.x, p.z); if (r) p.road = { x: r.x, z: r.z, heading: r.heading, name: r.name }; }
  function streetAt(x, z) { const r = finder.nearestRoad(x, z); return r ? r.name : ''; }

  // ---------------------------------------------------------------- map data for the UI
  const curveRects = [];
  { const cp = layout.corniche.pts, L = polyLength(cp);
    for (let d = 0; d <= L; d += 5) { const p = polyPointAt(cp, d); curveRects.push({ x: p.x, z: p.z, w: 12, d: 12, name: 'Corniche Drive', curve: true }); } }
  const roads = [...layout.roads, ...curveRects];
  const blocks = layout.blocks.map((b) => ({ id: b.id, x: b.x, z: b.z, w: b.w, d: b.d, district: b.district, kind: b.kind, name: b.name }));
  const water = [];
  { const ext = { x0: -660, x1: 540, z0: -590, z1: 600 }, S = 5;
    for (let z = ext.z0; z < ext.z1; z += S) {
      let run = null;
      for (let x = ext.x0; x <= ext.x1; x += S) {
        const wet = x < ext.x1 && !layout.inHull(x + S / 2, z + S / 2) && terrain.heightAt(x + S / 2, z + S / 2) < SEA_LEVEL + 0.05;
        if (wet && run === null) run = x;
        if (!wet && run !== null) { water.push({ x: (run + x) / 2, z: z + S / 2, w: x - run, d: S + 0.6 }); run = null; }
      }
    } }
  if (pop.pond) water.push({ x: pop.pond.x, z: pop.pond.z, w: pop.pond.rx * 1.5, d: pop.pond.rz * 1.6 });
  // invisible land anchors so the chart's land rectangle reaches the headland and the island
  const mapBlocks = blocks.filter((b) => b.kind !== 'strip').map((b) => ({ x: b.x, z: b.z, w: b.w, d: b.d, district: b.kind === 'park' ? 'park' : b.district }));
  mapBlocks.push({ x: -655, z: 25, w: 2, d: 2, district: null }, { x: -480, z: 594, w: 2, d: 2, district: null });
  const mapData = { size: SIZE, roads: roads.map((r) => ({ x: r.x, z: r.z, w: r.w, d: r.d })), blocks: mapBlocks, water, landmarks: pop.mapLandmarks };

  // ---------------------------------------------------------------- per-frame
  let cullTimer = 0, drawDistance = 620;
  function update(t, dt, camPos) {
    for (const lm of updatables) lm.userData.update(t, dt);
    if (M.propsUpdate) M.propsUpdate(t);
    cullTimer -= dt;
    if (cullTimer <= 0 && camPos) { cullTimer = 0.2; cullByDistance(cullables, camPos.x, camPos.z, drawDistance); cullByDistance(landmarkGroup.children, camPos.x, camPos.z, drawDistance + 500); }
  }

  /** nearest dry, collision-free spot to (x, z) — used when something falls in the sea */
  function safePointNear(x, z) {
    const r = finder.nearestRoad(x, z);
    let best = r ? { x: r.x, z: r.z, heading: r.heading } : { x: 0, z: 0, heading: 0 };
    // prefer the closest bit of land between here and the road
    const dx = best.x - x, dz = best.z - z, d = Math.hypot(dx, dz) || 1;
    for (let s = 4; s < d; s += 3) {
      const px = x + (dx / d) * s, pz = z + (dz / d) * s;
      if (!isWater(px, pz) && groundAt(px, pz) > SEA_LEVEL + 0.45 && colliders.isFree(px, pz, 1.2)) { best = { x: px, z: pz, heading: Math.atan2(dx, dz) }; break; }
    }
    return best;
  }

  const stats = { buildMs: Math.round(performance.now() - t0), buildings: pop.buildings.length, batchedIn: batched.stats.inMeshes, batchedOut: batched.stats.outMeshes, batchedTris: batched.stats.tris, furnitureIn: small.stats.inMeshes, furnitureOut: small.stats.outMeshes, furnitureTris: small.stats.tris, colliders: colliders.all.length, counts: pop.counts, parkingSpots: pop.parkingSpots.length };

  // ── world contract ─────────────────────────────────────────────────────────────────────────
  return {
    size: SIZE, seaLevel: SEA_LEVEL, kerb: KERB, hull: HULL,
    districts: DISTRICTS, blocks, roads, intersections: layout.intersections,
    nav: { roadGraph, sidewalkGraph },
    parkingSpots: pop.parkingSpots, pois: pop.pois, buildings: pop.buildings, ramps: pop.ramps || [], busStops: pop.busStops || [],
    districtAt: layout.districtAt,
    districtName: (id) => (DISTRICTS.find((d) => d.id === id) || { name: '' }).name,
    streetAt, nearestRoad, colliders,
    findPath: finder.findPath, randomSidewalkPoint, randomRoadPoint,
    // extras
    heightAt, groundAt, isWater, safePointNear, blockAt: layout.blockAt, patches,
    poi: (id) => pop.pois.find((p) => p.id === id) || null,
    layout, terrain, mapData, group, update, stats,
    landRects: terrain.landRects, pier: pop.pier, bridge: pop.bridge,
    setDrawDistance(d) { drawDistance = d; cullTimer = 0; },
    get drawDistance() { return drawDistance; },
  };
}
