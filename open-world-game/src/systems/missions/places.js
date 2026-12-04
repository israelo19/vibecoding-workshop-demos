// Marlow Bay — where things are, for the story jobs. Everything is derived from world.pois / the road network
// at call time, so the jobs follow the city if it is ever re-planned.
const FALLBACK = {
  'mama-tide': { x: 43, z: 233, heading: 0 }, garage: { x: 290, z: 53, heading: 0 }, market: { x: -237, z: -36, heading: 0 },
  dock: { x: 480, z: 40, heading: -Math.PI / 2 }, lighthouse: { x: -480, z: 489, heading: 0 }, beachbar: { x: -176, z: 283.6, heading: 0 },
  clothing: { x: -317.6, z: 54.8, heading: 0 }, paint: { x: -67.3, z: -37.7, heading: 0 }, pier: { x: 22, z: 445, heading: 0 }, 'ramp-3': { x: 475, z: 196, heading: 0 },
  viewpoint: { x: -631, z: 25, heading: -Math.PI / 2 }, ferris: { x: 115, z: 296, heading: Math.PI },
};

export function createPlaces(game) {
  const w = game.world;
  const poi = (id) => w.poi(id) || FALLBACK[id] || null;

  /** a spot ON the road beside a place: `inset` metres in from the kerb, facing along the lane */
  function kerb(target, inset = 2.8) {
    const p = typeof target === 'string' ? poi(target) : target;
    const r = w.nearestRoad(p.x, p.z);
    if (!r) return { x: p.x, z: p.z, heading: 0 };
    const dx = p.x - r.x, dz = p.z - r.z, d = Math.hypot(dx, dz) || 1;
    const half = (r.width || 12) / 2;
    const off = Math.max(0, half - inset);
    // travel direction on the right-hand side of the road: the side the place is on decides which way you face
    const fx = Math.sin(r.heading), fz = Math.cos(r.heading);
    const left = (dx * fz - dz * fx) / d;                 // + when the place lies to the left of the road's own heading
    return { x: r.x + (dx / d) * off, z: r.z + (dz / d) * off, heading: left > 0 ? r.heading + Math.PI : r.heading, road: r.name, width: r.width };
  }

  /** is this spot clear of parked/driving vehicles? */
  function clearOfVehicles(x, z, radius = 5, ignore = null) {
    for (const v of game.vehicles.list) if (v !== ignore && Math.hypot(v.pos.x - x, v.pos.z - z) < radius + v.bound) return false;
    return true;
  }
  /** nudge a wanted spot along `heading` until no vehicle is in the way */
  function clearSpot(x, z, heading = 0, step = 5, tries = 7) {
    const sx = Math.sin(heading), cz = Math.cos(heading);
    for (let i = 0; i < tries; i++) {
      for (const sgn of i === 0 ? [1] : [1, -1]) {
        const px = x + sx * step * i * sgn, pz = z + cz * step * i * sgn;
        if (clearOfVehicles(px, pz, 2.6) && w.colliders.isFree(px, pz, 1.6)) return { x: px, z: pz, heading };
      }
    }
    return { x, z, heading };
  }

  /** an unused kerbside parking spot in a district (optionally near a point / not near another) */
  function parkingIn(district, { rng = Math.random, near = null, minFrom = null, minDist = 0, kind = null } = {}) {
    const spots = (w.parkingSpots || []).filter((s) => s.district === district && !s.used && (!kind || s.kind === kind) && clearOfVehicles(s.x, s.z, 3.2)
      && (!minFrom || Math.hypot(s.x - minFrom.x, s.z - minFrom.z) > minDist));
    if (!spots.length) return null;
    if (near) { spots.sort((a, b) => Math.hypot(a.x - near.x, a.z - near.z) - Math.hypot(b.x - near.x, b.z - near.z)); return spots[Math.floor(rng() * Math.min(6, spots.length))]; }
    return spots[Math.floor(rng() * spots.length)];
  }

  /** stitch road routes through a list of [x, z] waypoints */
  function route(points, opts) {
    const out = [];
    for (let i = 1; i < points.length; i++) {
      const leg = w.findPath(points[i - 1], points[i], opts) || [];
      for (const p of leg) { const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - p[0], l[1] - p[1]) > 1) out.push([p[0], p[1]]); }
    }
    return out;
  }
  /** the point `dist` metres along a polyline (with the heading of that stretch) */
  function along(pts, dist) {
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      if (acc + l >= dist || i === pts.length - 1) { const k = Math.max(0, Math.min(1, (dist - acc) / l)); return { x: pts[i - 1][0] + dx * k, z: pts[i - 1][1] + dz * k, heading: Math.atan2(dx, dz), index: i - 1 }; }
      acc += l;
    }
    return { x: pts[0][0], z: pts[0][1], heading: 0, index: 0 };
  }
  const length = (pts) => { let d = 0; for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return d; };
  const districtName = (id) => (w.districtName ? w.districtName(id) : id);

  return { poi, kerb, clearSpot, clearOfVehicles, parkingIn, route, along, length, districtName };
}
