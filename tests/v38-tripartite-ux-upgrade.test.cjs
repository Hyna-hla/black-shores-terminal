'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const APP_ROOT = path.resolve(
  __dirname,
  '../apps/desktop',
);

const ipcMod = require(path.join(APP_ROOT, 'src/community-ipc.cjs'));
const communityCore = require(path.join(APP_ROOT, 'vendor/community-core.js'));
const { createRetentionCore } = require(path.join(APP_ROOT, 'src/retention.js'));
const { createChat } = require(path.join(APP_ROOT, 'src/chat.cjs'));

function makeMockSafeStorage() {
  return {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from('ENC:' + s, 'utf8'),
    decryptString: (b) => {
      const str = Buffer.isBuffer(b) ? b.toString('utf8') : String(b);
      return str.startsWith('ENC:') ? str.slice(4) : str;
    },
  };
}

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bs-v38-test-'));
}

test('1. HSR weekly_cocoon_cnt completed/remaining fix & ZZZ act-nap-api fallback + note extras', async () => {
  const userDataDir = makeTempDir();
  const calls = [];
  const controller = ipcMod.createCommunityIpcController({
    userDataDir,
    safeStorage: makeMockSafeStorage(),
    clock: () => Date.parse('2026-12-25T10:00:00Z'),
    sleep: async () => {},
    fetchImpl: async (url, init) => {
      calls.push({ url, method: init.method || 'GET', headers: init.headers || {} });
      let payload = { retcode: 0, message: 'OK', data: {} };
      if (url.includes('/binding/api/getUserGameRolesByCookie')) {
        if (url.includes('hkrpg_cn')) {
          payload = {
            retcode: 0,
            data: { list: [{ game_biz: 'hkrpg_cn', region: 'prod_gf_cn', game_uid: '10086', nickname: '开拓者' }] },
          };
        } else if (url.includes('nap_cn')) {
          payload = {
            retcode: 0,
            data: { list: [{ game_biz: 'nap_cn', region: 'prod_gf_cn', game_uid: '20086', nickname: '绳匠' }] },
          };
        } else {
          payload = { retcode: 0, data: { list: [] } };
        }
      } else if (url.includes('api-takumi.mihoyo.com/event/luna/sign')) {
        if (init.headers?.['x-rpc-signgame'] === 'zzz') {
          payload = { retcode: -10001, message: 'redirect to nap luna endpoint' };
        } else {
          payload = { retcode: 0, message: 'OK', data: { risk_code: 0 } };
        }
      } else if (url.includes('act-nap-api.mihoyo.com/event/luna/zzz/sign')) {
        payload = { retcode: 0, message: 'OK', data: { risk_code: 0 } };
      } else if (url.includes('game_record/app/hkrpg/api/note')) {
        payload = {
          retcode: 0,
          data: {
            current_stamina: 180,
            max_stamina: 300,
            stamina_recover_time: 43200,
            current_train_score: 500,
            max_train_score: 500,
            weekly_cocoon_cnt: 3, // already completed 3/3 in CN HSR note
            weekly_cocoon_limit: 3,
            current_reserve_stamina: 120,
          },
        };
      } else if (url.includes('game_record_zzz/api/zzz/note') || url.includes('game_record/app/nap/api/note')) {
        payload = {
          retcode: 0,
          data: {
            energy: { progress: { current: 160, max: 240 }, restore: 28800 },
            vitality: { current: 400, max: 400 },
            vhs_sale: { sale_state: 'SaleStateDoing' },
            card_sign: 'CardSignDone',
            bounty_commission: { num: 4, total: 4 },
          },
        };
      }
      return { ok: true, status: 200, headers: {}, text: async () => JSON.stringify(payload) };
    },
  });

  const added = await controller.handle('add-account', {
    adapterId: 'miyoushe',
    alias: '米游社双游号',
    enabledGames: ['hsr', 'zzz'],
    enableForumTasks: false,
    enableDailyNote: true,
  });
  const accountId = added.account.accountId;
  controller.bridge.vault.set('miyoushe', accountId, {
    cookies: [
      { name: 'ltuid_v2', value: '123456' },
      { name: 'cookie_token_v2', value: 'tok_abc' },
      { name: 'ltoken_v2', value: 'ltok_abc' },
    ],
  });

  const runRes = await controller.handle('run-account', { accountId });
  assert.equal(runRes.result.status, 'SUCCESS');
  assert.ok(
    calls.some((c) => c.url.includes('act-nap-api.mihoyo.com/event/luna/zzz/sign')),
    'ZZZ fallback host act-nap-api.mihoyo.com must pass bridge host allowlist and succeed',
  );

  const snap = controller.snapshot();
  const hsrNote = snap.notes.find((n) => n.gameId === 'hsr');
  assert.ok(hsrNote, 'HSR note must be present');
  assert.equal(hsrNote.weeklyBosses.current, 3);
  assert.equal(hsrNote.weeklyBosses.max, 3);
  assert.equal(hsrNote.weeklyBosses.remaining, 0);

  const zzzNote = snap.notes.find((n) => n.gameId === 'zzz');
  assert.ok(zzzNote, 'ZZZ note must be present');
  assert.ok(zzzNote.extras.some((e) => e.label === '录像店营业' && e.valueText === '营业中'));
  assert.ok(zzzNote.extras.some((e) => e.label === '报刊亭刮刮卡' && e.valueText === '已刮开'));
  assert.ok(zzzNote.extras.some((e) => e.label === '零号空洞悬赏' && e.valueText === '4/4'));
});

