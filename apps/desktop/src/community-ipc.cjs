'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { createDesktopCommunityBridge, loadCommunityCore } = require('./community-bridge.cjs');

const STATE_FILENAME = 'community-state.json';

function readInitialState(stateFile, fallbackState, sanitizeBackupPayload) {
  if (stateFile && fs.existsSync(stateFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      return sanitizeBackupPayload(parsed);
    } catch {
      // Fall back to provided initial state if local JSON is unreadable.
    }
  }
  return fallbackState ? sanitizeBackupPayload(fallbackState) : null;
}

function writeStateAtomic(stateFile, payload) {
  if (!stateFile) return;
  fs.mkdirSync(path.dirname(stateFile), { recursive: true, mode: 0o700 });
  const nonce = crypto.randomBytes(6).toString('hex');
  const tmpFile = `${stateFile}.${process.pid}.${Date.now()}.${nonce}.tmp`;
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, stateFile);
  } catch (err) {
    try {
      fs.rmSync(tmpFile, { force: true });
    } catch {}
    throw err;
  }
}

function isPlainObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function mergeCookiesValue(existing, incoming) {
  if (Array.isArray(incoming)) {
    const map = new Map();
    for (const list of [Array.isArray(existing) ? existing : [], incoming]) {
      for (const c of list) {
        if (!c || !c.name) continue;
        map.set(`${c.name}\0${c.domain || ''}\0${c.path || ''}`, c);
      }
    }
    return [...map.values()];
  }
  return incoming;
}

function mergeNonEmptyMap(existing, incoming) {
  const out = {};
  for (const src of [existing, incoming]) {
    if (!isPlainObject(src)) continue;
    for (const [k, v] of Object.entries(src)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        out[k] = typeof v === 'string' ? v.trim() : v;
      }
    }
  }
  return out;
}

function hasNonEmptyValue(value) {
  if (!value) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') {
    return Object.values(value).some((v) => v !== undefined && v !== null && String(v).trim() !== '');
  }
  return false;
}

