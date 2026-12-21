import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ADAPTER_REGISTRY,
  MIYOUSHE_SALTS,
  RUN_STATUS,
  createAccountStore,
  createAdapterRegistry,
  createCommunityOrchestrator,
  createMiyousheAdapter,
  createMiyousheDs2Header,
  createMiyousheDsHeader,
  projectDailyNote,
} from '../packages/community-core/src/index.mjs';
import { buildCommunityCoreBundle } from '../tools/lib/bundle-community-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function md5Node(str) {
  return createHash('md5').update(str, 'utf8').digest('hex');
}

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

function makeVaultBridge(initialSecrets = {}, handler = async () => makeJsonResponse({ retcode: 0, data: {} })) {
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
          cookies: [
            { name: 'account_id', value: '123456', domain: '.mihoyo.com' },
            { name: 'cookie_token', value: 'ct_captured', domain: '.mihoyo.com' },
          ],
          capturedTokens: {
            stoken_v2: 'v2_st_captured',
            mid: 'mid_captured',
          },
        };
      },
    },
  };

  return { bridge, requests, authCalls, vaultMap };
}

function makeBoundRolesResponses(url) {
  const parsed = new URL(url);
  const biz = parsed.searchParams.get('game_biz');
  if (biz === 'hk4e_cn') {
    return makeJsonResponse({
      retcode: 0,
      message: 'OK',
      data: {
        list: [
          {
            game_biz: 'hk4e_cn',
            region: 'cn_gf01',
            game_uid: '100000001',
            nickname: '官服旅行者',
            level: 60,
            region_name: '天空岛',
          },
          {
            game_biz: 'hk4e_cn',
            region: 'cn_qd01',
            game_uid: '500000001',
            nickname: 'B服旅行者',
            level: 58,
            region_name: '世界树',
          },
        ],
      },
    });
  }
  if (biz === 'hkrpg_cn') {
    return makeJsonResponse({
      retcode: 0,
      message: 'OK',
      data: {
        list: [
          {
            game_biz: 'hkrpg_cn',
            region: 'prod_gf_cn',
            game_uid: '100000002',
            nickname: '官服开拓者',
            level: 70,
            region_name: '星穹列车',
          },
          {
            game_biz: 'hkrpg_cn',
            region: 'prod_qd_cn',
            game_uid: '500000002',
            nickname: 'B服开拓者',
            level: 65,
            region_name: '无名客',
          },
        ],
      },
    });
  }
  return makeJsonResponse({ retcode: 0, data: { list: [] } });
}

