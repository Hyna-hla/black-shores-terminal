import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HostNotAllowedError,
  RUN_STATUS,
  assertAllowedHost,
  createAdapterRegistry,
} from '@omni-bot-pet/community-core';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const DESKTOP_SRC = path.join(REPO_ROOT, 'apps', 'desktop', 'src');
const require = createRequire(import.meta.url);

function createMockSafeStorage({ available = true } = {}) {
  const key = 0x5a;
  return {
    isEncryptionAvailable: () => available,
    encryptString(plain) {
      const buf = Buffer.from(String(plain), 'utf8');
      const out = Buffer.alloc(buf.length + 4);
      out.write('ENC1', 0, 'ascii');
      for (let i = 0; i < buf.length; i += 1) {
        out[i + 4] = buf[i] ^ key ^ (i & 0x1f);
      }
      return out;
    },
    decryptString(enc) {
      const buf = Buffer.isBuffer(enc) ? enc : Buffer.from(enc);
      assert.equal(buf.subarray(0, 4).toString('ascii'), 'ENC1', 'expected encrypted envelope');
      const out = Buffer.alloc(buf.length - 4);
      for (let i = 0; i < out.length; i += 1) {
        out[i] = buf[i + 4] ^ key ^ (i & 0x1f);
      }
      return out.toString('utf8');
    },
  };
}

function makeTempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-desktop-bridge-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function loadBridgeModule() {
  return require(path.join(DESKTOP_SRC, 'community-bridge.cjs'));
}

function loadIpcModule() {
  return require(path.join(DESKTOP_SRC, 'community-ipc.cjs'));
}

function makeResponse({ status = 200, headers = {}, body = '', url = '' }) {
  const hdrs = new Headers(headers);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: hdrs,
    url,
    text: async () => body,
  };
}

test('vault encrypts per (adapterId, accountId), isolates siblings, deletes cleanly, and blocks traversal', (t) => {
  const { createDesktopCommunityBridge } = loadBridgeModule();
  const userDataDir = makeTempDir(t);
  const safeStorage = createMockSafeStorage();
  const bridge = createDesktopCommunityBridge({ userDataDir, safeStorage });

  const secretA = { cookie: 'account_id=1001;cookie_token=tokA', stoken: 'v2_stoken_ALPHA' };
  const secretB = { cookie: 'account_id=2002;cookie_token=tokB', stoken: 'v2_stoken_BETA' };

  assert.equal(bridge.vault.has('miyoushe', 'acc-a'), false);
  assert.equal(bridge.vault.get('miyoushe', 'acc-a'), null);

  bridge.vault.set('miyoushe', 'acc-a', secretA);
  bridge.vault.set('miyoushe', 'acc-b', secretB);

  const fileA = path.join(userDataDir, 'community-vault', 'miyoushe__acc-a.enc');
  const fileB = path.join(userDataDir, 'community-vault', 'miyoushe__acc-b.enc');
  assert.ok(fs.existsSync(fileA), 'missing encrypted blob for acc-a');
  assert.ok(fs.existsSync(fileB), 'missing encrypted blob for acc-b');

  const rawDiskA = fs.readFileSync(fileA).toString('utf8');
  for (const plain of ['stoken', 'cookie', 'v2_stoken_ALPHA', 'tokA', '1001']) {
    assert.ok(!rawDiskA.includes(plain), `ciphertext leaked plaintext fragment: ${plain}`);
  }

  assert.equal(bridge.vault.has('miyoushe', 'acc-a'), true);
  assert.deepEqual(bridge.vault.get('miyoushe', 'acc-a'), secretA);
  assert.deepEqual(bridge.vault.get('miyoushe', 'acc-b'), secretB);

  bridge.vault.delete('miyoushe', 'acc-a');
  assert.equal(bridge.vault.has('miyoushe', 'acc-a'), false);
  assert.equal(bridge.vault.get('miyoushe', 'acc-a'), null);
  assert.deepEqual(bridge.vault.get('miyoushe', 'acc-b'), secretB);

  for (const badId of ['..', '../evil', 'a/b', 'a\\b', '.', '', 'bad\0id', 'foo/bar']) {
    assert.throws(() => bridge.vault.set('miyoushe', badId, secretA), /invalid|unsafe|traversal/i);
    assert.throws(() => bridge.vault.get(badId, 'acc-a'), /invalid|unsafe|traversal/i);
    assert.throws(() => bridge.vault.delete('miyoushe', badId), /invalid|unsafe|traversal/i);
    assert.throws(() => bridge.vault.has(badId, 'acc-a'), /invalid|unsafe|traversal/i);
  }
});

