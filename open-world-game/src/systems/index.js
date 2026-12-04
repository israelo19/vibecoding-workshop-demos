// Marlow Bay — wave-2 systems. The engine imports this file at startup and calls install(game).
// Each system lives in its own folder and is loaded independently, so one failing never takes the others down.
const SYSTEMS = ['traffic', 'pedestrians', 'heat', 'missions', 'activities'];

export default async function install(game) {
  game.installed = game.installed || {};
  // Load in parallel, install in a fixed order (later systems may look for earlier ones).
  const mods = await Promise.all(
    SYSTEMS.map((name) =>
      import(`./${name}/index.js`).then(
        (mod) => ({ name, mod }),
        (err) => ({ name, err })
      )
    )
  );
  for (const { name, mod, err } of mods) {
    if (err || !mod || typeof mod.default !== 'function') {
      game.installed[name] = false;
      if (err && !/Failed to fetch dynamically imported module|404/i.test(String(err))) console.warn(`[systems] ${name} failed to load:`, err);
      continue;
    }
    try {
      await mod.default(game);
      game.installed[name] = true;
    } catch (e) {
      game.installed[name] = false;
      console.warn(`[systems] ${name} failed to install:`, e);
    }
  }
  game.bus.emit('systems:ready', { installed: { ...game.installed } });
}
