// The part system: creates, updates and destroys parts, runs tweens and spins, keeps the broadphase,
// and owns the "set pieces" games are made of (collectibles, checkpoints, goal, labels, decor).
import * as THREE from 'three';
import { buildPrims, updateColliderRotation, updateColliderBounds } from './collide.js';
import { getEase } from './ease.js';

const CELL = 6;
const MERGE_MIN_PARTS = 160; // below this, every part keeps its own mesh
const MERGE_CELL = 48;
const NO_MERGE = new Set(['lava', 'candy', 'glass', 'water', 'ice']); // animated / see-through looks stay per-part
const DEG = Math.PI / 180;

export function toVec3(v, what = 'value', fallback = null) {
  if (v === undefined || v === null) {
    if (fallback) return fallback.slice();
    throw new Error(`${what} is missing — expected {x, y, z}`);
  }
  if (typeof v === 'number') return [v, v, v];
  let x, y, z;
  if (Array.isArray(v)) { x = v[0] ?? v.x; y = v[1] ?? v.y; z = v[2] ?? v.z; }
  else if (typeof v === 'object') { x = v.x ?? v[0]; y = v.y ?? v[1]; z = v.z ?? v[2]; }
  x = Number(x ?? 0); y = Number(y ?? 0); z = Number(z ?? 0);
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) throw new Error(`${what} should be three numbers like {0, 4, 0}`);
  return [x, y, z];
}

function hexToRgb(hex) { return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]; }
function rgbToHex(r, g, b) { return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b); }
export function hexString(hex) { return '#' + (hex & 0xffffff).toString(16).padStart(6, '0'); }

function suggest(word, list) {
  // closest by edit distance, for friendly error messages
  let best = null, bd = 3;
  for (const cand of list) {
    const d = editDistance(String(word).toLowerCase(), cand.toLowerCase());
    if (d < bd) { bd = d; best = cand; }
  }
  return best;
}
export function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const dp = [];
  for (let i = 0; i <= a.length; i++) { dp[i] = [i]; }
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e1 = new THREE.Euler(0, 0, 0, 'YXZ');

class Part {
  constructor(id) {
    this.id = id;
    this.kind = 'part';
    this.shape = 'block';
    this.sx = 4; this.sy = 1; this.sz = 4;
    this.px = 0; this.py = 0; this.pz = 0;
    this.rx = 0; this.ry = 0; this.rz = 0;
    this.qx = 0; this.qy = 0; this.qz = 0; this.qw = 1;
    this.color = null; // as the script gave it (name or hex string); null = the material's own colour
    this.colorHex = 0xE0BF8E;
    this.material = 'paint';
    this.solid = true;
    this.visible = true;
    this.name = '';
    this.kill = false;
    this.bounce = 0;
    this.conveyor = null;
    this.slippery = false;
    this.mesh = null;
    this.R = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    this.rotated = false;
    this.prims = null;
    this.minX = 0; this.minY = 0; this.minZ = 0; this.maxX = 0; this.maxY = 0; this.maxZ = 0;
    this.dynamic = false;
    this.cells = null;
    this.big = false;
    this.stamp = 0;
    this.destroyed = false;
    // kinematics (per fixed step)
    this.ppx = 0; this.ppy = 0; this.ppz = 0;
    this.pqx = 0; this.pqy = 0; this.pqz = 0; this.pqw = 1;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.moved = false; this.turned = false;
    this.spin = null;
    this.tweens = null;
    this.label = null;
    this.onTouch = null; this.onLeave = null;
    this.sensor = false; // non-solid part that still reports touches
    this.wantsTouch = false;
    this.owner = null; // checkpoint / goal objects own their pads
  }
  // conveniences for tests and tools (window.__pegtown.parts)
  get pos() { return { x: this.px, y: this.py, z: this.pz }; }
  get size() { return { x: this.sx, y: this.sy, z: this.sz }; }
  get rot() { return { x: this.rx, y: this.ry, z: this.rz }; }
}

export class World {
  constructor(engine) {
    this.engine = engine;
    this.art = engine.mods;
    this.group = new THREE.Group(); this.group.name = 'world';
    this.labelGroup = new THREE.Group(); this.labelGroup.name = 'labels';
    this.decorGroup = new THREE.Group(); this.decorGroup.name = 'decor';
    this.mergedGroup = new THREE.Group(); this.mergedGroup.name = 'world-merged';
    engine.scene.add(this.group, this.mergedGroup, this.labelGroup, this.decorGroup);
    this.labelTextures = new Map();
    this.nextId = 1;
    this.init();
  }

  init() {
    this.parts = new Map();
    this.byName = new Map();
    this.dynamic = new Set();
    this.grid = new Map();
    this.bigParts = new Set();
    this.tweening = new Set();
    this.spinning = new Set();
    this.collectibles = [];
    this.checkpoints = [];
    this.goals = [];
    this.decor = [];
    this.labels = new Set();
    this.touching = new Map();
    this.touchedNow = [];
    this.queryStamp = 1;
    this.stepIndex = 0;
    this.loaded = false;
    this.spawn = { x: 0, y: 3, z: 0, facing: 0, set: false };
    this.minY = Infinity;
    this.killY = null; // explicit override
    this.warnedColors = new Set();
    this.partCount = 0;
    this.chunks = new Set(); // merged groups of static parts (big builds only)
    this.mergeQueue = null;
    this.mergeAt = 0;
    this.mergeDirty = false;
    this.mergeStrikes = new Map(); // areas whose parts keep changing are left un-merged
    this.mergeMs = 0;
  }

  /* ---------------------------------------------------------------- lifecycle */

  reset() {
    for (const chunk of this.chunks) for (const m of chunk.meshes) { this.mergedGroup.remove(m); m.geometry.dispose(); }
    this.mergedGroup.clear();
    for (const part of this.parts.values()) {
      if (part.mesh) { this.group.remove(part.mesh); this._dispose(part.mesh); }
      part.destroyed = true;
    }
    for (const c of this.collectibles) if (c.mesh) { this.group.remove(c.mesh); if (c.inner && !c.collected) for (const m of c.inner) this._dispose(m); }
    for (const d of this.decor) this.decorGroup.remove(d.group);
    for (const l of this.labels) this.labelGroup.remove(l.sprite);
    this.labelGroup.clear();
    this.group.clear();
    this.decorGroup.clear();
    for (const tex of this.labelTextures.values()) tex.dispose();
    this.labelTextures.clear();
    this.init();
  }

