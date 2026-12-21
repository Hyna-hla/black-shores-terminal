import { DEFAULT_ADAPTERS } from './adapters/registry.mjs';
import { sanitizeBackupPayload } from './security.mjs';
import { CHANNELS, RUN_STATUS, formatLocalDate } from './types.mjs';

const ALLOWED_UPDATE_FIELDS = new Set([
  'alias',
  'channel',
  'enabledGames',
  'enableForumTasks',
  'enableDailyNote',
  'lastStatus',
  'lastForumStatus',
  'authHint',
  'loginState',
  'roles',
  'humanVerifyUrl',
  'lastRunAt',
]);

const DEFAULT_ADAPTER_GAMES = new Map(
  DEFAULT_ADAPTERS.map((adapter) => [adapter.id, [...adapter.supportedGames]]),
);

let fallbackSeq = 0;

function defaultIdGenerator(clock) {
  const cryptoObj = globalThis.crypto;
  if (typeof cryptoObj?.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  fallbackSeq += 1;
  return `acct-${clock().toString(36)}-${fallbackSeq.toString(36)}`;
}

function deepClone(value) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return new Date(value.getTime());
  }
  if (Array.isArray(value)) {
    return value.map(deepClone);
  }
  const copy = {};
  for (const [k, v] of Object.entries(value)) {
    copy[k] = deepClone(v);
  }
  return copy;
}

function makeNoteKey(note) {
  return `${note.accountId}|${note.gameId}|${note.uid ?? 'default'}`;
}

