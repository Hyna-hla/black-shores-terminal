import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccountStore, createCommunityOrchestrator, formatLocalDate } from '@omni-bot-pet/community-core';

// Synthetic logins and Android-shaped HTTP replies. No online account is involved.
function setup(adapterId, mode = 'forum', restored) {
  const store = createAccountStore(restored);
  const { accountId } = store.listAccounts()[0] ?? store.addAccount({
    adapterId, alias: '测试', enableDailyNote: false,
  });
  const record = {
    miyoushe: { localStorage: mode === 'onlyForum' ? { stoken: 'test' } : { ltoken: 'test' } },
    kurobbs: { localStorage: { auth_token: 'test' } },
    skland: { localStorage: { cred: 'test', token: 'test' } },
    nte: mode === 'webOnly' ? { cookiesByHost: { 'www.tajiduo.com': 'tjd_sid=test' } }
      : { localStorage: { TJD_TOKEN: 'test' } },
  }[adapterId];
  const calls = [];
  const reply = (data, status = 200) => ({ status, ok: status === 200, text: JSON.stringify(data) });
  const bridge = {
    vault: { get: () => record },
    http: { async request({ url }) {
      const route = new URL(url).pathname.split('/').pop();
      const role = ['getUserGameRolesByCookie', 'findRoleList', 'binding', 'getGameRoles'].includes(route);
      const game = ['sign', 'attendance', 'v2'].includes(route);
      const stage = role ? 'roles' : game ? 'game' : 'forum';
      calls.push(stage);
      if (mode === stage && !(adapterId === 'miyoushe' && stage === 'forum')) {
        return reply({ code: 401, msg: 'private-value' }, 401);
      }
      if (mode === 'challenge' && stage === 'forum') return reply({ code: 10002 });
      const empty = mode === 'empty';
      if (role) return reply({
        miyoushe: { retcode: 0, data: { list: empty || url.includes('hkrpg') ? [] :
          [{ game_uid: '1', region: 'cn_gf01' }] } },
        kurobbs: { code: 200, data: empty ? [] : [{ roleId: '2', serverId: 'cn' }] },
        skland: { code: 0, data: { list: [{ appCode: 'arknights', bindingList: empty ? [] : [{ uid: '3' }] }] } },
        nte: { code: 0, data: { roles: [{ uid: '4' }] } },
      }[adapterId]);
      return reply(adapterId === 'miyoushe' ? { retcode: 0 } : { code: adapterId === 'kurobbs' ? 200 : 0 });
    } },
  };
  const orchestrator = createCommunityOrchestrator({ store, bridge, sleep: async () => {} });
  return { store, accountId, calls, orchestrator };
}

for (const id of ['miyoushe', 'kurobbs', 'skland', 'nte']) {
  test(id + ' checks roles on login and keeps signed games distinct from unauthorized forum tasks', async () => {
    const { store, accountId, calls, orchestrator } = setup(id);
    const login = await orchestrator.confirmLogin(accountId);
    assert.equal(login.completed, true);
    assert.ok(calls.length && calls.every(c => c === 'roles'));
    const all = await orchestrator.runAll();
    assert.equal(all.accountResults[0].status, 'SUCCESS');
    assert.equal(all.accountResults[0].forumTasks.status, 'NEEDS_LOGIN');
    assert.equal(all.summary.needsLogin, 0);
    assert.equal(all.shouldCelebrate, false);
    assert.equal(orchestrator.getPetNotificationState().uncheckedCount, 0);
    assert.equal(orchestrator.getPetNotificationState().shouldCelebrate, false);
    assert.equal(store.getAccount(accountId).lastForumStatus, 'NEEDS_LOGIN');
    assert.equal(calls.filter(c => c === 'game').length, 1);
    const saved = store.exportSanitizedBackup();
    assert.ok(!JSON.stringify(saved).includes('private-value'));
    const again = setup(id, 'forum', saved);
    assert.equal((await again.orchestrator.runAccount(accountId)).status, 'ALREADY_DONE');
    assert.ok(!again.calls.includes('game'));
  });

  test(id + ' identifies role and game authentication failures without exposing the response', async () => {
    const denied = setup(id, 'roles');
    const result = await denied.orchestrator.confirmLogin(denied.accountId);
    assert.equal(result.completed, false);
    assert.match(result.message, /角色查询.*401/);
    assert.doesNotMatch(result.message, /private-value/);
    assert.ok(denied.calls.every(c => c === 'roles'));
    const { store, accountId, calls, orchestrator } = setup(id, 'game');
    await orchestrator.confirmLogin(accountId);
    const run = await orchestrator.runAccount(accountId);
    assert.equal(run.status, 'NEEDS_LOGIN');
    assert.match(store.getAccount(accountId).authHint, /游戏签到.*401/);
    assert.ok(!calls.includes('forum'));
    assert.equal(Object.keys(store.exportState().dedupLedger).length, 0);
  });
}

