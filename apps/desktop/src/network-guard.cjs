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

module.exports = { isStrictlyLocalPetUrl };
