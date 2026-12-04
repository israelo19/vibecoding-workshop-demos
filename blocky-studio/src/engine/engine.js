// Pegtown engine: renderer + scene + fixed-timestep loop, and the glue between world, player, camera,
// art, audio and whatever script is running.
import * as THREE from 'three';
import { World } from './world.js';
import { Player } from './player.js';
import { CameraRig } from './camera.js';
import { Input } from './input.js';
import { conventions, detectConventions, rayPart } from './collide.js';

const STEP = 1 / 60;
const DEG = Math.PI / 180;

export class Engine {
  constructor({ canvas, container, mods, look }) {
    this.STEP = STEP;
    this.mods = mods;
    this.canvas = canvas;
    this.container = container;
    this.listeners = new Map();
    this.conventions = detectConventions(mods.parts);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 900);
    this.scene.add(this.camera);

    this.input = new Input();
    this.cam = new CameraRig(this, this.camera, canvas);
    this.game = this._newGame();
    this.world = new World(this);
    this.player = new Player(this);

    // avatar
    this.look = look || mods.avatar.defaultLook();
    this.avatar = mods.avatar.buildAvatar(this.look);
    this.scene.add(this.avatar);

    // soft blob under the player: makes landings readable
    const blobTex = makeBlobTexture();
    this.blob = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.38, color: 0x1a1420, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.renderOrder = 2;
    this.scene.add(this.blob);
    this.blobCandidates = [];

    this.fx = mods.fx.createFX(this.scene);
    this.audio = mods.audio.createAudio();
    this.table = null;
    try { this.table = mods.world.createTable(); if (this.table) this.scene.add(this.table); } catch (err) { /* optional */ }
    this.sky = null; this.skyPreset = null; this.sun = null;
    this.setSky('day');

    this.timers = [];
    this.updaters = [];
    this.keyHandlers = new Map();
    this.deathHandlers = [];
    this.respawnHandlers = [];
    this.respawnPoint = null;
    this.inputLocked = false;
    this.paused = false;
    this.active = false; // render loop running
    this.simulating = true; // fixed steps advance
    this.acc = 0;
    this.last = 0;
    this.t = 0; // render clock
    this.frames = 0; this.fps = 60; this.fpsT = 0; this.frameMs = 0;
    this.afterStep = null;
    this._v = new THREE.Vector3();
    this._focus = new THREE.Vector3();
    this._frame = this._frame.bind(this);

    this.input.onKey = (name) => {
      if (this.paused || !this.simulating) return;
      const list = this.keyHandlers.get(name);
      if (list) for (const fn of list.slice()) fn();
      const any = this.keyHandlers.get('*');
      if (any) for (const fn of any.slice()) fn(name);
    };

