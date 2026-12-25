'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const APP_DIR = path.resolve(
  __dirname,
  '../apps/desktop',
);

const bridgeMod = require(path.join(APP_DIR, 'src/community-bridge.cjs'));
const ipcMod = require(path.join(APP_DIR, 'src/community-ipc.cjs'));
const core = require(path.join(APP_DIR, 'vendor/community-core.js'));

function makeMockSafeStorage() {
  return {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from('ENC:' + s, 'utf8'),
    decryptString: (b) => {
      const str = Buffer.isBuffer(b) ? b.toString('utf8') : String(b);
      assert.ok(str.startsWith('ENC:'), 'expected encrypted buffer');
      return str.slice(4);
    },
  };
}

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bs-comm-test-'));
}

test('1. openAuth unpacks JSON localStorage/sessionStorage and captures live headers without external successMatcher', async () => {
  const userDataDir = makeTempDir();
  const bridge = bridgeMod.createDesktopCommunityBridge({
    userDataDir,
    safeStorage: makeMockSafeStorage(),
    openWindow: async (opts) => {
      // Simulate community-ipc calling openAuth WITHOUT passing successMatcher:
      assert.equal(typeof opts.builtInDetector, 'function', 'expected builtInDetector on openWindow opts');
      const snapshot = {
        currentUrl: 'https://www.kurobbs.com/mc/home/9',
        cookies: [],
        cookiesByHost: {},
        localStorage: {
          userInfo: JSON.stringify({ token: 'kuro_json_jwt_abc', userId: '991122' }),
        },
        capturedTokens: {
          devCode: 'H5-DEV-7788',
          source: 'h5',
          'b-at': 'bat_9988',
        },
      };
      const ready = await opts.builtInDetector(snapshot);
      assert.equal(ready, true, 'builtInDetector should recognize unpacked JSON token + captured headers');
      return { completed: true, partition: opts.partition, ...snapshot };
    },
  });

  const res = await bridge.interactiveWebView.openAuth({
    adapterId: 'kurobbs',
    accountId: 'acc_kuro_1',
  });

  assert.equal(res.completed, true);
  assert.equal(res.capturedTokens.token || res.localStorage.token, 'kuro_json_jwt_abc');
  assert.equal(res.capturedTokens.source, 'h5');
  assert.equal(res.capturedTokens.devCode, 'H5-DEV-7788');
});

test('2. kurobbs preserves captured h5 source + web UA and calls initSignInV2 before signIn/v2', async () => {
  const userDataDir = makeTempDir();
  const calls = [];
  const controller = ipcMod.createCommunityIpcController({
    userDataDir,
    safeStorage: makeMockSafeStorage(),
    clock: () => Date.parse('2026-12-24T12:00:00Z'),
    sleep: async () => {},
    fetchImpl: async (url, init) => {
      calls.push({ url, headers: init.headers, body: init.body });
      let payload = { code: 200, msg: 'ok', data: {} };
      if (url.includes('/user/role/findRoleList')) {
        // Real KuroBBS wind-control returns code 220 if an h5 token is sent with source === 'android'!
        if (init.headers.source !== 'h5' || String(init.headers['User-Agent']).includes('okhttp')) {
          payload = { code: 220, msg: '登录已过期，请重新登录' };
        } else {
          payload = {
            code: 200,
            data: [{ roleId: '100556677', roleName: '漂泊者', serverId: '76402e5b20be2c39f095a152090afddc', userId: '991122' }],
          };
        }
      } else if (url.includes('/encourage/signIn/initSignInV2')) {
        payload = { code: 200, data: { isSigIn: false } };
      } else if (url.includes('/encourage/signIn/v2')) {
        payload = { code: 200, msg: '签到成功' };
      } else if (url.includes('/encourage/level/getTaskProcess')) {
        payload = { code: 200, data: { dailyTask: [{ remark: '用户签到', process: 1 }, { remark: '浏览帖子', process: 1 }, { remark: '点赞', process: 1 }, { remark: '分享', process: 1 }] } };
      } else if (url.includes('/gamer/widget/game3/')) {
        payload = { code: 200, data: { energyData: { cur: 180, total: 240 } } };
      }
      return { ok: true, status: 200, headers: {}, text: async () => JSON.stringify(payload) };
    },
  });

  const added = await controller.handle('add-account', { adapterId: 'kurobbs', alias: '鸣潮H5' });
  const accountId = added.account.accountId;
  controller.bridge.vault.set('kurobbs', accountId, {
    capturedTokens: { token: 'kuro_h5_jwt', devCode: 'H5-REAL-DEV', source: 'h5', 'b-at': 'bat_1', userId: '991122' },
  });

  const runRes = await controller.handle('run-account', { accountId });
  assert.equal(runRes.result.status, 'SUCCESS');
  const initIdx = calls.findIndex((c) => c.url.includes('/encourage/signIn/initSignInV2'));
  const signIdx = calls.findIndex((c) => c.url.includes('/encourage/signIn/v2'));
  assert.ok(initIdx >= 0, 'expected initSignInV2 call');
  assert.ok(signIdx > initIdx, 'expected initSignInV2 before signIn/v2');
  assert.equal(calls[signIdx].headers.source, 'h5');
  assert.equal(calls[signIdx].headers['b-at'], 'bat_1');
});

