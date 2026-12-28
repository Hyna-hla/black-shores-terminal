'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const { extractVideoLink, resolveVideoLink, isAllowedCoverUrl } = require('./video-links.cjs');

const MAX_CONCURRENT = 2;
const MAX_HISTORY = 100;
const MAX_EPISODES = 200;
const MAX_COVER_BYTES = 5 * 1024 * 1024;
const FINAL_PATH_PREFIX = 'BST_FINAL_PATH:';
const PROGRESS_TEMPLATE =
  'download:%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s';

const WINDOWS_RESERVED_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;
const ALLOWED_MEDIA_EXTS = new Set(['.mp4', '.m4a', '.mp3', '.mkv', '.webm', '.flv', '.mov', '.aac', '.ogg', '.opus', '.wav']);

function sanitizeOutputStem(title) {
  let s = String(title || '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
    .replace(/^_+/, '')
    .replace(/_+$/, '');
  if (s.length > 80) s = s.slice(0, 80).replace(/[. ]+$/g, '');
  if (!s) return 'video';
  if (WINDOWS_RESERVED_RE.test(s)) s = '_' + s;
  return s;
}

function escapeOuttmplLiteral(p) {
  return String(p || '').replace(/%/g, '%%');
}

function isPathInsideDir(targetPath, baseDir) {
  const resolvedTarget = path.resolve(targetPath);
  const resolvedBase = path.resolve(baseDir);
  if (process.platform === 'win32') {
    const tLow = resolvedTarget.toLowerCase();
    const bLow = resolvedBase.toLowerCase();
    const prefix = bLow.endsWith(path.sep) ? bLow : bLow + path.sep;
    return tLow.startsWith(prefix);
  }
  const rel = path.relative(resolvedBase, resolvedTarget);
  return Boolean(rel && !rel.startsWith('..') && !path.isAbsolute(rel));
}

function qualityLabel(height, fps) {
  const highFps = fps >= 50;
  if (height >= 2160) return highFps ? '4K60 超清' : '4K 超清 (2160P)';
  if (height >= 1440) return highFps ? '2K60 超清' : '2K 超清 (1440P)';
  if (height >= 1080) return highFps ? '1080P60 高帧率' : '1080P 高清';
  if (height >= 720) return highFps ? '720P60 高帧率' : '720P 高清';
  if (height >= 480) return '480P 清晰';
  if (height >= 360) return '360P 流畅';
  return `${height}P`;
}

function normalizeQualityOptions(info, site) {
  const rawFormats = Array.isArray(info?.formats) ? info.formats : [];
  const videoFormats = rawFormats.filter((f) => {
    if (!f || typeof f !== 'object' || !f.format_id) return false;
    if (f.vcodec === 'none') return false;
    const h = Number(f.height) || 0;
    return h >= 144;
  });

  const bestByBucket = new Map();
  let hasDashVideo = false;
  for (const f of videoFormats) {
    const height = Math.round(Number(f.height) || 0);
    const fps = Math.round(Number(f.fps) || 0);
    const hasAudio = Boolean(f.acodec && f.acodec !== 'none');
    if (!hasAudio) hasDashVideo = true;
    const fpsTier = fps >= 50 ? 'hi' : 'std';
    const key = `${height}_${fpsTier}`;
    const score = (Number(f.tbr) || Number(f.vbr) || 0) + (hasAudio ? 50 : 0) + (f.ext === 'mp4' ? 20 : 0);
    const prev = bestByBucket.get(key);
    if (!prev || score > prev.score) {
      bestByBucket.set(key, { f, height, fps, hasAudio, score });
    }
  }

  const sorted = [...bestByBucket.values()].sort((a, b) => {
    if (b.height !== a.height) return b.height - a.height;
    return b.fps - a.fps;
  });

  const needsBestMux = site === 'bilibili' ? hasDashVideo || videoFormats.length === 0 : hasDashVideo;
  const options = [
    {
      id: 'best',
      label: '最高画质（自动）',
      formatSelector: needsBestMux ? 'bestvideo+bestaudio/best' : 'bestvideo*+bestaudio/best',
      mode: 'video',
      height: sorted[0]?.height || 0,
      fps: sorted[0]?.fps || 0,
      needsFfmpeg: needsBestMux,
      ext: 'mp4',
      sizeBytes: null,
    },
  ];

  for (const entry of sorted) {
    const { f, height, fps, hasAudio } = entry;
    const fid = String(f.format_id);
    const size = Number(f.filesize || f.filesize_approx || 0) || null;
    // Include height-matched fallback so switching multi-P episodes never fails on codec-specific format_id
    const selector = hasAudio
      ? `${fid}/best[height<=${height}]/best`
      : `${fid}+bestaudio/bestvideo[height<=${height}]+bestaudio/best[height<=${height}]/best`;
    options.push({
      id: `v_${fid}`,
      label: qualityLabel(height, fps),
      formatSelector: selector,
      mode: 'video',
      height,
      fps,
      needsFfmpeg: !hasAudio,
      ext: 'mp4',
      sizeBytes: size,
    });
  }

  options.push(
    {
      id: 'audio_m4a',
      label: '仅音频（M4A 原声）',
      formatSelector: 'bestaudio[ext=m4a]/bestaudio/best',
      mode: 'audio-m4a',
      height: 0,
      fps: 0,
      needsFfmpeg: false,
      ext: 'm4a',
      sizeBytes: null,
    },
    {
      id: 'audio_mp3',
      label: '仅音频（MP3）',
      formatSelector: 'bestaudio/best',
      mode: 'audio-mp3',
      height: 0,
      fps: 0,
      needsFfmpeg: true,
      ext: 'mp3',
      sizeBytes: null,
    },
  );

  return options;
}

function parseFiniteNumber(raw) {
  const s = String(raw ?? '').trim();
  if (!s || s === 'NA' || s === 'N/A' || s === 'None') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseProgressLine(line) {
  const text = String(line || '').trim();
  if (!text.startsWith('download:')) return null;
  const parts = text.slice('download:'.length).split('|');
  if (parts.length < 6) return null;
  const pctRaw = parts[0].trim().replace(/%$/, '');
  const pctNum = parseFiniteNumber(pctRaw);
  const percent = pctNum === null ? null : Math.max(0, Math.min(100, pctNum));
  const speed = parts[1].trim();
  const eta = parts[2].trim();
  const downloadedBytes = parseFiniteNumber(parts[3]);
  const totalBytes = parseFiniteNumber(parts[4]) ?? parseFiniteNumber(parts[5]);
  return {
    percent,
    speed: speed && speed !== 'NA' && speed !== 'N/A' ? speed : '',
    eta: eta && eta !== 'NA' && eta !== 'N/A' ? eta : '',
    downloadedBytes,
    totalBytes,
  };
}

function translateYtDlpError(stderr, site) {
  const raw = String(stderr || '').trim();
  const low = raw.toLowerCase();

  if (low.includes('ffmpeg') && (low.includes('not installed') || low.includes('not found') || low.includes('merging'))) {
    return {
      message: '当前画质需要 ffmpeg 合并音视频，请先点击顶部「准备内核」安装 LGPL 版 ffmpeg。',
      action: 'install-ffmpeg',
    };
  }
  if (site === 'douyin' && (low.includes('fresh cookies') || low.includes('verify') || low.includes('captcha') || low.includes('unable to extract'))) {
    return {
      message: '抖音触发了访客验证或需要新鲜 Cookie，请点击下方按钮打开抖音窗口加载页面（如出现滑块请手动滑完）后重试；若仍失败可尝试更新 yt-dlp 内核。',
      action: 'login-douyin',
    };
  }
  if (
    site === 'bilibili' &&
    (low.includes('412') || low.includes('sign in') || low.includes('login') || low.includes('vip') || raw.includes('大会员') || raw.includes('登录'))
  ) {
    return {
      message: '该 B站视频或画质需要登录账号（或触发了频率校验），请先在「B站登录」窗口扫码登录后重试。',
      action: 'login-bilibili',
    };
  }
  if (low.includes('deleted') || low.includes('geo-restricted') || low.includes('video unavailable')) {
    return {
      message: '该视频可能已被删除、设为私密或存在地区限制，请确认在网页端可正常播放（或检查代理设置）。',
      action: null,
    };
  }
  if (low.includes('drm') || low.includes('paid') || raw.includes('付费') || raw.includes('版权')) {
    return {
      message: '该视频受平台版权保护或为付费内容，无法下载。',
      action: null,
    };
  }
  if (low.includes('timed out') || low.includes('connection') || low.includes('urlopen error') || low.includes('getaddrinfo')) {
    return {
      message: '网络连接失败或超时，请检查网络或代理设置后重试。',
      action: null,
    };
  }
  if (low.includes('unsupported url') || low.includes('not a valid url')) {
    return {
      message: '链接格式无效或该页面不含可下载视频。',
      action: null,
    };
  }
  const lastLine = raw.split(/\r?\n/).filter(Boolean).pop() || '';
  return {
    message: lastLine ? `解析/下载失败：${lastLine.slice(0, 180)}` : '解析或下载失败，可尝试更新 yt-dlp 内核后重试。',
    action: 'update-ytdlp',
  };
}

function defaultKillTree(child) {
  return new Promise((resolve) => {
    if (!child || !child.pid) return resolve();
    if (process.platform === 'win32') {
      execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, timeout: 4000 }, () => {
        try { child.kill(); } catch {}
        resolve();
      });
      return;
    }
    try { child.kill('SIGTERM'); } catch {}
    resolve();
  });
}

