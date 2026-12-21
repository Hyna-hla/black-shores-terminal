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
      if (url.includes('/redirect-303-head')) {
        return makeResponse({
          status: 303,
          headers: { location: 'https://api-takumi.mihoyo.com/ok-json' },
          url,
        });
      }
      if (url.includes('/redirect-cross-host-nte')) {
        return makeResponse({
          status: 302,
          headers: { location: 'https://yh.wanmei.com/ok-json' },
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

  // 303 redirect after HEAD preserves HEAD instead of rewriting to GET
  const before303Head = calls.length;
  const res303Head = await bridge.http.request('miyoushe', {
    url: 'https://api-takumi.mihoyo.com/redirect-303-head',
    method: 'HEAD',
    headers: { Cookie: 'stoken=OK', Authorization: 'Bearer OK' },
  });
  assert.equal(res303Head.status, 200);
  assert.equal(calls[before303Head + 1].url, 'https://api-takumi.mihoyo.com/ok-json');
  assert.equal(calls[before303Head + 1].init.method, 'HEAD');
  assert.equal(calls[before303Head + 1].init.body, undefined);

  // Allowlisted cross-host 302 redirect strips credential headers case-insensitively on hop 2
  const beforeCrossHost = calls.length;
  const resCrossHost = await bridge.http.request('nte', {
    url: 'https://bbs-api.tajiduo.com/redirect-cross-host-nte',
    method: 'GET',
    headers: {
      Cookie: 'tjd_sid=SECRET_COOKIE',
      Authorization: 'Bearer SECRET_AUTH',
      token: 'SECRET_TOKEN',
      cred: 'SECRET_CRED',
      sign: 'SECRET_SIGN',
      'X-Custom-Trace': 'keep-me',
    },
  });
  assert.equal(resCrossHost.status, 200);
  assert.equal(calls[beforeCrossHost].url, 'https://bbs-api.tajiduo.com/redirect-cross-host-nte');
  assert.equal(calls[beforeCrossHost + 1].url, 'https://yh.wanmei.com/ok-json');
  const hop1HeaderNames = Object.keys(calls[beforeCrossHost].init.headers).map((k) => k.toLowerCase());
  const hop2HeaderNames = Object.keys(calls[beforeCrossHost + 1].init.headers).map((k) => k.toLowerCase());
  for (const h of ['cookie', 'authorization', 'token', 'cred', 'sign']) {
    assert.ok(hop1HeaderNames.includes(h), `expected hop 1 to include ${h}`);
    assert.ok(!hop2HeaderNames.includes(h), `expected cross-host hop 2 to strip ${h}`);
  }
  assert.equal(calls[beforeCrossHost + 1].init.headers['X-Custom-Trace'], 'keep-me');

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
  assert.equal(verifyRes.completed, true);
  assert.equal(verifyRes.partition, partB);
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
            cookies: [{ name: 'kuro_token', value: 'TOP_SECRET_COOKIE' }],
            localStorage: { auth_token: 'TOP_SECRET_WEB_TOKEN' },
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
    'TOP_SECRET_WEB_TOKEN',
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
  assert.equal(verifyRes.ok, true);
  assert.equal(verifyRes.completed, true);
  assert.equal(verifyRes.partition, `persist:community-kurobbs-${accountId}`);
  assert.ok(verifyRes.community && Array.isArray(verifyRes.community.accounts));

  const resumeRes = await controller.handle('resumeAfterHumanVerify', { accountId });
  assert.equal(resumeRes.ok, true);

  const removed = await controller.handle('removeAccount', { accountId });
  assert.equal(removed.ok, true);
  assert.equal((await controller.handle('listAccounts')).accounts.length, 0);
  assert.equal(controller.bridge.vault.has('kurobbs', accountId), false);
  assert.ok(petEvents.length >= 2);
});

test('guest visits cannot authorize accounts, replace a prior login, or trigger sign-in tasks', async t => {
  let snapshot;
  const requests = [];
  const { createCommunityIpcController } = loadIpcModule();
  const controller = createCommunityIpcController({
    userDataDir: makeTempDir(t),
    safeStorage: createMockSafeStorage(),
    openWindow: async () => ({ completed: true, ...snapshot }),
    fetchImpl: async (url, init) => {
      requests.push({ url, token: init.headers.token });
      return makeResponse({ url, body: JSON.stringify({ code: 200, data: [{ roleId: '101', serverId: 'cn', roleName: '漂泊者' }] }) });
    },
  });
  for (const adapterId of ['miyoushe', 'skland', 'nte', 'kurobbs']) {
    const { account } = await controller.handle('addAccount', { adapterId });
    const guest = { cookies: [{ name: 'visitor', value: '1' }], localStorage: { userId: '10', platform: '3' } };
    snapshot = guest;
    const auth = await controller.handle('openAuth', account);
    assert.equal(auth.completed, false);
    assert.equal(auth.savedToVault, false);
    assert.equal(controller.bridge.vault.has(adapterId, account.accountId), false);
    if (adapterId !== 'kurobbs') continue;
    snapshot = { localStorage: { auth_token: '"browser-test"' } };
    const valid = await controller.handle('openAuth', account);
    assert.equal(valid.savedToVault, true);
    assert.match(valid.message, /漂泊者/);
    assert.ok(!JSON.stringify(valid).includes('browser-test'));
    const profile = valid.community.accounts.find(a => a.accountId === account.accountId);
    assert.equal(profile.roles[0].roleId, '101');
    assert.equal(profile.lastStatus, null);
    snapshot = guest;
    assert.equal((await controller.handle('openAuth', account)).completed, false);
    assert.equal(controller.bridge.vault.get(adapterId, account.accountId).localStorage.auth_token, '"browser-test"');
  }
  assert.deepEqual(requests, [{ url: 'https://api.kurobbs.com/user/role/findRoleList', token: 'browser-test' }]);
});

test('switching Kuro accounts replaces stale credentials and distinguishes empty, failed and expired role lookups', async t => {
  const { createCommunityIpcController } = loadIpcModule();
  const replies = [
    { code: 200, data: [{ roleId: '100', roleName: '原角色', serverId: 'cn' }] },
    { code: 200, data: [] },
    { code: 500 },
    { code: 401 },
  ];
  const tokens = [];
  const controller = createCommunityIpcController({
    userDataDir: makeTempDir(t),
    safeStorage: createMockSafeStorage(),
    openWindow: async () => ({
      completed: true,
      localStorage: tokens.length ? { token: 'new' } : { auth_token: 'old', userId: '10' },
    }),
    fetchImpl: async (url, init) => {
      tokens.push(init.headers.token);
      const data = replies.shift();
      return makeResponse({ url, status: data.code, body: JSON.stringify(data) });
    },
  });
  const { account } = await controller.handle('addAccount', { adapterId: 'kurobbs' });
  const login = () => controller.handle('openAuth', account);
  assert.match((await login()).message, /原角色/);
  const empty = await login();
  assert.match(empty.message, /未找到绑定/);
  assert.deepEqual(empty.community.accounts[0].roles, []);
  assert.deepEqual(controller.bridge.vault.get('kurobbs', account.accountId).localStorage, { token: 'new' });
  assert.match((await login()).message, /暂时无法读取/);
  const expired = await login();
  assert.equal(expired.completed, false);
  assert.equal(expired.community.accounts[0].lastStatus, 'NEEDS_LOGIN');
  assert.deepEqual(tokens, ['old', 'new', 'new', 'new']);
});

test('Skland login survives a restart, revalidates read-only and discards stale identity on sign-in', async t => {
  const { createCommunityIpcController } = loadIpcModule();
  const userDataDir = makeTempDir(t);
  const safeStorage = createMockSafeStorage();
  const profiles = [], requests = [];
  const start = () => createCommunityIpcController({
    userDataDir, safeStorage,
    openWindow: async ({ partition, resumeSite }) => {
      profiles.push({ partition, resumeSite });
      return { completed: true, localStorage: profiles.length === 1
        ? { cred: 'first', token: 'first' } : { SK_OAUTH_CRED_KEY: '"second"' } };
    },
    fetchImpl: async (url, init) => {
      const route = new URL(url).pathname.split('/').pop();
      requests.push(route);
      const answer = {
        grant: { status: 0, data: { code: 'mock-code' } },
        generate_cred_by_code: { code: 0, data: { cred: 'second', token: 'second' } },
        binding: { code: 0, data: { list: [{ appCode: 'arknights', bindingList: [
          { uid: init.headers.cred === 'first' ? '100' : '200', nickName: '测试角色' },
        ] }] } },
        attendance: { code: 0, data: {} },
      }[route];
      assert.ok(answer);
      return makeResponse({ url, status: 200, body: JSON.stringify(answer) });
    },
  });
  let host = start();
  const { account } = await host.handle('addAccount', {
    adapterId: 'skland', enableForumTasks: false, enableDailyNote: false,
  });
  assert.equal((await host.handle('openAuth', account)).completed, true);
  assert.deepEqual(requests, ['binding']);
  host = start();
  assert.equal(host.snapshot().accounts[0].hasCredential, true);
  assert.equal(host.snapshot().accounts[0].roles[0].uid, '100');
  assert.equal((await host.handle('confirm-login', account)).completed, true);
  assert.deepEqual(requests, ['binding', 'binding']);
  assert.equal((await host.handle('run-account', account)).result.status, 'SUCCESS');
  assert.equal((await host.handle('openAuth', account)).community.accounts[0].roles[0].uid, '200');
  assert.equal(profiles[0].partition, profiles[1].partition);
  assert.deepEqual(profiles.map(p => p.resumeSite), [false, true]);
  assert.deepEqual(requests.slice(2), ['attendance', 'grant', 'generate_cred_by_code', 'binding']);
  assert.equal((await start().handle('run-account', account)).result.status, 'SUCCESS');
});

test('Perfect World OAuth is navigation-only for the NTE login window', () => {
  const { attachNavigationGuards } = loadBridgeModule();
  const adapter = createAdapterRegistry().get('nte');
  const allowed = 'https://id.wanmei.com/oauth2/authorize';
  assert.throws(() => assertAllowedHost(adapter, allowed), HostNotAllowedError);
  for (const mode of ['auth', 'human-verify']) {
    const contents = new EventEmitter();
    contents.setWindowOpenHandler = () => {};
    attachNavigationGuards(contents, adapter, assertAllowedHost, mode);
    for (const url of [allowed, 'https://id.wanmei.com.evil.test/', 'https://id.wanmei.com:4433/', 'https://id@id.wanmei.com/']) {
      let blocked = false;
      contents.emit('will-redirect', { preventDefault() { blocked = true; } }, url);
      assert.equal(blocked, mode !== 'auth' || url !== allowed);
    }
  }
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

test('desktop captureAuthWindowCredentials captures cookiesByHost + allowlisted localStorage and IPC merges without clobbering', async (t) => {
  const { captureAuthWindowCredentials } = loadBridgeModule();
  const { createCommunityIpcController } = loadIpcModule();
  const adapter = createAdapterRegistry().get('nte');

  const fakeWebContents = {
    getURL: () => 'https://www.tajiduo.com/home',
    session: {
      cookies: {
        async get(filter) {
          if (filter.url === 'https://www.tajiduo.com/') {
            return [
              { name: 'tjd_sid', value: 'SID_1', domain: '.tajiduo.com', path: '/', secure: true, httpOnly: true },
              { name: 'evil_ck', value: 'NO', domain: '.evil.com', path: '/', secure: true, httpOnly: true },
            ];
          }
          if (filter.url === 'https://bbs-api.tajiduo.com/') {
            return [
              { name: 'tjd_sid', value: 'SID_1', domain: '.tajiduo.com', path: '/', secure: true, httpOnly: true },
              { name: 'api_ver', value: '2', domain: 'bbs-api.tajiduo.com', path: '/', secure: true, httpOnly: false },
            ];
          }
          return [];
        },
      },
    },
    async executeJavaScript() {
      return {
        TJD_TOKEN: 'tjd_tok_live',
        refreshToken: 'tjd_ref_live',
        unrelated_secret: 'must_be_filtered',
        kuro_token: '   ',
      };
    },
  };

  const captured = await captureAuthWindowCredentials({
    webContents: fakeWebContents,
    adapter,
    allowedHosts: [...adapter.allowedHosts],
    assertAllowedHost,
  });
  assert.equal(captured.cookiesByHost['www.tajiduo.com'], 'tjd_sid=SID_1');
  assert.equal(captured.cookiesByHost['bbs-api.tajiduo.com'], 'tjd_sid=SID_1; api_ver=2');
  assert.ok(!captured.cookies.some((c) => c.name === 'evil_ck'));
  assert.deepEqual(captured.localStorage, {
    TJD_TOKEN: 'tjd_tok_live',
    refreshToken: 'tjd_ref_live',
  });

  // Non-allowlisted current URL must NOT execute localStorage snapshot.
  let evalCalled = false;
  const blockedCaptured = await captureAuthWindowCredentials({
    webContents: {
      ...fakeWebContents,
      getURL: () => 'https://evil.example.com/',
      async executeJavaScript() {
        evalCalled = true;
        return { TJD_TOKEN: 'nope' };
      },
    },
    adapter,
    allowedHosts: [...adapter.allowedHosts],
    assertAllowedHost,
  });
  assert.equal(evalCalled, false);
  assert.deepEqual(blockedCaptured.localStorage, {});

  // IPC openAuth without successMatcher saves captured cookiesByHost + localStorage,
  // and subsequent openAuth / openHumanVerify merges without wiping existing localStorage tokens.
  const userDataDir = makeTempDir(t);
  let callIdx = 0;
  const controller = createCommunityIpcController({
    userDataDir,
    safeStorage: createMockSafeStorage(),
    fetchImpl: async url => {
      assert.ok(url.endsWith('/getGameRoles'));
      return makeResponse({ url, body: JSON.stringify({ code: 0, data: { roles: [{ uid: '101' }] } }) });
    },
    openWindow: async (opts) => {
      callIdx += 1;
      assert.equal(opts.successMatcher, undefined);
      if (opts.mode === 'auth' && callIdx === 1) {
        return {
          completed: true,
          cookies: [{ name: 'tjd_sid', value: 'SID_INITIAL', domain: '.tajiduo.com', path: '/' }],
          cookiesByHost: { 'www.tajiduo.com': 'tjd_sid=SID_INITIAL' },
          localStorage: { TJD_TOKEN: 'tjd_tok_keep', refreshToken: 'tjd_ref_keep' },
          capturedTokens: {},
        };
      }
      if (opts.mode === 'human-verify') {
        return {
          completed: true,
          cookies: [{ name: 'tjd_sid', value: 'SID_REFRESHED', domain: '.tajiduo.com', path: '/' }],
          cookiesByHost: { 'bbs-api.tajiduo.com': 'tjd_sid=SID_REFRESHED' },
          localStorage: {},
          capturedTokens: {},
        };
      }
      return {
        completed: true,
        cookies: [{ name: 'tjd_sid', value: 'SID_REAUTH', domain: '.tajiduo.com', path: '/' }],
        cookiesByHost: { 'yh.wanmei.com': 'wm_sid=WM_NEW' },
        localStorage: {},
        capturedTokens: {},
      };
    },
  });

  const added = await controller.handle('addAccount', { adapterId: 'nte', alias: '塔吉多主号', channel: 'official' });
  const accountId = added.account.accountId;

  const firstAuth = await controller.handle('openAuth', { accountId });
  assert.equal(firstAuth.ok, true);
  assert.equal(firstAuth.completed, true);
  assert.equal(firstAuth.savedToVault, true);

  const afterFirst = controller.bridge.vault.get('nte', accountId);
  assert.deepEqual(afterFirst.cookiesByHost, { 'www.tajiduo.com': 'tjd_sid=SID_INITIAL' });
  assert.deepEqual(afterFirst.localStorage, { TJD_TOKEN: 'tjd_tok_keep', refreshToken: 'tjd_ref_keep' });

  // Human verify refreshes cookies on bbs-api.tajiduo.com with empty localStorage -> must keep existing tokens & sibling host cookie.
  const verify = await controller.handle('openHumanVerify', { accountId });
  assert.equal(verify.ok, true);
  assert.equal(verify.completed, true);
  const afterVerify = controller.bridge.vault.get('nte', accountId);
  assert.equal(afterVerify.cookiesByHost['www.tajiduo.com'], 'tjd_sid=SID_INITIAL');
  assert.equal(afterVerify.cookiesByHost['bbs-api.tajiduo.com'], 'tjd_sid=SID_REFRESHED');
  assert.deepEqual(afterVerify.localStorage, { TJD_TOKEN: 'tjd_tok_keep', refreshToken: 'tjd_ref_keep' });

  // Re-auth on another allowlisted host with empty localStorage -> must preserve TJD_TOKEN/refreshToken and prior host cookies.
  await controller.handle('openAuth', { accountId });
  const afterReauth = controller.bridge.vault.get('nte', accountId);
  assert.equal(afterReauth.cookiesByHost['www.tajiduo.com'], 'tjd_sid=SID_INITIAL');
  assert.equal(afterReauth.cookiesByHost['bbs-api.tajiduo.com'], 'tjd_sid=SID_REFRESHED');
  assert.equal(afterReauth.cookiesByHost['yh.wanmei.com'], 'wm_sid=WM_NEW');
  assert.deepEqual(afterReauth.localStorage, { TJD_TOKEN: 'tjd_tok_keep', refreshToken: 'tjd_ref_keep' });
});
