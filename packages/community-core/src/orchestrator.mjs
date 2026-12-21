import { createAccountStore } from './account-store.mjs';
import { createAdapterRegistry } from './adapters/registry.mjs';
import { projectDailyNote } from './daily-note.mjs';
import { assertAllowedHost } from './security.mjs';
import { RUN_STATUS, formatLocalDate } from './types.mjs';

const GAME_DEDUP_SCOPE = 'game:checkins';
const FORUM_DEDUP_SCOPE = 'forum:tasks';

function wrapBridgeForAdapter(bridge, adapter) {
  const source = bridge && typeof bridge === 'object' ? bridge : {};
  if (typeof source.http?.request !== 'function') {
    return source;
  }

  return {
    ...source,
    http: {
      ...source.http,
      request(req, ...rest) {
        if (typeof req === 'string' || req instanceof URL) {
          const safeUrl = assertAllowedHost(adapter, String(req));
          return source.http.request(safeUrl, ...rest);
        }
        const safeUrl = assertAllowedHost(adapter, req?.url);
        return source.http.request(
          { ...req, adapterId: req?.adapterId ?? adapter.id, url: safeUrl },
          ...rest,
        );
      },
    },
  };
}

function toDegradedResult(adapter, err) {
  return {
    status: RUN_STATUS.DEGRADED_WEBVIEW,
    portalUrl: adapter?.checkinPortalUrl ?? null,
    error: err?.message ?? String(err),
    errorCode: err?.code ?? null,
  };
}

function extractNotesArray(result) {
  if (Array.isArray(result)) {
    return result;
  }
  if (Array.isArray(result?.notes)) {
    return result.notes;
  }
  return [];
}

function isComplete(status) {
  return status === RUN_STATUS.SUCCESS || status === RUN_STATUS.ALREADY_DONE;
}