    this.resize();
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.resize()).observe(container);
    window.addEventListener('resize', () => this.resize());
  }

  /* ------------------------------------------------------------------ events */

  on(evt, fn) {
    if (!this.listeners.has(evt)) this.listeners.set(evt, []);
    this.listeners.get(evt).push(fn);
    return () => { const a = this.listeners.get(evt); const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); };
  }
  emit(evt, data) {
    const a = this.listeners.get(evt);
    if (!a) return;
    for (const fn of a.slice()) {
      try { fn(data); } catch (err) { console.error('[pegtown] listener error', err); }
    }
  }

  /* ------------------------------------------------------------------ game state */

  _newGame() {
    return {
      title: '', gravity: 60, stats: new Map(), time: 0, over: null,
      timer: { t: 0, running: false, shown: false, countdown: false, onDone: null },
      music: null, hint: '',
    };
  }

  // Tear the whole world down, ready for a script to rebuild it.
  resetGame() {
    this.world.reset();
    this.game = this._newGame();
    this.timers = [];
    this.updaters = [];
    this.keyHandlers = new Map();
    this.deathHandlers = [];
    this.respawnHandlers = [];
    this.respawnPoint = null;
    this.inputLocked = false;
    this.player.resetTuning();
    this.player.emote = null;
    this.afterStep = null;
    this.cam.resetView();
    this.emit('reset');
  }

  // Called once the script's top level has finished building.
  finishLoad({ keepPlayer = false } = {}) {
    this.world.finishLoad();
    const sp = this.world.spawn;
    if (!keepPlayer) {
      this.player.resetState(sp.x, sp.y, sp.z, sp.facing);
      this.cam.lookAlong(sp.facing);
    } else {
      this.player.dead = false; this.player.grounded = false; this.player.groundPart = null;
    }
    this.avatar.visible = true;
    this.acc = 0;
    this.emit('loaded');
  }

  setSky(preset) {
    preset = String(preset || 'day').toLowerCase();
    if (preset === this.skyPreset && this.sky) return;
    const known = ['day', 'sunset', 'night', 'space', 'candy', 'storm'];
    if (!known.includes(preset)) throw new Error(`Unknown sky "${preset}". Skies are: ${known.join(', ')}.`);
    if (this.sky) this.sky.dispose();
    this.sky = this.mods.world.createSky(preset);
    this.skyPreset = preset;
    this.sky.apply(this.scene, this.renderer);
    this._setupSun();
  }

  _setupSun() {
    this.ownSun = !this.mods.world.__real;
    if (!this.ownSun) { this.sun = this.sky.sun || null; return; }
    let sun = null;
    this.scene.traverse((o) => {
      if (o.isDirectionalLight && (!sun || (o.castShadow && !sun.castShadow) || (o.castShadow === sun.castShadow && o.intensity > sun.intensity))) sun = o;
    });
    this.sun = sun;
    if (!sun) return;
    sun.castShadow = true;
    const s = sun.shadow;
    if (s.mapSize.x < 2048) s.mapSize.set(2048, 2048);
    const R = 46;
    s.camera.left = -R; s.camera.right = R; s.camera.top = R; s.camera.bottom = -R;
    s.camera.near = 1; s.camera.far = 260;
    if (s.bias === 0) s.bias = -0.0005;
    if (s.normalBias === 0) s.normalBias = 0.05;
    s.camera.updateProjectionMatrix();
    if (!sun.target.parent) this.scene.add(sun.target);
    const d = sun.position.clone().sub(sun.target.position);
    if (d.lengthSq() < 1e-6) d.set(0.5, 1, 0.3);
    this.sunDir = d.normalize();
  }

  setStat(name, value, icon) {
    name = String(name);
    const cur = this.game.stats.get(name);
    if (cur) { cur.value = value; if (icon) cur.icon = icon; }
    else this.game.stats.set(name, { value, icon: icon || null });
    this.emit('stats', this.game.stats);
  }
  addStat(name, delta = 1) {
    name = String(name);
    const cur = this.game.stats.get(name);
    const v = (cur && typeof cur.value === 'number' ? cur.value : 0) + (Number(delta) || 0);
    this.setStat(name, v);
    return v;
  }
  getStat(name) { const s = this.game.stats.get(String(name)); return s ? s.value : undefined; }

  sfx(name, opts) { this.audio.play(name, opts); }
  fxBurst(kind, x, y, z, opts) { this.fx.burst(kind, this._v.set(x, y, z).clone(), opts || {}); }
  squashPart() {}

  message(text, seconds) { this.emit('message', { text: String(text), seconds: Number(seconds) || 2.5 }); }

  music(id) {
    if (id === false || id === null || id === 'none' || id === 'off') { this.game.music = 'none'; this.audio.music.stop(); return; }
    id = String(id);
    this.game.music = id;
    if (this.audio.music.current !== id) this.audio.music.play(id);
  }

  /* ------------------------------------------------------------------ timers */

  after(sec, fn, repeat = false) {
    const timer = { t: Math.max(0, Number(sec) || 0), interval: Math.max(0.01, Number(sec) || 0.01), fn, repeat, cancelled: false };
    this.timers.push(timer);
    return timer;
  }

  _runTimers(dt) {
    const timers = this.timers;
    const n = timers.length;
    for (let i = 0; i < n; i++) {
      const tm = timers[i];
      if (tm.cancelled) continue;
      tm.t -= dt;
      if (tm.t <= 1e-9) {
        if (tm.repeat) tm.t += tm.interval; else tm.cancelled = true;
        tm.fn();
      }
    }
    if (timers.length > 64 || (this.world.stepIndex & 63) === 0) {
      // compact (timers may have been replaced by a reset inside a callback)
      if (this.timers === timers) this.timers = timers.filter((x) => !x.cancelled);
    }
  }

  /* ------------------------------------------------------------------ player events */

  killPlayer(reason = 'script') {
    const p = this.player;
    if (p.dead || this.game.over) return;
    p.dead = true; p.deadTimer = 0.85;
    this.avatar.visible = false;
    this.fxBurst('poof', p.x, p.y + 1, p.z, { count: 16 });
    this.sfx(reason === 'fall' ? 'whoosh' : 'die');
    this.emit('death', { reason });
    for (const fn of this.deathHandlers.slice()) fn(reason);
  }

  respawnPlayer() {
    const p = this.player;
    const sp = this.respawnPoint || this.world.spawn;
    const facing = sp.facing ?? this.world.spawn.facing;
    p.resetState(sp.x, sp.y + 0.05, sp.z, facing);
    this.cam.lookAlong(facing);
    this.avatar.visible = true;
    this.fxBurst('poof', p.x, p.y + 1, p.z, { count: 14 });
    this.sfx('respawn');
    this.emit('respawn');
    for (const fn of this.respawnHandlers.slice()) fn();
  }

  reachCheckpoint(cp) {
    if (cp.active) return;
    for (const other of this.world.checkpoints) {
      if (other.active) { other.active = false; this.world.tweenPart(other.pad, { color: 'cream' }, 0.4); }
    }
    cp.active = true;
    this.world.tweenPart(cp.pad, { color: 'mustard' }, 0.35);
    this.respawnPoint = { x: cp.x, y: cp.y, z: cp.z, facing: cp.facing !== null ? cp.facing : this.cam.yaw / DEG };
    this.fxBurst('checkpoint', cp.x, cp.y + 0.4, cp.z);
    this.sfx('checkpoint');
    this.emit('checkpoint', { name: cp.name });
    if (cp.onReach) cp.onReach();
  }

  reachGoal(goal) {
    if (goal.reached || this.game.over) return;
    goal.reached = true;
    if (goal.onReach) goal.onReach();
    else this.win(goal.message || 'You made it!');
  }

  win(message) {
    if (this.game.over) return;
    this.game.over = 'win';
    this.game.timer.running = false;
    const p = this.player;
    p.emote = 'cheer'; p.emoteTimer = 60;
    this.fxBurst('confetti', p.x, p.y + 2.2, p.z, { count: 80 });
    this.fxBurst('fireworks', p.x, p.y + 6, p.z);
    this.sfx('win');
    this.audio.music.play('victory');
    this.emit('win', { message: String(message ?? 'You win!'), time: this.game.timer.shown ? this.game.timer.t : null, stats: this.game.stats });
  }

  lose(message) {
    if (this.game.over) return;
    this.game.over = 'lose';
    this.game.timer.running = false;
    this.player.emote = 'dizzy'; this.player.emoteTimer = 60;
    this.sfx('lose');
    this.emit('lose', { message: String(message ?? 'Try again!'), stats: this.game.stats });
  }

  setLook(look) {
    this.look = look;
    this.mods.avatar.updateLook(this.avatar, look);
  }

  /* ------------------------------------------------------------------ loop */

  resize() {
    const w = Math.max(2, this.container.clientWidth), h = Math.max(2, this.container.clientHeight);
    if (w === this._w && h === this._h) return;
    this._w = w; this._h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.active) this.renderOnce();
  }

  start() {
    if (this.active) return;
    this.active = true;
    this.last = performance.now();
    requestAnimationFrame(this._frame);
  }
  stop() { this.active = false; }

  fixedStep() {
    const dt = STEP;
    const game = this.game;
    game.time += dt;
    this.world.beginStep();
    this._runTimers(dt);
    const tm = game.timer;
    if (tm.running) {
      if (tm.countdown) {
        tm.t -= dt;
        if (tm.t <= 0) { tm.t = 0; tm.running = false; const fn = tm.onDone; tm.onDone = null; if (fn) fn(); }
      } else tm.t += dt;
    }
    const ups = this.updaters;
    for (let i = 0; i < ups.length; i++) ups[i](dt);
    this.world.updateKinematics(dt);
    const input = this.cam.fly ? null : this.input.read(this.cam.yaw);
    this.player.step(dt, input);
    // collectibles
    const p = this.player;
    if (!p.dead) {
      const cs = this.world.collectibles;
      const cx = p.x, cy = p.y + 1, cz = p.z;
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i];
        if (c.collected) continue;
        const dx = c.x - cx, dy = c.y - cy, dz = c.z - cz;
        if (dx * dx + dz * dz < 1.69 && dy * dy < 2.6) this.collect(c);
      }
    }
    this.world.resolveTouches();
    if (this.afterStep) { const fn = this.afterStep; this.afterStep = null; fn(); }
  }

  collect(c) {
    this.world.removeCollectible(c);
    if (c.stat) this.addStat(c.stat, c.value);
    this.sfx(c.kind === 'gem' ? 'gem' : 'coin');
    this.fxBurst(c.kind === 'gem' ? 'sparkle' : 'coin', c.x, c.y, c.z);
    if (c.onCollect) c.onCollect();
  }

  // Run fixed steps synchronously (tests and fast-forward).
  advance(steps = 1) {
    for (let i = 0; i < steps; i++) this.fixedStep();
  }

  _frame(now) {
    if (!this.active) return;
    requestAnimationFrame(this._frame);
    const t0 = performance.now();
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.1) dt = 0.1;
    if (!this.paused && this.simulating) {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= STEP && steps < 5) { this.fixedStep(); this.acc -= STEP; steps++; }
      if (steps === 5) this.acc = 0;
    }
    this.render(dt);
    // fps
    this.frames++; this.fpsT += dt;
    this.frameMs += (performance.now() - t0 - this.frameMs) * 0.1;
    if (this.fpsT >= 0.5) { this.fps = this.frames / this.fpsT; this.frames = 0; this.fpsT = 0; }
  }

  renderOnce() { this.render(0); }

  render(dt) {
    const alpha = (!this.paused && this.simulating) ? Math.min(1, this.acc / STEP) : 1;
    if (!this.paused) this.t += dt;
    const t = this.t;
    const p = this.player;
    const px = p.prevX + (p.x - p.prevX) * alpha, py = p.prevY + (p.y - p.prevY) * alpha, pz = p.prevZ + (p.z - p.prevZ) * alpha;
    let dyaw = (p.yaw - p.prevYaw) % (Math.PI * 2);
    if (dyaw > Math.PI) dyaw -= Math.PI * 2; else if (dyaw < -Math.PI) dyaw += Math.PI * 2;
    this.world.render(alpha);
    this.world.animate(t);
    this.avatar.position.set(px, py, pz);
    this.avatar.rotation.y = p.prevYaw + dyaw * alpha;
    if (!this.paused) {
      this.mods.avatar.animateAvatar(this.avatar, { state: p.state, speed: p.moveSpeed, vy: p.vy, grounded: p.grounded }, t, dt || STEP);
    }
    this.cam.update(dt || STEP, px, py, pz);
    this._updateBlob(px, py, pz);
    if (this.sun && this.ownSun) {
      // placeholder sky only: keep the shadow frustum centred on the action (the real sky does this itself)
      const fx = Math.round(px / 2) * 2, fy = Math.round(py / 2) * 2, fz = Math.round(pz / 2) * 2;
      this.sun.target.position.set(fx, fy, fz);
      this.sun.position.set(fx + this.sunDir.x * 120, fy + this.sunDir.y * 120, fz + this.sunDir.z * 120);
      this.sun.target.updateMatrixWorld();
    }
    this.sky.update(t, this.camera.position, this._focus.set(px, py + 1, pz));
    this.mods.parts.updateMaterials(t);
    if (!this.paused) this.fx.update(dt);
    this.audio.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.emit('frame', dt);
  }

  _updateBlob(px, py, pz) {
    const blob = this.blob;
    if (this.player.dead || !this.avatar.visible) { blob.visible = false; return; }
    const cand = this.world.query(px - 0.3, py - 40, pz - 0.3, px + 0.3, py + 1, pz + 0.3, this.blobCandidates);
    let best = Infinity;
    for (let i = 0; i < cand.length; i++) {
      const part = cand[i];
      if (!part.solid || !part.visible) continue;
      const t = rayPart(part, px, py + 0.9, pz, 0, -1, 0, 41, 0);
      if (t < best) best = t;
    }
    if (best === Infinity) { blob.visible = false; return; }
    const h = Math.max(0, best - 0.9);
    blob.visible = true;
    blob.position.set(px, py + 0.9 - best + 0.03, pz);
    const s = 1.5 + Math.min(h, 12) * 0.05;
    blob.scale.set(s, s, 1);
    blob.material.opacity = 0.42 * Math.max(0.25, 1 - h / 26);
  }

  stats() {
    const info = this.renderer.info;
    return {
      fps: Math.round(this.fps * 10) / 10,
      frameMs: Math.round(this.frameMs * 100) / 100,
      parts: this.world.partCount,
      dynamicParts: this.world.dynamic.size,
      collectibles: this.world.collectibles.filter((c) => !c.collected).length,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
    };
  }
}

function makeBlobTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}
