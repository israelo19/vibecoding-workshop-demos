// Marlow Bay — ACTIVITIES: the Boardwalk Sprint (Lola Reyes). Three street races against three named rivals:
//   strand    Strand Dash       flat out down the boulevard, hairpin at the quay, back to the pier
//   downtown  Downtown Circuit  two laps round the avenues
//   lantern   Lantern Run       docks → old town → the Strand → over the bridge to the lighthouse
// 3-2-1-go start, big gates you must take in order (the next one is lit), GPS, live position, best times saved.
// Rivals are driven by the shared brain (traffic/driver.js, style 'racer') when it is there, by ./racer.js otherwise;
// on top of either we add what makes them people: a pace of their own, a little rubber band, and mistakes.
import * as THREE from 'three';
import { PAL, clamp, forwardOf, rightOf, roundAndResample, curvatureAt, fmtTime, ordinal, money, canvasTexture, settle, angleDiff } from './lib.js';
import { createRacer } from './racer.js';

let sharedCreate = null;
(async () => {
  try {
    const url = new URL('../traffic/driver.js', import.meta.url).href;
    const head = await fetch(url, { method: 'HEAD' }).catch(() => null);
    if (!head || !head.ok) return;
    const m = await import(url);
    if (m && typeof m.createDriver === 'function') sharedCreate = m.createDriver;
  } catch (err) { /* our own brain will do */ }
})();

const RIVALS = [
  { id: 'bibi', name: 'Bibi Okafor', tag: 'Bibi', type: 'roadster', color: PAL.sunflower, pace: 1.0, cool: 0.85,
    look: { build: 'slim', skin: '#7A4A2B', hairStyle: 'puffs', hairColor: '#17120F', top: 'jacket', topColor: '#F7C531', glasses: 'shades' } },
  { id: 'nico', name: 'Nico Vale', tag: 'Nico', type: 'coupe', color: PAL.cobalt, pace: 0.965, cool: 0.6,
    look: { build: 'average', skin: '#E8B88F', hairStyle: 'quiff', hairColor: '#4A2C1A', facialHair: 'stubble', top: 'shirt', topColor: '#2757C9', glasses: 'wrap' } },
  { id: 'tomas', name: "'Tugboat' Tomas", tag: 'Tomas', type: 'muscle', color: PAL.plum, pace: 0.985, cool: 0.35,
    look: { build: 'broad', skin: '#C68A5C', hairStyle: 'bald', facialHair: 'beard', top: 'tank', topColor: '#6B3E75', hat: 'cap', hatColor: '#3B4048' } },
];
const LOLA = { build: 'slim', skin: '#D9A074', hairStyle: 'ponytail', hairColor: '#B6452C', top: 'crop', topColor: '#EF6F57', bottom: 'shorts', bottomColor: '#111C36', shoes: 'hightops', shoeColor: '#F7C531', glasses: 'none', extra: 'earrings', hat: 'none' };
const WIN = ["Lola: 'Ha! Told them the newcomer could drive.'", "Lola: 'First! Do it again, I was not filming.'", "Lola: 'That is how you take a boulevard.'"];
const PODIUM = ["Lola: 'Close. Bibi is laughing, but close.'", "Lola: 'Podium money. Buy better tyres with it.'"];
const LAST = ["Lola: 'Bring a faster car. Or the same car, faster.'", "Lola: 'Last place still gets a wave. No prize, though.'"];

