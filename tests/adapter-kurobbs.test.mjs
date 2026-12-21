import assert from 'node:assert/strict';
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
  createKurobbsAdapter,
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
  handler = async () => makeJsonResponse({ code: 200, msg: 'success', data: {} }),
) {
  const vaultMap = new Map(Object.entries(initialSecrets));
  const requests = [];
  const authCalls = [];

  const bridge = {
    vault: {
      has(adapterId, accountId) {
        return vaultMap.has(`${adapterId}:${accountId}`);
      },
      get(adapterId, accountId) {
        return vaultMap.get(`${adapterId}:${accountId}`) ?? null;
      },
      set(adapterId, accountId, value) {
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
            kuro_token: 'kuro_tok_captured_secret',
            userId: '888888',
          },
          cookies: [{ name: 'devCode', value: 'DEV-CAPTURED-01', domain: '.kurobbs.com' }],
          source: 'android',
        };
      },
    },
  };

  return { bridge, requests, authCalls, vaultMap };
}

function makeWuwaRolesResponse(roles) {
  return makeJsonResponse({
    code: 200,
    msg: 'success',
    data: roles ?? [
      {
        roleId: '100001001',
        roleName: '官服漂泊者',
        serverId: '76402e5b20be2c39f095a152090afddc',
        serverName: '鸣潮',
        userId: '500100',
        roleLevel: 80,
      },
      {
        roleId: '200002002',
        roleName: 'B服漂泊者',
        serverId: 'bilibili_cn_server_01',
        serverName: '鸣潮B服',
        userId: '500100',
        roleLevel: 72,
      },
    ],
  });
}

function makeTaskProcessPayload({ sign = 0, read = 0, like = 0, share = 0 } = {}) {
  return {
    code: 200,
    msg: 'success',
    data: {
      currentDailyGold: 0,
      maxDailyGold: 80,
      dailyTask: [
        { remark: '用户签到', completeTimes: sign, needActionTimes: 1, process: sign >= 1 ? 1 : 0 },
        { remark: '浏览3篇帖子', completeTimes: read, needActionTimes: 3, process: read >= 3 ? 1 : 0 },
        { remark: '点赞5次', completeTimes: like, needActionTimes: 5, process: like >= 5 ? 1 : 0 },
        { remark: '分享1次帖子', completeTimes: share, needActionTimes: 1, process: share >= 1 ? 1 : 0 },
      ],
    },
  };
}

function makeWidgetPayload(overrides = {}) {
  return {
    code: 200,
    msg: 'success',
    data: {
      energyData: {
        name: '结晶波片',
        cur: 180,
        total: 240,
        refreshTimeStamp: 1797775200, // 2026-12-20T14:00:00.000Z (6h after 08:00Z = 60 * 360s)
      },
      storeEnergyData: {
        name: '结晶单质',
        cur: 120,
        total: 480,
      },
      livenessData: {
        name: '活跃度',
        cur: 100,
        total: 100,
      },
      weeklyData: {
        name: '战歌重奏',
        cur: 1,
        total: 3,
      },
      battlePassData: [
        {
          name: '先约电台',
          cur: 45,
          total: 70,
        },
      ],
      rougeScoreData: {
        name: '千道门扉',
        cur: 6000,
        total: 6000,
      },
      towerData: {
        name: '逆境深塔',
        cur: 30,
        total: 30,
      },
      ...overrides,
    },
  };
}

