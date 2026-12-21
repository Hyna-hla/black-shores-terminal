'use strict';

const path = require('node:path');
const fs = require('node:fs');

const ALLOWED_SFX_CUES = new Set(['tap', 'cheek', 'double', 'cuddle', 'snack']);

function resolveAllowedSfxPath(vendorDir, cue) {
  if (typeof cue !== 'string' || !ALLOWED_SFX_CUES.has(cue)) return null;
  const sfxDir = path.resolve(vendorDir, 'sfx');
  const candidate = path.resolve(sfxDir, `riling_${cue}.wav`);
  if (!candidate.startsWith(sfxDir + path.sep)) return null;
  return candidate;
}

const customSoundPath = root => path.join(root, 'omni-touch-audio.bin');
const maxBytes = 2 * 1024 * 1024;

function saveTouchSound(root, bytes) {
  const file = customSoundPath(root);
  if (bytes === null) {
    fs.rmSync(file, { force: true });
    return;
  }
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.byteLength > maxBytes) {
    throw Error('Invalid touch audio');
  }
  const temp = file + '.tmp';
  try {
    fs.writeFileSync(temp, bytes);
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

function readTouchSound(root) {
  const file = customSoundPath(root);
  if (!fs.existsSync(file) || fs.statSync(file).size > maxBytes) return null;
  return fs.readFileSync(file);
}

module.exports = { ALLOWED_SFX_CUES, resolveAllowedSfxPath, customSoundPath, saveTouchSound, readTouchSound };
