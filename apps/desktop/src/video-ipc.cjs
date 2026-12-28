'use strict';

const path = require('node:path');
const { createVideoRuntime } = require('./video-runtime.cjs');
const { createVideoAuth } = require('./video-auth.cjs');
const { createVideoDownloader } = require('./video-downloader.cjs');

const VIDEO_NET_PARTITION = 'video-net';

function createSessionFetch(net, getNetSession, ensureProxyReady) {
  if (!net || typeof net.request !== 'function' || typeof getNetSession !== 'function') {
    return globalThis.fetch;
  }
  return async function sessionFetch(rawUrl, init = {}) {
    const netSession = getNetSession();
    if (!netSession) {
      throw new Error('网络会话尚未就绪。');
    }
    if (typeof ensureProxyReady === 'function') {
      await ensureProxyReady();
    }
    return new Promise((resolve, reject) => {
      const method = String(init.method || 'GET').toUpperCase();
      const redirectMode = init.redirect === 'manual' ? 'manual' : 'follow';
      const signal = init.signal;
      if (signal?.aborted) {
        return reject(new Error('Aborted'));
      }

      let settled = false;
      const req = net.request({
        url: String(rawUrl),
        method,
        session: netSession,
        redirect: redirectMode,
      });

      const onAbort = () => {
        try { req.abort(); } catch {}
        if (!settled) {
          settled = true;
          reject(new Error('Aborted'));
        }
      };
      signal?.addEventListener?.('abort', onAbort, { once: true });

      const cleanupAbort = () => {
        try { signal?.removeEventListener?.('abort', onAbort); } catch {}
      };

      const headers = init.headers || {};
      for (const [k, v] of Object.entries(headers)) {
        if (v !== undefined && v !== null) {
          try { req.setHeader(k, String(v)); } catch {}
        }
      }

      const makeHeaderLookup = (rawHeaders, extraLocation) => ({
        get(name) {
          const target = String(name || '').toLowerCase();
          if (target === 'location' && extraLocation) return extraLocation;
          for (const [hk, hv] of Object.entries(rawHeaders || {})) {
            if (hk.toLowerCase() === target) {
              return Array.isArray(hv) ? hv.join(', ') : String(hv ?? '');
            }
          }
          return null;
        },
      });

      if (redirectMode === 'manual') {
        req.on('redirect', (statusCode, _m, redirectUrl, responseHeaders) => {
          if (settled) return;
          settled = true;
          cleanupAbort();
          try { req.abort(); } catch {}
          resolve({
            ok: false,
            status: Number(statusCode) || 302,
            headers: makeHeaderLookup(responseHeaders, redirectUrl),
            body: null,
            async text() { return ''; },
            async arrayBuffer() { return new ArrayBuffer(0); },
          });
        });
      }

      req.on('response', (res) => {
        if (settled) return;
        settled = true;
        const status = Number(res.statusCode) || 0;
        const hdrs = makeHeaderLookup(res.headers);
        const chunks = [];
        let streamController = null;
        let ended = false;
        let resErr = null;

        const body = new ReadableStream({
          start(controller) {
            streamController = controller;
            for (const c of chunks.splice(0)) controller.enqueue(new Uint8Array(c));
            if (resErr) controller.error(resErr);
            else if (ended) controller.close();
          },
          cancel() {
            try { req.abort(); } catch {}
          },
        });

        res.on('data', (chunk) => {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          if (streamController) {
            try { streamController.enqueue(new Uint8Array(buf)); } catch {}
          } else {
            chunks.push(buf);
          }
        });
        res.on('end', () => {
          ended = true;
          cleanupAbort();
          if (streamController) {
            try { streamController.close(); } catch {}
          }
        });
        res.on('error', (err) => {
          resErr = err;
          cleanupAbort();
          if (streamController) {
            try { streamController.error(err); } catch {}
          }
        });

        async function readAllBuffer() {
          const reader = body.getReader();
          const parts = [];
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            parts.push(Buffer.from(value));
          }
          return Buffer.concat(parts);
        }

        resolve({
          ok: status >= 200 && status < 300,
          status,
          headers: hdrs,
          body,
          async text() {
            return (await readAllBuffer()).toString('utf8');
          },
          async arrayBuffer() {
            const b = await readAllBuffer();
            return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
          },
        });
      });

      req.on('error', (err) => {
        cleanupAbort();
        if (!settled) {
          settled = true;
          reject(err);
        }
      });

      req.end();
    });
  };
}

