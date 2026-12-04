// Loads the ART and AUDIO modules with dynamic import() and wraps every export so that a missing or
// throwing function falls back to a simple placeholder. The app always boots, whatever state the siblings are in.
import * as THREE from 'three';

const warned = new Set();
function warnOnce(key, err) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[pegtown] ${key} failed, using placeholder:`, err && err.message ? err.message : err);
}

/* ------------------------------------------------------------------ fallbacks */

const FB_COLORS = {
  'barn red': 0xC8452F, mustard: 0xE2A72E, sage: 0x8FB58A, 'robin blue': 0x5BA7C9, plum: 0x7A4B7A,
  cream: 0xF5EBD7, 'clay pink': 0xE79A85, forest: 0x2F6B4F, ink: 0x2B2A33, 'natural beech': 0xE0BF8E,
};
function fbResolveColor(c) {
  if (typeof c === 'number' && isFinite(c)) return c & 0xffffff;
  if (typeof c === 'string') {
    const s = c.trim().toLowerCase();
    if (/^#?[0-9a-f]{6}$/.test(s)) return parseInt(s.replace('#', ''), 16);
    if (FB_COLORS[s] !== undefined) return FB_COLORS[s];
  }
  return 0xE0BF8E;
}
const fbGeo = {};
function fbGeometry(shape) {
  if (fbGeo[shape]) return fbGeo[shape];
  let g;
  switch (shape) {
    case 'ball': g = new THREE.SphereGeometry(0.5, 20, 14); break;
    case 'cylinder': g = new THREE.CylinderGeometry(0.5, 0.5, 1, 24); break;
    case 'cone': g = new THREE.ConeGeometry(0.5, 1, 24); break;
    case 'ring': g = new THREE.TorusGeometry(0.4, 0.1, 10, 24); break;
    case 'star': g = new THREE.OctahedronGeometry(0.5); break;
    default: g = new THREE.BoxGeometry(1, 1, 1);
  }
  return (fbGeo[shape] = g);
}
const fbParts = {
  SHAPES: ['block', 'ball', 'cylinder', 'wedge', 'cone', 'arch', 'ring', 'star'],
  MATERIALS: ['wood', 'paint', 'glass', 'neon', 'grass', 'lava', 'ice', 'bouncy', 'metal', 'fabric', 'sand', 'water', 'cloud', 'candy'],
  COLORS: FB_COLORS,
  resolveColor: fbResolveColor,
  createPartMesh(spec = {}) {
    const mesh = new THREE.Mesh(fbGeometry('block'), new THREE.MeshStandardMaterial({ roughness: 0.8 }));
    mesh.castShadow = mesh.receiveShadow = true;
    fbParts.updatePartMesh(mesh, { shape: 'block', size: [1, 1, 1], color: 'natural beech', ...spec });
    return mesh;
  },
  updatePartMesh(mesh, spec = {}) {
    if (spec.shape !== undefined) mesh.geometry = fbGeometry(spec.shape);
    if (spec.size !== undefined) mesh.scale.set(spec.size[0] || 1, spec.size[1] || 1, spec.size[2] || 1);
    if (spec.color !== undefined) mesh.material.color.setHex(fbResolveColor(spec.color));
    return mesh;
  },
  updateMaterials() {},
};

const fbAvatar = {
  AVATAR_OPTIONS: {
    body: ['#C8452F', '#E2A72E', '#8FB58A', '#5BA7C9', '#7A4B7A'],
    skin: ['#E0BF8E', '#B9824F', '#8A5A3C'],
  },
  defaultLook: () => ({ body: '#5BA7C9', skin: '#E0BF8E' }),
  randomLook(rng = Math.random) {
    const look = {};
    for (const k in fbAvatar.AVATAR_OPTIONS) {
      const a = fbAvatar.AVATAR_OPTIONS[k];
      look[k] = a[Math.floor(rng() * a.length) % a.length];
    }
    return look;
  },
  buildAvatar(look) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 1.2, 20), new THREE.MeshStandardMaterial({ roughness: 0.7 }));
    body.position.y = 0.6; body.castShadow = true; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 14), new THREE.MeshStandardMaterial({ roughness: 0.7 }));
    head.position.y = 1.55; head.castShadow = true; g.add(head);
    g.userData = { look: null, height: 2, radius: 0.6, _fbBody: body, _fbHead: head };
    fbAvatar.updateLook(g, look);
    return g;
  },
  updateLook(group, look) {
    const l = { ...fbAvatar.defaultLook(), ...(group.userData.look || {}), ...(look || {}) };
    group.userData.look = l;
    if (group.userData._fbBody) group.userData._fbBody.material.color.set(l.body || '#5BA7C9');
    if (group.userData._fbHead) group.userData._fbHead.material.color.set(l.skin || '#E0BF8E');
    return group;
  },
  animateAvatar() {},
};

const fbWorld = {
  createSky(preset = 'day') {
    const BG = { day: 0xBFE3F2, sunset: 0xF4B183, night: 0x1B2340, space: 0x0B0B1A, candy: 0xFAD7E6, storm: 0x4A5563 };
    const group = new THREE.Group();
    const hemi = new THREE.HemisphereLight(0xffffff, 0xb09070, 0.9);
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sun.position.set(30, 50, 20); sun.castShadow = true;
    group.add(hemi, sun, sun.target);
    const bg = new THREE.Color(BG[preset] ?? BG.day);
    return {
      group, preset, sun,
      apply(scene) { scene.background = bg; scene.fog = new THREE.Fog(bg, 80, 320); if (group.parent !== scene) scene.add(group); },
      update() {},
      dispose() { group.removeFromParent(); },
    };
  },
  buildDecor(kind) {
    const g = new THREE.Group(); g.name = 'decor:' + kind;
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2, 8), new THREE.MeshStandardMaterial({ color: 0x8FB58A, roughness: 0.8 }));
    m.position.y = 1; m.castShadow = true; g.add(m);
    return g;
  },
  createTable() {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CircleGeometry(400, 48), new THREE.MeshStandardMaterial({ color: 0xC9A06E, roughness: 0.9 }));
    m.rotation.x = -Math.PI / 2; m.position.y = -60; m.receiveShadow = true; g.add(m);
    return g;
  },
};

const fbFx = {
  createFX(scene) {
    const group = new THREE.Group(); if (scene) scene.add(group);
    return { group, burst() {}, update() {}, dispose() { group.removeFromParent(); } };
  },
};

const fbIcons = {
  icon(name, size = 20) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>`;
  },
};

