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

const MUST_HAVE_BACK_EXTRA = new Set(['iuno', 'mornye', 'sigrika']);
const REQUIRED_LAYERS = ['back', 'face', 'hair', 'eyes', 'flat', 'frontExtra'];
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

test('batch1a refined layers have zero bang pinholes, no duplicated Sigrika ears, and no orange shards on Sigrika frontExtra', () => {
  const workRoot = path.join(REPO_ROOT, 'tools', 'character-pipeline', 'work');

  // 1. Zero enclosed transparent pinholes inside solid upper bang cores across all 8 hair.png layers
  for (const id of BATCH1A_IDS) {
    const hair = decodeRgbaPng(fs.readFileSync(path.join(workRoot, id, 'hair.png')));
    const pinholes = countEnclosedTransparentPinholes(hair, { x0: 260, x1: 750, y0: 260, y1: 485 });
    assert.equal(pinholes, 0, `${id}/hair.png: expected 0 enclosed transparent pinholes in bangs, found ${pinholes}`);
  }

  // Exact review regression boxes for Cartethyia golden highlights & Si pale mint-white bangs
  const cartHair = decodeRgbaPng(fs.readFileSync(path.join(workRoot, 'cartethyia', 'hair.png')));
  for (const box of [{ x0: 330, x1: 420, y0: 390, y1: 460 }, { x0: 550, x1: 640, y0: 390, y1: 460 }]) {
    let transp = 0;
    for (let y = box.y0; y <= box.y1; y++) {
      for (let x = box.x0; x <= box.x1; x++) {
        if (cartHair.data[(y * cartHair.width + x) * 4 + 3] < 245) transp++;
      }
    }
    assert.equal(transp, 0, `cartethyia/hair.png bang highlight box ${JSON.stringify(box)} had ${transp} transparent pixels`);
  }

  const siHair = decodeRgbaPng(fs.readFileSync(path.join(workRoot, 'si', 'hair.png')));
  const siPinholes = countEnclosedTransparentPinholes(siHair, { x0: 340, x1: 660, y0: 370, y1: 490 });
  assert.equal(siPinholes, 0, `si/hair.png bangs had ${siPinholes} enclosed pinhole pixels`);

  // 2. Sigrika hair.png must not duplicate elf ear skin interiors
  const sigHair = decodeRgbaPng(fs.readFileSync(path.join(workRoot, 'sigrika', 'hair.png')));
  for (const earBox of [{ x0: 145, x1: 215, y0: 570, y1: 615 }, { x0: 745, x1: 810, y0: 570, y1: 615 }]) {
    let dupEarPx = 0;
    for (let y = earBox.y0; y <= earBox.y1; y++) {
      for (let x = earBox.x0; x <= earBox.x1; x++) {
        const k = (y * sigHair.width + x) * 4;
        const r = sigHair.data[k], g = sigHair.data[k + 1], b = sigHair.data[k + 2], a = sigHair.data[k + 3];
        if (a > 128 && r > g + 5 && r > b + 4 && (r - g) < 48 && r > 180) dupEarPx++;
      }
    }
    assert.equal(dupEarPx, 0, `sigrika/hair.png ear box ${JSON.stringify(earBox)} still had ${dupEarPx} duplicated ear skin pixels`);
  }

  // 3. Sigrika frontExtra.png must not carry stray vivid orange hair shards or left-star gray-purple speck
  const sigFE = decodeRgbaPng(fs.readFileSync(path.join(workRoot, 'sigrika', 'frontExtra.png')));
  let orangeShards = 0;
  let leftStarSpeck = 0;
  for (let y = 0; y < sigFE.height; y++) {
    for (let x = 0; x < sigFE.width; x++) {
      const k = (y * sigFE.width + x) * 4;
      const r = sigFE.data[k], g = sigFE.data[k + 1], b = sigFE.data[k + 2], a = sigFE.data[k + 3];
      if (a > 128 && r - b > 80 && r - g > 48) orangeShards++;
      if (a > 64 && x >= 150 && x <= 185 && y >= 355 && y <= 390) leftStarSpeck++;
    }
  }
  assert.equal(orangeShards, 0, `sigrika/frontExtra.png still had ${orangeShards} vivid orange hair shard pixels`);
  assert.equal(leftStarSpeck, 0, `sigrika/frontExtra.png still had ${leftStarSpeck} speck pixels under left star`);

  // 4. Si hair.png must have 0 horizontal ear-band transparent cutouts across both front locks (y: 565..610)
  for (const lockBox of [{ x0: 210, x1: 246, y0: 565, y1: 610 }, { x0: 715, x1: 750, y0: 565, y1: 610 }]) {
    let holes = 0;
    for (let y = lockBox.y0; y <= lockBox.y1; y++) {
      for (let x = lockBox.x0; x <= lockBox.x1; x++) {
        if (siHair.data[(y * siHair.width + x) * 4 + 3] < 245) holes++;
      }
    }
    assert.equal(holes, 0, `si/hair.png front lock box ${JSON.stringify(lockBox)} had ${holes} ear-band cutout pixels`);
  }

  // 5. Mutsumi & Sakiko hair.png must have 0 hollow enclosed ear-hole cutouts (y: 550..665)
  for (const id of ['mutsumi', 'sakiko']) {
    const h = decodeRgbaPng(fs.readFileSync(path.join(workRoot, id, 'hair.png')));
    const earHoles = countEnclosedTransparentPinholes(h, { x0: 140, x1: 880, y0: 550, y1: 665 });
    assert.equal(earHoles, 0, `${id}/hair.png had ${earHoles} hollow enclosed ear-hole pixels`);
  }

  // 6. Iuno hair.png preserves crisp opaque upper crown & ahoge silhouette (y <= 315)
  const iunoHair = decodeRgbaPng(fs.readFileSync(path.join(workRoot, 'iuno', 'hair.png')));
  let blurredTopPx = 0;
  let solidTopPx = 0;
  for (let y = 0; y <= 315; y++) {
    for (let x = 0; x < iunoHair.width; x++) {
      const a = iunoHair.data[(y * iunoHair.width + x) * 4 + 3];
      if (a >= 240) solidTopPx++;
      else if (a >= 40 && a < 200) blurredTopPx++;
    }
  }
  assert.ok(solidTopPx > 20_000, `iuno/hair.png expected solid crown/ahoge pixels > 20000, got ${solidTopPx}`);
  assert.ok(
    blurredTopPx / solidTopPx < 0.03,
    `iuno/hair.png upper crown/ahoge silhouette appears feathered/blurred (${blurredTopPx}/${solidTopPx})`
  );

  // 7. Mornye hair.png has no detached bottom triangle tips (y >= 710)
  const mornyeHair = decodeRgbaPng(fs.readFileSync(path.join(workRoot, 'mornye', 'hair.png')));
  let mornyeDetached = 0;
  for (let y = 710; y < mornyeHair.height; y++) {
    for (let x = 0; x < mornyeHair.width; x++) {
      if (mornyeHair.data[(y * mornyeHair.width + x) * 4 + 3] > 32) mornyeDetached++;
    }
  }
  assert.equal(mornyeDetached, 0, `mornye/hair.png still had ${mornyeDetached} detached lower pixels at y >= 710`);

  // 7b. Mornye compiled pack enables through-hair eyes (透发眼) with asymmetric bangs
  // (viewer's left / character's right eye covered by long bangs; viewer's right / character's left eye exposed)
  const mornyePack = JSON.parse(fs.readFileSync(resolvePackPath(REPO_ROOT, 'mornye'), 'utf8'));
  assert.ok(
    Number(mornyePack.rig?.eyes?.throughHair) > 0.3,
    `mornye pack should enable rig.eyes.throughHair (> 0.3), got ${mornyePack.rig?.eyes?.throughHair}`
  );
  let mornyeLeftCoverPx = 0;
  for (let y = 520; y <= 585; y++) {
    for (let x = 345; x <= 430; x++) {
      if (mornyeHair.data[(y * mornyeHair.width + x) * 4 + 3] >= 240) mornyeLeftCoverPx++;
    }
  }
  assert.ok(
    mornyeLeftCoverPx > 4_000,
    `mornye/hair.png expected long bangs covering viewer-left (right) eye (>4000 opaque px), got ${mornyeLeftCoverPx}`
  );
  let mornyeRightCoverPx = 0;
  for (let y = 520; y <= 585; y++) {
    for (let x = 560; x <= 615; x++) {
      if (mornyeHair.data[(y * mornyeHair.width + x) * 4 + 3] >= 240) mornyeRightCoverPx++;
    }
  }
  assert.ok(
    mornyeRightCoverPx < 600,
    `mornye/hair.png expected parted shorter bangs exposing viewer-right (left) eye (<600 opaque px), got ${mornyeRightCoverPx}`
  );

  // 8. Sigrika left hanging orange lock must be continuously solid across y: 605..665 (no mid-strand bite)
  let sigLockBite = 0;
  for (let y = 605; y <= 665; y++) {
    for (let x = 222; x <= 282; x++) {
      if (sigHair.data[(y * sigHair.width + x) * 4 + 3] < 245) sigLockBite++;
    }
  }
  assert.equal(sigLockBite, 0, `sigrika/hair.png left hanging lock had ${sigLockBite} transparent bite pixels in y:605..665`);

  // 9. Mutsumi, Sakiko, Cartethyia, Si must transition smoothly at crownY (no 1px abrupt >=240 -> 0 horizontal shelf)
  const crownYs = { mutsumi: 470, sakiko: 455, cartethyia: 485, si: 470 };
  for (const [id, crownY] of Object.entries(crownYs)) {
    const h = decodeRgbaPng(fs.readFileSync(path.join(workRoot, id, 'hair.png')));
    let maxBinaryDropSpan = 0;
    let featheredPx = 0;
    for (let y = crownY - 12; y <= crownY + 32; y++) {
      let dropRun = 0;
      for (let x = 0; x < h.width; x++) {
        const aTop = h.data[(y * h.width + x) * 4 + 3];
        const aBot = h.data[((y + 1) * h.width + x) * 4 + 3];
        if (aTop > 20 && aTop < 240) featheredPx++;
        if (aTop >= 240 && aBot === 0) {
          dropRun++;
          if (dropRun > maxBinaryDropSpan) maxBinaryDropSpan = dropRun;
        } else {
          dropRun = 0;
        }
      }
    }
    assert.ok(featheredPx > 100, `${id}/hair.png expected smooth feathered crown transition (>100 mid-alpha px), got ${featheredPx}`);
    assert.ok(
      maxBinaryDropSpan < 15,
      `${id}/hair.png has an abrupt 1px horizontal crown shelf drop of ${maxBinaryDropSpan}px around y=${crownY}`
    );
  }

  // 10. Cartethyia upper-outer cheek locks must have 0 transparent notches or highlight speckles
  for (const lockBox of [
    { x0: 230, x1: 265, y0: 485, y1: 565 },
    { x0: 695, x1: 730, y0: 485, y1: 565 },
  ]) {
    let notches = 0;
    for (let y = lockBox.y0; y <= lockBox.y1; y++) {
      for (let x = lockBox.x0; x <= lockBox.x1; x++) {
        if (cartHair.data[(y * cartHair.width + x) * 4 + 3] < 245) notches++;
      }
    }
    assert.equal(
      notches,
      0,
      `cartethyia/hair.png upper-outer cheek lock box ${JSON.stringify(lockBox)} had ${notches} transparent notch/speckle pixels`
    );
  }
});

test('batch1a packs exist with valid v2 schema, wuwa eyes, required data URL layers, and non-empty QA PNGs', () => {
  for (const id of BATCH1A_IDS) {
    const spec = getCharacter(id);
    const packPath = resolvePackPath(REPO_ROOT, id);
    assert.ok(fs.existsSync(packPath), `Missing compiled pack for ${id}: ${packPath}`);

    const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
    assert.equal(pack.format, 'bot-avatar-pack', `${id}: invalid format`);
    assert.equal(pack.version, 2, `${id}: expected version === 2`);
    assert.equal(pack.rig?.eyes?.style, 'wuwa', `${id}: expected rig.eyes.style === 'wuwa'`);

    for (const role of REQUIRED_LAYERS) {
      assert.ok(isValidDataUrl(pack.layers?.[role]), `${id}: missing or invalid data:image/ URL for layer "${role}"`);
    }
    if (MUST_HAVE_BACK_EXTRA.has(id)) {
      assert.ok(
        isValidDataUrl(pack.layers?.backExtra),
        `${id}: missing or invalid data:image/ URL for layer "backExtra"`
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
