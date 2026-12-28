import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOD_PATH = path.resolve(__dirname, '../apps/desktop/src/video-auth.cjs');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bst-vauth-'));
}

test('formatNetscapeCookies exports strictly domain-filtered Netscape format and strips control chars', () => {
  const { formatNetscapeCookies } = require(MOD_PATH);
  const cookies = [
    { domain: '.bilibili.com', path: '/', secure: true, expirationDate: 1900000000, name: 'SESSDATA', value: 'abc123' },
    { domain: 'www.bilibili.com', path: '/video', secure: false, name: 'b_nut', value: 'x\r\n\ty' },
    { domain: '.douyin.com', path: '/', secure: true, expirationDate: 1900000000, name: 'ttwid', value: 'should_skip' },
    { domain: '.bilibili.com.evil.com', path: '/', secure: true, name: 'bad', value: 'nope' },
  ];

  const out = formatNetscapeCookies(cookies, ['bilibili.com', 'biligame.com', 'hdslb.com']);
  assert.ok(out.startsWith('# Netscape HTTP Cookie File\n'));
  assert.ok(out.includes('.bilibili.com\tTRUE\t/\tTRUE\t1900000000\tSESSDATA\tabc123\n'));
  assert.ok(out.includes('www.bilibili.com\tFALSE\t/video\tFALSE\t0\tb_nut\txy\n'));
  assert.equal(out.includes('ttwid'), false);
  assert.equal(out.includes('evil.com'), false);
});

test('summarizeSiteAuth detects Bilibili login and Douyin visitor vs login state', () => {
  const { summarizeSiteAuth } = require(MOD_PATH);

  const bNone = summarizeSiteAuth('bilibili', [{ domain: '.bilibili.com', name: 'buvid3', value: '1' }]);
  assert.equal(bNone.loggedIn, false);

  const bIn = summarizeSiteAuth('bilibili', [{ domain: '.bilibili.com', name: 'SESSDATA', value: 'secret' }]);
  assert.equal(bIn.loggedIn, true);
  assert.match(bIn.label, /已登录/);

  const dVisitor = summarizeSiteAuth('douyin', [{ domain: '.douyin.com', name: 'ttwid', value: 'tok' }]);
  assert.equal(dVisitor.loggedIn, false);
  assert.equal(dVisitor.hasVisitorCookies, true);
  assert.match(dVisitor.label, /访客态/);

  const dIn = summarizeSiteAuth('douyin', [
    { domain: '.douyin.com', name: 'ttwid', value: 'tok' },
    { domain: '.douyin.com', name: 'sessionid', value: 'sid' },
  ]);
  assert.equal(dIn.loggedIn, true);
  assert.match(dIn.label, /已登录/);
});

test('withTempCookieFile writes site-only cookies and deletes temp file even when callback throws', async () => {
  const { createVideoAuth } = require(MOD_PATH);
  const root = makeTempDir();
  try {
    let stored = [
      { domain: '.bilibili.com', path: '/', secure: true, name: 'SESSDATA', value: 'bili_cookie' },
      { domain: '.douyin.com', path: '/', secure: true, name: 'ttwid', value: 'dy_cookie' },
    ];
    const fakeSession = {
      cookies: {
        async get() {
          return stored;
        },
        async remove(url, name) {
          const host = new URL(url).hostname;
          stored = stored.filter((c) => !(c.name === name && host.endsWith(c.domain.replace(/^\./, ''))));
        },
        on() {},
      },
    };
    const fakeElectron = {
      session: { fromPartition: () => fakeSession },
      BrowserWindow: class {},
    };

    const auth = createVideoAuth({ storageRoot: root, electronUi: fakeElectron });

    let capturedPath = '';
    await assert.rejects(
      auth.withTempCookieFile('bilibili', async (cookiePath) => {
        capturedPath = cookiePath;
        assert.ok(cookiePath && fs.existsSync(cookiePath));
        const body = fs.readFileSync(cookiePath, 'utf8');
        assert.ok(body.includes('bili_cookie'));
        assert.equal(body.includes('dy_cookie'), false);
        throw new Error('simulated yt-dlp failure');
      }),
      /simulated yt-dlp failure/,
    );
    assert.equal(fs.existsSync(capturedPath), false, 'temp cookie file must be deleted in finally');

    // Clear only bilibili; douyin must remain
    await auth.clearSite('bilibili');
    const st = await auth.getStatus();
    assert.equal(st.bilibili.loggedIn, false);
    assert.equal(st.douyin.hasVisitorCookies, true);

    // When no cookies exist for bilibili, callback gets null
    let gotPath = 'unset';
    await auth.withTempCookieFile('bilibili', async (p) => {
      gotPath = p;
    });
    assert.equal(gotPath, null);

    // cleanupTempCookies sweeps stale cookies-*.txt
    const tmpDir = path.join(root, 'video-tmp');
    fs.mkdirSync(tmpDir, { recursive: true });
    const stale = path.join(tmpDir, 'cookies-stale123.txt');
    fs.writeFileSync(stale, 'stale');
    auth.cleanupTempCookies();
    assert.equal(fs.existsSync(stale), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Finding #8: openWindow guards will-navigate to site domain family and clearSite clears storage + flushes', async () => {
  const { createVideoAuth } = require(MOD_PATH);
  const root = makeTempDir();
  try {
    const clearedOrigins = [];
    let flushed = false;
    let willNavigateHandler = null;

    const fakeSession = {
      cookies: {
        async get() { return [{ domain: '.bilibili.com', path: '/', secure: true, name: 'SESSDATA', value: 'v' }]; },
        async remove() {},
        on() {},
      },
      async clearStorageData(opts) { clearedOrigins.push(opts); },
      flushStorageData() { flushed = true; },
    };

    class FakeBrowserWindow {
      constructor() {
        this.destroyed = false;
        this.webContents = {
          setUserAgent() {},
          setWindowOpenHandler() {},
          on(ev, fn) {
            if (ev === 'will-navigate') willNavigateHandler = fn;
          },
        };
      }
      setMenuBarVisibility() {}
      isDestroyed() { return this.destroyed; }
      on() {}
      async loadURL() {}
      close() { this.destroyed = true; }
    }

    const auth = createVideoAuth({
      storageRoot: root,
      electronUi: { session: { fromPartition: () => fakeSession }, BrowserWindow: FakeBrowserWindow },
    });

    await auth.openWindow('bilibili');
    assert.equal(typeof willNavigateHandler, 'function', 'openWindow must install will-navigate guard');

    let blockedExternal = false;
    willNavigateHandler({ preventDefault() { blockedExternal = true; } }, 'https://evil.example.com/phish');
    assert.equal(blockedExternal, true, 'must block external navigation inside auth window');

    let blockedBili = false;
    willNavigateHandler({ preventDefault() { blockedBili = true; } }, 'https://passport.bilibili.com/login');
    assert.equal(blockedBili, false, 'must allow Bilibili navigation inside auth window');

    await auth.clearSite('bilibili');
    assert.ok(clearedOrigins.length >= 1, 'clearSite must call clearStorageData for site origins');
    assert.equal(flushed, true, 'clearSite must call flushStorageData');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
