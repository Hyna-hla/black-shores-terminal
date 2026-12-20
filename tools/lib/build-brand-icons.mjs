import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withHeadlessPage } from './chrome-cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/**
 * Pack an array of `{ size: number, png: Buffer }` frames into a multi-resolution
 * Windows ICO binary (PNG-in-ICO format supported natively by Windows Vista–11).
 */
export function encodeIco(frames) {
  if (!Array.isArray(frames) || frames.length === 0) {
    throw new Error('encodeIco requires at least one PNG frame');
  }
  const normalized = frames.map((frame, index) => {
    const size = Number(frame?.size);
    const png = frame?.png;
    if (!Number.isInteger(size) || size < 1 || size > 256) {
      throw new Error(`Invalid ICO frame size at index ${index}: ${frame?.size}`);
    }
    if (!Buffer.isBuffer(png) || png.length < 24 || !png.subarray(0, 8).equals(PNG_SIG)) {
      throw new Error(`ICO frame at index ${index} (size ${size}) must be a valid PNG Buffer`);
    }
    return { size, png };
  });

  const headerSize = 6;
  const dirEntrySize = 16;
  let dataOffset = headerSize + normalized.length * dirEntrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = 1 (ICO)
  header.writeUInt16LE(normalized.length, 4);

  const dirEntries = [];
  const payloads = [];
  for (const { size, png } of normalized) {
    const entry = Buffer.alloc(dirEntrySize);
    entry[0] = size === 256 ? 0 : size;
    entry[1] = size === 256 ? 0 : size;
    entry[2] = 0; // palette count
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(dataOffset, 12);
    dirEntries.push(entry);
    payloads.push(png);
    dataOffset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...payloads]);
}

function decodePngDataUrl(dataUrl) {
  const m = /^data:image\/png;base64,(.+)$/s.exec(String(dataUrl || ''));
  if (!m) throw new Error('Expected image/png data URL from canvas');
  return Buffer.from(m[1], 'base64');
}

