import { DEFAULT_STAMINA_RULES } from '../daily-note.mjs';
import { assertAllowedHost } from '../security.mjs';
import { ADAPTER_MODES, RUN_STATUS, loginFailure } from '../types.mjs';

const NTE_ADAPTER_ID = 'nte';
const NTE_ALLOWED_HOSTS = Object.freeze([
  'bbs-api.tajiduo.com',
  'www.tajiduo.com',
  'tajiduo.com',
  'yh.wanmei.com',
  'user.laohu.com',
]);
const NTE_PORTAL_URL = 'https://www.tajiduo.com/bbs/index.html#/home?id=2';
const NTE_LOGIN_URL = NTE_PORTAL_URL;
const NTE_DEFAULT_DELAY_RANGE = Object.freeze([1200, 2600]);
const NTE_DEFAULT_MAX_REQUESTS = 10;
const NTE_MAX_REQUESTS_CEILING = 20;

const NTE_ENDPOINTS = Object.freeze({
  roles: 'https://bbs-api.tajiduo.com/usercenter/api/v2/getGameRoles',
  refreshToken: 'https://bbs-api.tajiduo.com/usercenter/api/refreshToken',
  sign: 'https://bbs-api.tajiduo.com/apihub/awapi/sign',
  signState: 'https://bbs-api.tajiduo.com/apihub/awapi/signin/state',
  forumSign: 'https://bbs-api.tajiduo.com/apihub/api/signin',
  forumTasks: 'https://bbs-api.tajiduo.com/apihub/api/signin',
  forumTaskSign: 'https://bbs-api.tajiduo.com/apihub/api/signin',
  dailyNote: 'https://bbs-api.tajiduo.com/apihub/api/dailyNote',
});

const NTE_ALREADY_SIGNED_CODES = new Set([10001, 1511, 2002]);
const NTE_AUTH_EXPIRED_CODES = new Set([401, 10000, 10002, 220]);
const NTE_RISK_CODES = new Set([10003, 10004, 10010, 40300, 40301, 2001]);
const NTE_RISK_MSG_RE = /geetest|captcha|滑块|人机|风控|验证码|安全验证/i;
const NTE_HTTP_CHALLENGE_RE = /geetest|captcha|challenge|verify|risk|滑块|人机|风控|验证/i;

function nteHasNonEmptyValue(value) {
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) {
    return value.some(
      (item) =>
        item &&
        typeof item === 'object' &&
        String(item.name ?? '').trim().length > 0 &&
        String(item.value ?? '').trim().length > 0,
    );
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).some(([k, v]) => k.trim().length > 0 && nteHasNonEmptyValue(v));
  }
  return false;
}

function nteSerializeCookieSource(source) {
  if (!source) return '';
  if (typeof source === 'string') {
    const parts = [];
    for (const seg of source.split(';')) {
      const idx = seg.indexOf('=');
      if (idx <= 0) continue;
      const k = seg.slice(0, idx).trim();
      const v = seg.slice(idx + 1).trim();
      if (k && v) parts.push(`${k}=${v}`);
    }
    return parts.join('; ');
  }
  if (Array.isArray(source)) {
    const parts = [];
    for (const item of source) {
      if (!item || typeof item !== 'object') continue;
      const k = String(item.name ?? '').trim();
      const v = String(item.value ?? '').trim();
      if (k && v) parts.push(`${k}=${v}`);
    }
    return parts.join('; ');
  }
  if (typeof source === 'object') {
    const parts = [];
    for (const [k, v] of Object.entries(source)) {
      if ((typeof v === 'string' || typeof v === 'number') && k.trim() && String(v).trim()) {
        parts.push(`${k.trim()}=${String(v).trim()}`);
      }
    }
    return parts.join('; ');
  }
  return '';
}

