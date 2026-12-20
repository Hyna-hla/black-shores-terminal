export const RUN_STATUS = Object.freeze({
  SUCCESS: 'SUCCESS',
  ALREADY_DONE: 'ALREADY_DONE',
  NEEDS_LOGIN: 'NEEDS_LOGIN',
  NEEDS_HUMAN_VERIFICATION: 'NEEDS_HUMAN_VERIFICATION',
  DEGRADED_WEBVIEW: 'DEGRADED_WEBVIEW',
  FAILED: 'FAILED',
});

export const CHANNELS = Object.freeze(['official', 'bilibili', 'global']);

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
