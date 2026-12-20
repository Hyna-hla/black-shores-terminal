import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const ANDROID_ROOT = path.join(REPO_ROOT, 'apps', 'android');

function findJavaBin(tool) {
  const exe = process.platform === 'win32' ? `${tool}.exe` : tool;
  if (process.env.JAVA_HOME && fs.existsSync(path.join(process.env.JAVA_HOME, 'bin', exe))) {
    return path.join(process.env.JAVA_HOME, 'bin', exe);
  }
  const msRoot = 'C:\\Program Files\\Microsoft';
  if (fs.existsSync(msRoot)) {
    const jdk = fs.readdirSync(msRoot).find((d) => d.startsWith('jdk-'));
    if (jdk && fs.existsSync(path.join(msRoot, jdk, 'bin', exe))) {
      return path.join(msRoot, jdk, 'bin', exe);
    }
  }
  return exe;
}

function findApkSignerJar() {
  const sdk = [
    process.env.ANDROID_SDK_ROOT,
    process.env.ANDROID_HOME,
    path.join(process.env.LOCALAPPDATA || '', 'Android/Sdk'),
    'D:/Visual Studio shared/Android/android-sdk',
  ].find((dir) => dir && fs.existsSync(path.join(dir, 'build-tools/35.0.0/lib/apksigner.jar')));
  return sdk ? path.join(sdk, 'build-tools/35.0.0/lib/apksigner.jar') : null;
}

test('Android manifest uses com.omnibotpet.app identity and enforces Phase 2 security contract', () => {
  const manifestPath = path.join(ANDROID_ROOT, 'AndroidManifest.xml');
  assert.ok(fs.existsSync(manifestPath), 'missing apps/android/AndroidManifest.xml');
  const manifest = fs.readFileSync(manifestPath, 'utf8');
  assert.ok(manifest.includes('package="com.omnibotpet.app"'), 'manifest must use package="com.omnibotpet.app"');
  assert.ok(!manifest.includes('com.botavatar.wuwa'), 'manifest must not reference legacy com.botavatar.wuwa');
  assert.ok(manifest.includes('android:label="黑海岸终端"'), 'manifest must label app 黑海岸终端');
  assert.ok(manifest.includes('android:versionName="1.0.0"'), 'manifest must set versionName="1.0.0"');
  assert.ok(manifest.includes('android:minSdkVersion="26"'), 'manifest must set minSdkVersion="26"');
  assert.ok(manifest.includes('android:targetSdkVersion="34"'), 'manifest must set targetSdkVersion="34"');
  assert.ok(manifest.includes('android.permission.INTERNET'), 'Phase 2 manifest must declare INTERNET for L3 bridge');
  assert.ok(manifest.includes('android:allowBackup="false"'), 'Phase 2 manifest must disable allowBackup');
  const authMatch = manifest.match(/<activity[\s\S]*?CommunityAuthActivity[\s\S]*?\/>/);
  assert.ok(authMatch, 'Phase 2 manifest must register CommunityAuthActivity');
  assert.ok(authMatch[0].includes('android:exported="false"'), 'CommunityAuthActivity must set exported="false"');
  const clientJava = fs.readFileSync(
    path.join(ANDROID_ROOT, 'java', 'com', 'omnibotpet', 'app', 'LocalOnlyWebViewClient.java'),
    'utf8',
  );
  assert.ok(clientJava.includes('403') && clientJava.includes('shouldInterceptRequest'), 'LocalOnlyWebViewClient must enforce 403 firewall');
});

