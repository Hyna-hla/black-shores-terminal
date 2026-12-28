'use strict';

const fs = require('node:fs');
const { presets, validateLlmConfig } = require('./providers.cjs');
const { normalizeDock } = require('./edge.cjs');

function normalizeSettings(raw, characters) {
  const firstId = characters[0]?.id || 'shorekeeper';
  const secondId = characters[1]?.id || firstId;
  const defaults = {
    character: firstId,
    size: 220,
    x: null,
    y: null,
    followCursor: false,
    cursorCat: false,
    catCoat: 'maodie',
    catSize: 78,
    lucilleLoop: false,
    lucilleNap: true,
    yayaLoop: false,
    yayaFish: true,
    inputCounter: false,
    maxFps: 60,
    lockedClickThrough: false,
    ambientIdle: true,
    showHudPill: false,
    bridgeEnabled: true,
    bridgePort: 18765,
    autoGhostInGame: false,
    llmConfig: { enabled: false, provider: 'openai', baseUrl: presets.openai.baseUrl, model: presets.openai.model },
    edgeSnap: true,
    dock: null,
    customPersonas: {},
    grooveBpm: 0,
    sfxMute: false,
    ttsMode: 'off',
    buddy: {
      enabled: false,
      dock: null,
      character: secondId,
      size: 200,
      x: null,
      y: null,
    },
    perchOnActiveWindow: false,
    pomodoroEndsAt: 0,
    autoRunCommunityOnStart: false,
    communityState: { version: 1, accounts: [], dedupLedger: {}, dailyNotes: [] },
  };
  const result = { ...defaults, ...raw };
  result.buddy = { ...defaults.buddy, ...raw?.buddy };
  const checked = validateLlmConfig(raw?.llmConfig);
  result.llmConfig = checked.ok ? checked.value : defaults.llmConfig;
  for (const [pet, fallback, max] of [[result, defaults, 480], [result.buddy, defaults.buddy, 360]]) {
    pet.dock = result.edgeSnap === false ? null : normalizeDock(pet.dock);
    if (!characters.some((c) => c.id === pet.character)) pet.character = fallback.character;
    if (!Number.isFinite(pet.size) || pet.size < 120 || pet.size > max) pet.size = fallback.size;
    for (const axis of ['x', 'y']) {
      pet[axis] = Number.isFinite(pet[axis]) ? Math.round(pet[axis]) : null;
    }
  }
  for (const key of Object.keys(defaults)) {
    if (typeof defaults[key] === 'boolean' && typeof result[key] !== 'boolean') result[key] = defaults[key];
  }
  if (typeof result.buddy.enabled !== 'boolean') result.buddy.enabled = false;
  if (![0, 30, 60, 120].includes(result.maxFps)) result.maxFps = defaults.maxFps;
  if (!['black', 'orange', 'maodie', 'yaya', 'lucille'].includes(result.catCoat)) result.catCoat = defaults.catCoat;
  if (![56, 78, 100].includes(result.catSize)) result.catSize = defaults.catSize;
  if (!Number.isInteger(result.bridgePort) || result.bridgePort < 1 || result.bridgePort > 65535) {
    result.bridgePort = defaults.bridgePort;
  }
  for (const key of ['grooveBpm', 'pomodoroEndsAt']) {
    if (!Number.isFinite(result[key])) result[key] = defaults[key];
  }
  if (!result.customPersonas || typeof result.customPersonas !== 'object' || Array.isArray(result.customPersonas)) {
    result.customPersonas = {};
  }
  if (!result.communityState || typeof result.communityState !== 'object' || Array.isArray(result.communityState)) {
    result.communityState = defaults.communityState;
  }
  return result;
}

function createSettingsStore(resolvePath, snapshot) {
  let timer;
  function flush() {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    try {
      const file = resolvePath();
      const temp = file + '.tmp';
      fs.writeFileSync(temp, JSON.stringify(snapshot(), null, 2), { flush: true });
      fs.renameSync(temp, file);
    } catch (error) {
      console.error('Could not save desktop pet settings', error);
    }
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(flush, 150);
  }
  function load(characters) {
    let raw;
    try {
      raw = JSON.parse(fs.readFileSync(resolvePath(), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('Could not load desktop pet settings', error);
    }
    return normalizeSettings(raw, characters);
  }
  return { load, schedule, flush };
}

module.exports = { createSettingsStore, normalizeSettings };