test('header injection, flexible credential shapes, missing vault NEEDS_LOGIN, and loginByQrOrWebView persistence', async () => {
  const account = {
    accountId: 'acc-kuro-auth',
    adapterId: 'kurobbs',
    channel: 'official',
    enabledGames: ['wuwa'],
  };

  // 1) Missing vault -> NEEDS_LOGIN with 0 HTTP requests
  const emptyVault = makeVaultBridge();
  const adapter = createKurobbsAdapter();
  const missingRes = await adapter.runGameCheckins(emptyVault.bridge, account, { localDate: '2026-12-20' });
  assert.equal(missingRes.status, RUN_STATUS.NEEDS_LOGIN);
  assert.equal(missingRes.adapterId, 'kurobbs');
  assert.equal(emptyVault.requests.length, 0);

  const missingForumRes = await adapter.runForumTasks(emptyVault.bridge, account, { sleep: async () => {} });
  assert.equal(missingForumRes.status, RUN_STATUS.NEEDS_LOGIN);
  assert.equal(emptyVault.requests.length, 0);

  const missingNotesRes = await adapter.fetchDailyNotes(emptyVault.bridge, account);
  assert.equal(missingNotesRes.status, RUN_STATUS.NEEDS_LOGIN);
  assert.equal(emptyVault.requests.length, 0);

  // 2) loginByQrOrWebView calls openAuth and persists captured credentials without leaking token
  const loginRes = await adapter.loginByQrOrWebView(emptyVault.bridge, account);
  assert.equal(loginRes.status, RUN_STATUS.SUCCESS);
  assert.equal(loginRes.completed, true);
  assert.equal(JSON.stringify(loginRes).includes('kuro_tok_captured_secret'), false);
  assert.deepEqual(emptyVault.authCalls, [
    {
      adapterId: 'kurobbs',
      accountId: 'acc-kuro-auth',
      url: 'https://www.kurobbs.com/mc/home/9',
    },
  ]);
  const saved = emptyVault.bridge.vault.get('kurobbs', 'acc-kuro-auth');
  assert.equal(saved.token, 'kuro_tok_captured_secret');
  assert.equal(saved.userId, '888888');
  assert.equal(saved.devCode, 'DEV-CAPTURED-01');

  // 2b) Missing openAuth -> DEGRADED_WEBVIEW; incomplete auth -> NEEDS_LOGIN
  const noOpenAuthRes = await adapter.loginByQrOrWebView({}, account);
  assert.equal(noOpenAuthRes.status, RUN_STATUS.DEGRADED_WEBVIEW);
  const incompleteBridge = {
    vault: emptyVault.bridge.vault,
    interactiveWebView: { async openAuth() { return { completed: false }; } },
  };
  const incompleteRes = await adapter.loginByQrOrWebView(incompleteBridge, account);
  assert.equal(incompleteRes.status, RUN_STATUS.NEEDS_LOGIN);

  // 2c) Empty capture on existing vaulted account must NOT call vault.set or wipe cookies
  let existingSetCalls = 0;
  const existingRecord = { token: 'tok-existing', cookies: [{ name: 'k', value: 'v' }] };
  const preserveBridge = {
    vault: {
      get() { return existingRecord; },
      set() { existingSetCalls += 1; },
    },
    interactiveWebView: {
      async openAuth() {
        return {
          completed: true,
          cookies: [],
          cookiesByHost: {},
          localStorage: {},
          capturedTokens: {},
        };
      },
    },
  };
  const preserveRes = await adapter.loginByQrOrWebView(preserveBridge, {
    accountId: 'acc-preserve',
    adapterId: 'kurobbs',
  });
  assert.equal(existingSetCalls, 0);
  assert.deepEqual(existingRecord.cookies, [{ name: 'k', value: 'v' }]);
  assert.equal(preserveRes.status, RUN_STATUS.SUCCESS);

  // 2d) Empty capture on empty vault must NOT call vault.set and must return NEEDS_LOGIN
  let emptySetCalls = 0;
  const emptyCaptureBridge = {
    vault: {
      get() { return null; },
      set() { emptySetCalls += 1; },
    },
    interactiveWebView: {
      async openAuth() {
        return {
          completed: true,
          cookies: [],
          cookiesByHost: {},
          localStorage: {},
          capturedTokens: {},
        };
      },
    },
  };
  const emptyCaptureRes = await adapter.loginByQrOrWebView(emptyCaptureBridge, {
    accountId: 'acc-empty-capture',
    adapterId: 'kurobbs',
  });
  assert.equal(emptySetCalls, 0);
  assert.equal(emptyCaptureRes.status, RUN_STATUS.NEEDS_LOGIN);

  // 3) Flexible credential shapes: capturedTokens, localStorage, cookie string, cookiesByHost
  const credShapes = [
    { token: 'tok-direct', devCode: 'DEV-DIRECT', userId: '101', source: 'ios' },
    { capturedTokens: { token: 'tok-captured' } },
    { localStorage: { kuro_token: 'tok-ls', userId: '102' } },
    { cookies: 'foo=bar; token=tok-cookie; userId=103' },
    { cookiesByHost: { 'www.kurobbs.com': [{ name: 'kuro_token', value: 'tok-host' }] } },
    { token: 'expired', localStorage: { auth_token: '"tok-browser"' } },
  ];
  const observedHeaders = [];
  for (let i = 0; i < credShapes.length; i += 1) {
    const accId = `acc-shape-${i}`;
    const { bridge, requests } = makeVaultBridge(
      { [`kurobbs:${accId}`]: credShapes[i] },
      async () => makeWuwaRolesResponse([]),
    );
    await adapter.inspectAccount(bridge, { accountId: accId, adapterId: 'kurobbs' });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].accountId, accId);
    observedHeaders.push(requests[0].headers);
  }
  assert.equal(observedHeaders[0].token, 'tok-direct');
  assert.equal(observedHeaders[0].devCode, 'DEV-DIRECT');
  assert.equal(observedHeaders[0].userId, '101');
  assert.equal(observedHeaders[0].source, 'ios');
  assert.equal(observedHeaders[1].token, 'tok-captured');
  assert.ok(observedHeaders[1].devCode && observedHeaders[1].devCode.length >= 16);
  assert.equal(observedHeaders[1].source, 'android');
  assert.equal(observedHeaders[2].token, 'tok-ls');
  assert.equal(observedHeaders[2].userId, '102');
  assert.equal(observedHeaders[3].token, 'tok-cookie');
  assert.equal(observedHeaders[3].userId, '103');
  assert.equal(observedHeaders[4].token, 'tok-host');
  assert.equal(observedHeaders[5].token, 'tok-browser');
});