function attachVideoDownloader(options = {}) {
  const windowForSettings = typeof options.windowForSettings === 'function' ? options.windowForSettings : () => null;
  const resolveStorageRoot =
    typeof options.resolveStorageRoot === 'function' ? options.resolveStorageRoot : () => String(options.resolveStorageRoot || '');
  const vendorDir = options.vendorDir || '';
  const electron = options.electronUi || require('electron');
  const { ipcMain, dialog, shell, clipboard, app, net, session } = electron;

  // Lazily acquire dedicated non-persistent session AFTER app.whenReady() to isolate video traffic from defaultSession's pure-local guard
  let cachedNetSession = null;
  let proxySynced = false;
  function getNetSession() {
    if (cachedNetSession) return cachedNetSession;
    if (!session?.fromPartition) return null;
    if (typeof app?.isReady === 'function' && !app.isReady()) return null;
    cachedNetSession = session.fromPartition(VIDEO_NET_PARTITION);
    return cachedNetSession;
  }

  async function syncNetProxy(proxyUrl) {
    const netSession = getNetSession();
    if (!netSession || typeof netSession.setProxy !== 'function') return;
    const p = String(proxyUrl || '').trim();
    try {
      await netSession.setProxy(p ? { mode: 'fixed_servers', proxyRules: p } : { mode: 'system' });
      proxySynced = true;
    } catch {}
  }

  async function ensureProxyReady() {
    if (proxySynced) return;
    try {
      const s = await downloader.getSnapshot();
      await syncNetProxy(s?.prefs?.proxy || '');
    } catch {}
  }

  const fetchImpl = options.fetchImpl || createSessionFetch(net, getNetSession, ensureProxyReady);

  let pushTimer = null;
  let pushPending = false;
  let lastPushAt = 0;
  let runtimeAbort = null;

  async function flushPush() {
    pushPending = false;
    lastPushAt = Date.now();
    const w = windowForSettings();
    if (!w || w.isDestroyed()) return;
    try {
      const snap = await downloader.getSnapshot();
      if (!w.isDestroyed()) w.webContents.send('video:change', snap);
    } catch {}
  }

  function schedulePush() {
    const elapsed = Date.now() - lastPushAt;
    if (elapsed >= 150 && !pushTimer) {
      flushPush();
      return;
    }
    pushPending = true;
    if (!pushTimer) {
      pushTimer = setTimeout(() => {
        pushTimer = null;
        if (pushPending) flushPush();
      }, Math.max(20, 150 - elapsed));
    }
  }

  const runtime = createVideoRuntime({
    storageRoot: resolveStorageRoot,
    vendorDir,
    fetchImpl,
  });

  const auth = createVideoAuth({
    storageRoot: resolveStorageRoot,
    getParentWindow: windowForSettings,
    electronUi: electron,
    onStatusChange: schedulePush,
  });
  auth.cleanupTempCookies();

  let defaultDownloadDir = path.join(resolveStorageRoot(), 'downloads');
  try {
    defaultDownloadDir = path.join(app.getPath('downloads'), '黑海岸视频');
  } catch {}

  const downloader = createVideoDownloader({
    storageRoot: resolveStorageRoot,
    defaultDownloadDir,
    runtime,
    auth,
    fetchImpl,
    openExternalPath: (p) => shell.openPath(p),
    showInFolder: (p) => shell.showItemInFolder(p),
    trashItem: (p) => shell.trashItem(p),
    onChange: schedulePush,
  });

  // Proxy sync runs lazily once Electron app is ready (never calling session.fromPartition at module load)

  async function pickDialog(opts) {
    const w = windowForSettings();
    if (!w || w.isDestroyed()) return '';
    const r = await dialog.showOpenDialog(w, opts);
    return r.canceled ? '' : r.filePaths[0] || '';
  }

  async function handleInvoke(op, payload = {}) {
    switch (op) {
      case 'status':
        return { ok: true, snapshot: await downloader.getSnapshot() };
      case 'clipboard':
        return { ok: true, text: String(clipboard?.readText?.() || '') };
      case 'parse':
        return downloader.parse(payload?.input || '');
      case 'download':
        return downloader.enqueue(payload || {});
      case 'cancel':
        return downloader.cancel(String(payload?.taskId || ''));
      case 'retry':
        return downloader.retry(String(payload?.taskId || ''));
      case 'remove':
        return downloader.remove(String(payload?.taskId || ''), Boolean(payload?.deleteFile));
      case 'clearHistory':
        return downloader.clearCompleted();
      case 'openFile':
        return downloader.openFile(String(payload?.taskId || ''));
      case 'openFolder':
        return downloader.openFolder(payload?.taskId ? String(payload.taskId) : '');
      case 'pickSaveDir': {
        const picked = await pickDialog({ title: '选择视频保存目录', properties: ['openDirectory', 'createDirectory'] });
        if (!picked) return { ok: false, canceled: true };
        return downloader.updatePrefs({ saveDir: picked });
      }
      case 'updatePrefs': {
        const res = await downloader.updatePrefs(payload || {});
        if (res.ok && typeof payload?.proxy === 'string') {
          await syncNetProxy(res.snapshot?.prefs?.proxy || '');
        }
        return res;
      }
      case 'runtime.pick': {
        const tool = payload?.tool === 'ffmpeg' ? 'ffmpeg' : 'yt-dlp';
        const picked = await pickDialog({
          title: `选择本机 ${tool} 可执行文件`,
          properties: ['openFile'],
          filters: [{ name: 'Windows 可执行程序', extensions: ['exe'] }],
        });
        if (!picked) return { ok: false, canceled: true };
        return downloader.updatePrefs(tool === 'ffmpeg' ? { customFfmpegPath: picked } : { customYtDlpPath: picked });
      }
      case 'runtime.install': {
        if (runtimeAbort) return { ok: false, error: '内核正在下载中，请稍候。' };
        runtimeAbort = new AbortController();
        const snap = await downloader.getSnapshot();
        await syncNetProxy(snap.prefs?.proxy);
        try {
          downloader.setRuntimeProgress({ tool: 'yt-dlp', stage: 'starting', percent: 0, detail: '准备下载内核…' });
          const res = await runtime.installMissing({
            prefs: snap.prefs,
            signal: runtimeAbort.signal,
            onProgress: (p) => downloader.setRuntimeProgress(p),
          });
          return { ...res, snapshot: await downloader.getSnapshot() };
        } finally {
          runtimeAbort = null;
          downloader.setRuntimeProgress(null);
        }
      }
      case 'runtime.update': {
        if (runtimeAbort) return { ok: false, error: '内核正在下载或更新中，请稍候。' };
        runtimeAbort = new AbortController();
        const snap = await downloader.getSnapshot();
        await syncNetProxy(snap.prefs?.proxy);
        try {
          downloader.setRuntimeProgress({ tool: 'yt-dlp', stage: 'checking', percent: 0, detail: '正在检查最新 yt-dlp…' });
          const res = await runtime.updateYtDlp({
            prefs: snap.prefs,
            signal: runtimeAbort.signal,
            onProgress: (p) => downloader.setRuntimeProgress(p),
          });
          return { ...res, snapshot: await downloader.getSnapshot() };
        } finally {
          runtimeAbort = null;
          downloader.setRuntimeProgress(null);
        }
      }
      case 'runtime.cancel': {
        if (runtimeAbort) {
          runtimeAbort.abort();
          runtimeAbort = null;
          downloader.setRuntimeProgress(null);
        }
        return { ok: true };
      }
      case 'auth.open': {
        const site = payload?.site === 'douyin' ? 'douyin' : 'bilibili';
        const res = await auth.openWindow(site, payload?.url || '');
        return { ...res, snapshot: await downloader.getSnapshot() };
      }
      case 'auth.clear': {
        const site = payload?.site === 'douyin' ? 'douyin' : 'bilibili';
        await auth.clearSite(site);
        return { ok: true, snapshot: await downloader.getSnapshot() };
      }
      default:
        return { ok: false, error: '不支持的视频下载操作。' };
    }
  }

  ipcMain.handle('video:invoke', (event, op, payload) => {
    const w = windowForSettings();
    if (!w || w.isDestroyed() || event.sender !== w.webContents || event.senderFrame !== w.webContents.mainFrame) {
      return { ok: false, error: '不可用' };
    }
    return handleInvoke(op, payload);
  });

  async function shutdown() {
    if (pushTimer) {
      clearTimeout(pushTimer);
      pushTimer = null;
    }
    if (runtimeAbort) {
      try { runtimeAbort.abort(); } catch {}
      runtimeAbort = null;
    }
    await downloader.shutdown();
  }

  return { shutdown };
}

module.exports = { attachVideoDownloader, VIDEO_NET_PARTITION, createSessionFetch };
