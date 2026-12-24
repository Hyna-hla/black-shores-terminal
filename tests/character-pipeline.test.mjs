import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';
import { fetchRefsForCharacter } from '../tools/character-pipeline/fetch-refs.mjs';
import { generatePromptManifest } from '../tools/character-pipeline/prompt-manifest.mjs';
import { refineCharacterLayers } from '../tools/character-pipeline/refine-pack.mjs';
import { compileCharacterPack, splitToneGrow } from '../tools/character-pipeline/build-pack.mjs';
import { runPackQa } from '../tools/character-pipeline/qa-grid.mjs';

// ── Minimal pure-Node RGBA PNG codec (zero external deps) ────────────────────
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 1 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function decodePng(buf) {
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatParts = [];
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
      idatParts.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  assert.equal(bitDepth, 8, `Expected 8-bit PNG, got ${bitDepth}`);
  assert.equal(colorType, 6, `Expected RGBA PNG, got colorType ${colorType}`);
  const inflated = zlib.inflateSync(Buffer.concat(idatParts));
  const bpp = 4;
  const stride = width * bpp;
  const out = new Uint8Array(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    return pb <= pc ? b : c;
  };
  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filter = inflated[inPos++];
    const rowOff = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = inflated[inPos++];
      const a = x >= bpp ? out[rowOff + x - bpp] : 0;
      const b = y > 0 ? out[rowOff - stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[rowOff - stride + x - bpp] : 0;
      if (filter === 0) out[rowOff + x] = val;
      else if (filter === 1) out[rowOff + x] = (val + a) & 0xff;
      else if (filter === 2) out[rowOff + x] = (val + b) & 0xff;
      else if (filter === 3) out[rowOff + x] = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) out[rowOff + x] = (val + paeth(a, b, c)) & 0xff;
      else throw new Error(`Unsupported PNG filter ${filter}`);
    }
  }
  return { width, height, data: out };
}

// ── sRGB -> CIE Lab helpers ──────────────────────────────────────────────────
function rgbToLab(r, g, b) {
  const lin = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const R = lin(r), G = lin(g), B = lin(b);
  const X = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const Y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const Z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}

function deltaE(lab1, lab2) {
  return Math.hypot(lab1[0] - lab2[0], lab1[1] - lab2[1], lab1[2] - lab2[2]);
}

function median(arr) {
  const s = Float64Array.from(arr).sort();
  return s.length ? s[s.length >> 1] : 0;
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function makeBuf(w = 1024, h = 1024) {
  return new Uint8ClampedArray(w * h * 4);
}

function setPx(buf, w, x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= w || y >= 1024) return;
  const k = (y * w + x) * 4;
  buf[k] = r;
  buf[k + 1] = g;
  buf[k + 2] = b;
  buf[k + 3] = a;
}

function fillEllipse(buf, w, cx, cy, rx, ry, rgba) {
  const x0 = Math.max(0, Math.floor(cx - rx - 1));
  const x1 = Math.min(w - 1, Math.ceil(cx + rx + 1));
  const y0 = Math.max(0, Math.floor(cy - ry - 1));
  const y1 = Math.min(1023, Math.ceil(cy + ry + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d <= 1) setPx(buf, w, x, y, rgba[0], rgba[1], rgba[2], rgba[3] ?? 255);
    }
  }
}

function overComposite(dst, src) {
  for (let i = 0; i < dst.length; i += 4) {
    const sa = src[i + 3] / 255;
    if (sa <= 0) continue;
    const da = dst[i + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa > 0) {
      dst[i] = Math.round((src[i] * sa + dst[i] * da * (1 - sa)) / oa);
      dst[i + 1] = Math.round((src[i + 1] * sa + dst[i + 1] * da * (1 - sa)) / oa);
      dst[i + 2] = Math.round((src[i + 2] * sa + dst[i + 2] * da * (1 - sa)) / oa);
      dst[i + 3] = Math.round(oa * 255);
    }
  }
}

function drawFourPointStar(buf, w, cx, cy, outerR, innerR, rgba) {
  for (let y = Math.floor(cy - outerR); y <= Math.ceil(cy + outerR); y++) {
    for (let x = Math.floor(cx - outerR); x <= Math.ceil(cx + outerR); x++) {
      const dx = Math.abs(x - cx);
      const dy = Math.abs(y - cy);
      // Diamond + slender spikes
      const inCore = dx + dy <= innerR;
      const inHoriz = dx <= outerR && dy <= innerR * (1 - dx / outerR);
      const inVert = dy <= outerR && dx <= innerR * (1 - dy / outerR);
      if (inCore || inHoriz || inVert) {
        setPx(buf, w, x, y, rgba[0], rgba[1], rgba[2], rgba[3] ?? 255);
      }
    }
  }
}

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-pipeline-test-'));
  return Promise.resolve()
    .then(() => fn(dir))
    .finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}

