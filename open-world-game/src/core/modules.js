// Marlow Bay — loads the sibling modules (models, audio, UI) with dynamic import() and falls back to simple
// placeholders when one is missing or throws, so the game always boots.
import * as FB from './placeholders.js';

const SRC = new URL('../', import.meta.url);

async function tryImport(rel) {
  try { return await import(new URL(rel, SRC).href); }
  catch (err) { console.warn(`[modules] ${rel} unavailable — using placeholder:`, err && err.message ? err.message : err); return null; }
}

function guard(name, real, fallback, check) {
  if (typeof real !== 'function') return fallback;
  let warned = false;
  return (...args) => {
    try {
      const r = real(...args);
      if (check && !check(r)) throw new Error('unexpected result');
      return r;
    } catch (err) {
      if (!warned) { warned = true; console.warn(`[modules] ${name}(${typeof args[0] === 'string' ? args[0] : ''}) failed — placeholder used:`, err); }
      return fallback(...args);
    }
  };
}
const isObj3D = (o) => !!o && o.isObject3D === true;
const quiet = (name, fn) => { let warned = false; return (...a) => { try { return fn(...a); } catch (err) { if (!warned) { warned = true; console.warn(`[modules] ${name} threw:`, err); } return undefined; } }; };

/** Fill in any missing members of `obj` from `defaults` (recursively for plain sub-objects) and make methods non-throwing. */
function harden(name, obj, defaults) {
  if (!obj || typeof obj !== 'object') return defaults;
  for (const [k, d] of Object.entries(defaults)) {
    const v = obj[k];
    if (typeof d === 'function') {
      if (typeof v !== 'function') obj[k] = d;
    } else if (d && typeof d === 'object' && !Array.isArray(d)) {
      if (!v || typeof v !== 'object') obj[k] = d; else harden(`${name}.${k}`, v, d);
    } else if (v === undefined) obj[k] = d;
  }
  return obj;
}

