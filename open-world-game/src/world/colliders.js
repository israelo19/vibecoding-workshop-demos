// Marlow Bay — static collision world: a spatial hash of boxes (optionally rotated) and circles.
//
// collider = { shape: 'box'|'circle', x, z, hw, hd, c, s, r, y0, y1, tag, soft, ref }
//   box:    centre x/z, half extents hw (local X) / hd (local Z), rotation given as c = cos θ, s = sin θ
//   circle: centre x/z, radius r
//   y0..y1  vertical extent (things above y1 pass over it); tag = 'building' | 'landmark' | 'prop' | 'wall'
//   soft    small street furniture: blocks walkers but vehicles shove through it
//   oneWay  optional { x, z }: the collider only blocks things on that side of it (the tall end of a stunt ramp)
//
// world.colliders.queryCircle(x, z, r)            → collider[] overlapping the circle
// world.colliders.queryBox(x, z, w, d)            → collider[] overlapping the axis-aligned rect (centre + full size)
// world.colliders.raycast(x, z, dx, dz, maxDist, filter?) → { dist, x, z, nx, nz, collider } | null
// world.colliders.lineOfSight(ax, az, bx, bz, filter?)    → true when nothing solid is in the way
// world.colliders.resolveCircle(p, r, y, height, opts?)   → pushes p = {x, z} out of everything; returns contact info

const CELL = 20;
const OFF = 512;
const key = (ix, iz) => (ix + OFF) * 2048 + (iz + OFF);

