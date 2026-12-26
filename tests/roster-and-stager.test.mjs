import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GAME_IDS,
  GAMES,
  CHARACTER_IDS,
  CHARACTERS,
  CHARACTER_LIST,
  listGames,
  listCharacters,
  filterCharactersByGame,
  getCharacter,
  resolvePackPath,
  validateRoster,
} from '../packages/roster/src/index.mjs';
import { stylePortrait } from '../tools/lib/portrait.mjs';
import { stagePet } from '../tools/lib/stage-pet.mjs';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

const EXPECTED_GAMES = [
  { id: 'wuwa', nameZh: '鸣潮', nameEn: 'Wuthering Waves', accentColor: '#4BA3E3', communityAdapterId: 'kurobbs' },
  { id: 'genshin', nameZh: '原神', nameEn: 'Genshin Impact', accentColor: '#E06249', communityAdapterId: 'miyoushe' },
  { id: 'hsr', nameZh: '崩坏：星穹铁道', nameEn: 'Honkai: Star Rail', accentColor: '#9B7CF6', communityAdapterId: 'miyoushe' },
  { id: 'arknights', nameZh: '明日方舟', nameEn: 'Arknights', accentColor: '#2EC4B6', communityAdapterId: 'skland' },
  { id: 'endfield', nameZh: '明日方舟：终末地', nameEn: 'Arknights: Endfield', accentColor: '#E9C46A', communityAdapterId: 'skland' },
  { id: 'silver-palace', nameZh: '白银之城', nameEn: 'Silver Palace', accentColor: '#9FB3D8', communityAdapterId: null },
  { id: 'nte', nameZh: '异环', nameEn: 'Neverness to Everness', accentColor: '#F472B6', communityAdapterId: 'nte' },
  { id: 'anime', nameZh: '番剧 / 联动', nameEn: 'Anime & Crossover', accentColor: '#88C0D0', communityAdapterId: null },
];

const EXPECTED_CHARACTER_SPECS = [
  // migrated (7)
  { id: 'shorekeeper', gameId: 'wuwa', batch: 'migrated', preset: 'veil-drape' },
  { id: 'aemeath', gameId: 'wuwa', batch: 'migrated', preset: 'tall-ponytail' },
  { id: 'qingxiao', gameId: 'wuwa', batch: 'migrated', preset: 'tall-bun' },
  { id: 'lily', gameId: 'wuwa', batch: 'migrated', preset: 'veil-drape' },
  { id: 'denia', gameId: 'wuwa', batch: 'migrated', preset: 'spiral-locks' },
  { id: 'rover-female', gameId: 'wuwa', batch: 'migrated', preset: 'spiral-locks' },
  { id: 'rover-male', gameId: 'wuwa', batch: 'migrated', preset: 'short-no-locks' },
  // desktop-reset (8)
  { id: 'cartethyia', gameId: 'wuwa', batch: 'desktop-reset', preset: 'spiral-locks', sourceImagePath: 'D:\\Desktop\\卡提希娅.jpg' },
  { id: 'iuno', gameId: 'wuwa', batch: 'desktop-reset', preset: 'twin-tails', sourceImagePath: 'D:\\Desktop\\尤诺.jpg' },
  { id: 'mornye', gameId: 'wuwa', batch: 'desktop-reset', preset: 'tall-ponytail', sourceImagePath: 'D:\\Desktop\\莫宁.jpg' },
  { id: 'sigrika', gameId: 'wuwa', batch: 'desktop-reset', preset: 'spiral-locks', sourceImagePath: 'D:\\Desktop\\西格莉卡.jpg' },
  { id: 'hutao', gameId: 'genshin', batch: 'desktop-reset', preset: 'hat-crown', sourceImagePath: 'D:\\Desktop\\胡桃.jpg' },
  { id: 'si', gameId: 'endfield', batch: 'desktop-reset', preset: 'beast-ears', sourceImagePath: 'D:\\Desktop\\祀.jpg' },
  { id: 'sakiko', gameId: 'anime', batch: 'desktop-reset', preset: 'twin-tails', sourceImagePath: 'D:\\Desktop\\丰川祥子.jpg' },
  { id: 'mutsumi', gameId: 'anime', batch: 'desktop-reset', preset: 'spiral-locks', sourceImagePath: 'D:\\Desktop\\若叶睦.jpg' },
  // new-cross-game (8)
  { id: 'silver-wolf', gameId: 'hsr', batch: 'new-cross-game', preset: 'tall-ponytail' },
  { id: 'feiying', gameId: 'hsr', batch: 'new-cross-game', preset: 'beast-ears' },
  { id: 'shu', gameId: 'arknights', batch: 'new-cross-game', preset: 'beast-ears' },
  { id: 'surtr', gameId: 'arknights', batch: 'new-cross-game', preset: 'beast-ears' },
  { id: 'morpheus', gameId: 'arknights', batch: 'new-cross-game', preset: 'twin-tails' },
  { id: 'cinderella', gameId: 'silver-palace', batch: 'new-cross-game', preset: 'spiral-locks' },
  { id: 'elyms', gameId: 'nte', batch: 'new-cross-game', preset: 'spiral-locks' },
  { id: 'lacrimosa', gameId: 'nte', batch: 'new-cross-game', preset: 'twin-tails' },
  // batch2-wuwa (3)
  { id: 'aya', gameId: 'wuwa', batch: 'batch2-wuwa', preset: 'spiral-locks' },
  { id: 'lucielle', gameId: 'wuwa', batch: 'batch2-wuwa', preset: 'beast-ears' },
  { id: 'anna', gameId: 'wuwa', batch: 'batch2-wuwa', preset: 'hat-crown' },
  // batch3-wuwa-genshin (17)
  { id: 'phoebe', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'hat-crown' },
  { id: 'chisa', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'spiral-locks' },
  { id: 'hsin', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'beast-ears' },
  { id: 'hiyuki', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'tall-ponytail' },
  { id: 'lynae', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'spiral-locks' },
  { id: 'suisui', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'tall-ponytail' },
  { id: 'jinhsi', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'twin-tails' },
  { id: 'phrolova', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'spiral-locks' },
  { id: 'camellya', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'twin-tails' },
  { id: 'carlotta', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'spiral-locks' },
  { id: 'changli', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'tall-ponytail' },
  { id: 'suoming', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'tall-bun' },
  { id: 'roccia', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'twin-tails' },
  { id: 'lupa', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'twin-tails' },
  { id: 'galbrena', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'spiral-locks' },
  { id: 'lucy', gameId: 'wuwa', batch: 'batch3-wuwa-genshin', preset: 'short-no-locks' },
  { id: 'furina', gameId: 'genshin', batch: 'batch3-wuwa-genshin', preset: 'hat-crown' },
];