function writePng(filePath, buf, w = 1024, h = 1024) {
  fs.writeFileSync(filePath, encodePng(w, h, buf));
}

// ── Test 1: Review Focus #1 — Chin outline strip & forehead mark preservation ─
test('Test 1: refineCharacterLayers strips dark chin outline, adds cheek blush, preserves forehead mark, and keeps flat.png immutable', async () => {
  await withTempDir(async (tmp) => {
    const workDir = path.join(tmp, 'work');
    fs.mkdirSync(workDir, { recursive: true });
    const W = 1024;
    const skin = [0xfd, 0xf6, 0xf0, 255]; // #FDF6F0
    const darkOutline = [0x5a, 0x3a, 0x3a, 255]; // #5A3A3A
    const markCol = [0x2b, 0x30, 0x3a, 255]; // #2B303A
    const darkOutlineLab = rgbToLab(0x5a, 0x3a, 0x3a);
    const skinLab = rgbToLab(0xfd, 0xf6, 0xf0);

    // Back hair cavity behind face
    const back = makeBuf();
    fillEllipse(back, W, 512, 500, 270, 260, [0xc6, 0x9d, 0x52, 255]);

    // Face with 4px dark brown chin/jaw outline + dark star mark inside { x: 482, y: 400, w: 60, h: 90 }
    const face = makeBuf();
    const fcx = 512, fcy = 550, frx = 200, fry = 185;
    fillEllipse(face, W, fcx, fcy, frx, fry, skin);
    for (let y = Math.floor(fcy - fry - 2); y <= Math.ceil(fcy + fry + 2); y++) {
      for (let x = Math.floor(fcx - frx - 2); x <= Math.ceil(fcx + frx + 2); x++) {
        const d = Math.sqrt(((x - fcx) / frx) ** 2 + ((y - fcy) / fry) ** 2);
        // 4px dark contour around lower jaw/chin (and around outer rim)
        if (d <= 1.0 && d >= 1.0 - 4 / frx && y >= fcy - 10) {
          setPx(face, W, x, y, ...darkOutline);
        }
      }
    }
    drawFourPointStar(face, W, 512, 445, 22, 8, markCol);

    // Crown hair above forehead mark
    const hair = makeBuf();
    fillEllipse(hair, W, 512, 345, 235, 85, [0xf3, 0xdc, 0x96, 255]);

    // Composite flat.png (immutable!)
    const flat = makeBuf();
    overComposite(flat, back);
    overComposite(flat, face);
    fillEllipse(flat, W, 432, 570, 20, 32, [0x34, 0x63, 0xc2, 255]);
    fillEllipse(flat, W, 592, 570, 20, 32, [0x34, 0x63, 0xc2, 255]);
    overComposite(flat, hair);

    writePng(path.join(workDir, 'flat.png'), flat);
    writePng(path.join(workDir, 'back.png'), back);
    writePng(path.join(workDir, 'face.png'), face);
    writePng(path.join(workDir, 'hair.png'), hair);
    const flatHashBefore = sha256File(path.join(workDir, 'flat.png'));

    const res = await refineCharacterLayers({
      charId: 'cartethyia',
      workDir,
      styleMode: 'lineless-mochi',
      preserveMasks: { foreheadMark: { x: 482, y: 400, w: 60, h: 90 } },
    });

    assert.ok(res.writtenLayers.includes('face.png'));
    assert.ok(!res.writtenLayers.includes('flat.png'));
    assert.equal(sha256File(path.join(workDir, 'flat.png')), flatHashBefore, 'flat.png must remain immutable');
    assert.equal(res.metrics.chinOutlineRemoved, true, 'chinOutlineRemoved should be true');
    assert.ok(
      res.metrics.foreheadMarkPreservedRatio !== null && res.metrics.foreheadMarkPreservedRatio >= 0.9,
      `Expected foreheadMarkPreservedRatio >= 0.90, got ${res.metrics.foreheadMarkPreservedRatio}`,
    );

    const refinedFace = decodePng(fs.readFileSync(path.join(workDir, 'face.png')));

    // Assert bottom jaw outer 6px rim has 0 dark brown pixels (dE from #5A3A3A > 25)
    let darkRimHits = 0;
    let rimChecked = 0;
    for (let x = fcx - 160; x <= fcx + 160; x++) {
      let bottomY = -1;
      for (let y = W - 1; y >= fcy; y--) {
        if (refinedFace.data[(y * W + x) * 4 + 3] > 64) {
          bottomY = y;
          break;
        }
      }
      if (bottomY < 0) continue;
      for (let y = Math.max(0, bottomY - 5); y <= bottomY; y++) {
        const k = (y * W + x) * 4;
        if (refinedFace.data[k + 3] <= 32) continue;
        rimChecked++;
        const pLab = rgbToLab(refinedFace.data[k], refinedFace.data[k + 1], refinedFace.data[k + 2]);
        if (deltaE(pLab, darkOutlineLab) <= 25) darkRimHits++;
      }
    }
    assert.ok(rimChecked > 500, 'Expected to inspect >500 bottom jaw rim pixels');
    assert.equal(darkRimHits, 0, `Expected 0 dark brown outline pixels on bottom jaw rim, found ${darkRimHits}`);

    // Assert cheek blush pixels added (warmer/rosier than base #FDF6F0 skin)
    let blushPx = 0;
    for (let y = fcy + 20; y <= fcy + 150; y++) {
      for (let x = fcx - 160; x <= fcx + 160; x++) {
        const k = (y * W + x) * 4;
        if (refinedFace.data[k + 3] < 200) continue;
        const r = refinedFace.data[k], g = refinedFace.data[k + 1], b = refinedFace.data[k + 2];
        const dS = deltaE(rgbToLab(r, g, b), skinLab);
        if (r > g + 8 && dS > 4) blushPx++;
      }
    }
    assert.ok(blushPx > 100, `Expected cheek blush pixels to be painted, found only ${blushPx}`);
  });
});

