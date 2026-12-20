import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ADAPTERS } from '@omni-bot-pet/community-core';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const ANDROID_ROOT = path.join(REPO_ROOT, 'apps', 'android');
const JAVA_ROOT = path.join(ANDROID_ROOT, 'java', 'com', 'omnibotpet', 'app');
const COMMUNITY_JAVA = path.join(JAVA_ROOT, 'community');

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

test('CommunityBridgeTest passes on desktop JDK (real AES-GCM, redirect blocking, CookieManager hygiene, PetUrlGuard)', (t) => {
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-android-bridge-jtest-'));
  t.after(() => fs.rmSync(tmpOut, { recursive: true, force: true }));

  const javac = findJavaBin('javac');
  const java = findJavaBin('java');

  const sources = [
    path.join(JAVA_ROOT, 'PetUrlGuard.java'),
    path.join(COMMUNITY_JAVA, 'CredentialVault.java'),
    path.join(COMMUNITY_JAVA, 'CommunityHttpBridge.java'),
    path.join(COMMUNITY_JAVA, 'AuthSessionFlow.java'),
    path.join(ANDROID_ROOT, 'test', 'CommunityBridgeTest.java'),
  ];

  execFileSync(
    javac,
    ['-encoding', 'UTF-8', '--release', '8', '-d', tmpOut, ...sources],
    { stdio: 'pipe' },
  );

  const out = execFileSync(
    java,
    ['-cp', tmpOut, 'com.omnibotpet.app.community.CommunityBridgeTest'],
    { stdio: 'pipe' },
  ).toString('utf8');

  assert.match(out, /Community bridge checks passed:/);
});

test('AndroidManifest.xml satisfies Phase 2 security contract (INTERNET, allowBackup=false, CommunityAuthActivity exported=false)', () => {
  const manifest = fs.readFileSync(path.join(ANDROID_ROOT, 'AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /android\.permission\.INTERNET/, 'Phase 2 manifest must declare INTERNET for L3 bridge');
  assert.match(manifest, /android:allowBackup="false"/, 'manifest must disable cloud/adb backups for credentials');
  assert.ok(!manifest.includes('android:allowBackup="true"'), 'manifest must not leave allowBackup="true"');

  const authActivityMatch = manifest.match(/<activity[\s\S]*?CommunityAuthActivity[\s\S]*?\/>/);
  assert.ok(authActivityMatch, 'CommunityAuthActivity must be registered in AndroidManifest.xml');
  assert.match(authActivityMatch[0], /android:exported="false"/, 'CommunityAuthActivity must set android:exported="false"');
});

test('Pet WebViews keep strict 403 LocalOnlyWebViewClient firewall and never attach OmniCommunityBridge to overlay', () => {
  const clientJava = fs.readFileSync(path.join(JAVA_ROOT, 'LocalOnlyWebViewClient.java'), 'utf8');
  assert.match(clientJava, /shouldInterceptRequest/, 'LocalOnlyWebViewClient must intercept subresource requests');
  assert.match(clientJava, /403/, 'LocalOnlyWebViewClient must return HTTP 403 for non-local URLs');
  assert.match(clientJava, /new byte\[0\]/, 'LocalOnlyWebViewClient must return an empty 403 response body');
  assert.match(clientJava, /shouldOverrideUrlLoading/, 'LocalOnlyWebViewClient must block top-level non-local navigation');

  const mainJava = fs.readFileSync(path.join(JAVA_ROOT, 'MainActivity.java'), 'utf8');
  assert.match(mainJava, /setWebViewClient\(new LocalOnlyWebViewClient\(\)\)/, 'MainActivity must enforce LocalOnlyWebViewClient');
  assert.match(mainJava, /OmniCommunityBridge/, 'MainActivity must wire CommunityEngineHost as OmniCommunityBridge');

  const floatJava = fs.readFileSync(path.join(JAVA_ROOT, 'FloatingPetService.java'), 'utf8');
  assert.match(floatJava, /new LocalOnlyWebViewClient\(\)/, 'FloatingPetService must enforce LocalOnlyWebViewClient');
  assert.ok(!floatJava.includes('OmniCommunityBridge'), 'FloatingPetService overlay must never expose OmniCommunityBridge');
});

test('Android community bridge exposes OmniCommunityBridge contract and matches community-core allowedHosts', () => {
  const hostJava = fs.readFileSync(path.join(COMMUNITY_JAVA, 'CommunityEngineHost.java'), 'utf8');
  for (const method of ['vaultHas', 'vaultSet', 'vaultDelete', 'httpRequest', 'openAuth', 'openHumanVerify', 'getBridgeInfo']) {
    assert.match(hostJava, new RegExp(`@JavascriptInterface[\\s\\S]{0,80}\\b${method}\\s*\\(`), `CommunityEngineHost missing @JavascriptInterface ${method}`);
  }
  assert.match(hostJava, /AndroidKeyStore/, 'CommunityEngineHost must back CredentialVault with AndroidKeyStore');
  assert.match(hostJava, /synchronized\s*\(KEY_LOCK\)/, 'CommunityEngineHost must synchronize AndroidKeyStore key creation');
  assert.match(hostJava, /ExecutorService/, 'CommunityEngineHost must execute network calls off the main thread');
  assert.ok(!hostJava.includes('WorkManager'), 'NG3: must not schedule WorkManager background daemons');

  const authJava = fs.readFileSync(path.join(COMMUNITY_JAVA, 'CommunityAuthActivity.java'), 'utf8');
  assert.match(authJava, /AuthSessionFlow/, 'CommunityAuthActivity must delegate cookie hygiene to AuthSessionFlow');
  assert.match(authJava, /CookieManager/, 'CommunityAuthActivity must manage Android CookieManager singleton');
  assert.match(authJava, /WebStorage/, 'CommunityAuthActivity must clear WebStorage between accounts');
  assert.match(authJava, /removeAllCookies/, 'CommunityAuthActivity must call removeAllCookies');
  assert.match(authJava, /ACTIVE_SESSION_ID/, 'CommunityAuthActivity must guard cookie clearing by active session ownership');
  assert.match(authJava, /VAULT_EXECUTOR/, 'CommunityAuthActivity must run Keystore/vault IO off the UI thread');

  const httpJava = fs.readFileSync(path.join(COMMUNITY_JAVA, 'CommunityHttpBridge.java'), 'utf8');
  assert.match(httpJava, /setInstanceFollowRedirects\(false\)/, 'CommunityHttpBridge must disable automatic redirects');
  assert.match(httpJava, /15000/, 'CommunityHttpBridge must configure 15000ms timeout');

  // Verify every default adapter host in packages/community-core is mirrored in CommunityHttpBridge.java
  for (const adapter of DEFAULT_ADAPTERS) {
    assert.ok(httpJava.includes(`"${adapter.id}"`), `CommunityHttpBridge missing adapter id: ${adapter.id}`);
    for (const host of adapter.allowedHosts) {
      assert.ok(httpJava.includes(`"${host}"`), `CommunityHttpBridge missing allowedHost ${host} for ${adapter.id}`);
    }
  }
});
