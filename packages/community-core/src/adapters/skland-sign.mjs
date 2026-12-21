import { hmacSha256Hex, md5Hex } from '../crypto-pure.mjs';

export function createSklandSignHeaders({
  path,
  queryOrBody = '',
  token,
  cred,
  timestamp,
  platform = '3',
  vName = '1.0.0',
  dId = '',
} = {}) {
  if (typeof path !== 'string' || !path.trim()) {
    throw new TypeError('skland sign path must be a non-empty string');
  }
  if (typeof token !== 'string' || !token.trim()) {
    throw new TypeError('skland sign token must be a non-empty string');
  }

  const rawTs =
    timestamp !== undefined && timestamp !== null ? Number(timestamp) : Date.now() / 1000;
  if (!Number.isFinite(rawTs) || rawTs < 0) {
    throw new TypeError('skland sign timestamp must be a non-negative finite number');
  }

  const ts = String(Math.floor(rawTs));
  const resolvedPlatform = String(platform);
  const resolvedDid = String(dId);
  const resolvedVName = String(vName);
  const headerJson = JSON.stringify({
    platform: resolvedPlatform,
    timestamp: ts,
    dId: resolvedDid,
    vName: resolvedVName,
  });

  const payload = String(path) + String(queryOrBody ?? '') + ts + headerJson;
  const hmac = hmacSha256Hex(String(token), payload);
  const sign = md5Hex(hmac);

  const headers = {
    platform: resolvedPlatform,
    timestamp: ts,
    dId: resolvedDid,
    vName: resolvedVName,
    sign,
  };

  if (cred !== undefined && cred !== null && String(cred).trim() !== '') {
    headers.cred = String(cred);
  }

  return headers;
}
