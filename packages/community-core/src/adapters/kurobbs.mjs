import { sha256Hex } from '../crypto-pure.mjs';
import { DEFAULT_STAMINA_RULES } from '../daily-note.mjs';
import { assertAllowedHost } from '../security.mjs';
import { ADAPTER_MODES, RUN_STATUS, formatLocalDate, loginFailure } from '../types.mjs';

const KUROBBS_ADAPTER_ID = 'kurobbs';
const KUROBBS_ALLOWED_HOSTS = Object.freeze(['api.kurobbs.com', 'www.kurobbs.com']);
const KUROBBS_CHECKIN_PORTAL_URL = 'https://www.kurobbs.com/mc/home/9';
const KUROBBS_LOGIN_URL = KUROBBS_CHECKIN_PORTAL_URL;
const KUROBBS_WUWA_GAME_ID = 3;
const KUROBBS_DEFAULT_FORUM_ID = 9;
const KUROBBS_DEFAULT_COMMUNITY_GAME_ID = 3;
const KUROBBS_DEFAULT_SOURCE = 'android';
const KUROBBS_DEFAULT_USER_AGENT = 'okhttp/3.11.0';
const KUROBBS_DEFAULT_DELAY_RANGE = Object.freeze([1200, 2800]);
const KUROBBS_DEFAULT_MAX_REQUESTS = 18;
const KUROBBS_MAX_REQUESTS_CEILING = 20;

const KUROBBS_ENDPOINTS = Object.freeze({
  findRoleList: 'https://api.kurobbs.com/user/role/findRoleList',
  gameSignIn: 'https://api.kurobbs.com/encourage/signIn/v2',
  taskProcess: 'https://api.kurobbs.com/encourage/level/getTaskProcess',
  forumSignIn: 'https://api.kurobbs.com/user/signIn',
  forumList: 'https://api.kurobbs.com/forum/list',
  postDetail: 'https://api.kurobbs.com/forum/getPostDetail',
  forumLike: 'https://api.kurobbs.com/forum/like',
  shareTask: 'https://api.kurobbs.com/encourage/level/shareTask',
  widgetRefresh: 'https://api.kurobbs.com/gamer/widget/game3/refresh',
  widgetGetData: 'https://api.kurobbs.com/gamer/widget/game3/getData',
});

const KUROBBS_ALREADY_SIGNED_CODES = new Set([1511, 2002]);
const KUROBBS_RISK_CODES = new Set([10002, 2001, 10902]);
const KUROBBS_AUTH_EXPIRED_CODES = new Set([220]);
const KUROBBS_RISK_MSG_RE = /geetest|captcha|滑块|人机|风控|验证码/i;
const KUROBBS_HTTP_CHALLENGE_RE = /geetest|captcha|challenge|verify|risk|滑块|人机|风控|验证/i;

function kurobbsParseKeyValues(source, target) {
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

function kurobbsDeriveDevCode(accountId) {
  const hex = sha256Hex(`kurobbs-dev:${String(accountId ?? 'default')}`).slice(0, 32).toUpperCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function kurobbsExtractCredFields(raw) {
  const bag = {};
  if (!raw || typeof raw !== 'object') {
    return bag;
  }
  // Prefer explicit top-level values, then capturedTokens, localStorage, cookies, cookiesByHost.
  kurobbsParseKeyValues(raw, bag);
  kurobbsParseKeyValues(raw.capturedTokens, bag);
  kurobbsParseKeyValues(raw.localStorage, bag);
  kurobbsParseKeyValues(raw.cookie, bag);
  kurobbsParseKeyValues(raw.cookies, bag);
  if (raw.cookiesByHost && typeof raw.cookiesByHost === 'object') {
    for (const hostCookies of Object.values(raw.cookiesByHost)) {
      kurobbsParseKeyValues(hostCookies, bag);
    }
  }
  return bag;
}

function kurobbsLoginToken(bag) {
  const value = String(bag.auth_token || bag.token || bag.kuro_token || '').trim();
  // Some web storage providers JSON-encode strings.
  if (value.startsWith('"')) {
    try {
      const token = JSON.parse(value);
      return typeof token === 'string' ? token.trim() : '';
    } catch { return ''; }
  }
  return value;
}

function kurobbsReadCredentials(bridge, accountId, defaultSource = KUROBBS_DEFAULT_SOURCE) {
  if (typeof bridge?.vault?.get !== 'function') {
    return null;
  }
  const raw = bridge.vault.get(KUROBBS_ADAPTER_ID, accountId);
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const bag = kurobbsExtractCredFields(raw);
  const token = kurobbsLoginToken(bag);
  if (!token) {
    return null;
  }
  const userId = String(bag.userId || bag.user_id || '').trim();
  const devCode = String(bag.devCode || bag.dev_code || '').trim() || kurobbsDeriveDevCode(accountId);
  const source = String(bag.source || defaultSource || KUROBBS_DEFAULT_SOURCE).trim();
  return { token, userId, devCode, source };
}

function kurobbsFormBody(params) {
  const parts = [];
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  }
  return parts.join('&');
}

function kurobbsParseJson(res) {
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
  if (typeof res.code === 'number') return res;
  return null;
}

function kurobbsHasNonEmptyValue(value) {
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === 'object') return Object.keys(value).length > 0;
  return false;
}