export function createColliders() {
  const cells = new Map();
  const all = [];
  let stamp = 1;

  function boundsOf(c) {
    if (c.shape === 'circle') return [c.x - c.r, c.z - c.r, c.x + c.r, c.z + c.r];
    const ex = Math.abs(c.c) * c.hw + Math.abs(c.s) * c.hd, ez = Math.abs(c.s) * c.hw + Math.abs(c.c) * c.hd;
    return [c.x - ex, c.z - ez, c.x + ex, c.z + ez];
  }

  function add(c) {
    if (c.shape === 'box') {
      if (c.c === undefined) { c.c = 1; c.s = 0; }
      c.r = Math.hypot(c.hw, c.hd);
    }
    if (c.y0 === undefined) c.y0 = -5;
    if (c.y1 === undefined) c.y1 = 50;
    c._q = 0;
    const [x0, z0, x1, z1] = boundsOf(c);
    c._cells = [];
    for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) {
      for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) {
        const k = key(ix, iz);
        let arr = cells.get(k);
        if (!arr) cells.set(k, (arr = []));
        arr.push(c); c._cells.push(k);
      }
    }
    all.push(c);
    return c;
  }
  const addBox = (x, z, w, d, opts = {}) => add({ shape: 'box', x, z, hw: w / 2, hd: d / 2, c: Math.cos(opts.rot || 0), s: Math.sin(opts.rot || 0), y0: opts.y0, y1: opts.y1, tag: opts.tag || 'wall', soft: !!opts.soft, ref: opts.ref || null });
  const addCircle = (x, z, r, opts = {}) => add({ shape: 'circle', x, z, r, y0: opts.y0, y1: opts.y1, tag: opts.tag || 'prop', soft: !!opts.soft, ref: opts.ref || null });

  function remove(c) {
    for (const k of c._cells || []) { const arr = cells.get(k); const i = arr ? arr.indexOf(c) : -1; if (i >= 0) arr.splice(i, 1); }
    const i = all.indexOf(c); if (i >= 0) all.splice(i, 1);
  }

  function gather(x0, z0, x1, z1, out) {
    stamp++;
    for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) {
      for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) {
        const arr = cells.get(key(ix, iz));
        if (!arr) continue;
        for (let n = 0; n < arr.length; n++) { const c = arr[n]; if (c._q !== stamp) { c._q = stamp; out.push(c); } }
      }
    }
    return out;
  }

  /** Penetration of a circle into collider c. Returns depth (>0 when overlapping) and writes the normal into nrm. */
  const nrm = { x: 0, z: 0 };
  function penetration(c, x, z, r) {
    const dx = x - c.x, dz = z - c.z;
    if (c.shape === 'circle') {
      const rr = r + c.r, d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) return 0;
      const d = Math.sqrt(d2);
      if (d > 1e-5) { nrm.x = dx / d; nrm.z = dz / d; } else { nrm.x = 1; nrm.z = 0; }
      return rr - d;
    }
    const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
    const px = lx < -c.hw ? -c.hw : lx > c.hw ? c.hw : lx, pz = lz < -c.hd ? -c.hd : lz > c.hd ? c.hd : lz;
    let ox = lx - px, oz = lz - pz;
    const d2 = ox * ox + oz * oz;
    if (d2 >= r * r) return 0;
    let depth;
    if (d2 > 1e-10) { const d = Math.sqrt(d2); ox /= d; oz /= d; depth = r - d; }
    else {
      const ex = c.hw - Math.abs(lx), ez = c.hd - Math.abs(lz);
      if (ex < ez) { ox = lx < 0 ? -1 : 1; oz = 0; depth = ex + r; } else { ox = 0; oz = lz < 0 ? -1 : 1; depth = ez + r; }
    }
    nrm.x = ox * c.c + oz * c.s; nrm.z = -ox * c.s + oz * c.c;
    return depth;
  }

  const tmp = [];
  function queryCircle(x, z, r, out = []) {
    tmp.length = 0;
    gather(x - r, z - r, x + r, z + r, tmp);
    for (const c of tmp) if (penetration(c, x, z, r) > 0) out.push(c);
    return out;
  }
  function queryBox(x, z, w, d, out = []) {
    tmp.length = 0;
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    gather(x0, z0, x1, z1, tmp);
    for (const c of tmp) { const b = boundsOf(c); if (b[0] <= x1 && b[2] >= x0 && b[1] <= z1 && b[3] >= z0) out.push(c); }
    return out;
  }

  /**
   * Push the point p = { x, z } (a circle of radius r whose feet are at height y and which is `height` tall)
   * out of every collider. opts.vehicle = true ignores soft street furniture.
   * Returns { hit, nx, nz, depth, collider } for the deepest contact.
   */
  const contact = { hit: false, nx: 0, nz: 0, depth: 0, collider: null };
  const tmp2 = [];
  function resolveCircle(p, r, y = 0, height = 1.8, opts) {
    contact.hit = false; contact.depth = 0; contact.collider = null;
    const skipSoft = opts && opts.vehicle;
    tmp2.length = 0;
    gather(p.x - r, p.z - r, p.x + r, p.z + r, tmp2);
    for (let iter = 0; iter < 2; iter++) {
      let any = false;
      for (const c of tmp2) {
        if (c.y1 < y + 0.25 || c.y0 > y + height) continue;
        if (skipSoft && c.soft) continue;
        if (c.oneWay && (p.x - c.x) * c.oneWay.x + (p.z - c.z) * c.oneWay.z < 0) continue;
        const depth = penetration(c, p.x, p.z, r);
        if (depth <= 0) continue;
        p.x += nrm.x * depth; p.z += nrm.z * depth; any = true;
        if (depth > contact.depth) { contact.hit = true; contact.depth = depth; contact.nx = nrm.x; contact.nz = nrm.z; contact.collider = c; }
      }
      if (!any) break;
    }
    return contact;
  }

  /** True when a circle at (x, z) is free of colliders. */
  function isFree(x, z, r, y = 0, height = 1.8) {
    tmp.length = 0;
    gather(x - r, z - r, x + r, z + r, tmp);
    for (const c of tmp) {
      if (c.y1 < y + 0.25 || c.y0 > y + height) continue;
      if (penetration(c, x, z, r) > 0) return false;
    }
    return true;
  }

  function rayVs(c, x, z, dx, dz, maxDist) {
    if (c.shape === 'circle') {
      const ox = x - c.x, oz = z - c.z;
      const b = ox * dx + oz * dz, cc = ox * ox + oz * oz - c.r * c.r;
      if (cc <= 0) return 0;
      const disc = b * b - cc;
      if (disc < 0) return -1;
      const t = -b - Math.sqrt(disc);
      if (t < 0 || t > maxDist) return -1;
      rayN.x = (ox + dx * t) / c.r; rayN.z = (oz + dz * t) / c.r;
      return t;
    }
    const ox = x - c.x, oz = z - c.z;
    const lx = ox * c.c - oz * c.s, lz = ox * c.s + oz * c.c;
    const ldx = dx * c.c - dz * c.s, ldz = dx * c.s + dz * c.c;
    let t0 = 0, t1 = maxDist, axis = -1, sign = 0;
    if (Math.abs(ldx) < 1e-9) { if (lx < -c.hw || lx > c.hw) return -1; }
    else {
      let ta = (-c.hw - lx) / ldx, tb = (c.hw - lx) / ldx, sg = -1;
      if (ta > tb) { const q = ta; ta = tb; tb = q; sg = 1; }
      if (ta > t0) { t0 = ta; axis = 0; sign = sg; }
      if (tb < t1) t1 = tb;
      if (t0 > t1) return -1;
    }
    if (Math.abs(ldz) < 1e-9) { if (lz < -c.hd || lz > c.hd) return -1; }
    else {
      let ta = (-c.hd - lz) / ldz, tb = (c.hd - lz) / ldz, sg = -1;
      if (ta > tb) { const q = ta; ta = tb; tb = q; sg = 1; }
      if (ta > t0) { t0 = ta; axis = 1; sign = sg; }
      if (tb < t1) t1 = tb;
      if (t0 > t1) return -1;
    }
    if (axis < 0) { rayN.x = -dx; rayN.z = -dz; return 0; }
    const nx = axis === 0 ? sign : 0, nz = axis === 1 ? sign : 0;
    rayN.x = nx * c.c + nz * c.s; rayN.z = -nx * c.s + nz * c.c;
    return t0;
  }
  const rayN = { x: 0, z: 0 };

  /** Cast a ray on the ground plane. filter(collider) may reject colliders (e.g. low props). */
  function raycast(x, z, dx, dz, maxDist = 100, filter) {
    const len = Math.hypot(dx, dz);
    if (len < 1e-9) return null;
    dx /= len; dz /= len;
    stamp++;
    let best = null, bestT = maxDist;
    // DDA over hash cells
    let ix = Math.floor(x / CELL), iz = Math.floor(z / CELL);
    const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const tDX = Math.abs(dx) > 1e-9 ? CELL / Math.abs(dx) : Infinity, tDZ = Math.abs(dz) > 1e-9 ? CELL / Math.abs(dz) : Infinity;
    let tMX = Math.abs(dx) > 1e-9 ? ((dx > 0 ? (ix + 1) * CELL - x : x - ix * CELL)) / Math.abs(dx) : Infinity;
    let tMZ = Math.abs(dz) > 1e-9 ? ((dz > 0 ? (iz + 1) * CELL - z : z - iz * CELL)) / Math.abs(dz) : Infinity;
    let tEnter = 0;
    for (let guard = 0; guard < 400; guard++) {
      const arr = cells.get(key(ix, iz));
      if (arr) {
        for (let n = 0; n < arr.length; n++) {
          const c = arr[n];
          if (c._q === stamp) continue;
          c._q = stamp;
          if (filter && !filter(c)) continue;
          const t = rayVs(c, x, z, dx, dz, bestT);
          if (t >= 0 && t < bestT) { bestT = t; best = { dist: t, x: x + dx * t, z: z + dz * t, nx: rayN.x, nz: rayN.z, collider: c }; }
        }
      }
      if (tMX < tMZ) { tEnter = tMX; tMX += tDX; ix += stepX; } else { tEnter = tMZ; tMZ += tDZ; iz += stepZ; }
      if (tEnter > bestT) break;
    }
    return best;
  }

  const solidOnly = (c) => !c.soft && c.y1 > 1.2;
  function lineOfSight(ax, az, bx, bz, filter = solidOnly) {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
    if (d < 1e-6) return true;
    return raycast(ax, az, dx, dz, d, filter) === null;
  }

  return { add, addBox, addCircle, remove, queryCircle, queryBox, raycast, lineOfSight, resolveCircle, isFree, penetration, normal: nrm, all, cellSize: CELL };
}
