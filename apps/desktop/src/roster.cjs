'use strict';

const fs = require('node:fs');
const path = require('node:path');

/**
 * Load unified games and character roster dynamically from staged vendor/roster.json.
 * Zero hardcoded character arrays live in the desktop client.
 */
function loadUnifiedRoster(vendorDir = path.join(__dirname, '..', 'vendor')) {
  const manifestPath = path.join(vendorDir, 'roster.json');
  const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const games = Array.isArray(parsed.games) ? parsed.games : [];
  const gameMap = new Map(games.map((g) => [g.id, g]));
  const characters = (Array.isArray(parsed.characters) ? parsed.characters : [])
    .filter((c) => c && c.available !== false)
    .map((c) => {
      const game = gameMap.get(c.gameId);
      return {
        id: c.id,
        gameId: c.gameId,
        gameName: game ? game.nameZh : c.gameId,
        accentColor: game ? game.accentColor : '#7fe3ff',
        name: c.nameZh || c.id,
        nameEn: c.nameEn || c.id,
        greet: c.greet || `${c.nameZh || c.id} 就位！`,
        preset: c.preset || 'spiral-locks',
        builtin: true,
      };
    });
  return { games, characters };
}

// Opening an EXE inside a ZIP puts it in a disposable directory. Closing the
// archiver can remove the JSON files while Electron still has the window open.
// Keep only the encoded bytes for that session. Normal installs stay lazy.
function createBuiltinPacks(vendorDir, characters, temporary) {
  const files = new Map(characters.map(({ id }) => [id, path.join(vendorDir, 'avatars', id + '.json')]));
  const cached = new Map();
  if (temporary) {
    for (const [id, file] of files) {
      try { cached.set(id, fs.readFileSync(file)); }
      catch (err) { console.warn('Missing built-in avatar:', id, err.code); }
    }
  }
  return {
    available: id => cached.has(id) || (files.has(id) && fs.existsSync(files.get(id))),
    async read(id) {
      if (!files.has(id)) throw Error('未知角色');
      return cached.get(id)?.toString('utf8') ?? fs.promises.readFile(files.get(id), 'utf8');
    },
  };
}

module.exports = { loadUnifiedRoster, createBuiltinPacks };
