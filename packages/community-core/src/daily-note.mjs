export const DEFAULT_STAMINA_RULES = Object.freeze({
  wuwa: Object.freeze({ label: '结晶波片', max: 240, recoverySecPerPt: 360 }),
  genshin: Object.freeze({ label: '原粹树脂', max: 200, recoverySecPerPt: 480 }),
  hsr: Object.freeze({ label: '开拓力', max: 300, recoverySecPerPt: 360 }),
  arknights: Object.freeze({ label: '理智', max: 135, recoverySecPerPt: 360 }),
  endfield: Object.freeze({ label: '理智', max: 240, recoverySecPerPt: 360 }),
  nte: Object.freeze({ label: '活力', max: 240, recoverySecPerPt: 360 }),
  'silver-palace': Object.freeze({ label: '体力', max: 240, recoverySecPerPt: 360 }),
});

export function createManualDailyNote({
  accountId,
  gameId,
  uid = 'manual',
  nickname = '',
  current,
  max,
  recoverySecPerPt,
  label,
  dailies,
  weeklyBosses,
  extras = [],
  nowMs = Date.now(),
}) {
  if (!accountId || typeof accountId !== 'string') {
    throw new TypeError('accountId must be a non-empty string');
  }
  if (!gameId || typeof gameId !== 'string') {
    throw new TypeError('gameId must be a non-empty string');
  }

  const rule = DEFAULT_STAMINA_RULES[gameId];
  const resolvedMax = max ?? rule?.max;
  const resolvedRecovery = recoverySecPerPt ?? rule?.recoverySecPerPt;
  const resolvedLabel = label ?? rule?.label ?? '体力';

  if (!Number.isFinite(resolvedMax) || resolvedMax <= 0) {
    throw new TypeError(`Invalid stamina max for game "${gameId}"`);
  }
  if (!Number.isFinite(resolvedRecovery) || resolvedRecovery <= 0) {
    throw new TypeError(`Invalid recoverySecPerPt for game "${gameId}"`);
  }
  if (!Number.isFinite(current)) {
    throw new TypeError('current stamina must be a finite number');
  }

  const clampedCurrent = Math.max(0, Math.min(resolvedMax, Math.floor(current)));
  const remainingPts = Math.max(0, resolvedMax - clampedCurrent);
  const fullAtIso =
    remainingPts === 0
      ? null
      : new Date(nowMs + remainingPts * resolvedRecovery * 1000).toISOString();

  const note = {
    accountId,
    gameId,
    uid: String(uid),
    nickname: String(nickname),
    stamina: {
      label: resolvedLabel,
      current: clampedCurrent,
      max: resolvedMax,
      recoverySecPerPt: resolvedRecovery,
      fullAtIso,
    },
    dailies: dailies ? { ...dailies } : { label: '每日任务', current: 0, max: 0 },
    extras: Array.isArray(extras) ? extras.map((item) => ({ ...item })) : [],
    fetchedAt: new Date(nowMs).toISOString(),
    source: 'manual-fallback',
  };

  if (weeklyBosses) {
    note.weeklyBosses = { ...weeklyBosses };
  }

  return note;
}

export function projectDailyNote(
  note,
  nowMs = Date.now(),
  { nearCapRatio = 0.9 } = {},
) {
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const parsedFetchedMs = Date.parse(note?.fetchedAt);
  const fetchedMs = Number.isFinite(parsedFetchedMs) ? parsedFetchedMs : safeNowMs;
  const elapsedSec = Math.max(0, Math.floor((safeNowMs - fetchedMs) / 1000));
  const rawMax = Number(note?.stamina?.max);
  const rawCurrent = Number(note?.stamina?.current);
  const rawRecovery = Number(note?.stamina?.recoverySecPerPt);
  const max = Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 0;
  const current = Number.isFinite(rawCurrent) ? Math.max(0, Math.min(max || rawCurrent, rawCurrent)) : 0;
  const recoverySecPerPt = Number.isFinite(rawRecovery) && rawRecovery > 0 ? rawRecovery : 0;

  const gained = recoverySecPerPt > 0 ? Math.floor(elapsedSec / recoverySecPerPt) : 0;
  const projectedCurrent = max > 0 ? Math.min(max, current + gained) : current;
  const remainingPts = Math.max(0, max - projectedCurrent);
  const remainderIntoCurrentPt = recoverySecPerPt > 0 ? elapsedSec % recoverySecPerPt : 0;
  const remainingSecToFull =
    remainingPts === 0 || recoverySecPerPt <= 0
      ? 0
      : remainingPts * recoverySecPerPt - remainderIntoCurrentPt;
  const isFull = max > 0 ? projectedCurrent >= max : false;
  const isNearCap = max > 0 ? projectedCurrent / max >= nearCapRatio : false;
  const fullAtIso =
    remainingSecToFull === 0
      ? null
      : new Date(safeNowMs + remainingSecToFull * 1000).toISOString();

  return {
    ...note,
    stamina: {
      ...note.stamina,
      fullAtIso,
    },
    projectedCurrent,
    gained,
    elapsedSec,
    remainingPts,
    remainingSecToFull,
    isFull,
    isNearCap,
    projectedAt: new Date(safeNowMs).toISOString(),
  };
}