test('vault fails closed when safeStorage encryption is unavailable', (t) => {
  const { createDesktopCommunityBridge } = loadBridgeModule();
  const userDataDir = makeTempDir(t);
  const bridge = createDesktopCommunityBridge({
    userDataDir,
    safeStorage: createMockSafeStorage({ available: false }),
  });

  assert.throws(
    () => bridge.vault.set('kurobbs', 'acc-1', { token: 'secret-token' }),
    /safeStorage|encryption/i,
  );
  const vaultDir = path.join(userDataDir, 'community-vault');
  assert.equal(fs.existsSync(vaultDir), false);
});

test('http.request accepts both call signatures, enforces allowlist/HTTPS, and blocks redirect escapes without forwarding credentials', async (t) => {
  const { createDesktopCommunityBridge } = loadBridgeModule();
  const userDataDir = makeTempDir(t);
  const calls = [];
  const bridge = createDesktopCommunityBridge({
    userDataDir,
    safeStorage: createMockSafeStorage(),
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      if (url.includes('/ok-json')) {
        return makeResponse({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ retcode: 0, message: 'OK' }),
          url,
        });
      }
      if (url.includes('/redirect-evil')) {
        return makeResponse({
          status: 302,
          headers: { location: 'https://evil.example.com/steal' },
          url,
        });
      }
      if (url.includes('/redirect-proto-rel-evil')) {
        return makeResponse({
          status: 302,
          headers: { location: '//evil.example.com/steal' },
          url,
        });
      }
      if (url.includes('/redirect-http')) {
        return makeResponse({
          status: 301,
          headers: { location: 'http://api-takumi.mihoyo.com/downgrade' },
          url,
        });
      }
      if (url.includes('/redirect-relative-ok')) {
        return makeResponse({
          status: 302,
          headers: { location: '/ok-json' },
          url,
        });
      }
      if (url.includes('/redirect-303-post')) {
        return makeResponse({
          status: 303,
          headers: { location: 'https://bbs-api.miyoushe.com/ok-json' },
          url,
        });
      }
      if (url.includes('/redirect-loop')) {
        const hop = Number(new URL(url).searchParams.get('hop') || '0');
        return makeResponse({
          status: 302,
          headers: { location: `https://api-takumi.mihoyo.com/redirect-loop?hop=${hop + 1}` },
          url,
        });
      }
      return makeResponse({ status: 404, body: 'not found', url });
    },
  });

  // Signature 1: (adapterId, opts)
  const res1 = await bridge.http.request('miyoushe', {
    url: 'https://api-takumi.mihoyo.com/ok-json',
    method: 'GET',
    headers: { Cookie: 'stoken=abc' },
    accountId: 'acc-1',
  });
  assert.equal(res1.ok, true);
  assert.equal(res1.status, 200);
  assert.deepEqual(res1.json, { retcode: 0, message: 'OK' });
  assert.equal(calls[0].init.redirect, 'manual');

  // Signature 2: ({ adapterId, url, ... })
  const res2 = await bridge.http.request({
    adapterId: 'kurobbs',
    url: 'https://api.kurobbs.com/ok-json',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ping: 1 }),
  });
  assert.equal(res2.status, 200);
  assert.deepEqual(res2.json, { retcode: 0, message: 'OK' });

  // Non-allowlisted host & http:// & unknown adapter rejected BEFORE fetchImpl
  const countBeforeBlock = calls.length;
  await assert.rejects(
    () => bridge.http.request('miyoushe', { url: 'https://evil.example.com/x' }),
    (err) => err instanceof HostNotAllowedError || err.code === 'HOST_NOT_ALLOWED',
  );
  await assert.rejects(
    () => bridge.http.request('miyoushe', { url: 'http://api-takumi.mihoyo.com/ok-json' }),
    (err) => err instanceof HostNotAllowedError || err.code === 'HOST_NOT_ALLOWED',
  );
  await assert.rejects(
    () => bridge.http.request('unknown-adapter', { url: 'https://api-takumi.mihoyo.com/ok-json' }),
    (err) => err instanceof HostNotAllowedError || err.code === 'HOST_NOT_ALLOWED',
  );
  assert.equal(calls.length, countBeforeBlock);

  // Review Focus #2: 302 redirect to unlisted host must throw and NEVER call evil host
  await assert.rejects(
    () =>
      bridge.http.request('miyoushe', {
        url: 'https://api-takumi.mihoyo.com/redirect-evil',
        headers: { Cookie: 'stoken=SECRET', Authorization: 'Bearer TOPSECRET' },
      }),
    (err) => err instanceof HostNotAllowedError || err.code === 'HOST_NOT_ALLOWED',
  );
  assert.ok(
    !calls.some((c) => c.url.includes('evil.example.com')),
    'must never forward request or credentials to unlisted redirect target',
  );

  // Protocol-relative 302 redirect to unlisted host must also throw without following
  await assert.rejects(
    () =>
      bridge.http.request('miyoushe', {
        url: 'https://api-takumi.mihoyo.com/redirect-proto-rel-evil',
        headers: { Cookie: 'stoken=SECRET' },
      }),
    (err) => err instanceof HostNotAllowedError || err.code === 'HOST_NOT_ALLOWED',
  );
  assert.ok(
    !calls.some((c) => c.url.includes('evil.example.com')),
    'must never follow protocol-relative redirect to unlisted host',
  );

  // 301 downgrade to http:// must also throw without following
  await assert.rejects(
    () =>
      bridge.http.request('miyoushe', {
        url: 'https://api-takumi.mihoyo.com/redirect-http',
        headers: { Cookie: 'stoken=SECRET' },
      }),
    (err) => err instanceof HostNotAllowedError || err.code === 'HOST_NOT_ALLOWED',
  );
  assert.ok(
    !calls.some((c) => c.url.startsWith('http://')),
    'must never follow redirect downgraded to http://',
  );

  // Valid relative same-allowlist 302 follows cleanly
  const relRes = await bridge.http.request('miyoushe', {
    url: 'https://api-takumi.mihoyo.com/redirect-relative-ok',
    headers: { Cookie: 'stoken=OK' },
  });
  assert.equal(relRes.status, 200);
  assert.deepEqual(relRes.json, { retcode: 0, message: 'OK' });

  // Valid cross-host same-allowlist 303 switches POST to GET and drops body
  const before303 = calls.length;
  const res303 = await bridge.http.request('miyoushe', {
    url: 'https://api-takumi.mihoyo.com/redirect-303-post',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"a":1}',
  });
  assert.equal(res303.status, 200);
  assert.equal(calls[before303 + 1].url, 'https://bbs-api.miyoushe.com/ok-json');
  assert.equal(calls[before303 + 1].init.method, 'GET');
  assert.equal(calls[before303 + 1].init.body, undefined);

  // Redirect loop capped at <= 3 hops
  const beforeLoop = calls.length;
  await assert.rejects(
    () => bridge.http.request('miyoushe', { url: 'https://api-takumi.mihoyo.com/redirect-loop?hop=0' }),
    /redirect/i,
  );
  assert.ok(calls.length - beforeLoop <= 4, `redirect hop cap exceeded: ${calls.length - beforeLoop} requests`);
});

