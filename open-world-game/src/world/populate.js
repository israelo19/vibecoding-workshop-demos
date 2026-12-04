// Marlow Bay — fills the layout with buildings, landmarks and street dressing.
// Pure placement: it records what goes where (and registers colliders / height patches / POIs); world.js turns the
// records into merged or instanced meshes.
import * as THREE from 'three';
import { KERB, SIDEWALK, HULL } from './layout.js';
import { PAL, roundedRect } from './ground.js';
import { parkingOffset } from './nav.js';
import { makeRandom, lerp, clamp } from '../core/util.js';

export const INST_CELL = 175;
// street furniture that is only worth drawing nearby: merged per cell (few draw calls) instead of instanced
const SMALL = new Set(['bench', 'trashcan', 'hydrant', 'mailbox', 'bike-rack', 'bollard', 'planter', 'bush', 'fence', 'cone', 'barrier', 'surfboard-rack', 'crate-stack', 'dumpster']);
const SOFT = new Set(['cone', 'trashcan', 'mailbox', 'barrier', 'parasol-set', 'bike-rack', 'surfboard-rack', 'sign-street', 'bench', 'hydrant', 'planter', 'bush', 'buoy']);
const BILLBOARDS = ["SUNNY'S FUEL · FILL UP, COOL DOWN", 'MARLOW FM 97.7', "MAMA TIDE'S · CATCH OF THE DAY", 'OKORO CABS · ON THE MINUTE', 'VISIT LANTERN POINT', 'TIDEWEAR · SALT-PROOF STYLE', 'FRESH COAT · ANY COLOUR YOU LIKE', 'MERCADO HALL · OPEN LATE'];

const DISTRICT = {
  downtown: { gap: [4, 8], setback: [0.5, 3], sides: true, backGap: 4 },
  oldtown: { gap: [0, 0.5], setback: [0, 0.4], sides: true, backGap: 8 },
  strand: { gap: [5, 9], setback: [1, 3], sides: false, backGap: 6 },
  docks: { gap: [7, 12], setback: [3, 7], sides: false, backGap: 10 },
  heights: { gap: [9, 13], setback: [6.5, 8], sides: false, backGap: 10 },
};

