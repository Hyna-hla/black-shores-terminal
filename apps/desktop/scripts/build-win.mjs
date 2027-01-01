import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import './stage-assets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, '..');
const require = createRequire(path.join(appRoot, 'package.json'));

const APP_DISPLAY_NAME = '黑海岸终端';
const EXE_NAME = '黑海岸终端.exe';
const RELEASE_DIR_NAME = '黑海岸终端-win32-x64';

const electronPkgDir = path.dirname(require.resolve('electron/package.json'));
const electronDistDir = path.join(electronPkgDir, 'dist');
if (!fs.existsSync(electronDistDir)) {
  throw new Error(`Electron dist not found at ${electronDistDir}. Run "pnpm install" first.`);
}

// Allow a separate preview build without replacing the user's installed copy.
const release = process.env.OMNI_WIN_OUTPUT
  ? path.resolve(process.env.OMNI_WIN_OUTPUT)
  : path.join(appRoot, 'release');
const destination = path.join(release, RELEASE_DIR_NAME);
fs.mkdirSync(release, { recursive: true });
const staging = fs.mkdtempSync(path.join(release, '.omni-pet-build-'));
const outDir = path.join(staging, 'app');
const backup = path.join(staging, 'previous');

function embedWindowsIcon(exePath, icoPath) {
  if (process.platform !== 'win32') return;
  if (!fs.existsSync(icoPath)) {
    throw new Error(`Missing Windows ICO icon at ${icoPath}`);
  }
  const psScript = path.join(__dirname, 'embed-win-icon.ps1');
  if (!fs.existsSync(psScript)) {
    throw new Error(`Missing PE icon embed script at ${psScript}`);
  }
  execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', psScript],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        EMBED_EXE_PATH: exePath,
        EMBED_ICO_PATH: icoPath,
      },
    },
  );
}

function assemble() {
  fs.cpSync(electronDistDir, outDir, { recursive: true });
  // Keep Electron's own LICENSE intact.
  fs.copyFileSync(path.resolve(appRoot, '../..', 'V3.20.0.md'), path.join(outDir, 'V3.20.0更新说明.md'));
  fs.copyFileSync(path.resolve(appRoot, '../..', 'V3.19.1.md'), path.join(outDir, '猪群友与猫咪爱弥斯.md'));
  fs.copyFileSync(path.resolve(appRoot, '../..', 'V3.19.0.md'), path.join(outDir, '超频战场更新说明.md'));
  fs.copyFileSync(path.resolve(appRoot, '../..', 'games/overdrive/GUIDE.md'), path.join(outDir, '超频战场操作指南.md'));
  for (const [file, name] of [['LICENSE', 'LICENSE-project.txt'], ['NOTICE.md', 'NOTICE.md'], ['V3.18.0.md', '使用与验证.md'], ['V3.17.0.md', '效率工具说明.md'], ['V3.16.0.md', '游戏库与桌宠便签.md'], ['V3.16.0-tavern.md', '夜潮酒馆更新说明.md'], ['V3.15.2.md', '菲比指针伙伴说明.md'], ['V3.15.0.md', '基础功能与3.15说明.md'], ['V3.12.0.md', '开场与旧版功能.md'], ['docs/home.md','暖木家园.md']]) {
    fs.copyFileSync(path.resolve(appRoot, '../..', file), path.join(outDir, name));
  }

  const defaultAsar = path.join(outDir, 'resources', 'default_app.asar');
  if (fs.existsSync(defaultAsar)) fs.rmSync(defaultAsar, { force: true });

  const resAppDir = path.join(outDir, 'resources', 'app');
  fs.mkdirSync(resAppDir, { recursive: true });

  const pkgRaw = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'));
  const runtimePkg = {
    // Preserve internal name so Electron's %APPDATA%\omni-bot-pet userData path stays backward-compatible.
    name: 'omni-bot-pet',
    productName: '黑海岸终端',
    version: pkgRaw.version || '1.0.0',
    license: pkgRaw.license,
    description: pkgRaw.description,
    main: 'src/main.cjs',
  };
  fs.writeFileSync(path.join(resAppDir, 'package.json'), JSON.stringify(runtimePkg, null, 2));
  fs.cpSync(path.join(appRoot, 'src'), path.join(resAppDir, 'src'), { recursive: true });
  fs.cpSync(path.join(appRoot, 'vendor'), path.join(resAppDir, 'vendor'), { recursive: true });

  // Only the x64 native binding is needed for foreground monitoring and DWM.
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
    console.warn('[desktop] Missing koffi, foreground features unavailable. NSIS requires this binding.');
  }

  const srcExe = path.join(outDir, 'electron.exe');
  const dstExe = path.join(outDir, EXE_NAME);
  if (fs.existsSync(srcExe)) {
    fs.renameSync(srcExe, dstExe);
  }
  embedWindowsIcon(dstExe, path.join(appRoot, 'vendor', 'app-icon.ico'));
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
    if (!entries.includes(EXE_NAME)) throw new Error(`Missing Windows executable ${EXE_NAME}`);
    for (const name of [EXE_NAME, ...entries.filter((n) => n !== EXE_NAME)]) {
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
  console.log('[desktop] Standalone Windows app built ->', path.join(destination, EXE_NAME));
} finally {
  if (!fs.existsSync(backup) || !fs.readdirSync(backup).length || published) {
    fs.rmSync(staging, { recursive: true, force: true });
  } else {
    console.error('Build recovery files retained at', staging);
  }
}