test('interactiveWebView isolates partitions per account and enforces allowlist before openWindow', async (t) => {
  const { createDesktopCommunityBridge } = loadBridgeModule();
  const userDataDir = makeTempDir(t);
  const opened = [];
  const bridge = createDesktopCommunityBridge({
    userDataDir,
    safeStorage: createMockSafeStorage(),
    openWindow: async (opts) => {
      opened.push(opts);
      return opts.mode === 'auth'
        ? {
            completed: true,
            cookies: [{ name: 'stoken', value: 's1' }],
            localStorage: { uid: '123' },
            capturedTokens: { stoken: 's1' },
          }
        : { completed: true };
    },
  });

  const partA = bridge.interactiveWebView.partitionFor('miyoushe', 'acc-a');
  const partB = bridge.interactiveWebView.partitionFor('miyoushe', 'acc-b');
  assert.notEqual(partA, partB);
  assert.equal(partA, 'persist:community-miyoushe-acc-a');
  assert.equal(partB, 'persist:community-miyoushe-acc-b');
  assert.throws(() => bridge.interactiveWebView.partitionFor('miyoushe', '../escape'));

  const authRes = await bridge.interactiveWebView.openAuth({
    adapterId: 'miyoushe',
    accountId: 'acc-a',
    url: 'https://www.miyoushe.com/',
    successMatcher: () => true,
  });
  assert.equal(authRes.completed, true);
  assert.equal(authRes.partition, partA);
  assert.equal(opened[0].partition, partA);
  assert.equal(opened[0].url, 'https://www.miyoushe.com/');
  assert.deepEqual(opened[0].webPreferences, {
    partition: partA,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
  });

  const verifyRes = await bridge.interactiveWebView.openHumanVerify({
    adapterId: 'miyoushe',
    accountId: 'acc-b',
    url: 'https://act.mihoyo.com/bbs/event/signin/hk4e/index.html',
  });
  assert.deepEqual(verifyRes, { completed: true, partition: partB });
  assert.equal(opened[1].partition, partB);

  const countBefore = opened.length;
  await assert.rejects(
    () =>
      bridge.interactiveWebView.openAuth({
        adapterId: 'miyoushe',
        accountId: 'acc-a',
        url: 'https://evil.example.com/phish',
      }),
    (err) => err instanceof HostNotAllowedError || err.code === 'HOST_NOT_ALLOWED',
  );
  await assert.rejects(
    () =>
      bridge.interactiveWebView.openHumanVerify({
        adapterId: 'miyoushe',
        accountId: 'acc-a',
        url: 'http://www.miyoushe.com/',
      }),
    (err) => err instanceof HostNotAllowedError || err.code === 'HOST_NOT_ALLOWED',
  );
  assert.equal(opened.length, countBefore);
});