test('DS v1 & DS v2 format, deterministic query sorting, and separate cookie header injection', async () => {
  const ds1 = createMiyousheDsHeader({
    salt: MIYOUSHE_SALTS.LK2,
    timestampSec: 1700000000,
    randStr: 'abc123',
  });
  assert.equal(
    ds1,
    `1700000000,abc123,${md5Node(`salt=${MIYOUSHE_SALTS.LK2}&t=1700000000&r=abc123`)}`,
  );
  assert.match(ds1, /^\d+,[a-z0-9]{6},[0-9a-f]{32}$/);

  const ds1Auto = createMiyousheDsHeader();
  assert.match(ds1Auto, /^\d+,[a-z0-9]{6},[0-9a-f]{32}$/);

  const ds2A = createMiyousheDs2Header({
    salt: MIYOUSHE_SALTS['4X'],
    query: 'server=cn_gf01&role_id=100000001',
    body: '',
    timestampSec: 1700000001,
    randInt: 123456,
  });
  const ds2B = createMiyousheDs2Header({
    salt: MIYOUSHE_SALTS['4X'],
    query: 'role_id=100000001&server=cn_gf01',
    body: '',
    timestampSec: 1700000001,
    randInt: 123456,
  });
  assert.equal(ds2A, ds2B);
  assert.equal(
    ds2A,
    `1700000001,123456,${md5Node(`salt=${MIYOUSHE_SALTS['4X']}&t=1700000001&r=123456&b=&q=role_id=100000001&server=cn_gf01`)}`,
  );

  const ds2Obj = createMiyousheDs2Header({
    salt: MIYOUSHE_SALTS['6X'],
    query: { z: '9', a: '1' },
    body: { gids: 2, foo: 'bar' },
    timestampSec: 1700000002,
    randInt: 150000,
  });
  assert.equal(
    ds2Obj,
    `1700000002,150000,${md5Node(`salt=${MIYOUSHE_SALTS['6X']}&t=1700000002&r=150000&b={"foo":"bar","gids":2}&q=a=1&z=9`)}`,
  );

  // Check cookie header separation: game check-in uses cookie_token/ltoken/ltuid without stoken;
  // forum tasks use stoken/stoken_v2 + stuid/ltuid + mid + DS.
  const account = {
    accountId: 'acc-headers',
    adapterId: 'miyoushe',
    channel: 'official',
    enabledGames: ['genshin'],
  };
  const { bridge, requests } = makeVaultBridge(
    {
      'miyoushe:acc-headers': {
        cookies: 'ltuid=90001; ltoken=lt_secret; account_id=90001; cookie_token=ct_secret',
        stoken_v2: 'v2_st_secret',
        stuid: '90001',
        mid: 'mid_secret',
      },
    },
    async (req) => {
      if (req.url.includes('getUserGameRolesByCookie')) {
        return makeJsonResponse({
          retcode: 0,
          data: {
            list: [{ game_biz: 'hk4e_cn', region: 'cn_gf01', game_uid: '100000001', nickname: '旅行者' }],
          },
        });
      }
      if (req.url.includes('/event/luna/sign')) {
        return makeJsonResponse({ retcode: 0, data: { code: 'ok', is_risk: false, risk_code: 0, gt: '' } });
      }
      if (req.url.includes('getUserMissionsState')) {
        return makeJsonResponse({
          retcode: 0,
          data: {
            states: [
              { mission_id: 58, happened_times: 1, total_times: 1, is_get_award: true },
              { mission_id: 59, happened_times: 3, total_times: 3, is_get_award: true },
              { mission_id: 60, happened_times: 5, total_times: 5, is_get_award: true },
              { mission_id: 61, happened_times: 1, total_times: 1, is_get_award: true },
            ],
          },
        });
      }
      return makeJsonResponse({ retcode: 0, data: {} });
    },
  );

  const adapter = createMiyousheAdapter({ sleep: async () => {} });
  await adapter.runGameCheckins(bridge, account, { localDate: '2026-12-20' });
  await adapter.runForumTasks(bridge, account, { localDate: '2026-12-20' });

  const signReq = requests.find((r) => r.url.includes('/event/luna/sign'));
  assert.ok(signReq);
  assert.equal(signReq.accountId, 'acc-headers');
  assert.match(signReq.headers.Cookie, /cookie_token=ct_secret/);
  assert.match(signReq.headers.Cookie, /ltoken=lt_secret/);
  assert.match(signReq.headers.Cookie, /ltuid=90001/);
  assert.equal(signReq.headers.Cookie.includes('stoken'), false, 'game request must not leak stoken');
  assert.equal(signReq.headers['x-rpc-signgame'], 'hk4e');
  assert.match(signReq.headers.DS, /^\d+,[a-z0-9]{6},[0-9a-f]{32}$/);

  const forumReq = requests.find((r) => r.url.includes('getUserMissionsState'));
  assert.ok(forumReq);
  assert.equal(forumReq.accountId, 'acc-headers');
  assert.match(forumReq.headers.Cookie, /stoken_v2=v2_st_secret/);
  assert.match(forumReq.headers.Cookie, /stuid=90001/);
  assert.match(forumReq.headers.Cookie, /mid=mid_secret/);
  assert.equal(forumReq.headers['x-rpc-client_type'], '2');
  assert.ok(forumReq.headers['x-rpc-app_version']);
  assert.match(forumReq.headers.DS, /^\d+,[a-z0-9]{6},[0-9a-f]{32}$/);
});

