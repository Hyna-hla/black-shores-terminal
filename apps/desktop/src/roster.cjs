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

module.exports = { loadUnifiedRoster };
