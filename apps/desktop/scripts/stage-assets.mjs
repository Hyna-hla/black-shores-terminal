import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stageLettering } from './stage-lettering.mjs';
import { stagePet } from '../../../tools/lib/stage-pet.mjs';
import { stageStudio } from '../../../tools/lib/stage-studio.mjs';
import { stageCompanions } from './stage-companions.mjs';
import { stageAtlas } from '../../../tools/lib/stage-atlas.mjs';
import { writeCommunityCoreBundle } from '../../../tools/lib/bundle-community-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(appRoot, '../..');
const vendorDir = path.join(appRoot, 'vendor');
const brandDir = path.join(repoRoot, 'assets', 'brand');

// Rebuild generated files from this checkout so removed game and skin assets cannot linger.
if (fs.existsSync(vendorDir)) {
  if (fs.lstatSync(vendorDir).isSymbolicLink()) throw Error("Refusing linked vendor directory");
  fs.rmSync(vendorDir,{recursive:true});
}
const { stagedIds } = stagePet(vendorDir, { repoRoot });
stageLettering(vendorDir);
for (const file of ['lettering.js', 'field.js', 'logo.svg']) {
  fs.copyFileSync(path.join(repoRoot, 'assets', 'shore', file), path.join(vendorDir, file));
}
writeCommunityCoreBundle(path.join(vendorDir, 'community-core.js'), { repoRoot });
stageAtlas(repoRoot, vendorDir, { desktop: true });

for (const iconFile of ['tray-icon.png', 'app-icon.png', 'app-icon.ico']) {
  const srcIcon = path.join(brandDir, iconFile);
  if (!fs.existsSync(srcIcon)) {
    throw new Error(`Missing brand icon asset: ${srcIcon}. Run "node tools/lib/build-brand-icons.mjs" first.`);
  }
  fs.copyFileSync(srcIcon, path.join(vendorDir, iconFile));
}

const sfxSrcDir = path.join(repoRoot, 'assets', 'sfx');
const sfxDestDir = path.join(vendorDir, 'sfx');
fs.mkdirSync(sfxDestDir, { recursive: true });
for (const wavFile of ['riling_tap.wav', 'riling_cheek.wav', 'riling_double.wav', 'riling_cuddle.wav', 'riling_snack.wav']) {
  const srcWav = path.join(sfxSrcDir, wavFile);
  if (!fs.existsSync(srcWav)) {
    throw new Error(`Missing shared Riling SFX asset: ${srcWav}`);
  }
  fs.copyFileSync(srcWav, path.join(sfxDestDir, wavFile));
}

const workbenchDist = path.resolve(repoRoot, 'apps/workbench/dist');
const workshopVendorDir = path.join(vendorDir, 'workshop');
if (fs.existsSync(path.join(workbenchDist, 'index.html'))) {
  fs.rmSync(workshopVendorDir, { recursive: true, force: true });
  // A worktree may share the generated workshop via a Windows junction.
  // Stage its files so the offline build never depends on that junction.
  fs.cpSync(fs.realpathSync(workbenchDist), workshopVendorDir, { recursive: true });
  console.log('[desktop] Staged offline workshop (apps/workbench/dist -> vendor/workshop)');
}

console.log(`[desktop] Staged @omni-bot-pet/avatar-core + community-core + Lily brand icons + ${stagedIds.length} packs into vendor/`);

stageStudio(repoRoot,vendorDir,false);
// The integrated shell uses its own login rules, atlas, clock and radio.
const desktopAssets=path.join(repoRoot,'assets/desktop');
for(const file of fs.readdirSync(desktopAssets)){
  fs.copyFileSync(path.join(desktopAssets,file),path.join(vendorDir,file));
}
stageCompanions(repoRoot,vendorDir);
if(process.platform==='win32'){
  const {buildGlyph}=await import('./build-glyph.mjs');
  buildGlyph(vendorDir);
}
const music=path.join(repoRoot,'assets/music');
for(const file of fs.readdirSync(music).filter(n=>n.endsWith('.ogg'))){
  fs.copyFileSync(path.join(music,file),path.join(vendorDir,file));
}
for (const name of ['LICENSE','NOTICE.md']) {
  if (fs.existsSync(workshopVendorDir)) fs.copyFileSync(path.join(repoRoot,name),path.join(workshopVendorDir,name));
}
