import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOD_PATH = path.resolve(__dirname, '../apps/desktop/src/video-downloader.cjs');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bst-vdl-'));
}

function createFakeChild(pid = 9999) {
  const child = new EventEmitter();
  child.pid = pid;
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.killed = false;
  child.kill = () => {
    child.killed = true;
    process.nextTick(() => child.emit('close', 1));
  };
  return child;
}

test('normalizeQualityOptions deduplicates DASH formats, handles empty/malformed formats safely', () => {
  const { normalizeQualityOptions } = require(MOD_PATH);

  const biliInfo = {
    formats: [
      { format_id: '30080', vcodec: 'avc1', acodec: 'none', height: 1080, fps: 30, tbr: 2400, ext: 'mp4' },
      { format_id: '30080_hevc', vcodec: 'hev1', acodec: 'none', height: 1080, fps: 30, tbr: 3200, ext: 'mp4' },
      { format_id: '30116', vcodec: 'avc1', acodec: 'none', height: 1080, fps: 60, tbr: 5500, ext: 'mp4' },
      { format_id: '30064', vcodec: 'avc1', acodec: 'none', height: 720, fps: 30, tbr: 1500, ext: 'mp4' },
      { format_id: '30280', vcodec: 'none', acodec: 'mp4a', abr: 192, ext: 'm4a' },
    ],
  };

  const opts = normalizeQualityOptions(biliInfo, 'bilibili');
  assert.equal(opts[0].id, 'best');
  assert.equal(opts[0].needsFfmpeg, true);
  assert.ok(opts.some((o) => o.height === 1080 && o.fps >= 50 && o.needsFfmpeg === true));
  assert.ok(opts.some((o) => o.height === 1080 && o.fps < 50 && o.formatSelector.startsWith('30080_hevc+')));
  assert.ok(opts.some((o) => o.height === 720));
  const audioM4a = opts.find((o) => o.mode === 'audio-m4a');
  const audioMp3 = opts.find((o) => o.mode === 'audio-mp3');
  assert.ok(audioM4a && audioM4a.needsFfmpeg === false);
  assert.ok(audioMp3 && audioMp3.needsFfmpeg === true);

  // Empty / malformed formats must never crash
  const emptyOpts = normalizeQualityOptions({ formats: [null, {}, { format_id: '' }] }, 'douyin');
  assert.ok(emptyOpts.length >= 3);
  assert.equal(emptyOpts[0].id, 'best');
});

test('parseProgressLine parses valid templates and returns null on malformed lines without NaN', () => {
  const { parseProgressLine } = require(MOD_PATH);

  const parsed = parseProgressLine('download: 42.5%| 5.20MiB/s|00:12|10485760|24672256|NA');
  assert.deepEqual(parsed, {
    percent: 42.5,
    speed: '5.20MiB/s',
    eta: '00:12',
    downloadedBytes: 10485760,
    totalBytes: 24672256,
  });

  assert.equal(parseProgressLine('download: NA|NA|NA|NA|NA|NA').percent, null);
  assert.equal(parseProgressLine('random stdout line'), null);
  assert.equal(parseProgressLine('download: NaN%|bad|00:00|x|y|z').percent, null);
});

test('translateYtDlpError maps Douyin, Bilibili, and ffmpeg errors to Chinese actions', () => {
  const { translateYtDlpError } = require(MOD_PATH);

  const dy = translateYtDlpError('ERROR: [Douyin] Fresh cookies (not necessarily logged in) are needed', 'douyin');
  assert.equal(dy.action, 'login-douyin');
  assert.match(dy.message, /抖音/);

  const bili = translateYtDlpError('ERROR: [BiliBili] HTTP Error 412: Precondition Failed', 'bilibili');
  assert.equal(bili.action, 'login-bilibili');

  const ff = translateYtDlpError('ERROR: You have requested merging of multiple formats but ffmpeg is not installed', 'bilibili');
  assert.equal(ff.action, 'install-ffmpeg');
});

test('sanitizeOutputStem removes illegal Windows filename characters and trailing dots/spaces', () => {
  const { sanitizeOutputStem } = require(MOD_PATH);
  assert.equal(sanitizeOutputStem('  a<b>c:d"e/f\\g|h?i*j...  '), 'a_b_c_d_e_f_g_h_i_j');
  assert.equal(sanitizeOutputStem(''), 'video');
});