test('inspectAccount & runGameCheckins handle multi-role WuWa, enabledGames, already-signed idempotency, and token expiry', async () => {
  const account = {
    accountId: 'acc-wuwa',
    adapterId: 'kurobbs',
    channel: 'official',
    enabledGames: ['wuwa'],
  };
  const creds = {
    'kurobbs:acc-wuwa': {
      token: 'tok_wuwa_secret',
      devCode: 'DEV-WUWA-01',
      userId: '500100',
    },
  };

  // 1) enabledGames excluding 'wuwa' -> ALREADY_DONE with skipped: true & 0 HTTP requests
  const skipBridge = makeVaultBridge(creds);
  const adapter = createKurobbsAdapter({ clock: () => Date.parse('2026-12-20T08:00:00Z') });
  const skipRes = await adapter.runGameCheckins(
    skipBridge.bridge,
    { ...account, enabledGames: ['genshin'] },
    { localDate: '2026-12-20' },
  );
  assert.equal(skipRes.status, RUN_STATUS.ALREADY_DONE);
  assert.equal(skipRes.skipped, true);
  assert.equal(skipBridge.requests.length, 0);

  // 2) Multi-role inspectAccount + runGameCheckins
  const signBodies = [];
  let mode = 'ok';
  const { bridge } = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/user/role/findRoleList')) {
      return makeWuwaRolesResponse();
    }
    if (req.url.includes('/encourage/signIn/v2')) {
      signBodies.push(req.body);
      if (mode === '1511') return makeJsonResponse({ code: 1511, msg: '请勿重复签到' });
      if (mode === '2002') return makeJsonResponse({ code: 2002, msg: 'already signed' });
      if (mode === 'msg') return makeJsonResponse({ code: 500, msg: '今日已签到' });
      return makeJsonResponse({ code: 200, msg: 'success', data: { todayList: [] } });
    }
    return makeJsonResponse({ code: 200, data: {} });
  });

  const inspected = await adapter.inspectAccount(bridge, account);
  assert.equal(inspected.status, RUN_STATUS.SUCCESS);
  assert.equal(inspected.roles.length, 2);
  assert.deepEqual(
    inspected.roles.map((r) => `${r.gameId}:${r.uid}:${r.channel}`),
    ['wuwa:100001001:official', 'wuwa:200002002:bilibili'],
  );

  const checkinRes = await adapter.runGameCheckins(bridge, account, { localDate: '2026-12-20' });
  assert.equal(checkinRes.status, RUN_STATUS.SUCCESS);
  assert.equal(checkinRes.results.length, 2);
  assert.match(signBodies[0], /gameId=3/);
  assert.match(signBodies[0], /roleId=100001001/);
  assert.match(signBodies[0], /serverId=76402e5b20be2c39f095a152090afddc/);
  assert.match(signBodies[0], /userId=500100/);
  assert.match(signBodies[0], /reqMonth=12/);
  assert.match(signBodies[1], /roleId=200002002/);

  // 3) Cached account.roles skips findRoleList
  const cachedBridge = makeVaultBridge(creds, async () =>
    makeJsonResponse({ code: 200, msg: 'success', data: {} }),
  );
  const cachedRes = await adapter.runGameCheckins(
    cachedBridge.bridge,
    {
      ...account,
      roles: [
        {
          gameId: 'wuwa',
          roleId: '999000111',
          roleName: '缓存角色',
          serverId: '76402e5b20be2c39f095a152090afddc',
          userId: '500100',
        },
      ],
    },
    { localDate: '2026-12-20' },
  );
  assert.equal(cachedRes.status, RUN_STATUS.SUCCESS);
  assert.equal(cachedBridge.requests.length, 1);
  assert.equal(cachedBridge.requests[0].url, 'https://api.kurobbs.com/encourage/signIn/v2');

  // 4) Already-signed idempotency (1511, 2002, and message text)
  for (const m of ['1511', '2002', 'msg']) {
    mode = m;
    const repeatRes = await adapter.runGameCheckins(bridge, account, { localDate: '2026-12-20' });
    assert.equal(repeatRes.status, RUN_STATUS.ALREADY_DONE, `mode ${m} must return ALREADY_DONE`);
    assert.equal(repeatRes.results.every((r) => r.status === RUN_STATUS.ALREADY_DONE), true);
  }

  // 5) Token expired: code 220 & HTTP 401 -> NEEDS_LOGIN without leaking token
  const expired220 = makeVaultBridge(creds, async () =>
    makeJsonResponse({ code: 220, msg: '登录已过期，请重新登录' }),
  );
  const res220 = await adapter.runGameCheckins(expired220.bridge, account);
  assert.equal(res220.status, RUN_STATUS.NEEDS_LOGIN);
  assert.equal(JSON.stringify(res220).includes('tok_wuwa_secret'), false);

  const expired401 = makeVaultBridge(creds, async () =>
    makeJsonResponse({ code: 401, msg: 'Unauthorized' }, 401),
  );
  const res401 = await adapter.inspectAccount(expired401.bridge, account);
  assert.equal(res401.status, RUN_STATUS.NEEDS_LOGIN);

  // 6) Role lookup failure -> FAILED (never silently ALREADY_DONE)
  const roleErr = makeVaultBridge(creds, async () =>
    makeJsonResponse({ code: 500, msg: 'internal error' }, 502),
  );
  const roleErrInspect = await adapter.inspectAccount(roleErr.bridge, account);
  assert.equal(roleErrInspect.status, RUN_STATUS.FAILED);
  const roleErrCheckin = await adapter.runGameCheckins(roleErr.bridge, account);
  assert.equal(roleErrCheckin.status, RUN_STATUS.FAILED);
});

