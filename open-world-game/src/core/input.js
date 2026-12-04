// Marlow Bay — keyboard + mouse input, with a virtual override for scripted tests.
//
// input.state  → { forward, back, left, right, run, jump, handbrake }  (booleans, or 0..1 numbers from the override)
// input.set({ forward: true, run: true })   // virtual override — replaces the keyboard until input.set(null)
// input.onAction(fn)                        // fn(code) for one-shot keys (KeyF, KeyE, KeyH, KeyR, KeyM, KeyC, Tab, Escape…)
// input.consumeLook() → { dx, dy, wheel, dragging }   (mouse drag deltas since the last call)

const MOVE_KEYS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'], jump: ['Space'], handbrake: ['Space'],
};
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'KeyF', 'KeyE', 'KeyH', 'KeyR', 'KeyM', 'KeyC']);

export function createInput(canvas, { isBlocked = () => false } = {}) {
  const down = new Set();
  const actions = [];
  let virtual = null;
  const look = { dx: 0, dy: 0, wheel: 0, dragging: false };
  let jumpEdge = false;
  let gestureFns = [];

  const state = { forward: 0, back: 0, left: 0, right: 0, run: 0, jump: 0, handbrake: 0 };
  function refresh() {
    const blocked = isBlocked();
    for (const k in MOVE_KEYS) {
      if (virtual) state[k] = +virtual[k] || 0;
      else state[k] = !blocked && MOVE_KEYS[k].some((c) => down.has(c)) ? 1 : 0;
    }
    return state;
  }

  const typing = (e) => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
  const gesture = () => { const fns = gestureFns; gestureFns = []; for (const fn of fns) { try { fn(); } catch (err) { console.warn(err); } } };

  window.addEventListener('keydown', (e) => {
    gesture();
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (isBlocked()) return;
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    down.add(e.code);
    if (e.code === 'Space') jumpEdge = true;
    for (const fn of actions) { try { fn(e.code, e); } catch (err) { console.warn('[input] action handler threw', err); } }
  });
  window.addEventListener('keyup', (e) => { down.delete(e.code); });
  window.addEventListener('blur', () => { down.clear(); look.dragging = false; });

  let lastX = 0, lastY = 0, pointerId = null;
  canvas.addEventListener('pointerdown', (e) => {
    gesture();
    pointerId = e.pointerId; lastX = e.clientX; lastY = e.clientY; look.dragging = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!look.dragging || e.pointerId !== pointerId) return;
    look.dx += e.clientX - lastX; look.dy += e.clientY - lastY; lastX = e.clientX; lastY = e.clientY;
  });
  const end = (e) => { if (e.pointerId === pointerId) { look.dragging = false; pointerId = null; } };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); look.wheel += e.deltaY; }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('pointerdown', gesture, true);

  return {
    get state() { return refresh(); },
    set(v) { virtual = v ? { ...v } : null; },
    get virtual() { return virtual; },
    isDown: (code) => down.has(code),
    onAction(fn) { actions.push(fn); },
    /** run fn on the first user gesture (used to unlock audio) */
    onFirstGesture(fn) { gestureFns.push(fn); },
    consumeLook() { const r = { dx: look.dx, dy: look.dy, wheel: look.wheel, dragging: look.dragging }; look.dx = look.dy = look.wheel = 0; return r; },
    consumeJump() { const j = jumpEdge || (virtual && virtual.jump); jumpEdge = false; return !!j; },
    clear() { down.clear(); jumpEdge = false; },
  };
}
