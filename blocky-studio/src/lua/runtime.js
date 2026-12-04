// Lua runtime for Pegtown on the vendored Fengari VM.
// - a fresh, sandboxed Lua state per run (base/table/string/math/coroutine/utf8 only — no os/io/require/js)
// - every call into Lua is a protected call; errors are reported with the Lua line, never thrown
// - an instruction-count watchdog stops runaway loops
import { PRELUDE } from './prelude.js';
import { toVec3, hexString, editDistance } from '../engine/world.js';

const LOAD_BUDGET = 20e6; // VM instructions allowed for the top level of a script
const CALL_BUDGET = 4e6; // …and for a single callback
const LOAD_MS = 2500;
const CALL_MS = 400;
const HOOK_EVERY = 1000;
const FAIL = Symbol('lua-fail');
const TIMEOUT_TEXT = 'Stopped: the script ran for too long without a break. Is there a loop that never ends? Use game.every or game.onUpdate for things that repeat.';

const SOUND_NAMES = ['jump', 'double-jump', 'land', 'step', 'coin', 'gem', 'checkpoint', 'die', 'respawn', 'win', 'lose', 'bounce', 'button',
  'door', 'ui-hover', 'ui-click', 'ui-open', 'ui-close', 'error', 'place', 'remove', 'tick', 'countdown', 'go', 'whoosh', 'splash',
  'teleport', 'power-up', 'boost', 'pop', 'chime'];