export function createRaces(A) {
  const { game, world, M } = A;
  const L = world.layout || {};
  const rnd = (arr) => arr[Math.floor(A.rng() * arr.length) % arr.length];
  const X = (name, fb) => { const l = (L.XL || []).find((q) => q.name === name); return l ? l.p : fb; };
  const Z = (name, fb) => { const l = (L.ZL || []).find((q) => q.name === name); return l ? l.p : fb; };
  const group = new THREE.Group(); group.name = 'race'; A.group.add(group);

  // ================================================================================================ routes
  function buildRoutes() {
    const out = [];
    const zS = Z('The Strand', 250), zMe = Z('Mercado Avenue', 70), zB = Z('Bay Avenue', -200);
    const xQ = X('Quay Road', 460), xM = X('Marlow Avenue', 90), xF = X('Foundry Street', 265), xH = X('Harbour Way', 360), xSu = X('Sunset Avenue', -180), xC = X('Coral Way', -480);
    const startPoi = world.poi('race-start');
    const pier = world.pier, br = world.bridge, PT = L.point;
    {
      // out along the sea side of the boulevard, round the end of the quay road, back on the town side
      // the grid sits just past the first side street, so nobody launches straight into a crossing
      const x0 = (startPoi ? startPoi.x : -300) + 30, zo = zS + 4.5, zb = zS - 4.5, cx = xQ + 1, R = 6.3;
      const line = [[x0, zo], [cx - 60, zo], [cx - 13, zS + 5.4]];
      for (const deg of [90, 60, 30, 0, -30, -60, -90]) { const a = (deg * Math.PI) / 180; line.push([cx + Math.cos(a) * R, zS + Math.sin(a) * R]); }
      const fx = (pier ? pier.x : 22) + 16;
      line.push([cx - 13, zS - 5.4], [cx - 60, zb], [fx, zb]);
      out.push({ id: 'strand', name: 'Strand Dash', where: 'The Strand', prize: 320, laps: 1, radius: 9, spacing: 125, twisty: 0.25,
        blurb: 'Flat out down the boulevard, a hairpin round the end of Quay Road, and back to the pier. One mistake at the turn decides it.',
        line, runoff: [[fx - 95, zb]], start: { x: x0, z: zo, heading: Math.PI / 2 } });
    }
    {
      // anticlockwise round a square of four avenues (Mercado, Marlow, Bay, Sunset): every corner is a wide left-hander,
      // and there is room everywhere — no side streets, no kerb-parked cars on the line
      const zE = zMe + 4.0, xN = xM + 4.0, zW = zB - 4.0, xSo = xSu - 4.0;
      const S = [xSu + 42, zE], Aq = [xN, zE], B = [xN, zW], C = [xSo, zW], D = [xSo, zE];
      out.push({ id: 'downtown', name: 'Downtown Circuit', where: 'Mercado Avenue', prize: 480, laps: 2, radius: 12, spacing: 120, twisty: 1,
        blurb: 'Two laps round the avenues, four left-handers a lap: up Marlow Avenue, past Patrol HQ on Bay, back down Sunset. Wave at the sergeant.',
        line: [S, Aq, B, C, D, [S[0], S[1], 0, 'lap'], Aq, B, C, D, S], runoff: [[S[0] + 85, zE]], start: { x: S[0], z: S[1], heading: Math.PI / 2 } });
    }
    {
      const xa = xH - 4.0, zw = zMe - 4.0, xs = xSu - 4.0, zst = zS - 4.5, xb = xC - 2.0;
      const zf = br ? br.z1 - 12 : 424, zend = PT ? PT.turnZ - 5 : 480;
      out.push({ id: 'lantern', name: 'Lantern Run', where: 'Harbour Way', prize: 620, laps: 1, radius: 10, spacing: 125, twisty: 0.6,
        blurb: 'Point to point: down Harbour Way, across the old town, along the Strand and over the bridge to the lighthouse. No second lap to fix it.',
        line: [[xa, zMe - 150], [xa, zw], [xs, zw], [xs, zst], [xb, zst], [xb, zf]], runoff: [[xb, zend]], start: { x: xa, z: zMe - 150, heading: 0 } });
    }
    for (const r of out) prepare(r);
    return out;
  }
  const sampleAt = (P, s) => {
    const f = clamp(s / P.step, 0, P.n - 1.001), i = Math.floor(f), t = f - i, p = P.pts;
    const x = p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * t, z = p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * t;
    return { x, z, heading: Math.atan2(p[i * 2 + 2] - p[i * 2], p[i * 2 + 3] - p[i * 2 + 1]) };
  };
  function prepare(r) {
    const pts = r.line.map((p) => [p[0], p[1]]);
    r.raceLen = roundAndResample(pts, r.radius, 2.5).length;
    r.path = pts.concat(r.runoff);
    r.P = roundAndResample(r.path, r.radius, 2.5);
    // lap boundaries (distance along the line of every point tagged 'lap')
    r.lapS = [];
    r.line.forEach((p, i) => { if (p[3] === 'lap') r.lapS.push(roundAndResample(pts.slice(0, i + 1), r.radius, 2.5).length); });
    // gates: laps + finish are fixed, the rest are spread along the straights
    const must = [...r.lapS.map((s) => ({ s, kind: 'lap' })), { s: r.raceLen, kind: 'finish' }];
    const gates = [];
    let from = 0;
    for (const m of must) {
      const span = m.s - from, n = Math.max(1, Math.round(span / r.spacing));
      for (let k = 1; k < n; k++) {
        let s = from + (span * k) / n;
        // keep gates off corners and out of junctions (where the nearest street may be the cross street)
        const bad = (ss) => {
          if (curvatureAt(r.P, Math.round(ss / r.P.step)) > 0.012) return true;
          const q = sampleAt(r.P, ss), road = world.nearestRoad(q.x, q.z);
          if (!road || road.dist > (road.width || 12) / 2 + 1) return false;
          const a = Math.abs(angleDiff(q.heading, road.heading));
          if (a > 0.5 && a < Math.PI - 0.5) return true;
          const seg = road.segment;
          if (seg && seg.x0 !== undefined) { const len = Math.hypot(seg.x1 - seg.x0, seg.z1 - seg.z0); if (road.along < 24 || road.along > len - 24) return true; }
          return false;
        };
        for (let guard = 0; guard < 16 && bad(s); guard++) s += 6;
        if (s < m.s - 30 && !gates.some((g) => Math.abs(g.s - s) < 40)) gates.push({ s, kind: 'cp' });
      }
      gates.push(m); from = m.s;
    }
    for (const g of gates) {
      const q = sampleAt(r.P, g.s);
      g.heading = q.heading; g.x = q.x; g.z = q.z; g.width = 12;
      const road = world.nearestRoad(q.x, q.z);
      if (road && road.dist < (road.width || 12) / 2 + 1) {
        const rt = rightOf(road.heading), side = (q.x - road.x) * rt.x + (q.z - road.z) * rt.z;
        if (road.kind === 'boulevard') { const s = side >= 0 ? 1 : -1; g.x = road.x + rt.x * s * 6.2; g.z = road.z + rt.z * s * 6.2; g.width = 11.2; }
        else { g.x = road.x; g.z = road.z; g.width = Math.max(8, (road.width || 12) - 0.8); }
        // square the gate to the road, facing the way we travel
        g.heading = Math.abs(angleDiff(q.heading, road.heading)) < Math.PI / 2 ? road.heading : road.heading + Math.PI;
      } else g.width = 15;
      g.y = world.heightAt(g.x, g.z, 12);
    }
    r.gates = gates;
    // coarse footprint of the course (12 m cells, one cell of margin) — used to keep ambient traffic off it
    r.cells = new Set();
    for (let i = 0; i < r.P.n; i += 2) { const cx = Math.floor(r.P.pts[i * 2] / 12), cz = Math.floor(r.P.pts[i * 2 + 1] / 12); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) r.cells.add((cx + a) * 4096 + (cz + b)); }
    r.startGate = { x: r.start.x, z: r.start.z, heading: r.start.heading, width: 11, y: world.heightAt(r.start.x, r.start.z, 2), kind: 'finish' };
    { const road = world.nearestRoad(r.start.x, r.start.z);
      if (road && road.kind === 'boulevard') { const rt = rightOf(road.heading), s = ((r.start.x - road.x) * rt.x + (r.start.z - road.z) * rt.z) >= 0 ? 1 : -1; r.startGate.x = road.x + rt.x * s * 6.2; r.startGate.z = road.z + rt.z * s * 6.2; r.startGate.width = 11.2; }
      else if (road) { r.startGate.x = road.x; r.startGate.z = road.z; r.startGate.width = Math.max(8, (road.width || 12) - 0.8); } }
  }
  const routes = buildRoutes();
  const fmt = (s) => fmtTime(s);

  // ================================================================================================ gates (two pooled objects)
  const gateTex = canvasTexture(256, 64, (c) => {
    c.fillStyle = '#F7C531'; c.fillRect(0, 0, 256, 64);
    c.fillStyle = '#111C36';
    for (let i = 0; i < 4; i++) { const x = i * 64 + 14; c.beginPath(); c.moveTo(x, 10); c.lineTo(x + 18, 10); c.lineTo(x + 38, 32); c.lineTo(x + 18, 54); c.lineTo(x, 54); c.lineTo(x + 20, 32); c.closePath(); c.fill(); }
    c.fillRect(0, 0, 256, 5); c.fillRect(0, 59, 256, 5);
  });
  gateTex.wrapS = THREE.RepeatWrapping;
  const flagTex = canvasTexture(256, 64, (c) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#111C36' : '#F6EFE2'; c.fillRect(i * 32, j * 32, 32, 32); } });
  flagTex.wrapS = THREE.RepeatWrapping;
  const curtainTex = canvasTexture(4, 64, (c) => { const g = c.createLinearGradient(0, 64, 0, 0); g.addColorStop(0, 'rgba(255,255,255,.62)'); g.addColorStop(0.45, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 4, 64); });
  const PYLON_H = 6.6;
  const pylonGeo = (() => {
    // a chunky striped post: five stacked bands, alternating colours baked into vertex colours
    const pos = [], col = [];
    const cA = new THREE.Color('#EF6F57'), cB = new THREE.Color('#F6EFE2'), cap = new THREE.Color('#111C36');
    const bands = 5;
    for (let b = 0; b <= bands; b++) {
      const isCap = b === bands;
      const g = new THREE.BoxGeometry(isCap ? 1.05 : 0.78 - b * 0.03, isCap ? 0.35 : PYLON_H / bands, isCap ? 1.05 : 0.78 - b * 0.03).toNonIndexed();
      g.translate(0, isCap ? PYLON_H + 0.17 : (b + 0.5) * (PYLON_H / bands), 0);
      const a = g.attributes.position.array, c = isCap ? cap : b % 2 ? cB : cA;
      for (let k = 0; k < a.length; k += 3) { pos.push(a[k], a[k + 1], a[k + 2]); col.push(c.r, c.g, c.b); }
      g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    return g;
  })();
  const bannerGeo = new THREE.BoxGeometry(1, 1.25, 0.28).translate(0, PYLON_H - 0.75, 0);
  const curtainGeo = new THREE.PlaneGeometry(1, PYLON_H - 1.5).translate(0, (PYLON_H - 1.5) / 2, 0);
  const stripeGeo = new THREE.PlaneGeometry(1, 1.6).rotateX(-Math.PI / 2);
  function makeGate(dim) {
    const g = new THREE.Group();
    const o = dim ? 0.5 : 1;
    const pm = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, transparent: dim, opacity: o, emissive: 0x3a1a10, emissiveIntensity: dim ? 0 : 0.6 });
    const bm = new THREE.MeshStandardMaterial({ map: gateTex.clone(), roughness: 0.75, transparent: dim, opacity: o, emissive: 0xf7c531, emissiveMap: null, emissiveIntensity: dim ? 0 : 0.25 });
    bm.map.wrapS = THREE.RepeatWrapping; bm.map.needsUpdate = true;
    const cm = new THREE.MeshBasicMaterial({ map: curtainTex, color: 0xf7c531, transparent: true, opacity: dim ? 0.0 : 0.55, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
    const sm = new THREE.MeshBasicMaterial({ color: dim ? 0xf6efe2 : 0xf7c531, transparent: true, opacity: dim ? 0.35 : 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -6, fog: false });
    const L1 = new THREE.Mesh(pylonGeo, pm), R1 = new THREE.Mesh(pylonGeo, pm), banner = new THREE.Mesh(bannerGeo, bm), curtain = new THREE.Mesh(curtainGeo, cm), stripe = new THREE.Mesh(stripeGeo, sm);
    L1.castShadow = R1.castShadow = !dim; curtain.renderOrder = 13; stripe.renderOrder = 3; curtain.visible = !dim;
    g.add(L1, R1, banner, curtain, stripe);
    g.visible = false;
    group.add(g);
    return { g, L1, R1, banner, curtain, stripe, bm, cm, dim, flagMap: null, kind: '' };
  }
  let gatePool = null;
  function placeGate(obj, gate) {
    if (!gate) { obj.g.visible = false; return; }
    const w = gate.width;
    obj.g.position.set(gate.x, gate.y + 0.02, gate.z); obj.g.rotation.y = gate.heading;
    obj.L1.position.x = w / 2 + 0.4; obj.R1.position.x = -w / 2 - 0.4;
    obj.banner.scale.x = w + 1.6; obj.curtain.scale.x = w; obj.stripe.scale.x = w; obj.stripe.position.y = 0.05;
    const flag = gate.kind === 'finish' || gate.kind === 'lap';
    if (obj.kind !== (flag ? 'flag' : 'cp')) {
      obj.kind = flag ? 'flag' : 'cp';
      if (flag && !obj.flagMap) { obj.flagMap = flagTex.clone(); obj.flagMap.wrapS = THREE.RepeatWrapping; obj.flagMap.needsUpdate = true; obj.cpMap = obj.bm.map; }
      obj.bm.map = flag ? obj.flagMap : (obj.cpMap || obj.bm.map);
      obj.bm.emissive.set(flag ? 0x000000 : 0xf7c531);
      obj.cm.color.set(flag ? 0xf6efe2 : 0xf7c531);
      obj.bm.needsUpdate = true;
    }
    obj.bm.map.repeat.x = Math.max(2, Math.round(w / (flag ? 4 : 3.4)));
    obj.g.visible = true;
  }
  function gates() { if (!gatePool) gatePool = [makeGate(false), makeGate(true)]; return gatePool; }

  // ================================================================================================ name tags + people
  const tagCache = new Map();
  function nameTag(rv) {
    if (tagCache.has(rv.id)) return tagCache.get(rv.id);
    const tex = canvasTexture(256, 72, (c) => {
      c.font = '900 40px "Big Shoulders Display", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const w = Math.min(244, c.measureText(rv.tag.toUpperCase()).width + 44), x0 = 128 - w / 2;
      c.fillStyle = '#111C36'; c.beginPath(); c.roundRect(x0, 8, w, 54, 12); c.fill();
      c.fillStyle = rv.color; c.beginPath(); c.roundRect(x0 + 5, 13, w - 10, 44, 8); c.fill();
      c.fillStyle = rv.color === PAL.sunflower ? '#111C36' : '#F6EFE2'; c.fillText(rv.tag.toUpperCase(), 128, 37);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    sp.scale.set(3.3, 0.93, 1); sp.renderOrder = 16; sp.visible = false;
    group.add(sp);
    tagCache.set(rv.id, sp);
    return sp;
  }
  const people = new Map();
  function person(id, look) {
    if (people.has(id)) return people.get(id);
    const g = M.buildCharacter({ ...M.defaultAppearance(), ...look });
    g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    people.set(id, g);
    return g;
  }

  // Lola waits by the Strand start line
  let lola = null, lolaT = 0, lolaWave = 0;
  {
    const r0 = routes[0];
    const base = (r0 && r0.start) || world.poi('race-start');
    if (base) {
      const road = world.nearestRoad(base.x, base.z), rt = rightOf(road ? road.heading : Math.PI / 2);
      const side = road ? Math.sign((base.x - road.x) * rt.x + (base.z - road.z) * rt.z) || 1 : 1;
      const half = road ? (road.width || 12) / 2 : 12;
      const st = settle(world, (road ? road.x : base.x) + rt.x * side * (half + 1.5) + 2.5, (road ? road.z : base.z) + rt.z * side * (half + 1.5), 0.5, 4);
      lola = person('lola', LOLA);
      lola.position.set(st.x, world.heightAt(st.x, st.z, 2), st.z);
      lola.rotation.y = Math.atan2(base.x - st.x, base.z - st.z);
      group.add(lola);
    }
  }

  // ================================================================================================ a race
  let race = null, glow = null;
  function startJob(route, ctx) {
    const p = game.player;
    const R = race = {
      ctx, route, phase: 'approach', t: 0, raceT: 0, next: 0, racers: [], hudT: 0, bandT: 0, outT: 0, finishOrder: 0, missT: 0, marker: null, blip: null,
      pullOver: clamp(route.gates[route.gates.length - 1].width / 2 - 3, 1.2, 3.4),
      update: (dt) => tick(R, dt), late: (dt) => frame(R, dt), saved: {},
    };
    A.addSession(R);
    A.state.race.starts++;
    ctx.cleanup((outcome) => endRace(R, outcome));
    ctx.objective(`${route.name} — bring a car to the start on ${route.where}`);
    const s = route.start;
    R.marker = ctx.marker({ x: s.x, z: s.z, kind: 'race', radius: 7, label: `${route.name} · start`, vehicleOnly: true });
    ctx.gps(s.x, s.z, { label: `${route.name} start` });
    gates(); placeGate(gatePool[0], route.startGate); placeGate(gatePool[1], null);
    if (!p.vehicle) A.toast("Lola: 'Cute shoes. Bring wheels.'", 'info');
  }

  /** Lola's crew closes the course: ambient traffic on it is waved away (only where the player cannot see it go) */
  function isAmbient(o) { const t = game.traffic; return !!(t && ((t.isTraffic && t.isTraffic(o)) || (t.cars && t.cars.has && t.cars.has(o)))); }
  function sweepTraffic(R, everywhere) {
    const t = game.traffic;
    if (!t || !t.cars) return 0;
    const cells = R.route.cells, p = game.player.pos;
    let n = 0;
    for (const o of [...t.cars]) {
      if (!o || o.removed || o === game.player.vehicle) continue;
      if (!cells.has(Math.floor(o.pos.x / 12) * 4096 + Math.floor(o.pos.z / 12))) continue;
      if (!everywhere && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 95) continue;
      o.dispose(); n++;
    }
    return n;
  }

  function formGrid(R) {
    const route = R.route, s = route.start, p = game.player, pv = p.vehicle;
    R.phase = 'grid'; R.t = 0;
    if (R.marker) { R.marker.remove(); R.marker = null; }
    R.ctx.gps(null);
    pv.hold = true;
    R.ctx.objective(`${route.name} — on the grid`);
    A.fade(() => {
      if (!R.ctx.active) { pv.hold = false; return; }
      if (game.player.vehicle !== pv) { pv.hold = false; R.ctx.fail("You got out before the flag. Lola: 'In the car. That is the whole idea.'"); return; }
      const f = forwardOf(s.heading), rt = rightOf(s.heading);
      const slot = (row, col) => ({ x: s.x - f.x * (5.5 + row * 8) + rt.x * col * 1.95, z: s.z - f.z * (5.5 + row * 8) + rt.z * col * 1.95 });
      const slots = [slot(0, -1), slot(0, 1), slot(1, -1), slot(1, 1)];
      // clear ambient traffic off the grid and the launch
      for (const o of game.vehicles.list.slice()) {
        if (o === pv || o.removed) continue;
        const along = (o.pos.x - s.x) * f.x + (o.pos.z - s.z) * f.z, side = Math.abs((o.pos.x - s.x) * rt.x + (o.pos.z - s.z) * rt.z);
        if (along > -30 && along < 45 && side < 6.5) {
          if (isAmbient(o)) o.dispose();
          else if (!o.driver && !o.ai) { const st = settle(world, o.pos.x + rt.x * 9, o.pos.z + rt.z * 9, 2, 8); o.teleport(st.x, st.z, o.heading); }
        }
      }
      if (game.traffic && typeof game.traffic.density === 'number') { R.saved.density = game.traffic.density; try { game.traffic.density = 0; } catch (err) { /* ignore */ } }
      sweepTraffic(R, true);
      p.teleport(slots[3].x, slots[3].z, s.heading);
      pv.hold = true;
      try { game.camera.lookBehind(s.heading); game.camera.snap(); } catch (err) { /* ignore */ }
      const top = pv.spec.topSpeed;
      R.racers.push({ you: true, name: 'You', tag: 'You', color: pv.color || '#F6EFE2', v: pv, i: 0, s: 0, finished: false, time: 0 });
      RIVALS.forEach((rv, k) => {
        const v = game.vehicles.spawn(rv.type, { x: slots[k].x, z: slots[k].z, heading: s.heading, color: rv.color, parked: false });
        v.tags = v.tags || {}; v.tags.scripted = true; v.tags.race = true;
        v.ai = { race: true }; v.hold = true; v.controls.handbrake = 0;
        try { game.vehicles.setDriver(v, { group: person(rv.id, rv.look), name: rv.name }); } catch (err) { /* drives itself */ }
        // a fair field whatever the player brought: each rival's top end is tied to the player's car, and trimmed
        // further when that car is plainly outclassed (a saloon against a roadster)
        const handicap = 1 - (1 - Math.pow(clamp(perfIndex(pv.spec) / perfIndex(v.spec), 0.62, 1), 0.85)) * (route.twisty ?? 0.6);
        const cap = clamp(Math.max(25, top * (0.94 + 0.08 * rv.pace)) * rv.pace * handicap, 20, v.spec.topSpeed);
        const racer = { rv, name: rv.name, tag: rv.tag, color: rv.color, v, i: 0, s: 0, finished: false, time: 0, cap, band: 1, react: 0.08 + A.rng() * 0.3, mistakeIn: 6 + A.rng() * 9, mistake: null, rescues: 0, tagSprite: nameTag(rv) };
        racer.driver = makeDriver(v, route, cap);
        R.racers.push(racer);
      });
      placeGate(gatePool[0], route.startGate); placeGate(gatePool[1], route.gates[0]);
      A.ui.raceHud.show({ racers: R.racers });
      hud(R, true);
      R.phase = 'countdown'; R.t = 0; R.beat = -1;
    });
  }
  /** rough "how quick is this car round a lap" number: 1.0 = the roadster */
  function perfIndex(spec) { return 0.45 * (spec.accel / 9.6) + 0.35 * ((spec.grip ?? 0.8) / 0.93) + 0.2 * (spec.topSpeed / 55); }
  function makeDriver(v, route, cap) {
    let d = null;
    if (sharedCreate && !race.forceOwn) {
      try { d = sharedCreate(game, v, { style: 'racer', speed: cap, path: route.path, loop: false, obeyLights: false, avoid: true, group: 'race' }); if (!d || typeof d.update !== 'function') d = null; } catch (err) { console.warn('[activities] shared racer brain failed, using ours', err); d = null; }
    }
    if (!d) d = createRacer(game, v, { sampled: route.P, speed: cap });
    return d;
  }

  /** where is this car along the racing line? (windowed, so the two legs of the hairpin never get confused) */
  function project(R, q) {
    const P = R.route.P, pts = P.pts, x = q.v.pos.x, z = q.v.pos.z;
    let best = Infinity, bi = q.i;
    const hi = Math.min(P.n - 1, q.i + 16);
    for (let k = Math.max(0, q.i - 2); k <= hi; k++) { const dx = pts[k * 2] - x, dz = pts[k * 2 + 1] - z, d = dx * dx + dz * dz; if (d < best) { best = d; bi = k; } }
    if (best < 1600) { q.i = bi; q.s = Math.max(q.s, P.s[bi]); }
    q.off = Math.sqrt(best);
  }

  function tick(R, dt) {
    const ctx = R.ctx, p = game.player, route = R.route;
    R.t += dt;
    if (R.phase === 'approach') {
      const v = p.vehicle;
      if (v && R.marker && R.marker.inside && Math.abs(v.speed) < 7) formGrid(R);
      return;
    }
    if (R.phase === 'grid') return;
    if (R.phase === 'countdown') {
      const beat = Math.floor((R.t - 0.6) / 0.95);
      if (beat !== R.beat && R.t >= 0.6) {
        R.beat = beat;
        if (beat < 3) { A.ui.countdown(3 - beat); A.play('countdown'); }
        else {
          A.ui.countdown('GO'); A.play('go');
          for (const q of R.racers) q.v.hold = false;
          R.phase = 'racing'; R.raceT = 0;
          placeGate(gatePool[0], route.gates[0]); placeGate(gatePool[1], route.gates[1] || null);
          target(R);
          ctx.objective(`${route.name} — take every gate in order`);
        }
      }
      return;
    }
    // ---- racing (and the moments after the player's flag)
    R.raceT += dt;
    const you = R.racers[0];
    if (!you.finished) {
      const v = p.vehicle;
      if (v) {
        if (v !== you.v) { you.v = v; }
        R.outT = 0;
        project(R, you);
        checkGate(R, you, dt);
        if (!ctx.active) return;
      } else { R.outT += dt; if (R.outT > 9) { ctx.fail("You walked away from the race. Lola: 'Engines, not ankles.'"); return; } }
      if (R.raceT > 420) { ctx.fail('The street reopened before you finished'); return; }
    }
    for (let k = 1; k < R.racers.length; k++) driveRival(R, R.racers[k], dt);
    R.hudT -= dt;
    if (R.hudT <= 0) { R.hudT = 0.1; hud(R, false); }
    R.bandT -= dt;
    if (R.bandT <= 0) { R.bandT = 0.5; rubberBand(R); sweepTraffic(R, false); }
  }

  function driveRival(R, q, dt) {
    const v = q.v, d = q.driver;
    if (v.removed) return;
    if (q.react > 0) { q.react -= dt; return; }
    const route = R.route;
    if (q.parked) return;
    // being human: now and then somebody lifts, or runs a corner wide
    q.mistakeIn -= dt;
    if (!q.finished && q.mistakeIn <= 0 && Math.abs(v.speed) > 15) {
      const wide = A.rng() < 0.5;
      q.mistake = { t: wide ? 1.7 : 0.9, wide, side: A.rng() < 0.5 ? -1 : 1 };
      q.mistakeIn = (7 + A.rng() * 10) * (0.6 + q.rv.cool);
    }
    let cap = q.cap * q.band, lateral = q.lane || 0;
    if (q.mistake) {
      q.mistake.t -= dt;
      if (q.mistake.wide) { lateral += q.mistake.side * 2.6; cap *= 0.9; } else cap *= 0.7;
      if (q.mistake.t <= 0) q.mistake = null;
    }
    if (q.finished) { q.coast += dt; cap = Math.max(4, 16 - q.coast * 6); lateral = R.pullOver; }      // off the racing line, towards the kerb
    try { d.speed = cap; d.lateral = lateral; d.update(dt); } catch (err) { if (!q.warned) { q.warned = true; console.warn('[activities] rival brain threw — swapping to ours', err); } try { d.dispose && d.dispose(); } catch (e2) { /* ignore */ } q.driver = createRacer(game, v, { sampled: route.P, speed: cap }); q.driver.i = q.i; }
    project(R, q);
    if (!q.finished && q.s >= route.raceLen - 1.2) {
      q.finished = true; q.time = R.raceT; q.order = ++R.finishOrder; q.coast = 0;
      if (lastResult && lastResult.field && R.result) { const f = lastResult.field.find((e) => e.name === q.tag); if (f) { f.finished = true; f.time = +q.time.toFixed(2); f.rescues = q.rescues; } }
    }
    if (q.finished && (q.coast > 5.5 || d.done || q.s >= route.P.length - 8)) {
      // parked up past the line
      q.parked = true;
      try { d.dispose && d.dispose(); } catch (err) { /* ignore */ }
      v.controls.throttle = 0; v.controls.steer = 0; v.controls.brake = 1;
    }
    // hopelessly wedged, lost, or simply going nowhere (whatever the brain thinks it is waiting for)? put it back on
    // the line a little further on — rare, and a puff of dust covers it
    const stuck = d.stuckFor || 0;
    q.lostT = (q.off > 16 ? (q.lostT || 0) + dt : 0);
    q.idleT = (q.idleT || 0) + dt;
    if (q.s > (q.idleS || 0) + 4) { q.idleS = q.s; q.idleT = 0; }
    const bl = d.blocked && d.blocked.type ? d.blocked : null;
    const hopeless = bl && !bl.driver && !bl.ai;                                              // waiting behind a parked car
    const jammed = bl && Math.abs(bl.speed) < 1;                                              // …or behind someone who has stopped
    if (!q.finished && (stuck > 4.5 || q.lostT > 5 || q.idleT > (hopeless ? 2.5 : jammed ? 4 : 6))) {
      const b = d.blocked;
      rescueLog.push({ who: q.tag, route: route.id, t: +R.raceT.toFixed(1), s: Math.round(q.s), x: +v.pos.x.toFixed(1), z: +v.pos.z.toFixed(1), why: stuck > 4.5 ? 'stuck' : q.lostT > 5 ? 'lost' : 'idle', waiting: d.waiting || null,
        blocked: b ? (b.type ? `${b.type}${b === game.player.vehicle ? ' (player)' : b.tags && b.tags.race ? ' (rival)' : b.ai ? ' (ai)' : b.driver ? ' (driven)' : ' (parked)'} @${b.pos.x.toFixed(1)},${b.pos.z.toFixed(1)}` : 'person') : null });
      if (rescueLog.length > 40) rescueLog.shift();
      q.idleT = 0; q.idleS = q.s;
      const P = route.P, i = Math.min(P.n - 2, q.i + 3), h = Math.atan2(P.pts[(i + 1) * 2] - P.pts[i * 2], P.pts[(i + 1) * 2 + 1] - P.pts[i * 2 + 1]);
      if (game.fx) for (let k = 0; k < 5; k++) game.fx.puff(v.pos.x, v.pos.y + 0.5, v.pos.z, 0xd9dadb, 0.5, 1.4);
      v.teleport(P.pts[i * 2], P.pts[i * 2 + 1], h);
      q.rescues++; q.lostT = 0;
      try { d.dispose && d.dispose(); } catch (err) { /* ignore */ }
      q.driver = createRacer(game, v, { sampled: P, speed: cap }); q.driver.i = i;
    }
  }
  function rubberBand(R) {
    const you = R.racers[0];
    for (let k = 1; k < R.racers.length; k++) {
      const q = R.racers[k];
      const gap = q.s - you.s;                      // + = rival ahead
      // a little rubber: out in front they ease off (enough to bite on a straight), far behind they push
      const want = you.finished ? 1 : gap > 160 ? 0.6 : gap > 90 ? 0.72 : gap > 40 ? 0.86 : gap < -140 ? 1.12 : gap < -50 ? 1.06 : 1;
      q.band += (want - q.band) * 0.3;
      // spread across the road a little so they do not queue on one line — always towards the crown of the
      // road, never the kerb (parked cars live there)
      q.lane = -(k - 1) * 0.75;
    }
  }

  function checkGate(R, you, dt) {
    const g = R.route.gates[R.next];
    if (!g) return;
    const v = you.v, f = forwardOf(g.heading), rt = rightOf(g.heading);
    const dx = v.pos.x - g.x, dz = v.pos.z - g.z;
    const along = dx * f.x + dz * f.z, side = dx * rt.x + dz * rt.z;
    const prev = you.along === undefined || you.gate !== R.next ? -1 : you.along;
    you.gate = R.next; you.along = along;
    const half = g.width / 2 + 1.6;
    if ((prev < 0 && along >= 0 && along < 14 && Math.abs(side) < half) || (Math.abs(along) < 2.5 && Math.abs(side) < half)) { passGate(R, g); return; }
    if (along > 45 && Math.abs(side) < 60) { R.missT -= dt; if (R.missT <= 0) { R.missT = 6; A.toast('Missed a gate — go back for the lit one', 'warn'); A.play('ui-back'); } }
  }
  function passGate(R, g) {
    const route = R.route, ctx = R.ctx, you = R.racers[0];
    R.next++;
    you.along = undefined;
    you.s = Math.max(you.s, g.s);
    if (game.fx) {                                   // a pop of confetti off both posts
      const rt = rightOf(g.heading), hw = g.width / 2 + 0.4;
      for (const sd of [1, -1]) game.fx.burst(g.x + rt.x * hw * sd, g.y + PYLON_H, g.z + rt.z * hw * sd, sd > 0 ? 0xf7c531 : 0xef6f57, 9, 5);
    }
    ctx.progress('Gates', R.next / route.gates.length);
    if (g.kind === 'finish') { finish(R); return; }
    A.play('checkpoint');
    if (g.kind === 'lap') {
      const lap = route.lapS.indexOf(g.s) + 2;
      A.ui.splash({ kicker: route.name, title: lap >= route.laps ? 'Final lap' : `Lap ${lap}`, sub: `${fmt(R.raceT)} so far`, seconds: 1.9 });
    }
    placeGate(gatePool[0], route.gates[R.next]); placeGate(gatePool[1], route.gates[R.next + 1] || null);
    target(R);
  }
  function target(R) {
    const g = R.route.gates[R.next]; if (!g) return;
    R.ctx.gps(g.x, g.z, { blip: false, label: g.kind === 'finish' ? 'Finish' : 'Gate' });
    if (!R.blip) R.blip = R.ctx.blip({ x: g.x, z: g.z, kind: 'race', label: 'Next gate' });
    else { R.blip.x = g.x; R.blip.z = g.z; R.blip.label = g.kind === 'finish' ? 'Finish' : 'Next gate'; }
  }

  function standings(R) {
    const you = R.racers[0];
    const list = R.racers.slice().sort((a, b) => (a.finished && b.finished ? a.order - b.order : a.finished ? -1 : b.finished ? 1 : b.s - a.s));
    return list.map((q) => ({ name: q.tag, color: q.color, you: !!q.you, q, gap: q.finished ? fmt(q.time) : q.you ? '' : `${q.s >= you.s ? '+' : '−'}${Math.abs(Math.round(q.s - you.s))} m` }));
  }
  function hud(R, first) {
    const route = R.route, st = standings(R), pos = st.findIndex((s) => s.you) + 1;
    const you = R.racers[0];
    let lapText = '', lapLabel = 'Gate';
    if (route.laps > 1) { lapLabel = 'Lap'; const lap = 1 + route.lapS.filter((s) => you.s >= s - 0.5 && R.next > route.gates.findIndex((g) => g.s === s)).length; lapText = `${Math.min(lap, route.laps)}/${route.laps}`; }
    else lapText = `${Math.min(R.next + (R.phase === 'racing' ? 1 : 0), route.gates.length)}/${route.gates.length}`;
    R.pos = pos;
    A.ui.raceHud.update({ pos, total: R.racers.length, lapLabel, lapText, time: you.finished ? you.time : (R.phase === 'racing' || R.phase === 'finished' ? R.raceT : 0), standings: st });
  }

  function finish(R) {
    const route = R.route, ctx = R.ctx, you = R.racers[0];
    you.finished = true; you.time = R.raceT; you.order = ++R.finishOrder;
    const pos = you.order, time = you.time;
    R.phase = 'finished';
    hud(R, false);
    A.play('go');
    const best = A.state.race.best[route.id];
    const record = !best || time < best - 0.005;
    if (record) A.state.race.best[route.id] = +time.toFixed(2);
    const prize = Math.round(route.prize * (pos === 1 ? 1 : pos === 2 ? 0.4 : pos === 3 ? 0.15 : 0));
    if (pos === 1) A.state.race.wins++;
    R.result = { pos, time, prize, record };
    lastResult = { route: route.id, ...R.result, field: R.racers.map((q) => ({ name: q.tag, finished: q.finished, time: q.finished ? +q.time.toFixed(2) : null })) };
    game.bus.emit('activities:race-finished', { route: route.id, pos, time, prize, record });
    const tail = record ? (best ? ` · new best (was ${fmt(best)})` : ' · first time on the board') : ` · best ${fmt(best)}`;
    setTimeout(() => A.toast(rnd(pos === 1 ? WIN : pos < 4 ? PODIUM : LAST), 'info'), 1600);
    if (pos < 4) ctx.pass({ reward: prize, title: pos === 1 ? 'Winner!' : `${ordinal(pos)} place`, subtitle: `${route.name} · ${fmt(time)}${tail}` });
    else ctx.fail(`${ordinal(pos)} and last — ${fmt(time)}${tail}`);
  }

  function frame(R, dt) {
    // name tags ride above the rival cars; the lit gate breathes
    const cam = game.camera.camera.position;
    for (let k = 1; k < R.racers.length; k++) {
      const q = R.racers[k], sp = q.tagSprite; if (!sp) continue;
      const g = q.v.group.position, dx = g.x - cam.x, dz = g.z - cam.z, d2 = dx * dx + dz * dz;
      const show = !q.v.removed && d2 < 150 * 150 && d2 > 16;
      if (sp.visible !== show) sp.visible = show;
      if (show) { sp.position.set(g.x, g.y + q.v.height + 1.15, g.z); const s = clamp(Math.sqrt(d2) / 22, 1, 2.6); sp.scale.set(3.3 * s, 0.93 * s, 1); }
    }
    if (gatePool && gatePool[0].g.visible) { const pulse = 0.5 + 0.5 * Math.sin(A.time * 5); gatePool[0].cm.opacity = 0.38 + pulse * 0.3; gatePool[0].stripe.material.opacity = 0.6 + pulse * 0.35; }
  }

  function endRace(R, outcome) {
    A.removeSession(R);
    if (race === R) race = null;
    A.ui.countdown(null);
    const finishedClean = R.result && (outcome === 'passed' || outcome === 'failed');
    const pv = R.racers[0] && R.racers[0].v;
    if (pv) pv.hold = false;
    if (game.player.vehicle) game.player.vehicle.hold = false;
    if (gatePool) for (const g of gatePool) g.g.visible = false;
    if (R.saved.density !== undefined && game.traffic) { try { game.traffic.density = R.saved.density; } catch (err) { /* ignore */ } }
    const rivals = R.racers.filter((q) => !q.you);
    if (finishedClean && rivals.some((q) => !q.parked)) {
      // the flag is out for the player, but the others still have a race to finish: keep them going on their own
      A.ui.raceHud.hide();
      const G = glow = {
        R, t: 0,
        update(dt) {
          G.t += dt; R.raceT += dt;
          let busy = false;
          for (const q of rivals) { if (q.v.removed) continue; if (!q.parked) { driveRival(R, q, dt); busy = true; } }
          if (!busy || G.t > 40) G.end();
        },
        late(dt) { frame(R, dt); },
        end() { A.removeSession(G); if (glow === G) glow = null; release(rivals, 9); },
      };
      for (const q of rivals) q.v.hold = false;
      A.addSession(G);
    } else { A.ui.raceHud.hide(); release(rivals, finishedClean ? 9 : 3.5); }
  }
  const gone = [];       // rivals handed to ambient traffic (theirs now — kept only so tests can find them)
  const rescueLog = [];  // every time a rival had to be put back on the line (tests read this)
  /** rivals pull up and are gone once nobody is looking */
  function release(rivals, seconds) {
    for (const q of rivals) {
      if (q.tagSprite) q.tagSprite.visible = false;
      try { q.driver && q.driver.dispose && q.driver.dispose(); } catch (err) { /* ignore */ }
      const v = q.v; if (!v || v.removed) continue;
      v.hold = false; v.controls.throttle = 0; v.controls.steer = 0; v.controls.brake = 1;
      if (v.tags) { delete v.tags.race; delete v.tags.scripted; }
      // with the traffic system in, they simply drive off into the evening; otherwise they slip away unseen
      let adopted = false;
      if (seconds > 5 && game.traffic && typeof game.traffic.adopt === 'function' && !v.sunk) { try { v.controls.brake = 0; adopted = game.traffic.adopt(v) !== false; } catch (err) { adopted = false; } }
      if (!adopted) { v.controls.brake = 1; A.linger(v, seconds); }
      else gone.push(v);
    }
  }

  // ================================================================================================ always on: start markers, Lola, picker
  function bestLine(r) { const b = A.state.race.best[r.id]; return b ? `Best ${fmt(b)}` : 'No time set'; }
  function openPicker(index = 0) {
    if (A.ui.panel.open || A.jobActive()) return false;
    const pv = game.player.vehicle;
    if (pv) pv.hold = true;
    A.ui.panel.show({
      tone: PAL.cobalt, kicker: 'Lola Reyes presents', title: 'Boardwalk Sprint', index,
      blurb: 'Three routes, three rivals, one rule: every gate, in order. Bring any car — Lola matches the field to it.',
      rows: routes.map((r) => ({ label: r.name, tag: money(r.prize), sub: `${r.laps > 1 ? `${r.laps} laps` : 'One run'} · ${(r.raceLen / 1000).toFixed(1)} km · starts on ${r.where} · ${bestLine(r)}` })),
      price: null, hints: [[['↑', '↓'], 'Route'], ['E', 'Race'], ['Esc', 'Later']],
      onPick: (i) => { setTimeout(() => A.startJob(`act-race-${routes[i].id}`), 0); return true; },
      onClose: () => { if (pv) pv.hold = false; },
    });
    return true;
  }
  routes.forEach((r, i) => {
    const s = r.start;
    r.marker = game.markers.add({ x: s.x, z: s.z, kind: 'race', radius: 6, label: `Boardwalk Sprint · ${r.name}`, blip: i > 0, beam: true,
      onEnter: () => {
        if (A.jobActive()) return;
        if (i === 0) A.prompt('race', { key: 'E', label: 'Lola Reyes · Boardwalk Sprint' }, () => openPicker(0));
        else A.prompt('race', { key: 'E', label: `Race · ${r.name} (${bestLine(r)})` }, () => { A.prompt('race', null); A.startJob(`act-race-${r.id}`); });
      },
      onExit: () => A.prompt('race', null) });
  });

  function late(dt) {
    if (!lola) return;
    const p = game.player.pos, dx = lola.position.x - p.x, dz = lola.position.z - p.z, d2 = dx * dx + dz * dz;
    if (d2 > 80 * 80) return;
    lolaT += dt;
    const want = Math.atan2(-dx, -dz);
    lola.rotation.y += angleDiff(lola.rotation.y, want) * Math.min(1, 3 * dt);
    const hype = race && race.route === routes[0] && (race.phase === 'countdown' || race.phase === 'grid' || (race.phase === 'racing' && race.raceT < 3));
    if (d2 < 14 * 14 && lolaWave <= 0 && Math.sin(lolaT * 0.5) > 0.96) lolaWave = 2.2;
    if (lolaWave > 0) lolaWave -= dt;
    M.animateCharacter(lola, { state: hype ? 'cheer' : lolaWave > 0 ? 'wave' : 'idle', speed: 0 }, lolaT, dt);
  }

  const jobs = routes.map((r, i) => ({
    id: `act-race-${r.id}`, title: `Boardwalk Sprint: ${r.name}`, giver: 'Lola Reyes', kind: 'race', repeatable: true, order: 230 + i, reward: r.prize,
    blurb: `${r.blurb} Starts on ${r.where}.`,
    start: (ctx) => startJob(r, ctx),
  }));

  // ---------------------------------------------------------------- test autopilot: drives the player's car round the route through game.input
  let pilot = null;
  function autopilot(on, pace = 1) {
    if (pilot) { A.removeSession(pilot); pilot = null; game.input.set(null); }
    if (!on) return false;
    const c = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
    let brain = null, route = null;
    pilot = {
      update(dt) {
        const v = game.player.vehicle;
        if (!race || !v || (race.phase !== 'racing')) { game.input.set({}); brain = null; if (!race && route) { A.removeSession(pilot); pilot = null; game.input.set(null); } return; }
        if (!brain || route !== race.route) { route = race.route; brain = createRacer(game, v, { sampled: route.P, speed: v.spec.topSpeed * pace, controls: c, avoid: true }); }
        brain.update(dt);
        game.input.set({ forward: c.throttle > 0 ? c.throttle : 0, back: c.throttle < 0 ? 1 : c.brake > 0.3 && v.speed > 1.5 ? 1 : 0, left: c.steer < 0 ? -c.steer : 0, right: c.steer > 0 ? c.steer : 0 });
      },
    };
    A.addSession(pilot);
    return true;
  }

  return {
    jobs, routes, fmt, late,
    stop() { if (glow) glow.end(); if (pilot) autopilot(false); A.purgeLingering(); },
    adopted: gone,
    leftovers: () => ({ race: race ? 1 : 0, raceAfterglow: glow ? 1 : 0, raceCars: game.vehicles.list.filter((v) => v.tags && v.tags.race).length, raceTags: [...tagCache.values()].filter((s) => s.visible).length, gates: gatePool ? gatePool.filter((g) => g.g.visible).length : 0 }),
    debug: {
      routes: () => routes.map((r) => ({ id: r.id, name: r.name, length: Math.round(r.raceLen), gates: r.gates.length, laps: r.laps, start: r.start, best: A.state.race.best[r.id] || null })),
      gates: (id) => (routes.find((r) => r.id === id) || routes[0]).gates.map((g) => ({ s: Math.round(g.s), x: +g.x.toFixed(1), z: +g.z.toFixed(1), heading: +g.heading.toFixed(2), width: g.width, kind: g.kind })),
      status() {
        const R = race || (glow && glow.R); if (!R) return null;
        return { route: R.route.id, phase: race ? R.phase : 'afterglow', raceT: +R.raceT.toFixed(2), next: R.next, gates: R.route.gates.length, pos: R.pos || null, result: R.result || null, shared: !!sharedCreate && !R.forceOwn,
          racers: R.racers.map((q) => ({ name: q.tag, s: Math.round(q.s), finished: q.finished, time: q.finished ? +q.time.toFixed(2) : null, parked: !!q.parked, rescues: q.rescues || 0, speed: +Math.abs(q.v.speed).toFixed(1), off: q.off ? +q.off.toFixed(1) : 0, fallback: !!(q.driver && q.driver.fallback) })) };
      },
      /** start a race from wherever the player is: puts their car on the start marker first */
      start(id = 'strand', { own = false } = {}) {
        const r = routes.find((q) => q.id === id); if (!r || !game.player.vehicle) return false;
        game.teleport(r.start.x, r.start.z, r.start.heading);
        const ok = !!A.startJob(`act-race-${r.id}`, { force: true });
        if (ok && race && own) race.forceOwn = true;
        return ok;
      },
      adoptedAlive: () => gone.filter((v) => !v.removed).length,
      autopilot,
      picker: openPicker,
      sharedBrain: () => !!sharedCreate,
      forceOwnBrain(on = true) { if (race) race.forceOwn = on; return on; },
      lastResult: () => lastResult,
      clearResult: () => { lastResult = null; },
      rescues: () => rescueLog.slice(),
      lola: () => (lola ? { x: +lola.position.x.toFixed(1), y: +lola.position.y.toFixed(2), z: +lola.position.z.toFixed(1) } : null),
      cars: () => { const R = race || (glow && glow.R); return R ? R.racers.map((q) => ({ name: q.tag, x: +q.v.pos.x.toFixed(2), z: +q.v.pos.z.toFixed(2), h: +q.v.heading.toFixed(2), sp: +q.v.speed.toFixed(1), hold: !!q.v.hold, thr: +q.v.controls.throttle.toFixed(2), steer: +q.v.controls.steer.toFixed(2), brake: +q.v.controls.brake.toFixed(2), stuck: q.driver ? +(q.driver.stuckFor || 0).toFixed(1) : 0, off: +(q.off || 0).toFixed(1), waiting: q.driver ? q.driver.waiting || null : null })) : null; },
    },
  };
}
let lastResult = null;