test('community-ipc persists sanitized state in community-state.json and routes all Phase 2 actions', async (t) => {
  const { createCommunityIpcController } = loadIpcModule();
  const userDataDir = makeTempDir(t);
  const safeStorage = createMockSafeStorage();
  const petEvents = [];

  const registry = createAdapterRegistry({
    kurobbs: {
      async runGameCheckins(bridge) {
        const res = await bridge.http.request({
          url: 'https://api.kurobbs.com/gamer/signIn',
          method: 'POST',
        });
        return res.ok ? { status: RUN_STATUS.SUCCESS } : { status: RUN_STATUS.FAILED };
      },
      async runForumTasks() {
        return { status: RUN_STATUS.SUCCESS };
      },
      async fetchDailyNotes(_bridge, account) {
        return [
          {
            accountId: account.accountId,
            gameId: 'wuwa',
            uid: '10086',
            nickname: '漂泊者',
            stamina: { label: '结晶波片', current: 225, max: 240, recoverySecPerPt: 360, fullAtIso: null },
            dailies: { label: '活跃度', current: 100, max: 100 },
            extras: [],
            fetchedAt: '2026-12-20T08:00:00.000Z',
            source: 'api',
          },
        ];
      },
    },
  });

  const controller = createCommunityIpcController({
    userDataDir,
    safeStorage,
    registry,
    clock: () => Date.parse('2026-12-20T08:00:00.000Z'),
    fetchImpl: async (url) => makeResponse({ status: 200, body: '{"code":200}', url }),
    openWindow: async (opts) =>
      opts.mode === 'auth'
        ? {
            completed: true,
            cookies: [{ name: 'stoken_v2', value: 'TOP_SECRET_COOKIE' }],
            capturedTokens: { stoken_v2: 'TOP_SECRET_STOKEN', cookie_token: 'TOP_SECRET_CTOKEN' },
          }
        : { completed: true },
    onPetStateChange: (notify) => petEvents.push(notify),
  });

  const added = await controller.handle('addAccount', {
    adapterId: 'kurobbs',
    alias: '鸣潮主号',
    channel: 'official',
    cookie: 'SHOULD_NOT_PERSIST=1',
    stoken_v2: 'NEVER_IN_STATE_JSON',
  });
  assert.equal(added.ok, true);
  const accountId = added.account.accountId;

  const list = await controller.handle('listAccounts');
  assert.equal(list.accounts.length, 1);
  assert.equal(list.accounts[0].accountId, accountId);

  // Auth with mismatched adapterId for an existing accountId must be rejected cleanly
  await assert.rejects(
    () =>
      controller.handle('openAuth', {
        adapterId: 'miyoushe',
        accountId,
        url: 'https://www.miyoushe.com/',
      }),
    /mismatch/i,
  );
  assert.equal(controller.bridge.vault.has('miyoushe', accountId), false);

  // Auth omitting adapterId derives it from account record
  const auth = await controller.handle('openAuth', {
    accountId,
    url: 'https://www.kurobbs.com/',
  });
  assert.equal(auth.ok, true);
  assert.equal(auth.completed, true);
  assert.equal(auth.partition, `persist:community-kurobbs-${accountId}`);
  assert.equal(auth.cookies, undefined);
  assert.equal(auth.capturedTokens, undefined);
  assert.equal(controller.bridge.vault.has('kurobbs', accountId), true);

  const runAllRes = await controller.handle('runAll');
  assert.equal(runAllRes.ok, true);
  assert.equal(runAllRes.result.summary.succeeded, 1);

  const noteRes = await controller.handle('saveManualNote', {
    accountId,
    gameId: 'genshin',
    current: 190,
  });
  assert.equal(noteRes.ok, true);

  const notifyRes = await controller.handle('getPetNotificationState', {
    nowMs: Date.parse('2026-12-20T08:00:00.000Z'),
  });
  assert.equal(notifyRes.ok, true);
  assert.ok(notifyRes.notification.nearCapGames.length >= 1);
  assert.equal(notifyRes.notification.shouldCelebrate, true);

  const stateFile = path.join(userDataDir, 'community-state.json');
  assert.ok(fs.existsSync(stateFile), 'expected community-state.json to be written');
  const rawState = fs.readFileSync(stateFile, 'utf8');
  for (const forbidden of [
    'SHOULD_NOT_PERSIST',
    'NEVER_IN_STATE_JSON',
    'TOP_SECRET_COOKIE',
    'TOP_SECRET_STOKEN',
    'TOP_SECRET_CTOKEN',
    '"stoken_v2"',
    '"cookie_token"',
    '"cookie"',
  ]) {
    assert.ok(!rawState.includes(forbidden), `community-state.json leaked secret: ${forbidden}`);
  }

  const refreshRes = await controller.handle('refreshDailyNotes');
  assert.equal(refreshRes.ok, true);

  const snapRes = await controller.handle('getSnapshot');
  assert.equal(snapRes.ok, true);
  assert.equal(snapRes.community.accounts.length, 1);

  // openHumanVerify also rejects mismatched adapterId
  await assert.rejects(
    () =>
      controller.handle('openHumanVerify', {
        adapterId: 'miyoushe',
        accountId,
        url: 'https://www.miyoushe.com/',
      }),
    /mismatch/i,
  );

  const verifyRes = await controller.handle('openHumanVerify', {
    adapterId: 'kurobbs',
    accountId,
    url: 'https://www.kurobbs.com/',
  });
  assert.deepEqual(verifyRes, {
    ok: true,
    completed: true,
    partition: `persist:community-kurobbs-${accountId}`,
  });

  const resumeRes = await controller.handle('resumeAfterHumanVerify', { accountId });
  assert.equal(resumeRes.ok, true);

  const removed = await controller.handle('removeAccount', { accountId });
  assert.equal(removed.ok, true);
  assert.equal((await controller.handle('listAccounts')).accounts.length, 0);
  assert.equal(controller.bridge.vault.has('kurobbs', accountId), false);
  assert.ok(petEvents.length >= 2);
});