// ── Test 2: Review Focus #2 — Hair highlight luminance clamping ──────────────
test('Test 2: refineCharacterLayers clamps hair lightness <= 95 with zero double-stack boost while lifting mid-tone crown', async () => {
  await withTempDir(async (tmp) => {
    const workDir = path.join(tmp, 'work');
    fs.mkdirSync(workDir, { recursive: true });
    const W = 1024;
    const midBlue = [0x4a, 0x6f, 0xa5, 255]; // #4A6FA5
    const glossyPatch = [0xe4, 0xeb, 0xf2, 255]; // #E4EBF2 (L ≈ 92.7)

    const back = makeBuf();
    fillEllipse(back, W, 512, 480, 260, 240, [0x2a, 0x42, 0x6b, 255]);

    const face = makeBuf();
    fillEllipse(face, W, 512, 560, 190, 175, [0xfd, 0xf6, 0xf0, 255]);

    // Hair with mid-tone blue crown + pre-painted glossy highlight patch on right side
    const hair = makeBuf();
    fillEllipse(hair, W, 512, 390, 250, 150, midBlue);
    fillEllipse(hair, W, 620, 355, 50, 30, glossyPatch);

    const flat = makeBuf();
    overComposite(flat, back);
    overComposite(flat, face);
    overComposite(flat, hair);

    writePng(path.join(workDir, 'flat.png'), flat);
    writePng(path.join(workDir, 'back.png'), back);
    writePng(path.join(workDir, 'face.png'), face);
    writePng(path.join(workDir, 'hair.png'), hair);

    const res = await refineCharacterLayers({
      charId: 'iuno',
      workDir,
      styleMode: 'lineless-mochi',
    });

    assert.ok(
      res.metrics.maxHairL <= 95,
      `Expected metrics.maxHairL <= 95, got ${res.metrics.maxHairL}`,
    );

    const refinedHair = decodePng(fs.readFileSync(path.join(workDir, 'hair.png')));
    let measuredMaxL = 0;
    const crownLs = [];
    const patchLs = [];
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        const k = (y * W + x) * 4;
        if (refinedHair.data[k + 3] < 200) continue;
        const [L] = rgbToLab(refinedHair.data[k], refinedHair.data[k + 1], refinedHair.data[k + 2]);
        if (L > measuredMaxL) measuredMaxL = L;
        // Sample mid-tone crown region (away from pre-painted glossy patch)
        if (x >= 440 && x <= 530 && y >= 330 && y <= 360) crownLs.push(L);
        // Sample pre-painted highlight patch center
        if (x >= 605 && x <= 635 && y >= 345 && y <= 365) patchLs.push(L);
      }
    }
    const baseMidL = rgbToLab(0x4a, 0x6f, 0xa5)[0];
    const basePatchL = rgbToLab(0xe4, 0xeb, 0xf2)[0];
    assert.ok(measuredMaxL <= 95, `Measured opaque hair max L* must be <= 95, got ${measuredMaxL}`);
    assert.ok(
      median(crownLs) > baseMidL + 2,
      `Expected mid-tone crown region to receive angel-ring lift above L=${baseMidL.toFixed(1)}, got ${median(crownLs).toFixed(1)}`,
    );
    assert.ok(
      median(patchLs) <= basePatchL + 0.8,
      `Pre-painted glossy patch (L=${basePatchL.toFixed(1)}) must not double-stack, got ${median(patchLs).toFixed(1)}`,
    );
  });
});