function kurobbsHasNonEmptyCookiesByHost(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.values(value).some(kurobbsHasNonEmptyValue);
}

function kurobbsExtractVerifyUrl(payload, fallbackVerifyUrl) {
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : {};
  const candidates = [data.verifyUrl, payload?.verifyUrl, data.verify_url, payload?.verify_url];
  for (const url of candidates) {
    if (typeof url !== 'string' || !url.trim()) continue;
    try {
      const safeUrl = assertAllowedHost(
        { id: KUROBBS_ADAPTER_ID, allowedHosts: KUROBBS_ALLOWED_HOSTS },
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

function kurobbsDetectRisk(res, payload, fallbackVerifyUrl = KUROBBS_CHECKIN_PORTAL_URL) {
  const obj = payload && typeof payload === 'object' ? payload : {};
  const data = obj.data && typeof obj.data === 'object' ? obj.data : {};
  const httpStatus = Number(res?.status);
  const hasCode = obj.code !== undefined && obj.code !== null && obj.code !== '';
  const code = hasCode ? Number(obj.code) : Number.NaN;
  const msg = String(obj.msg ?? obj.message ?? '');
  const rawText = typeof res?.text === 'string' ? res.text : '';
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
  const isRiskCode = Number.isFinite(code) && KUROBBS_RISK_CODES.has(code);
  const isRiskMsg = KUROBBS_RISK_MSG_RE.test(msg);
  const isHttpChallenge =
    (httpStatus === 403 || httpStatus === 429) &&
    (KUROBBS_HTTP_CHALLENGE_RE.test(msg) || KUROBBS_HTTP_CHALLENGE_RE.test(rawText));

  if (isRiskCode || isRiskFlag || hasRiskCode || hasChallengeField || isRiskMsg || isHttpChallenge) {
    return {
      status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
      adapterId: KUROBBS_ADAPTER_ID,
      humanVerifyUrl: kurobbsExtractVerifyUrl(obj, fallbackVerifyUrl),
      code: Number.isFinite(code) ? code : Number.isFinite(httpStatus) ? httpStatus : null,
      message: msg || 'risk verification required',
    };
  }
  return null;
}

function kurobbsIsAuthExpired(res, payload) {
  if (Number(res?.status) === 401) return true;
  const rawCode = payload?.code;
  if (rawCode === undefined || rawCode === null || rawCode === '') return false;
  return KUROBBS_AUTH_EXPIRED_CODES.has(Number(rawCode));
}

function kurobbsIsSuccessCode(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const rawCode = payload.code;
  if (rawCode === undefined || rawCode === null || rawCode === '') return false;
  return Number(rawCode) === 200;
}

function kurobbsIsAlreadySigned(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const rawCode = payload.code;
  const code = rawCode !== undefined && rawCode !== null && rawCode !== '' ? Number(rawCode) : Number.NaN;
  const msg = String(payload.msg ?? payload.message ?? '');
  return (
    (Number.isFinite(code) && KUROBBS_ALREADY_SIGNED_CODES.has(code)) ||
    msg.includes('已签到') ||
    msg.includes('请勿重复签到')
  );
}

function kurobbsIsWuwaEnabled(account) {
  if (!Array.isArray(account?.enabledGames) || account.enabledGames.length === 0) {
    return true;
  }
  return account.enabledGames.includes('wuwa');
}

function kurobbsDetectChannel(item) {
  if (item?.channel === 'bilibili') return 'bilibili';
  const serverName = String(item?.serverName ?? '');
  const serverId = String(item?.serverId ?? '');
  if (/bilibili|b服/i.test(serverName) || /bilibili|bili/i.test(serverId)) {
    return 'bilibili';
  }
  return 'official';
}

function kurobbsNormalizeRole(item) {
  if (!item || typeof item !== 'object') return null;
  const roleId = String(item.roleId ?? item.uid ?? '').trim();
  const serverId = String(item.serverId ?? '').trim();
  if (!roleId) return null;
  const roleName = String(item.roleName ?? item.nickname ?? '');
  return {
    gameId: 'wuwa',
    uid: roleId,
    roleId,
    nickname: roleName,
    roleName,
    serverId,
    serverName: String(item.serverName ?? ''),
    userId:
      item.userId !== undefined && item.userId !== null && String(item.userId).trim() !== ''
        ? String(item.userId).trim()
        : '',
    level: Number(item.roleLevel ?? item.gameLevel ?? item.level ?? 0),
    channel: kurobbsDetectChannel(item),
  };
}

function kurobbsExtractRoles(payload) {
  const list = Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload?.data?.list)
      ? payload.data.list
      : [];
  return list.map(kurobbsNormalizeRole).filter(Boolean);
}

function kurobbsCachedRoles(account) {
  if (!Array.isArray(account?.roles) || account.roles.length === 0) {
    return [];
  }
  return account.roles
    .filter((item) => item && (!item.gameId || item.gameId === 'wuwa'))
    .map(kurobbsNormalizeRole)
    .filter((role) => role && role.serverId);
}

function kurobbsReqMonth(localDate, nowMs) {
  const match = typeof localDate === 'string' ? localDate.match(/^\d{4}-(\d{2})-\d{2}$/) : null;
  if (match) return match[1];
  const resolved = formatLocalDate(nowMs);
  return resolved.slice(5, 7);
}

function kurobbsResolveDelayMs(delayRange, random) {
  const rawMin = Number(delayRange?.[0] ?? KUROBBS_DEFAULT_DELAY_RANGE[0]);
  const rawMax = Number(delayRange?.[1] ?? KUROBBS_DEFAULT_DELAY_RANGE[1]);
  const min = Number.isFinite(rawMin) ? Math.max(0, rawMin) : 0;
  const max = Number.isFinite(rawMax) ? Math.max(min, rawMax) : min;
  if (max <= min) return Math.round(min);
  const r = Math.max(0, Math.min(1, Number(random())));
  return Math.round(min + r * (max - min));
}

function kurobbsParseTaskQuotas(data) {
  const defaults = { sign: 1, read: 3, like: 5, share: 1 };
  const tasks = Array.isArray(data?.dailyTask) ? data.dailyTask : [];
  if (tasks.length === 0) {
    return { remaining: defaults, allDone: false };
  }

  const remaining = { ...defaults };
  const matchers = [
    ['sign', /签到/],
    ['read', /浏览/],
    ['like', /点赞/],
    ['share', /分享/],
  ];

  for (const task of tasks) {
    if (!task || typeof task !== 'object') continue;
    const remark = String(task.remark ?? task.taskName ?? '');
    for (const [key, pattern] of matchers) {
      if (!pattern.test(remark)) continue;
      if (Number(task.process) >= 1) {
        remaining[key] = 0;
      } else {
        const rawNeed = Number(task.needActionTimes);
        const need = Number.isFinite(rawNeed) && rawNeed > 0 ? rawNeed : defaults[key];
        const rawDone = Number(task.completeTimes ?? 0);
        const done = Number.isFinite(rawDone) && rawDone > 0 ? rawDone : 0;
        remaining[key] = Math.max(0, need - done);
      }
    }
  }

  const allDone =
    remaining.sign === 0 &&
    remaining.read === 0 &&
    remaining.like === 0 &&
    remaining.share === 0;

  return { remaining, allDone };
}

function kurobbsExtractPosts(payload) {
  const list = Array.isArray(payload?.data?.postList)
    ? payload.data.postList
    : Array.isArray(payload?.data?.list)
      ? payload.data.list
      : [];
  const posts = [];
  for (const item of list) {
    const postId = item?.postId ?? item?.id ?? item?.post?.postId;
    if (postId === undefined || postId === null || String(postId).trim() === '') continue;
    const toUserId = item?.userId ?? item?.postUserId ?? item?.post?.userId ?? '';
    posts.push({
      postId: String(postId).trim(),
      toUserId: toUserId !== undefined && toUserId !== null ? String(toUserId).trim() : '',
    });
  }
  return posts;
}

function kurobbsBuildFullAtIso(nowMs, refreshTimeStamp, current, max, recoverySecPerPt) {
  const remainingPts = Math.max(0, max - current);
  if (remainingPts === 0) return null;

  if (refreshTimeStamp !== undefined && refreshTimeStamp !== null && refreshTimeStamp !== '') {
    const parsedTs = Number(refreshTimeStamp);
    if (Number.isFinite(parsedTs) && parsedTs > 0) {
      const tsMs = parsedTs > 1e12 ? parsedTs : parsedTs * 1000;
      if (tsMs > nowMs) {
        return new Date(tsMs).toISOString();
      }
    }
  }

  return new Date(nowMs + remainingPts * recoverySecPerPt * 1000).toISOString();
}

function kurobbsPushProgressExtra(extras, entry, fallbackLabel) {
  if (!entry || typeof entry !== 'object') return;
  const cur = Number(entry.cur ?? 0);
  const total = Number(entry.total ?? 0);
  if (!Number.isFinite(cur) || !Number.isFinite(total)) return;
  extras.push({
    label: String(entry.name || fallbackLabel),
    valueText: `${cur}/${total}`,
    status: total > 0 && cur >= total ? 'done' : 'ok',
  });
}

function kurobbsNormalizeWidgetNote(accountId, role, data, nowMs) {
  if (!data || typeof data !== 'object') return null;
  const energy = data.energyData;
  if (
    !energy ||
    typeof energy !== 'object' ||
    energy.cur === undefined ||
    energy.cur === null ||
    energy.cur === '' ||
    !Number.isFinite(Number(energy.cur))
  ) {
    return null;
  }

  const rule = DEFAULT_STAMINA_RULES.wuwa;
  const current = Math.max(0, Number(energy.cur));
  const rawMax = Number(energy.total ?? rule.max);
  const max = Number.isFinite(rawMax) && rawMax > 0 ? rawMax : rule.max;

  const stamina = {
    label: rule.label,
    current,
    max,
    recoverySecPerPt: rule.recoverySecPerPt,
    fullAtIso: kurobbsBuildFullAtIso(
      nowMs,
      energy.refreshTimeStamp,
      current,
      max,
      rule.recoverySecPerPt,
    ),
  };

  const extras = [];
  if (data.storeEnergyData && typeof data.storeEnergyData === 'object') {
    const reserveLabel = String(data.storeEnergyData.name || '结晶单质');
    const rCur = Number.isFinite(Number(data.storeEnergyData.cur)) ? Number(data.storeEnergyData.cur) : 0;
    const rawRMax = Number(data.storeEnergyData.total ?? 480);
    const rMax = Number.isFinite(rawRMax) && rawRMax > 0 ? rawRMax : 480;
    stamina.reserve = { label: reserveLabel, current: rCur, max: rMax };
    extras.push({
      label: reserveLabel,
      valueText: `${rCur}/${rMax}`,
      status: rMax > 0 && rCur >= rMax ? 'warn' : 'ok',
    });
  }

  const liveness = data.livenessData && typeof data.livenessData === 'object' ? data.livenessData : {};
  const dailyCur = Number.isFinite(Number(liveness.cur)) ? Number(liveness.cur) : 0;
  const rawDailyMax = Number(liveness.total ?? 100);
  const dailyMax = Number.isFinite(rawDailyMax) && rawDailyMax > 0 ? rawDailyMax : 100;

  let weeklyBosses;
  if (data.weeklyInstCount !== undefined && data.weeklyInstCount !== null && data.weeklyInstCount !== '') {
    const rawRem = Number(data.weeklyInstCount);
    if (Number.isFinite(rawRem)) {
      weeklyBosses = {
        label: '战歌重奏',
        remaining: Math.max(0, Math.min(3, rawRem)),
        max: 3,
      };
    }
  } else if (data.weeklyData && typeof data.weeklyData === 'object') {
    const rawWMax = Number(data.weeklyData.total ?? 3);
    const wMax = Number.isFinite(rawWMax) && rawWMax > 0 ? rawWMax : 3;
    const rawWCur = Number(data.weeklyData.cur ?? 0);
    const wCur = Number.isFinite(rawWCur) && rawWCur >= 0 ? rawWCur : 0;
    weeklyBosses = {
      label: String(data.weeklyData.name || '战歌重奏'),
      remaining: Math.max(0, wMax - wCur),
      max: wMax,
    };
  }

  if (Array.isArray(data.battlePassData)) {
    for (const bp of data.battlePassData) {
      kurobbsPushProgressExtra(extras, bp, '先约电台');
    }
  } else if (data.battlePassData && typeof data.battlePassData === 'object') {
    kurobbsPushProgressExtra(extras, data.battlePassData, '先约电台');
  }

  kurobbsPushProgressExtra(extras, data.rougeScoreData ?? data.weeklyRougeData, '千道门扉');
  kurobbsPushProgressExtra(extras, data.towerData, '逆境深塔');

  const note = {
    accountId,
    gameId: 'wuwa',
    uid: String(role.roleId),
    nickname: String(role.roleName ?? role.nickname ?? ''),
    stamina,
    dailies: {
      label: '每日活跃度',
      current: dailyCur,
      max: dailyMax,
      claimed: dailyMax > 0 && dailyCur >= dailyMax,
    },
    extras,
    fetchedAt: new Date(nowMs).toISOString(),
    source: 'api',
  };
  if (weeklyBosses) {
    note.weeklyBosses = weeklyBosses;
  }
  return note;
}

export function createKurobbsAdapter(opts = {}) {
  const clock = typeof opts.clock === 'function' ? opts.clock : () => Date.now();
  const random = typeof opts.random === 'function' ? opts.random : Math.random;
  const defaultSleep =
    typeof opts.sleep === 'function'
      ? opts.sleep
      : (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const delayRange = Array.isArray(opts.delayRange)
    ? opts.delayRange
    : KUROBBS_DEFAULT_DELAY_RANGE;
  const rawMaxReq = Number(opts.maxRequestsPerRun);
  const maxRequestsPerRun =
    Number.isFinite(rawMaxReq) && rawMaxReq > 0
      ? Math.min(KUROBBS_MAX_REQUESTS_CEILING, Math.floor(rawMaxReq))
      : KUROBBS_DEFAULT_MAX_REQUESTS;
  const forumId = Number.isFinite(Number(opts.forumId))
    ? Number(opts.forumId)
    : KUROBBS_DEFAULT_FORUM_ID;
  const communityGameId = Number.isFinite(Number(opts.communityGameId))
    ? Number(opts.communityGameId)
    : KUROBBS_DEFAULT_COMMUNITY_GAME_ID;
  const defaultSource =
    typeof opts.source === 'string' && opts.source.trim()
      ? opts.source.trim()
      : KUROBBS_DEFAULT_SOURCE;
  const userAgent =
    typeof opts.userAgent === 'string' && opts.userAgent.trim()
      ? opts.userAgent.trim()
      : KUROBBS_DEFAULT_USER_AGENT;
  const unlikeAfterLike = Boolean(opts.unlikeAfterLike);

  function buildHeaders(creds) {
    const headers = {
      Accept: 'application/json, text/plain, */*',
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      source: creds.source,
      token: creds.token,
      devCode: creds.devCode,
      'User-Agent': userAgent,
    };
    if (creds.userId) {
      headers.userId = creds.userId;
    }
    return headers;
  }

  async function requestForm(bridge, account, creds, url, params = {}) {
    const res = await bridge.http.request({
      url,
      method: 'POST',
      headers: buildHeaders(creds),
      body: kurobbsFormBody(params),
      accountId: account.accountId,
    });
    return { res, payload: kurobbsParseJson(res) };
  }

  async function fetchRoles(bridge, account, creds, { allowCached = false } = {}) {
    if (allowCached) {
      const cached = kurobbsCachedRoles(account);
      if (cached.length > 0) {
        return { errorResult: null, roles: cached, errors: [] };
      }
    }

    const { res, payload } = await requestForm(
      bridge,
      account,
      creds,
      KUROBBS_ENDPOINTS.findRoleList,
      { gameId: KUROBBS_WUWA_GAME_ID },
    );

    const risk = kurobbsDetectRisk(res, payload, KUROBBS_CHECKIN_PORTAL_URL);
    if (risk) {
      return { errorResult: risk, roles: [], errors: [] };
    }
    if (kurobbsIsAuthExpired(res, payload)) {
      return {
        errorResult: {
          ...loginFailure('roles', res, payload),
          adapterId: KUROBBS_ADAPTER_ID,
          message: payload?.msg || payload?.message || 'KuroBBS session expired',
        },
        roles: [],
        errors: [],
      };
    }
    if (!kurobbsIsSuccessCode(payload)) {
      return {
        errorResult: null,
        roles: [],
        errors: [
          {
            gameId: 'wuwa',
            status: RUN_STATUS.FAILED,
            httpStatus: Number.isFinite(Number(res?.status)) ? Number(res.status) : null,
            code:
              payload && payload.code !== undefined && Number.isFinite(Number(payload.code))
                ? Number(payload.code)
                : null,
            message: payload?.msg || payload?.message || 'role lookup failed',
          },
        ],
      };
    }
    return { errorResult: null, roles: kurobbsExtractRoles(payload), errors: [] };
  }

  async function loginByQrOrWebView(bridge, account) {
    const openAuth = bridge?.interactiveWebView?.openAuth;
    if (typeof openAuth !== 'function') {
      return {
        status: RUN_STATUS.DEGRADED_WEBVIEW,
        adapterId: KUROBBS_ADAPTER_ID,
        portalUrl: KUROBBS_LOGIN_URL,
      };
    }

    const result = await openAuth({
      adapterId: KUROBBS_ADAPTER_ID,
      accountId: account.accountId,
      url: KUROBBS_LOGIN_URL,
    });

    if (!result?.completed) {
      return {
        status: RUN_STATUS.NEEDS_LOGIN,
        adapterId: KUROBBS_ADAPTER_ID,
        completed: false,
        loginUrl: KUROBBS_LOGIN_URL,
      };
    }

    const existing =
      typeof bridge?.vault?.get === 'function'
        ? bridge.vault.get(KUROBBS_ADAPTER_ID, account.accountId)
        : null;
    const existingObj = existing && typeof existing === 'object' ? existing : {};

    const bag = kurobbsExtractCredFields(result);
    const token = kurobbsLoginToken(bag);
    const userId = String(bag.userId || bag.user_id || '').trim();
    const devCode = String(bag.devCode || bag.dev_code || '').trim();
    const source = String(bag.source || '').trim();
    const toSave = {};
    if (token) toSave.token = token;
    if (userId) toSave.userId = userId;
    if (devCode) toSave.devCode = devCode;
    if (source) toSave.source = source;
    if (kurobbsHasNonEmptyValue(result.cookies)) toSave.cookies = result.cookies;
    if (kurobbsHasNonEmptyCookiesByHost(result.cookiesByHost)) {
      toSave.cookiesByHost = result.cookiesByHost;
    }

    // Only a complete new login may replace the saved identity. Do not mix
    // alternate token names or user IDs from two different sessions.
    if (token && typeof bridge?.vault?.set === 'function') {
      bridge.vault.set(KUROBBS_ADAPTER_ID, account.accountId, toSave);
    }

    if (!token && !kurobbsLoginToken(kurobbsExtractCredFields(existingObj))) {
      return {
        status: RUN_STATUS.NEEDS_LOGIN,
        adapterId: KUROBBS_ADAPTER_ID,
        completed: false,
        loginUrl: KUROBBS_LOGIN_URL,
      };
    }

    return {
      status: RUN_STATUS.SUCCESS,
      adapterId: KUROBBS_ADAPTER_ID,
      completed: true,
    };
  }

  async function inspectAccount(bridge, account) {
    const creds = kurobbsReadCredentials(bridge, account.accountId, defaultSource);
    if (!creds) {
      return {
        ...loginFailure('local'),
        adapterId: KUROBBS_ADAPTER_ID,
        roles: [],
      };
    }

    const { errorResult, roles, errors } = await fetchRoles(bridge, account, creds);
    if (errorResult) {
      return { ...errorResult, roles };
    }
    if (roles.length === 0 && errors.length > 0) {
      return {
        status: RUN_STATUS.FAILED,
        adapterId: KUROBBS_ADAPTER_ID,
        roles,
        errors,
      };
    }
    return {
      status: RUN_STATUS.SUCCESS,
      adapterId: KUROBBS_ADAPTER_ID,
      roles,
    };
  }

  async function runGameCheckins(bridge, account, ctx = {}) {
    const creds = kurobbsReadCredentials(bridge, account.accountId, defaultSource);
    if (!creds) {
      return {
        ...loginFailure('local'),
        adapterId: KUROBBS_ADAPTER_ID,
        results: [],
      };
    }

    if (!kurobbsIsWuwaEnabled(account)) {
      return {
        status: RUN_STATUS.ALREADY_DONE,
        adapterId: KUROBBS_ADAPTER_ID,
        skipped: true,
        results: [],
      };
    }

    const { errorResult, roles, errors: roleErrors } = await fetchRoles(bridge, account, creds, {
      allowCached: true,
    });
    if (errorResult) {
      return { ...errorResult, results: [] };
    }
    if (roles.length === 0) {
      if (roleErrors.length > 0) {
        return {
          status: RUN_STATUS.FAILED,
          adapterId: KUROBBS_ADAPTER_ID,
          results: [],
          errors: roleErrors,
        };
      }
      return {
        status: RUN_STATUS.FAILED,
        reason: 'NO_BOUND_ROLE',
        adapterId: KUROBBS_ADAPTER_ID,
        results: [],
      };
    }

    const reqMonth = kurobbsReqMonth(ctx?.localDate, clock());
    const results = [];
    for (const role of roles) {
      const { res, payload } = await requestForm(
        bridge,
        account,
        creds,
        KUROBBS_ENDPOINTS.gameSignIn,
        {
          gameId: KUROBBS_WUWA_GAME_ID,
          serverId: role.serverId,
          roleId: role.roleId,
          userId: role.userId || creds.userId,
          reqMonth,
        },
      );

      const risk = kurobbsDetectRisk(res, payload, KUROBBS_CHECKIN_PORTAL_URL);
      if (risk) {
        return { ...risk, results };
      }
      if (kurobbsIsAuthExpired(res, payload)) {
        return {
          ...loginFailure('game', res, payload),
          adapterId: KUROBBS_ADAPTER_ID,
          message: payload?.msg || payload?.message || 'KuroBBS session expired',
          results,
        };
      }

      if (kurobbsIsAlreadySigned(payload)) {
        results.push({
          gameId: 'wuwa',
          uid: role.roleId,
          serverId: role.serverId,
          channel: role.channel,
          status: RUN_STATUS.ALREADY_DONE,
        });
      } else if (kurobbsIsSuccessCode(payload)) {
        results.push({
          gameId: 'wuwa',
          uid: role.roleId,
          serverId: role.serverId,
          channel: role.channel,
          status: RUN_STATUS.SUCCESS,
        });
      } else {
        results.push({
          gameId: 'wuwa',
          uid: role.roleId,
          serverId: role.serverId,
          channel: role.channel,
          status: RUN_STATUS.FAILED,
          code:
            payload && payload.code !== undefined && Number.isFinite(Number(payload.code))
              ? Number(payload.code)
              : null,
          message: payload?.msg || payload?.message || 'check-in failed',
        });
      }
    }

    const hasFailed = results.some((r) => r.status === RUN_STATUS.FAILED);
    const hasSuccess = results.some((r) => r.status === RUN_STATUS.SUCCESS);
    const finalStatus = hasFailed
      ? RUN_STATUS.FAILED
      : hasSuccess
        ? RUN_STATUS.SUCCESS
        : RUN_STATUS.ALREADY_DONE;

    return {
      status: finalStatus,
      adapterId: KUROBBS_ADAPTER_ID,
      results,
    };
  }

  async function runForumTasks(bridge, account, ctx = {}) {
    const creds = kurobbsReadCredentials(bridge, account.accountId, defaultSource);
    if (!creds) {
      return {
        status: RUN_STATUS.NEEDS_LOGIN,
        adapterId: KUROBBS_ADAPTER_ID,
        message: 'missing token for KuroBBS forum tasks',
      };
    }

    const sleepFn = typeof ctx?.sleep === 'function' ? ctx.sleep : defaultSleep;
    let requestsUsed = 0;
    let didAction = false;
    let cappedByBudget = false;
    const completed = { sign: 0, read: 0, like: 0, share: 0, unlike: 0 };

    const sendForum = async (url, params = {}) => {
      if (requestsUsed >= maxRequestsPerRun) {
        cappedByBudget = true;
        return { capped: true, res: null, payload: null };
      }
      requestsUsed += 1;
      const { res, payload } = await requestForm(bridge, account, creds, url, params);
      return { capped: false, res, payload };
    };

    const paceAction = async () => {
      if (didAction) {
        await sleepFn(kurobbsResolveDelayMs(delayRange, random));
      }
      didAction = true;
    };

    const checkImmediateStop = (res, payload) => {
      const risk = kurobbsDetectRisk(res, payload, KUROBBS_CHECKIN_PORTAL_URL);
      if (risk) {
        return { ...risk, requestsUsed, completed };
      }
      if (kurobbsIsAuthExpired(res, payload)) {
        return {
          ...loginFailure('forum', res, payload),
          adapterId: KUROBBS_ADAPTER_ID,
          message: payload?.msg || payload?.message || 'KuroBBS token expired',
          requestsUsed,
          completed,
        };
      }
      return null;
    };

    // 1) Query daily task progress first
    const progressRes = await sendForum(KUROBBS_ENDPOINTS.taskProcess, {
      gameId: 0,
    });
    if (progressRes.capped) {
      return {
        status: RUN_STATUS.FAILED,
        adapterId: KUROBBS_ADAPTER_ID,
        cappedByBudget: true,
        requestsUsed,
        completed,
      };
    }
    const progressStop = checkImmediateStop(progressRes.res, progressRes.payload);
    if (progressStop) return progressStop;
    if (!kurobbsIsSuccessCode(progressRes.payload)) {
      return {
        status: RUN_STATUS.FAILED,
        adapterId: KUROBBS_ADAPTER_ID,
        message: progressRes.payload?.msg || progressRes.payload?.message || 'failed to fetch forum task process',
        requestsUsed,
        completed,
      };
    }

    const { remaining, allDone } = kurobbsParseTaskQuotas(progressRes.payload?.data);
    if (allDone) {
      return {
        status: RUN_STATUS.ALREADY_DONE,
        adapterId: KUROBBS_ADAPTER_ID,
        requestsUsed,
        completed,
      };
    }

    // 2) Community check-in
    if (remaining.sign > 0) {
      if (requestsUsed >= maxRequestsPerRun) {
        cappedByBudget = true;
      } else {
        await paceAction();
        const signRes = await sendForum(KUROBBS_ENDPOINTS.forumSignIn, {
          gameId: communityGameId,
        });
        if (!signRes.capped) {
          const stop = checkImmediateStop(signRes.res, signRes.payload);
          if (stop) return stop;
          if (kurobbsIsSuccessCode(signRes.payload) || kurobbsIsAlreadySigned(signRes.payload)) {
            completed.sign += 1;
          }
        }
      }
    }

    // 3) Fetch forum post list once if read or like quota remains
    const needPosts = remaining.read > 0 || remaining.like > 0;
    let posts = [];
    if (needPosts && requestsUsed < maxRequestsPerRun) {
      const listRes = await sendForum(KUROBBS_ENDPOINTS.forumList, {
        forumId,
        gameId: KUROBBS_WUWA_GAME_ID,
        pageIndex: 1,
        pageSize: 20,
        searchType: 2,
        timeType: 0,
      });
      if (!listRes.capped) {
        const stop = checkImmediateStop(listRes.res, listRes.payload);
        if (stop) return stop;
        if (kurobbsIsSuccessCode(listRes.payload)) {
          posts = kurobbsExtractPosts(listRes.payload);
        }
      }
    } else if (needPosts) {
      cappedByBudget = true;
    }

    // 4) Browse up to remaining.read posts
    for (let i = 0; i < Math.min(remaining.read, posts.length); i += 1) {
      if (requestsUsed >= maxRequestsPerRun) {
        cappedByBudget = true;
        break;
      }
      await paceAction();
      const readRes = await sendForum(KUROBBS_ENDPOINTS.postDetail, {
        isOnlyPublisher: 0,
        postId: posts[i].postId,
        showOrderType: 2,
      });
      if (readRes.capped) break;
      const stop = checkImmediateStop(readRes.res, readRes.payload);
      if (stop) return stop;
      if (kurobbsIsSuccessCode(readRes.payload)) {
        completed.read += 1;
      }
    }

    // 5) Like up to remaining.like posts
    const likedPosts = [];
    for (let i = 0; i < Math.min(remaining.like, posts.length); i += 1) {
      if (requestsUsed >= maxRequestsPerRun) {
        cappedByBudget = true;
        break;
      }
      await paceAction();
      const likeRes = await sendForum(KUROBBS_ENDPOINTS.forumLike, {
        forumId,
        gameId: KUROBBS_WUWA_GAME_ID,
        likeType: 1,
        operateType: 1,
        postCommentId: '',
        postCommentReplyId: '',
        postId: posts[i].postId,
        postType: 1,
        toUserId: posts[i].toUserId,
      });
      if (likeRes.capped) break;
      const stop = checkImmediateStop(likeRes.res, likeRes.payload);
      if (stop) return stop;
      if (kurobbsIsSuccessCode(likeRes.payload)) {
        completed.like += 1;
        likedPosts.push(posts[i]);
      }
    }

    if (unlikeAfterLike) {
      for (const post of likedPosts) {
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
          break;
        }
        await paceAction();
        const unlikeRes = await sendForum(KUROBBS_ENDPOINTS.forumLike, {
          forumId,
          gameId: KUROBBS_WUWA_GAME_ID,
          likeType: 1,
          operateType: 2,
          postCommentId: '',
          postCommentReplyId: '',
          postId: post.postId,
          postType: 1,
          toUserId: post.toUserId,
        });
        if (unlikeRes.capped) break;
        const stop = checkImmediateStop(unlikeRes.res, unlikeRes.payload);
        if (stop) return stop;
        if (kurobbsIsSuccessCode(unlikeRes.payload)) {
          completed.unlike += 1;
        }
      }
    }

    // 6) Share up to remaining.share times
    for (let i = 0; i < remaining.share; i += 1) {
      if (requestsUsed >= maxRequestsPerRun) {
        cappedByBudget = true;
        break;
      }
      await paceAction();
      const shareRes = await sendForum(KUROBBS_ENDPOINTS.shareTask, {
        gameId: KUROBBS_WUWA_GAME_ID,
      });
      if (shareRes.capped) break;
      const stop = checkImmediateStop(shareRes.res, shareRes.payload);
      if (stop) return stop;
      if (kurobbsIsSuccessCode(shareRes.payload)) {
        completed.share += 1;
      }
    }

    const totalCompleted =
      completed.sign + completed.read + completed.like + completed.share;
    return {
      status: totalCompleted > 0 ? RUN_STATUS.SUCCESS : RUN_STATUS.FAILED,
      adapterId: KUROBBS_ADAPTER_ID,
      requestsUsed,
      cappedByBudget,
      completed,
    };
  }

  async function fetchDailyNotes(bridge, account) {
    const creds = kurobbsReadCredentials(bridge, account.accountId, defaultSource);
    if (!creds) {
      return {
        status: RUN_STATUS.NEEDS_LOGIN,
        adapterId: KUROBBS_ADAPTER_ID,
        notes: [],
      };
    }

    if (!kurobbsIsWuwaEnabled(account)) {
      return {
        status: RUN_STATUS.ALREADY_DONE,
        adapterId: KUROBBS_ADAPTER_ID,
        skipped: true,
        notes: [],
      };
    }

    const { errorResult, roles, errors: roleErrors } = await fetchRoles(bridge, account, creds, {
      allowCached: true,
    });
    if (errorResult) {
      return { ...errorResult, notes: [] };
    }
    if (roles.length === 0 && roleErrors.length > 0) {
      const isServerError = roleErrors.some((e) => e.httpStatus >= 500 || e.code === 500);
      return {
        status: isServerError ? RUN_STATUS.DEGRADED_WEBVIEW : RUN_STATUS.FAILED,
        adapterId: KUROBBS_ADAPTER_ID,
        ...(isServerError ? { portalUrl: KUROBBS_CHECKIN_PORTAL_URL } : {}),
        notes: [],
        errors: roleErrors,
      };
    }

    const nowMs = clock();
    const notes = [];
    const errors = [...roleErrors];
    let authExpired = false;

    for (const role of roles) {
      const reqParams = {
        gameId: KUROBBS_WUWA_GAME_ID,
        serverId: role.serverId,
        roleId: role.roleId,
      };

      const attemptEndpoints = [
        KUROBBS_ENDPOINTS.widgetRefresh,
        KUROBBS_ENDPOINTS.widgetGetData,
      ];
      let resolvedNote = null;
      let lastError = null;

      for (const endpoint of attemptEndpoints) {
        const { res, payload } = await requestForm(bridge, account, creds, endpoint, reqParams);
        const risk = kurobbsDetectRisk(res, payload, KUROBBS_CHECKIN_PORTAL_URL);
        if (risk) {
          return {
            ...risk,
            notes,
            errors: [
              ...errors,
              {
                gameId: 'wuwa',
                uid: role.roleId,
                status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
                code: risk.code,
              },
            ],
          };
        }
        if (kurobbsIsAuthExpired(res, payload)) {
          authExpired = true;
          lastError = {
            gameId: 'wuwa',
            uid: role.roleId,
            status: RUN_STATUS.NEEDS_LOGIN,
            message: payload?.msg || payload?.message || 'KuroBBS session expired',
          };
          break;
        }
        if (kurobbsIsSuccessCode(payload)) {
          const normalized = kurobbsNormalizeWidgetNote(
            account.accountId,
            role,
            payload.data,
            nowMs,
          );
          if (normalized) {
            resolvedNote = normalized;
            break;
          }
          lastError = {
            gameId: 'wuwa',
            uid: role.roleId,
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            message: 'malformed widget payload',
          };
          break;
        }
        lastError = {
          gameId: 'wuwa',
          uid: role.roleId,
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          httpStatus: Number.isFinite(Number(res?.status)) ? Number(res.status) : null,
          code:
            payload && payload.code !== undefined && Number.isFinite(Number(payload.code))
              ? Number(payload.code)
              : null,
          message: payload?.msg || payload?.message || 'daily note failed',
        };
      }

      if (resolvedNote) {
        notes.push(resolvedNote);
      } else if (lastError) {
        errors.push(lastError);
      }
      if (authExpired) {
        break;
      }
    }

    if (notes.length === 0 && authExpired) {
      return {
        status: RUN_STATUS.NEEDS_LOGIN,
        adapterId: KUROBBS_ADAPTER_ID,
        notes,
        errors,
      };
    }
    if (notes.length === 0 && errors.length > 0) {
      return {
        status: RUN_STATUS.DEGRADED_WEBVIEW,
        adapterId: KUROBBS_ADAPTER_ID,
        portalUrl: KUROBBS_CHECKIN_PORTAL_URL,
        notes: [],
        errors,
      };
    }

    const result = {
      status: RUN_STATUS.SUCCESS,
      adapterId: KUROBBS_ADAPTER_ID,
      notes,
    };
    if (errors.length > 0) {
      result.errors = errors;
    }
    return result;
  }

  return Object.freeze({
    id: KUROBBS_ADAPTER_ID,
    region: 'cn',
    nameZh: '库街区',
    supportedGames: Object.freeze(['wuwa']),
    mode: ADAPTER_MODES.API_WITH_WEBVIEW_FALLBACK,
    allowedHosts: KUROBBS_ALLOWED_HOSTS,
    loginUrl: KUROBBS_LOGIN_URL,
    checkinPortalUrl: KUROBBS_CHECKIN_PORTAL_URL,
    loginByQrOrWebView,
    inspectAccount,
    runGameCheckins,
    runForumTasks,
    fetchDailyNotes,
  });
}