test('3. skland pairs SK_OAUTH_CRED_KEY (cred) with SK_TOKEN_CACHE_KEY (token) + dId directly without calling oauth2/v2/grant', async () => {
  const userDataDir = makeTempDir();
  const calls = [];
  const controller = ipcMod.createCommunityIpcController({
    userDataDir,
    safeStorage: makeMockSafeStorage(),
    clock: () => Date.parse('2026-12-24T12:00:00Z'),
    sleep: async () => {},
    fetchImpl: async (url, init) => {
      calls.push({ url, headers: init.headers, body: init.body });
      if (url.includes('as.hypergryph.com/user/oauth2/v2/grant')) {
        throw new Error('Should NOT call oauth2/v2/grant when SK_OAUTH_CRED_KEY + SK_TOKEN_CACHE_KEY are already present!');
      }
      let payload = { code: 0, message: 'OK', data: {} };
      if (url.includes('/api/v1/game/player/binding')) {
        assert.equal(init.headers.cred, 'sk_cred_32_abcdef1234567890');
        assert.equal(init.headers.dId, 'SM_DID_REAL_88');
        assert.match(init.headers.sign, /^[0-9a-f]{32}$/);
        payload = {
          code: 0,
          data: {
            list: [{ appCode: 'arknights', bindingList: [{ uid: '66778899', nickName: '博士', channelMasterId: '1' }] }],
          },
        };
      } else if (url.includes('/api/v1/game/attendance')) {
        payload = { code: 0, data: { awards: [] } };
      } else if (url.includes('/api/v1/score/checkin')) {
        payload = { code: 0, msg: 'ok' };
      } else if (url.includes('/api/v1/game/player/info')) {
        payload = { code: 0, data: { status: { name: '博士', ap: { current: 118, max: 135 } } } };
      }
      return { ok: true, status: 200, headers: {}, text: async () => JSON.stringify(payload) };
    },
  });

  const added = await controller.handle('add-account', { adapterId: 'skland', alias: '罗德岛' });
  const accountId = added.account.accountId;
  controller.bridge.vault.set('skland', accountId, {
    localStorage: {
      SK_OAUTH_CRED_KEY: '"sk_cred_32_abcdef1234567890"',
      SK_TOKEN_CACHE_KEY: '"sk_hmac_secret_xyz987"',
    },
    capturedTokens: { dId: 'SM_DID_REAL_88' },
  });

  const confirm = await controller.handle('confirm-login', { accountId });
  assert.equal(confirm.completed, true);

  const runRes = await controller.handle('run-account', { accountId });
  assert.equal(runRes.result.status, 'SUCCESS');
  assert.equal(calls.some((c) => c.url.includes('oauth2/v2/grant')), false);
});

