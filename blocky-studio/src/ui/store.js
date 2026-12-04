// Everything Pegtown remembers between visits lives in localStorage under these keys.
const KEYS = { look: 'pegtown.look', settings: 'pegtown.settings', games: 'pegtown.games', draft: 'pegtown.studio.draft' };

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (err) {
    return fallback;
  }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* storage full or blocked: carry on */ }
}

export const DEFAULT_SETTINGS = { master: 0.8, music: 0.6, sfx: 0.9, sensitivity: 1, hints: true };

export const store = {
  getLook() { return read(KEYS.look, null); },
  setLook(look) { write(KEYS.look, look); },

  getSettings() { return { ...DEFAULT_SETTINGS, ...(read(KEYS.settings, {}) || {}) }; },
  setSettings(s) { write(KEYS.settings, s); },

  // "My games": [{ id, title, code, color, emblem, updated }]
  getGames() { const g = read(KEYS.games, []); return Array.isArray(g) ? g : []; },
  saveGame(game) {
    const games = store.getGames();
    const i = games.findIndex((g) => g.id === game.id);
    const entry = { ...game, updated: Date.now() };
    if (i >= 0) games[i] = entry; else games.unshift(entry);
    write(KEYS.games, games);
    return entry;
  },
  deleteGame(id) { write(KEYS.games, store.getGames().filter((g) => g.id !== id)); },

  getDraft() { return read(KEYS.draft, null); },
  setDraft(d) { write(KEYS.draft, d); },
};

export function newGameId() { return 'my-' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