const fbAudio = {
  createAudio() {
    const music = { tracks: [], current: null, play(id) { music.current = id; }, stop() { music.current = null; } };
    return { unlock() {}, setVolume() {}, play() {}, music, update() {} };
  },
};

/* ------------------------------------------------------------------ safe wrappers */

function wrapModule(name, real, fallback) {
  const out = { ...fallback, ...(real || {}) };
  for (const key of Object.keys(out)) {
    const realFn = real && real[key];
    const fbFn = fallback[key];
    if (typeof realFn === 'function' && typeof fbFn === 'function') {
      out[key] = (...args) => {
        try {
          return realFn(...args);
        } catch (err) {
          warnOnce(`${name}.${key}`, err);
          return fbFn(...args);
        }
      };
    }
  }
  out.__real = !!real;
  return out;
}

// Makes every method of an object swallow exceptions (fx, audio, sky instances).
export function safeObject(name, obj, fallbackObj = {}) {
  if (!obj || typeof obj !== 'object') return fallbackObj;
  return new Proxy(obj, {
    get(target, prop) {
      const v = target[prop];
      if (typeof v !== 'function') return v !== undefined ? v : fallbackObj[prop];
      return (...args) => {
        try {
          return v.apply(target, args);
        } catch (err) {
          warnOnce(`${name}.${String(prop)}`, err);
          const fb = fallbackObj[prop];
          return typeof fb === 'function' ? fb(...args) : undefined;
        }
      };
    },
  });
}

async function tryImport(path) {
  try {
    return await import(path);
  } catch (err) {
    warnOnce(`import ${path}`, err);
    return null;
  }
}

export async function loadModules() {
  const [avatar, parts, world, fx, icons, audio] = await Promise.all([
    tryImport('../art/avatar.js'),
    tryImport('../art/parts.js'),
    tryImport('../art/world.js'),
    tryImport('../art/fx.js'),
    tryImport('../art/icons.js'),
    tryImport('../audio/index.js'),
  ]);
  const mods = {
    avatar: wrapModule('avatar', avatar, fbAvatar),
    parts: wrapModule('parts', parts, fbParts),
    world: wrapModule('world', world, fbWorld),
    fx: wrapModule('fx', fx, fbFx),
    icons: wrapModule('icons', icons, fbIcons),
    audio: wrapModule('audio', audio, fbAudio),
  };
  // createSky / createFX / createAudio return objects whose methods must never throw into the game loop.
  const createSky = mods.world.createSky;
  mods.world.createSky = (preset) => {
    const sky = createSky(preset) || fbWorld.createSky(preset);
    return safeObject('sky', sky, fbWorld.createSky(preset));
  };
  const createFX = mods.fx.createFX;
  mods.fx.createFX = (scene) => safeObject('fx', createFX(scene) || fbFx.createFX(scene), { burst() {}, update() {} });
  const createAudio = mods.audio.createAudio;
  mods.audio.createAudio = () => {
    const a = createAudio() || fbAudio.createAudio();
    const fb = fbAudio.createAudio();
    const safe = safeObject('audio', a, fb);
    const music = safeObject('audio.music', a.music || fb.music, fb.music);
    return {
      unlock: () => safe.unlock(),
      setVolume: (v) => safe.setVolume(v),
      play: (n, o) => safe.play(n, o),
      update: (dt) => safe.update(dt),
      music,
      raw: a,
    };
  };
  return mods;
}
