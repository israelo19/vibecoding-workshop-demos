// Marlow Bay — entry point. Boots the game and installs the test hooks on window.__game.
//
// Test hooks (window.__game is the game object itself once `ready` resolves):
//   await __game.ready                       resolves with the game when the world is built and the title is up
//   __game.skipToPlay(appearance?)           bypass title + creator and start playing
//   __game.teleport(x, z, heading)           move the player (or the vehicle they are driving)
//   __game.input.set({ forward, back, left, right, run, jump, handbrake })   virtual input; null releases it
//   __game.enterNearestVehicle() / __game.exitVehicle()     (instant — no walk-to-door beat)
//   __game.setTime(hours)                    __game.stats() → { fps, frameMs, drawCalls, triangles, … }
// URL switches: ?play (skip the menus) · ?quality=low|medium|high · ?time=13.5
import { createGame } from './core/game.js';

const canvas = document.getElementById('game');
const uiRoot = document.getElementById('ui-root');
const boot = document.getElementById('boot');
const bar = document.getElementById('boot-bar');
const stepEl = document.getElementById('boot-step');
const params = new URLSearchParams(location.search);

const ready = (async () => {
  const game = await createGame({
    canvas, uiRoot,
    onProgress(p, label) { if (bar) bar.style.width = `${Math.round(p * 100)}%`; if (stepEl && label) stepEl.textContent = label; },
  });

  game.ready = Promise.resolve(game);
  game.skipToPlay = (appearance) => {
    if (game.ui.closeAll) game.ui.closeAll();
    if (appearance) game.player.setAppearance({ ...game.M.defaultAppearance(), ...appearance });
    if (game.state === 'paused') game.resume();
    game.startPlaying({ newGame: true, quiet: true });
    return game;
  };
  game.teleport = (x, z, heading = 0) => { game.player.teleport(x, z, heading); game.camera.lookBehind(heading); game.camera.snap(); };
  game.enterNearestVehicle = () => {
    const v = game.player.nearestVehicle();
    return v ? game.player.enterVehicle(v, { instant: true }) && v : null;
  };
  game.exitVehicle = () => {
    const v = game.player.vehicle;
    if (!v) return false;
    v.vel.set(0, 0, 0); v.speed = 0;
    return game.player.exitVehicle();
  };
  game.setTime = (hours) => game.time.set(hours);

  if (params.has('quality')) game.applyQuality(params.get('quality'));
  if (params.has('time')) game.time.set(parseFloat(params.get('time')) || 12);
  if (params.has('play')) game.skipToPlay();

  window.__game = game;
  if (boot) { boot.classList.add('done'); setTimeout(() => boot.remove(), 900); }
  return game;
})().catch((err) => {
  console.error('[boot] Marlow Bay failed to start', err);
  if (stepEl) stepEl.textContent = 'Something went wrong — see the console';
  throw err;
});

window.__game = { ready };
