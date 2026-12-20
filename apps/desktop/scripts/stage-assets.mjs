import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { stagePet } from '../../../tools/lib/stage-pet.mjs';
import { writeCommunityCoreBundle } from '../../../tools/lib/bundle-community-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(appRoot, '../..');
const vendorDir = path.join(appRoot, 'vendor');

const { stagedIds } = stagePet(vendorDir, { repoRoot });
writeCommunityCoreBundle(path.join(vendorDir, 'community-core.js'), { repoRoot });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodeRgbaPng(size, pixelFn) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y++) {
    const rowOff = y * (1 + size * 4);
    raw[rowOff] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixelFn(x, y, size);
      const p = rowOff + 1 + x * 4;
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
      raw[p + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function drawOmniStarIcon(x, y, size) {
  const nx = ((x + 0.5) / size) * 2 - 1;
  const ny = ((y + 0.5) / size) * 2 - 1;
  const r = Math.hypot(nx, ny);
  if (r > 0.96) return [0, 0, 0, 0];

  const discAlpha = Math.max(0, Math.min(1, (0.95 - r) * size * 0.45));
  const starDist = Math.pow(Math.abs(nx), 0.58) + Math.pow(Math.abs(ny), 0.58);
  const starMask = Math.max(0, Math.min(1, (0.82 - starDist) * 7.5));
  const coreMask = Math.max(0, Math.min(1, (0.42 - r) * 5.0));

  // Deep midnight astral disc with cyan-violet prismatic rim for OmniBotPet.
  const rim = Math.max(0, 1 - Math.abs(r - 0.84) * 11) * 0.78;
  const angleMix = (nx + 1) * 0.5;
  let cr = 18 + (90 + 100 * angleMix) * rim;
  let cg = 24 + (210 - 65 * angleMix) * rim;
  let cb = 46 + (255 - 10 * angleMix) * rim;

  if (starMask > 0) {
    const sr = 128 + 127 * coreMask;
    const sg = 224 + 28 * coreMask;
    const sb = 255;
    cr = cr * (1 - starMask) + sr * starMask;
    cg = cg * (1 - starMask) + sg * starMask;
    cb = cb * (1 - starMask) + sb * starMask;
  }

  return [
    Math.round(Math.min(255, cr)),
    Math.round(Math.min(255, cg)),
    Math.round(Math.min(255, cb)),
    Math.round(discAlpha * 255),
  ];
}

fs.writeFileSync(path.join(vendorDir, 'tray-icon.png'), encodeRgbaPng(32, drawOmniStarIcon));
fs.writeFileSync(path.join(vendorDir, 'app-icon.png'), encodeRgbaPng(256, drawOmniStarIcon));

const workbenchDist = path.resolve(repoRoot, 'apps/workbench/dist');
const workshopVendorDir = path.join(vendorDir, 'workshop');
if (fs.existsSync(path.join(workbenchDist, 'index.html'))) {
  fs.rmSync(workshopVendorDir, { recursive: true, force: true });
  fs.cpSync(workbenchDist, workshopVendorDir, { recursive: true });
  console.log('[desktop] Staged offline workshop (apps/workbench/dist -> vendor/workshop)');
}

console.log(`[desktop] Staged @omni-bot-pet/avatar-core + community-core + ${stagedIds.length} packs into vendor/`);