export function createAccountStore(
  initialState = null,
  { idGenerator, clock = () => Date.now() } = {},
) {
  const nextId =
    typeof idGenerator === 'function' ? idGenerator : () => defaultIdGenerator(clock);

  const accounts = new Map();
  const dedupLedger = new Map();
  const dailyNotes = new Map();

  if (initialState && typeof initialState === 'object') {
    if (Array.isArray(initialState.accounts)) {
      for (const raw of initialState.accounts) {
        if (!raw || typeof raw !== 'object') continue;
        const accountId = raw.accountId ?? nextId();
        const cloned = deepClone(raw);
        cloned.accountId = accountId;
        cloned.vaultKey = cloned.vaultKey ?? `vault://${cloned.adapterId}/${accountId}`;
        accounts.set(accountId, cloned);
      }
    }

    if (initialState.dedupLedger && typeof initialState.dedupLedger === 'object') {
      for (const [key, record] of Object.entries(initialState.dedupLedger)) {
        dedupLedger.set(key, deepClone(record));
      }
      // 1.1.0 combined both statuses. Only recover success from a recorded
      // game result. ALREADY_DONE without roles was ambiguous in that version.
      for (const profile of accounts.values()) {
        if ('lastForumStatus' in profile) continue;
        profile.lastForumStatus = null;
        if (!profile.lastRunAt || !Number.isFinite(Date.parse(profile.lastRunAt))) continue;
        const key = makeDedupKey(formatLocalDate(profile.lastRunAt), profile.adapterId,
          profile.accountId, 'game:checkins');
        const previous = dedupLedger.get(key)?.status;
        if (previous === RUN_STATUS.ALREADY_DONE && !profile.roles?.length &&
            ['miyoushe', 'kurobbs'].includes(profile.adapterId)) {
          dedupLedger.delete(key);
          if (profile.lastStatus !== RUN_STATUS.NEEDS_HUMAN_VERIFICATION) profile.lastStatus = null;
        } else if (profile.lastStatus === RUN_STATUS.NEEDS_LOGIN && profile.enableForumTasks &&
            (previous === RUN_STATUS.SUCCESS || previous === RUN_STATUS.ALREADY_DONE)) {
          profile.lastStatus = previous;
          profile.lastForumStatus = RUN_STATUS.NEEDS_LOGIN;
        }
      }
    }

    if (Array.isArray(initialState.dailyNotes)) {
      for (const note of initialState.dailyNotes) {
        if (!note || typeof note !== 'object' || !note.accountId || !note.gameId) continue;
        dailyNotes.set(makeNoteKey(note), deepClone(note));
      }
    }
  }

  function addAccount({
    adapterId,
    alias,
    channel = 'official',
    enabledGames,
    enableForumTasks = true,
    enableDailyNote = true,
  }) {
    if (!adapterId || typeof adapterId !== 'string') {
      throw new TypeError('adapterId must be a non-empty string');
    }
    if (!alias || typeof alias !== 'string') {
      throw new TypeError('alias must be a non-empty string');
    }
    if (!CHANNELS.includes(channel)) {
      throw new TypeError(`Invalid channel "${channel}". Expected one of: ${CHANNELS.join(', ')}`);
    }

    const accountId = nextId();
    const resolvedGames = Array.isArray(enabledGames)
      ? [...enabledGames]
      : [...(DEFAULT_ADAPTER_GAMES.get(adapterId) ?? [])];

    const profile = {
      accountId,
      adapterId,
      alias,
      channel,
      enabledGames: resolvedGames,
      enableForumTasks: Boolean(enableForumTasks),
      enableDailyNote: Boolean(enableDailyNote),
      vaultKey: `vault://${adapterId}/${accountId}`,
      roles: [],
      lastStatus: null,
      lastForumStatus: null,
      authHint: null,
      humanVerifyUrl: null,
      lastRunAt: null,
      createdAt: new Date(clock()).toISOString(),
    };

    accounts.set(accountId, profile);
    return deepClone(profile);
  }

  function updateAccount(accountId, patch) {
    const existing = accounts.get(accountId);
    if (!existing) {
      throw new Error(`Account not found: ${accountId}`);
    }
    if (!patch || typeof patch !== 'object') {
      return deepClone(existing);
    }

    for (const [key, value] of Object.entries(patch)) {
      if (!ALLOWED_UPDATE_FIELDS.has(key)) {
        continue;
      }
      if (key === 'channel' && !CHANNELS.includes(value)) {
        throw new TypeError(`Invalid channel "${value}". Expected one of: ${CHANNELS.join(', ')}`);
      }
      existing[key] = deepClone(value);
    }
    return deepClone(existing);
  }

  function removeAccount(accountId) {
    if (!accounts.has(accountId)) {
      return false;
    }
    accounts.delete(accountId);
    clearAccountProgress(accountId);
    return true;
  }

  function clearAccountProgress(accountId) {
    for (const [key, entry] of dedupLedger.entries()) {
      const keyAccountId = key.split('|')[2];
      if (entry?.accountId === accountId || keyAccountId === accountId) {
        dedupLedger.delete(key);
      }
    }

    for (const [key, note] of dailyNotes.entries()) {
      if (note?.accountId === accountId) {
        dailyNotes.delete(key);
      }
    }
  }

  function getAccount(accountId) {
    const existing = accounts.get(accountId);
    return existing ? deepClone(existing) : null;
  }

  function listAccounts(adapterId) {
    const items = [];
    for (const account of accounts.values()) {
      if (adapterId === undefined || account.adapterId === adapterId) {
        items.push(deepClone(account));
      }
    }
    return items;
  }

  function makeDedupKey(localDate, adapterId, accountId, scope) {
    return `${localDate}|${adapterId}|${accountId}|${scope}`;
  }

  function hasCompleted(key) {
    return dedupLedger.has(key);
  }

  function markCompleted(key, record = {}) {
    const [localDateFromKey, adapterIdFromKey, accountIdFromKey, scopeFromKey] =
      String(key).split('|');
    const stored = {
      ...deepClone(record),
      key,
      localDate: record?.localDate ?? localDateFromKey,
      adapterId: record?.adapterId ?? adapterIdFromKey,
      accountId: record?.accountId ?? accountIdFromKey,
      scope: record?.scope ?? scopeFromKey,
      recordedAt: record?.recordedAt ?? new Date(clock()).toISOString(),
    };
    dedupLedger.set(key, stored);
    return deepClone(stored);
  }

  function getDailyLog(localDate) {
    const log = {};
    for (const [key, record] of dedupLedger.entries()) {
      if (record?.localDate === localDate || key.startsWith(`${localDate}|`)) {
        log[key] = deepClone(record);
      }
    }
    return log;
  }

  function saveDailyNote(note) {
    if (!note?.accountId || !note?.gameId) {
      throw new TypeError('Daily note must include accountId and gameId');
    }
    const cloned = deepClone(note);
    dailyNotes.set(makeNoteKey(cloned), cloned);
    return deepClone(cloned);
  }

  function listDailyNotes(accountId) {
    const notes = [];
    for (const note of dailyNotes.values()) {
      if (accountId === undefined || note.accountId === accountId) {
        notes.push(deepClone(note));
      }
    }
    return notes;
  }

  function exportState() {
    const dedupObj = {};
    for (const [key, record] of dedupLedger.entries()) {
      dedupObj[key] = deepClone(record);
    }
    return {
      version: 1,
      accounts: listAccounts(),
      dedupLedger: dedupObj,
      dailyNotes: listDailyNotes(),
    };
  }

  function exportSanitizedBackup() {
    return sanitizeBackupPayload(exportState());
  }

  return {
    addAccount,
    updateAccount,
    removeAccount,
    clearAccountProgress,
    getAccount,
    listAccounts,
    makeDedupKey,
    hasCompleted,
    markCompleted,
    getDailyLog,
    saveDailyNote,
    listDailyNotes,
    exportState,
    exportSanitizedBackup,
  };
}
