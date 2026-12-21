import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ADAPTER_REGISTRY,
  RUN_STATUS,
  createAccountStore,
  createAdapterRegistry,
  createCommunityOrchestrator,
  createSklandAdapter,
  createSklandSignHeaders,
  projectDailyNote,
} from '../packages/community-core/src/index.mjs';
import { buildCommunityCoreBundle } from '../tools/lib/bundle-community-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function makeJsonResponse(payload, status = 200) {
  const text = JSON.stringify(payload);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { 'content-type': 'application/json' },
    text,
    json: payload,
  };
}

function makeVaultBridge(
  initialSecrets = {},
  handler = async () => makeJsonResponse({ code: 0, message: 'OK', data: {} }),
) {
  const vaultMap = new Map(Object.entries(initialSecrets));
  const requests = [];
  const authCalls = [];
  const vaultSetCalls = [];

  const bridge = {
    vault: {
      has(adapterId, accountId) {
        return vaultMap.has(`${adapterId}:${accountId}`);
      },
      get(adapterId, accountId) {
        return vaultMap.get(`${adapterId}:${accountId}`) ?? null;
      },
      set(adapterId, accountId, value) {
        vaultSetCalls.push({ adapterId, accountId, value });
        vaultMap.set(`${adapterId}:${accountId}`, value);
      },
      delete(adapterId, accountId) {
        return vaultMap.delete(`${adapterId}:${accountId}`);
      },
    },
    http: {
      async request(req) {
        requests.push(req);
        return handler(req, requests.length);
      },
    },
    interactiveWebView: {
      async openAuth(payload) {
        authCalls.push(payload);
        return {
          completed: true,
          partition: `persist:community-${payload.adapterId}-${payload.accountId}`,
          localStorage: {
            SK_OAUTH_CRED_KEY: 'hg_oauth_secret_captured',
          },
          cookies: [{ name: 'SK_OAUTH_CRED_KEY', value: 'hg_cookie_secret', domain: '.skland.com' }],
        };
      },
    },
  };

  return { bridge, requests, authCalls, vaultSetCalls, vaultMap };
}

function makeBindingPayload({ includeBilibili = true, includeEndfield = true } = {}) {
  const list = [
    {
      appCode: 'arknights',
      bindingList: [
        {
          uid: '100200300',
          nickName: '官服博士',
          channelMasterId: '1',
          channelName: '官服',
          gameId: 1,
          isOfficial: true,
          isDefault: true,
        },
        ...(includeBilibili
          ? [
              {
                uid: '400500600',
                nickName: 'B服博士',
                channelMasterId: '2',
                channelName: 'Bilibili服',
                gameId: 1,
                isOfficial: false,
                isDefault: false,
              },
            ]
          : []),
      ],
    },
  ];
  if (includeEndfield) {
    list.push({
      appCode: 'endfield',
      bindingList: [
        {
          uid: 'ef_bind_01',
          channelMasterId: '1',
          channelName: '官服',
          gameId: 3,
          roles: [
            {
              roleId: '900800700',
              serverId: '1',
              nickname: '管理员',
              level: 40,
            },
          ],
        },
      ],
    });
  }
  return { code: 0, message: 'OK', data: { list } };
}

function makeArknightsInfoPayload(overrides = {}) {
  return {
    code: 0,
    message: 'OK',
    data: {
      status: {
        name: '官服博士',
        uid: '100200300',
        level: 120,
        ap: {
          current: 95,
          max: 135,
          lastApAddTime: 1797753600,
          completeRecoveryTime: 1797768000, // 40 * 360 = 14400s after 1797753600
        },
      },
      routine: {
        daily: { current: 8, total: 10 },
        weekly: { current: 4, total: 6 },
      },
      campaign: {
        reward: { current: 1200, total: 1800 },
      },
      building: {
        labor: { value: 165, maxValue: 200 },
        tiredChars: [{ charId: 'char_002_amiya' }, { charId: 'char_003_kalts' }],
      },
      recruit: [
        { state: 3, finishTs: 1797750000 },
        { state: 2, finishTs: 1797770000 },
        { state: 3, finishTs: 1797751000 },
      ],
      ...overrides,
    },
  };
}

function makeEndfieldDetailPayload(overrides = {}) {
  return {
    code: 0,
    message: 'OK',
    data: {
      detail: {
        base: {
          name: '管理员',
          roleId: '900800700',
          serverName: '官服',
          level: 40,
        },
        dungeon: {
          curStamina: '180',
          maxStamina: '240',
          maxTs: '1797775200', // 60 * 360 = 21600s after 1797753600
        },
        dailyMission: {
          dailyActivation: 80,
          maxDailyActivation: 100,
        },
        weeklyBosses: {
          remaining: 2,
          max: 3,
        },
        bpSystem: {
          curLevel: 32,
          maxLevel: 60,
        },
        ...overrides,
      },
    },
  };
}

