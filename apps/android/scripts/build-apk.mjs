import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stageVoice } from './voice.mjs';
import { stagePet } from '../../../tools/lib/stage-pet.mjs';
import { stageAtlas } from '../../../tools/lib/stage-atlas.mjs';
import { stageStudio } from '../../../tools/lib/stage-studio.mjs';
import { buildSync } from 'esbuild';
import { writeCommunityCoreBundle } from '../../../tools/lib/bundle-community-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(appRoot, '../..');
const { version } = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'));

const sdk = [
  process.env.ANDROID_SDK_ROOT,
  process.env.ANDROID_HOME,
  path.join(process.env.LOCALAPPDATA || '', 'Android/Sdk'),
  'D:/Visual Studio shared/Android/android-sdk',
].find(
  (dir) =>
    dir &&
    fs.existsSync(path.join(dir, 'platforms/android-35/android.jar')) &&
    fs.existsSync(path.join(dir, 'build-tools/35.0.0/lib/d8.jar')),
);
if (!sdk) throw Error('Set ANDROID_HOME to an Android SDK with platform 35 and Build Tools 35.0.0.');
const tools = path.join(sdk, 'build-tools/35.0.0');
const platform = path.join(sdk, 'platforms/android-35/android.jar');

function findJavaHome() {
  if (process.env.JAVA_HOME && fs.existsSync(path.join(process.env.JAVA_HOME, 'bin', 'javac.exe'))) {
    return process.env.JAVA_HOME;
  }
  const msRoot = 'C:\\Program Files\\Microsoft';
  if (fs.existsSync(msRoot)) {
    const jdk = fs.readdirSync(msRoot).find((d) => d.startsWith('jdk-'));
    if (jdk) return path.join(msRoot, jdk);
  }
  throw new Error('JDK not found. Set JAVA_HOME to JDK 17+.');
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function walkFiles(dir, ext) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(full, ext));
    else if (!ext || full.endsWith(ext)) out.push(full);
  }
  return out;
}

const javaHome = findJavaHome();
const javaExe = path.join(javaHome, 'bin', 'java.exe');
const javacExe = path.join(javaHome, 'bin', 'javac.exe');
const jarExe = path.join(javaHome, 'bin', 'jar.exe');
const keytoolExe = path.join(javaHome, 'bin', 'keytool.exe');
const aapt2Exe = path.join(tools, 'aapt2.exe');
const apksigJar = path.join(tools, 'lib/apksigner.jar');

// 1. Stage all roster packs + roster.json + bot-avatar.js + community-core.js + thumbnails + scenes + scripts
const vendor = path.join(appRoot, 'assets/vendor');
fs.rmSync(vendor, { recursive: true, force: true });
const { stagedIds } = stagePet(vendor, { repoRoot });
writeCommunityCoreBundle(path.join(vendor, 'community-core.js'), { repoRoot });
fs.cpSync(path.join(appRoot, 'scenes'), path.join(vendor, 'scenes'), { recursive: true });
stageAtlas(repoRoot, vendor);
stageStudio(repoRoot, vendor, true);
const desktopSrc = path.join(repoRoot,'apps/desktop/src');
const companion = path.join(desktopSrc,'cursor-cat');
const rigFiles = ['cat','maodie','yarn','model-ink','yaya-tracks','yaya-cloth','yaya-model','yaya-art','yaya','lucille-clips','lucille-model','lucille','scene'];
const rig = rigFiles.map(k=>fs.readFileSync(path.join(companion,k+'.js'),'utf8')).join('\n;\n');
fs.writeFileSync(path.join(vendor,'touch-rig.js'),rig);
fs.copyFileSync(path.join(companion,'lucille-data.js'),path.join(vendor,'lucille-data.js'));
fs.copyFileSync(path.join(companion,'LICENSE'),path.join(vendor,'CatCursor-LICENSE.txt'));
for(const name of ['tide-cape.js','tide-optics.js','tide-plans.js']){
  fs.copyFileSync(path.join(desktopSrc,name),path.join(vendor,name));
}
fs.cpSync(path.join(desktopSrc,'cape'),path.join(vendor,'cape'),{recursive:true});
for (const tone of ['day','dusk','night','dawn']) {
  fs.copyFileSync(path.join(desktopSrc,'sky-previews',tone+'-clear.jpg'),path.join(vendor,tone+'.jpg'));
}
buildSync({entryPoints:[path.join(appRoot,'scripts/mobile-studio.js')],bundle:true,format:'iife',
  outfile:path.join(vendor,'mobile-studio.js'),target:'chrome93'});