// ── Test 3: Review Focus #3 — Split-tone isolation, compile v2 & 9-grid QA ───
test('Test 3: splitToneGrow isolates yin-yang hair, compileCharacterPack builds Lacrimosa v2, and runPackQa passes with 0 border clips', async () => {
  await withTempDir(async (tmp) => {
    const layersDir = path.join(tmp, 'lacrimosa');
    fs.mkdirSync(layersDir, { recursive: true });
    const W = 1024;
    const whiteHair = [0xf4, 0xf6, 0xfa, 255]; // #F4F6FA
    const blackHair = [0x1e, 0x20, 0x28, 255]; // #1E2028
    const skin = [0xf8, 0xe9, 0xdf, 255]; // Lacrimosa skin #F8E9DF
    const crimsonEye = [0xa8, 0x1d, 0x34, 255]; // #A81D34

    // Direct unit check on splitToneGrow (strict dE < 18 nearest-neighbor continuity)
    {
      const sw = 64, sh = 32;
      const n = sw * sh;
      const img = { w: sw, h: sh, r: new Float32Array(n), g: new Float32Array(n), b: new Float32Array(n), a: new Float32Array(n) };
      const seed = new Uint8Array(n);
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const i = y * sw + x;
          const col = x < 32 ? whiteHair : blackHair;
          img.r[i] = col[0];
          img.g[i] = col[1];
          img.b[i] = col[2];
          img.a[i] = 1;
          if (x < 10 && y >= 10 && y < 22) seed[i] = 1;
        }
      }
      const grown = splitToneGrow(img, seed, { reachPx: 30, seedDeMax: 18 });
      let bledToBlack = 0;
      let filledWhite = 0;
      for (let y = 10; y < 22; y++) {
        for (let x = 0; x < sw; x++) {
          if (x >= 32 && grown[y * sw + x]) bledToBlack++;
          if (x < 32 && grown[y * sw + x]) filledWhite++;
        }
      }
      assert.ok(filledWhite > 200, `Expected splitToneGrow to grow across left white region, got ${filledWhite}`);
      assert.equal(bledToBlack, 0, `splitToneGrow must not bleed white seed into right black half, bled ${bledToBlack} px`);
    }

    // Build centered 1024x1024 Lacrimosa fixture (generous margin so 9-grid + 3 exprs never clip borders)
    const back = makeBuf();
    for (let y = 260; y <= 700; y++) {
      for (let x = 280; x <= 744; x++) {
        if (((x - 512) / 225) ** 2 + ((y - 470) / 215) ** 2 <= 1) {
          const col = x < 512 ? [0xc8, 0xcc, 0xd8, 255] : [0x1a, 0x1c, 0x24, 255];
          setPx(back, W, x, y, ...col);
        }
      }
    }

    const face = makeBuf();
    fillEllipse(face, W, 512, 545, 165, 150, skin);

    // Split-tone front hair: crisp left-white (#F4F6FA) / right-black (#1E2028) bangs + side locks
    const hair = makeBuf();
    for (let y = 260; y <= 630; y++) {
      for (let x = 290; x <= 734; x++) {
        const inCrown = ((x - 512) / 210) ** 2 + ((y - 380) / 115) ** 2 <= 1;
        const inLeftLock = x >= 310 && x <= 368 && y >= 390 && y <= 620;
        const inRightLock = x >= 656 && x <= 714 && y >= 390 && y <= 620;
        if (inCrown || inLeftLock || inRightLock) {
          setPx(hair, W, x, y, ...(x < 512 ? whiteHair : blackHair));
        }
      }
    }

    const flat = makeBuf();
    overComposite(flat, back);
    overComposite(flat, face);
    // Two dark symmetric vertical oval eyes inside face (outside hair bangs)
    fillEllipse(flat, W, 446, 560, 18, 30, crimsonEye);
    fillEllipse(flat, W, 578, 560, 18, 30, crimsonEye);
    overComposite(flat, hair);

    writePng(path.join(layersDir, 'flat.png'), flat);
    writePng(path.join(layersDir, 'back.png'), back);
    writePng(path.join(layersDir, 'face.png'), face);
    writePng(path.join(layersDir, 'hair.png'), hair);

    const outPath = path.join(tmp, 'lacrimosa.json');
    const pack = await compileCharacterPack({ charId: 'lacrimosa', layersDir, outPath });

    assert.equal(pack.format, 'bot-avatar-pack');
    assert.equal(pack.version, 2);
    assert.equal(pack.rig.eyes?.style, 'wuwa');
    assert.ok(typeof pack.layers.eyes === 'string' && pack.layers.eyes.startsWith('data:image/'), 'Expected valid eyes data URL');
    assert.ok(fs.existsSync(outPath), 'Expected compiled pack JSON to be written to outPath');

    // Decode compiled hair layer (may be webp or png data URL) via headless canvas and check split-tone separation
    let hairStats;
    await withHeadlessPage(async ({ evaluate }) => {
      hairStats = await evaluate(`(async () => {
        const img = new Image();
        img.src = ${JSON.stringify(pack.layers.hair)};
        await img.decode();
        const cv = document.createElement('canvas');
        cv.width = img.naturalWidth || 1024;
        cv.height = img.naturalHeight || 1024;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(img, 0, 0);
        const d = cx.getImageData(0, 0, cv.width, cv.height).data;
        const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
        const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
        const toL = (r, g, b) => 116 * f(0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)) - 16;
        const leftL = [], rightL = [];
        let darkBleedLeft = 0;
        const midX = cv.width >> 1;
        for (let y = 0; y < cv.height; y++) {
          for (let x = 0; x < cv.width; x++) {
            const k = (y * cv.width + x) * 4;
            if (d[k + 3] < 200) continue;
            const L = toL(d[k], d[k + 1], d[k + 2]);
            if (x < midX - 4) {
              leftL.push(L);
              if (L < 40) darkBleedLeft++;
            } else if (x > midX + 4) {
              rightL.push(L);
            }
          }
        }
        leftL.sort((a, b) => a - b);
        rightL.sort((a, b) => a - b);
        return {
          leftMedian: leftL.length ? leftL[leftL.length >> 1] : 0,
          rightMedian: rightL.length ? rightL[rightL.length >> 1] : 0,
          darkBleedLeft,
          leftCount: leftL.length,
          rightCount: rightL.length,
        };
      })()`);
    });
    assert.ok(hairStats.leftCount > 1000 && hairStats.rightCount > 1000, 'Expected substantial left and right hair pixels');
    assert.ok(hairStats.leftMedian > 80, `Expected left median L > 80, got ${hairStats.leftMedian}`);
    assert.ok(hairStats.rightMedian < 30, `Expected right median L < 30, got ${hairStats.rightMedian}`);
    assert.equal(hairStats.darkBleedLeft, 0, `Expected zero dark bleed into left white hair, got ${hairStats.darkBleedLeft}`);

    // Run 9-grid + 3-expression + baseline strip QA
    const qaPngPath = path.join(tmp, 'lacrimosa-qa.png');
    const qa = await runPackQa({
      charId: 'lacrimosa',
      packPath: outPath,
      outPath: qaPngPath,
      compareBaselineIds: ['shorekeeper', 'aemeath'],
    });
    assert.equal(qa.qaPngPath, path.resolve(qaPngPath));
    assert.ok(fs.existsSync(qaPngPath) && fs.statSync(qaPngPath).size > 1000, 'Expected non-empty QA PNG');
    assert.equal(qa.checks.borderClippedPixels, 0, `Expected 0 border clipped pixels, got ${qa.checks.borderClippedPixels}`);
    assert.ok(qa.checks.renderedPanels >= 14, `Expected >= 14 rendered panels (9 + 3 + 2 baselines), got ${qa.checks.renderedPanels}`);
    assert.equal(qa.passed, true, `Expected QA passed === true, got ${JSON.stringify(qa)}`);
  });
});

