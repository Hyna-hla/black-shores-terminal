import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import './stage-assets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, '..');
const require = createRequire(path.join(appRoot, 'package.json'));

const electronPkgDir = path.dirname(require.resolve('electron/package.json'));
const electronDistDir = path.join(electronPkgDir, 'dist');
if (!fs.existsSync(electronDistDir)) {
  throw new Error(`Electron dist not found at ${electronDistDir}. Run "pnpm install" first.`);
}

const release = path.join(appRoot, 'release');
const destination = path.join(release, 'OmniBotPet-win32-x64');
fs.mkdirSync(release, { recursive: true });
const staging = fs.mkdtempSync(path.join(release, '.omni-pet-build-'));
const outDir = path.join(staging, 'app');
const backup = path.join(staging, 'previous');

function assemble() {
  fs.cpSync(electronDistDir, outDir, { recursive: true });

  const defaultAsar = path.join(outDir, 'resources', 'default_app.asar');
  if (fs.existsSync(defaultAsar)) fs.rmSync(defaultAsar, { force: true });

  const resAppDir = path.join(outDir, 'resources', 'app');
  fs.mkdirSync(resAppDir, { recursive: true });

  const pkgRaw = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'));
  const runtimePkg = {
    name: 'omni-bot-pet',
    productName: 'OmniBotPet',
    version: pkgRaw.version || '1.0.0',
    description: pkgRaw.description,
    main: 'src/main.cjs',
  };
  fs.writeFileSync(path.join(resAppDir, 'package.json'), JSON.stringify(runtimePkg, null, 2));
  fs.cpSync(path.join(appRoot, 'src'), path.join(resAppDir, 'src'), { recursive: true });
  fs.cpSync(path.join(appRoot, 'vendor'), path.join(resAppDir, 'vendor'), { recursive: true });

  // Copy optional koffi win32_x64 native binary only (~400KB) for zero-flash DWM calls.
  try {
    const koffiPkgPath = require.resolve('koffi/package.json');
    const koffiSrcDir = path.dirname(koffiPkgPath);
    const koffiDestDir = path.join(resAppDir, 'node_modules', 'koffi');
    fs.mkdirSync(path.join(koffiDestDir, 'build', 'koffi'), { recursive: true });
    fs.copyFileSync(path.join(koffiSrcDir, 'package.json'), path.join(koffiDestDir, 'package.json'));
    fs.copyFileSync(path.join(koffiSrcDir, 'index.js'), path.join(koffiDestDir, 'index.js'));
    const binRel = path.join('build', 'koffi', 'win32_x64', 'koffi.node');
    if (fs.existsSync(path.join(koffiSrcDir, binRel))) {
      fs.mkdirSync(path.join(koffiDestDir, 'build', 'koffi', 'win32_x64'), { recursive: true });
      fs.copyFileSync(path.join(koffiSrcDir, binRel), path.join(koffiDestDir, binRel));
    }
  } catch {
    // Optional dependency missing: runtime safely falls back to PowerShell DWM helper.
  }

  const srcExe = path.join(outDir, 'electron.exe');
  const dstExe = path.join(outDir, 'OmniBotPet.exe');
  if (fs.existsSync(srcExe)) {
    fs.renameSync(srcExe, dstExe);
  }
}

function publish() {
  fs.mkdirSync(destination, { recursive: true });
  fs.mkdirSync(backup);
  const undo = [];
  function move(from, to) {
    fs.renameSync(from, to);
    undo.push(() => fs.renameSync(to, from));
  }
  try {
    const entries = fs.readdirSync(outDir);
    const exe = 'OmniBotPet.exe';
    if (!entries.includes(exe)) throw new Error('Missing Windows executable OmniBotPet.exe');
    for (const name of [exe, ...entries.filter((n) => n !== exe)]) {
      if (['data', 'portable.flag'].includes(name.toLowerCase())) throw new Error('Reserved portable path');
      const target = path.join(destination, name);
      if (fs.existsSync(target)) move(target, path.join(backup, name));
    }
    for (const name of entries) move(path.join(outDir, name), path.join(destination, name));

    // Strip any personal portable preferences from release output.
    const data = path.join(destination, 'data');
    if (fs.existsSync(data)) {
      if (fs.lstatSync(data).isSymbolicLink()) throw new Error('Refusing to clean linked data directory');
      for (const name of ['omni-pet-settings.json', 'omni-pet-settings.json.tmp']) {
        const file = path.join(data, name);
        if (fs.existsSync(file) && fs.lstatSync(file).isFile()) move(file, path.join(backup, name));
      }
    }
  } catch (error) {
    for (const revert of undo.reverse()) revert();
    throw error;
  }
}

let published = false;
try {
  assemble();
  publish();
  published = true;
  console.log('[desktop] Standalone Windows app built ->', path.join(destination, 'OmniBotPet.exe'));
} finally {
  if (!fs.existsSync(backup) || !fs.readdirSync(backup).length || published) {
    fs.rmSync(staging, { recursive: true, force: true });
  } else {
    console.error('Build recovery files retained at', staging);
  }
}
