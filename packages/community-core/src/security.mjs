const SECRET_KEY_PATTERN =
  /^(cookie|cookies|cookies_?by_?host|cookie_?header|cookie_?token|cookie_?token_?v2|set-?cookie|stoken|stoken_?v2|ltoken|ltoken_?v2|ltuid_?token|login_?ticket|hg_?token|oauth_?token|captured_?tokens|local_?storage|sk_?oauth_?cred_?key|kuro_?token|nte_?token|tjd_?token|tjd_?secret|token|auth_?token|access_?token|refresh_?token|cred|cred_?token|sign_?token|secret|password|passwd|api_?key|authorization|vault)$/i;

export class HostNotAllowedError extends Error {
  constructor(message, { url = null, adapterId = null } = {}) {
    super(message);
    this.name = 'HostNotAllowedError';
    this.code = 'HOST_NOT_ALLOWED';
    this.url = url;
    this.adapterId = adapterId;
  }
}

export function assertAllowedHost(adapter, rawUrl) {
  const adapterId = adapter?.id ?? null;
  const allowedHosts = Array.isArray(adapter?.allowedHosts)
    ? adapter.allowedHosts.map((host) => String(host).toLowerCase())
    : [];

  let parsed;
  try {
    parsed = new URL(String(rawUrl));
  } catch {
    throw new HostNotAllowedError(
      `Invalid URL for adapter "${adapterId ?? 'unknown'}": ${String(rawUrl)}`,
      { url: rawUrl, adapterId },
    );
  }

  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) {
    throw new HostNotAllowedError(
      `Only standard HTTPS origins are allowed for adapter "${adapterId ?? 'unknown'}"`,
      { url: parsed.href, adapterId },
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (!allowedHosts.includes(host)) {
    throw new HostNotAllowedError(
      `Host "${host}" is not allowed for adapter "${adapterId ?? 'unknown'}"`,
      { url: parsed.href, adapterId },
    );
  }

  return parsed.href;
}

function cloneSanitized(value, activeRefs) {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (value instanceof Date) {
    return new Date(value.getTime());
  }

  if (activeRefs.has(value)) {
    return null;
  }
  activeRefs.add(value);

  try {
    if (Array.isArray(value)) {
      return value.map((item) => cloneSanitized(item, activeRefs));
    }

    const out = {};
    for (const [key, entry] of Object.entries(value)) {
      if (SECRET_KEY_PATTERN.test(key)) {
        continue;
      }
      out[key] = cloneSanitized(entry, activeRefs);
    }
    return out;
  } finally {
    activeRefs.delete(value);
  }
}

export function sanitizeBackupPayload(obj) {
  return cloneSanitized(obj, new WeakSet());
}
