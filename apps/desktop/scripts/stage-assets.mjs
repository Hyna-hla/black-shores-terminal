import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stagePet } from '../../../tools/lib/stage-pet.mjs';
import { writeCommunityCoreBundle } from '../../../tools/lib/bundle-community-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(appRoot, '../..');
const vendorDir = path.join(appRoot, 'vendor');
const brandDir = path.join(repoRoot, 'assets', 'brand');

const { stagedIds } = stagePet(vendorDir, { repoRoot });
writeCommunityCoreBundle(path.join(vendorDir, 'community-core.js'), { repoRoot });

for (const iconFile of ['tray-icon.png', 'app-icon.png', 'app-icon.ico']) {
  const srcIcon = path.join(brandDir, iconFile);
  if (!fs.existsSync(srcIcon)) {
    throw new Error(`Missing brand icon asset: ${srcIcon}. Run "node tools/lib/build-brand-icons.mjs" first.`);
  }
  fs.copyFileSync(srcIcon, path.join(vendorDir, iconFile));
}

const workbenchDist = path.resolve(repoRoot, 'apps/workbench/dist');
const workshopVendorDir = path.join(vendorDir, 'workshop');
if (fs.existsSync(path.join(workbenchDist, 'index.html'))) {
  fs.rmSync(workshopVendorDir, { recursive: true, force: true });
  fs.cpSync(workbenchDist, workshopVendorDir, { recursive: true });
  console.log('[desktop] Staged offline workshop (apps/workbench/dist -> vendor/workshop)');
}

console.log(`[desktop] Staged @omni-bot-pet/avatar-core + community-core + Lily brand icons + ${stagedIds.length} packs into vendor/`);
