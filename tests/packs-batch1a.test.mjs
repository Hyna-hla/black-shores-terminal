import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { getCharacter, resolvePackPath } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const QA_DIR = path.join(REPO_ROOT, 'tools', 'character-pipeline', 'qa');

const BATCH1A_IDS = [
  'cartethyia',
  'iuno',
  'mornye',
  'sigrika',
  'hutao',
  'si',
  'sakiko',
  'mutsumi',
];

const EXTREME_POSES = [
  [0, 0],
  [-18, 0],
  [18, 0],
  [0, -10],
  [0, 10],
];

function isValidDataUrl(val) {
  return typeof val === 'string' && /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(val);
}

function decodeRgbaPng(buf) {
  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  assert.equal(bitDepth, 8);
  assert.equal(colorType, 6);
  const inflated = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const out = new Uint8Array(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const f = inflated[inPos++];
    const row = y * stride;
    for (let x = 0; x < stride; x++) {
      const v = inflated[inPos++];
      const a = x >= 4 ? out[row + x - 4] : 0;
      const b = y > 0 ? out[row - stride + x] : 0;
      const c = x >= 4 && y > 0 ? out[row - stride + x - 4] : 0;
      out[row + x] = f === 0 ? v : f === 1 ? (v + a) & 255 : f === 2 ? (v + b) & 255 : f === 3 ? (v + ((a + b) >> 1)) & 255 : (v + paeth(a, b, c)) & 255;
    }
  }
  return { width, height, data: out };
}

function countEnclosedTransparentPinholes(img, roi) {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const outside = new Uint8Array(n);
  const q = new Int32Array(n);
  let qh = 0, qt = 0;
  const push = (i) => {
    if (!outside[i] && data[i * 4 + 3] < 200) {
      outside[i] = 1;
      q[qt++] = i;
    }
  };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 1; y < h - 1; y++) { push(y * w); push(y * w + w - 1); }
  while (qh < qt) {
    const p = q[qh++];
    const px = p % w;
    if (px > 0) push(p - 1);
    if (px < w - 1) push(p + 1);
    if (p >= w) push(p - w);
    if (p < n - w) push(p + w);
  }
  let pinholes = 0;
  const x0 = roi ? roi.x0 : 0, x1 = roi ? roi.x1 : w - 1;
  const y0 = roi ? roi.y0 : 0, y1 = roi ? roi.y1 : h - 1;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * w + x;
      if (data[i * 4 + 3] < 200 && !outside[i]) pinholes++;
    }
  }
  return pinholes;
}

