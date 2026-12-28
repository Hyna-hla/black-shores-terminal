'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const VIDEO_AUTH_PARTITION = 'persist:video-dl';
const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const SITE_CONFIG = Object.freeze({
  bilibili: Object.freeze({
    name: 'B站',
    loginUrl: 'https://passport.bilibili.com/login',
    homeUrl: 'https://www.bilibili.com/',
    allowedHosts: Object.freeze(['bilibili.com', 'biligame.com', 'hdslb.com']),
    navHosts: Object.freeze(['bilibili.com', 'biligame.com', 'hdslb.com', 'geetest.com']),
    storageOrigins: Object.freeze(['https://www.bilibili.com', 'https://passport.bilibili.com']),
    loginCookieNames: new Set(['SESSDATA']),
    visitorCookieNames: new Set(['buvid3', 'b_nut']),
  }),
  douyin: Object.freeze({
    name: '抖音',
    loginUrl: 'https://www.douyin.com/',
    homeUrl: 'https://www.douyin.com/',
    allowedHosts: Object.freeze(['douyin.com', 'iesdouyin.com']),
    navHosts: Object.freeze(['douyin.com', 'iesdouyin.com', 'bytedance.com', 'snssdk.com', 'amemv.com', 'bytegoofy.com']),
    storageOrigins: Object.freeze(['https://www.douyin.com', 'https://www.iesdouyin.com']),
    loginCookieNames: new Set(['sessionid', 'sessionid_ss', 'sid_tt']),
    visitorCookieNames: new Set(['ttwid', '__ac_signature', 's_v_web_id', 'odin_tt']),
  }),
});

function hostMatchesAny(rawDomain, allowedHosts) {
  const clean = String(rawDomain || '').toLowerCase().replace(/^\.+/, '');
  if (!clean || !clean.includes('.')) return false;
  return allowedHosts.some((base) => {
    const b = String(base).toLowerCase();
    return clean === b || clean.endsWith('.' + b);
  });
}

function sanitizeCookieField(v) {
  return String(v ?? '').replace(/[\r\n\t\0]/g, '');
}

function formatNetscapeCookies(cookies, allowedHosts) {
  const lines = ['# Netscape HTTP Cookie File'];
  for (const c of Array.isArray(cookies) ? cookies : []) {
    if (!c || !c.name || !c.domain) continue;
    if (!hostMatchesAny(c.domain, allowedHosts)) continue;
    const domain = sanitizeCookieField(c.domain);
    const includeSub = domain.startsWith('.') ? 'TRUE' : 'FALSE';
    const cookiePath = sanitizeCookieField(c.path || '/') || '/';
    const secure = c.secure ? 'TRUE' : 'FALSE';
    const expiry = Number.isFinite(Number(c.expirationDate)) && Number(c.expirationDate) > 0
      ? String(Math.floor(Number(c.expirationDate)))
      : '0';
    const name = sanitizeCookieField(c.name);
    const value = sanitizeCookieField(c.value);
    if (!name) continue;
    lines.push([domain, includeSub, cookiePath, secure, expiry, name, value].join('\t'));
  }
  return lines.join('\n') + '\n';
}

function summarizeSiteAuth(site, cookies) {
  const cfg = SITE_CONFIG[site];
  if (!cfg) {
    return { site, loggedIn: false, hasVisitorCookies: false, label: '未登录', cookieCount: 0 };
  }
  const matched = (Array.isArray(cookies) ? cookies : []).filter(
    (c) => c && c.name && String(c.value || '').trim() && hostMatchesAny(c.domain, cfg.allowedHosts),
  );
  const loggedIn = matched.some((c) => cfg.loginCookieNames.has(c.name));
  const hasVisitorCookies = matched.some((c) => cfg.visitorCookieNames.has(c.name));
  let label = '未登录';
  if (loggedIn) label = '已登录';
  else if (site === 'douyin' && hasVisitorCookies) label = '已获取访客态';
  return {
    site,
    loggedIn,
    hasVisitorCookies,
    label,
    cookieCount: matched.length,
  };
}

function resolveSafeSiteUrl(site, candidateUrl) {
  const cfg = SITE_CONFIG[site];
  if (!cfg) return '';
  if (candidateUrl) {
    try {
      const u = new URL(String(candidateUrl));
      if ((u.protocol === 'https:' || u.protocol === 'http:') && hostMatchesAny(u.hostname, cfg.allowedHosts)) {
        return u.toString();
      }
    } catch {}
  }
  return cfg.loginUrl;
}

