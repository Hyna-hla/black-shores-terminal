import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHARACTER_LIST, listGames, resolvePackPath } from '@omni-bot-pet/roster';
import { stylePortrait } from './portrait.mjs';

const DEFAULT_REPO_ROOT = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));

// Always start from immutable source packs in avatars/. Scaling eye travel twice would alter the rig.
export function stagePet(vendorDir, { repoRoot = DEFAULT_REPO_ROOT, includePending = false } = {}) {
  const targetAvatars = path.join(vendorDir, 'avatars');
  fs.mkdirSync(targetAvatars, { recursive: true });
  fs.copyFileSync(
    path.join(repoRoot, 'packages/avatar-core/src/bot-avatar.js'),
    path.join(vendorDir, 'bot-avatar.js'),
  );

  const stagedIds = [];
  const manifestCharacters = [];

  for (const spec of CHARACTER_LIST) {
    const srcPath = resolvePackPath(repoRoot, spec.id);
    if (fs.existsSync(srcPath)) {
      const pack = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
      const styled = stylePortrait(spec.id, pack, spec.portrait);
      fs.writeFileSync(path.join(targetAvatars, `${spec.id}.json`), JSON.stringify(styled));
      stagedIds.push(spec.id);
      manifestCharacters.push({ ...spec, available: true });
    } else if (includePending) {
      manifestCharacters.push({ ...spec, available: false });
    }
  }

  const manifestPath = path.join(vendorDir, 'roster.json');
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({ version: 1, games: listGames(), characters: manifestCharacters }, null, 2),
  );

  return { stagedIds, manifestPath };
}