function createCommunityIpcController({
  userDataDir = null,
  safeStorage,
  openWindow = null,
  fetchImpl,
  onPetStateChange = null,
  registry: injectedRegistry = null,
  core: injectedCore = null,
  clock = () => Date.now(),
  sleep,
  nearCapRatio,
  initialState = null,
} = {}) {
  const core = loadCommunityCore(injectedCore);
  const {
    CHANNELS,
    DEFAULT_ADAPTERS,
    DEFAULT_STAMINA_RULES,
    ADAPTER_REGISTRY,
    sanitizeBackupPayload,
    createAccountStore,
    createCommunityOrchestrator,
    createManualDailyNote,
    projectDailyNote,
  } = core;

  const registry = injectedRegistry ?? ADAPTER_REGISTRY;
  const stateFile = userDataDir ? path.join(userDataDir, STATE_FILENAME) : null;
  const bridge = createDesktopCommunityBridge({
    userDataDir,
    safeStorage,
    fetchImpl,
    openWindow,
    registry,
    core,
  });
  const store = createAccountStore(
    readInitialState(stateFile, initialState, sanitizeBackupPayload),
    { clock },
  );
  const orchestrator = createCommunityOrchestrator({
    bridge,
    registry,
    store,
    clock,
    ...(sleep ? { sleep } : {}),
    ...(nearCapRatio !== undefined ? { nearCapRatio } : {}),
  });

  const lastLog = [];
  const pendingAuth = new Set();
  const checkingIn = new Set();
  let runningAll = false;

  function exportSanitizedState() {
    return sanitizeBackupPayload(store.exportState());
  }

  function persistState() {
    writeStateAtomic(stateFile, exportSanitizedState());
  }

  function notifyPet(nowMs = clock()) {
    const notification = orchestrator.getPetNotificationState(nowMs);
    if (typeof onPetStateChange === 'function') {
      onPetStateChange(notification);
    }
    return notification;
  }

  function pushLog(message) {
    lastLog.unshift(`[${new Date(clock()).toLocaleTimeString()}] ${message}`);
    if (lastLog.length > 30) lastLog.length = 30;
  }

  function safeHasCredential(adapterId, accountId) {
    if (!userDataDir) return false;
    try {
      return Boolean(bridge.vault.has(adapterId, accountId));
    } catch {
      return false;
    }
  }

  function getSnapshot(nowMs = clock()) {
    const adaptersSource = typeof registry.list === 'function' ? registry.list() : DEFAULT_ADAPTERS;
    const accounts = store.listAccounts().map((acct) => ({
      ...acct,
      hasCredential: safeHasCredential(acct.adapterId, acct.accountId),
    }));
    const notes = store.listDailyNotes().map((n) => projectDailyNote(n, nowMs));
    const notification = orchestrator.getPetNotificationState(nowMs);
    return {
      adapters: adaptersSource.map((a) => ({
        id: a.id,
        nameZh: a.nameZh,
        region: a.region,
        mode: a.mode,
        supportedGames: [...a.supportedGames],
        loginUrl: a.loginUrl,
        checkinPortalUrl: a.checkinPortalUrl,
      })),
      channels: [...CHANNELS],
      staminaRules: DEFAULT_STAMINA_RULES,
      accounts,
      notes,
      notification,
      lastLog: lastLog.slice(0, 30),
    };
  }

  function resolveAccountContext(payload) {
    const account = payload.accountId ? store.getAccount(payload.accountId) : null;
    if (account && payload.adapterId && payload.adapterId !== account.adapterId) {
      throw new Error(
        `Adapter mismatch for account "${account.accountId}": expected "${account.adapterId}", got "${payload.adapterId}"`,
      );
    }
    const adapterId = account ? account.adapterId : payload.adapterId;
    const accountId = account ? account.accountId : payload.accountId;
    return { account, adapterId, accountId };
  }

  function mergeVaultFromAuthResult(adapterId, accountId, res, { freshLogin = false } = {}) {
    const hasCookies = hasNonEmptyValue(res.cookies);
    const hasCookiesByHost = hasNonEmptyValue(res.cookiesByHost);
    const hasTokens = hasNonEmptyValue(res.capturedTokens);
    const hasStorage = hasNonEmptyValue(res.localStorage);
    if (!res.completed || !(hasCookies || hasCookiesByHost || hasTokens || hasStorage)) {
      return false;
    }
    let existing = {};
    // Only verification may carry forward an older Kuro or Skland session.
    if (userDataDir && !(freshLogin && ['kurobbs', 'skland'].includes(adapterId))) {
      try {
        const cur = bridge.vault.get(adapterId, accountId);
        if (isPlainObject(cur)) existing = cur;
      } catch {
        existing = {};
      }
    }
    const merged = {
      ...existing,
      ...(hasTokens ? mergeNonEmptyMap({}, res.capturedTokens) : {}),
    };
    if (hasCookies) {
      merged.cookies = mergeCookiesValue(existing.cookies, res.cookies);
    }
    if (hasCookiesByHost) {
      const nextByHost = mergeNonEmptyMap(existing.cookiesByHost, res.cookiesByHost);
      if (Object.keys(nextByHost).length > 0) merged.cookiesByHost = nextByHost;
    }
    if (hasStorage) {
      const nextStorage = mergeNonEmptyMap(existing.localStorage, res.localStorage);
      if (Object.keys(nextStorage).length > 0) merged.localStorage = nextStorage;
    }
    bridge.vault.set(adapterId, accountId, merged);
    return true;
  }

  async function handle(action, payload = {}) {
    const input = payload && typeof payload === 'object' ? payload : {};
    if (['run-account', 'runAccount', 'run-all', 'runAll', 'openAuth', 'open-auth', 'confirm-login', 'remove-account', 'removeAccount'].includes(action)
        && (runningAll || checkingIn.has(input.accountId) || (['runAll', 'run-all'].includes(action) && checkingIn.size))) {
      return { ok: false, error: '请等当前签到完成' };
    }
    switch (action) {
      case 'getSnapshot':
      case 'get-snapshot':
        return { ok: true, community: getSnapshot(input.nowMs) };

      case 'listAccounts':
      case 'list-accounts':
        return { ok: true, accounts: store.listAccounts(input.adapterId) };

      case 'addAccount':
      case 'add-account': {
        const account = store.addAccount({
          adapterId: input.adapterId,
          alias: String(input.alias || '').trim().slice(0, 32) || '默认账号',
          channel: input.channel || 'official',
          enabledGames: Array.isArray(input.enabledGames) ? input.enabledGames : undefined,
          enableForumTasks: input.enableForumTasks !== false,
          enableDailyNote: input.enableDailyNote !== false,
        });
        persistState();
        pushLog(`已添加账号「${account.alias}」(${account.adapterId})`);
        notifyPet();
        return { ok: true, account, community: getSnapshot() };
      }

      case 'updateAccount':
      case 'update-account': {
        const account = store.updateAccount(input.accountId, input.patch || {});
        persistState();
        notifyPet();
        return { ok: true, account, community: getSnapshot() };
      }

      case 'removeAccount':
      case 'remove-account': {
        if (pendingAuth.has(input.accountId)) return { ok: false, error: '请先完成或取消登录' };
        const existing = store.getAccount(input.accountId);
        const removed = store.removeAccount(input.accountId);
        if (existing && userDataDir) {
          try {
            bridge.vault.delete(existing.adapterId, existing.accountId);
          } catch {
            // Do not block metadata removal if vault entry cannot be touched.
          }
        }
        persistState();
        notifyPet();
        return { ok: true, removed, community: getSnapshot() };
      }

      case 'openAuth':
      case 'open-auth': {
        const { adapterId, accountId, account } = resolveAccountContext(input);
        if (!account) return { ok: false, error: '账号已移除' };
        if (pendingAuth.has(accountId)) return { ok: false, error: '该账号正在登录，请返回登录窗口' };
        pendingAuth.add(accountId);
        try {
          const res = await bridge.interactiveWebView.openAuth({
            adapterId,
            accountId,
            url: input.url,
            successMatcher: input.successMatcher,
          });
          if (!store.getAccount(accountId)) return { ok: false, error: '账号已移除' };
          const savedToVault = mergeVaultFromAuthResult(adapterId, accountId, res, { freshLogin: true });
          const outcome = savedToVault
            ? await orchestrator.confirmLogin(accountId)
            : { completed: false, message: `未检测到${registry.get(adapterId).nameZh}登录信息，请在官网完成登录后再关闭窗口` };
          if (savedToVault) {
            persistState();
            notifyPet();
          }
          pushLog(outcome.message);
          return { ok: true, ...outcome, partition: res.partition, savedToVault, community: getSnapshot() };
        } finally {
          pendingAuth.delete(accountId);
        }
      }

      case 'confirm-login': {
        const { accountId, account } = resolveAccountContext(input);
        if (!account) return { ok: false, error: '账号已移除' };
        if (pendingAuth.has(accountId)) return { ok: false, error: '登录检查中' };
        pendingAuth.add(accountId);
        try {
          const outcome = await orchestrator.confirmLogin(accountId, { fresh: false });
          persistState();
          pushLog(outcome.message);
          return { ok: true, ...outcome, community: getSnapshot() };
        } finally {
          pendingAuth.delete(accountId);
        }
      }
      case 'openHumanVerify':
      case 'open-human-verify': {
        const { account, adapterId, accountId } = resolveAccountContext(input);
        const res = await bridge.interactiveWebView.openHumanVerify({
          adapterId,
          accountId,
          url: input.url ?? account?.humanVerifyUrl ?? undefined,
        });
        mergeVaultFromAuthResult(adapterId, accountId, res);
        return {
          ok: true,
          completed: res.completed,
          partition: res.partition,
          community: getSnapshot(),
        };
      }

      case 'runAccount':
      case 'run-account': {
        if (pendingAuth.has(input.accountId)) return { ok: false, error: '请等登录检查完成后再签到' };
        checkingIn.add(input.accountId);
        let result;
        try { result = await orchestrator.runAccount(input.accountId, input.options || {}); }
        finally { checkingIn.delete(input.accountId); }
        persistState();
        pushLog(`${result.adapterId} · ${result.accountId.slice(0, 8)} → ${result.status}`);
        notifyPet();
        return { ok: true, result, community: getSnapshot() };
      }

      case 'runAll':
      case 'run-all': {
        if (pendingAuth.size) return { ok: false, error: '请等登录检查完成后再签到' };
        runningAll = true;
        let result;
        try { result = await orchestrator.runAll(input); }
        finally { runningAll = false; }
        persistState();
        if (result.accountResults.length === 0) {
          pushLog('尚未添加任何社区账号（请在下方卡片点击 + 添加账号）');
        } else {
          for (const item of result.accountResults) {
            pushLog(`${item.adapterId} · ${item.accountId.slice(0, 8)} → ${item.status}`);
          }
        }
        notifyPet();
        return { ok: true, result, community: getSnapshot() };
      }

      case 'resumeAfterHumanVerify':
      case 'resume-after-human-verify': {
        const result = await orchestrator.resumeAfterHumanVerify(input.accountId, input.options || {});
        persistState();
        pushLog(`人工验证恢复 · ${String(input.accountId).slice(0, 8)} → ${result.status}`);
        notifyPet();
        return { ok: true, result, community: getSnapshot() };
      }

      case 'refreshDailyNotes':
      case 'refresh-notes': {
        const notes = await orchestrator.refreshDailyNotes(input.accountId);
        persistState();
        pushLog('已刷新全部体力便笺投影');
        notifyPet();
        return { ok: true, notes, community: getSnapshot() };
      }

      case 'saveManualNote':
      case 'calibrate-note': {
        const targetId = input.accountId || 'local-manual';
        const note = createManualDailyNote({
          accountId: targetId,
          gameId: input.gameId,
          nickname: String(input.nickname || '本地校准').slice(0, 24),
          current: Number(input.current),
          max: input.max,
          recoverySecPerPt: input.recoverySecPerPt,
          label: input.label,
          dailies: input.dailies,
          weeklyBosses: input.weeklyBosses,
          extras: input.extras,
          nowMs: input.nowMs ?? clock(),
        });
        store.saveDailyNote(note);
        persistState();
        pushLog(`已手动校准 ${input.gameId} 便笺：${note.stamina.current}/${note.stamina.max}`);
        notifyPet();
        return { ok: true, note, community: getSnapshot() };
      }

      case 'getPetNotificationState':
      case 'get-pet-notification-state':
        return { ok: true, notification: orchestrator.getPetNotificationState(input.nowMs) };

      default:
        return { ok: false, error: `未知社区操作: ${String(action)}` };
    }
  }

  return {
    bridge,
    snapshot: getSnapshot,
    getSnapshot,
    handle,
    dispatch: handle,
    exportState: exportSanitizedState,
  };
}

module.exports = {
  STATE_FILENAME,
  createCommunityIpcController,
  createCommunityController: createCommunityIpcController,
};