  _dispose(mesh) {
    const d = this.art.parts.disposePartMesh;
    if (typeof d === 'function') { try { d(mesh); } catch (err) { /* optional */ } }
  }

  finishLoad() {
    this.loaded = true;
    // static meshes never recompute their matrices
    let statics = 0;
    for (const part of this.parts.values()) {
      if (!part.dynamic && part.mesh) { part.mesh.updateMatrix(); part.mesh.matrixAutoUpdate = false; statics++; }
    }
    // big builds get their static parts merged into a few meshes, a moment after loading
    if (statics >= MERGE_MIN_PARTS && this.engine.mergeStatic !== false && typeof this.art.parts.mergeParts === 'function') { this.mergeQueue = 'pending'; this.mergeAt = performance.now() + 350; }
  }

  /* ---------------------------------------------------------------- static batching */

  // Group untouched static parts by area; each group becomes one mesh per material (see ART's mergeParts).
  _planMerge() {
    const cells = new Map();
    for (const part of this.parts.values()) {
      if (part.dynamic || part.destroyed || !part.visible || part.noMerge || part.chunk || part.tweens || !part.mesh) continue;
      const mat = part.mesh.material;
      if (!mat || mat.transparent || NO_MERGE.has(part.material) || (part.mesh.userData.part && part.mesh.userData.part.own)) continue;
      const key = Math.floor(part.px / MERGE_CELL) + ',' + Math.floor(part.pz / MERGE_CELL);
      if ((this.mergeStrikes.get(key) || 0) >= 3) continue;
      let list = cells.get(key);
      if (!list) cells.set(key, (list = []));
      list.push(part);
    }
    const queue = [];
    for (const [key, list] of cells) {
      for (let i = 0; i < list.length; i += 400) { const slice = list.slice(i, i + 400); if (slice.length >= 6) { slice.key = key; queue.push(slice); } }
    }
    return queue;
  }

  _mergeNext() {
    const list = this.mergeQueue.shift();
    if (!this.mergeQueue.length) this.mergeQueue = null;
    const parts = list.filter((p) => !p.destroyed && !p.dynamic && !p.chunk && !p.noMerge && p.visible);
    if (parts.length < 6) return;
    const t0 = performance.now();
    let meshes;
    try { meshes = this.art.parts.mergeParts(parts.map((p) => p.mesh)); }
    catch (err) { console.warn('[pegtown] merging static parts failed, leaving them as they are:', err.message); this.mergeQueue = null; return; }
    if (!meshes || !meshes.length) return;
    const chunk = { parts: new Set(parts), meshes, key: list.key };
    for (const m of meshes) { m.matrixAutoUpdate = false; m.updateMatrix(); this.mergedGroup.add(m); }
    for (const p of parts) { p.chunk = chunk; this.group.remove(p.mesh); }
    this.chunks.add(chunk);
    this.mergeMs = Math.max(this.mergeMs, performance.now() - t0);
  }

  // A merged part is about to change: give its whole group their own meshes back.
  _unmerge(part) {
    const chunk = part.chunk;
    if (!chunk) return;
    for (const m of chunk.meshes) { this.mergedGroup.remove(m); m.geometry.dispose(); }
    for (const p of chunk.parts) { p.chunk = null; if (!p.destroyed && p.mesh) this.group.add(p.mesh); }
    this.chunks.delete(chunk);
    // the part that changed stays on its own; its neighbours are merged again once things settle
    part.noMerge = true;
    this.mergeStrikes.set(chunk.key, (this.mergeStrikes.get(chunk.key) || 0) + 1);
    this.mergeDirty = true;
    this.mergeAt = performance.now() + 1200;
  }

  get fallY() {
    if (this.killY !== null) return this.killY;
    const base = isFinite(this.minY) ? this.minY : 0;
    return Math.min(base - 18, this.spawn.y - 30);
  }

  /* ---------------------------------------------------------------- broadphase */

  _key(cx, cy, cz) { return ((cx + 512) << 20) | ((cy + 512) << 10) | (cz + 512); }

