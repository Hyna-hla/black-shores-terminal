import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getCharacter, resolvePackPath } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../lib/chrome-cdp.mjs';
import { rearShapes, separateLocks } from './lock-mattes.mjs';
import { fits, rigFit } from './fit-batch3.mjs';
import { bindMochi } from './bind-batch3.mjs';
import { repairCheeks } from './cheek-mattes.mjs';
import { finishPlate, windowsByLayer } from './finish-plates.mjs';
import { cheekArcs, roundJaw } from './round-jaw.mjs';
import { illustrationFor } from './illustration.mjs';

const PIPELINE_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(PIPELINE_DIR, '../..');

const IMAGE_EXTS = ['.png', '.webp', '.jpg', '.jpeg'];
const MIME_BY_EXT = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const LAYER_CANDIDATES = {
  flat: ['flat'],
  rawNoBangs: ['raw_nobangs'],
  back: ['back'],
  face: ['face'],
  hair: ['hair', 'front_hair', 'front-hair'],
  eyes: ['eyes', 'eye'],
  backExtra: ['backExtra', 'back-extra', 'back_extra'],
  frontExtra: ['frontExtra', 'front-extra', 'front_extra'],
  ahoge: ['ahoge'],
};

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

export function deepMerge(target, source) {
  if (!isPlainObject(source)) return source;
  const out = isPlainObject(target) ? { ...target } : {};
  for (const [k, v] of Object.entries(source)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) out[k] = [...v];
    else if (isPlainObject(v) && isPlainObject(out[k])) out[k] = deepMerge(out[k], v);
    else if (isPlainObject(v)) out[k] = deepMerge({}, v);
    else out[k] = v;
  }
  return out;
}

