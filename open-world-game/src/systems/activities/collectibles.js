// Marlow Bay — ACTIVITIES: things hidden in the world.
//   · 30 golden seashells — spinning, glinting pickups tucked into corners worth exploring (rewards at 10 / 20 / 30)
//   · 6 stunt jumps       — the three ramps the city already has plus three of our own; air distance is scored,
//                            a good launch gets a slow-motion beat and a side-on camera
//   · 5 postcard spots    — press E to frame a short cinematic shot that names the place
// Idle cost: one instanced mesh + one points cloud, a 10 Hz pickup test and an airborne flag check per step.
import * as THREE from 'three';
import { clamp, lerp, smoothstep, settle, forwardOf, rightOf, canvasTexture, money, TAU } from './lib.js';

const SHELL_REWARDS = [{ at: 10, cash: 400, line: 'Ten down. Mama Tide wants them for the counter.' }, { at: 20, cash: 900, line: 'Twenty! The gulls are starting to follow you.' }, { at: 30, cash: 2500, line: 'Every shell in the bay. Fresh Coat mixed a gold just for you.' }];
const MEDALS = [{ id: 'gold', label: 'Gold', cash: 350, tone: 'gold' }, { id: 'silver', label: 'Silver', cash: 200, tone: '' }, { id: 'bronze', label: 'Bronze', cash: 100, tone: 'coral' }];
const UP = new THREE.Vector3(0, 1, 0);

