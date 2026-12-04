// Third-person orbit camera (drag to look, wheel to zoom) that never ends up inside parts,
// plus a free "fly" camera for inspecting builds in the Studio.
import { rayPart } from './collide.js';

const DEG = Math.PI / 180;

export class CameraRig {
  constructor(engine, camera, dom) {
    this.engine = engine;
    this.camera = camera;
    this.dom = dom;
    this.yaw = 0; // direction the camera looks along (0 = +Z), radians
    this.pitch = 24 * DEG; // how far above the player the camera sits
    this.distance = 13;
    this.curDist = 13;
    this.sensitivity = 1;
    this.tx = 0; this.ty = 0; this.tz = 0; // smoothed focus point
    this.fly = false;
    this.fx = 0; this.fy = 10; this.fz = -20; this.fyaw = 0; this.fpitch = -0.3;
    this.dragging = false;
    this.candidates = [];
    this.lastX = 0; this.lastY = 0;
    this.snapNext = true;
    this._bind();
  }

  _bind() {
    const dom = this.dom;
    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.button !== 2) return;
      this.dragging = true; this.lastX = e.clientX; this.lastY = e.clientY;
      try { dom.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
      if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
      dom.classList.add('dragging');
    });
    dom.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY;
      this.lastX = e.clientX; this.lastY = e.clientY;
      this.rotate(dx, dy);
    });
    const end = (e) => {
      this.dragging = false; dom.classList.remove('dragging');
      try { dom.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    };
    dom.addEventListener('pointerup', end);
    dom.addEventListener('pointercancel', end);
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.fly) {
        const s = -e.deltaY * 0.02;
        const cp = Math.cos(this.fpitch);
        this.fx += Math.sin(this.fyaw) * cp * s; this.fy += Math.sin(this.fpitch) * s; this.fz += Math.cos(this.fyaw) * cp * s;
      } else {
        this.distance = Math.min(40, Math.max(3.5, this.distance * Math.exp(e.deltaY * 0.0012)));
      }
    }, { passive: false });
  }

  rotate(dx, dy) {
    const k = 0.0052 * this.sensitivity;
    if (this.fly) {
      this.fyaw -= dx * k;
      this.fpitch = Math.max(-1.5, Math.min(1.5, this.fpitch - dy * k));
    } else {
      this.yaw -= dx * k;
      this.pitch = Math.max(-0.35, Math.min(1.45, this.pitch + dy * k * 0.8));
    }
  }

  nudgeYaw(d) { this.yaw += d; }

  // Put the camera behind a facing direction (degrees), e.g. at spawn.
  lookAlong(facingDeg, snap = true) {
    this.yaw = facingDeg * DEG;
    if (snap) this.snapNext = true;
  }

  set({ yaw, pitch, distance } = {}) {
    this.scripted = true; // a game changed the view: the next game must not inherit it (see resetView)
    if (isFinite(yaw)) this.yaw = yaw * DEG;
    if (isFinite(pitch)) this.pitch = Math.max(-0.35, Math.min(1.45, pitch * DEG));
    if (isFinite(distance)) this.distance = Math.min(40, Math.max(3.5, distance));
  }

  /** Called when a game is torn down: undo any view a script set, but keep the player's own drag/zoom. */
  resetView() {
    if (!this.scripted) return;
    this.scripted = false;
    this.pitch = 24 * DEG;
    this.distance = 13;
  }

  setFly(on) {
    on = !!on;
    if (on === this.fly) return;
    this.fly = on;
    if (on) {
      const c = this.camera;
      this.fx = c.position.x; this.fy = c.position.y; this.fz = c.position.z;
      this.fyaw = this.yaw; this.fpitch = -this.pitch;
    } else this.snapNext = true;
  }

  update(dt, px, py, pz) {
    const cam = this.camera;
    if (this.fly) {
      const s = this.engine.input.state;
      const speed = (s.fast ? 42 : 16) * dt;
      const f = (s.forward ? 1 : 0) - (s.back ? 1 : 0), r = (s.right ? 1 : 0) - (s.left ? 1 : 0);
      const u = (s.up || s.jump ? 1 : 0) - (s.down ? 1 : 0);
      const sy = Math.sin(this.fyaw), cy = Math.cos(this.fyaw), cp = Math.cos(this.fpitch), sp = Math.sin(this.fpitch);
      this.fx += (sy * cp * f - cy * r) * speed;
      this.fz += (cy * cp * f + sy * r) * speed;
      this.fy += (sp * f + u) * speed;
      cam.position.set(this.fx, this.fy, this.fz);
      cam.lookAt(this.fx + sy * cp, this.fy + sp, this.fz + cy * cp);
      return;
    }
    // focus: follow x/z tightly, ease height so hops do not shake the view
    const fy = py + 1.55;
    if (this.snapNext) { this.tx = px; this.ty = fy; this.tz = pz; }
    else {
      const kxz = 1 - Math.exp(-22 * dt), ky = 1 - Math.exp(-9 * dt);
      this.tx += (px - this.tx) * kxz; this.tz += (pz - this.tz) * kxz;
      this.ty += (fy - this.ty) * ky;
    }
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    // direction from focus to camera
    const dx = -Math.sin(this.yaw) * cp, dy = sp, dz = -Math.cos(this.yaw) * cp;
    // pull in if something solid is in the way
    let want = this.distance;
    const world = this.engine.world;
    const ex = this.tx + dx * want, ey = this.ty + dy * want, ez = this.tz + dz * want;
    const cand = world.query(Math.min(this.tx, ex) - 0.5, Math.min(this.ty, ey) - 0.5, Math.min(this.tz, ez) - 0.5,
      Math.max(this.tx, ex) + 0.5, Math.max(this.ty, ey) + 0.5, Math.max(this.tz, ez) + 0.5, this.candidates);
    let hit = want;
    for (let i = 0; i < cand.length; i++) {
      const part = cand[i];
      if (!part.solid || !part.visible || part.destroyed) continue;
      if (part.material === 'glass') continue;
      let t = rayPart(part, this.tx, this.ty, this.tz, dx, dy, dz, want, 0.35);
      if (t < 0.4) {
        // the focus point is merely brushing this part (a low ceiling, a wall beside us): only count it if the
        // un-padded shape really is in the way further along the ray
        t = rayPart(part, this.tx, this.ty, this.tz, dx, dy, dz, want, 0);
        if (t < 0.05) continue;
      }
      if (t < hit) hit = t;
    }
    const target = Math.max(1.6, hit - 0.15);
    if (this.snapNext || target < this.curDist) this.curDist = target;
    else this.curDist += (target - this.curDist) * (1 - Math.exp(-5 * dt));
    this.snapNext = false;
    cam.position.set(this.tx + dx * this.curDist, this.ty + dy * this.curDist, this.tz + dz * this.curDist);
    cam.lookAt(this.tx, this.ty + 0.2, this.tz);
  }
}
