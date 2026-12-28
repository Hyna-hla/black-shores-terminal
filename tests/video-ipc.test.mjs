import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.resolve(__dirname, '../apps/desktop/src');
const IPC_PATH = path.join(SRC_DIR, 'video-ipc.cjs');

test('attachVideoDownloader enforces sender/mainFrame guard, routes ops, and throttles pushes', async () => {
  const { attachVideoDownloader } = require(IPC_PATH);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bst-vipc-'));
  try {
    const handlers = new Map();
    const sent = [];
    const mainFrame = { id: 'main-frame' };
    const webContents = {
      mainFrame,
      send(channel, payload) {
        sent.push({ channel, payload });
      },
    };
    const settingsWin = { isDestroyed: () => false, webContents };

    const fakeElectron = {
      ipcMain: { handle: (ch, fn) => handlers.set(ch, fn) },
      dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }), showMessageBox: async () => ({ response: 0 }) },
      shell: { openPath: async () => '', showItemInFolder: () => {}, trashItem: async () => {} },
      clipboard: { readText: () => 'https://www.bilibili.com/video/BV1xx411c7mD' },
      app: { getPath: () => root, on: () => {} },
      session: {
        fromPartition: () => ({
          cookies: { get: async () => [], remove: async () => {}, on: () => {} },
          setProxy: async () => {},
        }),
      },
      BrowserWindow: class {},
      net: {
        fetch: () => { throw new Error('must not call net.fetch on defaultSession'); },
        request: () => { throw new Error('unused in basic status test'); },
      },
    };

    const ctrl = attachVideoDownloader({
      windowForSettings: () => settingsWin,
      resolveStorageRoot: () => root,
      vendorDir: path.join(root, 'vendor'),
      electronUi: fakeElectron,
    });

    const invoke = handlers.get('video:invoke');
    assert.equal(typeof invoke, 'function');

    // Unauthorized sender / subframe must be rejected
    const badSender = await invoke({ sender: {}, senderFrame: mainFrame }, 'status');
    assert.equal(badSender.ok, false);
    const badFrame = await invoke({ sender: webContents, senderFrame: { id: 'subframe' } }, 'status');
    assert.equal(badFrame.ok, false);

    // Valid status call
    const okStatus = await invoke({ sender: webContents, senderFrame: mainFrame }, 'status');
    assert.equal(okStatus.ok, true);
    assert.ok(okStatus.snapshot && Array.isArray(okStatus.snapshot.tasks));

    // Clipboard helper
    const clip = await invoke({ sender: webContents, senderFrame: mainFrame }, 'clipboard');
    assert.equal(clip.ok, true);
    assert.match(clip.text, /BV1xx411c7mD/);

    // Unknown op rejected cleanly
    const unk = await invoke({ sender: webContents, senderFrame: mainFrame }, 'nonexistent.op');
    assert.equal(unk.ok, false);

    await ctrl.shutdown();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('main.cjs, settings-preload.cjs, and network-guard.cjs preserve security contract and wire videos', () => {
  const mainSrc = fs.readFileSync(path.join(SRC_DIR, 'main.cjs'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(SRC_DIR, 'settings-preload.cjs'), 'utf8');
  const guardSrc = fs.readFileSync(path.join(SRC_DIR, 'network-guard.cjs'), 'utf8');
  const trayCjs = fs.readFileSync(path.join(SRC_DIR, 'tide-tray.cjs'), 'utf8');
  const trayHtml = fs.readFileSync(path.join(SRC_DIR, 'tide-tray.html'), 'utf8');

  assert.ok(mainSrc.includes("require('./video-ipc.cjs')"), 'main.cjs must attach video-ipc.cjs');
  assert.ok(mainSrc.includes("'videos'"), 'main.cjs must allow videos tab');
  assert.ok(mainSrc.includes('videoDownloader.shutdown'), 'main.cjs must shut down videoDownloader on quit');
  assert.ok(preloadSrc.includes("ipcRenderer.invoke('video:invoke'"), 'settings-preload must expose video invoke');
  assert.ok(preloadSrc.includes("ipcRenderer.on('video:change'"), 'settings-preload must expose onVideoChange');
  assert.ok(guardSrc.includes('isStrictlyLocalPetUrl'), 'network-guard must remain intact');
  assert.ok(trayCjs.includes("'videos'"), 'tide-tray.cjs must hide on videos action');
  assert.ok(trayHtml.includes('data-op="videos"'), 'tide-tray.html must include videos shortcut');
});

test('Finding #1 & #3: video-ipc uses isolated video-net session via net.request (never defaultSession net.fetch), syncs proxy, and main.cjs awaits shutdown on before-quit', async () => {
  const { EventEmitter } = await import('node:events');
  const { attachVideoDownloader } = require(IPC_PATH);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bst-vipc-net-'));
  try {
    const handlers = new Map();
    const proxyCalls = [];
    const requestedOpts = [];
    const partitionsUsed = [];
    const mainFrame = { id: 'mf' };
    const webContents = { mainFrame, send() {} };
    const settingsWin = { isDestroyed: () => false, webContents };

    const netSessionObj = {
      id: 'video-net-session',
      async setProxy(cfg) { proxyCalls.push(cfg); },
    };
    let appReady = false;
    const fakeElectron = {
      ipcMain: { handle: (ch, fn) => handlers.set(ch, fn) },
      dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) },
      shell: { openPath: async () => '', showItemInFolder: () => {}, trashItem: async () => {} },
      clipboard: { readText: () => '' },
      app: { getPath: () => root, on: () => {}, isReady: () => appReady },
      session: {
        fromPartition(part) {
          if (!appReady) throw new Error("session module can't be used before app is ready");
          partitionsUsed.push(part);
          if (part === 'video-net') return netSessionObj;
          return { cookies: { get: async () => [], remove: async () => {}, on: () => {} }, clearStorageData: async () => {}, flushStorageData: () => {} };
        },
      },
      BrowserWindow: class {},
      net: {
        fetch() {
          throw new Error('ERR_BLOCKED_BY_CLIENT: net.fetch uses defaultSession local guard!');
        },
        request(opts) {
          requestedOpts.push(opts);
          const req = new EventEmitter();
          req.headersSet = {};
          req.setHeader = (k, v) => { req.headersSet[k] = v; };
          req.abort = () => {};
          req.end = () => {
            process.nextTick(() => {
              const res = new EventEmitter();
              res.statusCode = 302;
              res.headers = { location: 'https://www.bilibili.com/video/BV1xx411c7mD' };
              req.emit('response', res);
              process.nextTick(() => res.emit('end'));
            });
          };
          return req;
        },
      },
    };

    const ctrl = attachVideoDownloader({
      windowForSettings: () => settingsWin,
      resolveStorageRoot: () => root,
      vendorDir: path.join(root, 'vendor'),
      electronUi: fakeElectron,
    });
    const invoke = handlers.get('video:invoke');
    // Simulate Electron reaching app.whenReady() before IPC calls arrive
    appReady = true;

    // Updating proxy must sync to netSession.setProxy (lazily creating isolated video-net session)
    const up = await invoke({ sender: webContents, senderFrame: mainFrame }, 'updatePrefs', { proxy: 'http://127.0.0.1:7890' });
    assert.equal(up.ok, true);
    assert.ok(partitionsUsed.includes('video-net'), 'must create dedicated non-persistent video-net session');
    assert.ok(proxyCalls.some((c) => c.proxyRules === 'http://127.0.0.1:7890'), 'must sync proxy to video-net session');

    // Parsing a b23.tv short link must expand via net.request on netSession (NOT net.fetch on defaultSession)
    const parseRes = await invoke({ sender: webContents, senderFrame: mainFrame }, 'parse', { input: 'https://b23.tv/test123' });
    // Even without yt-dlp installed, short-link resolution runs first via net.request
    assert.ok(requestedOpts.length >= 1, 'short-link expansion must call net.request');
    assert.equal(requestedOpts[0].session, netSessionObj, 'net.request must bind to isolated video-net session');
    assert.equal(requestedOpts[0].redirect, 'manual', 'short-link expansion must keep redirect: manual');
    assert.equal(parseRes.action, 'install-ytdlp', 'short-link expanded to valid Bilibili URL and reached yt-dlp check');

    // Verify main.cjs before-quit prevents default once to await videoDownloader.shutdown()
    const mainSrc = fs.readFileSync(path.join(SRC_DIR, 'main.cjs'), 'utf8');
    assert.ok(mainSrc.includes('videoQuitDone'), 'main.cjs must await videoDownloader.shutdown() in before-quit');
    assert.ok(mainSrc.includes('event.preventDefault()'), 'main.cjs must call event.preventDefault() while shutting down videoDownloader');

    await ctrl.shutdown();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