test('2. Skland transparently refreshes expired cred via hgToken even when roles are already cached', async () => {
  const userDataDir = makeTempDir();
  let refreshed = false;
  const controller = ipcMod.createCommunityIpcController({
    userDataDir,
    safeStorage: makeMockSafeStorage(),
    clock: () => Date.parse('2026-12-25T10:00:00Z'),
    sleep: async () => {},
    fetchImpl: async (url, init) => {
      let payload = { code: 0, message: 'OK', data: {} };
      if (url.includes('/timestamp')) {
        payload = { code: 0, data: { timestamp: '1700000000' } };
      } else if (url.includes('oauth2/v2/grant')) {
        payload = { status: 0, data: { code: 'oauth_grant_code_99' } };
      } else if (url.includes('user/auth/generate_cred_by_code')) {
        refreshed = true;
        payload = { code: 0, data: { cred: 'fresh_cred_999', token: 'fresh_sign_tok_999' } };
      } else if (url.includes('binding')) {
        payload = {
          code: 0,
          data: {
            list: [
              {
                appCode: 'arknights',
                bindingList: [{ uid: '88881234', nickName: 'Dr.Legion', channelMasterId: '1', isDefault: true }],
              },
            ],
          },
        };
      } else if (url.includes('game/attendance')) {
        if (init.headers?.cred !== 'fresh_cred_999') {
          return {
            ok: false,
            status: 401,
            headers: {},
            text: async () => JSON.stringify({ code: 10002, message: 'cred expired' }),
          };
        }
        payload = { code: 0, data: { awards: [] } };
      }
      return { ok: true, status: 200, headers: {}, text: async () => JSON.stringify(payload) };
    },
  });

  const added = await controller.handle('add-account', {
    adapterId: 'skland',
    alias: '森空岛缓存角色号',
    enabledGames: ['arknights'],
    enableForumTasks: false,
    enableDailyNote: false,
  });
  const accountId = added.account.accountId;
  // Seed valid cred + hgToken first and confirmLogin so bound roles are cached on account
  controller.bridge.vault.set('skland', accountId, {
    tokens: {
      cred: 'fresh_cred_999',
      signToken: 'fresh_sign_tok_999',
      hgToken: 'persistent_hg_token_abc',
      dId: 'SM_DID_88',
    },
  });
  const conf = await controller.handle('confirm-login', { accountId });
  assert.equal(conf.completed, true);

  // Now simulate cred expiring 14 days later while roles remain cached & hgToken is valid
  controller.bridge.vault.set('skland', accountId, {
    tokens: {
      cred: 'expired_cred_000',
      signToken: 'expired_sign_tok_000',
      hgToken: 'persistent_hg_token_abc',
      dId: 'SM_DID_88',
    },
  });

  const runRes = await controller.handle('run-account', { accountId });
  assert.equal(refreshed, true, 'Skland signedRequest must auto-refresh expired cred via hgToken on cached-role path');
  assert.equal(runRes.result.status, 'SUCCESS');
});