test('risk-control / Geetest / CAPTCHA immediately returns NEEDS_HUMAN_VERIFICATION with 0 retries', async () => {
  const account = {
    accountId: 'acc-kuro-risk',
    adapterId: 'kurobbs',
    channel: 'official',
    enabledGames: ['wuwa'],
  };
  const creds = {
    'kurobbs:acc-kuro-risk': {
      token: 'tok_risk_secret',
      devCode: 'DEV-RISK-01',
      userId: '500100',
    },
  };
  const adapter = createKurobbsAdapter({ sleep: async () => {} });

  const riskPayloads = [
    makeJsonResponse({ code: 10002, msg: 'risk check' }),
    makeJsonResponse({ code: 2001, msg: 'verification required' }),
    makeJsonResponse({ code: 10902, msg: 'slider required' }),
    makeJsonResponse({ code: 200, data: { isRisk: true } }),
    makeJsonResponse({ code: 200, data: { geetest: { gt: 'abc' } } }),
    makeJsonResponse({ code: 200, data: { captcha: true } }),
    makeJsonResponse({ code: 200, data: { verifyUrl: 'https://www.kurobbs.com/mc/verify?id=1' } }),
    makeJsonResponse({ code: 403, msg: 'captcha challenge required' }, 403),
    makeJsonResponse({ code: 429, msg: 'too many requests - human verify' }, 429),
    makeJsonResponse({ code: 200, data: { verifyUrl: 'javascript:alert(1)' } }),
    makeJsonResponse({ code: 200, data: { verifyUrl: 'https://evil.example/verify' } }),
    makeJsonResponse({ code: 200, data: { verifyUrl: 'https://www.kurobbs.com.evil.example/verify' } }),
    makeJsonResponse({ code: 200, data: { verifyUrl: 'https://user:pass@www.kurobbs.com/verify' } }),
    makeJsonResponse({ code: 200, data: { verifyUrl: 'https://' } }),
  ];

  // Check-in must stop on role 1 with 0 retries and never call signIn for role 2
  for (let i = 0; i < riskPayloads.length; i += 1) {
    const scenario = makeVaultBridge(creds, async (req) => {
      if (req.url.includes('/user/role/findRoleList')) return makeWuwaRolesResponse();
      return riskPayloads[i];
    });
    const res = await adapter.runGameCheckins(scenario.bridge, account, { localDate: '2026-12-20' });
    assert.equal(res.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION, `payload #${i} must trigger human verify`);
    assert.ok(res.humanVerifyUrl);
    if (i === 6) {
      assert.equal(res.humanVerifyUrl, 'https://www.kurobbs.com/mc/verify?id=1');
    } else {
      assert.equal(res.humanVerifyUrl, 'https://www.kurobbs.com/mc/home/9');
    }
    assert.equal(
      scenario.requests.filter((r) => r.url.includes('/encourage/signIn/v2')).length,
      1,
      `payload #${i} must make 0 retries and skip role 2`,
    );
    assert.equal(JSON.stringify(res).includes('tok_risk_secret'), false);
  }

  // Forum tasks halt immediately on risk during forum signIn (2 requests total)
  const forumRisk = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/encourage/level/getTaskProcess')) return makeJsonResponse(makeTaskProcessPayload());
    return makeJsonResponse({ code: 10002, msg: 'geetest required' });
  });
  const forumRes = await adapter.runForumTasks(forumRisk.bridge, account, {
    sleep: async () => {},
    localDate: '2026-12-20',
  });
  assert.equal(forumRes.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
  assert.equal(forumRisk.requests.length, 2);

  // fetchDailyNotes skips 2nd WuWa role on risk hit
  const noteRisk = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/user/role/findRoleList')) return makeWuwaRolesResponse();
    return makeJsonResponse({ code: 2001, msg: '滑块验证' });
  });
  const noteRiskRes = await adapter.fetchDailyNotes(noteRisk.bridge, account);
  assert.equal(noteRiskRes.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
  assert.equal(
    noteRisk.requests.filter((r) => r.url.includes('/gamer/widget/game3/')).length,
    1,
    'must skip remaining WuWa roles and make 0 retries after risk hit',
  );
});