function nteExtractTokenFields(raw) {
  if (!raw || typeof raw !== 'object') {
    return { token: '', authorization: '', refreshToken: '' };
  }
  const sources = [raw, raw.capturedTokens, raw.localStorage];
  let token = '';
  let authorization = '';
  let refreshToken = '';
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    if (!token) {
      const cand = String(
        src.tjdToken ?? src.TJD_TOKEN ?? src.token ?? src.nte_token ?? src.nteToken ?? '',
      ).trim();
      if (cand) token = cand;
    }
    if (!authorization) {
      const cand = String(src.authorization ?? src.Authorization ?? '').trim();
      if (cand) authorization = cand;
    }
    if (!refreshToken) {
      const cand = String(src.refreshToken ?? src.refresh_token ?? '').trim();
      if (cand) refreshToken = cand;
    }
  }
  return { token, authorization, refreshToken };
}

function nteHasUsableCookies(raw) {
  if (!raw || typeof raw !== 'object') return false;
  if (raw.cookiesByHost && typeof raw.cookiesByHost === 'object' && !Array.isArray(raw.cookiesByHost)) {
    // A login page cookie is not necessarily scoped to the API origin.
    return nteSerializeCookieSource(raw.cookiesByHost[new URL(NTE_ENDPOINTS.roles).hostname]).length > 0;
  }
  return Boolean(nteSerializeCookieSource(raw.cookies) || nteSerializeCookieSource(raw.cookie));
}

function nteHasUsableAuth(raw) {
  if (!raw || typeof raw !== 'object') return false;
  const { token, authorization } = nteExtractTokenFields(raw);
  return Boolean(token || authorization || nteHasUsableCookies(raw));
}

function nteReadVaultRecord(bridge, accountId) {
  if (typeof bridge?.vault?.get !== 'function') {
    return null;
  }
  const raw = bridge.vault.get(NTE_ADAPTER_ID, accountId);
  return raw && typeof raw === 'object' ? raw : null;
}

function nteBuildAuthHeaders(raw, url) {
  const headers = {
    Accept: 'application/json, text/plain, */*',
    platform: 'android',
  };
  const { token, authorization, refreshToken } = nteExtractTokenFields(raw);
  const secrets = [];
  if (authorization) {
    headers.Authorization = authorization;
    secrets.push(authorization);
  } else if (token) {
    headers.Authorization = `Bearer ${token}`;
    secrets.push(token);
  }
  if (refreshToken) {
    secrets.push(refreshToken);
  }

  let cookieHeader = '';
  const hasHostMap =
    raw.cookiesByHost && typeof raw.cookiesByHost === 'object' && !Array.isArray(raw.cookiesByHost);
  if (hasHostMap) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      cookieHeader = nteSerializeCookieSource(raw.cookiesByHost[host]);
    } catch {
      cookieHeader = '';
    }
  } else {
    cookieHeader =
      nteSerializeCookieSource(raw.cookies) || nteSerializeCookieSource(raw.cookie);
  }
  if (cookieHeader) {
    headers.Cookie = cookieHeader;
    secrets.push(cookieHeader);
  }
  return { headers, secrets };
}

function nteRedactSecrets(text, secrets = []) {
  let out = String(text ?? '');
  for (const secret of secrets) {
    if (typeof secret === 'string' && secret.trim().length > 0) {
      out = out.split(secret).join('[redacted]');
    }
  }
  return out;
}

