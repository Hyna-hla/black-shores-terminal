'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECT_HOPS = 3;
const SAFE_ID_PATTERN = /^[a-zA-Z0-9._-]+$/;
// Clean desktop Chrome UA for the official login window (no "Electron/" token).
const DESKTOP_AUTH_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const LOGIN_DIR = fs.existsSync(path.join(__dirname, '../vendor/login-rules.json'))
  ? path.join(__dirname, '../vendor')
  : path.resolve(__dirname, '../../../assets/community');
const LOGIN_RULES = JSON.parse(fs.readFileSync(path.join(LOGIN_DIR, 'login-rules.json'), 'utf8'));
const REVEAL_LOGIN = fs.readFileSync(path.join(LOGIN_DIR, 'official-login.js'), 'utf8');
const STORAGE_KEYS = new Map(
  Object.entries(LOGIN_RULES).map(([id, rule]) => [
    id,
    Object.freeze([...new Set([...rule.required.flat(), ...rule.optional])]),
  ]),
);
const SAFE_STORAGE_KEYS = Object.freeze([...new Set([...STORAGE_KEYS.values()].flat())]);

const CAPTURED_HEADER_MAP = Object.freeze({
  token: 'token',
  devcode: 'devCode',
  source: 'source',
  'b-at': 'b-at',
  userid: 'userId',
  cred: 'cred',
  did: 'dId',
  platform: 'platform',
  vname: 'vName',
  authorization: 'authorization',
  'device-id': 'deviceId',
  deviceid: 'deviceId',
  'client-type': 'clientType',
  clienttype: 'clientType',
});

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

function serializeCookieList(list) {
  return list
    .filter((c) => c && c.name && c.value !== undefined && c.value !== null && String(c.value) !== '')
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');
}

function mergeCookieArrays(existing, incoming) {
  const map = new Map();
  for (const list of [existing, incoming]) {
    if (!Array.isArray(list)) continue;
    for (const c of list) {
      if (!c || !c.name) continue;
      const key = `${c.name}\0${c.domain || ''}\0${c.path || ''}`;
      map.set(key, c);
    }
  }
  return [...map.values()];
}

function mergeNonEmptyStringMap(existing, incoming) {
  const out = {};
  for (const src of [existing, incoming]) {
    if (!src || typeof src !== 'object' || Array.isArray(src)) continue;
    for (const [k, v] of Object.entries(src)) {
      if (typeof v === 'string' && k.trim() && v.trim()) {
        out[k] = v.trim();
      }
    }
  }
  return out;
}

function isUsableTokenScalar(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return true;
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return !/^(null|undefined|""|''|false|\{\}|\[\]|Bearer\s*(null|undefined)?)$/i.test(trimmed);
}

function unwrapStorageScalar(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string' || typeof parsed === 'number') {
        trimmed = String(parsed).trim();
      }
    } catch {
      return '';
    }
  }
  return isUsableTokenScalar(trimmed) && !trimmed.startsWith('{') && !trimmed.startsWith('[')
    ? trimmed
    : '';
}