test('createSklandSignHeaders matches node:crypto md5(hmac_sha256) deterministically and validates inputs', () => {
  const token = 'skland_sign_token_abc123';
  const cred = 'skland_cred_xyz789';
  const pathStr = '/api/v1/game/player/info';
  const query = 'uid=100200300';
  const timestamp = 1797753600.9; // must floor to integer seconds

  const headers = createSklandSignHeaders({
    path: pathStr,
    queryOrBody: query,
    token,
    cred,
    timestamp,
    platform: '3',
    vName: '1.0.0',
    dId: 'device-01',
  });

  const ts = '1797753600';
  const headerJson = JSON.stringify({
    platform: '3',
    timestamp: ts,
    dId: 'device-01',
    vName: '1.0.0',
  });
  const payload = `${pathStr}${query}${ts}${headerJson}`;
  const expectedHmac = crypto.createHmac('sha256', token).update(payload, 'utf8').digest('hex');
  const expectedSign = crypto.createHash('md5').update(expectedHmac, 'utf8').digest('hex');

  assert.deepEqual(headers, {
    platform: '3',
    timestamp: ts,
    dId: 'device-01',
    vName: '1.0.0',
    sign: expectedSign,
    cred,
  });

  // Deterministic across repeated calls
  const headers2 = createSklandSignHeaders({
    path: pathStr,
    queryOrBody: query,
    token,
    cred,
    timestamp: 1797753600,
    platform: '3',
    vName: '1.0.0',
    dId: 'device-01',
  });
  assert.deepEqual(headers2, headers);

  // Omits cred when empty
  const noCred = createSklandSignHeaders({
    path: '/api/v1/game/attendance',
    queryOrBody: JSON.stringify({ gameId: 1, uid: '100200300' }),
    token,
    timestamp: 1797753600,
  });
  assert.equal('cred' in noCred, false);
  assert.equal(noCred.platform, '3');
  assert.equal(noCred.vName, '1.0.0');
  assert.equal(noCred.dId, '');

  // Invalid inputs throw TypeError
  assert.throws(() => createSklandSignHeaders({ path: '', token }), TypeError);
  assert.throws(() => createSklandSignHeaders({ path: '/api/v1/test', token: '' }), TypeError);
  assert.throws(() => createSklandSignHeaders({ path: '/api/v1/test', token: '   ' }), TypeError);
  assert.throws(() => createSklandSignHeaders({ token }), TypeError);
  assert.throws(() => createSklandSignHeaders({ path: '/api/v1/test' }), TypeError);
});