test('no binding, partial forum login or a site-only cookie never records game attendance', async () => {
  for (const id of ['miyoushe', 'kurobbs', 'skland']) {
    const { accountId, store, calls, orchestrator } = setup(id, 'empty');
    await orchestrator.confirmLogin(accountId);
    assert.equal(store.getAccount(accountId).loginState, 'unbound');
    const row = await orchestrator.runAccount(accountId);
    assert.equal(row.gameCheckin.reason, 'NO_BOUND_ROLE');
    assert.equal(row.status, 'FAILED');
    assert.equal(Object.keys(store.exportState().dedupLedger).length, 0);
    assert.ok(calls.every(c => c === 'roles'));
  }
  for (const [id, mode] of [['miyoushe', 'onlyForum'], ['nte', 'webOnly']]) {
    const { accountId, calls, orchestrator } = setup(id, mode);
    assert.equal((await orchestrator.confirmLogin(accountId)).completed, false);
    assert.equal((await orchestrator.runAccount(accountId)).status, 'NEEDS_LOGIN');
    assert.equal(calls.length, 0);
  }
});

test('a forum challenge keeps attendance and requires manual verification without another submission', async () => {
  const { accountId, calls, orchestrator } = setup('kurobbs', 'challenge');
  await orchestrator.confirmLogin(accountId);
  const first = await orchestrator.runAccount(accountId);
  assert.equal(first.status, 'NEEDS_HUMAN_VERIFICATION');
  assert.equal(first.gameCheckin.status, 'SUCCESS');
  const count = calls.length;
  await orchestrator.confirmLogin(accountId, { fresh: false });
  const repeat = await orchestrator.runAccount(accountId);
  assert.equal(repeat.forumTasks.status, 'NEEDS_HUMAN_VERIFICATION');
  assert.equal(repeat.gameCheckin.status, 'ALREADY_DONE');
  assert.equal(calls.length, count);
});

test('upgrade resolves the old combined status without resubmitting verified attendance', async () => {
  const { accountId, store } = setup('miyoushe');
  const old = store.exportState();
  const key = store.makeDedupKey(formatLocalDate(), 'miyoushe', accountId, 'game:checkins');
  delete old.accounts[0].lastForumStatus;
  old.accounts[0].lastRunAt = new Date().toISOString();
  old.accounts[0].lastStatus = 'NEEDS_LOGIN';
  old.dedupLedger[key] = { status: 'SUCCESS' };
  const updated = setup('miyoushe', 'forum', old);
  assert.equal(updated.store.getAccount(accountId).lastStatus, 'SUCCESS');
  assert.equal(updated.store.getAccount(accountId).lastForumStatus, 'NEEDS_LOGIN');
  await updated.orchestrator.confirmLogin(accountId, { fresh: false });
  await updated.orchestrator.runAccount(accountId);
  assert.ok(!updated.calls.includes('game'));
  old.dedupLedger[key].status = 'ALREADY_DONE';
  const ambiguous = setup('miyoushe', 'empty', old);
  assert.equal((await ambiguous.orchestrator.runAccount(accountId)).gameCheckin.reason, 'NO_BOUND_ROLE');
});
