import { DEFAULT_STAMINA_RULES } from '../daily-note.mjs';
import { ADAPTER_MODES, RUN_STATUS, loginFailure } from '../types.mjs';
import {
  MIYOUSHE_APP_VERSION,
  MIYOUSHE_SALTS,
  createMiyousheDs2Header,
  createMiyousheDsHeader,
} from './miyoushe-ds.mjs';

const MIYOUSHE_ADAPTER_ID = 'miyoushe';
const MIYOUSHE_ALLOWED_HOSTS = Object.freeze([
  'api-takumi.mihoyo.com',
  'api-takumi-record.mihoyo.com',
  'bbs-api.miyoushe.com',
  'passport-api.mihoyo.com',
  'act.mihoyo.com',
  'www.miyoushe.com',
  'user.mihoyo.com',
  'account.mihoyo.com',
  'bbs.mihoyo.com',
]);
const MIYOUSHE_LOGIN_URL = 'https://user.mihoyo.com/#/login';
const MIYOUSHE_CHECKIN_PORTAL_URL = 'https://act.mihoyo.com/bbs/event/signin/hk4e/index.html';
const MIYOUSHE_DEFAULT_DELAY_RANGE = Object.freeze([1200, 3200]);
const MIYOUSHE_MAX_REQUESTS_CEILING = 20;
const MIYOUSHE_DEFAULT_FORUM_ID = 26;
const MIYOUSHE_DEFAULT_BOARD_GIDS = Object.freeze(['2']);
const MIYOUSHE_BILIBILI_REGIONS = new Set(['cn_qd01', 'prod_qd_cn']);

const MIYOUSHE_GAMES = Object.freeze({
  genshin: Object.freeze({
    gameId: 'genshin',
    gameBiz: 'hk4e_cn',
    actId: 'e202311201442471',
    signGame: 'hk4e',
    gids: '2',
    dailyNoteUrl: 'https://api-takumi-record.mihoyo.com/game_record/app/genshin/api/dailyNote',
  }),
  hsr: Object.freeze({
    gameId: 'hsr',
    gameBiz: 'hkrpg_cn',
    actId: 'e202304121516551',
    signGame: 'hkrpg',
    gids: '6',
    dailyNoteUrl: 'https://api-takumi-record.mihoyo.com/game_record/app/hkrpg/api/note',
  }),
});

const MIYOUSHE_ENDPOINTS = Object.freeze({
  roles: 'https://api-takumi.mihoyo.com/binding/api/getUserGameRolesByCookie',
  signInfo: 'https://api-takumi.mihoyo.com/event/luna/info',
  sign: 'https://api-takumi.mihoyo.com/event/luna/sign',
  forumMissions: 'https://bbs-api.miyoushe.com/apihub/wapi/getUserMissionsState',
  forumSignIn: 'https://bbs-api.miyoushe.com/apihub/app/api/signIn',
  forumPostList: 'https://bbs-api.miyoushe.com/post/wapi/getForumPostList',
  forumPostFull: 'https://bbs-api.miyoushe.com/post/wapi/getPostFull',
  forumUpvote: 'https://bbs-api.miyoushe.com/apihub/sapi/upvotePost',
  forumShare: 'https://bbs-api.miyoushe.com/apihub/api/getShareConf',
});

const MIYOUSHE_MISSION_IDS = Object.freeze({
  sign: 58,
  read: 59,
  like: 60,
  share: 61,
});

const MIYOUSHE_COOKIE_KEY_FIELDS = Object.freeze([
  'stoken',
  'stoken_v2',
  'cookie_token',
  'cookie_token_v2',
  'ltoken',
  'ltoken_v2',
  'ltuid',
  'ltuid_v2',
  'stuid',
  'account_id',
  'account_id_v2',
  'mid',
  'account_mid_v2',
  'ltmid_v2',
]);

const MIYOUSHE_GAME_COOKIE_KEYS = Object.freeze([
  'account_id',
  'account_id_v2',
  'account_mid_v2',
  'cookie_token',
  'cookie_token_v2',
  'ltuid',
  'ltuid_v2',
  'ltmid_v2',
  'ltoken',
  'ltoken_v2',
]);

const MIYOUSHE_SECRET_FORUM_KEYS = new Set(['stoken', 'stoken_v2', 'stuid']);

function miyousheParseCookieSource(source, target) {
  if (!source) return;
  if (typeof source === 'string') {
    for (const part of source.split(';')) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const key = part.slice(0, idx).trim();
      const value = part.slice(idx + 1).trim();
      if (key && value) {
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
        if (key && value) {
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
        if (k && value) {
          target[k] = value;
        }
      }
    }
  }
}

