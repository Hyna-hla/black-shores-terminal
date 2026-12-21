import { DEFAULT_STAMINA_RULES } from '../daily-note.mjs';
import { assertAllowedHost } from '../security.mjs';
import { ADAPTER_MODES, RUN_STATUS, loginFailure } from '../types.mjs';
import { createSklandSignHeaders } from './skland-sign.mjs';

const SKLAND_ADAPTER_ID = 'skland';
const SKLAND_ALLOWED_HOSTS = Object.freeze([
  'zonai.skland.com',
  'as.hypergryph.com',
  'www.skland.com',
]);
const SKLAND_LOGIN_URL = 'https://www.skland.com/';
const SKLAND_PORTAL_URL = 'https://www.skland.com/';
const SKLAND_APP_CODE = '4ca99fa6b56cc2ba';
const SKLAND_DEFAULT_PLATFORM = '3';
const SKLAND_DEFAULT_VNAME = '1.0.0';
const SKLAND_DEFAULT_USER_AGENT =
  'Skland/1.21.0 (com.hypergryph.skland; build:102100065; Android 33; ) Okhttp/4.11.0';
const SKLAND_DEFAULT_DELAY_RANGE = Object.freeze([1200, 2600]);
const SKLAND_DEFAULT_MAX_REQUESTS = 10;
const SKLAND_MAX_REQUESTS_CEILING = 20;

const SKLAND_ENDPOINTS = Object.freeze({
  oauthGrant: 'https://as.hypergryph.com/user/oauth2/v2/grant',
  generateCred: 'https://zonai.skland.com/api/v1/user/auth/generate_cred_by_code',
  binding: 'https://zonai.skland.com/api/v1/game/player/binding',
  arknightsAttendance: 'https://zonai.skland.com/api/v1/game/attendance',
  arknightsInfo: 'https://zonai.skland.com/api/v1/game/player/info',
  endfieldAttendance: 'https://zonai.skland.com/api/v1/game/endfield/attendance',
  endfieldDetail: 'https://zonai.skland.com/api/v1/game/endfield/card/detail',
  scoreCheckin: 'https://zonai.skland.com/api/v1/score/checkin',
});

const SKLAND_GAME_BOARDS = Object.freeze({
  arknights: '1',
  endfield: '3',
});

const SKLAND_ALREADY_SIGNED_CODES = new Set([10001]);
const SKLAND_AUTH_EXPIRED_CODES = new Set([10000, 10002]);
const SKLAND_RISK_CODES = new Set([10003, 10004, 10010, 40300, 40301]);
const SKLAND_RISK_MSG_RE = /geetest|captcha|滑块|人机|风控|验证码|安全验证/i;
const SKLAND_HTTP_CHALLENGE_RE = /geetest|captcha|challenge|verify|risk|滑块|人机|风控|验证/i;

function sklandParseKeyValues(source, target) {
  if (!source) return;
  if (typeof source === 'string') {
    for (const part of source.split(';')) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const key = part.slice(0, idx).trim();
      const value = part.slice(idx + 1).trim();
      if (key && value && !(key in target)) {
        target[key] = value;
      }
    }
    return;
  }
  if (Array.isArray(source)) {
    for (const item of source) {
      if (item && typeof item === 'object' && item.name && item.value !== undefined) {
        const key = String(item.name).trim();
        const value = String(item.value).trim();
        if (key && value && !(key in target)) {
          target[key] = value;
        }
      }
    }
    return;
  }
  if (typeof source === 'object') {
    for (const [k, v] of Object.entries(source)) {
      if (typeof v === 'string' || typeof v === 'number') {
        const value = String(v).trim();
        if (k && value && !(k in target)) {
          target[k] = value;
        }
      }
    }
  }
}

function sklandExtractCredFields(raw) {
  const bag = {};
  if (!raw || typeof raw !== 'object') {
    return bag;
  }
  sklandParseKeyValues(raw, bag);
  sklandParseKeyValues(raw.capturedTokens, bag);
  sklandParseKeyValues(raw.localStorage, bag);
  sklandParseKeyValues(raw.cookie, bag);
  sklandParseKeyValues(raw.cookies, bag);
  if (raw.cookiesByHost && typeof raw.cookiesByHost === 'object') {
    for (const hostCookies of Object.values(raw.cookiesByHost)) {
      sklandParseKeyValues(hostCookies, bag);
    }
  }
  return bag;
}

function sklandHasNonEmptyValue(value) {
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === 'object') return Object.keys(value).length > 0;
  return false;
}

function sklandHasNonEmptyCookiesByHost(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.values(value).some(sklandHasNonEmptyValue);
}

function sklandRedactSecrets(text, secrets = []) {
  let out = String(text ?? '');
  for (const secret of secrets) {
    if (typeof secret === 'string' && secret.trim().length > 0) {
      out = out.split(secret).join('[redacted]');
    }
  }
  return out;
}

function sklandReadVaultRecord(bridge, accountId) {
  if (typeof bridge?.vault?.get !== 'function') {
    return null;
  }
  const raw = bridge.vault.get(SKLAND_ADAPTER_ID, accountId);
  return raw && typeof raw === 'object' ? raw : null;
}

