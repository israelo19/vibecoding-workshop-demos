// Marlow Bay — fallback implementations of the sibling module contracts.
// They are only used when a real module is missing or throws, so the game always boots.
import * as THREE from 'three';

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, ...extra });
const cache = new Map();
const cmat = (color) => { if (!cache.has(color)) cache.set(color, mat(color)); return cache.get(color); };
const box = (w, h, d, color, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cmat(color)); m.position.set(x, y + h / 2, z); m.castShadow = true; return m; };

// ------------------------------------------------------------------ vehicles
const spec = (label, cls, length, width, height, topSpeed, accel, grip, colors, extra = {}) => ({
  label, class: cls, length, width, height, wheelRadius: 0.34, wheelbase: length * 0.6, track: width * 0.82, seats: 4, mass: 1200,
  topSpeed, accel, brake: 14, grip, colors, ...extra,
});
const CAR_COLORS = [0xf6efe2, 0xe3a53a, 0xc9573a, 0x2757c9, 0x19a7a8, 0x1f7a55, 0x6b3e75, 0x3b4048];
export const vehicles = {
  VEHICLE_SPECS: {
    hatchback: spec('Hatchback', 'civilian', 3.9, 1.75, 1.5, 38, 6.5, 0.8, CAR_COLORS),
    sedan: spec('Sedan', 'civilian', 4.6, 1.85, 1.45, 42, 7, 0.8, CAR_COLORS),
    coupe: spec('Coupe', 'civilian', 4.4, 1.85, 1.35, 50, 9, 0.88, CAR_COLORS),
    roadster: spec('Roadster', 'civilian', 4.1, 1.8, 1.2, 54, 10, 0.9, CAR_COLORS, { seats: 2 }),
    muscle: spec('Muscle', 'civilian', 4.8, 1.95, 1.35, 56, 11, 0.78, CAR_COLORS),
    suv: spec('SUV', 'civilian', 4.8, 2.0, 1.8, 40, 6.5, 0.75, CAR_COLORS, { mass: 1900 }),
    pickup: spec('Pickup', 'civilian', 5.3, 2.0, 1.85, 38, 6, 0.72, CAR_COLORS, { mass: 2000 }),
    van: spec('Van', 'service', 5.2, 2.0, 2.2, 34, 5, 0.7, CAR_COLORS, { mass: 2200 }),
    taxi: spec('Taxi', 'service', 4.6, 1.85, 1.5, 42, 7, 0.8, [0xf7c531]),
    police: spec('Harbour Patrol', 'emergency', 4.7, 1.9, 1.5, 54, 10, 0.88, [0xf6efe2]),
    bus: spec('Bus', 'service', 10.5, 2.5, 3.1, 26, 3.5, 0.65, [0x19a7a8], { mass: 9000, seats: 20 }),
    icecream: spec('Ice-cream Truck', 'service', 5.6, 2.1, 2.7, 28, 4, 0.65, [0xf6efe2], { mass: 2600 }),
    scooter: spec('Scooter', 'civilian', 1.9, 0.7, 1.15, 28, 6, 0.85, CAR_COLORS, { mass: 120, seats: 1, wheelRadius: 0.24 }),
  },
  buildVehicle(type, { color } = {}) {
    const s = vehicles.VEHICLE_SPECS[type] || vehicles.VEHICLE_SPECS.sedan;
    const g = new THREE.Group(), body = new THREE.Group();
    const col = color ?? s.colors[0];
    body.add(box(s.width, s.height * 0.45, s.length, col, 0, s.wheelRadius * 0.9, 0));
    body.add(box(s.width * 0.9, s.height * 0.4, s.length * 0.5, 0x8fb7c9, 0, s.wheelRadius * 0.9 + s.height * 0.45, -s.length * 0.05));
    g.add(body);
    const wheels = [], steer = [];
    const wg = new THREE.CylinderGeometry(s.wheelRadius, s.wheelRadius, 0.24, 10).rotateZ(Math.PI / 2);
    const two = type === 'scooter';
    for (const [sx, sz] of two ? [[0, 1], [0, -1]] : [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * s.track / 2, s.wheelRadius, sz * s.wheelbase / 2);
      const w = new THREE.Mesh(wg, cmat(0x24282e));
      pivot.add(w); g.add(pivot); wheels.push(w);
      if (sz > 0) steer.push(pivot);
    }
    Object.assign(g.userData, {
      type, spec: s, wheels, steer, body,
      seats: [{ position: new THREE.Vector3(two ? 0 : s.width * 0.24, s.wheelRadius + 0.35, two ? -0.2 : 0) }],
      doors: [{ exit: new THREE.Vector3(s.width / 2 + 0.7, 0, 0) }, { exit: new THREE.Vector3(-s.width / 2 - 0.7, 0, 0) }],
      half: { w: s.width / 2, l: s.length / 2 }, height: s.height, setLights() {},
    });
    return g;
  },
};