function createVideoDownloader(options = {}) {
  const resolveStorageRoot =
    typeof options.storageRoot === 'function' ? options.storageRoot : () => String(options.storageRoot || '');
  const defaultDownloadDir = options.defaultDownloadDir || path.join(resolveStorageRoot(), 'downloads');
  const runtime = options.runtime;
  const auth = options.auth;
  const spawnImpl = options.spawnImpl || ((bin, args, opts) => spawn(bin, args, { windowsHide: true, ...opts }));
  const killTreeImpl = options.killTreeImpl || defaultKillTree;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const openExternalPath = options.openExternalPath || (async () => '');
  const showInFolder = options.showInFolder || (() => {});
  const trashItem = options.trashItem || (async () => {});
  const onChange = typeof options.onChange === 'function' ? options.onChange : () => {};

  const activeChildren = new Map();
  const inFlightIds = new Set();
  const activeParseChildren = new Set();
  let runtimeProgress = null;
  let db = loadState();

  function dbPath() {
    return path.join(resolveStorageRoot(), 'video-downloads.json');
  }

  function defaultState() {
    return {
      version: 1,
      prefs: {
        saveDir: defaultDownloadDir,
        proxy: '',
        customYtDlpPath: '',
        customFfmpegPath: '',
        defaultQuality: 'best',
      },
      tasks: [],
    };
  }

  function loadState() {
    const file = dbPath();
    if (!fs.existsSync(file)) return defaultState();
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad db');
      const base = defaultState();
      const prefs = { ...base.prefs, ...(parsed.prefs || {}) };
      if (!prefs.saveDir || typeof prefs.saveDir !== 'string') prefs.saveDir = defaultDownloadDir;
      const tasks = Array.isArray(parsed.tasks)
        ? parsed.tasks.slice(0, MAX_HISTORY).map((t) => {
            if (!t || typeof t !== 'object') return null;
            const active = t.status === 'queued' || t.status === 'downloading' || t.status === 'merging';
            return {
              ...t,
              status: active ? 'canceled' : t.status || 'canceled',
              stageText: active ? '上次退出时中断，可点击重试' : t.stageText || '',
              speed: '',
              eta: '',
            };
          }).filter(Boolean)
        : [];
      return { version: 1, prefs, tasks };
    } catch {
      try {
        fs.copyFileSync(file, file + '.corrupt');
      } catch {}
      return defaultState();
    }
  }

  function saveState() {
    const file = dbPath();
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      const trimmed = {
        version: 1,
        prefs: db.prefs,
        tasks: db.tasks.slice(0, MAX_HISTORY),
      };
      fs.writeFileSync(tmp, JSON.stringify(trimmed, null, 2), { encoding: 'utf8', flush: true });
      fs.renameSync(tmp, file);
    } catch {}
  }

  function emitChange() {
    onChange();
  }

  async function fetchCoverDataUrl(coverUrl, site) {
    const raw = String(coverUrl || '').trim();
    const upgraded = raw.startsWith('http://') ? 'https://' + raw.slice('http://'.length) : raw;
    if (!isAllowedCoverUrl(upgraded) || typeof fetchImpl !== 'function') return '';
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
    try {
      const referer = site === 'bilibili' ? 'https://www.bilibili.com/' : 'https://www.douyin.com/';
      const res = await fetchImpl(upgraded, {
        redirect: 'follow',
        headers: { Referer: referer },
        signal: ctrl?.signal,
      });
      if (!res || !res.ok) return '';
      const ct = String(res.headers?.get?.('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!ct.startsWith('image/')) return '';
      const declared = Number(res.headers?.get?.('content-length') || 0);
      if (declared > MAX_COVER_BYTES) return '';
      const ab = await res.arrayBuffer();
      if (!ab || ab.byteLength === 0 || ab.byteLength > MAX_COVER_BYTES) return '';
      return `data:${ct};base64,${Buffer.from(ab).toString('base64')}`;
    } catch {
      return '';
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function getSnapshot() {
    const [rt, authStatus] = await Promise.all([
      runtime ? runtime.detect(db.prefs) : { ytDlp: { found: false }, ffmpeg: { found: false }, ready: false, canMux: false },
      auth ? auth.getStatus() : { bilibili: { loggedIn: false, label: '未登录' }, douyin: { loggedIn: false, label: '未登录' } },
    ]);
    return {
      runtime: rt,
      runtimeProgress,
      auth: authStatus,
      prefs: { ...db.prefs },
      tasks: db.tasks.map((t) => ({ ...t })),
    };
  }

  function setRuntimeProgress(p) {
    runtimeProgress = p;
    emitChange();
  }

  function proxyArgs() {
    const p = String(db.prefs.proxy || '').trim();
    return p ? ['--proxy', p] : [];
  }

  function runYtDlpJson(ytDlpPath, args, timeoutMs = 45000) {
    return new Promise((resolve) => {
      const child = spawnImpl(ytDlpPath, args, { env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
      activeParseChildren.add(child);
      let out = '';
      let err = '';
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        killTreeImpl(child);
      }, timeoutMs);
      child.stdout?.on('data', (chunk) => { out += chunk.toString('utf8'); });
      child.stderr?.on('data', (chunk) => { err += chunk.toString('utf8'); });
      child.on('error', (e) => {
        clearTimeout(timer);
        activeParseChildren.delete(child);
        resolve({ code: -1, stdout: out, stderr: err || e.message, timedOut });
      });
      child.on('close', (exitCode) => {
        clearTimeout(timer);
        activeParseChildren.delete(child);
        resolve({ code: exitCode ?? -1, stdout: out, stderr: err, timedOut });
      });
    });
  }

  function parseLastJsonLine(stdout) {
    const lines = String(stdout || '').trim().split(/\r?\n/).filter(Boolean);
    if (!lines.length) return null;
    try {
      return JSON.parse(lines[lines.length - 1]);
    } catch {
      return null;
    }
  }

  async function parse(rawInput) {
    const link = await resolveVideoLink(rawInput, { fetchImpl });
    if (!link.ok) {
      return { ok: false, error: link.message, code: link.code, action: null };
    }

    const rt = await runtime.detect(db.prefs);
    if (!rt.ytDlp.found) {
      return {
        ok: false,
        error: '尚未准备好下载内核 yt-dlp，请先点击顶部「一键准备内核」。',
        action: 'install-ytdlp',
      };
    }

    return auth.withTempCookieFile(link.site, async (cookiePath) => {
      const commonArgs = [
        '--dump-single-json',
        '--no-warnings',
        '--encoding',
        'utf-8',
        ...proxyArgs(),
        ...(cookiePath ? ['--cookies', cookiePath] : []),
      ];

      // Always fetch single-episode formats via --no-playlist (fast, avoids 200-ep playurl storm / HTTP 412)
      const singleRes = await runYtDlpJson(rt.ytDlp.path, [...commonArgs, '--no-playlist', '--', link.url], 45000);
      if (singleRes.timedOut) {
        return { ok: false, error: '链接解析超时，请检查网络连接或代理设置后重试。', action: null };
      }
      if (singleRes.code !== 0 || !singleRes.stdout.trim()) {
        const mapped = translateYtDlpError(singleRes.stderr, link.site);
        return { ok: false, error: mapped.message, action: mapped.action };
      }

      const targetInfo = parseLastJsonLine(singleRes.stdout);
      if (!targetInfo || typeof targetInfo !== 'object') {
        return { ok: false, error: '解析结果格式异常，请稍后重试或更新 yt-dlp 内核。', action: 'update-ytdlp' };
      }

      // For Bilibili, optionally probe multi-P episodes via fast --flat-playlist without triggering playurl per episode
      let episodes = [];
      if (link.site === 'bilibili') {
        const baseUrl = link.url.split('?')[0];
        const flatRes = await runYtDlpJson(
          rt.ytDlp.path,
          [...commonArgs, '--flat-playlist', '--yes-playlist', '--playlist-end', String(MAX_EPISODES), '--', baseUrl],
          20000,
        );
        const flatJson = flatRes.code === 0 ? parseLastJsonLine(flatRes.stdout) : null;
        if (flatJson && Array.isArray(flatJson.entries) && flatJson.entries.length > 1) {
          episodes = flatJson.entries.filter(Boolean).slice(0, MAX_EPISODES).map((ent, idx) => {
            const fallbackUrl = `${baseUrl}?p=${idx + 1}`;
            const rawEpUrl = String(ent.webpage_url || ent.url || '');
            const checked = rawEpUrl ? extractVideoLink(rawEpUrl) : null;
            const safeUrl = checked && checked.ok && !checked.isShort && checked.site === 'bilibili' ? checked.url : fallbackUrl;
            return {
              index: idx + 1,
              title: String(ent.title || `P${idx + 1}`),
              duration: Number(ent.duration) || 0,
              url: safeUrl,
            };
          });
        }
      }

      const qualities = normalizeQualityOptions(targetInfo, link.site);
      const coverUrl = String(targetInfo.thumbnail || '');
      const coverDataUrl = await fetchCoverDataUrl(coverUrl, link.site);

      return {
        ok: true,
        item: {
          site: link.site,
          siteLabel: link.site === 'bilibili' ? 'B站' : '抖音',
          url: link.url,
          videoId: String(targetInfo.id || ''),
          title: String(targetInfo.title || '未命名视频'),
          author: String(targetInfo.uploader || targetInfo.channel || ''),
          duration: Number(targetInfo.duration) || 0,
          coverDataUrl,
          qualities,
          episodes,
          selectedEpisode: link.page && episodes.length ? Math.min(link.page, episodes.length) : episodes.length ? 1 : null,
          canMux: rt.canMux,
        },
      };
    });
  }

  function cleanupPartFiles(saveDir, stem) {
    if (!saveDir || !stem) return;
    let names;
    try {
      names = fs.readdirSync(saveDir);
    } catch {
      return;
    }
    const prefix = stem + '.';
    for (const name of names) {
      if (
        name.startsWith(prefix) &&
        (/\.(?:part(?:-Frag\d+)?|ytdl)$/i.test(name) || /\.temp\.[^.]+$/i.test(name))
      ) {
        try { fs.rmSync(path.join(saveDir, name), { force: true }); } catch {}
      }
    }
  }

  function uniqueStem(saveDir, rawStem, excludeTaskId) {
    const base = sanitizeOutputStem(rawStem);
    let existingNames = [];
    try {
      existingNames = fs.readdirSync(saveDir);
    } catch {}
    const lowNames = existingNames.map((n) => n.toLowerCase());
    const claimedStems = new Set(
      db.tasks
        .filter((t) => t.id !== excludeTaskId && t.saveDir === saveDir && t.fileStem && inFlightIds.has(t.id))
        .map((t) => t.fileStem.toLowerCase()),
    );

    const isTaken = (cand) => {
      const low = cand.toLowerCase();
      if (claimedStems.has(low)) return true;
      const dotPrefix = low + '.';
      return lowNames.some((n) => n.startsWith(dotPrefix));
    };

    let candidate = base;
    let n = 2;
    while (isTaken(candidate) && n <= 999) {
      candidate = `${base} (${n++})`;
    }
    return candidate;
  }

  async function runTask(task) {
    let stem = '';
    try {
      const checkedUrl = extractVideoLink(task.url);
      if (!checkedUrl.ok || checkedUrl.isShort || checkedUrl.site !== task.site) {
        task.status = 'error';
        task.error = checkedUrl.message || '下载链接无效或不受支持。';
        saveState();
        emitChange();
        return;
      }
      task.url = checkedUrl.url;

      const rt = await runtime.detect(db.prefs);
      if (task.status === 'canceled') return;

      if (!rt.ytDlp.found) {
        task.status = 'error';
        task.error = '缺少 yt-dlp 内核，请先准备内核后重试。';
        task.action = 'install-ytdlp';
        saveState();
        emitChange();
        return;
      }
      if (task.needsFfmpeg && !rt.ffmpeg.found) {
        task.status = 'error';
        task.error = '当前任务需要 ffmpeg 合并音视频，请先准备内核后重试。';
        task.action = 'install-ffmpeg';
        saveState();
        emitChange();
        return;
      }

      try {
        fs.mkdirSync(task.saveDir, { recursive: true });
      } catch (e) {
        task.status = 'error';
        task.error = `无法创建保存目录：${e.message}`;
        saveState();
        emitChange();
        return;
      }

      if (task.status === 'canceled') return;
      task.status = 'downloading';
      task.stageText = '正在连接视频流…';
      task.percent = 0;
      task.error = '';
      task.action = null;
      stem = uniqueStem(task.saveDir, task.title + (task.episodeIndex ? ` P${task.episodeIndex}` : ''), task.id);
      task.fileStem = stem;
      saveState();
      emitChange();

      const outputTemplate = `${escapeOuttmplLiteral(path.join(task.saveDir, stem))}.%(ext)s`;

      await auth.withTempCookieFile(task.site, async (cookiePath) => {
        if (task.status === 'canceled') return;
        const args = [
          '--no-playlist',
          '--no-warnings',
          '--newline',
          '--no-simulate',
          '--windows-filenames',
          '--no-overwrites',
          '--encoding',
          'utf-8',
          '--progress-template',
          PROGRESS_TEMPLATE,
          '--print',
          `after_move:${FINAL_PATH_PREFIX}%(filepath)s`,
          ...proxyArgs(),
          ...(cookiePath ? ['--cookies', cookiePath] : []),
          ...(rt.ffmpeg.found ? ['--ffmpeg-location', path.dirname(rt.ffmpeg.path)] : []),
        ];

        if (task.mode === 'audio-mp3') {
          args.push('-f', task.formatSelector || 'bestaudio/best', '-x', '--audio-format', 'mp3');
        } else if (task.mode === 'audio-m4a') {
          args.push('-f', task.formatSelector || 'bestaudio[ext=m4a]/bestaudio/best');
        } else {
          args.push('-f', task.formatSelector || 'bestvideo+bestaudio/best', '--merge-output-format', 'mp4');
        }

        args.push('-o', outputTemplate, '--', task.url);

        let stderrBuf = '';
        let stdoutRemainder = '';
        let finalPath = '';

        await new Promise((resolve) => {
          const child = spawnImpl(rt.ytDlp.path, args, { env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
          activeChildren.set(task.id, child);

          const handleLine = (line) => {
            const trimmed = line.trim();
            if (!trimmed) return;
            if (trimmed.startsWith(FINAL_PATH_PREFIX)) {
              finalPath = trimmed.slice(FINAL_PATH_PREFIX.length).trim();
              return;
            }
            if (trimmed.startsWith('[Merger]') || trimmed.startsWith('[ExtractAudio]') || trimmed.startsWith('[Fixup')) {
              task.status = 'merging';
              task.stageText = trimmed.startsWith('[ExtractAudio]') ? '正在转换音频格式…' : '正在合并音视频…';
              task.percent = 99;
              emitChange();
              return;
            }
            const prog = parseProgressLine(trimmed);
            if (prog) {
              if (prog.percent !== null) task.percent = prog.percent;
              task.speed = prog.speed;
              task.eta = prog.eta;
              task.downloadedBytes = prog.downloadedBytes;
              task.totalBytes = prog.totalBytes;
              task.stageText = prog.speed ? `下载中 · ${prog.speed}${prog.eta ? ` · 剩余 ${prog.eta}` : ''}` : '下载中…';
              emitChange();
            }
          };

          child.stdout?.on('data', (chunk) => {
            stdoutRemainder += chunk.toString('utf8');
            const lines = stdoutRemainder.split(/\r?\n/);
            stdoutRemainder = lines.pop() || '';
            for (const ln of lines) handleLine(ln);
          });

          child.stderr?.on('data', (chunk) => {
            stderrBuf += chunk.toString('utf8');
            if (stderrBuf.length > 8192) stderrBuf = stderrBuf.slice(-8192);
          });

          child.on('error', (err) => {
            stderrBuf += '\n' + err.message;
            activeChildren.delete(task.id);
            resolve(-1);
          });

          child.on('close', (exitCode) => {
            if (stdoutRemainder) handleLine(stdoutRemainder);
            activeChildren.delete(task.id);
            if (task.status === 'canceled') {
              resolve(exitCode ?? 1);
              return;
            }
            if (exitCode === 0) {
              task.status = 'done';
              task.percent = 100;
              task.speed = '';
              task.eta = '';
              task.stageText = '已完成';
              if (finalPath) task.outputPath = finalPath;
              else {
                for (const ext of ['mp4', 'm4a', 'mp3', 'mkv', 'webm']) {
                  const guess = path.join(task.saveDir, `${stem}.${ext}`);
                  if (fs.existsSync(guess)) {
                    task.outputPath = guess;
                    break;
                  }
                }
              }
              task.finishedAt = Date.now();
            } else {
              const mapped = translateYtDlpError(stderrBuf, task.site);
              task.status = 'error';
              task.speed = '';
              task.eta = '';
              task.error = mapped.message;
              task.action = mapped.action;
              task.stageText = '下载失败';
              cleanupPartFiles(task.saveDir, stem);
            }
            resolve(exitCode ?? -1);
          });
        });
      });
    } finally {
      inFlightIds.delete(task.id);
      if (task.status === 'canceled' && stem) {
        cleanupPartFiles(task.saveDir, stem);
      }
      saveState();
      emitChange();
      pumpQueue();
    }
  }

  function pumpQueue() {
    while (inFlightIds.size < MAX_CONCURRENT) {
      const next = db.tasks.find((t) => t.status === 'queued' && !inFlightIds.has(t.id));
      if (!next) break;
      inFlightIds.add(next.id);
      next.status = 'downloading';
      runTask(next);
    }
  }

  async function enqueue(payload = {}) {
    const rawUrl = String(payload.url || '').trim();
    const site = payload.site === 'douyin' ? 'douyin' : payload.site === 'bilibili' ? 'bilibili' : '';
    if (!rawUrl || !site) {
      return { ok: false, error: '无效的下载任务参数。' };
    }
    const checked = extractVideoLink(rawUrl);
    if (!checked.ok || checked.isShort || checked.site !== site) {
      return { ok: false, error: checked.message || '仅支持有效的 B站 或 抖音 视频链接。' };
    }

    const rt = await runtime.detect(db.prefs);
    if (!rt.ytDlp.found) {
      return { ok: false, error: '尚未准备好下载内核 yt-dlp，请先点击顶部「一键准备内核」。', action: 'install-ytdlp' };
    }
    const needsFfmpeg = Boolean(payload.needsFfmpeg || payload.mode === 'audio-mp3');
    if (needsFfmpeg && !rt.ffmpeg.found) {
      return {
        ok: false,
        error: '所选画质/格式需要 ffmpeg 合并音视频或转码，请先点击顶部「准备内核」安装 LGPL 版 ffmpeg。',
        action: 'install-ffmpeg',
      };
    }

    const saveDir = String(payload.saveDir || db.prefs.saveDir || defaultDownloadDir).trim() || defaultDownloadDir;
    if (payload.qualityId) {
      db.prefs.defaultQuality = String(payload.qualityId);
    }

    const task = {
      id: `vd-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      url: checked.url,
      site,
      siteLabel: site === 'bilibili' ? 'B站' : '抖音',
      title: String(payload.title || '未命名视频').slice(0, 160),
      qualityId: String(payload.qualityId || 'best'),
      qualityLabel: String(payload.qualityLabel || '最高画质'),
      formatSelector: String(payload.formatSelector || 'bestvideo+bestaudio/best'),
      mode: payload.mode || 'video',
      needsFfmpeg,
      episodeIndex: Number.isInteger(payload.episodeIndex) ? payload.episodeIndex : null,
      episodeTitle: payload.episodeTitle ? String(payload.episodeTitle).slice(0, 120) : '',
      saveDir,
      fileStem: '',
      outputPath: '',
      status: 'queued',
      stageText: '等待下载…',
      percent: 0,
      speed: '',
      eta: '',
      error: '',
      action: null,
      createdAt: Date.now(),
      finishedAt: 0,
    };

    db.tasks.unshift(task);
    if (db.tasks.length > MAX_HISTORY) db.tasks.length = MAX_HISTORY;
    saveState();
    emitChange();
    pumpQueue();
    return { ok: true, taskId: task.id };
  }

  async function cancel(taskId) {
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task) return { ok: false, error: '未找到该任务。' };
    if (task.status === 'done') return { ok: false, error: '任务已完成。' };
    task.status = 'canceled';
    task.stageText = '已取消';
    task.speed = '';
    task.eta = '';
    const child = activeChildren.get(taskId);
    if (child) {
      activeChildren.delete(taskId);
      await killTreeImpl(child);
    }
    inFlightIds.delete(taskId);
    cleanupPartFiles(task.saveDir, task.fileStem);
    saveState();
    emitChange();
    pumpQueue();
    return { ok: true };
  }

  async function retry(taskId) {
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task) return { ok: false, error: '未找到该任务。' };
    if (task.status === 'downloading' || task.status === 'merging' || task.status === 'queued') {
      return { ok: false, error: '任务已在队列中。' };
    }
    const checked = extractVideoLink(task.url);
    if (!checked.ok || checked.isShort || checked.site !== task.site) {
      return { ok: false, error: checked.message || '该记录的链接无效，无法重试。' };
    }
    const rt = await runtime.detect(db.prefs);
    if (!rt.ytDlp.found) {
      return { ok: false, error: '尚未准备好下载内核 yt-dlp。', action: 'install-ytdlp' };
    }
    if (task.needsFfmpeg && !rt.ffmpeg.found) {
      return { ok: false, error: '需要 ffmpeg 才能合并音视频。', action: 'install-ffmpeg' };
    }
    task.url = checked.url;
    task.status = 'queued';
    task.stageText = '等待重试…';
    task.percent = 0;
    task.speed = '';
    task.eta = '';
    task.error = '';
    task.action = null;
    saveState();
    emitChange();
    pumpQueue();
    return { ok: true };
  }

  async function remove(taskId, deleteFile = false) {
    const idx = db.tasks.findIndex((t) => t.id === taskId);
    if (idx < 0) return { ok: false, error: '未找到该记录。' };
    const task = db.tasks[idx];
    if (activeChildren.has(taskId) || inFlightIds.has(taskId)) {
      await cancel(taskId);
    }
    if (
      deleteFile &&
      task.outputPath &&
      task.saveDir &&
      isPathInsideDir(task.outputPath, task.saveDir) &&
      fs.existsSync(task.outputPath)
    ) {
      try {
        await trashItem(task.outputPath);
      } catch {
        return { ok: false, error: '无法将文件移至回收站，可能正被其他程序占用。' };
      }
    }
    db.tasks.splice(idx, 1);
    saveState();
    emitChange();
    return { ok: true };
  }

  async function clearCompleted() {
    db.tasks = db.tasks.filter((t) => t.status === 'queued' || t.status === 'downloading' || t.status === 'merging');
    saveState();
    emitChange();
    return { ok: true };
  }

  async function openFile(taskId) {
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task || !task.outputPath || !task.saveDir) return { ok: false, error: '该记录没有可打开的本地文件。' };
    if (!isPathInsideDir(task.outputPath, task.saveDir)) {
      return { ok: false, error: '文件路径不在保存目录内，已拒绝打开。' };
    }
    const ext = path.extname(task.outputPath).toLowerCase();
    if (!ALLOWED_MEDIA_EXTS.has(ext)) {
      return { ok: false, error: '仅允许打开音视频媒体文件，已拒绝打开该文件类型。' };
    }
    if (!fs.existsSync(task.outputPath)) {
      return { ok: false, error: '文件不存在，可能已被移动或移除。' };
    }
    const err = await openExternalPath(task.outputPath);
    return err ? { ok: false, error: `打开文件失败：${err}` } : { ok: true };
  }

  async function openFolder(taskId) {
    const openDirChecked = async (dir) => {
      try {
        if (!fs.statSync(dir).isDirectory()) return { ok: false, error: '目标路径不是有效目录。' };
      } catch {
        return { ok: false, error: '目录不存在。' };
      }
      const err = await openExternalPath(dir);
      return err ? { ok: false, error: `无法打开目录：${err}` } : { ok: true };
    };

    if (taskId) {
      const task = db.tasks.find((t) => t.id === taskId);
      if (!task) return { ok: false, error: '未找到该记录。' };
      if (task.outputPath && task.saveDir && isPathInsideDir(task.outputPath, task.saveDir) && fs.existsSync(task.outputPath)) {
        showInFolder(task.outputPath);
        return { ok: true };
      }
      if (task.saveDir) return openDirChecked(task.saveDir);
      return { ok: false, error: '文件与目录均已不存在。' };
    }
    const dir = db.prefs.saveDir || defaultDownloadDir;
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch (e) {
      return { ok: false, error: `无法创建下载目录：${e.message}` };
    }
    return openDirChecked(dir);
  }

  async function updatePrefs(patch = {}) {
    if (typeof patch.saveDir === 'string' && patch.saveDir.trim()) {
      db.prefs.saveDir = path.resolve(patch.saveDir.trim());
    }
    if (typeof patch.proxy === 'string') {
      const p = patch.proxy.trim();
      if (p && !/^(https?|socks5h?):\/\/[^\s]+$/i.test(p)) {
        return { ok: false, error: '代理地址格式无效，示例：http://127.0.0.1:7890' };
      }
      db.prefs.proxy = p;
    }
    if (typeof patch.customYtDlpPath === 'string') {
      db.prefs.customYtDlpPath = patch.customYtDlpPath.trim();
    }
    if (typeof patch.customFfmpegPath === 'string') {
      db.prefs.customFfmpegPath = patch.customFfmpegPath.trim();
    }
    if (typeof patch.defaultQuality === 'string' && patch.defaultQuality.trim()) {
      db.prefs.defaultQuality = patch.defaultQuality.trim();
    }
    saveState();
    emitChange();
    return { ok: true, snapshot: await getSnapshot() };
  }

  async function shutdown() {
    const kills = [];
    const interrupted = [];
    for (const [taskId, child] of activeChildren.entries()) {
      const task = db.tasks.find((t) => t.id === taskId);
      if (task) {
        task.status = 'canceled';
        task.stageText = '软件退出时已中止';
        task.speed = '';
        task.eta = '';
        interrupted.push(task);
      }
      kills.push(killTreeImpl(child));
    }
    activeChildren.clear();

    for (const parseChild of activeParseChildren) {
      kills.push(killTreeImpl(parseChild));
    }
    activeParseChildren.clear();

    for (const t of db.tasks) {
      if (t.status === 'queued' || inFlightIds.has(t.id)) {
        t.status = 'canceled';
        t.stageText = '软件退出时已中止';
        t.speed = '';
        t.eta = '';
        if (t.fileStem && !interrupted.includes(t)) interrupted.push(t);
      }
    }
    inFlightIds.clear();

    await Promise.allSettled(kills);
    for (const t of interrupted) {
      cleanupPartFiles(t.saveDir, t.fileStem);
    }
    saveState();
    auth?.closeWindows?.();
    auth?.cleanupTempCookies?.();
  }

  return {
    getSnapshot,
    setRuntimeProgress,
    parse,
    enqueue,
    cancel,
    retry,
    remove,
    clearCompleted,
    openFile,
    openFolder,
    updatePrefs,
    shutdown,
  };
}

module.exports = {
  MAX_CONCURRENT,
  MAX_HISTORY,
  normalizeQualityOptions,
  parseProgressLine,
  translateYtDlpError,
  sanitizeOutputStem,
  createVideoDownloader,
};
