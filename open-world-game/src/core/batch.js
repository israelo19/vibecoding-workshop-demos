// Marlow Bay — static batching. Buildings and one-off props arrive as many small meshes that share a few cached
// materials; here they are baked into world space and merged per (chunk × material), which turns thousands of draw
// calls into a few dozen while keeping frustum culling useful.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const protoBefore = THREE.Object3D.prototype.onBeforeRender;

function batchable(m) {
  if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.isBatchedMesh) return false;
  if (!m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) return false;
  if (Array.isArray(m.material) || !m.material) return false;
  if (m.userData && (m.userData.noBatch || m.userData.dynamic)) return false;
  if (m.onBeforeRender !== protoBefore) return false;
  if (m.geometry.morphAttributes && Object.keys(m.geometry.morphAttributes).length) return false;
  for (let o = m; o; o = o.parent) {
    if (!o.visible) return false;
    if (o !== m && o.userData && (o.userData.noBatch || o.userData.dynamic)) return false;
  }
  return true;
}

function signature(g) {
  const names = Object.keys(g.attributes).sort();
  let s = g.index ? 'i' : 'n';
  for (const n of names) { const a = g.attributes[n]; s += `|${n}:${a.itemSize}:${a.array.constructor.name}:${a.normalized ? 1 : 0}`; }
  return s;
}

function flipWinding(g) {
  if (g.index) {
    const a = g.index.array;
    for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
  } else {
    for (const attr of Object.values(g.attributes)) {
      const a = attr.array, n = attr.itemSize;
      for (let i = 0; i < a.length; i += n * 3) for (let k = 0; k < n; k++) { const t = a[i + n + k]; a[i + n + k] = a[i + 2 * n + k]; a[i + 2 * n + k] = t; }
    }
  }
}

/**
 * Merge the static meshes below `roots` (already placed in the world).
 * Returns { group, leftovers, stats }. `group` holds merged meshes, each tagged userData.chunk = { x, z, r };
 * `leftovers` holds what could not be merged (instanced meshes, lights, animated parts…) still inside their roots.
 */
export function batchStatic(roots, { cell = 170, name = 'static' } = {}) {
  const buckets = new Map();
  const group = new THREE.Group(); group.name = `batched:${name}`;
  const leftovers = new THREE.Group(); leftovers.name = `leftovers:${name}`;
  let inMeshes = 0;
  for (const root of roots) {
    root.updateMatrixWorld(true);
    const cx = Math.floor(root.position.x / cell), cz = Math.floor(root.position.z / cell);
    const meshes = [];
    root.traverse((o) => { if (o.isMesh && batchable(o)) meshes.push(o); });
    for (const m of meshes) {
      const sig = signature(m.geometry);
      const key = `${cx},${cz}|${m.material.uuid}|${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}|${m.renderOrder}|${sig}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = { material: m.material, cast: m.castShadow, receive: m.receiveShadow, order: m.renderOrder, geos: [] }));
      const g = m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      if (m.matrixWorld.determinant() < 0) flipWinding(g);
      b.geos.push(g);
      inMeshes++;
    }
    for (const m of meshes) m.removeFromParent();
    // keep whatever is left (if anything renderable or light-like remains)
    let keep = false;
    root.traverse((o) => { if (o !== root && (o.isMesh || o.isLight || o.isSprite || o.isLine || o.isPoints)) keep = true; });
    if (keep) leftovers.add(root);
  }
  let outMeshes = 0, tris = 0;
  for (const b of buckets.values()) {
    let merged = null;
    try { merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false); } catch (err) { merged = null; }
    const list = merged ? [merged] : b.geos;
    for (const g of list) {
      g.computeBoundingSphere(); g.computeBoundingBox();
      const mesh = new THREE.Mesh(g, b.material);
      mesh.castShadow = b.cast; mesh.receiveShadow = b.receive; mesh.renderOrder = b.order;
      mesh.matrixAutoUpdate = false;
      mesh.userData.chunk = { x: g.boundingSphere.center.x, z: g.boundingSphere.center.z, r: g.boundingSphere.radius };
      group.add(mesh);
      outMeshes++;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
    if (merged && b.geos.length > 1) for (const g of b.geos) g.dispose();
  }
  return { group, leftovers, stats: { inMeshes, outMeshes, tris: Math.round(tris) } };
}

/** Hide merged chunks (and any object with userData.chunk) beyond the draw distance. */
export function cullByDistance(objects, cx, cz, maxDist) {
  for (const o of objects) {
    const c = o.userData.chunk;
    if (!c) continue;
    const dx = c.x - cx, dz = c.z - cz;
    const lim = Math.min(maxDist * (c.frac || 1), c.max || Infinity) + c.r;
    o.visible = dx * dx + dz * dz < lim * lim;
  }
}