test('simultaneous Genshin + HSR check-in for official & bilibili UIDs, -5003 idempotency, missing vault, and loginByQrOrWebView', async () => {
  const account = {
    accountId: 'acc-dual',
    adapterId: 'miyoushe',
    channel: 'official',
    enabledGames: ['genshin', 'hsr'],
  };

  // 1) Missing vault -> NEEDS_LOGIN with 0 requests
  const emptyVault = makeVaultBridge();
  const adapter = createMiyousheAdapter();
  const noCredRes = await adapter.runGameCheckins(emptyVault.bridge, account, { localDate: '2026-12-20' });
  assert.equal(noCredRes.status, RUN_STATUS.NEEDS_LOGIN);
  assert.equal(emptyVault.requests.length, 0);

  // 2) loginByQrOrWebView calls openAuth and persists captured credentials
  const loginRes = await adapter.loginByQrOrWebView(emptyVault.bridge, account);
  assert.equal(loginRes.status, RUN_STATUS.SUCCESS);
  assert.equal(emptyVault.authCalls.length, 1);
  assert.deepEqual(emptyVault.authCalls[0], {
    adapterId: 'miyoushe',
    accountId: 'acc-dual',
    url: 'https://user.mihoyo.com/#/login',
  });
  const savedCreds = emptyVault.bridge.vault.get('miyoushe', 'acc-dual');
  assert.equal(savedCreds.cookie_token, 'ct_captured');
  assert.equal(savedCreds.stoken_v2, 'v2_st_captured');
  assert.equal(savedCreds.mid, 'mid_captured');

  // 3) inspectAccount returns all 4 roles across official & bilibili
  const signedBodies = [];
  let returnAlreadySigned = false;
  const { bridge, requests } = makeVaultBridge(
    {
      'miyoushe:acc-dual': {
        cookie: 'account_id=123456; cookie_token=ct_ok; ltuid=123456; ltoken=lt_ok',
      },
    },
    async (req) => {
      if (req.url.includes('getUserGameRolesByCookie')) {
        return makeBoundRolesResponses(req.url);
      }
      if (req.url.includes('/event/luna/sign')) {
        signedBodies.push({
          body: JSON.parse(req.body),
          signGame: req.headers['x-rpc-signgame'],
        });
        if (returnAlreadySigned) {
          return makeJsonResponse({ retcode: -5003, message: '旅行者，你已经签到过了', data: null });
        }
        return makeJsonResponse({
          retcode: 0,
          message: 'OK',
          data: { code: 'ok', is_risk: false, risk_code: 0, gt: '' },
        });
      }
      return makeJsonResponse({ retcode: 0, data: {} });
    },
  );

  const inspected = await adapter.inspectAccount(bridge, account);
  assert.equal(inspected.status, RUN_STATUS.SUCCESS);
  assert.equal(inspected.roles.length, 4);
  assert.deepEqual(
    inspected.roles.map((r) => `${r.gameId}:${r.region}:${r.channel}:${r.uid}`),
    [
      'genshin:cn_gf01:official:100000001',
      'genshin:cn_qd01:bilibili:500000001',
      'hsr:prod_gf_cn:official:100000002',
      'hsr:prod_qd_cn:bilibili:500000002',
    ],
  );

  // 4) runGameCheckins signs all 4 roles (both games, both official & bilibili)
  const checkinRes = await adapter.runGameCheckins(bridge, account, { localDate: '2026-12-20' });
  assert.equal(checkinRes.status, RUN_STATUS.SUCCESS);
  assert.equal(checkinRes.results.length, 4);
  assert.deepEqual(signedBodies, [
    { body: { act_id: 'e202311201442471', region: 'cn_gf01', uid: '100000001' }, signGame: 'hk4e' },
    { body: { act_id: 'e202311201442471', region: 'cn_qd01', uid: '500000001' }, signGame: 'hk4e' },
    { body: { act_id: 'e202304121516551', region: 'prod_gf_cn', uid: '100000002' }, signGame: 'hkrpg' },
    { body: { act_id: 'e202304121516551', region: 'prod_qd_cn', uid: '500000002' }, signGame: 'hkrpg' },
  ]);
  assert.equal(requests.every((r) => r.accountId === 'acc-dual'), true);

  // 5) Re-run returning -5003 -> ALREADY_DONE idempotency
  returnAlreadySigned = true;
  const repeatRes = await adapter.runGameCheckins(bridge, account, { localDate: '2026-12-20' });
  assert.equal(repeatRes.status, RUN_STATUS.ALREADY_DONE);
  assert.equal(repeatRes.results.every((r) => r.status === RUN_STATUS.ALREADY_DONE), true);

  // 6) Auth expired (-100) -> NEEDS_LOGIN
  const expiredVault = makeVaultBridge(
    { 'miyoushe:acc-dual': { cookie_token: 'expired', account_id: '123456' } },
    async () => makeJsonResponse({ retcode: -100, message: 'Please login' }),
  );
  const expiredRes = await adapter.runGameCheckins(expiredVault.bridge, account, { localDate: '2026-12-20' });
  assert.equal(expiredRes.status, RUN_STATUS.NEEDS_LOGIN);
});