test('3. 35-day dedupLedger pruning, manual custom max calibration, and NTE forum POST sign', async () => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const store = communityCore.createAccountStore({
    accounts: [],
    dailyNotes: [],
    dedupLedger: {
      '2020-01-01|kurobbs|acct1|game:checkins': { recordedAt: '2020-01-01T00:00:00Z', status: 'SUCCESS' },
      [`${todayStr}|kurobbs|acct1|game:checkins`]: {
        recordedAt: new Date().toISOString(),
        status: 'SUCCESS',
      },
    },
  });
  const exported = store.exportState();
  assert.ok(
    !Object.keys(exported.dedupLedger).some((k) => k.startsWith('2020-01-01|')),
    'Entries older than 35 days must be pruned on exportState()',
  );
  assert.equal(Object.keys(exported.dedupLedger).length, 1);

  const userDataDir = makeTempDir();
  const postUrls = [];
  const controller = ipcMod.createCommunityIpcController({
    userDataDir,
    safeStorage: makeMockSafeStorage(),
    clock: () => Date.parse('2026-12-25T10:00:00Z'),
    sleep: async () => {},
    fetchImpl: async (url, init) => {
      if ((init.method || 'GET').toUpperCase() === 'POST') postUrls.push(url);
      let payload = { code: 0, data: { roles: [{ uid: '700123', nickname: '鉴定师' }] } };
      if (url.includes('/task')) payload = { code: 0, data: {} }; // no tasks array -> must fallback to POST forumSign!
      if (url.includes('/sign')) payload = { code: 0, msg: '签到成功' };
      return { ok: true, status: 200, headers: {}, text: async () => JSON.stringify(payload) };
    },
  });

  // Custom max calibration (e.g. Arknights 135 max sanity)
  const calRes = await controller.handle('calibrate-note', {
    gameId: 'arknights',
    current: 120,
    max: 135,
  });
  assert.equal(calRes.ok, true);
  assert.equal(calRes.note.stamina.current, 120);
  assert.equal(calRes.note.stamina.max, 135);

  const added = await controller.handle('add-account', {
    adapterId: 'nte',
    alias: '塔吉多社区任务号',
    enableForumTasks: true,
    enableDailyNote: false,
  });
  await controller.handle('import-credential', {
    accountId: added.account.accountId,
    rawInput: JSON.stringify({ token: 'tjd_tok_999', deviceId: 'TJD_DEV_9' }),
  });
  const runRes = await controller.handle('run-account', { accountId: added.account.accountId });
  assert.equal(runRes.result.status, 'SUCCESS');
  assert.ok(
    postUrls.some((u) => u.includes('/forum/sign') || u.includes('bbs-api.tajiduo.com')),
    'NTE forum tasks should issue POST sign when task list is empty',
  );
});

