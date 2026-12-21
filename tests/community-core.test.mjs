import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CHANNELS,
  DEFAULT_ADAPTERS,
  DEFAULT_STAMINA_RULES,
  HostNotAllowedError,
  RUN_STATUS,
  assertAllowedHost,
  createAccountStore,
  createAdapterRegistry,
  createCommunityOrchestrator,
  createManualDailyNote,
  formatLocalDate,
  projectDailyNote,
  sanitizeBackupPayload,
} from '../packages/community-core/src/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const CORE_SRC_DIR = path.join(REPO_ROOT, 'packages', 'community-core', 'src');

function collectMjsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMjsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.mjs')) {
      results.push(full);
    }
  }
  return results;
}

function makeFixedClock(iso = '2026-12-20T09:00:00') {
  let nowMs = Date.parse(iso);
  return {
    now: () => nowMs,
    advanceMs: (ms) => {
      nowMs += ms;
    },
    advanceHours: (hours) => {
      nowMs += hours * 3600 * 1000;
    },
  };
}

test('Test 1: multi-account isolation & daily dedup across same and next local day', async () => {
  const clock = makeFixedClock('2026-12-20T08:30:00');
  let idSeq = 0;
  const store = createAccountStore(null, {
    idGenerator: () => `acc-${++idSeq}`,
    clock: clock.now,
  });

  const officialAcc = store.addAccount({
    adapterId: 'miyoushe',
    alias: '官服大号',
    channel: 'official',
    enabledGames: ['genshin', 'hsr'],
    enableForumTasks: true,
    enableDailyNote: true,
  });
  const biliAcc = store.addAccount({
    adapterId: 'miyoushe',
    alias: 'B服小号',
    channel: 'bilibili',
    enabledGames: ['genshin'],
    enableForumTasks: true,
    enableDailyNote: true,
  });

  assert.equal(CHANNELS.includes('official'), true);
  assert.equal(CHANNELS.includes('bilibili'), true);
  assert.equal(CHANNELS.includes('global'), true);
  assert.notEqual(officialAcc.accountId, biliAcc.accountId);
  assert.equal(officialAcc.vaultKey, `vault://miyoushe/${officialAcc.accountId}`);
  assert.equal(biliAcc.vaultKey, `vault://miyoushe/${biliAcc.accountId}`);

  const gameCalls = [];
  const forumCalls = [];
  const noteCalls = [];

  const registry = createAdapterRegistry({
    miyoushe: {
      async runGameCheckins(_bridge, account) {
        gameCalls.push({ accountId: account.accountId, channel: account.channel });
        return { status: RUN_STATUS.SUCCESS };
      },
      async runForumTasks(_bridge, account) {
        forumCalls.push({ accountId: account.accountId, channel: account.channel });
        return { status: RUN_STATUS.SUCCESS };
      },
      async fetchDailyNotes(_bridge, account) {
        noteCalls.push({ accountId: account.accountId, channel: account.channel });
        return { status: RUN_STATUS.SUCCESS, notes: [] };
      },
    },
  });

  const orchestrator = createCommunityOrchestrator({
    bridge: {},
    registry,
    store,
    clock: clock.now,
    sleep: async () => {},
  });

  const day1First = await orchestrator.runAll();
  assert.equal(day1First.localDate, formatLocalDate(clock.now()));
  assert.equal(day1First.summary.totalAccounts, 2);
  assert.equal(day1First.summary.succeeded, 2);
  assert.equal(day1First.summary.alreadyDone, 0);
  assert.equal(day1First.summary.needsHumanVerify, 0);
  assert.equal(day1First.summary.degraded, 0);
  assert.equal(day1First.summary.failed, 0);
  assert.equal(day1First.shouldCelebrate, true);

  assert.deepEqual(gameCalls, [
    { accountId: officialAcc.accountId, channel: 'official' },
    { accountId: biliAcc.accountId, channel: 'bilibili' },
  ]);
  assert.deepEqual(forumCalls, [
    { accountId: officialAcc.accountId, channel: 'official' },
    { accountId: biliAcc.accountId, channel: 'bilibili' },
  ]);
  assert.equal(noteCalls.length, 2);

  const day1Log = store.getDailyLog(day1First.localDate);
  const logKeys = Object.keys(day1Log);
  assert.equal(logKeys.length, 4);
  assert.equal(
    logKeys.some((k) => k.includes(officialAcc.accountId) && k.includes('game')),
    true,
  );
  assert.equal(
    logKeys.some((k) => k.includes(biliAcc.accountId) && k.includes('game')),
    true,
  );

  // Second run on same local day: ALREADY_DONE with 0 extra check-in/forum adapter calls.
  const day1Second = await orchestrator.runAll();
  assert.equal(day1Second.summary.totalAccounts, 2);
  assert.equal(day1Second.summary.succeeded, 0);
  assert.equal(day1Second.summary.alreadyDone, 2);
  assert.equal(gameCalls.length, 2);
  assert.equal(forumCalls.length, 2);

  // Advance clock +24h -> runs again for the new local day.
  clock.advanceHours(24);
  const day2 = await orchestrator.runAll();
  assert.notEqual(day2.localDate, day1First.localDate);
  assert.equal(day2.summary.succeeded, 2);
  assert.equal(gameCalls.length, 4);
  assert.equal(forumCalls.length, 4);

  // Export/restore round-trip & cascading delete.
  const restored = createAccountStore(store.exportState(), { clock: clock.now });
  assert.equal(restored.listAccounts().length, 2);
  assert.equal(restored.removeAccount(biliAcc.accountId), true);
  assert.equal(restored.listAccounts().length, 1);
  assert.equal(restored.getAccount(biliAcc.accountId), null);
  assert.equal(
    Object.keys(restored.getDailyLog(day2.localDate)).some((k) =>
      k.includes(biliAcc.accountId),
    ),
    false,
  );
});