export function populate(ctx) {
  const { layout, M, colliders, decals, patches, heightAt, terrain } = ctx;
  const rng = makeRandom(20261), propRng = makeRandom(4242);
  const out = {
    statics: [], smallStatics: [], landmarks: [], instances: new Map(), buildings: [], pois: [], parkingSpots: [], paths: [],
    mapLandmarks: [], decks: [], counts: {},
  };
  const Y = 0.024;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const rotXZ = (lx, lz, rot) => [lx * Math.cos(rot) + lz * Math.sin(rot), -lx * Math.sin(rot) + lz * Math.cos(rot)];

  // ---------------------------------------------------------------- prop helpers
  const infoCache = new Map();
  function propInfo(kind) {
    if (infoCache.has(kind)) return infoCache.get(kind);
    let info = null;
    try { info = M.PROP_INFO ? M.PROP_INFO[kind] : null; } catch (e) { info = null; }
    if (!info) { const g = M.buildProp(kind, { seed: 1 }); info = { height: g.userData.height || 2, collider: g.userData.collider || null, ramp: g.userData.ramp }; }
    infoCache.set(kind, info);
    return info;
  }
  function propCollider(kind, x, z, rot, scale, y) {
    const info = propInfo(kind), col = info.collider;
    if (!col) return;
    const opts = { tag: 'prop', soft: SOFT.has(kind), y0: y - 0.5, y1: y + (info.height || 2) * scale, rot };
    if (col.r) colliders.addCircle(x, z, col.r * scale, opts); else if (col.w) colliders.addBox(x, z, col.w * scale, col.d * scale, opts);
  }
  /** queue a mass-placed prop: big kinds become InstancedMeshes, small street furniture is merged per map cell */
  function inst(kind, x, z, rot = 0, scale = 1, y = null, collide = true) {
    if (y === null) y = heightAt(x, z);
    if (SMALL.has(kind)) {
      const g = M.buildProp(kind, { seed: propRng.int(1, 99999) });
      g.position.set(x, y, z); g.rotation.y = rot; if (scale !== 1) g.scale.setScalar(scale);
      out.smallStatics.push(g);
      if (collide) propCollider(kind, x, z, rot, scale, y);
      out.counts[kind] = (out.counts[kind] || 0) + 1;
      return;
    }
    const key = `${kind}|${Math.floor(x / INST_CELL)}|${Math.floor(z / INST_CELL)}`;
    if (!out.instances.has(key)) out.instances.set(key, []);
    _q.setFromAxisAngle(UP, rot);
    out.instances.get(key).push(new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(scale, scale, scale)));
    if (collide) propCollider(kind, x, z, rot, scale, y);
    out.counts[kind] = (out.counts[kind] || 0) + 1;
  }
  /** build a one-off prop (merged into the static batch later) */
  function single(kind, x, z, rot = 0, opts = {}) {
    const y = opts.y !== undefined ? opts.y : heightAt(x, z);
    const g = M.buildProp(kind, { seed: rng.int(1, 99999), ...opts });
    g.position.set(x, y, z); g.rotation.y = rot;
    out.statics.push(g);
    if (opts.collide !== false) propCollider(kind, x, z, rot, 1, y);
    out.counts[kind] = (out.counts[kind] || 0) + 1;
    return g;
  }
  function building(style, x, z, rot, o = {}) {
    const g = M.buildBuilding(style, { width: o.width, depth: o.depth, floors: o.floors, seed: rng.int(1, 999999), signText: o.sign });
    const y = o.y !== undefined ? o.y : KERB;
    g.position.set(x, y, z); g.rotation.y = rot;
    const ud = g.userData || {};
    for (const c of ud.colliders || []) {
      const [ox, oz] = rotXZ(c.x || 0, c.z || 0, rot);
      colliders.addBox(x + ox, z + oz, c.w, c.d, { rot, y0: y - 1, y1: y + (c.h || ud.height || 8), tag: 'building' });
    }
    const dl = ud.door || { x: 0, z: (o.depth || 10) / 2 + 1 };
    const [dx, dz] = rotXZ(dl.x, dl.z, rot);
    const rec = { style, x, z, rot, width: ud.width || o.width, depth: ud.depth || o.depth, height: ud.height || 8, door: { x: x + dx, z: z + dz }, district: o.district || layout.districtAt(x, z), poi: o.poi || null, name: ud.name || null };
    // drive-in data from the buildings module, moved into world space
    // (heading = the way the building faces, out towards the street; a car nosing in faces heading + π)
    const toWorld = (lx, lz) => { const [wx, wz] = rotXZ(lx, lz, rot); return { x: x + wx, z: z + wz }; };
    if (ud.vehicleSpot) rec.vehicleSpot = { ...toWorld(ud.vehicleSpot.x, ud.vehicleSpot.z), heading: rot };
    if (Array.isArray(ud.bays)) rec.bays = ud.bays.map((b) => ({ ...toWorld(b.x, b.z), w: b.w, d: b.d, heading: rot }));
    if (ud.canopy) rec.canopy = { ...toWorld(ud.canopy.x, ud.canopy.z), w: ud.canopy.w, d: ud.canopy.d, clearance: ud.canopy.clearance, heading: rot };
    out.buildings.push(rec); out.statics.push(g);
    return rec;
  }
  function landmark(kind, x, z, rot = 0, opts = {}, y = null, label = null) {
    const g = M.buildLandmark(kind, opts);
    if (y === null) y = heightAt(x, z);
    g.position.set(x, y, z); g.rotation.y = rot;
    const ud = g.userData || {};
    for (const c of ud.colliders || []) {
      const [ox, oz] = rotXZ(c.x || 0, c.z || 0, rot);
      colliders.addBox(x + ox, z + oz, c.w, c.d, { rot, y0: y + (c.y || 0) - 1, y1: y + (c.y || 0) + (c.h || 20), tag: 'landmark' });
    }
    out.landmarks.push(g);
    if (label) out.mapLandmarks.push({ x, z, kind, label });
    return g;
  }
  const poi = (id, kind, x, z, heading, label, extra = {}) => { const p = { id, kind, x, z, heading, label, ...extra }; out.pois.push(p); return p; };
  /** flat walkable/drivable platform: registers a height patch (and optionally draws a slab) */
  function flatPatch(x0, z0, x1, z1, y) { patches.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, c: 1, s: 0, hw: (x1 - x0) / 2, hl: (z1 - z0) / 2, y0: y, y1: y }); }
  function rampPatch(x, z, rot, w, l, ya, yb) { patches.push({ x, z, c: Math.cos(rot), s: Math.sin(rot), hw: w / 2, hl: l / 2, y0: ya, y1: yb }); }

  // ---------------------------------------------------------------- city blocks
  function fillBlock(b) {
    const P = DISTRICT[b.district] || DISTRICT.downtown;
    const inset = SIDEWALK + 0.6;
    const bx0 = b.x0 + inset, bx1 = b.x1 - inset, bz0 = b.z0 + inset, bz1 = b.z1 - inset;
    const D = bz1 - bz0;
    const depthMax = D / 2 - P.backGap / 2;
    const used = { n: 0, s: 0 };
    const placed = [];

    function place(side, along, w, d, floors, style, p) {
      const setback = p ? (p.setback !== undefined ? p.setback : 1.5) : rng.range(P.setback[0], P.setback[1]);
      let x, z, rot;
      if (side === 's') { x = along; z = bz1 - setback - d / 2; rot = 0; }
      else if (side === 'n') { x = along; z = bz0 + setback + d / 2; rot = Math.PI; }
      else if (side === 'e') { z = along; x = bx1 - setback - d / 2; rot = Math.PI / 2; }
      else { z = along; x = bx0 + setback + d / 2; rot = -Math.PI / 2; }
      const rec = building(style, x, z, rot, { width: w, depth: d, floors, sign: p ? p.sign : undefined, district: b.district, poi: p ? p.id : null });
      rec.block = b.id; rec.side = side; rec.setback = setback;
      placed.push(rec);
      if (side === 'n' || side === 's') used[side] = Math.max(used[side], setback + d);
      if (p) {
        const heading = rot;
        const pp = poi(p.id, p.kind, rec.door.x, rec.door.z, heading, p.label, { building: rec, vehicleSpot: rec.vehicleSpot || null, bays: rec.bays || null, canopy: rec.canopy || null });
        out.mapLandmarks.push({ x: rec.x, z: rec.z, kind: p.kind, label: p.label });
        rec.poiRef = pp;
      }
      return rec;
    }

    function fillInterval(side, i0, i1, dMax) {
      const items = [];
      let cursor = i0, lastGap = 0;
      for (let guard = 0; guard < 24; guard++) {
        const remaining = i1 - cursor;
        let sug = null;
        for (let k = 0; k < 4 && !sug; k++) { const s = M.suggestBuilding(b.district, rng); if (s.width[0] <= remaining && s.depth[0] <= dMax + 2) sug = s; }
        if (!sug) break;
        let w = clamp(rng.range(sug.width[0], sug.width[1]), sug.width[0], remaining);
        if (remaining - w < Math.max(7, sug.width[0] * 0.7) && remaining <= sug.width[1] * 1.25) w = remaining;
        const d = clamp(rng.range(sug.depth[0], sug.depth[1]), Math.min(sug.depth[0], dMax), dMax);
        const floors = rng.int(sug.floors[0], sug.floors[1]);
        items.push({ at: cursor + w / 2, w, d, floors, style: sug.style });
        lastGap = rng.range(P.gap[0], P.gap[1]);
        cursor += w + lastGap;
      }
      const slack = Math.max(0, i1 - (cursor - lastGap));
      const spread = items.length > 1 ? slack / (items.length + 1) : slack / 2;
      items.forEach((it, i) => place(side, it.at + spread * (items.length > 1 ? i + 1 : 1), it.w, it.d, it.floors, it.style, null));
    }

    function row(side, a0, a1, dMax) {
      let intervals = [[a0, a1]];
      for (const p of b.pois.filter((q) => q.side === side)) {
        const w = Math.min(p.width, a1 - a0 - 2);
        const c = lerp(a0 + w / 2 + 1, a1 - w / 2 - 1, p.at);
        place(side, c, w, Math.min(p.depth, dMax + 4), p.floors, p.style, p);
        const next = [];
        for (const [i0, i1] of intervals) {
          const cut0 = c - w / 2 - 3, cut1 = c + w / 2 + 3;
          if (cut1 <= i0 || cut0 >= i1) { next.push([i0, i1]); continue; }
          if (cut0 - i0 > 6) next.push([i0, cut0]);
          if (i1 - cut1 > 6) next.push([cut1, i1]);
        }
        intervals = next;
      }
      for (const [i0, i1] of intervals) fillInterval(side, i0, i1, dMax);
    }

    row('s', bx0, bx1, depthMax);
    row('n', bx0, bx1, depthMax);
    const z0 = bz0 + Math.max(used.n, 6) + 2.5, z1 = bz1 - Math.max(used.s, 6) - 2.5;
    const hasSidePoi = b.pois.some((q) => q.side === 'e' || q.side === 'w');
    if ((P.sides || hasSidePoi) && z1 - z0 >= 12) {
      const dSide = Math.min(18, (bx1 - bx0) / 2 - 6);
      if (P.sides || b.pois.some((q) => q.side === 'e')) row('e', z0, z1, dSide);
      if (P.sides || b.pois.some((q) => q.side === 'w')) row('w', z0, z1, dSide);
    }

    // district dressing inside the block
    if (b.district === 'heights') {
      const mid = (b.z0 + b.z1) / 2;
      for (let x = bx0 + 1.5; x < bx1; x += 3) inst('fence', x, mid, 0, 1, KERB);
      for (const h of placed) {
        if (h.side !== 'n' && h.side !== 's') continue;
        const dir = h.side === 's' ? 1 : -1, front = h.z + dir * h.depth / 2, kerbZ = h.side === 's' ? b.z1 - SIDEWALK : b.z0 + SIDEWALK;
        const dx = h.x + (rng.chance(0.5) ? 1 : -1) * (h.width / 2 + 2.4);
        if (dx > bx0 + 2 && dx < bx1 - 2 && !h.poi) {
          decals.rect(dx - 1.6, Math.min(front, kerbZ) - (dir < 0 ? 0 : 0), dx + 1.6, Math.max(front, kerbZ), KERB + Y, PAL.pavement);
          out.parkingSpots.push({ x: dx, z: (front + kerbZ) / 2 - dir * 0.6, heading: dir > 0 ? Math.PI : 0, kind: 'driveway', district: 'heights' });
        }
        decals.rect(h.x - 0.7, Math.min(front, kerbZ), h.x + 0.7, Math.max(front, kerbZ), KERB + Y, PAL.path);
        const tx = h.x - (dx > h.x ? 1 : -1) * (h.width / 2 + 1.5), tz = front + dir * rng.range(2.5, 5);
        if (tx > bx0 + 1 && tx < bx1 - 1) inst(rng.pick(['palm', 'tree-round', 'tree-flame', 'palm']), tx, tz, rng.range(0, 6.28), rng.range(0.85, 1.1), KERB);
        inst('bush', h.x + rng.range(-3, 3), front + dir * 1.0, rng.range(0, 6.28), rng.range(0.8, 1.1), KERB);
        if (rng.chance(0.6)) inst('mailbox', h.x + 2.2, kerbZ - dir * 0.4, h.rot, 1, KERB);
        // side fence back to the lot line
        const fx = h.x + h.width / 2 + rng.range(3.5, 5);
        if (fx < bx1 - 1) for (let z = h.z - dir * 1; dir > 0 ? z > mid + 1.5 : z < mid - 1.5; z -= dir * 3) inst('fence', fx, z, Math.PI / 2, 1, KERB);
      }
    } else if (b.district === 'docks') {
      // yard: container rows behind the warehouses
      const zc = (z0 + z1) / 2;
      if (z1 - z0 > 16) {
        for (let x = bx0 + 6; x < bx1 - 6; x += 3.2) {
          if (rng.chance(0.3)) continue;
          const lvl = rng.int(1, 3), sc = 1;
          for (let k = 0; k < lvl; k++) inst('container', x, zc + rng.range(-0.3, 0.3), 0, sc, KERB + k * (propInfo('container').height || 2.6), k === 0);
          if (rng.chance(0.25)) x += 4;
        }
        if (rng.chance(0.7)) inst('dumpster', bx0 + 3, zc + 9, Math.PI / 2, 1, KERB);
        if (rng.chance(0.7)) inst('crate-stack', bx1 - 4, zc - 8, rng.range(0, 6), 1, KERB);
      }
    } else if (b.district === 'downtown' || b.district === 'strand') {
      // pocket greenery in the back court
      const zc = (z0 + z1) / 2, xc = (bx0 + bx1) / 2;
      if (z1 - z0 > 5 && colliders.isFree(xc, zc, 3)) {
        for (let i = 0; i < 3; i++) { const x = xc + (i - 1) * rng.range(9, 14), z = zc + rng.range(-1, 1); if (colliders.isFree(x, z, 2.2)) inst(b.district === 'strand' ? 'palm' : 'tree-round', x, z, rng.range(0, 6.28), rng.range(0.9, 1.15), KERB); }
        if (rng.chance(0.5) && colliders.isFree(xc + 20, zc, 2)) inst('dumpster', xc + 20, zc, 0, 1, KERB);
      }
    } else if (b.district === 'oldtown') {
      const zc = (z0 + z1) / 2, xc = (bx0 + bx1) / 2;
      if (colliders.isFree(xc, zc, 3)) { inst('tree-flame', xc, zc, rng.range(0, 6.28), rng.range(0.95, 1.2), KERB); if (colliders.isFree(xc + 5, zc + 3, 1.2)) inst('bench', xc + 4, zc + 3, rng.range(0, 6.28), 1, KERB); }
    }
  }

  // ---------------------------------------------------------------- special blocks
  function fillPark(b) {
    const cx = b.x, cz = b.z;
    const pathW = 3.4;
    const loop = roundedRect(b.x0 + 16, b.z0 + 16, b.x1 - 16, b.z1 - 16, 22, 5);
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i], c = loop[(i + 1) % loop.length], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz);
      decals.strip((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, dx / l, dz / l, l + 1.2, pathW, KERB + Y, PAL.path);
    }
    decals.rect(cx - pathW / 2, b.z0 + SIDEWALK, cx + pathW / 2, b.z1 - SIDEWALK, KERB + Y, PAL.path);
    decals.rect(b.x0 + SIDEWALK, cz - 46 - pathW / 2, b.x1 - SIDEWALK, cz - 46 + pathW / 2, KERB + Y, PAL.path);
    decals.rect(b.x0 + SIDEWALK, cz + 62 - pathW / 2, b.x1 - SIDEWALK, cz + 62 + pathW / 2, KERB + Y, PAL.path);
    // pond
    const pond = { x: cx - 36, z: cz + 14, rx: 27, rz: 36 };
    const pts = [], rim = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, wob = 1 + 0.09 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5);
      pts.push([pond.x + Math.cos(a) * pond.rx * wob, pond.z + Math.sin(a) * pond.rz * wob]);
      rim.push([pond.x + Math.cos(a) * (pond.rx * wob + 1.6), pond.z + Math.sin(a) * (pond.rz * wob + 1.6)]);
    }
    decals.poly(rim, KERB + Y, PAL.sand);
    out.pond = { ...pond, pts, y: KERB + Y * 2 };
    const inPond = (x, z, pad = 3) => ((x - pond.x) / (pond.rx + pad)) ** 2 + ((z - pond.z) / (pond.rz + pad)) ** 2 < 1.1;
    const onPath = (x, z) => Math.abs(x - cx) < 4 || Math.abs(z - (cz - 46)) < 4 || Math.abs(z - (cz + 62)) < 4 ||
      (Math.abs(Math.abs(x - cx) - (b.w / 2 - 16)) < 4) || (Math.abs(Math.abs(z - cz) - (b.d / 2 - 16)) < 4);
    // central circle with fountain, bandstand to the north
    const circ = []; for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; circ.push([cx + Math.cos(a) * 11, cz - 46 + Math.sin(a) * 11]); }
    decals.poly(circ, KERB + Y, PAL.path);
    single('fountain', cx, cz - 46, 0, { y: KERB });
    landmark('bandstand', cx + 38, cz - 92, 0, {}, KERB, 'Greenfield Bandstand');
    decals.rect(cx + 28, cz - 102, cx + 48, cz - 82, KERB + Y, PAL.path);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; inst('bench', cx + Math.cos(a) * 9.3, cz - 46 + Math.sin(a) * 9.3, Math.atan2(-Math.cos(a), -Math.sin(a)), 1, KERB); }
    single('kiosk', cx + 9, cz + 62 + 6, Math.PI, { y: KERB });
    single('food-cart', cx - 8, cz + 62 - 5.5, 0, { y: KERB });
    inst('bike-rack', cx + 6, b.z1 - SIDEWALK - 2.5, 0, 1, KERB);
    // lamps and benches along the promenade
    for (let z = b.z0 + 14; z < b.z1 - 10; z += 24) {
      if (Math.abs(z - (cz - 46)) < 14) continue;
      inst('streetlamp', cx - 2.6, z, Math.PI / 2, 1, KERB); inst('streetlamp', cx + 2.6, z + 12, -Math.PI / 2, 1, KERB);
      if (rng.chance(0.6)) inst('bench', cx + 2.9, z + 5, -Math.PI / 2, 1, KERB);
      if (rng.chance(0.4)) inst('trashcan', cx - 2.6, z + 7, 0, 1, KERB);
    }
    // trees
    let n = 0;
    for (let guard = 0; guard < 900 && n < 120; guard++) {
      const x = rng.range(b.x0 + 6, b.x1 - 6), z = rng.range(b.z0 + 6, b.z1 - 6);
      if (inPond(x, z) || onPath(x, z) || Math.hypot(x - cx, z - (cz - 46)) < 15 || Math.hypot(x - (cx + 38), z - (cz - 92)) < 13) continue;
      if (!colliders.isFree(x, z, 2.6)) continue;
      // keep a sunny lawn free in the south-east
      if (x > cx + 12 && x < b.x1 - 22 && z > cz - 28 && z < cz + 48) continue;
      const kind = rng.pick(['tree-round', 'tree-round', 'tree-round', 'tree-flame', 'palm']);
      inst(kind, x, z, rng.range(0, 6.28), rng.range(0.9, 1.35), KERB); n++;
    }
    for (let i = 0; i < 46; i++) {
      const x = rng.range(b.x0 + 5, b.x1 - 5), z = rng.range(b.z0 + 5, b.z1 - 5);
      if (inPond(x, z, 0.5) || onPath(x, z) || !colliders.isFree(x, z, 1.5)) continue;
      inst('bush', x, z, rng.range(0, 6.28), rng.range(0.8, 1.3), KERB);
    }
    // stunt ramp on the open lawn
    stuntRamp(cx + 42, cz + 30, Math.PI, KERB);
    out.paths.push({ points: loop.map((p) => [p[0], p[1]]), loop: true, district: 'park', kind: 'path' });
    out.paths.push({ points: [[cx, b.z0 + 4], [cx, cz - 46], [cx, cz + 62], [cx, b.z1 - 4]], district: 'park', kind: 'path' });
    out.mapLandmarks.push({ x: cx, z: cz, kind: 'park', label: 'Greenfield Park' });
    poi('park', 'poi', cx, cz - 46, 0, 'Greenfield Park fountain');
  }

  function fillPlaza(b) {
    const cx = b.x, cz = b.z;
    // paving: soft chequer of big tiles, a terracotta border band and a ring round the statue
    const T = 6.5, nx = Math.floor((b.w - 16) / T), nz = Math.floor((b.d - 16) / T);
    const ox = cx - (nx * T) / 2, oz = cz - (nz * T) / 2;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if ((i + j) % 2 === 0) decals.rect(ox + i * T, oz + j * T, ox + (i + 1) * T, oz + (j + 1) * T, KERB + Y, 0xdcc79f);
    const band = (x0, z0, x1, z1) => decals.rect(x0, z0, x1, z1, KERB + Y * 1.5, PAL.red);
    band(ox - 1.6, oz - 1.6, ox + nx * T + 1.6, oz - 0.9); band(ox - 1.6, oz + nz * T + 0.9, ox + nx * T + 1.6, oz + nz * T + 1.6);
    band(ox - 1.6, oz - 0.9, ox - 0.9, oz + nz * T + 0.9); band(ox + nx * T + 0.9, oz - 0.9, ox + nx * T + 1.6, oz + nz * T + 0.9);
    const ringPts = (r) => { const o = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; o.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } return o; };
    decals.poly(ringPts(11.5), KERB + Y * 2, PAL.red); decals.poly(ringPts(10.6), KERB + Y * 2.5, PAL.plaza);
    landmark('plaza-statue', cx, cz, 0, {}, KERB, 'Plaza Mercado');
    landmark('clock-tower', cx, b.z0 + 13, 0, {}, KERB, 'Old Town Clock');
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      inst('tree-flame', cx + sx * 34, cz + sz * 26, rng.range(0, 6.28), 1.15, KERB);
      inst('planter', cx + sx * 34, cz + sz * 19, 0, 1, KERB);
      inst('streetlamp', cx + sx * 24, cz + sz * 31, sz > 0 ? Math.PI : 0, 1, KERB);
      inst('bench', cx + sx * 13, cz + sz * 12, Math.atan2(-sx, -sz), 1, KERB);
    }
    for (let i = -1; i <= 1; i++) { single('parasol-set', b.x0 + 12, cz + i * 15, Math.PI / 2, { y: KERB }); single('parasol-set', b.x1 - 12, cz + i * 15 + 4, -Math.PI / 2, { y: KERB }); }
    single('kiosk', cx - 22, b.z1 - 11, 0, { y: KERB });
    single('food-cart', cx - 2, b.z1 - 9, 0, { y: KERB });
    single('fountain', cx + 27, cz + 19, 0, { y: KERB });
    inst('bike-rack', cx + 30, b.z0 + 8, 0, 1, KERB);
    for (let x = b.x0 + 8; x < b.x1 - 6; x += 6) { inst('bollard', x, b.z1 - 1.2, 0, 1, KERB); inst('bollard', x, b.z0 + 1.2, 0, 1, KERB); }
    out.paths.push({ points: [[b.x0 + 4, b.z0 + 4], [cx, cz + 8], [b.x1 - 4, b.z1 - 4]], district: 'oldtown', kind: 'plaza' });
    out.paths.push({ points: [[b.x1 - 4, b.z0 + 4], [cx + 8, cz], [b.x0 + 4, b.z1 - 4]], district: 'oldtown', kind: 'plaza' });
  }

  function stuntRamp(x, z, rot, baseY) {
    const g = single('ramp', x, z, rot, { y: baseY, collide: false });
    const r = (g.userData && g.userData.ramp) || propInfo('ramp').ramp || { w: 4, l: 8, h: 1.4 };
    rampPatch(x, z, rot, r.w, r.l, baseY, baseY + r.h);
    // back face is a wall so the tall end cannot be driven into
    const [bx, bz] = rotXZ(0, r.l / 2 + 0.15, rot);
    const wall = colliders.addBox(x + bx, z + bz, r.w, 0.3, { rot, y0: baseY - 0.5, y1: baseY + r.h - 0.25, tag: 'prop' });
    wall.oneWay = { x: Math.sin(rot), z: Math.cos(rot) };      // only blocks things coming at the tall end from outside
    out.ramps = out.ramps || []; out.ramps.push({ x, z, heading: rot, ...r });
    poi(`ramp-${out.ramps.length}`, 'stunt', x, z, rot, 'Stunt ramp');
  }

  // ---------------------------------------------------------------- run
  for (const b of layout.blocks) {
    if (b.kind === 'park') fillPark(b);
    else if (b.kind === 'plaza') fillPlaza(b);
    else if (b.kind === 'city') fillBlock(b);
  }

  // ---------------------------------------------------------------- boardwalk, beach, pier, funfair
  {
    const b = layout.boardwalk;
    const PIER_X = 22, PIER_LEN = 150, PIER_Y = 1.5, RAMP = 13;
    // pier (sunk so its deck sits a comfortable height above the water) + access ramp
    const pier = M.buildLandmark('pier', { length: PIER_LEN, width: 9, deckY: PIER_Y });
    const deck = (pier.userData && pier.userData.deck) || { y: PIER_Y, w: 9, l: PIER_LEN };
    const pz0 = b.z1 + RAMP, pzc = pz0 + deck.l / 2, lift = PIER_Y - deck.y;
    pier.position.set(PIER_X, lift, pzc);
    out.landmarks.push(pier);
    // the pier's own railings / arch / kiosk stand on the deck: nothing below deck level is blocked
    for (const c of (pier.userData && pier.userData.colliders) || []) colliders.addBox(PIER_X + (c.x || 0), pzc + (c.z || 0), c.w, c.d, { y0: PIER_Y - 0.7, y1: lift + (c.h || PIER_Y + 1.2), tag: 'landmark' });
    flatPatch(PIER_X - deck.w / 2 - 0.3, pz0, PIER_X + deck.w / 2 + 0.3, pz0 + deck.l, PIER_Y);
    rampPatch(PIER_X, b.z1 + RAMP / 2, 0, deck.w + 0.6, RAMP, KERB, PIER_Y);
    out.decks.push({ kind: 'ramp', x: PIER_X, z0: b.z1, z1: pz0, w: deck.w + 0.6, y0: KERB, y1: PIER_Y, color: PAL.planksDark, rail: true });
    for (const sd of [-1, 1]) colliders.addBox(PIER_X + sd * (deck.w / 2 + 0.35), b.z1 + RAMP / 2, 0.3, RAMP, { y0: -1, y1: PIER_Y + 1.0, tag: 'wall' });
    out.pier = { x: PIER_X, z0: pz0, z1: pz0 + deck.l, w: deck.w, y: PIER_Y };
    out.mapLandmarks.push({ x: PIER_X, z: pzc, kind: 'pier', label: 'Marlow Pier' });
    poi('pier', 'poi', PIER_X, pz0 + deck.l - 8, 0, 'End of Marlow Pier');
    out.paths.push({ points: [[PIER_X, b.z1 - 3, KERB], [PIER_X, pz0, PIER_Y], [PIER_X, pz0 + deck.l * 0.5, PIER_Y], [PIER_X, pz0 + deck.l - 4, PIER_Y]], district: 'strand', kind: 'pier' });

    // funfair deck with the ferris wheel
    const fx0 = 78, fx1 = 152, fz1 = 322;
    out.decks.push({ kind: 'slab', x0: fx0, z0: b.z1, x1: fx1, z1: fz1, y: KERB, color: PAL.planks });
    flatPatch(fx0, b.z1 - 0.5, fx1, fz1, KERB);
    landmark('ferris-wheel', (fx0 + fx1) / 2, 307, 0, {}, KERB, 'The Marlow Eye');
    poi('ferris', 'poi', (fx0 + fx1) / 2, 296, Math.PI, 'The Marlow Eye');
    single('kiosk', fx0 + 6, 300, Math.PI, { y: KERB });
    single('food-cart', fx1 - 6, 299, Math.PI, { y: KERB });
    for (let x = fx0 + 3; x <= fx1 - 3; x += 7.1) inst('bollard', x, fz1 - 0.6, 0, 1, KERB);
    // beach bars
    for (const [x, id, label, sign] of [[-176, 'beachbar', 'The Salty Gull', 'THE SALTY GULL'], [262, 'beachbar-east', 'Driftwood Bar', 'DRIFTWOOD']]) {
      const rec = building('beach-bar', x, 277, 0, { width: 18, depth: 13, floors: 1, sign, district: 'strand', poi: id });
      poi(id, 'beach-bar', rec.door.x, rec.door.z, 0, label, { building: rec });
      out.mapLandmarks.push({ x, z: 277, kind: 'beach-bar', label });
      single('parasol-set', x - 15, 283, 0, { y: KERB }); single('parasol-set', x + 15, 282, 0.4, { y: KERB });
    }
    // promenade furniture
    for (let x = b.x0 + 10; x < b.x1 - 8; x += 13.5) {
      if (Math.abs(x - PIER_X) < 9) continue;
      inst('palm', x, b.z0 + 4.4, rng.range(0, 6.28), rng.range(0.95, 1.2), KERB);
      const free = (px, pz, r = 1.6) => colliders.isFree(px, pz, r) && !(px > fx0 - 2 && px < fx1 + 2 && pz > 286);
      if (rng.chance(0.55) && free(x + 5, b.z1 - 2.2)) inst('bench', x + 5, b.z1 - 2.2, 0, 1, KERB);
      if (rng.chance(0.2) && free(x + 8, b.z1 - 5)) inst('trashcan', x + 8, b.z1 - 5, 0, 1, KERB);
      if (rng.chance(0.13) && free(x + 3, 276, 3.5)) single('parasol-set', x + 3, 276, rng.range(0, 6.28), { y: KERB });
      if (rng.chance(0.08) && free(x - 3, 280, 2)) inst('surfboard-rack', x - 3, 281, 0, 1, KERB);
      if (rng.chance(0.07) && free(x + 2, 272, 2)) inst('bike-rack', x + 2, 271, 0, 1, KERB);
    }
    // sand: parasols, towers, boats
    for (const x of [-300, -70, 215, 395]) { landmark('lifeguard-tower', x, 318, 0, {}, null, null); }
    for (let i = 0; i < 26; i++) {
      const x = rng.range(-455, 455), z = rng.range(297, 326);
      if (Math.abs(x - PIER_X) < 10 || (x > fx0 - 6 && x < fx1 + 6) || Math.abs(x + 480) < 14 || !colliders.isFree(x, z, 3.5)) continue;
      single('parasol-set', x, z, rng.range(0, 6.28));
    }
    for (const [x, z, r] of [[-410, 322, 0.5], [-398, 327, 0.9], [340, 325, 2.2], [352, 329, 2.6]]) inst('boat-small', x, z, r, 1, heightAt(x, z) + 0.25, false);
    for (const [x, z, r] of [[-120, 420, 0.4], [150, 455, 2.1], [330, 410, 1.2], [-300, 470, 3]]) inst('sailboat', x, z, r, 1, ctx.seaLevel, false);
    for (const [x, z] of [[-200, 385], [-60, 392], [95, 388], [260, 384], [400, 380], [-340, 388]]) inst('buoy', x, z, 0, 1, ctx.seaLevel, false);
    stuntRamp(-330, 306, Math.PI / 2, heightAt(-330, 306) - 0.05);
    poi('race-start', 'race-start', -300, 256.3, Math.PI / 2, 'Boardwalk Sprint start line');
    out.mapLandmarks.push({ x: 0, z: 310, kind: 'beach', label: 'Marlow Beach' });
  }

  // ---------------------------------------------------------------- the quay
  {
    const a = layout.apron;
    for (const z of [-430, -230, -20]) landmark('harbor-crane', a.x1 - 20, z, Math.PI / 2, {}, KERB, null);
    out.mapLandmarks.push({ x: a.x1 - 20, z: -230, kind: 'harbor-crane', label: 'Marlow Quay' });
    landmark('cargo-ship', a.x1 + 13, -235, 0, {}, ctx.seaLevel, 'MV Saffron Tide');
    landmark('water-tower', 410, -290 + 28, 0, {}, KERB, null);
    poi('dock', 'dock', a.x0 + 14, 40, -Math.PI / 2, 'Berth 3 loading bay');
    poi('dock-north', 'dock', a.x0 + 14, -330, -Math.PI / 2, 'Berth 1 loading bay');
    const ch = propInfo('container').height || 2.6;
    // container stacks in tidy rows, leaving a drive lane next to the road and along the quay edge
    for (let z = a.z0 + 18; z < a.z1 - 60; z += 9) {
      if ([-430, -230, -20].some((cz) => Math.abs(z - cz) < 16) || Math.abs(z - 40) < 14 || Math.abs(z + 330) < 14) continue;
      if (rng.chance(0.22)) continue;
      for (const x of [a.x0 + 21, a.x0 + 24.2, a.x0 + 31, a.x0 + 34.2]) {
        if (rng.chance(x > a.x0 + 28 ? 0.45 : 0.2)) continue;
        const lvl = rng.int(1, 3);
        for (let k = 0; k < lvl; k++) inst('container', x, z, 0, 1, KERB + k * ch, k === 0);
      }
    }
    for (let z = a.z0 + 8; z < a.z1 - 4; z += 14) inst('bollard', a.x1 - 2.2, z, 0, 1, KERB);
    for (let i = 0; i < 18; i++) { const z = rng.range(a.z0 + 20, a.z1 - 70), x = a.x0 + rng.range(38, 46); if (colliders.isFree(x, z, 2.5)) inst(rng.pick(['crate-stack', 'crate-stack', 'barrier', 'cone']), x, z, rng.range(0, 6.28), 1, KERB); }
    // stunt ramp: a long run-up down the quay, launching south over a line of containers
    stuntRamp(a.x0 + 9, 196, 0, KERB);
    for (const x of [a.x0 + 5.5, a.x0 + 9, a.x0 + 12.5]) inst('cone', x, 180, 0, 1, KERB);
    inst('container', a.x0 + 9, 214, Math.PI / 2, 1, KERB);
    for (const [x, z, r] of [[560, 150, 0.3], [574, 236, 1.9], [556, -520, 2.4]]) inst('boat-small', x, z, r, 1, ctx.seaLevel, false);
  }

  // ---------------------------------------------------------------- Lantern Point + bridge + Corniche
  {
    const BR = layout.bridge, PT = layout.point;
    const DECK_Y = 3.4, len = BR.z1 - BR.z0;
    const bridge = M.buildLandmark('bridge', { length: len, width: BR.width, deckY: DECK_Y });
    const deck = (bridge.userData && bridge.userData.deck) || { y: DECK_Y, w: BR.width, l: len };
    const lift = DECK_Y - deck.y, bzc = (BR.z0 + BR.z1) / 2;
    bridge.position.set(BR.x, lift, bzc);
    out.landmarks.push(bridge);
    for (const c of (bridge.userData && bridge.userData.colliders) || []) {
      const rail = c.d > len * 0.8;
      colliders.addBox(BR.x + (c.x || 0), bzc + (c.z || 0), c.w, c.d, { y0: rail ? DECK_Y - 0.8 : -6, y1: lift + (c.h || DECK_Y + 1.4), tag: 'landmark' });
    }
    const dw = deck.w + 2;                                     // road plus the kerb walk either side
    flatPatch(BR.x - dw / 2, BR.z0, BR.x + dw / 2, BR.z1, DECK_Y);
    const R0 = [HULL.z1 + 4, BR.z0], R1 = [BR.z1, PT.turnZ - 13];
    rampPatch(BR.x, (R0[0] + R0[1]) / 2, 0, dw, R0[1] - R0[0], 0, DECK_Y);
    rampPatch(BR.x, (R1[0] + R1[1]) / 2, 0, dw, R1[1] - R1[0], DECK_Y, 0);
    out.decks.push({ kind: 'road-ramp', x: BR.x, z0: R0[0], z1: R0[1], w: dw, y0: 0, y1: DECK_Y });
    out.decks.push({ kind: 'road-ramp', x: BR.x, z0: R1[0], z1: R1[1], w: dw, y0: DECK_Y, y1: 0 });
    for (const sd of [-1, 1]) for (const [za, zb] of [R0, R1]) colliders.addBox(BR.x + sd * (dw / 2 + 0.18), (za + zb) / 2, 0.35, zb - za, { y0: -1, y1: DECK_Y + 1.1, tag: 'wall' });
    out.bridge = { x: BR.x, z0: BR.z0, z1: BR.z1, w: dw, y: DECK_Y, ramps: [R0, R1] };
    out.mapLandmarks.push({ x: BR.x, z: bzc, kind: 'bridge', label: 'Lantern Bridge' });
    landmark('lighthouse', PT.x, PT.z + 22, 0, {}, null, 'Lantern Point Light');
    poi('lighthouse', 'poi', PT.x, PT.turnZ + 3, 0, 'Lantern Point');
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; if (Math.sin(a) < -0.75) continue; inst('bollard', PT.x + Math.cos(a) * (PT.turnR + 1.2), PT.turnZ + 3 + Math.sin(a) * (PT.turnR + 1.2), 0, 1, null); }
    inst('bush', PT.x - 0.8, PT.turnZ + 3.4, 0, 1.2, KERB); inst('bush', PT.x + 1.1, PT.turnZ + 2.4, 2, 0.9, KERB); inst('planter', PT.x + 0.2, PT.turnZ + 4.9, 0, 1, KERB);
    for (let i = 0; i < 34; i++) {
      const a = rng.range(0, Math.PI * 2), r = rng.range(20, PT.r - 12), x = PT.x + Math.cos(a) * r, z = PT.z + Math.sin(a) * r;
      if (Math.abs(x - PT.x) < 9 && z < PT.turnZ + 20) continue;
      if (Math.hypot(x - PT.x, z - (PT.turnZ + 3)) < PT.turnR + 4 || !colliders.isFree(x, z, 3) || heightAt(x, z) < 0) continue;
      inst(rng.pick(['palm', 'palm-tall', 'bush', 'bush', 'tree-flame']), x, z, rng.range(0, 6.28), rng.range(0.85, 1.25), null);
    }
    for (const sx of [-1, 1]) { inst('bench', PT.x + sx * 22, PT.z + 34, Math.PI * (sx > 0 ? 0.25 : -0.25), 1, null); inst('streetlamp', PT.x + sx * (PT.turnR + 2.5), PT.turnZ + 3, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 1, null); }

    // Corniche: palms inside the bend, white bollards and lamps on the sea side, a viewpoint at the apex
    const cs = ctx.corSamples;
    for (let i = 3; i < cs.length - 3; i++) {
      const s = cs[i];
      const inner = (off) => [s.x + s.rx * (s.half + off), s.z + s.rz * (s.half + off)];
      const outer = (off) => [s.x - s.rx * (s.half + off), s.z - s.rz * (s.half + off)];
      const [bx, bz] = outer(0.9); inst('bollard', bx, bz, 0, 1, KERB);
      if (i % 2 === 0) { const [px, pz] = inner(4.5); if (px < HULL.x0 - 3) inst(i % 4 === 0 ? 'palm-tall' : 'palm', px, pz, rng.range(0, 6.28), rng.range(0.95, 1.2), null); }
      if (i % 4 === 1) { const [lx, lz] = outer(0.95); inst('streetlamp', lx, lz, Math.atan2(s.rx, s.rz), 1, KERB); }
    }
    const EL = layout.ellipse;
    landmark('radio-tower', EL.cx - 62, EL.cz + 6, 0, {}, null, 'Marlow FM mast');
    single('billboard', EL.cx - 96, EL.cz - 70, Math.PI / 2 + 0.5, { text: BILLBOARDS[4] });
    for (let i = 0; i < 70; i++) {
      const a = rng.range(Math.PI * 0.55, Math.PI * 1.45), r = rng.range(0.1, 0.86);
      const x = EL.cx + Math.cos(a) * EL.a * r, z = EL.cz + Math.sin(a) * EL.b * r;
      if (x > HULL.x0 - 5 || !colliders.isFree(x, z, 3) || heightAt(x, z) < 0.05) continue;
      inst(rng.pick(['palm', 'palm', 'bush', 'bush', 'tree-round', 'tree-flame', 'palm-tall']), x, z, rng.range(0, 6.28), rng.range(0.85, 1.3), null);
    }
    // viewpoint lay-by benches just inside the apex
    for (const dz of [-8, 0, 8]) inst('bench', EL.cx - EL.a + 12, EL.cz + dz, -Math.PI / 2, 1, null);
    poi('viewpoint', 'poi', EL.cx - EL.a + 9, EL.cz, -Math.PI / 2, 'Corniche viewpoint');
    out.mapLandmarks.push({ x: EL.cx - EL.a * 0.55, z: EL.cz, kind: 'radio-tower', label: 'Corniche Headland' });
  }

  // ---------------------------------------------------------------- green verge along the north and west shores
  for (let i = 0; i < 150; i++) {
    const north = rng.chance(0.7);
    const x = north ? rng.range(-520, 500) : rng.range(-524, -494), z = north ? rng.range(-600, -574) : rng.range(-590, -215);
    if (terrain.landDist(x, z) < 9 || !colliders.isFree(x, z, 2.5)) continue;
    inst(rng.pick(['palm', 'palm', 'bush', 'palm-tall', 'bush', 'tree-round']), x, z, rng.range(0, 6.28), rng.range(0.85, 1.25), null);
  }

  // ---------------------------------------------------------------- street dressing + parking
  const { nodes, segments } = layout;
  const junction = (n) => n.kind === '4way' || n.kind === 't';
  const treeFor = (district, seg) => {
    if (seg.name === 'Sunset Avenue') return 'palm-tall';
    if (seg.name === 'Bay Avenue' || seg.name === 'Harbour Way') return 'palm';
    if (seg.name === 'Mercado Avenue') return 'tree-flame';
    if (seg.name === 'Marlow Avenue') return 'tree-round';
    return { downtown: 'tree-round', oldtown: rng.chance(0.5) ? 'tree-flame' : 'planter', strand: 'palm', heights: rng.chance(0.6) ? 'palm' : 'tree-round', docks: null, park: 'tree-round' }[district];
  };
  let busStops = 0, billboardN = 0;
  for (const s of segments) {
    if (s.axis === 'curve' || s.kind === 'bridge') continue;
    const A = nodes[s.a], B = nodes[s.b];
    const dx = s.axis === 'z' ? 1 : 0, dz = s.axis === 'x' ? 1 : 0, px = dz, pz = -dx;
    const len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0), half = s.width / 2;
    const ia = s.axis === 'x' ? A.hz : A.hx, ib = s.axis === 'x' ? B.hz : B.hx;
    const from = ia + 7, to = len - ib - 7;
    if (to - from < 10) continue;
    const headAB = Math.atan2(dx, dz);
    for (const side of [1, -1]) {
      const offK = half + 0.95;
      const at = (t, off) => [s.x0 + dx * t + px * side * off, s.z0 + dz * t + pz * side * off];
      const [mx, mz] = at((from + to) / 2, half + 2);
      const blk = layout.blockAt(mx, mz);
      if (!blk) continue;
      const district = blk.district;
      const faceRoad = Math.atan2(-px * side, -pz * side);
      const strip = blk.kind === 'strip';
      // lamps
      const nL = Math.max(1, Math.round((to - from) / 31));
      const lampT = [];
      for (let k = 0; k < nL; k++) {
        const t = from + ((k + (side > 0 ? 0.5 : 0.0) + 0.25) / nL) * (to - from);
        if (t > to - 1) continue;
        const [x, z] = at(t, offK); inst('streetlamp', x, z, faceRoad, 1, KERB); lampT.push(t);
      }
      if (strip) continue;
      // trees between lamps
      const kind = blk.kind === 'boardwalk' ? null : treeFor(district, s);
      if (kind) {
        const nT = Math.max(1, Math.round((to - from) / (s.kind === 'street' ? 21 : 16)));
        for (let k = 0; k < nT; k++) {
          const t = from + ((k + 0.5) / nT) * (to - from);
          if (lampT.some((lt) => Math.abs(lt - t) < 4.5)) continue;
          if (rng.chance(district === 'heights' ? 0.35 : 0.18)) continue;
          const [x, z] = at(t, offK + 0.1);
          inst(kind, x, z, rng.range(0, 6.28), kind === 'planter' ? 1 : rng.range(0.9, 1.15), KERB);
        }
      }
      // furniture
      const pick = () => from + rng.range(4, to - from - 4);
      const put = (k, off = offK, rot = faceRoad) => { const t = pick(); const [x, z] = at(t, off); if (colliders.isFree(x, z, 1.4)) inst(k, x, z, rot, 1, KERB); };
      if (district !== 'heights' && rng.chance(0.5)) put('bench', half + 1.2, faceRoad);
      if (rng.chance(district === 'heights' ? 0.2 : 0.6)) put('trashcan');
      if (rng.chance(0.35)) put('hydrant', half + 0.7);
      if (district !== 'docks' && rng.chance(0.2)) put('mailbox', half + 0.8);
      if ((district === 'oldtown' || district === 'downtown') && rng.chance(0.14)) put('bike-rack', half + 1.1, headAB);
      if (district === 'oldtown' && rng.chance(0.3)) put('planter', half + 1.0);
      if (district === 'docks' && rng.chance(0.3)) put('barrier', half + 1.3, headAB);
      // bus stops on avenues
      if (s.kind !== 'street' && to - from > 50 && rng.chance(0.3) && blk.kind !== 'boardwalk') {
        const t = side > 0 ? from + 12 : to - 12; const [x, z] = at(t, half + 1.9);
        if (colliders.isFree(x, z, 2.5)) { single('bus-stop', x, z, faceRoad, { y: KERB }); busStops++; out.busStops = out.busStops || []; out.busStops.push({ x, z, heading: side > 0 ? headAB + Math.PI : headAB, road: s.name }); }
      }
      // parking bays (painted ticks every 6.2 m from `ia + 4.6 + 3`)
      const pOff = parkingOffset(s);
      if (pOff) {
        const t0 = ia + (junction(A) ? 4.6 : 0.3) + 3, t1 = len - ib - (junction(B) ? 4.6 : 0.3) - 2;
        for (let t = t0 + 3.1; t + 3.1 < t1; t += 6.2) {
          if (t < from + 2 || t > to - 2) continue;
          const [x, z] = at(t, pOff);
          out.parkingSpots.push({ x, z, heading: side > 0 ? headAB + Math.PI : headAB, kind: 'kerb', district, road: s.name });
        }
      }
    }
    // traffic lights + street signs at big junctions
    for (const [node, t, dir] of [[A, ia, 1], [B, len - ib, -1]]) {
      if (!node.major) continue;
      // approach towards `node` travels opposite to `dir`; its right-hand kerb is on the +p side for dir = 1
      const side = dir === 1 ? 1 : -1;
      const x = s.x0 + dx * (t + dir * 4.4) + px * side * (half + 0.8), z = s.z0 + dz * (t + dir * 4.4) + pz * side * (half + 0.8);
      const travel = Math.atan2(-dx * dir, -dz * dir);
      inst('traffic-light', x, z, travel + Math.PI, 1, KERB);
    }
  }
  // street-name signs on a spread of corners
  let signs = 0;
  for (const n of nodes) {
    if (n.deadEnd || n.armCount < 3 || !(n.major || (n.i + n.j) % 3 === 0)) continue;
    const xs = layout.XL[n.i], zs = layout.ZL[n.j];
    const cxn = n.x + n.hx + 0.8, czn = n.z + n.hz + 0.8;
    if (!layout.blockAt(cxn + 1, czn + 1) || !colliders.isFree(cxn, czn, 0.8)) continue;
    single('sign-street', cxn, czn, 0, { text: zs.name, y: KERB });
    single('sign-street', cxn + 0.01, czn + 0.01, Math.PI / 2, { text: xs.name, y: KERB + 0.001, collide: false });
    signs += 2;
  }
  // billboards on a few prominent corners
  for (const [x, z, rot] of [[352 - 8, -206 - 14, -0.6], [100 + 14, 82 + 10, 0.8], [-170 - 10, -212, Math.PI + 0.5], [452, 80 + 8, 2.3], [-300 - 0, 240 - 12, 0.2], [470 + 30, 250, Math.PI], [182, -570 + 14, Math.PI * 0.9]]) {
    if (!colliders.isFree(x, z, 2.5)) continue;
    single('billboard', x, z, rot, { text: BILLBOARDS[billboardN % BILLBOARDS.length] }); billboardN++;
  }
  // palms down the Strand's median
  for (const m of ctx.medians || []) for (let x = m.x0 + 3; x < m.x1 - 2; x += 11) inst('palm-tall', x, m.z, rng.range(0, 6.28), rng.range(0.95, 1.15), KERB + 0.03);

  out.counts.buildings = out.buildings.length; out.counts.signs = signs; out.counts.busStops = busStops;
  return out;
}