test('forum tasks enforce randomized sleeps, request budget guards, ALREADY_DONE short-circuit, and fail-fast', async () => {
  const account = {
    accountId: 'acc-kuro-forum',
    adapterId: 'kurobbs',
    channel: 'official',
  };
  const creds = {
    'kurobbs:acc-kuro-forum': {
      token: 'tok_forum_secret',
      devCode: 'DEV-FORUM-01',
      userId: '500100',
    },
  };

  // 1) Full run: 1 taskProcess + 1 signIn + 1 list + 3 reads + 5 likes + 1 share = 12 requests, 10 actions -> 9 sleeps
  const sleeps = [];
  let randIdx = 0;
  const randSeq = [0.0, 0.25, 0.5, 0.75, 1.0];
  const fullRun = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/encourage/level/getTaskProcess')) return makeJsonResponse(makeTaskProcessPayload());
    if (req.url.includes('/forum/list')) {
      return makeJsonResponse({
        code: 200,
        data: {
          postList: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((id) => ({
            postId: id,
            userId: `u_${id}`,
          })),
        },
      });
    }
    return makeJsonResponse({ code: 200, msg: 'success', data: {} });
  });

  const adapter = createKurobbsAdapter({
    delayRange: [100, 200],
    random: () => randSeq[randIdx++ % randSeq.length],
  });
  const res = await adapter.runForumTasks(fullRun.bridge, account, {
    sleep: async (ms) => sleeps.push(ms),
    localDate: '2026-12-20',
  });
  assert.equal(res.status, RUN_STATUS.SUCCESS);
  assert.equal(fullRun.requests.length, 12);
  assert.equal(fullRun.requests.filter((r) => r.url.includes('/user/signIn')).length, 1);
  assert.equal(fullRun.requests.filter((r) => r.url.includes('/forum/getPostDetail')).length, 3);
  assert.equal(fullRun.requests.filter((r) => r.url.includes('/forum/like')).length, 5);
  assert.equal(fullRun.requests.filter((r) => r.url.includes('/encourage/level/shareTask')).length, 1);
  assert.equal(sleeps.length, 9, '10 actions must have 9 randomized inter-step sleeps');
  for (const ms of sleeps) {
    assert.ok(ms >= 100 && ms <= 200, `sleep ${ms}ms outside [100, 200]`);
  }

  // 2) ALREADY_DONE short-circuit: 1 request, 0 sleeps
  const doneSleeps = [];
  const doneRun = makeVaultBridge(creds, async () =>
    makeJsonResponse(makeTaskProcessPayload({ sign: 1, read: 3, like: 5, share: 1 })),
  );
  const doneRes = await adapter.runForumTasks(doneRun.bridge, account, {
    sleep: async (ms) => doneSleeps.push(ms),
    localDate: '2026-12-20',
  });
  assert.equal(doneRes.status, RUN_STATUS.ALREADY_DONE);
  assert.equal(doneRun.requests.length, 1);
  assert.equal(doneSleeps.length, 0);

  // 3) getTaskProcess non-auth/non-risk failure -> fail cleanly after 1 request
  const failRun = makeVaultBridge(creds, async () =>
    makeJsonResponse({ code: 500, msg: 'task service unavailable' }),
  );
  const failRes = await adapter.runForumTasks(failRun.bridge, account, {
    sleep: async () => {},
    localDate: '2026-12-20',
  });
  assert.equal(failRes.status, RUN_STATUS.FAILED);
  assert.equal(failRun.requests.length, 1);

  // 4) maxRequestsPerRun: 5 -> SUCCESS + cappedByBudget: true
  const cappedRun = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/encourage/level/getTaskProcess')) return makeJsonResponse(makeTaskProcessPayload());
    if (req.url.includes('/forum/list')) {
      return makeJsonResponse({
        code: 200,
        data: { postList: ['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => ({ postId: id, userId: `u_${id}` })) },
      });
    }
    return makeJsonResponse({ code: 200, data: {} });
  });
  const cappedAdapter = createKurobbsAdapter({ maxRequestsPerRun: 5, delayRange: [0, 0] });
  const cappedRes = await cappedAdapter.runForumTasks(cappedRun.bridge, account, {
    sleep: async () => {},
    localDate: '2026-12-20',
  });
  assert.equal(cappedRun.requests.length, 5);
  assert.equal(cappedRes.cappedByBudget, true);
  assert.equal(cappedRes.status, RUN_STATUS.SUCCESS);

  // 5) maxRequestsPerRun: 1 performs 0 actions -> FAILED + cappedByBudget: true (NEVER SUCCESS!)
  const oneRun = makeVaultBridge(creds, async () => makeJsonResponse(makeTaskProcessPayload()));
  const oneAdapter = createKurobbsAdapter({ maxRequestsPerRun: 1, delayRange: [0, 0] });
  const oneRes = await oneAdapter.runForumTasks(oneRun.bridge, account, {
    sleep: async () => {},
    localDate: '2026-12-20',
  });
  assert.equal(oneRun.requests.length, 1);
  assert.equal(oneRes.status, RUN_STATUS.FAILED);
  assert.equal(oneRes.cappedByBudget, true);
  assert.equal(oneRes.completed.sign + oneRes.completed.read + oneRes.completed.like + oneRes.completed.share, 0);

  // 6) NaN / <= 0 maxRequestsPerRun falls back safely to default 18; > 20 clamps to 20
  const nanAdapter = createKurobbsAdapter({ maxRequestsPerRun: Number.NaN, delayRange: [0, 0] });
  const negAdapter = createKurobbsAdapter({ maxRequestsPerRun: -3, delayRange: [0, 0] });
  const nanRun = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/encourage/level/getTaskProcess')) return makeJsonResponse(makeTaskProcessPayload());
    if (req.url.includes('/forum/list')) {
      return makeJsonResponse({
        code: 200,
        data: { postList: ['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => ({ postId: id, userId: `u_${id}` })) },
      });
    }
    return makeJsonResponse({ code: 200, data: {} });
  });
  const nanRes = await nanAdapter.runForumTasks(nanRun.bridge, account, { sleep: async () => {} });
  assert.equal(nanRes.status, RUN_STATUS.SUCCESS);
  assert.equal(nanRun.requests.length, 12);

  const negRes = await negAdapter.runForumTasks(nanRun.bridge, account, { sleep: async () => {} });
  assert.equal(negRes.status, RUN_STATUS.SUCCESS);

  // 7) unlikeAfterLike sends operateType=2 after liking
  const unlikeAdapter = createKurobbsAdapter({ unlikeAfterLike: true, delayRange: [0, 0] });
  const unlikeRun = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/encourage/level/getTaskProcess')) {
      return makeJsonResponse(makeTaskProcessPayload({ sign: 1, read: 3, like: 4, share: 1 }));
    }
    if (req.url.includes('/forum/list')) {
      return makeJsonResponse({ code: 200, data: { postList: [{ postId: 'p9', userId: 'u9' }] } });
    }
    return makeJsonResponse({ code: 200, data: {} });
  });
  const unlikeRes = await unlikeAdapter.runForumTasks(unlikeRun.bridge, account, { sleep: async () => {} });
  assert.equal(unlikeRes.status, RUN_STATUS.SUCCESS);
  assert.equal(unlikeRes.completed.like, 1);
  assert.equal(unlikeRes.completed.unlike, 1);
  const likeBodies = unlikeRun.requests.filter((r) => r.url.includes('/forum/like')).map((r) => r.body);
  assert.match(likeBodies[0], /operateType=1/);
  assert.match(likeBodies[1], /operateType=2/);
});