function unpackAdapterStorageAndTokens(adapterId, rawLocalStorage = {}, rawCapturedTokens = {}) {
  const localStorage = mergeNonEmptyStringMap({}, rawLocalStorage);
  const capturedTokens = mergeNonEmptyStringMap({}, rawCapturedTokens);

  const assignDerived = (field, candidate) => {
    const scalar = unwrapStorageScalar(candidate);
    if (!scalar) return;
    if (!capturedTokens[field]) capturedTokens[field] = scalar;
    if (!localStorage[field]) localStorage[field] = scalar;
  };

  for (const [key, rawVal] of Object.entries(localStorage)) {
    const directScalar = unwrapStorageScalar(rawVal);
    if (directScalar) {
      if (adapterId === 'skland') {
        if (key === 'SK_OAUTH_CRED_KEY') assignDerived('cred', directScalar);
        else if (key === 'SK_TOKEN_CACHE_KEY') assignDerived('token', directScalar);
        else if (key === 'HG_INFO_KEY' || key === 'ACCOUNT_TOKEN') assignDerived('hgToken', directScalar);
      } else if (adapterId === 'kurobbs' && key === 'rawToken') {
        assignDerived('token', directScalar);
      } else if (adapterId === 'nte' && key === 'accessToken') {
        assignDerived('token', directScalar);
      }
      continue;
    }

    if (typeof rawVal === 'string' && rawVal.trim().startsWith('{')) {
      let obj = null;
      try {
        obj = JSON.parse(rawVal);
      } catch {
        obj = null;
      }
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) continue;
      const nested = obj.data && typeof obj.data === 'object' ? obj.data : obj;

      if (adapterId === 'kurobbs') {
        assignDerived('token', obj.token ?? obj.rawToken ?? obj.accessToken ?? nested.token ?? nested.rawToken);
        assignDerived('userId', obj.userId ?? obj.user_id ?? obj.id ?? nested.userId ?? nested.id);
        assignDerived('devCode', obj.devCode ?? obj.dev_code ?? nested.devCode);
        assignDerived('source', obj.source ?? nested.source);
      } else if (adapterId === 'skland') {
        if (key === 'SK_OAUTH_CRED_KEY') {
          assignDerived('cred', obj.cred ?? obj.value ?? nested.cred);
          assignDerived('token', obj.token ?? nested.token);
        } else if (key === 'SK_TOKEN_CACHE_KEY') {
          assignDerived('token', obj.token ?? obj.value ?? nested.token);
        } else if (key === 'HG_INFO_KEY' || key === 'ACCOUNT_TOKEN') {
          assignDerived('hgToken', obj.token ?? obj.hgToken ?? obj.content ?? nested.token ?? nested.content);
        } else {
          assignDerived('cred', obj.cred ?? nested.cred);
          assignDerived('token', obj.token ?? nested.token);
          assignDerived('hgToken', obj.hgToken ?? obj.oauthToken ?? nested.hgToken);
        }
        assignDerived('dId', obj.dId ?? obj.did ?? nested.dId);
      } else if (adapterId === 'nte') {
        assignDerived('token', obj.token ?? obj.accessToken ?? obj.tjdToken ?? nested.token ?? nested.accessToken);
        assignDerived('refreshToken', obj.refreshToken ?? obj.refresh_token ?? nested.refreshToken);
        assignDerived('deviceId', obj.deviceId ?? obj['device-id'] ?? nested.deviceId);
      } else if (adapterId === 'miyoushe') {
        for (const mk of ['cookie_token', 'cookie_token_v2', 'ltoken', 'ltoken_v2', 'stoken', 'stoken_v2', 'mid', 'account_id', 'ltuid']) {
          assignDerived(mk, obj[mk] ?? nested[mk]);
        }
      }
    }
  }

  // If Authorization: Bearer <jwt> was captured from live headers, expose raw token when missing.
  if (capturedTokens.authorization && !capturedTokens.token) {
    const m = /^Bearer\s+(.+)$/i.exec(capturedTokens.authorization.trim());
    if (m && isUsableTokenScalar(m[1])) {
      capturedTokens.token = m[1].trim();
    }
  }

  return { localStorage, capturedTokens };
}

function normalizeAuthSnapshot(adapterId, snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    return { currentUrl: '', cookies: [], cookiesByHost: {}, localStorage: {}, capturedTokens: {} };
  }
  const unpacked = unpackAdapterStorageAndTokens(
    adapterId,
    snapshot.localStorage,
    snapshot.capturedTokens,
  );
  return {
    ...snapshot,
    cookies: Array.isArray(snapshot.cookies) ? snapshot.cookies : [],
    cookiesByHost:
      snapshot.cookiesByHost && typeof snapshot.cookiesByHost === 'object' && !Array.isArray(snapshot.cookiesByHost)
        ? snapshot.cookiesByHost
        : {},
    localStorage: unpacked.localStorage,
    capturedTokens: unpacked.capturedTokens,
  };
}

const NTE_API = 'bbs-api.tajiduo.com';
const NTE_PROFILE = 'https://' + NTE_API + '/usercenter/wapi/getUserFullInfo';

