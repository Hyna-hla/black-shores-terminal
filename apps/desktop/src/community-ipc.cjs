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

function hasNonEmptyValue(value) {
  if (!value) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value).length > 0;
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

  function getSnapshot(nowMs = clock()) {
    const adaptersSource = typeof registry.list === 'function' ? registry.list() : DEFAULT_ADAPTERS;
    const accounts = store.listAccounts();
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

  async function handle(action, payload = {}) {
    const input = payload && typeof payload === 'object' ? payload : {};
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
        notifyPet();
        pushLog(`已添加账号「${account.alias}」(${account.adapterId})`);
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
        const { adapterId, accountId } = resolveAccountContext(input);
        const res = await bridge.interactiveWebView.openAuth({
          adapterId,
          accountId,
          url: input.url,
          successMatcher: input.successMatcher,
        });
        let savedToVault = false;
        const hasCookies = hasNonEmptyValue(res.cookies);
        const hasTokens = hasNonEmptyValue(res.capturedTokens);
        const hasStorage = hasNonEmptyValue(res.localStorage);
        if (res.completed && (hasCookies || hasTokens || hasStorage)) {
          const secretObj = {
            ...(hasTokens ? res.capturedTokens : {}),
            ...(hasCookies ? { cookies: res.cookies } : {}),
            ...(hasStorage ? { localStorage: res.localStorage } : {}),
          };
          bridge.vault.set(adapterId, accountId, secretObj);
          savedToVault = true;
        }
        if (res.completed) {
          pushLog(`已完成 ${adapterId} 登录授权`);
        }
        return {
          ok: true,
          completed: res.completed,
          partition: res.partition,
          savedToVault,
        };
      }

      case 'openHumanVerify':
      case 'open-human-verify': {
        const { account, adapterId, accountId } = resolveAccountContext(input);
        const res = await bridge.interactiveWebView.openHumanVerify({
          adapterId,
          accountId,
          url: input.url ?? account?.humanVerifyUrl ?? undefined,
        });
        return {
          ok: true,
          completed: res.completed,
          partition: res.partition,
        };
      }

      case 'runAccount':
      case 'run-account': {
        const result = await orchestrator.runAccount(input.accountId, input.options || {});
        persistState();
        notifyPet();
        pushLog(`${result.adapterId} · ${result.accountId.slice(0, 8)} → ${result.status}`);
        return { ok: true, result, community: getSnapshot() };
      }

      case 'runAll':
      case 'run-all': {
        const result = await orchestrator.runAll(input);
        persistState();
        notifyPet();
        if (result.accountResults.length === 0) {
          pushLog('尚未添加任何社区账号（请在下方卡片点击 + 添加账号）');
        } else {
          for (const item of result.accountResults) {
            pushLog(`${item.adapterId} · ${item.accountId.slice(0, 8)} → ${item.status}`);
          }
        }
        return { ok: true, result, community: getSnapshot() };
      }

      case 'resumeAfterHumanVerify':
      case 'resume-after-human-verify': {
        const result = await orchestrator.resumeAfterHumanVerify(input.accountId, input.options || {});
        persistState();
        notifyPet();
        pushLog(`人工验证恢复 · ${String(input.accountId).slice(0, 8)} → ${result.status}`);
        return { ok: true, result, community: getSnapshot() };
      }

      case 'refreshDailyNotes':
      case 'refresh-notes': {
        const notes = await orchestrator.refreshDailyNotes(input.accountId);
        persistState();
        notifyPet();
        pushLog('已刷新全部体力便笺投影');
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
        notifyPet();
        pushLog(`已手动校准 ${input.gameId} 便笺：${note.stamina.current}/${note.stamina.max}`);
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