export async function buildBrandIcons(opts = {}) {
  const repoRoot = opts.repoRoot ?? REPO_ROOT;
  const outDir = opts.outDir ?? path.join(repoRoot, 'assets', 'brand');
  const packPath = opts.packPath ?? path.join(repoRoot, 'avatars', 'wuwa', 'lily.json');

  if (!fs.existsSync(packPath)) {
    throw new Error(`Missing source Lily pack at ${packPath}`);
  }
  const lilyPack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
  fs.mkdirSync(outDir, { recursive: true });

  let rendered;
  await withHeadlessPage(
    async ({ navigate, evaluate }) => {
      await navigate('/tools/character-pipeline/qa-stage.html');
      rendered = await evaluate(`(async () => {
        const pack = ${JSON.stringify(lilyPack)};
        document.body.innerHTML = '';
        document.documentElement.style.background = 'transparent';
        document.body.style.margin = '0';
        document.body.style.padding = '0';
        document.body.style.background = 'transparent';

        window.BotAvatar.define('brand-lily', pack);
        const av = document.createElement('bot-avatar');
        av.setAttribute('rig', 'brand-lily');
        av.setAttribute('pose', '0 0');
        av.setAttribute('blink', 'off');
        av.style.display = 'block';
        av.style.width = '1024px';
        av.style.height = '1024px';
        document.body.appendChild(av);

        await new Promise((resolve, reject) => {
          if (av.tex) return resolve();
          const timer = setTimeout(() => reject(new Error('Timed out loading Lily avatar')), 10000);
          av.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
        });

        av.resize?.();
        av.applyPose?.();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

        const srcCanvas = av.canvas;
        if (!srcCanvas || srcCanvas.width < 128) {
          throw new Error('Unexpected avatar canvas size: ' + (srcCanvas ? srcCanvas.width : 'null'));
        }

        // Copy raw render onto readable 2D canvas and compute tight alpha bounds
        const rawCv = document.createElement('canvas');
        rawCv.width = srcCanvas.width;
        rawCv.height = srcCanvas.height;
        const rawCtx = rawCv.getContext('2d', { willReadFrequently: true });
        rawCtx.drawImage(srcCanvas, 0, 0);
        const imgData = rawCtx.getImageData(0, 0, rawCv.width, rawCv.height).data;

        let minX = rawCv.width, minY = rawCv.height, maxX = 0, maxY = 0;
        for (let y = 0; y < rawCv.height; y++) {
          for (let x = 0; x < rawCv.width; x++) {
            const a = imgData[(y * rawCv.width + x) * 4 + 3];
            if (a > 10) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        const bw = Math.max(1, maxX - minX + 1);
        const bh = Math.max(1, maxY - minY + 1);

        function progressiveScale(sourceCanvas, targetSize) {
          let cur = sourceCanvas;
          while (cur.width > targetSize * 2) {
            const nextSize = Math.max(targetSize, Math.round(cur.width / 2));
            const next = document.createElement('canvas');
            next.width = nextSize;
            next.height = nextSize;
            const nctx = next.getContext('2d');
            nctx.imageSmoothingEnabled = true;
            nctx.imageSmoothingQuality = 'high';
            nctx.drawImage(cur, 0, 0, nextSize, nextSize);
            cur = next;
          }
          if (cur.width === targetSize && cur.height === targetSize) return cur;
          const out = document.createElement('canvas');
          out.width = targetSize;
          out.height = targetSize;
          const octx = out.getContext('2d');
          octx.imageSmoothingEnabled = true;
          octx.imageSmoothingQuality = 'high';
          octx.drawImage(cur, 0, 0, targetSize, targetSize);
          return out;
        }

        function drawTightTransparent(canvasSize, fillRatio, shadowBlur, shadowAlpha, rimAlpha) {
          const cv = document.createElement('canvas');
          cv.width = canvasSize;
          cv.height = canvasSize;
          const ctx = cv.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          const scale = (canvasSize * fillRatio) / Math.max(bw, bh);
          const dw = bw * scale;
          const dh = bh * scale;
          const dx = (canvasSize - dw) * 0.5;
          const dy = (canvasSize - dh) * 0.5 + canvasSize * 0.008;

          // Subtle ambient contour so white lily petals stay readable on light backgrounds
          // while the dark gothic veil separates softly on dark Windows taskbars.
          if (rimAlpha > 0) {
            ctx.save();
            ctx.shadowColor = 'rgba(26, 20, 48, ' + rimAlpha + ')';
            ctx.shadowBlur = Math.max(2, shadowBlur * 0.42);
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 0;
            ctx.drawImage(rawCv, minX, minY, bw, bh, dx, dy, dw, dh);
            ctx.restore();
          }

          ctx.save();
          ctx.shadowColor = 'rgba(10, 12, 28, ' + shadowAlpha + ')';
          ctx.shadowBlur = shadowBlur;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = Math.max(1, Math.round(canvasSize * 0.01));
          ctx.drawImage(rawCv, minX, minY, bw, bh, dx, dy, dw, dh);
          ctx.restore();

          // Clean crisp pass on top
          ctx.drawImage(rawCv, minX, minY, bw, bh, dx, dy, dw, dh);
          return cv;
        }

        // 1. Transparent 1024px master + progressive Windows/ICO frames
        const master1024 = drawTightTransparent(1024, 0.92, 18, 0.24, 0.22);
        // Slightly fuller framing for tiny <=32px taskbar/explorer sizes
        const smallMaster256 = drawTightTransparent(256, 0.96, 6, 0.28, 0.30);

        const icoSizes = [16, 24, 32, 48, 64, 128, 256];
        const icoFrames = {};
        for (const sz of icoSizes) {
          const base = sz <= 32 ? smallMaster256 : master1024;
          icoFrames[sz] = progressiveScale(base, sz).toDataURL('image/png');
        }

        // 2. Android & Control-Center Black Shores full-bleed badge (512px master)
        const badge512 = document.createElement('canvas');
        badge512.width = 512;
        badge512.height = 512;
        const bctx = badge512.getContext('2d');
        bctx.imageSmoothingEnabled = true;
        bctx.imageSmoothingQuality = 'high';

        // Deep Black Shores obsidian-indigo gradient background
        const bgGrad = bctx.createLinearGradient(0, 0, 512, 512);
        bgGrad.addColorStop(0, '#091122');
        bgGrad.addColorStop(0.52, '#111c38');
        bgGrad.addColorStop(1, '#1a1738');
        bctx.fillStyle = bgGrad;
        bctx.fillRect(0, 0, 512, 512);

        // Luminous cyan + soft amethyst halo behind Lily so dark gothic lace pops cleanly
        const cyanGlow = bctx.createRadialGradient(256, 244, 32, 256, 256, 250);
        cyanGlow.addColorStop(0, 'rgba(138, 226, 255, 0.38)');
        cyanGlow.addColorStop(0.45, 'rgba(176, 138, 255, 0.22)');
        cyanGlow.addColorStop(1, 'rgba(9, 17, 34, 0)');
        bctx.fillStyle = cyanGlow;
        bctx.fillRect(0, 0, 512, 512);

        // Delicate Black Shores orbital ring accent
        bctx.save();
        bctx.strokeStyle = 'rgba(127, 227, 255, 0.24)';
        bctx.lineWidth = 2.5;
        bctx.beginPath();
        bctx.arc(256, 256, 212, 0, Math.PI * 2);
        bctx.stroke();

        bctx.strokeStyle = 'rgba(210, 176, 255, 0.16)';
        bctx.lineWidth = 1.5;
        bctx.setLineDash([12, 10]);
        bctx.beginPath();
        bctx.arc(256, 256, 228, 0, Math.PI * 2);
        bctx.stroke();
        bctx.setLineDash([]);

        // Two subtle 4-point Black Shores star glints in upper corners
        function drawStar(cx, cy, r, color) {
          bctx.fillStyle = color;
          bctx.beginPath();
          bctx.moveTo(cx, cy - r);
          bctx.quadraticCurveTo(cx, cy, cx + r, cy);
          bctx.quadraticCurveTo(cx, cy, cx, cy + r);
          bctx.quadraticCurveTo(cx, cy, cx - r, cy);
          bctx.quadraticCurveTo(cx, cy, cx, cy - r);
          bctx.closePath();
          bctx.fill();
        }
        drawStar(426, 94, 18, 'rgba(155, 236, 255, 0.88)');
        drawStar(86, 412, 12, 'rgba(235, 196, 255, 0.72)');
        bctx.restore();

        // Draw Lily centered inside Android adaptive safe zone (~78% fill)
        const bScale = (512 * 0.78) / Math.max(bw, bh);
        const bdw = bw * bScale;
        const bdh = bh * bScale;
        const bdx = (512 - bdw) * 0.5;
        const bdy = (512 - bdh) * 0.5 + 4;

        bctx.save();
        bctx.shadowColor = 'rgba(6, 10, 26, 0.52)';
        bctx.shadowBlur = 22;
        bctx.shadowOffsetY = 10;
        bctx.drawImage(rawCv, minX, minY, bw, bh, bdx, bdy, bdw, bdh);
        bctx.restore();

        // Crisp subtle rim light on Lily over the dark badge
        bctx.save();
        bctx.shadowColor = 'rgba(170, 235, 255, 0.25)';
        bctx.shadowBlur = 8;
        bctx.drawImage(rawCv, minX, minY, bw, bh, bdx, bdy, bdw, bdh);
        bctx.restore();

        const androidSizes = {
          'android-badge-512.png': 512,
          'android-xxxhdpi.png': 192,
          'android-xxhdpi.png': 144,
          'android-xhdpi.png': 96,
          'android-hdpi.png': 72,
        };
        const androidPngs = {};
        for (const [name, sz] of Object.entries(androidSizes)) {
          androidPngs[name] = progressiveScale(badge512, sz).toDataURL('image/png');
        }

        // Rounded favicon 64px (transparent Lily crisp at 64px)
        const favicon64 = icoFrames[64];

        return {
          master1024: master1024.toDataURL('image/png'),
          icoFrames,
          androidPngs,
          favicon64,
          bounds: { minX, minY, bw, bh, canvasW: rawCv.width, canvasH: rawCv.height },
        };
      })()`);
    },
    { rootDir: repoRoot, width: 1200, height: 1200, deviceScaleFactor: 1 },
  );

  const icoOrder = [16, 24, 32, 48, 64, 128, 256];
  const icoBuffers = icoOrder.map((size) => ({
    size,
    png: decodePngDataUrl(rendered.icoFrames[size]),
  }));

  fs.writeFileSync(path.join(outDir, 'lily-transparent-1024.png'), decodePngDataUrl(rendered.master1024));
  fs.writeFileSync(path.join(outDir, 'app-icon.png'), icoBuffers.find((f) => f.size === 256).png);
  fs.writeFileSync(path.join(outDir, 'tray-icon.png'), icoBuffers.find((f) => f.size === 64).png);
  fs.writeFileSync(path.join(outDir, 'favicon.png'), decodePngDataUrl(rendered.favicon64));
  fs.writeFileSync(path.join(outDir, 'app-icon.ico'), encodeIco(icoBuffers));

  for (const [name, dataUrl] of Object.entries(rendered.androidPngs)) {
    fs.writeFileSync(path.join(outDir, name), decodePngDataUrl(dataUrl));
  }

  return { outDir, bounds: rendered.bounds, icoSizes: icoOrder };
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const res = await buildBrandIcons();
  console.log('[brand-icons] Generated Lily brand icons ->', res.outDir, 'bounds=', res.bounds);
}
