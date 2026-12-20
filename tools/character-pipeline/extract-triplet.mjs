import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getCharacter } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../lib/chrome-cdp.mjs';
import { refineCharacterLayers } from './refine-pack.mjs';

const PIPELINE_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_WORK_ROOT = join(PIPELINE_DIR, 'work');

function parseHexRgb(hex, fallback = [128, 128, 128]) {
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
 * Deterministic 6-layer extractor operating on a registered triplet
 * `(flat.png, raw_noextra.png, raw_nobangs.png)` inside `workDir`.
 *
 * 1. Registers `raw_noextra` and `raw_nobangs` onto `flat.png` by eye-pair centroid
 *    before diffing (eliminates any 1-3px AI shift).
 * 2. Border-connected flood-fill keying (`floodFillKey`) for solid backdrop.
 * 3. Local min-dE chamfer diffing suppresses 1-2px redraw outline jitter while
 *    keeping enclosed background holes (halos, crowns, ribbon loops) transparent.
 * 4. Extracts `face.png`, `back.png` (healed where accessories sat in `raw_nobangs`,
 *    interior behind face filled with `palette.hairShadow`, chin bottom strictly clear),
 *    `hair.png` (diff `raw_noextra` vs `raw_nobangs` + crown dome union),
 *    `frontExtra.png`, and optional `backExtra.png`.
 * 5. Calls `refineCharacterLayers` (lineless-mochi style, chin outline stripped,
 *    forehead mark preserved, luminance-clamped hair, 3px `edtBleed`).
 * NEVER modifies `flat.png`.
 */
export async function extractTripletLayers({
  charId,
  workDir,
  outDir,
  extraSplit = null,
  extraForcePredicate = null,
  extraOpts = {},
  backOpts = {},
  hairOpts = {},
  hasForeheadMark = false,
  foreheadMarkBounds = null,
  healBackFromNoExtra = true,
  crownUnion = true,
  hairMode = 'diff',
  hairIncludePredicate = null,
  forceHairSolidPredicate = null,
  hairExcludePredicate = null,
  bangsCoverEyes = false,
  refine = true,
}) {
  const spec = getCharacter(charId);
  const srcDir = resolve(workDir || join(DEFAULT_WORK_ROOT, spec.id));
  const dstDir = resolve(outDir || srcDir);
  if (!existsSync(srcDir)) {
    throw new Error(`workDir does not exist: "${srcDir}"`);
  }

  const flatPath = join(srcDir, 'flat.png');
  const noExtraPath = join(srcDir, 'raw_noextra.png');
  const noBangsPath = join(srcDir, 'raw_nobangs.png');
  for (const [label, p] of [
    ['flat.png', flatPath],
    ['raw_noextra.png', noExtraPath],
    ['raw_nobangs.png', noBangsPath],
  ]) {
    if (!existsSync(p)) {
      throw new Error(`Missing required triplet input "${label}" in "${srcDir}"`);
    }
  }

  const inputs = {
    flat: pngFileToDataUrl(flatPath),
    noExtra: pngFileToDataUrl(noExtraPath),
    noBangs: pngFileToDataUrl(noBangsPath),
  };

  const config = {
    charId: spec.id,
    skin: parseHexRgb(spec.palette?.skin, [253, 246, 240]),
    hairShadow: parseHexRgb(spec.palette?.hairShadow, [90, 90, 110]),
    hairPrimary: parseHexRgb(spec.palette?.hairPrimary, [120, 120, 140]),
    eyeColor: parseHexRgb(spec.palette?.eyes, [52, 99, 194]),
    extraSplitSrc: typeof extraSplit === 'function' ? extraSplit.toString() : null,
    extraForceSrc: typeof extraForcePredicate === 'function' ? extraForcePredicate.toString() : null,
    hairMode,
    hairIncludeSrc: typeof hairIncludePredicate === 'function' ? hairIncludePredicate.toString() : null,
    forceHairSolidSrc: typeof forceHairSolidPredicate === 'function' ? forceHairSolidPredicate.toString() : null,
    hairExcludeSrc: typeof hairExcludePredicate === 'function' ? hairExcludePredicate.toString() : null,
    extraOpts: {
      diffDe: extraOpts.diffDe ?? 15,
      chamferRadius: extraOpts.chamferRadius ?? 2,
      minCompArea: extraOpts.minCompArea ?? 90,
      hasBackExtra: Boolean(extraOpts.hasBackExtra),
      roi: extraOpts.roi || null,
      allowDirectDiffRoi: extraOpts.allowDirectDiffRoi || null,
      directDiffDe: extraOpts.directDiffDe ?? 14,
      keepSkinDiff: Boolean(extraOpts.keepSkinDiff),
      eraseFromNoExtraMask: Boolean(extraOpts.eraseFromNoExtraMask),
      erodeClean: extraOpts.erodeClean ?? 0,
      dilateRecover: extraOpts.dilateRecover ?? 0,
      bgMatchTol: extraOpts.bgMatchTol ?? 18,
      fillHoles: Boolean(extraOpts.fillHoles),
      closeBackExtraRadius: extraOpts.closeBackExtraRadius ?? 0,
    },
    backOpts: {
      punchBgPockets: Boolean(backOpts.punchBgPockets),
      pocketBgTol: backOpts.pocketBgTol ?? 22,
      pocketMaxChroma: backOpts.pocketMaxChroma ?? 15,
      pocketMinArea: backOpts.pocketMinArea ?? 80,
    },
    hairOpts: {
      diffDe: hairOpts.diffDe ?? 14,
      lowerDiffDe: hairOpts.lowerDiffDe ?? 11,
      crownY: hairOpts.crownY ?? 470,
      crownArch: hairOpts.crownArch ?? 0,
      lowerOpenRadius: hairOpts.lowerOpenRadius ?? 0,
      skinDe: hairOpts.skinDe ?? 6,
      chamferRadius: hairOpts.chamferRadius ?? 2,
      minCompArea: hairOpts.minCompArea ?? 110,
      closeRadius: hairOpts.closeRadius ?? 3,
      crownExtraPad: hairOpts.crownExtraPad ?? 0,
      crownTopY: hairOpts.crownTopY ?? null,
    },
    hasForeheadMark,
    foreheadMarkBounds,
    healBackFromNoExtra,
    crownUnion,
    bangsCoverEyes: Boolean(bangsCoverEyes),
  };

  let extracted = null;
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

    extracted = await evaluate(`(async () => {
      const inputs = ${JSON.stringify(inputs)};
      const cfg = ${JSON.stringify(config)};
      const L = window.AvatarMaker._lib;
      const {
        edt, mapMask, dilate, erode, open, close, blur, label, fillHoles,
        labPlanes, lab, dE, bbox, canvas, clamp01, smoothstep,
      } = L;

      const extraSplitFn = cfg.extraSplitSrc ? (0, eval)('(' + cfg.extraSplitSrc + ')') : null;
      const extraForceFn = cfg.extraForceSrc ? (0, eval)('(' + cfg.extraForceSrc + ')') : null;
      const hairIncludeFn = cfg.hairIncludeSrc ? (0, eval)('(' + cfg.hairIncludeSrc + ')') : null;
      const forceHairSolidFn = cfg.forceHairSolidSrc ? (0, eval)('(' + cfg.forceHairSolidSrc + ')') : null;
      const hairExcludeFn = cfg.hairExcludeSrc ? (0, eval)('(' + cfg.hairExcludeSrc + ')') : null;

      const loadImage = async (dataUrl) => {
        const im = new Image();
        im.src = dataUrl;
        await im.decode();
        const w = 1024, h = 1024;
        const cv = canvas(w, h);
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(im, 0, 0, w, h);
        return cx.getImageData(0, 0, w, h);
      };

      const borderBgInfo = (id) => {
        const { width: w, height: h, data: d } = id;
        const med = (arr) => {
          const s = Float64Array.from(arr).sort();
          return s.length ? s[s.length >> 1] : 134;
        };
        const rs = [], gs = [], bs = [];
        const add = (idx) => { rs.push(d[idx * 4]); gs.push(d[idx * 4 + 1]); bs.push(d[idx * 4 + 2]); };
        for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x); }
        for (let y = 1; y < h - 1; y++) { add(y * w); add(y * w + w - 1); }
        const bg = [med(rs), med(gs), med(bs)];
        const dists = [];
        for (let i = 0; i < rs.length; i++) dists.push(Math.hypot(rs[i] - bg[0], gs[i] - bg[1], bs[i] - bg[2]));
        dists.sort((a, b) => a - b);
        const p98 = dists[Math.floor(dists.length * 0.98)] || 0;
        const tol = Math.min(28, Math.max(12, p98 + 10));
        return { bg, tol };
      };

      const floodFillKey = (id, forcedBg = null) => {
        const { width: w, height: h, data: d } = id;
        const n = w * h;
        const { bg, tol } = forcedBg || borderBgInfo(id);
        const matchBg = (i) =>
          d[i * 4 + 3] < 128 ||
          Math.hypot(d[i * 4] - bg[0], d[i * 4 + 1] - bg[1], d[i * 4 + 2] - bg[2]) <= tol;

        const isBg = new Uint8Array(n);
        const q = new Int32Array(n);
        let qh = 0, qt = 0;
        const push = (i) => { if (!isBg[i] && matchBg(i)) { isBg[i] = 1; q[qt++] = i; } };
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
        const img = {
          w, h, bg, tol,
          r: new Float32Array(n),
          g: new Float32Array(n),
          b: new Float32Array(n),
          a: new Float32Array(n),
        };
        for (let i = 0; i < n; i++) {
          const k = i * 4;
          img.r[i] = d[k];
          img.g[i] = d[k + 1];
          img.b[i] = d[k + 2];
          img.a[i] = isBg[i] ? 0 : d[k + 3] / 255;
        }
        return img;
      };

      const findEyePairCentroid = (id) => {
        const w = id.width, h = id.height, d = id.data;
        const skinLab = lab(cfg.skin[0], cfg.skin[1], cfg.skin[2]);
        const n = w * h;
        const mask = new Uint8Array(n);
        // Restrict strictly to inner chibi face eye band so hair/accessories never pollute centroid
        for (let y = 470; y < 700; y++) {
          for (let x = 280; x < 744; x++) {
            const i = y * w + x;
            const k = i * 4;
            const [pl, pa, pb] = lab(d[k], d[k + 1], d[k + 2]);
            const de = Math.hypot(pl - skinLab[0], pa - skinLab[1], pb - skinLab[2]);
            if (de > 24 && pl < skinLab[0] - 18) mask[i] = 1;
          }
        }
        const opened = open(mask, w, h, 2);
        const { comps } = label(opened, w, h);
        const cands = comps.filter((c) => {
          const cw = c.x1 - c.x0 + 1;
          const ch = c.y1 - c.y0 + 1;
          return c.area > 500 && c.area < 16000 && ch >= 1.15 * cw && c.area / (cw * ch) > 0.55;
        });
        let best = null;
        for (let i = 0; i < cands.length; i++) {
          for (let j = i + 1; j < cands.length; j++) {
            const [p, q] = cands[i].cx < cands[j].cx ? [cands[i], cands[j]] : [cands[j], cands[i]];
            if (Math.max(p.area, q.area) / Math.min(p.area, q.area) > 1.8) continue;
            if (Math.abs(p.cy - q.cy) > 18) continue;
            const span = q.cx - p.cx;
            if (span < 120 || span > 360) continue;
            const midX = (p.cx + q.cx) / 2;
            if (Math.abs(midX - 512) > 90) continue;
            const score = p.area + q.area - Math.abs(p.cy - q.cy) * 20;
            if (!best || score > best.score) best = { score, pair: [p, q] };
          }
        }
        if (!best) return null;
        const [p, q] = best.pair;
        return {
          cx: (p.cx + q.cx) / 2,
          cy: (p.cy + q.cy) / 2,
          left: p,
          right: q,
        };
      };

      const shiftImageData = (id, dx, dy, bg) => {
        const w = id.width, h = id.height;
        const idx = Math.round(dx);
        const idy = Math.round(dy);
        if (idx === 0 && idy === 0) return id;
        const out = new ImageData(w, h);
        const src = id.data;
        const dst = out.data;
        for (let y = 0; y < h; y++) {
          const sy = y - idy;
          for (let x = 0; x < w; x++) {
            const sx = x - idx;
            const dk = (y * w + x) * 4;
            if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
              const sk = (sy * w + sx) * 4;
              dst[dk] = src[sk];
              dst[dk + 1] = src[sk + 1];
              dst[dk + 2] = src[sk + 2];
              dst[dk + 3] = src[sk + 3];
            } else {
              dst[dk] = bg[0];
              dst[dk + 1] = bg[1];
              dst[dk + 2] = bg[2];
              dst[dk + 3] = 255;
            }
          }
        }
        return out;
      };

      const rawFlatId = await loadImage(inputs.flat);
      const rawNoExtraId = await loadImage(inputs.noExtra);
      const rawNoBangsId = await loadImage(inputs.noBangs);
      const flatBgInfo = borderBgInfo(rawFlatId);

      // 1. Register raw_noextra and raw_nobangs onto flat via eye-pair centroid
      // When bangsCoverEyes is true, flat/raw_noextra bangs occlude the eyes so skip eye-centroid shift
      // and read authoritative eye coordinates directly from raw_nobangs.png.
      const eyesF = cfg.bangsCoverEyes ? null : findEyePairCentroid(rawFlatId);
      const eyesN0 = cfg.bangsCoverEyes ? null : findEyePairCentroid(rawNoExtraId);
      const eyesB0 = findEyePairCentroid(rawNoBangsId);

      const shiftN = !cfg.bangsCoverEyes && eyesF && eyesN0 ? [eyesF.cx - eyesN0.cx, eyesF.cy - eyesN0.cy] : [0, 0];
      const shiftB = !cfg.bangsCoverEyes && eyesF && eyesB0 ? [eyesF.cx - eyesB0.cx, eyesF.cy - eyesB0.cy] : [0, 0];
      const clampedShiftN = [
        Math.abs(shiftN[0]) <= 12 ? shiftN[0] : 0,
        Math.abs(shiftN[1]) <= 12 ? shiftN[1] : 0,
      ];
      const clampedShiftB = [
        Math.abs(shiftB[0]) <= 12 ? shiftB[0] : 0,
        Math.abs(shiftB[1]) <= 12 ? shiftB[1] : 0,
      ];

      const noExtraId = shiftImageData(rawNoExtraId, clampedShiftN[0], clampedShiftN[1], flatBgInfo.bg);
      const noBangsId = shiftImageData(rawNoBangsId, clampedShiftB[0], clampedShiftB[1], flatBgInfo.bg);
      const flatId = rawFlatId;

      const W = 1024, H = 1024, N = W * H;

      // 2. Border-connected flood-fill keying
      const F = floodFillKey(flatId, flatBgInfo);
      const NX = floodFillKey(noExtraId, borderBgInfo(noExtraId));
      const NB = floodFillKey(noBangsId, borderBgInfo(noBangsId));
      const PF = labPlanes(F);
      const PNX = labPlanes(NX);
      const PNB = labPlanes(NB);
      const skinLab = lab(cfg.skin[0], cfg.skin[1], cfg.skin[2]);
      const bgLab = lab(flatBgInfo.bg[0], flatBgInfo.bg[1], flatBgInfo.bg[2]);

      const pxDe = (PA, PB, i, j) =>
        Math.hypot(PA.L[i] - PB.L[j], PA.A[i] - PB.A[j], PA.B[i] - PB.B[j]);

      const localMinDe = (PA, PB, x, y, r) => {
        const i = y * W + x;
        let best = 1e9;
        const y0 = Math.max(0, y - r), y1 = Math.min(H - 1, y + r);
        const x0 = Math.max(0, x - r), x1 = Math.min(W - 1, x + r);
        for (let yy = y0; yy <= y1; yy++) {
          const ro = yy * W;
          for (let xx = x0; xx <= x1; xx++) {
            const j = ro + xx;
            const d = pxDe(PA, PB, i, j);
            if (d < best) best = d;
          }
        }
        return best;
      };

      const localMinDeFgOnly = (PA, PB, Bimg, x, y, r) => {
        const i = y * W + x;
        let best = 1e9;
        const y0 = Math.max(0, y - r), y1 = Math.min(H - 1, y + r);
        const x0 = Math.max(0, x - r), x1 = Math.min(W - 1, x + r);
        for (let yy = y0; yy <= y1; yy++) {
          const ro = yy * W;
          for (let xx = x0; xx <= x1; xx++) {
            const j = ro + xx;
            if (Bimg.a[j] < 0.5) continue;
            const d = pxDe(PA, PB, i, j);
            if (d < best) best = d;
          }
        }
        return best;
      };

      const inRect = (rect, x, y) =>
        rect && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;

      const copyPx = (dst, src, i, alpha = 1) => {
        dst.r[i] = src.r[i];
        dst.g[i] = src.g[i];
        dst.b[i] = src.b[i];
        dst.a[i] = alpha;
      };

      const blankImg = () => ({
        w: W, h: H, bg: null,
        r: new Float32Array(N),
        g: new Float32Array(N),
        b: new Float32Array(N),
        a: new Float32Array(N),
      });

      const encodePng = (img, bleedRimPx = 0) => {
        if (bleedRimPx > 0) L.edtBleed(img, { rimPx: bleedRimPx });
        const cv = canvas(W, H);
        const id = new ImageData(W, H);
        for (let i = 0; i < N; i++) {
          const a = img.a[i];
          if (a <= 0.002) continue;
          const k = i * 4;
          id.data[k] = Math.max(0, Math.min(255, Math.round(img.r[i])));
          id.data[k + 1] = Math.max(0, Math.min(255, Math.round(img.g[i])));
          id.data[k + 2] = Math.max(0, Math.min(255, Math.round(img.b[i])));
          id.data[k + 3] = Math.max(0, Math.min(255, Math.round(clamp01(a) * 255)));
        }
        cv.getContext('2d').putImageData(id, 0, 0);
        return cv.toDataURL('image/png');
      };

      // ── Step A: Detect plump mochi face mask (minus ears!) from raw_nobangs ──
      const eyesInfo = cfg.bangsCoverEyes ? (findEyePairCentroid(noBangsId) || eyesF) : (eyesF || findEyePairCentroid(noBangsId));
      const eyeMidX = eyesInfo ? eyesInfo.cx : 512;
      const eyeMidY = eyesInfo ? eyesInfo.cy : 592;
      const eyeSpan = eyesInfo ? (eyesInfo.right.cx - eyesInfo.left.cx) : 220;
      const eyeTopY = eyesInfo ? Math.min(eyesInfo.left.y0, eyesInfo.right.y0) : 540;
      const eyeBotY = eyesInfo ? Math.max(eyesInfo.left.y1, eyesInfo.right.y1) : 645;

      // Sample real skin color right below nose bridge between eyes in raw_nobangs
      let sr = 0, sg = 0, sb = 0, sc = 0;
      for (let y = Math.round(eyeBotY - 10); y <= Math.round(eyeBotY + 35); y++) {
        for (let x = Math.round(eyeMidX - 45); x <= Math.round(eyeMidX + 45); x++) {
          const i = y * W + x;
          if (NB.a[i] > 0.5) {
            sr += NB.r[i]; sg += NB.g[i]; sb += NB.b[i]; sc++;
          }
        }
      }
      const sampledSkin = sc > 50 ? [sr / sc, sg / sc, sb / sc] : cfg.skin;
      const sampledSkinLab = lab(sampledSkin[0], sampledSkin[1], sampledSkin[2]);

      // Skin + blush + eye-interior candidates inside central head region of raw_nobangs
      const skinSeed = new Uint8Array(N);
      for (let y = 180; y < 860; y++) {
        for (let x = 220; x < 804; x++) {
          const i = y * W + x;
          if (NB.a[i] < 0.5) continue;
          const dS = dE(PNB, i, sampledSkinLab);
          const isSkin = dS < 13.5 && PNB.L[i] > 84;
          const isBlush =
            y > eyeBotY - 30 && y < eyeBotY + 95 &&
            PNB.L[i] > 80 && dS < 24 &&
            NB.r[i] > NB.g[i] + 10 && NB.r[i] > NB.b[i] + 8;
          if (isSkin || isBlush) skinSeed[i] = 1;
        }
      }

      // Flood-fill ONLY the connected central face oval starting from nose bridge between eyes!
      const faceSeedX = Math.round(eyeMidX);
      const faceSeedY = Math.round(eyeMidY);
      const faceConn = new Uint8Array(N);
      {
        const fq = new Int32Array(N);
        let qh = 0, qt = 0;
        // Include eyes inside seed flood barrier only by filling holes AFTER flood
        const startSeed = (sx, sy) => {
          for (let dy = -12; dy <= 12; dy++) {
            for (let dx = -12; dx <= 12; dx++) {
              const x = sx + dx, y = sy + dy;
              if (x < 0 || y < 0 || x >= W || y >= H) continue;
              const i = y * W + x;
              if (!faceConn[i] && skinSeed[i]) { faceConn[i] = 1; fq[qt++] = i; }
            }
          }
        };
        startSeed(faceSeedX, faceSeedY);
        startSeed(faceSeedX, Math.round(eyeBotY + 25));
        while (qh < qt) {
          const p = fq[qh++];
          const px = p % W;
          if (px > 0 && !faceConn[p - 1] && skinSeed[p - 1]) { faceConn[p - 1] = 1; fq[qt++] = p - 1; }
          if (px < W - 1 && !faceConn[p + 1] && skinSeed[p + 1]) { faceConn[p + 1] = 1; fq[qt++] = p + 1; }
          if (p >= W && !faceConn[p - W] && skinSeed[p - W]) { faceConn[p - W] = 1; fq[qt++] = p - W; }
          if (p < N - W && !faceConn[p + W] && skinSeed[p + W]) { faceConn[p + W] = 1; fq[qt++] = p + W; }
        }
      }

      // Fill interior eyes & blush spots, then shear off pointed elf / rounded ears flush with plump cheek oval
      let faceRawMask = fillHoles(close(faceConn, W, H, 5), W, H);
      const earShear = open(faceRawMask, W, H, 24);
      const { lab: flb, comps: fcomps } = label(earShear, W, H);
      let faceCoreMask = earShear;
      if (fcomps.length) {
        const mainF = fcomps.reduce((a, b) => (b.area > a.area ? b : a));
        faceCoreMask = mapMask(N, (i) => flb[i] === mainF.id);
      }
      // Re-expand slightly to hug exact outer chin/forehead contour without picking up ear bases
      const faceMask = fillHoles(dilate(faceCoreMask, W, H, 1), W, H);
      const fb = bbox(faceMask, W, H);
      const faceMaskStrict = mapMask(N, (i) => faceMask[i] && NB.a[i] > 0.25);

      // ── Step B: Dynamically locate forehead mark (Cartethyia) from raw_noextra ──
      let foreheadMarkRect = null;
      const markImgMask = new Uint8Array(N);
      if (cfg.hasForeheadMark) {
        const bx0 = cfg.foreheadMarkBounds ? cfg.foreheadMarkBounds.x : Math.max(0, Math.round(eyeMidX - 42));
        const by0 = cfg.foreheadMarkBounds ? cfg.foreheadMarkBounds.y : Math.max(0, Math.round(eyeTopY - 175));
        const bx1 = cfg.foreheadMarkBounds ? bx0 + cfg.foreheadMarkBounds.w : Math.min(W, Math.round(eyeMidX + 42));
        const by1 = cfg.foreheadMarkBounds ? by0 + cfg.foreheadMarkBounds.h : Math.min(H, Math.round(eyeTopY - 12));
        let mx0 = W, my0 = H, mx1 = 0, my1 = 0, mcnt = 0;
        for (let y = by0; y < by1; y++) {
          for (let x = bx0; x < bx1; x++) {
            const i = y * W + x;
            if (!faceMask[i] || NX.a[i] < 0.5) continue;
            // Exclude bright warm golden/blonde bangs on the sides: star mark is dark & low chroma!
            const [pl, pa, pb] = [PNX.L[i], PNX.A[i], PNX.B[i]];
            const chroma = Math.hypot(pa, pb);
            const deFromSkin = dE(PNX, i, sampledSkinLab);
            if (deFromSkin > 18 && pl < 62 && chroma < 24) {
              markImgMask[i] = 1;
              if (x < mx0) mx0 = x;
              if (x > mx1) mx1 = x;
              if (y < my0) my0 = y;
              if (y > my1) my1 = y;
              mcnt++;
            }
          }
        }
        if (mcnt > 12) {
          // Keep components tightly near center X
          const { lab: mlb, comps: mcomps } = label(dilate(markImgMask, W, H, 1), W, H);
          const keepIds = new Set(
            mcomps.filter((c) => Math.abs(c.cx - eyeMidX) < 22 && c.area >= 4).map((c) => c.id)
          );
          let kx0 = W, ky0 = H, kx1 = 0, ky1 = 0, kcnt = 0;
          for (let i = 0; i < N; i++) {
            if (!markImgMask[i]) continue;
            if (!keepIds.has(mlb[i])) { markImgMask[i] = 0; continue; }
            const x = i % W, y = (i / W) | 0;
            if (x < kx0) kx0 = x;
            if (x > kx1) kx1 = x;
            if (y < ky0) ky0 = y;
            if (y > ky1) ky1 = y;
            kcnt++;
          }
          if (kcnt > 12) {
            foreheadMarkRect = {
              x: Math.max(0, kx0 - 4),
              y: Math.max(0, ky0 - 4),
              w: Math.min(W, kx1 - kx0 + 9),
              h: Math.min(H, ky1 - ky0 + 9),
            };
          }
        }
      }

      // ── Step C: Build raw face.png (plump oval + preserved forehead mark) ──
      const faceImg = blankImg();
      for (let i = 0; i < N; i++) {
        if (!faceMaskStrict[i]) continue;
        if (markImgMask[i]) {
          copyPx(faceImg, NX, i, 1);
        } else {
          copyPx(faceImg, NB, i, NB.a[i]);
        }
      }

      // ── Step D: Diff flat vs raw_noextra -> frontExtra & optional backExtra ──
      const eo = cfg.extraOpts;
      const rawExtraMask = new Uint8Array(N);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          if (eo.roi && !inRect(eo.roi, x, y)) continue;
          if (F.a[i] < 0.25) continue;

          if (extraForceFn && extraForceFn({
            x, y, r: F.r[i], g: F.g[i], b: F.b[i],
            L: PF.L[i], A: PF.A[i], B: PF.B[i],
            nxAlpha: NX.a[i],
          })) {
            rawExtraMask[i] = 1;
            continue;
          }

          // Skip pure backdrop color even if enclosed inside a loop (halo/crown/ribbon)
          const bgDist = Math.hypot(F.r[i] - flatBgInfo.bg[0], F.g[i] - flatBgInfo.bg[1], F.b[i] - flatBgInfo.bg[2]);
          if (bgDist <= Math.max(flatBgInfo.tol, eo.bgMatchTol)) continue;

          // Pure added silhouette over transparent background in raw_noextra
          if (NX.a[i] < 0.25) {
            rawExtraMask[i] = 1;
            continue;
          }

          // Inside foreground of raw_noextra: chamfer diff suppresses 1-2px redraw wobble
          const useDirect = eo.allowDirectDiffRoi && inRect(eo.allowDirectDiffRoi, x, y);
          const diff = useDirect
            ? pxDe(PF, PNX, i, i)
            : localMinDeFgOnly(PF, PNX, NX, x, y, eo.chamferRadius);
          const thr = useDirect ? eo.directDiffDe : eo.diffDe;
          if (diff > thr) {
            // Never pull unchanged skin/eyes onto extra unless explicitly requested
            if (!eo.keepSkinDiff && faceMask[i] && dE(PF, i, sampledSkinLab) < 12) continue;
            rawExtraMask[i] = 1;
          }
        }
      }

      let cleanExtraMask = rawExtraMask;
      // Preserve sharp thin structures while removing isolated 1-3px redraw speckles
      if (eo.erodeClean > 0) cleanExtraMask = open(cleanExtraMask, W, H, eo.erodeClean);
      else cleanExtraMask = open(cleanExtraMask, W, H, 1);

      // Re-grow slight AA edge pixels that touch the clean core and genuinely differ from noExtra
      const growNear = dilate(cleanExtraMask, W, H, Math.max(2, eo.dilateRecover));
      cleanExtraMask = mapMask(N, (i) => {
        if (cleanExtraMask[i]) return true;
        if (!growNear[i] || F.a[i] < 0.2) return false;
        const bgDist = Math.hypot(F.r[i] - flatBgInfo.bg[0], F.g[i] - flatBgInfo.bg[1], F.b[i] - flatBgInfo.bg[2]);
        if (bgDist <= flatBgInfo.tol) return false;
        if (NX.a[i] < 0.25) return true;
        return pxDe(PF, PNX, i, i) > eo.diffDe * 0.72;
      });

      const { lab: elb, comps: ecomps } = label(cleanExtraMask, W, H);
      const keepExtraIds = new Set();
      const compMetaById = new Map();
      for (const c of ecomps) {
        if (c.area >= eo.minCompArea) {
          keepExtraIds.add(c.id);
          compMetaById.set(c.id, c);
        }
      }
      cleanExtraMask = mapMask(N, (i) => keepExtraIds.has(elb[i]));

      const frontExtraImg = blankImg();
      const backExtraImg = blankImg();
      let frontExtraCount = 0;
      let backExtraCount = 0;
      const frontExtraMask = new Uint8Array(N);
      const backExtraMask = new Uint8Array(N);

      for (let i = 0; i < N; i++) {
        if (!cleanExtraMask[i]) continue;
        const x = i % W, y = (i / W) | 0;
        const cid = elb[i];
        const comp = compMetaById.get(cid);
        const r = F.r[i], g = F.g[i], b = F.b[i];
        const flatL = PF.L[i], flatA = PF.A[i], flatB = PF.B[i];
        const chroma = Math.hypot(flatA, flatB);
        let target = 'frontExtra';
        if (extraSplitFn) {
          target = extraSplitFn({
            x, y, r, g, b, flatL, flatA, flatB, chroma,
            w: W, h: H,
            compId: cid,
            compCx: comp?.cx ?? x,
            compCy: comp?.cy ?? y,
            compArea: comp?.area ?? 0,
            compY0: comp?.y0 ?? y,
            compY1: comp?.y1 ?? y,
            compX0: comp?.x0 ?? x,
            compX1: comp?.x1 ?? x,
          });
        }
        if (target === 'backExtra') {
          copyPx(backExtraImg, F, i, F.a[i]);
          backExtraMask[i] = 1;
          backExtraCount++;
        } else if (target === 'frontExtra') {
          copyPx(frontExtraImg, F, i, F.a[i]);
          frontExtraMask[i] = 1;
          frontExtraCount++;
        }
      }

      // Optionally fill enclosed interior holes on frontExtra ONLY (never fill openwork backExtra ornaments like hairpins/halos!)
      if (eo.fillHoles && frontExtraCount > 0) {
        const filledFront = fillHoles(frontExtraMask, W, H);
        for (let i = 0; i < N; i++) {
          if (filledFront[i] && !frontExtraMask[i] && F.a[i] >= 0.25) {
            copyPx(frontExtraImg, F, i, F.a[i]);
            frontExtraMask[i] = 1;
            frontExtraCount++;
          }
        }
      }

      // Optionally bridge narrow foreground-hair cutouts (e.g. ahoge/tuft crossing behind a beret) on backExtra
      if (eo.closeBackExtraRadius > 0 && backExtraCount > 0) {
        const closedBE = close(backExtraMask, W, H, eo.closeBackExtraRadius);
        const validBE = mapMask(N, (i) => backExtraMask[i] && backExtraImg.a[i] > 0.85);
        const { near: nearBE } = edt(validBE, W, H);
        for (let i = 0; i < N; i++) {
          if (closedBE[i] && !backExtraMask[i]) {
            const ni = nearBE[i];
            backExtraImg.r[i] = backExtraImg.r[ni];
            backExtraImg.g[i] = backExtraImg.g[ni];
            backExtraImg.b[i] = backExtraImg.b[ni];
            backExtraImg.a[i] = 1;
            backExtraMask[i] = 1;
            backExtraCount++;
          }
        }
      }

      // ── Step E: Build raw back.png from raw_nobangs (minus accessories, healed cleanly) ──
      const backImg = blankImg();
      const allExtraMask = mapMask(N, (i) => frontExtraMask[i] || backExtraMask[i]);
      const extraHealZone = cfg.healBackFromNoExtra ? dilate(allExtraMask, W, H, 3) : new Uint8Array(N);

      // Copy surviving raw_nobangs foreground, healing pixels where accessories were present in raw_nobangs
      for (let i = 0; i < N; i++) {
        if (extraHealZone[i]) {
          // If raw_noextra reveals clean non-face hair where raw_nobangs had an accessory, use it!
          if (NX.a[i] > 0.35 && !faceMask[i]) {
            copyPx(backImg, NX, i, NX.a[i]);
          } else if (NB.a[i] > 0.35 && !allExtraMask[i]) {
            copyPx(backImg, NB, i, NB.a[i]);
          }
          continue;
        }
        if (NB.a[i] > 0.2) {
          copyPx(backImg, NB, i, NB.a[i]);
        }
      }

      // Paint interior behind face with palette.hairShadow, keeping chin bottom strictly clear!
      const hs = cfg.hairShadow;
      const chinGuardY = fb.y1 - 6;
      const backInterior = erode(faceMask, W, H, 2);
      for (let y = fb.y0; y <= fb.y1; y++) {
        for (let x = fb.x0; x <= fb.x1; x++) {
          const i = y * W + x;
          if (!backInterior[i]) continue;
          if (y >= chinGuardY) {
            backImg.a[i] = 0;
            continue;
          }
          backImg.r[i] = hs[0];
          backImg.g[i] = hs[1];
          backImg.b[i] = hs[2];
          backImg.a[i] = 1;
        }
      }

      // Strictly clear any stray dark bowl/pixels directly below center chin bottom in back.png
      const chinCenterHalfW = Math.round((fb.w || 360) * 0.24);
      for (let y = fb.y1; y < H; y++) {
        for (let x = Math.max(0, Math.round(eyeMidX - chinCenterHalfW)); x <= Math.min(W - 1, Math.round(eyeMidX + chinCenterHalfW)); x++) {
          const i = y * W + x;
          // Only clear pixels close directly beneath the chin (within 40px below chin) if faint residue,
          // wait: never chop actual far twintails — chinCenterHalfW stays strictly between twintails!
          if (y >= fb.y1 - 1) backImg.a[i] = 0;
        }
      }

      // Optionally punch out trapped neutral-grey backdrop pockets inside outer hair loops/coils/ribbons
      // strictly outside the central face-interior fill zone (so grey hairShadow fills stay intact!).
      if (cfg.backOpts?.punchBgPockets) {
        const bo = cfg.backOpts;
        const faceKeepZone = dilate(faceMask, W, H, 5);
        const nbBg = NB.bg || flatBgInfo.bg;
        const pocketCand = new Uint8Array(N);
        for (let i = 0; i < N; i++) {
          if (faceKeepZone[i] || backImg.a[i] < 0.2) continue;
          const r = backImg.r[i], g = backImg.g[i], b = backImg.b[i];
          const dist = Math.hypot(r - nbBg[0], g - nbBg[1], b - nbBg[2]);
          const rng = Math.max(r, g, b) - Math.min(r, g, b);
          if (dist <= bo.pocketBgTol && rng < bo.pocketMaxChroma) {
            pocketCand[i] = 1;
          }
        }
        const { lab: plb, comps: pcomps } = label(pocketCand, W, H);
        const pocketIds = new Set(pcomps.filter((c) => c.area >= bo.pocketMinArea).map((c) => c.id));
        if (pocketIds.size > 0) {
          const pocketCore = mapMask(N, (i) => pocketIds.has(plb[i]));
          // Include 2px matching-grey AA fringe around the punched pocket so zero grey halo remains
          const pocketRim = dilate(pocketCore, W, H, 2);
          for (let i = 0; i < N; i++) {
            if (faceKeepZone[i] || backImg.a[i] < 0.05) continue;
            if (pocketCore[i]) {
              backImg.a[i] = 0;
              continue;
            }
            if (pocketRim[i]) {
              const r = backImg.r[i], g = backImg.g[i], b = backImg.b[i];
              const dist = Math.hypot(r - nbBg[0], g - nbBg[1], b - nbBg[2]);
              const rng = Math.max(r, g, b) - Math.min(r, g, b);
              if (dist <= bo.pocketBgTol + 18 && rng < bo.pocketMaxChroma + 10) {
                backImg.a[i] = 0;
              }
            }
          }
        }
      }

      // Inpaint small holes inside back.png created when accessories overlapped raw_nobangs hair
      if (cfg.healBackFromNoExtra && (eo.hasBackExtra || extraHealZone.some(Boolean))) {
        const healedGap = mapMask(
          N,
          (i) => extraHealZone[i] && NB.a[i] > 0.35 && NX.a[i] > 0.35 && !faceMask[i] && backImg.a[i] < 0.2
        );
        if (healedGap.some(Boolean)) {
          const validBack = mapMask(N, (i) => backImg.a[i] > 0.7 && !faceMask[i]);
          const { near } = edt(validBack, W, H);
          for (let i = 0; i < N; i++) {
            if (!healedGap[i]) continue;
            const ni = near[i];
            backImg.r[i] = backImg.r[ni];
            backImg.g[i] = backImg.g[ni];
            backImg.b[i] = backImg.b[ni];
            backImg.a[i] = 1;
          }
        }
      }

      // ── Step F: Build raw hair.png (zero pinholes, real NB ear subtraction, smooth alpha feather) ──
      const ho = cfg.hairOpts;
      const rawHairAlpha = new Float32Array(N);
      const nxBg = NX.bg || flatBgInfo.bg;
      // Only suppress genuine neutral backdrop loops (strict #888888 match, never hair shadow lines!)
      const isNeutralLoopPx = (r, g, b) => {
        const bgDist = Math.hypot(r - nxBg[0], g - nxBg[1], b - nxBg[2]);
        const rgbRange = Math.max(r, g, b) - Math.min(r, g, b);
        return bgDist <= 9 && rgbRange < 6;
      };
      const rawNeutralLoop = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        if (NX.a[i] >= 0.25 && isNeutralLoopPx(NX.r[i], NX.g[i], NX.b[i])) {
          rawNeutralLoop[i] = 1;
        }
      }
      const neutralLoopMask = (() => {
        const { lab: nlb, comps: nc } = label(rawNeutralLoop, W, H);
        const keep = new Set(nc.filter((c) => c.area >= 40).map((c) => c.id));
        if (!keep.size) return new Uint8Array(N);
        return mapMask(N, (i) => keep.has(nlb[i]));
      })();

      // F1. Build exposedFaceMask by flood-filling from lower bare face + eyes INSIDE faceMask.
      // Because dark bang outlines seal off the forehead highlights, bright pale hair highlights
      // inside bangs (e.g. Cartethyia golden highlights, Si mint-white bangs) stay 100% opaque,
      // and raw_nobangs's forehead hairline arc never punches a 1px cut across bangs!
      const isEyeZoneAt = (x, y) =>
        Boolean(
          eyesInfo &&
          Math.abs(y - eyeMidY) < (eyeBotY - eyeTopY) * 0.72 &&
          (Math.abs(x - eyesInfo.left.cx) < (eyesInfo.left.x1 - eyesInfo.left.x0) * 0.78 ||
            Math.abs(x - eyesInfo.right.cx) < (eyesInfo.right.x1 - eyesInfo.right.x0) * 0.78)
        );

      const isFacePassable = (i) => {
        if (!faceMask[i]) return false;
        const x = i % W, y = (i / W) | 0;
        if (markImgMask[i]) return true;
        if (NX.a[i] < 0.25) return true;
        const deNB = NB.a[i] < 0.25 ? 999 : pxDe(PNX, PNB, i, i);
        if (!cfg.bangsCoverEyes && isEyeZoneAt(x, y) && deNB < 26) return true;
        // When bangs cover eyes, any bare warm skin peeking below the bangs (even over NB's eye pixels!) is exposed face
        if (cfg.bangsCoverEyes && dE(PNX, i, sampledSkinLab) < 11 && PNX.L[i] > 85 && NX.r[i] > NX.b[i] + 5) return true;
        if (deNB <= ho.diffDe) return true;
        // Allow warm exposed skin pixels closely matching NB even with minor blush shading variation
        const r = NX.r[i], g = NX.g[i], b = NX.b[i];
        const isWarmSkin = r > g + 6 && r > b + 8 && PNX.L[i] > 84;
        if (isWarmSkin && dE(PNX, i, sampledSkinLab) < ho.skinDe && deNB < 22) return true;
        return false;
      };

      const exposedFaceMask = new Uint8Array(N);
      {
        const fq = new Int32Array(N);
        let qh = 0, qt = 0;
        const seedAt = (sx, sy, rad) => {
          for (let dy = -rad; dy <= rad; dy++) {
            for (let dx = -rad; dx <= rad; dx++) {
              const x = Math.round(sx + dx), y = Math.round(sy + dy);
              if (x < 0 || y < 0 || x >= W || y >= H) continue;
              const i = y * W + x;
              if (!exposedFaceMask[i] && faceMask[i] && isFacePassable(i)) {
                exposedFaceMask[i] = 1;
                fq[qt++] = i;
              }
            }
          }
        };
        // Seed strictly from lower plump face (below bangs) + eye centers (skip eye seeds when bangs cover eyes!)
        seedAt(eyeMidX, eyeBotY + 34, 18);
        seedAt(eyeMidX, Math.min(fb.y1 - 24, eyeBotY + 70), 16);
        if (!cfg.bangsCoverEyes) {
          seedAt(eyeMidX, eyeMidY + 8, 12);
          if (eyesInfo) {
            seedAt(eyesInfo.left.cx, eyesInfo.left.cy, 8);
            seedAt(eyesInfo.right.cx, eyesInfo.right.cy, 8);
          }
        }
        // Also seed any lower cheek skin directly adjacent to eye bottoms
        const lowerSeedStartY = cfg.bangsCoverEyes ? Math.round(eyeBotY + 20) : Math.round(eyeBotY - 12);
        for (let y = lowerSeedStartY; y <= Math.min(fb.y1 - 12, Math.round(eyeBotY + 60)); y++) {
          for (let x = fb.x0 + 20; x <= fb.x1 - 20; x += 4) {
            const i = y * W + x;
            if (!exposedFaceMask[i] && faceMask[i] && isFacePassable(i)) {
              const deNB = NB.a[i] < 0.25 ? 999 : pxDe(PNX, PNB, i, i);
              if (deNB <= Math.max(ho.diffDe, 10)) {
                exposedFaceMask[i] = 1;
                fq[qt++] = i;
              }
            }
          }
        }
        while (qh < qt) {
          const p = fq[qh++];
          const px = p % W;
          if (px > 0 && !exposedFaceMask[p - 1] && isFacePassable(p - 1)) { exposedFaceMask[p - 1] = 1; fq[qt++] = p - 1; }
          if (px < W - 1 && !exposedFaceMask[p + 1] && isFacePassable(p + 1)) { exposedFaceMask[p + 1] = 1; fq[qt++] = p + 1; }
          if (p >= W && !exposedFaceMask[p - W] && isFacePassable(p - W)) { exposedFaceMask[p - W] = 1; fq[qt++] = p - W; }
          if (p < N - W && !exposedFaceMask[p + W] && isFacePassable(p + W)) { exposedFaceMask[p + W] = 1; fq[qt++] = p + W; }
        }
      }

      // Expand exposed face mask into NB's adjacent warm cheek/chin contour arc (strips whiskers)
      const jawContourZone = dilate(exposedFaceMask, W, H, 8);
      // Also expand exposedFaceMask 1px into bare anti-aliased edge pixels touching bangs? No, keep hair outlines crisp!

      // F2. Detect real ear + attached cuff/earring geometry directly from raw_nobangs.png
      // outside faceMask, so ears/cuffs already living on back.png are never duplicated in hair.png.
      const earSeed = new Uint8Array(N);
      const earBandY0 = Math.max(0, Math.round(eyeTopY - 45));
      const earBandY1 = Math.min(H, Math.round(eyeBotY + 125));
      for (let y = earBandY0; y < earBandY1; y++) {
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          if (faceMask[i] || NB.a[i] < 0.5) continue;
          const isOuterSide = x < fb.x0 + 36 || x > fb.x1 - 36;
          if (!isOuterSide) continue;
          const r = NB.r[i], g = NB.g[i], b = NB.b[i];
          const deSkin = dE(PNB, i, sampledSkinLab);
          const isEarSkin =
            deSkin < 28 && PNB.L[i] > 72 && r > g + 5 && r > b + 4 && (r - g) < 48 &&
            (g - b) < 24 && PNB.B[i] < 19;
          if (isEarSkin) earSeed[i] = 1;
        }
      }
      // Keep substantial ear components (filter tiny hair highlight flecks)
      const earClean = (() => {
        const { lab: elb0, comps: ec0 } = label(open(earSeed, W, H, 2), W, H);
        const keep = new Set(ec0.filter((c) => c.area >= 120).map((c) => c.id));
        if (!keep.size) return new Uint8Array(N);
        return mapMask(N, (i) => keep.has(elb0[i]));
      })();
      // Dilate narrowly (4px) strictly to cover the ear's dark contour outline + embedded gold ear cuffs
      // without biting C-shaped arcs into adjacent side hair locks!
      const earZone = dilate(earClean, W, H, 4);
      const isEarPixelOrCuff = (i, r, g, b, Lval, deNBVal = 0) => {
        // NEVER classify cool/pale mint, blue, lavender, or cyan front hair as ear/cuff!
        if (g >= r + 1 || b >= r + 2) return false;
        // Warm pinkish ear skin (matches NB sampled skin tone; exclude golden/blonde hair where g - b >= 24)
        if (r > g + 5 && r > b + 4 && (r - g) < 48 && (g - b) < 24 && Lval > 68) return true;
        // Neutral/dark ear outline stroke (never saturated blonde/orange hair!)
        const rgbRange = Math.max(r, g, b) - Math.min(r, g, b);
        if (Lval < 62 && rgbRange < 46) return true;
        // Gold/white metallic ear cuff sitting strictly inside earZone (must match NB closely, not golden front hair over pink ear!)
        if (deNBVal < 10 && r > b + 20 && g > b + 12 && (r - g) < 38 && Lval > 58) return true;
        // Neutral gray-white earring edge inside earZone
        if (rgbRange < 22 && Lval > 55) return true;
        return false;
      };

      // Compute crown dome line for legacy diff mode
      const faceTopY = fb.y0;
      const crownFloorY = Math.round(faceTopY + Math.min(60, fb.h * 0.14) + ho.crownExtraPad);

      const isForcedSolidAt = (x, y, i, r, g, b, deNBVal) =>
        Boolean(
          forceHairSolidFn &&
          forceHairSolidFn({
            x, y, r, g, b,
            L: PNX.L[i], A: PNX.A[i], B: PNX.B[i],
            nxBgAlpha: NB.a[i], deNB: deNBVal,
          })
        );

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          if (NX.a[i] < 0.25) continue;
          // Exclude Cartethyia forehead mark pixels strictly so mark stays on face layer only
          if (markImgMask[i]) continue;

          // Suppress only substantial enclosed neutral backdrop loops (never 1-2px hair shadow strokes!)
          const r = NX.r[i], g = NX.g[i], b = NX.b[i];
          if (neutralLoopMask[i]) continue;

          // Exclude exposed bare face/eyes/blush (contiguous with face center!)
          if (exposedFaceMask[i]) continue;

          const deNB = NB.a[i] < 0.25 ? 999 : pxDe(PNX, PNB, i, i);

          if (cfg.hairMode === 'diff-crown') {
            const forcedSolid = isForcedSolidAt(x, y, i, r, g, b, deNB);
            // ALWAYS verify NX pixel itself is genuinely ear-skin/cuff/outline (never mint-white/cool/blonde front hair!)
            if (!forcedSolid && (earClean[i] || earZone[i]) && NB.a[i] > 0.35 && deNB < 18 && isEarPixelOrCuff(i, r, g, b, PNX.L[i], deNB)) {
              continue;
            }
            // Drop NB's warm reddish-brown cheek/chin contour arc right outside exposed face
            if (jawContourZone[i] && y > eyeMidY - 12 && NB.a[i] > 0.25 && deNB <= 20) {
              if (r > g + 6 && r > b + 6 && PNX.L[i] < 78) continue;
            }
            // Inside faceMask but NOT reachable from exposedFaceMask => solid bangs/highlights! Keep at alpha=1.
            if (faceMask[i]) {
              rawHairAlpha[i] = NX.a[i];
              continue;
            }
            // Optional per-pixel region guard (e.g., excluding outer twintails/buns/earrings while keeping crisp silhouette)
            const allowed = !hairIncludeFn
              ? 1
              : hairIncludeFn({
                  x, y, r, g, b,
                  L: PNX.L[i], A: PNX.A[i], B: PNX.B[i],
                  nxBgAlpha: NB.a[i],
                  deNB,
                  eyeMidX, eyeMidY, eyeTopY, eyeBotY, eyeSpan,
                  faceBox: fb,
                  smoothstep, clamp01,
                });
            const weight = typeof allowed === 'number' ? clamp01(allowed) : (allowed ? 1 : 0);
            if (weight <= 0.005) continue;
            // Smooth crown transition ONLY on pixels solidly backed by identical-color back.png hair!
            // True foreground/bang/lock/outer silhouette pixels AND forceHairSolidFn strands ALWAYS stay 100% opaque.
            const archDx = Math.min(1, Math.abs(x - eyeMidX) / 290);
            const effCrownY = ho.crownY - ho.crownArch * archDx * archDx;
            if (NB.a[i] < 0.25 || deNB > ho.lowerDiffDe || forcedSolid) {
              rawHairAlpha[i] = NX.a[i] * weight;
            } else if (NB.a[i] > 0.85) {
              const crownAlpha = 1 - smoothstep(effCrownY - 12, effCrownY + 32, y);
              if (crownAlpha > 0.005) {
                rawHairAlpha[i] = NX.a[i] * weight * crownAlpha;
              }
            } else if (y <= effCrownY - 12) {
              rawHairAlpha[i] = NX.a[i] * weight;
            }
            continue;
          }

          if (cfg.hairMode === 'solid-front') {
            // ALWAYS verify NX pixel itself is genuinely ear-skin/cuff/outline (never mint-white/cool/blonde front hair!)
            if ((earClean[i] || earZone[i]) && NB.a[i] > 0.35 && deNB < 18 && isEarPixelOrCuff(i, r, g, b, PNX.L[i], deNB)) {
              continue;
            }
            // Drop NB's warm reddish-brown cheek/chin contour arc right outside exposed face
            if (jawContourZone[i] && y > eyeMidY - 12 && NB.a[i] > 0.25 && deNB <= 20) {
              const isWarmContour = r > g + 6 && r > b + 6 && PNX.L[i] < 78;
              if (isWarmContour) continue;
            }

            // Inside faceMask but NOT reachable from exposedFaceMask => solid bangs/highlights! Keep at alpha=1.
            if (faceMask[i]) {
              rawHairAlpha[i] = NX.a[i];
              continue;
            }

            const wVal = !hairIncludeFn
              ? 1
              : hairIncludeFn({
                  x, y, r, g, b,
                  L: PNX.L[i], A: PNX.A[i], B: PNX.B[i],
                  nxBgAlpha: NB.a[i],
                  deNB,
                  eyeMidX, eyeMidY, eyeTopY, eyeBotY, eyeSpan,
                  faceBox: fb,
                  smoothstep, clamp01,
                });
            const weight = typeof wVal === 'number' ? clamp01(wVal) : (wVal ? 1 : 0);
            if (weight > 0.005) rawHairAlpha[i] = NX.a[i] * weight;
            continue;
          }

          // Legacy diff mode fallback
          if (
            cfg.crownUnion &&
            y <= crownFloorY &&
            (ho.crownTopY == null || y >= ho.crownTopY) &&
            x >= fb.x0 - 110 &&
            x <= fb.x1 + 110
          ) {
            const dxFromCenter = Math.abs(x - eyeMidX);
            if (y < faceTopY + 18 && dxFromCenter < (fb.w * 0.62)) {
              rawHairAlpha[i] = NX.a[i];
              continue;
            }
            if (y >= faceTopY - 2 && y <= crownFloorY && !faceMask[i] && dxFromCenter < fb.w * 0.54) {
              rawHairAlpha[i] = NX.a[i];
              continue;
            }
          }

          if (NB.a[i] < 0.25) {
            rawHairAlpha[i] = NX.a[i];
            continue;
          }

          const chDiff = localMinDeFgOnly(PNX, PNB, NB, x, y, ho.chamferRadius);
          if (chDiff > ho.diffDe) {
            rawHairAlpha[i] = NX.a[i];
          }
        }
      }

      // Apply optional per-character exclusion predicate on rawHairAlpha
      if (hairExcludeFn) {
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const i = y * W + x;
            if (rawHairAlpha[i] <= 0.005) continue;
            if (hairExcludeFn({
              x, y,
              r: NX.r[i], g: NX.g[i], b: NX.b[i],
              L: PNX.L[i], a: PNX.A[i], bLab: PNX.B[i],
              eyeMidX, eyeMidY, eyeTopY, eyeBotY, eyeSpan,
              faceBox: fb,
            })) {
              rawHairAlpha[i] = 0;
            }
          }
        }
      }

      // Clean 1px line jitter speckles while preserving fine pointed hair tips & soft feather alpha
      let hairSolidMask = mapMask(N, (i) => rawHairAlpha[i] > 0.04);
      if (cfg.hairMode === 'diff-crown') {
        // Optionally open 1px lower redraw-wobble threads strictly BELOW the smooth crown fade band
        if (ho.lowerOpenRadius > 0) {
          const openedLower = open(
            mapMask(N, (i) => {
              const x = i % W, y = (i / W) | 0;
              const archDx = Math.min(1, Math.abs(x - eyeMidX) / 290);
              return hairSolidMask[i] && y > ho.crownY - ho.crownArch * archDx * archDx + 32;
            }),
            W, H, ho.lowerOpenRadius
          );
          for (let i = 0; i < N; i++) {
            const x = i % W, y = (i / W) | 0;
            const archDx = Math.min(1, Math.abs(x - eyeMidX) / 290);
            if (y > ho.crownY - ho.crownArch * archDx * archDx + 32 && !openedLower[i]) {
              hairSolidMask[i] = 0;
            }
          }
        }
        // Close tiny interior gaps inside diff-anchored artist hair strands (e.g., matching-color highlight centers)
        if (ho.closeRadius > 0) {
          hairSolidMask = close(hairSolidMask, W, H, ho.closeRadius);
        }
        // Never re-grow across exposed face, forehead mark, or genuine NX ear pixels
        for (let i = 0; i < N; i++) {
          if (!hairSolidMask[i]) continue;
          if (NX.a[i] < 0.25 || markImgMask[i] || exposedFaceMask[i] || neutralLoopMask[i]) {
            hairSolidMask[i] = 0;
            continue;
          }
          const x = i % W, y = (i / W) | 0;
          const r = NX.r[i], g = NX.g[i], b = NX.b[i];
          const deNB = NB.a[i] < 0.25 ? 999 : pxDe(PNX, PNB, i, i);
          if (!isForcedSolidAt(x, y, i, r, g, b, deNB) && (earClean[i] || earZone[i]) && NB.a[i] > 0.35 && deNB < 18 && isEarPixelOrCuff(i, r, g, b, PNX.L[i], deNB)) {
            hairSolidMask[i] = 0;
            continue;
          }
          if (hairIncludeFn && !faceMask[i]) {
            const wCheck = hairIncludeFn({
              x, y, r, g, b,
              L: PNX.L[i], A: PNX.A[i], B: PNX.B[i],
              nxBgAlpha: NB.a[i], deNB,
              eyeMidX, eyeMidY, eyeTopY, eyeBotY, eyeSpan,
              faceBox: fb, smoothstep, clamp01,
            });
            const weight = typeof wCheck === 'number' ? clamp01(wCheck) : (wCheck ? 1 : 0);
            if (weight <= 0.04) {
              hairSolidMask[i] = 0;
              continue;
            }
          }
          if (hairExcludeFn && hairExcludeFn({
            x, y, r, g, b,
            L: PNX.L[i], a: PNX.A[i], bLab: PNX.B[i],
            eyeMidX, eyeMidY, eyeTopY, eyeBotY, eyeSpan,
            faceBox: fb,
          })) {
            hairSolidMask[i] = 0;
            rawHairAlpha[i] = 0;
          }
        }
      } else if (cfg.hairMode !== 'solid-front') {
        hairSolidMask = open(hairSolidMask, W, H, 1);
        const hairNear = dilate(hairSolidMask, W, H, 2);
        hairSolidMask = mapMask(N, (i) => {
          if (hairSolidMask[i]) return true;
          if (!hairNear[i] || NX.a[i] < 0.2 || markImgMask[i] || exposedFaceMask[i]) return false;
          if (NB.a[i] < 0.25) return true;
          return pxDe(PNX, PNB, i, i) > ho.diffDe * 0.85;
        });
      }
      // Fill any tiny enclosed transparent pinholes strictly inside solid bangs/hair cores
      hairSolidMask = fillHoles(hairSolidMask, W, H);
      // Also detect pixels with alpha < 0.8 that are completely enclosed inside opaque (>= 0.8) hair
      // (prevents smooth crown fade from leaving an internal white fade bar above a solid lower lock!).
      // Use >= 253/255 so smoothstep fade pixels (201..252) sandwiched between two solid opaque
      // hair regions are filled cleanly to 255 instead of leaving a 255->201->255 horizontal seam!
      // Genuine open outer crown fades remain untouched and transition smoothly to 0.
      const opaqueCore = mapMask(N, (i) => rawHairAlpha[i] >= 253 / 255 && !markImgMask[i] && !exposedFaceMask[i]);
      const filledOpaqueCore = fillHoles(opaqueCore, W, H);
      for (let i = 0; i < N; i++) {
        if (markImgMask[i] || exposedFaceMask[i]) {
          hairSolidMask[i] = 0;
          rawHairAlpha[i] = 0;
          continue;
        }
        const hx = i % W, hy = (i / W) | 0;
        const r = NX.r[i], g = NX.g[i], b = NX.b[i];
        const deNBHole = NB.a[i] < 0.25 ? 999 : pxDe(PNX, PNB, i, i);
        const inExcludedHair = hairExcludeFn && hairExcludeFn({
          x: hx, y: hy, r, g, b,
          L: PNX.L[i], a: PNX.A[i], bLab: PNX.B[i],
          eyeMidX, eyeMidY, eyeTopY, eyeBotY, eyeSpan,
          faceBox: fb,
        });
        if (inExcludedHair) {
          hairSolidMask[i] = 0;
          rawHairAlpha[i] = 0;
          continue;
        }
        const inSuppressedEar = !isForcedSolidAt(hx, hy, i, r, g, b, deNBHole) && (earClean[i] || earZone[i]) && NB.a[i] > 0.35 && deNBHole < 18 && isEarPixelOrCuff(i, r, g, b, PNX.L[i], deNBHole);
        if (filledOpaqueCore[i] && !opaqueCore[i] && NX.a[i] >= 0.25 && !neutralLoopMask[i] && !inSuppressedEar) {
          hairSolidMask[i] = 1;
          rawHairAlpha[i] = NX.a[i];
          continue;
        }
        // Only fill pinhole alpha when inside solid bang/strand core and not suppressed neutral loop/ear
        // (never overwrite smoothly feathered outer crown-to-back merge edges!)
        if (hairSolidMask[i] && rawHairAlpha[i] <= 0.005) {
          const x = i % W, y = (i / W) | 0;
          if (NX.a[i] >= 0.25 && !neutralLoopMask[i] && !inSuppressedEar) {
            if (cfg.hairMode === 'diff-crown' && NB.a[i] > 0.85 && pxDe(PNX, PNB, i, i) <= ho.lowerDiffDe) {
              const archDx = Math.min(1, Math.abs(x - eyeMidX) / 290);
              const effCrownY = ho.crownY - ho.crownArch * archDx * archDx;
              const fadeW = 1 - smoothstep(effCrownY - 12, effCrownY + 32, y);
              if (fadeW > 0.005) {
                rawHairAlpha[i] = NX.a[i] * fadeW;
              } else {
                rawHairAlpha[i] = NX.a[i];
              }
            } else {
              rawHairAlpha[i] = NX.a[i];
            }
          } else {
            hairSolidMask[i] = 0;
          }
        }
      }

      const { lab: hlb, comps: hcomps } = label(hairSolidMask, W, H);
      const keepHairIds = new Set(hcomps.filter((c) => c.area >= ho.minCompArea).map((c) => c.id));
      const hairImg = blankImg();
      for (let i = 0; i < N; i++) {
        if (!keepHairIds.has(hlb[i])) continue;
        const aVal = rawHairAlpha[i];
        if (aVal <= 0.005) continue;
        copyPx(hairImg, NX, i, aVal);
      }

      const outputs = {
        'face.png': encodePng(faceImg, 0),
        'back.png': encodePng(backImg, 0),
        'hair.png': encodePng(hairImg, 0),
      };
      if (frontExtraCount > 0) outputs['frontExtra.png'] = encodePng(frontExtraImg, 0);
      if (backExtraCount > 0) outputs['backExtra.png'] = encodePng(backExtraImg, 0);

      return {
        outputs,
        diagnostics: {
          charId: cfg.charId,
          shiftNoExtra: clampedShiftN.map((v) => +v.toFixed(2)),
          shiftNoBangs: clampedShiftB.map((v) => +v.toFixed(2)),
          bg: flatBgInfo.bg,
          sampledSkin: sampledSkin.map((v) => Math.round(v)),
          faceBox: fb,
          foreheadMarkRect,
          frontExtraCount,
          backExtraCount,
          hairCompCount: keepHairIds.size,
        },
      };
    })()`);
  });

  mkdirSync(dstDir, { recursive: true });
  const writtenLayers = [];
  for (const [fileName, dataUrl] of Object.entries(extracted.outputs)) {
    if (fileName === 'flat.png') continue; // strict immutability guard
    saveDataUrl(join(dstDir, fileName), dataUrl);
    writtenLayers.push(fileName);
  }

  let refineResult = null;
  if (refine) {
    const preserveMasks = {};
    if (extracted.diagnostics.foreheadMarkRect) {
      preserveMasks.foreheadMark = {
        ...extracted.diagnostics.foreheadMarkRect,
        faceOnly: true,
      };
    }
    refineResult = await refineCharacterLayers({
      charId: spec.id,
      workDir: dstDir,
      outDir: dstDir,
      styleMode: 'lineless-mochi',
      preserveMasks,
      hairOpts: {
        boostL: hairOpts.boostL ?? 14,
        maxL: hairOpts.maxL ?? 94.0,
        sheenBack: hairOpts.sheenBack ?? true,
      },
    });
  }

  return {
    writtenLayers,
    diagnostics: extracted.diagnostics,
    refine: refineResult,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [charId, workDir, outDir] = process.argv.slice(2);
  if (!charId) {
    console.error('usage: node tools/character-pipeline/extract-triplet.mjs <charId> [workDir] [outDir]');
    process.exit(1);
  }
  const res = await extractTripletLayers({ charId, workDir, outDir });
  console.log(JSON.stringify(res, null, 2));
}