export async function loadModules(onStep = () => {}) {
  const names = ['vehicles', 'character', 'buildings', 'props', 'landmarks', 'environment'];
  const [veh, chr, bld, prp, lmk, env, aud, ui] = await Promise.all([
    ...names.map((n) => tryImport(`models/${n}.js`)), tryImport('audio/index.js'), tryImport('ui/index.js'),
  ]);
  onStep('modules');
  const real = { vehicles: !!veh, character: !!chr, buildings: !!bld, props: !!prp, landmarks: !!lmk, environment: !!env, audio: !!aud, ui: !!ui };

  const M = { real };

  // vehicles
  const fv = FB.vehicles;
  M.VEHICLE_SPECS = { ...fv.VEHICLE_SPECS, ...((veh && veh.VEHICLE_SPECS) || {}) };
  if (veh && typeof veh.setNight === 'function') M.vehiclesSetNight = quiet('vehicles.setNight', veh.setNight);
  M.buildVehicle = guard('buildVehicle', veh && veh.buildVehicle, fv.buildVehicle, (g) => isObj3D(g) && g.userData && Array.isArray(g.userData.wheels));

  // character
  const fc = FB.character;
  const chrOk = chr && typeof chr.buildCharacter === 'function' && typeof chr.animateCharacter === 'function';
  const C = chrOk ? chr : fc;
  M.APPEARANCE_OPTIONS = C.APPEARANCE_OPTIONS || fc.APPEARANCE_OPTIONS;
  M.defaultAppearance = C.defaultAppearance || fc.defaultAppearance;
  M.randomAppearance = C.randomAppearance || M.defaultAppearance;
  M.buildCharacter = C.buildCharacter;
  M.updateAppearance = quiet('updateAppearance', C.updateAppearance || (() => {}));
  M.animateCharacter = quiet('animateCharacter', C.animateCharacter);
  M.buildCrowdCharacter = C.buildCrowdCharacter || C.buildCharacter;
  real.character = !!chrOk;

  // buildings
  const fb = FB.buildings;
  M.BUILDING_STYLES = (bld && bld.BUILDING_STYLES) || fb.BUILDING_STYLES;
  M.buildBuilding = guard('buildBuilding', bld && bld.buildBuilding, fb.buildBuilding, isObj3D);
  M.suggestBuilding = guard('suggestBuilding', bld && bld.suggestBuilding, fb.suggestBuilding, (s) => s && s.style && Array.isArray(s.width));
  const nightFns = [];
  if (bld && typeof bld.setNight === 'function') nightFns.push(quiet('buildings.setNight', bld.setNight));

  // props
  const fp = FB.props;
  M.PROP_KINDS = (prp && prp.PROP_KINDS) || fp.PROP_KINDS;
  M.PROP_INFO = (prp && prp.PROP_INFO) || null;
  M.buildProp = guard('buildProp', prp && prp.buildProp, fp.buildProp, isObj3D);
  M.buildInstanced = guard('buildInstanced', prp && prp.buildInstanced, fp.buildInstanced, isObj3D);
  M.propsUpdate = prp && typeof prp.update === 'function' ? quiet('props.update', prp.update) : null;
  if (prp && typeof prp.setNight === 'function') nightFns.push(quiet('props.setNight', prp.setNight));

  // landmarks
  M.buildLandmark = guard('buildLandmark', lmk && lmk.buildLandmark, FB.landmarks.buildLandmark, isObj3D);
  if (lmk && typeof lmk.setNight === 'function') nightFns.push(quiet('landmarks.setNight', lmk.setNight));
  if (M.vehiclesSetNight) nightFns.push(M.vehiclesSetNight);
  M.setNight = (amount) => { for (const fn of nightFns) fn(amount); };

  // environment
  M.createEnvironment = guard('createEnvironment', env && env.createEnvironment, FB.environment.createEnvironment, (e) => e && e.group && e.sun && e.state);
  M.SEA_LEVEL = env && typeof env.SEA_LEVEL === 'number' ? env.SEA_LEVEL : -0.6;

  // audio
  M.createAudio = () => {
    const fallback = FB.audio.createAudio();
    let a = null;
    try { a = aud && aud.createAudio ? aud.createAudio() : null; } catch (err) { console.warn('[modules] createAudio failed — silent placeholder:', err); }
    if (!a) return fallback;
    harden('audio', a, fallback);
    for (const k of ['unlock', 'setVolume', 'listener', 'skid', 'siren', 'play', 'ambience', 'update']) a[k] = quiet(`audio.${k}`, a[k].bind(a));
    for (const k of ['start', 'update', 'stop']) a.engine[k] = quiet(`audio.engine.${k}`, a.engine[k].bind(a.engine));
    for (const k of ['tune', 'next', 'prev']) a.radio[k] = quiet(`audio.radio.${k}`, a.radio[k].bind(a.radio));
    return a;
  };

  // ui
  M.createUI = (opts) => {
    let u = null;
    try { u = ui && ui.createUI ? ui.createUI(opts) : null; } catch (err) { console.warn('[modules] createUI failed — placeholder UI:', err); }
    if (!u) return FB.ui.createUI(opts);
    const fallback = { blocking: false, showTitle() {}, showCreator() {}, showHUD() {}, hideHUD() {}, update() {}, setMap() {}, toast() {}, banner() {}, showDialogue: async () => {}, showPhone() {}, showPause() {}, toggleMap() {}, radioChanged() {} };
    try {
      for (const [k, d] of Object.entries(fallback)) {
        if (typeof d !== 'function') continue;
        if (typeof u[k] !== 'function') u[k] = d; else if (k !== 'showDialogue') u[k] = quiet(`ui.${k}`, u[k].bind(u));
      }
    } catch (err) { console.warn('[modules] could not harden the UI object:', err); }
    return u;
  };

  return M;
}