function miyousheReadCredentials(bridge, accountId) {
  if (typeof bridge?.vault?.get !== 'function') {
    return null;
  }
  const raw = bridge.vault.get(MIYOUSHE_ADAPTER_ID, accountId);
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const jar = {};
  miyousheParseCookieSource(raw.localStorage, jar);
  miyousheParseCookieSource(raw.capturedTokens, jar);
  miyousheParseCookieSource(raw.cookie, jar);
  miyousheParseCookieSource(raw.cookies, jar);
  if (raw.cookiesByHost && typeof raw.cookiesByHost === 'object') {
    for (const hostCookies of Object.values(raw.cookiesByHost)) {
      miyousheParseCookieSource(hostCookies, jar);
    }
  }

  for (const field of MIYOUSHE_COOKIE_KEY_FIELDS) {
    if (raw[field] !== undefined && raw[field] !== null && String(raw[field]).trim() !== '') {
      jar[field] = String(raw[field]).trim();
    }
  }

  const hasGameCreds = Boolean(
    jar.cookie_token || jar.cookie_token_v2 || jar.ltoken || jar.ltoken_v2,
  );
  const hasForumCreds = Boolean(jar.stoken || jar.stoken_v2);
  if (!hasGameCreds && !hasForumCreds) {
    return null;
  }

  return { jar, hasGameCreds, hasForumCreds };
}

function miyousheBuildCookieString(entries) {
  return Object.entries(entries)
    .filter(([, value]) => value !== undefined && value !== null && String(value) !== '')
    .map(([key, value]) => `${key}=${value}`)
    .join('; ');
}

function miyousheBuildGameCookie(jar) {
  const out = {};
  for (const key of MIYOUSHE_GAME_COOKIE_KEYS) {
    if (jar[key]) {
      out[key] = jar[key];
    }
  }
  for (const [key, value] of Object.entries(jar)) {
    if (!MIYOUSHE_SECRET_FORUM_KEYS.has(key) && !(key in out) && value) {
      out[key] = value;
    }
  }
  if (!out.account_id && (jar.ltuid || jar.stuid)) {
    out.account_id = jar.ltuid || jar.stuid;
  }
  return miyousheBuildCookieString(out);
}

function miyousheBuildForumCookie(jar) {
  const out = {};
  if (jar.stoken) {
    out.stoken = jar.stoken;
  }
  if (jar.stoken_v2) {
    out.stoken_v2 = jar.stoken_v2;
    if (!out.stoken) {
      out.stoken = jar.stoken_v2;
    }
  }
  const uid = jar.stuid || jar.ltuid || jar.account_id || jar.ltuid_v2 || jar.account_id_v2;
  if (uid) {
    out.stuid = jar.stuid || uid;
  }
  if (jar.ltuid) {
    out.ltuid = jar.ltuid;
  }
  if (jar.ltuid_v2) {
    out.ltuid_v2 = jar.ltuid_v2;
  }
  const mid = jar.mid || jar.account_mid_v2 || jar.ltmid_v2;
  if (mid) {
    out.mid = mid;
  }
  return miyousheBuildCookieString(out);
}

function miyousheParseJson(res) {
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
  if (typeof res.retcode === 'number') return res;
  return null;
}

function miyousheDetectRisk(payload, fallbackVerifyUrl = MIYOUSHE_LOGIN_URL) {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const data = payload.data && typeof payload.data === 'object' ? payload.data : {};
  const retcode = Number(payload.retcode);
  const riskCode = data.risk_code ?? payload.risk_code;
  const gt = typeof data.gt === 'string' ? data.gt : typeof payload.gt === 'string' ? payload.gt : '';
  const isRiskFlag = data.is_risk === true || payload.is_risk === true;
  const isRiskRetcode = retcode === 1034 || retcode === 5003 || retcode === 10035;
  const isRiskCode =
    riskCode !== undefined && riskCode !== null && riskCode !== '' && Number(riskCode) !== 0;

  if (isRiskRetcode || isRiskFlag || gt.trim().length > 0 || isRiskCode) {
    return {
      status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
      adapterId: MIYOUSHE_ADAPTER_ID,
      humanVerifyUrl: fallbackVerifyUrl,
      retcode: Number.isFinite(retcode) ? retcode : null,
      riskCode: isRiskCode ? Number(riskCode) : 0,
      gt: gt || null,
      message: payload.message || 'risk verification required',
    };
  }
  return null;
}

function miyousheIsAuthExpired(payload, res) {
  if (Number(res?.status) === 401) return true;
  const retcode = Number(payload?.retcode);
  return retcode === -100 || retcode === 10001 || retcode === -10001;
}

function miyousheRegionToChannel(region) {
  return MIYOUSHE_BILIBILI_REGIONS.has(String(region || '').trim()) ? 'bilibili' : 'official';
}

function miyousheResolveDelayMs(delayRange, random) {
  const rawMin = Number(delayRange?.[0] ?? MIYOUSHE_DEFAULT_DELAY_RANGE[0]);
  const rawMax = Number(delayRange?.[1] ?? MIYOUSHE_DEFAULT_DELAY_RANGE[1]);
  const min = Number.isFinite(rawMin) ? Math.max(0, rawMin) : 0;
  const max = Number.isFinite(rawMax) ? Math.max(min, rawMax) : min;
  if (max <= min) return Math.round(min);
  const r = Math.max(0, Math.min(1, Number(random())));
  return Math.round(min + r * (max - min));
}

