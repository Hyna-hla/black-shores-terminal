import path from 'node:path';
import { GAME_IDS, GAMES } from './games.mjs';
import { CHARACTER_IDS, CHARACTERS, CHARACTER_LIST } from './characters.mjs';

const VALID_PRESETS = new Set([
  'veil-drape',
  'short-no-locks',
  'spiral-locks',
  'tall-ponytail',
  'tall-bun',
  'hat-crown',
  'twin-tails',
  'beast-ears',
]);

const VALID_BATCHES = new Set(['migrated', 'desktop-reset', 'new-cross-game', 'batch2-wuwa', 'batch3-wuwa-genshin']);

const REQUIRED_STRING_FIELDS = [
  'id',
  'gameId',
  'nameZh',
  'nameEn',
  'greet',
  'packRelPath',
  'batch',
  'preset',
  'backdrop',
  'promptDescriptor',
];

export { GAME_IDS, GAMES, CHARACTER_IDS, CHARACTERS, CHARACTER_LIST };

export function listGames() {
  return GAME_IDS.map((id) => GAMES[id]);
}

export function listCharacters(filter) {
  let result = CHARACTER_LIST;
  if (filter?.gameId && filter.gameId !== 'all') {
    result = result.filter((c) => c.gameId === filter.gameId);
  }
  if (filter?.batch) {
    result = result.filter((c) => c.batch === filter.batch);
  }
  return result.slice();
}

export function filterCharactersByGame(gameId) {
  if (!gameId || gameId === 'all') {
    return CHARACTER_LIST.slice();
  }
  return CHARACTER_LIST.filter((c) => c.gameId === gameId);
}

export function getCharacter(id) {
  const spec = Object.hasOwn(CHARACTERS, id) ? CHARACTERS[id] : undefined;
  if (!spec) {
    throw new Error(`Unknown character ID "${id}". Expected one of: ${CHARACTER_IDS.join(', ')}`);
  }
  return spec;
}

export function resolvePackPath(repoRoot, id) {
  const spec = getCharacter(id);
  return path.resolve(repoRoot, spec.packRelPath);
}

export function validateRoster(characters = CHARACTER_LIST, games = GAMES) {
  if (!Array.isArray(characters)) {
    throw new Error('Roster characters must be an array.');
  }
  const seen = new Set();
  for (const c of characters) {
    if (!c || typeof c !== 'object') {
      throw new Error('Roster entry must be an object.');
    }
    for (const field of REQUIRED_STRING_FIELDS) {
      if (typeof c[field] !== 'string' || !c[field].trim()) {
        throw new Error(`Missing required field "${field}" on character "${c.id ?? '(unknown)'}".`);
      }
    }
    if (seen.has(c.id)) {
      throw new Error(`Duplicate character ID "${c.id}".`);
    }
    seen.add(c.id);
    if (!Object.hasOwn(games, c.gameId)) {
      throw new Error(`Unknown gameId "${c.gameId}" on character "${c.id}".`);
    }
    if (!VALID_PRESETS.has(c.preset)) {
      throw new Error(`Invalid preset "${c.preset}" on character "${c.id}".`);
    }
    if (!VALID_BATCHES.has(c.batch)) {
      throw new Error(`Invalid batch "${c.batch}" on character "${c.id}".`);
    }
    if (!Array.isArray(c.tags)) {
      throw new Error(`Missing required field "tags" array on character "${c.id}".`);
    }
    if (!c.palette || typeof c.palette !== 'object') {
      throw new Error(`Missing required field "palette" on character "${c.id}".`);
    }
    if (!c.expectedLayers || !Array.isArray(c.expectedLayers.required)) {
      throw new Error(`Missing required field "expectedLayers" on character "${c.id}".`);
    }
    if (!c.rigOverrides || typeof c.rigOverrides !== 'object') {
      throw new Error(`Missing required field "rigOverrides" on character "${c.id}".`);
    }
  }
  return { valid: true, count: characters.length };
}