test('hgToken exchange, vault persistence, missing vault NEEDS_LOGIN, and loginByQrOrWebView cookie guards', async () => {
  const account = {
    accountId: 'acc-skland-auth',
    adapterId: 'skland',
    channel: 'official',
    enabledGames: ['arknights', 'endfield'],
  };

  // 1) Missing vault -> NEEDS_LOGIN with 0 HTTP requests
  const empty = makeVaultBridge();
  const adapter = createSklandAdapter({ clock: () => 1797753600 * 1000 });

  assert.equal((await adapter.inspectAccount(empty.bridge, account)).status, RUN_STATUS.NEEDS_LOGIN);
  assert.equal((await adapter.runGameCheckins(empty.bridge, account)).status, RUN_STATUS.NEEDS_LOGIN);
  assert.equal((await adapter.runForumTasks(empty.bridge, account)).status, RUN_STATUS.NEEDS_LOGIN);
  assert.equal((await adapter.fetchDailyNotes(empty.bridge, account)).status, RUN_STATUS.NEEDS_LOGIN);
  assert.equal(empty.requests.length, 0);

  // 2) Hypergryph pass hgToken -> oauth2/v2/grant -> generate_cred_by_code -> persists merged { cred, token }
  const exchangeBridge = makeVaultBridge(
    {
      'skland:acc-skland-auth': {
        hgToken: 'hg_super_secret_token',
        cookies: [{ name: 'keep', value: 'yes' }],
      },
    },
    async (req) => {
      if (req.url === 'https://as.hypergryph.com/user/oauth2/v2/grant') {
        const body = JSON.parse(req.body);
        assert.equal(body.appCode, '4ca99fa6b56cc2ba');
        assert.equal(body.token, 'hg_super_secret_token');
        assert.equal(body.type, 0);
        return makeJsonResponse({ status: 0, msg: 'OK', data: { code: 'oauth_code_123' } });
      }
      if (req.url === 'https://zonai.skland.com/api/v1/user/auth/generate_cred_by_code') {
        const body = JSON.parse(req.body);
        assert.equal(body.code, 'oauth_code_123');
        assert.equal(body.kind, 1);
        return makeJsonResponse({
          code: 0,
          message: 'OK',
          data: { cred: 'cred_exchanged_secret', token: 'tok_exchanged_secret' },
        });
      }
      if (req.url === 'https://zonai.skland.com/api/v1/game/player/binding') {
        assert.equal(req.headers.cred, 'cred_exchanged_secret');
        assert.ok(typeof req.headers.sign === 'string' && req.headers.sign.length === 32);
        return makeJsonResponse(makeBindingPayload({ includeBilibili: false, includeEndfield: false }));
      }
      throw new Error(`Unexpected URL: ${req.url}`);
    },
  );

  const inspectRes = await adapter.inspectAccount(exchangeBridge.bridge, account);
  assert.equal(inspectRes.status, RUN_STATUS.SUCCESS);
  assert.equal(inspectRes.roles.length, 1);
  assert.equal(JSON.stringify(inspectRes).includes('hg_super_secret_token'), false);
  assert.equal(JSON.stringify(inspectRes).includes('cred_exchanged_secret'), false);
  assert.equal(JSON.stringify(inspectRes).includes('tok_exchanged_secret'), false);

  const persisted = exchangeBridge.bridge.vault.get('skland', 'acc-skland-auth');
  assert.equal(persisted.cred, 'cred_exchanged_secret');
  assert.equal(persisted.token, 'tok_exchanged_secret');
  assert.equal(persisted.hgToken, 'hg_super_secret_token');
  assert.deepEqual(persisted.cookies, [{ name: 'keep', value: 'yes' }]);

  // 3) SK_OAUTH_CRED_KEY cookie shape also exchanges cleanly
  const cookieExchange = makeVaultBridge(
    {
      'skland:acc-cookie': {
        cookies: [{ name: 'SK_OAUTH_CRED_KEY', value: 'hg_from_cookie' }],
      },
    },
    async (req) => {
      if (req.url === 'https://as.hypergryph.com/user/oauth2/v2/grant') {
        return makeJsonResponse({ status: 0, msg: 'OK', data: { code: 'c2' } });
      }
      if (req.url === 'https://zonai.skland.com/api/v1/user/auth/generate_cred_by_code') {
        return makeJsonResponse({
          code: 0,
          message: 'OK',
          data: { cred: 'cred_c2', token: 'tok_c2' },
        });
      }
      return makeJsonResponse(makeBindingPayload({ includeBilibili: false, includeEndfield: false }));
    },
  );
  const cookieRes = await adapter.inspectAccount(cookieExchange.bridge, {
    accountId: 'acc-cookie',
    adapterId: 'skland',
  });
  assert.equal(cookieRes.status, RUN_STATUS.SUCCESS);

  // 4) Failed oauth exchange does not leak secrets
  const failExchange = makeVaultBridge(
    { 'skland:acc-bad-hg': { hgToken: 'hg_bad_secret' } },
    async () => makeJsonResponse({ status: 1, msg: 'invalid token hg_bad_secret' }, 401),
  );
  const failExRes = await adapter.inspectAccount(failExchange.bridge, {
    accountId: 'acc-bad-hg',
    adapterId: 'skland',
  });
  assert.equal(failExRes.status, RUN_STATUS.NEEDS_LOGIN);
  assert.equal(JSON.stringify(failExRes).includes('hg_bad_secret'), false);

  // 5) loginByQrOrWebView: openAuth success persists without leaking secrets
  const loginRes = await adapter.loginByQrOrWebView(empty.bridge, account);
  assert.equal(loginRes.status, RUN_STATUS.SUCCESS);
  assert.equal(loginRes.completed, true);
  assert.equal(JSON.stringify(loginRes).includes('hg_oauth_secret_captured'), false);
  assert.equal(JSON.stringify(loginRes).includes('hg_cookie_secret'), false);
  assert.deepEqual(empty.authCalls, [
    {
      adapterId: 'skland',
      accountId: 'acc-skland-auth',
      url: 'https://www.skland.com/',
    },
  ]);

  // 5b) Empty cookies / cookiesByHost must NOT overwrite existing vault or call vault.set
  let setCount = 0;
  const existingRecord = { cred: 'c_keep', token: 't_keep', cookies: [{ name: 'a', value: 'b' }] };
  const preserveBridge = {
    vault: {
      get() { return existingRecord; },
      set() { setCount += 1; },
    },
    interactiveWebView: {
      async openAuth() {
        return { completed: true, cookies: [], cookiesByHost: {}, localStorage: {}, capturedTokens: {} };
      },
    },
  };
  const preserveRes = await adapter.loginByQrOrWebView(preserveBridge, {
    accountId: 'acc-preserve',
    adapterId: 'skland',
  });
  assert.equal(preserveRes.status, RUN_STATUS.SUCCESS);
  assert.equal(setCount, 0);
  assert.deepEqual(existingRecord.cookies, [{ name: 'a', value: 'b' }]);

  // 5c) Empty auth on empty vault -> NEEDS_LOGIN without calling vault.set
  let emptySetCount = 0;
  const emptyCaptureBridge = {
    vault: {
      get() { return null; },
      set() { emptySetCount += 1; },
    },
    interactiveWebView: {
      async openAuth() {
        return { completed: true, cookies: '', cookiesByHost: { 'www.skland.com': [] } };
      },
    },
  };
  const emptyCaptureRes = await adapter.loginByQrOrWebView(emptyCaptureBridge, {
    accountId: 'acc-empty-cap',
    adapterId: 'skland',
  });
  assert.equal(emptyCaptureRes.status, RUN_STATUS.NEEDS_LOGIN);
  assert.equal(emptySetCount, 0);

  // 5d) Missing openAuth -> DEGRADED_WEBVIEW
  const noOpenAuth = await adapter.loginByQrOrWebView({}, account);
  assert.equal(noOpenAuth.status, RUN_STATUS.DEGRADED_WEBVIEW);
});

