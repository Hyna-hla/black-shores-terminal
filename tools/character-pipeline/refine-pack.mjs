import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getCharacter } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../lib/chrome-cdp.mjs';

const PIPELINE_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_WORK_ROOT = join(PIPELINE_DIR, 'work');

function parseHexRgb(hex, fallback = [253, 246, 240]) {
  if (typeof hex !== 'string') return fallback;
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return fallback;
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function pngFileToDataUrl(filePath) {
  return `data:image/png;base64,${readFileSync(filePath).toString('base64')}`;
}

function saveDataUrl(outPath, dataUrl) {
  mkdirSync(dirname(outPath), { recursive: true });
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  writeFileSync(outPath, Buffer.from(b64, 'base64'));
}

/**
 * Refine character layer PNGs in `workDir` into lineless soft-chin mochi cel style.
 * Reads immutable `flat.png` and NEVER overwrites `flat.png`.
 */
export async function refineCharacterLayers({
  charId,
  workDir,
  outDir,
  styleMode = 'lineless-mochi',
  preserveMasks = {},
  hairOpts = {},
}) {
  const spec = getCharacter(charId);
  const srcDir = resolve(workDir || join(DEFAULT_WORK_ROOT, spec.id));
  const dstDir = resolve(outDir || srcDir);
  if (!existsSync(srcDir)) {
    throw new Error(`workDir does not exist: "${srcDir}"`);
  }

  const flatPath = join(srcDir, 'flat.png');
  if (!existsSync(flatPath)) {
    throw new Error(`Missing immutable flat.png in "${srcDir}"`);
  }

  const layerNames = ['face', 'back', 'hair', 'frontExtra', 'backExtra'];
  const inputs = { flat: pngFileToDataUrl(flatPath) };
  for (const name of layerNames) {
    const p = join(srcDir, `${name}.png`);
    if (existsSync(p)) inputs[name] = pngFileToDataUrl(p);
  }
  if (!inputs.face) {
    throw new Error(`Missing required face.png in "${srcDir}"`);
  }

  const config = {
    skin: parseHexRgb(spec.palette?.skin, [253, 246, 240]),
    styleMode,
    preserveMasks,
    hairOpts,
  };

  let result = null;
  await withHeadlessPage(async ({ navigate, evaluate }) => {
    await navigate('/tools/poses.html?y=0&p=0&s=48');
    await evaluate(`(async () => {
      const loadScript = (src) => new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = () => res(true);
        s.onerror = () => rej(new Error('Failed to load ' + src));
        document.head.appendChild(s);
      });
      if (!window.AVATAR_PROMPTS) await loadScript('/packages/maker/src/avatar-prompts.js');
      if (!window.AvatarMaker) await loadScript('/packages/maker/src/avatar-maker.js');
      if (!window.AvatarMaker?.buildLayers) await loadScript('/packages/maker/src/avatar-layers.js');
    })()`);

    result = await evaluate(`(async () => {
      const inputs = ${JSON.stringify(inputs)};
      const cfg = ${JSON.stringify(config)};
      const L = window.AvatarMaker._lib;
      const {
        edt, mapMask, dilate, erode, open, close, blur, label, fillHoles,
        labPlanes, lab, dE, bbox, canvas, clamp01, smoothstep,
      } = L;

      // Exact D65 inverse of AvatarMaker._lib.lab()
      const invF = (t) => (t > 0.20689655 ? t * t * t : (t - 16 / 116) / 7.787);
      const linToSrgb = (c) => {
        const v = clamp01(c);
        return Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255);
      };
      const labToRgb = (lVal, aVal, bVal) => {
        const fy = (lVal + 16) / 116;
        const fx = fy + aVal / 500;
        const fz = fy - bVal / 200;
        const X = 0.95047 * invF(fx);
        const Y = invF(fy);
        const Z = 1.08883 * invF(fz);
        const R = 3.2406 * X - 1.5372 * Y - 0.4986 * Z;
        const G = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
        const B = 0.0557 * X - 0.2040 * Y + 1.0570 * Z;
        return [linToSrgb(R), linToSrgb(G), linToSrgb(B)];
      };

      // Border-connected flood-fill keying: preserves interior pixels whose RGB matches
      // the solid backdrop (e.g. #2B303A forehead mark, dark eyes, or #1E2028 black hair).
      const floodFillKey = (id) => {
        const { width: w, height: h, data: d } = id;
        const n = w * h;
        const med = (arr) => {
          const s = Float64Array.from(arr).sort();
          return s.length ? s[s.length >> 1] : 0;
        };
        const br = [], bgA = [], bb = [];
        const sampleBorder = (idx) => {
          br.push(d[idx * 4]);
          bgA.push(d[idx * 4 + 1]);
          bb.push(d[idx * 4 + 2]);
        };
        for (let x = 0; x < w; x++) {
          sampleBorder(x);
          sampleBorder((h - 1) * w + x);
        }
        for (let y = 1; y < h - 1; y++) {
          sampleBorder(y * w);
          sampleBorder(y * w + w - 1);
        }
        const bg = [med(br), med(bgA), med(bb)];
        const bDist = [];
        for (let i = 0; i < br.length; i++) {
          bDist.push(Math.hypot(br[i] - bg[0], bgA[i] - bg[1], bb[i] - bg[2]));
        }
        bDist.sort((a, b) => a - b);
        const p97 = bDist[Math.floor(bDist.length * 0.97)] || 0;
        const tol = Math.min(28, Math.max(10, p97 + 10));
        const matchBg = (i) =>
          d[i * 4 + 3] < 128 ||
          Math.hypot(d[i * 4] - bg[0], d[i * 4 + 1] - bg[1], d[i * 4 + 2] - bg[2]) <= tol;

        const isBg = new Uint8Array(n);
        const queue = new Int32Array(n);
        let qh = 0, qt = 0;
        const push = (i) => {
          if (!isBg[i] && matchBg(i)) {
            isBg[i] = 1;
            queue[qt++] = i;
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
          const p = queue[qh++];
          const px = p % w;
          if (px > 0) push(p - 1);
          if (px < w - 1) push(p + 1);
          if (p >= w) push(p - w);
          if (p < n - w) push(p + w);
        }

        const img = {
          w, h, bg,
          r: new Float32Array(n),
          g: new Float32Array(n),
          b: new Float32Array(n),
          a: new Float32Array(n),
        };
        for (let i = 0; i < n; i++) {
          img.r[i] = d[i * 4];
          img.g[i] = d[i * 4 + 1];
          img.b[i] = d[i * 4 + 2];
          img.a[i] = isBg[i] ? 0 : d[i * 4 + 3] / 255;
        }
        return img;
      };

      const loadRawOrKey = async (dataUrl) => {
        const im = new Image();
        im.src = dataUrl;
        await im.decode();
        const w = im.naturalWidth || im.width;
        const h = im.naturalHeight || im.height;
        const cv = canvas(w, h);
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(im, 0, 0, w, h);
        const id = cx.getImageData(0, 0, w, h);
        const d = id.data;
        let transBorder = 0;
        let totalBorder = 0;
        for (let x = 0; x < w; x++) {
          if (d[(w + x) * 4 + 3] < 128) transBorder++;
          if (d[((h - 2) * w + x) * 4 + 3] < 128) transBorder++;
          totalBorder += 2;
        }
        for (let y = 0; y < h; y++) {
          if (d[(y * w + 1) * 4 + 3] < 128) transBorder++;
          if (d[(y * w + w - 2) * 4 + 3] < 128) transBorder++;
          totalBorder += 2;
        }
        // Preserve exact RGBA for already-transparent layers (never drop small forehead marks or thin accessories)
        if (transBorder > totalBorder * 0.5) {
          const n = w * h;
          const img = {
            w, h, bg: null,
            r: new Float32Array(n),
            g: new Float32Array(n),
            b: new Float32Array(n),
            a: new Float32Array(n),
          };
          for (let i = 0; i < n; i++) {
            img.r[i] = d[i * 4];
            img.g[i] = d[i * 4 + 1];
            img.b[i] = d[i * 4 + 2];
            img.a[i] = d[i * 4 + 3] / 255;
          }
          return img;
        }
        return floodFillKey(id);
      };

      const softMask = (mask, w, h, sigma = 1.0) => {
        const b = blur(Float32Array.from(mask), w, h, sigma);
        const out = new Float32Array(w * h);
        for (let i = 0; i < out.length; i++) out[i] = smoothstep(0.16, 0.84, b[i]);
        return out;
      };

      const cleanIslands = (img, minArea = 140, alphaThresh = 0.2) => {
        const { w, h } = img, n = w * h;
        const m = mapMask(n, (i) => img.a[i] >= alphaThresh);
        const { lab: lb, comps } = label(m, w, h);
        if (!comps.length) return img;
        const keep = new Set(comps.filter((c) => c.area >= minArea).map((c) => c.id));
        if (!keep.size) return img;
        const keepSoft = dilate(mapMask(n, (i) => keep.has(lb[i])), w, h, 3);
        for (let i = 0; i < n; i++) if (!keepSoft[i]) img.a[i] = 0;
        return img;
      };

      const hasTranslucentInterior = (img) => {
        let semi = 0, solid = 0;
        for (let i = 0; i < img.a.length; i++) {
          if (img.a[i] > 0.15 && img.a[i] < 0.9) semi++;
          if (img.a[i] >= 0.9) solid++;
        }
        return semi > Math.max(500, solid * 0.15);
      };

      const encodeLayer = (img, bleedOpts = {}) => {
        const { w, h } = img, n = w * h;
        L.edtBleed(img, { rimPx: 3, ...bleedOpts });
        const cv = canvas(w, h);
        const id = new ImageData(w, h);
        for (let i = 0; i < n; i++) {
          const a = img.a[i];
          if (a <= 0.002) continue;
          const k = i * 4;
          id.data[k] = Math.max(0, Math.min(255, Math.round(img.r[i])));
          id.data[k + 1] = Math.max(0, Math.min(255, Math.round(img.g[i])));
          id.data[k + 2] = Math.max(0, Math.min(255, Math.round(img.b[i])));
          id.data[k + 3] = Math.max(0, Math.min(255, Math.round(clamp01(a) * 255)));
        }
        cv.getContext('2d').putImageData(id, 0, 0);
        return { url: cv.toDataURL('image/png'), data: id.data, w, h };
      };

      const buildSpotlessFace = (flatImg, faceSrc, hairSrc, opts) => {
        const { w, h } = faceSrc, n = w * h;
        const PF = labPlanes(flatImg);
        const PFace = labPlanes(faceSrc);
        const skin = opts.skin || [253, 246, 240];
        const skinLab = lab(skin[0], skin[1], skin[2]);

        const rawMask = mapMask(n, (i) => faceSrc.a[i] > 0.25);

        // 1. Capture preserved forehead mark BEFORE spotless fill
        const markRect = opts.preserveMasks?.foreheadMark;
        const markMask = new Uint8Array(n);
        const markR = new Float32Array(n);
        const markG = new Float32Array(n);
        const markB = new Float32Array(n);
        const markA = new Float32Array(n);
        const markLabs = [];
        let markCaptured = 0;
        if (markRect && markRect.w > 0 && markRect.h > 0) {
          const x0 = Math.max(0, Math.floor(markRect.x));
          const y0 = Math.max(0, Math.floor(markRect.y));
          const x1 = Math.min(w, Math.ceil(markRect.x + markRect.w));
          const y1 = Math.min(h, Math.ceil(markRect.y + markRect.h));
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = y * w + x;
              const fromFace = faceSrc.a[i] > 0.25 && dE(PFace, i, skinLab) > 16;
              const fromFlat =
                !fromFace &&
                !markRect.faceOnly &&
                flatImg.a[i] > 0.25 &&
                (!hairSrc || hairSrc.a[i] < 0.4) &&
                dE(PF, i, skinLab) > 16;
              if (fromFace || fromFlat) {
                markMask[i] = 1;
                const src = fromFace ? faceSrc : flatImg;
                markR[i] = src.r[i];
                markG[i] = src.g[i];
                markB[i] = src.b[i];
                markA[i] = Math.max(src.a[i], 0.9);
                markLabs.push([i, lab(markR[i], markG[i], markB[i])]);
                markCaptured++;
              }
            }
          }
        }

        // 2. Detect dark low-L / high-dE outer ~12px jaw/chin contour pixels BEFORE stripping
        const { d2: d2Out } = edt(mapMask(n, (i) => !rawMask[i]), w, h);
        const rimZone = mapMask(n, (i) => rawMask[i] && d2Out[i] <= 144 && !markMask[i]);
        let darkRimBefore = 0;
        for (let i = 0; i < n; i++) {
          if (rimZone[i] && PFace.L[i] < skinLab[0] - 12 && dE(PFace, i, skinLab) > 16) {
            darkRimBefore++;
          }
        }

        // 3. Build single clean main face silhouette with soft AA coverage (never trim foreheadMark)
        let cleanMask = fillHoles(close(open(rawMask, w, h, 4), w, h, 6), w, h);
        const { lab: lb, comps } = label(cleanMask, w, h);
        if (comps.length) {
          const main = comps.reduce((a, b) => (b.area > a.area ? b : a));
          cleanMask = mapMask(n, (i) => lb[i] === main.id || markMask[i] === 1);
        }
        const fbAll = bbox(cleanMask, w, h);
        const lowerMask = mapMask(n, (i) => cleanMask[i] && ((i / w) | 0) > fbAll.y0 + 0.35 * fbAll.h);
        const lfb = bbox(lowerMask, w, h);
        const fcx = (lfb.x0 + lfb.x1) / 2;
        const chinY = fbAll.y1;
        const cheekRow = Math.round(chinY - 0.26 * Math.max(1, chinY - fbAll.y0));
        let cx0 = w, cx1 = 0;
        for (let x = 0; x < w; x++) {
          if (cleanMask[cheekRow * w + x]) {
            if (x < cx0) cx0 = x;
            if (x > cx1) cx1 = x;
          }
        }
        const coreRx = cx1 > cx0 ? ((cx1 - cx0) / 2) / 0.93 : Math.max(1, lfb.w / 2);

        const alpha = softMask(cleanMask, w, h, 1.3);

        // 4. Fill clean uniform porcelain mochi skin + airbrush peach blush + highlight dots + warm chin glow
        const cv = canvas(w, h);
        const cx = cv.getContext('2d', { willReadFrequently: true });
        const id = new ImageData(w, h);
        for (let i = 0; i < n; i++) {
          const a = alpha[i];
          if (a <= 0.002) continue;
          const k = i * 4;
          id.data[k] = skin[0];
          id.data[k + 1] = skin[1];
          id.data[k + 2] = skin[2];
          id.data[k + 3] = Math.round(a * 255);
        }
        cx.putImageData(id, 0, 0);

        cx.save();
        cx.globalCompositeOperation = 'source-atop';

        // Warm lower-chin subsurface glow
        const jawGrad = cx.createLinearGradient(0, chinY - coreRx * 0.42, 0, chinY + 4);
        jawGrad.addColorStop(0, 'rgba(248, 198, 190, 0)');
        jawGrad.addColorStop(1, 'rgba(246, 186, 180, 0.11)');
        cx.fillStyle = jawGrad;
        cx.fillRect(Math.max(0, fcx - coreRx * 1.3), Math.max(0, chinY - coreRx * 0.45), coreRx * 2.6, coreRx * 0.55);

        // Airbrush radial peach cheek blushes + tilted porcelain highlight dots
        const blushMask = mapMask(n, (i) => {
          const y = (i / w) | 0;
          if (!cleanMask[i] || flatImg.a[i] < 0.95) return false;
          if (y < chinY - 0.72 * coreRx || y > chinY - 14) return false;
          const dS = dE(PF, i, skinLab);
          return PF.L[i] > 83 && dS > 4.2 && dS < 26 && flatImg.r[i] > flatImg.g[i] + 12 && flatImg.r[i] > flatImg.b[i] + 10;
        });
        const { comps: bComps } = label(open(blushMask, w, h, 2), w, h);
        const validB = bComps.filter((c) => c.area > 120 && c.area < 18000);
        const leftB = validB.filter((c) => c.cx < fcx - coreRx * 0.2).sort((a, b) => b.area - a.area)[0];
        const rightB = validB.filter((c) => c.cx > fcx + coreRx * 0.2).sort((a, b) => b.area - a.area)[0];

        const blushDx = leftB && rightB ? ((fcx - leftB.cx) + (rightB.cx - fcx)) / 2 : leftB ? (fcx - leftB.cx) : rightB ? (rightB.cx - fcx) : coreRx * 0.52;
        const blushY = leftB && rightB ? (leftB.cy + rightB.cy) / 2 : leftB ? leftB.cy : rightB ? rightB.cy : chinY - 0.34 * coreRx;
        const blushRx = leftB ? Math.max(28, Math.min(54, (leftB.x1 - leftB.x0) / 2)) : Math.max(28, coreRx * 0.19);
        const blushRy = leftB ? Math.max(15, Math.min(30, (leftB.y1 - leftB.y0) / 2)) : Math.max(15, blushRx * 0.54);
        const blushCol = [249, 198, 198];

        const bRx = blushRx * 1.32;
        const bRy = blushRy * 1.35;
        for (const sgn of [-1, 1]) {
          const bx = fcx + sgn * blushDx;
          cx.save();
          cx.translate(bx, blushY);
          cx.scale(bRx, bRy);
          const rg = cx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
          rg.addColorStop(0, 'rgba(' + blushCol.join(',') + ', 0.80)');
          rg.addColorStop(0.52, 'rgba(' + blushCol.join(',') + ', 0.38)');
          rg.addColorStop(1, 'rgba(' + blushCol.join(',') + ', 0)');
          cx.fillStyle = rg;
          cx.beginPath();
          cx.arc(0, 0, 1, 0, Math.PI * 2);
          cx.fill();
          cx.restore();

          cx.save();
          cx.translate(bx + sgn * blushRx * 0.28, blushY - blushRy * 0.24);
          cx.rotate(sgn * -0.25);
          cx.fillStyle = 'rgba(255, 255, 255, 0.72)';
          cx.beginPath();
          cx.ellipse(0, 0, Math.max(3.6, blushRx * 0.11), Math.max(2.1, blushRy * 0.11), 0, 0, Math.PI * 2);
          cx.fill();
          cx.restore();
        }
        cx.restore();

        const painted = cx.getImageData(0, 0, w, h).data;
        const outImg = {
          w, h, bg: null,
          r: new Float32Array(n),
          g: new Float32Array(n),
          b: new Float32Array(n),
          a: new Float32Array(n),
        };
        for (let i = 0; i < n; i++) {
          const k = i * 4;
          outImg.r[i] = painted[k];
          outImg.g[i] = painted[k + 1];
          outImg.b[i] = painted[k + 2];
          outImg.a[i] = painted[k + 3] / 255;
        }

        // 5. Composite captured forehead mark pixels cleanly back onto refined face
        if (markCaptured > 0) {
          for (let i = 0; i < n; i++) {
            if (!markMask[i]) continue;
            const fa = Math.max(outImg.a[i], markA[i]);
            outImg.r[i] = markR[i];
            outImg.g[i] = markG[i];
            outImg.b[i] = markB[i];
            outImg.a[i] = fa;
          }
        }

        cleanIslands(outImg, 140, 0.2);
        const encoded = encodeLayer(outImg, { rimPx: 3 });

        // Measure final metrics directly on quantized encoded RGBA output
        let darkRimAfter = 0;
        for (let i = 0; i < n; i++) {
          if (!rimZone[i] || encoded.data[i * 4 + 3] <= 32) continue;
          const k = i * 4;
          const pl = lab(encoded.data[k], encoded.data[k + 1], encoded.data[k + 2]);
          const de = Math.hypot(pl[0] - skinLab[0], pl[1] - skinLab[1], pl[2] - skinLab[2]);
          if (pl[0] < skinLab[0] - 12 && de > 16) darkRimAfter++;
        }

        let foreheadMarkPreservedRatio = null;
        if (markCaptured > 0) {
          let preserved = 0;
          for (const [i, srcLab] of markLabs) {
            const k = i * 4;
            if (encoded.data[k + 3] <= 128) continue;
            const ol = lab(encoded.data[k], encoded.data[k + 1], encoded.data[k + 2]);
            const dFromSkin = Math.hypot(ol[0] - skinLab[0], ol[1] - skinLab[1], ol[2] - skinLab[2]);
            const dFromSrc = Math.hypot(ol[0] - srcLab[0], ol[1] - srcLab[1], ol[2] - srcLab[2]);
            if (dFromSkin > 16 && dFromSrc < 12) preserved++;
          }
          foreheadMarkPreservedRatio = +(preserved / markCaptured).toFixed(4);
        }

        return {
          url: encoded.url,
          chinOutlineRemoved: darkRimBefore > 0 && darkRimAfter === 0,
          foreheadMarkPreservedRatio,
        };
      };

      const unifyHairFinish = (img, opts = {}) => {
        const { w, h } = img, n = w * h;
        const solid = mapMask(n, (i) => img.a[i] > 0.2);
        const hb = bbox(solid, w, h);
        if (hb.w <= 0 || hb.h <= 0) return img;

        const hcx = (hb.x0 + hb.x1) / 2;
        const hw = Math.max(1, hb.w);
        const hh = Math.max(1, hb.h);
        const arcBaseY = opts.bandY ?? (hb.y0 + 0.36 * hh);
        const archDip = opts.archDip ?? Math.min(20, hh * 0.06);
        const sigma = opts.bandSigma ?? Math.max(14, hh * 0.14);
        const boostL = opts.boostL ?? 14;
        const maxL = opts.maxL ?? 94.0;

        for (let y = hb.y0; y < hb.y1; y++) {
          for (let x = hb.x0; x < hb.x1; x++) {
            const i = y * w + x;
            if (img.a[i] <= 0.05) continue;
            const [localL, localA, localB] = lab(img.r[i], img.g[i], img.b[i]);
            const dxNorm = (x - hcx) / Math.max(1, hw * 0.5);
            const yArc = arcBaseY + archDip * dxNorm * dxNorm;
            const hEnv = 1 - smoothstep(0.55, 0.98, Math.abs(dxNorm));
            const rawBand = Math.exp(-0.5 * ((y - yArc) / sigma) ** 2) * hEnv;
            // Scale additive boost strictly by smoothstep(86, 72, localL): L >= 86 gets ZERO boost!
            const headroom = smoothstep(86, 72, localL);
            let targetL = localL + boostL * rawBand * headroom;
            if (targetL > maxL) targetL = maxL;
            if (Math.abs(targetL - localL) > 0.05) {
              const [nr, ng, nb] = labToRgb(targetL, localA, localB);
              img.r[i] = nr;
              img.g[i] = ng;
              img.b[i] = nb;
            }
          }
        }
        return img;
      };

      const flatImg = await loadRawOrKey(inputs.flat);
      const faceSrc = await loadRawOrKey(inputs.face);
      const hairSrc = inputs.hair ? await loadRawOrKey(inputs.hair) : null;
      const backSrc = inputs.back ? await loadRawOrKey(inputs.back) : null;
      const frontExtraSrc = inputs.frontExtra ? await loadRawOrKey(inputs.frontExtra) : null;
      const backExtraSrc = inputs.backExtra ? await loadRawOrKey(inputs.backExtra) : null;

      const outputs = {};
      let chinOutlineRemoved = false;
      let foreheadMarkPreservedRatio = null;
      let maxHairL = 0;

      // Face
      if (cfg.styleMode === 'lineless-mochi') {
        const fRes = buildSpotlessFace(flatImg, faceSrc, hairSrc, cfg);
        outputs['face.png'] = fRes.url;
        chinOutlineRemoved = fRes.chinOutlineRemoved;
        foreheadMarkPreservedRatio = fRes.foreheadMarkPreservedRatio;
      } else {
        cleanIslands(faceSrc, 140, 0.2);
        outputs['face.png'] = encodeLayer(faceSrc, { rimPx: 3 }).url;
      }

      // Hair
      if (hairSrc) {
        cleanIslands(hairSrc, 140, 0.04);
        if (cfg.styleMode === 'lineless-mochi') {
          unifyHairFinish(hairSrc, cfg.hairOpts || {});
        }
        const hEnc = encodeLayer(hairSrc, { rimPx: 3 });
        outputs['hair.png'] = hEnc.url;
        for (let i = 0; i < hairSrc.w * hairSrc.h; i++) {
          const k = i * 4;
          if (hEnc.data[k + 3] < 128) continue;
          const [lVal] = lab(hEnc.data[k], hEnc.data[k + 1], hEnc.data[k + 2]);
          if (lVal > maxHairL) maxHairL = lVal;
        }
        maxHairL = +maxHairL.toFixed(2);
      }

      // Back
      if (backSrc) {
        cleanIslands(backSrc, 140, 0.2);
        if (cfg.styleMode === 'lineless-mochi' && cfg.hairOpts?.sheenBack !== false) {
          unifyHairFinish(backSrc, {
            ...(cfg.hairOpts || {}),
            boostL: (cfg.hairOpts?.boostL ?? 14) * 0.5,
          });
        }
        outputs['back.png'] = encodeLayer(backSrc, { rimPx: 3 }).url;
      }

      // Optional extras (preserve translucent interiors e.g. veils/halos!)
      if (frontExtraSrc) {
        cleanIslands(frontExtraSrc, 64, 0.08);
        const keepTrans = hasTranslucentInterior(frontExtraSrc);
        outputs['frontExtra.png'] = encodeLayer(frontExtraSrc, {
          rimPx: 3,
          preserveTranslucentInterior: keepTrans,
        }).url;
      }
      if (backExtraSrc) {
        cleanIslands(backExtraSrc, 64, 0.08);
        const keepTrans = hasTranslucentInterior(backExtraSrc);
        outputs['backExtra.png'] = encodeLayer(backExtraSrc, {
          rimPx: 3,
          preserveTranslucentInterior: keepTrans,
        }).url;
      }

      return {
        outputs,
        metrics: {
          chinOutlineRemoved,
          foreheadMarkPreservedRatio,
          maxHairL,
        },
      };
    })()`);
  });

  mkdirSync(dstDir, { recursive: true });
  const writtenLayers = [];
  for (const [fileName, dataUrl] of Object.entries(result.outputs)) {
    if (fileName === 'flat.png') continue; // safety guard: flat.png is strictly immutable
    saveDataUrl(join(dstDir, fileName), dataUrl);
    writtenLayers.push(fileName);
  }

  return {
    writtenLayers,
    metrics: result.metrics,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [charId, workDir, outDir] = process.argv.slice(2);
  if (!charId) {
    console.error('usage: node tools/character-pipeline/refine-pack.mjs <charId> [workDir] [outDir]');
    process.exit(1);
  }
  const res = await refineCharacterLayers({ charId, workDir, outDir });
  console.log(JSON.stringify(res, null, 2));
}