// The official site can authenticate entirely through HttpOnly cookies. Neither a
// navigation nor the presence of a visitor cookie proves a signed-in session.
function createNteVerifier(fetchImpl, now = Date.now) {
  let previous, pending, retryAt = 0;
  return async function verify(snapshot) {
    if (new URL(snapshot.currentUrl).origin !== 'https://www.tajiduo.com') return false;
    const cookie = snapshot.cookiesByHost[NTE_API];
    const auth = snapshot.capturedTokens.authorization || unwrapStorageScalar(snapshot.localStorage.token);
    if (!cookie && !auth) return false;
    const signature = JSON.stringify([cookie, auth]);
    if (previous === signature && now() < retryAt) {
      if (!pending || !(await pending)) return false;
      if (auth) snapshot.capturedTokens.authorization = auth;
      snapshot.webVerified = true;
      return true;
    }
    previous = signature;
    retryAt = now() + 12000;
    const headers = { Accept: 'application/json', Origin: 'https://www.tajiduo.com' };
    if (cookie) headers.Cookie = cookie;
    if (auth) headers.Authorization = auth;
    pending = (async () => {
      const res = await fetchImpl(NTE_PROFILE, {
        method: 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) return false;
      const body = await res.json();
      const uid = body?.data?.user?.uid;
      return body?.code === 0 && ['string', 'number'].includes(typeof uid) &&
        !!String(uid).trim() && String(uid) !== '0';
    })().catch(() => {
      if (signature === previous) retryAt = now() + 4000;
      return false;
    });
    if (!await pending) return false;
    if (auth) snapshot.capturedTokens.authorization = auth;
    snapshot.webVerified = true;
    return true;
  };
}

function hasLoginCredentials(adapterId, snapshot) {
  const rule = LOGIN_RULES[adapterId];
  if (!rule || !snapshot) return false;
  if (adapterId === 'nte' && snapshot.webVerified === true &&
      snapshot.cookiesByHost?.[NTE_API]?.trim()) return true;
  const normalized = normalizeAuthSnapshot(adapterId, snapshot);
  const present = new Set();
  const add = (name, value) => {
    const unwrapped = unwrapStorageScalar(value);
    if (unwrapped) {
      present.add(name);
    }
  };
  for (const map of [normalized.localStorage, normalized.capturedTokens]) {
    for (const [name, value] of Object.entries(map ?? {})) add(name, value);
  }
  for (const cookie of normalized.cookies ?? []) add(cookie?.name, cookie?.value);
  for (const header of Object.values(normalized.cookiesByHost ?? {})) {
    for (const part of String(header).split(';')) {
      const i = part.indexOf('=');
      if (i > 0) add(part.slice(0, i).trim(), part.slice(i + 1));
    }
  }
  return rule.required.some((group) => group.every((key) => present.has(key)));
}

function snapshotHasMiyousheGameCookie(snapshot) {
  if (!snapshot) return false;
  const keys = new Set(['cookie_token', 'cookie_token_v2', 'stoken', 'stoken_v2']);
  for (const c of snapshot.cookies ?? []) {
    if (c && keys.has(c.name) && isUsableTokenScalar(c.value)) return true;
  }
  for (const map of [snapshot.localStorage, snapshot.capturedTokens]) {
    for (const [k, v] of Object.entries(map ?? {})) {
      if (keys.has(k) && isUsableTokenScalar(v)) return true;
    }
  }
  for (const header of Object.values(snapshot.cookiesByHost ?? {})) {
    for (const part of String(header).split(';')) {
      const i = part.indexOf('=');
      if (i > 0 && keys.has(part.slice(0, i).trim()) && isUsableTokenScalar(part.slice(i + 1))) {
        return true;
      }
    }
  }
  return false;
}

function captureRelevantRequestHeaders(rawHeaders) {
  const out = {};
  if (!rawHeaders || typeof rawHeaders !== 'object') return out;
  for (const [rawKey, rawVal] of Object.entries(rawHeaders)) {
    const mapped = CAPTURED_HEADER_MAP[String(rawKey).toLowerCase()];
    if (!mapped) continue;
    const val = Array.isArray(rawVal) ? String(rawVal[0] ?? '').trim() : String(rawVal ?? '').trim();
    if (!isUsableTokenScalar(val)) continue;
    out[mapped] = val;
  }
  if (out.authorization && !out.token) {
    const m = /^Bearer\s+(.+)$/i.exec(out.authorization);
    if (m && isUsableTokenScalar(m[1])) {
      out.token = m[1].trim();
    }
  }
  return out;
}

async function extractAllowedCookiesByHost(browserSession, allowedHosts) {
  const seen = new Set();
  const cookies = [];
  const cookiesByHost = {};
  const hosts = [...new Set(allowedHosts.map((h) => String(h || '').toLowerCase()).filter(Boolean))];
  for (const allowed of hosts) {
    const matched = await browserSession.cookies.get({ url: `https://${allowed}/` });
    const hostCookies = [];
    const seenHost = new Set();
    for (const cookie of matched) {
      if (!cookie || !cookieDomainMatchesHost(cookie.domain, allowed)) continue;
      const hostKey = `${cookie.name}\0${cookie.path || ''}`;
      if (!seenHost.has(hostKey)) {
        seenHost.add(hostKey);
        hostCookies.push({ name: cookie.name, value: cookie.value });
      }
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
    const header = serializeCookieList(hostCookies);
    if (header) {
      cookiesByHost[allowed] = header;
    }
  }
  return { cookies, cookiesByHost };
}

async function extractAllowedCookies(browserSession, allowedHosts) {
  const { cookies } = await extractAllowedCookiesByHost(browserSession, allowedHosts);
  return cookies;
}

async function extractSafeLocalStorageSnapshot(webContents, keys = SAFE_STORAGE_KEYS, origin = null) {
  if (!webContents || typeof webContents.executeJavaScript !== 'function') {
    return {};
  }
  const script = `(function(){
    var out={};
    if(${JSON.stringify(origin)} && location.origin!==${JSON.stringify(origin)})return out;
    var ks=${JSON.stringify(keys)};
    var allowSet={};
    for(var i=0;i<ks.length;i++){allowSet[ks[i]]=1;}
    var keyRe=/^(userInfo|user_info|token|rawToken|auth_token|kuro_token|accessToken|refreshToken|SK_OAUTH_CRED_KEY|SK_TOKEN_CACHE_KEY|HG_INFO_KEY|ACCOUNT_TOKEN|cred|dId|did|tjdToken|TJD_TOKEN|nte_token|nteToken)$/i;
    function scanStore(st){
      if(!st)return;
      for(var j=0;j<ks.length;j++){
        var k=ks[j];
        var v=st.getItem(k);
        if(v&&String(v).trim()&&!out[k])out[k]=String(v).trim();
      }
      for(var n=0;n<st.length;n++){
        var sk=st.key(n);
        if(!sk||out[sk])continue;
        if(allowSet[sk]||keyRe.test(sk)){
          var sv=st.getItem(sk);
          if(sv&&String(sv).trim())out[sk]=String(sv).trim();
        }
      }
    }
    try{scanStore(window.localStorage);}catch(e){}
    try{scanStore(window.sessionStorage);}catch(e){}
    return out;
  })();`;
  let timeout;
  try {
    const frame = webContents.mainFrame ?? webContents;
    const raw = await Promise.race([
      frame.executeJavaScript(script),
      new Promise((resolve) => {
        timeout = setTimeout(() => resolve({}), 1500);
      }),
    ]);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const filtered = {};
    const keyRe =
      /^(userInfo|user_info|token|rawToken|auth_token|kuro_token|accessToken|refreshToken|SK_OAUTH_CRED_KEY|SK_TOKEN_CACHE_KEY|HG_INFO_KEY|ACCOUNT_TOKEN|cred|dId|did|tjdToken|TJD_TOKEN|nte_token|nteToken)$/i;
    for (const [k, v] of Object.entries(raw)) {
      if ((keys.includes(k) || keyRe.test(k)) && typeof v === 'string' && v.trim()) {
        filtered[k] = v.trim();
      }
    }
    return filtered;
  } catch {
    return {};
  } finally {
    clearTimeout(timeout);
  }
}

async function captureAuthWindowCredentials({ webContents, adapter, allowedHosts, assertAllowedHost }) {
  const currentUrl = typeof webContents?.getURL === 'function' ? webContents.getURL() : '';
  let cookies = [];
  let cookiesByHost = {};
  if (webContents?.session?.cookies?.get) {
    try {
      const extracted = await extractAllowedCookiesByHost(webContents.session, allowedHosts);
      cookies = extracted.cookies;
      cookiesByHost = extracted.cookiesByHost;
    } catch {
      // Keep empty cookie snapshot if session query fails during teardown.
    }
  }
  let localStorage = {};
  let urlAllowed = false;
  try {
    assertAllowedHost(adapter, currentUrl);
    urlAllowed = true;
  } catch {
    urlAllowed = false;
  }
  if (urlAllowed) {
    localStorage = await extractSafeLocalStorageSnapshot(
      webContents,
      STORAGE_KEYS.get(adapter.id) ?? [],
      new URL(currentUrl).origin,
    );
  }
  const unpacked = unpackAdapterStorageAndTokens(adapter.id, localStorage, {});
  return {
    currentUrl,
    cookies,
    cookiesByHost,
    localStorage: unpacked.localStorage,
    capturedTokens: unpacked.capturedTokens,
  };
}

function attachNavigationGuards(webContents, adapter, assertAllowedHost, mode = 'auth') {
  const navigationOnly = mode === 'auth' ? LOGIN_RULES[adapter.id]?.navigationOnly ?? [] : [];
  const navigation = { ...adapter, allowedHosts: [...adapter.allowedHosts, ...navigationOnly] };
  const guardNavigation = (event, targetUrl) => {
    try {
      assertAllowedHost(navigation, targetUrl);
    } catch {
      event.preventDefault();
    }
  };
  webContents.setWindowOpenHandler(({ url: popupUrl } = {}) => {
    try {
      const safePopupUrl = assertAllowedHost(navigation, popupUrl);
      setImmediate(() => {
        if (!webContents.isDestroyed()) {
          webContents.loadURL(safePopupUrl).catch(() => {});
        }
      });
    } catch {
      // Disallowed third-party popup host stays blocked.
    }
    return { action: 'deny' };
  });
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

  function createBuiltInAuthDetector(adapterId) {
    return async function builtInDetector(snapshot) {
      const normalized = normalizeAuthSnapshot(adapterId, snapshot);
      if (snapshot && typeof snapshot === 'object') {
        snapshot.localStorage = normalized.localStorage;
        snapshot.capturedTokens = normalized.capturedTokens;
      }
      return hasLoginCredentials(adapterId, normalized);
    };
  }

  function defaultOpenElectronWindow(opts) {
    const { BrowserWindow, screen } = resolveElectronUi();
    return new Promise((resolve, reject) => {
      const {
        mode,
        adapter,
        url,
        partition,
        allowedHosts,
        successMatcher,
        builtInDetector,
        webPreferences,
      } = opts;
      const appIconPath = path.join(__dirname, '../vendor/app-icon.png');
      const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workAreaSize;
      const win = new BrowserWindow({
        width: Math.min(area.width, 1180),
        height: Math.min(area.height, 820),
        show: true,
        autoHideMenuBar: true,
        backgroundColor: '#0f172a',
        icon: fs.existsSync(appIconPath) ? appIconPath : undefined,
        title:
          mode === 'human-verify'
            ? `黑海岸终端 · 安全验证 · ${adapter.nameZh || adapter.id}（验证完成后关闭窗口继续）`
            : `黑海岸终端 · 官方登录 · ${adapter.nameZh || adapter.id}（登录成功后将自动捕获并保存）`,
        webPreferences,
      });
      if (win.webContents && typeof win.webContents.setUserAgent === 'function') {
        win.webContents.setUserAgent(DESKTOP_AUTH_UA);
      }
      win.on('page-title-updated', (event) => event.preventDefault());

      let settled = false;
      let loaded = false;
      let closingAfterCapture = false;
      let checkingNow = false;
      const verifyNte = mode === 'auth' && adapter.id === 'nte' ? createNteVerifier(fetchImpl) : null;
      let miyoushePortalHopAt = 0;
      let pollTimer = null;
      let headerCheckTimer = null;
      let lastSnapshot = { cookies: [], cookiesByHost: {}, localStorage: {}, capturedTokens: {} };

      const mergeSnapshot = (next) => {
        if (!next || typeof next !== 'object') return lastSnapshot;
        const mergedLocal = mergeNonEmptyStringMap(lastSnapshot.localStorage, next.localStorage);
        const mergedTokens = mergeNonEmptyStringMap(lastSnapshot.capturedTokens, next.capturedTokens);
        const unpacked = unpackAdapterStorageAndTokens(adapter.id, mergedLocal, mergedTokens);
        lastSnapshot = {
          cookies: mergeCookieArrays(lastSnapshot.cookies, next.cookies),
          cookiesByHost: mergeNonEmptyStringMap(lastSnapshot.cookiesByHost, next.cookiesByHost),
          localStorage: unpacked.localStorage,
          capturedTokens: unpacked.capturedTokens,
        };
        return lastSnapshot;
      };

      const cleanupWatchers = () => {
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        if (headerCheckTimer) {
          clearTimeout(headerCheckTimer);
          headerCheckTimer = null;
        }
        try {
          if (!win.isDestroyed() && win.webContents?.session?.webRequest) {
            win.webContents.session.webRequest.onBeforeSendHeaders(null);
          }
        } catch {}
      };

      const finish = (result, { destroyWindow = false } = {}) => {
        if (settled) return;
        settled = true;
        cleanupWatchers();
        resolve(result);
        if (!win.isDestroyed()) {
          if (destroyWindow) win.destroy();
          else win.close();
        }
      };

      // Live request header sniffer scoped to this partitioned auth session & allowed hosts.
      try {
        const navOnly = LOGIN_RULES[adapter.id]?.navigationOnly ?? [];
        const filterHosts = verifyNte ? [NTE_API] : [...new Set([...allowedHosts, ...navOnly].filter(Boolean))];
        const urlPatterns = filterHosts.map((h) => `https://${h}/*`);
        if (urlPatterns.length > 0 && win.webContents?.session?.webRequest) {
          win.webContents.session.webRequest.onBeforeSendHeaders(
            { urls: urlPatterns },
            (details, callback) => {
              try {
                const captured = captureRelevantRequestHeaders(details.requestHeaders);
                if (Object.keys(captured).length > 0) {
                  mergeSnapshot({ capturedTokens: captured });
                  if (mode === 'auth' && !headerCheckTimer && !settled && !closingAfterCapture) {
                    headerCheckTimer = setTimeout(() => {
                      headerCheckTimer = null;
                      void checkAuthCompletion();
                    }, 350);
                  }
                }
              } catch {}
              callback({ requestHeaders: details.requestHeaders });
            },
          );
        }
      } catch {}

      attachNavigationGuards(win.webContents, adapter, assertAllowedHost, mode);
      if (mode === 'auth' && url === adapter.loginUrl) {
        win.webContents.once('dom-ready', () => {
          if (settled || closingAfterCapture || win.isDestroyed()) return;
          const wc = win.webContents;
          if (wc.getURL() !== url) return;
          if (adapter.id !== 'miyoushe') {
            wc.setZoomFactor(Math.max(0.7, Math.min(1, win.getContentSize()[0] / 1320)));
          }
          if (!opts.resumeSite) void wc.mainFrame.executeJavaScript(REVEAL_LOGIN).catch(() => {});
        });
      }

      const activeMatcher =
        successMatcher || (typeof builtInDetector === 'function' ? builtInDetector : null);

      const checkAuthCompletion = async () => {
        if (
          settled ||
          closingAfterCapture ||
          checkingNow ||
          win.isDestroyed() ||
          !activeMatcher ||
          mode !== 'auth'
        ) {
          return;
        }
        checkingNow = true;
        try {
          const captured = await captureAuthWindowCredentials({
            webContents: win.webContents,
            adapter,
            allowedHosts,
            assertAllowedHost,
          });
          if (settled || closingAfterCapture) return;
          if (verifyNte) {
            // Validate only the current partition's current snapshot. Do not mix
            // previous redirects, stale login cookies or unrelated SSO headers.
            const auth = lastSnapshot.capturedTokens.authorization;
            if (auth) captured.capturedTokens.authorization = auth;
            if (await verifyNte(captured) && !settled && !closingAfterCapture &&
                !win.isDestroyed() && win.webContents.getURL() === captured.currentUrl) {
              finish({ completed: true, partition, ...captured }, { destroyWindow: true });
            }
            return;
          }
          mergeSnapshot(captured);
          let matched = false;
          if (activeMatcher instanceof RegExp) {
            matched = activeMatcher.test(captured.currentUrl);
          } else if (typeof activeMatcher === 'function') {
            const outcome = await activeMatcher({
              url: captured.currentUrl,
              currentUrl: captured.currentUrl,
              cookies: lastSnapshot.cookies,
              cookiesByHost: lastSnapshot.cookiesByHost,
              localStorage: lastSnapshot.localStorage,
              capturedTokens: lastSnapshot.capturedTokens,
              webContents: win.webContents,
            });
            if (outcome === true) {
              matched = true;
            } else if (outcome && typeof outcome === 'object' && outcome.completed === true) {
              matched = true;
              mergeSnapshot(outcome);
            }
          }

          if (matched && !closingAfterCapture && hasLoginCredentials(adapter.id, lastSnapshot)) {
            // For MiYouShe web login on user.mihoyo.com, hop once to act.mihoyo.com to mint cookie_token_v2.
            if (
              adapter.id === 'miyoushe' &&
              !successMatcher &&
              !snapshotHasMiyousheGameCookie(lastSnapshot) &&
              adapter.checkinPortalUrl
            ) {
              if (!miyoushePortalHopAt) {
                miyoushePortalHopAt = Date.now();
                win.loadURL(adapter.checkinPortalUrl).catch(() => {});
                return;
              }
              if (Date.now() - miyoushePortalHopAt < 2600) {
                return;
              }
            }
            finish({ completed: true, partition, ...lastSnapshot });
          }
        } catch {
          // Wait for subsequent navigation, SPA poll, or manual close without logging secrets.
        } finally {
          checkingNow = false;
        }
      };

      if (mode === 'auth') {
        pollTimer = setInterval(() => {
          void checkAuthCompletion();
        }, 1100);
      }

      win.webContents.on('did-finish-load', () => {
        loaded = true;
        void checkAuthCompletion();
      });
      win.webContents.on('did-navigate', () => void checkAuthCompletion());
      win.webContents.on('did-navigate-in-page', () => void checkAuthCompletion());

      win.on('close', (event) => {
        if (settled) return;
        event.preventDefault();
        if (closingAfterCapture) return;
        closingAfterCapture = true;
        Promise.resolve()
          .then(() =>
            captureAuthWindowCredentials({
              webContents: win.webContents,
              adapter,
              allowedHosts,
              assertAllowedHost,
            }),
          )
          .then(async (captured) => {
            if (!verifyNte) return mergeSnapshot(captured);
            if (lastSnapshot.capturedTokens.authorization) captured.capturedTokens.authorization = lastSnapshot.capturedTokens.authorization;
            if (await verifyNte(captured)) lastSnapshot = captured;
          })
          .catch(() => {})
          .finally(() => {
            if (mode === 'human-verify') {
              finish({ completed: loaded, partition, ...lastSnapshot }, { destroyWindow: true });
              return;
            }
            finish(
              { completed: verifyNte ? !!lastSnapshot.webVerified : hasLoginCredentials(adapter.id, lastSnapshot), partition, ...lastSnapshot },
              { destroyWindow: true },
            );
          });
      });

      win.on('closed', () => {
        cleanupWatchers();
        if (settled) return;
        settled = true;
        if (mode === 'human-verify') {
          resolve({ completed: loaded, partition, ...lastSnapshot });
          return;
        }
        resolve({ completed: false, partition });
      });

      win.loadURL(url).catch((err) => {
        if (!settled && !closingAfterCapture && err?.code !== 'ERR_ABORTED') {
          settled = true;
          cleanupWatchers();
          if (!win.isDestroyed()) win.close();
          reject(new Error(`${adapter.nameZh} 登录页加载失败，请检查网络后重试`));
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
          signal: AbortSignal.timeout(15000),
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

          const safeNextUrl = assertAllowedHost(adapter, resolvedUrl);
          if (hop >= MAX_REDIRECT_HOPS) {
            const err = new Error(`Too many redirects for adapter "${adapter.id}" (max ${MAX_REDIRECT_HOPS})`);
            err.code = 'TOO_MANY_REDIRECTS';
            throw err;
          }

          if (new URL(safeNextUrl).hostname.toLowerCase() !== new URL(currentUrl).hostname.toLowerCase()) {
            headers = stripHeadersCaseInsensitive(headers, ['authorization', 'cookie', 'token', 'cred', 'sign']);
          }
          if ((status === 303 && method !== 'HEAD') || ((status === 301 || status === 302) && method === 'POST')) {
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
      const builtInDetector = createBuiltInAuthDetector(adapterId);
      const launcher = typeof openWindow === 'function' ? openWindow : defaultOpenElectronWindow;
      const rawResult = await launcher({
        mode: 'auth',
        resumeSite: adapterId === 'skland' && Boolean(userDataDir && vault.has(adapterId, accountId)),
        adapterId,
        accountId,
        adapter,
        url: safeUrl,
        partition,
        allowedHosts: adapterId === 'nte'
          ? adapter.allowedHosts.filter(h => h === 'tajiduo.com' || h.endsWith('.tajiduo.com'))
          : [...adapter.allowedHosts],
        successMatcher,
        builtInDetector,
        webPreferences: {
          partition,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          webSecurity: true,
        },
      });
      const result = normalizeAuthSnapshot(adapterId, rawResult);
      // Legacy Skland accounts may return just one JSON-quoted OAuth value
      // on re-login. Never treat it as a matching cred + signing-token pair.
      const legacy = result.localStorage.SK_OAUTH_CRED_KEY;
      if (adapterId === 'skland' && rawResult?.completed && legacy?.startsWith('"') &&
          !result.localStorage.SK_TOKEN_CACHE_KEY && !result.localStorage.token &&
          !result.capturedTokens.token && !result.capturedTokens.hgToken && !result.localStorage.hgToken) {
        const value = unwrapStorageScalar(legacy);
        if (value && result.capturedTokens.cred === value) {
          delete result.localStorage.SK_OAUTH_CRED_KEY;
          delete result.localStorage.cred;
          delete result.capturedTokens.cred;
          result.capturedTokens.hgToken = value;
        }
      }
      const completed = Boolean(rawResult?.completed) && hasLoginCredentials(adapterId, result);
      if (!completed) {
        return { completed: false, partition, code: 'NO_LOGIN_SESSION' };
      }
      return {
        completed,
        partition,
        ...(adapterId === 'nte' && result.webVerified ? { webVerified: true } : {}),
        cookies: result.cookies,
        cookiesByHost: result.cookiesByHost,
        localStorage: result.localStorage,
        capturedTokens: result.capturedTokens,
      };
    },

    async openHumanVerify({ adapterId, accountId, url } = {}) {
      const adapter = requireAdapter(adapterId, url);
      const safeUrl = assertAllowedHost(adapter, url ?? adapter.loginUrl);
      const partition = partitionFor(adapterId, accountId);
      const launcher = typeof openWindow === 'function' ? openWindow : defaultOpenElectronWindow;
      const rawResult = await launcher({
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
      const result = normalizeAuthSnapshot(adapterId, rawResult);
      return {
        completed: Boolean(rawResult?.completed),
        partition,
        cookies: result.cookies,
        cookiesByHost: result.cookiesByHost,
        localStorage: result.localStorage,
        capturedTokens: result.capturedTokens,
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
  SAFE_STORAGE_KEYS,
  attachNavigationGuards,
  captureAuthWindowCredentials,
  createDesktopCommunityBridge,
  createNteVerifier,
  extractAllowedCookies,
  extractAllowedCookiesByHost,
  extractSafeLocalStorageSnapshot,
  loadCommunityCore,
  normalizeAuthSnapshot,
  unpackAdapterStorageAndTokens,
};
