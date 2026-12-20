import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { listCharacters, resolvePackPath } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORK_ROOT = path.join(REPO_ROOT, 'tools', 'character-pipeline', 'work');
const QA_DIR = path.join(REPO_ROOT, 'tools', 'character-pipeline', 'qa');

const ALL_CHARS = listCharacters();
const BATCH1B_IDS = [
  'silver-wolf',
  'feiying',
  'shu',
  'surtr',
  'morpheus',
  'cinderella',
  'elyms',
  'lacrimosa',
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
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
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
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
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
      out[row + x] =
        f === 0
          ? v
          : f === 1
            ? (v + a) & 255
            : f === 2
              ? (v + b) & 255
              : f === 3
                ? (v + ((a + b) >> 1)) & 255
                : (v + paeth(a, b, c)) & 255;
    }
  }
  return { width, height, data: out };
}

const SRGB_LIN = new Float32Array(256).map((_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const fLab = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
function rgbToLStar(r, g, b) {
  const Y = 0.2126 * SRGB_LIN[r] + 0.7152 * SRGB_LIN[g] + 0.0722 * SRGB_LIN[b];
  return 116 * fLab(Y) - 16;
}

function median(arr) {
  if (!arr.length) return NaN;
  const s = Float32Array.from(arr).sort();
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) * 0.5;
}

function countEnclosedTransparentPinholes(img, roi) {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const outside = new Uint8Array(n);
  const q = new Int32Array(n);
  let qh = 0;
  let qt = 0;
  const push = (i) => {
    if (!outside[i] && data[i * 4 + 3] < 200) {
      outside[i] = 1;
      q[qt++] = i;
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (qh < qt) {
    const p = q[qh++];
    const px = p % w;
    if (px > 0) push(p - 1);
    if (px < w - 1) push(p + 1);
    if (p >= w) push(p - w);
    if (p < n - w) push(p + w);
  }
  let pinholes = 0;
  const x0 = roi ? roi.x0 : 0;
  const x1 = roi ? roi.x1 : w - 1;
  const y0 = roi ? roi.y0 : 0;
  const y1 = roi ? roi.y1 : h - 1;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * w + x;
      if (data[i * 4 + 3] < 200 && !outside[i]) pinholes++;
    }
  }
  return pinholes;
}

test('all 23 character packs exist with valid v2 schema, wuwa eyes, required layers, and extras', () => {
  assert.equal(ALL_CHARS.length, 23, `expected 23 roster characters, got ${ALL_CHARS.length}`);
  const missing = [];
  for (const spec of ALL_CHARS) {
    const packPath = resolvePackPath(REPO_ROOT, spec.id);
    if (!fs.existsSync(packPath)) {
      missing.push(spec.id);
      continue;
    }
    const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
    assert.equal(pack.format, 'bot-avatar-pack', `${spec.id}: invalid format`);
    assert.equal(pack.version, 2, `${spec.id}: expected version === 2`);
    assert.equal(pack.rig?.eyes?.style, 'wuwa', `${spec.id}: expected rig.eyes.style === 'wuwa'`);

    for (const role of spec.expectedLayers?.required || ['back', 'face', 'hair', 'eyes', 'flat']) {
      assert.ok(isValidDataUrl(pack.layers?.[role]), `${spec.id}: invalid data:image/ URL for required layer "${role}"`);
    }
    for (const extraRole of spec.expectedLayers?.mustHaveExtras || []) {
      assert.ok(
        isValidDataUrl(pack.layers?.[extraRole]),
        `${spec.id}: invalid data:image/ URL for mustHaveExtras layer "${extraRole}"`
      );
    }
    if (BATCH1B_IDS.includes(spec.id)) {
      assert.ok(
        isValidDataUrl(pack.layers?.frontExtra) || isValidDataUrl(pack.layers?.backExtra),
        `${spec.id}: Mode B pack must include at least one extra layer (frontExtra or backExtra)`
      );
    }
    if (spec.id === 'shu') {
      assert.ok(isValidDataUrl(pack.layers?.backExtra), 'shu: must include backExtra');
    }
  }
  assert.deepEqual(missing, [], `Missing compiled packs (${missing.length}/23): ${missing.join(', ')}`);
});

test('batch1b Mode B hair.png has zero interior bang pinholes, QA PNGs and all-23 showcase exist, and lacrimosa obeys split-tone L* invariant', () => {
  for (const id of BATCH1B_IDS) {
    const hairPath = path.join(WORK_ROOT, id, 'hair.png');
    assert.ok(fs.existsSync(hairPath), `Missing ${id}/hair.png`);
    const hair = decodeRgbaPng(fs.readFileSync(hairPath));
    const pinholes = countEnclosedTransparentPinholes(hair, { x0: 260, x1: 750, y0: 260, y1: 485 });
    assert.equal(pinholes, 0, `${id}/hair.png: expected 0 enclosed transparent pinholes in upper bangs, got ${pinholes}`);

    const qaPngPath = path.join(QA_DIR, `${id}-qa.png`);
    assert.ok(fs.existsSync(qaPngPath), `Missing QA sheet PNG: ${qaPngPath}`);
    assert.ok(fs.statSync(qaPngPath).size > 10_000, `QA sheet PNG too small: ${qaPngPath}`);
  }

  const showcasePath = path.join(QA_DIR, 'all-23-showcase.png');
  assert.ok(fs.existsSync(showcasePath), `Missing showcase PNG: ${showcasePath}`);
  assert.ok(fs.statSync(showcasePath).size > 50_000, `Showcase PNG too small: ${showcasePath}`);

  // Review Focus #3: Lacrimosa split-tone yin-yang hair invariant
  // Viewer's LEFT (x < 480) = jet-black (median L* < 35)
  // Viewer's RIGHT (x > 540) = ice-white / pale-blue (median L* > 75)
  const lacHair = decodeRgbaPng(fs.readFileSync(path.join(WORK_ROOT, 'lacrimosa', 'hair.png')));
  const leftLs = [];
  const rightLs = [];
  for (let y = 0; y < lacHair.height; y++) {
    for (let x = 0; x < lacHair.width; x++) {
      const k = (y * lacHair.width + x) * 4;
      if (lacHair.data[k + 3] < 200) continue;
      const lStar = rgbToLStar(lacHair.data[k], lacHair.data[k + 1], lacHair.data[k + 2]);
      if (x < 480) leftLs.push(lStar);
      else if (x > 540) rightLs.push(lStar);
    }
  }
  assert.ok(leftLs.length > 5_000, `lacrimosa/hair.png left half too few opaque pixels: ${leftLs.length}`);
  assert.ok(rightLs.length > 5_000, `lacrimosa/hair.png right half too few opaque pixels: ${rightLs.length}`);
  const medLeft = median(leftLs);
  const medRight = median(rightLs);
  assert.ok(medLeft < 35, `lacrimosa/hair.png left-half (x<480) median L* expected < 35, got ${medLeft.toFixed(2)}`);
  assert.ok(medRight > 75, `lacrimosa/hair.png right-half (x>540) median L* expected > 75, got ${medRight.toFixed(2)}`);
  assert.ok(
    Math.abs(medRight - medLeft) > 40,
    `lacrimosa/hair.png split-tone contrast |L_right - L_left| expected > 40, got ${Math.abs(medRight - medLeft).toFixed(2)}`
  );
});

function countGreyBackPockets(img, { bg = [136, 136, 136], tol = 22, maxChroma = 15, minArea = 80 } = {}) {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const seen = new Uint8Array(n);
  const pockets = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Strictly outside central face-interior fill zone (so grey hairShadow fills stay ignored)
      if (x >= 285 && x <= 740 && y >= 325 && y <= 805) continue;
      const i = y * w + x;
      if (seen[i]) continue;
      const k = i * 4;
      if (data[k + 3] < 200) continue;
      const r = data[k];
      const g = data[k + 1];
      const b = data[k + 2];
      const dist = Math.hypot(r - bg[0], g - bg[1], b - bg[2]);
      const rng = Math.max(r, g, b) - Math.min(r, g, b);
      if (dist > tol || rng >= maxChroma) continue;
      const q = [i];
      let qh = 0;
      let x0 = x, x1 = x, y0 = y, y1 = y;
      seen[i] = 1;
      while (qh < q.length) {
        const p = q[qh++];
        const px = p % w;
        const py = (p / w) | 0;
        if (px < x0) x0 = px;
        if (px > x1) x1 = px;
        if (py < y0) y0 = py;
        if (py > y1) y1 = py;
        for (const d of [-1, 1, -w, w]) {
          const q2 = p + d;
          if (q2 < 0 || q2 >= n || seen[q2]) continue;
          const qx = q2 % w;
          const qy = (q2 / w) | 0;
          if (Math.abs(qx - px) > 1) continue;
          if (qx >= 285 && qx <= 740 && qy >= 325 && qy <= 805) continue;
          const k2 = q2 * 4;
          if (data[k2 + 3] < 200) continue;
          const r2 = data[k2];
          const g2 = data[k2 + 1];
          const b2 = data[k2 + 2];
          if (Math.hypot(r2 - bg[0], g2 - bg[1], b2 - bg[2]) <= tol && Math.max(r2, g2, b2) - Math.min(r2, g2, b2) < maxChroma) {
            seen[q2] = 1;
            q.push(q2);
          }
        }
      }
      if (q.length >= minArea) pockets.push({ area: q.length, box: [x0, y0, x1, y1] });
    }
  }
  return pockets;
}