test('fetchDailyNotes normalizes WuWa waveplates, reserve, dailies, weekly bosses, extras, empty timestamp fallback, getData fallback, and HTTP 500 degrade', async () => {
  const fixedNowMs = Date.parse('2026-12-20T08:00:00.000Z');
  const account = {
    accountId: 'acc-wuwa-notes',
    adapterId: 'kurobbs',
    channel: 'official',
    enabledGames: ['wuwa'],
    roles: [
      {
        gameId: 'wuwa',
        roleId: '100001001',
        roleName: '鸣潮漂泊者',
        serverId: '76402e5b20be2c39f095a152090afddc',
        userId: '500100',
      },
    ],
  };
  const creds = {
    'kurobbs:acc-wuwa-notes': {
      token: 'tok_notes_secret',
      devCode: 'DEV-NOTES-01',
      userId: '500100',
    },
  };
  const adapter = createKurobbsAdapter({ clock: () => fixedNowMs });

  // 1) Normal refresh payload -> canonical GameDailyNote compatible with projectDailyNote
  const normalBridge = makeVaultBridge(creds, async () => makeJsonResponse(makeWidgetPayload()));
  const res = await adapter.fetchDailyNotes(normalBridge.bridge, account);
  assert.equal(res.status, RUN_STATUS.SUCCESS);
  assert.equal(res.notes.length, 1);

  const note = res.notes[0];
  assert.equal(note.accountId, 'acc-wuwa-notes');
  assert.equal(note.gameId, 'wuwa');
  assert.equal(note.uid, '100001001');
  assert.equal(note.nickname, '鸣潮漂泊者');
  assert.equal(note.source, 'api');
  assert.equal(note.fetchedAt, '2026-12-20T08:00:00.000Z');
  assert.equal(note.stamina.label, '结晶波片');
  assert.equal(note.stamina.current, 180);
  assert.equal(note.stamina.max, 240);
  assert.equal(note.stamina.recoverySecPerPt, 360);
  assert.equal(note.stamina.fullAtIso, '2026-12-20T14:00:00.000Z');
  assert.deepEqual(note.stamina.reserve, { label: '结晶单质', current: 120, max: 480 });
  assert.deepEqual(note.dailies, { label: '每日活跃度', current: 100, max: 100, claimed: true });
  assert.deepEqual(note.weeklyBosses, { label: '战歌重奏', remaining: 2, max: 3 });
  assert.equal(note.extras.some((e) => e.label === '结晶单质' && e.valueText === '120/480'), true);
  assert.equal(note.extras.some((e) => e.label === '先约电台' && e.valueText === '45/70'), true);
  assert.equal(note.extras.some((e) => e.label === '千道门扉' && e.valueText === '6000/6000'), true);
  assert.equal(note.extras.some((e) => e.label === '逆境深塔' && e.valueText === '30/30'), true);

  const projected = projectDailyNote(note, fixedNowMs + 4 * 3600 * 1000);
  assert.equal(projected.projectedCurrent, 220);
  assert.equal(projected.isNearCap, true);
  assert.equal(projected.remainingSecToFull, 20 * 360);

  // 2) Empty refreshTimeStamp string falls back to (max - current) * 360s, weeklyInstCount direct remaining
  const emptyTsBridge = makeVaultBridge(creds, async () =>
    makeJsonResponse(
      makeWidgetPayload({
        energyData: { name: '结晶波片', cur: 180, total: 240, refreshTimeStamp: '' },
        weeklyData: undefined,
        weeklyInstCount: 1,
        battlePassData: { name: '先约电台', cur: 10, total: 70 },
      }),
    ),
  );
  const emptyTsRes = await adapter.fetchDailyNotes(emptyTsBridge.bridge, account);
  assert.equal(emptyTsRes.status, RUN_STATUS.SUCCESS);
  assert.equal(
    emptyTsRes.notes[0].stamina.fullAtIso,
    new Date(fixedNowMs + 60 * 360 * 1000).toISOString(),
  );
  assert.deepEqual(emptyTsRes.notes[0].weeklyBosses, { label: '战歌重奏', remaining: 1, max: 3 });

  // 3) refresh fails -> falls back to getData
  const fallbackBridge = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('/gamer/widget/game3/refresh')) {
      return makeJsonResponse({ code: 500, msg: 'refresh busy' }, 500);
    }
    return makeJsonResponse(makeWidgetPayload());
  });
  const fallbackRes = await adapter.fetchDailyNotes(fallbackBridge.bridge, account);
  assert.equal(fallbackRes.status, RUN_STATUS.SUCCESS);
  assert.equal(fallbackRes.notes.length, 1);
  assert.equal(fallbackBridge.requests.length, 2);

  // 4) Both HTTP 500 -> DEGRADED_WEBVIEW with portalUrl & notes: []
  const downBridge = makeVaultBridge(creds, async () =>
    makeJsonResponse({ code: 500, msg: 'upstream down' }, 500),
  );
  const downRes = await adapter.fetchDailyNotes(downBridge.bridge, account);
  assert.equal(downRes.status, RUN_STATUS.DEGRADED_WEBVIEW);
  assert.equal(downRes.portalUrl, 'https://www.kurobbs.com/mc/home/9');
  assert.deepEqual(downRes.notes, []);

  // 5) Malformed schema (missing energyData.cur) -> DEGRADED_WEBVIEW
  const badSchemaBridge = makeVaultBridge(creds, async () =>
    makeJsonResponse({ code: 200, msg: 'success', data: { unexpected: true } }),
  );
  const badSchemaRes = await adapter.fetchDailyNotes(badSchemaBridge.bridge, account);
  assert.equal(badSchemaRes.status, RUN_STATUS.DEGRADED_WEBVIEW);
  assert.equal(badSchemaRes.portalUrl, 'https://www.kurobbs.com/mc/home/9');
  assert.deepEqual(badSchemaRes.notes, []);
});

