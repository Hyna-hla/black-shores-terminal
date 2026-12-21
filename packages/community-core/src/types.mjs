export const RUN_STATUS = Object.freeze({
  SUCCESS: 'SUCCESS',
  ALREADY_DONE: 'ALREADY_DONE',
  NEEDS_LOGIN: 'NEEDS_LOGIN',
  NEEDS_HUMAN_VERIFICATION: 'NEEDS_HUMAN_VERIFICATION',
  DEGRADED_WEBVIEW: 'DEGRADED_WEBVIEW',
  FAILED: 'FAILED',
});

export const CHANNELS = Object.freeze(['official', 'bilibili', 'global']);

// Never surface response text, headers, URLs or user data in login diagnostics.
export function loginFailure(stage, res, payload) {
  const http = Number(res?.status);
  const code = String(payload?.retcode ?? payload?.code ?? payload?.status ?? '');
  const label = {
    local: '未读到可用的登录信息',
    forumOnly: '只有社区授权，缺少游戏签到授权',
    noForumAuth: '社区任务未授权',
    authorize: '官网授权未通过',
    roles: '角色查询未通过登录验证',
    game: '游戏签到未通过登录验证',
    forum: '社区任务未通过登录验证',
  }[stage];
  const codes = [];
  if (Number.isInteger(http) && http >= 400 && http <= 599) codes.push(`HTTP ${http}`);
  if (/^-?\d{1,6}$/.test(code) && Number(code) !== 0 && Number(code) !== http) codes.push(`返回码 ${code}`);
  return {
    status: RUN_STATUS.NEEDS_LOGIN,
    stage,
    authHint: label + (codes.length ? `（${codes.join('，')}）` : ''),
  };
}

export const ADAPTER_MODES = Object.freeze({
  API_WITH_WEBVIEW_FALLBACK: 'api-with-webview-fallback',
  WEBVIEW_ONLY: 'webview-only',
});

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function formatLocalDate(dateOrMs = Date.now()) {
  const date = dateOrMs instanceof Date ? dateOrMs : new Date(dateOrMs);
  if (Number.isNaN(date.getTime())) {
    throw new TypeError(`Invalid date input for formatLocalDate: ${String(dateOrMs)}`);
  }
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}