fs.copyFileSync(path.join(repoRoot, 'LICENSE'), path.join(vendor, 'LICENSE-project.txt'));
fs.copyFileSync(path.join(repoRoot, 'NOTICE.md'), path.join(vendor, 'NOTICE.md'));

const thumbs = path.join(vendor, 'thumbs');
fs.mkdirSync(thumbs, { recursive: true });
const thumbIndex = {};
const THUMB_EXT_BY_MIME = {
  'image/webp': 'webp',
  'image/png': 'png',
  'image/svg+xml': 'svg',
};
for (const id of stagedIds) {
  const pack = JSON.parse(fs.readFileSync(path.join(vendor, 'avatars', `${id}.json`), 'utf8'));
  const flatUrl = pack.layers?.flat || '';
  const match = /^data:(image\/(?:webp|png|svg\+xml));base64,(.+)$/s.exec(flatUrl);
  if (!match) {
    throw new Error(`Unsupported or missing layers.flat data URL for Android thumbnail: ${id}`);
  }
  const ext = THUMB_EXT_BY_MIME[match[1]];
  const fileName = `${id}.${ext}`;
  fs.writeFileSync(path.join(thumbs, fileName), Buffer.from(match[2], 'base64'));
  thumbIndex[id] = `vendor/thumbs/${fileName}`;
}
fs.writeFileSync(path.join(thumbs, 'index.json'), JSON.stringify(thumbIndex, null, 2));
for (const file of ['voice-controls.js', 'theme.css', 'terminal.css', 'terminal.js', 'pet-stage.js']) {
  fs.copyFileSync(path.join(appRoot, 'scripts', file), path.join(vendor, file));
}
fs.copyFileSync(path.join(repoRoot, 'apps/desktop/src/motion.js'), path.join(vendor, 'motion.js'));
const sfxSrc = path.join(repoRoot, 'assets', 'sfx');
const sfxDest = path.join(vendor, 'sfx');
fs.mkdirSync(sfxDest, { recursive: true });
for (const wav of ['riling_tap.wav', 'riling_cheek.wav', 'riling_double.wav', 'riling_cuddle.wav', 'riling_snack.wav']) {
  const srcWav = path.join(sfxSrc, wav);
  if (!fs.existsSync(srcWav)) {
    throw new Error(`Missing shared Riling SFX asset: ${srcWav}`);
  }
  fs.copyFileSync(srcWav, path.join(sfxDest, wav));
}

const brandDir = path.join(repoRoot, 'assets', 'brand');
for (const [density, srcName] of [
  ['hdpi', 'android-hdpi.png'],
  ['xhdpi', 'android-xhdpi.png'],
  ['xxhdpi', 'android-xxhdpi.png'],
  ['xxxhdpi', 'android-xxxhdpi.png'],
]) {
  const srcIcon = path.join(brandDir, srcName);
  if (!fs.existsSync(srcIcon)) {
    throw new Error(`Missing Android brand icon asset: ${srcIcon}. Run "node tools/lib/build-brand-icons.mjs" first.`);
  }
  const mipmapDir = path.join(appRoot, 'res', `mipmap-${density}`);
  fs.mkdirSync(mipmapDir, { recursive: true });
  fs.copyFileSync(srcIcon, path.join(mipmapDir, 'ic_launcher.png'));
}

