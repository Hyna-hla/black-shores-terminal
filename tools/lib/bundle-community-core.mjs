import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ADAPTERS } from '../../packages/community-core/src/adapters/registry.mjs';

const DEFAULT_REPO_ROOT = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));

const ORDERED_MODULES = [
  'src/types.mjs',
  'src/crypto-pure.mjs',
  'src/security.mjs',
  'src/daily-note.mjs',
  'src/adapters/miyoushe-ds.mjs',
  'src/adapters/miyoushe.mjs',
  'src/adapters/kurobbs.mjs',
  'src/adapters/skland-sign.mjs',
  'src/adapters/skland.mjs',
  'src/adapters/nte.mjs',
  'src/adapters/registry.mjs',
  'src/account-store.mjs',
  'src/orchestrator.mjs',
];

const PUBLIC_EXPORTS = [
  'ADAPTER_MODES',
  'CHANNELS',
  'RUN_STATUS',
  'formatLocalDate',
  'md5Hex',
  'sha256Hex',
  'hmacSha256Hex',
  'HostNotAllowedError',
  'assertAllowedHost',
  'sanitizeBackupPayload',
  'DEFAULT_ADAPTERS',
  'ADAPTER_REGISTRY',
  'createAdapterRegistry',
  'MIYOUSHE_SALTS',
  'createMiyousheDsHeader',
  'createMiyousheDs2Header',
  'createMiyousheAdapter',
  'createKurobbsAdapter',
  'createSklandSignHeaders',
  'createSklandAdapter',
  'createNteAdapter',
  'createAccountStore',
  'DEFAULT_STAMINA_RULES',
  'createManualDailyNote',
  'projectDailyNote',
  'createCommunityOrchestrator',
];

function stripModuleSyntax(src, relPath) {
  if (/from\s+['"]node:/.test(src) || /require\s*\(/.test(src)) {
    throw new Error(`community-core module ${relPath} must remain browser-pure (no Node imports)`);
  }
  return src
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^export\s+(?=(?:const|let|var|function|async\s+function|class)\b)/gm, '')
    .trim();
}

export function buildCommunityCoreBundle({ repoRoot = DEFAULT_REPO_ROOT } = {}) {
  const pkgDir = path.join(repoRoot, 'packages', 'community-core');
  const sections = ORDERED_MODULES.map((rel) => {
    const abs = path.join(pkgDir, rel);
    const body = stripModuleSyntax(fs.readFileSync(abs, 'utf8'), rel);
    return `  // --- ${rel} ---\n${body.replace(/^/gm, '  ')}`;
  });

  return [
    '/* Auto-generated from packages/community-core/src/*.mjs by tools/lib/bundle-community-core.mjs */',
    '(function (root) {',
    "  'use strict';",
    '',
    sections.join('\n\n'),
    '',
    `  const api = Object.freeze({ ${PUBLIC_EXPORTS.join(', ')} });`,
    '  root.OmniCommunityCore = api;',
    "  if (typeof module !== 'undefined' && module.exports) module.exports = api;",
    '})(typeof globalThis !== "undefined" ? globalThis : window);',
    '',
  ].join('\n');
}

export function writeCommunityCoreBundle(outFile, options) {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const content = buildCommunityCoreBundle(options);
  fs.writeFileSync(outFile, content, 'utf8');
  // Keep login-only assets out of the shared core and the local pet page.
  const dir = path.dirname(outFile);
  const src = path.join(options?.repoRoot ?? DEFAULT_REPO_ROOT, 'assets/community');
  fs.copyFileSync(path.join(src, 'official-login.js'), path.join(dir, 'official-login.js'));
  const rules = JSON.parse(fs.readFileSync(path.join(src, 'login-rules.json'), 'utf8'));
  for (const { id, nameZh, loginUrl } of DEFAULT_ADAPTERS) {
    Object.assign(rules[id], { nameZh, loginUrl });
  }
  fs.writeFileSync(path.join(dir, 'login-rules.json'), JSON.stringify(rules), 'utf8');
  return outFile;
}
