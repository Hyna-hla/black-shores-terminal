'use strict';

/**
 * Strictly validate that a URL is local-only or loopback.
 * Shared between Electron main-process webRequest firewall and unit tests.
 */
function isStrictlyLocalPetUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return false;
  if (
    s.startsWith('data:') ||
    s.startsWith('blob:') ||
    s.startsWith('devtools:') ||
    s.startsWith('chrome-extension:')
  ) {
    return true;
  }
  try {
    const u = new URL(s);
    if (u.protocol === 'file:') {
      return !u.hostname;
    }
    if (u.protocol !== 'http:' && u.protocol !== 'ws:') return false;
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '[::1]';
  } catch {
    return false;
  }
}

const ALLOWED_BRIDGE_ORIGIN_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i;

/**
 * Validate Origin header for the localhost HTTP bridge (127.0.0.1:18765).
 * Allows missing/empty Origin (local CLI/curl/scripts) or loopback http(s) origins only.
 */
function isAllowedBridgeOrigin(originHeader) {
  if (originHeader === undefined || originHeader === null) return true;
  const s = String(originHeader).trim();
  if (!s) return true;
  return ALLOWED_BRIDGE_ORIGIN_RE.test(s);
}

module.exports = { isStrictlyLocalPetUrl, isAllowedBridgeOrigin };