const buildDir = path.join(appRoot, 'build');
const releaseDir = path.join(appRoot, 'release');
fs.rmSync(buildDir, { recursive: true, force: true });
fs.mkdirSync(path.join(buildDir, 'gen'), { recursive: true });
fs.mkdirSync(path.join(buildDir, 'classes'), { recursive: true });
fs.mkdirSync(path.join(buildDir, 'dex'), { recursive: true });
fs.mkdirSync(path.join(buildDir, 'signer'), { recursive: true });
fs.mkdirSync(releaseDir, { recursive: true });

// 2. Compile & link resources + assets via AAPT2
const appResZip = path.join(buildDir, 'app-res.zip');
const unalignedApk = path.join(buildDir, 'unaligned.apk');
execFileSync(aapt2Exe, ['compile', '--dir', path.join(appRoot, 'res'), '-o', appResZip], { stdio: 'pipe' });
execFileSync(
  aapt2Exe,
  [
    'link',
    '-I', platform,
    '--custom-package', 'com.omnibotpet.app',
    '--manifest', path.join(appRoot, 'AndroidManifest.xml'),
    '-A', path.join(appRoot, 'assets'),
    '--java', path.join(buildDir, 'gen'),
    '-o', unalignedApk,
    appResZip,
  ],
  { stdio: 'pipe' },
);

// 3. Compile Java sources -> classes.dex
const appJavaFiles = [
  ...walkFiles(path.join(appRoot, 'java'), '.java'),
  ...walkFiles(path.join(buildDir, 'gen'), '.java'),
];
execFileSync(
  javacExe,
  ['-encoding', 'UTF-8', '--release', '8', '-cp', platform, '-d', path.join(buildDir, 'classes'), ...appJavaFiles],
  { stdio: 'pipe' },
);
const classesJar = path.join(buildDir, 'classes.jar');
execFileSync(jarExe, ['cf', classesJar, '-C', path.join(buildDir, 'classes'), '.']);
execFileSync(
  javaExe,
  [
    '-cp', path.join(tools, 'lib/d8.jar'),
    'com.android.tools.r8.D8',
    '--min-api', '26',
    '--lib', platform,
    '--output', path.join(buildDir, 'dex'),
    classesJar,
  ],
  { stdio: 'inherit' },
);

// 4. Unpack & repack byte-exact 4-byte aligned APK (no 0x0008 streaming descriptor)
const unpackDir = path.join(buildDir, 'unpacked');
fs.mkdirSync(unpackDir, { recursive: true });
execFileSync(jarExe, ['xf', unalignedApk], { cwd: unpackDir, stdio: 'pipe' });
fs.copyFileSync(path.join(buildDir, 'dex', 'classes.dex'), path.join(unpackDir, 'classes.dex'));
fs.rmSync(path.join(unpackDir, 'META-INF'), { recursive: true, force: true });

function listRelativePosixFiles(baseDir, curDir = baseDir) {
  const out = [];
  for (const ent of fs.readdirSync(curDir, { withFileTypes: true })) {
    const full = path.join(curDir, ent.name);
    if (ent.isDirectory()) out.push(...listRelativePosixFiles(baseDir, full));
    else out.push(path.relative(baseDir, full).split(path.sep).join('/'));
  }
  return out;
}

