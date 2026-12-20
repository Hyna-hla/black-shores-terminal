'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECT_HOPS = 3;
const SAFE_ID_PATTERN = /^[a-zA-Z0-9._-]+$/;

function loadCommunityCore(injectedCore) {
  if (injectedCore && typeof injectedCore === 'object') {
    return injectedCore;
  }
  const vendorPath = path.join(__dirname, '../vendor/community-core.js');
  if (fs.existsSync(vendorPath)) {
    return require(vendorPath);
  }
  return require(path.resolve(__dirname, '../../../packages/community-core/src/index.mjs'));
}

function resolveSafeStorage(injectedSafeStorage) {
  if (injectedSafeStorage !== undefined) {
    return injectedSafeStorage;
  }
  try {
    return require('electron')?.safeStorage ?? null;
  } catch {
    return null;
  }
}

function resolveElectronUi() {
  return require('electron');
}

function assertSafeVaultId(id, label) {
  if (typeof id !== 'string' || id.length === 0 || id.length > 128) {
    throw new TypeError(`Invalid ${label}: must be a non-empty string`);
  }
  if (
    id === '.' ||
    id === '..' ||
    id.includes('..') ||
    id.includes('/') ||
    id.includes('\\') ||
    id.includes('\0') ||
    !SAFE_ID_PATTERN.test(id)
  ) {
    throw new Error(`Unsafe ${label} rejected (path traversal or invalid characters)`);
  }
  return id;
}

function sanitizePartitionSegment(id) {
  return id.replace(/[^a-zA-Z0-9_-]/g, '-');
}

function normalizeHeaders(rawHeaders) {
  const out = {};
  if (!rawHeaders) return out;
  if (typeof rawHeaders.forEach === 'function') {
    rawHeaders.forEach((value, key) => {
      out[String(key)] = String(value);
    });
    return out;
  }
  if (typeof rawHeaders === 'object') {
    for (const [key, value] of Object.entries(rawHeaders)) {
      if (value !== undefined && value !== null) {
        out[String(key)] = String(value);
      }
    }
  }
  return out;
}

function getHeaderCaseInsensitive(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') {
    return headers.get(name) || '';
  }
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return String(value ?? '');
    }
  }
  return '';
}

function stripHeadersCaseInsensitive(headers, names) {
  const blocked = new Set(names.map((n) => n.toLowerCase()));
  const out = {};
  for (const [key, value] of Object.entries(headers)) {
    if (!blocked.has(key.toLowerCase())) {
      out[key] = value;
    }
  }
  return out;
}

function cookieDomainMatchesHost(cookieDomain, allowedHost) {
  const domain = String(cookieDomain || '').toLowerCase().replace(/^\.+/, '');
  const host = String(allowedHost || '').toLowerCase();
  if (!domain || !host || !domain.includes('.')) return false;
  return host === domain || host.endsWith('.' + domain);
}

