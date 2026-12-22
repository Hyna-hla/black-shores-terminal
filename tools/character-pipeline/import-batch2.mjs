import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withHeadlessPage } from '../lib/chrome-cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
// Optional re-import from the original flat, accessory-free and back-only reference sheets.
const SOURCE_DIR = process.env.OMNI_BATCH2_INPUT;
if (!SOURCE_DIR) throw new Error('Set OMNI_BATCH2_INPUT to the directory containing the batch 2 source images.');
const WORK_DIR = path.resolve(process.env.OMNI_BATCH2_OUTPUT || path.join(REPO_ROOT, 'proof/batch2'));
const CHECK_SHEET = path.join(WORK_DIR, 'batch2-layers-check.png');

export const BATCH2_SPECS = [
  {
    id: 'aya',
    master: 'aya_chibi_head_1797896883855.jpg',
    noAcc: 'aya_no_acc_1797899469242.jpg',
    backOnly: 'aya_back_only_1797899434607.jpg',
    faceEllipse: { cx: 500, cy: 615, rx: 245, ry: 215 },
    eyeBoxes: [
      [310, 560, 445, 745],
      [560, 560, 695, 745],
    ],
    ahogeCut: { x0: 380, y0: 0, x1: 960, y1: 248, excludeBox: [635, 185, 714, 275] },
    frontExtraBoxes: [
      [165, 175, 855, 480], // white sci-fi headband + twin cone clips
      [605, 375, 750, 530], // white wing hairpin
    ],
  },
  {
    id: 'lucielle',
    master: 'lucielle_flat_chibi_v3_1797897559848.png',
    noAcc: 'lucielle_no_acc_1797899440849.jpg',
    backOnly: 'lucielle_back_only_1797899753476.jpg',
    faceEllipse: { cx: 500, cy: 580, rx: 185, ry: 178 },
    eyeBoxes: [
      [350, 535, 455, 690],
      [545, 535, 650, 690],
    ],
    ahogeCut: { x0: 445, y0: 118, x1: 585, y1: 238, taperedRoot: [480, 224, 504, 224, 495, 256] },
    frontExtraBoxes: [
      [225, 105, 455, 368], // left cat ear
      [555, 105, 795, 368], // right cat ear
      [590, 438, 695, 526], // red-orange M hairclip
    ],
    // Outer twin side buns + silver bands + black geometric tassels belong strictly to back
    backOnlyRegions: [
      { x0: 140, y0: 320, x1: 295, y1: 635 },
      { x0: 715, y0: 320, x1: 870, y1: 635 },
    ],
  },
  {
    id: 'anna',
    master: 'anna_chibi_head_padded_1797897521583.jpg',
    noAcc: 'anna_no_hat_1797899463476.jpg',
    backOnly: 'anna_back_only_v2_1797899644268.jpg',
    faceEllipse: { cx: 500, cy: 530, rx: 168, ry: 168 },
    eyeBoxes: [
      [365, 488, 458, 632],
      [542, 488, 635, 632],
    ],
    hasGothicHatSplit: true,
    earBoxes: [
      [175, 492, 345, 588],
      [660, 492, 835, 588],
    ],
    earringBoxes: [
      [240, 545, 330, 712],
      [675, 545, 765, 712],
    ],
  },
];

function startFileServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const rel = (req.url || '/').split('?')[0].slice(1);
      if (!inputs.has(rel)) { res.writeHead(404).end(); return; }
      const abs = path.join(rootDir, rel);
      if (!fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      const ext = path.extname(abs).toLowerCase();
      res.setHeader('Content-Type', ext === '.png' ? 'image/png' : 'image/jpeg');
      res.setHeader('Access-Control-Allow-Origin', '*');
      fs.createReadStream(abs).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

function saveDataUrlPng(dataUrl, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
}

const onlyIds = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const targets = onlyIds.length ? BATCH2_SPECS.filter((s) => onlyIds.includes(s.id)) : BATCH2_SPECS;

if (!targets.length || onlyIds.some(id => !targets.some(s => s.id === id))) throw new Error('Expected aya, lucielle or anna');
const inputs = new Set(targets.flatMap(s => [s.master, s.noAcc, s.backOnly]));
for (const file of inputs) fs.accessSync(path.join(SOURCE_DIR, file), fs.constants.R_OK);
const { server, baseUrl } = await startFileServer(SOURCE_DIR);
try {
  await withHeadlessPage(async ({ navigate, evaluate }) => {
    await navigate('/tools/poses.html?y=0&p=0&s=48');

    await evaluate(`(() => {
      const SRGB = new Float32Array(256).map((_, i) => {
        const c = i / 255;
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      });
      const fLab = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
      function rgbToLab(r, g, b) {
        const R = SRGB[r | 0], G = SRGB[g | 0], B = SRGB[b | 0];
        const X = fLab((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
        const Y = fLab(0.2126 * R + 0.7152 * G + 0.0722 * B);
        const Z = fLab((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
        return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
      }
      function labDe(r1, g1, b1, r2, g2, b2) {
        const a = rgbToLab(r1, g1, b1), b = rgbToLab(r2, g2, b2);
        return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      }
      function edt(mask, w, h) {
        const n = w * h, m = Math.max(w, h), BIG = 1e12;
        const f = new Float64Array(m), fi = new Int32Array(m), d = new Float64Array(m), di = new Int32Array(m);
        const v = new Int32Array(m), z = new Float64Array(m + 1);
        const cD = new Float32Array(n), cI = new Int32Array(n);
        const dt1d = (len) => {
          let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
          for (let q = 1; q < len; q++) {
            let s;
            while (true) {
              const p = v[k];
              s = (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p);
              if (s > z[k]) break;
              if (--k < 0) { k = 0; break; }
            }
            v[++k] = q; z[k] = s; z[k + 1] = Infinity;
          }
          k = 0;
          for (let q = 0; q < len; q++) {
            while (z[k + 1] < q) k++;
            const p = v[k];
            d[q] = (q - p) * (q - p) + f[p];
            di[q] = fi[p];
          }
        };
        for (let x = 0; x < w; x++) {
          for (let y = 0; y < h; y++) { const idx = y * w + x; f[y] = mask[idx] ? 0 : BIG; fi[y] = idx; }
          dt1d(h);
          for (let y = 0; y < h; y++) { cD[y * w + x] = d[y]; cI[y * w + x] = di[y]; }
        }
        const d2 = new Float32Array(n), near = new Int32Array(n);
        for (let y = 0; y < h; y++) {
          const o = y * w;
          for (let x = 0; x < w; x++) { f[x] = cD[o + x]; fi[x] = cI[o + x]; }
          dt1d(w);
          for (let x = 0; x < w; x++) { d2[o + x] = d[x]; near[o + x] = di[x]; }
        }
        return { d2, near };
      }
      function dilate(m, w, h, r) {
        const { d2 } = edt(m, w, h), out = new Uint8Array(m.length), r2 = r * r;
        for (let i = 0; i < m.length; i++) if (d2[i] <= r2) out[i] = 1;
        return out;
      }
      function erode(m, w, h, r) {
        const inv = new Uint8Array(m.length);
        for (let i = 0; i < m.length; i++) inv[i] = m[i] ? 0 : 1;
        const { d2 } = edt(inv, w, h), out = new Uint8Array(m.length), r2 = r * r;
        for (let i = 0; i < m.length; i++) if (d2[i] > r2) out[i] = 1;
        return out;
      }
      function fillHolesMask(mask, w, h) {
        const n = w * h, out = new Uint8Array(n), q = new Int32Array(n);
        let qh = 0, qt = 0;
        const push = (i) => { if (!mask[i] && !out[i]) { out[i] = 1; q[qt++] = i; } };
        for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
        for (let y = 1; y < h - 1; y++) { push(y * w); push(y * w + w - 1); }
        while (qh < qt) {
          const p = q[qh++], px = p % w;
          if (px > 0) push(p - 1); if (px < w - 1) push(p + 1);
          if (p >= w) push(p - w); if (p < n - w) push(p + w);
        }
        const filled = new Uint8Array(n);
        for (let i = 0; i < n; i++) filled[i] = out[i] ? 0 : 1;
        return filled;
      }
      function labelMask(mask, w, h) {
        const n = w * h, lb = new Int32Array(n), q = new Int32Array(n), comps = [];
        for (let i = 0; i < n; i++) {
          if (!mask[i] || lb[i]) continue;
          const id = comps.length + 1;
          let qh = 0, qt = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, sx = 0, sy = 0, area = 0;
          lb[i] = id; q[qt++] = i;
          while (qh < qt) {
            const p = q[qh++], px = p % w, py = (p / w) | 0;
            if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
            sx += px; sy += py; area++;
            if (px > 0 && mask[p - 1] && !lb[p - 1]) { lb[p - 1] = id; q[qt++] = p - 1; }
            if (px < w - 1 && mask[p + 1] && !lb[p + 1]) { lb[p + 1] = id; q[qt++] = p + 1; }
            if (py > 0 && mask[p - w] && !lb[p - w]) { lb[p - w] = id; q[qt++] = p - w; }
            if (py < h - 1 && mask[p + w] && !lb[p + w]) { lb[p + w] = id; q[qt++] = p + w; }
          }
          comps.push({ id, area, x0, x1, y0, y1, cx: sx / area, cy: sy / area });
        }
        return { lb, comps };
      }
      function blurFloat(arr, w, h, r) {
        const tmp = new Float32Array(w * h), out = new Float32Array(w * h), inv = 1 / (2 * r + 1);
        for (let y = 0; y < h; y++) {
          let sum = 0; const row = y * w;
          for (let dx = -r; dx <= r; dx++) sum += arr[row + Math.max(0, Math.min(w - 1, dx))];
          for (let x = 0; x < w; x++) {
            tmp[row + x] = sum * inv;
            sum += arr[row + Math.min(w - 1, x + r + 1)] - arr[row + Math.max(0, x - r)];
          }
        }
        for (let x = 0; x < w; x++) {
          let sum = 0;
          for (let dy = -r; dy <= r; dy++) sum += tmp[Math.max(0, Math.min(h - 1, dy)) * w + x];
          for (let y = 0; y < h; y++) {
            out[y * w + x] = sum * inv;
            sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
          }
        }
        return out;
      }
      function loadImg(u) {
        return new Promise((res, rej) => {
          const im = new Image(); im.crossOrigin = 'anonymous';
          im.onload = () => res(im); im.onerror = () => rej(new Error('load failed: ' + u));
          im.src = u;
        });
      }
      function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
      function dataToPng(id) {
        const c = makeCanvas(id.width, id.height);
        c.getContext('2d').putImageData(id, 0, 0);
        return c.toDataURL('image/png');
      }
      function overOnto(dstId, srcId) {
        const dst = dstId.data, src = srcId.data;
        for (let i = 0; i < dst.length; i += 4) {
          const sa = src[i + 3] / 255; if (sa <= 0) continue;
          const da = dst[i + 3] / 255, oa = sa + da * (1 - sa);
          if (oa > 1e-4) {
            dst[i] = Math.round((src[i] * sa + dst[i] * da * (1 - sa)) / oa);
            dst[i + 1] = Math.round((src[i + 1] * sa + dst[i + 1] * da * (1 - sa)) / oa);
            dst[i + 2] = Math.round((src[i + 2] * sa + dst[i + 2] * da * (1 - sa)) / oa);
          }
          dst[i + 3] = Math.round(oa * 255);
        }
      }
      function underOnto(dstId, underId) {
        const dst = dstId.data, src = underId.data;
        for (let i = 0; i < dst.length; i += 4) {
          const da = dst[i + 3] / 255, sa = src[i + 3] / 255; if (sa <= 0) continue;
          const oa = da + sa * (1 - da);
          if (oa > 1e-4) {
            dst[i] = Math.round((dst[i] * da + src[i] * sa * (1 - da)) / oa);
            dst[i + 1] = Math.round((dst[i + 1] * da + src[i + 1] * sa * (1 - da)) / oa);
            dst[i + 2] = Math.round((dst[i + 2] * da + src[i + 2] * sa * (1 - da)) / oa);
          }
          dst[i + 3] = Math.round(oa * 255);
        }
      }
      function medianVal(arr) {
        if (!arr.length) return 0;
        const s = Float64Array.from(arr).sort();
        return s[s.length >> 1];
      }

      // Key out uniform border backdrop (neutral gray #888888) + soft anti-aliased edge unpremultiply/despill!
      function keyBackdrop(id, tol = 22) {
        const w = id.width, h = id.height, n = w * h, d = id.data;
        const br = [], bg = [], bb = [];
        for (let x = 0; x < w; x += 4) {
          for (const y of [2, h - 3]) {
            const k = (y * w + x) * 4;
            if (d[k + 3] > 200) { br.push(d[k]); bg.push(d[k + 1]); bb.push(d[k + 2]); }
          }
        }
        const bgR = medianVal(br) || 136, bgG = medianVal(bg) || 136, bgB = medianVal(bb) || 136;
        const isBg = new Uint8Array(n), q = new Int32Array(n);
        let qh = 0, qt = 0;
        const match = (i) => {
          const k = i * 4;
          if (d[k + 3] < 30) return true;
          return Math.hypot(d[k] - bgR, d[k + 1] - bgG, d[k + 2] - bgB) <= tol;
        };
        const push = (i) => { if (!isBg[i] && match(i)) { isBg[i] = 1; q[qt++] = i; } };
        for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
        for (let y = 1; y < h - 1; y++) { push(y * w); push(y * w + w - 1); }
        while (qh < qt) {
          const p = q[qh++], px = p % w;
          if (px > 0) push(p - 1); if (px < w - 1) push(p + 1);
          if (p >= w) push(p - w); if (p < n - w) push(p + w);
        }
        // Soft 2px edge feather & gray decontamination
        const bgDil = dilate(isBg, w, h, 2);
        const fgCore = new Uint8Array(n);
        for (let i = 0; i < n; i++) if (!bgDil[i] && d[i * 4 + 3] > 200) fgCore[i] = 1;
        const { near: nearFg } = edt(fgCore, w, h);
        for (let i = 0; i < n; i++) {
          const k = i * 4;
          if (isBg[i]) {
            d[k + 3] = 0;
          } else if (bgDil[i]) {
            const distBg = Math.hypot(d[k] - bgR, d[k + 1] - bgG, d[k + 2] - bgB);
            const j = nearFg[i];
            const distFg = Math.hypot(d[j * 4] - bgR, d[j * 4 + 1] - bgG, d[j * 4 + 2] - bgB);
            if (distFg > 14) {
              const a = Math.max(0, Math.min(1, (distBg - tol * 0.45) / Math.max(12, distFg - tol * 0.45)));
              if (a < 0.96) {
                d[k] = d[j * 4]; d[k + 1] = d[j * 4 + 1]; d[k + 2] = d[j * 4 + 2];
                d[k + 3] = Math.round(a * 255);
              }
            }
          }
        }
        return [bgR, bgG, bgB];
      }

      // Coarse-to-fine subpixel align img onto refId over mask region
      function alignOnto(img, refId, mask, W, H) {
        const S = 256, kDown = S / W;
        const cRef = makeCanvas(S, S), ctxRef = cRef.getContext('2d', { willReadFrequently: true });
        const cRefFull = makeCanvas(W, H); cRefFull.getContext('2d').putImageData(refId, 0, 0);
        ctxRef.drawImage(cRefFull, 0, 0, S, S);
        const refD = ctxRef.getImageData(0, 0, S, S).data;
        const wMask = new Uint8Array(S * S);
        for (let y = 0; y < S; y++) {
          const sy = Math.min(H - 1, Math.round(y / kDown));
          for (let x = 0; x < S; x++) {
            const sx = Math.min(W - 1, Math.round(x / kDown));
            if (mask[sy * W + sx]) wMask[y * S + x] = 1;
          }
        }
        const cTry = makeCanvas(S, S), ctxTry = cTry.getContext('2d', { willReadFrequently: true });
        const evalA = (sc, dx, dy) => {
          ctxTry.fillStyle = '#888888'; ctxTry.fillRect(0, 0, S, S);
          const dw = S * sc, dh = S * sc;
          ctxTry.drawImage(img, (S - dw) / 2 + dx * kDown, (S - dh) / 2 + dy * kDown, dw, dh);
          const td = ctxTry.getImageData(0, 0, S, S).data;
          let err = 0, cnt = 0;
          for (let i = 0; i < S * S; i++) {
            if (!wMask[i]) continue;
            const k = i * 4;
            err += Math.abs(td[k] - refD[k]) + Math.abs(td[k + 1] - refD[k + 1]) + Math.abs(td[k + 2] - refD[k + 2]);
            cnt++;
          }
          return cnt ? err / cnt : 1e9;
        };
        let best = { sc: 1, dx: 0, dy: 0, err: evalA(1, 0, 0) };
        for (let sc = 0.97; sc <= 1.031; sc += 0.01) {
          for (let dy = -16; dy <= 16; dy += 4) {
            for (let dx = -16; dx <= 16; dx += 4) {
              const err = evalA(sc, dx, dy);
              if (err < best.err) best = { sc, dx, dy, err };
            }
          }
        }
        {
          const b = { ...best };
          for (let sc = b.sc - 0.008; sc <= b.sc + 0.0081; sc += 0.002) {
            for (let dy = b.dy - 4; dy <= b.dy + 4; dy += 1) {
              for (let dx = b.dx - 4; dx <= b.dx + 4; dx += 1) {
                const err = evalA(sc, dx, dy);
                if (err < best.err) best = { sc, dx, dy, err };
              }
            }
          }
        }
        const cOut = makeCanvas(W, H), ctxOut = cOut.getContext('2d', { willReadFrequently: true });
        ctxOut.fillStyle = '#888888'; ctxOut.fillRect(0, 0, W, H);
        ctxOut.imageSmoothingQuality = 'high';
        const dw = W * best.sc, dh = H * best.sc;
        ctxOut.drawImage(img, (W - dw) / 2 + best.dx, (H - dh) / 2 + best.dy, dw, dh);
        return { id: ctxOut.getImageData(0, 0, W, H), best };
      }

      window.__splitBatch2Char = async (spec, urls) => {
        const W = 1024, H = 1024, N = W * H;
        const log = [];
        const [imMaster, imNoAcc, imBack] = await Promise.all([
          loadImg(urls.master),
          loadImg(urls.noAcc),
          loadImg(urls.backOnly),
        ]);
        const renderFull = (im) => {
          const c = makeCanvas(W, H), cx = c.getContext('2d', { willReadFrequently: true });
          cx.imageSmoothingQuality = 'high';
          cx.drawImage(im, 0, 0, W, H);
          return cx.getImageData(0, 0, W, H);
        };
        const masterRaw = renderFull(imMaster);
        const masterId = new ImageData(new Uint8ClampedArray(masterRaw.data), W, H);
        keyBackdrop(masterId, 22);

        // Align noAcc onto master over lower face + eyes + lower hair (y > 480)
        const faceMaskAlign = new Uint8Array(N);
        for (let y = 480; y < 900; y++) {
          for (let x = 150; x < 874; x++) {
            if (masterId.data[(y * W + x) * 4 + 3] > 200) faceMaskAlign[y * W + x] = 1;
          }
        }
        const alNoAcc = alignOnto(imNoAcc, masterRaw, faceMaskAlign, W, H);
        const noAccRaw = alNoAcc.id;
        const noAccId = new ImageData(new Uint8ClampedArray(noAccRaw.data), W, H);
        keyBackdrop(noAccId, 22);
        log.push('noAcc-align=' + alNoAcc.best.sc.toFixed(3) + ',' + alNoAcc.best.dx + ',' + alNoAcc.best.dy + ',err=' + alNoAcc.best.err.toFixed(1));

        // Align backOnly onto noAcc over outer lower rear hair silhouette
        const backAlignMask = new Uint8Array(N);
        const fe = spec.faceEllipse;
        for (let y = 320; y < 920; y++) {
          for (let x = 80; x < 944; x++) {
            const dx = (x - fe.cx) / (fe.rx * 1.1), dy = (y - fe.cy) / (fe.ry * 1.1);
            if (dx * dx + dy * dy > 1.0 && noAccId.data[(y * W + x) * 4 + 3] > 200) backAlignMask[y * W + x] = 1;
          }
        }
        const alBack = alignOnto(imBack, noAccRaw, backAlignMask, W, H);
        const backId = new ImageData(new Uint8ClampedArray(alBack.id.data), W, H);
        keyBackdrop(backId, 22);
        log.push('back-align=' + alBack.best.sc.toFixed(3) + ',' + alBack.best.dx + ',' + alBack.best.dy + ',err=' + alBack.best.err.toFixed(1));

        // ── 1. Sample clean porcelain skin tone from lower center chin of noAccId ──
        const nd = noAccId.data;
        const sR = [], sG = [], sB = [];
        for (let y = Math.round(fe.cy + fe.ry * 0.42); y < Math.round(fe.cy + fe.ry * 0.80); y++) {
          for (let x = Math.round(fe.cx - 48); x <= Math.round(fe.cx + 48); x++) {
            const k = (y * W + x) * 4;
            if (nd[k + 3] > 240 && nd[k] > 225 && nd[k + 1] > 205 && nd[k + 2] > 195) {
              sR.push(nd[k]); sG.push(nd[k + 1]); sB.push(nd[k + 2]);
            }
          }
        }
        const skinRGB = [medianVal(sR) || 253, medianVal(sG) || 242, medianVal(sB) || 236];
        const skinLab = rgbToLab(...skinRGB);

        // ── 2. Extract 100% pixel-exact hand-painted eyes directly from noAccId ──
        const eyesId = new ImageData(W, H);
        const ed = eyesId.data;
        const eyeCoreMask = new Uint8Array(N);
        for (const [ex0, ey0, ex1, ey1] of spec.eyeBoxes) {
          const cand = new Uint8Array(N);
          for (let y = ey0; y <= ey1; y++) {
            for (let x = ex0; x <= ex1; x++) {
              const i = y * W + x, k = i * 4;
              if (nd[k + 3] < 180) continue;
              const pL = rgbToLab(nd[k], nd[k + 1], nd[k + 2]);
              const de = Math.hypot(pL[0] - skinLab[0], pL[1] - skinLab[1], pL[2] - skinLab[2]);
              // Eye iris pixels are distinctly non-skin (high saturation or darker than skin)
              // Exclude pure warm-brown eyebrow / pale-blonde bang tip near top of eyeBox via connected component selection
              if (de > 18) cand[i] = 1;
            }
          }
          // Fill internal white catchlights inside eye!
          const filled = fillHolesMask(cand, W, H);
          // Pick largest compact vertical blob centered in eyeBox
          const { lb, comps } = labelMask(filled, W, H);
          const bx = (ex0 + ex1) / 2, by = (ey0 + ey1) / 2;
          const main = comps
            .filter((c) => c.area > 1200 && Math.abs(c.cx - bx) < 42 && Math.abs(c.cy - by) < 45)
            .sort((a, b) => b.area - a.area)[0];
          if (main) {
            const em = new Uint8Array(N);
            for (let i = 0; i < N; i++) if (lb[i] === main.id) { em[i] = 1; eyeCoreMask[i] = 1; }
            const emDil = dilate(em, W, H, 1);
            for (let i = 0; i < N; i++) {
              if (!emDil[i]) continue;
              const k = i * 4;
              if (em[i]) {
                ed[k] = nd[k]; ed[k + 1] = nd[k + 1]; ed[k + 2] = nd[k + 2]; ed[k + 3] = 255;
              } else {
                const de = labDe(nd[k], nd[k + 1], nd[k + 2], ...skinRGB);
                const a = Math.max(0, Math.min(1, (de - 4) / 18));
                if (a > 0.05) {
                  ed[k] = nd[k]; ed[k + 1] = nd[k + 1]; ed[k + 2] = nd[k + 2]; ed[k + 3] = Math.round(a * 255);
                }
              }
            }
          }
        }
        log.push('extracted-eyes');

        // ── 3. Extract clean porcelain face oval + blush + chin outline (plus Anna ears & rose earrings!) ──
        // First detect exposed skin + blush + eye area connected to the lower chin seed
        const skinCand = new Uint8Array(N);
        for (let y = Math.round(fe.cy - fe.ry * 1.15); y <= Math.round(fe.cy + fe.ry * 1.15); y++) {
          for (let x = Math.round(fe.cx - fe.rx * 1.15); x <= Math.round(fe.cx + fe.rx * 1.15); x++) {
            const i = y * W + x, k = i * 4;
            if (nd[k + 3] < 120) continue;
            if (eyeCoreMask[i]) { skinCand[i] = 1; continue; }
            const r = nd[k], g = nd[k + 1], b = nd[k + 2];
            const de = labDe(r, g, b, ...skinRGB);
            // Smooth porcelain skin + rosy cheek blush + white cheek dot (strictly excludes blue/blonde/brown hair!)
            const isBlush = r > 225 && g > 170 && b > 165 && r - g < 65 && r > b + 6 && g >= b - 10;
            const isSkin = de < 13 && r > 225 && g > 200 && b > 188 && r >= g && g >= b - 8;
            if (isSkin || isBlush) skinCand[i] = 1;
          }
        }
        // Keep ONLY the main face connected component containing the chin center!
        const seedX = Math.round(fe.cx), seedY = Math.round(fe.cy + fe.ry * 0.60);
        const { lb: flb, comps: fcomps } = labelMask(skinCand, W, H);
        let faceCompId = flb[seedY * W + seedX];
        if (!faceCompId && fcomps.length) faceCompId = fcomps.sort((a, b) => b.area - a.area)[0].id;
        const exposedFace = new Uint8Array(N);
        for (let i = 0; i < N; i++) if (flb[i] === faceCompId) exposedFace[i] = 1;
        const exposedFaceFilled = fillHolesMask(exposedFace, W, H);

        // Measure actual chin/cheek jaw bounds from exposedFaceFilled so our smooth mochi oval matches pixel-exact!
        let fMinX = W, fMaxX = 0, fMaxY = 0;
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            if (!exposedFaceFilled[y * W + x]) continue;
            if (x < fMinX) fMinX = x;
            if (x > fMaxX) fMaxX = x;
            if (y > fMaxY) fMaxY = y;
          }
        }
        const jawCx = (fMinX + fMaxX) / 2;
        const jawRx = (fMaxX - fMinX) / 2;
        const jawCy = fMaxY - jawRx * 0.68;

        // Build complete smooth porcelain faceId:
        // (a) Smooth forehead-to-cheek dome behind the bangs (slightly tucked 3px inside cheek rim so rest pose never leaks)
        const cFace = makeCanvas(W, H), fx = cFace.getContext('2d', { willReadFrequently: true });
        fx.fillStyle = 'rgb(' + Math.round(skinRGB[0]) + ',' + Math.round(skinRGB[1]) + ',' + Math.round(skinRGB[2]) + ')';
        fx.beginPath();
        fx.ellipse(jawCx, jawCy, jawRx * 0.96, jawRx * 0.88, 0, Math.PI, Math.PI * 2); // smooth upper dome
        fx.ellipse(jawCx, jawCy + jawRx * 0.08, jawRx * 0.95, jawRx * 0.62, 0, 0, Math.PI); // lower jaw support
        fx.fill();
        const faceId = fx.getImageData(0, 0, W, H);
        const fd = faceId.data;

        // (b) Stamp real exposed face + blush + crisp dark-brown lower chin contour from noAccId onto faceId!
        // Clamp upper exposedFace strictly inside smooth oval forehead dome so stray slits between bangs never spike above dome!
        const chinRim = dilate(exposedFaceFilled, W, H, 5);
        const eyeErase = dilate(eyeCoreMask, W, H, 3);
        if (spec.id === 'aya') {
          // Gold in the lower iris has a similar brightness to the cheek. Keep
          // the hand-painted iris intact and remove its tint from the bare face.
          for (const [x0,y0,x1,y1] of spec.eyeBoxes) {
            for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
              const i = y * W + x, k = 4 * i;
              if (nd[k+1] - nd[k+2] > 11 && nd[k] > 202 && nd[k+1] > 193) eyeErase[i] = 1;
            }
          }
        }
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const i = y * W + x, k = i * 4;
            if (!chinRim[i] || nd[k + 3] < 40) continue;
            if (eyeErase[i]) continue; // keep clean smooth skin from dome over eyes!
            const isLowerChin = y > jawCy + jawRx * 0.35;
            if (exposedFaceFilled[i]) {
              const inUpperDome = y >= jawCy || (((x - jawCx) / (jawRx * 0.97)) ** 2 + ((y - jawCy) / (jawRx * 0.88)) ** 2 <= 1.0);
              if (inUpperDome) {
                fd[k] = nd[k]; fd[k + 1] = nd[k + 1]; fd[k + 2] = nd[k + 2]; fd[k + 3] = 255;
              }
            } else if (isLowerChin) {
              // Keep crisp warm-brown chin outline right along bottom jaw edge (where transparent below!)
              const belowTrans = y + 8 < H && nd[((y + 8) * W + x) * 4 + 3] < 60;
              const isWarmLine = nd[k] >= nd[k + 2] && nd[k] < 210;
              if (belowTrans && isWarmLine) {
                fd[k] = nd[k]; fd[k + 1] = nd[k + 1]; fd[k + 2] = nd[k + 2]; fd[k + 3] = nd[k + 3];
              }
            }
          }
        }
        // Smoothly feather the inpainted eye holes with surrounding skin/blush so zero boundary ring shows
        {
          const cleanF = new Uint8Array(N);
          for (let i = 0; i < N; i++) if (exposedFaceFilled[i] && !eyeErase[i]) cleanF[i] = 1;
          const { near: nearSkin } = edt(cleanF, W, H);
          const fR = new Float32Array(N), fG = new Float32Array(N), fB = new Float32Array(N);
          for (let i = 0; i < N; i++) {
            const k = i * 4;
            if (eyeErase[i]) {
              const j = nearSkin[i];
              fR[i] = fd[j * 4]; fG[i] = fd[j * 4 + 1]; fB[i] = fd[j * 4 + 2];
            } else {
              fR[i] = fd[k]; fG[i] = fd[k + 1]; fB[i] = fd[k + 2];
            }
          }
          const bR = blurFloat(fR, W, H, 4), bG = blurFloat(fG, W, H, 4), bB = blurFloat(fB, W, H, 4);
          for (let i = 0; i < N; i++) {
            if (!eyeErase[i]) continue;
            const k = i * 4;
            fd[k] = Math.round(bR[i]); fd[k + 1] = Math.round(bG[i]); fd[k + 2] = Math.round(bB[i]); fd[k + 3] = 255;
          }
        }

        // (c) Anna: attach pointed elf ears + ornate crimson-ruby rose earrings rigidly onto faceId (bridged behind hair!)
        const annaEarEarringMask = new Uint8Array(N);
        if (spec.earBoxes) {
          for (let side = 0; side < 2; side++) {
            const [ex0, ey0, ex1, ey1] = spec.earBoxes[side];
            // Seed peach/pink ear interior ONLY (strictly reject golden/tan blonde hair where g - b > 20!)
            const earSeed = new Uint8Array(N);
            for (let y = ey0; y <= ey1; y++) {
              for (let x = ex0; x <= ex1; x++) {
                const i = y * W + x, k = i * 4;
                if (nd[k + 3] < 40) continue;
                const r = nd[k], g = nd[k + 1], b = nd[k + 2];
                const isYellowBlonde = (g - b) > 20 && r > 155;
                const isPinkEar = !isYellowBlonde && r > 180 && b > 145 && (r - b < 68) && ((r - g) > 6 || labDe(r, g, b, ...skinRGB) < 16);
                if (isPinkEar) earSeed[i] = 1;
              }
            }
            // Keep ONLY the main pointed elf ear connected component!
            const { lb: elb, comps: ecomps } = labelMask(earSeed, W, H);
            const mainEar = ecomps.sort((a, b) => b.area - a.area)[0];
            const cleanEar = new Uint8Array(N);
            if (mainEar) for (let i = 0; i < N; i++) if (elb[i] === mainEar.id) cleanEar[i] = 1;
            const earOutlineRim = dilate(cleanEar, W, H, 2);
            for (let y = ey0; y <= ey1; y++) {
              for (let x = ex0; x <= ex1; x++) {
                const i = y * W + x, k = i * 4;
                if (!earOutlineRim[i] || nd[k + 3] < 20) continue;
                const r = nd[k], g = nd[k + 1], b = nd[k + 2];
                const isYellowBlonde = (g - b) > 22 && r > 160;
                const isDarkEarOutline = r < 178 && g < 148 && b < 140;
                if (cleanEar[i] || (!isYellowBlonde && isDarkEarOutline)) {
                  annaEarEarringMask[i] = 1;
                  fd[k] = r; fd[k + 1] = g; fd[k + 2] = b; fd[k + 3] = nd[k + 3];
                }
              }
            }
            // The root already overlaps the rear hair. Keep the actual ear and
            // earring in the same rigid face texture without painting a bar over the lock.
          }
          // Extract crimson-ruby floral rose earrings cleanly (strictly reject ALL yellow/tan blonde hair!)
          for (const [rx0, ry0, rx1, ry1] of spec.earringBoxes) {
            const erSeed = new Uint8Array(N);
            for (let y = ry0; y <= ry1; y++) {
              for (let x = rx0; x <= rx1; x++) {
                const i = y * W + x, k = i * 4;
                if (nd[k + 3] < 40) continue;
                const r = nd[k], g = nd[k + 1], b = nd[k + 2];
                const isYellowBlonde = (g - b) > 22 && r > 165 && (r - g) < 55;
                if (isYellowBlonde) continue;
                const isCrimson = r > 95 && r - g > 38 && r - b > 30;
                const isDarkMetal = r < 122 && g < 112 && b < 118;
                const isSilverRing = Math.abs(r - b) < 18 && r > 120 && r < 230 && y < ry0 + 48;
                if (isCrimson || isDarkMetal || isSilverRing) erSeed[i] = 1;
              }
            }
            const erClosed = fillHolesMask(dilate(erSeed, W, H, 1), W, H);
            const { lb: rlb, comps: rcomps } = labelMask(erClosed, W, H);
            const keepEr = new Set(rcomps.filter((c) => c.area >= 90).map((c) => c.id));
            for (let y = ry0; y <= ry1; y++) {
              for (let x = rx0; x <= rx1; x++) {
                const i = y * W + x, k = i * 4;
                if (!keepEr.has(rlb[i]) || nd[k + 3] < 20) continue;
                const r = nd[k], g = nd[k + 1], b = nd[k + 2];
                if ((g - b) > 26 && r > 175 && (r - g) < 48) continue;
                annaEarEarringMask[i] = 1;
                fd[k] = r; fd[k + 1] = g; fd[k + 2] = b; fd[k + 3] = nd[k + 3];
              }
            }
          }
          log.push('attached-anna-ears-earrings');
        }

        // ── 4. Extract clean hair.png (front bangs + cheek side locks, excluding face & outer back-only regions) ──
        const hairId = new ImageData(new Uint8ClampedArray(noAccId.data), W, H);
        const hd = hairId.data;
        // Erase exposed face + eyes cleanly from hairId (leaving 100% crisp bangs over forehead!)
        const faceCut = new Uint8Array(N);
        for (let i = 0; i < N; i++) {
          if (exposedFaceFilled[i] || eyeCoreMask[i] || annaEarEarringMask[i]) faceCut[i] = 1;
        }
        // Also erase lower chin brown outline from hairId (so chin line stays strictly on faceId, never duplicated on hair!)
        for (let y = Math.round(jawCy + jawRx * 0.35); y < H; y++) {
          for (let x = Math.round(jawCx - jawRx * 0.92); x <= Math.round(jawCx + jawRx * 0.92); x++) {
            const i = y * W + x;
            if (chinRim[i] && y > jawCy + jawRx * 0.45) faceCut[i] = 1;
          }
        }
        const faceCutSoft = dilate(faceCut, W, H, 1);
        for (let i = 0; i < N; i++) {
          const k = i * 4;
          if (faceCut[i]) {
            hd[k + 3] = 0;
          } else if (faceCutSoft[i] && hd[k + 3] > 20) {
            const de = labDe(hd[k], hd[k + 1], hd[k + 2], ...skinRGB);
            if (de < 15) hd[k + 3] = 0;
          }
        }
        // Subtract strictly back-only outer side regions (Lucielle's side buns + black tassels!)
        if (spec.backOnlyRegions) {
          for (const reg of spec.backOnlyRegions) {
            for (let y = reg.y0; y <= reg.y1; y++) {
              for (let x = reg.x0; x <= reg.x1; x++) {
                hd[(y * W + x) * 4 + 3] = 0;
              }
            }
          }
        }
        // Anna: outer wavy rear curls below ear/earring level belong cleanly to back.png, while cheek-framing locks beside cheeks stay crisp!
        if (spec.id === 'anna') {
          for (let y = 510; y < H; y++) {
            for (let x = 0; x < W; x++) {
              // Retain the wisps that pass in front of the ear. Fade into the
              // rear curls along the strands, avoiding an abrupt rectangular cut.
              const inner = Math.min(1, Math.max(0, (Math.min(x, W - 1 - x) - 261) / 77));
              const startY = 515 + inner * 112;
              const endY = startY + 52;
              if (y >= startY) {
                const fade = Math.max(0, Math.min(1, (endY - y) / (endY - startY)));
                const k = (y * W + x) * 4;
                hd[k + 3] = Math.round(hd[k + 3] * fade);
              }
            }
          }
        }
        // Lucielle: remove outer lower rear blonde flare outside her twin braids (keep twin braids + bows 100% intact on hair!)
        if (spec.id === 'lucielle') {
          for (let y = 580; y < 780; y++) {
            for (let x = 160; x < 860; x++) {
              // Left braid is x: 265..365, right braid is x: 635..735; outer rear hair flare is x < 268 or x > 732
              if (x < 268 || x > 732) hd[(y * W + x) * 4 + 3] = 0;
            }
          }
        }
        // Drop tiny detached micro-specks (< 250px) on hairId
        {
          const hm = new Uint8Array(N);
          for (let i = 0; i < N; i++) if (hd[i * 4 + 3] > 24) hm[i] = 1;
          const { lb, comps } = labelMask(hm, W, H);
          const drop = new Set(comps.filter((c) => c.area < 250).map((c) => c.id));
          for (let i = 0; i < N; i++) if (drop.has(lb[i])) hd[i * 4 + 3] = 0;
        }

        // ── 5. Extract frontExtra, backExtra, and ahoge from clean (master − noAcc) diff! ──
        const frontExtraId = new ImageData(W, H);
        const backExtraId = new ImageData(W, H);
        const ahogeId = new ImageData(W, H);
        const md = masterId.data;
        const diffMask = new Uint8Array(N);
        for (let i = 0; i < N; i++) {
          const k = i * 4;
          if (md[k + 3] < 20) continue;
          if (nd[k + 3] < 120) {
            diffMask[i] = 1;
          } else {
            const de = labDe(md[k], md[k + 1], md[k + 2], nd[k], nd[k + 1], nd[k + 2]);
            if (de > 14) diffMask[i] = 1;
          }
        }
        // Close 1px internal gaps & filter micro-noise
        const diffClean = (() => {
          const { lb, comps } = labelMask(diffMask, W, H);
          const keep = new Set(comps.filter((c) => c.area >= 120).map((c) => c.id));
          const out = new Uint8Array(N);
          for (let i = 0; i < N; i++) if (keep.has(lb[i])) out[i] = 1;
          return out;
        })();

        const inBox = (x, y, b) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];

        if (spec.ahogeCut) {
          const ac = spec.ahogeCut;
          const aMask = new Uint8Array(N);
          if (spec.id === 'aya') {
            // 1) Grab 100% of Aya's giant blue-yellow looping ahoge + rainbow planet ring + orb above her hair (nd alpha < 120)
            //    strictly excluding the right cone clip (ac.excludeBox)
            for (let y = ac.y0; y <= ac.y1; y++) {
              for (let x = ac.x0; x <= ac.x1; x++) {
                const i = y * W + x;
                if (md[i * 4 + 3] < 20) continue;
                if (ac.excludeBox && inBox(x, y, ac.excludeBox)) continue;
                if (nd[i * 4 + 3] < 120) aMask[i] = 1;
              }
            }
            // 2) Trace Aya's curved icy-blue ahoge stem right across her white headband into crown root (y: 185..268)
            for (let y = 185; y <= 268; y++) {
              const cxStem = 434 + (y - 185) * 0.49;
              const hw = 25 - (y - 185) * 0.13;
              for (let x = Math.round(cxStem - hw); x <= Math.round(cxStem + hw); x++) {
                const i = y * W + x, k = i * 4;
                if (md[k + 3] < 20) continue;
                const r = md[k], g = md[k + 1], b = md[k + 2];
                // Stem is sky-blue/icy-blue or crisp blue outline (never neutral pure-white headband where b - r < 10 && r > 228!)
                const isNeutralHeadband = r > 226 && g > 226 && b > 226 && (b - r) < 12;
                if (!isNeutralHeadband) aMask[i] = 1;
              }
            }
            // Keep components touching y < 180 (captures full giant loop + connected stem + rainbow planet ring & orb!)
            const aDil = dilate(aMask, W, H, 1);
            const { lb: alb, comps: acomps } = labelMask(aDil, W, H);
            const keepA = new Set(acomps.filter((c) => c.y0 < 180 && c.area >= 80).map((c) => c.id));
            let aPx = 0;
            for (let i = 0; i < N; i++) {
              if (!aMask[i] || !keepA.has(alb[i])) continue;
              const k = i * 4;
              ahogeId.data[k] = md[k]; ahogeId.data[k + 1] = md[k + 1]; ahogeId.data[k + 2] = md[k + 2]; ahogeId.data[k + 3] = md[k + 3];
              diffClean[i] = 0;
              aPx++;
            }
            log.push('ahoge-px=' + aPx);
          } else {
            // Lucielle: grab pure curved ahoge above hair (nd alpha < 120) + clean tapered root tucked behind hair!
            for (let y = ac.y0; y <= ac.y1; y++) {
              for (let x = ac.x0; x <= ac.x1; x++) {
                const i = y * W + x;
                if (md[i * 4 + 3] < 20) continue;
                if (nd[i * 4 + 3] < 120) aMask[i] = 1;
              }
            }
            const { lb: alb, comps: acomps } = labelMask(aMask, W, H);
            const mainA = acomps.sort((a, b) => b.area - a.area)[0];
            let aPx = 0;
            if (mainA) {
              for (let i = 0; i < N; i++) {
                if (alb[i] !== mainA.id) continue;
                const k = i * 4;
                ahogeId.data[k] = md[k]; ahogeId.data[k + 1] = md[k + 1]; ahogeId.data[k + 2] = md[k + 2]; ahogeId.data[k + 3] = md[k + 3];
                diffClean[i] = 0;
                aPx++;
              }
            }
            // Add clean tapered root triangle behind hair crown so swaying never detaches from crown!
            if (ac.taperedRoot) {
              const [rx0, ry0, rx1, ry1, rxt, ryt] = ac.taperedRoot;
              const cRoot = makeCanvas(W, H), rx = cRoot.getContext('2d', { willReadFrequently: true });
              rx.fillStyle = '#EDD3B0';
              rx.beginPath();
              rx.moveTo(rx0, ry0);
              rx.lineTo(rx1, ry1);
              rx.lineTo(rxt, ryt);
              rx.closePath();
              rx.fill();
              underOnto(ahogeId, rx.getImageData(0, 0, W, H));
            }
            log.push('ahoge-px=' + aPx);
          }
        }

        if (spec.frontExtraBoxes) {
          let fePx = 0;
          if (spec.id === 'aya') {
            // Aya's white sci-fi headband + twin cone clips + white wing hairpin:
            // Lower diff threshold (de > 7) inside frontExtraBoxes + fillHolesMask captures 100% solid white interiors!
            const feMask = new Uint8Array(N);
            for (const box of spec.frontExtraBoxes) {
              const bMask = new Uint8Array(N);
              for (let y = box[1]; y <= box[3]; y++) {
                for (let x = box[0]; x <= box[2]; x++) {
                  const i = y * W + x, k = i * 4;
                  if (md[k + 3] < 20 || ahogeId.data[k + 3] > 20) continue;
                  const r = md[k], g = md[k + 1], b = md[k + 2];
                  if (nd[k + 3] < 120) {
                    bMask[i] = 1;
                  } else {
                    const de = labDe(r, g, b, nd[k], nd[k + 1], nd[k + 2]);
                    // White headband & white wing have low blue-red chroma (b - r < 16) vs sky-blue hair (b - r > 22), or crisp outline diff!
                    const isWhiteAcc = r > 224 && g > 224 && b > 224 && (b - r) < 16 && de > 5;
                    if (de > 8.5 || isWhiteAcc) bMask[i] = 1;
                  }
                }
              }
              const bFilled = fillHolesMask(dilate(bMask, W, H, 1), W, H);
              const { lb: blb, comps: bcomps } = labelMask(bFilled, W, H);
              const keepB = new Set(bcomps.filter((c) => c.area >= 450).map((c) => c.id));
              for (let i = 0; i < N; i++) if (keepB.has(blb[i]) && ahogeId.data[i * 4 + 3] <= 20) feMask[i] = 1;
            }
            for (let i = 0; i < N; i++) {
              if (!feMask[i]) continue;
              const y = (i / W) | 0, x = i % W;
              // Trim any tiny residual blue ahoge stem edge above the white headband arc (x: 416..488, y < 210)
              if (x >= 416 && x <= 488 && y < 210) continue;
              const k = i * 4;
              frontExtraId.data[k] = md[k]; frontExtraId.data[k + 1] = md[k + 1]; frontExtraId.data[k + 2] = md[k + 2]; frontExtraId.data[k + 3] = md[k + 3];
              fePx++;
            }
            // Bridge the tiny white headband segment hidden behind Aya's swaying ahoge stem (x: 424..480, y: 208..244)
            // so when the ahoge sways, the white headband underneath stays 100% continuous!
            const cHb = makeCanvas(W, H), hbx = cHb.getContext('2d', { willReadFrequently: true });
            hbx.strokeStyle = '#6D7694';
            hbx.lineWidth = 30;
            hbx.lineCap = 'butt';
            hbx.beginPath();
            hbx.moveTo(416, 226);
            hbx.quadraticCurveTo(454, 217, 488, 222);
            hbx.stroke();
            hbx.strokeStyle = '#F7F8FC';
            hbx.lineWidth = 23;
            hbx.beginPath();
            hbx.moveTo(416, 226);
            hbx.quadraticCurveTo(454, 217, 488, 222);
            hbx.stroke();
            underOnto(frontExtraId, hbx.getImageData(0, 0, W, H));
          } else {
            // Lucielle: fluffy cat ears + red-orange M-clip with lower de threshold + fillHoles so inner white fluff stays 100% plush & solid!
            const feMask = new Uint8Array(N);
            for (let bi = 0; bi < spec.frontExtraBoxes.length; bi++) {
              const box = spec.frontExtraBoxes[bi];
              const bMask = new Uint8Array(N);
              for (let y = box[1]; y <= box[3]; y++) {
                for (let x = box[0]; x <= box[2]; x++) {
                  const i = y * W + x, k = i * 4;
                  if (md[k + 3] < 20 || ahogeId.data[k + 3] > 20) continue;
                  if (nd[k + 3] < 120) {
                    bMask[i] = 1;
                  } else {
                    const de = labDe(md[k], md[k + 1], md[k + 2], nd[k], nd[k + 1], nd[k + 2]);
                    if (de > (bi < 2 ? 7.5 : 10)) bMask[i] = 1;
                  }
                }
              }
              const bFilled = fillHolesMask(dilate(bMask, W, H, 1), W, H);
              const { lb: blb, comps: bcomps } = labelMask(bFilled, W, H);
              const minArea = bi < 2 ? 1500 : 250;
              const keepB = new Set(bcomps.filter((c) => c.area >= minArea).map((c) => c.id));
              for (let i = 0; i < N; i++) if (keepB.has(blb[i])) feMask[i] = 1;
            }
            for (let i = 0; i < N; i++) {
              if (!feMask[i]) continue;
              const k = i * 4;
              frontExtraId.data[k] = md[k]; frontExtraId.data[k + 1] = md[k + 1]; frontExtraId.data[k + 2] = md[k + 2]; frontExtraId.data[k + 3] = md[k + 3];
              fePx++;
            }
          }
          log.push('frontExtra-px=' + fePx);
        }

        if (spec.hasGothicHatSplit) {
          // Anna's wide tilted gothic hat:
          // Strictly exclude creamy-blonde forehead hair that shifted slightly between master & noAcc!
          const hatMask = new Uint8Array(N);
          for (let y = 140; y <= 610; y++) {
            for (let x = 120; x <= 900; x++) {
              const i = y * W + x, k = i * 4;
              if (!diffClean[i]) continue;
              const r = md[k], g = md[k + 1], b = md[k + 2];
              const isBlondeHair = r > 188 && g > 146 && b > 92 && (g - b) > 18 && (r - g) < 55;
              if (isBlondeHair && nd[k + 3] > 180) continue;
              hatMask[i] = 1;
            }
          }
          // Close internal tiny gold studs on black hatband & bow via fillHolesMask!
          const hatFilled = fillHolesMask(hatMask, W, H);
          // Re-strip any blonde hair below the hat's front lace rim
          let fePx = 0, bePx = 0;
          const feRaw = new Uint8Array(N);
          for (let y = 140; y <= 610; y++) {
            for (let x = 120; x <= 900; x++) {
              const i = y * W + x, k = i * 4;
              if (!hatFilled[i] || md[k + 3] < 20) continue;
              const isBackBrimLeft = x < 342 && y > 350;
              const isBackBrimRight = x > 712 && y > 468;
              // Share a few rows of actual brim texels across the cut. This
              // prevents bilinear filtering from revealing the background.
              if (isBackBrimLeft || isBackBrimRight || (x < 342 && y > 343) || (x > 712 && y > 461)) {
                backExtraId.data[k] = md[k]; backExtraId.data[k + 1] = md[k + 1]; backExtraId.data[k + 2] = md[k + 2]; backExtraId.data[k + 3] = md[k + 3];
                bePx++;
              }
              if (!isBackBrimLeft && !isBackBrimRight) {
                feRaw[i] = 1;
              }
            }
          }
          // Keep ONLY main connected component of front gothic hat (drops any tiny stray detached fragment!)
          const { lb: hlb, comps: hcomps } = labelMask(feRaw, W, H);
          const mainHat = hcomps.sort((a, b) => b.area - a.area)[0];
          if (mainHat) {
            for (let i = 0; i < N; i++) {
              if (hlb[i] !== mainHat.id) continue;
              const k = i * 4;
              frontExtraId.data[k] = md[k]; frontExtraId.data[k + 1] = md[k + 1]; frontExtraId.data[k + 2] = md[k + 2]; frontExtraId.data[k + 3] = md[k + 3];
              fePx++;
            }
          }
          // Bridge dark-crimson hat lining behind Anna's upper blonde hair on backExtra so turning ±18° NEVER opens a gap!
          const cHatBack = makeCanvas(W, H), hx = cHatBack.getContext('2d', { willReadFrequently: true });
          hx.fillStyle = '#4A0C16';
          hx.beginPath();
          hx.ellipse(490, 415, 290, 118, 0.22, 0, Math.PI * 2);
          hx.fill();
          underOnto(backExtraId, hx.getImageData(0, 0, W, H));
          const hatTotalMask = dilate(hatFilled, W, H, 2);
          for (let i = 0; i < N; i++) {
            const y = (i / W) | 0;
            if (!hatTotalMask[i] && !(nd[i * 4 + 3] > 200 && y >= 285 && y <= 515)) {
              backExtraId.data[i * 4 + 3] = 0;
            }
          }
          log.push('anna-hat=fe:' + fePx + ',be:' + bePx);
        }

        // ── 6. Ensure backId has solid upper-skull coverage behind face/hair (for full 3D backShell!) ──
        {
          const bd = backId.data;
          const unionM = new Uint8Array(N);
          for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
              const i = y * W + x;
              if (bd[i * 4 + 3] > 140 || (fd[i * 4 + 3] > 140 && !annaEarEarringMask[i]) || (hd[i * 4 + 3] > 140 && y < fMaxY - 12)) {
                unionM[i] = 1;
              }
            }
          }
          const filledU = erode(fillHolesMask(unionM, W, H), W, H, 2);
          const seedC = new Uint8Array(N);
          for (let i = 0; i < N; i++) if (bd[i * 4 + 3] > 220) seedC[i] = 1;
          const { near: nearB } = edt(seedC, W, H);
          const domeId = new ImageData(W, H);
          for (let i = 0; i < N; i++) {
            if (!filledU[i]) continue;
            const y = (i / W) | 0;
            if (y > fMaxY - 8 && bd[i * 4 + 3] < 20) continue;
            const j = nearB[i], k = i * 4;
            domeId.data[k] = bd[j * 4]; domeId.data[k + 1] = bd[j * 4 + 1]; domeId.data[k + 2] = bd[j * 4 + 2]; domeId.data[k + 3] = 255;
          }
          underOnto(backId, domeId);
          if (spec.id === 'aya') {
            // The rear sheet contains broken eyelash-sized remnants of the original
            // chin. Recess the centre behind the jaw and leave both side curls alone.
            for (let x = 367; x <= 640; x++) {
              let edge = fMaxY + 4;
              while (edge > jawCy && fd[4 * (edge * W + x) + 3] < 150) --edge;
              const inset = Math.min(1, (x - 367) / 18, (640 - x) / 18);
              const cut = edge - 38 * inset;
              for (let y = Math.floor(cut); y < H; ++y) {
                const k = 4 * (y * W + x) + 3;
                bd[k] *= Math.max(0, 1 - (y - cut) / 3);
              }
            }
          }
        }

        // ── 7. Build clean flat composite from our 7 extracted layers ──
        const flatId = new ImageData(W, H);
        overOnto(flatId, backExtraId);
        overOnto(flatId, backId);
        overOnto(flatId, faceId);
        overOnto(flatId, eyesId);
        if (spec.id === 'lucielle') overOnto(flatId, ahogeId);
        overOnto(flatId, hairId);
        overOnto(flatId, frontExtraId);
        if (spec.id !== 'lucielle') overOnto(flatId, ahogeId);

        const nonEmpty = (id) => {
          for (let i = 3; i < id.data.length; i += 4) if (id.data[i] > 10) return true;
          return false;
        };
        return {
          flat: dataToPng(flatId),
          backExtra: nonEmpty(backExtraId) ? dataToPng(backExtraId) : null,
          back: dataToPng(backId),
          face: dataToPng(faceId),
          eyes: dataToPng(eyesId),
          hair: dataToPng(hairId),
          frontExtra: nonEmpty(frontExtraId) ? dataToPng(frontExtraId) : null,
          ahoge: nonEmpty(ahogeId) ? dataToPng(ahogeId) : null,
          log,
        };
      };
    })()`);

    const sheetRows = [];
    for (const spec of targets) {
      const urls = {
        master: `${baseUrl}/${spec.master}`,
        noAcc: `${baseUrl}/${spec.noAcc}`,
        backOnly: `${baseUrl}/${spec.backOnly}`,
      };
      const res = await evaluate(`window.__splitBatch2Char(${JSON.stringify(spec)}, ${JSON.stringify(urls)})`);
      const dest = path.join(WORK_DIR, spec.id);
      fs.mkdirSync(dest, { recursive: true });
      for (const stale of ['backExtra.png', 'frontExtra.png', 'ahoge.png', 'raw_nobangs.png']) {
        const p = path.join(dest, stale);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
      for (const role of ['flat', 'backExtra', 'back', 'face', 'eyes', 'hair', 'frontExtra', 'ahoge']) {
        if (res[role]) saveDataUrlPng(res[role], path.join(dest, `${role}.png`));
      }
      const active = ['backExtra', 'back', 'face', 'eyes', 'hair', 'frontExtra', 'ahoge'].filter((k) => Boolean(res[k]));
      console.log(`[ok] ${spec.id.padEnd(10)} [${active.join(', ')}] ${res.log.join(' ')}`);
      sheetRows.push({ id: spec.id, res });
    }

    // Render 3-row x 8-column visual inspection sheet
    const sheetUrl = await evaluate(`(async () => {
      const rows = ${JSON.stringify(sheetRows)};
      const roles = ['flat', 'backExtra', 'back', 'face', 'eyes', 'hair', 'frontExtra', 'ahoge'];
      const cell = 220;
      const cv = document.createElement('canvas');
      cv.width = roles.length * cell; cv.height = rows.length * cell;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#181e2c'; ctx.fillRect(0, 0, cv.width, cv.height);
      const load = (u) => u ? new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = u; }) : Promise.resolve(null);
      for (let r = 0; r < rows.length; r++) {
        for (let c = 0; c < roles.length; c++) {
          const ox = c * cell, oy = r * cell;
          ctx.fillStyle = '#242c3e'; ctx.fillRect(ox + 5, oy + 5, cell - 10, cell - 26);
          const im = await load(rows[r].res[roles[c]]);
          if (im) ctx.drawImage(im, ox + 5, oy + 5, cell - 10, cell - 26);
          else { ctx.fillStyle = '#5c6982'; ctx.font = '12px sans-serif'; ctx.fillText('(none)', ox + 86, oy + 106); }
          ctx.strokeStyle = '#384661'; ctx.strokeRect(ox + 0.5, oy + 0.5, cell - 1, cell - 1);
          ctx.fillStyle = '#edf2fa'; ctx.font = 'bold 12px sans-serif';
          ctx.fillText(rows[r].id + ' · ' + roles[c], ox + 8, oy + cell - 7);
        }
      }
      return cv.toDataURL('image/png');
    })()`);
    saveDataUrlPng(sheetUrl, CHECK_SHEET);
    console.log('[ok] saved', CHECK_SHEET);
  });
} finally {
  server.close();
}