// ── Test 4: prompt-manifest & fetch-refs with mocked fetchImpl ───────────────
test('Test 4: generatePromptManifest and fetchRefsForCharacter work cleanly across PRTS/Huiji/Moegirl APIs without network', async () => {
  // prompt-manifest for lacrimosa (new-cross-game) and cartethyia (desktop-reset)
  const lacManifest = generatePromptManifest('lacrimosa');
  assert.equal(lacManifest.charId, 'lacrimosa');
  assert.equal(lacManifest.gameId, 'nte');
  assert.equal(lacManifest.mode, 'new-cross-game');
  assert.equal(lacManifest.backdrop, '#2B303A');
  assert.ok(lacManifest.flatPrompt.includes('1024'));
  assert.ok(lacManifest.flatPrompt.includes('#2B303A'));
  assert.match(lacManifest.flatPrompt, /lineless|mochi/i);
  assert.ok(lacManifest.occlusionPrompts.back && lacManifest.occlusionPrompts.face && lacManifest.occlusionPrompts.hair && lacManifest.occlusionPrompts.eyes);
  assert.ok(lacManifest.occlusionPrompts.frontExtra);
  assert.ok(lacManifest.layerRoles.includes('face') && lacManifest.layerRoles.includes('hair') && lacManifest.layerRoles.includes('frontExtra'));

  const cartManifest = generatePromptManifest('cartethyia');
  assert.equal(cartManifest.mode, 'desktop-reset');
  assert.equal(cartManifest.gameId, 'wuwa');

  // fetch-refs mocked across PRTS / Huiji / Moegirl
  const fakePng = encodePng(8, 8, new Uint8ClampedArray(8 * 8 * 4).fill(200));
  const requestedUrls = [];
  const makeMockFetch = (hostFilter) => async (url) => {
    const s = String(url);
    requestedUrls.push(s);
    if (s.includes('mock-cdn.invalid/')) {
      return new Response(fakePng, { status: 200, headers: { 'content-type': 'image/png' } });
    }
    if (s.includes('action=query') && (!hostFilter || s.includes(hostFilter))) {
      return new Response(
        JSON.stringify({
          query: {
            pages: {
              '101': {
                pageid: 101,
                title: 'MockChar',
                thumbnail: { source: 'https://mock-cdn.invalid/portrait.png', width: 512, height: 512 },
                images: [],
              },
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response(JSON.stringify({ query: { pages: { '-1': { missing: '' } } } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  await withTempDir(async (tmp) => {
    const shuDir = path.join(tmp, 'shu');
    const shuRes = await fetchRefsForCharacter('shu', { outDir: shuDir, fetchImpl: makeMockFetch('prts.wiki') });
    assert.equal(shuRes.charId, 'shu');
    assert.ok(shuRes.savedFiles.length >= 1, 'Expected at least 1 saved ref file for shu');
    assert.ok(fs.existsSync(shuRes.savedFiles[0]), 'Expected saved ref file to exist');
    assert.ok(shuRes.paletteHint?.hairPrimary, 'Expected paletteHint for shu');
    assert.ok(requestedUrls.some((u) => u.includes('prts.wiki/api.php')), 'Expected PRTS wiki query');

    // Also verify Huiji (wuwa/hsr) & Moegirl work cleanly
    const cartDir = path.join(tmp, 'shorekeeper');
    const skRes = await fetchRefsForCharacter('shorekeeper', { outDir: cartDir, fetchImpl: makeMockFetch('huijiwiki.com') });
    assert.ok(skRes.savedFiles.length >= 1);
    assert.ok(requestedUrls.some((u) => u.includes('huijiwiki.com/api.php')), 'Expected Huiji wiki query');

    const lacDir = path.join(tmp, 'lacrimosa');
    const lacRes = await fetchRefsForCharacter('lacrimosa', { outDir: lacDir, fetchImpl: makeMockFetch('moegirl.org.cn') });
    assert.ok(lacRes.savedFiles.length >= 1);
    assert.ok(requestedUrls.some((u) => u.includes('moegirl.org.cn/api.php')), 'Expected Moegirl wiki query');
  });
});

// ── Test 5 (Review Fix #1): QA gate fails on unloaded/broken avatar textures ─
test('Test 5: runPackQa fails instead of false-passing when avatar textures fail to load', async () => {
  await withTempDir(async (tmp) => {
    const brokenPackPath = path.join(tmp, 'broken-pack.json');
    const qaPngPath = path.join(tmp, 'broken-qa.png');
    const brokenPack = {
      format: 'bot-avatar-pack',
      version: 2,
      name: 'Broken',
      rig: {
        head: { x: 0.5, y: 0.5, rx: 0.25, ry: 0.25, depth: 0.22, profile: 0.8 },
        bumps: [],
        backShell: { depth: 0.23, taper: [0.45, 0.72], uv: 0.92 },
        locks: { root: 0.4, full: 0.6, x: [0.35, 0.65], center: 0.2, rootBlur: 0.06, swing: 0.2, maxSwing: 0.1 },
        eyes: { mode: 'sprite', style: 'wuwa', perDeg: 0.001, x: [-0.02, 0.02], y: [-0.01, 0.01], at: [0.4, 0.6, 0.55], scale: 1 },
        shade: 0.45,
        camera: 3.2,
        rest: { yaw: 0, pitch: 0 },
        idle: { yaw: 0, pitch: 0 },
        headYaw: [-18, 18],
        headPitch: [-12, 8],
        gazeYaw: [-40, 40],
        gazePitch: [-28, 28],
        reach: 1.4,
        overflow: 0.1,
      },
      layers: {
        back: 'data:image/png;base64,NOT_VALID_PNG',
        face: 'data:image/png;base64,NOT_VALID_PNG',
        hair: 'data:image/png;base64,NOT_VALID_PNG',
        eyes: 'data:image/png;base64,NOT_VALID_PNG',
        flat: 'data:image/png;base64,NOT_VALID_PNG',
      },
    };
    fs.writeFileSync(brokenPackPath, JSON.stringify(brokenPack), 'utf8');

    const qa = await runPackQa({
      charId: 'lacrimosa',
      packPath: brokenPackPath,
      outPath: qaPngPath,
    });
    assert.equal(qa.passed, false, `Broken pack must fail QA, got ${JSON.stringify(qa)}`);
    assert.equal(qa.checks.renderedPanels, 0, `Expected 0 rendered panels for broken pack, got ${qa.checks.renderedPanels}`);
  });
});

// ── Test 6 (Review Fix #2): Border flood-fill keying on opaque #2B303A flat ──
test('Test 6: opaque #2B303A flat.png preserves interior #2B303A forehead mark and dark eyes during refine and compile', async () => {
  await withTempDir(async (tmp) => {
    const workDir = path.join(tmp, 'work');
    fs.mkdirSync(workDir, { recursive: true });
    const W = 1024;
    const backdrop = [0x2b, 0x30, 0x3a, 255]; // #2B303A
    const skin = [0xfd, 0xf6, 0xf0, 255]; // #FDF6F0
    const hairCol = [0xf3, 0xdc, 0x96, 255];

    const back = makeBuf();
    fillEllipse(back, W, 512, 495, 255, 235, [0xc6, 0x9d, 0x52, 255]);

    // Transparent face.png WITHOUT the forehead mark (forces fromFlat capture!)
    const face = makeBuf();
    fillEllipse(face, W, 512, 550, 190, 175, skin);

    // Hair cleanly above y=400 so forehead mark at (512, 445) is uncovered
    const hair = makeBuf();
    fillEllipse(hair, W, 512, 320, 225, 70, hairCol);

    // Opaque #2B303A flat.png containing BOTH the #2B303A forehead star mark AND #2B303A vertical oval eyes
    const flat = makeBuf();
    for (let i = 0; i < flat.length; i += 4) {
      flat[i] = backdrop[0];
      flat[i + 1] = backdrop[1];
      flat[i + 2] = backdrop[2];
      flat[i + 3] = 255;
    }
    overComposite(flat, back);
    overComposite(flat, face);
    drawFourPointStar(flat, W, 512, 445, 22, 8, backdrop);
    fillEllipse(flat, W, 446, 565, 18, 30, backdrop);
    fillEllipse(flat, W, 578, 565, 18, 30, backdrop);
    overComposite(flat, hair);

    writePng(path.join(workDir, 'flat.png'), flat);
    writePng(path.join(workDir, 'back.png'), back);
    writePng(path.join(workDir, 'face.png'), face);
    writePng(path.join(workDir, 'hair.png'), hair);

    const refined = await refineCharacterLayers({
      charId: 'cartethyia',
      workDir,
      styleMode: 'lineless-mochi',
      preserveMasks: { foreheadMark: { x: 482, y: 400, w: 60, h: 90 } },
    });
    assert.ok(
      refined.metrics.foreheadMarkPreservedRatio !== null && refined.metrics.foreheadMarkPreservedRatio >= 0.9,
      `Expected #2B303A fromFlat forehead mark preservation >= 0.90, got ${refined.metrics.foreheadMarkPreservedRatio}`,
    );

    const outPath = path.join(tmp, 'cartethyia.json');
    const pack = await compileCharacterPack({ charId: 'cartethyia', layersDir: workDir, outPath });
    assert.equal(pack.version, 2);
    assert.equal(pack.rig.eyes?.style, 'wuwa');
    assert.ok(
      typeof pack.layers.eyes === 'string' && pack.layers.eyes.startsWith('data:image/'),
      `Expected auto-extracted eyes from opaque #2B303A flat.png with #2B303A eyes, got ${pack.layers.eyes}`,
    );
  });
});

// ── Test 7 (Review Fix #3): Fallback path inside REPO_ROOT embeds data: URLs ─
test('Test 7: compileCharacterPack fallback path inside repo never leaks root-relative HTTP URLs', async () => {
  const repoPipelineDir = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../tools/character-pipeline');
  const tmpInsideRepo = fs.mkdtempSync(path.join(repoPipelineDir, '.tmp-fallback-'));
  try {
    const W = 1024;
    const skin = [0xfd, 0xf6, 0xf0, 255];
    const hairCol = [0xf3, 0xdc, 0x96, 255];

    const back = makeBuf();
    fillEllipse(back, W, 512, 495, 250, 230, [0xc6, 0x9d, 0x52, 255]);
    const face = makeBuf();
    fillEllipse(face, W, 512, 550, 180, 165, skin);
    const frontExtra = makeBuf();
    fillEllipse(frontExtra, W, 512, 310, 90, 22, [0xc5, 0xd2, 0xe8, 255]);

    const flat = makeBuf();
    overComposite(flat, back);
    overComposite(flat, face);
    fillEllipse(flat, W, 446, 565, 18, 30, [0x34, 0x63, 0xc2, 255]);
    fillEllipse(flat, W, 578, 565, 18, 30, [0x34, 0x63, 0xc2, 255]);
    fillEllipse(flat, W, 512, 355, 210, 75, hairCol);
    overComposite(flat, frontExtra);

    // Deliberately omit hair.png to exercise the buildLayers fallback path inside REPO_ROOT
    writePng(path.join(tmpInsideRepo, 'flat.png'), flat);
    writePng(path.join(tmpInsideRepo, 'back.png'), back);
    writePng(path.join(tmpInsideRepo, 'face.png'), face);
    writePng(path.join(tmpInsideRepo, 'frontExtra.png'), frontExtra);

    const pack = await compileCharacterPack({
      charId: 'cartethyia',
      layersDir: tmpInsideRepo,
      outPath: path.join(tmpInsideRepo, 'out.json'),
    });
    for (const [role, val] of Object.entries(pack.layers)) {
      if (val == null) continue;
      assert.ok(
        typeof val === 'string' && val.startsWith('data:image/'),
        `Layer "${role}" leaked non-data URL: ${String(val).slice(0, 80)}`,
      );
    }
  } finally {
    fs.rmSync(tmpInsideRepo, { recursive: true, force: true });
  }
});

// Check actual opaque pixels rather than relying on a successful atlas decode.
test('Pixel fighters retain clear cell edges, planted idle feet and solid weapon grips', () => {
  const folder = new URL('../assets/actors/', import.meta.url);
  const cast = JSON.parse(fs.readFileSync(new URL('pixel-cast.json', folder)));
  for (const actor of cast) {
    const {width, height, data} = decodePng(fs.readFileSync(new URL(actor.img, folder)));
    assert.deepEqual([width, height], [960, 384], actor.id);
    const slots = new Set();
    let minY = 96;
    for (const {r, f} of Object.values(actor.anims)) for (const frame of f) {
      const [c, , hx, hy] = frame;
      const slot = 12 * r + c;
      const label = actor.id + ' frame ' + slot;
      const alpha = (x, y) => data[((r * 96 + y) * width + c * 80 + x) * 4 + 3];
      slots.add(slot);
      let top = 96, bottom = -1, left = 80, right = -1;
      for (let y = 0; y < 96; y++) for (let x = 0; x < 80; x++) {
        if (!alpha(x,y)) continue;
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
      assert.ok(top <= bottom && top > 0 && bottom < 95 && left > 0 && right < 79, label);
      if (slot < 6) {
        assert.equal(bottom, 86, label + ' foot contact');
        minY = Math.min(minY, top);
      }
      if (slot >= 24 && slot < 35 && slot !== 30) {
        assert.equal(alpha(hx, hy + 14), 255, label + ' sword detached');
      }
    }
    assert.equal(slots.size, 48, actor.id);
    assert.equal(actor.rig.height, 87 - minY, actor.id + ' standing height');
  }
});