function miyousheBuildIsoFromSec(nowMs, secValue, current, max, recoverySecPerPt) {
  if (secValue !== undefined && secValue !== null && secValue !== '') {
    const parsedSec = Number(secValue);
    if (Number.isFinite(parsedSec)) {
      if (parsedSec <= 0) return null;
      return new Date(nowMs + Math.round(parsedSec) * 1000).toISOString();
    }
  }
  const remainingPts = Math.max(0, max - current);
  if (remainingPts === 0) return null;
  return new Date(nowMs + remainingPts * recoverySecPerPt * 1000).toISOString();
}

function miyousheNormalizeGenshinNote(accountId, role, data, nowMs) {
  const rule = DEFAULT_STAMINA_RULES.genshin;
  const current = Number(data?.current_resin ?? 0);
  const max = Number(data?.max_resin ?? rule.max) || rule.max;
  const homeCurrent = Number(data?.current_home_coin ?? 0);
  const homeMax = Number(data?.max_home_coin ?? 0);
  const expCurrent = Number(data?.current_expedition_num ?? 0);
  const expMax = Number(data?.max_expedition_num ?? 0);
  const finishedExp = Array.isArray(data?.expeditions)
    ? data.expeditions.filter((e) => String(e?.status || '').toLowerCase() === 'finished').length
    : 0;

  const extras = [];
  if (homeMax > 0 || data?.current_home_coin !== undefined) {
    extras.push({
      label: '洞天宝钱',
      valueText: `${homeCurrent}/${homeMax}`,
      status: homeMax > 0 && homeCurrent >= homeMax ? 'warn' : 'ok',
    });
  }
  if (expMax > 0 || data?.current_expedition_num !== undefined) {
    extras.push({
      label: '探索派遣',
      valueText: finishedExp > 0 ? `${expCurrent}/${expMax} (可领${finishedExp})` : `${expCurrent}/${expMax}`,
      status: finishedExp > 0 ? 'done' : 'ok',
    });
  }

  return {
    accountId,
    gameId: 'genshin',
    uid: String(role.uid),
    nickname: String(role.nickname ?? ''),
    stamina: {
      label: rule.label,
      current,
      max,
      recoverySecPerPt: rule.recoverySecPerPt,
      fullAtIso: miyousheBuildIsoFromSec(
        nowMs,
        data?.resin_recovery_time,
        current,
        max,
        rule.recoverySecPerPt,
      ),
    },
    dailies: {
      label: '每日委托',
      current: Number(data?.finished_task_num ?? 0),
      max: Number(data?.total_task_num ?? 4),
      claimed: Boolean(data?.is_extra_task_reward_received),
    },
    weeklyBosses: {
      label: '周本减半',
      remaining: Number(data?.remain_resin_discount_num ?? 0),
      max: Number(data?.resin_discount_num_limit ?? 3),
    },
    extras,
    fetchedAt: new Date(nowMs).toISOString(),
    source: 'api',
  };
}

function miyousheNormalizeHsrNote(accountId, role, data, nowMs) {
  const rule = DEFAULT_STAMINA_RULES.hsr;
  const current = Number(data?.current_stamina ?? 0);
  const max = Number(data?.max_stamina ?? rule.max) || rule.max;
  const reserveCurrent = Number(data?.current_reserve_stamina ?? 0);
  const reserveMax = 2400;
  const rogueCurrent = Number(data?.current_rogue_score ?? 0);
  const rogueMax = Number(data?.max_rogue_score ?? 0);
  const trainCurrent = Number(data?.current_train_score ?? 0);
  const trainMax = Number(data?.max_train_score ?? 500);

  const stamina = {
    label: rule.label,
    current,
    max,
    recoverySecPerPt: rule.recoverySecPerPt,
    fullAtIso: miyousheBuildIsoFromSec(
      nowMs,
      data?.stamina_recover_time,
      current,
      max,
      rule.recoverySecPerPt,
    ),
    reserve: {
      label: '后备开拓力',
      current: reserveCurrent,
      max: reserveMax,
    },
  };

  const extras = [
    {
      label: '后备开拓力',
      valueText: `${reserveCurrent}/${reserveMax}`,
      status: data?.is_reserve_stamina_full ? 'warn' : 'ok',
    },
  ];
  if (rogueMax > 0 || data?.current_rogue_score !== undefined) {
    extras.push({
      label: '模拟宇宙',
      valueText: `${rogueCurrent}/${rogueMax}`,
      status: rogueMax > 0 && rogueCurrent >= rogueMax ? 'done' : 'ok',
    });
  }

  return {
    accountId,
    gameId: 'hsr',
    uid: String(role.uid),
    nickname: String(role.nickname ?? ''),
    stamina,
    dailies: {
      label: '每日实训',
      current: trainCurrent,
      max: trainMax,
      claimed: trainMax > 0 && trainCurrent >= trainMax,
    },
    weeklyBosses: {
      label: '历战余响',
      remaining: Number(data?.weekly_cocoon_cnt ?? 0),
      max: Number(data?.weekly_cocoon_limit ?? 3),
    },
    extras,
    fetchedAt: new Date(nowMs).toISOString(),
    source: 'api',
  };
}