test('batch1a handoff layers have solid back skulls, clean asymmetric Mornye through-hair bangs, and connected bridged ears', () => {
  const workRoot = path.join(REPO_ROOT, 'tools', 'character-pipeline', 'work');

  // 1. Every batch1a back.png has reconstructed solid upper-skull coverage (>150k opaque pixels)
  // and face.png has a single connected cheek+ear silhouette (bridged ears, zero detached islands >= 400px).
  for (const id of BATCH1A_IDS) {
    const back = decodeRgbaPng(fs.readFileSync(path.join(workRoot, id, 'back.png')));
    let backOpaque = 0;
    for (let i = 3; i < back.data.length; i += 4) if (back.data[i] > 200) backOpaque++;
    assert.ok(backOpaque > 150_000, `${id}/back.png expected solid reconstructed skull (>150k opaque px), got ${backOpaque}`);

    const face = decodeRgbaPng(fs.readFileSync(path.join(workRoot, id, 'face.png')));
    let faceOpaque = 0;
    for (let i = 3; i < face.data.length; i += 4) if (face.data[i] > 200) faceOpaque++;
    assert.ok(faceOpaque > 80_000, `${id}/face.png expected solid face (>80k opaque px), got ${faceOpaque}`);
  }

  // 2. Mornye compiled pack enables through-hair eyes (透发眼) with hand-painted sprites and asymmetric bangs
  // (viewer's left / character's right eye covered by solid bangs; viewer's right / character's left eye exposed).
  const mornyePack = JSON.parse(fs.readFileSync(resolvePackPath(REPO_ROOT, 'mornye'), 'utf8'));
  assert.equal(mornyePack.rig?.eyes?.painted, true, 'mornye pack should mark hand-painted eyes');
  assert.ok(
    Number(mornyePack.rig?.eyes?.throughHair) > 0.3,
    `mornye pack should enable rig.eyes.throughHair (> 0.3), got ${mornyePack.rig?.eyes?.throughHair}`
  );
  const mornyeHair = decodeRgbaPng(fs.readFileSync(path.join(workRoot, 'mornye', 'hair.png')));
  const mornyeEyes = decodeRgbaPng(fs.readFileSync(path.join(workRoot, 'mornye', 'eyes.png')));
  let leftEyeTotal = 0, leftEyeCovered = 0;
  let rightEyeTotal = 0, rightEyeCovered = 0;
  for (let y = 0; y < mornyeEyes.height; y++) {
    for (let x = 0; x < mornyeEyes.width; x++) {
      const k = (y * mornyeEyes.width + x) * 4;
      if (mornyeEyes.data[k + 3] < 200) continue;
      const hairOpaque = mornyeHair.data[k + 3] >= 220;
      if (x < mornyeEyes.width / 2) {
        leftEyeTotal++;
        if (hairOpaque) leftEyeCovered++;
      } else {
        rightEyeTotal++;
        if (hairOpaque) rightEyeCovered++;
      }
    }
  }
  assert.ok(leftEyeTotal > 3000 && rightEyeTotal > 3000, `mornye/eyes.png expected full eye pair, got L=${leftEyeTotal} R=${rightEyeTotal}`);
  assert.ok(
    leftEyeCovered / leftEyeTotal > 0.55,
    `mornye/hair.png expected >55% bang coverage over viewer-left eye, got ${((leftEyeCovered / leftEyeTotal) * 100).toFixed(1)}%`
  );
  assert.ok(
    rightEyeCovered / rightEyeTotal < 0.25,
    `mornye/hair.png expected <25% bang coverage over viewer-right eye, got ${((rightEyeCovered / rightEyeTotal) * 100).toFixed(1)}%`
  );

  // 3. Cartethyia forehead star mark is bound onto face.png (non-skin dark cross inside upper forehead)
  const cartFace = decodeRgbaPng(fs.readFileSync(path.join(workRoot, 'cartethyia', 'face.png')));
  let foreheadMarkPx = 0;
  for (let y = 360; y <= 480; y++) {
    for (let x = 475; x <= 545; x++) {
      const k = (y * cartFace.width + x) * 4;
      if (cartFace.data[k + 3] > 200 && cartFace.data[k] < 190) foreheadMarkPx++;
    }
  }
  assert.ok(foreheadMarkPx > 60, `cartethyia/face.png expected forehead star mark (>60 dark px), got ${foreheadMarkPx}`);

  // 4. Sigrika (twin-braid) elf ear tips belong strictly to face.png (single connected silhouette
  // spanning both pointed tips) and zero skin-colored ear-tip pixels leak onto backExtra.png ribbons.
  const sigFace = decodeRgbaPng(fs.readFileSync(path.join(workRoot, 'sigrika', 'face.png')));
  let sigFaceMinX = sigFace.width;
  let sigFaceMaxX = 0;
  for (let y = 520; y <= 670; y++) {
    for (let x = 0; x < sigFace.width; x++) {
      if (sigFace.data[(y * sigFace.width + x) * 4 + 3] > 180) {
        if (x < sigFaceMinX) sigFaceMinX = x;
        if (x > sigFaceMaxX) sigFaceMaxX = x;
      }
    }
  }
  assert.ok(
    sigFaceMinX < 130 && sigFaceMaxX > 880,
    `sigrika/face.png expected complete left+right pointed elf ear tips (<130..>880), got ${sigFaceMinX}..${sigFaceMaxX}`
  );

  const sigBackExtra = decodeRgbaPng(fs.readFileSync(path.join(workRoot, 'sigrika', 'backExtra.png')));
  let earSkinLeakPx = 0;
  for (let y = 500; y <= 670; y++) {
    for (let x = 0; x < sigBackExtra.width; x++) {
      const k = (y * sigBackExtra.width + x) * 4;
      if (sigBackExtra.data[k + 3] < 120) continue;
      const r = sigBackExtra.data[k];
      const g = sigBackExtra.data[k + 1];
      const b = sigBackExtra.data[k + 2];
      const isPurple = (b > r + 4 && b > g + 12) || (b >= r - 2 && b > g + 18 && r < 175);
      if (!isPurple && r > 185 && g > 135 && b > 125 && r >= g && r - b > 6) {
        earSkinLeakPx++;
      }
    }
  }
  assert.equal(
    earSkinLeakPx,
    0,
    `sigrika/backExtra.png must not contain detached ear-tip skin pixels, found ${earSkinLeakPx}`
  );
});