const MIGRATED_IDS = EXPECTED_CHARACTER_SPECS.filter((c) => c.batch === 'migrated').map((c) => c.id);

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

test('listGames exposes exact 8 frozen games with required metadata', () => {
  const games = listGames();
  assert.equal(Object.isFrozen(GAME_IDS), true);
  assert.equal(Object.isFrozen(GAMES), true);
  assert.deepEqual([...GAME_IDS], EXPECTED_GAMES.map((g) => g.id));
  assert.deepEqual(games, EXPECTED_GAMES);
  for (const game of games) {
    assert.deepEqual(GAMES[game.id], game);
    assert.equal(Object.isFrozen(GAMES[game.id]), true);
  }
});

test('listCharacters exposes exact 43 unique specs matching roster contract', () => {
  const list = listCharacters();
  assert.equal(Object.isFrozen(CHARACTER_IDS), true);
  assert.equal(Object.isFrozen(CHARACTERS), true);
  assert.equal(Object.isFrozen(CHARACTER_LIST), true);
  assert.equal(list.length, 43);
  assert.equal(CHARACTER_IDS.length, 43);
  assert.equal(new Set(list.map((c) => c.id)).size, 43);

  const validation = validateRoster();
  assert.deepEqual(validation, { valid: true, count: 43 });

  for (const expected of EXPECTED_CHARACTER_SPECS) {
    const spec = getCharacter(expected.id);
    assert.equal(spec.gameId, expected.gameId);
    assert.equal(spec.batch, expected.batch);
    assert.equal(spec.preset, expected.preset);
    assert.equal(spec.packRelPath, `avatars/${expected.gameId}/${expected.id}.json`);
    assert.ok(GAMES[spec.gameId], `unknown gameId for ${spec.id}`);
    assert.ok(spec.nameZh && spec.nameEn && spec.greet && spec.backdrop && spec.promptDescriptor);
    assert.ok(Array.isArray(spec.tags));
    assert.ok(spec.palette?.skin && spec.palette?.hairPrimary && spec.palette?.eyes);
    assert.ok(Array.isArray(spec.expectedLayers?.required));
    assert.ok(spec.rigOverrides && typeof spec.rigOverrides === 'object');
    assert.equal(
      resolvePackPath(REPO_ROOT, spec.id),
      path.resolve(REPO_ROOT, `avatars/${expected.gameId}/${expected.id}.json`),
    );
    if (expected.sourceImagePath) {
      assert.equal(spec.sourceImagePath, expected.sourceImagePath);
    }
  }

  assert.deepEqual(getCharacter('feiying').tags, ['绯樱']);
  assert.deepEqual(getCharacter('cinderella').tags, ['厄什栗']);
  assert.equal(getCharacter('mornye').rigOverrides.backExtraDepth, -0.15);
  assert.deepEqual(getCharacter('mornye').rigOverrides.backExtra, { lag: 0.14, unlit: true });
  assert.deepEqual(listCharacters({ batch: 'migrated' }).map((c) => c.id), MIGRATED_IDS);
  assert.equal(listCharacters({ batch: 'desktop-reset' }).length, 8);
  assert.equal(listCharacters({ batch: 'new-cross-game' }).length, 8);
  assert.deepEqual(listCharacters({ batch: 'batch2-wuwa' }).map(c => c.id), ['aya', 'lucielle', 'anna']);
  assert.equal(filterCharactersByGame('wuwa').length, 30);
  assert.equal(listCharacters({ batch: 'batch3-wuwa-genshin' }).length, 17);
  assert.throws(() => getCharacter('does-not-exist'), /does-not-exist/);
});