// ------------------------------------------------------------------ character
export const character = {
  APPEARANCE_OPTIONS: { build: ['average'], skin: ['#C68B5E'], hairStyle: ['short'], hairColor: ['#2A1D16'], facialHair: ['none'], top: ['tee'], topColor: ['#19A7A8'], bottom: ['jeans'], bottomColor: ['#2757C9'], shoes: ['sneakers'], shoeColor: ['#F6EFE2'], hat: ['none'], hatColor: ['#C9573A'], glasses: ['none'], extra: ['none'] },
  defaultAppearance() { const o = {}; for (const [k, v] of Object.entries(character.APPEARANCE_OPTIONS)) o[k] = v[0]; return o; },
  randomAppearance() { return character.defaultAppearance(); },
  buildCharacter(appearance) {
    const g = new THREE.Group();
    const a = appearance || character.defaultAppearance();
    const hips = new THREE.Group(); hips.position.y = 0.95; g.add(hips);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.24), mat(a.topColor || '#19A7A8')); torso.position.y = 0.32; torso.castShadow = true; hips.add(torso);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), mat(a.skin || '#C68B5E')); head.position.y = 0.78; hips.add(head);
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.95, 0.22), mat(a.bottomColor || '#2757C9')); legs.position.y = -0.475; legs.castShadow = true; hips.add(legs);
    g.userData = { appearance: a, height: 1.75, joints: { hips, spine: torso, head, legs } };
    return g;
  },
  updateAppearance(group, appearance) { group.userData.appearance = appearance; group.userData.joints.spine.material.color.set(appearance.topColor || '#19A7A8'); },
  animateCharacter(group, { state, speed = 0 } = {}, t = 0) {
    const j = group.userData.joints; if (!j) return;
    const sit = state === 'drive' || state === 'sit';
    j.hips.position.y = sit ? 0.55 : 0.95 + (speed > 0.2 ? Math.abs(Math.sin(t * 9)) * 0.05 : 0);
    j.legs.scale.y = sit ? 0.5 : 1; j.legs.position.y = sit ? -0.24 : -0.475;
  },
  buildCrowdCharacter(a) { return character.buildCharacter(a); },
};

// ------------------------------------------------------------------ buildings
const STYLE_COLORS = [0xf6efe2, 0xe3a53a, 0xc9573a, 0xef6f57, 0x19a7a8, 0x2757c9, 0xf7c531];
export const buildings = {
  BUILDING_STYLES: ['tower-glass', 'tower-deco', 'office', 'apartment', 'shopfront', 'hotel', 'house', 'bungalow', 'warehouse', 'parking-garage', 'diner', 'gas-station', 'paint-shop', 'clothing-shop', 'police-station', 'garage', 'market-hall', 'taxi-depot', 'beach-bar'],
  buildBuilding(style, { width = 16, depth = 14, floors = 2, seed = 1 } = {}) {
    const h = floors * 3.3 + 0.6, g = new THREE.Group();
    g.add(box(width, h, depth, STYLE_COLORS[seed % STYLE_COLORS.length]));
    g.userData = { style, width, depth, height: h, door: new THREE.Vector3(0, 0, depth / 2 + 1), colliders: [{ x: 0, z: 0, w: width, d: depth, h }] };
    return g;
  },
  suggestBuilding(district, rng = Math.random) {
    const table = {
      downtown: ['tower-glass', [8, 22], [22, 34], [22, 32]], oldtown: ['shopfront', [2, 3], [10, 18], [12, 16]], strand: ['hotel', [5, 10], [26, 40], [18, 24]],
      docks: ['warehouse', [1, 2], [30, 50], [24, 40]], heights: ['house', [1, 2], [10, 14], [9, 12]], park: ['bungalow', [1, 1], [8, 10], [8, 10]],
    };
    const [style, floors, width, depth] = table[district] || table.oldtown; rng();
    return { style, floors, width, depth };
  },
  setNight() {},
};