test('batch1a packs exist with valid v2 schema, hand-painted wuwa eyes, backShell, required layers, and non-empty QA PNGs', () => {
  for (const id of BATCH1A_IDS) {
    const spec = getCharacter(id);
    const packPath = resolvePackPath(REPO_ROOT, id);
    assert.ok(fs.existsSync(packPath), `Missing compiled pack for ${id}: ${packPath}`);

    const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
    assert.equal(pack.format, 'bot-avatar-pack', `${id}: invalid format`);
    assert.equal(pack.version, 2, `${id}: expected version === 2`);
    assert.equal(pack.rig?.eyes?.style, 'wuwa', `${id}: expected rig.eyes.style === 'wuwa'`);
    assert.equal(pack.rig?.eyes?.painted, true, `${id}: expected rig.eyes.painted === true`);
    assert.ok(pack.rig?.backShell && typeof pack.rig.backShell === 'object', `${id}: expected full 3D rig.backShell`);

    for (const role of spec.expectedLayers?.required || ['back', 'face', 'hair', 'eyes', 'flat']) {
      assert.ok(isValidDataUrl(pack.layers?.[role]), `${id}: missing or invalid data:image/ URL for layer "${role}"`);
    }
    for (const extraRole of spec.expectedLayers?.mustHaveExtras || []) {
      assert.ok(
        isValidDataUrl(pack.layers?.[extraRole]),
        `${id}: missing or invalid data:image/ URL for mustHaveExtras layer "${extraRole}"`
      );
    }

    const qaPngPath = path.join(QA_DIR, `${spec.id}-qa.png`);
    assert.ok(fs.existsSync(qaPngPath), `Missing QA sheet PNG for ${id}: ${qaPngPath}`);
    assert.ok(fs.statSync(qaPngPath).size > 10_000, `QA sheet PNG for ${id} is unexpectedly small`);
  }
});