test('filterCharactersByGame filters by gameId and returns all 43 for all/falsy', () => {
  assert.deepEqual(filterCharactersByGame('nte').map((c) => c.id), ['elyms', 'lacrimosa']);
  assert.equal(filterCharactersByGame('all').length, 43);
  assert.equal(filterCharactersByGame('').length, 43);
  assert.equal(filterCharactersByGame(undefined).length, 43);
  assert.deepEqual(filterCharactersByGame('unknown-game'), []);
  assert.deepEqual(listCharacters({ gameId: 'nte' }).map((c) => c.id), ['elyms', 'lacrimosa']);
  assert.equal(listCharacters({ gameId: 'all' }).length, 43);
  assert.deepEqual(listCharacters({ gameId: 'wuwa', batch: 'desktop-reset' }).map((c) => c.id), [
    'cartethyia',
    'iuno',
    'mornye',
    'sigrika',
  ]);
});

test('validateRoster throws on duplicate IDs and unknown gameId', () => {
  const sample = getCharacter('shorekeeper');
  assert.throws(() => validateRoster([sample, { ...sample }]), /duplicate/i);
  assert.throws(
    () => validateRoster([{ ...sample, id: 'bad-char', gameId: 'missing-game' }]),
    /gameId|unknown/i,
  );
  assert.throws(
    () => validateRoster([{ ...sample, id: 'bad-preset', preset: 'nonexistent-preset' }]),
    /preset/i,
  );
  assert.throws(
    () => validateRoster([{ ...sample, id: 'bad-field', promptDescriptor: '' }]),
    /promptDescriptor|missing/i,
  );
});

test('stylePortrait applies WuWa calibration once, preserves hand-painted aemeath, repairs legacy aemeath, and defaults new characters without double-scaling', () => {
  const sourceAemeath = JSON.parse(
    fs.readFileSync(resolvePackPath(REPO_ROOT, 'aemeath'), 'utf8'),
  );
  const styledAemeath = stylePortrait('aemeath', sourceAemeath);
  assert.equal(styledAemeath.rig.zoom, 1.17);
  assert.deepEqual(styledAemeath.rig.headYaw, [-15, 15]);
  assert.deepEqual(styledAemeath.rig.headPitch, [-10, 9]);
  assert.equal(styledAemeath.rig.eyes.perDeg, sourceAemeath.rig.eyes.perDeg * 1.2);
  assert.equal(sourceAemeath.rig.eyes.painted, true);
  assert.equal(styledAemeath.layers.face.startsWith('data:image/webp;base64,'), true);
  assert.equal(stylePortrait('aemeath', styledAemeath).rig.eyes.perDeg, styledAemeath.rig.eyes.perDeg);

  // Legacy WebP aemeath pack (without painted: true) still receives jaw repair SVG wrapping.
  const legacyAemeath = {
    rig: {
      hairDepth: 0.05,
      backDepth: -0.06,
      eyes: { perDeg: 0.0005, x: [-0.012, 0.012], y: [-0.008, 0.007] },
    },
    layers: {
      face: 'data:image/webp;base64,AAAA',
      back: 'data:image/webp;base64,AAAA',
      hair: 'data:image/webp;base64,AAAA',
      flat: 'data:image/webp;base64,AAAA',
    },
  };
  assert.equal(
    stylePortrait('aemeath', legacyAemeath).layers.face.startsWith('data:image/svg+xml;base64,'),
    true,
  );

  const synthetic = {
    rig: {
      hairDepth: 0.05,
      backDepth: -0.06,
      eyes: { perDeg: 0.0005, x: [-0.012, 0.012], y: [-0.008, 0.007] },
      locks: { swing: 0.32, maxSwing: 0.13, rootBlur: 0.06 },
    },
    layers: { face: 'data:image/png;base64,AAAA' },
  };
  const styled1 = stylePortrait('cartethyia', synthetic);
  const styled2 = stylePortrait('cartethyia', styled1);
  assert.equal(styled1.rig.zoom, 1.16);
  assert.deepEqual(styled1.rig.portrait, { depth: 0.62, spacing: 0.96, lift: 0.001, verticalFollow: 0.00115 });
  assert.equal(styled1.rig.eyes.perDeg, synthetic.rig.eyes.perDeg * 1.2);
  assert.equal(styled2.rig.eyes.perDeg, styled1.rig.eyes.perDeg);
  assert.deepEqual(styled2, styled1);
});

