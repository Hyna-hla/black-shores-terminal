import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const BRAND_DIR = path.join(REPO_ROOT, 'assets', 'brand');
const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function readPngHeader(buf) {
  assert.ok(buf.length >= 29, 'PNG buffer too small');
  assert.deepEqual(buf.subarray(0, 8), PNG_SIG, 'Invalid PNG signature');
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25],
  };
}

function decodeRgbaPngCorner(buf) {
  const { width, height, bitDepth, colorType } = readPngHeader(buf);
  assert.equal(bitDepth, 8);
  assert.equal(colorType, 6, 'Expected 8-bit RGBA PNG');
  const idatChunks = [];
  let off = 8;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.subarray(off + 4, off + 8).toString('ascii');
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IDAT') idatChunks.push(data);
    off += 12 + len;
    if (type === 'IEND') break;
  }
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * 4;
  // Reconstruct first scanline (row 0) for filter types 0 (None) or 1 (Sub)
  const filter0 = raw[0];
  const row0 = Buffer.alloc(stride);
  for (let i = 0; i < stride; i++) {
    const val = raw[1 + i];
    if (filter0 === 0) row0[i] = val;
    else if (filter0 === 1) row0[i] = (val + (i >= 4 ? row0[i - 4] : 0)) & 0xff;
    else if (filter0 === 2) row0[i] = val; // prior row is all zeros
    else if (filter0 === 3) row0[i] = (val + Math.floor((i >= 4 ? row0[i - 4] : 0) / 2)) & 0xff;
    else if (filter0 === 4) {
      const a = i >= 4 ? row0[i - 4] : 0;
      row0[i] = (val + a) & 0xff;
    }
  }
  return {
    width,
    height,
    topLeft: [row0[0], row0[1], row0[2], row0[3]],
    topRight: [row0[stride - 4], row0[stride - 3], row0[stride - 2], row0[stride - 1]],
  };
}

function parseIco(buf) {
  assert.ok(buf.length >= 6, 'ICO buffer too small');
  assert.equal(buf.readUInt16LE(0), 0, 'ICO reserved must be 0');
  assert.equal(buf.readUInt16LE(2), 1, 'ICO type must be 1');
  const count = buf.readUInt16LE(4);
  const entries = [];
  for (let i = 0; i < count; i++) {
    const off = 6 + i * 16;
    const rawW = buf[off];
    const rawH = buf[off + 1];
    const width = rawW === 0 ? 256 : rawW;
    const height = rawH === 0 ? 256 : rawH;
    const planes = buf.readUInt16LE(off + 4);
    const bitCount = buf.readUInt16LE(off + 6);
    const bytesInRes = buf.readUInt32LE(off + 8);
    const imageOffset = buf.readUInt32LE(off + 12);
    const payload = buf.subarray(imageOffset, imageOffset + bytesInRes);
    entries.push({ width, height, planes, bitCount, bytesInRes, imageOffset, payload });
  }
  return entries;
}

test('encodeIco packs multi-size PNG frames into a valid Windows ICO binary', async () => {
  const { encodeIco } = await import('../tools/lib/build-brand-icons.mjs');
  const makeDummyPng = (size) => {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    return Buffer.concat([PNG_SIG, Buffer.from([0, 0, 0, 13]), Buffer.from('IHDR'), ihdr, Buffer.alloc(4)]);
  };

  const ico = encodeIco([
    { size: 16, png: makeDummyPng(16) },
    { size: 256, png: makeDummyPng(256) },
  ]);
  const entries = parseIco(ico);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].width, 16);
  assert.equal(entries[0].height, 16);
  assert.equal(entries[1].width, 256);
  assert.equal(entries[1].height, 256);
  assert.deepEqual(entries[0].payload.subarray(0, 8), PNG_SIG);
  assert.deepEqual(entries[1].payload.subarray(0, 8), PNG_SIG);

  assert.throws(() => encodeIco([]), /at least one/i);
  assert.throws(() => encodeIco([{ size: 32, png: Buffer.from('not-a-png') }]), /PNG/i);
});

test('checked-in Lily brand icon assets exist with exact sizes, transparency, and 7-frame Windows ICO', () => {
  const expectedPngs = [
    ['lily-transparent-1024.png', 1024],
    ['app-icon.png', 256],
    ['tray-icon.png', 64],
    ['android-badge-512.png', 512],
    ['android-hdpi.png', 72],
    ['android-xhdpi.png', 96],
    ['android-xxhdpi.png', 144],
    ['android-xxxhdpi.png', 192],
    ['favicon.png', 64],
  ];

  for (const [file, size] of expectedPngs) {
    const fp = path.join(BRAND_DIR, file);
    assert.ok(fs.existsSync(fp), `missing brand icon asset: assets/brand/${file}`);
    const hdr = readPngHeader(fs.readFileSync(fp));
    assert.equal(hdr.width, size, `${file} width expected ${size}, got ${hdr.width}`);
    assert.equal(hdr.height, size, `${file} height expected ${size}, got ${hdr.height}`);
  }

  // Transparent Windows app & tray icons must have transparent corners.
  for (const file of ['app-icon.png', 'tray-icon.png']) {
    const corner = decodeRgbaPngCorner(fs.readFileSync(path.join(BRAND_DIR, file)));
    assert.equal(corner.topLeft[3], 0, `${file} top-left corner must be transparent`);
    assert.equal(corner.topRight[3], 0, `${file} top-right corner must be transparent`);
  }

  // Android badge icon should be filled dark Black Shores backdrop (opaque across full square for launcher masks).
  const androidCorner = decodeRgbaPngCorner(fs.readFileSync(path.join(BRAND_DIR, 'android-badge-512.png')));
  assert.equal(androidCorner.topLeft[3], 255, 'android-badge-512.png must have opaque full-bleed Black Shores backdrop');
  assert.ok(androidCorner.topLeft[2] > androidCorner.topLeft[0], 'android backdrop should be deep midnight blue-obsidian');

  // Multi-resolution Windows ICO must contain all 7 standard sizes with valid PNG payloads.
  const icoPath = path.join(BRAND_DIR, 'app-icon.ico');
  assert.ok(fs.existsSync(icoPath), 'missing assets/brand/app-icon.ico');
  const entries = parseIco(fs.readFileSync(icoPath));
  assert.deepEqual(
    entries.map((e) => e.width),
    [16, 24, 32, 48, 64, 128, 256],
    'app-icon.ico must include [16, 24, 32, 48, 64, 128, 256] sizes',
  );
  for (const entry of entries) {
    assert.equal(entry.width, entry.height);
    const hdr = readPngHeader(entry.payload);
    assert.equal(hdr.width, entry.width);
    assert.equal(hdr.height, entry.height);
  }
});