test('4. chat.cjs 20-message persistent window and retention.js hydrate merge', async () => {
  const savedSnapshots = [];
  let loadedCalls = 0;
  const priorHistory = Array.from({ length: 14 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: `turn-${i}`,
  }));

  let sentMessages = null;
  const chat = createChat({
    dispatch() {},
    loadHistory(id) {
      loadedCalls++;
      return id === 'shorekeeper' ? priorHistory : [];
    },
    saveHistory(id, hist) {
      savedSnapshots.push({ id, len: hist.length });
    },
    request: async (_url, init) => {
      const body = JSON.parse(init.body);
      sentMessages = body.messages;
      return {
        ok: true,
        async json() {
          return { choices: [{ message: { content: '[happy] 收到你的共鸣信号啦~' } }] };
        },
      };
    },
  });

  chat.bind('shorekeeper', 1, null);
  assert.equal(loadedCalls, 1);
  const reply = await chat.ask(
    '现在体力满了吗？',
    {
      enabled: true,
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      apiKey: 'sk-test',
    },
    'You are Shorekeeper.',
  );
  assert.equal(reply.ok, true);
  assert.equal(sentMessages.length, 16);
  assert.equal(savedSnapshots.at(-1)?.len, 16);

  const savedRemote = [];
  const core = createRetentionCore({
    onSave(st) {
      savedRemote.push(st);
    },
  });
  core.recordInteraction('shorekeeper');
  const merged = core.hydrate(
    {
      crystals: 520,
      focusMinutes: 50,
      crowns: { camellya: { crownedAt: Date.now(), bestScore: 1800, mode: 'survivor' } },
      unlockedMedals: ['m_first', 'm_crown1'],
      contracts: {
        date: core.getState().contracts.date,
        interact: false,
        focus: true,
        arcade: false,
        bonusClaimed: false,
      },
    },
    { merge: true, persistRemote: true },
  );
  assert.equal(merged.crystals, 520);
  assert.equal(merged.contracts.interact, true);
  assert.equal(merged.contracts.focus, true);
  assert.equal(core.hasCrown('camellya'), true);
  assert.ok(savedRemote.length >= 2);
});

test('5. Static invariants: zero innerHTML in settings.js & scoped paper theme selector in v38-spatial.css', () => {
  const settingsJs = fs.readFileSync(path.join(APP_ROOT, 'src/settings.js'), 'utf8');
  assert.equal(settingsJs.includes('.innerHTML'), false);

  const css = fs.readFileSync(path.join(APP_ROOT, 'src/v38-spatial.css'), 'utf8');
  assert.ok(css.includes(':root[data-theme="paper"] #pages > section.tab:not(#tab-home)'));
});

test('6. TideViews resumes only the visible top view and preserves focus on out-of-order close', () => {
  const window = new EventTarget();
  const document = new EventTarget();
  const attrs = new Set();
  const root = document.documentElement = {
    dataset: {},
    setAttribute: name => attrs.add(name),
    removeAttribute: name => attrs.delete(name),
    hasAttribute: name => attrs.has(name),
  };
  let refresh;
  class MutationObserver {
    constructor(callback) { refresh = callback; }
    observe() {}
    disconnect() {}
  }
  document.body = { append(el) { el.isConnected = true; } };
  document.createElement = () => Object.assign(new EventTarget(), {
    setAttribute() {},
    focus() { document.activeElement = this; },
    showModal() { this.open = true; this.focus(); },
    close() { this.open = false; },
    remove() { this.isConnected = false; },
  });
  const opener = { isConnected: true, focus() { document.activeElement = this; } };
  opener.focus();
  const source = fs.readFileSync(path.join(APP_ROOT, 'src/tide-views.js'), 'utf8');
  require('node:vm').runInNewContext(source, {
    window, document, MutationObserver, AbortController, matchMedia: () => ({ matches: false }),
  });
  const views = window.TideViews;
  const calls = [];
  const first = views.show('first', 'First');
  first.pause = () => calls.push('pause first');
  first.resume = () => calls.push('resume first');
  const second = views.show('second', 'Second');
  second.pause = () => calls.push('pause second');
  assert.equal(views.show('second', 'Duplicate'), undefined);
  assert.equal(first.visible(), false);
  root.setAttribute('data-window-hidden', '');
  refresh();
  assert.equal(views.reduced(), true);
  second.close();
  assert.deepEqual(calls, ['pause first', 'pause second']);
  root.removeAttribute('data-window-hidden');
  refresh();
  assert.equal(first.visible(), true);
  assert.deepEqual(calls, ['pause first', 'pause second', 'resume first']);

  const third = views.show('third', 'Third');
  third.resume = () => calls.push('spurious resume');
  first.close();
  assert.equal(document.activeElement, third.el);
  assert.equal(first.signal.aborted, true);
  assert.equal(calls.at(-1), 'pause first');
  third.close();
  third.close();
  assert.equal(document.activeElement, opener);
  assert.equal(root.hasAttribute('data-ts-view'), false);
  assert.equal(views.reduced(), false);
});