test('Geetest / risk-control challenge immediately returns NEEDS_HUMAN_VERIFICATION with 0 retries', async () => {
  const account = {
    accountId: 'acc-risk',
    adapterId: 'miyoushe',
    channel: 'official',
    enabledGames: ['genshin', 'hsr'],
  };
  const creds = {
    'miyoushe:acc-risk': {
      cookie_token: 'ct_ok',
      ltuid: '111',
      ltoken: 'lt_ok',
      stoken: 'st_ok',
      stuid: '111',
    },
  };

  // Case A: retcode 1034 on first sign request -> stops immediately (2 role lookups + 1 sign = 3 requests total, 0 retries)
  const caseA = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('getUserGameRolesByCookie')) return makeBoundRolesResponses(req.url);
    return makeJsonResponse({ retcode: 1034, message: '验证码触发', data: null });
  });
  const adapter = createMiyousheAdapter();
  const resA = await adapter.runGameCheckins(caseA.bridge, account, { localDate: '2026-12-20' });
  assert.equal(resA.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
  assert.ok(resA.humanVerifyUrl);
  assert.equal(caseA.requests.filter((r) => r.url.includes('/event/luna/sign')).length, 1, 'must make 0 retries');

  // Case B: retcode 0 with is_risk: true and gt non-empty
  const caseB = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('getUserGameRolesByCookie')) return makeBoundRolesResponses(req.url);
    return makeJsonResponse({
      retcode: 0,
      message: 'OK',
      data: { code: '', risk_code: 375, gt: 'gt_hash_xyz', challenge: 'chal_xyz', is_risk: true },
    });
  });
  const resB = await adapter.runGameCheckins(caseB.bridge, account, { localDate: '2026-12-20' });
  assert.equal(resB.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
  assert.equal(caseB.requests.filter((r) => r.url.includes('/event/luna/sign')).length, 1, 'must make 0 retries');

  // Case C: retcode 5003 (positive, NOT -5003) and 10035
  for (const riskRetcode of [5003, 10035]) {
    const caseC = makeVaultBridge(creds, async (req) => {
      if (req.url.includes('getUserGameRolesByCookie')) return makeBoundRolesResponses(req.url);
      return makeJsonResponse({ retcode: riskRetcode, message: 'risk', data: null });
    });
    const resC = await adapter.runGameCheckins(caseC.bridge, account, { localDate: '2026-12-20' });
    assert.equal(resC.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
    assert.equal(caseC.requests.filter((r) => r.url.includes('/event/luna/sign')).length, 1);
  }

  // Case D: forum task hitting 1034 stops immediately with 0 retries
  const caseD = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('getUserMissionsState')) {
      return makeJsonResponse({
        retcode: 0,
        data: {
          states: [
            { mission_id: 58, happened_times: 0, total_times: 1, is_get_award: false },
            { mission_id: 59, happened_times: 0, total_times: 3, is_get_award: false },
            { mission_id: 60, happened_times: 0, total_times: 5, is_get_award: false },
            { mission_id: 61, happened_times: 0, total_times: 1, is_get_award: false },
          ],
        },
      });
    }
    return makeJsonResponse({ retcode: 1034, message: 'geetest', data: null });
  });
  const resD = await adapter.runForumTasks(caseD.bridge, account, {
    sleep: async () => {},
    localDate: '2026-12-20',
  });
  assert.equal(resD.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
  assert.ok(resD.humanVerifyUrl);
  assert.equal(caseD.requests.length, 2, 'must halt immediately on 1034 during forum signIn');
});