test('Android web assets load roster.json dynamically and expose 3 primary tabs', () => {
  const indexHtml = fs.readFileSync(path.join(ANDROID_ROOT, 'assets', 'index.html'), 'utf8');
  const overlayHtml = fs.readFileSync(path.join(ANDROID_ROOT, 'assets', 'overlay.html'), 'utf8');

  assert.ok(indexHtml.includes('roster.json'), 'index.html must load roster.json dynamically');
  assert.ok(overlayHtml.includes('roster.json'), 'overlay.html must load roster.json dynamically');
  assert.ok(!indexHtml.includes('const BUILTINS = ['), 'index.html must not hardcode BUILTINS array');
  assert.ok(!overlayHtml.includes("const BUILTIN_ORDER = ['aemeath'"), 'overlay.html must not hardcode BUILTIN_ORDER array');

  assert.ok(indexHtml.includes('全角色库'), 'index.html missing tab 全角色库');
  assert.ok(indexHtml.includes('动作与外观'), 'index.html missing tab 动作与外观');
  assert.ok(indexHtml.includes('便笺与社区签到'), 'index.html missing tab 便笺与社区签到');

  const mainJava = fs.readFileSync(
    path.join(ANDROID_ROOT, 'java', 'com', 'omnibotpet', 'app', 'MainActivity.java'),
    'utf8',
  );
  const floatJava = fs.readFileSync(
    path.join(ANDROID_ROOT, 'java', 'com', 'omnibotpet', 'app', 'FloatingPetService.java'),
    'utf8',
  );
  assert.ok(mainJava.includes('LocalOnlyWebViewClient'), 'MainActivity must install LocalOnlyWebViewClient');
  assert.ok(floatJava.includes('LocalOnlyWebViewClient'), 'FloatingPetService must install LocalOnlyWebViewClient');

  // Review Round 1 invariants: 3-column tab grid, split note/card rendering, safe textContent, dynamic voice roster
  const petCss = fs.readFileSync(path.join(ANDROID_ROOT, 'assets', 'pet.css'), 'utf8');
  assert.ok(petCss.includes('repeat(3,1fr) 44px'), 'pet.css .tabs grid must match 3 tabs + close button');
  assert.ok(indexHtml.includes('function renderDailyNotes()') && indexHtml.includes('function renderCommunityCards()'), 'index.html must split renderDailyNotes and renderCommunityCards');
  assert.ok(indexHtml.includes('setInterval(renderDailyNotes, 30000)'), '30s interval must only refresh renderDailyNotes');
  assert.ok(!indexHtml.includes('card.innerHTML =') && !indexHtml.includes('title.innerHTML ='), 'index.html must use safe DOM textContent for note/community cards');
  const voiceControls = fs.readFileSync(path.join(ANDROID_ROOT, 'scripts', 'voice-controls.js'), 'utf8');
  assert.ok(voiceControls.includes('window.__voiceRoster'), 'voice-controls.js must read window.__voiceRoster dynamically');
  assert.ok(!voiceControls.includes("'守岸人', '爱弥斯'"), 'voice-controls.js must not hardcode static 22-name wake array');
  assert.ok(indexHtml.includes('window.__voiceRoster = rosterChars'), 'index.html must publish window.__voiceRoster');
});

test('Java unit test VoiceCommandsTest covers unified wake words and LocalOnlyWebViewClient allowlist', (t) => {
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-android-jtest-'));
  t.after(() => fs.rmSync(tmpOut, { recursive: true, force: true }));

  const javac = findJavaBin('javac');
  const java = findJavaBin('java');
  const javaDir = path.join(ANDROID_ROOT, 'java', 'com', 'omnibotpet', 'app');
  const testFile = path.join(ANDROID_ROOT, 'test', 'VoiceCommandsTest.java');

  execFileSync(
    javac,
    [
      '-encoding', 'UTF-8',
      '--release', '8',
      '-d', tmpOut,
      path.join(javaDir, 'VoiceCommands.java'),
      path.join(javaDir, 'PetUrlGuard.java'),
      testFile,
    ],
    { stdio: 'pipe' },
  );

  const out = execFileSync(
    java,
    ['-cp', tmpOut, 'com.omnibotpet.app.VoiceCommandsTest'],
    { stdio: 'pipe' },
  ).toString('utf8');
  assert.match(out, /Voice checks passed:/);
});