test('dual-game binding, official+bilibili check-ins, idempotency 10001, expired 10000/401, and inspect failure', async () => {
  const fixedNowMs = 1797753600 * 1000;
  const adapter = createSklandAdapter({ clock: () => fixedNowMs });
  const creds = { 'skland:acc-dual': { cred: 'cred_1', token: 'tok_1' } };
  const account = {
    accountId: 'acc-dual',
    adapterId: 'skland',
    channel: 'official',
    enabledGames: ['arknights', 'endfield'],
  };

  // 1) inspectAccount discovers arknights official + bilibili + endfield
  const { bridge, requests } = makeVaultBridge(creds, async (req) => {
    if (req.url === 'https://zonai.skland.com/api/v1/game/player/binding') {
      return makeJsonResponse(makeBindingPayload());
    }
    if (req.url === 'https://zonai.skland.com/api/v1/game/attendance') {
      const body = JSON.parse(req.body);
      if (body.uid === '400500600') {
        return makeJsonResponse({ code: 10001, message: '请勿重复签到' });
      }
      return makeJsonResponse({ code: 0, message: 'OK', data: { awards: [] } });
    }
    if (req.url === 'https://zonai.skland.com/api/v1/game/endfield/attendance') {
      assert.equal(req.headers['sk-game-role'], '3_900800700_1');
      return makeJsonResponse({ code: 0, message: 'OK', data: {} });
    }
    throw new Error(`Unexpected URL: ${req.url}`);
  });

  const inspectRes = await adapter.inspectAccount(bridge, account);
  assert.equal(inspectRes.status, RUN_STATUS.SUCCESS);
  assert.equal(inspectRes.roles.length, 3);
  assert.deepEqual(
    inspectRes.roles.map((r) => ({ gameId: r.gameId, uid: r.uid, channel: r.channel, serverId: r.serverId })),
    [
      { gameId: 'arknights', uid: '100200300', channel: 'official', serverId: '1' },
      { gameId: 'arknights', uid: '400500600', channel: 'bilibili', serverId: '2' },
      { gameId: 'endfield', uid: '900800700', channel: 'official', serverId: '1' },
    ],
  );

  // 2) runGameCheckins checks in all 3 roles independently (official SUCCESS, bilibili ALREADY_DONE, endfield SUCCESS)
  const checkinRes = await adapter.runGameCheckins(bridge, account);
  assert.equal(checkinRes.status, RUN_STATUS.SUCCESS);
  assert.deepEqual(checkinRes.degradedGames, []);
  assert.equal(checkinRes.partialSuccess, false);
  assert.deepEqual(
    checkinRes.results.map((r) => ({ gameId: r.gameId, uid: r.uid, channel: r.channel, status: r.status })),
    [
      { gameId: 'arknights', uid: '100200300', channel: 'official', status: RUN_STATUS.SUCCESS },
      { gameId: 'arknights', uid: '400500600', channel: 'bilibili', status: RUN_STATUS.ALREADY_DONE },
      { gameId: 'endfield', uid: '900800700', channel: 'official', status: RUN_STATUS.SUCCESS },
    ],
  );
  assert.equal(
    requests.filter((r) => r.url.includes('/attendance')).length,
    3,
  );

  // 3) All already signed -> ALREADY_DONE
  const alreadyBridge = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/binding')) return makeJsonResponse(makeBindingPayload({ includeBilibili: false, includeEndfield: false }));
    return makeJsonResponse({ code: 10001, message: '今日已签到' });
  });
  const alreadyRes = await adapter.runGameCheckins(alreadyBridge.bridge, account);
  assert.equal(alreadyRes.status, RUN_STATUS.ALREADY_DONE);

  // 4) Expired session: code 10000 / 10002 / HTTP 401 -> NEEDS_LOGIN
  for (const resp of [
    makeJsonResponse({ code: 10000, message: 'token expired' }),
    makeJsonResponse({ code: 10002, message: 'unauthorized' }),
    makeJsonResponse({ code: 99999, message: 'unauthorized' }, 401),
  ]) {
    const expiredBridge = makeVaultBridge(creds, async (req) => {
      if (req.url.includes('/binding')) return makeJsonResponse(makeBindingPayload({ includeBilibili: false, includeEndfield: false }));
      return resp;
    });
    const expRes = await adapter.runGameCheckins(expiredBridge.bridge, account);
    assert.equal(expRes.status, RUN_STATUS.NEEDS_LOGIN);
  }

  // 5) inspectAccount lookup error with 0 roles -> FAILED (never ALREADY_DONE)
  const failInspectBridge = makeVaultBridge(creds, async () =>
    makeJsonResponse({ code: 50001, message: 'service error' }, 500),
  );
  const failInspectRes = await adapter.inspectAccount(failInspectBridge.bridge, account);
  assert.equal(failInspectRes.status, RUN_STATUS.FAILED);
  assert.deepEqual(failInspectRes.roles, []);
});