test('MiYouBi forum tasks enforce randomized sleep throttling, request cap, and ALREADY_DONE short-circuit', async () => {
  const account = {
    accountId: 'acc-forum',
    adapterId: 'miyoushe',
    channel: 'official',
  };
  const creds = {
    'miyoushe:acc-forum': {
      stoken: 'st_forum',
      stuid: '77777',
      mid: 'mid_77',
    },
  };

  // 1) All 4 daily tasks remaining -> 1 missions + 1 sign + 1 list + 3 reads + 5 likes + 1 share = 12 requests
  const sleeps = [];
  let randIdx = 0;
  const randSeq = [0.0, 0.25, 0.5, 0.75, 1.0];
  const fullRun = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('getUserMissionsState')) {
      return makeJsonResponse({
        retcode: 0,
        data: {
          states: [
            { mission_id: 58, happened_times: 0, total_times: 1, is_get_award: false },
            { mission_id: 59, happened_times: 0, total_times: 3, is_get_award: false },
            { mission_id: 60, happened_times: 0, total_times: 5, is_get_award: false },
            { mission_id: 61, happened_times: 0, total_times: 1, is_get_award: false },
          ],
        },
      });
    }
    if (req.url.includes('getForumPostList')) {
      return makeJsonResponse({
        retcode: 0,
        data: {
          list: [101, 102, 103, 104, 105, 106].map((id) => ({ post: { post_id: String(id) } })),
        },
      });
    }
    return makeJsonResponse({ retcode: 0, message: 'OK', data: {} });
  });

  const adapter = createMiyousheAdapter({
    delayRange: [100, 200],
    random: () => randSeq[randIdx++ % randSeq.length],
  });
  const res = await adapter.runForumTasks(fullRun.bridge, account, {
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    localDate: '2026-12-20',
  });
  assert.equal(res.status, RUN_STATUS.SUCCESS);
  assert.equal(fullRun.requests.length, 12);
  assert.ok(fullRun.requests.length <= 20);
  assert.equal(fullRun.requests.filter((r) => r.url.includes('/apihub/app/api/signIn')).length, 1);
  assert.equal(fullRun.requests.filter((r) => r.url.includes('/post/wapi/getPostFull')).length, 3);
  assert.equal(fullRun.requests.filter((r) => r.url.includes('/apihub/sapi/upvotePost')).length, 5);
  assert.equal(fullRun.requests.filter((r) => r.url.includes('/apihub/api/getShareConf')).length, 1);
  assert.equal(sleeps.length, 9, 'must sleep between every action step (10 actions -> 9 gaps)');
  for (const ms of sleeps) {
    assert.ok(ms >= 100 && ms <= 200, `sleep ${ms}ms out of range [100, 200]`);
  }

  // 2) maxRequestsPerRun strictly caps total HTTP requests
  const cappedRun = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('getUserMissionsState')) {
      return makeJsonResponse({
        retcode: 0,
        data: {
          states: [
            { mission_id: 58, happened_times: 0, total_times: 1, is_get_award: false },
            { mission_id: 59, happened_times: 0, total_times: 3, is_get_award: false },
            { mission_id: 60, happened_times: 0, total_times: 5, is_get_award: false },
            { mission_id: 61, happened_times: 0, total_times: 1, is_get_award: false },
          ],
        },
      });
    }
    if (req.url.includes('getForumPostList')) {
      return makeJsonResponse({
        retcode: 0,
        data: { list: [101, 102, 103, 104, 105].map((id) => ({ post: { post_id: String(id) } })) },
      });
    }
    return makeJsonResponse({ retcode: 0, data: {} });
  });
  const cappedAdapter = createMiyousheAdapter({ maxRequestsPerRun: 5, delayRange: [0, 0] });
  const cappedRes = await cappedAdapter.runForumTasks(cappedRun.bridge, account, {
    sleep: async () => {},
    localDate: '2026-12-20',
  });
  assert.equal(cappedRun.requests.length, 5);
  assert.equal(cappedRes.cappedByBudget, true);
  assert.equal(cappedRes.status, RUN_STATUS.SUCCESS);

  // 2b) maxRequestsPerRun: 1 performs 0 actions -> FAILED with cappedByBudget: true
  const budgetOneRun = makeVaultBridge(creds, async () =>
    makeJsonResponse({
      retcode: 0,
      data: {
        states: [
          { mission_id: 58, happened_times: 0, total_times: 1, is_get_award: false },
          { mission_id: 59, happened_times: 0, total_times: 3, is_get_award: false },
          { mission_id: 60, happened_times: 0, total_times: 5, is_get_award: false },
          { mission_id: 61, happened_times: 0, total_times: 1, is_get_award: false },
        ],
      },
    }),
  );
  const budgetOneAdapter = createMiyousheAdapter({ maxRequestsPerRun: 1, delayRange: [0, 0] });
  const budgetOneRes = await budgetOneAdapter.runForumTasks(budgetOneRun.bridge, account, {
    sleep: async () => {},
    localDate: '2026-12-20',
  });
  assert.equal(budgetOneRun.requests.length, 1);
  assert.equal(budgetOneRes.status, RUN_STATUS.FAILED);
  assert.equal(budgetOneRes.cappedByBudget, true);
  assert.equal(
    budgetOneRes.completed.sign +
      budgetOneRes.completed.read +
      budgetOneRes.completed.like +
      budgetOneRes.completed.share,
    0,
  );

  // 3) Daily quotas already met -> ALREADY_DONE with 1 request and 0 sleeps
  const doneSleeps = [];
  const doneRun = makeVaultBridge(creds, async () =>
    makeJsonResponse({
      retcode: 0,
      data: {
        states: [
          { mission_id: 58, happened_times: 1, total_times: 1, is_get_award: true },
          { mission_id: 59, happened_times: 3, total_times: 3, is_get_award: true },
          { mission_id: 60, happened_times: 5, total_times: 5, is_get_award: true },
          { mission_id: 61, happened_times: 1, total_times: 1, is_get_award: true },
        ],
      },
    }),
  );
  const doneRes = await adapter.runForumTasks(doneRun.bridge, account, {
    sleep: async (ms) => doneSleeps.push(ms),
    localDate: '2026-12-20',
  });
  assert.equal(doneRes.status, RUN_STATUS.ALREADY_DONE);
  assert.equal(doneRun.requests.length, 1);
  assert.equal(doneSleeps.length, 0);

  // 4) Missing stoken returns NEEDS_LOGIN with 0 requests
  const noStoken = makeVaultBridge({ 'miyoushe:acc-forum': { cookie_token: 'only_game' } });
  const noStokenRes = await adapter.runForumTasks(noStoken.bridge, account, {
    sleep: async () => {},
    localDate: '2026-12-20',
  });
  assert.equal(noStokenRes.status, RUN_STATUS.NEEDS_LOGIN);
  assert.equal(noStoken.requests.length, 0);
});