function nteParseJson(res) {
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

function nteExtractVerifyUrl(payload, fallbackVerifyUrl = NTE_PORTAL_URL) {
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : {};
  const candidates = [data.verifyUrl, payload?.verifyUrl, data.verify_url, payload?.verify_url];
  for (const url of candidates) {
    if (typeof url !== 'string' || !url.trim()) continue;
    try {
      const safeUrl = assertAllowedHost(
        { id: NTE_ADAPTER_ID, allowedHosts: NTE_ALLOWED_HOSTS },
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

function nteDetectRisk(res, payload, fallbackVerifyUrl = NTE_PORTAL_URL, secrets = []) {
  const obj = payload && typeof payload === 'object' ? payload : {};
  const data = obj.data && typeof obj.data === 'object' ? obj.data : {};
  const httpStatus = Number(res?.status);
  const hasCode = obj.code !== undefined && obj.code !== null && obj.code !== '';
  const code = hasCode ? Number(obj.code) : Number.NaN;
  const msg = nteRedactSecrets(obj.msg ?? obj.message ?? '', secrets);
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
  const isRiskCode = Number.isFinite(code) && NTE_RISK_CODES.has(code);
  const isRiskMsg = NTE_RISK_MSG_RE.test(msg);
  const isHttpChallenge =
    (httpStatus === 403 || httpStatus === 429) &&
    (NTE_HTTP_CHALLENGE_RE.test(msg) ||
      NTE_HTTP_CHALLENGE_RE.test(rawText) ||
      NTE_HTTP_CHALLENGE_RE.test(rawBody));

  if (isRiskCode || isRiskFlag || hasRiskCode || hasChallengeField || isRiskMsg || isHttpChallenge) {
    return {
      status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
      adapterId: NTE_ADAPTER_ID,
      humanVerifyUrl: nteExtractVerifyUrl(obj, fallbackVerifyUrl),
      code: Number.isFinite(code) ? code : Number.isFinite(httpStatus) ? httpStatus : null,
      message: msg || 'risk verification required',
    };
  }
  return null;
}

function nteHasNumericCode(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const rawCode = payload.code;
  if (rawCode === undefined || rawCode === null || rawCode === '') return false;
  return Number.isFinite(Number(rawCode));
}

function nteIsSuccessCode(payload) {
  if (!nteHasNumericCode(payload)) return false;
  const code = Number(payload.code);
  return code === 0 || code === 200;
}

function nteIsAuthExpired(res, payload) {
  if (Number(res?.status) === 401) return true;
  if (!nteHasNumericCode(payload)) return false;
  return NTE_AUTH_EXPIRED_CODES.has(Number(payload.code));
}

function nteIsAlreadySigned(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const code = nteHasNumericCode(payload) ? Number(payload.code) : Number.NaN;
  const msg = String(payload.msg ?? payload.message ?? '');
  return (
    payload.data?.alreadySigned === true ||
    (Number.isFinite(code) && NTE_ALREADY_SIGNED_CODES.has(code)) ||
    msg.includes('已签到') ||
    msg.includes('重复签到')
  );
}

function nteIsServerOrDriftError(res, payload, networkError) {
  if (networkError) return true;
  const httpStatus = Number(res?.status);
  if (Number.isFinite(httpStatus) && (httpStatus >= 500 || httpStatus === 404)) {
    return true;
  }
  return !nteHasNumericCode(payload);
}

function nteParseOptionalNumber(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function nteBuildFullAtIso(nowMs, rawRecoveryTs, current, max, recoverySecPerPt) {
  const remainingPts = Math.max(0, max - current);
  if (remainingPts === 0) return null;

  const parsedTs = nteParseOptionalNumber(rawRecoveryTs);
  if (parsedTs !== null && parsedTs > 0) {
    const tsMs = parsedTs > 1e12 ? parsedTs : parsedTs * 1000;
    if (tsMs > nowMs) {
      return new Date(tsMs).toISOString();
    }
  }

  return new Date(nowMs + remainingPts * recoverySecPerPt * 1000).toISOString();
}

function nteResolveDelayMs(delayRange, random) {
  const rawMin = Number(delayRange?.[0] ?? NTE_DEFAULT_DELAY_RANGE[0]);
  const rawMax = Number(delayRange?.[1] ?? NTE_DEFAULT_DELAY_RANGE[1]);
  const min = Number.isFinite(rawMin) ? Math.max(0, rawMin) : 0;
  const max = Number.isFinite(rawMax) ? Math.max(min, rawMax) : min;
  if (max <= min) return Math.round(min);
  const rawR = Number(random());
  const r = Number.isFinite(rawR) ? Math.max(0, Math.min(1, rawR)) : 0.5;
  return Math.round(min + r * (max - min));
}

function nteNormalizeRoles(payload) {
  const data = payload?.data;
  const list = Array.isArray(data?.roles)
    ? data.roles
    : Array.isArray(data?.list)
      ? data.list
      : Array.isArray(data)
        ? data
        : [];
  const roles = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const uid = String(item.uid ?? item.roleId ?? item.gameUid ?? '').trim();
    if (!uid) continue;
    roles.push({
      gameId: 'nte',
      uid,
      roleId: uid,
      nickname: String(item.nickname ?? item.nickName ?? item.roleName ?? ''),
      serverId: String(item.serverId ?? 'official'),
      level: Number(item.level ?? item.roleLevel ?? 0),
    });
  }
  return roles;
}

function nteNormalizeDailyNote(accountId, data, nowMs) {
  if (!data || typeof data !== 'object') return null;
  const staminaObj = data.stamina && typeof data.stamina === 'object' ? data.stamina : data;
  const parsedCurrent = nteParseOptionalNumber(
    staminaObj.current ?? staminaObj.cur ?? data.energy ?? data.vitality,
  );
  if (parsedCurrent === null) return null;

  const rule = DEFAULT_STAMINA_RULES.nte;
  const current = Math.max(0, parsedCurrent);
  const parsedMax = nteParseOptionalNumber(staminaObj.max ?? staminaObj.total);
  const max = parsedMax !== null && parsedMax > 0 ? parsedMax : rule.max;
  const recoveryTs =
    staminaObj.completeRecoveryTime ??
    staminaObj.fullAt ??
    staminaObj.refreshTimeStamp ??
    data.completeRecoveryTime;

  const note = {
    accountId,
    gameId: 'nte',
    uid: String(data.uid ?? data.roleId ?? 'nte'),
    nickname: String(data.nickname ?? data.name ?? ''),
    stamina: {
      label: String(staminaObj.label || rule.label),
      current,
      max,
      recoverySecPerPt: rule.recoverySecPerPt,
      fullAtIso: nteBuildFullAtIso(nowMs, recoveryTs, current, max, rule.recoverySecPerPt),
    },
    dailies: {
      label: String(data.dailies?.label || '日常任务'),
      current: Math.max(0, nteParseOptionalNumber(data.dailies?.current) ?? 0),
      max: Math.max(0, nteParseOptionalNumber(data.dailies?.max ?? data.dailies?.total) ?? 0),
      claimed: Boolean(data.dailies?.claimed),
    },
    extras: Array.isArray(data.extras)
      ? data.extras
          .filter((item) => item && typeof item === 'object' && item.label)
          .map((item) => ({
            label: String(item.label),
            valueText: String(item.valueText ?? ''),
            status: String(item.status || 'ok'),
          }))
      : [],
    fetchedAt: new Date(nowMs).toISOString(),
    source: 'api',
  };

  if (data.weeklyBosses && typeof data.weeklyBosses === 'object') {
    const wMax = nteParseOptionalNumber(data.weeklyBosses.max ?? data.weeklyBosses.total);
    const wRem = nteParseOptionalNumber(data.weeklyBosses.remaining);
    if (wMax !== null && wMax > 0 && wRem !== null) {
      note.weeklyBosses = {
        label: String(data.weeklyBosses.label || '周常挑战'),
        remaining: Math.max(0, wRem),
        max: wMax,
      };
    }
  }

  return note;
}

export function createNteAdapter(opts = {}) {
  const clock = typeof opts.clock === 'function' ? opts.clock : () => Date.now();
  const random = typeof opts.random === 'function' ? opts.random : Math.random;
  const defaultSleep =
    typeof opts.sleep === 'function'
      ? opts.sleep
      : (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const delayRange = Array.isArray(opts.delayRange)
    ? opts.delayRange
    : NTE_DEFAULT_DELAY_RANGE;
  const rawMaxReq = Number(opts.maxRequestsPerRun);
  const maxRequestsPerRun =
    Number.isFinite(rawMaxReq) && rawMaxReq >= 1
      ? Math.min(NTE_MAX_REQUESTS_CEILING, Math.floor(rawMaxReq))
      : NTE_DEFAULT_MAX_REQUESTS;
  const endpoints = {
    ...NTE_ENDPOINTS,
    ...(opts.endpoints && typeof opts.endpoints === 'object' ? opts.endpoints : {}),
  };

  async function requestWithVault(bridge, account, vaultObj, { url, method = 'GET', bodyObj = null }) {
    const { headers, secrets } = nteBuildAuthHeaders(vaultObj, url);
    const isGet = method.toUpperCase() === 'GET';
    const body =
      isGet || bodyObj === null
        ? undefined
        : typeof bodyObj === 'string'
          ? bodyObj
          : JSON.stringify(bodyObj);
    if (body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json; charset=UTF-8';
    }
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
      return { res, payload: nteParseJson(res), networkError: null, secrets };
    } catch (err) {
      if (err?.name === 'HostNotAllowedError') {
        throw err;
      }
      return { res: null, payload: null, networkError: err, secrets };
    }
  }

  function missingAuthResult(extra = {}) {
    return {
      ...loginFailure('local'),
      adapterId: NTE_ADAPTER_ID,
      message: 'missing NTE credentials',
      ...extra,
    };
  }

  function degradedResult(message = 'NTE service degraded', extra = {}) {
    return {
      status: RUN_STATUS.DEGRADED_WEBVIEW,
      adapterId: NTE_ADAPTER_ID,
      portalUrl: NTE_PORTAL_URL,
      message,
      ...extra,
    };
  }

  async function loginByQrOrWebView(bridge, account) {
    const openAuth = bridge?.interactiveWebView?.openAuth;
    if (typeof openAuth !== 'function') {
      return degradedResult('interactiveWebView unavailable');
    }

    const result = await openAuth({
      adapterId: NTE_ADAPTER_ID,
      accountId: account.accountId,
      url: NTE_LOGIN_URL,
    });

    if (!result?.completed) {
      return {
        status: RUN_STATUS.NEEDS_LOGIN,
        adapterId: NTE_ADAPTER_ID,
        completed: false,
        loginUrl: NTE_LOGIN_URL,
      };
    }

    const existingObj = nteReadVaultRecord(bridge, account.accountId) ?? {};
    const toSave = {};
    if (typeof result.token === 'string' && result.token.trim()) toSave.token = result.token.trim();
    if (typeof result.tjdToken === 'string' && result.tjdToken.trim()) {
      toSave.tjdToken = result.tjdToken.trim();
    }
    if (typeof result.TJD_TOKEN === 'string' && result.TJD_TOKEN.trim()) {
      toSave.TJD_TOKEN = result.TJD_TOKEN.trim();
    }
    if (typeof result.refreshToken === 'string' && result.refreshToken.trim()) {
      toSave.refreshToken = result.refreshToken.trim();
    }
    if (typeof result.nte_token === 'string' && result.nte_token.trim()) {
      toSave.nte_token = result.nte_token.trim();
    }
    if (typeof result.authorization === 'string' && result.authorization.trim()) {
      toSave.authorization = result.authorization.trim();
    }
    if (nteSerializeCookieSource(result.cookies).length > 0) {
      toSave.cookies = result.cookies;
    }
    if (
      result.cookiesByHost &&
      typeof result.cookiesByHost === 'object' &&
      !Array.isArray(result.cookiesByHost)
    ) {
      const cleanedHostMap = {};
      for (const [host, val] of Object.entries(result.cookiesByHost)) {
        if (nteSerializeCookieSource(val).length > 0) {
          cleanedHostMap[host] = val;
        }
      }
      if (Object.keys(cleanedHostMap).length > 0) {
        toSave.cookiesByHost = cleanedHostMap;
      }
    }
    if (nteHasNonEmptyValue(result.localStorage)) {
      toSave.localStorage = result.localStorage;
    }
    if (nteHasNonEmptyValue(result.capturedTokens)) {
      toSave.capturedTokens = result.capturedTokens;
    }

    const merged = { ...existingObj, ...toSave };
    if (!nteHasUsableAuth(merged)) {
      return {
        status: RUN_STATUS.NEEDS_LOGIN,
        adapterId: NTE_ADAPTER_ID,
        completed: false,
        loginUrl: NTE_LOGIN_URL,
      };
    }

    if (Object.keys(toSave).length > 0 && typeof bridge?.vault?.set === 'function') {
      bridge.vault.set(NTE_ADAPTER_ID, account.accountId, merged);
    }

    return {
      status: RUN_STATUS.SUCCESS,
      adapterId: NTE_ADAPTER_ID,
      completed: true,
    };
  }

  async function inspectAccount(bridge, account) {
    const vaultObj = nteReadVaultRecord(bridge, account.accountId);
    if (!nteHasUsableAuth(vaultObj)) {
      return missingAuthResult({ roles: [] });
    }

    const { res, payload, networkError, secrets } = await requestWithVault(
      bridge,
      account,
      vaultObj,
      { url: endpoints.roles, method: 'GET' },
    );

    if (networkError) {
      return degradedResult(nteRedactSecrets(networkError.message || 'NTE roles network error', secrets), { roles: [] });
    }
    const risk = nteDetectRisk(res, payload, NTE_PORTAL_URL, secrets);
    if (risk) return { ...risk, roles: [] };
    if (nteIsAuthExpired(res, payload)) {
      return {
        ...loginFailure('roles', res, payload),
        adapterId: NTE_ADAPTER_ID,
        roles: [],
        message: nteRedactSecrets(payload?.msg || payload?.message || 'NTE session expired', secrets),
      };
    }
    if (nteIsServerOrDriftError(res, payload, null)) {
      return degradedResult('NTE roles endpoint unavailable', { roles: [] });
    }
    if (!nteIsSuccessCode(payload)) {
      return {
        status: RUN_STATUS.FAILED,
        adapterId: NTE_ADAPTER_ID,
        roles: [],
        code: nteParseOptionalNumber(payload?.code),
        message: nteRedactSecrets(payload?.msg || payload?.message || 'NTE roles failed', secrets),
      };
    }

    return {
      status: RUN_STATUS.SUCCESS,
      adapterId: NTE_ADAPTER_ID,
      roles: nteNormalizeRoles(payload),
    };
  }

  async function runGameCheckins(bridge, account) {
    const vaultObj = nteReadVaultRecord(bridge, account.accountId);
    if (!nteHasUsableAuth(vaultObj)) {
      return missingAuthResult();
    }

    const { res, payload, networkError, secrets } = await requestWithVault(
      bridge,
      account,
      vaultObj,
      {
        url: endpoints.sign,
        method: 'POST',
        bodyObj: { gameId: 'nte' },
      },
    );

    if (networkError) {
      return degradedResult(nteRedactSecrets(networkError.message || 'NTE check-in network error', secrets));
    }
    const risk = nteDetectRisk(res, payload, NTE_PORTAL_URL, secrets);
    if (risk) return risk;
    if (nteIsAuthExpired(res, payload)) {
      return {
        ...loginFailure('game', res, payload),
        adapterId: NTE_ADAPTER_ID,
        message: nteRedactSecrets(payload?.msg || payload?.message || 'NTE session expired', secrets),
      };
    }
    if (nteIsServerOrDriftError(res, payload, null)) {
      return degradedResult('NTE check-in service degraded', {
        httpStatus: Number.isFinite(Number(res?.status)) ? Number(res.status) : null,
      });
    }
    if (nteIsAlreadySigned(payload)) {
      return { status: RUN_STATUS.ALREADY_DONE, adapterId: NTE_ADAPTER_ID };
    }
    if (nteIsSuccessCode(payload)) {
      return { status: RUN_STATUS.SUCCESS, adapterId: NTE_ADAPTER_ID };
    }
    return {
      status: RUN_STATUS.FAILED,
      adapterId: NTE_ADAPTER_ID,
      code: nteParseOptionalNumber(payload?.code),
      message: nteRedactSecrets(payload?.msg || payload?.message || 'NTE check-in failed', secrets),
    };
  }

  async function runForumTasks(bridge, account, ctx = {}) {
    const vaultObj = nteReadVaultRecord(bridge, account.accountId);
    if (!nteHasUsableAuth(vaultObj)) {
      return missingAuthResult();
    }

    const sleepFn = typeof ctx?.sleep === 'function' ? ctx.sleep : defaultSleep;
    let requestsUsed = 1;
    const listRes = await requestWithVault(bridge, account, vaultObj, {
      url: endpoints.forumTasks,
      method: 'GET',
    });

    if (listRes.networkError) {
      return degradedResult(
        nteRedactSecrets(listRes.networkError.message || 'NTE forum network error', listRes.secrets),
        { requestsUsed, cappedByBudget: false, completed: { tasks: 0 }, results: [] },
      );
    }
    const listRisk = nteDetectRisk(listRes.res, listRes.payload, NTE_PORTAL_URL, listRes.secrets);
    if (listRisk) {
      return { ...listRisk, requestsUsed, cappedByBudget: false, completed: { tasks: 0 }, results: [] };
    }
    if (nteIsAuthExpired(listRes.res, listRes.payload)) {
      return {
        ...loginFailure('forum', listRes.res, listRes.payload),
        adapterId: NTE_ADAPTER_ID,
        requestsUsed,
        cappedByBudget: false,
        completed: { tasks: 0 },
        results: [],
        message: nteRedactSecrets(
          listRes.payload?.msg || listRes.payload?.message || 'NTE session expired',
          listRes.secrets,
        ),
      };
    }
    if (nteIsServerOrDriftError(listRes.res, listRes.payload, null)) {
      return degradedResult('NTE forum endpoint unavailable', {
        requestsUsed,
        cappedByBudget: false,
        completed: { tasks: 0 },
        results: [],
      });
    }
    if (!nteIsSuccessCode(listRes.payload)) {
      return {
        status: RUN_STATUS.FAILED,
        adapterId: NTE_ADAPTER_ID,
        requestsUsed,
        cappedByBudget: false,
        completed: { tasks: 0 },
        results: [],
        message: nteRedactSecrets(
          listRes.payload?.msg || listRes.payload?.message || 'NTE forum task lookup failed',
          listRes.secrets,
        ),
      };
    }

    const rawData = listRes.payload?.data;
    const hasTaskList =
      Array.isArray(rawData?.tasks) || Array.isArray(rawData?.list) || Array.isArray(rawData);
    if (!hasTaskList) {
      if (nteIsAlreadySigned(listRes.payload)) {
        return {
          status: RUN_STATUS.ALREADY_DONE,
          adapterId: NTE_ADAPTER_ID,
          requestsUsed,
          cappedByBudget: false,
          completed: { tasks: 1 },
          results: [{ taskId: 'forum-signin', status: RUN_STATUS.ALREADY_DONE }],
        };
      }
      return {
        status: RUN_STATUS.SUCCESS,
        adapterId: NTE_ADAPTER_ID,
        requestsUsed,
        cappedByBudget: false,
        completed: { tasks: 1 },
        results: [{ taskId: 'forum-signin', status: RUN_STATUS.SUCCESS }],
      };
    }

    const tasks = Array.isArray(rawData?.tasks)
      ? rawData.tasks
      : Array.isArray(rawData?.list)
        ? rawData.list
        : rawData;

    const completed = { tasks: 0 };
    const results = [];
    let hasDegraded = false;
    let hasFailed = false;
    let hasSuccess = false;
    let hasAlreadyDone = false;
    let cappedByBudget = false;
    let didAction = false;

    for (const task of tasks) {
      if (!task || typeof task !== 'object') continue;
      if (task.completed === true || task.done === true || task.status === 'done') {
        hasAlreadyDone = true;
        results.push({ taskId: String(task.id ?? ''), status: RUN_STATUS.ALREADY_DONE });
        continue;
      }
      if (requestsUsed >= maxRequestsPerRun) {
        cappedByBudget = true;
        break;
      }
      if (didAction) {
        await sleepFn(nteResolveDelayMs(delayRange, random));
      }
      didAction = true;
      requestsUsed += 1;

      const taskRes = await requestWithVault(bridge, account, vaultObj, {
        url: endpoints.forumTaskSign,
        method: 'POST',
        bodyObj: { taskId: task.id, gameId: 'nte' },
      });

      if (taskRes.networkError) {
        hasDegraded = true;
        results.push({ taskId: String(task.id ?? ''), status: RUN_STATUS.DEGRADED_WEBVIEW });
        continue;
      }
      const risk = nteDetectRisk(taskRes.res, taskRes.payload, NTE_PORTAL_URL, taskRes.secrets);
      if (risk) {
        return { ...risk, requestsUsed, cappedByBudget, completed, results };
      }
      if (nteIsAuthExpired(taskRes.res, taskRes.payload)) {
        return {
          ...loginFailure('forum', taskRes.res, taskRes.payload),
          adapterId: NTE_ADAPTER_ID,
          requestsUsed,
          cappedByBudget,
          completed,
          results,
          message: nteRedactSecrets(
            taskRes.payload?.msg || taskRes.payload?.message || 'NTE session expired',
            taskRes.secrets,
          ),
        };
      }
      if (nteIsServerOrDriftError(taskRes.res, taskRes.payload, null)) {
        hasDegraded = true;
        results.push({ taskId: String(task.id ?? ''), status: RUN_STATUS.DEGRADED_WEBVIEW });
        continue;
      }
      if (nteIsAlreadySigned(taskRes.payload)) {
        completed.tasks += 1;
        hasAlreadyDone = true;
        results.push({ taskId: String(task.id ?? ''), status: RUN_STATUS.ALREADY_DONE });
      } else if (nteIsSuccessCode(taskRes.payload)) {
        completed.tasks += 1;
        hasSuccess = true;
        results.push({ taskId: String(task.id ?? ''), status: RUN_STATUS.SUCCESS });
      } else {
        hasFailed = true;
        results.push({
          taskId: String(task.id ?? ''),
          status: RUN_STATUS.FAILED,
          code: nteParseOptionalNumber(taskRes.payload?.code),
        });
      }
    }

    const totalCompleted = completed.tasks;
    const finalStatus =
      cappedByBudget && totalCompleted === 0 && !hasDegraded
        ? RUN_STATUS.FAILED
        : hasFailed
          ? RUN_STATUS.FAILED
          : hasDegraded
            ? RUN_STATUS.DEGRADED_WEBVIEW
            : hasSuccess
              ? RUN_STATUS.SUCCESS
              : hasAlreadyDone || tasks.length === 0
                ? RUN_STATUS.ALREADY_DONE
                : RUN_STATUS.FAILED;

    return {
      status: finalStatus,
      adapterId: NTE_ADAPTER_ID,
      requestsUsed,
      cappedByBudget,
      completed,
      results,
      ...(hasDegraded ? { portalUrl: NTE_PORTAL_URL } : {}),
    };
  }

  async function fetchDailyNotes(bridge, account) {
    const vaultObj = nteReadVaultRecord(bridge, account.accountId);
    if (!nteHasUsableAuth(vaultObj)) {
      return missingAuthResult({ notes: [] });
    }

    const { res, payload, networkError, secrets } = await requestWithVault(
      bridge,
      account,
      vaultObj,
      { url: endpoints.dailyNote, method: 'GET' },
    );

    if (networkError) {
      return degradedResult(
        nteRedactSecrets(networkError.message || 'NTE daily-note network error', secrets),
        { notes: [] },
      );
    }
    const risk = nteDetectRisk(res, payload, NTE_PORTAL_URL, secrets);
    if (risk) return { ...risk, notes: [] };
    if (nteIsAuthExpired(res, payload)) {
      return {
        status: RUN_STATUS.NEEDS_LOGIN,
        adapterId: NTE_ADAPTER_ID,
        notes: [],
        message: nteRedactSecrets(payload?.msg || payload?.message || 'NTE session expired', secrets),
      };
    }
    if (nteIsServerOrDriftError(res, payload, null) || !nteIsSuccessCode(payload)) {
      return degradedResult('NTE daily-note unavailable', { notes: [] });
    }

    const note = nteNormalizeDailyNote(account.accountId, payload?.data, clock());
    if (!note) {
      return degradedResult('NTE daily-note schema drift', { notes: [] });
    }

    return {
      status: RUN_STATUS.SUCCESS,
      adapterId: NTE_ADAPTER_ID,
      notes: [note],
    };
  }

  return Object.freeze({
    id: NTE_ADAPTER_ID,
    region: 'cn',
    nameZh: '塔吉多',
    supportedGames: Object.freeze(['nte']),
    mode: ADAPTER_MODES.API_WITH_WEBVIEW_FALLBACK,
    allowedHosts: NTE_ALLOWED_HOSTS,
    loginUrl: NTE_LOGIN_URL,
    checkinPortalUrl: NTE_PORTAL_URL,
    endpoints: Object.freeze(endpoints),
    loginByQrOrWebView,
    inspectAccount,
    runGameCheckins,
    runForumTasks,
    fetchDailyNotes,
  });
}