test('4. miyoushe auto-refreshes expired cookie_token via stoken_v2 + mid, supports zzz, and completes App QR login flow', async () => {
  const userDataDir = makeTempDir();
  const calls = [];
  const controller = ipcMod.createCommunityIpcController({
    userDataDir,
    safeStorage: makeMockSafeStorage(),
    clock: () => Date.parse('2026-12-24T12:00:00Z'),
    sleep: async () => {},
    fetchImpl: async (url, init) => {
      calls.push({ url, headers: init.headers, body: init.body });
      let payload = { retcode: 0, message: 'OK', data: {} };
      if (url.includes('/combo/panda/qrcode/fetch')) {
        payload = { retcode: 0, data: { url: 'https://user.mihoyo.com/qr_login_in_game.html?ticket=tk_123' } };
      } else if (url.includes('/combo/panda/qrcode/query')) {
        payload = {
          retcode: 0,
          data: { stat: 'Confirmed', payload: { proto: 'Account', raw: JSON.stringify({ uid: '12345678', token: 'game_tok_999' }) } },
        };
      } else if (url.includes('/getTokenByGameToken')) {
        payload = {
          retcode: 0,
          data: { token: { token_type: 1, token: 'v2_stoken_fresh_abc' }, user_info: { aid: '12345678', mid: '043_mid_real' } },
        };
      } else if (url.includes('/getCookieAccountInfoBySToken')) {
        assert.match(init.headers.Cookie, /stoken=v2_stoken_fresh_abc/);
        assert.match(init.headers.Cookie, /mid=043_mid_real/);
        payload = { retcode: 0, data: { uid: '12345678', cookie_token: 'fresh_cookie_token_777' } };
      } else if (url.includes('/getLTokenBySToken')) {
        payload = { retcode: 0, data: { ltoken: 'fresh_ltoken_888' } };
      } else if (url.includes('/binding/api/getUserGameRolesByCookie')) {
        if (!String(init.headers.Cookie).includes('fresh_cookie_token_777')) {
          payload = { retcode: -100, message: '登录失效，请重新登录' };
        } else if (url.includes('nap_cn')) {
          payload = { retcode: 0, data: { list: [{ game_biz: 'nap_cn', region: 'prod_gf_cn', game_uid: '15001122', nickname: '绳匠' }] } };
        } else {
          payload = { retcode: 0, data: { list: [{ game_biz: 'hk4e_cn', region: 'cn_gf01', game_uid: '100998877', nickname: '旅行者' }] } };
        }
      } else if (url.includes('/event/luna/sign')) {
        payload = { retcode: 0, message: 'OK', data: { risk_code: 0 } };
      } else if (url.includes('/apihub/wapi/getUserMissionsState')) {
        payload = { retcode: 0, data: { states: [{ mission_id: 58, total_times: 1, happened_times: 1 }, { mission_id: 59, total_times: 3, happened_times: 3 }, { mission_id: 60, total_times: 5, happened_times: 5 }, { mission_id: 61, total_times: 1, happened_times: 1 }] } };
      } else if (url.includes('dailyNote') || url.includes('/note')) {
        payload = { retcode: 0, data: { current_resin: 150, max_resin: 200, current_stamina: 210, max_stamina: 300 } };
      }
      return { ok: true, status: 200, headers: {}, text: async () => JSON.stringify(payload) };
    },
  });

  const added = await controller.handle('add-account', {
    adapterId: 'miyoushe',
    alias: '米游社扫码号',
    enabledGames: ['genshin', 'zzz'],
  });
  const accountId = added.account.accountId;

  // Step A: QR Start + Poll
  const qrStart = await controller.handle('start-miyoushe-qr', { accountId });
  assert.equal(qrStart.ok, true);
  assert.equal(qrStart.ticket, 'tk_123');

  const qrPoll = await controller.handle('poll-miyoushe-qr', { accountId, ticket: 'tk_123' });
  assert.equal(qrPoll.ok, true);
  assert.equal(qrPoll.stat, 'Confirmed');
  assert.equal(qrPoll.completed, true);

  // Simulate cookie_token expiring later, while stoken_v2 + mid remain in vault:
  const vaultBefore = controller.bridge.vault.get('miyoushe', accountId);
  controller.bridge.vault.set('miyoushe', accountId, {
    ...vaultBefore,
    cookie_token: 'stale_expired_cookie',
    cookie_token_v2: '',
  });

  const runRes = await controller.handle('run-account', { accountId });
  assert.equal(runRes.result.status, 'SUCCESS');
  assert.ok(calls.some((c) => c.url.includes('/getCookieAccountInfoBySToken')), 'expected automatic stoken->cookie_token refresh');
  assert.ok(calls.some((c) => c.url.includes('/event/luna/sign') && c.headers['x-rpc-signgame'] === 'zzz'), 'expected ZZZ luna sign with x-rpc-signgame: zzz');
});

test('5. import-credential parses pasted cookie/token/JSON strings into vault and nte attaches DS signature', async () => {
  const userDataDir = makeTempDir();
  const calls = [];
  const controller = ipcMod.createCommunityIpcController({
    userDataDir,
    safeStorage: makeMockSafeStorage(),
    clock: () => Date.parse('2026-12-24T12:00:00Z'),
    sleep: async () => {},
    fetchImpl: async (url, init) => {
      calls.push({ url, headers: init.headers });
      let payload = { code: 0, data: { roles: [{ uid: '700123', nickname: '鉴定师' }] } };
      if (url.includes('/sign')) payload = { code: 0, msg: '签到成功' };
      if (url.includes('/dailyNote')) payload = { code: 0, data: { current: 160, max: 240 } };
      return { ok: true, status: 200, headers: {}, text: async () => JSON.stringify(payload) };
    },
  });

  const added = await controller.handle('add-account', { adapterId: 'nte', alias: '塔吉多导入' });
  const accountId = added.account.accountId;

  const imp = await controller.handle('import-credential', {
    accountId,
    rawInput: JSON.stringify({ token: 'tjd_bearer_tok_555', refreshToken: 'tjd_ref_666', deviceId: 'TJD_DEV_1' }),
  });
  assert.equal(imp.ok, true);
  assert.equal(imp.completed, true);

  const runRes = await controller.handle('run-account', { accountId });
  assert.equal(runRes.result.status, 'SUCCESS');
  const signCall = calls.find((c) => c.url.includes('bbs-api.tajiduo.com') && c.url.includes('/sign'));
  assert.ok(signCall, 'expected tajiduo sign call');
  assert.equal(signCall.headers.Authorization, 'Bearer tjd_bearer_tok_555');
  assert.ok(signCall.headers.ds && signCall.headers.ds.split(',').length === 3, 'expected TAJIDUO_DS_SALT 3-part ds header');
});