test('extractAllowedCookies queries per allowedHost, accepts parent-domain cookies, rejects .evil.com/.com, and deduplicates', async () => {
  const { extractAllowedCookies } = loadBridgeModule();
  const queries = [];
  const parentCookie = { name: 'stoken', value: 's1', domain: '.mihoyo.com', path: '/', secure: true, httpOnly: true };
  const exactCookie = { name: 'device', value: 'd1', domain: 'api-takumi.mihoyo.com', path: '/', secure: true, httpOnly: false };
  const evilCookie = { name: 'bad', value: 'x', domain: '.evil.com', path: '/', secure: true, httpOnly: true };
  const tldCookie = { name: 'tld', value: 'y', domain: '.com', path: '/', secure: true, httpOnly: true };
  const miyousheCookie = { name: 'ltoken', value: 'l1', domain: '.miyoushe.com', path: '/', secure: true, httpOnly: true };

  const browserSession = {
    cookies: {
      async get(filter) {
        queries.push(filter);
        // Intentionally return parent, exact, evil, and .com entries to verify RFC 6265 + defense-in-depth filtering.
        if (filter.url === 'https://api-takumi.mihoyo.com/' || filter.url === 'https://passport-api.mihoyo.com/') {
          return [parentCookie, exactCookie, evilCookie, tldCookie];
        }
        if (filter.url === 'https://www.miyoushe.com/') {
          return [miyousheCookie, evilCookie, tldCookie];
        }
        return [];
      },
    },
  };

  const cookies = await extractAllowedCookies(browserSession, [
    'api-takumi.mihoyo.com',
    'passport-api.mihoyo.com',
    'www.miyoushe.com',
    'api-takumi.mihoyo.com',
  ]);

  assert.deepEqual(
    queries.map((q) => q.url),
    [
      'https://api-takumi.mihoyo.com/',
      'https://passport-api.mihoyo.com/',
      'https://www.miyoushe.com/',
    ],
  );
  assert.deepEqual(
    cookies.map((c) => `${c.name}@${c.domain}`),
    ['stoken@.mihoyo.com', 'device@api-takumi.mihoyo.com', 'ltoken@.miyoushe.com'],
  );
});