export function createCollectibles(A) {
  const { game, world, M } = A;
  const L = world.layout || {};
  const KERB = world.kerb || 0.15;
  const group = new THREE.Group(); group.name = 'collectibles';
  A.group.add(group);
  const poiRear = (id, extra = 2.6, side = 0) => {
    const p = world.poi(id), b = p && p.building;
    if (!b) return null;
    const f = forwardOf(b.rot), r = rightOf(b.rot);
    return [b.x - f.x * (b.depth / 2 + extra) + r.x * side, b.z - f.z * (b.depth / 2 + extra) + r.z * side];
  };
  const poiSide = (id, extra = 2.6) => {
    const p = world.poi(id), b = p && p.building;
    if (!b) return null;
    const r = rightOf(b.rot);
    return [b.x + r.x * (b.width / 2 + extra), b.z + r.z * (b.width / 2 + extra)];
  };

  // ================================================================================================ stunts (first: shells hang over them)
  const stunts = [];
  const STUNT_NAMES = { park: ['greenfield', 'Greenfield Hop'], strand: ['sandblaster', 'The Sandblaster'], docks: ['container', 'Container Leap'] };
  for (const r of world.ramps || []) {
    const d = world.districtAt(r.x, r.z);
    const nm = STUNT_NAMES[d] || [`ramp-${stunts.length + 1}`, 'Back-lot Kicker'];
    if (stunts.some((s) => s.id === nm[0])) nm[0] = `${nm[0]}-${stunts.length + 1}`;
    stunts.push({ id: nm[0], name: nm[1], x: r.x, z: r.z, heading: r.heading, w: r.w || 4, l: r.l || 6, h: r.h || 1.6, baseY: world.heightAt(r.x - Math.sin(r.heading) * (r.l || 6) * 0.6, r.z - Math.cos(r.heading) * (r.l || 6) * 0.6, 1), own: false });
  }
  const ownColliders = [], ownPatches = [];
  function addRamp(id, name, x, z, heading, opts = {}) {
    if (stunts.length >= 6 && !opts.force) return null;
    let info = (M.PROP_INFO && M.PROP_INFO.ramp && M.PROP_INFO.ramp.ramp) || null;
    let mesh = null;
    try { mesh = M.buildProp('ramp', { seed: 40 + stunts.length, color: opts.color }); info = (mesh.userData && mesh.userData.ramp) || info; } catch (err) { mesh = null; }
    const r = info || { w: 4, l: 6, h: 1.6 };
    const baseY = opts.y !== undefined ? opts.y : world.heightAt(x, z, opts.yRef !== undefined ? opts.yRef : 1);
    if (mesh) { mesh.position.set(x, baseY, z); mesh.rotation.y = heading; mesh.updateMatrixWorld(true); mesh.traverse((o) => { o.matrixAutoUpdate = false; }); group.add(mesh); }
    const patch = { x, z, c: Math.cos(heading), s: Math.sin(heading), hw: r.w / 2, hl: r.l / 2, y0: baseY, y1: baseY + r.h };
    patch.r = Math.hypot(patch.hw, patch.hl) + 0.5;
    world.patches.push(patch); ownPatches.push(patch);
    const f = forwardOf(heading);
    // the tall end is a wall for anything at ground level — but low enough that a car coming up the deck never clips it
    ownColliders.push(world.colliders.addBox(x + f.x * (r.l / 2 + 0.15), z + f.z * (r.l / 2 + 0.15), r.w, 0.3, { rot: heading, y0: baseY - 0.5, y1: baseY + 0.45, tag: 'prop' }));
    const s = { id, name, x, z, heading, w: r.w, l: r.l, h: r.h, baseY, own: true, sea: !!opts.sea };
    stunts.push(s);
    return s;
  }
  /** slide a candidate along its approach line until the run-up and the landing are both clear */
  function clearRun(x, z, heading, before = 34, after = 26, tries = [0, 14, -14, 28, -28, 42, -42]) {
    const f = forwardOf(heading), r = rightOf(heading);
    for (const off of tries) {
      const cx = x + r.x * off, cz = z + r.z * off;
      let ok = true;
      for (let d = -before; d <= after && ok; d += 3) {
        const px = cx + f.x * d, pz = cz + f.z * d;
        if (world.isWater(px, pz) || !world.colliders.isFree(px, pz, 2.2, world.heightAt(px, pz, 1), 1.6)) ok = false;
      }
      if (ok) return { x: cx, z: cz };
    }
    return null;
  }
  {
    // (4) straight off the end of the Strand, over the quay edge and into the bay
    const ap0 = L.apron, zS = ((L.ZL || []).find((q) => q.name === 'The Strand') || { p: 250 }).p;
    if (ap0) {
      const x = ap0.x1 - 9, z = zS + 9;
      let ok = true;
      for (let d = 4; d <= 56 && ok; d += 2.5) if (!world.colliders.isFree(x - d, z, 1.5, world.kerb || 0.15, 1.6)) ok = false;
      if (ok && world.isWater(ap0.x1 + 4, z)) addRamp('send-off', 'The Send-off', x, z, Math.PI / 2, { y: world.heightAt(x, z, 1), sea: true, color: '#EF6F57' });
    }
    // (5) along the east beach
    const bw = L.boardwalk;
    if (bw) { const c = clearRun(318, bw.z1 + 17, -Math.PI / 2, 40, 30, [0, 4, -4, 8]); if (c) addRamp('driftwood', 'Driftwood Kicker', c.x, c.z, -Math.PI / 2, { color: '#19A7A8' }); }
    // (6) up the quay, towards Berth 1
    const ap = L.apron;
    if (ap) { const c = clearRun(ap.x0 + 9, -150, Math.PI, 40, 30, [0, 3, -3, 6]) || clearRun(ap.x0 + 9, -380, Math.PI, 40, 30, [0, 3, -3]); if (c) addRamp('berth-one', 'Berth One Booster', c.x, c.z, Math.PI, { color: '#F7C531' }); }
    // top up to six if something above did not fit
    const spare = [[L.park ? L.park.x + 60 : 0, L.park ? L.park.z + 60 : 0, 0, 'lawn-two', 'Lawn Launcher'], [-250, 310, Math.PI / 2, 'west-sands', 'West Sands']];
    for (const [x, z, hd, id, name] of spare) { if (stunts.length >= 6) break; const c = clearRun(x, z, hd, 30, 24); if (c) addRamp(id, name, c.x, c.z, hd); }
  }
  // The city's own ramps have that back wall reaching almost to the lip (deck height − 0.25 m): the nose of an ordinary
  // saloon is still below that when it gets there, so the ramp punts the car backwards instead of launching it.
  // Lower those walls the same way (run-time tweak of the collider; nothing in the engine files changes).
  for (const s of stunts) {
    if (s.own) continue;
    const f = forwardOf(s.heading), wx = s.x + f.x * (s.l / 2 + 0.15), wz = s.z + f.z * (s.l / 2 + 0.15);
    for (const c of world.colliders.queryCircle(wx, wz, 0.6)) {
      if (c.shape === 'box' && c.tag === 'prop' && Math.min(c.hw, c.hd) < 0.3 && c.y1 > s.baseY + 0.45 && c.y1 < s.baseY + s.h + 0.1) c.y1 = s.baseY + 0.45;
    }
  }
  for (const s of stunts) {
    s.bronze = 9; s.silver = s.sea ? 24 : 18; s.gold = s.sea ? 38 : 28;
    const f = forwardOf(s.heading);
    s.topX = s.x + f.x * s.l / 2; s.topZ = s.z + f.z * s.l / 2;
    s.blip = game.markers.addBlip({ x: s.x, z: s.z, kind: 'poi', label: `Stunt jump · ${s.name}` });
  }

  // ================================================================================================ seashells
  function shellSpots() {
    const out = [];
    const add = (id, p, o = {}) => { if (p) out.push({ id, x: p[0], z: p[1], ...o }); };
    const pier = world.pier, br = world.bridge, PT = L.point, EL = L.ellipse, ap = L.apron, bw = L.boardwalk, park = L.park, plaza = L.plaza;
    if (pier) {
      add('pier-end', [pier.x - pier.w / 2 + 1.1, pier.z1 - 1.6], { deck: true });
      add('under-pier', [pier.x + 1.2, pier.z0 + 10], { under: true });
    }
    if (PT) {
      add('lighthouse-back', [PT.x + 2.5, PT.z + 22 + 12.5]);
      add('point-west', [PT.x - 46, PT.z + 10]);
    }
    if (br) {
      // on dry ground beneath the first span if there is any, otherwise tucked against the ramp wall
      let spot = null;
      for (let z = br.z0 + 2; z < br.z0 + 22 && !spot; z += 2) for (const dx of [0, 3, -3]) if (!world.isWater(br.x + dx, z) && world.heightAt(br.x + dx, z, 0) > world.seaLevel + 0.25) { spot = [br.x + dx, z]; break; }
      add('under-bridge', spot || [br.x + br.w / 2 + 2.6, br.z0 - 6], { under: true });
      add('bridge-mid', [br.x - br.w / 2 + 0.85, (br.z0 + br.z1) / 2 + 9], { deck: true });
    }
    if (EL) {
      add('viewpoint', [EL.cx - EL.a - 10.5, EL.cz + 3]);
      add('radio-mast', [EL.cx - 62 + 4.5, EL.cz + 6 - 4.5]);
      add('headland-palms', [EL.cx - 96, EL.cz + 118]);
      add('corniche-north', [EL.cx - 72, EL.cz - 150]);
    }
    if (park) {
      add('bandstand', [park.x + 38, park.z - 92 + 9.2]);
      add('pond-bank', [park.x - 36 - 31.5, park.z + 12]);
    }
    const sPark = stunts.find((s) => s.id === 'greenfield'), sQuay = stunts.find((s) => s.id === 'container');
    if (sPark) { const f = forwardOf(sPark.heading); add('park-air', [sPark.topX + f.x * 6.5, sPark.topZ + f.z * 6.5], { air: sPark.baseY + sPark.h + 1.7 }); }
    if (sQuay) { const f = forwardOf(sQuay.heading); add('quay-air', [sQuay.topX + f.x * 8, sQuay.topZ + f.z * 8], { air: sQuay.baseY + sQuay.h + 2.0 }); }
    if (plaza) add('clock-tower', [plaza.x + 0.5, plaza.z0 + 5.2]);
    add('market-back', poiRear('market'));
    add('patrol-back', poiRear('police'));
    add('garage-yard', poiRear('garage'));
    add('cab-depot', poiSide('taxi'));
    add('mama-kitchen', poiRear(world.poi('mama-tide') ? 'mama-tide' : 'diner'));
    add('home-yard', poiRear('home', 3.2));
    if (ap) {
      add('quay-south', [ap.x1 - 4.5, ap.z1 - 6.5]);
      add('quay-north', [ap.x1 - 4.5, ap.z0 + 6.5]);
      add('container-gap', [ap.x0 + 22.6, 40]);
      add('crane-legs', [ap.x1 - 20, -230]);
    }
    if (bw) {
      add('lifeguard', [-70 + 4.6, bw.z1 + 31]);
      add('east-boats', [346, bw.z1 + 34]);
      add('ferris-back', [136, bw.z1 + 28], { deck: true });
      add('driftwood', [262 + 12.5, bw.z1 - 8.5]);
    }
    if (world.hull) add('north-verge', [-250, world.hull.z0 - 13]);
    // alternates, used only when one of the above does not fit the city as built
    const court = (x, z) => { const b = L.blockAt ? L.blockAt(x, z) : null; return b ? [b.x, b.z] : null; };
    add('downtown-court', court(132, -67), { alt: true });
    add('oldtown-court', court(-337, 22), { alt: true });
    if (bw) add('west-boats', [-404, bw.z1 + 32], { alt: true });
    add('gas-pumps', poiSide('gas', 3.5), { alt: true });
    if (plaza) add('plaza-statue', [plaza.x - 12, plaza.z + 2], { alt: true });
    add('paint-back', poiRear('paint'), { alt: true });
    return out;
  }
  function placeShell(s) {
    if (s.air !== undefined) return { id: s.id, x: s.x, z: s.z, y: s.air, air: true };
    if (s.deck) { return { id: s.id, x: s.x, z: s.z, y: world.heightAt(s.x, s.z, Infinity) + 0.95 }; }
    const yRef = s.under ? 0.4 : Infinity;
    const y0 = world.heightAt(s.x, s.z, yRef);
    const st = settle(world, s.x, s.z, 0.75, 8, s.under ? y0 : undefined);
    if (!st.ok) return null;
    const y = world.heightAt(st.x, st.z, yRef);
    if (y < world.seaLevel + 0.15) return null;
    return { id: s.id, x: st.x, z: st.z, y: y + 0.95, under: !!s.under };
  }
  const shells = [];
  {
    const spots = shellSpots(), primary = spots.filter((s) => !s.alt), alts = spots.filter((s) => s.alt);
    for (const s of primary) { const p = placeShell(s); if (p) shells.push(p); }
    for (const s of alts) { if (shells.length >= 30) break; const p = placeShell(s); if (p) shells.push(p); }
    // last resort: quiet sidewalk corners, so the count is always 30
    for (let i = 0; shells.length < 30 && i < 200; i++) {
      const p = world.randomSidewalkPoint();
      if (shells.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 90)) continue;
      const pl = placeShell({ id: `corner-${i}`, x: p.x, z: p.z });
      if (pl) shells.push(pl);
    }
    shells.length = Math.min(shells.length, 30);
    shells.forEach((s, i) => { s.index = i; s.phase = (i * 2.399) % TAU; s.found = false; });
  }

  // one instanced scallop + one cloud of glints for all of them
  function shellGeometry() {
    const ribs = 7, n = ribs * 2 + 1, R = 0.46, spread = 1.28;
    const pos = [], col = [];
    const cA = new THREE.Color('#F7C531'), cB = new THREE.Color('#FFE594'), cC = new THREE.Color('#E3A53A');
    const rim = (i, zs) => {
      const a = -spread + (2 * spread * i) / (n - 1), ridge = i % 2 === 0;
      const r = R * (ridge ? 1 : 0.9) * (0.9 + 0.1 * Math.cos(a));
      return [Math.sin(a) * r, -0.3 + Math.cos(a) * r, zs * (ridge ? 0.13 : 0.045) * (0.55 + 0.45 * Math.cos(a))];
    };
    const tri = (a, b, c, color) => { pos.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) col.push(color.r, color.g, color.b); };
    for (const zs of [1, -0.55]) {
      const H = [0, -0.34, zs * 0.03];
      for (let i = 0; i < n - 1; i++) { const p = rim(i, zs), q = rim(i + 1, zs); if (zs > 0) tri(H, q, p, i % 2 ? cA : cB); else tri(H, p, q, i % 2 ? cC : cA); }
    }
    // the little hinge
    const hx = 0.13, hy0 = -0.4, hy1 = -0.3, hz = 0.05;
    const box = [[-hx, hy0, hz], [hx, hy0, hz], [hx, hy1, hz], [-hx, hy1, hz], [-hx, hy0, -hz], [hx, hy0, -hz], [hx, hy1, -hz], [-hx, hy1, -hz]];
    for (const [a, b, c, d] of [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]]) { tri(box[a], box[b], box[c], cC); tri(box[a], box[c], box[d], cC); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  const shellMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.42, metalness: 0.2, emissive: 0xe3a53a, emissiveIntensity: 0.5, side: THREE.DoubleSide });
  const shellMesh = new THREE.InstancedMesh(shellGeometry(), shellMat, Math.max(1, shells.length));
  shellMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shellMesh.frustumCulled = false; shellMesh.name = 'seashells';
  const glintTex = canvasTexture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,246,200,1)'); g.addColorStop(0.18, 'rgba(255,224,130,.75)'); g.addColorStop(0.5, 'rgba(247,197,49,.22)'); g.addColorStop(1, 'rgba(247,197,49,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(255,250,225,.9)'; c.lineCap = 'round';
    for (const [w, len] of [[2.2, 30], [1.2, 20]]) { c.lineWidth = w; c.beginPath(); c.moveTo(32 - len, 32); c.lineTo(32 + len, 32); c.moveTo(32, 32 - len); c.lineTo(32, 32 + len); c.stroke(); c.rotate(0); }
  });
  const glintPos = new Float32Array(Math.max(1, shells.length) * 3);
  const glintGeo = new THREE.BufferGeometry(); glintGeo.setAttribute('position', new THREE.BufferAttribute(glintPos, 3));
  const glintMat = new THREE.PointsMaterial({ map: glintTex, size: 2.4, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfff0b8, fog: true, opacity: 0.9 });
  const glints = new THREE.Points(glintGeo, glintMat); glints.frustumCulled = false; glints.renderOrder = 14; glints.name = 'seashell-glints';
  group.add(shellMesh, glints);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.22), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  function refreshShells() {
    const found = new Set(A.state.shells);
    for (const s of shells) {
      s.found = found.has(s.id); s.pop = 0;
      if (s.found) { shellMesh.setMatrixAt(s.index, ZERO); glintPos[s.index * 3 + 1] = -999; }
      else {
        _q.setFromAxisAngle(UP, s.phase).multiply(_q2);
        shellMesh.setMatrixAt(s.index, _m.compose(_p.set(s.x, s.y, s.z), _q, _s.set(1, 1, 1)));
        glintPos[s.index * 3] = s.x; glintPos[s.index * 3 + 1] = s.y + 0.1; glintPos[s.index * 3 + 2] = s.z;
      }
    }
    shellMesh.instanceMatrix.needsUpdate = true; glintGeo.attributes.position.needsUpdate = true;
  }
  let shellT = 0, animT = 0;
  function animateShells(dt) {
    animT += dt;
    const cam = game.camera.camera.position;
    let dirty = false;
    for (let i = 0; i < shells.length; i++) {
      const s = shells[i];
      if (s.found && s.pop <= 0) continue;
      const dx = s.x - cam.x, dz = s.z - cam.z;
      if (dx * dx + dz * dz > 19600 && s.pop <= 0) continue;                 // 140 m
      let scale = 1, lift = Math.sin(animT * 2.1 + s.phase) * 0.12;
      if (s.pop > 0) { s.pop -= dt; const k = 1 - Math.max(0, s.pop) / 0.45; scale = (1 + k * 1.4) * (1 - k * k); lift += k * 1.5; if (s.pop <= 0) scale = 0; }
      _q.setFromAxisAngle(UP, animT * (s.pop > 0 ? 14 : 2.3) + s.phase).multiply(_q2);
      shellMesh.setMatrixAt(i, _m.compose(_p.set(s.x, s.y + lift, s.z), _q, _s.set(scale, scale, scale)));
      dirty = true;
    }
    if (dirty) shellMesh.instanceMatrix.needsUpdate = true;
    glintMat.size = 2.2 + Math.sin(animT * 3.3) * 0.5;
  }
  function collectShell(s, quiet = false) {
    if (!s || s.found) return false;
    s.found = true; s.pop = 0.45;
    glintPos[s.index * 3 + 1] = -999; glintGeo.attributes.position.needsUpdate = true;
    if (!A.state.shells.includes(s.id)) A.state.shells.push(s.id);
    const n = A.state.shells.length, total = shells.length;
    if (game.fx) { game.fx.burst(s.x, s.y, s.z, 0xf7c531, 16, 4.5); game.fx.burst(s.x, s.y + 0.3, s.z, 0xfff0b8, 8, 2.5); }
    A.play('pickup', { x: s.x, z: s.z }); setTimeout(() => A.play('checkpoint', { rate: 1.5, volume: 0.6 }), 110);
    if (!quiet) A.toast(`Golden seashell · ${n} of ${total}`, 'info');
    const rw = SHELL_REWARDS.find((r) => r.at === n);
    if (rw && A.state.shellRewards < rw.at) {
      A.state.shellRewards = rw.at;
      A.ui.splash({ kicker: 'Golden seashells', title: `${n} of ${total}`, accent: `+${money(rw.cash)}`, sub: rw.line, tone: 'gold', seconds: 4.2 });
      A.pay(rw.cash, `${n} golden seashells`);
    }
    return true;
  }
  function checkShells() {
    const p = game.player, v = p.vehicle;
    const px = p.pos.x, pz = p.pos.z, py = (v ? v.pos.y : p.pos.y);
    const reach = v ? 2.2 + v.half.w : 1.45, r2 = reach * reach;
    for (let i = 0; i < shells.length; i++) {
      const s = shells[i];
      if (s.found) continue;
      const dx = s.x - px, dz = s.z - pz;
      if (dx * dx + dz * dz > r2) continue;
      const dy = s.y - py;
      if (dy < -1.6 || dy > (v ? 3.0 : 2.6)) continue;
      collectShell(s);
    }
  }

  // ================================================================================================ stunt jumps
  let jump = null, wasAir = false, lastStunt = null;
  function medalFor(s, d) { return d >= s.gold ? MEDALS[0] : d >= s.silver ? MEDALS[1] : d >= s.bronze ? MEDALS[2] : null; }
  function updateStunts(dt) {
    const v = game.player.vehicle;
    if (!v) { jump = null; wasAir = false; return; }
    if (!jump) {
      if (v.airborne && !wasAir) {
        const sp = Math.hypot(v.vel.x, v.vel.z);
        if (sp > 6) for (const s of stunts) {
          const dx = v.pos.x - s.topX, dz = v.pos.z - s.topZ;
          if (dx * dx + dz * dz > 64) continue;
          const f = forwardOf(s.heading);
          if ((v.vel.x * f.x + v.vel.z * f.z) / sp < 0.7) continue;
          jump = { s, x0: v.pos.x, z0: v.pos.z, y0: v.pos.y, t: 0, speed: sp, v };
          // will it be a good one? (ballistic guess from the launch)
          const vy = v.vel.y, drop = Math.max(0.2, v.pos.y - s.baseY + 0.1), tf = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * 21 * drop))) / 21;
          jump.guess = sp * tf;
          if (jump.guess >= s.silver * 0.92) startBeat(jump, tf);
          break;
        }
      }
    } else {
      jump.t += dt;
      const d = Math.hypot(v.pos.x - jump.x0, v.pos.z - jump.z0);
      if (v !== jump.v) jump = null;
      else if (v.sunk) { finishJump(d, true); }
      else if (!v.airborne) { finishJump(d, false); }
      else if (jump.t > 9) jump = null;
    }
    wasAir = v.airborne;
  }
  function startBeat(j, flight) {
    const v = j.v, s = j.s, f = forwardOf(s.heading), r = rightOf(s.heading);
    A.slowmo(0.3, Math.min(1.6, Math.max(0.8, flight * 1.5)));
    A.play('jump', { rate: 0.6, volume: 0.9 });
    // a fixed camera beside (or beyond) the flight, wherever there is a clear view; thin poles do not count
    const solid = (c) => !c.soft && c.y1 > 1.6 && (c.shape !== 'circle' || c.r > 0.7);
    const clear = (ax, az, bx, bz) => world.colliders.lineOfSight(ax, az, bx, bz, solid);
    const cands = [];
    for (const [along, out] of [[0.55, 12], [0.4, 10], [0.75, 13], [0.55, 17], [0.25, 9]]) for (const sd of [1, -1]) cands.push([j.x0 + f.x * j.guess * along + r.x * sd * out, j.z0 + f.z * j.guess * along + r.z * sd * out]);
    for (const sd of [1, -1]) cands.push([j.x0 + f.x * (j.guess + 11) + r.x * sd * 3.5, j.z0 + f.z * (j.guess + 11) + r.z * sd * 3.5]);     // head-on, past the landing
    const mx = j.x0 + f.x * j.guess * 0.5, mz = j.z0 + f.z * j.guess * 0.5, ex = j.x0 + f.x * j.guess, ez = j.z0 + f.z * j.guess;
    let cam = null;
    for (const [cx, cz] of cands) {
      if (!world.colliders.isFree(cx, cz, 0.8, world.heightAt(cx, cz, 30), 2.5)) continue;
      if (clear(mx, mz, cx, cz) && clear(j.x0, j.z0, cx, cz) && clear(ex, ez, cx, cz)) { cam = [cx, cz]; break; }
    }
    if (!cam) return;
    const cx = cam[0], cz = cam[1], cy = Math.max(world.heightAt(cx, cz, 30), world.seaLevel) + 1.25;
    let t = 0, after = 0;
    j.cine = (dt, c) => {
      t += dt;
      if (jump !== j) after += dt;                 // hold a moment after the wheels touch, then hand the camera back
      if (t > 6 || after > 0.55 || game.player.vehicle !== v) { if (A.cine === j.cine) A.cine = null; return; }
      c.position.set(cx, cy + t * 0.25, cz);
      c.up.set(0, 1, 0);
      c.lookAt(v.group.position.x, v.group.position.y + 0.6, v.group.position.z);
      if (Math.abs(c.fov - 42) > 0.01) { c.fov = 42; c.updateProjectionMatrix(); }
    };
    A.cine = j.cine;
  }
  function finishJump(dist, splash) {
    const j = jump; jump = null;
    if (!j) return;
    const s = j.s;
    lastStunt = { id: s.id, distance: +dist.toFixed(2), splash: !!splash, speed: +j.speed.toFixed(1), guess: +(j.guess || 0).toFixed(1) };
    if (dist < 4) return;
    const prev = A.state.stunts[s.id] || 0;
    const medal = medalFor(s, dist), prevMedal = medalFor(s, prev);
    const record = dist > prev + 0.05;
    if (medal && record) A.state.stunts[s.id] = +dist.toFixed(1);
    let cash = 0;
    if (medal && (!prevMedal || MEDALS.indexOf(medal) < MEDALS.indexOf(prevMedal))) cash = medal.cash - (prevMedal ? prevMedal.cash : 0);
    const sub = !medal ? `Bronze starts at ${s.bronze} m — bring more speed` : record ? (prev ? `New best — was ${prev.toFixed(1)} m` : (splash ? 'Fished out with honours' : 'First clean landing')) : `Your best here is ${prev.toFixed(1)} m`;
    A.ui.splash({ kicker: `Stunt jump · ${s.name}`, title: `${dist.toFixed(1)} m`, accent: medal ? medal.label : '', sub, tone: medal ? medal.tone : '', seconds: 3.4 });
    if (medal) A.play('checkpoint', { rate: medal.id === 'gold' ? 1.4 : 1.1 });
    if (cash > 0) setTimeout(() => A.pay(cash, `${medal.label} · ${s.name}`), 500);
    if (record && medal && Object.keys(A.state.stunts).length === stunts.length && !A.state.allStunts) { A.state.allStunts = true; setTimeout(() => A.toast('Every stunt jump in the bay landed. Dex wants a word about suspension.', 'info'), 2600); }
  }

  // ================================================================================================ postcards
  const cards = [];
  {
    const pier = world.pier, PT = L.point, EL = L.ellipse, ap = L.apron, plaza = L.plaza, bw = L.boardwalk;
    const add = (c) => cards.push(c);
    if (pier) add({ id: 'pier', name: 'Marlow Pier', blurb: 'A hundred and fifty metres of planks, one kiosk, and the best view of the Strand there is.', x: pier.x + 1.8, z: pier.z1 - 11, deck: true,
      cam0: [pier.x + 30, 7.5, pier.z1 + 20], cam1: [pier.x + 16, 12, pier.z1 + 31], look: [pier.x + 46, 13, (bw ? bw.z0 : 262) - 6], fov: 46 });
    if (EL) add({ id: 'corniche', name: 'The Corniche', blurb: 'Where the road leans out over the sea and everyone suddenly drives like they are in a film.', x: EL.cx - EL.a + 10.5, z: EL.cz - 13,
      cam0: [EL.cx - EL.a - 30, 14, EL.cz - 74], cam1: [EL.cx - EL.a - 36, 22, EL.cz - 52], look: [EL.cx - EL.a * 0.62, 3, EL.cz + 96], fov: 50 });
    if (PT) add({ id: 'lantern', name: 'Lantern Point', blurb: 'The light has swept the bay every night since before the bridge. Sergeant Bram says it sees everything.', x: PT.x + 9.5, z: PT.turnZ + 4,
      cam0: [PT.x + 50, 3.2, PT.turnZ - 6], cam1: [PT.x + 40, 7.5, PT.turnZ - 20], look: [PT.x - 2, 13.5, PT.z + 21], fov: 44 });
    if (plaza) add({ id: 'plaza', name: 'Plaza Mercado', blurb: 'The Old Town clock runs four minutes slow. Nobody has ever been late for anything.', x: plaza.x + 13, z: plaza.z + 15,
      cam0: [plaza.x + 15, 2.3, plaza.z + 29], cam1: [plaza.x + 8, 5.2, plaza.z + 36], look: [plaza.x - 1, 12, plaza.z0 + 12], fov: 48 });
    if (ap) add({ id: 'quay', name: 'Marlow Quay', blurb: 'Three cranes, one tide table and Captain Ines, who would rather you did not write any of this down.', x: ap.x0 + 11, z: -178,
      cam0: [ap.x0 + 3, 5, -128], cam1: [ap.x0 + 9, 11, -144], look: [ap.x1 - 12, 15, -234], fov: 50 });
  }
  let nearCard = null, shot = null;
  const easelGeo = (() => {
    // a little wooden easel holding an empty picture frame
    const parts = [];
    const box = (w, hh, d, x, y, z, rx = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, hh, d); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); parts.push(g); };
    box(0.07, 1.75, 0.07, -0.42, 0.86, 0.05, -0.12, -0.1); box(0.07, 1.75, 0.07, 0.42, 0.86, 0.05, -0.12, 0.1); box(0.07, 1.7, 0.07, 0, 0.83, -0.42, 0.34);
    box(1.0, 0.07, 0.12, 0, 0.82, 0.13);
    const frame = [[1.1, 0.09, 0.07, 0, 1.68, 0.07], [1.1, 0.09, 0.07, 0, 0.92, 0.12], [0.09, 0.76, 0.07, -0.5, 1.3, 0.095], [0.09, 0.76, 0.07, 0.5, 1.3, 0.095]];
    const split = parts.length;
    for (const f of frame) box(...f);
    const pos = [], col = [], cw = new THREE.Color('#9A6A3A'), cf = new THREE.Color('#EF6F57');
    parts.forEach((g, i) => { const ng = g.toNonIndexed(), a = ng.attributes.position.array; const c = i < split ? cw : cf; for (let k = 0; k < a.length; k += 3) { pos.push(a[k], a[k + 1], a[k + 2]); col.push(c.r, c.g, c.b); } g.dispose(); ng.dispose(); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    return g;
  })();
  const easelMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
  const cardPrompt = () => A.prompt('postcard', { key: 'E', label: `Frame a postcard · ${nearCard.name}` }, () => { if (nearCard) shoot(nearCard); });
  for (const c of cards) {
    const st = c.deck ? { x: c.x, z: c.z, ok: true } : settle(world, c.x, c.z, 1.2, 8);
    c.x = st.x; c.z = st.z; c.y = world.heightAt(c.x, c.z, Infinity);
    const look = Math.atan2(c.look[0] - c.x, c.look[2] - c.z);
    const m = new THREE.Mesh(easelGeo, easelMat);
    const off = rightOf(look);
    m.position.set(c.x + off.x * 1.9, c.y, c.z + off.z * 1.9); m.rotation.y = look + Math.PI; m.castShadow = true;
    m.updateMatrixWorld(true); m.matrixAutoUpdate = false; group.add(m);
    c.marker = game.markers.add({ x: c.x, z: c.z, y: c.y, kind: 'poi', color: 0x19a7a8, radius: 2.4, label: `Postcard spot · ${c.name}`, beam: false,
      onEnter: () => { nearCard = c; if (!shot) cardPrompt(); }, onExit: () => { if (nearCard === c) { nearCard = null; A.prompt('postcard', null); } } });
  }
  const _look = new THREE.Vector3(), _c0 = new THREE.Vector3(), _c1 = new THREE.Vector3();
  function shoot(c) {
    if (shot || game.state !== 'playing' || game.ui.blocking || A.ui.panel.open) return false;
    const p = game.player, v = p.vehicle;
    if (v && Math.abs(v.speed) > 4) { A.toast('Pull up first — postcards do not do motion blur', 'warn'); return false; }
    const first = !A.state.postcards.includes(c.id);
    shot = { c, t: 0, dur: 5.4, done: false, v, first, fov: game.camera.camera.fov };
    p.enabled = false; if (v) v.hold = true;
    A.prompt('postcard', null);
    try { game.ui.hideHUD(); } catch (err) { /* ignore */ }
    shot.markers = game.markers.group.visible; game.markers.group.visible = false;      // no beams or rings in the picture
    const n = A.state.postcards.length + (first ? 1 : 0);
    A.ui.postcard.show({ title: c.name, blurb: c.blurb, stamp: `${n}/${cards.length}`, stampLabel: first ? 'New postcard' : 'Postcards', onSkip: () => { if (shot && shot.t > 0.6 && !shot.done) shot.t = Math.max(shot.t, shot.dur - 0.01); } });
    A.play('ui-select');
    _c0.fromArray(c.cam0); _c1.fromArray(c.cam1);
    A.cine = (dt, cam) => {
      if (!shot) return;
      const k = smoothstep(0, 1, shot.t / shot.dur);
      cam.position.lerpVectors(_c0, _c1, k);
      const floor = Math.max(world.heightAt(cam.position.x, cam.position.z, 60), world.seaLevel) + 1.2;
      if (cam.position.y < floor) cam.position.y = floor;
      cam.up.set(0, 1, 0);
      cam.lookAt(_look.fromArray(c.look));
      if (Math.abs(cam.fov - c.fov) > 0.01) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
    };
    A.addSession(cardSession);
    return true;
  }
  function endShot(silent = false) {
    const s = shot; if (!s) return;
    shot = null;
    A.cine = null;
    A.removeSession(cardSession);
    A.ui.postcard.hide();
    game.markers.group.visible = s.markers !== false;
    const p = game.player;
    p.enabled = true; if (s.v) s.v.hold = false;
    try { if (game.state === 'playing') game.ui.showHUD(); game.camera.snap(); } catch (err) { /* ignore */ }
    if (silent) return;
    const c = s.c;
    if (s.first && !A.state.postcards.includes(c.id)) {
      A.state.postcards.push(c.id);
      const n = A.state.postcards.length;
      A.toast(`Postcard ${n} of ${cards.length} · ${c.name}`, 'info');
      A.pay(60, 'Postcard');
      if (n === cards.length) setTimeout(() => { A.ui.splash({ kicker: 'Postcards', title: 'Full set', accent: '+$600', sub: 'Five corners of the bay, framed. The kiosk on the pier wants prints.', tone: 'green', seconds: 4 }); A.pay(600, 'Full set of postcards'); }, 1500);
    }
    if (nearCard) cardPrompt();
  }
  const cardSession = {
    late(dt) {
      if (!shot) return;
      shot.t += dt;
      if (!shot.done && shot.t >= shot.dur) { shot.done = true; A.ui.postcard.flash(); A.play('pickup', { rate: 0.8 }); }
      if (shot.t >= shot.dur + 0.42) endShot();
    },
  };

  // ================================================================================================ plumbing
  refreshShells();
  function update(dt) {
    shellT -= dt;
    if (shellT <= 0) { shellT = 0.1; checkShells(); }
    updateStunts(dt);
  }
  function late(dt) { animateShells(dt); }

  return {
    update, late, shells, stunts, cards,
    shellCount: shells.length, stuntCount: stunts.length, postcardCount: cards.length,
    refresh() { endShot(true); jump = null; refreshShells(); },
    stop() { endShot(true); jump = null; },
    leftovers: () => ({ postcardShot: shot ? 1 : 0, stuntInFlight: jump ? 1 : 0 }),
    hasGold: () => A.state.shells.length >= shells.length,
    debug: {
      shells: () => shells.map((s) => ({ id: s.id, x: +s.x.toFixed(1), y: +s.y.toFixed(2), z: +s.z.toFixed(1), found: s.found, air: !!s.air })),
      stunts: () => stunts.map((s) => ({ id: s.id, name: s.name, x: +s.x.toFixed(1), z: +s.z.toFixed(1), heading: +s.heading.toFixed(2), own: s.own, sea: !!s.sea, best: A.state.stunts[s.id] || 0, bronze: s.bronze, silver: s.silver, gold: s.gold })),
      postcards: () => cards.map((c) => ({ id: c.id, name: c.name, x: +c.x.toFixed(1), z: +c.z.toFixed(1), done: A.state.postcards.includes(c.id) })),
      /** stand next to shell i (does not collect it — walk or drive the last metres) */
      warpToShell(i, off = 3) { const s = shells[i]; if (!s) return false; game.teleport(s.x + off, s.z, -Math.PI / 2); if (!game.player.vehicle) { game.player.pos.y = world.heightAt(s.x + off, s.z, s.y); game.player.snap(); } return true; },
      collectShell: (i) => collectShell(shells[i]),
      /** put the player's car on the run-up of stunt i, pointing at the ramp */
      lineUp(i, back = 60) { const s = stunts[i], v = game.player.vehicle; if (!s || !v) return false; const f = forwardOf(s.heading); const x = s.x - f.x * back, z = s.z - f.z * back; game.teleport(x, z, s.heading); v.pos.y = world.heightAt(x, z, s.baseY + 0.5); v.prev.y = v.pos.y; return { x, z, heading: s.heading }; },
      lastStunt: () => lastStunt,
      clearLast: () => { lastStunt = null; },
      jumping: () => !!jump,
      warpToPostcard(i) { const c = cards[i]; if (!c) return false; game.teleport(c.x, c.z, 0); if (!game.player.vehicle) { game.player.pos.y = c.y; game.player.snap(); } return true; },
      shoot: (i) => shoot(cards[i]),
      shooting: () => !!shot,
      nearCard: () => (nearCard ? nearCard.id : null),
    },
  };
}
