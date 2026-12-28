import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOD_PATH = path.resolve(__dirname, '../apps/desktop/src/video-runtime.cjs');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bst-vruntime-'));
}

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function makeStreamResponse(buf, status = 200) {
  const bytes = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf));
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => (k.toLowerCase() === 'content-length' ? String(bytes.length) : null) },
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(bytes));
        controller.close();
      },
    }),
    async text() {
      return bytes.toString('utf8');
    },
  };
}

test('parseSha256Sums matches exact filename and rejects partial matches', () => {
  const { parseSha256Sums } = require(MOD_PATH);
  const h1 = 'a'.repeat(64);
  const h2 = 'b'.repeat(64);
  const text = `${h1}  yt-dlp_x86.exe\n${h2}  yt-dlp.exe\nbadhash  yt-dlp.exe\n`;
  assert.equal(parseSha256Sums(text, 'yt-dlp.exe'), h2);
  assert.equal(parseSha256Sums(text, 'missing.exe'), null);
});

test('detect follows priority custom > managed > vendor > system and reads versions', async () => {
  const { createVideoRuntime } = require(MOD_PATH);
  const root = makeTempDir();
  try {
    const storageRoot = path.join(root, 'storage');
    const vendorDir = path.join(root, 'vendor');
    const sysDir = path.join(root, 'sys');
    const customDir = path.join(root, 'custom');
    for (const d of [path.join(storageRoot, 'video-tools'), path.join(vendorDir, 'tools'), sysDir, customDir]) {
      fs.mkdirSync(d, { recursive: true });
    }
    const sysFfmpeg = path.join(sysDir, 'ffmpeg.exe');
    const vendorYt = path.join(vendorDir, 'tools', 'yt-dlp.exe');
    const managedYt = path.join(storageRoot, 'video-tools', 'yt-dlp.exe');
    const customYt = path.join(customDir, 'my-yt-dlp.exe');
    fs.writeFileSync(sysFfmpeg, 'sys-ff');
    fs.writeFileSync(vendorYt, 'ven-yt');

    const execFileImpl = async (bin) => {
      if (bin.toLowerCase().includes('ffmpeg')) return { stdout: 'ffmpeg version 9.1-lgpl\n', stderr: '' };
      return { stdout: '2026.12.12\n', stderr: '' };
    };

    const rt = createVideoRuntime({ storageRoot, vendorDir, envPath: sysDir, platform: 'win32', execFileImpl });

    let st = await rt.detect();
    assert.equal(st.ytDlp.source, 'vendor');
    assert.equal(st.ytDlp.version, '2026.12.12');
    assert.equal(st.ffmpeg.source, 'system');
    assert.equal(st.ffmpeg.version, '9.1-lgpl');
    assert.equal(st.ready, true);
    assert.equal(st.canMux, true);

    fs.writeFileSync(managedYt, 'man-yt');
    st = await rt.detect();
    assert.equal(st.ytDlp.source, 'managed');

    fs.writeFileSync(customYt, 'cus-yt');
    st = await rt.detect({ customYtDlpPath: customYt });
    assert.equal(st.ytDlp.source, 'custom');
    assert.equal(st.ytDlp.path, customYt);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('installMissing skips system ffmpeg, falls back to mirror, verifies pinned SHA-256, and fails closed on tampering', async () => {
  const { createVideoRuntime } = require(MOD_PATH);
  const root = makeTempDir();
  try {
    const storageRoot = path.join(root, 'storage');
    const sysDir = path.join(root, 'sys');
    fs.mkdirSync(sysDir, { recursive: true });
    fs.writeFileSync(path.join(sysDir, 'ffmpeg.exe'), 'sys-ff');

    const fakeYtBytes = Buffer.from('good-yt-dlp-binary');
    const goodHash = sha256Hex(fakeYtBytes);
    const pinned = {
      ytDlp: {
        version: '2026.12.12',
        filename: 'yt-dlp.exe',
        url: 'https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe',
        sha256: goodHash,
      },
      ffmpeg: {
        version: '9.1',
        filename: 'ffmpeg-lgpl.zip',
        url: 'https://github.com/BtbN/FFmpeg-Builds/releases/download/tag/ffmpeg-lgpl.zip',
        sha256: '0'.repeat(64),
      },
    };

    const triedUrls = [];
    const rtMirrorOk = createVideoRuntime({
      storageRoot,
      envPath: sysDir,
      platform: 'win32',
      pinnedTools: pinned,
      execFileImpl: async () => ({ stdout: '2026.12.12\n', stderr: '' }),
      fetchImpl: async (url) => {
        triedUrls.push(url);
        if (url.startsWith('https://github.com/')) throw new Error('network blocked');
        return makeStreamResponse(fakeYtBytes);
      },
    });

    const okRes = await rtMirrorOk.installMissing();
    assert.equal(okRes.ok, true);
    assert.equal(okRes.installed.includes('yt-dlp'), true);
    assert.equal(okRes.installed.includes('ffmpeg'), false);
    assert.ok(triedUrls.length >= 2, 'expected direct GitHub attempt followed by mirror fallback');
    const managedYtPath = path.join(storageRoot, 'video-tools', 'yt-dlp.exe');
    assert.equal(fs.readFileSync(managedYtPath, 'utf8'), 'good-yt-dlp-binary');

    // Review Focus #5: tampered download must fail closed, delete .tmp, and preserve existing binary
    const rtTampered = createVideoRuntime({
      storageRoot,
      envPath: sysDir,
      platform: 'win32',
      pinnedTools: pinned,
      execFileImpl: async () => ({ stdout: '2026.12.12\n', stderr: '' }),
      fetchImpl: async () => makeStreamResponse(Buffer.from('EVIL-TAMPERED-BINARY')),
    });

    const badRes = await rtTampered.installMissing({ forceYtDlp: true });
    assert.equal(badRes.ok, false);
    assert.match(badRes.error, /校验|SHA-256/);
    assert.equal(fs.readFileSync(managedYtPath, 'utf8'), 'good-yt-dlp-binary');
    const leftovers = fs.readdirSync(path.join(storageRoot, 'video-tools')).filter((n) => n.endsWith('.tmp'));
    assert.deepEqual(leftovers, []);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('installMissing downloads and extracts LGPL ffmpeg zip when missing', async () => {
  const { createVideoRuntime } = require(MOD_PATH);
  const root = makeTempDir();
  try {
    const storageRoot = path.join(root, 'storage');
    const ytBuf = Buffer.from('yt-ok');
    const ffZipBuf = Buffer.from('fake-zip-content');
    const pinned = {
      ytDlp: {
        version: '2026.12.12',
        filename: 'yt-dlp.exe',
        url: 'https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe',
        sha256: sha256Hex(ytBuf),
      },
      ffmpeg: {
        version: '9.1',
        filename: 'ffmpeg-lgpl.zip',
        url: 'https://github.com/BtbN/FFmpeg-Builds/releases/download/tag/ffmpeg-lgpl.zip',
        sha256: sha256Hex(ffZipBuf),
      },
    };

    const rt = createVideoRuntime({
      storageRoot,
      envPath: '',
      platform: 'win32',
      pinnedTools: pinned,
      execFileImpl: async (bin) => ({ stdout: bin.includes('ffmpeg') ? 'ffmpeg version 9.1\n' : '2026.12.12\n', stderr: '' }),
      fetchImpl: async (url) => (url.endsWith('.zip') ? makeStreamResponse(ffZipBuf) : makeStreamResponse(ytBuf)),
      extractZipImpl: async (_zipPath, destDir) => {
        const binDir = path.join(destDir, 'ffmpeg-n9.1-win64-lgpl', 'bin');
        fs.mkdirSync(binDir, { recursive: true });
        fs.writeFileSync(path.join(binDir, 'ffmpeg.exe'), 'real-ffmpeg-exe');
        fs.writeFileSync(path.join(binDir, 'ffprobe.exe'), 'real-ffprobe-exe');
      },
    });

    const res = await rt.installMissing();
    assert.equal(res.ok, true);
    assert.deepEqual(res.installed.sort(), ['ffmpeg', 'yt-dlp']);
    assert.equal(fs.readFileSync(path.join(storageRoot, 'video-tools', 'ffmpeg.exe'), 'utf8'), 'real-ffmpeg-exe');
    assert.equal(fs.readFileSync(path.join(storageRoot, 'video-tools', 'ffprobe.exe'), 'utf8'), 'real-ffprobe-exe');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('updateYtDlp verifies official GitHub SHA2-256SUMS and fails closed when GitHub is unreachable', async () => {
  const { createVideoRuntime } = require(MOD_PATH);
  const root = makeTempDir();
  try {
    const storageRoot = path.join(root, 'storage');
    const newYtBuf = Buffer.from('yt-dlp-2027-01-01');
    const newHash = sha256Hex(newYtBuf);

    const rtOk = createVideoRuntime({
      storageRoot,
      envPath: '',
      platform: 'win32',
      execFileImpl: async () => ({ stdout: '2027.01.01\n', stderr: '' }),
      fetchImpl: async (url) => {
        if (url === 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS') {
          return makeStreamResponse(`${newHash}  yt-dlp.exe\n`);
        }
        if (url.endsWith('/yt-dlp.exe')) {
          return makeStreamResponse(newYtBuf);
        }
        return makeStreamResponse('', 404);
      },
    });

    const up = await rtOk.updateYtDlp();
    assert.equal(up.ok, true);
    assert.equal(fs.readFileSync(path.join(storageRoot, 'video-tools', 'yt-dlp.exe'), 'utf8'), 'yt-dlp-2027-01-01');

    // When direct GitHub checksums fail, must fail closed (never fetch checksums from mirror)
    const called = [];
    const rtBlocked = createVideoRuntime({
      storageRoot,
      envPath: '',
      platform: 'win32',
      execFileImpl: async () => ({ stdout: '2027.01.01\n', stderr: '' }),
      fetchImpl: async (url) => {
        called.push(url);
        throw new Error('github unreachable');
      },
    });

    const fail = await rtBlocked.updateYtDlp();
    assert.equal(fail.ok, false);
    assert.match(fail.error, /GitHub|校验/);
    assert.equal(called.every((u) => u.startsWith('https://github.com/')), true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
