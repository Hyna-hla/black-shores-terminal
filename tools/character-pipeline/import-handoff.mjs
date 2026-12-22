import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withHeadlessPage } from '../lib/chrome-cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const DEFAULT_HANDOFF_DIR = process.env.OMNI_HANDOFF_DIR || path.join(REPO_ROOT,'art','handoff','角色');
const DEFAULT_HEAL_DIR = process.env.OMNI_HEAL_DIR || path.join(REPO_ROOT,'art','heals');
const DEFAULT_WORK_DIR = path.join(REPO_ROOT, 'tools/character-pipeline/work');
const OUT_SIZE = 1024;

// Per-character exact sub-layer overrides (by sub-layer name in layers.json) and healing metadata.
// Default routing uses layers.json `key` (`backExtra`, `back`, `face`, `eyes`, `hair`, `frontExtra`).
export const CHAR_CONFIGS = [
  {
    folder: '01-守岸人',
    id: 'shorekeeper',
    compName: '守岸人.png',
    healPrefix: 'heal_01_shorekeeper_hair_',
    healCrownExpand: true,
    healCrownMaxYOffset: 30,
    healPatchNames: ['星空披纱', '白色帽檐', '帽沿下白蝶', '帽沿上白蝶'],
    healExtraBoxes: [[220, 220, 1050, 680]],
  },
  {
    folder: '02-爱弥斯',
    id: 'aemeath',
    compName: '爱弥斯.png',
    healPrefix: 'heal_02_aemeath_hair_',
    healPatchNames: ['羽翼', '羽形发夹'],
    healExtraBoxes: [[755, 360, 965, 650]],
    healReplaceEdgeAlpha: true,
    cleanAemeathClipSpot: true,
    cleanAemeathExtraPink: true,
    bridgeBackExtraArc: { x0: 985, y0: 205, cx: 1095, cy: 295, x1: 1125, y1: 435, width: 16, fill: '#9AF4FF', stroke: '#3AA6C8' },
    cleanBackCyanShards: true,
    extractAhoge: {
      mode: 'aemeath-loop',
    },
  },
  {
    folder: '03-清宵',
    id: 'qingxiao',
    compName: '清宵.png',
    bridgeBackExtraRod: { x0: 115, y0: 741, x1: 1128, y1: 739, width: 15, fill: '#88EAF0', stroke: '#356F95' },
    overrides: {
      '发顶翘发': 'ahoge',
      '额心旋纹': 'face',
      '右耳钉': 'face',
      '左耳钉': 'face',
      '右卷云玉坠': 'face',
      '左卷云玉坠': 'face',
      '右双环绳结': 'face',
      '左双环绳结': 'face',
      '右长垂带': 'face',
      '右短垂带': 'face',
      '左长垂带': 'face',
      '左短垂带': 'face',
    },
    cleanForeheadBlotch: true,
  },
  {
    folder: '04-莉莉',
    id: 'lily',
    compName: '莉莉.png',
    healPrefix: 'heal_04_lily_hair_',
    healCrownExpand: true,
    healPatchNames: ['蕾丝头纱', '右花苞', '右百合', '额心百合', '左花苞', '左百合', '主百合'],
    healExtraBoxes: [[180, 150, 1080, 520]],
  },
  {
    folder: '05-达妮娅',
    id: 'denia',
    compName: '达妮娅.png',
    healPrefix: 'heal_05_denia_hair_',
    healPatchNames: ['小人剪纸发箍', '蝴蝶结', '蓝宝石发夹', '菱纹上缎带', '菱纹右缎带', '垂带上段', '垂带下段'],
    cleanBackMagentaDisk: true,
    cleanHairStrayBlobs: true,
    cleanDeniaHeadbandPink: true,
    bridgeDetachedEars: true,
    cleanFaceLowerArtifacts: true,
    extractAhoge: {
      box: [520, 70, 730, 206],
      stemBox: [545, 202, 620, 224],
      skirtBox: [555, 214, 616, 238],
    },
  },
  {
    folder: '06-女漂泊者',
    id: 'rover-female',
    compName: '女漂泊者.png',
    healPrefix: 'heal_06_rover_female_hair_',
    healPatchNames: ['下金夹', '上金夹', '耳饰金扣'],
    extractAhoge: {
      box: [475, 65, 735, 194],
      stemBox: [604, 192, 660, 214],
      skirtBox: [606, 206, 658, 234],
    },
  },
  {
    folder: '07-男漂泊者',
    id: 'rover-male',
    compName: '男漂泊者.png',
    overrides: {
      '黑耳钉': 'face',
    },
    extractAhoge: {
      box: [560, 60, 765, 196],
      stemBox: [600, 194, 646, 224],
      skirtBox: [604, 210, 644, 246],
    },
  },
  {
    folder: '08-卡提希娅',
    id: 'cartethyia',
    compName: '卡提希娅.png',
    healPrefix: 'heal_08_cartethyia_hair_',
    healPatchNames: ['荆棘冠', '额心印记'],
    healExtraBoxes: [[120, 155, 1135, 535]],
    healReplaceEdgeAlpha: true,
    carveCenterForeheadSkin: { x0: 570, y0: 420, x1: 685, y1: 585 },
    overrides: {
      '额心印记': 'face',
      '右水滴坠 3': 'back',
      '右水滴坠 2': 'back',
      '右水滴坠 1': 'back',
      '左水滴坠 3': 'back',
      '左水滴坠 2': 'back',
      '左水滴坠 1': 'back',
      '右耳钉 5': 'back',
      '右耳钉 4': 'back',
      '右耳钉 3': 'back',
      '右耳钉 2': 'back',
      '右耳钉 1': 'back',
      '左耳钉 5': 'back',
      '左耳钉 4': 'back',
      '左耳钉 3': 'back',
      '左耳钉 2': 'back',
      '左耳钉 1': 'back',
    },
  },
  {
    folder: '09-尤诺',
    id: 'iuno',
    compName: '尤诺.png',
    tuckBackExtraRoots: [
      { x0: 170, y0: 725, x1: 265, y1: 660, width: 38, fill: '#2B2B3C', stroke: '#1B1B2A' },
      { x0: 1084, y0: 725, x1: 989, y1: 660, width: 38, fill: '#2B2B3C', stroke: '#1B1B2A' },
    ],
    overrides: {
      '右马尾吊坠': 'back',
      '左马尾吊坠': 'back',
      '右铆钉 1': 'back',
      '左铆钉 1': 'back',
      '右铆钉 2': 'back',
      '左铆钉 2': 'back',
      '右铆钉 3': 'back',
      '左铆钉 3': 'back',
      '右铆钉 4': 'back',
      '左铆钉 4': 'back',
    },
    extractAhoge: {
      box: [530, 85, 730, 214],
      stemBox: [586, 212, 636, 238],
      skirtBox: [590, 226, 634, 254],
    },
  },
  {
    folder: '10-莫宁',
    id: 'mornye',
    compName: '莫宁.png',
    healPrefix: 'heal_10_mornye_hair_',
    healPatchNames: ['下三角发夹', '上三角发夹', '画面左眼 · 透发'],
    healExtraBoxes: [[370, 620, 575, 860]], // Full viewer-left bang curtain over left eye
    mirrorRightEyeToLeft: { leftBox: [432, 672, 96, 166], rightBox: [734, 672, 95, 166] },
    cleanBackEarringGhosts: ['右三角耳环', '左三角耳环'],
    overrides: {
      '宝石细环': 'ignore',
      '画面左眼 · 透发': 'ignore',
      '右三角耳环': 'face',
      '左三角耳环': 'face',
      '右紫色垂带': 'face',
      '左紫色垂带': 'face',
      '右金耳钉': 'face',
      '左金耳钉': 'face',
    },
    renderMornyeHolographicHalo: true,
    padTopCanvas: { padPx: 160, dy: 150 },
  },
  {
    folder: '24-西格莉卡·双辫备选',
    id: 'sigrika',
    compName: '西格莉卡·双辫备选.png',
    overrides: {
      '紫流苏': 'backExtra',
      '左辫发绳': 'hair',
      '右辫发绳': 'hair',
      '额侧下珠': 'hair',
      '额侧上珠': 'hair',
      '右耳环二': 'face',
      '右耳环一': 'face',
    },
    fixSigrikaEarTipsAndRibbons: true,
    cleanBackWhiteShards: true,
    bridgeDetachedEars: true,
    cleanFaceLowerArtifacts: true,
    extractAhoge: {
      box: [500, 35, 735, 192],
      stemBox: [574, 190, 628, 214],
      skirtBox: [578, 204, 624, 234],
      cleanSigrikaLoopWhite: true,
    },
  },
  {
    folder: '12-胡桃',
    id: 'hutao',
    compName: '胡桃.png',
    healPrefix: 'heal_12_hutao_hair_',
    healCrownExpand: true,
    healPatchNames: ['乌帽', '帽牌', '梅枝', '中梅花', '外梅花', '下梅花', '紫色绳结'],
    healExtraBoxes: [[150, 140, 1080, 520]],
  },
  {
    folder: '13-祀',
    id: 'si',
    compName: '祀.png',
    healPrefix: 'heal_13_si_hair_',
    healPatchNames: ['金属发箍', '中央徽记', '右晶角', '左晶角'],
    overrides: {
      '右发髻簪': 'back',
      '左发髻簪': 'back',
    },
  },
  {
    folder: '14-丰川祥子',
    id: 'sakiko',
    compName: '丰川祥子.png',
    tuckBackExtraRoots: [
      { x0: 158, y0: 575, x1: 235, y1: 505, width: 32, fill: '#303443', stroke: '#1E202B' },
      { x0: 1096, y0: 575, x1: 1019, y1: 505, width: 32, fill: '#303443', stroke: '#1E202B' },
    ],
    overrides: {
      '右短垂带': 'back',
      '左短垂带': 'back',
      '右前侧丝带': 'back',
      '左前侧丝带': 'back',
      '右后侧丝带': 'back',
      '左后侧丝带': 'back',
      '右发结': 'back',
      '左发结': 'back',
    },
    bridgeDetachedEars: true,
  },
  {
    folder: '15-若叶睦',
    id: 'mutsumi',
    compName: '若叶睦.png',
    bridgeDetachedEars: true,
    // Original 1254px sheet. Clean strand samples above/below each ear.
    earUnderpaint: [[218, 621, 321, 841], [920, 619, 1031, 847]],
    preserveOuterLockGap: 0.155,
    jawInset: 0.054,
    cleanSideLockStubs: true,
  },
  {
    folder: '16-银狼',
    id: 'silver-wolf',
    compName: '银狼.png',
    healPrefix: 'heal_16_silver_wolf_hair_',
    healPatchNames: ['护目镜', '发结右翼', '发结左翼', '蝴蝶结扣'],
    healExtraBoxes: [[380, 345, 970, 590]],
    extractAhoge: {
      box: [622, 140, 785, 238],
      stemBox: [634, 236, 668, 260],
      skirtBox: [636, 248, 666, 278],
    },
  },
  {
    folder: '17-绯英',
    id: 'feiying',
    compName: '绯英.png',
    overrides: {
      '红结心': 'backExtra',
    },
    healFeiyingBackBowHole: true,
    cleanFaceLowerArtifacts: true,
    cleanHairTopRedSpecks: true,
  },
  {
    folder: '18-黍',
    id: 'shu',
    compName: '黍.png',
    bridgeBackExtraRod: { x0: 150, y0: 782, x1: 1105, y1: 774, width: 20, fill: '#7B5038', stroke: '#462A1B' },
    cleanShuBackExtraYellowHair: true,
    overrides: {
      '右耳钉': 'back',
      '左耳钉': 'back',
      '右赤金耳坠': 'back',
      '左赤金耳坠': 'back',
    },
  },
  {
    folder: '19-史尔特尔',
    id: 'surtr',
    compName: '史尔特尔.png',
  },
  {
    folder: '20-莫菲丝',
    id: 'morpheus',
    compName: '莫菲丝.png',
    healPrefix: 'heal_20_morpheus_hair_',
    healPatchNames: ['下右结翼', '下左结翼', '上右结翼', '上左结翼', '风车扣'],
    healExtraBoxes: [[210, 250, 625, 650]],
    healReplaceEdgeAlpha: true,
    overrides: {
      '右耳晶坠': 'back',
      '右耳装饰扣': 'back',
    },
    bridgeDetachedEars: true,
  },
  {
    folder: '21-灰姑娘',
    id: 'cinderella',
    compName: '灰姑娘.png',
    cleanHairUnderBeret: ['贝雷帽', '帽后缎带'],
    healCinderellaBeretBackExtra: true,
    cleanFaceLowerArtifacts: true,
    extractAhoge: {
      box: [560, 65, 735, 236],
      stemBox: [678, 232, 720, 266],
      skirtBox: [680, 248, 718, 280],
      cleanSpeckBox: [705, 138, 735, 165],
    },
  },
  {
    folder: '22-曳尔沐',
    id: 'elyms',
    compName: '曳尔沐.png',
    healPrefix: 'heal_22_elyms_hair_',
    healPatchNames: ['像素发夹', '黑发夹'],
    overrides: {
      '右蓝色垂带': 'back',
      '左蓝色垂带': 'back',
      '右蓝色蝴蝶结': 'back',
      '左蓝色蝴蝶结': 'back',
    },
    cleanFaceLowerArtifacts: true,
    extractAhoge: {
      box: [535, 35, 890, 228],
      stemBox: [592, 226, 638, 252],
      skirtBox: [596, 240, 636, 272],
    },
  },
  {
    folder: '23-安魂曲',
    id: 'lacrimosa',
    compName: '安魂曲.png',
    healPrefix: 'heal_23_lacrimosa_hair_',
    healPatchNames: ['交叉发夹', '红心发夹'],
    extractAhoge: {
      box: [550, 55, 825, 228],
      stemBox: [608, 226, 650, 264],
      skirtBox: [612, 248, 648, 282],
    },
  },
];

function findHealFile(healDir, prefix) {
  if (!prefix || !fs.existsSync(healDir)) return null;
  const files = fs
    .readdirSync(healDir)
    .filter((f) => f.startsWith(prefix) && /\.(jpg|jpeg|png|webp)$/i.test(f))
    .sort();
  return files.length ? path.join(healDir, files[files.length - 1]) : null;
}