export function createCommunityOrchestrator({
  bridge,
  registry = createAdapterRegistry(),
  store = createAccountStore(),
  clock = () => Date.now(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  nearCapRatio = 0.9,
} = {}) {
  function saveNotes(accountId, rawNotes) {
    const saved = [];
    for (const note of rawNotes) {
      if (!note || typeof note !== 'object' || !note.gameId) {
        continue;
      }
      saved.push(
        store.saveDailyNote({
          ...note,
          accountId: note.accountId ?? accountId,
        }),
      );
    }
    return saved;
  }

  function haltForHumanVerify(account, localDate, verifyUrl, gameCheckin, forumTasks) {
    const resolvedUrl = verifyUrl ?? null;
    store.updateAccount(account.accountId, {
      lastStatus: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
      lastForumStatus: forumTasks?.status ?? null,
      authHint: null,
      humanVerifyUrl: resolvedUrl,
      lastRunAt: new Date(clock()).toISOString(),
    });
    return {
      accountId: account.accountId,
      adapterId: account.adapterId,
      channel: account.channel,
      localDate,
      status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
      humanVerifyUrl: resolvedUrl,
      gameCheckin,
      forumTasks,
      notes: [],
    };
  }

  // Validate through a read-only lookup. A check is not an attendance action.
  async function confirmLogin(accountId, { fresh = true } = {}) {
    const account = store.getAccount(accountId);
    const adapter = registry.get(account?.adapterId);
    if (!account || !adapter) return { completed: false, message: '账号已移除' };
    const name = adapter.nameZh;
    if (!fresh && account.lastStatus === RUN_STATUS.NEEDS_HUMAN_VERIFICATION) {
      return { completed: false, message: `${name}需要安全验证，请点「手动验证」` };
    }
    const target = {
      kurobbs: '鸣潮', skland: '明日方舟或终末地', miyoushe: '原神或星穹铁道', nte: '异环',
    }[adapter.id] ?? '游戏';
    let result;
    try {
      result = await adapter.inspectAccount(wrapBridgeForAdapter(bridge, adapter), { ...account, roles: [] });
    } catch {
      // Keep the encrypted login available for a later retry.
    }
    if (!store.getAccount(accountId)) return { completed: false, message: '账号已移除' };
    const verified = result?.status === RUN_STATUS.SUCCESS && Array.isArray(result.roles);
    const roleIds = roles => (roles ?? []).map(r =>
      [r.gameId, r.serverId ?? r.region, r.roleId ?? r.uid].join('/')).sort().join('|');
    // Older accounts might not have stored any roles. A first read-only
    // lookup must not erase a real check-in made before the upgrade.
    const firstLookup = !fresh && !account.roles?.length && account.loginState !== 'unbound';
    const changed = verified && !firstLookup && roleIds(account.roles) !== roleIds(result.roles);
    if (changed || (fresh && !verified)) store.clearAccountProgress(accountId);
    const reset = (fresh && !verified) || changed || !isComplete(account.lastStatus);
    const patch = {
      ...(verified ? { roles: result.roles } : fresh ? { roles: [] } : {}),
      ...(reset ? { lastStatus: null, humanVerifyUrl: null } : {}),
      ...(fresh || changed ? { lastForumStatus: null } : {}),
      loginState: verified ? (result.roles.length ? 'verified' : 'unbound') : 'pending',
      authHint: null,
    };
    if (result?.status === RUN_STATUS.NEEDS_LOGIN) {
      const authHint = result.authHint ?? '游戏授权未通过';
      store.updateAccount(accountId, { ...patch, lastStatus: result.status, authHint });
      return { completed: false, message: `${name} · ${authHint}` };
    }
    if (result?.status === RUN_STATUS.NEEDS_HUMAN_VERIFICATION) {
      store.updateAccount(accountId, { ...patch, lastStatus: result.status, lastForumStatus: null,
        lastRunAt: new Date(clock()).toISOString(), humanVerifyUrl: result.humanVerifyUrl ?? adapter.loginUrl });
      return { completed: false, message: `${name}需要安全验证，请点「手动验证」` };
    }
    store.updateAccount(accountId, patch);
    if (!verified) {
      return { completed: false, message: `${name}暂时无法读取角色，请稍后点「检查登录」` };
    }
    const roles = result.roles;
    const label = roles.length === 1 ? roles[0].roleName || roles[0].nickname || '1 个角色' : `${roles.length} 个角色`;
    return {
      completed: true,
      message: roles.length
        ? `${name}已登录 · ${adapter.id === 'kurobbs' ? '鸣潮 ' : ''}${label}`
        : `${name}已登录，未找到绑定的${target}角色`,
    };
  }

  async function runAccount(
    accountId,
    { includeForumTasks = true, refreshNotes = true } = {},
  ) {
    const account = store.getAccount(accountId);
    if (!account) {
      throw new Error(`Account not found: ${accountId}`);
    }

    const localDate = formatLocalDate(clock());
    const lastRunLocalDate = account.lastRunAt ? formatLocalDate(account.lastRunAt) : null;
    if (
      account.lastStatus === RUN_STATUS.NEEDS_HUMAN_VERIFICATION &&
      lastRunLocalDate === localDate
    ) {
      const forumPaused = account.lastForumStatus === RUN_STATUS.NEEDS_HUMAN_VERIFICATION;
      const paused = {
        status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
        humanVerifyUrl: account.humanVerifyUrl ?? null,
        skipped: true,
      };
      return {
        accountId,
        adapterId: account.adapterId,
        channel: account.channel,
        localDate,
        status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
        humanVerifyUrl: account.humanVerifyUrl ?? null,
        gameCheckin: forumPaused ? { status: RUN_STATUS.ALREADY_DONE, skipped: true } : paused,
        forumTasks: forumPaused ? paused : null,
        notes: [],
      };
    }

    const adapter = registry.get(account.adapterId);
    if (!adapter) {
      const error = `Adapter not registered: ${account.adapterId}`;
      store.updateAccount(accountId, {
        lastStatus: RUN_STATUS.DEGRADED_WEBVIEW,
        lastRunAt: new Date(clock()).toISOString(),
      });
      return {
        accountId,
        adapterId: account.adapterId,
        channel: account.channel,
        localDate,
        status: RUN_STATUS.DEGRADED_WEBVIEW,
        portalUrl: null,
        gameCheckin: { status: RUN_STATUS.DEGRADED_WEBVIEW, error },
        forumTasks: null,
        notes: [],
      };
    }

    const guardedBridge = wrapBridgeForAdapter(bridge, adapter);
    const gameDedupKey = store.makeDedupKey(
      localDate,
      account.adapterId,
      account.accountId,
      GAME_DEDUP_SCOPE,
    );
    const forumDedupKey = store.makeDedupKey(
      localDate,
      account.adapterId,
      account.accountId,
      FORUM_DEDUP_SCOPE,
    );

    let gameCheckin;
    if (store.hasCompleted(gameDedupKey)) {
      gameCheckin = { status: RUN_STATUS.ALREADY_DONE, skipped: true };
    } else {
      try {
        gameCheckin = await adapter.runGameCheckins(guardedBridge, account, {
          sleep,
          localDate,
        });
      } catch (err) {
        gameCheckin = toDegradedResult(adapter, err);
        store.updateAccount(accountId, {
          lastStatus: RUN_STATUS.DEGRADED_WEBVIEW,
          authHint: null,
          lastForumStatus: null,
          lastRunAt: new Date(clock()).toISOString(),
        });
        return {
          accountId,
          adapterId: account.adapterId,
          channel: account.channel,
          localDate,
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          portalUrl: adapter.checkinPortalUrl,
          gameCheckin,
          forumTasks: null,
          notes: [],
        };
      }

      if (gameCheckin?.status === RUN_STATUS.NEEDS_HUMAN_VERIFICATION) {
        return haltForHumanVerify(
          account,
          localDate,
          gameCheckin.humanVerifyUrl ?? adapter.loginUrl,
          gameCheckin,
          null,
        );
      }

      if (
        gameCheckin?.status === RUN_STATUS.SUCCESS ||
        gameCheckin?.status === RUN_STATUS.ALREADY_DONE
      ) {
        store.markCompleted(gameDedupKey, {
          accountId,
          adapterId: account.adapterId,
          channel: account.channel,
          localDate,
          scope: GAME_DEDUP_SCOPE,
          status: gameCheckin.status,
        });
      }
    }

    let forumTasks = null;
    const stopAfterLoginError = gameCheckin?.status === RUN_STATUS.NEEDS_LOGIN ||
      gameCheckin?.reason === 'NO_BOUND_ROLE' ||
      (adapter.id === 'skland' && gameCheckin?.status === RUN_STATUS.DEGRADED_WEBVIEW && !gameCheckin.partialSuccess);
    if (isComplete(gameCheckin?.status) && includeForumTasks && account.enableForumTasks) {
      if (store.hasCompleted(forumDedupKey)) {
        forumTasks = { status: RUN_STATUS.ALREADY_DONE, skipped: true };
      } else {
        try {
          forumTasks = await adapter.runForumTasks(guardedBridge, account, {
            sleep,
            localDate,
          });
        } catch (err) {
          forumTasks = toDegradedResult(adapter, err);
        }

        if (forumTasks?.status === RUN_STATUS.NEEDS_HUMAN_VERIFICATION) {
          return haltForHumanVerify(
            account,
            localDate,
            forumTasks.humanVerifyUrl ?? adapter.loginUrl,
            gameCheckin,
            forumTasks,
          );
        }

        if (
          forumTasks?.status === RUN_STATUS.SUCCESS ||
          forumTasks?.status === RUN_STATUS.ALREADY_DONE
        ) {
          store.markCompleted(forumDedupKey, {
            accountId,
            adapterId: account.adapterId,
            channel: account.channel,
            localDate,
            scope: FORUM_DEDUP_SCOPE,
            status: forumTasks.status,
          });
        }
      }
    }

    let notes = [];
    let notesError = null;
    if (!stopAfterLoginError && refreshNotes && account.enableDailyNote) {
      try {
        const fetched = await adapter.fetchDailyNotes(guardedBridge, account, {
          localDate,
        });
        notes = saveNotes(accountId, extractNotesArray(fetched));
      } catch (err) {
        notesError = err?.message ?? String(err);
      }
    }

    // Forum authorization is independent of game attendance.
    const status = gameCheckin?.status ?? RUN_STATUS.FAILED;
    store.updateAccount(accountId, {
      lastStatus: status,
      lastForumStatus: forumTasks?.status ?? null,
      authHint: gameCheckin?.authHint ?? forumTasks?.authHint ?? null,
      ...(status === RUN_STATUS.NEEDS_LOGIN ? { loginState: 'pending' } : {}),
      ...(gameCheckin?.reason === 'NO_BOUND_ROLE' ? { loginState: 'unbound', roles: [] } : {}),
      ...(!gameCheckin?.skipped && isComplete(status) ? { loginState: 'verified' } : {}),
      humanVerifyUrl: null,
      lastRunAt: new Date(clock()).toISOString(),
    });

    const result = {
      accountId,
      adapterId: account.adapterId,
      channel: account.channel,
      localDate,
      status,
      gameCheckin,
      forumTasks,
      notes,
    };
    if (status === RUN_STATUS.DEGRADED_WEBVIEW) {
      result.portalUrl = adapter.checkinPortalUrl;
    }
    if (notesError !== null) {
      result.notesError = notesError;
    }
    return result;
  }

  async function runAll(opts = {}) {
    const localDate = formatLocalDate(clock());
    const accounts = store.listAccounts();
    const accountResults = [];

    for (const account of accounts) {
      try {
        accountResults.push(await runAccount(account.accountId, opts));
      } catch (err) {
        const adapter = registry.get(account.adapterId);
        accountResults.push({
          accountId: account.accountId,
          adapterId: account.adapterId,
          channel: account.channel,
          localDate,
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          portalUrl: adapter?.checkinPortalUrl ?? null,
          error: err?.message ?? String(err),
          gameCheckin: toDegradedResult(adapter, err),
          forumTasks: null,
          notes: [],
        });
      }
    }

    let succeeded = 0;
    let alreadyDone = 0;
    let needsHumanVerify = 0;
    let degraded = 0;
    let failed = 0;
    let needsLogin = 0;

    for (const res of accountResults) {
      switch (res.status) {
        case RUN_STATUS.SUCCESS:
          succeeded += 1;
          break;
        case RUN_STATUS.ALREADY_DONE:
          alreadyDone += 1;
          break;
        case RUN_STATUS.NEEDS_HUMAN_VERIFICATION:
          needsHumanVerify += 1;
          break;
        case RUN_STATUS.DEGRADED_WEBVIEW:
          degraded += 1;
          break;
        case RUN_STATUS.NEEDS_LOGIN:
          needsLogin += 1;
          break;
        default:
          failed += 1;
          break;
      }
    }

    const totalAccounts = accountResults.length;
    const shouldCelebrate =
      totalAccounts > 0 &&
      needsHumanVerify === 0 &&
      degraded === 0 &&
      failed === 0 &&
      needsLogin === 0 &&
      accountResults.every(r => !r.forumTasks || isComplete(r.forumTasks.status)) &&
      succeeded + alreadyDone === totalAccounts;

    return {
      localDate,
      accountResults,
      summary: {
        totalAccounts,
        succeeded,
        alreadyDone,
        needsLogin,
        needsHumanVerify,
        degraded,
        failed,
      },
      shouldCelebrate,
    };
  }

  async function resumeAfterHumanVerify(accountId, opts = {}) {
    const account = store.getAccount(accountId);
    if (!account) {
      throw new Error(`Account not found: ${accountId}`);
    }

    const openVerify = bridge?.interactiveWebView?.openHumanVerify;
    if (typeof openVerify !== 'function') {
      return {
        completed: false,
        status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
        humanVerifyUrl: account.humanVerifyUrl ?? null,
        accountResult: null,
      };
    }

    const verifyResult = await openVerify({
      accountId: account.accountId,
      adapterId: account.adapterId,
      url: account.humanVerifyUrl ?? null,
    });

    if (verifyResult?.completed !== true) {
      return {
        completed: false,
        status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
        humanVerifyUrl: account.humanVerifyUrl ?? null,
        accountResult: null,
      };
    }

    store.updateAccount(accountId, {
      lastStatus: null,
      humanVerifyUrl: null,
    });
    const accountResult = await runAccount(accountId, opts);
    return {
      completed: true,
      status: accountResult.status,
      accountResult,
    };
  }

  async function refreshDailyNotes(accountId) {
    const targets =
      accountId !== undefined
        ? [store.getAccount(accountId)].map((acc) => {
            if (!acc) throw new Error(`Account not found: ${accountId}`);
            return acc;
          })
        : store.listAccounts().filter((acc) => acc.enableDailyNote);

    const localDate = formatLocalDate(clock());
    const projected = [];

    for (const account of targets) {
      const adapter = registry.get(account.adapterId);
      if (adapter) {
        try {
          const guardedBridge = wrapBridgeForAdapter(bridge, adapter);
          const fetched = await adapter.fetchDailyNotes(guardedBridge, account, {
            localDate,
          });
          saveNotes(account.accountId, extractNotesArray(fetched));
        } catch {
          // Keep existing cached notes untouched when refresh fails.
        }
      }

      const nowMs = clock();
      for (const note of store.listDailyNotes(account.accountId)) {
        projected.push(projectDailyNote(note, nowMs, { nearCapRatio }));
      }
    }

    return projected;
  }

  function getPetNotificationState(nowMs = clock()) {
    const localDate = formatLocalDate(nowMs);
    const accounts = store.listAccounts();

    let uncheckedCount = 0;
    let pendingForum = false;
    let needsHumanVerifyCount = 0;

    for (const account of accounts) {
      if (account.lastStatus === RUN_STATUS.NEEDS_HUMAN_VERIFICATION) {
        needsHumanVerifyCount += 1;
      }
      const gameDone = store.hasCompleted(
        store.makeDedupKey(localDate, account.adapterId, account.accountId, GAME_DEDUP_SCOPE),
      );
      const forumDone =
        !account.enableForumTasks ||
        store.hasCompleted(
          store.makeDedupKey(localDate, account.adapterId, account.accountId, FORUM_DEDUP_SCOPE),
        );
      if (!gameDone) uncheckedCount += 1;
      if (!forumDone) pendingForum = true;
    }

    const nearCapGames = store
      .listDailyNotes()
      .map((note) => projectDailyNote(note, nowMs, { nearCapRatio }))
      .filter((note) => note.isNearCap);

    const shouldCelebrate =
      accounts.length > 0 && uncheckedCount === 0 && !pendingForum && needsHumanVerifyCount === 0;

    return {
      uncheckedCount,
      needsHumanVerifyCount,
      nearCapGames,
      shouldCelebrate,
    };
  }

  return {
    confirmLogin,
    runAccount,
    runAll,
    resumeAfterHumanVerify,
    refreshDailyNotes,
    getPetNotificationState,
  };
}