test('stagePet stages all available packs, preserves immutable source SHA-256, and is strictly idempotent', (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-bot-pet-stage-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const availableIds = listCharacters()
    .map((c) => c.id)
    .filter((id) => fs.existsSync(resolvePackPath(REPO_ROOT, id)));
  for (const id of MIGRATED_IDS) {
    assert.ok(availableIds.includes(id), `expected migrated pack to be available: ${id}`);
  }
  assert.equal(availableIds.length, 43);

  const sourceHashesBefore = Object.fromEntries(
    availableIds.map((id) => [id, sha256File(resolvePackPath(REPO_ROOT, id))]),
  );

  const run1 = stagePet(tmpDir, { repoRoot: REPO_ROOT });
  assert.equal(run1.stagedIds.length, availableIds.length);
  assert.deepEqual([...run1.stagedIds].sort(), [...availableIds].sort());
  assert.equal(run1.manifestPath, path.join(tmpDir, 'roster.json'));

  const coreHashExpected = sha256File(path.join(REPO_ROOT, 'packages/avatar-core/src/bot-avatar.js'));
  assert.equal(sha256File(path.join(tmpDir, 'bot-avatar.js')), coreHashExpected);

  const manifest1 = JSON.parse(fs.readFileSync(run1.manifestPath, 'utf8'));
  assert.equal(manifest1.version, 1);
  assert.equal(manifest1.games.length, 8);
  assert.equal(manifest1.characters.length, availableIds.length);
  assert.deepEqual(manifest1.characters.map((c) => c.id).sort(), [...availableIds].sort());
  assert.equal(manifest1.characters.every((c) => c.available === true), true);

  const stagedHashesRun1 = Object.fromEntries(
    availableIds.map((id) => [id, sha256File(path.join(tmpDir, 'avatars', `${id}.json`))]),
  );
  const manifestHashRun1 = sha256File(run1.manifestPath);

  const sourceAemeath = JSON.parse(fs.readFileSync(resolvePackPath(REPO_ROOT, 'aemeath'), 'utf8'));
  const stagedAemeathRun1 = JSON.parse(fs.readFileSync(path.join(tmpDir, 'avatars', 'aemeath.json'), 'utf8'));
  assert.equal(stagedAemeathRun1.rig.eyes.perDeg, sourceAemeath.rig.eyes.perDeg * 1.2);
  assert.equal(stagedAemeathRun1.rig.eyes.painted, true);
  assert.equal(stagedAemeathRun1.layers.face.startsWith('data:image/webp;base64,'), true);

  // Second run must produce byte-identical outputs and zero double-scaling.
  const run2 = stagePet(tmpDir, { repoRoot: REPO_ROOT });
  assert.deepEqual(run2.stagedIds, run1.stagedIds);
  for (const id of availableIds) {
    assert.equal(
      sha256File(path.join(tmpDir, 'avatars', `${id}.json`)),
      stagedHashesRun1[id],
      `staged file changed on second stagePet run: ${id}`,
    );
  }
  assert.equal(sha256File(run2.manifestPath), manifestHashRun1);
  const stagedAemeathRun2 = JSON.parse(fs.readFileSync(path.join(tmpDir, 'avatars', 'aemeath.json'), 'utf8'));
  assert.equal(stagedAemeathRun2.rig.eyes.perDeg, sourceAemeath.rig.eyes.perDeg * 1.2);

  // includePending: true lists all 43 characters with accurate available flags.
  const runPending = stagePet(tmpDir, { repoRoot: REPO_ROOT, includePending: true });
  const manifestPending = JSON.parse(fs.readFileSync(runPending.manifestPath, 'utf8'));
  assert.equal(manifestPending.characters.length, 43);
  assert.equal(manifestPending.characters.filter((c) => c.available).length, availableIds.length);
  assert.equal(manifestPending.characters.filter((c) => !c.available).length, 43 - availableIds.length);

  // Source packs MUST remain byte-identical.
  for (const id of availableIds) {
    assert.equal(sha256File(resolvePackPath(REPO_ROOT, id)), sourceHashesBefore[id], `source mutated: ${id}`);
  }
});