function writeAlignedZip(sourceDir, outZipPath) {
  const relFiles = listRelativePosixFiles(sourceDir).sort((a, b) => {
    const rank = (n) => (n === 'AndroidManifest.xml' ? 0 : n === 'resources.arsc' ? 1 : n === 'classes.dex' ? 2 : 3);
    return rank(a) - rank(b) || a.localeCompare(b);
  });

  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const name of relFiles) {
    const raw = fs.readFileSync(path.join(sourceDir, name));
    const nameBuf = Buffer.from(name, 'utf8');
    const storeUncompressed =
      name === 'resources.arsc' ||
      name === 'classes.dex' ||
      name.endsWith('.png') ||
      name.endsWith('.webp') ||
      name.endsWith('.wav') ||
      name.endsWith('.ogg');

    const compBuf = storeUncompressed
      ? raw
      : zlib.deflateRawSync(raw, { level: name.startsWith('assets/voice/') || name.endsWith('.so') ? 3 : 9 });
    const method = storeUncompressed ? 0 : 8;
    const crc = crc32(raw);
    const padLen = storeUncompressed ? (4 - ((offset + 30 + nameBuf.length) % 4)) % 4 : 0;
    const extraBuf = Buffer.alloc(padLen, 0);

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0x0800, 6);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0x0000, 10);
    lfh.writeUInt16LE(0x0021, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(compBuf.length, 18);
    lfh.writeUInt32LE(raw.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(extraBuf.length, 28);

    const lfhOffset = offset;
    const dataOffset = lfhOffset + 30 + nameBuf.length + extraBuf.length;
    if (storeUncompressed && dataOffset % 4 !== 0) {
      throw new Error(`Internal alignment error on ${name}: dataOffset=${dataOffset}`);
    }

    localChunks.push(lfh, nameBuf, extraBuf, compBuf);
    offset = dataOffset + compBuf.length;

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0x0800, 8);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(0x0000, 12);
    cdh.writeUInt16LE(0x0021, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(compBuf.length, 20);
    cdh.writeUInt32LE(raw.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(0, 32);
    cdh.writeUInt16LE(0, 34);
    cdh.writeUInt16LE(0, 36);
    cdh.writeUInt32LE(0, 38);
    cdh.writeUInt32LE(lfhOffset, 42);
    centralChunks.push(cdh, nameBuf);
  }

  const cdStart = offset;
  const cdBuf = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(relFiles.length, 8);
  eocd.writeUInt16LE(relFiles.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(cdStart, 16);
  eocd.writeUInt16LE(0, 20);

  fs.writeFileSync(outZipPath, Buffer.concat([...localChunks, cdBuf, eocd]));
}

function assertSignedApkAlignment(apkPath) {
  const buf = fs.readFileSync(apkPath);
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error('EOCD not found in signed APK');
  const total = buf.readUInt16LE(eocd + 10);
  let cdOff = buf.readUInt32LE(eocd + 16);
  let sawArsc = false;
  let sawDex = false;
  let sawCommunityCore = false;
  let sawSfxCount = 0;
  for (let i = 0; i < total; i++) {
    const flags = buf.readUInt16LE(cdOff + 8);
    const method = buf.readUInt16LE(cdOff + 10);
    const nameLen = buf.readUInt16LE(cdOff + 28);
    const extraLen = buf.readUInt16LE(cdOff + 30);
    const commentLen = buf.readUInt16LE(cdOff + 32);
    const lfhOff = buf.readUInt32LE(cdOff + 42);
    const name = buf.subarray(cdOff + 46, cdOff + 46 + nameLen).toString('utf8');
    const lfhNameLen = buf.readUInt16LE(lfhOff + 26);
    const lfhExtraLen = buf.readUInt16LE(lfhOff + 28);
    const dataOff = lfhOff + 30 + lfhNameLen + lfhExtraLen;

    if ((flags & 0x0008) !== 0) throw new Error(`APK entry ${name} still has streaming data-descriptor flag 0x0008`);
    if (
      name === 'resources.arsc' ||
      name === 'classes.dex' ||
      name.endsWith('.png') ||
      name.endsWith('.webp') ||
      name.endsWith('.wav') ||
      name.endsWith('.ogg')
    ) {
      if (method !== 0) throw new Error(`APK entry ${name} must be STORED (method=0), got ${method}`);
      if (dataOff % 4 !== 0) throw new Error(`APK entry ${name} is NOT 4-byte aligned: dataOff=${dataOff}`);
    }
    if (name === 'resources.arsc') sawArsc = true;
    if (name === 'classes.dex') sawDex = true;
    if (name === 'assets/vendor/community-core.js') sawCommunityCore = true;
    if (name.startsWith('assets/vendor/sfx/riling_') && name.endsWith('.wav')) sawSfxCount++;
    cdOff += 46 + nameLen + extraLen + commentLen;
  }
  if (!sawArsc || !sawDex) throw new Error('Signed APK missing resources.arsc or classes.dex');
  if (!sawCommunityCore) throw new Error('Signed APK missing assets/vendor/community-core.js');
  if (sawSfxCount !== 5) throw new Error(`Signed APK expected 5 pet WAV files, got ${sawSfxCount}`);
}

stageVoice(appRoot, unpackDir, sdk);
const alignedApk = path.join(buildDir, 'aligned.apk');
writeAlignedZip(unpackDir, alignedApk);

const keyDir = process.env.OMNI_ANDROID_SIGNING_DIR || appRoot;
const keystore = path.join(keyDir, 'omni-release-key.jks');
const passFile = path.join(keyDir, '.signing-pass');
const official = process.argv.includes('--release');
if (official && !fs.existsSync(keystore)) {
  throw Error('For a GitHub release, set OMNI_ANDROID_SIGNING_DIR to the existing release keystore directory.');
}
if (keyDir !== appRoot && (!fs.existsSync(keystore) || (!process.env.OMNI_ANDROID_KEY_PASS && !fs.existsSync(passFile)))) {
  throw Error('Missing existing Android signing material in OMNI_ANDROID_SIGNING_DIR.');
}
if (!process.env.OMNI_ANDROID_KEY_PASS && !fs.existsSync(passFile)) {
  if (fs.existsSync(keystore)) throw Error('Set OMNI_ANDROID_KEY_PASS for existing omni-release-key.jks.');
  fs.writeFileSync(passFile, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
}
const signingEnv = {
  ...process.env,
  OMNI_ANDROID_KEY_PASS: process.env.OMNI_ANDROID_KEY_PASS || fs.readFileSync(passFile, 'utf8').trim(),
};
if (official) {
  // Public certificate from the v3.6.1 APK. A different key prevents in-place updates.
  const cert = execFileSync(keytoolExe, [
    '-exportcert', '-alias', 'omnipet', '-keystore', keystore,
    '-storepass:env', 'OMNI_ANDROID_KEY_PASS',
  ], { env: signingEnv, stdio: 'pipe' });
  const fingerprint = createHash('sha256').update(cert).digest('hex');
  if (fingerprint !== '2ba0028378370cc96b88c5dbbb0dde35ed940dafe8470062ebe6133d63121190') {
    throw Error('Signing certificate does not match the public v3.6.1 Android release.');
  }
  console.log('[android] Verified public release signing certificate.');
}
if (!fs.existsSync(keystore)) {
  execFileSync(
    keytoolExe,
    [
      '-genkeypair', '-v',
      '-keystore', keystore,
      '-alias', 'omnipet',
      '-keyalg', 'RSA',
      '-keysize', '2048',
      '-validity', '10000',
      '-storepass:env', 'OMNI_ANDROID_KEY_PASS',
      '-keypass:env', 'OMNI_ANDROID_KEY_PASS',
      '-dname', 'CN=OmniBotPet, OU=Android, O=OmniBotPet, L=Shanghai, S=Shanghai, C=CN',
    ],
    { stdio: 'pipe', env: signingEnv },
  );
}

execFileSync(
  javacExe,
  ['-encoding', 'UTF-8', '-cp', apksigJar, '-d', path.join(buildDir, 'signer'), path.join(__dirname, 'SignAndAlign.java')],
  { stdio: 'pipe' },
);

const outApk = path.join(releaseDir, `黑海岸终端-v${version}.apk`);
const verifyLog = execFileSync(
  javaExe,
  [
    '-cp', `${path.join(buildDir, 'signer')};${apksigJar}`,
    'SignAndAlign', alignedApk, outApk, keystore, 'omnipet',
  ],
  { stdio: 'pipe', env: signingEnv },
).toString('utf8');

assertSignedApkAlignment(outApk);
const stat = fs.statSync(outApk);
console.log(`[android] Built & verified 黑海岸终端 APK (${(stat.size / 1024 / 1024).toFixed(2)} MB) -> ${outApk}`);
console.log(`[android] ${verifyLog.trim()}`);
