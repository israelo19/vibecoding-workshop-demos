// A small transparent 3D stage that shows the player's peg doll on a wooden turntable.
// One instance is shared: its canvas is moved between the hub and the Workbench.
import * as THREE from 'three';

export class AvatarStage {
  constructor(mods, look) {
    this.mods = mods;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'avatar-canvas';
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, premultipliedAlpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x000000, 0);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    this.scene.add(new THREE.HemisphereLight(0xfff6e8, 0xd9b98c, 1.25));
    const key = new THREE.DirectionalLight(0xfff0d6, 2.4);
    key.position.set(2.5, 5, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -3, right: 3, top: 4, bottom: -2, near: 0.5, far: 20 });
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 3;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xbfd6ff, 0.7);
    rim.position.set(-3, 2.5, -3);
    this.scene.add(rim);

    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);
    try {
      const base = mods.parts.createPartMesh({ shape: 'cylinder', size: [2.3, 0.3, 2.3], color: 'natural beech', material: 'wood' });
      base.position.y = -0.15;
      const foot = mods.parts.createPartMesh({ shape: 'cylinder', size: [1.8, 0.26, 1.8], color: 'toffee', material: 'wood' });
      foot.position.y = -0.43;
      this.base = new THREE.Group();
      this.base.add(base, foot);
      this.turntable.add(this.base);
    } catch (err) { /* placeholder art may not support this */ }

    this.avatar = mods.avatar.buildAvatar(look);
    this.turntable.add(this.avatar);
    this.look = look;
    this.state = 'idle';
    this.stateUntil = 0;
    this.spin = 0.35;
    this.autoSpin = true;
    this.zoom = 1;
    this.t = 0;
    this.running = false;
    this.last = 0;
    this._frame = this._frame.bind(this);
    this._bindDrag();
  }

  _bindDrag() {
    const c = this.canvas;
    let dragging = false, lx = 0;
    c.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } });
    c.addEventListener('pointermove', (e) => { if (!dragging) return; this.turntable.rotation.y += (e.clientX - lx) * 0.012; lx = e.clientX; this.autoSpinPause = 2.5; });
    const end = () => { dragging = false; };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
  }

  // base: show the wooden turntable (Workbench) or stand the peg straight on whatever is below the canvas (hub shelf)
  mount(container, { zoom = 1, autoSpin = true, facing = 0.45, base = true } = {}) {
    container.append(this.canvas);
    this.container = container;
    this.zoom = zoom;
    this.autoSpin = autoSpin;
    this.showBase = base;
    if (this.base) this.base.visible = base;
    if (!autoSpin) this.turntable.rotation.y = facing;
    this.resize();
    this.start();
  }

  resize() {
    if (!this.container) return;
    const w = Math.max(2, this.container.clientWidth), h = Math.max(2, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const d = 8.6 / this.zoom;
    if (this.showBase) {
      this.camera.position.set(0, 1.75, d);
      this.camera.lookAt(0, 0.9, 0);
    } else {
      // feet near the bottom edge of the canvas
      const half = d * Math.tan((this.camera.fov * Math.PI) / 360);
      this.camera.position.set(0, half - 0.12 + 0.35, d);
      this.camera.lookAt(0, half - 0.12, 0);
    }
    this.camera.updateProjectionMatrix();
  }

  setLook(look) {
    this.look = look;
    this.mods.avatar.updateLook(this.avatar, look);
  }

  play(state, seconds = 1.4) { this.state = state; this.stateUntil = this.t + seconds; }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this._frame);
  }
  stop() { this.running = false; }

  _frame(now) {
    if (!this.running) return;
    requestAnimationFrame(this._frame);
    if (!this.canvas.isConnected || this.canvas.offsetParent === null) return; // hidden: skip the work
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    if (this.autoSpinPause > 0) this.autoSpinPause -= dt;
    else if (this.autoSpin) this.turntable.rotation.y += dt * this.spin;
    if (this.state !== 'idle' && this.t > this.stateUntil) this.state = 'idle';
    this.mods.avatar.animateAvatar(this.avatar, { state: this.state, speed: 0, vy: 0, grounded: true }, this.t, dt);
    this.mods.parts.updateMaterials(this.t);
    this.renderer.render(this.scene, this.camera);
  }
}
