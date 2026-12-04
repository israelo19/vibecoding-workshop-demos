// Pegtown boot: loads art + audio (with placeholders if a module is missing), builds the engine, the Lua runtime
// and the shell UI, then routes between the hub shelf, play mode and the Studio.
import { loadModules } from './engine/modules.js';
import { Engine } from './engine/engine.js';
import { LuaRuntime } from './lua/runtime.js';
import { Hud } from './ui/hud.js';
import { Hub } from './ui/hub.js';
import { Workbench } from './ui/workbench.js';
import { Settings } from './ui/settings.js';
import { AvatarStage } from './ui/avatar-stage.js';
import { Studio } from './studio/studio.js';
import { store } from './ui/store.js';

// Test / integration hooks. `ready` resolves once the app has booted.
const pegtown = (window.__pegtown = { ready: null, errors: [], studio: null });

async function fetchText(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`could not load ${url} (${res.status})`);
  return res.text();
}

async function boot() {
  const mods = await loadModules();
  try {
    await Promise.race([
      Promise.all([document.fonts.load('600 44px "Grandstander"'), document.fonts.load('400 30px "Caprasimo"'), document.fonts.load('700 16px "Nunito"')]),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch (err) { /* fonts are optional */ }

  // paint the procedural textures now, behind the boot card, so the first frame is already in full grain
  try { if (typeof mods.parts.finishTextures === 'function') mods.parts.finishTextures(); } catch (err) { /* optional */ }

  const look = { ...mods.avatar.defaultLook(), ...(store.getLook() || {}) };
  const canvas = document.getElementById('game-canvas');
  const stageEl = document.getElementById('stage');
  const engine = new Engine({ canvas, container: stageEl, mods, look });
  const runtime = new LuaRuntime(engine);

  const ui = {
    mods, engine, runtime, store,
    icon: (name, size) => mods.icons.icon(name, size),
    sound: (name, opts) => engine.audio.play(name, opts),
    app: null, hud: null,
  };
  const hud = (ui.hud = new Hud(document.getElementById('hud'), ui));
  hud.bind(engine);
  const hub = new Hub(document.getElementById('hub'), ui);
  const avatarStage = new AvatarStage(mods, look);
  const workbench = new Workbench(ui, avatarStage);
  const settings = new Settings(ui);
  const studio = new Studio(ui);
  settings.apply();

  let games = [];
  const gameCache = new Map();
  let current = null; // { entry, code } of the game being played

  const app = (ui.app = {
    mode: 'boot',
    games: () => games,

    async fetchGame(file) {
      if (gameCache.has(file)) return gameCache.get(file);
      const code = await fetchText(`./games/${file}`);
      gameCache.set(file, code);
      return code;
    },

    setMode(mode) {
      app.mode = mode;
      document.body.className = 'mode-' + mode;
      hud.setMode(mode);
      if (mode === 'hub') {
        studio.close();
        runtime.halt();
        engine.stop();
        engine.input.clear();
        hub.show(avatarStage);
        avatarStage.start();
        engine.audio.music.play('hub');
      } else {
        hub.hide();
        avatarStage.stop();
        if (mode !== 'studio') studio.close();
        engine.simulating = true;
        engine.paused = false;
        engine.start();
        requestAnimationFrame(() => engine.resize());
      }
    },

    goHub() {
      current = null;
      app.setMode('hub');
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    },

    async play(entry) {
      let code;
      try {
        code = entry.code !== undefined ? entry.code : await app.fetchGame(entry.file);
      } catch (err) {
        console.error('[pegtown]', err);
        return { ok: false, error: { message: String(err.message || err) } };
      }
      current = { entry, code };
      app.setMode('play');
      const res = runtime.run(code);
      hud.showTitleCard(engine.game.title || entry.title || '', entry.author ? `by ${entry.author}` : '');
      if (!engine.game.title && entry.title) hud.el.title.textContent = entry.title;
      hud.showControls(8);
      canvas.focus();
      return res;
    },

    async openStudio(entry) {
      current = null;
      app.setMode('studio');
      const res = await studio.open(entry || null);
      return res;
    },

    restart() {
      hud.closeCard();
      engine.paused = false;
      if (app.mode === 'studio') { studio.run(); canvas.focus(); return; }
      if (current) { runtime.run(current.code); canvas.focus(); }
      else if (runtime.source) { runtime.run(runtime.source); canvas.focus(); }
    },

    // after the victory sting the music is silent: bring the game's own track back
    resumeMusic() {
      const id = engine.game.music;
      if (id && id !== 'none') engine.audio.music.play(id);
    },

    openWorkbench() {
      workbench.onChange = (l) => { store.setLook(l); engine.setLook(l); };
      workbench.onClose = () => { if (app.mode === 'hub') hub.show(avatarStage); };
      workbench.show(engine.look);
    },
    openSettings() { settings.show(); },
  });
  runtime.onRestart = () => app.restart();

  // the first click or key press unlocks audio (browser rule), then the right music starts
  const unlock = () => {
    engine.audio.unlock();
    if (app.mode === 'hub' && engine.audio.music.current !== 'hub') engine.audio.music.play('hub');
    else if (engine.audio.music.current) engine.audio.music.play(engine.audio.music.current);
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);

  // the shelf
  try {
    const idx = JSON.parse(await fetchText('./games/index.json'));
    games = Array.isArray(idx) ? idx : idx.games || [];
  } catch (err) {
    console.error('[pegtown] could not read games/index.json', err);
    games = [];
  }
  hub.setGames(games.filter((g) => !g.hidden));
  studio.setExamples(games.filter((g) => g.file !== 'blank.lua'));

  // hooks
  Object.assign(pegtown, {
    engine, runtime, app, hud, hub, mods,
    errors: runtime.errors,
    player: engine.player,
    input: { set: (o) => engine.input.set(o) },
    stats: () => engine.stats(),
    async loadGame(id) {
      const entry = games.find((g) => g.id === id) || store.getGames().find((g) => g.id === id);
      if (!entry) throw new Error(`no game with id "${id}"`);
      return app.play(entry);
    },
    runLua(source, opts) {
      if (app.mode !== 'play' && app.mode !== 'studio') app.setMode('play');
      current = { entry: { title: '' }, code: String(source) };
      return runtime.run(source, opts);
    },
    studio: {
      // AI hook: put Lua into the editor (and run it), or read what is there
      setCode: (lua, opts) => {
        if (app.mode !== 'studio') { app.setMode('studio'); studio.isOpen = true; studio.root.hidden = false; studio.clearConsole(); }
        return studio.setCode(lua, opts);
      },
      getCode: () => studio.getCode(),
      run: () => studio.run(),
      stop: () => studio.stop(),
      open: (id) => app.openStudio(id ? games.find((g) => g.id === id) || store.getGames().find((g) => g.id === id) || null : null),
      get console() { return studio.entries.map((e) => ({ kind: e.kind, text: e.text, line: e.line, count: e.count })); },
      get errorLine() { return studio.editor.errorLine; },
      editor: studio.editor,
    },
  });
  Object.defineProperty(pegtown, 'parts', { get: () => [...engine.world.parts.values()], configurable: true });

  // route
  document.getElementById('boot').remove();
  const m = /^#(play|studio)(?:=(.+))?$/.exec(location.hash);
  if (m) {
    const id = m[2] ? decodeURIComponent(m[2]) : null;
    const entry = id ? games.find((g) => g.id === id) || store.getGames().find((g) => g.id === id) : null;
    if (m[1] === 'studio') await app.openStudio(entry || null);
    else if (entry) await app.play(entry);
    else { app.setMode('play'); runtime.run('-- empty world'); }
  } else app.setMode('hub');

  window.addEventListener('beforeunload', () => { try { engine.audio.music.stop(); } catch (err) { /* ignore */ } });
  return true; // (a plain value, so test drivers can `await page.evaluate(() => __pegtown.ready)`)
}

pegtown.ready = boot();
pegtown.ready.catch((err) => {
  console.error('[pegtown] boot failed', err);
  const b = document.getElementById('boot');
  if (b) b.querySelector('.boot-sub').textContent = 'Something went wrong while starting. Check the console.';
});