function startStaticFileServer(roots) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const parts = urlPath.replace(/^\/+/, '').split('/');
      const key = parts.shift();
      const root = roots[key];
      if (!root) { res.writeHead(404); res.end(); return; }
      const full = path.resolve(root, ...parts);
      if (!full.startsWith(path.resolve(root)) || !fs.existsSync(full)) {
        res.writeHead(404); res.end(); return;
      }
      const ext = path.extname(full).toLowerCase();
      const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png';
      res.writeHead(200, { 'Content-Type': mime, 'Access-Control-Allow-Origin': '*' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

function saveDataUrlPng(dataUrl, destPath) {
  const b64 = dataUrl.replace(/^data:image\/png;base64,/, '');
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, Buffer.from(b64, 'base64'));
}

export async function importHandoffCharacters({
  handoffDir = DEFAULT_HANDOFF_DIR,
  healDir = DEFAULT_HEAL_DIR,
  workDir = DEFAULT_WORK_DIR,
  onlyIds = null,
} = {}) {
  const targets = onlyIds?.length
    ? CHAR_CONFIGS.filter((c) => onlyIds.includes(c.id))
    : CHAR_CONFIGS;

  const summary = [];
  const { server, baseUrl } = await startStaticFileServer({ handoff: handoffDir, heal: healDir });
  const toHandoffUrl = (rel) => `${baseUrl}/handoff/${rel.split(/[\\/]/).map(encodeURIComponent).join('/')}`;
  const toHealUrl = (absFile) => `${baseUrl}/heal/${encodeURIComponent(path.basename(absFile))}`;

  try {
  await withHeadlessPage(async ({ navigate, evaluate }) => {
    await navigate('/tools/poses.html?y=0&p=0&s=48');
    await evaluate(`(() => {
      // Reusable pure-JS image helpers inside the browser context (fast typed arrays)
      const BIG = 1e10;
      const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
      const smoothstep = (a, b, x) => {
        const t = clamp01((x - a) / (b - a));
        return t * t * (3 - 2 * t);
      };
      const SRGB = new Float32Array(256).map((_, i) => {
        const c = i / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      const fLab = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
      function rgbToLab(r, g, b) {
        const R = SRGB[Math.max(0, Math.min(255, Math.round(r)))];
        const G = SRGB[Math.max(0, Math.min(255, Math.round(g)))];
        const B = SRGB[Math.max(0, Math.min(255, Math.round(b)))];
        const X = fLab((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
        const Y = fLab(0.2126 * R + 0.7152 * G + 0.0722 * B);
        const Z = fLab((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
        return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
      }
      function dt1d(f, fi, n, d, di, v, z) {
        let k = 0;
        v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
        for (let q = 1; q < n; q++) {
          let p = v[k];
          let s = (f[q] + q * q - (f[p] + p * p)) / (2 * (q - p));
          while (s <= z[k]) {
            k--; p = v[k];
            s = (f[q] + q * q - (f[p] + p * p)) / (2 * (q - p));
          }
          k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
        }
        k = 0;
        for (let q = 0; q < n; q++) {
          while (z[k + 1] < q) k++;
          const p = v[k];
          d[q] = (q - p) * (q - p) + f[p];
          di[q] = fi[p];
        }
      }
      function edt(mask, w, h) {
        const n = w * h, m = Math.max(w, h);
        const f = new Float64Array(m), fi = new Int32Array(m), d = new Float64Array(m), di = new Int32Array(m);
        const v = new Int32Array(m), z = new Float64Array(m + 1);
        const cD = new Float32Array(n), cI = new Int32Array(n);
        for (let x = 0; x < w; x++) {
          for (let y = 0; y < h; y++) { const k = y * w + x; f[y] = mask[k] ? 0 : BIG; fi[y] = k; }
          dt1d(f, fi, h, d, di, v, z);
          for (let y = 0; y < h; y++) { cD[y * w + x] = d[y]; cI[y * w + x] = di[y]; }
        }
        const d2 = new Float32Array(n), near = new Int32Array(n);
        for (let y = 0; y < h; y++) {
          const o = y * w;
          for (let x = 0; x < w; x++) { f[x] = cD[o + x]; fi[x] = cI[o + x]; }
          dt1d(f, fi, w, d, di, v, z);
          for (let x = 0; x < w; x++) { d2[o + x] = d[x]; near[o + x] = di[x]; }
        }
        return { d2, near };
      }
      function dilate(mask, w, h, r) {
        if (r <= 0) return Uint8Array.from(mask);
        const { d2 } = edt(mask, w, h);
        const r2 = r * r, out = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) if (d2[i] <= r2) out[i] = 1;
        return out;
      }
      function erode(mask, w, h, r) {
        if (r <= 0) return Uint8Array.from(mask);
        const inv = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) inv[i] = mask[i] ? 0 : 1;
        const { d2 } = edt(inv, w, h);
        const r2 = r * r, out = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) if (mask[i] && d2[i] > r2) out[i] = 1;
        return out;
      }
      function boxBlur1d(src, dst, w, h, r, horiz) {
        const win = 2 * r + 1;
        if (horiz) {
          for (let y = 0; y < h; y++) {
            const o = y * w;
            let sum = src[o] * (r + 1);
            for (let x = 1; x <= r; x++) sum += src[o + Math.min(w - 1, x)];
            for (let x = 0; x < w; x++) {
              dst[o + x] = sum / win;
              sum += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)];
            }
          }
        } else {
          for (let x = 0; x < w; x++) {
            let sum = src[x] * (r + 1);
            for (let y = 1; y <= r; y++) sum += src[Math.min(h - 1, y) * w + x];
            for (let y = 0; y < h; y++) {
              dst[y * w + x] = sum / win;
              sum += src[Math.min(h - 1, y + r + 1) * w + x] - src[Math.max(0, y - r) * w + x];
            }
          }
        }
      }
      function blurFloat(src, w, h, r) {
        if (r <= 0) return Float32Array.from(src);
        let a = Float32Array.from(src), b = new Float32Array(w * h);
        for (let pass = 0; pass < 2; pass++) {
          boxBlur1d(a, b, w, h, r, true);
          boxBlur1d(b, a, w, h, r, false);
        }
        return a;
      }
      function labelMask(mask, w, h) {
        const n = w * h, lb = new Int32Array(n), q = new Int32Array(n), comps = [];
        let id = 0;
        for (let i = 0; i < n; i++) {
          if (!mask[i] || lb[i]) continue;
          id++;
          let qh = 0, qt = 0;
          lb[i] = id; q[qt++] = i;
          let x0 = w, x1 = 0, y0 = h, y1 = 0, sx = 0, sy = 0, area = 0;
          while (qh < qt) {
            const p = q[qh++], px = p % w, py = (p / w) | 0;
            if (px < x0) x0 = px; if (px > x1) x1 = px;
            if (py < y0) y0 = py; if (py > y1) y1 = py;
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
      function fillHolesMask(mask, w, h) {
        const n = w * h, out = new Uint8Array(n), q = new Int32Array(n);
        let qh = 0, qt = 0;
        const push = (i) => { if (!mask[i] && !out[i]) { out[i] = 1; q[qt++] = i; } };
        for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
        for (let y = 1; y < h - 1; y++) { push(y * w); push(y * w + w - 1); }
        while (qh < qt) {
          const p = q[qh++], px = p % w;
          if (px > 0) push(p - 1);
          if (px < w - 1) push(p + 1);
          if (p >= w) push(p - w);
          if (p < n - w) push(p + w);
        }
        const filled = new Uint8Array(n);
        for (let i = 0; i < n; i++) filled[i] = out[i] ? 0 : 1;
        return filled;
      }
      function loadImg(src) {
        return new Promise((res, rej) => {
          const im = new Image();
          im.crossOrigin = 'anonymous';
          im.onload = () => res(im);
          im.onerror = () => rej(new Error('Failed to load image: ' + String(src).slice(0, 120)));
          im.src = src;
        });
      }
      function makeCanvas(w, h) {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        return c;
      }
      function compositeImages(imgs, w, h) {
        const c = makeCanvas(w, h);
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingQuality = 'high';
        for (const im of imgs) ctx.drawImage(im, 0, 0, w, h);
        return ctx.getImageData(0, 0, w, h);
      }
      function dataToCanvas(id) {
        const c = makeCanvas(id.width, id.height);
        c.getContext('2d').putImageData(id, 0, 0);
        return c;
      }
      function scaleCanvasToPng(srcCanvas, outSize) {
        const out = makeCanvas(outSize, outSize);
        const ctx = out.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(srcCanvas, 0, 0, outSize, outSize);
        return out.toDataURL('image/png');
      }
      function hasNonEmpty(id) {
        const d = id.data;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 4) return true;
        return false;
      }
      function medianVal(arr) {
        if (!arr.length) return 0;
        const s = Float64Array.from(arr).sort();
        return s[s.length >> 1];
      }
      function overOnto(dstId, srcId) {
        const dst = dstId.data, src = srcId.data;
        for (let i = 0; i < dst.length; i += 4) {
          const sa = src[i + 3] / 255;
          if (sa <= 0) continue;
          const da = dst[i + 3] / 255;
          const oa = sa + da * (1 - sa);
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
          const da = dst[i + 3] / 255;
          const sa = src[i + 3] / 255;
          if (sa <= 0) continue;
          const oa = da + sa * (1 - da);
          if (oa > 1e-4) {
            dst[i] = Math.round((dst[i] * da + src[i] * sa * (1 - da)) / oa);
            dst[i + 1] = Math.round((dst[i + 1] * da + src[i + 1] * sa * (1 - da)) / oa);
            dst[i + 2] = Math.round((dst[i + 2] * da + src[i + 2] * sa * (1 - da)) / oa);
          }
          dst[i + 3] = Math.round(oa * 255);
        }
      }
      function keyWhiteBg(id, tol = 24) {
        const w = id.width, h = id.height, n = w * h, d = id.data;
        const isBg = new Uint8Array(n), q = new Int32Array(n);
        let qh = 0, qt = 0;
        const match = (i) => {
          const k = i * 4;
          return d[k + 3] < 128 || Math.hypot(255 - d[k], 255 - d[k + 1], 255 - d[k + 2]) <= tol;
        };
        const push = (i) => { if (!isBg[i] && match(i)) { isBg[i] = 1; q[qt++] = i; } };
        for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
        for (let y = 1; y < h - 1; y++) { push(y * w); push(y * w + w - 1); }
        while (qh < qt) {
          const p = q[qh++], px = p % w;
          if (px > 0) push(p - 1);
          if (px < w - 1) push(p + 1);
          if (p >= w) push(p - w);
          if (p < n - w) push(p + w);
        }
        // Soft anti-aliased fringe along white boundary
        const bgDil = dilate(isBg, w, h, 2);
        const alpha = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          if (isBg[i]) { alpha[i] = 0; continue; }
          if (bgDil[i]) {
            const k = i * 4;
            const dist = Math.hypot(255 - d[k], 255 - d[k + 1], 255 - d[k + 2]);
            alpha[i] = smoothstep(tol * 0.7, tol * 2.2, dist);
          } else {
            alpha[i] = 1;
          }
        }
        return alpha;
      }

      window.__importHandoffChar = async (payload) => {
        const { cfg, size, compUrl, healUrl, bucketUrls, namedUrls, outSize } = payload;
        const W = size[0], H = size[1], N = W * H;
        const log = [];

        const loadAll = async (urls) => Promise.all(urls.map(loadImg));
        const [compImg, backExtraImgs, backBaseImgs, backAttachImgs, faceBaseImgs, faceAttachImgs, eyeImgs, hairBaseImgs, hairAttachImgs, frontExtraImgs, ahogeImgs] =
          await Promise.all([
            loadImg(compUrl),
            loadAll(bucketUrls.backExtra),
            loadAll(bucketUrls.backBase),
            loadAll(bucketUrls.backAttach),
            loadAll(bucketUrls.faceBase),
            loadAll(bucketUrls.faceAttach),
            loadAll(bucketUrls.eyes),
            loadAll(bucketUrls.hairBase),
            loadAll(bucketUrls.hairAttach),
            loadAll(bucketUrls.frontExtra),
            loadAll(bucketUrls.ahoge || []),
          ]);

        const compId = compositeImages([compImg], W, H);
        const backExtraId = compositeImages(backExtraImgs, W, H);
        const backId = compositeImages(backBaseImgs, W, H);
        const faceId = compositeImages(faceBaseImgs, W, H);
        let eyesId = compositeImages(eyeImgs, W, H);
        const hairId = compositeImages(hairBaseImgs, W, H);
        const frontExtraId = compositeImages(frontExtraImgs, W, H);
        const ahogeId = compositeImages(ahogeImgs, W, H);

        // ── 0. Mornye: Copy clean viewer-right eye directly onto exact viewer-left eye box
        // (no horizontal flip so top-left main catchlight direction matches all 23 characters!) ──
        if (cfg.mirrorRightEyeToLeft && eyeImgs.length >= 1) {
          const { leftBox, rightBox } = cfg.mirrorRightEyeToLeft;
          const c = makeCanvas(W, H);
          const cx = c.getContext('2d', { willReadFrequently: true });
          cx.imageSmoothingQuality = 'high';
          // Draw clean right eye as-is
          cx.drawImage(eyeImgs[0], 0, 0, W, H);
          // Copy right eye without flipping into exact leftBox so catchlight stays top-left
          cx.drawImage(
            eyeImgs[0],
            rightBox[0], rightBox[1], rightBox[2], rightBox[3],
            leftBox[0], leftBox[1], leftBox[2], leftBox[3]
          );
          eyesId = cx.getImageData(0, 0, W, H);
          log.push('copied-left-eye');
        }

        // Measure face skin tone and eye bounds first
        const eyeMask = new Uint8Array(N);
        let eyeY0 = H, eyeY1 = 0;
        for (let i = 0; i < N; i++) {
          if (eyesId.data[i * 4 + 3] > 128) {
            eyeMask[i] = 1;
            const y = (i / W) | 0;
            if (y < eyeY0) eyeY0 = y;
            if (y > eyeY1) eyeY1 = y;
          }
        }
        const eyeMidY = eyeY1 > eyeY0 ? (eyeY0 + eyeY1) / 2 : H * 0.55;

        // Skin median from lower-center face (below eyes, central 50% width -> zero blush)
        const fMask0 = new Uint8Array(N);
        let fx0 = W, fx1 = 0, fy0 = H, fy1 = 0;
        for (let i = 0; i < N; i++) {
          if (faceId.data[i * 4 + 3] > 200) {
            fMask0[i] = 1;
            const x = i % W, y = (i / W) | 0;
            if (x < fx0) fx0 = x; if (x > fx1) fx1 = x;
            if (y < fy0) fy0 = y; if (y > fy1) fy1 = y;
          }
        }
        const fcx = (fx0 + fx1) / 2;
        const sR = [], sG = [], sB = [];
        for (let y = Math.floor(eyeMidY + 25); y < Math.floor(fy1 - 15); y++) {
          for (let x = Math.floor(fcx - 70); x <= Math.ceil(fcx + 70); x++) {
            const k = (y * W + x) * 4;
            if (faceId.data[k + 3] > 240) {
              sR.push(faceId.data[k]); sG.push(faceId.data[k + 1]); sB.push(faceId.data[k + 2]);
            }
          }
        }
        const skinRGB = [medianVal(sR) || 252, medianVal(sG) || 240, medianVal(sB) || 235];
        const skinLab = rgbToLab(...skinRGB);

        // ── 1. AI Hair Healing (subpixel registration + patch-only feathered blend) ──
        if (healUrl) {
          const healImg = await loadImg(healUrl);
          // Build patchMask from named accessory layers + optional extra boxes
          const patchRaw = new Uint8Array(N);
          for (const name of (cfg.healPatchNames || [])) {
            const u = namedUrls[name];
            if (!u) continue;
            const im = await loadImg(u);
            const id = compositeImages([im], W, H);
            for (let i = 0; i < N; i++) if (id.data[i * 4 + 3] > 20) patchRaw[i] = 1;
          }
          for (const box of (cfg.healExtraBoxes || [])) {
            const [bx0, by0, bx1, by1] = box;
            for (let y = Math.max(0, by0); y < Math.min(H, by1); y++) {
              for (let x = Math.max(0, bx0); x < Math.min(W, bx1); x++) {
                patchRaw[y * W + x] = 1;
              }
            }
          }
          const patchDil = dilate(patchRaw, W, H, 10);

          // Coarse-to-fine subpixel alignment of healImg onto compId on unoccluded face+hair pixels!
          const S = 256;
          const kDown = S / W;
          const cRef = makeCanvas(S, S);
          const ctxRef = cRef.getContext('2d', { willReadFrequently: true });
          ctxRef.fillStyle = '#FFFFFF';
          ctxRef.fillRect(0, 0, S, S);
          ctxRef.drawImage(compImg, 0, 0, S, S);
          const refD = ctxRef.getImageData(0, 0, S, S).data;

          // Build reliable weight mask at S×S: visible non-white pixels outside patchDil
          const wMask = new Uint8Array(S * S);
          for (let y = 0; y < S; y++) {
            const sy = Math.min(H - 1, Math.round(y / kDown));
            for (let x = 0; x < S; x++) {
              const sx = Math.min(W - 1, Math.round(x / kDown));
              const gi = sy * W + sx;
              if (patchDil[gi]) continue;
              if (compId.data[gi * 4 + 3] < 200) continue;
              if (frontExtraId.data[gi * 4 + 3] > 20 || backExtraId.data[gi * 4 + 3] > 20) continue;
              wMask[y * S + x] = 1;
            }
          }
          const cTry = makeCanvas(S, S);
          const ctxTry = cTry.getContext('2d', { willReadFrequently: true });
          const evalAlign = (sc, dx, dy) => {
            ctxTry.fillStyle = '#FFFFFF';
            ctxTry.fillRect(0, 0, S, S);
            const dw = S * sc, dh = S * sc;
            ctxTry.drawImage(healImg, (S - dw) / 2 + dx * kDown, (S - dh) / 2 + dy * kDown, dw, dh);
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

          let best = { sc: 1, dx: 0, dy: 0, err: evalAlign(1, 0, 0) };
          // Stage 1: broad search (±4% scale, ±24px shift)
          for (let sc = 0.96; sc <= 1.041; sc += 0.01) {
            for (let dy = -24; dy <= 24; dy += 6) {
              for (let dx = -24; dx <= 24; dx += 6) {
                const err = evalAlign(sc, dx, dy);
                if (err < best.err) best = { sc, dx, dy, err };
              }
            }
          }
          // Stage 2: medium refine
          {
            const b = { ...best };
            for (let sc = b.sc - 0.012; sc <= b.sc + 0.0121; sc += 0.004) {
              for (let dy = b.dy - 6; dy <= b.dy + 6; dy += 2) {
                for (let dx = b.dx - 6; dx <= b.dx + 6; dx += 2) {
                  const err = evalAlign(sc, dx, dy);
                  if (err < best.err) best = { sc, dx, dy, err };
                }
              }
            }
          }
          // Stage 3: fine subpixel refine
          {
            const b = { ...best };
            for (let sc = b.sc - 0.004; sc <= b.sc + 0.0041; sc += 0.002) {
              for (let dy = b.dy - 2; dy <= b.dy + 2; dy += 1) {
                for (let dx = b.dx - 2; dx <= b.dx + 2; dx += 1) {
                  const err = evalAlign(sc, dx, dy);
                  if (err < best.err) best = { sc, dx, dy, err };
                }
              }
            }
          }
          log.push('heal-align=' + best.sc.toFixed(3) + ',' + best.dx + ',' + best.dy + ',err=' + best.err.toFixed(1));

          // Render aligned healImg at full W×H
          const cHeal = makeCanvas(W, H);
          const ctxHeal = cHeal.getContext('2d', { willReadFrequently: true });
          ctxHeal.fillStyle = '#FFFFFF';
          ctxHeal.fillRect(0, 0, W, H);
          ctxHeal.imageSmoothingQuality = 'high';
          const dw = W * best.sc, dh = H * best.sc;
          ctxHeal.drawImage(healImg, (W - dw) / 2 + best.dx, (H - dh) / 2 + best.dy, dw, dh);
          const healId = ctxHeal.getImageData(0, 0, W, H);
          const healAlpha = keyWhiteBg(healId, 22);

          // Local color gain matching on boundary ring right outside patchDil (visible hair pixels)
          const outerRing = dilate(patchDil, W, H, 16);
          const ratios = [[], [], []];
          for (let i = 0; i < N; i++) {
            if (!outerRing[i] || patchDil[i]) continue;
            if (hairId.data[i * 4 + 3] < 245 || healAlpha[i] < 0.95) continue;
            const k = i * 4;
            if (healId.data[k] > 20 && hairId.data[k] > 20) {
              ratios[0].push(hairId.data[k] / healId.data[k]);
              ratios[1].push(hairId.data[k + 1] / healId.data[k + 1]);
              ratios[2].push(hairId.data[k + 2] / healId.data[k + 2]);
            }
          }
          const gain = [0, 1, 2].map((ch) => {
            if (ratios[ch].length < 40) return 1;
            return Math.max(0.92, Math.min(1.08, medianVal(ratios[ch])));
          });

          // Build soft feathered blend weight from patchDil
          const featherW = blurFloat(Float32Array.from(patchDil), W, H, 4);
          const hd = hairId.data, td = healId.data;
          const hRawMask = new Uint8Array(N);
          for (let i = 0; i < N; i++) if (hd[i * 4 + 3] > 20) hRawMask[i] = 1;
          const hFilledMask = fillHolesMask(hRawMask, W, H);
          for (let i = 0; i < N; i++) {
            const wgt = featherW[i];
            if (wgt <= 0.005) continue;
            const k = i * 4;
            const tr = Math.min(255, td[k] * gain[0]);
            const tg = Math.min(255, td[k + 1] * gain[1]);
            const tb = Math.min(255, td[k + 2] * gain[2]);
            const ta = healAlpha[i];
            const isEnclosedHole = hFilledMask[i] && hd[k + 3] < 220;
            if (cfg.healCrownExpand) {
              // For hat/veil characters (Shorekeeper, Lily, Hu Tao), replace BOTH RGB and crown alpha
              // in the upper head crown region while keeping original lower hair intact!
              const y = (i / W) | 0;
              const yLimit = eyeMidY - 40 + (cfg.healCrownMaxYOffset || 0);
              if (y < yLimit) {
                const oa = hd[k + 3] / 255;
                const pxLab = rgbToLab(tr, tg, tb);
                const isSkin = Math.hypot(pxLab[0] - skinLab[0], pxLab[1] - skinLab[1], pxLab[2] - skinLab[2]) < 14 && faceId.data[k + 3] > 200;
                const targetA = isSkin ? oa : ta;
                const na = oa * (1 - wgt) + targetA * wgt;
                if (na > 0.01) {
                  if (oa < 0.05) {
                    hd[k] = Math.round(tr); hd[k + 1] = Math.round(tg); hd[k + 2] = Math.round(tb);
                  } else {
                    hd[k] = Math.round(hd[k] * (1 - wgt) + tr * wgt);
                    hd[k + 1] = Math.round(hd[k + 1] * (1 - wgt) + tg * wgt);
                    hd[k + 2] = Math.round(hd[k + 2] * (1 - wgt) + tb * wgt);
                  }
                }
                hd[k + 3] = Math.round(clamp01(na) * 255);
              } else if (hd[k + 3] > 10 && ta > 0.5) {
                hd[k] = Math.round(hd[k] * (1 - wgt) + tr * wgt);
                hd[k + 1] = Math.round(hd[k + 1] * (1 - wgt) + tg * wgt);
                hd[k + 2] = Math.round(hd[k + 2] * (1 - wgt) + tb * wgt);
              }
            } else if (isEnclosedHole && ta > 0.8) {
              // Fill enclosed accessory-cutout holes inside hair.png (e.g. under goggles/crown) with clean healed hair
              const pxLab = rgbToLab(tr, tg, tb);
              const isSkin = Math.hypot(pxLab[0] - skinLab[0], pxLab[1] - skinLab[1], pxLab[2] - skinLab[2]) < 15 && faceId.data[k + 3] > 200;
              if (!isSkin) {
                hd[k] = Math.round(tr);
                hd[k + 1] = Math.round(tg);
                hd[k + 2] = Math.round(tb);
                hd[k + 3] = Math.round(Math.max(hd[k + 3], ta * 255));
              }
            } else if (cfg.healReplaceEdgeAlpha) {
              // Morpheus / Aemeath / Cartethyia: accessory stuck slightly beyond hair edge
              const oa = hd[k + 3] / 255;
              if (oa > 0.02) {
                if (ta > 0.25) {
                  hd[k] = Math.round(hd[k] * (1 - wgt) + tr * wgt);
                  hd[k + 1] = Math.round(hd[k + 1] * (1 - wgt) + tg * wgt);
                  hd[k + 2] = Math.round(hd[k + 2] * (1 - wgt) + tb * wgt);
                } else {
                  hd[k + 3] = Math.round(oa * (1 - wgt) * 255);
                }
              }
            } else {
              // Standard patch: replace RGB ONLY inside existing hair.png alpha (preserving original hair silhouette 100%!)
              if (hd[k + 3] > 4 && ta > 0.4) {
                hd[k] = Math.round(hd[k] * (1 - wgt) + tr * wgt);
                hd[k + 1] = Math.round(hd[k + 1] * (1 - wgt) + tg * wgt);
                hd[k + 2] = Math.round(hd[k + 2] * (1 - wgt) + tb * wgt);
              }
            }
          }

          // Cartethyia: carve out skin pixels inside center forehead A-gap so face's forehead star mark shows cleanly!
          if (cfg.carveCenterForeheadSkin) {
            const { x0, y0, x1, y1 } = cfg.carveCenterForeheadSkin;
            const skinGap = new Uint8Array(N);
            for (let y = y0; y <= y1; y++) {
              for (let x = x0; x <= x1; x++) {
                const i = y * W + x, k = i * 4;
                if (hd[k + 3] < 20) continue;
                const pL = rgbToLab(td[k], td[k + 1], td[k + 2]);
                const de = Math.hypot(pL[0] - skinLab[0], pL[1] - skinLab[1], pL[2] - skinLab[2]);
                if (de < 16) skinGap[i] = 1;
              }
            }
            const softGap = blurFloat(Float32Array.from(skinGap), W, H, 1);
            for (let y = y0; y <= y1; y++) {
              for (let x = x0; x <= x1; x++) {
                const i = y * W + x;
                if (softGap[i] > 0.05) {
                  hd[i * 4 + 3] = Math.round(hd[i * 4 + 3] * (1 - softGap[i]));
                }
              }
            }
            log.push('carved-forehead-gap');
          }
        }

        // ── 1b. Minor hair.png cleanups (Denia stray ribbons, Feiying top red specks, Cinderella beret corner) ──
        if (cfg.cleanHairStrayBlobs) {
          // Keep ONLY the largest connected component of hair.png (removes floating ribbon bits upper-right)
          // and trim tiny vivid-blue ribbon sliver sticking off lower-left hair
          const hMask = new Uint8Array(N);
          for (let i = 0; i < N; i++) if (hairId.data[i * 4 + 3] > 32) hMask[i] = 1;
          const { lb, comps } = labelMask(hMask, W, H);
          const biggest = comps.reduce((a, b) => (b.area > a.area ? b : a), { id: 0, area: 0 });
          for (let i = 0; i < N; i++) {
            if (lb[i] && lb[i] !== biggest.id) hairId.data[i * 4 + 3] = 0;
          }
          // Trim blue ribbon bit on Denia's left lower spiral (x < 350, y > 700)
          for (let y = 700; y < H; y++) {
            for (let x = 0; x < 380; x++) {
              const k = (y * W + x) * 4;
              if (hairId.data[k + 3] > 20 && hairId.data[k + 2] - hairId.data[k] > 35) {
                hairId.data[k + 3] = 0;
              }
            }
          }
          log.push('cleaned-denia-hair-strays');
        }
        if (cfg.cleanHairTopRedSpecks) {
          // Feiying: tiny dark-red bow base nubs along very top crown (y < 435)
          const bad = new Uint8Array(N);
          for (let y = 280; y < 445; y++) {
            for (let x = 350; x < 920; x++) {
              const i = y * W + x, k = i * 4;
              const r = hairId.data[k], g = hairId.data[k + 1], b = hairId.data[k + 2], a = hairId.data[k + 3];
              if (a > 10 && r > g + 15 && g < 115 && b < 130) bad[i] = 1;
            }
          }
          const badDil = dilate(bad, W, H, 3);
          for (let i = 0; i < N; i++) {
            if (badDil[i]) hairId.data[i * 4 + 3] = 0;
          }
          log.push('cleaned-feiying-red-specks');
        }
        if (cfg.cleanHairUnderBeret) {
          // Cinderella: remove dark charcoal beret/ribbon corner peeking on viewer-left of hair.png
          const names = Array.isArray(cfg.cleanHairUnderBeret) ? cfg.cleanHairUnderBeret : [cfg.cleanHairUnderBeret];
          const bMask = new Uint8Array(N);
          for (const nm of names) {
            if (!namedUrls[nm]) continue;
            const im = await loadImg(namedUrls[nm]);
            const id = compositeImages([im], W, H);
            for (let i = 0; i < N; i++) if (id.data[i * 4 + 3] > 20) bMask[i] = 1;
          }
          const bDil = dilate(bMask, W, H, 28);
          for (let i = 0; i < N; i++) {
            const x = i % W, y = (i / W) | 0;
            const inCorner = x >= 115 && x <= 285 && y >= 335 && y <= 500;
            if (!bDil[i] && !inCorner) continue;
            const k = i * 4;
            if (hairId.data[k + 3] < 10) continue;
            const r = hairId.data[k], g = hairId.data[k + 1], b = hairId.data[k + 2];
            const luma = 0.299 * r + 0.587 * g + 0.114 * b;
            // Beret/ribbon is dark charcoal grey (low saturation/luma); Cinderella hair is bright sky-blue/lavender
            if (luma < 145 && b - r < 45) {
              hairId.data[k + 3] = 0;
            }
          }
          log.push('cleaned-cinderella-beret-corner');
        }

        if (cfg.cleanAemeathClipSpot) {
          // Aemeath: remove dark shadow wedge right under wing hairclip on viewer-right of hair.png
          const dark = new Uint8Array(N);
          for (let y = 395; y < 625; y++) {
            for (let x = 775; x < 935; x++) {
              const i = y * W + x, k = i * 4;
              if (hairId.data[k + 3] > 20 && hairId.data[k] < 165) dark[i] = 1;
            }
          }
          const dDil = dilate(dark, W, H, 3);
          const good = new Uint8Array(N);
          for (let i = 0; i < N; i++) {
            const k = i * 4;
            if (hairId.data[k + 3] > 235 && !dDil[i] && hairId.data[k] > 195) good[i] = 1;
          }
          const { near } = edt(good, W, H);
          for (let i = 0; i < N; i++) {
            if (!dDil[i] || hairId.data[i * 4 + 3] < 10) continue;
            const j = near[i];
            hairId.data[i * 4] = hairId.data[j * 4];
            hairId.data[i * 4 + 1] = hairId.data[j * 4 + 1];
            hairId.data[i * 4 + 2] = hairId.data[j * 4 + 2];
          }
          log.push('cleaned-aemeath-clip-spot');
        }

        // Composite hair-bound attachments (e.g. Qingxiao ahoge, Sigrika braid hair-tie) ONTO hairId
        for (const im of hairAttachImgs) {
          const id = compositeImages([im], W, H);
          overOnto(hairId, id);
        }

        // ── 1c. Connect hidden shafts / tucked roots on backExtra so ±18° yaw NEVER detaches hairpins or ribbons ──
        if (cfg.bridgeBackExtraRod || cfg.bridgeBackExtraArc || cfg.tuckBackExtraRoots?.length) {
          const c = makeCanvas(W, H);
          const bx = c.getContext('2d', { willReadFrequently: true });
          bx.lineCap = 'round';
          bx.lineJoin = 'round';
          if (cfg.bridgeBackExtraRod) {
            const r = cfg.bridgeBackExtraRod;
            bx.strokeStyle = r.stroke;
            bx.lineWidth = r.width + 6;
            bx.beginPath(); bx.moveTo(r.x0, r.y0); bx.lineTo(r.x1, r.y1); bx.stroke();
            bx.strokeStyle = r.fill;
            bx.lineWidth = r.width;
            bx.beginPath(); bx.moveTo(r.x0, r.y0); bx.lineTo(r.x1, r.y1); bx.stroke();
            log.push('bridged-backExtra-rod');
          }
          if (cfg.bridgeBackExtraArc) {
            const a = cfg.bridgeBackExtraArc;
            bx.strokeStyle = a.stroke;
            bx.lineWidth = a.width + 6;
            bx.beginPath(); bx.moveTo(a.x0, a.y0); bx.quadraticCurveTo(a.cx, a.cy, a.x1, a.y1); bx.stroke();
            bx.strokeStyle = a.fill;
            bx.lineWidth = a.width;
            bx.beginPath(); bx.moveTo(a.x0, a.y0); bx.quadraticCurveTo(a.cx, a.cy, a.x1, a.y1); bx.stroke();
            log.push('bridged-backExtra-arc');
          }
          if (cfg.tuckBackExtraRoots?.length) {
            for (const t of cfg.tuckBackExtraRoots) {
              bx.strokeStyle = t.stroke;
              bx.lineWidth = t.width + 6;
              bx.beginPath(); bx.moveTo(t.x0, t.y0); bx.lineTo(t.x1, t.y1); bx.stroke();
              bx.strokeStyle = t.fill;
              bx.lineWidth = t.width;
              bx.beginPath(); bx.moveTo(t.x0, t.y0); bx.lineTo(t.x1, t.y1); bx.stroke();
            }
            log.push('tucked-backExtra-roots');
          }
          underOnto(backExtraId, bx.getImageData(0, 0, W, H));
        }

        // ── 1d. Cross-layer contamination fixes found by 360° mouse-orbit audit ──
        if (cfg.fixSigrikaEarTipsAndRibbons) {
          // 1. Move left & right pointed elf ear tips (plus their crisp brown outer contour) from backExtra -> face,
          // 2. Clean stray orange/brown hair strips along inner ribbon edges on backExtra,
          // 3. Heal continuous purple ribbon body vertically behind where each ear tip sat!
          const be = backExtraId.data;
          const earTipMask = new Uint8Array(N);
          const rois = [
            { side: 'L', x0: 122, y0: 696, x1: 202, y1: 770 }, // Left ear tip in 02-左紫缎.png
            { side: 'R', x0: 1040, y0: 696, x1: 1122, y1: 770 }, // Right ear tip in 01-右紫缎.png
          ];
          const isPurpleRibbon = (r, g, b) => (b > r + 4 && b > g + 12) || (b >= r - 2 && b > g + 18 && r < 175);
          for (const roi of rois) {
            // Seed pale peach/pink ear-tip interior pixels inside ROI
            const seed = new Uint8Array(N);
            for (let y = roi.y0; y <= roi.y1; y++) {
              for (let x = roi.x0; x <= roi.x1; x++) {
                const i = y * W + x, k = i * 4;
                if (be[k + 3] < 24) continue;
                const r = be[k], g = be[k + 1], b = be[k + 2];
                if (r > 185 && g > 135 && b > 125 && r >= g && r - b > 6 && !isPurpleRibbon(r, g, b)) {
                  seed[i] = 1;
                }
              }
            }
            // Grow 4px from skin seed ONLY into crisp ear-tip dark-brown outline & anti-aliased edge (NOT purple ribbon!)
            const grown = dilate(seed, W, H, 4);
            for (let y = roi.y0; y <= roi.y1; y++) {
              for (let x = roi.x0; x <= roi.x1; x++) {
                const i = y * W + x, k = i * 4;
                if (!grown[i] || be[k + 3] < 10) continue;
                const r = be[k], g = be[k + 1], b = be[k + 2];
                const luma = 0.3 * r + 0.59 * g + 0.11 * b;
                // Exclude dark hair-clump shadow sitting right on the upper inner root where faceId already has clean ear contour
                const inInnerUpperClump =
                  (roi.side === 'L' && x >= 166 && y <= 716 && luma < 150) ||
                  (roi.side === 'R' && x <= 1076 && y <= 716 && luma < 150);
                if (inInnerUpperClump) continue;
                if (seed[i] || (!isPurpleRibbon(r, g, b) && r >= b - 2)) {
                  earTipMask[i] = 1;
                }
              }
            }
          }
          // Merge extracted ear tips seamlessly onto faceId:
          // - Outside faceId: copy verbatim (complete pointed ear tips + crisp outer contour)
          // - Where ear tip overlaps existing faceId ear base: keep whichever pixel is closer to skinRGB
          //   so the internal cutout seam vanishes with zero dark hairline nick!
          const fd = faceId.data;
          let movedPx = 0;
          for (let i = 0; i < N; i++) {
            if (!earTipMask[i]) continue;
            const k = i * 4;
            const ta = be[k + 3];
            if (ta < 4) continue;
            const fa = fd[k + 3];
            if (fa < 128) {
              // Blend ear tip over transparent/edge face pixels
              const a = ta / 255;
              const oa = a + (fa / 255) * (1 - a);
              if (oa > 0) {
                fd[k] = Math.round((be[k] * a + fd[k] * (fa / 255) * (1 - a)) / oa);
                fd[k + 1] = Math.round((be[k + 1] * a + fd[k + 1] * (fa / 255) * (1 - a)) / oa);
                fd[k + 2] = Math.round((be[k + 2] * a + fd[k + 2] * (fa / 255) * (1 - a)) / oa);
                fd[k + 3] = Math.round(oa * 255);
              }
            } else {
              // Both opaque on ear overlap: prefer brighter/cleaner skin pixel to avoid dark cut-seam
              const dFace = Math.hypot(fd[k] - skinRGB[0], fd[k + 1] - skinRGB[1], fd[k + 2] - skinRGB[2]);
              const dTip = Math.hypot(be[k] - skinRGB[0], be[k + 1] - skinRGB[1], be[k + 2] - skinRGB[2]);
              if (dTip < dFace) {
                fd[k] = be[k];
                fd[k + 1] = be[k + 1];
                fd[k + 2] = be[k + 2];
                fd[k + 3] = Math.max(fa, ta);
              }
            }
            movedPx++;
          }

          // Erase stray orange/brown hair strips along inner edges of 02-左紫缎 & 01-右紫缎
          // (preserve gold ribbon V-trim at bottom of right ribbon x > 1108, y > 815!)
          const strayHairMask = new Uint8Array(N);
          for (let y = 370; y < 880; y++) {
            for (let x = 0; x < W; x++) {
              const i = y * W + x, k = i * 4;
              if (be[k + 3] < 10 || earTipMask[i]) continue;
              const r = be[k], g = be[k + 1], b = be[k + 2];
              const inGoldTrim = x > 1108 && y > 815;
              if (!inGoldTrim && r > b + 12 && !isPurpleRibbon(r, g, b)) {
                strayHairMask[i] = 1;
              }
            }
          }
          const strayDil = dilate(strayHairMask, W, H, 1);
          for (let i = 0; i < N; i++) {
            if (strayDil[i] && !earTipMask[i]) {
              const k = i * 4;
              if (!isPurpleRibbon(be[k], be[k + 1], be[k + 2])) be[k + 3] = 0;
            }
          }

          // Heal purple ribbon cleanly behind where each ear tip was removed by vertical interpolation
          // between clean purple pixels immediately above and below the ear tip!
          for (const roi of rois) {
            for (let x = roi.x0; x <= roi.x1; x++) {
              // Find ear-tip vertical span in this column
              let ty0 = H, ty1 = -1;
              for (let y = roi.y0; y <= roi.y1; y++) {
                if (earTipMask[y * W + x]) {
                  if (y < ty0) ty0 = y;
                  if (y > ty1) ty1 = y;
                }
              }
              if (ty1 < ty0) continue;
              // Find nearest clean purple ribbon pixel above ty0 (within 26px) and below ty1 (within 26px)
              let aboveY = -1, belowY = -1;
              for (let y = ty0 - 1; y >= Math.max(0, ty0 - 28); y--) {
                const k = (y * W + x) * 4;
                if (!earTipMask[y * W + x] && be[k + 3] > 180 && isPurpleRibbon(be[k], be[k + 1], be[k + 2])) {
                  aboveY = y; break;
                }
              }
              for (let y = ty1 + 1; y <= Math.min(H - 1, ty1 + 28); y++) {
                const k = (y * W + x) * 4;
                if (!earTipMask[y * W + x] && be[k + 3] > 180 && isPurpleRibbon(be[k], be[k + 1], be[k + 2])) {
                  belowY = y; break;
                }
              }
              for (let y = ty0; y <= ty1; y++) {
                const k = (y * W + x) * 4;
                if (!earTipMask[y * W + x]) continue;
                if (aboveY >= 0 && belowY >= 0) {
                  const t = (y - aboveY) / Math.max(1, belowY - aboveY);
                  const ka = (aboveY * W + x) * 4, kb = (belowY * W + x) * 4;
                  be[k] = Math.round(be[ka] * (1 - t) + be[kb] * t);
                  be[k + 1] = Math.round(be[ka + 1] * (1 - t) + be[kb + 1] * t);
                  be[k + 2] = Math.round(be[ka + 2] * (1 - t) + be[kb + 2] * t);
                  be[k + 3] = 255;
                } else {
                  be[k + 3] = 0;
                }
              }
            }
          }

          // Smoothly restore the small hair-occluded inner bite on the lower-left lavender ribbon tail
          // so even on +15° turn or rapid E->W whip, the tail tapers smoothly to its tip with zero notch!
          {
            const cTail = makeCanvas(W, H);
            const tx = cTail.getContext('2d', { willReadFrequently: true });
            const gTail = tx.createLinearGradient(90, 770, 115, 950);
            gTail.addColorStop(0, '#9E82BC');
            gTail.addColorStop(0.55, '#C5AEDD');
            gTail.addColorStop(1, '#DCCAEF');
            tx.fillStyle = gTail;
            tx.strokeStyle = '#4A3864';
            tx.lineWidth = 3;
            tx.beginPath();
            tx.moveTo(148, 755);
            tx.quadraticCurveTo(146, 835, 128, 892);
            tx.quadraticCurveTo(112, 932, 92, 956);
            tx.lineTo(86, 875);
            tx.lineTo(106, 760);
            tx.closePath();
            tx.fill();
            tx.stroke();
            underOnto(backExtraId, tx.getImageData(0, 0, W, H));
          }

          // Strip all tiny disconnected floating specks (< 350px) on backExtraId (left/right inner hair dots)
          {
            const bm = new Uint8Array(N);
            for (let i = 0; i < N; i++) if (be[i * 4 + 3] > 16) bm[i] = 1;
            const { lb, comps } = labelMask(bm, W, H);
            const drop = new Set(comps.filter((c) => c.area < 350).map((c) => c.id));
            if (drop.size) {
              for (let i = 0; i < N; i++) if (drop.has(lb[i])) be[i * 4 + 3] = 0;
            }
          }

          // Strip stray orange hair sliver along top-middle underside of white headband on frontExtraId
          {
            const fed = frontExtraId.data;
            for (let y = 120; y <= 410; y++) {
              for (let x = 390; x <= 860; x++) {
                const k = (y * W + x) * 4;
                if (fed[k + 3] < 10) continue;
                const r = fed[k], g = fed[k + 1], b = fed[k + 2];
                if (r > 165 && r - b > 55 && g < 170) fed[k + 3] = 0;
              }
            }
          }
          log.push('moved-sigrika-eartips-px=' + movedPx);
        }

        if (cfg.cleanAemeathExtraPink) {
          // Strip stray pink hair chunks from Aemeath backExtra (cyan halo) & frontExtra (white-cyan wing)
          const stripPink = (id) => {
            const d = id.data;
            let cnt = 0;
            const bad = new Uint8Array(N);
            for (let i = 0; i < N; i++) {
              const k = i * 4;
              if (d[k + 3] < 12) continue;
              const r = d[k], g = d[k + 1], b = d[k + 2];
              if (r > 155 && r - g > 20 && r > b + 4) { bad[i] = 1; cnt++; }
            }
            const bDil = dilate(bad, W, H, 1);
            for (let i = 0; i < N; i++) {
              if (!bDil[i]) continue;
              const k = i * 4;
              if (bad[i] || (d[k] > d[k + 2] + 4 && d[k] > d[k + 1] + 10)) d[k + 3] = 0;
            }
            return cnt;
          };
          const cBE = stripPink(backExtraId);
          const cFE = stripPink(frontExtraId);
          log.push('cleaned-aemeath-pink=be:' + cBE + ',fe:' + cFE);
        }

        if (cfg.cleanDeniaHeadbandPink) {
          // Strip baked pink hair fill inside Denia's paper-doll cutout headband (06-小人剪纸发箍)
          const fd = frontExtraId.data;
          let cnt = 0;
          for (let y = 265; y <= 435; y++) {
            for (let x = 380; x <= 820; x++) {
              const k = (y * W + x) * 4;
              if (fd[k + 3] < 10) continue;
              const r = fd[k], g = fd[k + 1], b = fd[k + 2];
              // Headband silhouettes are dark warm brown (luma < 125); pink hair fill is bright pink (r > 165, b > 125)
              if (r > 160 && b > 125 && r - g > 10) {
                fd[k + 3] = 0;
                cnt++;
              }
            }
          }
          log.push('cleaned-denia-headband-pink=' + cnt);
        }

        if (cfg.healFeiyingBackBowHole) {
          // Fill cherry-blossom cutout hole in Feiying's backExtra right red bow wing so W/SW yaw never opens a dark hole!
          const c = makeCanvas(W, H);
          const cx = c.getContext('2d', { willReadFrequently: true });
          // Smooth red bow body bridging center knot (620, 320) across the flower cutout into right bow wing (720, 325)
          const grad = cx.createLinearGradient(600, 240, 790, 410);
          grad.addColorStop(0, '#D9435A');
          grad.addColorStop(0.55, '#B82A42');
          grad.addColorStop(1, '#8C1D33');
          cx.fillStyle = grad;
          cx.beginPath();
          cx.ellipse(705, 338, 108, 76, 0.16, 0, Math.PI * 2);
          cx.fill();
          cx.beginPath();
          cx.ellipse(620, 324, 52, 42, 0, 0, Math.PI * 2);
          cx.fill();
          underOnto(backExtraId, cx.getImageData(0, 0, W, H));
          log.push('healed-feiying-back-bow');
        }

        if (cfg.cleanShuBackExtraYellowHair) {
          // Strip stray golden-yellow hair tip hanging off the underside of Shu's right wood hairpin on backExtra
          const be = backExtraId.data;
          let cnt = 0;
          for (let y = 780; y < 880; y++) {
            for (let x = 1020; x < 1140; x++) {
              const k = (y * W + x) * 4;
              if (be[k + 3] < 10) continue;
              const r = be[k], g = be[k + 1], b = be[k + 2];
              if (r > 155 && g > 120 && r - b > 55) { be[k + 3] = 0; cnt++; }
            }
          }
          log.push('cleaned-shu-yellow-speck=' + cnt);
        }

        if (cfg.healCinderellaBeretBackExtra) {
          // Strip stray bright-blue hair fringe along bottom rim of Cinderella's dark charcoal beret
          // and deepen beret body 26px behind hair crown so 360° orbit never reveals a gap!
          const be = backExtraId.data;
          for (let y = 100; y < 480; y++) {
            for (let x = 220; x < 950; x++) {
              const k = (y * W + x) * 4;
              if (be[k + 3] < 10) continue;
              const r = be[k], g = be[k + 1], b = be[k + 2];
              if (b > r + 26 && b > 135) be[k + 3] = 0;
            }
          }
          // Deepen dark beret dome behind hair crown (stays hidden under hair at 0°, prevents gap on N/E/S/W turn)
          const c = makeCanvas(W, H);
          const cx = c.getContext('2d', { willReadFrequently: true });
          cx.fillStyle = '#3B3E50';
          cx.beginPath();
          cx.ellipse(585, 315, 295, 130, -0.15, 0, Math.PI * 2);
          cx.fill();
          underOnto(backExtraId, cx.getImageData(0, 0, W, H));
          log.push('healed-cinderella-beret');
        }

        // ── 2. Clean face.png (bridge detached ears, heal smudges & hair spikes, attach marks/earrings) ──
        {
          const fd = faceId.data;
          // 2a. Remove lower-cheek hair/ribbon chunks sticking off chin (Denia, Sigrika, Feiying, Cinderella, Elyms)
          if (cfg.cleanFaceLowerArtifacts) {
            for (let y = Math.floor(eyeMidY); y < H; y++) {
              for (let x = 0; x < W; x++) {
                const i = y * W + x, k = i * 4;
                if (fd[k + 3] < 10) continue;
                const r = fd[k], g = fd[k + 1], b = fd[k + 2];
                const pL = rgbToLab(r, g, b);
                const de = Math.hypot(pL[0] - skinLab[0], pL[1] - skinLab[1], pL[2] - skinLab[2]);
                // Keep skin, rosy blush (high R, pink), white blush highlight, and thin warm-brown jaw rim (r > b + 5)
                const isBlush = r > 215 && r > g + 6 && r > b + 4 && g > 155 && b > 155;
                const isBrownRim = r >= g && g >= b - 8 && r - b < 55 && de < 55 && (hairId.data[k + 3] < 120);
                // Vivid orange/blue/purple/hot-pink hair or ribbon spike peeking under hair or backExtra
                const isStrayHue =
                  (b > r + 8) || // blue/purple (Denia, Cinderella, Elyms)
                  (r - b > 65 && r - g > 30) || // orange (Sigrika)
                  (r > 180 && b > g + 18 && de > 25); // vivid pink hair spike (Feiying)
                if (isStrayHue && !isBlush && !isBrownRim && de > 18) {
                  fd[k + 3] = 0;
                }
              }
            }
            log.push('cleaned-face-lower-spikes');
          }

          // 2b. Bridge detached ears to main face oval behind side hair locks
          if (cfg.bridgeDetachedEars) {
            const fm = new Uint8Array(N);
            for (let i = 0; i < N; i++) if (fd[i * 4 + 3] > 128) fm[i] = 1;
            const { lb, comps } = labelMask(fm, W, H);
            if (comps.length > 1) {
              const main = comps.reduce((a, b) => (b.area > a.area ? b : a));
              const mCx = main.cx;
              const cBridge = makeCanvas(W, H);
              const bx = cBridge.getContext('2d', { willReadFrequently: true });
              bx.fillStyle = 'rgb(' + Math.round(skinRGB[0]) + ',' + Math.round(skinRGB[1]) + ',' + Math.round(skinRGB[2]) + ')';
              let bridged = 0;
              for (const c of comps) {
                if (c.id === main.id || c.area < 180) continue;
                // Only bridge components beside the face (ears)
                const isLeft = c.cx < mCx;
                const yTop = Math.max(main.y0 + 20, c.y0 + 4);
                const yBot = Math.min(main.y1 - 20, c.y1 - 4);
                if (yBot <= yTop + 6) continue;
                const bridgeX0 = isLeft ? c.x0 + Math.round((c.x1 - c.x0) * 0.45) : main.x1 - 36;
                const bridgeX1 = isLeft ? main.x0 + 36 : c.x1 - Math.round((c.x1 - c.x0) * 0.45);
                if (bridgeX1 > bridgeX0) {
                  const rx = (bridgeX1 - bridgeX0) / 2;
                  const ry = (yBot - yTop) / 2;
                  bx.beginPath();
                  bx.roundRect(bridgeX0, yTop, bridgeX1 - bridgeX0, yBot - yTop, Math.min(rx, ry));
                  bx.fill();
                  bridged++;
                }
              }
              if (bridged > 0) {
                const bridgeId = bx.getImageData(0, 0, W, H);
                underOnto(faceId, bridgeId);
                log.push('bridged-ears=' + bridged);
              }
            }
          }

          // 2b2. Remove any stray detached micro-specks on faceId (e.g. Denia / Feiying tiny anti-alias specks)
          {
            const fm2 = new Uint8Array(N);
            for (let i = 0; i < N; i++) if (fd[i * 4 + 3] > 20) fm2[i] = 1;
            const { lb, comps } = labelMask(fm2, W, H);
            if (comps.length > 1) {
              const main = comps.reduce((a, b) => (b.area > a.area ? b : a));
              for (let i = 0; i < N; i++) {
                if (lb[i] && lb[i] !== main.id) {
                  const c = comps[lb[i] - 1];
                  if (c.area < 800) fd[i * 4 + 3] = 0;
                }
              }
            }
          }

          // 2c. Clean interior forehead/mid-face hair specks, bang residue & Qingxiao forehead blotch
          const fSolid = new Uint8Array(N);
          for (let i = 0; i < N; i++) if (fd[i * 4 + 3] > 220) fSolid[i] = 1;
          const fInner = erode(fSolid, W, H, 8);
          const dirtyFace = new Uint8Array(N);
          const cleanLimitY = Math.min(H - 1, Math.floor(Math.max(eyeY1 + 55, fy1 - 85)));
          for (let y = 0; y < cleanLimitY; y++) {
            for (let x = 0; x < W; x++) {
              const i = y * W + x;
              if (!fInner[i]) continue;
              const k = i * 4;
              const r = fd[k], g = fd[k + 1], b = fd[k + 2];
              // Preserve cheek blush (rosy pink) and white blush dots on left/right lower cheeks
              const isBlushZone = y > eyeMidY + 12 && Math.abs(x - fcx) > 95;
              if (isBlushZone && r > 210 && g > 160 && b > 160) continue;
              const pL = rgbToLab(r, g, b);
              const de = Math.hypot(pL[0] - skinLab[0], pL[1] - skinLab[1], pL[2] - skinLab[2]);
              const thresh = cfg.cleanForeheadBlotch && y < eyeY0 - 20 ? 6.5 : 10.5;
              if (de > thresh) dirtyFace[i] = 1;
            }
          }
          const dirtyDil = dilate(dirtyFace, W, H, 5);
          const cleanSkin = new Uint8Array(N);
          for (let i = 0; i < N; i++) {
            if (fInner[i] && !dirtyDil[i]) {
              const k = i * 4;
              const pL = rgbToLab(fd[k], fd[k + 1], fd[k + 2]);
              if (Math.hypot(pL[0] - skinLab[0], pL[1] - skinLab[1], pL[2] - skinLab[2]) < 9) {
                cleanSkin[i] = 1;
              }
            }
          }
          let dirtyCount = 0;
          for (let i = 0; i < N; i++) if (dirtyDil[i] && fInner[i]) dirtyCount++;
          if (dirtyCount > 10) {
            const { near } = edt(cleanSkin, W, H);
            const rCh = new Float32Array(N), gCh = new Float32Array(N), bCh = new Float32Array(N);
            for (let i = 0; i < N; i++) {
              if (dirtyDil[i] && fInner[i]) {
                const j = near[i];
                rCh[i] = fd[j * 4]; gCh[i] = fd[j * 4 + 1]; bCh[i] = fd[j * 4 + 2];
              } else {
                rCh[i] = fd[i * 4]; gCh[i] = fd[i * 4 + 1]; bCh[i] = fd[i * 4 + 2];
              }
            }
            const rSm = blurFloat(rCh, W, H, 4), gSm = blurFloat(gCh, W, H, 4), bSm = blurFloat(bCh, W, H, 4);
            const wSm = blurFloat(Float32Array.from(dirtyDil), W, H, 3);
            for (let i = 0; i < N; i++) {
              if (!fInner[i] || wSm[i] <= 0.01) continue;
              const k = i * 4, wgt = wSm[i];
              fd[k] = Math.round(fd[k] * (1 - wgt) + rSm[i] * wgt);
              fd[k + 1] = Math.round(fd[k + 1] * (1 - wgt) + gSm[i] * wgt);
              fd[k + 2] = Math.round(fd[k + 2] * (1 - wgt) + bSm[i] * wgt);
            }
            log.push('healed-face-px=' + dirtyCount);
          }

          // Composite face-bound marks & ear ornaments ONTO faceId
          for (const im of faceAttachImgs) {
            const id = compositeImages([im], W, H);
            overOnto(faceId, id);
          }
        }

        // ── 3. Clean & Reconstruct Solid Upper-Skull + Behind-Face back.png ──
        {
          const bd = backId.data;
          if (cfg.cleanSideLockStubs) {
            // The last few pixels of the left tip are an isolated island in the
            // handoff. The intact matching tip is already on the back lock.
            const front = hairId.data;
            const silhouette = new Uint8Array(N);
            for (let i = 0; i < N; ++i) silhouette[i] = front[i * 4 + 3] > 8;
            const { lb, comps } = labelMask(silhouette, W, H);
            const main = comps.sort((a, b) => b.area - a.area)[0];
            if (main) for (let i = 0; i < N; ++i) if (lb[i] !== main.id) front[4 * i + 3] = 0;
          }
          // A painted ear rim on the rear layer otherwise moves against the live ear.
          // Keep a narrow contact shadow on the ear, and continue each mint strand
          // from its own clean endpoints before constructing the back-shell fill.
          if (cfg.earUnderpaint) {
            const fd = faceId.data;
            const earMask = new Uint8Array(N);
            for (let i = 0; i < N; ++i) earMask[i] = fd[4 * i + 3] >= 128;
            const rim = dilate(earMask, W, H, Math.max(2, Math.round(W / 390)));
            const shade = new ImageData(W, H);
            for (const box of cfg.earUnderpaint) {
              const [x0, y0, x1, y1] = box.map((v, n) => Math.round(v * (n % 2 ? H : W) / 1254));
              for (let x = x0; x <= x1; ++x) {
                const top = 4 * (y0 * W + x), bottom = 4 * (y1 * W + x);
                for (let y = y0 + 1; y < y1; ++y) {
                  const i = y * W + x, k = 4 * i;
                  if (rim[i] && !earMask[i] && bd[k] - bd[k + 1] > 5) {
                    shade.data.set(bd.subarray(k, k + 3), k);
                    shade.data[k + 3] = Math.round(bd[k + 3] * 0.58);
                  }
                  // The inner edge of a lock may have no opaque endpoint above it.
                  // Use the other anchor or let the normal hair fill reconstruct it.
                  const a = bd[top + 3] >= 190 ? top : bottom;
                  const b = bd[bottom + 3] >= 190 ? bottom : top;
                  if (bd[a + 3] < 190) { bd[k + 3] = 0; continue; }
                  const t = (y - y0) / (y1 - y0);
                  // Fill the cutout itself as well as its chromatic fringe. Leaving
                  // alpha at zero would let the darker generic skull show through.
                  const w = Math.min(1, (x - x0) / 7, (x1 - x) / 7, (y - y0) / 15, (y1 - y) / 15);
                  const paint = w > 0 && bd[k + 3] < 175 ? 1 : w;
                  bd[k + 3] = Math.max(bd[k + 3], 255 * w);
                  for (let c = 0; c < 3; ++c) {
                    const color = bd[a + c] * (1 - t) + bd[b + c] * t;
                    bd[k + c] += (color - bd[k + c]) * paint;
                  }
                }
              }
            }
            underOnto(faceId, shade);
            log.push('ear-shadow-on-face');
          }
          // 3a. Clean known back.png artifacts before reconstruction
          if (cfg.cleanBackCyanShards) {
            const cyan = new Uint8Array(N);
            for (let i = 0; i < N; i++) {
              const k = i * 4;
              if (bd[k + 3] > 10 && bd[k + 2] - bd[k] > 28 && bd[k + 1] > 145) cyan[i] = 1;
            }
            const cDil = dilate(cyan, W, H, 4);
            for (let i = 0; i < N; i++) if (cDil[i]) bd[i * 4 + 3] = 0;
            log.push('cleaned-back-cyan-shards');
          }
          if (cfg.cleanBackWhiteShards) {
            // Sigrika: detached grey-white headdress pieces + dark outline dust upper-right of back.png
            for (let y = 0; y < 520; y++) {
              for (let x = 790; x < W; x++) {
                const k = (y * W + x) * 4;
                if (bd[k + 3] < 10) continue;
                const r = bd[k], g = bd[k + 1], b = bd[k + 2];
                // Keep orange hair (r - b > 45); erase grey/white/charcoal headdress shards
                if (r - b < 38) {
                  bd[k + 3] = 0;
                }
              }
            }
            log.push('cleaned-back-white-shards');
          }
          if (cfg.cleanBackMagentaDisk) {
            // Denia: erase entire artificial flat magenta circle behind head (including upper rim above face!)
            for (let y = 260; y < 980; y++) {
              for (let x = 280; x < 980; x++) {
                const i = y * W + x, k = i * 4;
                if (bd[k + 3] < 10) continue;
                const r = bd[k], g = bd[k + 1], b = bd[k + 2];
                if (r > 125 && r < 225 && g > 55 && g < 155 && b > 95 && b < 195 && r - g > 28 && b - g > 12) {
                  bd[k + 3] = 0;
                }
              }
            }
            log.push('cleaned-denia-magenta-disk');
          }
          if (cfg.cleanBackEarringGhosts?.length) {
            // Mornye: replace brownish/grey earring ghosts on back.png with nearest clean pale lavender-silver back hair!
            const ghostMask = new Uint8Array(N);
            for (const name of cfg.cleanBackEarringGhosts) {
              const u = namedUrls[name];
              if (!u) continue;
              const im = await loadImg(u);
              const id = compositeImages([im], W, H);
              for (let i = 0; i < N; i++) if (id.data[i * 4 + 3] > 20) ghostMask[i] = 1;
            }
            const gDil = dilate(ghostMask, W, H, 12);
            const cleanB = new Uint8Array(N);
            for (let i = 0; i < N; i++) if (bd[i * 4 + 3] > 230 && !gDil[i]) cleanB[i] = 1;
            const { near } = edt(cleanB, W, H);
            for (let i = 0; i < N; i++) {
              if (!gDil[i] || bd[i * 4 + 3] < 10) continue;
              const j = near[i];
              bd[i * 4] = bd[j * 4]; bd[i * 4 + 1] = bd[j * 4 + 1]; bd[i * 4 + 2] = bd[j * 4 + 2];
            }
            log.push('cleaned-mornye-earring-ghosts');
          }

          // Composite back-bound ornaments (earrings, twintail bows/rivets, bun hairpins) ONTO original backId
          for (const im of backAttachImgs) {
            const id = compositeImages([im], W, H);
            overOnto(backId, id);
          }

          // ── 3a.5 Extract ahoge (呆毛) cleanly onto dedicated ahogeId BEFORE reconstructed-back-skull
          // so neither hair.png nor back.png leaves a static ghost silhouette behind the swaying ahoge! ──
          if (cfg.extractAhoge) {
            const ex = cfg.extractAhoge;
            // Combine hair over back as unified source so ahoges living on hair, back, or spanning both extract cleanly!
            const combId = new ImageData(new Uint8ClampedArray(backId.data), W, H);
            overOnto(combId, hairId);
            const cd = combId.data;
            const hd = hairId.data;
            const ad = ahogeId.data;
            const cutMask = new Uint8Array(N);
            const copyMask = new Uint8Array(N);

            if (ex.mode === 'aemeath-loop') {
              // Single continuous closed polygon tracing Aemeath's entire pink curved ahoge from crown root to tip
              const poly = [
                [604, 270], [596, 238], [556, 185], [516, 146], [440, 148],
                [388, 190], [362, 255], [366, 308], [392, 360], [430, 406],
                [488, 444], [504, 430], [458, 376], [438, 330], [434, 288],
                [444, 240], [472, 210], [512, 216], [550, 248], [568, 272],
              ];
              const ptInPoly = (px, py) => {
                let inside = false;
                for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
                  const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
                  if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)) inside = !inside;
                }
                return inside;
              };
              for (let y = 120; y <= 448; y++) {
                for (let x = 355; x <= 622; x++) {
                  const i = y * W + x;
                  if (hd[i * 4 + 3] < 8) continue;
                  if (ptInPoly(x, y)) {
                    cutMask[i] = 1;
                    copyMask[i] = 1;
                  } else if (x >= 566 && x <= 606 && y >= 268 && y <= 286) {
                    copyMask[i] = 1;
                  }
                }
              }
              for (let i = 0; i < N; i++) {
                if (!copyMask[i]) continue;
                const k = i * 4;
                ad[k] = hd[k]; ad[k + 1] = hd[k + 1]; ad[k + 2] = hd[k + 2]; ad[k + 3] = hd[k + 3];
              }
              // Erase strictly above crown arch (y < 254, x < 540, or y < 236 at stem) from hair & back
              for (let y = 120; y < 254; y++) {
                for (let x = 355; x <= 622; x++) {
                  const i = y * W + x;
                  if (!cutMask[i]) continue;
                  if (x < 535 || y < 238) {
                    hd[i * 4 + 3] = 0;
                    bd[i * 4 + 3] = 0;
                  }
                }
              }
              // Smoothly inpaint the narrow pink strip underneath the hanging tip (y >= 254) on hairId
              const tipCut = new Uint8Array(N);
              for (let y = 254; y <= 448; y++) {
                for (let x = 355; x <= 535; x++) {
                  const i = y * W + x;
                  if (cutMask[i]) tipCut[i] = 1;
                }
              }
              const tipDil = dilate(tipCut, W, H, 2);
              const cleanSeed = new Uint8Array(N);
              for (let y = 240; y <= 465; y++) {
                for (let x = 335; x <= 645; x++) {
                  const i = y * W + x;
                  if (!tipDil[i] && hd[i * 4 + 3] > 220) cleanSeed[i] = 1;
                }
              }
              const { near: nearPink } = edt(cleanSeed, W, H);
              const tmpR = new Float32Array(N), tmpG = new Float32Array(N), tmpB = new Float32Array(N);
              for (let i = 0; i < N; i++) {
                const k = i * 4;
                if (tipDil[i] && hd[k + 3] > 20) {
                  const j = nearPink[i];
                  tmpR[i] = hd[j * 4]; tmpG[i] = hd[j * 4 + 1]; tmpB[i] = hd[j * 4 + 2];
                } else {
                  tmpR[i] = hd[k]; tmpG[i] = hd[k + 1]; tmpB[i] = hd[k + 2];
                }
              }
              const bR = blurFloat(tmpR, W, H, 5), bG = blurFloat(tmpG, W, H, 5), bB = blurFloat(tmpB, W, H, 5);
              for (let i = 0; i < N; i++) {
                if (!tipDil[i] || hd[i * 4 + 3] < 20) continue;
                const k = i * 4;
                hd[k] = Math.round(bR[i]); hd[k + 1] = Math.round(bG[i]); hd[k + 2] = Math.round(bB[i]);
              }
              log.push('extracted-aemeath-ahoge');
            } else {
              const [bx0, by0, bx1, by1] = ex.box;
              const inBox = (x, y, b) => b && x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
              const yMaxScan = Math.min(H - 1, (ex.skirtBox ? ex.skirtBox[3] : by1) + 4);
              for (let y = Math.max(0, by0); y <= yMaxScan; y++) {
                for (let x = Math.max(0, bx0); x <= Math.min(W - 1, bx1); x++) {
                  const i = y * W + x;
                  if (cd[i * 4 + 3] < 8) continue;
                  if (inBox(x, y, ex.cleanSpeckBox)) {
                    hd[i * 4 + 3] = 0;
                    bd[i * 4 + 3] = 0;
                    continue;
                  }
                  const isCut = y < by1 || inBox(x, y, ex.stemBox);
                  if (isCut) {
                    cutMask[i] = 1;
                    copyMask[i] = 1;
                  } else if (inBox(x, y, ex.skirtBox)) {
                    copyMask[i] = 1;
                  }
                }
              }
              // Keep ONLY connected components of copyMask that touch stemBox (drops any unrelated nearby hair dome edge!)
              const { lb: clb, comps: ccomps } = labelMask(copyMask, W, H);
              const stemIds = new Set();
              if (ex.stemBox) {
                for (let y = ex.stemBox[1]; y <= ex.stemBox[3]; y++) {
                  for (let x = ex.stemBox[0]; x <= ex.stemBox[2]; x++) {
                    const id = clb[y * W + x];
                    if (id) stemIds.add(id);
                  }
                }
              }
              if (!stemIds.size && ccomps.length) {
                const big = ccomps.reduce((a, b) => (b.area > a.area ? b : a));
                stemIds.add(big.id);
              }

              let aPx = 0;
              for (let i = 0; i < N; i++) {
                if (!copyMask[i] || !stemIds.has(clb[i])) {
                  cutMask[i] = 0;
                  continue;
                }
                const k = i * 4;
                if (ex.cleanSigrikaLoopWhite) {
                  const x = i % W, y = (i / W) | 0;
                  const r = cd[k], g = cd[k + 1], b = cd[k + 2];
                  if (x >= 575 && x <= 685 && y >= 130 && y <= 198 && r - b < 45) {
                    hd[k + 3] = 0;
                    bd[k + 3] = 0;
                    continue;
                  }
                }
                ad[k] = cd[k]; ad[k + 1] = cd[k + 1]; ad[k + 2] = cd[k + 2]; ad[k + 3] = cd[k + 3];
                aPx++;
              }
              // Erase strictly the connected ahoge pixels from BOTH hairId & backId (zero ghost silhouette!)
              for (let i = 0; i < N; i++) {
                if (!cutMask[i]) continue;
                const k = i * 4;
                hd[k + 3] = 0;
                bd[k + 3] = 0;
              }
              log.push('extracted-ahoge-px=' + aPx);
            }
          }

          // 3b. Reconstruct solid upper-skull + behind-face interior UNDER original backId!
          // Keep original backId pixels 100% untouched on top; fill only missing interior dome inside
          // the head silhouette (upper hair crown + face oval, recessed 2px inward so rest pose never leaks).
          const faceSil = new Uint8Array(N);
          let fYmin = H, fYmax = 0;
          for (let i = 0; i < N; i++) {
            if (faceId.data[i * 4 + 3] > 128) {
              faceSil[i] = 1;
              const y = (i / W) | 0;
              if (y < fYmin) fYmin = y;
              if (y > fYmax) fYmax = y;
            }
          }
          // Upper-head hair silhouette: hair pixels at or above lower cheek (y <= fYmax - 10)
          // so thin hanging lower side-locks below the chin don't get duplicated onto back!
          const upperHairSil = new Uint8Array(N);
          for (let y = 0; y <= Math.min(H - 1, fYmax - 12); y++) {
            for (let x = 0; x < W; x++) {
              const i = y * W + x;
              if (hairId.data[i * 4 + 3] > 140) upperHairSil[i] = 1;
            }
          }
          // Union silhouette of upperHair + face + existing back (filled solid internally so zero enclosed holes!)
          const rawUnion = new Uint8Array(N);
          for (let i = 0; i < N; i++) {
            if (upperHairSil[i] || faceSil[i] || bd[i * 4 + 3] > 140) rawUnion[i] = 1;
          }
          const filledUnion = fillHolesMask(rawUnion, W, H);
          // Keep the newly filled skull inside the jaw at maximum upward pitch.
          const jaw = new Int32Array(W);
          if (cfg.jawInset) {
            for (let x = 0; x < W; x++) {
              let y = fYmax;
              while (y > fYmin && !faceSil[y * W + x]) --y;
              jaw[x] = y - Math.round(cfg.jawInset * H);
            }
          }
          // Restrict reconstructed fill to pixels inside eroded filledUnion AND above lower chin
          const safeFill = erode(filledUnion, W, H, 2);
          // Build hair color seed map: every opaque pixel of hairId or backId provides exact local hair color
          // (naturally preserves split-tone black/white on Lacrimosa, tri-tone silver/gold/blue on Shu, etc.!)
          const colorSeed = new Uint8Array(N);
          const seedR = new Float32Array(N), seedG = new Float32Array(N), seedB = new Float32Array(N);
          for (let i = 0; i < N; i++) {
            const ha = hairId.data[i * 4 + 3], ba = bd[i * 4 + 3];
            if (ha > 220) {
              colorSeed[i] = 1;
              seedR[i] = hairId.data[i * 4];
              seedG[i] = hairId.data[i * 4 + 1];
              seedB[i] = hairId.data[i * 4 + 2];
            } else if (ba > 220) {
              colorSeed[i] = 1;
              seedR[i] = bd[i * 4];
              seedG[i] = bd[i * 4 + 1];
              seedB[i] = bd[i * 4 + 2];
            }
          }
          const { near: nearHair } = edt(colorSeed, W, H);
          const domeR = new Float32Array(N), domeG = new Float32Array(N), domeB = new Float32Array(N), domeMask = new Uint8Array(N);
          for (let y = 0; y <= Math.min(H - 1, fYmax - 4); y++) {
            for (let x = 0; x < W; x++) {
              const i = y * W + x;
              if (!safeFill[i]) continue;
              // The open loop at the left of Mutsumi's bob is real negative space.
              if (cfg.preserveOuterLockGap && x < W * cfg.preserveOuterLockGap) continue;
              if (cfg.jawInset && x > 0.28 * W && x < 0.72 * W && y > jaw[x]) continue;
              if (!upperHairSil[i] && !faceSil[i] && bd[i * 4 + 3] < 10 && y > eyeMidY + 40) continue;
              const j = nearHair[i];
              const shade = faceSil[i] && hairId.data[i * 4 + 3] < 128 ? 0.72 : 0.90;
              domeR[i] = seedR[j] * shade;
              domeG[i] = seedG[j] * shade;
              domeB[i] = seedB[j] * shade;
              domeMask[i] = 1;
            }
          }
          // Smoothly blur inner face-cavity dome colors (radius 14) so zero sharp Voronoi seams ever appear,
          // while keeping sharp outer crown rim hues for backShell (and preserving Lacrimosa's black/white split!).
          const smR = blurFloat(domeR, W, H, 14);
          const smG = blurFloat(domeG, W, H, 14);
          const smB = blurFloat(domeB, W, H, 14);
          const smW = blurFloat(Float32Array.from(domeMask), W, H, 14);
          const domeId = new ImageData(W, H);
          const dd = domeId.data;
          for (let i = 0; i < N; i++) {
            if (!domeMask[i]) continue;
            const k = i * 4;
            const useSmooth = faceSil[i] && hairId.data[i * 4 + 3] < 128 && smW[i] > 0.2;
            dd[k] = Math.round(useSmooth ? smR[i] / smW[i] : domeR[i]);
            dd[k + 1] = Math.round(useSmooth ? smG[i] / smW[i] : domeG[i]);
            dd[k + 2] = Math.round(useSmooth ? smB[i] / smW[i] : domeB[i]);
            dd[k + 3] = 255;
          }
          // Composite dome UNDER original backId so 100% of original hand-painted back hair stays intact!
          underOnto(backId, domeId);
          if (cfg.cleanSideLockStubs) {
            // Follow the inner edge of the right rear lock. A second, squared-off
            // strip beside the ear belongs to the old static fringe shadow.
            for (let y = Math.round(736 * H / 1254); y <= Math.round(966 * H / 1254); y++) {
              const v = y * 1254 / H;
              const t = Math.min(1, Math.max(0, (v - 736) / 79));
              const inner = 900 + 28 * t * t * (3 - 2 * t) - Math.max(0, v - 815) * 0.24;
              const edge = Math.max(895, inner) * W / 1254;
              const amount = Math.max(0, Math.min(1, (v - 736) / 32, (966 - v) / 10));
              const start = v < 816 ? 0.714 : 0.66;
              for (let x = Math.floor(start * W); x < edge; x++) {
                bd[4 * (y * W + x) + 3] *= 1 - amount * Math.min(1, (edge - x) / 2);
              }
            }
          }
          // Drop tiny detached dust specks (< 1200px) outside main head/back silhouette
          {
            const bm = new Uint8Array(N);
            for (let i = 0; i < N; i++) if (bd[i * 4 + 3] > 20) bm[i] = 1;
            const { lb, comps } = labelMask(bm, W, H);
            for (let i = 0; i < N; i++) {
              if (lb[i] && comps[lb[i] - 1].area < 1200) bd[i * 4 + 3] = 0;
            }
          }
          log.push('reconstructed-back-skull');
        }

        // ── 3.5 Optional headroom padding + bespoke Mornye holographic astrolabe halo ──
        let outW = W, outH = H;
        let outBackExtra = backExtraId;
        let outBack = backId;
        let outFace = faceId;
        let outEyes = eyesId;
        let outHair = hairId;
        let outFrontExtra = frontExtraId;
        let outAhoge = ahogeId;

        if (cfg.padTopCanvas) {
          const padPx = cfg.padTopCanvas.padPx || 160;
          const dy = cfg.padTopCanvas.dy || 150;
          const dx = Math.round(padPx / 2);
          outW = W + padPx;
          outH = H + padPx;
          const padLayer = (id) => {
            const c = makeCanvas(outW, outH);
            const cx = c.getContext('2d', { willReadFrequently: true });
            cx.drawImage(dataToCanvas(id), dx, dy);
            return cx.getImageData(0, 0, outW, outH);
          };
          outBackExtra = padLayer(backExtraId);
          outBack = padLayer(backId);
          outFace = padLayer(faceId);
          outEyes = padLayer(eyesId);
          outHair = padLayer(hairId);
          outFrontExtra = padLayer(frontExtraId);
          outAhoge = padLayer(ahogeId);
          log.push('padded-canvas=' + outW + 'x' + outH);
        }

        if (cfg.renderMornyeHolographicHalo) {
          // Render Mornye's full iridescent astrolabe halo (outer pink-white-cyan beveled oval ring,
          // twin golden star-loop pole finials, inner glowing cyan orbital ring with 3 planet/node orbs,
          // central faceted 4-pointed iridescent diamond star, and floating starlight sparkles).
          const cHalo = makeCanvas(outW, outH);
          const hx = cHalo.getContext('2d', { willReadFrequently: true });
          const cx = outW * 0.5;
          const cy = 176;
          const tilt = -14 * Math.PI / 180;
          const outerRx = 285;
          const outerRy = 112;
          const bandHalf = 11.5;
          const innerRx = 200;
          const innerRy = 74;

          const draw4Star = (ctx, sx, sy, rxOut, ryOut, rIn, rot) => {
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
              const a = rot + (i * Math.PI) / 4;
              const isTip = i % 2 === 0;
              const r = isTip ? (i % 4 === 0 ? rxOut : ryOut) : rIn;
              const px = sx + Math.cos(a) * r;
              const py = sy + Math.sin(a) * r;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
          };

          hx.save();
          hx.translate(cx, cy);
          hx.rotate(tilt);

          // 1. Subtle luminous holographic aura under inner ring
          hx.save();
          hx.strokeStyle = 'rgba(110, 226, 255, 0.22)';
          hx.lineWidth = 26;
          hx.beginPath();
          hx.ellipse(0, 0, innerRx, innerRy, 0, 0, Math.PI * 2);
          hx.stroke();
          hx.restore();

          // 2. Twin symmetrical golden star-loop finials at opposite major-axis poles (-outerRx and +outerRx)
          for (const dir of [-1, 1]) {
            hx.save();
            hx.scale(dir, 1);

            const loopCx = outerRx + 50;
            const loopRx = 25;
            const loopRy = 14.5;

            // Golden elliptical astrolabe loop (tilted subtly in perspective)
            hx.save();
            hx.translate(loopCx, 0);
            hx.rotate(-0.18);
            const gLoop = hx.createLinearGradient(-loopRx, -loopRy, loopRx, loopRy);
            gLoop.addColorStop(0, '#FFF1BD');
            gLoop.addColorStop(0.45, '#E4BA60');
            gLoop.addColorStop(1, '#AE7F2D');
            // Outer dark gold contour
            hx.strokeStyle = '#63481F';
            hx.lineWidth = 8.2;
            hx.beginPath();
            hx.ellipse(0, 0, loopRx, loopRy, 0, 0, Math.PI * 2);
            hx.stroke();
            // Gold metallic fill
            hx.strokeStyle = gLoop;
            hx.lineWidth = 4.6;
            hx.beginPath();
            hx.ellipse(0, 0, loopRx, loopRy, 0, 0, Math.PI * 2);
            hx.stroke();
            // Thin specular highlight on upper arc
            hx.strokeStyle = 'rgba(255, 252, 232, 0.78)';
            hx.lineWidth = 1.6;
            hx.beginPath();
            hx.ellipse(0, 0, loopRx, loopRy, 0, -Math.PI * 0.9, -Math.PI * 0.1);
            hx.stroke();
            hx.restore();

            // Golden connector stem
            hx.strokeStyle = '#63481F';
            hx.lineWidth = 7.5;
            hx.lineCap = 'round';
            hx.beginPath();
            hx.moveTo(outerRx + 6, 0);
            hx.lineTo(loopCx - loopRx + 5, 0);
            hx.stroke();
            hx.strokeStyle = '#F2CE79';
            hx.lineWidth = 3.8;
            hx.beginPath();
            hx.moveTo(outerRx + 6, 0);
            hx.lineTo(loopCx - loopRx + 5, 0);
            hx.stroke();

            // Golden 4-pointed star inside loop
            const gStar = hx.createLinearGradient(loopCx - 16, -16, loopCx + 16, 16);
            gStar.addColorStop(0, '#FFF7D6');
            gStar.addColorStop(0.5, '#ECC56D');
            gStar.addColorStop(1, '#B88735');
            draw4Star(hx, loopCx, 0, 21, 16.5, 4.5, 0);
            hx.fillStyle = gStar;
            hx.fill();
            hx.strokeStyle = '#63481F';
            hx.lineWidth = 2.0;
            hx.lineJoin = 'round';
            hx.stroke();

            hx.restore();
          }

          // 3. Outer iridescent beveled elliptical ring (pink -> pearl white -> sky cyan -> lavender -> pink)
          {
            hx.save();
            // Build ring annulus via evenodd clip
            hx.beginPath();
            hx.ellipse(0, 0, outerRx + bandHalf, outerRy + bandHalf, 0, 0, Math.PI * 2);
            hx.ellipse(0, 0, outerRx - bandHalf, outerRy - bandHalf, 0, 0, Math.PI * 2);
            hx.clip('evenodd');

            // Base iridescent pink-white-cyan gradient across the ellipse
            const gBase = hx.createLinearGradient(-outerRx, outerRy * 0.7, outerRx, -outerRy * 0.7);
            gBase.addColorStop(0.00, '#F5A5DC');
            gBase.addColorStop(0.18, '#F9C9EB');
            gBase.addColorStop(0.38, '#F6F4FF');
            gBase.addColorStop(0.58, '#A9E2FC');
            gBase.addColorStop(0.76, '#D6C8FB');
            gBase.addColorStop(0.90, '#F7B4E3');
            gBase.addColorStop(1.00, '#F29ED8');
            hx.fillStyle = gBase;
            hx.fillRect(-outerRx - 20, -outerRy - 20, (outerRx + 20) * 2, (outerRy + 20) * 2);

            // Secondary cyan-blue holographic sheen sweep across lower-mid & top-right arcs (exact ref palette!)
            const gSweep1 = hx.createRadialGradient(outerRx * 0.42, -outerRy * 0.85, 10, outerRx * 0.42, -outerRy * 0.85, 175);
            gSweep1.addColorStop(0, 'rgba(116, 206, 252, 0.92)');
            gSweep1.addColorStop(0.55, 'rgba(168, 224, 255, 0.45)');
            gSweep1.addColorStop(1, 'rgba(168, 224, 255, 0)');
            hx.fillStyle = gSweep1;
            hx.fillRect(-outerRx - 20, -outerRy - 20, (outerRx + 20) * 2, (outerRy + 20) * 2);

            const gSweep2 = hx.createRadialGradient(-outerRx * 0.08, outerRy * 0.95, 12, -outerRx * 0.08, outerRy * 0.95, 195);
            gSweep2.addColorStop(0, 'rgba(128, 198, 250, 0.88)');
            gSweep2.addColorStop(0.55, 'rgba(196, 178, 248, 0.42)');
            gSweep2.addColorStop(1, 'rgba(196, 178, 248, 0)');
            hx.fillStyle = gSweep2;
            hx.fillRect(-outerRx - 20, -outerRy - 20, (outerRx + 20) * 2, (outerRy + 20) * 2);

            const gSweepPinkL = hx.createRadialGradient(-outerRx * 0.85, outerRy * 0.35, 10, -outerRx * 0.85, outerRy * 0.35, 155);
            gSweepPinkL.addColorStop(0, 'rgba(246, 152, 218, 0.92)');
            gSweepPinkL.addColorStop(1, 'rgba(246, 152, 218, 0)');
            hx.fillStyle = gSweepPinkL;
            hx.fillRect(-outerRx - 20, -outerRy - 20, (outerRx + 20) * 2, (outerRy + 20) * 2);

            const gSweepPinkR = hx.createRadialGradient(outerRx * 0.88, 0, 10, outerRx * 0.88, 0, 130);
            gSweepPinkR.addColorStop(0, 'rgba(246, 158, 220, 0.90)');
            gSweepPinkR.addColorStop(1, 'rgba(246, 158, 220, 0)');
            hx.fillStyle = gSweepPinkR;
            hx.fillRect(-outerRx - 20, -outerRy - 20, (outerRx + 20) * 2, (outerRy + 20) * 2);

            // Inner metallic groove shadow & bright white specular bevel ridge
            hx.strokeStyle = 'rgba(105, 96, 148, 0.42)';
            hx.lineWidth = 4.5;
            hx.beginPath();
            hx.ellipse(0, 0, outerRx - bandHalf + 2.5, outerRy - bandHalf + 2.5, 0, 0, Math.PI * 2);
            hx.stroke();

            hx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
            hx.lineWidth = 3.8;
            hx.beginPath();
            hx.ellipse(0, 0, outerRx + 2.2, outerRy + 2.2, 0, 0, Math.PI * 2);
            hx.stroke();

            hx.strokeStyle = 'rgba(130, 120, 172, 0.34)';
            hx.lineWidth = 2.0;
            hx.beginPath();
            hx.ellipse(0, 0, outerRx - 2.5, outerRy - 2.5, 0, 0, Math.PI * 2);
            hx.stroke();
            hx.restore();

            // Crisp cel-shaded outer & inner dark-lavender contours matching Mornye's lineart
            hx.strokeStyle = '#5B5478';
            hx.lineWidth = 2.8;
            hx.beginPath();
            hx.ellipse(0, 0, outerRx + bandHalf, outerRy + bandHalf, 0, 0, Math.PI * 2);
            hx.stroke();
            hx.lineWidth = 2.2;
            hx.beginPath();
            hx.ellipse(0, 0, outerRx - bandHalf, outerRy - bandHalf, 0, 0, Math.PI * 2);
            hx.stroke();
          }

          // 3b. Golden triangular/chevron clasps gripping the outer ring at BOTH major-axis poles!
          for (const dir of [-1, 1]) {
            hx.save();
            hx.scale(dir, 1);
            const gClasp = hx.createLinearGradient(outerRx - 14, -10, outerRx + 18, 10);
            gClasp.addColorStop(0, '#FFF2C0');
            gClasp.addColorStop(0.55, '#E3B85D');
            gClasp.addColorStop(1, '#AE7F2D');
            hx.beginPath();
            hx.moveTo(outerRx - 13, -11);
            hx.lineTo(outerRx + 19, 0);
            hx.lineTo(outerRx - 13, 11);
            hx.lineTo(outerRx - 6, 0);
            hx.closePath();
            hx.fillStyle = gClasp;
            hx.fill();
            hx.strokeStyle = '#63481F';
            hx.lineWidth = 2.2;
            hx.lineJoin = 'round';
            hx.stroke();
            hx.restore();
          }

          // 4. Inner glowing cyan-white orbital energy ring (readable on BOTH dark & white backgrounds!)
          {
            hx.save();
            const passes = [
              ['rgba(96, 224, 255, 0.34)', 18],
              ['rgba(116, 234, 255, 0.72)', 11.5],
              ['rgba(74, 188, 232, 0.92)', 8.4],
              ['#FFFFFF', 5.0],
            ];
            for (const [stroke, lw] of passes) {
              hx.strokeStyle = stroke;
              hx.lineWidth = lw;
              hx.beginPath();
              hx.ellipse(0, 0, innerRx, innerRy, 0, 0, Math.PI * 2);
              hx.stroke();
            }
            hx.restore();
          }

          // 5. Three glowing orbital beads / planets on the inner energy ring (exact positions from reference!)
          const drawGlowOrb = (ox, oy, rx, ry, rot) => {
            hx.save();
            hx.translate(ox, oy);
            hx.rotate(rot);
            // Outer cyan bloom
            const gGlow = hx.createRadialGradient(0, 0, rx * 0.4, 0, 0, rx * 2.1);
            gGlow.addColorStop(0, 'rgba(135, 238, 255, 0.72)');
            gGlow.addColorStop(1, 'rgba(135, 238, 255, 0)');
            hx.fillStyle = gGlow;
            hx.beginPath();
            hx.ellipse(0, 0, rx * 2.1, ry * 2.1, 0, 0, Math.PI * 2);
            hx.fill();
            // Crisp aqua edge + glowing pearl-white body
            const gOrb = hx.createRadialGradient(-rx * 0.25, -ry * 0.25, 1, 0, 0, rx);
            gOrb.addColorStop(0, '#FFFFFF');
            gOrb.addColorStop(0.68, '#EAFEFF');
            gOrb.addColorStop(1, '#9EE8FA');
            hx.fillStyle = gOrb;
            hx.strokeStyle = '#56B8DD';
            hx.lineWidth = 2.0;
            hx.beginPath();
            hx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
            hx.fill();
            hx.stroke();
            hx.restore();
          };
          // 5a. Large lower-left planet orb (~146°)
          {
            const a = (146 * Math.PI) / 180;
            drawGlowOrb(Math.cos(a) * innerRx, Math.sin(a) * innerRy, 16.5, 15.5, 0);
          }
          // 5b. Smaller companion moon bead (~171°, just above-left of the large orb!)
          {
            const a = (171 * Math.PI) / 180;
            drawGlowOrb(Math.cos(a) * innerRx, Math.sin(a) * innerRy, 8.2, 7.8, 0);
          }
          // 5c. Upper-right tilted oval node bead (~-28°)
          {
            const a = (-28 * Math.PI) / 180;
            drawGlowOrb(Math.cos(a) * innerRx, Math.sin(a) * innerRy, 11.5, 7.4, -0.55);
          }

          // 6. Center floating 4-pointed faceted holographic diamond star
          {
            hx.save();
            // Rotate slightly counter to tilt so star stands graceful & crisp (matches reference!)
            hx.rotate(0.28);
            const rxOut = 48;
            const ryOut = 56;
            const rIn = 13.5;

            // Soft luminous halo behind center star
            const gBack = hx.createRadialGradient(0, 0, 6, 0, 0, 66);
            gBack.addColorStop(0, 'rgba(170, 236, 255, 0.52)');
            gBack.addColorStop(0.6, 'rgba(244, 198, 236, 0.22)');
            gBack.addColorStop(1, 'rgba(255, 255, 255, 0)');
            hx.fillStyle = gBack;
            hx.beginPath();
            hx.arc(0, 0, 66, 0, Math.PI * 2);
            hx.fill();

            // 8 faceted metallic-iridescent triangles
            const pts = [];
            for (let i = 0; i < 8; i++) {
              const a = (i * Math.PI) / 4;
              const isTip = i % 2 === 0;
              const r = isTip ? (i % 4 === 0 ? rxOut : ryOut) : rIn;
              pts.push([Math.cos(a) * r, Math.sin(a) * r]);
            }
            const facetColors = [
              '#E3F6FF', // right-bottom-upper
              '#F7CBE8', // bottom-right
              '#E6E0FA', // bottom-left
              '#C5EEFF', // left-bottom
              '#FFFFFF', // left-top
              '#D4F3FF', // top-left
              '#FFFFFF', // top-right
              '#FAD5EC', // right-top
            ];
            for (let i = 0; i < 8; i++) {
              const p1 = pts[i];
              const p2 = pts[(i + 1) % 8];
              hx.beginPath();
              hx.moveTo(0, 0);
              hx.lineTo(p1[0], p1[1]);
              hx.lineTo(p2[0], p2[1]);
              hx.closePath();
              hx.fillStyle = facetColors[i];
              hx.fill();
            }
            // Subtle inner crystal ridge lines
            hx.strokeStyle = 'rgba(128, 134, 174, 0.42)';
            hx.lineWidth = 1.2;
            for (let i = 0; i < 8; i++) {
              hx.beginPath();
              hx.moveTo(0, 0);
              hx.lineTo(pts[i][0], pts[i][1]);
              hx.stroke();
            }
            // Crisp cel-shaded outline so star pops on both white and dark backgrounds
            draw4Star(hx, 0, 0, rxOut, ryOut, rIn, 0);
            hx.strokeStyle = '#62668A';
            hx.lineWidth = 2.2;
            hx.lineJoin = 'round';
            hx.stroke();
            hx.restore();
          }

          // 7. Tiny floating 4-pointed starlight sparkles around the ring (matching reference!)
          const sparkles = [
            [-outerRx - 18, 42, 13, 15, 3.2],   // outside lower-left rim
            [-128, outerRy - 14, 10, 12, 2.5],  // below lower-left inner orbit
            [124, -outerRy + 18, 11, 13, 2.8],  // upper-right between inner & outer rings
            [outerRx - 44, 18, 8.5, 10, 2.2],   // subtle glint inside right arc
            [-196, -34, 8, 9.5, 2.0],           // subtle glint upper-left
          ];
          for (const [sx, sy, srx, sry, sin] of sparkles) {
            hx.save();
            hx.translate(sx, sy);
            hx.rotate(-tilt); // keep sparkles crisp upright in world space
            draw4Star(hx, 0, 0, srx, sry, sin, 0);
            hx.fillStyle = '#FFFFFF';
            hx.fill();
            hx.strokeStyle = '#68BFE2';
            hx.lineWidth = 1.6;
            hx.lineJoin = 'round';
            hx.stroke();
            hx.restore();
          }

          hx.restore();
          outBackExtra = hx.getImageData(0, 0, outW, outH);
          log.push('rendered-mornye-holographic-halo');
        }

        // ── 4. Build clean flat composite from our completed layers (for fallback & audit) ──
        const flatId = new ImageData(outW, outH);
        overOnto(flatId, outBackExtra);
        overOnto(flatId, outBack);
        overOnto(flatId, outFace);
        overOnto(flatId, outEyes);
        overOnto(flatId, outHair);
        if (cfg.mirrorRightEyeToLeft) {
          // Mornye flat fallback: show 58% through-hair eye over left bang
          const thEyes = new ImageData(new Uint8ClampedArray(outEyes.data), outW, outH);
          for (let i = 3; i < thEyes.data.length; i += 4) thEyes.data[i] = Math.round(thEyes.data[i] * 0.58);
          overOnto(flatId, thEyes);
        }
        overOnto(flatId, outFrontExtra);
        overOnto(flatId, outAhoge);

        const out = {
          flat: scaleCanvasToPng(dataToCanvas(flatId), outSize),
          back: scaleCanvasToPng(dataToCanvas(outBack), outSize),
          face: scaleCanvasToPng(dataToCanvas(outFace), outSize),
          eyes: scaleCanvasToPng(dataToCanvas(outEyes), outSize),
          hair: scaleCanvasToPng(dataToCanvas(outHair), outSize),
          backExtra: hasNonEmpty(outBackExtra) ? scaleCanvasToPng(dataToCanvas(outBackExtra), outSize) : null,
          frontExtra: hasNonEmpty(outFrontExtra) ? scaleCanvasToPng(dataToCanvas(outFrontExtra), outSize) : null,
          ahoge: hasNonEmpty(outAhoge) ? scaleCanvasToPng(dataToCanvas(outAhoge), outSize) : null,
          log,
        };
        return out;
      };
    })()`);

    for (const cfg of targets) {
      const charDir = path.join(handoffDir, cfg.folder);
      const manifest = JSON.parse(fs.readFileSync(path.join(charDir, 'layers.json'), 'utf8'));
      const bucketUrls = {
        backExtra: [],
        backBase: [],
        backAttach: [],
        faceBase: [],
        faceAttach: [],
        eyes: [],
        hairBase: [],
        hairAttach: [],
        frontExtra: [],
        ahoge: [],
      };
      const namedUrls = {};

      for (const l of manifest.layers) {
        const url = toHandoffUrl(path.join(cfg.folder, l.png));
        namedUrls[l.name] = url;
        const targetRole = cfg.overrides?.[l.name] ?? l.key;
        if (targetRole === 'ignore') continue;
        if (targetRole === 'backExtra') bucketUrls.backExtra.push(url);
        else if (targetRole === 'back') {
          if (l.key === 'back') bucketUrls.backBase.push(url);
          else bucketUrls.backAttach.push(url);
        } else if (targetRole === 'face') {
          if (l.key === 'face') bucketUrls.faceBase.push(url);
          else bucketUrls.faceAttach.push(url);
        } else if (targetRole === 'eyes') bucketUrls.eyes.push(url);
        else if (targetRole === 'hair') {
          if (l.key === 'hair') bucketUrls.hairBase.push(url);
          else bucketUrls.hairAttach.push(url);
        } else if (targetRole === 'frontExtra') bucketUrls.frontExtra.push(url);
        else if (targetRole === 'ahoge') bucketUrls.ahoge.push(url);
      }

      const healFile = findHealFile(healDir, cfg.healPrefix);
      const payload = {
        cfg,
        size: manifest.size,
        compUrl: toHandoffUrl(path.join(cfg.folder, cfg.compName)),
        healUrl: healFile ? toHealUrl(healFile) : null,
        bucketUrls,
        namedUrls,
        outSize: OUT_SIZE,
      };

      const res = await evaluate(`window.__importHandoffChar(${JSON.stringify(payload)})`);
      const destDir = path.join(workDir, cfg.id);
      fs.mkdirSync(destDir, { recursive: true });

      // Remove stale extra PNGs if a character no longer has them (e.g. Mutsumi / Sakiko frontExtra)
      for (const stale of ['backExtra.png', 'frontExtra.png', 'ahoge.png', 'raw_nobangs.png']) {
        const p = path.join(destDir, stale);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }

      for (const role of ['flat', 'back', 'face', 'eyes', 'hair', 'backExtra', 'frontExtra', 'ahoge']) {
        if (res[role]) saveDataUrlPng(res[role], path.join(destDir, `${role}.png`));
      }

      const active = ['backExtra', 'back', 'face', 'eyes', 'hair', 'frontExtra', 'ahoge'].filter((k) => Boolean(res[k]));
      console.log(`[ok] ${cfg.folder} -> work/${cfg.id} [${active.join(', ')}] ${res.log.join(' ')}`);
      summary.push({ id: cfg.id, folder: cfg.folder, active, healUsed: Boolean(healFile), log: res.log });
    }
  });
  } finally {
    server.close();
  }

  return summary;
}

if (process.argv[1] && import.meta.url === new URL(`file:///${path.resolve(process.argv[1]).replace(/\\/g, '/')}`).href) {
  const onlyIds = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  await importHandoffCharacters({ onlyIds: onlyIds.length ? onlyIds : null });
}