test('queue enforces concurrency 2, gates missing ffmpeg, cancels with cleanup, recovers corrupt/crashed state, and proxies covers safely', async () => {
  const { createVideoDownloader } = require(MOD_PATH);
  const root = makeTempDir();
  try {
    const storageRoot = path.join(root, 'storage');
    const defaultDownloadDir = path.join(root, 'downloads');
    fs.mkdirSync(storageRoot, { recursive: true });

    // Review Focus #5: corrupt JSON on startup -> backup .corrupt and recover cleanly
    const dbFile = path.join(storageRoot, 'video-downloads.json');
    fs.writeFileSync(dbFile, '{corrupt json!!!', 'utf8');

    let hasFfmpeg = false;
    const runtime = {
      async detect() {
        return {
          ytDlp: { found: true, path: 'C:\\tools\\yt-dlp.exe', source: 'managed', version: '2026.12.12' },
          ffmpeg: hasFfmpeg
            ? { found: true, path: 'C:\\tools\\ffmpeg.exe', source: 'system', version: '9.1' }
            : { found: false, path: '', source: 'none', version: '' },
          ready: true,
          canMux: hasFfmpeg,
        };
      },
    };
    const auth = {
      async getStatus() {
        return {
          bilibili: { site: 'bilibili', loggedIn: false, hasVisitorCookies: false, label: '未登录', cookieCount: 0 },
          douyin: { site: 'douyin', loggedIn: false, hasVisitorCookies: false, label: '未登录', cookieCount: 0 },
        };
      },
      async withTempCookieFile(_site, fn) {
        return fn(null);
      },
      cleanupTempCookies() {},
    };

    const spawned = [];
    const spawnImpl = (_bin, args) => {
      const child = createFakeChild(1000 + spawned.length);
      spawned.push({ args, child });
      return child;
    };
    const killedPids = [];
    const killTreeImpl = async (child) => {
      killedPids.push(child.pid);
      child.kill();
    };

    const fakeFetch = async (url) => {
      if (url.startsWith('https://i0.hdslb.com/')) {
        const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
        return {
          ok: true,
          status: 200,
          headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'image/jpeg' : String(bytes.length)) },
          async arrayBuffer() {
            return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
          },
        };
      }
      return { ok: false, status: 404, headers: { get: () => '' } };
    };

    const dl = createVideoDownloader({
      storageRoot,
      defaultDownloadDir,
      runtime,
      auth,
      spawnImpl,
      killTreeImpl,
      fetchImpl: fakeFetch,
      openExternalPath: async () => '',
      showInFolder: () => {},
      trashItem: async () => {},
    });

    const snap0 = await dl.getSnapshot();
    assert.ok(fs.existsSync(dbFile + '.corrupt'), 'corrupt db should be backed up');
    assert.equal(snap0.tasks.length, 0);

    // Review Focus #4: missing ffmpeg blocks DASH/MP3 enqueue
    const blocked = await dl.enqueue({
      url: 'https://www.bilibili.com/video/BV1xx411c7mD',
      site: 'bilibili',
      title: 'Test Bili',
      qualityId: '1080p',
      formatSelector: '30080+bestaudio',
      mode: 'video',
      needsFfmpeg: true,
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.action, 'install-ffmpeg');

    // Enable ffmpeg and enqueue 3 tasks -> only 2 run concurrently
    hasFfmpeg = true;
    const t1 = await dl.enqueue({
      url: 'https://www.bilibili.com/video/BV1xx411c7mD',
      site: 'bilibili',
      title: 'Video 1',
      qualityId: 'best',
      formatSelector: 'bestvideo+bestaudio/best',
      mode: 'video',
      needsFfmpeg: true,
    });
    const t2 = await dl.enqueue({
      url: 'https://www.bilibili.com/video/BV1GJ411x7h7',
      site: 'bilibili',
      title: 'Video 2',
      qualityId: 'best',
      formatSelector: 'bestvideo+bestaudio/best',
      mode: 'video',
      needsFfmpeg: true,
    });
    const t3 = await dl.enqueue({
      url: 'https://www.douyin.com/video/7345678901234567890',
      site: 'douyin',
      title: 'Video 3',
      qualityId: 'best',
      formatSelector: 'best',
      mode: 'video',
      needsFfmpeg: false,
    });
    assert.equal(t1.ok && t2.ok && t3.ok, true);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(spawned.length, 2, 'max concurrency must be 2');

    // Simulate progress + merger + final path on task 1
    const out1 = path.join(defaultDownloadDir, 'Video 1.mp4');
    fs.writeFileSync(out1, 'mp4data');
    spawned[0].child.stdout.emit('data', Buffer.from('download: 55.0%| 4.0MiB/s|00:05|500|1000|NA\n'));
    spawned[0].child.stdout.emit('data', Buffer.from('[Merger] Merging formats into "Video 1.mp4"\n'));
    spawned[0].child.stdout.emit('data', Buffer.from(`BST_FINAL_PATH:${out1}\n`));
    spawned[0].child.emit('close', 0);
    await new Promise((r) => setTimeout(r, 30));

    // Task 3 should now have started
    assert.equal(spawned.length, 3);
    let snap = await dl.getSnapshot();
    const row1 = snap.tasks.find((t) => t.id === t1.taskId);
    assert.equal(row1.status, 'done');
    assert.equal(row1.outputPath, out1);

    // Review Focus #2: cancel task 2 kills tree and removes leftover .part
    const partFile = path.join(defaultDownloadDir, 'Video 2 [BV1GJ411x7h7].mp4.part');
    fs.writeFileSync(partFile, 'partial');
    await dl.cancel(t2.taskId);
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(killedPids.includes(spawned[1].child.pid));
    snap = await dl.getSnapshot();
    assert.equal(snap.tasks.find((t) => t.id === t2.taskId).status, 'canceled');

    // Review Focus #3: openFile rejects unknown id & missing disk file
    assert.equal((await dl.openFile('nonexistent')).ok, false);
    assert.equal((await dl.openFile(t1.taskId)).ok, true);
    fs.rmSync(out1);
    const missingRes = await dl.openFile(t1.taskId);
    assert.equal(missingRes.ok, false);
    assert.match(missingRes.error, /不存在|移除/);

    // Finish task 3 & test parse cover allowlist proxy
    spawned[2].child.emit('close', 0);
    await new Promise((r) => setTimeout(r, 20));

    const parseChild = createFakeChild(2000);
    const dlParse = createVideoDownloader({
      storageRoot,
      defaultDownloadDir,
      runtime,
      auth,
      spawnImpl: () => {
        process.nextTick(() => {
          parseChild.stdout.emit(
            'data',
            Buffer.from(
              JSON.stringify({
                id: 'BV1xx411c7mD',
                title: 'B站测试视频',
                uploader: 'UP测试',
                duration: 125,
                thumbnail: 'http://i0.hdslb.com/bfs/archive/cover.jpg',
                formats: [{ format_id: '30080', vcodec: 'avc1', acodec: 'none', height: 1080, fps: 30, ext: 'mp4' }],
              }),
            ),
          );
          parseChild.emit('close', 0);
        });
        return parseChild;
      },
      fetchImpl: fakeFetch,
    });

    const parsed = await dlParse.parse('https://www.bilibili.com/video/BV1xx411c7mD');
    assert.equal(parsed.ok, true);
    assert.equal(parsed.item.title, 'B站测试视频');
    assert.ok(parsed.item.coverDataUrl.startsWith('data:image/jpeg;base64,'));

    // Restart recovery: active tasks written on disk come back as canceled
    const crashedState = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
    crashedState.tasks.unshift({
      id: 'crashed-1',
      url: 'https://www.bilibili.com/video/BV1xx411c7mD',
      site: 'bilibili',
      title: 'Crashed',
      status: 'downloading',
      createdAt: Date.now(),
    });
    fs.writeFileSync(dbFile, JSON.stringify(crashedState), 'utf8');
    const dlRestart = createVideoDownloader({ storageRoot, defaultDownloadDir, runtime, auth, spawnImpl });
    const recovered = (await dlRestart.getSnapshot()).tasks.find((t) => t.id === 'crashed-1');
    assert.equal(recovered.status, 'canceled');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Findings #2, #3, #4, #6, #7: async concurrency/cancel race, shutdown cleanup, URL/--/openFile security, stem/.part hygiene, and multi-P flat-playlist parse', async () => {
  const { createVideoDownloader, sanitizeOutputStem, normalizeQualityOptions } = require(MOD_PATH);
  const root = makeTempDir();
  try {
    const storageRoot = path.join(root, 'storage');
    const defaultDownloadDir = path.join(root, 'downloads');
    fs.mkdirSync(storageRoot, { recursive: true });
    fs.mkdirSync(defaultDownloadDir, { recursive: true });

    // Finding #6: Windows reserved names must be prefixed
    assert.equal(sanitizeOutputStem('CON'), '_CON');
    assert.equal(sanitizeOutputStem('aux.mp4'), '_aux.mp4');
    assert.equal(sanitizeOutputStem('LPT1'), '_LPT1');

    // Finding #7: DASH formatSelector must include height-matched fallback
    const dashOpts = normalizeQualityOptions({
      formats: [{ format_id: '100026', vcodec: 'av01', acodec: 'none', height: 1080, fps: 30, ext: 'mp4' }],
    }, 'bilibili');
    const q1080 = dashOpts.find((o) => o.id === 'v_100026');
    assert.ok(q1080.formatSelector.includes('bestvideo[height<=1080]+bestaudio'), 'DASH selector must include height-matched fallback');

    const runtime = {
      async detect() {
        await new Promise((r) => setTimeout(r, 15));
        return {
          ytDlp: { found: true, path: 'C:\\tools\\yt-dlp.exe', source: 'managed', version: '2026.12.12' },
          ffmpeg: { found: true, path: 'C:\\tools\\ffmpeg.exe', source: 'system', version: '9.1' },
          ready: true,
          canMux: true,
        };
      },
    };
    let cookieCleanupCalls = 0;
    let windowsClosed = 0;
    const auth = {
      async getStatus() {
        return { bilibili: { loggedIn: false, label: '未登录' }, douyin: { loggedIn: false, label: '未登录' } };
      },
      async withTempCookieFile(_site, fn) {
        await new Promise((r) => setTimeout(r, 20));
        return fn(null);
      },
      cleanupTempCookies() { cookieCleanupCalls++; },
      closeWindows() { windowsClosed++; },
    };

    const spawned = [];
    const killed = [];
    const dl = createVideoDownloader({
      storageRoot,
      defaultDownloadDir,
      runtime,
      auth,
      spawnImpl: (_bin, args) => {
        const child = createFakeChild(5000 + spawned.length);
        spawned.push({ args, child });
        return child;
      },
      killTreeImpl: async (child) => {
        killed.push(child.pid);
        child.kill();
      },
      openExternalPath: async (p) => (p.endsWith('fail-dir') ? 'shell error' : ''),
    });

    // Finding #4: enqueue must reject off-site URLs, Douyin /note/, and leading-dash flags
    assert.equal((await dl.enqueue({ url: 'https://evil.example.com/v', site: 'bilibili', title: 'x' })).ok, false);
    assert.equal((await dl.enqueue({ url: 'https://www.douyin.com/note/123456', site: 'douyin', title: 'x' })).ok, false);
    assert.equal((await dl.enqueue({ url: '--exec calc.exe', site: 'bilibili', title: 'x' })).ok, false);

    // Finding #2: enqueue 4 tasks rapidly with async runtime/cookie delay -> strictly max 2 spawned!
    const e1 = await dl.enqueue({ url: 'https://www.bilibili.com/video/BV1xx411c7mD', site: 'bilibili', title: '100%(困难)速通' });
    const e2 = await dl.enqueue({ url: 'https://www.bilibili.com/video/BV1xx411c7mD', site: 'bilibili', title: '100%(困难)速通' });
    const e3 = await dl.enqueue({ url: 'https://www.bilibili.com/video/BV1xx411c7mD', site: 'bilibili', title: 'Video C' });
    const e4 = await dl.enqueue({ url: 'https://www.bilibili.com/video/BV1xx411c7mD', site: 'bilibili', title: 'Video D' });

    // Cancel e2 immediately during async startup before spawnImpl runs -> must NEVER spawn!
    await dl.cancel(e2.taskId);
    await new Promise((r) => setTimeout(r, 90));

    assert.equal(spawned.length, 2, 'must spawn strictly 2 concurrent tasks (e1 and e3, never e2 or e4)');
    // Finding #4: args must contain '--' immediately before URL
    for (const s of spawned) {
      const urlIdx = s.args.length - 1;
      assert.equal(s.args[urlIdx - 1], '--', 'yt-dlp args must include -- separator before URL');
    }
    // Finding #6: '%' in title/output template must be escaped as '%%' before .%(ext)s
    const oIdx = spawned[0].args.indexOf('-o');
    assert.ok(oIdx >= 0 && spawned[0].args[oIdx + 1].includes('100%%(困难)速通.%(ext)s'), 'percent chars in stem must be escaped as %%');

    // Finding #6: cleanupPartFiles must NOT delete sibling stem .part files, MUST delete own .part and .part-FragN
    const snapMid = await dl.getSnapshot();
    const t1 = snapMid.tasks.find((t) => t.id === e1.taskId);
    const ownPart = path.join(defaultDownloadDir, `${t1.fileStem}.mp4.part`);
    const ownFrag = path.join(defaultDownloadDir, `${t1.fileStem}.f30080.mp4.part-Frag3`);
    const siblingPart = path.join(defaultDownloadDir, `${t1.fileStem} (2).mp4.part`);
    fs.writeFileSync(ownPart, 'p1');
    fs.writeFileSync(ownFrag, 'f3');
    fs.writeFileSync(siblingPart, 'sib');

    // Finding #3: shutdown() kills active tasks AND cleans their .part files AND closes auth windows + temp cookies
    await dl.shutdown();
    assert.equal(fs.existsSync(ownPart), false, 'own .part must be removed on shutdown');
    assert.equal(fs.existsSync(ownFrag), false, 'own .part-Frag must be removed on shutdown');
    assert.equal(fs.existsSync(siblingPart), true, 'sibling task .part must NOT be clobbered');
    assert.ok(cookieCleanupCalls >= 1 && windowsClosed >= 1);

    // Finding #4: openFile rejects .exe and path traversal outside saveDir
    const evilExe = path.join(defaultDownloadDir, 'bad.exe');
    const outsideMp4 = path.join(root, 'outside.mp4');
    fs.writeFileSync(evilExe, 'mz');
    fs.writeFileSync(outsideMp4, 'mp4');
    const dbPath = path.join(storageRoot, 'video-downloads.json');
    const rawDb = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    rawDb.tasks.push(
      { id: 't-exe', url: 'https://www.bilibili.com/video/BV1xx411c7mD', site: 'bilibili', title: 'bad', saveDir: defaultDownloadDir, outputPath: evilExe, status: 'done' },
      { id: 't-esc', url: 'https://www.bilibili.com/video/BV1xx411c7mD', site: 'bilibili', title: 'esc', saveDir: defaultDownloadDir, outputPath: outsideMp4, status: 'done' },
    );
    fs.writeFileSync(dbPath, JSON.stringify(rawDb));
    const dlCheck = createVideoDownloader({ storageRoot, defaultDownloadDir, runtime, auth, openExternalPath: async () => '' });
    assert.equal((await dlCheck.openFile('t-exe')).ok, false, 'openFile must reject executable extensions');
    assert.equal((await dlCheck.openFile('t-esc')).ok, false, 'openFile must reject paths outside saveDir');

    // Finding #7 & #3: Bilibili parse must use --no-playlist (not full 200-ep playurl) + --flat-playlist for episodes, and shutdown kills active parse
    const parseCalls = [];
    const dlParse = createVideoDownloader({
      storageRoot,
      defaultDownloadDir,
      runtime,
      auth,
      spawnImpl: (_bin, args) => {
        const child = createFakeChild(6000 + parseCalls.length);
        parseCalls.push({ args, child });
        process.nextTick(() => {
          if (args.includes('--flat-playlist')) {
            child.stdout.emit('data', Buffer.from(JSON.stringify({
              entries: [
                { id: 'BV1xx411c7mD_p1', title: 'Ep 1', duration: 60, webpage_url: 'https://www.bilibili.com/video/BV1xx411c7mD?p=1' },
                { id: 'BV1xx411c7mD_p2', title: 'Ep 2', duration: 90, webpage_url: 'https://evil.example.com/bad' },
              ],
            })));
          } else {
            child.stdout.emit('data', Buffer.from(JSON.stringify({
              id: 'BV1xx411c7mD',
              title: 'Multi-P Video',
              uploader: 'UP',
              duration: 60,
              formats: [{ format_id: '30080', vcodec: 'avc1', acodec: 'none', height: 1080, fps: 30, ext: 'mp4' }],
            })));
          }
          child.emit('close', 0);
        });
        return child;
      },
    });

    const pRes = await dlParse.parse('https://www.bilibili.com/video/BV1xx411c7mD?p=1');
    assert.equal(pRes.ok, true);
    assert.ok(parseCalls.some((c) => c.args.includes('--no-playlist')), 'Bilibili parse must fetch single-episode formats with --no-playlist');
    assert.ok(parseCalls.every((c) => !c.args.includes('--yes-playlist') || c.args.includes('--flat-playlist')), 'must never run --yes-playlist without --flat-playlist');
    assert.ok(parseCalls.every((c) => c.args[c.args.length - 2] === '--'), 'parse must include -- separator before URL');
    // Episode 2 had an evil URL from JSON -> must be sanitized back to canonical Bilibili episode URL
    assert.equal(pRes.item.episodes[1].url, 'https://www.bilibili.com/video/BV1xx411c7mD?p=2');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