  _insert(part) {
    if (part.dynamic) { this.dynamic.add(part); return; }
    const x0 = Math.floor(part.minX / CELL), x1 = Math.floor(part.maxX / CELL);
    const y0 = Math.floor(part.minY / CELL), y1 = Math.floor(part.maxY / CELL);
    const z0 = Math.floor(part.minZ / CELL), z1 = Math.floor(part.maxZ / CELL);
    const n = (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1);
    if (n > 1500 || x0 < -500 || x1 > 500 || y0 < -500 || y1 > 500 || z0 < -500 || z1 > 500) {
      part.big = true; this.bigParts.add(part); return;
    }
    const cells = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const k = this._key(x, y, z);
      let arr = this.grid.get(k);
      if (!arr) this.grid.set(k, (arr = []));
      arr.push(part); cells.push(k);
    }
    part.cells = cells;
  }

  _remove(part) {
    if (part.dynamic) { this.dynamic.delete(part); return; }
    if (part.big) { this.bigParts.delete(part); part.big = false; return; }
    if (!part.cells) return;
    for (const k of part.cells) {
      const arr = this.grid.get(k);
      if (!arr) continue;
      const i = arr.indexOf(part);
      if (i >= 0) { arr[i] = arr[arr.length - 1]; arr.pop(); }
      if (!arr.length) this.grid.delete(k);
    }
    part.cells = null;
  }

  // Collects every live part whose bounds overlap the box into `out` (cleared first).
  query(minX, minY, minZ, maxX, maxY, maxZ, out) {
    out.length = 0;
    const stamp = ++this.queryStamp;
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
    const y0 = Math.floor(minY / CELL), y1 = Math.floor(maxY / CELL);
    const z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 4096) {
      for (const p of this.parts.values()) {
        if (p.dynamic || p.big) continue;
        if (p.maxX < minX || p.minX > maxX || p.maxY < minY || p.minY > maxY || p.maxZ < minZ || p.minZ > maxZ) continue;
        out.push(p);
      }
    } else {
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
        const arr = this.grid.get(this._key(x, y, z));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const p = arr[i];
          if (p.stamp === stamp) continue;
          p.stamp = stamp;
          if (p.maxX < minX || p.minX > maxX || p.maxY < minY || p.minY > maxY || p.maxZ < minZ || p.minZ > maxZ) continue;
          out.push(p);
        }
      }
    }
    for (const p of this.bigParts) {
      if (p.maxX < minX || p.minX > maxX || p.maxY < minY || p.minY > maxY || p.maxZ < minZ || p.minZ > maxZ) continue;
      out.push(p);
    }
    for (const p of this.dynamic) {
      if (p.maxX < minX || p.minX > maxX || p.maxY < minY || p.minY > maxY || p.maxZ < minZ || p.minZ > maxZ) continue;
      out.push(p);
    }
    return out;
  }

  /* ---------------------------------------------------------------- parts */

  _checkColor(c) {
    if (typeof c !== 'string') return;
    const s = c.trim().toLowerCase();
    if (/^#?[0-9a-f]{6}$/.test(s) || /^#?[0-9a-f]{3}$/.test(s)) return;
    const colors = this.art.parts.COLORS || {};
    const k = s.replace(/[\s_-]+/g, ' ');
    if (colors[k] !== undefined) return;
    const squashed = k.replace(/ /g, '');
    for (const n in colors) if (n.replace(/ /g, '') === squashed) return;
    if (this.warnedColors.has(k)) return;
    this.warnedColors.add(k);
    const hint = suggest(k, Object.keys(colors));
    this.engine.emit('print', { kind: 'warn', text: `Unknown colour "${c}"${hint ? ` — did you mean "${hint}"?` : ''} Using beech for now.` });
  }

  _resolveColor(c) {
    if (typeof c === 'string') {
      const s = c.trim();
      if (/^#?[0-9a-fA-F]{3}$/.test(s)) {
        const h = s.replace('#', '');
        return parseInt(h[0] + h[0] + h[1] + h[1] + h[2] + h[2], 16);
      }
    }
    return this.art.parts.resolveColor(c);
  }

  createPart(spec = {}) {
    if (this.parts.size >= 6000) throw new Error('That is a LOT of parts (6000). Try building with fewer, bigger pieces.');
    const part = new Part(this.nextId++);
    const P = this.art.parts;
    if (spec.shape !== undefined) part.shape = this._shape(spec.shape);
    if (spec.size !== undefined) { const s = this._size(spec.size); part.sx = s[0]; part.sy = s[1]; part.sz = s[2]; }
    else if (part.shape === 'ball') { part.sx = part.sy = part.sz = 2; }
    else if (part.shape !== 'block') { part.sx = 2; part.sy = 2; part.sz = 2; }
    const p = toVec3(spec.pos ?? spec.position, 'pos', [0, 0, 0]);
    part.px = p[0]; part.py = p[1]; part.pz = p[2];
    if (spec.rot !== undefined || spec.rotation !== undefined) { const r = toVec3(spec.rot ?? spec.rotation, 'rot'); part.rx = r[0]; part.ry = r[1]; part.rz = r[2]; }
    if (spec.color !== undefined || spec.colour !== undefined) part.color = spec.color ?? spec.colour;
    if (spec.material !== undefined) part.material = this._material(spec.material);
    if (part.color !== null && part.color !== undefined) { this._checkColor(part.color); part.colorHex = this._resolveColor(part.color); }
    else part.color = null;
    if (spec.solid !== undefined) part.solid = !!spec.solid;
    if (spec.visible !== undefined) part.visible = !!spec.visible;
    if (spec.name !== undefined) part.name = String(spec.name);
    if (spec.kill !== undefined) part.kill = !!spec.kill;
    if (spec.bounce !== undefined) part.bounce = spec.bounce === true ? 28 : Number(spec.bounce) || 0;
    if (spec.conveyor !== undefined && spec.conveyor !== false) part.conveyor = toVec3(spec.conveyor, 'conveyor');
    if (spec.slippery !== undefined) part.slippery = !!spec.slippery;

    updateColliderRotation(part);
    part.prims = buildPrims(part.shape, part.sx, part.sy, part.sz);
    updateColliderBounds(part);
    part.ppx = part.px; part.ppy = part.py; part.ppz = part.pz;
    part.pqx = part.qx; part.pqy = part.qy; part.pqz = part.qz; part.pqw = part.qw;

    const mesh = P.createPartMesh({ shape: part.shape, size: [part.sx, part.sy, part.sz], color: part.color === null ? undefined : part.colorHex, material: part.material });
    if (part.color === null) this._readColor(part, mesh);
    mesh.position.set(part.px, part.py, part.pz);
    mesh.quaternion.set(part.qx, part.qy, part.qz, part.qw);
    mesh.visible = part.visible;
    part.mesh = mesh;
    this.group.add(mesh);

    this._updateFlags(part);
    this._insert(part);
    this.parts.set(part.id, part);
    if (part.name) this._nameAdd(part);
    if (part.minY < this.minY) this.minY = part.minY;
    this.partCount++;
    if (spec.spin !== undefined) this.spinPart(part, spec.spin);
    if (spec.label !== undefined) this.labelPart(part, spec.label);
    return part;
  }

  // a part made without a colour takes its material's natural colour (lava is orange, grass is green…)
  _readColor(part, mesh) {
    const info = mesh.userData && mesh.userData.part;
    if (info && typeof info.color === 'number') part.colorHex = info.color;
  }

  _shape(s) {
    const shapes = this.art.parts.SHAPES;
    const k = String(s).toLowerCase().trim();
    const alias = { cube: 'block', box: 'block', sphere: 'ball', ramp: 'wedge', slope: 'wedge', tube: 'cylinder', disc: 'cylinder', disk: 'cylinder', torus: 'ring', hoop: 'ring' };
    if (shapes.includes(k)) return k;
    if (alias[k]) return alias[k];
    const hint = suggest(k, shapes);
    throw new Error(`Unknown shape "${s}"${hint ? ` — did you mean "${hint}"?` : ''} Shapes are: ${shapes.join(', ')}.`);
  }
  _material(m) {
    const mats = this.art.parts.MATERIALS;
    const k = String(m).toLowerCase().trim();
    if (mats.includes(k)) return k;
    const alias = { plastic: 'paint', painted: 'paint', stone: 'metal', rubber: 'bouncy', trampoline: 'bouncy', snow: 'cloud', glow: 'neon', cloth: 'fabric' };
    if (alias[k] && mats.includes(alias[k])) return alias[k];
    const hint = suggest(k, mats);
    throw new Error(`Unknown material "${m}"${hint ? ` — did you mean "${hint}"?` : ''} Materials are: ${mats.join(', ')}.`);
  }
  _size(v) {
    const s = toVec3(v, 'size');
    for (let i = 0; i < 3; i++) s[i] = Math.min(2000, Math.max(0.05, Math.abs(s[i])));
    return s;
  }

  _nameAdd(part) {
    let arr = this.byName.get(part.name);
    if (!arr) this.byName.set(part.name, (arr = []));
    arr.push(part);
  }
  _nameRemove(part) {
    const arr = this.byName.get(part.name);
    if (!arr) return;
    const i = arr.indexOf(part);
    if (i >= 0) arr.splice(i, 1);
    if (!arr.length) this.byName.delete(part.name);
  }
  find(name) { const a = this.byName.get(String(name)); return a && a.length ? a[0] : null; }
  findAll(name) { return (this.byName.get(String(name)) || []).slice(); }

  _updateFlags(part) {
    part.wantsTouch = !!(part.onTouch || part.onLeave || part.owner);
    part.sensor = !part.solid && (part.wantsTouch || part.kill || part.bounce > 0);
  }

  // A part that moves after the level has loaded becomes "dynamic": it leaves the static grid for good.
  _makeDynamic(part) {
    if (part.dynamic || part.destroyed) return;
    if (part.chunk) this._unmerge(part);
    this._remove(part);
    part.dynamic = true;
    this.dynamic.add(part);
    if (part.mesh) part.mesh.matrixAutoUpdate = true;
    part.ppx = part.px; part.ppy = part.py; part.ppz = part.pz;
    part.pqx = part.qx; part.pqy = part.qy; part.pqz = part.qz; part.pqw = part.qw;
  }

  _transformChanged(part, rotChanged) {
    if (part.chunk) this._unmerge(part);
    if (rotChanged) updateColliderRotation(part);
    if (this.loaded && !part.dynamic) this._makeDynamic(part);
    if (part.dynamic) { updateColliderBounds(part); }
    else { this._remove(part); updateColliderBounds(part); this._insert(part); }
    if (part.minY < this.minY) this.minY = part.minY;
    if (!part.dynamic && part.mesh) {
      part.mesh.position.set(part.px, part.py, part.pz);
      part.mesh.quaternion.set(part.qx, part.qy, part.qz, part.qw);
    }
    if (part.label) this._placeLabel(part);
  }

  setPos(part, x, y, z) {
    if (part.destroyed) return;
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) throw new Error('pos should be three numbers like {0, 4, 0}');
    part.px = x; part.py = y; part.pz = z;
    this._transformChanged(part, false);
  }
  setRot(part, x, y, z) {
    if (part.destroyed) return;
    part.rx = x; part.ry = y; part.rz = z;
    this._transformChanged(part, true);
  }
  setSize(part, x, y, z) {
    if (part.destroyed) return;
    if (part.chunk) this._unmerge(part);
    part.sx = x; part.sy = y; part.sz = z;
    part.prims = buildPrims(part.shape, x, y, z);
    this.art.parts.updatePartMesh(part.mesh, { size: [x, y, z] });
    this._transformChanged(part, false);
  }
  setColorHex(part, hex) {
    if (part.chunk) this._unmerge(part);
    if (this.loaded) part.noMerge = true;
    part.colorHex = hex;
    this.art.parts.updatePartMesh(part.mesh, { color: hex });
  }

  setProp(part, key, value) {
    if (part.destroyed) return;
    switch (key) {
      case 'pos': case 'position': { const v = toVec3(value, 'pos'); this.setPos(part, v[0], v[1], v[2]); break; }
      case 'x': this.setPos(part, Number(value), part.py, part.pz); break;
      case 'y': this.setPos(part, part.px, Number(value), part.pz); break;
      case 'z': this.setPos(part, part.px, part.py, Number(value)); break;
      case 'rot': case 'rotation': { const v = toVec3(value, 'rot'); this.setRot(part, v[0], v[1], v[2]); break; }
      case 'size': { const v = this._size(value); this.setSize(part, v[0], v[1], v[2]); break; }
      case 'color': case 'colour':
        this._cancelTweenProp(part, 'color');
        part.colorTween = false;
        part.color = value; this._checkColor(value); this.setColorHex(part, this._resolveColor(value)); break;
      case 'material':
        if (part.chunk) this._unmerge(part);
        part.material = this._material(value);
        this.art.parts.updatePartMesh(part.mesh, { material: part.material });
        if (part.color === null) this._readColor(part, part.mesh);
        break;
      case 'shape':
        if (part.chunk) this._unmerge(part);
        part.shape = this._shape(value);
        part.prims = buildPrims(part.shape, part.sx, part.sy, part.sz);
        this.art.parts.updatePartMesh(part.mesh, { shape: part.shape }); break;
      case 'solid': part.solid = !!value; this._updateFlags(part); break;
      case 'visible': if (part.chunk) this._unmerge(part); part.visible = !!value; part.mesh.visible = part.visible; if (part.label) part.label.sprite.visible = part.visible; break;
      case 'name':
        if (part.name) this._nameRemove(part);
        part.name = value == null ? '' : String(value);
        if (part.name) this._nameAdd(part);
        break;
      case 'kill': part.kill = !!value; this._updateFlags(part); break;
      case 'bounce': part.bounce = value === true ? 28 : Number(value) || 0; this._updateFlags(part); break;
      case 'conveyor': part.conveyor = value ? toVec3(value, 'conveyor') : null; break;
      case 'slippery': part.slippery = !!value; break;
      default:
        throw new Error(`Parts have no property "${key}"`);
    }
  }

  getProp(part, key) {
    switch (key) {
      case 'pos': case 'position': return [part.px, part.py, part.pz];
      case 'x': return part.px;
      case 'y': return part.py;
      case 'z': return part.pz;
      case 'rot': case 'rotation': return [part.rx, part.ry, part.rz];
      case 'size': return [part.sx, part.sy, part.sz];
      case 'color': case 'colour': return typeof part.color === 'string' && !part.colorTween ? part.color : hexString(part.colorHex);
      case 'material': return part.material;
      case 'shape': return part.shape;
      case 'solid': return part.solid;
      case 'visible': return part.visible;
      case 'name': return part.name;
      case 'kill': return part.kill;
      case 'bounce': return part.bounce;
      case 'conveyor': return part.conveyor ? part.conveyor.slice() : undefined;
      case 'slippery': return part.slippery;
      case 'id': return part.id;
      case 'exists': return !part.destroyed;
      default: return undefined;
    }
  }

  destroyPart(part) {
    if (!part || part.destroyed) return;
    if (part.chunk) this._unmerge(part);
    part.destroyed = true;
    this._remove(part);
    this.dynamic.delete(part);
    this.tweening.delete(part);
    this.spinning.delete(part);
    this.touching.delete(part);
    if (part.name) this._nameRemove(part);
    if (part.mesh) { this.group.remove(part.mesh); this._dispose(part.mesh); }
    if (part.label) { this.labelGroup.remove(part.label.sprite); this.labels.delete(part.label); part.label = null; }
    this.parts.delete(part.id);
    this.partCount--;
  }

  /* ---------------------------------------------------------------- tweens & spin */

  _cancelTweenProp(part, prop) {
    if (!part.tweens) return;
    for (const tw of part.tweens) delete tw.props[prop];
  }

  tweenPart(part, goal, duration, opts = {}) {
    if (part.destroyed) return;
    if (!goal || typeof goal !== 'object') throw new Error('tween needs a table of goals, like p:tween({ pos = {0, 10, 0} }, 2)');
    const tw = {
      props: {},
      duration: Math.max(0.0001, Number(duration) || 1),
      ease: getEase(opts.ease),
      delay: Math.max(0, Number(opts.delay) || 0),
      loops: opts.loop === true ? Infinity : Math.max(0, Math.floor(Number(opts.loop) || 0)),
      yoyo: !!opts.yoyo,
      t: 0,
      back: false,
      started: false,
      onDone: typeof opts.onDone === 'function' ? opts.onDone : null,
      goal,
    };
    if (goal.pos === undefined && goal.rot === undefined && goal.size === undefined && goal.color === undefined && goal.by === undefined && goal.colour === undefined) {
      throw new Error('tween goals can be pos, by, rot, size or color');
    }
    if (tw.yoyo && tw.loops === 0) tw.loops = 1; // a lone yoyo goes there and back once
    if (!part.tweens) part.tweens = [];
    part.tweens.push(tw);
    this.tweening.add(part);
    this._makeDynamicIfMoving(part, goal);
    if (tw.delay === 0) this._startTween(part, tw);
    return tw;
  }

  _makeDynamicIfMoving(part, goal) {
    if (goal.pos !== undefined || goal.by !== undefined || goal.rot !== undefined || goal.size !== undefined) this._makeDynamic(part);
  }

  _startTween(part, tw) {
    const goal = tw.goal;
    tw.started = true;
    // a new tween takes over the properties it animates
    for (const other of part.tweens) {
      if (other === tw) continue;
      if (goal.pos !== undefined || goal.by !== undefined) delete other.props.pos;
      if (goal.rot !== undefined) delete other.props.rot;
      if (goal.size !== undefined) delete other.props.size;
      if (goal.color !== undefined || goal.colour !== undefined) delete other.props.color;
    }
    if (goal.pos !== undefined) tw.props.pos = { from: [part.px, part.py, part.pz], to: toVec3(goal.pos, 'tween pos') };
    else if (goal.by !== undefined) { const b = toVec3(goal.by, 'tween by'); tw.props.pos = { from: [part.px, part.py, part.pz], to: [part.px + b[0], part.py + b[1], part.pz + b[2]] }; }
    if (goal.rot !== undefined) tw.props.rot = { from: [part.rx, part.ry, part.rz], to: toVec3(goal.rot, 'tween rot') };
    if (goal.size !== undefined) tw.props.size = { from: [part.sx, part.sy, part.sz], to: this._size(goal.size) };
    const col = goal.color ?? goal.colour;
    if (col !== undefined) { if (part.chunk) this._unmerge(part); part.noMerge = true; this._checkColor(col); tw.props.color = { from: hexToRgb(part.colorHex), to: hexToRgb(this._resolveColor(col)), name: col }; part.colorTween = true; }
  }

  stopPart(part) {
    part.tweens = null;
    part.spin = null;
    this.tweening.delete(part);
    this.spinning.delete(part);
  }

  spinPart(part, v) {
    if (part.destroyed) return;
    if (v === undefined || v === null || v === false) { part.spin = null; this.spinning.delete(part); return; }
    const s = toVec3(v, 'spin');
    if (s[0] === 0 && s[1] === 0 && s[2] === 0) { part.spin = null; this.spinning.delete(part); return; }
    part.spin = s;
    this.spinning.add(part);
    this._makeDynamic(part);
  }

  // Called at the start of every fixed step, before scripts run: remember where the movers were.
  beginStep() {
    this.stepIndex++;
    for (const p of this.dynamic) {
      p.ppx = p.px; p.ppy = p.py; p.ppz = p.pz;
      p.pqx = p.qx; p.pqy = p.qy; p.pqz = p.qz; p.pqw = p.qw;
    }
  }

  // Advance tweens and spins, then derive velocities for everything that moved this step.
  updateKinematics(dt) {
    const done = [];
    for (const part of this.tweening) {
      const tweens = part.tweens;
      if (!tweens) { this.tweening.delete(part); continue; }
      for (let i = 0; i < tweens.length; i++) {
        const tw = tweens[i];
        if (tw.delay > 0) { tw.delay -= dt; if (tw.delay > 0) continue; }
        if (!tw.started) this._startTween(part, tw);
        tw.t += dt;
        let u = tw.t / tw.duration;
        let finished = false;
        if (u >= 1) {
          if (tw.loops > 0) {
            tw.loops--;
            tw.t -= tw.duration;
            u = tw.t / tw.duration;
            if (tw.yoyo) tw.back = !tw.back;
          } else { u = 1; finished = true; }
        }
        const k = tw.ease(tw.back ? 1 - u : u);
        const pr = tw.props;
        if (pr.pos) {
          const a = pr.pos.from, b = pr.pos.to;
          part.px = a[0] + (b[0] - a[0]) * k; part.py = a[1] + (b[1] - a[1]) * k; part.pz = a[2] + (b[2] - a[2]) * k;
          part.moved = true;
        }
        if (pr.rot) {
          const a = pr.rot.from, b = pr.rot.to;
          part.rx = a[0] + (b[0] - a[0]) * k; part.ry = a[1] + (b[1] - a[1]) * k; part.rz = a[2] + (b[2] - a[2]) * k;
          part.turned = true;
        }
        if (pr.size) {
          const a = pr.size.from, b = pr.size.to;
          part.sx = a[0] + (b[0] - a[0]) * k; part.sy = a[1] + (b[1] - a[1]) * k; part.sz = a[2] + (b[2] - a[2]) * k;
          part.prims = buildPrims(part.shape, part.sx, part.sy, part.sz);
          this.art.parts.updatePartMesh(part.mesh, { size: [part.sx, part.sy, part.sz] });
          part.moved = true;
        }
        if (pr.color) {
          const a = pr.color.from, b = pr.color.to;
          const kk = k < 0 ? 0 : k > 1 ? 1 : k;
          this.setColorHex(part, rgbToHex(a[0] + (b[0] - a[0]) * kk, a[1] + (b[1] - a[1]) * kk, a[2] + (b[2] - a[2]) * kk));
          if (finished) { part.colorTween = false; if (!tw.back) part.color = pr.color.name; }
        }
        if (finished) {
          tweens.splice(i, 1); i--;
          if (tw.onDone) done.push(tw.onDone);
        }
      }
      if (part.tweens && !part.tweens.length) { part.tweens = null; this.tweening.delete(part); }
    }
    for (const part of this.spinning) {
      const s = part.spin;
      if (!s) { this.spinning.delete(part); continue; }
      part.rx = (part.rx + s[0] * dt) % 360; part.ry = (part.ry + s[1] * dt) % 360; part.rz = (part.rz + s[2] * dt) % 360;
      part.turned = true;
    }
    const inv = 1 / dt;
    for (const part of this.dynamic) {
      if (part.turned) { updateColliderRotation(part); part.turned = false; part.moved = true; }
      if (part.moved || part.px !== part.ppx || part.py !== part.ppy || part.pz !== part.ppz) {
        updateColliderBounds(part);
        part.moved = false;
        if (part.label) this._placeLabel(part);
      }
      part.vx = (part.px - part.ppx) * inv; part.vy = (part.py - part.ppy) * inv; part.vz = (part.pz - part.ppz) * inv;
    }
    for (const fn of done) fn();
  }

  // Rigid motion of a dynamic part over the last step applied to a world point (for carrying the player).
  // Returns the yaw change in radians.
  carryPoint(part, pt) {
    const rx = pt.x - part.ppx, ry = pt.y - part.ppy, rz = pt.z - part.ppz;
    if (part.qx === part.pqx && part.qy === part.pqy && part.qz === part.pqz && part.qw === part.pqw) {
      pt.x = part.px + rx; pt.y = part.py + ry; pt.z = part.pz + rz;
      return 0;
    }
    _q1.set(part.qx, part.qy, part.qz, part.qw);
    _q2.set(-part.pqx, -part.pqy, -part.pqz, part.pqw);
    _q1.multiply(_q2); // delta rotation
    const v = _v.set(rx, ry, rz).applyQuaternion(_q1);
    pt.x = part.px + v.x; pt.y = part.py + v.y; pt.z = part.pz + v.z;
    // yaw part of the delta
    _e1.setFromQuaternion(_q1, 'YXZ');
    return _e1.y;
  }

  // Velocity of the part's surface at a world point (linear + angular).
  pointVelocity(part, x, y, z, out) {
    out.x = part.vx; out.y = part.vy; out.z = part.vz;
    if (!part.dynamic) return out;
    if (part.qx === part.pqx && part.qy === part.pqy && part.qz === part.pqz && part.qw === part.pqw) return out;
    const dt = this.engine.STEP;
    _q1.set(part.qx, part.qy, part.qz, part.qw);
    _q2.set(-part.pqx, -part.pqy, -part.pqz, part.pqw);
    _q1.multiply(_q2);
    const rx = x - part.px, ry = y - part.py, rz = z - part.pz;
    const v = _v.set(rx, ry, rz).applyQuaternion(_q1);
    out.x += (v.x - rx) / dt; out.y += (v.y - ry) / dt; out.z += (v.z - rz) / dt;
    return out;
  }

  // Interpolated transforms for rendering between fixed steps.
  render(alpha) {
    for (const part of this.dynamic) {
      const m = part.mesh;
      if (!m) continue;
      m.position.set(part.ppx + (part.px - part.ppx) * alpha, part.ppy + (part.py - part.ppy) * alpha, part.ppz + (part.pz - part.ppz) * alpha);
      if (part.qx === part.pqx && part.qy === part.pqy && part.qz === part.pqz && part.qw === part.pqw) m.quaternion.set(part.qx, part.qy, part.qz, part.qw);
      else { _q1.set(part.pqx, part.pqy, part.pqz, part.pqw); _q2.set(part.qx, part.qy, part.qz, part.qw); m.quaternion.slerpQuaternions(_q1, _q2, alpha); }
    }
  }

  /* ---------------------------------------------------------------- touch events */

  onPart(part, type, fn) {
    if (typeof fn !== 'function') throw new Error(`on${type === 'touch' ? 'Touch' : 'Leave'} needs a function`);
    const key = type === 'touch' ? 'onTouch' : 'onLeave';
    if (!part[key]) part[key] = [];
    part[key].push(fn);
    this._updateFlags(part);
  }

  noteTouch(part) {
    if (part.touchStep === this.stepIndex) return;
    part.touchStep = this.stepIndex;
    this.touchedNow.push(part);
  }

  resolveTouches() {
    const step = this.stepIndex;
    const now = this.touchedNow;
    for (let i = 0; i < now.length; i++) {
      const part = now[i];
      if (part.destroyed) continue;
      if (!this.touching.has(part)) {
        this.touching.set(part, step);
        if (part.owner && part.owner.onPlayerTouch) part.owner.onPlayerTouch();
        if (part.onTouch) for (const fn of part.onTouch.slice()) fn();
      } else this.touching.set(part, step);
    }
    now.length = 0;
    if (this.touching.size) {
      for (const [part, last] of this.touching) {
        if (part.destroyed) { this.touching.delete(part); continue; }
        if (step - last > 3) {
          this.touching.delete(part);
          if (part.onLeave) for (const fn of part.onLeave.slice()) fn();
        }
      }
    }
  }

  /* ---------------------------------------------------------------- labels */

  _labelTexture(text, style) {
    const key = style.bg + '|' + style.fg + '|' + text;
    let tex = this.labelTextures.get(key);
    if (tex) return tex;
    const pad = 22, fontSize = 44;
    const cv = document.createElement('canvas');
    const ctx = cv.getContext('2d');
    const font = `${fontSize}px "Grandstander", "Nunito", system-ui, sans-serif`;
    ctx.font = font;
    const lines = String(text).split('\n').slice(0, 4);
    let w = 0;
    for (const l of lines) w = Math.max(w, ctx.measureText(l).width);
    const lh = fontSize * 1.18;
    cv.width = Math.ceil(w + pad * 2 + 8);
    cv.height = Math.ceil(lines.length * lh + pad * 1.4 + 8);
    ctx.font = font;
    const x = 4, y = 4, bw = cv.width - 8, bh = cv.height - 8, r = Math.min(26, bh / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + bw, y, x + bw, y + bh, r); ctx.arcTo(x + bw, y + bh, x, y + bh, r);
    ctx.arcTo(x, y + bh, x, y, r); ctx.arcTo(x, y, x + bw, y, r); ctx.closePath();
    ctx.fillStyle = style.bg; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = style.fg; ctx.stroke();
    ctx.fillStyle = style.fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `600 ${fontSize}px "Grandstander", "Nunito", system-ui, sans-serif`;
    lines.forEach((l, i) => ctx.fillText(l, cv.width / 2, y + pad * 0.7 + lh * (i + 0.5) + 2));
    tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.userData = { w: cv.width, h: cv.height };
    this.labelTextures.set(key, tex);
    return tex;
  }

  _makeLabel(text, opts = {}) {
    const style = { bg: opts.bg || '#F5EBD7', fg: opts.fg || '#2B2A33' };
    const tex = this._labelTexture(text, style);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: true, toneMapped: false });
    const sprite = new THREE.Sprite(mat);
    const h = (opts.size || 1) * 0.95 * (tex.userData.h / 72);
    sprite.scale.set(h * (tex.userData.w / tex.userData.h), h, 1);
    sprite.renderOrder = 5;
    return { sprite, text, height: h, opts };
  }

  labelPart(part, text, opts = {}) {
    if (part.label) { this.labelGroup.remove(part.label.sprite); part.label.sprite.material.dispose(); this.labels.delete(part.label); part.label = null; }
    if (text === undefined || text === null || text === false || text === '') return;
    const label = this._makeLabel(String(text), opts || {});
    label.part = part;
    label.offset = Number(opts && opts.offset) || 0;
    part.label = label;
    label.sprite.visible = part.visible;
    this.labels.add(label);
    this.labelGroup.add(label.sprite);
    this._placeLabel(part);
  }

  _placeLabel(part) {
    const l = part.label;
    const top = (part.maxY - part.minY) / 2;
    l.sprite.position.set(part.px, part.py + top + 0.5 + l.height / 2 + l.offset, part.pz);
  }

  createLabel(spec = {}) {
    const p = toVec3(spec.pos, 'label pos', [0, 0, 0]);
    const label = this._makeLabel(String(spec.text ?? ''), { size: Number(spec.size) || 1, bg: spec.bg, fg: spec.fg });
    label.sprite.position.set(p[0], p[1], p[2]);
    label.pos = p;
    this.labels.add(label);
    this.labelGroup.add(label.sprite);
    const world = this;
    return {
      setText(t) {
        const pos = label.sprite.position.clone();
        world.labelGroup.remove(label.sprite);
        const nl = world._makeLabel(String(t), label.opts);
        label.sprite = nl.sprite; label.text = String(t);
        label.sprite.position.copy(pos);
        world.labelGroup.add(label.sprite);
      },
      setPos(v) { const q = toVec3(v, 'label pos'); label.sprite.position.set(q[0], q[1], q[2]); },
      getPos() { const q = label.sprite.position; return [q.x, q.y, q.z]; },
      destroy() { world.labelGroup.remove(label.sprite); world.labels.delete(label); },
    };
  }

  /* ---------------------------------------------------------------- set pieces */

  createCollectible(type, spec = {}) {
    const p = toVec3(spec.pos, `${type} pos`, [0, 0, 0]);
    const isGem = type === 'gem';
    const pivot = new THREE.Group();
    const inner = [];
    const P = this.art.parts;
    if (isGem) {
      // a glossy double cone reads as a cut gem
      const col = this._resolveColor(spec.color ?? 'robin blue');
      const top = P.createPartMesh({ shape: 'cone', size: [1.05, 0.7, 1.05], color: col, material: 'candy' });
      const bottom = P.createPartMesh({ shape: 'cone', size: [1.05, 0.95, 1.05], color: col, material: 'candy' });
      top.position.y = 0.35; bottom.position.y = -0.475; bottom.rotation.x = Math.PI;
      inner.push(top, bottom);
    } else {
      const coin = P.createPartMesh({ shape: 'cylinder', size: [1.2, 0.22, 1.2], color: this._resolveColor(spec.color ?? 'gold'), material: 'metal' });
      coin.rotation.x = Math.PI / 2; // coins stand on edge
      inner.push(coin);
    }
    for (const m of inner) { m.castShadow = true; m.receiveShadow = false; pivot.add(m); }
    pivot.position.set(p[0], p[1], p[2]);
    this.group.add(pivot);
    const c = {
      kind: type, x: p[0], y: p[1], z: p[2], mesh: pivot, inner,
      value: spec.value !== undefined ? Number(spec.value) || 0 : 1,
      stat: spec.stat !== undefined ? String(spec.stat) : (isGem ? 'Gems' : 'Coins'),
      onCollect: typeof spec.onCollect === 'function' ? spec.onCollect : null,
      collected: false, phase: (p[0] * 0.37 + p[2] * 0.23) % 6.28,
    };
    this.collectibles.push(c);
    if (c.stat && this.engine.game.stats.get(c.stat) === undefined) this.engine.setStat(c.stat, 0);
    return c;
  }

  removeCollectible(c) {
    if (c.collected) return;
    c.collected = true;
    this.group.remove(c.mesh);
    if (c.inner) for (const m of c.inner) this._dispose(m);
  }

  createDecor(spec = {}) {
    const kind = String(spec.kind ?? spec[0] ?? 'tree').toLowerCase();
    const p = toVec3(spec.pos, 'decor pos', [0, 0, 0]);
    const kinds = this.art.world.DECOR_KINDS;
    if (Array.isArray(kinds) && !kinds.includes(kind)) {
      const hint = suggest(kind, kinds);
      throw new Error(`Unknown decor "${kind}"${hint ? ` — did you mean "${hint}"?` : ''} Kinds are: ${kinds.join(', ')}.`);
    }
    const opts = {};
    if (spec.color !== undefined) opts.color = this._resolveColor(spec.color);
    if (spec.text !== undefined) opts.text = String(spec.text);
    if (spec.seed !== undefined) opts.seed = Number(spec.seed) || 0;
    else opts.seed = Math.abs(Math.round(p[0] * 73 + p[1] * 31 + p[2] * 197)) + this.decor.length * 7; // same level, same trees
    const group = this.art.world.buildDecor(kind, opts) || new THREE.Group();
    group.position.set(p[0], p[1], p[2]);
    if (spec.rot !== undefined) {
      if (typeof spec.rot === 'number') group.rotation.y = spec.rot * DEG;
      else { const r = toVec3(spec.rot, 'decor rot'); group.rotation.set(r[0] * DEG, r[1] * DEG, r[2] * DEG, 'YXZ'); }
    }
    if (spec.scale !== undefined) { const s = Number(spec.scale) || 1; group.scale.multiplyScalar(s); }
    this.decorGroup.add(group);
    const d = { kind, group };
    this.decor.push(d);
    const world = this;
    let blocker = null;
    if (spec.solid) {
      // an invisible cylinder so the scenery can be bumped into
      const sc = Number(spec.scale) || 1;
      const ud = group.userData || {};
      const hgt = (ud.height || 2 * sc), rad = (ud.radius || 1 * sc);
      blocker = this.createPart({ shape: 'cylinder', size: [rad * 1.6, hgt, rad * 1.6], pos: [p[0], p[1] + hgt / 2, p[2]], visible: false });
    }
    return {
      destroy() { world.decorGroup.remove(group); if (blocker) world.destroyPart(blocker); },
      setPos(v) { const q = toVec3(v, 'decor pos'); group.position.set(q[0], q[1], q[2]); },
      getPos() { return [group.position.x, group.position.y, group.position.z]; },
      group,
    };
  }

  createCheckpoint(spec = {}) {
    const p = toVec3(spec.pos, 'checkpoint pos', [0, 0, 0]);
    const pad = this.createPart({ shape: 'cylinder', size: [3, 0.3, 3], pos: [p[0], p[1] + 0.15, p[2]], color: spec.color ?? 'cream', material: 'wood' });
    let flag = null;
    try {
      flag = this.art.world.buildDecor('flag', { color: this._resolveColor('barn red') });
      flag.position.set(p[0] + 1.05, p[1] + 0.3, p[2] - 1.05);
      this.decorGroup.add(flag);
      this.decor.push({ kind: 'flag', group: flag });
    } catch (err) { flag = null; }
    const cp = {
      kind: 'checkpoint', x: p[0], y: p[1] + 0.3, z: p[2], pad, flag,
      facing: spec.facing !== undefined ? Number(spec.facing) || 0 : null,
      name: spec.name !== undefined ? String(spec.name) : null,
      active: false,
      onReach: typeof spec.onReach === 'function' ? spec.onReach : null,
      onPlayerTouch: () => this.engine.reachCheckpoint(cp),
    };
    pad.owner = cp;
    this._updateFlags(pad);
    this.checkpoints.push(cp);
    return cp;
  }

  createGoal(spec = {}) {
    const p = toVec3(spec.pos, 'goal pos', [0, 0, 0]);
    const pad = this.createPart({ shape: 'cylinder', size: [3.6, 0.3, 3.6], pos: [p[0], p[1] + 0.15, p[2]], color: spec.color ?? 'mustard', material: 'paint' });
    const star = this.createPart({ shape: 'star', size: [1.8, 1.8, 0.6], pos: [p[0], p[1] + 3.4, p[2]], color: 'mustard', material: 'neon', solid: false });
    this.spinPart(star, [0, 120, 0]);
    this.tweenPart(star, { by: [0, 0.5, 0] }, 1.1, { loop: true, yoyo: true });
    if (spec.label !== false) this.labelPart(pad, spec.label === undefined ? 'Finish' : String(spec.label), { offset: 3.9 });
    const goal = {
      kind: 'goal', x: p[0], y: p[1] + 0.3, z: p[2], pad, star, reached: false,
      message: spec.message !== undefined ? String(spec.message) : null,
      onReach: typeof spec.onReach === 'function' ? spec.onReach : null,
      onPlayerTouch: () => this.engine.reachGoal(goal),
    };
    pad.owner = goal;
    this._updateFlags(pad);
    this.goals.push(goal);
    return goal;
  }

  setSpawn(spec = {}) {
    const p = toVec3(spec.pos, 'spawn pos', [0, 3, 0]);
    this.spawn = { x: p[0], y: p[1], z: p[2], facing: Number(spec.facing) || 0, set: true };
    if (spec.pad) this.createPart({ shape: 'cylinder', size: [3, 0.3, 3], pos: [p[0], p[1] - 0.15, p[2]], color: 'cream', material: 'wood' });
    return this.spawn;
  }

  // Per-frame visual update (collectible bobbing, one step of background merging).
  animate(t) {
    if (this.mergeQueue) {
      if (this.mergeQueue === 'pending') { if (performance.now() >= this.mergeAt) { const q = this._planMerge(); this.mergeQueue = q.length ? q : null; } }
      else this._mergeNext();
    } else if (this.mergeDirty && performance.now() >= this.mergeAt) {
      this.mergeDirty = false;
      const q = this._planMerge();
      this.mergeQueue = q.length ? q : null;
    }
    const cs = this.collectibles;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      if (c.collected) continue;
      c.mesh.rotation.y = t * 2.4 + c.phase;
      c.mesh.position.y = c.y + Math.sin(t * 2.6 + c.phase) * 0.16;
    }
  }
}

const _v = new THREE.Vector3();
