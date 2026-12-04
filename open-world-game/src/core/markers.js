// Marlow Bay — world markers, minimap blips, GPS route and the HUD facade that systems talk to.
//
// const h = game.markers.add({ x, z, kind, radius = 4, color, label, onEnter, onExit, beam = true, blip = true,
//                              vehicleOnly, footOnly, once, y })          → { remove(), set({ x, z, … }), inside }
//   kind: 'mission' | 'dest' | 'pickup' | 'race' | 'garage' | 'paint-shop' | 'clothing-shop' | 'home' | 'police' | 'poi'
// const b = game.markers.addBlip({ x, z, kind, label })                    → mutable { x, z, kind, label, remove() }
// game.gps.setDestination(x, z, { label, blip = true })  /  game.gps.clear()  /  game.gps.route  /  game.gps.distance
//   → route on the minimap + animated chevrons on the road; emits 'gps:arrived' { x, z } within 10 m
// game.hud.setObjective(text | null) · setTimer(seconds | null) · setProgress({ label, value } | null) · prompt({ key, label } | null)
import * as THREE from 'three';
import { clamp, smoothstep } from './util.js';

const KIND_COLOR = { mission: 0xf7c531, dest: 0x19a7a8, pickup: 0xef6f57, race: 0x2757c9, garage: 0xf6efe2, 'paint-shop': 0xef6f57, 'clothing-shop': 0x6b3e75, home: 0x3fa45b, police: 0x2757c9, poi: 0xf6efe2 };