test('batch1b regression fixes: zero trapped grey back.png loop pockets, continuous surtr left cheek lock without y=475 shelf, and zero elyms blue ribbon wedge', () => {
  // 1. Trapped #888888 grey backdrop pockets must be punched out of outer hair loops/coils/ribbons
  for (const [id, opts] of [
    ['lacrimosa', { bg: [136, 136, 136], tol: 20, maxChroma: 14, minArea: 120 }],
    ['surtr', { bg: [136, 136, 136], tol: 22, maxChroma: 15, minArea: 80 }],
    ['silver-wolf', { bg: [136, 136, 136], tol: 22, maxChroma: 15, minArea: 80 }],
    ['elyms', { bg: [138, 138, 138], tol: 22, maxChroma: 15, minArea: 80 }],
    ['morpheus', { bg: [136, 137, 136], tol: 26, maxChroma: 18, minArea: 30 }],
    ['cinderella', { bg: [132, 132, 132], tol: 26, maxChroma: 18, minArea: 30 }],
  ]) {
    const back = decodeRgbaPng(fs.readFileSync(path.join(WORK_ROOT, id, 'back.png')));
    const pockets = countGreyBackPockets(back, opts);
    assert.deepEqual(
      pockets,
      [],
      `${id}/back.png still has trapped grey backdrop pockets: ${JSON.stringify(pockets)}`
    );
  }

  // 2. Surtr hair.png: continuous opaque left cheek lock (y: 575..620 AND y: 685..730 core) and no hard binary shelf at y=475
  const surtrHair = decodeRgbaPng(fs.readFileSync(path.join(WORK_ROOT, 'surtr', 'hair.png')));
  for (const box of [
    { x0: 270, x1: 304, y0: 575, y1: 620 },
    { x0: 286, x1: 304, y0: 685, y1: 725 },
  ]) {
    let holes = 0;
    for (let y = box.y0; y <= box.y1; y++) {
      for (let x = box.x0; x <= box.x1; x++) {
        if (surtrHair.data[(y * surtrHair.width + x) * 4 + 3] < 240) holes++;
      }
    }
    assert.equal(holes, 0, `surtr/hair.png left cheek lock box ${JSON.stringify(box)} had ${holes} non-opaque cutout pixels`);
  }
  let maxShelfRun = 0;
  for (const y of [474, 475, 476]) {
    let run = 0;
    for (let x = 0; x < surtrHair.width; x++) {
      const aTop = surtrHair.data[(y * surtrHair.width + x) * 4 + 3];
      const aBot = surtrHair.data[((y + 1) * surtrHair.width + x) * 4 + 3];
      if (aTop >= 240 && aBot === 0) {
        run++;
        if (run > maxShelfRun) maxShelfRun = run;
      } else {
        run = 0;
      }
    }
  }
  assert.ok(maxShelfRun < 12, `surtr/hair.png has a hard binary horizontal shelf drop of ${maxShelfRun}px around y=475`);

  // 3. Elyms hair.png: 0 saturated blue ribbon pixels remaining in right-side ribbon wedge region (y: 655..735)
  const elymsHair = decodeRgbaPng(fs.readFileSync(path.join(WORK_ROOT, 'elyms', 'hair.png')));
  let ribbonPx = 0;
  for (let y = 655; y <= 735; y++) {
    for (let x = 746; x <= 820; x++) {
      const k = (y * elymsHair.width + x) * 4;
      const r = elymsHair.data[k];
      const g = elymsHair.data[k + 1];
      const b = elymsHair.data[k + 2];
      const a = elymsHair.data[k + 3];
      if (a > 128 && b - r >= 38 && g - r >= 10 && r < 190) ribbonPx++;
    }
  }
  assert.equal(ribbonPx, 0, `elyms/hair.png right ribbon wedge region (y:655..735, x>=746) still had ${ribbonPx} blue ribbon pixels`);
});