test('fetchDailyNotes normalizes Genshin & HSR into GameDailyNote compatible with projectDailyNote and isolates sibling 1034', async () => {
  const fixedNowMs = Date.parse('2026-12-20T08:00:00.000Z');
  const account = {
    accountId: 'acc-notes',
    adapterId: 'miyoushe',
    channel: 'official',
    enabledGames: ['genshin', 'hsr'],
  };
  const creds = {
    'miyoushe:acc-notes': {
      cookie: 'ltuid=55555; ltoken=lt_notes; cookie_token=ct_notes',
    },
  };

  const { bridge, requests } = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('getUserGameRolesByCookie')) {
      const biz = new URL(req.url).searchParams.get('game_biz');
      if (biz === 'hk4e_cn') {
        return makeJsonResponse({
          retcode: 0,
          data: {
            list: [{ game_biz: 'hk4e_cn', region: 'cn_gf01', game_uid: '100000001', nickname: '旅行者' }],
          },
        });
      }
      return makeJsonResponse({
        retcode: 0,
        data: {
          list: [{ game_biz: 'hkrpg_cn', region: 'prod_gf_cn', game_uid: '100000002', nickname: '开拓者' }],
        },
      });
    }
    if (req.url.includes('/genshin/api/dailyNote')) {
      return makeJsonResponse({
        retcode: 0,
        data: {
          current_resin: 160,
          max_resin: 200,
          resin_recovery_time: '19200',
          finished_task_num: 4,
          total_task_num: 4,
          is_extra_task_reward_received: true,
          remain_resin_discount_num: 2,
          resin_discount_num_limit: 3,
          current_home_coin: 2400,
          max_home_coin: 2400,
          current_expedition_num: 5,
          max_expedition_num: 5,
          expeditions: [{ status: 'Finished' }, { status: 'Ongoing' }],
        },
      });
    }
    if (req.url.includes('/hkrpg/api/note')) {
      return makeJsonResponse({
        retcode: 0,
        data: {
          current_stamina: 240,
          max_stamina: 300,
          stamina_recover_time: 21600,
          current_reserve_stamina: 1200,
          is_reserve_stamina_full: false,
          current_train_score: 500,
          max_train_score: 500,
          weekly_cocoon_cnt: 1,
          weekly_cocoon_limit: 3,
          current_rogue_score: 14000,
          max_rogue_score: 14000,
        },
      });
    }
    return makeJsonResponse({ retcode: 0, data: {} });
  });

  const adapter = createMiyousheAdapter({ clock: () => fixedNowMs });
  const res = await adapter.fetchDailyNotes(bridge, account, { localDate: '2026-12-20' });
  assert.equal(res.status, RUN_STATUS.SUCCESS);
  assert.equal(res.notes.length, 2);

  // Verify DS v2 header sent on daily note requests
  const giReq = requests.find((r) => r.url.includes('/genshin/api/dailyNote'));
  const hsrReq = requests.find((r) => r.url.includes('/hkrpg/api/note'));
  assert.match(giReq.headers.DS, /^\d+,\d{6},[0-9a-f]{32}$/);
  assert.match(hsrReq.headers.DS, /^\d+,\d{6},[0-9a-f]{32}$/);

  const gi = res.notes.find((n) => n.gameId === 'genshin');
  assert.equal(gi.accountId, 'acc-notes');
  assert.equal(gi.uid, '100000001');
  assert.equal(gi.nickname, '旅行者');
  assert.equal(gi.source, 'api');
  assert.equal(gi.stamina.label, '原粹树脂');
  assert.equal(gi.stamina.current, 160);
  assert.equal(gi.stamina.max, 200);
  assert.equal(gi.stamina.recoverySecPerPt, 480);
  assert.deepEqual(gi.dailies, { label: '每日委托', current: 4, max: 4, claimed: true });
  assert.deepEqual(gi.weeklyBosses, { label: '周本减半', remaining: 2, max: 3 });
  assert.equal(gi.extras.some((e) => e.label === '洞天宝钱' && e.valueText === '2400/2400'), true);
  assert.equal(gi.extras.some((e) => e.label === '探索派遣' && e.valueText.includes('5/5')), true);

  const giProjected = projectDailyNote(gi, fixedNowMs + 4 * 3600 * 1000);
  assert.equal(giProjected.projectedCurrent, 190);
  assert.equal(giProjected.isNearCap, true);
  assert.equal(giProjected.remainingSecToFull, 10 * 480);

  const hsr = res.notes.find((n) => n.gameId === 'hsr');
  assert.equal(hsr.accountId, 'acc-notes');
  assert.equal(hsr.uid, '100000002');
  assert.equal(hsr.nickname, '开拓者');
  assert.equal(hsr.source, 'api');
  assert.equal(hsr.stamina.label, '开拓力');
  assert.equal(hsr.stamina.current, 240);
  assert.equal(hsr.stamina.max, 300);
  assert.equal(hsr.stamina.recoverySecPerPt, 360);
  assert.deepEqual(hsr.stamina.reserve, { label: '后备开拓力', current: 1200, max: 2400 });
  assert.deepEqual(hsr.dailies, { label: '每日实训', current: 500, max: 500, claimed: true });
  assert.deepEqual(hsr.weeklyBosses, { label: '历战余响', remaining: 1, max: 3 });
  assert.equal(hsr.extras.some((e) => e.label === '后备开拓力' && e.valueText === '1200/2400'), true);
  assert.equal(hsr.extras.some((e) => e.label === '模拟宇宙' && e.valueText === '14000/14000'), true);

  const hsrProjected = projectDailyNote(hsr, fixedNowMs + 3 * 3600 * 1000);
  assert.equal(hsrProjected.projectedCurrent, 270);
  assert.equal(hsrProjected.isNearCap, true);
  assert.equal(hsrProjected.remainingSecToFull, 30 * 360);

  // Sibling isolation: Genshin 1034 skips remaining Genshin roles while HSR note still succeeds
  const dualGenshinBridge = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('getUserGameRolesByCookie')) {
      const biz = new URL(req.url).searchParams.get('game_biz');
      if (biz === 'hk4e_cn') {
        return makeJsonResponse({
          retcode: 0,
          data: {
            list: [
              { game_biz: 'hk4e_cn', region: 'cn_gf01', game_uid: '100000001', nickname: '官服旅行者' },
              { game_biz: 'hk4e_cn', region: 'cn_qd01', game_uid: '500000001', nickname: 'B服旅行者' },
            ],
          },
        });
      }
      return makeJsonResponse({
        retcode: 0,
        data: {
          list: [{ game_biz: 'hkrpg_cn', region: 'prod_gf_cn', game_uid: '100000002', nickname: '开拓者' }],
        },
      });
    }
    if (req.url.includes('/genshin/api/dailyNote')) {
      return makeJsonResponse({ retcode: 1034, message: 'risk', data: null });
    }
    if (req.url.includes('/hkrpg/api/note')) {
      return makeJsonResponse({
        retcode: 0,
        data: {
          current_stamina: 240,
          max_stamina: 300,
          stamina_recover_time: 21600,
          current_reserve_stamina: 1200,
          is_reserve_stamina_full: false,
          current_train_score: 500,
          max_train_score: 500,
          weekly_cocoon_cnt: 1,
          weekly_cocoon_limit: 3,
          current_rogue_score: 14000,
          max_rogue_score: 14000,
        },
      });
    }
    return makeJsonResponse({ retcode: 0, data: {} });
  });
  const partialRes = await adapter.fetchDailyNotes(dualGenshinBridge.bridge, account, {
    localDate: '2026-12-20',
  });
  assert.equal(partialRes.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
  assert.ok(partialRes.humanVerifyUrl);
  assert.equal(partialRes.notes.length, 1);
  assert.equal(partialRes.notes[0].gameId, 'hsr');
  assert.equal(
    dualGenshinBridge.requests.filter((r) => r.url.includes('/genshin/api/dailyNote')).length,
    1,
    'must skip 2nd Genshin role after 1034 on 1st Genshin role',
  );
});