test('risk/CAPTCHA halts immediately with 0 retries and validates humanVerifyUrl host allowlist + credential-free URL', async () => {
  const adapter = createSklandAdapter({ clock: () => 1797753600 * 1000 });
  const creds = { 'skland:acc-risk': { cred: 'cred_r', token: 'tok_r' } };
  const account = {
    accountId: 'acc-risk',
    adapterId: 'skland',
    channel: 'official',
    enabledGames: ['arknights', 'endfield'],
  };

  // 1) Unsafe external verifyUrl rejected -> falls back to https://www.skland.com/ with 0 retries on arknights
  const extRisk = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/binding')) return makeJsonResponse(makeBindingPayload());
    if (req.url.endsWith('/api/v1/game/attendance')) {
      return makeJsonResponse({
        code: 10003,
        message: '请完成滑块验证',
        data: { isRisk: true, verifyUrl: 'https://evil.example.com/phish' },
      });
    }
    return makeJsonResponse({ code: 0, message: 'OK', data: {} });
  });
  const extRiskRes = await adapter.runGameCheckins(extRisk.bridge, account);
  assert.equal(extRiskRes.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
  assert.equal(extRiskRes.humanVerifyUrl, 'https://www.skland.com/');
  // Arknights had 2 roles (official + bilibili), MUST stop after 1st role (0 retries, skip 2nd role)
  assert.equal(
    extRisk.requests.filter((r) => r.url.endsWith('/api/v1/game/attendance')).length,
    1,
  );

  // 2) Embedded credentials in allowlisted verifyUrl rejected -> falls back to portalUrl
  const credRisk = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/binding')) return makeJsonResponse(makeBindingPayload({ includeBilibili: false, includeEndfield: false }));
    return makeJsonResponse({
      code: 0,
      data: { verifyUrl: 'https://user:pass@www.skland.com/verify', captcha: { gt: '1' } },
    });
  });
  const credRiskRes = await adapter.runGameCheckins(credRisk.bridge, account);
  assert.equal(credRiskRes.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
  assert.equal(credRiskRes.humanVerifyUrl, 'https://www.skland.com/');

  // 3) Valid allowlisted verifyUrl preserved
  const safeRisk = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/binding')) return makeJsonResponse(makeBindingPayload({ includeBilibili: false, includeEndfield: false }));
    return makeJsonResponse({
      code: 0,
      data: { geetest: { challenge: 'abc' }, verifyUrl: 'https://www.skland.com/verify?t=1' },
    });
  });
  const safeRiskRes = await adapter.runGameCheckins(safeRisk.bridge, account);
  assert.equal(safeRiskRes.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
  assert.equal(safeRiskRes.humanVerifyUrl, 'https://www.skland.com/verify?t=1');

  // 4) HTTP 403/429 challenge in res.body (string)
  const http403Risk = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/binding')) return makeJsonResponse(makeBindingPayload({ includeBilibili: false, includeEndfield: false }));
    return {
      ok: false,
      status: 403,
      headers: { 'content-type': 'text/html' },
      text: '',
      body: '<html>geetest captcha required</html>',
    };
  });
  const http403Res = await adapter.runGameCheckins(http403Risk.bridge, account);
  assert.equal(http403Res.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
  assert.equal(http403Res.humanVerifyUrl, 'https://www.skland.com/');

  // 5) fetchDailyNotes: risk on arknights skips 2nd arknights role while preserving endfield note
  const noteRisk = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/binding')) return makeJsonResponse(makeBindingPayload());
    if (req.url.includes('/api/v1/game/player/info')) {
      return makeJsonResponse({ code: 10004, message: 'captcha verification required' });
    }
    if (req.url.includes('/api/v1/game/endfield/card/detail')) {
      return makeJsonResponse(makeEndfieldDetailPayload());
    }
    throw new Error(`Unexpected URL: ${req.url}`);
  });
  const noteRiskRes = await adapter.fetchDailyNotes(noteRisk.bridge, account);
  assert.equal(noteRiskRes.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
  assert.equal(
    noteRisk.requests.filter((r) => r.url.includes('/api/v1/game/player/info')).length,
    1,
  );
  assert.equal(noteRiskRes.notes.length, 1);
  assert.equal(noteRiskRes.notes[0].gameId, 'endfield');
});