// ------------------------------------------------------------------ props
export const props = {
  PROP_KINDS: ['palm', 'palm-tall', 'tree-round', 'tree-flame', 'bush', 'planter', 'streetlamp', 'traffic-light', 'bench', 'trashcan', 'hydrant', 'mailbox', 'bus-stop', 'billboard', 'parasol-set', 'kiosk', 'food-cart', 'cone', 'barrier', 'dumpster', 'crate-stack', 'container', 'bollard', 'fence', 'fountain', 'boat-small', 'sailboat', 'buoy', 'surfboard-rack', 'bike-rack', 'ramp', 'sign-street'],
  _dims(kind) {
    const tall = { palm: [0.4, 7, 0x3fa45b], 'palm-tall': [0.4, 10, 0x3fa45b], 'tree-round': [2.4, 5, 0x1f7a55], 'tree-flame': [3, 5, 0xc9573a], streetlamp: [0.2, 6, 0x3b4048], 'traffic-light': [0.2, 5, 0x3b4048] };
    if (tall[kind]) return { w: tall[kind][0], h: tall[kind][1], d: tall[kind][0], color: tall[kind][2], collider: { r: 0.3 } };
    if (kind === 'ramp') return { w: 4, h: 1.4, d: 8, color: 0xe3a53a, collider: null, ramp: { w: 4, l: 8, h: 1.4 } };
    if (kind === 'container') return { w: 2.5, h: 2.6, d: 6, color: 0x2757c9, collider: { w: 2.5, d: 6 } };
    return { w: 1, h: 1, d: 1, color: 0xc7bfae, collider: { r: 0.5 } };
  },
  buildProp(kind) {
    const d = props._dims(kind), g = new THREE.Group();
    g.add(box(d.w, d.h, d.d, d.color));
    g.userData = { kind, height: d.h, collider: d.collider, ramp: d.ramp };
    return g;
  },
  buildInstanced(kind, matrices = []) {
    const d = props._dims(kind);
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(d.w, d.h, d.d).translate(0, d.h / 2, 0), cmat(d.color), matrices.length);
    matrices.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = true;
    im.userData = { kind, height: d.h, collider: d.collider };
    return im;
  },
  setNight() {},
};

// ------------------------------------------------------------------ landmarks
export const landmarks = {
  buildLandmark(kind, opts = {}) {
    const sizes = { 'ferris-wheel': [40, 44, 10], lighthouse: [8, 30, 8], pier: [10, 0.5, opts.length || 120], bridge: [12, 0.6, opts.length || 120] };
    const [w, h, d] = sizes[kind] || [8, 14, 8];
    const g = new THREE.Group(), deckY = kind === 'pier' ? 2 : 3;
    const m = box(w, h, d, 0xf6efe2); if (kind === 'pier' || kind === 'bridge') m.position.y = deckY - h;
    g.add(m);
    g.userData = { kind, footprint: { w, d }, colliders: kind === 'pier' || kind === 'bridge' ? [] : [{ x: 0, z: 0, w, d, h }] };
    if (kind === 'pier' || kind === 'bridge') g.userData.deck = { y: deckY, w, l: d };
    return g;
  },
  setNight() {},
};

