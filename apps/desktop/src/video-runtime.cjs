'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const PINNED_TOOLS = Object.freeze({
  ytDlp: Object.freeze({
    version: '2026.12.12',
    filename: 'yt-dlp.exe',
    url: 'https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe',
    sha256: '4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6',
  }),
  ffmpeg: Object.freeze({
    version: 'autobuild-2026-12-27-12-42 (9.1 LGPL)',
    filename: 'ffmpeg-n9.1-63-g97bfcd7fe3-win64-lgpl-9.1.zip',
    url: 'https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-12-27-12-42/ffmpeg-n9.1-63-g97bfcd7fe3-win64-lgpl-9.1.zip',
    sha256: '794a2748dd3506bb4e5b8836f61cb1d7a57bc497b7f70da242fa3e3a49ef4530',
  }),
});

const MIRROR_PREFIXES = Object.freeze(['', 'https://gh-proxy.com/', 'https://ghfast.top/']);
const OFFICIAL_LATEST_YTDLP_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe';
const OFFICIAL_LATEST_YTDLP_SUMS_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS';
const SHA256_RE = /^[0-9a-f]{64}$/i;

function isExistingFile(p) {
  if (!p || typeof p !== 'string') return false;
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function parseSha256Sums(text, targetFilename) {
  const target = String(targetFilename || '').trim();
  if (!text || !target) return null;
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(line);
    if (!m) continue;
    const name = m[2].trim().replace(/^\.\//, '');
    if (name === target) return m[1].toLowerCase();
  }
  return null;
}

function findInEnvPath(binaryNames, envPath, platform) {
  const sep = platform === 'win32' ? ';' : ':';
  const dirs = String(envPath || '')
    .split(sep)
    .map((d) => d.trim().replace(/^"|"$/g, ''))
    .filter(Boolean);
  for (const dir of dirs) {
    for (const name of binaryNames) {
      const full = path.join(dir, name);
      if (isExistingFile(full)) return full;
    }
  }
  return '';
}

function findFileRecursive(rootDir, targetLower) {
  const stack = [rootDir];
  while (stack.length) {
    const cur = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile() && ent.name.toLowerCase() === targetLower) {
        return full;
      }
    }
  }
  return '';
}