test('Arknights and Endfield live GameDailyNote normalization and projectDailyNote compatibility', async () => {
  const fixedNowMs = 1797753600 * 1000;
  const adapter = createSklandAdapter({ clock: () => fixedNowMs });
  const creds = { 'skland:acc-notes': { cred: 'cred_n', token: 'tok_n' } };
  const account = {
    accountId: 'acc-notes',
    adapterId: 'skland',
    channel: 'official',
    enabledGames: ['arknights', 'endfield'],
  };

  const { bridge } = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/binding')) return makeJsonResponse(makeBindingPayload({ includeBilibili: false }));
    if (req.url.includes('/api/v1/game/player/info?uid=100200300')) {
      return makeJsonResponse(makeArknightsInfoPayload());
    }
    if (req.url.includes('/api/v1/game/endfield/card/detail?roleId=900800700&serverId=1')) {
      return makeJsonResponse(makeEndfieldDetailPayload());
    }
    throw new Error(`Unexpected URL: ${req.url}`);
  });

  const res = await adapter.fetchDailyNotes(bridge, account);
  assert.equal(res.status, RUN_STATUS.SUCCESS);
  assert.equal(res.notes.length, 2);

  const ark = res.notes.find((n) => n.gameId === 'arknights');
  assert.equal(ark.source, 'api');
  assert.equal(ark.stamina.label, '理智');
  assert.equal(ark.stamina.current, 95);
  assert.equal(ark.stamina.max, 135);
  assert.equal(ark.stamina.recoverySecPerPt, 360);
  assert.equal(ark.stamina.fullAtIso, new Date(1797768000 * 1000).toISOString());
  assert.deepEqual(ark.dailies, { label: '日常任务', current: 8, max: 10, claimed: false });
  assert.deepEqual(ark.weeklyBosses, { label: '剿灭作战', remaining: 600, max: 1800 });

  const arkLabels = Object.fromEntries(ark.extras.map((e) => [e.label, e.valueText]));
  assert.equal(arkLabels['基建无人机'], '165/200');
  assert.equal(arkLabels['干员疲劳'], '2');
  assert.equal(arkLabels['周常任务'], '4/6');
  assert.equal(arkLabels['公开招募'], '2');

  const projArk = projectDailyNote(ark, fixedNowMs + 3600 * 1000);
  assert.equal(projArk.projectedCurrent, 105);
  assert.equal(projArk.gained, 10);

  const ef = res.notes.find((n) => n.gameId === 'endfield');
  assert.equal(ef.source, 'api');
  assert.equal(ef.stamina.label, '理智');
  assert.equal(ef.stamina.current, 180);
  assert.equal(ef.stamina.max, 240);
  assert.equal(ef.stamina.recoverySecPerPt, 360);
  assert.equal(ef.stamina.fullAtIso, new Date(1797775200 * 1000).toISOString());
  assert.deepEqual(ef.dailies, { label: '日常任务', current: 80, max: 100, claimed: false });
  assert.deepEqual(ef.weeklyBosses, { label: '周常首领', remaining: 2, max: 3 });

  const projEf = projectDailyNote(ef, fixedNowMs + 7200 * 1000);
  assert.equal(projEf.projectedCurrent, 200);
  assert.equal(projEf.gained, 20);

  // Empty/whitespace completeRecoveryTime falls back to (max - current) * 360
  const fallbackBridge = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/binding')) return makeJsonResponse(makeBindingPayload({ includeBilibili: false, includeEndfield: false }));
    return makeJsonResponse(
      makeArknightsInfoPayload({
        status: {
          name: '官服博士',
          uid: '100200300',
          ap: { current: 100, max: 135, completeRecoveryTime: '   ' },
        },
      }),
    );
  });
  const fbRes = await adapter.fetchDailyNotes(fallbackBridge.bridge, account);
  assert.equal(fbRes.status, RUN_STATUS.SUCCESS);
  assert.equal(
    fbRes.notes[0].stamina.fullAtIso,
    new Date(fixedNowMs + 35 * 360 * 1000).toISOString(),
  );
});

test('Skland web completion checks binding before attendance, supports retry and keeps same-role dedup', async () => {
  const store = createAccountStore();
  const { accountId } = store.addAccount({ adapterId: 'skland', alias: '测试', channel: 'official',
    enabledGames: ['arknights'], enableForumTasks: false, enableDailyNote: false });
  let mode = 'offline';
  const { bridge, requests } = makeVaultBridge({
    [`skland:${accountId}`]: { localStorage: { SK_OAUTH_CRED_KEY: JSON.stringify('mock') } },
  }, async req => {
    if (mode === 'offline') return { status: 0, ok: false };
    if (mode === 'expired') return makeJsonResponse({ code: 10000 }, 401);
    if (req.url.endsWith('/grant')) {
      assert.equal(JSON.parse(req.body).token, 'mock');
      return makeJsonResponse({ status: 0, data: { code: 'test' } });
    }
    if (req.url.endsWith('/generate_cred_by_code')) return makeJsonResponse({ code: 0, data: { cred: 'c', token: 't' } });
    if (req.url.endsWith('/binding')) return makeJsonResponse({ code: 0, data: { list: mode === 'empty' ? [] :
      [{ appCode: 'arknights', bindingList: [{ uid: mode, nickName: '岛民' }] }] } });
    assert.ok(req.url.endsWith('/attendance'));
    return makeJsonResponse({ code: 0, data: {} });
  });
  const orch = createCommunityOrchestrator({ bridge, store, sleep: async () => {} });
  assert.match((await orch.confirmLogin(accountId)).message, /检查登录/);
  assert.equal(store.getAccount(accountId).loginState, 'pending');
  mode = 'empty';
  assert.match((await orch.confirmLogin(accountId, { fresh: false })).message, /未找到绑定/);
  assert.equal((await orch.runAccount(accountId)).gameCheckin.reason, 'NO_BOUND_ROLE');
  mode = '1001';
  assert.match((await orch.confirmLogin(accountId, { fresh: false })).message, /岛民/);
  const signs = () => requests.filter(r => r.url.endsWith('/attendance')).length;
  assert.equal(signs(), 0);
  assert.equal((await orch.runAccount(accountId)).status, RUN_STATUS.SUCCESS);
  await orch.confirmLogin(accountId);
  assert.equal(store.getAccount(accountId).lastStatus, RUN_STATUS.SUCCESS);
  assert.equal((await orch.runAccount(accountId)).gameCheckin.skipped, true);
  mode = '1002';
  await orch.confirmLogin(accountId);
  await orch.runAccount(accountId);
  assert.equal(signs(), 2);
  mode = 'expired';
  assert.equal((await orch.confirmLogin(accountId)).completed, false);
  assert.equal(store.getAccount(accountId).lastStatus, RUN_STATUS.NEEDS_LOGIN);
});