function createVideoAuth(options = {}) {
  const resolveStorageRoot =
    typeof options.storageRoot === 'function' ? options.storageRoot : () => String(options.storageRoot || '');
  const getParentWindow = typeof options.getParentWindow === 'function' ? options.getParentWindow : () => null;
  const onStatusChange = typeof options.onStatusChange === 'function' ? options.onStatusChange : () => {};

  const getElectron = () => options.electronUi || require('electron');
  const openWindows = new Map();
  let cookieListenerAttached = false;

  function tmpDir() {
    return path.join(resolveStorageRoot(), 'video-tmp');
  }

  function getPartitionSession() {
    const { session } = getElectron();
    const ses = session.fromPartition(VIDEO_AUTH_PARTITION);
    if (!cookieListenerAttached && ses?.cookies?.on) {
      cookieListenerAttached = true;
      let timer = null;
      ses.cookies.on('changed', () => {
        clearTimeout(timer);
        timer = setTimeout(() => onStatusChange(), 250);
      });
    }
    return ses;
  }

  async function readAllCookies() {
    try {
      const ses = getPartitionSession();
      if (!ses?.cookies?.get) return [];
      return await ses.cookies.get({});
    } catch {
      return [];
    }
  }

  async function getStatus() {
    const all = await readAllCookies();
    return {
      bilibili: summarizeSiteAuth('bilibili', all),
      douyin: summarizeSiteAuth('douyin', all),
    };
  }

  async function openWindow(site, targetUrl) {
    const cfg = SITE_CONFIG[site];
    if (!cfg) return { ok: false, message: '不支持的站点。' };

    const { BrowserWindow } = getElectron();
    const existing = openWindows.get(site);
    const loadTarget = resolveSafeSiteUrl(site, targetUrl);

    if (existing && !existing.isDestroyed()) {
      existing.show();
      existing.focus();
      if (targetUrl) {
        try { existing.loadURL(loadTarget); } catch {}
      }
      return { ok: true };
    }

    const parent = getParentWindow();
    const status = await getStatus();
    const initialUrl = targetUrl
      ? loadTarget
      : status[site]?.loggedIn
        ? cfg.homeUrl
        : cfg.loginUrl;

    const win = new BrowserWindow({
      width: 980,
      height: 700,
      minWidth: 720,
      minHeight: 540,
      parent: parent && !parent.isDestroyed() ? parent : undefined,
      title: `黑海岸终端 · ${cfg.name}登录与验证（Cookie 仅存本机）`,
      autoHideMenuBar: true,
      webPreferences: {
        partition: VIDEO_AUTH_PARTITION,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    win.setMenuBarVisibility(false);
    win.webContents.setUserAgent(DESKTOP_CHROME_UA);
    openWindows.set(site, win);

    const isAllowedNav = (rawUrl) => {
      try {
        const u = new URL(rawUrl);
        return (u.protocol === 'https:' || u.protocol === 'http:') && hostMatchesAny(u.hostname, cfg.navHosts || cfg.allowedHosts);
      } catch {
        return false;
      }
    };

    win.webContents.setWindowOpenHandler(({ url }) => {
      if (isAllowedNav(url)) {
        try { win.loadURL(url); } catch {}
      }
      return { action: 'deny' };
    });

    const guardNav = (event, url) => {
      if (!isAllowedNav(url)) event.preventDefault();
    };
    win.webContents.on('will-navigate', guardNav);
    win.webContents.on('will-redirect', guardNav);

    win.webContents.on('did-finish-load', () => onStatusChange());
    win.on('closed', () => {
      openWindows.delete(site);
      onStatusChange();
    });

    try {
      await win.loadURL(initialUrl);
    } catch {}
    return { ok: true };
  }

  async function clearSite(site) {
    const cfg = SITE_CONFIG[site];
    if (!cfg) return { ok: false };
    const ses = getPartitionSession();
    const all = await readAllCookies();
    const targets = all.filter((c) => c && c.name && hostMatchesAny(c.domain, cfg.allowedHosts));
    for (const c of targets) {
      const host = String(c.domain || '').replace(/^\.+/, '');
      const proto = c.secure ? 'https' : 'http';
      const cookieUrl = `${proto}://${host}${c.path || '/'}`;
      try {
        await ses.cookies.remove(cookieUrl, c.name);
      } catch {}
    }
    if (typeof ses.clearStorageData === 'function') {
      for (const origin of cfg.storageOrigins || []) {
        try {
          await ses.clearStorageData({
            origin,
            storages: ['cookies', 'localstorage', 'indexdb', 'serviceworkers'],
          });
        } catch {}
      }
    }
    try { ses.flushStorageData?.(); } catch {}
    onStatusChange();
    return { ok: true };
  }

  async function withTempCookieFile(site, fn) {
    const cfg = SITE_CONFIG[site];
    if (!cfg) return fn(null);
    const all = await readAllCookies();
    const siteCookies = all.filter((c) => c && c.name && hostMatchesAny(c.domain, cfg.allowedHosts));
    if (!siteCookies.length) return fn(null);

    const content = formatNetscapeCookies(siteCookies, cfg.allowedHosts);
    const dir = tmpDir();
    fs.mkdirSync(dir, { recursive: true });
    const cookiePath = path.join(dir, `cookies-${crypto.randomBytes(8).toString('hex')}.txt`);
    fs.writeFileSync(cookiePath, content, { encoding: 'utf8', mode: 0o600 });
    try {
      return await fn(cookiePath);
    } finally {
      try { fs.rmSync(cookiePath, { force: true }); } catch {}
    }
  }

  function cleanupTempCookies() {
    const dir = tmpDir();
    let entries;
    try {
      entries = fs.readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      if (name.startsWith('cookies-') && name.endsWith('.txt')) {
        try { fs.rmSync(path.join(dir, name), { force: true }); } catch {}
      }
    }
  }

  function closeWindows() {
    for (const win of openWindows.values()) {
      try {
        if (win && !win.isDestroyed()) win.close();
      } catch {}
    }
    openWindows.clear();
  }

  return {
    getStatus,
    openWindow,
    clearSite,
    withTempCookieFile,
    cleanupTempCookies,
    closeWindows,
  };
}

module.exports = {
  VIDEO_AUTH_PARTITION,
  SITE_CONFIG,
  formatNetscapeCookies,
  summarizeSiteAuth,
  createVideoAuth,
};