test('default registry wiring, orchestrator adapterId injection, and zero-Node-global UMD bundle', async () => {
  // 1) Default registry wires real miyoushe adapter while overrides still take precedence
  const defaultMiyoushe = ADAPTER_REGISTRY.get('miyoushe');
  assert.equal(typeof defaultMiyoushe.loginByQrOrWebView, 'function');

  const overridden = createAdapterRegistry({
    miyoushe: {
      async runGameCheckins() {
        return { status: RUN_STATUS.ALREADY_DONE, custom: true };
      },
    },
  });
  const overrideRes = await overridden.get('miyoushe').runGameCheckins({}, { accountId: 'x' });
  assert.equal(overrideRes.custom, true);

  // 2) Orchestrator wraps bridge.http.request and injects adapterId: 'miyoushe'
  const store = createAccountStore(null, { clock: () => Date.parse('2026-12-20T09:00:00Z') });
  const acc = store.addAccount({
    adapterId: 'miyoushe',
    alias: 'Orchestrator MiYouShe',
    channel: 'official',
    enabledGames: ['genshin'],
    enableForumTasks: false,
    enableDailyNote: false,
  });

  const { bridge, requests } = makeVaultBridge(
    {
      [`miyoushe:${acc.accountId}`]: { cookie_token: 'ct', ltuid: '1', ltoken: 'lt' },
    },
    async (req) => {
      if (req.url.includes('getUserGameRolesByCookie')) {
        return makeJsonResponse({
          retcode: 0,
          data: { list: [{ game_biz: 'hk4e_cn', region: 'cn_gf01', game_uid: '100001', nickname: 'T' }] },
        });
      }
      return makeJsonResponse({ retcode: 0, data: { code: 'ok', is_risk: false, risk_code: 0, gt: '' } });
    },
  );

  const orch = createCommunityOrchestrator({
    bridge,
    store,
    sleep: async () => {},
  });
  const runRes = await orch.runAccount(acc.accountId);
  assert.equal(runRes.status, RUN_STATUS.SUCCESS);
  assert.ok(requests.length >= 2);
  assert.equal(requests.every((r) => r.adapterId === 'miyoushe'), true);

  // 3) UMD bundle builds cleanly and runs without any Node globals or collisions
  const bundleCode = buildCommunityCoreBundle();
  const sandbox = {};
  new Function('globalThis', 'window', bundleCode)(sandbox, sandbox);
  const core = sandbox.OmniCommunityCore;
  assert.equal(typeof core.createMiyousheAdapter, 'function');
  assert.equal(typeof core.createMiyousheDsHeader, 'function');
  assert.equal(typeof core.createMiyousheDs2Header, 'function');
  assert.equal(typeof core.ADAPTER_REGISTRY.get('miyoushe').loginByQrOrWebView, 'function');
  assert.match(core.createMiyousheDsHeader({ timestampSec: 1700000000, randStr: 'zzz111' }), /^1700000000,zzz111,[0-9a-f]{32}$/);

  // 4) Zero Node/browser globals inside new source files
  for (const rel of [
    'packages/community-core/src/adapters/miyoushe-ds.mjs',
    'packages/community-core/src/adapters/miyoushe.mjs',
  ]) {
    const code = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    assert.equal(/\bfrom\s+['"]node:/.test(code) || /import\s*\(\s*['"]node:/.test(code), false, `${rel} must not import node:*`);
    assert.equal(/\bwindow\./.test(code), false, `${rel} must not reference window.*`);
    assert.equal(/\bdocument\./.test(code), false, `${rel} must not reference document.*`);
  }
});

test('error guards: failed role/mission lookups never misreport ALREADY_DONE or spin, empty recovery time falls back', async () => {
  const fixedNowMs = Date.parse('2026-12-20T08:00:00.000Z');
  const account = {
    accountId: 'acc-edge',
    adapterId: 'miyoushe',
    channel: 'official',
    enabledGames: ['genshin'],
  };
  const creds = {
    'miyoushe:acc-edge': {
      cookie_token: 'ct_edge',
      ltuid: '1',
      ltoken: 'lt_edge',
      stoken: 'st_edge',
      stuid: '1',
    },
  };
  const adapter = createMiyousheAdapter({ clock: () => fixedNowMs, sleep: async () => {} });

  // 1) Role lookup non-JSON/HTTP failure -> FAILED (not ALREADY_DONE)
  const roleFail = makeVaultBridge(creds, async () => ({
    ok: false,
    status: 502,
    headers: {},
    text: '<html>Bad Gateway</html>',
    json: null,
  }));
  const roleFailRes = await adapter.runGameCheckins(roleFail.bridge, account);
  assert.equal(roleFailRes.status, RUN_STATUS.FAILED);

  // 2) Forum missions lookup failure -> FAILED after 1 request (no blind 11-request loop)
  const missionFail = makeVaultBridge(creds, async () =>
    makeJsonResponse({ retcode: -1, message: 'server busy' }),
  );
  const missionFailRes = await adapter.runForumTasks(missionFail.bridge, account, { sleep: async () => {} });
  assert.equal(missionFailRes.status, RUN_STATUS.FAILED);
  assert.equal(missionFail.requests.length, 1);

  // 3) Empty resin_recovery_time string falls back to (max - current) * 480s
  const emptyRecovery = makeVaultBridge(creds, async (req) => {
    if (req.url.includes('getUserGameRolesByCookie')) {
      return makeJsonResponse({
        retcode: 0,
        data: { list: [{ game_biz: 'hk4e_cn', region: 'cn_gf01', game_uid: '100000099', nickname: 'Edge' }] },
      });
    }
    return makeJsonResponse({
      retcode: 0,
      data: {
        current_resin: 160,
        max_resin: 200,
        resin_recovery_time: '',
        finished_task_num: 0,
        total_task_num: 4,
      },
    });
  });
  const noteRes = await adapter.fetchDailyNotes(emptyRecovery.bridge, account);
  assert.equal(noteRes.status, RUN_STATUS.SUCCESS);
  assert.equal(
    noteRes.notes[0].stamina.fullAtIso,
    new Date(fixedNowMs + 40 * 480 * 1000).toISOString(),
  );
});