test('Review Focus #3: Endfield HTTP 500 degrades cleanly without losing Arknights check-in or daily note (adapter + orchestrator)', async () => {
  const fixedNowMs = 1797753600 * 1000;
  const store = createAccountStore(null, { clock: () => fixedNowMs });
  const acc = store.addAccount({
    adapterId: 'skland',
    alias: '双端森空岛',
    channel: 'official',
    enabledGames: ['arknights', 'endfield'],
    enableForumTasks: false,
    enableDailyNote: true,
  });

  const { bridge, requests } = makeVaultBridge(
    { [`skland:${acc.accountId}`]: { cred: 'cred_rf3', token: 'tok_rf3' } },
    async (req) => {
      if (req.url.includes('/binding')) {
        return makeJsonResponse(makeBindingPayload({ includeBilibili: false }));
      }
      if (req.url.endsWith('/api/v1/game/attendance')) {
        return makeJsonResponse({ code: 0, message: 'OK', data: {} });
      }
      if (req.url.endsWith('/api/v1/game/endfield/attendance')) {
        return makeJsonResponse({ code: 500, message: 'endfield maintenance' }, 500);
      }
      if (req.url.includes('/api/v1/game/player/info')) {
        return makeJsonResponse(makeArknightsInfoPayload());
      }
      if (req.url.includes('/api/v1/game/endfield/card/detail')) {
        return makeJsonResponse({ code: 500, message: 'endfield detail 500' }, 500);
      }
      throw new Error(`Unexpected URL: ${req.url}`);
    },
  );

  // Direct adapter verification
  const adapter = createSklandAdapter({ clock: () => fixedNowMs });
  const directCheckin = await adapter.runGameCheckins(bridge, acc);
  assert.equal(directCheckin.status, RUN_STATUS.DEGRADED_WEBVIEW);
  assert.equal(directCheckin.portalUrl, 'https://www.skland.com/');
  assert.equal(directCheckin.partialSuccess, true);
  assert.deepEqual(directCheckin.degradedGames, ['endfield']);
  assert.equal(directCheckin.results.find((r) => r.gameId === 'arknights').status, RUN_STATUS.SUCCESS);
  assert.equal(directCheckin.results.find((r) => r.gameId === 'endfield').status, RUN_STATUS.DEGRADED_WEBVIEW);

  const directNotes = await adapter.fetchDailyNotes(bridge, acc);
  assert.equal(directNotes.status, RUN_STATUS.DEGRADED_WEBVIEW);
  assert.equal(directNotes.portalUrl, 'https://www.skland.com/');
  assert.equal(directNotes.partialSuccess, true);
  assert.deepEqual(directNotes.degradedGames, ['endfield']);
  assert.equal(directNotes.notes.length, 1);
  assert.equal(directNotes.notes[0].gameId, 'arknights');

  // End-to-end through createCommunityOrchestrator.runAll()
  const orchStart = requests.length;
  const orch = createCommunityOrchestrator({ bridge, store, clock: () => fixedNowMs, sleep: async () => {} });
  const runAllRes = await orch.runAll();
  assert.equal(runAllRes.accountResults.length, 1);
  const accResult = runAllRes.accountResults[0];
  assert.equal(accResult.status, RUN_STATUS.DEGRADED_WEBVIEW);
  assert.equal(accResult.portalUrl, 'https://www.skland.com/');
  assert.equal(accResult.gameCheckin.results.find((r) => r.gameId === 'arknights').status, RUN_STATUS.SUCCESS);
  assert.equal(accResult.gameCheckin.results.find((r) => r.gameId === 'endfield').status, RUN_STATUS.DEGRADED_WEBVIEW);
  assert.equal(accResult.notes.length, 1);
  assert.equal(accResult.notes[0].gameId, 'arknights');

  const persistedNotes = store.listDailyNotes(acc.accountId);
  assert.equal(persistedNotes.length, 1);
  assert.equal(persistedNotes[0].gameId, 'arknights');
  assert.equal(persistedNotes[0].stamina.current, 95);
  const orchRequests = requests.slice(orchStart);
  assert.ok(orchRequests.length >= 4);
  assert.equal(orchRequests.every((r) => r.adapterId === 'skland'), true);
});