const FX_NAMES = ['confetti', 'coin', 'dust', 'poof', 'sparkle', 'splash', 'checkpoint', 'fireworks', 'sizzle'];
const MUSIC_NAMES = ['hub', 'obby', 'chill', 'race', 'spooky', 'space', 'victory'];
const API_GLOBALS = ['part', 'coin', 'gem', 'checkpoint', 'goal', 'spawn', 'zone', 'decor', 'label', 'player', 'game', 'color', 'sound', 'fx',
  'random', 'pick', 'print', 'vec', 'lerp', 'clamp', 'distance', 'round', 'task', 'wait', 'find', 'findAll', 'pairs', 'ipairs', 'tostring',
  'tonumber', 'type', 'math', 'string', 'table'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function closest(word, list, max = 2) {
  let best = null, bd = max + 1;
  for (const c of list) {
    const d = editDistance(String(word).toLowerCase(), c.toLowerCase());
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

export class LuaRuntime {
  constructor(engine) {
    this.engine = engine;
    const f = window.fengari;
    if (!f) throw new Error('Fengari is not loaded');
    this.f = f;
    this.L = null;
    this.cur = null;
    this.gen = 0;
    this.depth = 0;
    this.count = 0; this.budget = LOAD_BUDGET; this.t0 = 0; this.msBudget = LOAD_MS; this.tripped = false;
    this.halted = true;
    this.loading = false;
    this.source = '';
    this.errors = []; // every error ever reported (test hook)
    this.lastError = null;
    this.objs = [];
    this.rng = Math.random;
    this.warned = new Set();
    this.onRestart = null;
    this.lastRunMs = 0;
    this.host = this._buildHost();
  }

  /* ------------------------------------------------------------------ value conversion */

  toJS(L, idx, depth) {
    const { lua } = this.f;
    switch (lua.lua_type(L, idx)) {
      case lua.LUA_TNUMBER: return lua.lua_tonumber(L, idx);
      case lua.LUA_TSTRING: return lua.lua_tojsstring(L, idx);
      case lua.LUA_TBOOLEAN: return lua.lua_toboolean(L, idx);
      case lua.LUA_TTABLE: return this._tableToJS(L, lua.lua_absindex(L, idx), depth || 0);
      case lua.LUA_TFUNCTION: return this._callback(L, idx);
      default: return undefined;
    }
  }

  _tableToJS(L, idx, depth) {
    const { lua } = this.f;
    if (depth > 6) return undefined;
    const arr = [];
    let obj = null;
    lua.lua_pushnil(L);
    while (lua.lua_next(L, idx) !== 0) {
      const kt = lua.lua_type(L, -2);
      if (kt === lua.LUA_TNUMBER) {
        const k = lua.lua_tonumber(L, -2);
        if (Number.isInteger(k) && k >= 1 && k < 100000) arr[k - 1] = this.toJS(L, -1, depth + 1);
      } else if (kt === lua.LUA_TSTRING) {
        const key = lua.lua_tojsstring(L, -2);
        (obj || (obj = {}))[key] = this.toJS(L, -1, depth + 1);
      }
      lua.lua_pop(L, 1);
    }
    if (!obj) return arr;
    for (let i = 0; i < arr.length; i++) if (arr[i] !== undefined) obj[i] = arr[i];
    return obj;
  }

  pushJS(L, v) {
    const { lua, to_luastring } = this.f;
    if (v === undefined || v === null) lua.lua_pushnil(L);
    else if (typeof v === 'number') {
      if (Number.isInteger(v) && Math.abs(v) < 2147483648) lua.lua_pushinteger(L, v); else lua.lua_pushnumber(L, v);
    } else if (typeof v === 'string') lua.lua_pushstring(L, to_luastring(v));
    else if (typeof v === 'boolean') lua.lua_pushboolean(L, v);
    else if (Array.isArray(v)) {
      lua.lua_createtable(L, v.length, 0);
      for (let i = 0; i < v.length; i++) { this.pushJS(L, v[i]); lua.lua_rawseti(L, -2, i + 1); }
    } else if (typeof v === 'object') {
      lua.lua_createtable(L, 0, 4);
      for (const k in v) { this.pushJS(L, v[k]); lua.lua_setfield(L, -2, to_luastring(k)); }
    } else lua.lua_pushnil(L);
  }

  // Lua function → JS function that calls it safely. Returns FAIL if the call raised an error.
  _callback(L, idx) {
    const { lua, lauxlib } = this.f;
    lua.lua_pushvalue(L, idx);
    const ref = lauxlib.luaL_ref(L, lua.LUA_REGISTRYINDEX);
    const gen = this.gen;
    return (...args) => this._call(ref, args, gen);
  }

  /* ------------------------------------------------------------------ protected calls */

  _enter(budget, ms) {
    if (this.depth++ === 0) {
      this.count = 0; this.budget = budget; this.msBudget = ms; this.t0 = performance.now(); this.tripped = false;
    }
  }
  _leave() { this.depth--; }

  _call(ref, args, gen) {
    if (gen !== this.gen || this.halted || !this.L) return undefined;
    const { lua } = this.f;
    const L = this.cur || this.L;
    const top = lua.lua_gettop(L);
    let result;
    this._enter(CALL_BUDGET, CALL_MS);
    try {
      lua.lua_pushcfunction(L, this.msgh);
      lua.lua_rawgeti(L, lua.LUA_REGISTRYINDEX, ref);
      for (let i = 0; i < args.length; i++) this.pushJS(L, args[i]);
      const status = lua.lua_pcall(L, args.length, 1, top + 1);
      if (status !== lua.LUA_OK) {
        this._reportTop(L, 'runtime');
        result = FAIL;
      } else result = this.toJS(L, -1, 0);
    } catch (err) {
      this.report({ kind: 'runtime', message: 'Something went wrong inside the script: ' + (err && err.message ? err.message : err), line: null });
      result = FAIL;
    }
    this._leave();
    if (gen === this.gen && this.L) { try { lua.lua_settop(L, top); } catch (err) { /* state replaced */ } }
    return result;
  }

  _reportTop(L, kind) {
    const { lua, lauxlib } = this.f;
    let raw;
    try {
      const s = lauxlib.luaL_tolstring(L, -1);
      raw = this.f.to_jsstring(s);
      lua.lua_pop(L, 1);
    } catch (err) { raw = 'unknown error'; }
    this.reportRaw(raw, kind);
  }

  reportRaw(raw, kind) {
    const timeout = raw.includes('Stopped: the script ran for too long');
    if (timeout) {
      if (this.timeoutReported) return;
      this.timeoutReported = true;
      this.halted = true; // a runaway script is switched off entirely
    }
    const m = /(?:^|[\s\t:])game:(\d+):/.exec(raw);
    const line = m ? Number(m[1]) : null;
    let first = raw.split('\n')[0].replace(/^(?:\[string "[^"]*"\]|game|pegtown|\[C\]):(?:\d+:)?\s*/, '');
    first = first.replace(/^(?:game|pegtown):\d+:\s*/, '');
    const err = { kind: timeout ? 'timeout' : kind, line, raw, detail: first, message: timeout ? TIMEOUT_TEXT : this._friendly(first, kind) };
    this.report(err);
  }

  _friendly(msg, kind) {
    let m;
    if ((m = /attempt to call a nil value \((global|field|method|local|upvalue) '([^']+)'\)/.exec(msg))) {
      const hint = m[1] === 'global' ? closest(m[2], API_GLOBALS) : null;
      if (m[1] === 'global') return `"${m[2]}" is not something I know how to call.` + (hint && hint !== m[2] ? ` Did you mean ${hint}?` : ' Check the spelling, or define it first.');
      return `"${m[2]}" is not a function here (it is nil).` + (m[1] === 'method' ? ' Is the name spelled right?' : '');
    }
    if ((m = /attempt to index a nil value \((global|field|local|upvalue) '([^']+)'\)/.exec(msg))) {
      const hint = m[1] === 'global' ? closest(m[2], API_GLOBALS) : null;
      return `"${m[2]}" is nil here, so nothing can be read from it.` + (hint && hint !== m[2] ? ` Did you mean ${hint}?` : '');
    }
    if ((m = /attempt to perform arithmetic on a nil value(?: \((global|field|local|upvalue) '([^']+)'\))?/.exec(msg))) {
      return m[2] ? `"${m[2]}" is nil, so it can't be used in maths. Give it a value first.` : `Tried to do maths with nil (an empty value).`;
    }
    if ((m = /attempt to concatenate a nil value(?: \((global|field|local|upvalue) '([^']+)'\))?/.exec(msg))) {
      return m[2] ? `"${m[2]}" is nil, so it can't be joined with ".."` : `Tried to join nil with ".."`;
    }
    if (/attempt to compare/.test(msg)) return msg.replace('attempt to compare', 'Can\'t compare') + '.';
    if (kind === 'syntax') {
      if ((m = /'end' expected \(to close '(\w+)' at line (\d+)\)/.exec(msg))) return `Missing "end" — the ${m[1]} that starts on line ${m[2]} is never closed.`;
      if (/unfinished string/.test(msg)) return 'A string is missing its closing quote.';
      if ((m = /'\}' expected \(to close '\{' at line (\d+)\)/.exec(msg))) return `Missing "}" — the table that starts on line ${m[1]} is never closed (or a comma is missing).`;
      if ((m = /'\)' expected \(to close '\(' at line (\d+)\)/.exec(msg))) return `Missing ")" — the bracket opened on line ${m[1]} is never closed.`;
      if ((m = /^'(.+?)' expected near '?(.+?)'?$/.exec(msg))) return `Expected ${m[1]} near ${m[2] === '<eof>' ? 'the end of the script' : m[2]}.`;
      if ((m = /unexpected symbol near '?(.+?)'?$/.exec(msg))) return `Didn't expect ${m[1] === '<eof>' ? 'the script to end here' : m[1] + ' here'}.`;
    }
    return msg.charAt(0).toUpperCase() + msg.slice(1);
  }

  report(err) {
    const last = this.lastError;
    if (last && last.message === err.message && last.line === err.line && last.gen === this.gen) {
      last.count++;
      this.engine.emit('error', last);
      return;
    }
    err.count = 1; err.gen = this.gen;
    this.lastError = err;
    this.errors.push(err);
    if (this.errors.length > 200) this.errors.shift();
    this.engine.emit('error', err);
  }

  /* ------------------------------------------------------------------ state */

  _newState() {
    const { lua, lauxlib, lualib, to_luastring } = this.f;
    const L = lauxlib.luaL_newstate();
    const open = (name, fn, glb) => { lauxlib.luaL_requiref(L, to_luastring(name), fn, glb ? 1 : 0); };
    open('_G', lualib.luaopen_base, true); lua.lua_pop(L, 1);
    open('table', lualib.luaopen_table, true); lua.lua_pop(L, 1);
    open('string', lualib.luaopen_string, true); lua.lua_pop(L, 1);
    open('math', lualib.luaopen_math, true); lua.lua_pop(L, 1);
    open('coroutine', lualib.luaopen_coroutine, true); lua.lua_pop(L, 1);
    open('utf8', lualib.luaopen_utf8, true); lua.lua_pop(L, 1);
    for (const name of ['dofile', 'loadfile', 'load', 'loadstring', 'require', 'collectgarbage', 'print']) {
      lua.lua_pushnil(L); lua.lua_setglobal(L, to_luastring(name));
    }
    // watchdog
    lua.lua_sethook(L, this.hook, lua.LUA_MASKCOUNT, HOOK_EVERY);

    // prelude(H, traceback) → runner
    let status = lauxlib.luaL_loadbuffer(L, to_luastring(PRELUDE), null, to_luastring('=pegtown'));
    if (status !== lua.LUA_OK) throw new Error('prelude failed to compile: ' + lua.lua_tojsstring(L, -1));
    lua.lua_createtable(L, 0, 64);
    for (const name in this.host) {
      lua.lua_pushcfunction(L, this._wrapHost(name, this.host[name]));
      lua.lua_setfield(L, -2, to_luastring(name));
    }
    // Fengari loses the "hooks allowed" flag when pcall catches an error inside a coroutine, which would
    // switch the watchdog off. The prelude wraps pcall/xpcall with this raw function to put it back.
    lua.lua_pushcfunction(L, (Lx) => {
      Lx.allowhook = 1;
      if (this.tripped) { lua.lua_pushstring(Lx, to_luastring(TIMEOUT_TEXT)); return lua.lua_error(Lx); }
      return lua.lua_gettop(Lx);
    });
    lua.lua_setfield(L, -2, to_luastring('fixhook'));
    open('debug', lualib.luaopen_debug, false);
    lua.lua_getfield(L, -1, to_luastring('traceback'));
    lua.lua_remove(L, -2);
    status = lua.lua_pcall(L, 2, 1, 0);
    if (status !== lua.LUA_OK) throw new Error('prelude failed: ' + lua.lua_tojsstring(L, -1));
    this.runnerRef = lauxlib.luaL_ref(L, lua.LUA_REGISTRYINDEX);
    this.L = L;
    this.cur = null;
  }

  _wrapHost(name, fn) {
    const rt = this;
    const { lua, to_luastring } = this.f;
    return function (L) {
      const n = lua.lua_gettop(L);
      const args = new Array(n);
      for (let i = 0; i < n; i++) args[i] = rt.toJS(L, i + 1, 0);
      const prev = rt.cur;
      rt.cur = L;
      let res, err = null;
      try { res = fn.apply(rt, args); } catch (e) { err = e || new Error('error'); }
      rt.cur = prev;
      if (err) {
        lua.lua_pushstring(L, to_luastring(String(err.message || err)));
        return lua.lua_error(L);
      }
      if (res === undefined) return 0;
      if (Array.isArray(res)) { for (let i = 0; i < res.length; i++) rt.pushJS(L, res[i]); return res.length; }
      rt.pushJS(L, res);
      return 1;
    };
  }

  // Just compile: returns null when the syntax is fine, or { message, line }.
  check(source) {
    const { lua, lauxlib, to_luastring } = this.f;
    if (!this.checkL) this.checkL = lauxlib.luaL_newstate();
    const L = this.checkL;
    const status = lauxlib.luaL_loadbuffer(L, to_luastring(source), null, to_luastring('=game'));
    let out = null;
    if (status !== lua.LUA_OK) {
      const raw = lua.lua_tojsstring(L, -1);
      const m = /game:(\d+):\s*(.*)$/s.exec(raw);
      out = { line: m ? Number(m[1]) : null, message: this._friendly(m ? m[2] : raw, 'syntax'), raw };
    }
    lua.lua_settop(L, 0);
    return out;
  }

  // Tear the world down and run a script. Never throws.
  run(source, { keepPlayer = false } = {}) {
    const t0 = performance.now();
    const engine = this.engine;
    const { lua, lauxlib, to_luastring } = this.f;
    this.gen++;
    this.source = String(source);
    this.halted = false;
    this.timeoutReported = false;
    this.lastError = null;
    this.objs = [];
    this.warned = new Set();
    this.rng = mulberry32((Date.now() ^ (this.gen * 2654435761)) >>> 0);
    this.depth = 0;
    const keep = keepPlayer ? { x: engine.player.x, y: engine.player.y, z: engine.player.z, yaw: engine.player.yaw } : null;
    engine.resetGame();
    let ok = true;
    try {
      this._newState();
      const L = this.L;
      lua.lua_pushcfunction(L, this.msgh);
      lua.lua_rawgeti(L, lua.LUA_REGISTRYINDEX, this.runnerRef);
      const status = lauxlib.luaL_loadbuffer(L, to_luastring(this.source), null, to_luastring('=game'));
      if (status !== lua.LUA_OK) {
        ok = false;
        this._reportTop(L, 'syntax');
      } else {
        this.loading = true;
        this._enter(LOAD_BUDGET, LOAD_MS);
        let st;
        try { st = lua.lua_pcall(L, 1, 0, 1); } finally { this._leave(); this.loading = false; }
        if (st !== lua.LUA_OK) { ok = false; this._reportTop(L, 'runtime'); }
      }
      lua.lua_settop(L, 0);
    } catch (err) {
      ok = false;
      this.report({ kind: 'runtime', message: 'The script could not start: ' + (err && err.message ? err.message : err), line: null });
    }
    engine.finishLoad({ keepPlayer: !!keep });
    if (keep) {
      const p = engine.player;
      p.resetState(keep.x, keep.y, keep.z, 0);
      p.yaw = p.prevYaw = keep.yaw;
    }
    if (!engine.game.music) engine.music('chill');
    this.lastRunMs = performance.now() - t0;
    engine.emit('run', { ok, ms: this.lastRunMs, parts: engine.world.partCount });
    return { ok, ms: this.lastRunMs, error: ok ? null : this.lastError };
  }

  // Stop all script activity (the world stays as it is).
  halt() { this.halted = true; }

  /* ------------------------------------------------------------------ host functions (called from Lua) */

  _part(id) {
    const p = this.engine.world.parts.get(id);
    if (!p) throw new Error('that part has been destroyed');
    return p;
  }

  _buildHost() {
    const rt = this;
    const engine = this.engine;
    const { lua, lauxlib, to_luastring } = this.f;

    this.hook = (L) => {
      rt.count += HOOK_EVERY;
      if (rt.tripped || rt.count > rt.budget || (rt.count % 100000 === 0 && performance.now() - rt.t0 > rt.msBudget)) {
        if (!rt.tripped) {
          rt.tripped = true;
          // from now on fire on every instruction, so a pcall inside a loop cannot swallow the stop
          lua.lua_sethook(L, rt.hook, lua.LUA_MASKCOUNT, 1);
        }
        lua.lua_pushstring(L, to_luastring(TIMEOUT_TEXT));
        lua.lua_error(L);
      }
    };
    this.msgh = (L) => {
      let msg = lua.lua_tostring(L, 1);
      if (!msg) { msg = lauxlib.luaL_tolstring(L, 1); }
      lauxlib.luaL_traceback(L, L, msg, 1);
      return 1;
    };

    const guardedRepeat = (fn, what) => {
      // a callback that keeps failing is switched off instead of spamming the console
      let fails = 0, dead = false;
      const g = (a) => {
        if (dead) return;
        if (fn(a) === FAIL) {
          if (++fails >= 3) {
            dead = true;
            engine.emit('print', { kind: 'warn', text: `${what} kept failing, so it has been switched off. Fix the error and press Run.` });
          }
        } else fails = 0;
      };
      return g;
    };
    const num = (v, what) => {
      const n = Number(v);
      if (typeof v !== 'number' || !isFinite(n)) throw new Error(`${what} should be a number`);
      return n;
    };
    const warnOnce = (key, text) => {
      if (rt.warned.has(key)) return;
      rt.warned.add(key);
      engine.emit('print', { kind: 'warn', text });
    };
    const addObj = (o) => { rt.objs.push(o); return rt.objs.length; };
    const getObj = (h) => { const o = rt.objs[h - 1]; if (!o) throw new Error('unknown object'); return o; };

    return {
      /* parts */
      part_new(spec) { return engine.world.createPart(spec || {}).id; },
      part_get(id, key) {
        const p = engine.world.parts.get(id);
        if (!p) return key === 'exists' ? false : undefined;
        return engine.world.getProp(p, key);
      },
      part_set(id, key, value) { engine.world.setProp(rt._part(id), key, value); },
      part_destroy(id) { const p = engine.world.parts.get(id); if (p) engine.world.destroyPart(p); },
      part_tween(id, goal, duration, opts) { engine.world.tweenPart(rt._part(id), goal, duration, opts || {}); },
      part_stop(id) { engine.world.stopPart(rt._part(id)); },
      part_spin(id, v) { engine.world.spinPart(rt._part(id), v); },
      part_label(id, text, opts) { engine.world.labelPart(rt._part(id), text, opts || {}); },
      part_on(id, type, fn) { engine.world.onPart(rt._part(id), type, fn); },
      part_touching(id) { const p = engine.world.parts.get(id); return !!(p && engine.world.touching.has(p)); },
      find(name) { const p = engine.world.find(name); return p ? p.id : undefined; },
      find_all(name) { return engine.world.findAll(name).map((p) => p.id); },

      /* player */
      player_get(key) {
        const p = engine.player;
        switch (key) {
          case 'pos': case 'position': return [p.x, p.y, p.z];
          case 'x': return p.x;
          case 'y': return p.y;
          case 'z': return p.z;
          case 'vel': case 'velocity': return [p.vx + p.ex, p.vy, p.vz + p.ez];
          case 'speed': return p.speed;
          case 'jumpPower': return p.jumpPower;
          case 'doubleJump': return p.doubleJump;
          case 'onGround': return p.grounded;
          case 'frozen': return p.frozen;
          case 'airControl': return p.airControl;
          case 'alive': return !p.dead;
          case 'facing': return (p.yaw * 180) / Math.PI;
          case 'checkpoint': { const c = engine.respawnPoint || engine.world.spawn; return [c.x, c.y, c.z]; }
          default: return undefined;
        }
      },
      player_set(key, v) {
        const p = engine.player;
        switch (key) {
          case 'pos': case 'position': { const q = toVec3(v, 'player.pos'); p.teleport(q[0], q[1], q[2], true); break; }
          case 'x': p.teleport(num(v, 'player.x'), p.y, p.z, true); break;
          case 'y': p.teleport(p.x, num(v, 'player.y'), p.z, true); break;
          case 'z': p.teleport(p.x, p.y, num(v, 'player.z'), true); break;
          case 'vel': case 'velocity': { const q = toVec3(v, 'player.vel'); p.vx = 0; p.vz = 0; p.ex = q[0]; p.ez = q[2]; p.vy = q[1]; p.jumping = false; if (q[1] > 0) { p.grounded = false; p.groundPart = null; } break; }
          case 'speed': p.speed = Math.min(80, Math.max(0, num(v, 'player.speed'))); break;
          case 'jumpPower': p.jumpPower = Math.min(150, Math.max(0, num(v, 'player.jumpPower'))); break;
          case 'doubleJump': p.doubleJump = !!v; break;
          case 'frozen': p.frozen = !!v; break;
          case 'airControl': p.airControl = Math.min(3, Math.max(0, num(v, 'player.airControl'))); break;
          case 'facing': p.yaw = (num(v, 'player.facing') * Math.PI) / 180; break;
          case 'checkpoint': { const q = toVec3(v, 'player.checkpoint'); engine.respawnPoint = { x: q[0], y: q[1], z: q[2], facing: (engine.cam.yaw * 180) / Math.PI }; break; }
          default: break;
        }
      },
      player_teleport(x, y, z) {
        const p = engine.player;
        p.teleport(num(x, 'teleport x'), num(y, 'teleport y'), num(z, 'teleport z'));
        engine.fxBurst('poof', p.x, p.y + 1, p.z, { count: 8 });
      },
      player_kill() { engine.killPlayer('script'); },
      player_respawn() { engine.player.dead = false; engine.respawnPlayer(); },
      player_boost(x, y, z) {
        const p = engine.player;
        p.ex += Number(x) || 0; p.ez += Number(z) || 0;
        if (y) { p.vy = Number(y); p.jumping = false; p.grounded = false; p.groundPart = null; p.jumpsUsed = Math.max(p.jumpsUsed, 1); }
      },
      player_emote(name, sec) { engine.player.emote = name; engine.player.emoteTimer = Number(sec) || 2; },

      /* game */
      game_title(s) { engine.game.title = s; engine.emit('title', s); },
      game_sky(s) { engine.setSky(s); },
      game_gravity(n) { engine.game.gravity = Math.min(400, Math.max(0, num(n, 'gravity'))); },
      game_music(id) {
        if (typeof id === 'string' && !MUSIC_NAMES.includes(id) && !['none', 'off'].includes(id)) {
          const known = (engine.audio.music.tracks || []).map((t) => t.id);
          if (!known.includes(id)) {
            const hint = closest(id, MUSIC_NAMES);
            throw new Error(`Unknown music "${id}"${hint ? ` — did you mean "${hint}"?` : ''} Tracks are: ${MUSIC_NAMES.slice(0, 6).join(', ')}.`);
          }
        }
        engine.music(id);
      },
      game_message(text, sec) { engine.message(text, sec); },
      game_hint(text) { engine.game.hint = text; engine.emit('hint', text); },
      game_win(text) { engine.win(text ?? 'You win!'); },
      game_lose(text) { engine.lose(text ?? 'Try again!'); },
      game_reset() {
        if (rt.loading) { warnOnce('reset-load', 'game.reset() was ignored while the script is still loading.'); return; }
        engine.afterStep = () => { if (rt.onRestart) rt.onRestart(); else rt.run(rt.source); };
      },
      game_time() { return engine.game.time; },
      game_fall(y) { engine.world.killY = num(y, 'fallLimit'); },
      game_camera(t) { if (!t || typeof t !== 'object') throw new Error('game.camera needs a table, like game.camera{ yaw = 0, pitch = 30, distance = 14 }'); engine.cam.set(t); },
      seed(n) { rt.rng = mulberry32((Number(n) || 0) >>> 0); },
      on_update(fn) { engine.updaters.push(guardedRepeat(fn, 'game.onUpdate')); },
      after(sec, fn) { const tm = engine.after(sec, fn, false); return addObj({ kind: 'timer', ref: tm }); },
      every(sec, fn) {
        const tm = engine.after(sec, null, true);
        tm.fn = guardedRepeat(fn, 'game.every');
        return addObj({ kind: 'timer', ref: tm });
      },
      cancel(h) { const o = rt.objs[h - 1]; if (o && o.kind === 'timer') o.ref.cancelled = true; },
      on_key(key, fn) {
        let k = key.toLowerCase();
        if (k === ' ') k = 'space';
        const alias = { spacebar: 'space', escape: 'esc', return: 'enter', arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right' };
        k = alias[k] || k;
        if (!engine.keyHandlers.has(k)) engine.keyHandlers.set(k, []);
        engine.keyHandlers.get(k).push(fn);
      },
      key_down(key) { let k = key.toLowerCase(); if (k === ' ') k = 'space'; return engine.input.down.has(k); },
      on_death(fn) { engine.deathHandlers.push(fn); },
      on_respawn(fn) { engine.respawnHandlers.push(fn); },
      stat_set(name, value, icon) { engine.setStat(name, typeof value === 'number' || typeof value === 'string' ? value : String(value), typeof icon === 'string' ? icon : undefined); },
      stat_add(name, n) { return engine.addStat(name, num(n, 'addStat amount')); },
      stat_get(name) { return engine.getStat(name); },
      timer(op, a, b) {
        const tm = engine.game.timer;
        switch (op) {
          case 'start': tm.running = true; tm.shown = true; break;
          case 'stop': tm.running = false; break;
          case 'reset': tm.t = 0; tm.countdown = false; tm.onDone = null; break;
          case 'hide': tm.shown = false; break;
          case 'get': return tm.t;
          case 'countdown': tm.t = Math.max(0, num(a, 'countdown seconds')); tm.countdown = true; tm.running = true; tm.shown = true; tm.onDone = typeof b === 'function' ? b : null; break;
          default: break;
        }
        return undefined;
      },

      /* set pieces */
      collectible(type, spec) { return addObj({ kind: 'collectible', ref: engine.world.createCollectible(type, spec || {}) }); },
      checkpoint(spec) { return addObj({ kind: 'checkpoint', ref: engine.world.createCheckpoint(spec || {}) }); },
      goal(spec) { return addObj({ kind: 'goal', ref: engine.world.createGoal(spec || {}) }); },
      spawn(spec) { engine.world.setSpawn(spec || {}); },
      decor(spec) { return addObj({ kind: 'decor', ref: engine.world.createDecor(spec || {}) }); },
      label(spec) { return addObj({ kind: 'label', ref: engine.world.createLabel(spec || {}), text: String((spec && spec.text) ?? '') }); },
      obj_get(h, key) {
        const o = getObj(h);
        const r = o.ref;
        switch (o.kind) {
          case 'collectible':
            if (key === 'pos') return [r.x, r.y, r.z];
            if (key === 'collected') return r.collected;
            if (key === 'value') return r.value;
            return undefined;
          case 'checkpoint': case 'goal':
            if (key === 'pos') return [r.x, r.y, r.z];
            if (key === 'active') return !!r.active;
            if (key === 'reached') return !!r.reached;
            return undefined;
          case 'label':
            if (key === 'pos') return r.getPos();
            if (key === 'text') return o.text;
            return undefined;
          case 'decor':
            if (key === 'pos') return r.getPos();
            return undefined;
          default: return undefined;
        }
      },
      obj_set(h, key, v) {
        const o = getObj(h);
        const r = o.ref;
        if (o.kind === 'label') {
          if (key === 'text') { o.text = String(v); r.setText(o.text); } else if (key === 'pos') r.setPos(v);
        } else if (o.kind === 'decor') {
          if (key === 'pos') r.setPos(v);
        } else if (o.kind === 'collectible') {
          if (key === 'value') r.value = Number(v) || 0;
        }
      },
      obj_destroy(h) {
        const o = getObj(h);
        const r = o.ref;
        if (o.kind === 'collectible') engine.world.removeCollectible(r);
        else if (o.kind === 'label' || o.kind === 'decor') r.destroy();
        else if (o.kind === 'checkpoint' || o.kind === 'goal') {
          engine.world.destroyPart(r.pad);
          if (r.star) engine.world.destroyPart(r.star);
          if (r.flag) r.flag.removeFromParent();
        }
      },

      /* helpers */
      random() { return rt.rng(); },
      color_random() {
        const names = Object.keys(engine.mods.parts.COLORS || {});
        const pool = names.length >= 10 ? names.slice(0, 10) : ['barn red', 'mustard', 'sage', 'robin blue', 'plum', 'clay pink', 'forest'];
        const usable = pool.filter((n) => n !== 'ink' && n !== 'cream');
        return usable[Math.floor(rt.rng() * usable.length)];
      },
      color_rgb(r, g, b) {
        const c = (v) => Math.max(0, Math.min(255, Math.round(Number(v) || 0)));
        return hexString((c(r) << 16) | (c(g) << 8) | c(b));
      },
      color_hsv(h, s, v) {
        h = (((Number(h) || 0) % 360) + 360) % 360; s = Math.max(0, Math.min(1, Number(s))); v = Math.max(0, Math.min(1, Number(v)));
        const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
        let r = 0, g = 0, b = 0;
        if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
        else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
        return hexString((Math.round((r + m) * 255) << 16) | (Math.round((g + m) * 255) << 8) | Math.round((b + m) * 255));
      },
      color_mix(a, b, t) {
        const ca = engine.world._resolveColor(a), cb = engine.world._resolveColor(b);
        t = Math.max(0, Math.min(1, Number(t)));
        const mix = (sh) => Math.round(((ca >> sh) & 255) + (((cb >> sh) & 255) - ((ca >> sh) & 255)) * t);
        return hexString((mix(16) << 16) | (mix(8) << 8) | mix(0));
      },
      color_names() { return Object.keys(engine.mods.parts.COLORS || {}); },
      sound(name, opts) {
        if (!SOUND_NAMES.includes(name)) {
          const hint = closest(name, SOUND_NAMES);
          warnOnce('snd:' + name, `Unknown sound "${name}"${hint ? ` — did you mean "${hint}"?` : ''}`);
          return;
        }
        engine.sfx(name, opts && typeof opts === 'object' ? opts : undefined);
      },
      fx(kind, x, y, z, opts) {
        if (!FX_NAMES.includes(kind)) {
          const hint = closest(kind, FX_NAMES);
          throw new Error(`Unknown effect "${kind}"${hint ? ` — did you mean "${hint}"?` : ''} Effects are: ${FX_NAMES.join(', ')}.`);
        }
        engine.fxBurst(kind, num(x, 'fx x'), num(y, 'fx y'), num(z, 'fx z'), opts && typeof opts === 'object' ? opts : {});
      },
      print(text) { engine.emit('print', { kind: 'log', text: String(text) }); },
    };
  }
}