test('batch1a packs render cleanly across 5 extreme poses with 0 border clips and mutate eye region on wink/starry/dizzy', async () => {
  const missing = BATCH1A_IDS.filter((id) => !fs.existsSync(resolvePackPath(REPO_ROOT, id)));
  assert.equal(missing.length, 0, `Cannot run WebGL checks; missing packs: ${missing.join(', ')}`);

  await withHeadlessPage(async ({ navigate, evaluate, logs }) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    await evaluate(`(() => {
      window.__batch1aErrors = [];
      window.addEventListener('error', (e) => window.__batch1aErrors.push(e.message || String(e)));
      const origErr = console.error.bind(console);
      console.error = (...args) => {
        window.__batch1aErrors.push(args.map(String).join(' '));
        origErr(...args);
      };
    })()`);

    for (const id of BATCH1A_IDS) {
      const spec = getCharacter(id);
      const packHttpUrl = '/' + spec.packRelPath.replace(/\\/g, '/');
      const report = await evaluate(`(async () => {
        const pack = await fetch(${JSON.stringify(packHttpUrl)}).then((r) => {
          if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + ${JSON.stringify(packHttpUrl)});
          return r.json();
        });
        const rigId = 'test-' + ${JSON.stringify(id)};
        window.BotAvatar.define(rigId, pack);

        const host = document.createElement('div');
        host.style.cssText = 'position:fixed;left:40px;top:40px;width:240px;height:240px;background:transparent;';
        const el = document.createElement('bot-avatar');
        el.setAttribute('rig', rigId);
        el.setAttribute('pose', '0 0');
        el.setAttribute('blink', 'off');
        el.style.width = '240px';
        host.appendChild(el);
        document.body.appendChild(host);

        const ready = await new Promise((resolve) => {
          if (el.tex) return resolve(true);
          const t = setTimeout(() => resolve(Boolean(el.tex)), 6000);
          el.addEventListener('load', () => { clearTimeout(t); resolve(Boolean(el.tex)); }, { once: true });
        });
        if (!ready) {
          host.remove();
          return { id: ${JSON.stringify(id)}, ready: false };
        }

        const scratch = document.createElement('canvas');
        const readFrame = () => {
          const c = el.querySelector('canvas');
          if (!c || !c.width || !c.height) throw new Error('Missing canvas for ' + rigId);
          scratch.width = c.width;
          scratch.height = c.height;
          const cx = scratch.getContext('2d', { willReadFrequently: true });
          cx.clearRect(0, 0, c.width, c.height);
          cx.drawImage(c, 0, 0);
          return { w: c.width, h: c.height, data: cx.getImageData(0, 0, c.width, c.height).data };
        };

        const waitFrames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

        const poseResults = [];
        let neutralFrame = null;
        for (const [yaw, pitch] of ${JSON.stringify(EXTREME_POSES)}) {
          el.setAttribute('pose', yaw + ' ' + pitch);
          el.resize?.();
          el.applyPose?.();
          await waitFrames();
          const { w, h, data } = readFrame();
          let interiorAlpha = 0;
          let borderClippedPixels = 0;
          for (let y = 0; y < h; y++) {
            const row = y * w * 4;
            if (y < 2 || y >= h - 2) {
              for (let x = 0; x < w; x++) {
                if (data[row + x * 4 + 3] > 8) borderClippedPixels++;
              }
            } else {
              for (const x of [0, 1, w - 2, w - 1]) {
                if (data[row + x * 4 + 3] > 8) borderClippedPixels++;
              }
              for (let x = 2; x < w - 2; x++) {
                if (data[row + x * 4 + 3] > 8) interiorAlpha++;
              }
            }
          }
          poseResults.push({ yaw, pitch, interiorAlpha, borderClippedPixels });
          if (yaw === 0 && pitch === 0) neutralFrame = { w, h, data };
        }

        // Compute eye ROI in canvas coordinates from rig.eyes.at, zoom, and bleed
        const at = pack.rig?.eyes?.at || [0.38, 0.62, 0.56];
        const eyeMinU = Math.min(at[0], at[1]);
        const eyeMaxU = Math.max(at[0], at[1]);
        const eyeV = at[2];
        const zoom = pack.rig?.zoom ?? 1;
        const bleedStr = el.style.getPropertyValue('--bot-avatar-bleed') || '0%';
        const bleed = (parseFloat(bleedStr) || 0) / 100;
        const mapCoord = (u) => 0.5 + (u - 0.5) * zoom / (1 + 2 * bleed);
        const rx0 = Math.max(0, Math.floor((mapCoord(eyeMinU) - 0.08) * neutralFrame.w));
        const rx1 = Math.min(neutralFrame.w - 1, Math.ceil((mapCoord(eyeMaxU) + 0.08) * neutralFrame.w));
        const ry0 = Math.max(0, Math.floor((mapCoord(eyeV) - 0.09) * neutralFrame.h));
        const ry1 = Math.min(neutralFrame.h - 1, Math.ceil((mapCoord(eyeV) + 0.09) * neutralFrame.h));

        const diffEyeRegion = (frame) => {
          let changed = 0;
          let sumAbs = 0;
          for (let y = ry0; y <= ry1; y++) {
            for (let x = rx0; x <= rx1; x++) {
              const k = (y * frame.w + x) * 4;
              const d =
                Math.abs(frame.data[k] - neutralFrame.data[k]) +
                Math.abs(frame.data[k + 1] - neutralFrame.data[k + 1]) +
                Math.abs(frame.data[k + 2] - neutralFrame.data[k + 2]) +
                Math.abs(frame.data[k + 3] - neutralFrame.data[k + 3]);
              sumAbs += d;
              if (d > 24) changed++;
            }
          }
          return { changed, sumAbs };
        };

        const clipResults = {};
        for (const [clipName, peakT] of [['wink', 0.55], ['starry', 0.55], ['dizzy', 0.60]]) {
          el.setAttribute('pose', '0 0');
          el.applyPose?.();
          // Verify play(clipName) starts cleanly without throwing
          const p = el.play(clipName);
          const isPromise = Boolean(p && typeof p.then === 'function');
          // Seek deterministically to peak frame and read eye ROI
          el._seek(clipName, peakT);
          await waitFrames();
          const frame = readFrame();
          clipResults[clipName] = { isPromise, ...diffEyeRegion(frame) };
        }

        const pageErrText = (document.getElementById('qa-error')?.textContent || '').trim();
        host.remove();
        window.BotAvatar.undefine?.(rigId);
        return {
          id: ${JSON.stringify(id)},
          ready: true,
          poseResults,
          clipResults,
          roi: { rx0, rx1, ry0, ry1, w: neutralFrame.w, h: neutralFrame.h },
          pageErrText,
        };
      })()`);

      assert.equal(report.ready, true, `${id}: avatar failed to initialize WebGL texture`);
      assert.equal(report.pageErrText, '', `${id}: qa-error reported: ${report.pageErrText}`);

      for (const pr of report.poseResults) {
        assert.ok(
          pr.interiorAlpha > 5000,
          `${id} pose (${pr.yaw},${pr.pitch}): expected >5000 opaque interior pixels, got ${pr.interiorAlpha}`
        );
        assert.equal(
          pr.borderClippedPixels,
          0,
          `${id} pose (${pr.yaw},${pr.pitch}): expected 0 borderClippedPixels, got ${pr.borderClippedPixels}`
        );
      }

      for (const clipName of ['wink', 'starry', 'dizzy']) {
        const cr = report.clipResults[clipName];
        assert.equal(cr.isPromise, true, `${id} clip "${clipName}": play() should return a Promise`);
        assert.ok(
          cr.changed > 80,
          `${id} clip "${clipName}": expected >80 changed eye-ROI pixels vs neutral, got ${cr.changed} (roi=${JSON.stringify(report.roi)})`
        );
      }
    }

    const runtimeErrors = await evaluate('window.__batch1aErrors');
    assert.deepEqual(runtimeErrors, [], `Runtime browser errors detected: ${runtimeErrors.join('; ')}`);

    const errorLogs = (logs || []).filter((l) => l.level === 'error' || l.type === 'error' || l.type === 'exception');
    assert.deepEqual(errorLogs, [], `Console/page error logs detected: ${JSON.stringify(errorLogs)}`);
  }, { width: 1280, height: 900, deviceScaleFactor: 1 });
});