function miyousheParseMissionQuotas(data) {
  const defaults = { sign: 1, read: 3, like: 5, share: 1 };
  const states = Array.isArray(data?.states) ? data.states : [];
  if (states.length === 0) {
    return { remaining: defaults, allDone: false };
  }

  const byId = new Map();
  for (const state of states) {
    const id = Number(state?.mission_id);
    if (Number.isFinite(id)) {
      byId.set(id, state);
    }
  }

  const calcRemaining = (missionId, fallbackTotal) => {
    const entry = byId.get(missionId);
    if (!entry) return fallbackTotal;
    const total = Number(entry.total_times ?? fallbackTotal);
    const done = Number(entry.happened_times ?? 0);
    return Math.max(0, total - done);
  };

  const remaining = {
    sign: calcRemaining(MIYOUSHE_MISSION_IDS.sign, defaults.sign),
    read: calcRemaining(MIYOUSHE_MISSION_IDS.read, defaults.read),
    like: calcRemaining(MIYOUSHE_MISSION_IDS.like, defaults.like),
    share: calcRemaining(MIYOUSHE_MISSION_IDS.share, defaults.share),
  };

  const allDone =
    remaining.sign === 0 &&
    remaining.read === 0 &&
    remaining.like === 0 &&
    remaining.share === 0;

  return { remaining, allDone };
}

function miyousheTargetGames(account) {
  const enabled = Array.isArray(account?.enabledGames) && account.enabledGames.length > 0
    ? account.enabledGames
    : ['genshin', 'hsr'];
  return enabled.map((id) => MIYOUSHE_GAMES[id]).filter(Boolean);
}

function miyousheExtractRoles(game, payload) {
  const list = Array.isArray(payload?.data?.list) ? payload.data.list : [];
  return list
    .filter((item) => item && (item.game_uid || item.uid))
    .map((item) => ({
      gameId: game.gameId,
      gameBiz: item.game_biz || game.gameBiz,
      region: String(item.region || ''),
      channel: miyousheRegionToChannel(item.region),
      uid: String(item.game_uid ?? item.uid),
      nickname: String(item.nickname ?? ''),
      level: Number(item.level ?? 0),
    }));
}