test('attachNavigationGuards blocks non-allowlisted and non-HTTPS URLs on both will-navigate and will-redirect', () => {
  const { attachNavigationGuards } = loadBridgeModule();
  const adapter = createAdapterRegistry().get('miyoushe');
  const webContents = new EventEmitter();
  let windowOpenHandler = null;
  webContents.setWindowOpenHandler = (fn) => {
    windowOpenHandler = fn;
  };

  attachNavigationGuards(webContents, adapter, assertAllowedHost);

  assert.deepEqual(windowOpenHandler(), { action: 'deny' });

  for (const eventName of ['will-navigate', 'will-redirect']) {
    const allowedEv = { prevented: false, preventDefault() { this.prevented = true; } };
    webContents.emit(eventName, allowedEv, 'https://bbs-api.miyoushe.com/apihub/wapi');
    assert.equal(allowedEv.prevented, false, `${eventName} should allow host in allowlist`);

    const evilEv = { prevented: false, preventDefault() { this.prevented = true; } };
    webContents.emit(eventName, evilEv, 'https://evil.example.com/phish');
    assert.equal(evilEv.prevented, true, `${eventName} must block unlisted host`);

    const httpEv = { prevented: false, preventDefault() { this.prevented = true; } };
    webContents.emit(eventName, httpEv, 'http://www.miyoushe.com/');
    assert.equal(httpEv.prevented, true, `${eventName} must block non-HTTPS URL`);
  }
});

test('pet preload exposes zero community credential or network APIs while settings-preload exposes communityAPI', () => {
  const petPreloadSrc = fs.readFileSync(path.join(DESKTOP_SRC, 'preload.cjs'), 'utf8');
  for (const forbidden of [
    'community',
    'vault',
    'safeStorage',
    'openAuth',
    'openHumanVerify',
    'stoken',
    'cookie',
    'fetch(',
    'XMLHttpRequest',
  ]) {
    assert.ok(!petPreloadSrc.toLowerCase().includes(forbidden.toLowerCase()), `preload.cjs must not reference ${forbidden}`);
  }

  const settingsPreloadSrc = fs.readFileSync(path.join(DESKTOP_SRC, 'settings-preload.cjs'), 'utf8');
  assert.ok(settingsPreloadSrc.includes("exposeInMainWorld('communityAPI'"), 'settings-preload.cjs must expose communityAPI');
  assert.ok(settingsPreloadSrc.includes("exposeInMainWorld('settingsAPI'"), 'settings-preload.cjs must keep settingsAPI');

  const mainSrc = fs.readFileSync(path.join(DESKTOP_SRC, 'main.cjs'), 'utf8');
  assert.ok(mainSrc.includes('installPureLocalNetworkGuard'), 'main.cjs must keep installPureLocalNetworkGuard');
  assert.ok(mainSrc.includes('isStrictlyLocalPetUrl'), 'main.cjs must keep isStrictlyLocalPetUrl');
  assert.ok(mainSrc.includes('createCommunityIpcController'), 'main.cjs must wire createCommunityIpcController');
  assert.ok(mainSrc.includes("'community:run-all'"), 'main.cjs must wire community:* IPC handlers');
});