async function defaultExtractZip(zipPath, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  try {
    await execFileAsync('tar.exe', ['-xf', zipPath, '-C', destDir], { windowsHide: true, timeout: 120000 });
    return;
  } catch {
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`,
      ],
      { windowsHide: true, timeout: 120000 },
    );
  }
}

async function downloadAndVerify({
  urls,
  destPath,
  expectedSha256,
  fetchImpl,
  onProgress,
  tool,
  signal,
}) {
  if (!SHA256_RE.test(expectedSha256 || '')) {
    throw new Error('缺少有效的官方 SHA-256 校验值，已中止下载。');
  }
  const want = expectedSha256.toLowerCase();
  const dir = path.dirname(destPath);
  fs.mkdirSync(dir, { recursive: true });

  let lastErr = null;
  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    const tmpPath = `${destPath}.${process.pid}.${Date.now()}.${i}.tmp`;
    if (signal?.aborted) throw new Error('已取消内核下载。');
    onProgress?.({ tool, stage: 'downloading', percent: 0, detail: i === 0 ? '正在连接官方源…' : `官方源不可用，切换镜像 ${i}…` });
    try {
      const res = await fetchImpl(url, { redirect: 'follow', signal });
      if (!res || !res.ok || !res.body) {
        throw new Error(`HTTP ${res?.status || 'ERR'}`);
      }
      const total = Number(res.headers?.get?.('content-length') || 0);
      const hash = crypto.createHash('sha256');
      const ws = fs.createWriteStream(tmpPath);
      let downloaded = 0;
      let lastReportedPct = -1;

      const reader = res.body.getReader ? res.body.getReader() : null;
      try {
        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const buf = Buffer.from(value);
            hash.update(buf);
            downloaded += buf.length;
            if (!ws.write(buf)) {
              await new Promise((resolve, reject) => {
                const onDrain = () => { ws.off('error', onErr); resolve(); };
                const onErr = (e) => { ws.off('drain', onDrain); reject(e); };
                ws.once('drain', onDrain);
                ws.once('error', onErr);
              });
            }
            if (total > 0) {
              const pct = Math.min(99, Math.round((downloaded / total) * 100));
              if (pct !== lastReportedPct) {
                lastReportedPct = pct;
                onProgress?.({ tool, stage: 'downloading', percent: pct, detail: `下载中 ${pct}%` });
              }
            }
          }
        } else {
          for await (const chunk of res.body) {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            hash.update(buf);
            downloaded += buf.length;
            ws.write(buf);
          }
        }
        await new Promise((resolve, reject) => {
          ws.on('finish', resolve);
          ws.on('error', reject);
          ws.end();
        });
      } catch (streamErr) {
        try { ws.destroy(); } catch {}
        throw streamErr;
      }

      const actual = hash.digest('hex').toLowerCase();
      if (actual !== want) {
        try { fs.rmSync(tmpPath, { force: true }); } catch {}
        lastErr = new Error(`SHA-256 校验失败（已拒绝落盘）：期望 ${want.slice(0, 12)}… 实际 ${actual.slice(0, 12)}…`);
        continue;
      }

      fs.renameSync(tmpPath, destPath);
      onProgress?.({ tool, stage: 'verified', percent: 100, detail: 'SHA-256 校验通过' });
      return { ok: true, url, sha256: actual };
    } catch (err) {
      try { fs.rmSync(tmpPath, { force: true }); } catch {}
      lastErr = err;
      if (signal?.aborted) throw new Error('已取消内核下载。');
    }
  }
  throw lastErr || new Error('内核下载失败。');
}

function createVideoRuntime(options = {}) {
  const resolveStorageRoot =
    typeof options.storageRoot === 'function' ? options.storageRoot : () => String(options.storageRoot || '');
  const vendorDir = options.vendorDir || '';
  const platform = options.platform || process.platform;
  const envPath = options.envPath !== undefined ? options.envPath : process.env.PATH || '';
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const execFileImpl =
    options.execFileImpl ||
    ((file, args, opts) => execFileAsync(file, args, { windowsHide: true, timeout: 8000, ...opts }));
  const extractZipImpl = options.extractZipImpl || defaultExtractZip;
  const pinnedTools = options.pinnedTools || PINNED_TOOLS;
  const mirrorPrefixes = options.mirrorPrefixes || MIRROR_PREFIXES;

  const versionCache = new Map();

  function toolsDir() {
    return path.join(resolveStorageRoot(), 'video-tools');
  }

  async function readVersion(tool, binPath) {
    if (!binPath) return '';
    let mtime = 0;
    try {
      mtime = fs.statSync(binPath).mtimeMs;
    } catch {
      return '';
    }
    const cacheKey = `${tool}|${binPath}|${mtime}`;
    if (versionCache.has(cacheKey)) return versionCache.get(cacheKey);

    try {
      const args = tool === 'ffmpeg' ? ['-version'] : ['--version'];
      const { stdout } = await execFileImpl(binPath, args);
      const firstLine = String(stdout || '').split(/\r?\n/)[0]?.trim() || '';
      let parsed = firstLine;
      if (tool === 'ffmpeg') {
        const m = /ffmpeg version\s+([^\s]+)/i.exec(firstLine);
        if (m) parsed = m[1];
      }
      versionCache.set(cacheKey, parsed);
      return parsed;
    } catch {
      return '';
    }
  }

  function locateOne(tool, customPath) {
    const names =
      tool === 'ffmpeg'
        ? platform === 'win32'
          ? ['ffmpeg.exe']
          : ['ffmpeg']
        : platform === 'win32'
          ? ['yt-dlp.exe']
          : ['yt-dlp'];

    if (customPath && isExistingFile(customPath)) {
      return { found: true, path: path.resolve(customPath), source: 'custom' };
    }
    for (const name of names) {
      const managed = path.join(toolsDir(), name);
      if (isExistingFile(managed)) return { found: true, path: managed, source: 'managed' };
    }
    if (vendorDir) {
      for (const name of names) {
        const ven = path.join(vendorDir, 'tools', name);
        if (isExistingFile(ven)) return { found: true, path: ven, source: 'vendor' };
      }
    }
    const sys = findInEnvPath(names, envPath, platform);
    if (sys) return { found: true, path: sys, source: 'system' };
    return { found: false, path: '', source: 'none' };
  }

  async function detect(prefs = {}) {
    const ytBase = locateOne('yt-dlp', prefs.customYtDlpPath);
    const ffBase = locateOne('ffmpeg', prefs.customFfmpegPath);
    const [ytVer, ffVer] = await Promise.all([
      ytBase.found ? readVersion('yt-dlp', ytBase.path) : '',
      ffBase.found ? readVersion('ffmpeg', ffBase.path) : '',
    ]);
    const ytDlp = { ...ytBase, version: ytVer };
    const ffmpeg = { ...ffBase, version: ffVer };
    return {
      ytDlp,
      ffmpeg,
      ready: ytDlp.found,
      canMux: ytDlp.found && ffmpeg.found,
    };
  }

  function mirrorUrls(officialUrl) {
    return mirrorPrefixes.map((prefix) => (prefix ? `${prefix}${officialUrl}` : officialUrl));
  }

  async function installMissing(opts = {}) {
    const prefs = opts.prefs || {};
    const onProgress = opts.onProgress;
    const signal = opts.signal;
    const current = await detect(prefs);
    const installed = [];
    const dir = toolsDir();
    fs.mkdirSync(dir, { recursive: true });

    try {
      if (!current.ytDlp.found || opts.forceYtDlp) {
        const dest = path.join(dir, platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
        await downloadAndVerify({
          urls: mirrorUrls(pinnedTools.ytDlp.url),
          destPath: dest,
          expectedSha256: pinnedTools.ytDlp.sha256,
          fetchImpl,
          onProgress,
          tool: 'yt-dlp',
          signal,
        });
        installed.push('yt-dlp');
      }

      if (!current.ffmpeg.found || opts.forceFfmpeg) {
        const zipTmp = path.join(dir, `ffmpeg-dl-${Date.now()}.zip`);
        const extractDir = path.join(dir, `ffmpeg-extract-${Date.now()}`);
        try {
          await downloadAndVerify({
            urls: mirrorUrls(pinnedTools.ffmpeg.url),
            destPath: zipTmp,
            expectedSha256: pinnedTools.ffmpeg.sha256,
            fetchImpl,
            onProgress,
            tool: 'ffmpeg',
            signal,
          });
          onProgress?.({ tool: 'ffmpeg', stage: 'extracting', percent: 95, detail: '正在解压 LGPL 版 ffmpeg…' });
          await extractZipImpl(zipTmp, extractDir);
          const exeName = platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
          const probeName = platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
          const foundFfmpeg = findFileRecursive(extractDir, exeName);
          if (!foundFfmpeg) throw new Error('压缩包内未找到 ffmpeg 可执行文件。');

          const ffTmp = path.join(dir, `${exeName}.install.tmp`);
          fs.copyFileSync(foundFfmpeg, ffTmp);
          fs.renameSync(ffTmp, path.join(dir, exeName));

          const foundProbe = findFileRecursive(extractDir, probeName);
          if (foundProbe) {
            const pTmp = path.join(dir, `${probeName}.install.tmp`);
            fs.copyFileSync(foundProbe, pTmp);
            fs.renameSync(pTmp, path.join(dir, probeName));
          }
          installed.push('ffmpeg');
          onProgress?.({ tool: 'ffmpeg', stage: 'done', percent: 100, detail: 'ffmpeg 安装完成' });
        } finally {
          try { fs.rmSync(zipTmp, { force: true }); } catch {}
          try { fs.rmSync(extractDir, { recursive: true, force: true }); } catch {}
        }
      }

      versionCache.clear();
      const status = await detect(prefs);
      return { ok: true, installed, status };
    } catch (err) {
      const status = await detect(prefs);
      return { ok: false, error: err?.message || '内核准备失败。', installed, status };
    }
  }

  async function updateYtDlp(opts = {}) {
    const prefs = opts.prefs || {};
    const onProgress = opts.onProgress;
    const signal = opts.signal;
    const dir = toolsDir();
    fs.mkdirSync(dir, { recursive: true });

    try {
      onProgress?.({ tool: 'yt-dlp', stage: 'checking', percent: 5, detail: '正在连接 GitHub 获取官方 SHA-256 校验表…' });
      const sumsRes = await fetchImpl(OFFICIAL_LATEST_YTDLP_SUMS_URL, { redirect: 'follow', signal });
      if (!sumsRes || !sumsRes.ok) {
        throw new Error(`HTTP ${sumsRes?.status || 'ERR'}`);
      }
      const sumsText = await sumsRes.text();
      const targetName = platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
      const officialHash = parseSha256Sums(sumsText, targetName);
      if (!officialHash) {
        throw new Error('官方校验表中未找到目标文件哈希，已中止更新。');
      }

      const dest = path.join(dir, targetName);
      // Mirror download is safe here because expectedSha256 was fetched directly from official github.com
      await downloadAndVerify({
        urls: mirrorUrls(OFFICIAL_LATEST_YTDLP_URL),
        destPath: dest,
        expectedSha256: officialHash,
        fetchImpl,
        onProgress,
        tool: 'yt-dlp',
        signal,
      });

      versionCache.clear();
      const status = await detect(prefs);
      return { ok: true, status };
    } catch (err) {
      const status = await detect(prefs);
      const rawMsg = err?.message || '';
      const friendly = /SHA-256|校验/.test(rawMsg)
        ? rawMsg
        : `无法直连 GitHub 校验官方最新 yt-dlp 哈希（${rawMsg || '网络错误'}）。出于安全策略未跳过校验；可开启代理后重试，或点击「一键准备内核」使用已内置校验的稳定版，或在设置中手动指定 yt-dlp.exe。`;
      return { ok: false, error: friendly, status };
    }
  }

  return {
    detect,
    installMissing,
    updateYtDlp,
    toolsDir,
  };
}

module.exports = {
  PINNED_TOOLS,
  MIRROR_PREFIXES,
  parseSha256Sums,
  createVideoRuntime,
};
