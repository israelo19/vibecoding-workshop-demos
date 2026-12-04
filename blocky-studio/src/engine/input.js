// Keyboard state, key events for scripts, and a scripted-input override for tests.
const CODE_MAP = {
  KeyW: 'forward', ArrowUp: 'forward',
  KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'jump',
  KeyE: 'up', KeyQ: 'down',
  ShiftLeft: 'fast', ShiftRight: 'fast',
};

function isTyping(target) {
  if (!target) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function keyName(e) {
  let k = e.key;
  if (k === ' ' || e.code === 'Space') return 'space';
  if (!k) return '';
  k = k.toLowerCase();
  if (k.startsWith('arrow')) return k.slice(5);
  if (k === 'escape') return 'esc';
  return k;
}

export class Input {
  constructor() {
    this.state = { forward: false, back: false, left: false, right: false, jump: false, up: false, down: false, fast: false };
    this.down = new Set(); // key names currently held (for scripts)
    this.override = null;
    this.enabled = true;
    this.onKey = null; // (name) => void
    this.onAny = null;
    this._out = { x: 0, z: 0, jump: false };
    window.addEventListener('keydown', (e) => this._keydown(e));
    window.addEventListener('keyup', (e) => this._keyup(e));
    window.addEventListener('blur', () => this.clear());
  }

  clear() {
    for (const k in this.state) this.state[k] = false;
    this.down.clear();
  }

  _keydown(e) {
    if (!this.enabled || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    const action = CODE_MAP[e.code];
    if (action) {
      this.state[action] = true;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    }
    const name = keyName(e);
    if (name && !e.repeat) {
      this.down.add(name);
      if (this.onKey) this.onKey(name);
    }
    if (this.onAny) this.onAny(e);
  }

  _keyup(e) {
    const action = CODE_MAP[e.code];
    if (action) {
      // two keys can map to one action; only release when neither is held
      this.state[action] = false;
    }
    const name = keyName(e);
    if (name) this.down.delete(name);
  }

  // Scripted input for tests: set({ forward, back, left, right, jump }) or world-space { moveX, moveZ, jump }.
  set(o) {
    this.override = o && Object.keys(o).length ? { ...o } : null;
  }

  // Wish direction in world space for a camera looking along `yaw`.
  read(yaw) {
    const out = this._out;
    const s = this.state, o = this.override;
    let f = (s.forward ? 1 : 0) - (s.back ? 1 : 0);
    let r = (s.right ? 1 : 0) - (s.left ? 1 : 0);
    let jump = s.jump;
    if (o) {
      f += (Number(o.forward) || 0) - (Number(o.back) || 0);
      r += (Number(o.right) || 0) - (Number(o.left) || 0);
      jump = jump || !!o.jump;
    }
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    // forward = (sin, cos); right = (-cos, sin)
    out.x = sin * f - cos * r;
    out.z = cos * f + sin * r;
    if (o && (o.moveX !== undefined || o.moveZ !== undefined)) {
      out.x += Number(o.moveX) || 0; out.z += Number(o.moveZ) || 0;
    }
    out.jump = jump;
    return out;
  }
}