function gradientTexture(stops) {
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64;
  const ctx = cv.getContext('2d'), g = ctx.createLinearGradient(0, 64, 0, 0);
  for (const [o, a] of stops) g.addColorStop(o, `rgba(255,255,255,${a})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createMarkers(game) {
  const group = new THREE.Group(); group.name = 'markers';
  const list = [], blips = [];
  const ringGeo = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0);
  const beamGeo = new THREE.CylinderGeometry(0.34, 0.34, 1, 12, 1, true).translate(0, 0.5, 0);
  const discGeo = new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2);
  const ringTex = gradientTexture([[0, 0.85], [0.35, 0.35], [1, 0]]), beamTex = gradientTexture([[0, 0.7], [0.5, 0.28], [1, 0]]);
  const mats = new Map();
  function matsFor(color) {
    if (mats.has(color)) return mats.get(color);
    const base = { color, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false };
    const m = { ring: new THREE.MeshBasicMaterial({ ...base, map: ringTex }), beam: new THREE.MeshBasicMaterial({ ...base, map: beamTex }), disc: new THREE.MeshBasicMaterial({ ...base, opacity: 0.9 }) };
    mats.set(color, m); return m;
  }

  function add(opts = {}) {
    const color = new THREE.Color(opts.color !== undefined ? opts.color : KIND_COLOR[opts.kind] || 0xf7c531).getHex();
    const m = matsFor(color);
    const g = new THREE.Group();
    const ring = new THREE.Mesh(ringGeo, m.ring), disc = new THREE.Mesh(discGeo, m.disc), beam = new THREE.Mesh(beamGeo, m.beam);
    ring.renderOrder = disc.renderOrder = beam.renderOrder = 15;
    g.add(ring, disc, beam);
    group.add(g);
    const h = {
      x: opts.x || 0, z: opts.z || 0, y: opts.y, kind: opts.kind || 'mission', radius: opts.radius || 4, label: opts.label || '', color,
      onEnter: opts.onEnter || null, onExit: opts.onExit || null, beam: opts.beam !== false, blip: opts.blip !== false,
      vehicleOnly: !!opts.vehicleOnly, footOnly: !!opts.footOnly, once: !!opts.once, inside: false, removed: false, group: g, parts: { ring, disc, beam }, phase: Math.random() * 6,
      set(o) { Object.assign(h, o); place(); return h; },
      remove() { if (h.removed) return; h.removed = true; group.remove(g); const i = list.indexOf(h); if (i >= 0) list.splice(i, 1); },
    };
    function place() {
      const y = h.y !== undefined && h.y !== null ? h.y : game.world.heightAt(h.x, h.z, Infinity);
      g.position.set(h.x, y + 0.05, h.z);
      ring.scale.set(h.radius, 1.5, h.radius); disc.scale.set(h.radius, 1, h.radius); beam.visible = h.beam;
    }
    place();
    list.push(h);
    return h;
  }
  function addBlip(o = {}) {
    const b = { x: o.x || 0, z: o.z || 0, kind: o.kind || 'poi', label: o.label || '', remove() { const i = blips.indexOf(b); if (i >= 0) blips.splice(i, 1); } };
    blips.push(b); return b;
  }

  function update(t, dt, camPos) {
    const p = game.player, px = p.pos.x, pz = p.pos.z, py = p.pos.y;
    for (let i = list.length - 1; i >= 0; i--) {
      const h = list[i];
      const dx = px - h.x, dz = pz - h.z, d = Math.hypot(dx, dz);
      const ok = (!h.vehicleOnly || p.vehicle) && (!h.footOnly || !p.vehicle) && Math.abs(py - h.group.position.y) < 5;
      const inside = ok && d < h.radius && game.state === 'playing';
      if (inside && !h.inside) {
        h.inside = true;
        if (h.onEnter) { try { h.onEnter(h); } catch (err) { console.warn('[markers] onEnter threw', err); } }
        if (h.once) { h.remove(); continue; }
      } else if (!inside && h.inside) {
        h.inside = false;
        if (h.onExit) { try { h.onExit(h); } catch (err) { console.warn('[markers] onExit threw', err); } }
      }
      const pulse = 0.5 + 0.5 * Math.sin(t * 3 + h.phase);
      h.parts.ring.scale.y = 1.3 + pulse * 0.6;
      h.parts.disc.scale.setScalar(h.radius * (1 + pulse * 0.05)); h.parts.disc.scale.y = 1;
      h.parts.ring.rotation.y = t * 0.4;
      const dc = Math.hypot(camPos.x - h.x, camPos.z - h.z);
      const bs = clamp(dc / 60, 0.5, 6);
      h.parts.beam.scale.set(bs, 26 + dc * 0.18, bs);
      h.group.visible = dc < 900;
    }
  }
  const collectBlips = (out) => {
    for (const h of list) if (h.blip) out.push({ x: h.x, z: h.z, kind: h.kind, label: h.label });
    for (const b of blips) out.push({ x: b.x, z: b.z, kind: b.kind, label: b.label });
    return out;
  };
  return { group, list, blips, add, addBlip, update, collectBlips };
}

export function createGps(game) {
  const N = 44;
  const group = new THREE.Group(); group.name = 'gps';
  // chevron: a flat arrow-head pointing along +Z
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.9); shape.lineTo(1.05, -0.35); shape.lineTo(1.05, -0.95); shape.lineTo(0, 0.3); shape.lineTo(-1.05, -0.95); shape.lineTo(-1.05, -0.35); shape.closePath();
  const geo = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);          // XY → XZ (y up → +z)
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -8 });
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.frustumCulled = false; mesh.renderOrder = 12; mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(mesh);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const A = new THREE.Color(0x19a7a8), B = new THREE.Color(0xf7c531);
  const gps = { group, dest: null, route: null, distance: 0, label: '' };
  let timer = 0, blip = null;

  gps.setDestination = (x, z, opts = {}) => {
    gps.dest = { x, z }; gps.label = opts.label || '';
    if (blip) { blip.remove(); blip = null; }
    if (opts.blip !== false) blip = game.markers.addBlip({ x, z, kind: 'dest', label: opts.label || 'Destination' });
    timer = 0; recompute();
    game.bus.emit('gps:set', { x, z });
  };
  gps.clear = () => { gps.dest = null; gps.route = null; gps.distance = 0; mesh.count = 0; if (blip) { blip.remove(); blip = null; } };
  function recompute() {
    if (!gps.dest) return;
    const p = game.player.pos;
    gps.route = game.world.findPath([p.x, p.z], [gps.dest.x, gps.dest.z]);
    let d = 0;
    for (let i = 1; i < gps.route.length; i++) d += Math.hypot(gps.route[i][0] - gps.route[i - 1][0], gps.route[i][1] - gps.route[i - 1][1]);
    gps.distance = d;
  }
  gps.update = (t, dt) => {
    if (!gps.dest) return;
    const p = game.player.pos;
    if (Math.hypot(p.x - gps.dest.x, p.z - gps.dest.z) < 10) { const d = gps.dest; gps.clear(); game.bus.emit('gps:arrived', d); return; }
    timer -= dt;
    if (timer <= 0) { timer = 0.6; recompute(); }
    // chevrons along the next stretch of the route
    const r = gps.route; let n = 0;
    if (r && r.length > 1) {
      let acc = 0, next = 7;
      for (let i = 1; i < r.length && n < N; i++) {
        const ax = r[i - 1][0], az = r[i - 1][1], dx = r[i][0] - ax, dz = r[i][1] - az, l = Math.hypot(dx, dz);
        if (l < 0.01) continue;
        const heading = Math.atan2(dx, dz);
        while (next <= acc + l && n < N) {
          const k = (next - acc) / l, x = ax + dx * k, z = az + dz * k;
          const wave = 0.5 + 0.5 * Math.sin(t * 5 - next * 0.22);
          const y = game.world.heightAt(x, z, p.y + 6) + 0.09;
          _q.setFromAxisAngle(UP, heading);
          const s = 1.0 + wave * 0.22;
          _m.compose(_p.set(x, y, z), _q, _s.set(s, 1, s));
          mesh.setMatrixAt(n, _m);
          col.copy(A).lerp(B, wave).multiplyScalar(1 - smoothstep(170, 300, next) * 0.9);
          mesh.setColorAt(n, col);
          n++; next += 8.5;
        }
        acc += l;
        if (acc > 300) break;
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
  return gps;
}

export function createHud() {
  const state = { objective: null, timer: null, progress: null, prompt: null };
  return {
    state,
    setObjective(text) { state.objective = text || null; },
    setTimer(seconds) { state.timer = seconds === null || seconds === undefined ? null : Math.max(0, +seconds); },
    setProgress(p) { state.progress = p ? { label: p.label || '', value: clamp(+p.value || 0, 0, 1) } : null; },
    prompt(p) { state.prompt = p ? { key: p.key, label: p.label } : null; },
  };
}