test('default registry wiring, orchestrator adapterId injection & host allowlist, and zero-Node-global UMD bundle', async () => {
  // 1) Default registry wires real kurobbs adapter while overrides take precedence
  const defaultKuro = ADAPTER_REGISTRY.get('kurobbs');
  assert.equal(typeof defaultKuro.loginByQrOrWebView, 'function');
  assert.deepEqual([...defaultKuro.allowedHosts], ['api.kurobbs.com', 'www.kurobbs.com']);

  const overridden = createAdapterRegistry({
    kurobbs: {
      async runGameCheckins() {
        return { status: RUN_STATUS.ALREADY_DONE, custom: true };
      },
    },
  });
  const overrideRes = await overridden.get('kurobbs').runGameCheckins({}, { accountId: 'x' });
  assert.equal(overrideRes.custom, true);

  // 2) Orchestrator wraps bridge.http.request, validates host allowlist, and injects adapterId: 'kurobbs'
  const store = createAccountStore(null, { clock: () => Date.parse('2026-12-20T09:00:00Z') });
  const acc = store.addAccount({
    adapterId: 'kurobbs',
    alias: 'Orchestrator Kuro',
    channel: 'official',
    enabledGames: ['wuwa'],
    enableForumTasks: false,
    enableDailyNote: false,
  });
  const { bridge, requests } = makeVaultBridge(
    {
      [`kurobbs:${acc.accountId}`]: { token: 'tok_orch', devCode: 'DEV-ORCH', userId: '500100' },
    },
    async (req) => {
      if (req.url.includes('/user/role/findRoleList')) return makeWuwaRolesResponse();
      return makeJsonResponse({ code: 200, msg: 'success', data: {} });
    },
  );
  const orch = createCommunityOrchestrator({ bridge, store, sleep: async () => {} });
  const runRes = await orch.runAccount(acc.accountId);
  assert.equal(runRes.status, RUN_STATUS.SUCCESS);
  assert.ok(requests.length >= 2);
  assert.equal(requests.every((r) => r.adapterId === 'kurobbs'), true);

  // 3) UMD bundle builds cleanly and runs without Node globals or collisions
  const bundleCode = buildCommunityCoreBundle();
  const sandbox = {};
  new Function('globalThis', 'window', bundleCode)(sandbox, sandbox);
  const core = sandbox.OmniCommunityCore;
  assert.equal(typeof core.createKurobbsAdapter, 'function');
  assert.equal(typeof core.ADAPTER_REGISTRY.get('kurobbs').loginByQrOrWebView, 'function');
  assert.equal(typeof core.ADAPTER_REGISTRY.get('miyoushe').loginByQrOrWebView, 'function');

  // 4) Zero Node/browser globals and prefixed top-level helpers in kurobbs.mjs
  const rel = 'packages/community-core/src/adapters/kurobbs.mjs';
  const code = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
  assert.equal(/\bfrom\s+['"]node:/.test(code) || /import\s*\(\s*['"]node:/.test(code), false);
  assert.equal(/\brequire\s*\(/.test(code), false);
  assert.equal(/\bwindow\./.test(code), false);
  assert.equal(/\bdocument\./.test(code), false);
});