test('forum tasks throttling, NaN random guard, budget cap guard, 404/500 degradation, registry wiring, and UMD bundle', async () => {
  const fixedNowMs = 1797753600 * 1000;
  const creds = { 'skland:acc-forum': { cred: 'cred_f', token: 'tok_f' } };
  const account = {
    accountId: 'acc-forum',
    adapterId: 'skland',
    channel: 'official',
    enabledGames: ['arknights', 'endfield'],
  };

  // 1) Throttling sleep + NaN random guard
  const sleeps = [];
  const okForum = makeVaultBridge(creds, async (req) => {
    assert.equal(req.url, 'https://zonai.skland.com/api/v1/score/checkin');
    return makeJsonResponse({ code: 0, message: 'OK', data: {} });
  });
  const forumAdapter = createSklandAdapter({
    clock: () => fixedNowMs,
    delayRange: [1200, 2600],
    random: () => Number.NaN, // must guard NaN and stay in [1200, 2600]
  });
  const okRes = await forumAdapter.runForumTasks(okForum.bridge, account, {
    sleep: async (ms) => { sleeps.push(ms); },
    localDate: '2026-12-20',
  });
  assert.equal(okRes.status, RUN_STATUS.SUCCESS);
  assert.equal(okRes.completed.checkin, 2);
  assert.equal(sleeps.length, 1);
  assert.ok(Number.isFinite(sleeps[0]) && sleeps[0] >= 1200 && sleeps[0] <= 2600);

  // 2) Budget cap: maxRequestsPerRun: 1 with 0 completed -> FAILED + cappedByBudget: true
  const failOne = makeVaultBridge(creds, async () =>
    makeJsonResponse({ code: 999, message: 'board error' }),
  );
  const capOneAdapter = createSklandAdapter({ maxRequestsPerRun: 1, delayRange: [0, 0] });
  const capOneRes = await capOneAdapter.runForumTasks(failOne.bridge, account, {
    sleep: async () => {},
  });
  assert.equal(failOne.requests.length, 1);
  assert.equal(capOneRes.cappedByBudget, true);
  assert.equal(capOneRes.status, RUN_STATUS.FAILED);

  // 3) Invalid maxRequestsPerRun (NaN, <= 0, fractional < 1) safely falls back to finite positive default
  for (const badMax of [Number.NaN, 0, -5, 0.5]) {
    const safeRun = makeVaultBridge(creds, async () => makeJsonResponse({ code: 0, message: 'OK', data: {} }));
    const safeAdapter = createSklandAdapter({ maxRequestsPerRun: badMax, delayRange: [0, 0] });
    const safeRes = await safeAdapter.runForumTasks(safeRun.bridge, account, { sleep: async () => {} });
    assert.equal(safeRes.status, RUN_STATUS.SUCCESS);
    assert.equal(safeRun.requests.length, 2);
  }

  // 4) 404 / 500 -> DEGRADED_WEBVIEW with portalUrl
  for (const status of [404, 500]) {
    const drift = makeVaultBridge(creds, async () =>
      makeJsonResponse({ code: status, message: 'endpoint drift' }, status),
    );
    const driftRes = await forumAdapter.runForumTasks(drift.bridge, account, { sleep: async () => {} });
    assert.equal(driftRes.status, RUN_STATUS.DEGRADED_WEBVIEW);
    assert.equal(driftRes.portalUrl, 'https://www.skland.com/');
  }

  // 5) Default registry wiring & override precedence
  const defaultSkland = ADAPTER_REGISTRY.get('skland');
  assert.equal(typeof defaultSkland.loginByQrOrWebView, 'function');
  assert.deepEqual([...defaultSkland.allowedHosts], [
    'zonai.skland.com',
    'as.hypergryph.com',
    'www.skland.com',
  ]);
  const overridden = createAdapterRegistry({
    skland: {
      async runGameCheckins() {
        return { status: RUN_STATUS.ALREADY_DONE, custom: true };
      },
    },
  });
  assert.equal((await overridden.get('skland').runGameCheckins({}, { accountId: 'x' })).custom, true);

  // 6) Zero-Node-global UMD bundle sandbox evaluation
  const bundleCode = buildCommunityCoreBundle();
  const sandbox = {};
  new Function('globalThis', 'window', bundleCode)(sandbox, sandbox);
  const core = sandbox.OmniCommunityCore;
  assert.equal(typeof core.createSklandSignHeaders, 'function');
  assert.equal(typeof core.createSklandAdapter, 'function');
  assert.equal(typeof core.ADAPTER_REGISTRY.get('skland').loginByQrOrWebView, 'function');
  assert.equal(typeof core.ADAPTER_REGISTRY.get('kurobbs').loginByQrOrWebView, 'function');
  assert.equal(typeof core.ADAPTER_REGISTRY.get('miyoushe').loginByQrOrWebView, 'function');

  // 7) Zero Node/browser globals in skland-sign.mjs and skland.mjs
  for (const rel of [
    'packages/community-core/src/adapters/skland-sign.mjs',
    'packages/community-core/src/adapters/skland.mjs',
  ]) {
    const code = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    assert.equal(/\bfrom\s+['"]node:/.test(code) || /import\s*\(\s*['"]node:/.test(code), false);
    assert.equal(/\brequire\s*\(/.test(code), false);
    assert.equal(/\bwindow\./.test(code), false);
    assert.equal(/\bdocument\./.test(code), false);
  }
});