export function createMiyousheAdapter(opts = {}) {
  const appVersion = opts.appVersion ?? MIYOUSHE_APP_VERSION;
  const salts = { ...MIYOUSHE_SALTS, ...(opts.salts ?? {}) };
  const clock = typeof opts.clock === 'function' ? opts.clock : () => Date.now();
  const random = typeof opts.random === 'function' ? opts.random : Math.random;
  const defaultSleep =
    typeof opts.sleep === 'function'
      ? opts.sleep
      : (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const delayRange = Array.isArray(opts.delayRange)
    ? opts.delayRange
    : MIYOUSHE_DEFAULT_DELAY_RANGE;
  const maxRequestsPerRun = Math.max(
    1,
    Math.min(MIYOUSHE_MAX_REQUESTS_CEILING, Number(opts.maxRequestsPerRun ?? MIYOUSHE_MAX_REQUESTS_CEILING)),
  );
  const forumId = Number(opts.forumId ?? MIYOUSHE_DEFAULT_FORUM_ID);
  const boardGids = Array.isArray(opts.boardGids) && opts.boardGids.length > 0
    ? opts.boardGids
    : MIYOUSHE_DEFAULT_BOARD_GIDS;
  const unlikeAfterLike = Boolean(opts.unlikeAfterLike);

  function gameHeaders(gameCookie, signGame, dsHeader) {
    const headers = {
      Accept: 'application/json, text/plain, */*',
      'Content-Type': 'application/json;charset=UTF-8',
      Cookie: gameCookie,
      'x-rpc-app_version': appVersion,
      'x-rpc-client_type': '5',
      DS: dsHeader,
    };
    if (signGame) {
      headers['x-rpc-signgame'] = signGame;
    }
    return headers;
  }

  function forumHeaders(forumCookie, dsHeader) {
    return {
      Accept: 'application/json, text/plain, */*',
      'Content-Type': 'application/json;charset=UTF-8',
      Cookie: forumCookie,
      'x-rpc-app_version': appVersion,
      'x-rpc-client_type': '2',
      DS: dsHeader,
    };
  }

  async function requestJson(bridge, account, { url, method = 'GET', headers, body }) {
    const req = {
      url,
      method,
      headers,
      accountId: account.accountId,
    };
    if (body !== undefined) {
      req.body = body;
    }
    const res = await bridge.http.request(req);
    return { res, payload: miyousheParseJson(res) };
  }

  async function fetchRolesForGames(bridge, account, gameCookie) {
    const games = miyousheTargetGames(account);
    const roles = [];
    const errors = [];
    for (const game of games) {
      const url = `${MIYOUSHE_ENDPOINTS.roles}?game_biz=${encodeURIComponent(game.gameBiz)}`;
      const ds = createMiyousheDsHeader({
        salt: salts.LK2,
        timestampSec: Math.floor(clock() / 1000),
        random,
      });
      const { res, payload } = await requestJson(bridge, account, {
        url,
        method: 'GET',
        headers: gameHeaders(gameCookie, game.signGame, ds),
      });
      const risk = miyousheDetectRisk(payload, MIYOUSHE_CHECKIN_PORTAL_URL);
      if (risk) {
        return { errorResult: risk, roles, errors };
      }
      if (miyousheIsAuthExpired(payload, res)) {
        return {
          errorResult: {
            ...loginFailure('roles', res, payload),
            adapterId: MIYOUSHE_ADAPTER_ID,
            message: payload?.message || 'MiYouShe session expired',
          },
          roles,
          errors,
        };
      }
      if (String(payload?.retcode) === '0' && Array.isArray(payload?.data?.list)) {
        roles.push(...miyousheExtractRoles(game, payload));
      } else {
        errors.push({
          gameId: game.gameId,
          status: RUN_STATUS.FAILED,
          retcode: payload && Number.isFinite(Number(payload.retcode)) ? Number(payload.retcode) : null,
          message: payload?.message || 'role lookup failed',
        });
      }
    }
    return { errorResult: null, roles, errors };
  }

  async function loginByQrOrWebView(bridge, account) {
    const openAuth = bridge?.interactiveWebView?.openAuth;
    if (typeof openAuth !== 'function') {
      return {
        status: RUN_STATUS.DEGRADED_WEBVIEW,
        adapterId: MIYOUSHE_ADAPTER_ID,
        portalUrl: MIYOUSHE_LOGIN_URL,
      };
    }

    const result = await openAuth({
      adapterId: MIYOUSHE_ADAPTER_ID,
      accountId: account.accountId,
      url: MIYOUSHE_LOGIN_URL,
    });

    if (!result?.completed) {
      return {
        status: RUN_STATUS.NEEDS_LOGIN,
        adapterId: MIYOUSHE_ADAPTER_ID,
        completed: false,
        loginUrl: MIYOUSHE_LOGIN_URL,
      };
    }

    const captured = {};
    miyousheParseCookieSource(result.localStorage, captured);
    for (const values of Object.values(result.cookiesByHost ?? {})) {
      miyousheParseCookieSource(values, captured);
    }
    miyousheParseCookieSource(result.cookie, captured);
    miyousheParseCookieSource(result.cookies, captured);
    miyousheParseCookieSource(result.capturedTokens, captured);
    if (result.savedToVault !== true && !(captured.cookie_token || captured.cookie_token_v2 ||
        captured.ltoken || captured.ltoken_v2 || captured.stoken || captured.stoken_v2)) {
      return { status: RUN_STATUS.NEEDS_LOGIN, adapterId: MIYOUSHE_ADAPTER_ID, completed: false, loginUrl: MIYOUSHE_LOGIN_URL };
    }
    if (Object.keys(captured).length > 0 && typeof bridge?.vault?.set === 'function') {
      const existing =
        typeof bridge?.vault?.get === 'function'
          ? bridge.vault.get(MIYOUSHE_ADAPTER_ID, account.accountId)
          : null;
      const merged = {
        ...(existing && typeof existing === 'object' ? existing : {}),
        ...captured,
        ...(result.cookies !== undefined ? { cookies: result.cookies } : {}),
      };
      bridge.vault.set(MIYOUSHE_ADAPTER_ID, account.accountId, merged);
    }

    return {
      status: RUN_STATUS.SUCCESS,
      adapterId: MIYOUSHE_ADAPTER_ID,
      completed: true,
    };
  }

  async function inspectAccount(bridge, account) {
    const creds = miyousheReadCredentials(bridge, account.accountId);
    if (!creds || !creds.hasGameCreds) {
      return {
        ...loginFailure(creds?.hasForumCreds ? 'forumOnly' : 'local'),
        adapterId: MIYOUSHE_ADAPTER_ID,
        roles: [],
      };
    }
    const gameCookie = miyousheBuildGameCookie(creds.jar);
    const { errorResult, roles, errors } = await fetchRolesForGames(bridge, account, gameCookie);
    if (errorResult) {
      return { ...errorResult, roles };
    }
    if (roles.length === 0 && errors.length > 0) {
      return {
        status: RUN_STATUS.FAILED,
        adapterId: MIYOUSHE_ADAPTER_ID,
        roles,
        errors,
      };
    }
    return {
      status: RUN_STATUS.SUCCESS,
      adapterId: MIYOUSHE_ADAPTER_ID,
      roles,
    };
  }

  async function runGameCheckins(bridge, account) {
    const creds = miyousheReadCredentials(bridge, account.accountId);
    if (!creds || !creds.hasGameCreds) {
      return {
        ...loginFailure(creds?.hasForumCreds ? 'forumOnly' : 'local'),
        adapterId: MIYOUSHE_ADAPTER_ID,
        results: [],
      };
    }

    const gameCookie = miyousheBuildGameCookie(creds.jar);
    const { errorResult, roles, errors: roleErrors } = await fetchRolesForGames(bridge, account, gameCookie);
    if (errorResult) {
      return { ...errorResult, results: [] };
    }
    if (roles.length === 0) {
      if (roleErrors.length > 0) {
        return {
          status: RUN_STATUS.FAILED,
          adapterId: MIYOUSHE_ADAPTER_ID,
          results: [],
          errors: roleErrors,
        };
      }
      return {
        status: RUN_STATUS.FAILED,
        reason: 'NO_BOUND_ROLE',
        adapterId: MIYOUSHE_ADAPTER_ID,
        results: [],
      };
    }

    const results = [];
    for (const role of roles) {
      const game = MIYOUSHE_GAMES[role.gameId];
      if (!game) continue;
      const bodyStr = JSON.stringify({
        act_id: game.actId,
        region: role.region,
        uid: role.uid,
      });
      const ds = createMiyousheDsHeader({
        salt: salts.LK2,
        timestampSec: Math.floor(clock() / 1000),
        random,
      });
      const { res, payload } = await requestJson(bridge, account, {
        url: MIYOUSHE_ENDPOINTS.sign,
        method: 'POST',
        headers: gameHeaders(gameCookie, game.signGame, ds),
        body: bodyStr,
      });

      const risk = miyousheDetectRisk(payload, MIYOUSHE_CHECKIN_PORTAL_URL);
      if (risk) {
        return { ...risk, results };
      }
      if (miyousheIsAuthExpired(payload, res)) {
        return {
          ...loginFailure('game', res, payload),
          adapterId: MIYOUSHE_ADAPTER_ID,
          message: payload?.message || 'MiYouShe session expired',
          results,
        };
      }

      const retcode = Number(payload?.retcode ?? NaN);
      if (retcode === -5003) {
        results.push({
          gameId: role.gameId,
          region: role.region,
          channel: role.channel,
          uid: role.uid,
          status: RUN_STATUS.ALREADY_DONE,
        });
      } else if (retcode === 0) {
        results.push({
          gameId: role.gameId,
          region: role.region,
          channel: role.channel,
          uid: role.uid,
          status: RUN_STATUS.SUCCESS,
        });
      } else {
        results.push({
          gameId: role.gameId,
          region: role.region,
          channel: role.channel,
          uid: role.uid,
          status: RUN_STATUS.FAILED,
          retcode: Number.isFinite(retcode) ? retcode : null,
          message: payload?.message || 'check-in failed',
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
      adapterId: MIYOUSHE_ADAPTER_ID,
      results,
    };
  }

  async function runForumTasks(bridge, account, ctx = {}) {
    const creds = miyousheReadCredentials(bridge, account.accountId);
    if (!creds || !creds.hasForumCreds) {
      return {
        ...loginFailure('noForumAuth'),
        adapterId: MIYOUSHE_ADAPTER_ID,
        message: 'missing stoken for MiYouBi forum tasks',
      };
    }

    const sleepFn = typeof ctx?.sleep === 'function' ? ctx.sleep : defaultSleep;
    const forumCookie = miyousheBuildForumCookie(creds.jar);
    let requestsUsed = 0;
    let didAction = false;
    let cappedByBudget = false;
    const completed = { sign: 0, read: 0, like: 0, share: 0, unlike: 0 };

    const sendForum = async ({ url, method = 'GET', body }) => {
      if (requestsUsed >= maxRequestsPerRun) {
        cappedByBudget = true;
        return { capped: true, payload: null };
      }
      requestsUsed += 1;
      const ds = createMiyousheDsHeader({
        salt: salts.K2,
        timestampSec: Math.floor(clock() / 1000),
        random,
      });
      const { res, payload } = await requestJson(bridge, account, {
        url,
        method,
        headers: forumHeaders(forumCookie, ds),
        body,
      });
      return { capped: false, res, payload };
    };

    const paceAction = async () => {
      if (didAction) {
        await sleepFn(miyousheResolveDelayMs(delayRange, random));
      }
      didAction = true;
    };

    const checkImmediateStop = ({ res, payload }) => {
      const risk = miyousheDetectRisk(payload, MIYOUSHE_LOGIN_URL);
      if (risk) {
        return { ...risk, requestsUsed, completed };
      }
      if (miyousheIsAuthExpired(payload, res)) {
        return {
          ...loginFailure('forum', res, payload),
          adapterId: MIYOUSHE_ADAPTER_ID,
          message: payload?.message || 'MiYouShe stoken expired',
          requestsUsed,
          completed,
        };
      }
      return null;
    };

    // 1) Check remaining daily mission quotas first
    const missionsRes = await sendForum({
      url: `${MIYOUSHE_ENDPOINTS.forumMissions}?point_sn=myb`,
      method: 'GET',
    });
    if (missionsRes.capped) {
      return {
        status: RUN_STATUS.FAILED,
        adapterId: MIYOUSHE_ADAPTER_ID,
        cappedByBudget: true,
        requestsUsed,
        completed,
      };
    }
    const missionsStop = checkImmediateStop(missionsRes);
    if (missionsStop) return missionsStop;
    if (!missionsRes.payload || Number(missionsRes.payload.retcode) !== 0) {
      return {
        status: RUN_STATUS.FAILED,
        adapterId: MIYOUSHE_ADAPTER_ID,
        message: missionsRes.payload?.message || 'failed to fetch forum missions state',
        requestsUsed,
        completed,
      };
    }

    const { remaining, allDone } = miyousheParseMissionQuotas(missionsRes.payload?.data);
    if (allDone) {
      return {
        status: RUN_STATUS.ALREADY_DONE,
        adapterId: MIYOUSHE_ADAPTER_ID,
        requestsUsed,
        completed,
      };
    }

    // 2) Board sign
    if (remaining.sign > 0) {
      for (const gid of boardGids) {
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
          break;
        }
        await paceAction();
        const signRes = await sendForum({
          url: MIYOUSHE_ENDPOINTS.forumSignIn,
          method: 'POST',
          body: JSON.stringify({ gids: Number(gid) || gid }),
        });
        if (signRes.capped) break;
        const stop = checkImmediateStop(signRes);
        if (stop) return stop;
        const retcode = Number(signRes.payload?.retcode);
        if (retcode === 0 || retcode === 1008) {
          completed.sign += 1;
        }
      }
    }

    // 3) Fetch forum post list once if read/like/share still have quota
    const needPosts = remaining.read > 0 || remaining.like > 0 || remaining.share > 0;
    let postIds = [];
    if (needPosts && requestsUsed < maxRequestsPerRun) {
      const listRes = await sendForum({
        url: `${MIYOUSHE_ENDPOINTS.forumPostList}?forum_id=${forumId}&is_good=false&is_hot=false&page_size=20&sort_type=1`,
        method: 'GET',
      });
      if (!listRes.capped) {
        const stop = checkImmediateStop(listRes);
        if (stop) return stop;
        const list = Array.isArray(listRes.payload?.data?.list) ? listRes.payload.data.list : [];
        postIds = list
          .map((item) => item?.post?.post_id ?? item?.post_id)
          .filter((id) => id !== undefined && id !== null && String(id) !== '')
          .map((id) => String(id));
      }
    } else if (needPosts) {
      cappedByBudget = true;
    }

    // 4) Read up to remaining.read posts
    for (let i = 0; i < Math.min(remaining.read, postIds.length); i += 1) {
      if (requestsUsed >= maxRequestsPerRun) {
        cappedByBudget = true;
        break;
      }
      await paceAction();
      const readRes = await sendForum({
        url: `${MIYOUSHE_ENDPOINTS.forumPostFull}?post_id=${encodeURIComponent(postIds[i])}`,
        method: 'GET',
      });
      if (readRes.capped) break;
      const stop = checkImmediateStop(readRes);
      if (stop) return stop;
      if (Number(readRes.payload?.retcode) === 0) {
        completed.read += 1;
      }
    }

    // 5) Like up to remaining.like posts
    const likedIds = [];
    for (let i = 0; i < Math.min(remaining.like, postIds.length); i += 1) {
      if (requestsUsed >= maxRequestsPerRun) {
        cappedByBudget = true;
        break;
      }
      await paceAction();
      const likeRes = await sendForum({
        url: MIYOUSHE_ENDPOINTS.forumUpvote,
        method: 'POST',
        body: JSON.stringify({ post_id: postIds[i], is_cancel: false }),
      });
      if (likeRes.capped) break;
      const stop = checkImmediateStop(likeRes);
      if (stop) return stop;
      if (Number(likeRes.payload?.retcode) === 0) {
        completed.like += 1;
        likedIds.push(postIds[i]);
      }
    }

    if (unlikeAfterLike) {
      for (const postId of likedIds) {
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
          break;
        }
        await paceAction();
        const unlikeRes = await sendForum({
          url: MIYOUSHE_ENDPOINTS.forumUpvote,
          method: 'POST',
          body: JSON.stringify({ post_id: postId, is_cancel: true }),
        });
        if (unlikeRes.capped) break;
        const stop = checkImmediateStop(unlikeRes);
        if (stop) return stop;
        if (Number(unlikeRes.payload?.retcode) === 0) {
          completed.unlike += 1;
        }
      }
    }

    // 6) Share up to remaining.share posts
    for (let i = 0; i < Math.min(remaining.share, postIds.length); i += 1) {
      if (requestsUsed >= maxRequestsPerRun) {
        cappedByBudget = true;
        break;
      }
      await paceAction();
      const shareRes = await sendForum({
        url: `${MIYOUSHE_ENDPOINTS.forumShare}?entity_id=${encodeURIComponent(postIds[i])}&entity_type=1`,
        method: 'GET',
      });
      if (shareRes.capped) break;
      const stop = checkImmediateStop(shareRes);
      if (stop) return stop;
      if (Number(shareRes.payload?.retcode) === 0) {
        completed.share += 1;
      }
    }

    const totalCompleted =
      completed.sign + completed.read + completed.like + completed.share;
    return {
      status: totalCompleted > 0 ? RUN_STATUS.SUCCESS : RUN_STATUS.FAILED,
      adapterId: MIYOUSHE_ADAPTER_ID,
      requestsUsed,
      cappedByBudget,
      completed,
    };
  }

  async function fetchDailyNotes(bridge, account) {
    const creds = miyousheReadCredentials(bridge, account.accountId);
    if (!creds || !creds.hasGameCreds) {
      return {
        status: RUN_STATUS.NEEDS_LOGIN,
        adapterId: MIYOUSHE_ADAPTER_ID,
        notes: [],
      };
    }

    const gameCookie = miyousheBuildGameCookie(creds.jar);
    const { errorResult, roles, errors: roleErrors } = await fetchRolesForGames(bridge, account, gameCookie);
    if (errorResult) {
      return { ...errorResult, notes: [] };
    }

    const nowMs = clock();
    const notes = [];
    const errors = [...roleErrors];
    const riskGames = new Set();
    let riskHit = null;
    let authExpired = false;

    for (const role of roles) {
      if (riskGames.has(role.gameId)) continue;
      const game = MIYOUSHE_GAMES[role.gameId];
      if (!game) continue;
      const query = `role_id=${encodeURIComponent(role.uid)}&server=${encodeURIComponent(role.region)}`;
      const url = `${game.dailyNoteUrl}?${query}`;
      const ds2 = createMiyousheDs2Header({
        salt: salts['4X'],
        query,
        body: '',
        timestampSec: Math.floor(nowMs / 1000),
        random,
      });

      const { payload } = await requestJson(bridge, account, {
        url,
        method: 'GET',
        headers: gameHeaders(gameCookie, null, ds2),
      });

      const risk = miyousheDetectRisk(payload, MIYOUSHE_CHECKIN_PORTAL_URL);
      if (risk) {
        if (!riskHit) riskHit = risk;
        riskGames.add(role.gameId);
        errors.push({ gameId: role.gameId, uid: role.uid, status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION, retcode: risk.retcode });
        continue;
      }
      if (miyousheIsAuthExpired(payload)) {
        authExpired = true;
        errors.push({ gameId: role.gameId, uid: role.uid, status: RUN_STATUS.NEEDS_LOGIN, retcode: payload?.retcode ?? -100 });
        continue;
      }
      if (payload && Number(payload.retcode) === 0 && payload.data) {
        const note =
          role.gameId === 'genshin'
            ? miyousheNormalizeGenshinNote(account.accountId, role, payload.data, nowMs)
            : miyousheNormalizeHsrNote(account.accountId, role, payload.data, nowMs);
        notes.push(note);
      } else {
        errors.push({
          gameId: role.gameId,
          uid: role.uid,
          status: RUN_STATUS.FAILED,
          retcode: payload?.retcode ?? null,
          message: payload?.message || 'daily note failed',
        });
      }
    }

    if (riskHit) {
      return {
        ...riskHit,
        notes,
        errors,
      };
    }
    if (notes.length === 0 && authExpired) {
      return {
        status: RUN_STATUS.NEEDS_LOGIN,
        adapterId: MIYOUSHE_ADAPTER_ID,
        notes,
        errors,
      };
    }
    if (notes.length === 0 && errors.length > 0) {
      return {
        status: RUN_STATUS.FAILED,
        adapterId: MIYOUSHE_ADAPTER_ID,
        notes,
        errors,
      };
    }

    const result = {
      status: RUN_STATUS.SUCCESS,
      adapterId: MIYOUSHE_ADAPTER_ID,
      notes,
    };
    if (errors.length > 0) {
      result.errors = errors;
    }
    return result;
  }

  return Object.freeze({
    id: MIYOUSHE_ADAPTER_ID,
    region: 'cn',
    nameZh: '米游社',
    supportedGames: Object.freeze(['genshin', 'hsr']),
    mode: ADAPTER_MODES.API_WITH_WEBVIEW_FALLBACK,
    allowedHosts: MIYOUSHE_ALLOWED_HOSTS,
    loginUrl: MIYOUSHE_LOGIN_URL,
    checkinPortalUrl: MIYOUSHE_CHECKIN_PORTAL_URL,
    loginByQrOrWebView,
    inspectAccount,
    runGameCheckins,
    runForumTasks,
    fetchDailyNotes,
  });
}