async function extractAllowedCookies(browserSession, allowedHosts) {
  const seen = new Set();
  const cookies = [];
  const hosts = [...new Set(allowedHosts.map((h) => String(h || '').toLowerCase()).filter(Boolean))];
  for (const allowed of hosts) {
    const matched = await browserSession.cookies.get({ url: `https://${allowed}/` });
    for (const cookie of matched) {
      if (!cookie || !cookieDomainMatchesHost(cookie.domain, allowed)) continue;
      const key = `${cookie.name}\0${cookie.domain || ''}\0${cookie.path || ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      cookies.push({
        name: cookie.name,
        value: cookie.value,
        domain: cookie.domain,
        path: cookie.path,
        secure: Boolean(cookie.secure),
        httpOnly: Boolean(cookie.httpOnly),
      });
    }
  }
  return cookies;
}

function attachNavigationGuards(webContents, adapter, assertAllowedHost) {
  const guardNavigation = (event, targetUrl) => {
    try {
      assertAllowedHost(adapter, targetUrl);
    } catch {
      event.preventDefault();
    }
  };
  webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  webContents.on('will-navigate', guardNavigation);
  webContents.on('will-redirect', guardNavigation);
}

function atomicWriteFile(filePath, content, mode = 0o600) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const nonce = crypto.randomBytes(6).toString('hex');
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${nonce}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, { mode });
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      fs.rmSync(tmpPath, { force: true });
    } catch {}
    throw err;
  }
}

function parseJsonOrNull(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function createDesktopCommunityBridge({
  userDataDir,
  safeStorage: injectedSafeStorage,
  fetchImpl = globalThis.fetch,
  openWindow = null,
  registry: injectedRegistry = null,
  core: injectedCore = null,
} = {}) {
  const core = loadCommunityCore(injectedCore);
  const { HostNotAllowedError, assertAllowedHost, ADAPTER_REGISTRY } = core;
  const registry = injectedRegistry ?? ADAPTER_REGISTRY;

  function requireSafeStorage() {
    const storage = resolveSafeStorage(injectedSafeStorage);
    if (
      !storage ||
      typeof storage.encryptString !== 'function' ||
      typeof storage.decryptString !== 'function'
    ) {
      throw new Error('safeStorage is unavailable; refusing to store plaintext credentials');
    }
    if (
      typeof storage.isEncryptionAvailable === 'function' &&
      !storage.isEncryptionAvailable()
    ) {
      throw new Error('safeStorage encryption is unavailable; refusing to store plaintext credentials');
    }
    return storage;
  }

  function vaultFilePath(adapterId, accountId) {
    if (typeof userDataDir !== 'string' || !userDataDir.trim()) {
      throw new Error('userDataDir is required for community credential vault');
    }
    const safeAdapterId = assertSafeVaultId(adapterId, 'adapterId');
    const safeAccountId = assertSafeVaultId(accountId, 'accountId');
    const vaultDir = path.resolve(userDataDir, 'community-vault');
    const target = path.resolve(vaultDir, `${safeAdapterId}__${safeAccountId}.enc`);
    if (!target.startsWith(vaultDir + path.sep)) {
      throw new Error('Unsafe vault path rejected (traversal detected)');
    }
    return target;
  }

  function requireAdapter(adapterId, rawUrl) {
    const adapter = typeof adapterId === 'string' && adapterId ? registry.get(adapterId) : null;
    if (!adapter) {
      throw new HostNotAllowedError(
        `Adapter "${String(adapterId ?? '')}" is not registered`,
        { url: rawUrl ?? null, adapterId: adapterId ?? null },
      );
    }
    return adapter;
  }

  function partitionFor(adapterId, accountId) {
    const safeAdapterId = sanitizePartitionSegment(assertSafeVaultId(adapterId, 'adapterId'));
    const safeAccountId = sanitizePartitionSegment(assertSafeVaultId(accountId, 'accountId'));
    return `persist:community-${safeAdapterId}-${safeAccountId}`;
  }

  function defaultOpenElectronWindow(opts) {
    const { BrowserWindow } = resolveElectronUi();
    return new Promise((resolve, reject) => {
      const { mode, adapter, url, partition, allowedHosts, successMatcher, webPreferences } = opts;
      const appIconPath = path.join(__dirname, '../vendor/app-icon.png');
      const win = new BrowserWindow({
        width: 980,
        height: 720,
        show: true,
        autoHideMenuBar: true,
        backgroundColor: '#0f172a',
        icon: fs.existsSync(appIconPath) ? appIconPath : undefined,
        title:
          mode === 'human-verify'
            ? `黑海岸终端 · 安全验证 (${adapter.nameZh || adapter.id})`
            : `黑海岸终端 · 官方登录 (${adapter.nameZh || adapter.id})`,
        webPreferences,
      });

      let settled = false;
      let loaded = false;

      const finish = (result) => {
        if (settled) return;
        settled = true;
        resolve(result);
        if (!win.isDestroyed()) {
          win.close();
        }
      };

      attachNavigationGuards(win.webContents, adapter, assertAllowedHost);

      const checkAuthCompletion = async () => {
        if (settled || mode !== 'auth' || win.isDestroyed()) return;
        try {
          const currentUrl = win.webContents.getURL();
          const cookies = await extractAllowedCookies(win.webContents.session, allowedHosts);
          let matched = false;
          let capturedTokens = {};
          let localStorage = {};
          if (successMatcher instanceof RegExp) {
            matched = successMatcher.test(currentUrl);
          } else if (typeof successMatcher === 'function') {
            const outcome = await successMatcher({ url: currentUrl, cookies, webContents: win.webContents });
            if (outcome === true) {
              matched = true;
            } else if (outcome && typeof outcome === 'object' && outcome.completed === true) {
              matched = true;
              if (outcome.capturedTokens && typeof outcome.capturedTokens === 'object') {
                capturedTokens = outcome.capturedTokens;
              }
              if (outcome.localStorage && typeof outcome.localStorage === 'object') {
                localStorage = outcome.localStorage;
              }
            }
          }
          if (matched) {
            finish({ completed: true, partition, cookies, localStorage, capturedTokens });
          }
        } catch {
          // Wait for subsequent navigation or manual close without logging secrets.
        }
      };

      win.webContents.on('did-finish-load', () => {
        loaded = true;
        void checkAuthCompletion();
      });
      if (mode === 'auth') {
        win.webContents.on('did-navigate', () => void checkAuthCompletion());
        win.webContents.on('did-navigate-in-page', () => void checkAuthCompletion());
      }

      win.on('closed', () => {
        if (settled) return;
        settled = true;
        if (mode === 'human-verify') {
          resolve({ completed: loaded, partition });
          return;
        }
        resolve({ completed: false, partition, cookies: [], localStorage: {}, capturedTokens: {} });
      });

      win.loadURL(url).catch((err) => {
        if (!settled) {
          settled = true;
          if (!win.isDestroyed()) win.close();
          reject(err);
        }
      });
    });
  }

  const vault = {
    has(adapterId, accountId) {
      const filePath = vaultFilePath(adapterId, accountId);
      return fs.existsSync(filePath);
    },

    get(adapterId, accountId) {
      const filePath = vaultFilePath(adapterId, accountId);
      let encrypted;
      try {
        encrypted = fs.readFileSync(filePath);
      } catch (err) {
        if (err?.code === 'ENOENT') return null;
        throw err;
      }
      const storage = requireSafeStorage();
      const plain = storage.decryptString(encrypted);
      return JSON.parse(plain);
    },

    set(adapterId, accountId, secretObj) {
      if (!secretObj || typeof secretObj !== 'object' || Array.isArray(secretObj)) {
        throw new TypeError('secretObj must be a plain object');
      }
      const filePath = vaultFilePath(adapterId, accountId);
      const storage = requireSafeStorage();
      const encrypted = storage.encryptString(JSON.stringify(secretObj));
      const payload = Buffer.isBuffer(encrypted) ? encrypted : Buffer.from(encrypted);
      atomicWriteFile(filePath, payload, 0o600);
    },

    delete(adapterId, accountId) {
      const filePath = vaultFilePath(adapterId, accountId);
      if (!fs.existsSync(filePath)) return false;
      fs.rmSync(filePath, { force: true });
      return true;
    },
  };

  const http = {
    async request(adapterIdOrReq, maybeOpts) {
      let adapterId;
      let opts;
      if (typeof adapterIdOrReq === 'string') {
        adapterId = adapterIdOrReq;
        opts = maybeOpts && typeof maybeOpts === 'object' ? maybeOpts : {};
      } else if (adapterIdOrReq && typeof adapterIdOrReq === 'object') {
        adapterId = adapterIdOrReq.adapterId;
        opts = adapterIdOrReq;
      } else {
        throw new TypeError('http.request requires (adapterId, opts) or ({ adapterId, url, ... })');
      }

      if (typeof fetchImpl !== 'function') {
        throw new Error('fetchImpl is unavailable');
      }

      const adapter = requireAdapter(adapterId, opts.url);
      let currentUrl = assertAllowedHost(adapter, opts.url);
      let method = String(opts.method || 'GET').toUpperCase();
      let headers = normalizeHeaders(opts.headers);
      let body = opts.body;

      for (let hop = 0; ; hop += 1) {
        const init = {
          method,
          headers,
          redirect: 'manual',
        };
        if (body !== undefined && method !== 'GET' && method !== 'HEAD') {
          init.body = body;
        }

        const res = await fetchImpl(currentUrl, init);
        const status = Number(res?.status ?? 0);
        const location = REDIRECT_STATUSES.has(status)
          ? getHeaderCaseInsensitive(res?.headers, 'location').trim()
          : '';

        if (location) {
          let resolvedUrl;
          try {
            resolvedUrl = new URL(location, currentUrl).href;
          } catch {
            throw new HostNotAllowedError(
              `Invalid redirect URL for adapter "${adapter.id}": ${location}`,
              { url: location, adapterId: adapter.id },
            );
          }

          // Always re-validate every redirect hop before following or forwarding headers.
          const safeNextUrl = assertAllowedHost(adapter, resolvedUrl);
          if (hop >= MAX_REDIRECT_HOPS) {
            const err = new Error(`Too many redirects for adapter "${adapter.id}" (max ${MAX_REDIRECT_HOPS})`);
            err.code = 'TOO_MANY_REDIRECTS';
            throw err;
          }

          if (status === 303 || ((status === 301 || status === 302) && method === 'POST')) {
            method = 'GET';
            body = undefined;
            headers = stripHeadersCaseInsensitive(headers, ['content-length', 'content-type']);
          }
          currentUrl = safeNextUrl;
          continue;
        }

        const responseHeaders = normalizeHeaders(res?.headers);
        const text =
          typeof res?.text === 'function'
            ? await res.text()
            : typeof res?.body === 'string'
              ? res.body
              : '';
        return {
          ok: typeof res?.ok === 'boolean' ? res.ok : status >= 200 && status < 300,
          status,
          headers: responseHeaders,
          text,
          json: parseJsonOrNull(text),
          url: res?.url || currentUrl,
        };
      }
    },
  };

  const interactiveWebView = {
    partitionFor,

    async openAuth({ adapterId, accountId, url, successMatcher } = {}) {
      const adapter = requireAdapter(adapterId, url);
      const safeUrl = assertAllowedHost(adapter, url ?? adapter.loginUrl);
      const partition = partitionFor(adapterId, accountId);
      const launcher = typeof openWindow === 'function' ? openWindow : defaultOpenElectronWindow;
      const result = await launcher({
        mode: 'auth',
        adapterId,
        accountId,
        adapter,
        url: safeUrl,
        partition,
        allowedHosts: [...adapter.allowedHosts],
        successMatcher,
        webPreferences: {
          partition,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          webSecurity: true,
        },
      });
      return {
        completed: Boolean(result?.completed),
        partition,
        cookies: result?.cookies ?? [],
        localStorage: result?.localStorage && typeof result.localStorage === 'object' ? result.localStorage : {},
        capturedTokens:
          result?.capturedTokens && typeof result.capturedTokens === 'object' ? result.capturedTokens : {},
      };
    },

    async openHumanVerify({ adapterId, accountId, url } = {}) {
      const adapter = requireAdapter(adapterId, url);
      const safeUrl = assertAllowedHost(adapter, url ?? adapter.loginUrl);
      const partition = partitionFor(adapterId, accountId);
      const launcher = typeof openWindow === 'function' ? openWindow : defaultOpenElectronWindow;
      const result = await launcher({
        mode: 'human-verify',
        adapterId,
        accountId,
        adapter,
        url: safeUrl,
        partition,
        allowedHosts: [...adapter.allowedHosts],
        webPreferences: {
          partition,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          webSecurity: true,
        },
      });
      return {
        completed: Boolean(result?.completed),
        partition,
      };
    },
  };

  return {
    vault,
    http,
    interactiveWebView,
  };
}

module.exports = {
  MAX_REDIRECT_HOPS,
  attachNavigationGuards,
  createDesktopCommunityBridge,
  extractAllowedCookies,
  loadCommunityCore,
};
