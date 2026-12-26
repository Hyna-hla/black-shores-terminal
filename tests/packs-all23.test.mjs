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

test('all 43 character packs exist with valid v2 schema, wuwa eyes, required layers, and extras', () => {
  assert.equal(ALL_CHARS.length, 43, `expected 43 roster characters, got ${ALL_CHARS.length}`);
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
    assert.equal(pack.rig?.eyes?.painted, true, `${spec.id}: expected rig.eyes.painted === true`);
    assert.ok(pack.rig?.backShell && typeof pack.rig.backShell === 'object', `${spec.id}: expected full 3D rig.backShell`);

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
  assert.deepEqual(missing, [], `Missing compiled packs (${missing.length}/43): ${missing.join(', ')}`);
});

test('all 43 handoff work layers have solid reconstructed back skulls, QA PNGs and showcase exist, and lacrimosa obeys split-tone L* invariant', () => {
  for (const spec of ALL_CHARS) {
    const id = spec.id;
    const backPath = path.join(WORK_ROOT, id, 'back.png');
    const hairPath = path.join(WORK_ROOT, id, 'hair.png');
    assert.ok(fs.existsSync(backPath), `Missing ${id}/back.png`);
    assert.ok(fs.existsSync(hairPath), `Missing ${id}/hair.png`);

    const back = decodeRgbaPng(fs.readFileSync(backPath));
    let backOpaque = 0;
    for (let i = 3; i < back.data.length; i += 4) if (back.data[i] > 200) backOpaque++;
    assert.ok(backOpaque > 140_000, `${id}/back.png expected solid reconstructed back skull (>140k opaque px), got ${backOpaque}`);

    const qaPngPath = path.join(QA_DIR, `${id}-qa.png`);
    assert.ok(fs.existsSync(qaPngPath), `Missing QA sheet PNG: ${qaPngPath}`);
    assert.ok(fs.statSync(qaPngPath).size > 10_000, `QA sheet PNG too small: ${qaPngPath}`);
  }

  // Silver Wolf healed crown under goggles has zero empty enclosed holes (alpha < 20)
  const swHair = decodeRgbaPng(fs.readFileSync(path.join(WORK_ROOT, 'silver-wolf', 'hair.png')));
  const swEmptyHoles = (() => {
    const { width: w, height: h, data } = swHair;
    const n = w * h, outside = new Uint8Array(n), q = new Int32Array(n);
    let qh = 0, qt = 0;
    const push = (i) => { if (!outside[i] && data[i * 4 + 3] < 20) { outside[i] = 1; q[qt++] = i; } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 1; y < h - 1; y++) { push(y * w); push(y * w + w - 1); }
    while (qh < qt) {
      const p = q[qh++], px = p % w;
      if (px > 0) push(p - 1);
      if (px < w - 1) push(p + 1);
      if (p >= w) push(p - w);
      if (p < n - w) push(p + w);
    }
    let cnt = 0;
    for (let y = 240; y <= 460; y++) {
      for (let x = 260; x <= 760; x++) {
        const i = y * w + x;
        if (data[i * 4 + 3] < 20 && !outside[i]) cnt++;
      }
    }
    return cnt;
  })();
  assert.equal(swEmptyHoles, 0, `silver-wolf/hair.png expected 0 empty holes under goggles, got ${swEmptyHoles}`);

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

test('handoff backExtra continuous shafts & clean elyms hair (zero lower ribbon bleed on hair.png)', () => {
  // 1. Qingxiao & Shu backExtra hairpins have continuous horizontal shafts connecting left & right tips behind the head
  for (const [id, midY] of [['qingxiao', 604], ['shu', 636]]) {
    const be = decodeRgbaPng(fs.readFileSync(path.join(WORK_ROOT, id, 'backExtra.png')));
    let centerShaftPx = 0;
    for (let y = midY - 25; y <= midY + 25; y++) {
      for (let x = 440; x <= 580; x++) {
        if (be.data[(y * be.width + x) * 4 + 3] > 200) centerShaftPx++;
      }
    }
    assert.ok(centerShaftPx > 400, `${id}/backExtra.png expected continuous center hairpin shaft (>400 px), got ${centerShaftPx}`);
  }

  // 2. Elyms hair.png has zero lower blue bow/ribbon pixels (bows are bound to back.png)
  const elymsHair = decodeRgbaPng(fs.readFileSync(path.join(WORK_ROOT, 'elyms', 'hair.png')));
  let lowerBowPx = 0;
  for (let y = 700; y <= 900; y++) {
    for (let x = 0; x < elymsHair.width; x++) {
      const k = (y * elymsHair.width + x) * 4;
      const r = elymsHair.data[k], g = elymsHair.data[k + 1], b = elymsHair.data[k + 2], a = elymsHair.data[k + 3];
      if (a > 128 && b - r >= 60 && g - r >= 20 && r < 140) lowerBowPx++;
    }
  }
  assert.equal(lowerBowPx, 0, `elyms/hair.png lower region still had ${lowerBowPx} blue bow pixels`);
});

test('all 43 packs render cleanly in headless Chrome WebGL across 5 extreme poses with 0 border clips and 0 errors', async () => {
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

test('Mutsumi retains both shaded ears on the face, with uninterrupted mint hair underneath', () => {
  const load = layer => decodeRgbaPng(fs.readFileSync(path.join(WORK_ROOT, 'mutsumi', layer + '.png')));
  const back = load('back'), face = load('face');
  // Rectangles bound the ears at the handoff pipeline's 1024px working size.
  for (const [left, right] of [[185, 246], [759, 836]]) {
    let ghost = 0, innerEar = 0, gaps = 0;
    for (let y = 524; y < 675; ++y) for (let x = left; x < right; ++x) {
      const i = (y * back.width + x) * 4;
      if (back.data[i + 3] < 200) ++gaps;
      if (back.data[i] - back.data[i + 1] > 4 && back.data[i + 3] > 96) ++ghost;
      if (face.data[i] - face.data[i + 1] > 14 && face.data[i + 3] > 120) ++innerEar;
    }
    assert.equal(ghost, 0, 'ear tint baked into rear hair at x=' + left);
    assert.equal(gaps, 0, 'empty cutout behind ear at x=' + left);
    assert.ok(innerEar > 2000, 'missing ear and shading on face at x=' + left);
  }
});

test('WuWa batch 2 preserves the ring pivot, fringe occlusion and rigid two-part hat', () => {
  const pack = id => JSON.parse(fs.readFileSync(resolvePackPath(REPO_ROOT, id), 'utf8'));
  const aya = pack('aya'), lucielle = pack('lucielle'), anna = pack('anna');
  assert.deepEqual(aya.rig.ahoge.pivot, [0.4673, 0.293]);
  assert.equal(aya.rig.ahoge.behindHair, false);
  assert.equal(lucielle.rig.ahoge.behindHair, true);
  assert.equal(anna.rig.backExtra.lag, 0);
  assert.equal(anna.rig.backExtra.matchFront, true);
  assert.ok(isValidDataUrl(anna.layers.frontExtra) && isValidDataUrl(anna.layers.backExtra));
  assert.ok(!anna.layers.ahoge);
});

test('Lily has a continuous cheek contour on both sides when the front locks swing away', async () => {
  await withHeadlessPage(async ({ navigate, evaluate }) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    const { splitRows, jump } = await evaluate(`(async () => {
      const { layers } = await fetch('/avatars/wuwa/lily.json').then(r => r.json());
      const face = new Image();
      face.src = layers.face;
      await face.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1024;
      const g = canvas.getContext('2d');
      g.drawImage(face, 0, 0, 1024, 1024);
      // The packed face is cropped differently from the original 1024px source.
      const pixels = g.getImageData(0, 526, 1024, 189).data;
      let splitRows = 0, jump = 0, prev;
      for (let y = 0; y < 189; y++) {
        const edges = [];
        let inside = false;
        for (let x = 0; x < 1024; x++) {
          const covered = pixels[4 * (y * 1024 + x) + 3] >= 128;
          if (covered !== inside) edges.push(x);
          inside = covered;
        }
        if (edges.length !== 2) splitRows++;
        if (prev && edges.length === 2 && prev.length === 2) {
          jump = Math.max(jump, Math.abs(edges[0]-prev[0]), Math.abs(edges[1]-prev[1]));
        }
        prev = edges;
      }
      return { splitRows, jump };
    })()`);
    assert.equal(splitRows, 0, 'detached sliver of skin under a lock');
    assert.ok(jump <= 3, 'hair-shaped notch along the jaw');
  });
});

test('the exposed lower cheek stays continuous when side locks move away', async () => {
  // Measure the packed silhouette, independently of the original matte paths.
  // Stop above the chin turn. Start below each ear or touching pendant.
  const belowEar = {
    anna: 66, 'rover-female': 105, 'rover-male': 112, qingxiao: 87, mornye: 57,
    denia: 78, sigrika: 104, sakiko: 92, mutsumi: 95, morpheus: 113,
    lynae: 113, carlotta: 87, lucy: 107,
  };
  await withHeadlessPage(async ({ navigate, evaluate }) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    for (const { id, packRelPath } of ALL_CHARS) {
      if (id === 'lily') continue; // Dedicated full-height check above.
      const url = '/' + packRelPath.split(path.sep).join('/');
      const result = await evaluate(`(async () => {
        const img = new Image();
        img.src = (await (await fetch(${JSON.stringify(url)})).json()).layers.face;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = c.height = 1024;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0, 1024, 1024);
        const pixels = g.getImageData(0, 0, 1024, 1024).data;
        const solid = (x, y) => pixels[(y * 1024 + x) * 4 + 3] >= 128;
        let bottom = 1023;
        while (bottom >= 0 && !solid(510, bottom)) bottom--;
        let prev, jump = 0, minSpan = 1024;
        for (let y = bottom - ${belowEar[id] ?? 161}; y < bottom - 29; y++) {
          let l = 510, r = 510;
          while (l > 0 && solid(l, y)) --l;
          while (r < 1024 && solid(r, y)) ++r;
          minSpan = Math.min(minSpan, r-l);
          if (prev) jump = Math.max(jump, Math.abs(prev[0]-l), Math.abs(prev[1]-r));
          prev = [l, r];
        }
        return { jump, minSpan };
      })()`);
      assert.ok(result.minSpan >= 180, id + ': gap inside the jaw');
      assert.ok(result.jump <= 3, id + ': contour moved ' + result.jump + 'px in one row');
    }
  });
});

test('Aya keeps a single set of curls and Lucielle has a continuous tuft above a covered forehead', async () => {
  await withHeadlessPage(async ({ navigate, evaluate }) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    const sample = await evaluate(`(async () => {
      const { layers } = await fetch('/avatars/wuwa/aya.json').then(r => r.json());
      const data = async src => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const c = document.createElement('canvas');
        c.width = c.height = 512;
        const g = c.getContext('2d');
        g.drawImage(image, 0, 0, 512, 512);
        return g.getImageData(0, 0, 512, 512).data;
      };
      const [back, hair, face] = await Promise.all([layers.back, layers.hair, layers.face].map(data));
      let front = 0, duplicate = 0, bare = 0, skull = 0;
      for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
        const i = (y * 512 + x) * 4;
        if (y > 369 && hair[i+3] > 160) {
          front++;
          if (back[i+3] > 96) duplicate++;
        }
        if (x > 225 && x < 285 && y > 225 && y < 270 && face[i+3] < 240) bare++;
        if (x > 206 && x < 305 && y > 153 && y < 265 && back[i+3] > 210) skull++;
      }
      const lucielle = (await fetch('/avatars/wuwa/lucielle.json').then(r => r.json())).layers;
      const [tuft, brow] = await Promise.all([data(lucielle.ahoge), data(lucielle.face)]);
      const rows = new Set();
      for (let i = 3; i < tuft.length; i += 4) {
        if (tuft[i] > 128) rows.add(Math.floor(i / (512 * 4)));
      }
      const gap = Math.max(...rows) - Math.min(...rows) + 1 - rows.size;
      const temples = [205, 305].map(x => brow[4 * (232 * 512 + x) + 3]);
      return { front, duplicate, bare, skull, gap, temples };
    })()`);
    assert.ok(sample.front > 3000, 'the two original curls must remain on the swinging layer');
    assert.equal(sample.duplicate, 0, 'long curls copied into the rear plate');
    assert.equal(sample.bare, 0, 'missing forehead behind the parting');
    assert.ok(sample.skull > 10000, 'preserve a solid crown for turns');
    assert.equal(sample.gap, 0, 'Lucielle has a detached tuft root');
    assert.ok(sample.temples.every(a => a > 240), 'tan rear layer exposed under Lucielle’s fringe');
  });
});

test('all 17 ahoge characters bundle independent ahoge layers/rigs and back hair decouples from chin pitch in WebGL', async () => {
  const AHOGE_IDS = [
    'aemeath', 'qingxiao', 'denia', 'rover-female', 'rover-male',
    'iuno', 'sigrika', 'silver-wolf', 'cinderella', 'elyms', 'lacrimosa',
    'aya', 'lucielle', 'suisui', 'carlotta', 'suoming', 'furina',
  ];
  for (const id of AHOGE_IDS) {
    const pack = JSON.parse(fs.readFileSync(resolvePackPath(REPO_ROOT, id), 'utf8'));
    assert.ok(isValidDataUrl(pack.layers?.ahoge), `${id}: expected independent layers.ahoge data URL`);
    assert.ok(Array.isArray(pack.rig?.ahoge?.pivot) && pack.rig.ahoge.pivot.length === 2, `${id}: expected rig.ahoge.pivot [u,v]`);
    assert.ok(Number(pack.rig?.ahoge?.span) > 0.05, `${id}: expected rig.ahoge.span > 0.05`);
  }

  await withHeadlessPage(async ({ navigate, evaluate }) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    const res = await evaluate(`(async () => {
      const waitFrames = (n = 2) => new Promise((r) => {
        let k = 0; const step = () => (++k >= n ? r() : requestAnimationFrame(step)); requestAnimationFrame(step);
      });
      const blank = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const measureBottom = async (packUrl, mode, pitchDeg) => {
        const pack = await fetch(packUrl).then((r) => r.json());
        const layers = { ...pack.layers };
        const rig = JSON.parse(JSON.stringify(pack.rig));
        if (mode === 'face') {
          delete layers.back; delete layers.hair; delete layers.backExtra; delete layers.frontExtra; delete layers.ahoge;
        } else {
          layers.face = blank; layers.eyes = null; delete layers.hair; delete layers.backExtra; delete layers.frontExtra; delete layers.ahoge;
          rig.portrait = null;
        }
        const rigId = 'pitch-test-' + mode + '-' + Math.random().toString(36).slice(2);
        window.BotAvatar.define(rigId, { ...pack, rig, layers });
        const av = document.createElement('bot-avatar');
        av.setAttribute('rig', rigId);
        av.setAttribute('blink', 'off');
        av.setAttribute('pose', '0 ' + pitchDeg);
        av.style.width = '200px';
        document.body.appendChild(av);
        await new Promise((r) => av.tex ? r() : av.addEventListener('load', r, { once: true }));
        av.resize?.(); av.applyPose?.();
        await waitFrames(2);
        const c = av.querySelector('canvas');
        const sc = document.createElement('canvas'); sc.width = c.width; sc.height = c.height;
        const cx = sc.getContext('2d', { willReadFrequently: true });
        cx.drawImage(c, 0, 0);
        const d = cx.getImageData(0, 0, c.width, c.height).data;
        let maxY = -1;
        for (let y = Math.floor(c.height * 0.55); y < c.height; y++) {
          for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 128) maxY = y;
        }
        av.remove();
        window.BotAvatar.undefine?.(rigId);
        return maxY;
      };
      const rmFaceDy = (await measureBottom('/avatars/wuwa/rover-male.json', 'face', 10)) - (await measureBottom('/avatars/wuwa/rover-male.json', 'face', -12));
      const rmBackDy = (await measureBottom('/avatars/wuwa/rover-male.json', 'back', 10)) - (await measureBottom('/avatars/wuwa/rover-male.json', 'back', -12));
      const fyFaceDy = (await measureBottom('/avatars/hsr/feiying.json', 'face', 10)) - (await measureBottom('/avatars/hsr/feiying.json', 'face', -12));
      const fyBackDy = (await measureBottom('/avatars/hsr/feiying.json', 'back', 10)) - (await measureBottom('/avatars/hsr/feiying.json', 'back', -12));

      // Verify independent ahoge spring velocity activates on poke() and settles cleanly
      const elymsPack = await fetch('/avatars/nte/elyms.json').then((r) => r.json());
      window.BotAvatar.define('ahoge-spring-test', elymsPack);
      const av = document.createElement('bot-avatar');
      av.setAttribute('rig', 'ahoge-spring-test');
      av.setAttribute('blink', 'off');
      av.style.width = '200px';
      document.body.appendChild(av);
      await new Promise((r) => av.tex ? r() : av.addEventListener('load', r, { once: true }));
      const hasAhogeTex = Boolean(av.ahogeTex);
      av.poke(0.18);
      const vYaw = av.vAhogeYaw;
      const vPitch = av.vAhogePitch;
      av.remove();
      window.BotAvatar.undefine?.('ahoge-spring-test');
      return { rmFaceDy, rmBackDy, fyFaceDy, fyBackDy, hasAhogeTex, vYaw, vPitch };
    })()`);

    assert.ok(res.rmFaceDy > 12, `rover-male chin expected positive pitch-down shift (>12px), got ${res.rmFaceDy}`);
    assert.ok(res.rmBackDy < -4, `rover-male back hair expected opposite negative shift (<-4px), got ${res.rmBackDy}`);
    assert.ok(res.fyFaceDy > 10, `feiying chin expected positive pitch-down shift (>10px), got ${res.fyFaceDy}`);
    assert.ok(res.fyBackDy < -4, `feiying back hair expected opposite negative shift (<-4px), got ${res.fyBackDy}`);
    assert.equal(res.hasAhogeTex, true, 'elyms should load independent ahogeTex');
    assert.ok(Math.abs(res.vYaw) > 20 && Math.abs(res.vPitch) > 20, `ahoge spring should kick on poke(), got vYaw=${res.vYaw}, vPitch=${res.vPitch}`);
  }, { width: 800, height: 600, deviceScaleFactor: 1 });
});