test('Test 2: CAPTCHA halt semantics (0 retries, skip forum, siblings still succeed, resume completes)', async () => {
  const clock = makeFixedClock('2026-12-20T10:00:00');
  let idSeq = 0;
  const store = createAccountStore(null, {
    idGenerator: () => `cap-${++idSeq}`,
    clock: clock.now,
  });

  const accA = store.addAccount({
    adapterId: 'miyoushe',
    alias: 'Account A',
    channel: 'official',
  });
  const accB = store.addAccount({
    adapterId: 'miyoushe',
    alias: 'Account B',
    channel: 'bilibili',
  });
  const accC = store.addAccount({
    adapterId: 'kurobbs',
    alias: 'Account C',
    channel: 'official',
  });

  const verifyUrl = 'https://www.miyoushe.com/verify';
  let aCleared = false;
  const counts = {
    aGame: 0,
    aForum: 0,
    aNotes: 0,
    bGame: 0,
    bForum: 0,
    cGame: 0,
    cForum: 0,
  };
  const openedVerifications = [];

  const registry = createAdapterRegistry({
    miyoushe: {
      async runGameCheckins(_bridge, account) {
        if (account.accountId === accA.accountId) {
          counts.aGame += 1;
          if (!aCleared) {
            return {
              status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
              humanVerifyUrl: verifyUrl,
            };
          }
          return { status: RUN_STATUS.SUCCESS };
        }
        counts.bGame += 1;
        return { status: RUN_STATUS.SUCCESS };
      },
      async runForumTasks(_bridge, account) {
        if (account.accountId === accA.accountId) {
          counts.aForum += 1;
        } else {
          counts.bForum += 1;
        }
        return { status: RUN_STATUS.SUCCESS };
      },
      async fetchDailyNotes(_bridge, account) {
        if (account.accountId === accA.accountId) counts.aNotes += 1;
        return { status: RUN_STATUS.SUCCESS, notes: [] };
      },
    },
    kurobbs: {
      async runGameCheckins() {
        counts.cGame += 1;
        return { status: RUN_STATUS.SUCCESS };
      },
      async runForumTasks() {
        counts.cForum += 1;
        return { status: RUN_STATUS.SUCCESS };
      },
      async fetchDailyNotes() {
        return { status: RUN_STATUS.SUCCESS, notes: [] };
      },
    },
  });

  const orchestrator = createCommunityOrchestrator({
    bridge: {
      interactiveWebView: {
        async openHumanVerify(payload) {
          openedVerifications.push(payload);
          aCleared = true;
          return { completed: true };
        },
      },
    },
    registry,
    store,
    clock: clock.now,
    sleep: async () => {},
  });

  const firstRun = await orchestrator.runAll();
  assert.equal(counts.aGame, 1, 'Account A must halt with 0 automatic retries');
  assert.equal(counts.aForum, 0, 'Account A must NOT run forum tasks after CAPTCHA');
  assert.equal(counts.aNotes, 0, 'Account A must NOT fetch notes while halted');
  assert.equal(counts.bGame, 1);
  assert.equal(counts.bForum, 1);
  assert.equal(counts.cGame, 1);
  assert.equal(counts.cForum, 1);

  assert.equal(firstRun.summary.totalAccounts, 3);
  assert.equal(firstRun.summary.succeeded, 2);
  assert.equal(firstRun.summary.needsHumanVerify, 1);
  assert.equal(firstRun.shouldCelebrate, false);

  const storedA = store.getAccount(accA.accountId);
  assert.equal(storedA.lastStatus, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
  assert.equal(storedA.humanVerifyUrl, verifyUrl);

  const preResumeNotify = orchestrator.getPetNotificationState();
  assert.equal(preResumeNotify.needsHumanVerifyCount, 1);
  assert.equal(preResumeNotify.uncheckedCount, 1);
  assert.equal(preResumeNotify.shouldCelebrate, false);

  // Repeating runAll() while Account A is halted on the same local date must make 0 adapter calls on A.
  const haltedRepeat = await orchestrator.runAll();
  assert.equal(counts.aGame, 1, 'Repeated runAll() must NOT invoke halted Account A game check-in');
  assert.equal(counts.aForum, 0, 'Repeated runAll() must NOT invoke halted Account A forum tasks');
  assert.equal(counts.aNotes, 0, 'Repeated runAll() must NOT invoke halted Account A note fetch');
  assert.equal(counts.bGame, 1);
  assert.equal(counts.cGame, 1);
  assert.equal(haltedRepeat.summary.needsHumanVerify, 1);
  assert.equal(haltedRepeat.summary.alreadyDone, 2);
  assert.equal(haltedRepeat.summary.needsLogin, 0);
  assert.equal(haltedRepeat.shouldCelebrate, false);
  const repeatA = haltedRepeat.accountResults.find((r) => r.accountId === accA.accountId);
  assert.equal(repeatA.status, RUN_STATUS.NEEDS_HUMAN_VERIFICATION);
  assert.equal(repeatA.humanVerifyUrl, verifyUrl);

  const resumed = await orchestrator.resumeAfterHumanVerify(accA.accountId);
  assert.equal(resumed.completed, true);
  assert.equal(resumed.status, RUN_STATUS.SUCCESS);
  assert.deepEqual(openedVerifications, [
    {
      accountId: accA.accountId,
      adapterId: 'miyoushe',
      url: verifyUrl,
    },
  ]);
  assert.equal(counts.aGame, 2);
  assert.equal(counts.aForum, 1);
  assert.equal(counts.aNotes, 1);
  assert.equal(counts.bGame, 1, 'Sibling Account B must not be re-invoked');
  assert.equal(counts.cGame, 1, 'Sibling Account C must not be re-invoked');
  assert.equal(store.getAccount(accA.accountId).lastStatus, RUN_STATUS.SUCCESS);
  assert.equal(store.getAccount(accA.accountId).humanVerifyUrl, null);

  const postResumeNotify = orchestrator.getPetNotificationState();
  assert.equal(postResumeNotify.needsHumanVerifyCount, 0);
  assert.equal(postResumeNotify.uncheckedCount, 0);
  assert.equal(postResumeNotify.shouldCelebrate, true);
});

test('Test 3: local stamina projection (zero polling) & nearCapGames pet notification', async () => {
  const baseMs = Date.parse('2026-12-20T00:00:00.000Z');

  assert.equal(DEFAULT_STAMINA_RULES.wuwa.max, 240);
  assert.equal(DEFAULT_STAMINA_RULES.wuwa.recoverySecPerPt, 360);
  assert.equal(DEFAULT_STAMINA_RULES.genshin.max, 200);
  assert.equal(DEFAULT_STAMINA_RULES.genshin.recoverySecPerPt, 480);

  const wuwaNote = createManualDailyNote({
    accountId: 'acc-wuwa',
    gameId: 'wuwa',
    uid: '100001',
    nickname: '漂泊者',
    current: 180,
    nowMs: baseMs,
  });
  assert.equal(wuwaNote.source, 'manual-fallback');

  const wuwaPlus3h = projectDailyNote(wuwaNote, baseMs + 3 * 3600 * 1000);
  assert.equal(wuwaPlus3h.projectedCurrent, 210);
  assert.equal(wuwaPlus3h.isNearCap, false);
  assert.equal(wuwaPlus3h.isFull, false);
  assert.equal(wuwaPlus3h.remainingSecToFull, 30 * 360);

  const wuwaPlus4h = projectDailyNote(wuwaNote, baseMs + 4 * 3600 * 1000);
  assert.equal(wuwaPlus4h.projectedCurrent, 220);
  assert.equal(wuwaPlus4h.isNearCap, true);
  assert.equal(wuwaPlus4h.isFull, false);
  assert.equal(wuwaPlus4h.remainingSecToFull, 20 * 360);

  const wuwaPlus8h = projectDailyNote(wuwaNote, baseMs + 8 * 3600 * 1000);
  assert.equal(wuwaPlus8h.projectedCurrent, 240);
  assert.equal(wuwaPlus8h.isNearCap, true);
  assert.equal(wuwaPlus8h.isFull, true);
  assert.equal(wuwaPlus8h.remainingSecToFull, 0);

  const genshinNote = createManualDailyNote({
    accountId: 'acc-genshin',
    gameId: 'genshin',
    uid: '200002',
    nickname: '旅行者',
    current: 150,
    nowMs: baseMs,
  });
  // +1000s = 2 full points (960s) + 40s into the next point.
  const genshinMid = projectDailyNote(genshinNote, baseMs + 1000 * 1000);
  assert.equal(genshinMid.projectedCurrent, 152);
  assert.equal(genshinMid.remainingPts, 48);
  assert.equal(genshinMid.remainingSecToFull, 48 * 480 - 40);
  assert.equal(genshinMid.isNearCap, false);

  // Boundary check: 150 + 30 = 180/200 (exact 90% threshold -> near cap).
  const genshinBoundary = projectDailyNote(genshinNote, baseMs + 4 * 3600 * 1000);
  assert.equal(genshinBoundary.projectedCurrent, 180);
  assert.equal(genshinBoundary.isNearCap, true);

  const genshinLowNote = createManualDailyNote({
    accountId: 'acc-genshin',
    gameId: 'genshin',
    uid: '200002',
    nickname: '旅行者',
    current: 120,
    nowMs: baseMs,
  });

  const store = createAccountStore(null, { clock: () => baseMs });
  const wuwaAcc = store.addAccount({ adapterId: 'kurobbs', alias: '鸣潮号' });
  const genshinAcc = store.addAccount({ adapterId: 'miyoushe', alias: '原神号' });
  store.saveDailyNote({ ...wuwaNote, accountId: wuwaAcc.accountId });
  store.saveDailyNote({ ...genshinLowNote, accountId: genshinAcc.accountId });

  const orchestrator = createCommunityOrchestrator({
    bridge: {},
    store,
    clock: () => baseMs + 4 * 3600 * 1000,
    sleep: async () => {},
  });

  const notify = orchestrator.getPetNotificationState();
  assert.equal(notify.nearCapGames.length, 1);
  assert.equal(notify.nearCapGames[0].gameId, 'wuwa');
  assert.equal(notify.nearCapGames[0].projectedCurrent, 220);

  // Confirm default adapters are the exact 4 real communities and custom webview-only fallback degrades cleanly.
  assert.deepEqual(
    DEFAULT_ADAPTERS.map((a) => a.id),
    ['miyoushe', 'kurobbs', 'skland', 'nte'],
  );
  const customRegistry = createAdapterRegistry({
    customPortal: {
      id: 'customPortal',
      mode: 'webview-only',
      checkinPortalUrl: 'https://www.taptap.cn/',
      allowedHosts: ['www.taptap.cn'],
    },
  });
  const customPortal = customRegistry.get('customPortal');
  assert.equal(customPortal.mode, 'webview-only');
  const fallbackRes = await customPortal.runGameCheckins({}, wuwaAcc);
  assert.equal(fallbackRes.status, RUN_STATUS.DEGRADED_WEBVIEW);
  assert.equal(fallbackRes.adapterId, 'customPortal');
});

test('Test 4: strict host allowlist, guarded bridge & error degradation', async () => {
  const registry = createAdapterRegistry();
  const kuro = registry.get('kurobbs');

  const allowed = assertAllowedHost(kuro, 'https://api.kurobbs.com/gamer/widget/game3/getData');
  assert.equal(allowed, 'https://api.kurobbs.com/gamer/widget/game3/getData');

  assert.throws(
    () => assertAllowedHost(kuro, 'http://api.kurobbs.com/gamer/widget/game3/getData'),
    (err) => err instanceof HostNotAllowedError && err.code === 'HOST_NOT_ALLOWED',
  );
  assert.throws(
    () => assertAllowedHost(kuro, 'https://evil.example.com/steal'),
    (err) => err instanceof HostNotAllowedError && err.code === 'HOST_NOT_ALLOWED',
  );
  assert.throws(
    () => assertAllowedHost(kuro, 'https://api.kurobbs.com.evil.com/spoof'),
    (err) => err instanceof HostNotAllowedError && err.code === 'HOST_NOT_ALLOWED',
  );

  let delegatedCalls = 0;
  const bridge = {
    http: {
      async request(req) {
        delegatedCalls += 1;
        return { ok: true, url: req.url };
      },
    },
  };

  let idSeq = 0;
  const store = createAccountStore(null, {
    idGenerator: () => `err-${++idSeq}`,
    clock: () => Date.parse('2026-12-20T12:00:00Z'),
  });
  const badAcc = store.addAccount({ adapterId: 'kurobbs', alias: 'Bad' });
  const goodAcc = store.addAccount({ adapterId: 'skland', alias: 'Good' });

  const orchestrator = createCommunityOrchestrator({
    bridge,
    registry: createAdapterRegistry({
      kurobbs: {
        async runGameCheckins(guardedBridge) {
          // Attempt disallowed host -> must throw before reaching bridge.http.request.
          await guardedBridge.http.request({ url: 'https://evil.example.com/exfil' });
          return { status: RUN_STATUS.SUCCESS };
        },
        async fetchDailyNotes() {
          throw new Error('note endpoint boom');
        },
      },
      skland: {
        async runGameCheckins(guardedBridge) {
          await guardedBridge.http.request({ url: 'https://zonai.skland.com/api/v1/game/attendance' });
          return { status: RUN_STATUS.SUCCESS };
        },
        async runForumTasks() {
          return { status: RUN_STATUS.SUCCESS };
        },
        async fetchDailyNotes() {
          throw new Error('note fetch temporary outage');
        },
      },
    }),
    store,
    sleep: async () => {},
  });

  const run = await orchestrator.runAll();
  assert.equal(delegatedCalls, 1, 'Blocked host request must never reach underlying bridge');
  assert.equal(run.summary.degraded, 1);
  assert.equal(run.summary.succeeded, 1);
  assert.equal(run.shouldCelebrate, false);

  const badRes = run.accountResults.find((r) => r.accountId === badAcc.accountId);
  assert.equal(badRes.status, RUN_STATUS.DEGRADED_WEBVIEW);
  assert.equal(badRes.portalUrl, kuro.checkinPortalUrl);
  assert.equal(badRes.gameCheckin.errorCode, 'HOST_NOT_ALLOWED');

  const goodRes = run.accountResults.find((r) => r.accountId === goodAcc.accountId);
  assert.equal(goodRes.status, RUN_STATUS.SUCCESS, 'Note error must not clobber check-in success');
});

test('Test 5: sanitized backup export strips secrets recursively & src has zero platform globals', () => {
  const dirty = {
    version: 1,
    alias: 'main',
    cookie: 'secret-cookie',
    stoken: 'secret-stoken',
    token: 'secret-token',
    cred: 'secret-cred',
    secret: 'top-secret',
    apiKey: 'sk-1234',
    password: 'pw',
    nested: {
      authorization: 'Bearer abc',
      vault: { raw: 'nope' },
      keep: 'visible',
      items: [
        {
          id: 1,
          ltoken: 'lt',
          accessToken: 'at',
          refreshToken: 'rt',
          Cookies: 'caps',
          safe: true,
        },
      ],
    },
  };

  const clean = sanitizeBackupPayload(dirty);
  assert.deepEqual(clean, {
    version: 1,
    alias: 'main',
    nested: {
      keep: 'visible',
      items: [{ id: 1, safe: true }],
    },
  });

  const store = createAccountStore();
  const acc = store.addAccount({ adapterId: 'miyoushe', alias: 'Main' });
  const key = store.makeDedupKey('2026-12-20', 'miyoushe', acc.accountId, 'game:checkins');
  store.markCompleted(key, {
    status: RUN_STATUS.SUCCESS,
    cookie: 'leak',
    stoken: 'leak',
    token: 'leak',
    cred: 'leak',
    secret: 'leak',
    apiKey: 'leak',
    password: 'leak',
    summary: 'ok',
  });

  const backupJson = JSON.stringify(store.exportSanitizedBackup());
  for (const forbidden of [
    '"cookie"',
    '"stoken"',
    '"token"',
    '"cred"',
    '"secret"',
    '"apiKey"',
    '"password"',
    '"leak"',
  ]) {
    assert.equal(backupJson.includes(forbidden), false, `Backup must not contain ${forbidden}`);
  }
  assert.equal(backupJson.includes('"summary":"ok"'), true);

  const srcFiles = collectMjsFiles(CORE_SRC_DIR);
  assert.equal(srcFiles.length >= 6, true);
  for (const file of srcFiles) {
    const code = fs.readFileSync(file, 'utf8');
    const rel = path.relative(REPO_ROOT, file);
    assert.equal(/\bfrom\s+['"]node:/.test(code) || /import\s*\(\s*['"]node:/.test(code), false, `${rel} must not import node:*`);
    assert.equal(/\bwindow\./.test(code), false, `${rel} must not reference window.*`);
    assert.equal(/\bdocument\./.test(code), false, `${rel} must not reference document.*`);
  }
});

test('Test 6: NEEDS_LOGIN summary accounting sums to totalAccounts', async () => {
  const clock = makeFixedClock('2026-12-20T14:00:00');
  let idSeq = 0;
  const store = createAccountStore(null, {
    idGenerator: () => `login-${++idSeq}`,
    clock: clock.now,
  });

  store.addAccount({ adapterId: 'miyoushe', alias: 'Logged Out', channel: 'official' });
  store.addAccount({ adapterId: 'kurobbs', alias: 'Healthy', channel: 'official' });

  const orchestrator = createCommunityOrchestrator({
    bridge: {},
    registry: createAdapterRegistry({
      miyoushe: {
        async runGameCheckins() {
          return { status: RUN_STATUS.NEEDS_LOGIN };
        },
        async runForumTasks() {
          return { status: RUN_STATUS.NEEDS_LOGIN };
        },
        async fetchDailyNotes() {
          return { status: RUN_STATUS.NEEDS_LOGIN, notes: [] };
        },
      },
      kurobbs: {
        async runGameCheckins() {
          return { status: RUN_STATUS.SUCCESS };
        },
        async runForumTasks() {
          return { status: RUN_STATUS.SUCCESS };
        },
        async fetchDailyNotes() {
          return { status: RUN_STATUS.SUCCESS, notes: [] };
        },
      },
    }),
    store,
    clock: clock.now,
    sleep: async () => {},
  });

  const run = await orchestrator.runAll();
  const s = run.summary;
  assert.equal(s.totalAccounts, 2);
  assert.equal(s.needsLogin, 1);
  assert.equal(s.succeeded, 1);
  assert.equal(run.shouldCelebrate, false);
  assert.equal(
    s.succeeded + s.alreadyDone + s.needsLogin + s.needsHumanVerify + s.degraded + s.failed,
    s.totalAccounts,
  );
});

test('Test 7: pure-JS crypto matches node:crypto, widened secret sanitization, NaN daily-note guard, URL guard, and UMD bundle', async () => {
  const { createHash, createHmac } = await import('node:crypto');
  const { md5Hex, sha256Hex, hmacSha256Hex, ADAPTER_REGISTRY } = await import(
    '../packages/community-core/src/index.mjs'
  );
  const { buildCommunityCoreBundle } = await import('../tools/lib/bundle-community-core.mjs');

  for (const sample of ['', 'abc', 'salt=123&t=1700000000&r=abcdef', '跨游灵动桌宠-米游社-森空岛']) {
    assert.equal(md5Hex(sample), createHash('md5').update(sample, 'utf8').digest('hex'));
    assert.equal(sha256Hex(sample), createHash('sha256').update(sample, 'utf8').digest('hex'));
    assert.equal(
      hmacSha256Hex('skland-secret-key-测试', sample),
      createHmac('sha256', 'skland-secret-key-测试').update(sample, 'utf8').digest('hex'),
    );
  }

  const sanitized = sanitizeBackupPayload({
    accountId: 'acc-1',
    cookie_token: 'secret-ct',
    stoken_v2: 'secret-st2',
    ltoken_v2: 'secret-lt2',
    'set-cookie': 'secret-sc',
    login_ticket: 'secret-lt',
    cred_token: 'secret-cred',
    safe: { displayName: '官服大号' },
  });
  assert.deepEqual(sanitized, { accountId: 'acc-1', safe: { displayName: '官服大号' } });

  const guardedNote = projectDailyNote(
    {
      accountId: 'acc-1',
      gameId: 'wuwa',
      fetchedAt: 'not-a-date',
      stamina: { current: 100, max: 240, recoverySecPerPt: 0 },
    },
    Date.UTC(2026, 11, 20, 8, 0, 0),
  );
  assert.equal(guardedNote.projectedCurrent, 100);
  assert.equal(guardedNote.remainingSecToFull, 0);
  assert.equal(Number.isNaN(guardedNote.projectedCurrent), false);

  assert.equal(ADAPTER_REGISTRY.list().length, 4);

  const store = createAccountStore();
  const { accountId: urlAccId } = store.addAccount({
    adapterId: 'kurobbs',
    channel: CHANNELS.OFFICIAL,
    alias: '官服测试',
  });
  let seenReq = null;
  const orch = createCommunityOrchestrator({
    bridge: {
      http: {
        async request(req) {
          seenReq = req;
          return { ok: true, status: 200 };
        },
      },
    },
    registry: createAdapterRegistry({
      kurobbs: {
        async runGameCheckins(bridge) {
          await bridge.http.request(new URL('https://api.kurobbs.com/encourage/signIn/v2'));
          await bridge.http.request({ url: new URL('https://api.kurobbs.com/gamer/widget/game3/getData') });
          return { status: RUN_STATUS.SUCCESS };
        },
        async runForumTasks() {
          return { status: RUN_STATUS.SUCCESS };
        },
        async fetchDailyNotes() {
          return { status: RUN_STATUS.SUCCESS, notes: [] };
        },
      },
    }),
    store,
    sleep: async () => {},
  });
  const res = await orch.runAccount(urlAccId);
  assert.equal(res.status, RUN_STATUS.SUCCESS);
  assert.equal(seenReq.adapterId, 'kurobbs');
  assert.equal(seenReq.url, 'https://api.kurobbs.com/gamer/widget/game3/getData');

  // Verify UMD bundle evaluates cleanly with zero Node globals
  const bundleCode = buildCommunityCoreBundle();
  const sandbox = {};
  new Function('globalThis', 'window', bundleCode)(sandbox, sandbox);
  assert.equal(typeof sandbox.OmniCommunityCore.md5Hex, 'function');
  assert.equal(typeof sandbox.OmniCommunityCore.hmacSha256Hex, 'function');
  assert.equal(sandbox.OmniCommunityCore.ADAPTER_REGISTRY.list().length, 4);
});