// ── Pure-Node split-tone hair root grower (strict nearest-neighbor dE < 18) ──
const SRGB_LIN = new Float32Array(256).map((_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const fLab = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

function rgbToLab(r, g, b) {
  const R = SRGB_LIN[Math.max(0, Math.min(255, Math.round(r)))];
  const G = SRGB_LIN[Math.max(0, Math.min(255, Math.round(g)))];
  const B = SRGB_LIN[Math.max(0, Math.min(255, Math.round(b)))];
  const X = fLab((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const Y = fLab(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const Z = fLab((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}

/**
 * Grow a hair root mask from `seed` across `img` using strict local nearest-neighbor
 * CIE Lab continuity (`dE < 18` by default) so split-tone yin-yang hair (e.g. Lacrimosa's
 * left-white `#F4F6FA` / right-black `#1E2028`) never bleeds across the center part.
 */
export function splitToneGrow(img, seed, opts = {}) {
  const { w, h } = img;
  const n = w * h;
  const reachPx = opts.reachPx ?? Math.round(24 * (w / 1024));
  const seedDeMax = opts.seedDeMax ?? 18;
  const alphaMin = opts.alphaMin ?? 0.3;
  const out = new Uint8Array(n);
  const dist = new Int32Array(n).fill(-1);
  const L = new Float32Array(n);
  const A = new Float32Array(n);
  const B = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (img.a[i] < alphaMin && !seed[i]) continue;
    const c = rgbToLab(img.r[i], img.g[i], img.b[i]);
    L[i] = c[0];
    A[i] = c[1];
    B[i] = c[2];
  }

  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < n; i++) {
    if (seed[i]) {
      out[i] = 1;
      dist[i] = 0;
      queue[tail++] = i;
    }
  }
  if (tail === 0) return out;

  const dirs = [-1, 1, -w, w];
  while (head < tail) {
    const p = queue[head++];
    const dNext = dist[p] + 1;
    if (dNext > reachPx) continue;
    const px = p % w;
    for (let k = 0; k < 4; k++) {
      const q = p + dirs[k];
      if (q < 0 || q >= n || out[q]) continue;
      if (k === 0 && px === 0) continue;
      if (k === 1 && px === w - 1) continue;
      if (img.a[q] < alphaMin) continue;
      const de = Math.hypot(L[q] - L[p], A[q] - A[p], B[q] - B[p]);
      if (de < seedDeMax) {
        out[q] = 1;
        dist[q] = dNext;
        queue[tail++] = q;
      }
    }
  }
  return out;
}

function fileToSourceUrl(filePath) {
  const abs = resolve(filePath);
  if (abs.startsWith(REPO_ROOT + sep)) {
    return '/' + relative(REPO_ROOT, abs).split(sep).join('/');
  }
  const ext = extname(abs).toLowerCase();
  const mime = MIME_BY_EXT[ext] || 'image/png';
  return `data:${mime};base64,${readFileSync(abs).toString('base64')}`;
}

function discoverLayerSources(dir) {
  const svgPath = join(dir, 'avatar.svg');
  if (existsSync(svgPath)) {
    return { mode: 'svg', svgText: readFileSync(svgPath, 'utf8') };
  }

  const sources = {};
  for (const [role, stems] of Object.entries(LAYER_CANDIDATES)) {
    for (const stem of stems) {
      let found = null;
      for (const ext of IMAGE_EXTS) {
        const candidate = join(dir, `${stem}${ext}`);
        if (existsSync(candidate)) {
          found = candidate;
          break;
        }
      }
      if (found) {
        sources[role] = fileToSourceUrl(found);
        break;
      }
    }
  }

  if (!sources.face) {
    throw new Error(
      `No avatar.svg or face.(png|webp|jpg) found in "${dir}". Expected avatar.svg or per-layer images (flat, back, face, [hair, eyes, backExtra, frontExtra]).`
    );
  }
  return { mode: 'layers', sources };
}

/**
 * Compile any registered character AvatarPack v2 from `layersDir`.
 * Uses zero-warp `AvatarMaker.buildFromSvgLayers` when pre-aligned transparent `back`, `face`, `hair` exist,
 * extracts 4×4 supersampled superellipse vector eyes from `flat.png` inside `face.png` excluding `hair.png`,
 * applies `AvatarMaker.applyPreset` (all 8 presets) + `spec.rigOverrides`, and sets `rig.eyes.style = 'wuwa'`.
 */
export async function compileCharacterPack({ charId, layersDir, outPath }) {
  const spec = getCharacter(charId);
  const absLayersDir = resolve(layersDir || join(PIPELINE_DIR, 'work', spec.id));
  if (!existsSync(absLayersDir)) {
    throw new Error(`Layers directory does not exist: "${absLayersDir}"`);
  }

  const discovered = discoverLayerSources(absLayersDir);
  const original = absLayersDir === join(PIPELINE_DIR, 'work', spec.id);
  const matte = absLayersDir === join(PIPELINE_DIR, 'work', spec.id) ? rearShapes[spec.id] : null;
  if (matte && spec.id === 'lily') {
    discovered.sources.cheeks = fileToSourceUrl(join(PIPELINE_DIR, 'specs', 'lily-cheeks.png'));
  }
  const profile=absLayersDir===join(PIPELINE_DIR,'work',spec.id)?fits[charId]:null;
  if(profile&&charId==='furina')discovered.sources.noBangs=fileToSourceUrl(join(PIPELINE_DIR,'specs/furina_flow2k_nobangs.jpg'));
  const resolvedOutPath =
    outPath === null || outPath === false
      ? null
      : resolve(outPath || resolvePackPath(REPO_ROOT, spec.id));

  const makerOpts = {
    name: spec.nameZh,
    preset: spec.preset,
    eyeStyle: 'wuwa',
    throughHair: spec.rigOverrides?.eyes?.throughHair ?? 0,
    ahogeBehindHair: spec.rigOverrides?.ahoge?.behindHair,
    hideEyes: spec.rigOverrides?.eyes?.hidden,
    frontExtraMode: spec.rigOverrides?.frontExtra?.mode,
    frontExtraOpacity: spec.rigOverrides?.frontExtra?.opacity,
  };

  let compiledPack = null;

  await withHeadlessPage(async ({ navigate, evaluate }) => {
    await navigate('/tools/poses.html?y=0&p=0&s=48');
    await evaluate(`(async () => {
      const loadScript = (src) => new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = () => res(true);
        s.onerror = () => rej(new Error('Failed to load script: ' + src));
        document.head.append(s);
      });
      if (!window.AVATAR_PROMPTS) await loadScript('/packages/maker/src/avatar-prompts.js');
      if (!window.AvatarMaker) await loadScript('/packages/maker/src/avatar-maker.js');
      if (!window.AvatarMaker?.buildLayers) await loadScript('/packages/maker/src/avatar-layers.js');
    })()`);

    if (discovered.mode === 'svg') {
      compiledPack = await evaluate(`(async () => {
        const svgText = ${JSON.stringify(discovered.svgText)};
        const opts = ${JSON.stringify(makerOpts)};
        const parsed = await window.AvatarMaker.parseSvgLayers(svgText);
        const layers = Array.isArray(parsed) ? parsed : parsed.layers;
        const pack = await window.AvatarMaker.buildFromSvgLayers(layers, opts);
        window.AvatarMaker.applyPreset(pack.rig, opts.preset, {
          eyeStyle: opts.eyeStyle,
          frontExtraMode: opts.frontExtraMode,
          frontExtraOpacity: opts.frontExtraOpacity,
        });
        pack.version = 2;
        return pack;
      })()`);
    } else {
      compiledPack = await evaluate(`(async () => {
        const sources = ${JSON.stringify(discovered.sources)};
        const opts = ${JSON.stringify(makerOpts)};
        const loadImg = (u) => new Promise((res, rej) => {
          const im = new Image();
          im.onload = () => res(im);
          im.onerror = () => rej(new Error('Failed to decode layer image'));
          im.src = u;
        });

        // Border-connected flood-fill keying: preserves interior pixels close to the solid backdrop
        // (e.g. #2B303A forehead marks, dark slate eyes, or #1E2028 black hair).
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

        const toDataUrl = async (src) => {
          if (typeof src !== 'string' || !src) return null;
          if (src.startsWith('data:image/')) return src;
          try {
            const im = await loadImg(src);
            const w = im.naturalWidth || im.width;
            const h = im.naturalHeight || im.height;
            if (!w || !h) return null;
            const cv = document.createElement('canvas');
            cv.width = w;
            cv.height = h;
            const cx = cv.getContext('2d', { willReadFrequently: true });
            cx.drawImage(im, 0, 0, w, h);
            const d = cx.getImageData(0, 0, w, h).data;
            let hasAlpha = false;
            for (let i = 3; i < d.length; i += 4) {
              if (d[i] > 2) { hasAlpha = true; break; }
            }
            return hasAlpha ? cv.toDataURL('image/png') : null;
          } catch {
            return null;
          }
        };

        const decodeToFloat = (im, L) => {
          const c = L.canvas(1024, 1024);
          const cx = c.getContext('2d', { willReadFrequently: true });
          cx.drawImage(im, 0, 0, 1024, 1024);
          const id = cx.getImageData(0, 0, 1024, 1024);
          const d = id.data;
          let transBorder = 0, totalBorder = 0;
          for (let x = 0; x < 1024; x++) {
            if (d[(1024 + x) * 4 + 3] < 128) transBorder++;
            if (d[(1022 * 1024 + x) * 4 + 3] < 128) transBorder++;
            totalBorder += 2;
          }
          for (let y = 0; y < 1024; y++) {
            if (d[(y * 1024 + 1) * 4 + 3] < 128) transBorder++;
            if (d[(y * 1024 + 1022) * 4 + 3] < 128) transBorder++;
            totalBorder += 2;
          }
          if (transBorder > totalBorder * 0.5) {
            const n = 1024 * 1024;
            const img = {
              w: 1024, h: 1024, bg: null,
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

        // 4×4 supersampled rounded-rectangle capsule renderer matching the original 7 WuWa packs
        // (straight vertical sides, gentle flattened top/bottom transition r = 0.45 * W, plump H/W <= 1.96;
        // never pointy elliptical "bean" eyes).
        const renderSupersampledEyePair = (specs, w = 1024, h = 1024) => {
          const cv = document.createElement('canvas');
          cv.width = w;
          cv.height = h;
          const ctx = cv.getContext('2d');
          const id = new ImageData(w, h);
          const OFF = [0.125, 0.375, 0.625, 0.875];
          const INV = 1 / 16;
          for (const e of specs) {
            const { cx, cy, rx, ry, rCorner, rgb } = e;
            const rc = Math.max(1, Math.min(rCorner ?? rx * 0.9, rx, ry));
            const rc2 = rc * rc;
            const bx = Math.max(0, rx - rc);
            const by = Math.max(0, ry - rc);
            const x0 = Math.max(0, Math.floor(cx - rx - 2));
            const x1 = Math.min(w - 1, Math.ceil(cx + rx + 2));
            const y0 = Math.max(0, Math.floor(cy - ry - 2));
            const y1 = Math.min(h - 1, Math.ceil(cy + ry + 2));
            for (let y = y0; y <= y1; y++) {
              for (let x = x0; x <= x1; x++) {
                let hits = 0;
                for (let sy = 0; sy < 4; sy++) {
                  const dy = Math.max(0, Math.abs(y + OFF[sy] - cy) - by);
                  if (dy > rc) continue;
                  const dy2 = dy * dy;
                  for (let sx = 0; sx < 4; sx++) {
                    const dx = Math.max(0, Math.abs(x + OFF[sx] - cx) - bx);
                    if (dx * dx + dy2 <= rc2) hits++;
                  }
                }
                const cov = hits * INV;
                if (cov <= 0) continue;
                const k = (y * w + x) * 4;
                const a255 = Math.round(cov * 255);
                if (a255 > id.data[k + 3]) {
                  id.data[k] = rgb[0];
                  id.data[k + 1] = rgb[1];
                  id.data[k + 2] = rgb[2];
                  id.data[k + 3] = a255;
                }
              }
            }
          }
          ctx.putImageData(id, 0, 0);
          return cv.toDataURL('image/png');
        };

        // Zero-warp pipeline when pre-aligned transparent back + face + hair are present
        if (sources.back && sources.face && sources.hair) {
          ${original && (windowsByLayer[charId] || cheekArcs[charId]) ? `
          opts.finishTexture=(${finishPlate.toString()})(${JSON.stringify(charId)},${JSON.stringify(windowsByLayer[charId] || {})},opts,
            ${cheekArcs[charId] ? `(g, eyes) => (${roundJaw.toString()})(g,${JSON.stringify(charId)},${JSON.stringify(cheekArcs[charId])},eyes)` : 'null'});
          ` : ''}
          ${profile?'await ('+bindMochi.toString()+')('+JSON.stringify(charId)+','+JSON.stringify(profile)+',sources);':''}
          if (${!profile} && sources.eyes) opts.textureEdits = await (${separateLocks.toString()})(
            ${JSON.stringify(charId)}, ${JSON.stringify(matte)}, sources, ${repairCheeks.toString()}
          );
          let eyeSrc = sources.eyes || null;
          if (!eyeSrc && (sources.flat || sources.rawNoBangs)) {
            const L = window.AvatarMaker._lib;
            const { labPlanes, dE, lab, dominantColor, mapMask, erode, open, label, fillHoles } = L;
            const [imFace, imHair] = await Promise.all([
              loadImg(sources.face),
              loadImg(sources.hair),
            ]);
            const FC = decodeToFloat(imFace, L);
            const HR = decodeToFloat(imHair, L);
            const n = FC.w * FC.h;
            const innerFace = erode(mapMask(n, (i) => FC.a[i] > 0.7), FC.w, FC.h, 12);
            const skinDom = dominantColor(FC, (i) => FC.a[i] > 0.99);
            const skinLab = lab(...skinDom.color);
            let fcx0 = 1024, fcx1 = 0, fcy0 = 1024, fcy1 = 0;
            for (let i = 0; i < n; i++) {
              if (!innerFace[i]) continue;
              const x = i % 1024, y = (i / 1024) | 0;
              if (x < fcx0) fcx0 = x;
              if (x > fcx1) fcx1 = x;
              if (y < fcy0) fcy0 = y;
              if (y > fcy1) fcy1 = y;
            }
            const fw = fcx1 - fcx0 + 1, fh = fcy1 - fcy0 + 1, fcx = (fcx0 + fcx1) / 2;

            const detectEyePairFrom = async (imgUrl, maskOutHair) => {
              const im = await loadImg(imgUrl);
              const F = decodeToFloat(im, L);
              const PF = labPlanes(F);
              const feat = open(
                mapMask(
                  n,
                  (i) =>
                    innerFace[i] &&
                    (!maskOutHair || HR.a[i] < 0.45) &&
                    F.a[i] > 0.8 &&
                    dE(PF, i, skinLab) > 20 &&
                    PF.L[i] < skinLab[0] - 12
                ),
                1024,
                1024,
                2
              );
              const { lab: lbE, comps: compsE } = label(feat, 1024, 1024);
              const fde = new Float64Array(compsE.length + 1);
              for (let i = 0; i < n; i++) if (lbE[i]) fde[lbE[i]] += dE(PF, i, skinLab);
              const cands = compsE.filter((c) => {
                const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1;
                return (
                  c.area > 250 &&
                  c.area < n * 0.035 &&
                  c.cy > fcy0 + 0.18 * fh &&
                  c.cy < fcy0 + 0.86 * fh &&
                  ch >= 1.05 * cw &&
                  c.area / (cw * ch) > 0.45
                );
              });
              let best = null;
              for (let i = 0; i < cands.length; i++) {
                for (let j = i + 1; j < cands.length; j++) {
                  const [p, q] = cands[i].cx < cands[j].cx ? [cands[i], cands[j]] : [cands[j], cands[i]];
                  if (Math.max(p.area, q.area) / Math.min(p.area, q.area) > 2.0) continue;
                  if (Math.abs(p.cy - q.cy) > 0.06 * fw || Math.abs((p.cx + q.cx) / 2 - fcx) > 0.1 * fw || q.cx - p.cx < 0.2 * fw) continue;
                  const score = (p.area + q.area) * (fde[p.id] / p.area + fde[q.id] / q.area);
                  if (!best || score > best.score) best = { score, pair: [p, q], lbE, F };
                }
              }
              return best;
            };

            // For through-hair bangs (透发眼), extract full unobstructed vector eyes directly from raw_nobangs.png!
            let best = null;
            if (opts.throughHair > 0 && sources.rawNoBangs) {
              best = await detectEyePairFrom(sources.rawNoBangs, false);
            }
            if (!best && sources.flat) {
              best = await detectEyePairFrom(sources.flat, true);
            }
            if (!best && sources.rawNoBangs) {
              best = await detectEyePairFrom(sources.rawNoBangs, false);
            }
            if (best) {
              const { pair, lbE, F } = best;
              const [eL, eR] = pair;
              const rawW = (eL.x1 - eL.x0 + eR.x1 - eR.x0) / 2;
              const H = Math.max(eL.y1 - eL.y0, eR.y1 - eR.y0);
              // Match original 7 WuWa characters' plump eye ratio (H/W <= 1.96) and soft flat-cap corner radius (0.45 * W)
              const W = Math.max(rawW, H / 1.96);
              const cy = (eL.y1 + eR.y1) / 2 - H / 2;
              const rCorner = W * 0.45;
              const specs = pair.map((comp) => {
                const m = fillHoles(mapMask(n, (i) => lbE[i] === comp.id), 1024, 1024);
                const core = erode(m, 1024, 1024, 3);
                let sr = 0, sg = 0, sb = 0, cnt = 0;
                for (let i = 0; i < n; i++) if (core[i]) { sr += F.r[i]; sg += F.g[i]; sb += F.b[i]; cnt++; }
                const rgb = cnt > 0 ? [Math.round(sr / cnt), Math.round(sg / cnt), Math.round(sb / cnt)] : [80, 90, 140];
                return { cx: comp.cx, cy, rx: W / 2, ry: H / 2, rCorner, rgb };
              });
              eyeSrc = renderSupersampledEyePair(specs);
            }
          }

          const orderedRoles = ['backExtra', 'back', 'face', 'eyes', 'hair', 'frontExtra', 'ahoge'];
          const items = [];
          for (const role of orderedRoles) {
            const s = role === 'eyes' ? eyeSrc : sources[role];
            if (s) items.push({ id: role, name: role, role, src: s });
          }
          const pack = await window.AvatarMaker.buildFromSvgLayers(items, { ...opts, faceGuide: sources.faceGuide, redrawEyes: false });
          window.AvatarMaker.applyPreset(pack.rig, opts.preset, {
            eyeStyle: opts.eyeStyle,
            frontExtraMode: opts.frontExtraMode,
            frontExtraOpacity: opts.frontExtraOpacity,
          });
          pack.version = 2;
          return pack;
        }

        // Fallback path using buildLayers (which uses AvatarMaker.multiToneGrow with strict dE < 18)
        if (!sources.flat) {
          const cv = document.createElement('canvas');
          cv.width = cv.height = 1024;
          const cx = cv.getContext('2d');
          for (const k of ['back', 'face', 'eyes', 'hair']) {
            if (sources[k]) cx.drawImage(await loadImg(sources[k]), 0, 0, 1024, 1024);
          }
          sources.flat = cv.toDataURL('image/png');
        }
        const pack = await window.AvatarMaker.buildLayers(sources, opts);
        if (sources.backExtra && !pack.layers.backExtra) {
          const url = await toDataUrl(sources.backExtra);
          if (url) pack.layers.backExtra = url;
        }
        if (sources.frontExtra && !pack.layers.frontExtra) {
          const url = await toDataUrl(sources.frontExtra);
          if (url) pack.layers.frontExtra = url;
        }
        window.AvatarMaker.applyPreset(pack.rig, opts.preset, {
          eyeStyle: opts.eyeStyle,
          frontExtraMode: opts.frontExtraMode,
          frontExtraOpacity: opts.frontExtraOpacity,
        });
        pack.version = 2;
        return pack;
      })()`);
    }
  });

  if (!compiledPack || !compiledPack.rig || !compiledPack.layers) {
    throw new Error(`AvatarMaker failed to produce a valid pack for "${spec.id}".`);
  }

  compiledPack.format = 'bot-avatar-pack';
  compiledPack.version = 2;
  compiledPack.name = spec.nameZh;
  compiledPack.rig = deepMerge(compiledPack.rig, spec.rigOverrides || {});
  if (original && discovered.sources?.eyes) {
    const illustration = illustrationFor(charId);
    if (illustration) compiledPack.rig.illustration = illustration;
  }
  if(profile){
    if (!compiledPack.layers.eyes || !compiledPack.rig.eyes?.at) throw Error(charId + ': missing binocular layer');
    compiledPack.rig=deepMerge(compiledPack.rig,rigFit(charId));
    compiledPack.meta={...compiledPack.meta,fitVersion:1,templeCoverage:1};
    if(!compiledPack.layers.backExtra){delete compiledPack.rig.backExtraDepth;delete compiledPack.rig.backExtra;}
    if(!compiledPack.layers.frontExtra){delete compiledPack.rig.frontExtraDepth;delete compiledPack.rig.frontExtra;}
  }
  if (matte && discovered.sources?.eyes && compiledPack.rig.backShell) {
    compiledPack.rig.backShell.radius = 0.87;
  }
  if (compiledPack.rig.eyes) {
    compiledPack.rig.eyes.style = 'wuwa';
    if (discovered.mode === 'layers' && discovered.sources.eyes) {
      compiledPack.rig.eyes.painted = true;
      compiledPack.rig.eyes.scale = 1;
      delete compiledPack.rig.eyes.light;
    }
  }
  for (const [role, val] of Object.entries(compiledPack.layers)) {
    if (val != null && (typeof val !== 'string' || !val.startsWith('data:image/'))) {
      throw new Error(`Compiled layer "${role}" must be a data:image/ URL, got "${String(val).slice(0, 80)}"`);
    }
  }

  if (resolvedOutPath) {
    mkdirSync(dirname(resolvedOutPath), { recursive: true });
    writeFileSync(resolvedOutPath, `${JSON.stringify(compiledPack)}\n`, 'utf8');
  }

  return compiledPack;
}

function parseCliArgs(argv) {
  const args = { charId: null, layersDir: undefined, outPath: undefined };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--char' || a === '-c') args.charId = argv[++i] || null;
    else if (a.startsWith('--char=')) args.charId = a.slice('--char='.length);
    else if (a === '--dir' || a === '-d') args.layersDir = argv[++i] || undefined;
    else if (a.startsWith('--dir=')) args.layersDir = a.slice('--dir='.length);
    else if (a === '--out' || a === '-o') args.outPath = argv[++i] || undefined;
    else if (a.startsWith('--out=')) args.outPath = a.slice('--out='.length);
    else if (!a.startsWith('-')) positional.push(a);
  }
  if (!args.charId && positional[0]) args.charId = positional[0];
  if (!args.layersDir && positional[1]) args.layersDir = positional[1];
  if (!args.outPath && positional[2]) args.outPath = positional[2];
  return args;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { charId, layersDir, outPath } = parseCliArgs(process.argv.slice(2));
  if (!charId) {
    console.error('usage: node tools/character-pipeline/build-pack.mjs <charId> [layersDir] [outPath]');
    process.exit(1);
  }
  const pack = await compileCharacterPack({ charId, layersDir, outPath });
  const activeLayers = Object.entries(pack.layers)
    .filter(([, v]) => Boolean(v))
    .map(([k]) => k);
  console.log(`[ok] compiled ${pack.name} (${charId}) v${pack.version} [${activeLayers.join(', ')}]`);
}