// Web storage can contain a JSON-encoded string. An object or a placeholder
// is not a valid login and must never be submitted as one.
function storedString(raw) {
  let value = String(raw ?? '').trim();
  if (value.startsWith('"')) {
    try { value = JSON.parse(value).trim(); } catch { return ''; }
  }
  return /^(?:null$|undefined$|\{|\[)/i.test(value) ? '' : value;
}

function sklandExtractAuthFromBag(bag) {
  const cred = storedString(bag.cred);
  const token = storedString(bag.token);
  const hgToken = storedString(bag.hgToken) || storedString(bag.oauthToken) || storedString(bag.SK_OAUTH_CRED_KEY);
  const dId = String(bag.dId || bag.did || '').trim();
  const platform = String(bag.platform || SKLAND_DEFAULT_PLATFORM).trim() || SKLAND_DEFAULT_PLATFORM;
  const vName = String(bag.vName || SKLAND_DEFAULT_VNAME).trim() || SKLAND_DEFAULT_VNAME;
  return { cred, token, hgToken, dId, platform, vName };
}

function sklandParseJson(res) {
  if (res === null || res === undefined) return null;
  if (typeof res === 'string') {
    try {
      return JSON.parse(res);
    } catch {
      return null;
    }
  }
  if (typeof res !== 'object') return null;
  if (res.json && typeof res.json === 'object') return res.json;
  if (typeof res.text === 'string' && res.text.trim()) {
    try {
      return JSON.parse(res.text);
    } catch {
      return null;
    }
  }
  if (typeof res.body === 'string' && res.body.trim()) {
    try {
      return JSON.parse(res.body);
    } catch {
      return null;
    }
  }
  if (res.body && typeof res.body === 'object') return res.body;
  if (typeof res.code === 'number' || typeof res.status === 'number') return res;
  return null;
}

function sklandExtractVerifyUrl(payload, fallbackVerifyUrl = SKLAND_PORTAL_URL) {
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : {};
  const candidates = [data.verifyUrl, payload?.verifyUrl, data.verify_url, payload?.verify_url];
  for (const url of candidates) {
    if (typeof url !== 'string' || !url.trim()) continue;
    try {
      const safeUrl = assertAllowedHost(
        { id: SKLAND_ADAPTER_ID, allowedHosts: SKLAND_ALLOWED_HOSTS },
        url.trim(),
      );
      const parsed = new URL(safeUrl);
      if (parsed.username || parsed.password) continue;
      return safeUrl;
    } catch {
      continue;
    }
  }
  return fallbackVerifyUrl;
}

function sklandDetectRisk(res, payload, fallbackVerifyUrl = SKLAND_PORTAL_URL, secrets = []) {
  const obj = payload && typeof payload === 'object' ? payload : {};
  const data = obj.data && typeof obj.data === 'object' ? obj.data : {};
  const httpStatus = Number(res?.status);
  const hasCode = obj.code !== undefined && obj.code !== null && obj.code !== '';
  const code = hasCode ? Number(obj.code) : Number.NaN;
  const msg = sklandRedactSecrets(obj.msg ?? obj.message ?? '', secrets);
  const rawText = typeof res?.text === 'string' ? res.text : '';
  const rawBody = typeof res?.body === 'string' ? res.body : '';
  const riskCode = data.riskCode ?? obj.riskCode ?? data.risk_code ?? obj.risk_code;
  const hasRiskCode =
    riskCode !== undefined && riskCode !== null && riskCode !== '' && Number(riskCode) !== 0;
  const isRiskFlag =
    data.isRisk === true || obj.isRisk === true || data.is_risk === true || obj.is_risk === true;
  const hasChallengeField = Boolean(
    data.geetest ||
      obj.geetest ||
      data.captcha ||
      obj.captcha ||
      (typeof data.verifyUrl === 'string' && data.verifyUrl.trim()) ||
      (typeof obj.verifyUrl === 'string' && obj.verifyUrl.trim()) ||
      (typeof data.verify_url === 'string' && data.verify_url.trim()) ||
      (typeof obj.verify_url === 'string' && obj.verify_url.trim()),
  );
  const isRiskCode = Number.isFinite(code) && SKLAND_RISK_CODES.has(code);
  const isRiskMsg = SKLAND_RISK_MSG_RE.test(msg);
  const isHttpChallenge =
    (httpStatus === 403 || httpStatus === 429) &&
    (SKLAND_HTTP_CHALLENGE_RE.test(msg) ||
      SKLAND_HTTP_CHALLENGE_RE.test(rawText) ||
      SKLAND_HTTP_CHALLENGE_RE.test(rawBody));

  if (isRiskCode || isRiskFlag || hasRiskCode || hasChallengeField || isRiskMsg || isHttpChallenge) {
    return {
      status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
      adapterId: SKLAND_ADAPTER_ID,
      humanVerifyUrl: sklandExtractVerifyUrl(obj, fallbackVerifyUrl),
      code: Number.isFinite(code) ? code : Number.isFinite(httpStatus) ? httpStatus : null,
      message: msg || 'risk verification required',
    };
  }
  return null;
}

function sklandIsAuthExpired(res, payload) {
  if (Number(res?.status) === 401) return true;
  const rawCode = payload?.code;
  if (rawCode === undefined || rawCode === null || rawCode === '') return false;
  return SKLAND_AUTH_EXPIRED_CODES.has(Number(rawCode));
}

function sklandIsOauthSuccess(payload) {
  if (!payload || typeof payload !== 'object') return false;
  if (payload.status !== undefined && payload.status !== null && payload.status !== '') {
    return Number(payload.status) === 0;
  }
  if (payload.code !== undefined && payload.code !== null && payload.code !== '') {
    return Number(payload.code) === 0;
  }
  return false;
}

function sklandIsSuccessCode(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const rawCode = payload.code;
  if (rawCode === undefined || rawCode === null || rawCode === '') return false;
  return Number(rawCode) === 0;
}

function sklandHasNumericCode(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const rawCode = payload.code;
  if (rawCode === undefined || rawCode === null || rawCode === '') return false;
  return Number.isFinite(Number(rawCode));
}

function sklandIsAlreadySigned(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const rawCode = payload.code;
  const code =
    rawCode !== undefined && rawCode !== null && rawCode !== '' ? Number(rawCode) : Number.NaN;
  const msg = String(payload.msg ?? payload.message ?? '');
  return (
    (Number.isFinite(code) && SKLAND_ALREADY_SIGNED_CODES.has(code)) ||
    msg.includes('已签到') ||
    msg.includes('请勿重复签到')
  );
}

function sklandIsServerOrDriftError(res, payload, networkError) {
  if (networkError) return true;
  const httpStatus = Number(res?.status);
  if (Number.isFinite(httpStatus) && (httpStatus >= 500 || httpStatus === 404)) {
    return true;
  }
  return !sklandHasNumericCode(payload);
}

function sklandDetectChannel(item) {
  if (item?.channel === 'bilibili') return 'bilibili';
  if (String(item?.channelMasterId ?? '') === '2') return 'bilibili';
  if (String(item?.channelMasterId ?? '') === '1') return 'official';
  const label = `${String(item?.channelName ?? '')} ${String(item?.serverName ?? '')} ${String(item?.serverId ?? '')}`;
  if (/bilibili|b服|b站/i.test(label)) {
    return 'bilibili';
  }
  return 'official';
}

function sklandNormalizeBindingRoles(appCode, binding) {
  if (!binding || typeof binding !== 'object') return [];
  const channel = sklandDetectChannel(binding);
  const channelServer = String(binding.serverId ?? binding.channelMasterId ?? '1').trim() || '1';
  const channelName = String(binding.channelName ?? binding.serverName ?? '');
  const numericGameId = appCode === 'endfield' ? 3 : 1;

  if (Array.isArray(binding.roles) && binding.roles.length > 0) {
    const out = [];
    for (const r of binding.roles) {
      if (!r || typeof r !== 'object') continue;
      const roleId = String(r.roleId ?? r.uid ?? binding.uid ?? '').trim();
      if (!roleId) continue;
      const serverId = String(r.serverId ?? channelServer).trim() || '1';
      const nickname = String(
        r.nickname ?? r.nickName ?? r.roleName ?? binding.nickName ?? binding.nickname ?? '',
      );
      out.push({
        gameId: appCode,
        appCode,
        numericGameId,
        uid: roleId,
        roleId,
        nickname,
        serverId,
        serverName: String(r.serverName ?? channelName),
        level: Number(r.level ?? binding.level ?? 0),
        channel,
      });
    }
    return out;
  }

  const uid = String(binding.uid ?? binding.roleId ?? '').trim();
  if (!uid) return [];
  return [
    {
      gameId: appCode,
      appCode,
      numericGameId,
      uid,
      roleId: uid,
      nickname: String(binding.nickName ?? binding.nickname ?? binding.roleName ?? ''),
      serverId: channelServer,
      serverName: channelName,
      level: Number(binding.level ?? 0),
      channel,
    },
  ];
}

function sklandExtractRoles(payload) {
  const list = Array.isArray(payload?.data?.list) ? payload.data.list : [];
  const roles = [];
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const appCode = String(entry.appCode ?? '').trim();
    if (appCode !== 'arknights' && appCode !== 'endfield') continue;
    if (Array.isArray(entry.bindingList)) {
      for (const binding of entry.bindingList) {
        roles.push(...sklandNormalizeBindingRoles(appCode, binding));
      }
    } else {
      roles.push(...sklandNormalizeBindingRoles(appCode, entry));
    }
  }
  return roles;
}

function sklandCachedRoles(account) {
  if (!Array.isArray(account?.roles) || account.roles.length === 0) {
    return [];
  }
  const out = [];
  for (const item of account.roles) {
    if (!item || typeof item !== 'object') continue;
    const appCode = String(item.gameId ?? item.appCode ?? '').trim();
    if (appCode !== 'arknights' && appCode !== 'endfield') continue;
    out.push(...sklandNormalizeBindingRoles(appCode, item));
  }
  return out;
}

function sklandFilterRolesByEnabledGames(roles, account) {
  if (!Array.isArray(account?.enabledGames) || account.enabledGames.length === 0) {
    return roles;
  }
  return roles.filter((role) => account.enabledGames.includes(role.gameId));
}

function sklandTargetForumBoards(account) {
  if (!Array.isArray(account?.enabledGames) || account.enabledGames.length === 0) {
    return [
      { gameId: 'arknights', boardId: SKLAND_GAME_BOARDS.arknights },
      { gameId: 'endfield', boardId: SKLAND_GAME_BOARDS.endfield },
    ];
  }
  const seen = new Set();
  const boards = [];
  for (const gameId of account.enabledGames) {
    const boardId = SKLAND_GAME_BOARDS[gameId];
    if (boardId && !seen.has(gameId)) {
      seen.add(gameId);
      boards.push({ gameId, boardId });
    }
  }
  return boards;
}

function sklandResolveDelayMs(delayRange, random) {
  const rawMin = Number(delayRange?.[0] ?? SKLAND_DEFAULT_DELAY_RANGE[0]);
  const rawMax = Number(delayRange?.[1] ?? SKLAND_DEFAULT_DELAY_RANGE[1]);
  const min = Number.isFinite(rawMin) ? Math.max(0, rawMin) : 0;
  const max = Number.isFinite(rawMax) ? Math.max(min, rawMax) : min;
  if (max <= min) return Math.round(min);
  const rawR = Number(random());
  const r = Number.isFinite(rawR) ? Math.max(0, Math.min(1, rawR)) : 0.5;
  return Math.round(min + r * (max - min));
}

function sklandParseOptionalNumber(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function sklandBuildFullAtIso(nowMs, rawRecoveryTs, current, max, recoverySecPerPt) {
  const remainingPts = Math.max(0, max - current);
  if (remainingPts === 0) return null;

  const parsedTs = sklandParseOptionalNumber(rawRecoveryTs);
  if (parsedTs !== null && parsedTs > 0) {
    const tsMs = parsedTs > 1e12 ? parsedTs : parsedTs * 1000;
    if (tsMs > nowMs) {
      return new Date(tsMs).toISOString();
    }
  }

  return new Date(nowMs + remainingPts * recoverySecPerPt * 1000).toISOString();
}

function sklandNormalizeArknightsNote(accountId, role, data, nowMs) {
  if (!data || typeof data !== 'object') return null;
  const status = data.status && typeof data.status === 'object' ? data.status : null;
  const ap = status?.ap && typeof status.ap === 'object' ? status.ap : null;
  const parsedCurrent = sklandParseOptionalNumber(ap?.current);
  if (parsedCurrent === null) return null;

  const rule = DEFAULT_STAMINA_RULES.arknights;
  const current = Math.max(0, parsedCurrent);
  const parsedMax = sklandParseOptionalNumber(ap?.max);
  const max = parsedMax !== null && parsedMax > 0 ? parsedMax : rule.max;

  const stamina = {
    label: rule.label,
    current,
    max,
    recoverySecPerPt: rule.recoverySecPerPt,
    fullAtIso: sklandBuildFullAtIso(
      nowMs,
      ap.completeRecoveryTime,
      current,
      max,
      rule.recoverySecPerPt,
    ),
  };

  const dailyObj = data.routine?.daily && typeof data.routine.daily === 'object'
    ? data.routine.daily
    : {};
  const dailyCur = Math.max(0, sklandParseOptionalNumber(dailyObj.current) ?? 0);
  const dailyMax = Math.max(0, sklandParseOptionalNumber(dailyObj.total ?? dailyObj.max) ?? 0);

  const note = {
    accountId,
    gameId: 'arknights',
    uid: String(role.uid),
    nickname: String(status.name ?? role.nickname ?? ''),
    stamina,
    dailies: {
      label: '日常任务',
      current: dailyCur,
      max: dailyMax,
      claimed: dailyMax > 0 && dailyCur >= dailyMax,
    },
    extras: [],
    fetchedAt: new Date(nowMs).toISOString(),
    source: 'api',
  };

  const campaignReward = data.campaign?.reward;
  if (campaignReward && typeof campaignReward === 'object') {
    const cCur = sklandParseOptionalNumber(campaignReward.current);
    const cTotal = sklandParseOptionalNumber(campaignReward.total);
    if (cCur !== null && cTotal !== null && cTotal > 0) {
      note.weeklyBosses = {
        label: '剿灭作战',
        remaining: Math.max(0, cTotal - cCur),
        max: cTotal,
      };
    }
  }

  const labor = data.building?.labor;
  if (labor && typeof labor === 'object') {
    const lVal = sklandParseOptionalNumber(labor.value);
    const lMax = sklandParseOptionalNumber(labor.maxValue);
    if (lVal !== null && lMax !== null) {
      note.extras.push({
        label: '基建无人机',
        valueText: `${lVal}/${lMax}`,
        status: lMax > 0 && lVal >= lMax ? 'warn' : 'ok',
      });
    }
  }

  if (Array.isArray(data.building?.tiredChars)) {
    const tiredCount = data.building.tiredChars.length;
    note.extras.push({
      label: '干员疲劳',
      valueText: String(tiredCount),
      status: tiredCount > 0 ? 'warn' : 'ok',
    });
  }

  const weeklyObj = data.routine?.weekly;
  if (weeklyObj && typeof weeklyObj === 'object') {
    const wCur = sklandParseOptionalNumber(weeklyObj.current);
    const wTotal = sklandParseOptionalNumber(weeklyObj.total ?? weeklyObj.max);
    if (wCur !== null && wTotal !== null) {
      note.extras.push({
        label: '周常任务',
        valueText: `${wCur}/${wTotal}`,
        status: wTotal > 0 && wCur >= wTotal ? 'done' : 'ok',
      });
    }
  }

  if (Array.isArray(data.recruit)) {
    const readyCount = data.recruit.filter((slot) => {
      if (!slot || typeof slot !== 'object') return false;
      if (Number(slot.state) === 3) return true;
      const finishTs = sklandParseOptionalNumber(slot.finishTs);
      if (finishTs !== null && finishTs > 0) {
        const ms = finishTs > 1e12 ? finishTs : finishTs * 1000;
        return ms <= nowMs;
      }
      return false;
    }).length;
    note.extras.push({
      label: '公开招募',
      valueText: String(readyCount),
      status: readyCount > 0 ? 'warn' : 'ok',
    });
  }

  return note;
}

function sklandNormalizeEndfieldNote(accountId, role, data, nowMs) {
  if (!data || typeof data !== 'object') return null;
  const detail = data.detail && typeof data.detail === 'object' ? data.detail : data;
  const dungeon = detail.dungeon && typeof detail.dungeon === 'object' ? detail.dungeon : null;
  const fallbackStamina =
    detail.stamina && typeof detail.stamina === 'object'
      ? detail.stamina
      : detail.status?.ap && typeof detail.status.ap === 'object'
        ? detail.status.ap
        : null;

  const parsedCurrent = dungeon
    ? sklandParseOptionalNumber(dungeon.curStamina ?? dungeon.current)
    : sklandParseOptionalNumber(fallbackStamina?.current ?? fallbackStamina?.curStamina);
  if (parsedCurrent === null) return null;

  const rule = DEFAULT_STAMINA_RULES.endfield;
  const current = Math.max(0, parsedCurrent);
  const parsedMax = dungeon
    ? sklandParseOptionalNumber(dungeon.maxStamina ?? dungeon.max)
    : sklandParseOptionalNumber(fallbackStamina?.max ?? fallbackStamina?.maxStamina);
  const max = parsedMax !== null && parsedMax > 0 ? parsedMax : rule.max;
  const recoveryTs = dungeon
    ? (dungeon.maxTs ?? dungeon.completeRecoveryTime)
    : (fallbackStamina?.completeRecoveryTime ?? fallbackStamina?.maxTs);

  const stamina = {
    label: rule.label,
    current,
    max,
    recoverySecPerPt: rule.recoverySecPerPt,
    fullAtIso: sklandBuildFullAtIso(nowMs, recoveryTs, current, max, rule.recoverySecPerPt),
  };

  const dailyObj =
    detail.dailyMission && typeof detail.dailyMission === 'object'
      ? detail.dailyMission
      : detail.routine?.daily && typeof detail.routine.daily === 'object'
        ? detail.routine.daily
        : {};
  const dailyCur = Math.max(
    0,
    sklandParseOptionalNumber(dailyObj.dailyActivation ?? dailyObj.current) ?? 0,
  );
  const dailyMax = Math.max(
    0,
    sklandParseOptionalNumber(dailyObj.maxDailyActivation ?? dailyObj.total ?? dailyObj.max) ?? 0,
  );

  const note = {
    accountId,
    gameId: 'endfield',
    uid: String(role.roleId),
    nickname: String(detail.base?.name ?? detail.status?.name ?? role.nickname ?? ''),
    stamina,
    dailies: {
      label: '日常任务',
      current: dailyCur,
      max: dailyMax,
      claimed: dailyMax > 0 && dailyCur >= dailyMax,
    },
    extras: [],
    fetchedAt: new Date(nowMs).toISOString(),
    source: 'api',
  };

  const weeklyObj = detail.weeklyBosses ?? detail.weekly;
  if (weeklyObj && typeof weeklyObj === 'object') {
    const wMax = sklandParseOptionalNumber(weeklyObj.max ?? weeklyObj.total);
    const wRem = sklandParseOptionalNumber(weeklyObj.remaining);
    const wCur = sklandParseOptionalNumber(weeklyObj.current);
    if (wMax !== null && wMax > 0) {
      const remaining =
        wRem !== null ? Math.max(0, wRem) : wCur !== null ? Math.max(0, wMax - wCur) : null;
      if (remaining !== null) {
        note.weeklyBosses = {
          label: '周常首领',
          remaining,
          max: wMax,
        };
      }
    }
  }

  const bp = detail.bpSystem;
  if (bp && typeof bp === 'object') {
    const bpCur = sklandParseOptionalNumber(bp.curLevel ?? bp.current);
    const bpMax = sklandParseOptionalNumber(bp.maxLevel ?? bp.total);
    if (bpCur !== null && bpMax !== null) {
      note.extras.push({
        label: '通行证',
        valueText: `${bpCur}/${bpMax}`,
        status: bpMax > 0 && bpCur >= bpMax ? 'done' : 'ok',
      });
    }
  }

  return note;
}

function sklandAddUnique(list, item) {
  if (!list.includes(item)) {
    list.push(item);
  }
}

export function createSklandAdapter(opts = {}) {
  const clock = typeof opts.clock === 'function' ? opts.clock : () => Date.now();
  const random = typeof opts.random === 'function' ? opts.random : Math.random;
  const defaultSleep =
    typeof opts.sleep === 'function'
      ? opts.sleep
      : (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const delayRange = Array.isArray(opts.delayRange)
    ? opts.delayRange
    : SKLAND_DEFAULT_DELAY_RANGE;
  const rawMaxReq = Number(opts.maxRequestsPerRun);
  const maxRequestsPerRun =
    Number.isFinite(rawMaxReq) && rawMaxReq >= 1
      ? Math.min(SKLAND_MAX_REQUESTS_CEILING, Math.floor(rawMaxReq))
      : SKLAND_DEFAULT_MAX_REQUESTS;
  const userAgent =
    typeof opts.userAgent === 'string' && opts.userAgent.trim()
      ? opts.userAgent.trim()
      : SKLAND_DEFAULT_USER_AGENT;

  async function requestJsonRaw(bridge, account, { url, method = 'GET', headers = {}, body = undefined }) {
    const req = {
      url,
      method,
      headers,
      accountId: account.accountId,
    };
    if (body !== undefined) {
      req.body = body;
    }
    try {
      const res = await bridge.http.request(req);
      if (!res || Number(res.status) === 0) throw new Error('Network unavailable');
      return { res, payload: sklandParseJson(res), networkError: null };
    } catch (err) {
      if (err?.name === 'HostNotAllowedError') {
        throw err;
      }
      return { res: null, payload: null, networkError: err };
    }
  }

  async function signedRequest(
    bridge,
    account,
    creds,
    { url, method = 'GET', bodyObj = null, extraHeaders = {} },
  ) {
    const parsed = new URL(url);
    const queryStr = parsed.search.startsWith('?') ? parsed.search.slice(1) : parsed.search;
    const isGet = method.toUpperCase() === 'GET';
    const bodyStr =
      isGet || bodyObj === null
        ? ''
        : typeof bodyObj === 'string'
          ? bodyObj
          : JSON.stringify(bodyObj);
    const queryOrBody = isGet ? queryStr : bodyStr;

    const signHeaders = createSklandSignHeaders({
      path: parsed.pathname,
      queryOrBody,
      token: creds.token,
      cred: creds.cred,
      timestamp: Math.floor(clock() / 1000),
      platform: creds.platform,
      vName: creds.vName,
      dId: creds.dId,
    });

    const headers = {
      Accept: 'application/json, text/plain, */*',
      'User-Agent': userAgent,
      ...(!isGet && bodyStr ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}),
      ...signHeaders,
      ...extraHeaders,
    };

    return requestJsonRaw(bridge, account, {
      url,
      method,
      headers,
      body: isGet || bodyObj === null ? undefined : bodyStr,
    });
  }

  async function resolveCredentials(bridge, account) {
    const existingObj = sklandReadVaultRecord(bridge, account.accountId);
    if (!existingObj) {
      return {
        creds: null,
        errorResult: {
          ...loginFailure('local'),
          adapterId: SKLAND_ADAPTER_ID,
          message: 'missing Skland credentials',
        },
      };
    }

    const bag = sklandExtractCredFields(existingObj);
    const auth = sklandExtractAuthFromBag(bag);
    if (auth.cred && auth.token) {
      return { creds: auth, errorResult: null };
    }
    if (!auth.hgToken) {
      return {
        creds: null,
        errorResult: {
          ...loginFailure('local'),
          adapterId: SKLAND_ADAPTER_ID,
          message: 'missing Skland credentials',
        },
      };
    }

    const secrets = [auth.hgToken];

    // Step 1: Exchange Hypergryph OAuth token -> oauth code
    const grantRes = await requestJsonRaw(bridge, account, {
      url: SKLAND_ENDPOINTS.oauthGrant,
      method: 'POST',
      headers: {
        Accept: 'application/json, text/plain, */*',
        'Content-Type': 'application/json; charset=UTF-8',
        'User-Agent': userAgent,
      },
      body: JSON.stringify({
        appCode: SKLAND_APP_CODE,
        token: auth.hgToken,
        type: 0,
      }),
    });

    if (grantRes.networkError) {
      return {
        creds: null,
        errorResult: {
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          adapterId: SKLAND_ADAPTER_ID,
          portalUrl: SKLAND_PORTAL_URL,
          message: sklandRedactSecrets(grantRes.networkError.message || 'oauth grant network error', secrets),
        },
      };
    }

    const grantRisk = sklandDetectRisk(grantRes.res, grantRes.payload, SKLAND_PORTAL_URL, secrets);
    if (grantRisk) {
      return { creds: null, errorResult: grantRisk };
    }

    const grantHttpStatus = Number(grantRes.res?.status);
    if (sklandIsAuthExpired(grantRes.res, grantRes.payload) ||
        /invalid token|token (?:is )?expired|登录已失效|登录已过期/i.test(grantRes.payload?.msg ?? grantRes.payload?.message ?? '')) {
      return {
        creds: null,
        errorResult: {
          ...loginFailure('authorize', grantRes.res, grantRes.payload),
          adapterId: SKLAND_ADAPTER_ID,
          message: sklandRedactSecrets(
            grantRes.payload?.msg || grantRes.payload?.message || 'Hypergryph token expired',
            secrets,
          ),
        },
      };
    }
    if (Number.isFinite(grantHttpStatus) && (grantHttpStatus >= 500 || grantHttpStatus === 404)) {
      return {
        creds: null,
        errorResult: {
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          adapterId: SKLAND_ADAPTER_ID,
          portalUrl: SKLAND_PORTAL_URL,
          message: 'Hypergryph oauth endpoint unavailable',
        },
      };
    }

    const oauthCode = String(grantRes.payload?.data?.code ?? '').trim();
    if (!sklandIsOauthSuccess(grantRes.payload) || !oauthCode) {
      return {
        creds: null,
        errorResult: {
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          portalUrl: SKLAND_PORTAL_URL,
          adapterId: SKLAND_ADAPTER_ID,
          message: sklandRedactSecrets(
            grantRes.payload?.msg || grantRes.payload?.message || 'Hypergryph oauth grant failed',
            secrets,
          ),
        },
      };
    }

    secrets.push(oauthCode);

    // Step 2: Exchange oauth code -> Skland cred + token
    const credRes = await requestJsonRaw(bridge, account, {
      url: SKLAND_ENDPOINTS.generateCred,
      method: 'POST',
      headers: {
        Accept: 'application/json, text/plain, */*',
        'Content-Type': 'application/json; charset=UTF-8',
        'User-Agent': userAgent,
      },
      body: JSON.stringify({ code: oauthCode, kind: 1 }),
    });

    if (credRes.networkError) {
      return {
        creds: null,
        errorResult: {
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          adapterId: SKLAND_ADAPTER_ID,
          portalUrl: SKLAND_PORTAL_URL,
          message: sklandRedactSecrets(credRes.networkError.message || 'cred exchange network error', secrets),
        },
      };
    }

    const credRisk = sklandDetectRisk(credRes.res, credRes.payload, SKLAND_PORTAL_URL, secrets);
    if (credRisk) {
      return { creds: null, errorResult: credRisk };
    }
    if (sklandIsAuthExpired(credRes.res, credRes.payload)) {
      return {
        creds: null,
        errorResult: {
          ...loginFailure('authorize', credRes.res, credRes.payload),
          adapterId: SKLAND_ADAPTER_ID,
          message: sklandRedactSecrets(
            credRes.payload?.msg || credRes.payload?.message || 'Skland cred exchange unauthorized',
            secrets,
          ),
        },
      };
    }
    if (sklandIsServerOrDriftError(credRes.res, credRes.payload, null)) {
      return {
        creds: null,
        errorResult: {
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          adapterId: SKLAND_ADAPTER_ID,
          portalUrl: SKLAND_PORTAL_URL,
          message: 'Skland cred exchange unavailable',
        },
      };
    }

    const cred = String(credRes.payload?.data?.cred ?? '').trim();
    const token = String(credRes.payload?.data?.token ?? '').trim();
    if (!sklandIsSuccessCode(credRes.payload) || !cred || !token) {
      return {
        creds: null,
        errorResult: {
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          portalUrl: SKLAND_PORTAL_URL,
          adapterId: SKLAND_ADAPTER_ID,
          message: sklandRedactSecrets(
            credRes.payload?.msg || credRes.payload?.message || 'Skland cred exchange failed',
            [...secrets, cred, token],
          ),
        },
      };
    }

    // Step 3: Persist merged cred + token back to vault without overwriting existing non-empty fields
    if (typeof bridge?.vault?.set === 'function') {
      const merged = { ...existingObj, cred, token };
      bridge.vault.set(SKLAND_ADAPTER_ID, account.accountId, merged);
    }

    return {
      creds: {
        cred,
        token,
        hgToken: auth.hgToken,
        dId: auth.dId,
        platform: auth.platform,
        vName: auth.vName,
      },
      errorResult: null,
    };
  }

  async function fetchRoles(bridge, account, creds, { allowCached = false } = {}) {
    if (allowCached) {
      const cached = sklandCachedRoles(account);
      if (cached.length > 0) {
        return { errorResult: null, roles: cached, errors: [], isServerError: false };
      }
    }

    const secrets = [creds.cred, creds.token, creds.hgToken];
    const { res, payload, networkError } = await signedRequest(bridge, account, creds, {
      url: SKLAND_ENDPOINTS.binding,
      method: 'GET',
    });

    if (networkError) {
      return {
        errorResult: null,
        roles: [],
        isServerError: true,
        errors: [
          {
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            httpStatus: null,
            message: sklandRedactSecrets(networkError.message || 'binding lookup network error', secrets),
          },
        ],
      };
    }

    const risk = sklandDetectRisk(res, payload, SKLAND_PORTAL_URL, secrets);
    if (risk) {
      return { errorResult: risk, roles: [], errors: [], isServerError: false };
    }
    if (sklandIsAuthExpired(res, payload)) {
      return {
        errorResult: {
          ...loginFailure('roles', res, payload),
          adapterId: SKLAND_ADAPTER_ID,
          message: sklandRedactSecrets(
            payload?.msg || payload?.message || 'Skland session expired',
            secrets,
          ),
        },
        roles: [],
        errors: [],
        isServerError: false,
      };
    }
    if (sklandIsServerOrDriftError(res, payload, null) || !sklandIsSuccessCode(payload)) {
      const httpStatus = Number.isFinite(Number(res?.status)) ? Number(res.status) : null;
      return {
        errorResult: null,
        roles: [],
        isServerError:
          (httpStatus !== null && (httpStatus >= 500 || httpStatus === 404)) ||
          !sklandHasNumericCode(payload),
        errors: [
          {
            status: RUN_STATUS.FAILED,
            httpStatus,
            code: sklandParseOptionalNumber(payload?.code),
            message: sklandRedactSecrets(
              payload?.msg || payload?.message || 'binding lookup failed',
              secrets,
            ),
          },
        ],
      };
    }

    return { errorResult: null, roles: sklandExtractRoles(payload), errors: [], isServerError: false };
  }

  async function loginByQrOrWebView(bridge, account) {
    const openAuth = bridge?.interactiveWebView?.openAuth;
    if (typeof openAuth !== 'function') {
      return {
        status: RUN_STATUS.DEGRADED_WEBVIEW,
        adapterId: SKLAND_ADAPTER_ID,
        portalUrl: SKLAND_LOGIN_URL,
      };
    }

    const result = await openAuth({
      adapterId: SKLAND_ADAPTER_ID,
      accountId: account.accountId,
      url: SKLAND_LOGIN_URL,
    });

    if (!result?.completed) {
      return {
        status: RUN_STATUS.NEEDS_LOGIN,
        adapterId: SKLAND_ADAPTER_ID,
        completed: false,
        loginUrl: SKLAND_LOGIN_URL,
      };
    }

    const existingObj = sklandReadVaultRecord(bridge, account.accountId) ?? {};
    const bag = sklandExtractCredFields(result);
    const toSave = {};

    const cred = String(bag.cred || '').trim();
    const token = String(bag.token || '').trim();
    const hgToken = String(bag.hgToken || '').trim();
    const oauthToken = String(bag.oauthToken || '').trim();
    const skOauthKey = String(bag.SK_OAUTH_CRED_KEY || '').trim();
    const dId = String(bag.dId || bag.did || '').trim();
    const platform = String(bag.platform || '').trim();
    const vName = String(bag.vName || '').trim();

    if (cred) toSave.cred = cred;
    if (token) toSave.token = token;
    if (hgToken) toSave.hgToken = hgToken;
    if (oauthToken) toSave.oauthToken = oauthToken;
    if (skOauthKey) toSave.SK_OAUTH_CRED_KEY = skOauthKey;
    if (dId) toSave.dId = dId;
    if (platform) toSave.platform = platform;
    if (vName) toSave.vName = vName;
    if (sklandHasNonEmptyValue(result.cookies)) {
      toSave.cookies = result.cookies;
    }
    if (sklandHasNonEmptyCookiesByHost(result.cookiesByHost)) {
      toSave.cookiesByHost = result.cookiesByHost;
    }

    const incoming = sklandExtractAuthFromBag(toSave);
    const fresh = Boolean((incoming.cred && incoming.token) || incoming.hgToken);
    const merged = fresh ? toSave : existingObj;
    if (fresh && typeof bridge?.vault?.set === 'function') {
      bridge.vault.set(SKLAND_ADAPTER_ID, account.accountId, merged);
    }

    const mergedAuth = sklandExtractAuthFromBag(sklandExtractCredFields(merged));
    if ((!fresh && Object.keys(toSave).length) || !((mergedAuth.cred && mergedAuth.token) || mergedAuth.hgToken)) {
      return {
        status: RUN_STATUS.NEEDS_LOGIN,
        adapterId: SKLAND_ADAPTER_ID,
        completed: false,
        loginUrl: SKLAND_LOGIN_URL,
      };
    }

    return {
      status: RUN_STATUS.SUCCESS,
      adapterId: SKLAND_ADAPTER_ID,
      completed: true,
    };
  }

  async function inspectAccount(bridge, account) {
    const { creds, errorResult } = await resolveCredentials(bridge, account);
    if (errorResult) {
      return { ...errorResult, roles: [] };
    }

    const { errorResult: roleErr, roles, errors } = await fetchRoles(bridge, account, creds);
    if (roleErr) {
      return { ...roleErr, roles };
    }
    if (roles.length === 0 && errors.length > 0) {
      return {
        status: RUN_STATUS.FAILED,
        adapterId: SKLAND_ADAPTER_ID,
        roles: [],
        errors,
      };
    }

    return {
      status: RUN_STATUS.SUCCESS,
      adapterId: SKLAND_ADAPTER_ID,
      roles,
    };
  }

  async function runGameCheckins(bridge, account) {
    const { creds, errorResult } = await resolveCredentials(bridge, account);
    if (errorResult) {
      return { ...errorResult, results: [], degradedGames: [], partialSuccess: false };
    }

    const {
      errorResult: roleErr,
      roles: allRoles,
      errors: roleErrors,
      isServerError,
    } = await fetchRoles(bridge, account, creds, { allowCached: true });
    if (roleErr) {
      return { ...roleErr, results: [], degradedGames: [], partialSuccess: false };
    }
    if (allRoles.length === 0) {
      if (roleErrors.length > 0) {
        return {
          status: isServerError ? RUN_STATUS.DEGRADED_WEBVIEW : RUN_STATUS.FAILED,
          adapterId: SKLAND_ADAPTER_ID,
          ...(isServerError ? { portalUrl: SKLAND_PORTAL_URL } : {}),
          results: [],
          degradedGames: [],
          partialSuccess: false,
          errors: roleErrors,
        };
      }
      return {
        status: RUN_STATUS.FAILED,
        reason: 'NO_BOUND_ROLE',
        adapterId: SKLAND_ADAPTER_ID,
        results: [],
        degradedGames: [],
        partialSuccess: false,
      };
    }

    const roles = sklandFilterRolesByEnabledGames(allRoles, account);
    if (roles.length === 0) {
      return {
        status: RUN_STATUS.ALREADY_DONE,
        adapterId: SKLAND_ADAPTER_ID,
        skipped: true,
        results: [],
        degradedGames: [],
        partialSuccess: false,
      };
    }

    const secrets = [creds.cred, creds.token, creds.hgToken];
    const results = [];
    const degradedGames = [];
    const haltedGames = new Set();
    let lastRisk = null;

    for (const role of roles) {
      if (haltedGames.has(role.gameId)) {
        continue;
      }

      const isEndfield = role.gameId === 'endfield';
      const url = isEndfield
        ? SKLAND_ENDPOINTS.endfieldAttendance
        : SKLAND_ENDPOINTS.arknightsAttendance;
      const bodyObj = isEndfield
        ? { gameId: 3, uid: role.roleId, serverId: role.serverId }
        : { gameId: 1, uid: role.uid };
      const extraHeaders = isEndfield
        ? { 'sk-game-role': `3_${role.roleId}_${role.serverId}` }
        : {};

      const { res, payload, networkError } = await signedRequest(bridge, account, creds, {
        url,
        method: 'POST',
        bodyObj,
        extraHeaders,
      });

      if (networkError) {
        sklandAddUnique(degradedGames, role.gameId);
        results.push({
          gameId: role.gameId,
          uid: role.uid,
          serverId: role.serverId,
          channel: role.channel,
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          portalUrl: SKLAND_PORTAL_URL,
          message: sklandRedactSecrets(networkError.message || 'check-in network error', secrets),
        });
        continue;
      }

      const risk = sklandDetectRisk(res, payload, SKLAND_PORTAL_URL, secrets);
      if (risk) {
        haltedGames.add(role.gameId);
        lastRisk = risk;
        results.push({
          gameId: role.gameId,
          uid: role.uid,
          serverId: role.serverId,
          channel: role.channel,
          status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
          humanVerifyUrl: risk.humanVerifyUrl,
          code: risk.code,
          message: risk.message,
        });
        continue;
      }

      if (sklandIsAuthExpired(res, payload)) {
        return {
          ...loginFailure('game', res, payload),
          adapterId: SKLAND_ADAPTER_ID,
          message: sklandRedactSecrets(
            payload?.msg || payload?.message || 'Skland session expired',
            secrets,
          ),
          results,
          degradedGames,
          partialSuccess: false,
        };
      }

      if (sklandIsServerOrDriftError(res, payload, null)) {
        sklandAddUnique(degradedGames, role.gameId);
        results.push({
          gameId: role.gameId,
          uid: role.uid,
          serverId: role.serverId,
          channel: role.channel,
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          portalUrl: SKLAND_PORTAL_URL,
          httpStatus: Number.isFinite(Number(res?.status)) ? Number(res.status) : null,
          message: sklandRedactSecrets(
            payload?.msg || payload?.message || 'check-in service degraded',
            secrets,
          ),
        });
        continue;
      }

      if (sklandIsAlreadySigned(payload)) {
        results.push({
          gameId: role.gameId,
          uid: role.uid,
          serverId: role.serverId,
          channel: role.channel,
          status: RUN_STATUS.ALREADY_DONE,
        });
      } else if (sklandIsSuccessCode(payload)) {
        results.push({
          gameId: role.gameId,
          uid: role.uid,
          serverId: role.serverId,
          channel: role.channel,
          status: RUN_STATUS.SUCCESS,
        });
      } else {
        results.push({
          gameId: role.gameId,
          uid: role.uid,
          serverId: role.serverId,
          channel: role.channel,
          status: RUN_STATUS.FAILED,
          code: sklandParseOptionalNumber(payload?.code),
          message: sklandRedactSecrets(
            payload?.msg || payload?.message || 'check-in failed',
            secrets,
          ),
        });
      }
    }

    const hasSuccessOrDone = results.some(
      (r) => r.status === RUN_STATUS.SUCCESS || r.status === RUN_STATUS.ALREADY_DONE,
    );
    const hasDegraded = degradedGames.length > 0;
    const hasFailed = results.some((r) => r.status === RUN_STATUS.FAILED);
    const hasSuccess = results.some((r) => r.status === RUN_STATUS.SUCCESS);
    const partialSuccess = hasSuccessOrDone && hasDegraded;

    const finalStatus = lastRisk
      ? RUN_STATUS.NEEDS_HUMAN_VERIFICATION
      : hasFailed
        ? RUN_STATUS.FAILED
        : hasDegraded
          ? RUN_STATUS.DEGRADED_WEBVIEW
          : hasSuccess
            ? RUN_STATUS.SUCCESS
            : RUN_STATUS.ALREADY_DONE;

    return {
      status: finalStatus,
      adapterId: SKLAND_ADAPTER_ID,
      results,
      degradedGames,
      partialSuccess,
      ...(hasDegraded ? { portalUrl: SKLAND_PORTAL_URL } : {}),
      ...(lastRisk ? { humanVerifyUrl: lastRisk.humanVerifyUrl } : {}),
    };
  }

  async function runForumTasks(bridge, account, ctx = {}) {
    const { creds, errorResult } = await resolveCredentials(bridge, account);
    if (errorResult) {
      return errorResult;
    }

    const boards = sklandTargetForumBoards(account);
    if (boards.length === 0) {
      return {
        status: RUN_STATUS.ALREADY_DONE,
        adapterId: SKLAND_ADAPTER_ID,
        skipped: true,
        requestsUsed: 0,
        cappedByBudget: false,
        completed: { checkin: 0 },
        degradedGames: [],
        results: [],
      };
    }

    const sleepFn = typeof ctx?.sleep === 'function' ? ctx.sleep : defaultSleep;
    const secrets = [creds.cred, creds.token, creds.hgToken];
    const completed = { checkin: 0 };
    const degradedGames = [];
    const results = [];
    let requestsUsed = 0;
    let didAction = false;
    let cappedByBudget = false;

    for (const board of boards) {
      if (requestsUsed >= maxRequestsPerRun) {
        cappedByBudget = true;
        break;
      }

      if (didAction) {
        await sleepFn(sklandResolveDelayMs(delayRange, random));
      }
      didAction = true;
      requestsUsed += 1;

      const { res, payload, networkError } = await signedRequest(bridge, account, creds, {
        url: SKLAND_ENDPOINTS.scoreCheckin,
        method: 'POST',
        bodyObj: { gameId: board.boardId },
      });

      if (networkError) {
        sklandAddUnique(degradedGames, board.gameId);
        results.push({
          gameId: board.gameId,
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          portalUrl: SKLAND_PORTAL_URL,
          message: sklandRedactSecrets(networkError.message || 'forum task network error', secrets),
        });
        continue;
      }

      const risk = sklandDetectRisk(res, payload, SKLAND_PORTAL_URL, secrets);
      if (risk) {
        return {
          ...risk,
          requestsUsed,
          cappedByBudget,
          completed,
          degradedGames,
          results,
        };
      }

      if (sklandIsAuthExpired(res, payload)) {
        return {
          ...loginFailure('forum', res, payload),
          adapterId: SKLAND_ADAPTER_ID,
          message: sklandRedactSecrets(
            payload?.msg || payload?.message || 'Skland session expired',
            secrets,
          ),
          requestsUsed,
          cappedByBudget,
          completed,
          degradedGames,
          results,
        };
      }

      if (sklandIsServerOrDriftError(res, payload, null)) {
        sklandAddUnique(degradedGames, board.gameId);
        results.push({
          gameId: board.gameId,
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          portalUrl: SKLAND_PORTAL_URL,
          httpStatus: Number.isFinite(Number(res?.status)) ? Number(res.status) : null,
          message: sklandRedactSecrets(
            payload?.msg || payload?.message || 'forum check-in degraded',
            secrets,
          ),
        });
        continue;
      }

      if (sklandIsAlreadySigned(payload)) {
        completed.checkin += 1;
        results.push({ gameId: board.gameId, status: RUN_STATUS.ALREADY_DONE });
      } else if (sklandIsSuccessCode(payload)) {
        completed.checkin += 1;
        results.push({ gameId: board.gameId, status: RUN_STATUS.SUCCESS });
      } else {
        results.push({
          gameId: board.gameId,
          status: RUN_STATUS.FAILED,
          code: sklandParseOptionalNumber(payload?.code),
          message: sklandRedactSecrets(
            payload?.msg || payload?.message || 'forum check-in failed',
            secrets,
          ),
        });
      }
    }

    const totalCompleted = completed.checkin;
    const hasFailed = results.some((r) => r.status === RUN_STATUS.FAILED);
    const hasDegraded = degradedGames.length > 0;
    const hasSuccess = results.some((r) => r.status === RUN_STATUS.SUCCESS);
    const hasAlreadyDone = results.some((r) => r.status === RUN_STATUS.ALREADY_DONE);
    const partialSuccess = totalCompleted > 0 && hasDegraded;

    const finalStatus =
      cappedByBudget && totalCompleted === 0 && !hasDegraded
        ? RUN_STATUS.FAILED
        : hasFailed
          ? RUN_STATUS.FAILED
          : hasDegraded
            ? RUN_STATUS.DEGRADED_WEBVIEW
            : hasSuccess
              ? RUN_STATUS.SUCCESS
              : hasAlreadyDone
                ? RUN_STATUS.ALREADY_DONE
                : RUN_STATUS.FAILED;

    return {
      status: finalStatus,
      adapterId: SKLAND_ADAPTER_ID,
      requestsUsed,
      cappedByBudget,
      completed,
      degradedGames,
      partialSuccess,
      results,
      ...(hasDegraded ? { portalUrl: SKLAND_PORTAL_URL } : {}),
    };
  }

  async function fetchDailyNotes(bridge, account) {
    const { creds, errorResult } = await resolveCredentials(bridge, account);
    if (errorResult) {
      return { ...errorResult, notes: [], degradedGames: [], partialSuccess: false };
    }

    const {
      errorResult: roleErr,
      roles: allRoles,
      errors: roleErrors,
      isServerError,
    } = await fetchRoles(bridge, account, creds, { allowCached: true });
    if (roleErr) {
      return { ...roleErr, notes: [], degradedGames: [], partialSuccess: false };
    }
    if (allRoles.length === 0) {
      if (roleErrors.length > 0) {
        return {
          status: isServerError ? RUN_STATUS.DEGRADED_WEBVIEW : RUN_STATUS.FAILED,
          adapterId: SKLAND_ADAPTER_ID,
          ...(isServerError ? { portalUrl: SKLAND_PORTAL_URL } : {}),
          notes: [],
          degradedGames: [],
          partialSuccess: false,
          errors: roleErrors,
        };
      }
      return {
        status: RUN_STATUS.ALREADY_DONE,
        adapterId: SKLAND_ADAPTER_ID,
        notes: [],
        degradedGames: [],
        partialSuccess: false,
      };
    }

    const roles = sklandFilterRolesByEnabledGames(allRoles, account);
    if (roles.length === 0) {
      return {
        status: RUN_STATUS.ALREADY_DONE,
        adapterId: SKLAND_ADAPTER_ID,
        skipped: true,
        notes: [],
        degradedGames: [],
        partialSuccess: false,
      };
    }

    const nowMs = clock();
    const secrets = [creds.cred, creds.token, creds.hgToken];
    const notes = [];
    const degradedGames = [];
    const errors = [];
    const haltedGames = new Set();
    let lastRisk = null;

    for (const role of roles) {
      if (haltedGames.has(role.gameId)) {
        continue;
      }

      const isEndfield = role.gameId === 'endfield';
      const url = isEndfield
        ? `${SKLAND_ENDPOINTS.endfieldDetail}?roleId=${encodeURIComponent(role.roleId)}&serverId=${encodeURIComponent(role.serverId)}`
        : `${SKLAND_ENDPOINTS.arknightsInfo}?uid=${encodeURIComponent(role.uid)}`;
      const extraHeaders = isEndfield
        ? { 'sk-game-role': `3_${role.roleId}_${role.serverId}` }
        : {};

      const { res, payload, networkError } = await signedRequest(bridge, account, creds, {
        url,
        method: 'GET',
        extraHeaders,
      });

      if (networkError) {
        sklandAddUnique(degradedGames, role.gameId);
        errors.push({
          gameId: role.gameId,
          uid: role.uid,
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          message: sklandRedactSecrets(networkError.message || 'daily note network error', secrets),
        });
        continue;
      }

      const risk = sklandDetectRisk(res, payload, SKLAND_PORTAL_URL, secrets);
      if (risk) {
        haltedGames.add(role.gameId);
        lastRisk = risk;
        errors.push({
          gameId: role.gameId,
          uid: role.uid,
          status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
          humanVerifyUrl: risk.humanVerifyUrl,
          code: risk.code,
          message: risk.message,
        });
        continue;
      }

      if (sklandIsAuthExpired(res, payload)) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: SKLAND_ADAPTER_ID,
          message: sklandRedactSecrets(
            payload?.msg || payload?.message || 'Skland session expired',
            secrets,
          ),
          notes,
          degradedGames,
          partialSuccess: notes.length > 0 && degradedGames.length > 0,
          errors,
        };
      }

      if (sklandIsServerOrDriftError(res, payload, null) || !sklandIsSuccessCode(payload)) {
        sklandAddUnique(degradedGames, role.gameId);
        errors.push({
          gameId: role.gameId,
          uid: role.uid,
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          httpStatus: Number.isFinite(Number(res?.status)) ? Number(res.status) : null,
          code: sklandParseOptionalNumber(payload?.code),
          message: sklandRedactSecrets(
            payload?.msg || payload?.message || 'daily note failed',
            secrets,
          ),
        });
        continue;
      }

      const normalized = isEndfield
        ? sklandNormalizeEndfieldNote(account.accountId, role, payload.data, nowMs)
        : sklandNormalizeArknightsNote(account.accountId, role, payload.data, nowMs);

      if (!normalized) {
        sklandAddUnique(degradedGames, role.gameId);
        errors.push({
          gameId: role.gameId,
          uid: role.uid,
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          message: 'malformed daily note payload',
        });
        continue;
      }

      notes.push(normalized);
    }

    const hasDegraded = degradedGames.length > 0;
    const partialSuccess = notes.length > 0 && (hasDegraded || lastRisk !== null);
    const finalStatus = lastRisk
      ? RUN_STATUS.NEEDS_HUMAN_VERIFICATION
      : hasDegraded
        ? RUN_STATUS.DEGRADED_WEBVIEW
        : RUN_STATUS.SUCCESS;

    const output = {
      status: finalStatus,
      adapterId: SKLAND_ADAPTER_ID,
      notes,
      degradedGames,
      partialSuccess,
    };
    if (hasDegraded) {
      output.portalUrl = SKLAND_PORTAL_URL;
    }
    if (lastRisk) {
      output.humanVerifyUrl = lastRisk.humanVerifyUrl;
    }
    if (errors.length > 0) {
      output.errors = errors;
    }
    return output;
  }

  return Object.freeze({
    id: SKLAND_ADAPTER_ID,
    region: 'cn',
    nameZh: '森空岛',
    supportedGames: Object.freeze(['arknights', 'endfield']),
    mode: ADAPTER_MODES.API_WITH_WEBVIEW_FALLBACK,
    allowedHosts: SKLAND_ALLOWED_HOSTS,
    loginUrl: SKLAND_LOGIN_URL,
    checkinPortalUrl: SKLAND_PORTAL_URL,
    loginByQrOrWebView,
    inspectAccount,
    runGameCheckins,
    runForumTasks,
    fetchDailyNotes,
  });
}