test('all 23 packs render cleanly in headless Chrome WebGL across 5 extreme poses with 0 border clips and 0 errors', async () => {
  const missing = ALL_CHARS.filter((c) => !fs.existsSync(resolvePackPath(REPO_ROOT, c.id))).map((c) => c.id);
  assert.deepEqual(missing, [], `Cannot run WebGL checks; missing packs: ${missing.join(', ')}`);

  await withHeadlessPage(async ({ navigate, evaluate, logs }) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    await evaluate(`(() => {
      window.__all23Errors = [];
      window.addEventListener('error', (e) => window.__all23Errors.push(e.message || String(e)));
      const origErr = console.error.bind(console);
      console.error = (...args) => {
        window.__all23Errors.push(args.map(String).join(' '));
        origErr(...args);
      };
    })()`);

    for (const spec of ALL_CHARS) {
      const packHttpUrl = '/' + spec.packRelPath.replace(/\\/g, '/');
      const report = await evaluate(`(async () => {
        const pack = await fetch(${JSON.stringify(packHttpUrl)}).then((r) => {
          if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + ${JSON.stringify(packHttpUrl)});
          return r.json();
        });
        const rigId = 'all23-' + ${JSON.stringify(spec.id)};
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
          return { id: ${JSON.stringify(spec.id)}, ready: false };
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
        }

        const pageErrText = (document.getElementById('qa-error')?.textContent || '').trim();
        host.remove();
        window.BotAvatar.undefine?.(rigId);
        return { id: ${JSON.stringify(spec.id)}, ready: true, poseResults, pageErrText };
      })()`);

      assert.equal(report.ready, true, `${spec.id}: avatar failed to initialize WebGL texture`);
      assert.equal(report.pageErrText, '', `${spec.id}: qa-error reported: ${report.pageErrText}`);
      for (const pr of report.poseResults) {
        assert.ok(
          pr.interiorAlpha > 5000,
          `${spec.id} pose (${pr.yaw},${pr.pitch}): expected >5000 opaque interior pixels, got ${pr.interiorAlpha}`
        );
        assert.equal(
          pr.borderClippedPixels,
          0,
          `${spec.id} pose (${pr.yaw},${pr.pitch}): expected 0 borderClippedPixels, got ${pr.borderClippedPixels}`
        );
      }
    }

    const runtimeErrors = await evaluate('window.__all23Errors');
    assert.deepEqual(runtimeErrors, [], `Runtime browser errors detected: ${runtimeErrors.join('; ')}`);

    const errorLogs = (logs || []).filter((l) => l.level === 'error' || l.type === 'error' || l.type === 'exception');
    assert.deepEqual(errorLogs, [], `Console/page error logs detected: ${JSON.stringify(errorLogs)}`);
  }, { width: 1280, height: 900, deviceScaleFactor: 1 });
});