test('Built 黑海岸终端-v1.0.0.apk exists, bundles Lily launcher icons, is 4-byte uncompressed aligned, and passes V1+V2+V3 apksigner verification', () => {
  const apkPath = path.join(ANDROID_ROOT, 'release', '黑海岸终端-v1.0.0.apk');
  assert.ok(fs.existsSync(apkPath), `missing built APK: ${apkPath}`);

  const brandDir = path.join(REPO_ROOT, 'assets', 'brand');
  for (const [density, srcName] of [
    ['hdpi', 'android-hdpi.png'],
    ['xhdpi', 'android-xhdpi.png'],
    ['xxhdpi', 'android-xxhdpi.png'],
    ['xxxhdpi', 'android-xxxhdpi.png'],
  ]) {
    const resIcon = path.join(ANDROID_ROOT, 'res', `mipmap-${density}`, 'ic_launcher.png');
    assert.ok(fs.existsSync(resIcon), `missing Android res/mipmap-${density}/ic_launcher.png`);
    assert.deepEqual(
      fs.readFileSync(resIcon),
      fs.readFileSync(path.join(brandDir, srcName)),
      `Android mipmap-${density}/ic_launcher.png must match assets/brand/${srcName}`,
    );
  }

  const buf = fs.readFileSync(apkPath);
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  assert.ok(eocd >= 0, 'EOCD not found in APK');
  const total = buf.readUInt16LE(eocd + 10);
  let cdOff = buf.readUInt32LE(eocd + 16);

  let sawArsc = false;
  let sawDex = false;
  let sawCommunityCore = false;
  let sawRoster = false;
  let sawThumbIndex = false;
  let sawAllAvatars = 0;
  let sawThumbs = 0;
  let sawAemeathThumb = false;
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

    assert.equal(flags & 0x0008, 0, `${name} must not set streaming data-descriptor flag 0x0008`);
    if (name === 'resources.arsc' || name === 'classes.dex' || name.endsWith('.png')) {
      assert.equal(method, 0, `${name} must be STORED uncompressed (method=0)`);
      assert.equal(dataOff % 4, 0, `${name} must be 4-byte aligned, got dataOff=${dataOff}`);
    }
    if (name === 'resources.arsc') sawArsc = true;
    if (name === 'classes.dex') sawDex = true;
    if (name === 'assets/vendor/community-core.js') sawCommunityCore = true;
    if (name === 'assets/vendor/roster.json') sawRoster = true;
    if (name === 'assets/vendor/thumbs/index.json') sawThumbIndex = true;
    if (name.startsWith('assets/vendor/avatars/') && name.endsWith('.json')) sawAllAvatars++;
    if (name.startsWith('assets/vendor/thumbs/') && /\.(webp|png|svg)$/.test(name)) {
      sawThumbs++;
      if (name.startsWith('assets/vendor/thumbs/aemeath.')) sawAemeathThumb = true;
    }
    cdOff += 46 + nameLen + extraLen + commentLen;
  }
  assert.ok(sawArsc, 'APK missing resources.arsc');
  assert.ok(sawDex, 'APK missing classes.dex');
  assert.ok(sawCommunityCore, 'APK missing assets/vendor/community-core.js');
  assert.ok(sawRoster, 'APK missing assets/vendor/roster.json');
  assert.ok(sawThumbIndex, 'APK missing assets/vendor/thumbs/index.json');
  assert.equal(sawAllAvatars, 23, `APK should bundle all 23 avatar packs, got ${sawAllAvatars}`);
  assert.equal(sawThumbs, 23, `APK should bundle all 23 thumbnails (webp/png/svg), got ${sawThumbs}`);
  assert.ok(sawAemeathThumb, 'APK missing aemeath thumbnail (svg+xml data URL)');

  const apksignerJar = findApkSignerJar();
  assert.ok(apksignerJar, 'apksigner.jar not found in Android SDK');
  const verifyOut = execFileSync(
    findJavaBin('java'),
    ['-jar', apksignerJar, 'verify', '--verbose', '--min-sdk-version', '21', apkPath],
    { stdio: 'pipe' },
  ).toString('utf8');
  assert.match(verifyOut, /Verified using v1 scheme \(JAR signing\): true/);
  assert.match(verifyOut, /Verified using v2 scheme \(APK Signature Scheme v2\): true/);
  assert.match(verifyOut, /Verified using v3 scheme \(APK Signature Scheme v3\): true/);
});
