import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ADAPTER_MODES,
  ADAPTER_REGISTRY,
  RUN_STATUS,
  createAccountStore,
  createAdapterRegistry,
  createCommunityOrchestrator,
  createNteAdapter,
  sanitizeBackupPayload,
} from '../packages/community-core/src/index.mjs';
import { buildCommunityCoreBundle, writeCommunityCoreBundle } from '../tools/lib/bundle-community-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DESKTOP_SRC = path.join(REPO_ROOT, 'apps', 'desktop', 'src');
const ANDROID_ROOT = path.join(REPO_ROOT, 'apps', 'android');
const require = createRequire(import.meta.url);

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

function makeVaultBridge(initialSecrets = {}, handler = async () => makeJsonResponse({ code: 0, data: {} })) {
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
        return { completed: true, partition: `persist:community-${payload.adapterId}-${payload.accountId}` };
      },
      async openHumanVerify(payload) {
        return { completed: true, partition: `persist:community-${payload.adapterId}-${payload.accountId}` };
      },
    },
  };

  return { bridge, requests, authCalls, vaultSetCalls, vaultMap };
}

test('1. exact 4 real community adapters registered by default and bundled cleanly with zero Node globals', () => {
  const ids = ADAPTER_REGISTRY.list().map((a) => a.id);
  assert.deepEqual(ids, ['miyoushe', 'kurobbs', 'skland', 'nte']);
  assert.equal(typeof createNteAdapter, 'function');
  assert.equal(ADAPTER_REGISTRY.get('silver-palace'), null);

  const nte = ADAPTER_REGISTRY.get('nte');
  assert.equal(nte.nameZh, '塔吉多');
  assert.equal(nte.mode, ADAPTER_MODES.API_WITH_WEBVIEW_FALLBACK);
  assert.deepEqual(nte.allowedHosts, ['bbs-api.tajiduo.com', 'www.tajiduo.com', 'tajiduo.com', 'yh.wanmei.com', 'user.laohu.com']);
  assert.equal(nte.loginUrl, 'https://www.tajiduo.com/bbs/index.html#/home?id=2');
  assert.equal(nte.checkinPortalUrl, nte.loginUrl);
  assert.deepEqual(nte.supportedGames, ['nte']);

  // Check UMD bundle evaluates cleanly with zero Node globals and exports exact 4 community adapters.
  const bundleCode = buildCommunityCoreBundle();
  assert.ok(!/\brequire\s*\(/.test(bundleCode), 'bundle must not contain require()');
  assert.ok(!/from\s+['"]node:/.test(bundleCode), 'bundle must not reference node:* imports');
  const sandbox = {};
  new Function('globalThis', 'window', bundleCode)(sandbox, sandbox);
  const core = sandbox.OmniCommunityCore;
  assert.equal(typeof core.createNteAdapter, 'function');
  assert.equal(core.createSilverPalaceAdapter, undefined);
  assert.deepEqual(
    core.ADAPTER_REGISTRY.list().map((a) => a.id),
    ['miyoushe', 'kurobbs', 'skland', 'nte'],
  );

  // Check source purity of nte adapter.
  const src = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'community-core', 'src', 'adapters', 'nte.mjs'), 'utf8');
  assert.ok(!/\bfrom\s+['"]node:/.test(src), 'nte.mjs must not import node:*');
  assert.ok(!/\brequire\s*\(/.test(src), 'nte.mjs must not call require()');
  assert.ok(!/\bwindow\./.test(src), 'nte.mjs must not reference window.*');
  assert.ok(!/\bdocument\./.test(src), 'nte.mjs must not reference document.*');
});

test('default login targets agree across bundled clients, direct adapter calls and Electron launch', async t => {
  const expected = {
    miyoushe: 'https://user.mihoyo.com/#/login',
    kurobbs: 'https://www.kurobbs.com/mc/home/9',
    skland: 'https://www.skland.com/',
    nte: 'https://www.tajiduo.com/bbs/index.html#/home?id=2',
  };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-login-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bundle = writeCommunityCoreBundle(path.join(dir, 'community-core.js'));
  const sandbox = {};
  new Function('globalThis', fs.readFileSync(bundle, 'utf8'))(sandbox);
  const core = sandbox.OmniCommunityCore;
  const android = JSON.parse(fs.readFileSync(path.join(dir, 'login-rules.json'), 'utf8'));
  const { createDesktopCommunityBridge } = require(path.join(DESKTOP_SRC, 'community-bridge.cjs'));
  const launches = [];
  const bridge = createDesktopCommunityBridge({ core, openWindow: async opts => {
    launches.push(opts.url);
    return { completed: false };
  } });
  for (const adapter of core.DEFAULT_ADAPTERS) {
    const id = adapter.id;
    assert.equal(adapter.loginUrl, expected[id]);
    assert.equal(android[id].loginUrl, expected[id]);
    assert.equal(ADAPTER_REGISTRY.get(id).loginUrl, expected[id]);
    assert.equal(core.assertAllowedHost(adapter, adapter.loginUrl), expected[id]);
    const account = { adapterId: id, accountId: 'test' };
    await bridge.interactiveWebView.openAuth(account);
    await adapter.loginByQrOrWebView(bridge, account);
    assert.deepEqual(launches.splice(0), [expected[id], expected[id]]);
  }
});

test('2. nte adapter handles auth, check-in, already-done, risk 0-retry allowlist, forum throttling, DailyNote, and 500 degradation', async () => {
  const fixedNow = Date.parse('2026-12-20T08:00:00.000Z');
  const nte = createNteAdapter({
    clock: () => fixedNow,
    random: () => Number.NaN, // NaN-safe random check
    delayRange: [100, 300],
    maxRequestsPerRun: 1,
  });
  const account = { accountId: 'nte-1', adapterId: 'nte', alias: '异环测试号', channel: 'official' };

  // Missing vault -> NEEDS_LOGIN with 0 HTTP requests
  {
    const { bridge, requests } = makeVaultBridge();
    assert.equal((await nte.inspectAccount(bridge, account)).status, RUN_STATUS.NEEDS_LOGIN);
    assert.equal((await nte.runGameCheckins(bridge, account)).status, RUN_STATUS.NEEDS_LOGIN);
    assert.equal((await nte.runForumTasks(bridge, account)).status, RUN_STATUS.NEEDS_LOGIN);
    const noteRes = await nte.fetchDailyNotes(bridge, account);
    assert.equal(noteRes.status, RUN_STATUS.NEEDS_LOGIN);
    assert.deepEqual(noteRes.notes, []);
    assert.equal(requests.length, 0);
  }

  // loginByQrOrWebView must NOT clobber existing credentials when openAuth returns unusable cookies
  {
    const existing = { token: 'good-existing-token' };
    const { bridge, vaultSetCalls } = makeVaultBridge({ 'nte:nte-1': existing });
    bridge.interactiveWebView.openAuth = async () => ({
      completed: true,
      cookies: [],
      cookiesByHost: {},
      localStorage: {},
    });
    const loginRes = await nte.loginByQrOrWebView(bridge, account);
    assert.equal(loginRes.status, RUN_STATUS.SUCCESS, 'valid existing credential remains usable');
    assert.equal(vaultSetCalls.length, 0, 'empty auth payload must not overwrite existing vault');
  }
  {
    const { bridge, vaultSetCalls } = makeVaultBridge();
    bridge.interactiveWebView.openAuth = async () => ({
      completed: true,
      cookies: [{ name: '', value: '' }],
      cookiesByHost: { 'www.tajiduo.com': '   ' },
    });
    const loginRes = await nte.loginByQrOrWebView(bridge, account);
    assert.equal(loginRes.status, RUN_STATUS.NEEDS_LOGIN);
    assert.equal(vaultSetCalls.length, 0, 'unusable cookies must not be written to vault');
  }

  // Check-in success, already-done, 401 -> NEEDS_LOGIN, 500 -> DEGRADED_WEBVIEW
  {
    const { bridge, requests } = makeVaultBridge(
      { 'nte:nte-1': { tjdToken: 'tjd-tok-secret' } },
      async (req) => {
        assert.equal(req.headers.platform, 'android');
        if (req.url === 'https://bbs-api.tajiduo.com/usercenter/api/v2/getGameRoles') {
          return makeJsonResponse({ code: 0, data: { roles: [{ uid: '777', nickname: '鉴定师', level: 30 }] } });
        }
        if (req.url === 'https://bbs-api.tajiduo.com/apihub/awapi/sign') {
          return makeJsonResponse({ code: 0, message: '签到成功' });
        }
        if (req.url === 'https://bbs-api.tajiduo.com/apihub/api/dailyNote') {
          return makeJsonResponse({
            code: 0,
            data: {
              uid: '777',
              nickname: '鉴定师',
              stamina: { current: 222, max: 240, completeRecoveryTime: 0 },
              dailies: { current: 3, max: 4, claimed: false },
              weeklyBosses: { remaining: 2, max: 3 },
              extras: [{ label: '委托', valueText: '1/3', status: 'ok' }],
            },
          });
        }
        return makeJsonResponse({ code: 0, data: {} });
      },
    );
    const insp = await nte.inspectAccount(bridge, account);
    assert.equal(insp.status, RUN_STATUS.SUCCESS);
    assert.equal(insp.roles.length, 1);

    const sign = await nte.runGameCheckins(bridge, account);
    assert.equal(sign.status, RUN_STATUS.SUCCESS);

    const noteRes = await nte.fetchDailyNotes(bridge, account);
    assert.equal(noteRes.status, RUN_STATUS.SUCCESS);
    assert.equal(noteRes.notes.length, 1);
    assert.equal(noteRes.notes[0].gameId, 'nte');
    assert.equal(noteRes.notes[0].stamina.label, '活力');
    assert.equal(noteRes.notes[0].stamina.current, 222);
    assert.equal(noteRes.notes[0].stamina.max, 240);
    assert.equal(noteRes.notes[0].source, 'api');
    assert.ok(noteRes.notes[0].stamina.fullAtIso, 'safe fallback fullAtIso when completeRecoveryTime is 0');
    assert.equal(requests[0].headers.Authorization, 'Bearer tjd-tok-secret');
  }

  // Already done
  {
    const { bridge } = makeVaultBridge(
      { 'nte:nte-1': { cookiesByHost: { 'bbs-api.tajiduo.com': 'sid=abc' } } },
      async () => makeJsonResponse({ code: 10001, message: '今日已签到' }),
    );
    assert.equal((await nte.runGameCheckins(bridge, account)).status, RUN_STATUS.ALREADY_DONE);
  }

  // Risk verification: 0 retries + allowlist verifyUrl (rejects evil host, falls back to official portal)
  {
    const { bridge, requests } = makeVaultBridge(
      { 'nte:nte-1': { token: 'nte-tok' } },
      async () =>
        makeJsonResponse({
          code: 10003,
          message: '请完成滑块验证',
          data: { verifyUrl: 'https://evil.example.com/phish' },
        }),
    );
    const res = await nte.runGameCheckins(bridge, account);
    assert.equal(res.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
    assert.equal(res.humanVerifyUrl, nte.checkinPortalUrl);
    assert.equal(requests.length, 1, 'risk hit must do 0 automatic retries');
  }

  // Forum budget cap: maxRequestsPerRun=1 hits cap after GET tasks -> FAILED when totalCompleted === 0
  {
    const sleeps = [];
    const { bridge } = makeVaultBridge(
      { 'nte:nte-1': { token: 'nte-tok' } },
      async (req) => {
        if (req.url === 'https://bbs-api.tajiduo.com/apihub/api/signin') {
          return makeJsonResponse({ code: 0, data: { tasks: [{ id: 't1', title: '浏览', completed: false }] } });
        }
        return makeJsonResponse({ code: 0, data: {} });
      },
    );
    const forumRes = await nte.runForumTasks(bridge, account, { sleep: async (ms) => sleeps.push(ms) });
    assert.equal(forumRes.cappedByBudget, true);
    assert.equal(forumRes.status, RUN_STATUS.FAILED);
  }

  // Forum pacing with NaN-safe random
  {
    const nteMulti = createNteAdapter({ clock: () => fixedNow, random: () => Number.NaN, delayRange: [100, 300] });
    const sleeps = [];
    const { bridge } = makeVaultBridge(
      { 'nte:nte-1': { token: 'nte-tok' } },
      async (req) => {
        if (req.url === 'https://bbs-api.tajiduo.com/apihub/api/signin') {
          return makeJsonResponse({
            code: 0,
            data: {
              tasks: [
                { id: 't1', completed: false },
                { id: 't2', completed: false },
              ],
            },
          });
        }
        return makeJsonResponse({ code: 0, data: {} });
      },
    );
    const forumRes = await nteMulti.runForumTasks(bridge, account, { sleep: async (ms) => sleeps.push(ms) });
    assert.equal(forumRes.status, RUN_STATUS.SUCCESS);
    assert.ok(sleeps.length >= 1 && sleeps.every((ms) => Number.isFinite(ms) && ms >= 100 && ms <= 300));
  }

  // HTTP 500 -> graceful DEGRADED_WEBVIEW across inspect, check-in, forum, daily-note
  {
    const { bridge } = makeVaultBridge(
      { 'nte:nte-1': { token: 'nte-tok' } },
      async () => makeJsonResponse({ message: 'Internal Server Error' }, 500),
    );
    assert.equal((await nte.inspectAccount(bridge, account)).status, RUN_STATUS.DEGRADED_WEBVIEW);
    const c = await nte.runGameCheckins(bridge, account);
    assert.equal(c.status, RUN_STATUS.DEGRADED_WEBVIEW);
    assert.equal(c.portalUrl, nte.checkinPortalUrl);
    assert.equal((await nte.runForumTasks(bridge, account)).status, RUN_STATUS.DEGRADED_WEBVIEW);
    const n = await nte.fetchDailyNotes(bridge, account);
    assert.equal(n.status, RUN_STATUS.DEGRADED_WEBVIEW);
    assert.deepEqual(n.notes, []);
  }
});

test('3. Review Focus #3: mixed 4-adapter E2E runAll() succeeds for miyoushe/kurobbs/skland while nte 500 degrades cleanly', async () => {
  const fixedNow = Date.parse('2026-12-20T08:00:00.000Z');
  const store = createAccountStore(null, { clock: () => fixedNow });
  store.addAccount({ adapterId: 'miyoushe', alias: '米游社主号', channel: 'official', enabledGames: ['genshin', 'hsr'] });
  store.addAccount({ adapterId: 'kurobbs', alias: '库街区主号', channel: 'official', enabledGames: ['wuwa'] });
  store.addAccount({ adapterId: 'skland', alias: '森空岛主号', channel: 'official', enabledGames: ['arknights', 'endfield'] });
  store.addAccount({ adapterId: 'nte', alias: '异环主号', channel: 'official', enabledGames: ['nte'] });

  const byAdapter = Object.fromEntries(store.listAccounts().map((a) => [a.adapterId, a]));

  const initialVault = {
    [`miyoushe:${byAdapter.miyoushe.accountId}`]: {
      cookie: 'account_id=1001;cookie_token=ct_1;ltuid_v2=1001;ltoken_v2=lt_1;stuid=1001;stoken_v2=v2_st_1;mid=mid_1',
    },
    [`kurobbs:${byAdapter.kurobbs.accountId}`]: {
      token: 'kuro_tok_1',
      userId: '500100',
      devCode: 'DEV-0001',
    },
    [`skland:${byAdapter.skland.accountId}`]: {
      cred: 'sk_cred_1',
      token: 'sk_tok_1',
    },
    [`nte:${byAdapter.nte.accountId}`]: {
      token: 'nte_tok_1',
    },
  };

  const { bridge } = makeVaultBridge(initialVault, async (req) => {
    const u = new URL(req.url);
    const full = req.url;

    // --- miyoushe (Genshin + HSR) ---
    if (full.includes('api-takumi.mihoyo.com/binding/api/getUserGameRolesByCookie')) {
      const biz = u.searchParams.get('game_biz');
      if (biz === 'hk4e_cn') {
        return makeJsonResponse({ retcode: 0, data: { list: [{ game_biz: 'hk4e_cn', region: 'cn_gf01', game_uid: '10001', nickname: '旅行者', level: 60 }] } });
      }
      return makeJsonResponse({ retcode: 0, data: { list: [{ game_biz: 'hkrpg_cn', region: 'prod_gf_cn', game_uid: '10002', nickname: '开拓者', level: 70 }] } });
    }
    if (full.includes('api-takumi.mihoyo.com/event/luna/info')) {
      return makeJsonResponse({ retcode: 0, data: { is_sign: false } });
    }
    if (full.includes('api-takumi.mihoyo.com/event/luna/sign')) {
      return makeJsonResponse({ retcode: 0, message: 'OK', data: { gt: '', challenge: '', success: 0 } });
    }
    if (full.includes('bbs-api.miyoushe.com/apihub/wapi/getUserMissionsState')) {
      return makeJsonResponse({
        retcode: 0,
        data: {
          states: [
            { mission_id: 58, is_get_award: true, happened_times: 1, total_times: 1 },
            { mission_id: 59, is_get_award: true, happened_times: 3, total_times: 3 },
            { mission_id: 60, is_get_award: true, happened_times: 5, total_times: 5 },
            { mission_id: 61, is_get_award: true, happened_times: 1, total_times: 1 },
          ],
        },
      });
    }
    if (full.includes('api-takumi-record.mihoyo.com/game_record/app/genshin/api/dailyNote')) {
      return makeJsonResponse({
        retcode: 0,
        data: { current_resin: 185, max_resin: 200, resin_recovery_time: '7200', finished_task_num: 4, total_task_num: 4, is_extra_task_reward_received: true, remain_resin_discount_num: 1, resin_discount_num_limit: 3 },
      });
    }
    if (full.includes('api-takumi-record.mihoyo.com/game_record/app/hkrpg/api/note')) {
      return makeJsonResponse({
        retcode: 0,
        data: { current_stamina: 210, max_stamina: 300, stamina_recover_time: 32400, current_reserve_stamina: 50, current_train_score: 500, max_train_score: 500, accepted_epedition_num: 4, total_expedition_num: 4, weekly_cocoon_cnt: 2, weekly_cocoon_limit: 3 },
      });
    }

    // --- kurobbs (WuWa) ---
    if (full.includes('api.kurobbs.com/user/role/findRoleList')) {
      return makeJsonResponse({ code: 200, data: [{ roleId: '20001', roleName: '漂泊者', serverId: '76402e5b20be2c39f095a152090afddc', userId: '500100', roleLevel: 80 }] });
    }
    if (full.includes('api.kurobbs.com/encourage/signIn/v2')) {
      return makeJsonResponse({ code: 200, msg: 'success', data: {} });
    }
    if (full.includes('api.kurobbs.com/encourage/level/getTaskProcess')) {
      return makeJsonResponse({
        code: 200,
        data: {
          dailyTask: [
            { remark: '用户签到', completeTimes: 1, needActionTimes: 1, process: 1 },
            { remark: '浏览3篇帖子', completeTimes: 3, needActionTimes: 3, process: 1 },
            { remark: '点赞5次', completeTimes: 5, needActionTimes: 5, process: 1 },
            { remark: '分享1次帖子', completeTimes: 1, needActionTimes: 1, process: 1 },
          ],
        },
      });
    }
    if (full.includes('api.kurobbs.com/gamer/widget/game3/')) {
      return makeJsonResponse({
        code: 200,
        data: {
          energyData: { name: '结晶波片', cur: 224, total: 240, refreshTimeStamp: Math.floor(fixedNow / 1000) + 16 * 360 },
          storeEnergyData: { name: '结晶单质', cur: 80, total: 480 },
          livenessData: { name: '活跃度', cur: 100, total: 100 },
        },
      });
    }

    // --- skland (Arknights + Endfield) ---
    if (full.includes('zonai.skland.com/api/v1/game/player/binding')) {
      return makeJsonResponse({
        code: 0,
        data: {
          list: [
            { appCode: 'arknights', bindingList: [{ uid: '30001', nickName: '博士', channelMasterId: '1', gameId: 1 }] },
            { appCode: 'endfield', bindingList: [{ uid: 'ef_1', channelMasterId: '1', gameId: 3, roles: [{ roleId: '30002', serverId: '1', nickname: '管理员' }] }] },
          ],
        },
      });
    }
    if (full.includes('zonai.skland.com/api/v1/game/attendance') || full.includes('zonai.skland.com/api/v1/game/endfield/attendance') || full.includes('zonai.skland.com/api/v1/score/checkin')) {
      return makeJsonResponse({ code: 0, message: 'OK', data: {} });
    }
    if (full.includes('zonai.skland.com/api/v1/game/player/info')) {
      return makeJsonResponse({
        code: 0,
        data: { status: { name: '博士', ap: { current: 100, max: 135, completeRecoveryTime: Math.floor(fixedNow / 1000) + 35 * 360 } }, routine: { daily: { current: 10, total: 10 } } },
      });
    }
    if (full.includes('zonai.skland.com/api/v1/game/endfield/card/detail')) {
      return makeJsonResponse({
        code: 0,
        data: { detail: { dungeon: { curStamina: 180, maxStamina: 240, maxTs: Math.floor(fixedNow / 1000) + 60 * 360 }, dailyMission: { dailyActivation: 100, maxDailyActivation: 100 } } },
      });
    }

    // --- nte (塔吉多) HTTP 500 -> graceful degradation ---
    if (u.hostname === 'bbs-api.tajiduo.com' || u.hostname === 'www.tajiduo.com' || u.hostname === 'tajiduo.com' || u.hostname === 'yh.wanmei.com') {
      return makeJsonResponse({ message: 'simulated outage' }, 500);
    }

    return makeJsonResponse({ code: 404, message: `unmocked ${full}` }, 404);
  });

  const orchestrator = createCommunityOrchestrator({
    bridge,
    registry: createAdapterRegistry(),
    store,
    clock: () => fixedNow,
    sleep: async () => {},
  });

  const run = await orchestrator.runAll();
  assert.equal(run.summary.totalAccounts, 4);
  assert.equal(run.summary.succeeded, 3, 'miyoushe, kurobbs, and skland must all succeed');
  assert.equal(run.summary.degraded, 1, 'nte 500 must degrade cleanly');
  assert.equal(run.summary.failed, 0);
  assert.equal(run.shouldCelebrate, false);

  const notes = store.listDailyNotes();
  const noteGames = new Set(notes.map((n) => n.gameId));
  for (const expectedGame of ['genshin', 'hsr', 'wuwa', 'arknights', 'endfield']) {
    assert.ok(noteGames.has(expectedGame), `missing persisted DailyNote for ${expectedGame}`);
  }

  // Near-cap stamina alert check (>= 90%: genshin 185/200 and wuwa 224/240)
  const notify = orchestrator.getPetNotificationState(fixedNow);
  const nearGames = new Set(notify.nearCapGames.map((n) => n.gameId));
  assert.ok(nearGames.has('genshin'), 'genshin 185/200 must trigger nearCapGames');
  assert.ok(nearGames.has('wuwa'), 'wuwa 224/240 must trigger nearCapGames');
});

test('4. full clean run across all 4 community adapters triggers shouldCelebrate=true and nearCapGames alert', async () => {
  const fixedNow = Date.parse('2026-12-20T08:00:00.000Z');
  const store = createAccountStore(null, { clock: () => fixedNow });
  for (const id of ['miyoushe', 'kurobbs', 'skland', 'nte']) {
    store.addAccount({ adapterId: id, alias: `${id}-ok`, channel: 'official' });
  }
  const byAdapter = Object.fromEntries(store.listAccounts().map((a) => [a.adapterId, a]));
  const { bridge } = makeVaultBridge(
    {
      [`miyoushe:${byAdapter.miyoushe.accountId}`]: { cookie: 'account_id=1;cookie_token=c;ltuid_v2=1;ltoken_v2=l;stuid=1;stoken_v2=s;mid=m' },
      [`kurobbs:${byAdapter.kurobbs.accountId}`]: { token: 'kt', userId: '1', devCode: 'd' },
      [`skland:${byAdapter.skland.accountId}`]: { cred: 'sc', token: 'st' },
      [`nte:${byAdapter.nte.accountId}`]: { token: 'nt' },
    },
    async (req) => {
      const full = req.url;
      if (full.includes('api-takumi.mihoyo.com/binding/api/getUserGameRolesByCookie')) {
        const list = full.includes('hk4e_cn') ? [{ game_uid: '1', region: 'cn_gf01' }] : [];
        return makeJsonResponse({ retcode: 0, data: { list } });
      }
      if (full.includes('api-takumi.mihoyo.com/event/luna/sign')) return makeJsonResponse({ retcode: 0, data: {} });
      if (full.includes('api-takumi-record.mihoyo.com/game_record/app/genshin/api/dailyNote')) {
        return makeJsonResponse({ retcode: 0, data: { current_resin: 20, max_resin: 200 } });
      }
      if (full.includes('bbs-api.miyoushe.com/apihub/wapi/getUserMissionsState')) return makeJsonResponse({ retcode: 0, data: { states: [{ mission_id: 58, is_get_award: true, happened_times: 1, total_times: 1 }, { mission_id: 59, is_get_award: true, happened_times: 3, total_times: 3 }, { mission_id: 60, is_get_award: true, happened_times: 5, total_times: 5 }, { mission_id: 61, is_get_award: true, happened_times: 1, total_times: 1 }] } });
      if (full.includes('api.kurobbs.com/user/role/findRoleList')) return makeJsonResponse({ code: 200, data: [{ roleId: '1', roleName: 'p', serverId: 's', userId: '1' }] });
      if (full.includes('api.kurobbs.com/encourage/signIn/v2')) return makeJsonResponse({ code: 200, data: {} });
      if (full.includes('api.kurobbs.com/encourage/level/getTaskProcess')) return makeJsonResponse({ code: 200, data: { dailyTask: [{ remark: '用户签到', completeTimes: 1, needActionTimes: 1, process: 1 }, { remark: '浏览3篇帖子', completeTimes: 3, needActionTimes: 3, process: 1 }, { remark: '点赞5次', completeTimes: 5, needActionTimes: 5, process: 1 }, { remark: '分享1次帖子', completeTimes: 1, needActionTimes: 1, process: 1 }] } });
      if (full.includes('api.kurobbs.com/gamer/widget/game3/')) return makeJsonResponse({ code: 200, data: { energyData: { name: '结晶波片', cur: 230, total: 240, refreshTimeStamp: Math.floor(fixedNow / 1000) + 3600 } } });
      if (full.includes('zonai.skland.com/api/v1/game/player/binding')) return makeJsonResponse({ code: 0, data: { list: [{ appCode: 'arknights', bindingList: [{ uid: '1', nickName: 'd', channelMasterId: '1', gameId: 1 }] }] } });
      if (full.includes('zonai.skland.com/api/v1/')) return makeJsonResponse({ code: 0, data: { status: { name: 'd', ap: { current: 50, max: 135 } }, routine: { daily: { current: 10, total: 10 } } } });
      if (full.includes('bbs-api.tajiduo.com/apihub/awapi/sign')) return makeJsonResponse({ code: 0, data: {} });
      if (full.includes('bbs-api.tajiduo.com/apihub/api/signin')) return makeJsonResponse({ code: 0, data: {} });
      if (full.includes('bbs-api.tajiduo.com/apihub/api/dailyNote')) return makeJsonResponse({ code: 0, data: { uid: 'n1', stamina: { current: 220, max: 240 } } });
      return makeJsonResponse({ code: 0, data: {} });
    },
  );

  const orchestrator = createCommunityOrchestrator({ bridge, store, clock: () => fixedNow, sleep: async () => {} });
  const run = await orchestrator.runAll();
  assert.equal(run.shouldCelebrate, true);
  const notify = orchestrator.getPetNotificationState(fixedNow);
  assert.equal(notify.shouldCelebrate, true);
  assert.ok(notify.nearCapGames.some((n) => n.gameId === 'wuwa'));
  assert.ok(notify.nearCapGames.some((n) => n.gameId === 'nte'));
});

test('5. zero-credential sanitized backups on Desktop & Android strip all Phase 2 vault/session keys', () => {
  const { exportSanitizedBackup } = require(path.join(DESKTOP_SRC, 'backup.cjs'));
  const dirty = {
    app: 'OmniBotPet',
    version: '1.0.0',
    settings: { character: 'shorekeeper', apiKey: 'sk-leak', autoRunCommunityOnStart: false },
    community: {
      accounts: [
        {
          accountId: 'acc-1',
          adapterId: 'skland',
          alias: '安全测试号',
          cookiesByHost: { 'www.tajiduo.com': 'sid=tjd_secret' },
          cookieHeader: 'hdr=secret',
          cookie_token_v2: 'ct2_secret',
          hgToken: 'hg_secret',
          oauthToken: 'oa_secret',
          capturedTokens: { a: 'cap_secret' },
          localStorage: { SK_OAUTH_CRED_KEY: 'sk_ls_secret', kuro_token: 'kr_secret', nte_token: 'nt_secret', TJD_TOKEN: 'tjd_ls_secret' },
          SK_OAUTH_CRED_KEY: 'sk_top_secret',
          kuro_token: 'kr_top_secret',
          auth_token: 'browser_secret',
          nte_token: 'nt_top_secret',
          tjdToken: 'tjd_top_secret',
          tjdSecret: 'tjd_sec_secret',
          stoken: 'st_secret',
          cred: 'cred_secret',
          token: 'tok_secret',
        },
      ],
    },
  };

  const forbidden = [
    'sk-leak', 'tjd_secret', 'hdr=secret', 'ct2_secret', 'hg_secret', 'oa_secret',
    'cap_secret', 'sk_ls_secret', 'kr_secret', 'nt_secret', 'tjd_ls_secret', 'sk_top_secret',
    'kr_top_secret', 'browser_secret', 'nt_top_secret', 'tjd_top_secret', 'tjd_sec_secret', 'st_secret', 'cred_secret', 'tok_secret',
    '"cookiesByHost"', '"cookieHeader"', '"cookie_token_v2"', '"hgToken"',
    '"oauthToken"', '"capturedTokens"', '"localStorage"', '"SK_OAUTH_CRED_KEY"',
    '"kuro_token"', '"nte_token"', '"tjdToken"', '"tjdSecret"', '"TJD_TOKEN"', '"stoken"', '"cred"', '"token"', '"apiKey"',
  ];

  for (const [label, result] of [
    ['core', sanitizeBackupPayload(dirty)],
    ['desktop', exportSanitizedBackup(dirty)],
  ]) {
    const json = JSON.stringify(result);
    for (const bad of forbidden) {
      assert.ok(!json.includes(bad), `${label} sanitized backup leaked: ${bad}`);
    }
    assert.equal(result.community.accounts[0].alias, '安全测试号');
  }

  // Android uses bundled core.sanitizeBackupPayload
  const bundleCode = buildCommunityCoreBundle();
  const sandbox = {};
  new Function('globalThis', 'window', bundleCode)(sandbox, sandbox);
  const androidJson = JSON.stringify(sandbox.OmniCommunityCore.sanitizeBackupPayload(dirty));
  for (const bad of forbidden) {
    assert.ok(!androidJson.includes(bad), `android bundled sanitizeBackupPayload leaked: ${bad}`);
  }
});

test('6. dual-platform live UI wiring & Review Focus #5 isolation contracts', () => {
  // --- Desktop ---
  const settingsCjs = fs.readFileSync(path.join(DESKTOP_SRC, 'settings.cjs'), 'utf8');
  const controlCjs = fs.readFileSync(path.join(DESKTOP_SRC, 'control.cjs'), 'utf8');
  const ipcCjs = fs.readFileSync(path.join(DESKTOP_SRC, 'community-ipc.cjs'), 'utf8');
  const mainCjs = fs.readFileSync(path.join(DESKTOP_SRC, 'main.cjs'), 'utf8');
  const rendererJs = fs.readFileSync(path.join(DESKTOP_SRC, 'renderer.js'), 'utf8');
  const settingsHtml = fs.readFileSync(path.join(DESKTOP_SRC, 'settings.html'), 'utf8');
  const settingsJs = fs.readFileSync(path.join(DESKTOP_SRC, 'settings.js'), 'utf8');
  const preloadCjs = fs.readFileSync(path.join(DESKTOP_SRC, 'preload.cjs'), 'utf8');

  assert.ok(settingsCjs.includes('autoRunCommunityOnStart: false'));
  assert.ok(controlCjs.includes("'autoRunCommunityOnStart'"));
  assert.ok(ipcCjs.includes('hasCredential'));
  assert.ok(ipcCjs.indexOf('pushLog(`已添加账号') < ipcCjs.indexOf('notifyPet();', ipcCjs.indexOf("case 'add-account'")));
  assert.ok(mainCjs.includes('autoRunCommunityOnStart'));
  assert.ok(mainCjs.includes('shouldCelebrate'));
  assert.ok(mainCjs.includes('nearCapGames'));
  assert.ok(mainCjs.includes("'cheer'") && mainCjs.includes("'starry'") && mainCjs.includes("'curious'"));
  assert.ok(rendererJs.includes("clip === 'cheer' || clip === 'starry'"));
  assert.ok(!settingsHtml.includes('Phase 1 离线安全降级'));
  assert.ok(settingsHtml.includes('塔吉多'));
  assert.ok(settingsHtml.includes('btnRefreshNotes') && settingsHtml.includes('autoRunCommunityOnStart'));
  assert.ok(settingsJs.includes('open-auth') && settingsJs.includes('resume-after-human-verify') && settingsJs.includes('refresh-notes'));
  assert.ok(!settingsJs.includes('.innerHTML'), 'settings.js must have zero .innerHTML');
  assert.ok(!preloadCjs.toLowerCase().includes('community'), 'preload.cjs must expose zero community APIs');

  // --- Android ---
  const hostJava = fs.readFileSync(path.join(ANDROID_ROOT, 'java/com/omnibotpet/app/community/CommunityEngineHost.java'), 'utf8');
  const authFlowJava = fs.readFileSync(path.join(ANDROID_ROOT, 'java/com/omnibotpet/app/community/AuthSessionFlow.java'), 'utf8');
  const mainJava = fs.readFileSync(path.join(ANDROID_ROOT, 'java/com/omnibotpet/app/MainActivity.java'), 'utf8');
  const floatJava = fs.readFileSync(path.join(ANDROID_ROOT, 'java/com/omnibotpet/app/FloatingPetService.java'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(ANDROID_ROOT, 'assets/index.html'), 'utf8');
  const overlayHtml = fs.readFileSync(path.join(ANDROID_ROOT, 'assets/overlay.html'), 'utf8');

  assert.match(hostJava, /@JavascriptInterface[\s\S]{0,80}\bvaultReadSecret\s*\(/);
  assert.ok(authFlowJava.includes('persistSession'));
  assert.match(mainJava, /@JavascriptInterface[\s\S]{0,80}\bnotifyOverlay\s*\(/);
  assert.ok(floatJava.includes('notifyPetEvent'));
  assert.ok(!floatJava.includes('OmniCommunityBridge'));
  assert.ok(mainJava.includes('LocalOnlyWebViewClient') && floatJava.includes('LocalOnlyWebViewClient'));
  assert.ok(overlayHtml.includes('window.__petCommunityReact'));
  assert.ok(indexHtml.includes('createAndroidPlatformBridge'));
  assert.ok(indexHtml.includes('__onOmniCommunityCallback'));
  assert.ok(indexHtml.includes('createCommunityOrchestrator'));
  assert.ok(indexHtml.includes('omni_auto_run_community'));
  assert.ok(indexHtml.includes('notifyOverlay'));
  assert.ok(indexHtml.includes('function renderDailyNotes()') && indexHtml.includes('function renderCommunityCards()'));
  assert.ok(indexHtml.includes('setInterval(renderDailyNotes, 30000)'));
  assert.ok(!indexHtml.includes('card.innerHTML =') && !indexHtml.includes('title.innerHTML ='));
  assert.ok(!indexHtml.includes('Phase 1 离线安全降级'));
});
