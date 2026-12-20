'use strict';

const {
  CHANNELS,
  DEFAULT_ADAPTERS,
  DEFAULT_STAMINA_RULES,
  createAccountStore,
  createCommunityOrchestrator,
  createManualDailyNote,
  projectDailyNote,
} = require('../vendor/community-core.js');

function createCommunityController({ getPersistedState, setPersistedState, save }) {
  const store = createAccountStore(getPersistedState());
  const orchestrator = createCommunityOrchestrator({
    store,
    // Phase 1 keeps pet windows offline: no public network bridge is injected yet.
    bridge: { interactiveWebView: null },
  });
  let lastLog = [];

  function sync() {
    setPersistedState(store.exportState());
    save();
  }

  function snapshot(nowMs = Date.now()) {
    const accounts = store.listAccounts();
    const notes = store.listDailyNotes().map((n) => projectDailyNote(n, nowMs));
    const notification = orchestrator.getPetNotificationState(nowMs);
    return {
      adapters: DEFAULT_ADAPTERS.map((a) => ({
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

  async function handle(action, payload = {}) {
    switch (action) {
      case 'add-account': {
        const account = store.addAccount({
          adapterId: payload.adapterId,
          alias: String(payload.alias || '').trim().slice(0, 32) || '默认账号',
          channel: payload.channel || 'official',
          enabledGames: Array.isArray(payload.enabledGames) ? payload.enabledGames : undefined,
          enableForumTasks: payload.enableForumTasks !== false,
          enableDailyNote: payload.enableDailyNote !== false,
        });
        sync();
        lastLog.unshift(`[${new Date().toLocaleTimeString()}] 已添加账号「${account.alias}」(${account.adapterId})`);
        return { ok: true, account, community: snapshot() };
      }
      case 'update-account': {
        const account = store.updateAccount(payload.accountId, payload.patch || {});
        sync();
        return { ok: true, account, community: snapshot() };
      }
      case 'remove-account': {
        store.removeAccount(payload.accountId);
        sync();
        return { ok: true, community: snapshot() };
      }
      case 'calibrate-note': {
        const targetId = payload.accountId || 'local-manual';
        const note = createManualDailyNote({
          accountId: targetId,
          gameId: payload.gameId,
          nickname: String(payload.nickname || '本地校准').slice(0, 24),
          current: Number(payload.current),
        });
        store.saveDailyNote(note);
        sync();
        lastLog.unshift(`[${new Date().toLocaleTimeString()}] 已手动校准 ${payload.gameId} 便笺：${note.stamina.current}/${note.stamina.max}`);
        return { ok: true, community: snapshot() };
      }
      case 'run-all': {
        const res = await orchestrator.runAll();
        sync();
        const stamp = new Date().toLocaleTimeString();
        if (res.accountResults.length === 0) {
          lastLog.unshift(`[${stamp}] 尚未添加任何社区账号（请在下方卡片点击 + 添加账号）`);
        } else {
          for (const item of res.accountResults) {
            const label =
              item.status === 'DEGRADED_WEBVIEW'
                ? 'Phase 1 离线安全降级（待 Phase 2 接通）'
                : item.status;
            lastLog.unshift(`[${stamp}] ${item.adapterId} · ${item.accountId.slice(0, 8)} → ${label}`);
          }
        }
        return { ok: true, result: res, community: snapshot() };
      }
      case 'refresh-notes': {
        await orchestrator.refreshDailyNotes();
        sync();
        lastLog.unshift(`[${new Date().toLocaleTimeString()}] 已按本地时钟刷新全部体力便笺投影`);
        return { ok: true, community: snapshot() };
      }
      default:
        return { ok: false, error: `未知社区操作: ${String(action)}` };
    }
  }

  return { snapshot, handle, exportState: () => store.exportState() };
}

module.exports = { createCommunityController };