// ------------------------------------------------------------------ environment
export const environment = {
  createEnvironment() {
    const group = new THREE.Group();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 16, 8), new THREE.MeshBasicMaterial({ color: 0x8ec9e8, side: THREE.BackSide, fog: false, depthWrite: false }));
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), mat(0x19a7a8, { flatShading: false, roughness: 0.4 }));
    ocean.position.y = -0.6;
    const sun = new THREE.DirectionalLight(0xfff1d6, 3), hemi = new THREE.HemisphereLight(0xbfe3ff, 0xd9c7a0, 1);
    group.add(sky, ocean, sun, sun.target, hemi);
    const state = { night: 0, sunDir: new THREE.Vector3(0.3, 0.8, 0.5).normalize(), fogColor: new THREE.Color(0xcfe6ee), exposure: 1 };
    return {
      group, sun, hemi, state,
      update(h = 12, t = 0, cam) {
        const a = ((h - 6) / 12) * Math.PI;
        state.sunDir.set(Math.cos(a) * 0.8, Math.sin(a), 0.45).normalize();
        state.night = THREE.MathUtils.clamp(0.5 - state.sunDir.y * 3, 0, 1);
        const day = 1 - state.night, cx = cam ? cam.x : 0, cz = cam ? cam.z : 0;
        sky.material.color.setRGB(0.07 + 0.49 * day, 0.11 + 0.68 * day, 0.21 + 0.7 * day);
        state.fogColor.copy(sky.material.color);
        sky.position.set(cx, 0, cz); ocean.position.set(cx, -0.6, cz);
        const d = state.sunDir.y > 0 ? state.sunDir : state.sunDir.clone().negate();
        sun.target.position.set(cx, 0, cz); sun.position.set(cx + d.x * 300, Math.abs(d.y) * 300 + 20, cz + d.z * 300);
        sun.intensity = 0.25 + 2.75 * day; hemi.intensity = 0.3 + 0.7 * day;
      },
    };
  },
};

// ------------------------------------------------------------------ audio (silent)
export const audio = {
  createAudio() {
    const noop = () => {};
    const radio = { stations: [], current: null, tune: noop, next: noop, prev: noop };
    return { unlock: noop, setVolume: noop, listener: noop, engine: { start: noop, update: noop, stop: noop }, skid: noop, siren: noop, play: noop, ambience: noop, radio, update: noop };
  },
};

// ------------------------------------------------------------------ ui (bare-bones)
export const ui = {
  createUI({ root, bus }) {
    const el = (html, css) => { const d = document.createElement('div'); d.innerHTML = html; d.style.cssText = css; root.appendChild(d); return d; };
    const panelCss = 'position:absolute;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;gap:14px;pointer-events:auto;background:rgba(17,28,54,.45);font:600 18px system-ui;color:#F6EFE2';
    const title = el('<div style="font-size:64px;font-weight:800">Marlow Bay</div><button data-e="ui:new-game">New game</button><button data-e="ui:continue">Continue</button>', panelCss);
    const creator = el('<div>Character</div><button data-e="creator:done">Start</button>', panelCss.replace('inset:0', 'top:0;bottom:0;right:0;width:440px'));
    const pause = el('<div style="font-size:40px">Paused</div><button data-e="ui:resume">Resume</button><button data-e="ui:quit">Quit to title</button>', panelCss);
    const hud = el('', 'position:absolute;left:16px;bottom:16px;display:none;font:600 15px system-ui;color:#F6EFE2;text-shadow:0 1px 2px #000;white-space:pre');
    let creatorState = null;
    const api = {
      blocking: false,
      showTitle({ hasSave } = {}) { title.style.display = 'flex'; title.querySelector('[data-e="ui:continue"]').style.display = hasSave ? '' : 'none'; api.blocking = true; },
      showCreator(o = {}) { creatorState = o; creator.style.display = 'flex'; api.blocking = true; },
      showHUD() { hud.style.display = 'block'; }, hideHUD() { hud.style.display = 'none'; },
      update(s) { const txt = `$${s.money}  ${s.district || ''} · ${s.street || ''}\n${s.speed != null ? Math.round(s.speed) + ' km/h  ' : ''}${s.prompt ? `[${s.prompt.key}] ${s.prompt.label}` : ''}${s.objective ? '\n' + s.objective : ''}`; if (hud.textContent !== txt) hud.textContent = txt; },
      setMap() {}, toast() {}, banner() {}, showDialogue: async () => {}, showPhone() {}, toggleMap() {}, radioChanged() {},
      showPause() { pause.style.display = 'flex'; api.blocking = true; },
    };
    root.addEventListener('click', (ev) => {
      const e = ev.target?.dataset?.e; if (!e) return;
      title.style.display = creator.style.display = pause.style.display = 'none'; api.blocking = false;
      bus.emit(e, e === 'creator:done' ? { appearance: creatorState?.appearance, name: creatorState?.name || 'Newcomer' } : undefined);
    });
    return api;
  },
};
