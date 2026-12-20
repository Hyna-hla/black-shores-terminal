import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getCharacter, resolvePackPath } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../../lib/chrome-cdp.mjs';
import { extractTripletLayers } from '../extract-triplet.mjs';
import { compileCharacterPack } from '../build-pack.mjs';
import { runPackQa } from '../qa-grid.mjs';

const SPECS_DIR = dirname(fileURLToPath(import.meta.url));
const PIPELINE_DIR = resolve(SPECS_DIR, '..');
const REPO_ROOT = resolve(PIPELINE_DIR, '../..');
const QA_DIR = join(PIPELINE_DIR, 'qa');

export const BATCH1A_SPECS = {
  cartethyia: {
    hasForeheadMark: true,
    foreheadMarkBounds: { x: 468, y: 425, w: 40, h: 110 },
    hairMode: 'diff-crown',
    hairIncludePredicate: ({ y, r, b }) => {
      // Exclude blue teardrop earrings hanging below elf ears; let diff-crown trace exact natural lock tips
      if (b > r + 18 && y >= 555 && y <= 710) return 0;
      return 1;
    },
    forceHairSolidPredicate: ({ x, y, r, g, b, L, A, B }) => {
      // Protect both golden front cheek-lock strands & pale cream specular highlights across y=468..580
      // while strictly excluding blue teardrop earrings and outer pink elf-ear tips
      if (y < 468 || y > 580) return false;
      if (b > r + 12) return false;
      const isPinkEar = L > 72 && (r - g) > 5 && (r - g) > (g - b) && (g - b) < 22 && A > 5.5 && B < 17;
      if (isPinkEar) return false;
      const t = (y - 468) / (580 - 468);
      const isGoldenOrCream =
        r > b + 28 ||
        (L > 75 && r >= b) ||
        (L < 75 && r >= b + 14);
      const inLeftLock = x >= (230 - 8 * t) && x <= (318 - 18 * t);
      const inRightLock = x >= (642 + 18 * t) && x <= (730 + 8 * t);
      return isGoldenOrCream && (inLeftLock || inRightLock);
    },
    extraOpts: {
      diffDe: 14,
      chamferRadius: 2,
      minCompArea: 80,
      roi: { x: 60, y: 150, w: 904, h: 360 },
      allowDirectDiffRoi: { x: 250, y: 200, w: 524, h: 255 },
      directDiffDe: 14,
    },
    extraSplit: ({ y }) => (y >= 150 && y <= 500 ? 'frontExtra' : null),
    hairOpts: { crownY: 485, crownArch: 0, diffDe: 7.5, lowerDiffDe: 6, skinDe: 6, closeRadius: 5, minCompArea: 450, boostL: 10 },
  },

  iuno: {
    hairMode: 'diff-crown',
    hairIncludePredicate: ({ x, y, nxBgAlpha }) => {
      // Keep entire ahoge + full upper crown outline at 100% solid opacity (never blur top lineart!)
      if (y < 235 || (y < 325 && nxBgAlpha < 0.25)) return 1;
      // Curve smoothly around skull dome (exclude outer twintail loops protruding beyond temple ties)
      const t = Math.min(1, Math.max(0, (360 - y) / 140));
      const pad = 28 * t * t;
      return x >= (205 + pad) && x <= (755 - pad) ? 1 : 0;
    },
    extraOpts: {
      hasBackExtra: true,
      diffDe: 14,
      chamferRadius: 2,
      minCompArea: 60,
      roi: { x: 20, y: 60, w: 984, h: 740 },
    },
    extraSplit: ({ y, flatL, chroma, r, g, b }) => {
      // Dangling dark charcoal ribbons only (keep white criss-cross laces & gold ornaments on frontExtra)
      const isBlackRibbon = y > 435 && flatL < 42 && chroma < 22 && Math.abs(r - g) < 16 && Math.abs(g - b) < 20;
      if (isBlackRibbon) return 'backExtra';
      return 'frontExtra';
    },
    hairOpts: { crownY: 545, crownArch: 105, diffDe: 14, lowerDiffDe: 8, skinDe: 6, closeRadius: 4, minCompArea: 450, boostL: 12 },
  },

  mornye: {
    hairMode: 'diff-crown',
    bangsCoverEyes: true,
    hairIncludePredicate: ({ x, y, r, g, b, L }) => {
      // Front bob bangs & cheek tips sit cleanly above y=655; drop lower ribbon/bob redraw wobble completely
      if (y >= 655) return 0;
      // Exclude outer rear bob edge wobble on left/right below y=540
      if (y > 540 && (x < 190 || x > 800)) return 0;
      if (y > 610 && (x < 345 || x > 615) && ((r > b + 16 && r > g + 6) || (r > g + 12 && b > g + 12 && L < 88))) {
        return 0;
      }
      return 1;
    },
    extraOpts: {
      hasBackExtra: true,
      diffDe: 12,
      chamferRadius: 1,
      minCompArea: 36,
      roi: { x: 180, y: 20, w: 664, h: 480 },
      allowDirectDiffRoi: { x: 200, y: 25, w: 624, h: 440 },
      directDiffDe: 12,
    },
    extraSplit: ({ x, y }) => {
      if (y < 210) return 'backExtra'; // Floating crystal diamond halo
      if (y >= 210 && y < 445 && x >= 225 && x <= 335 && !(x > 304 && y > 395)) return 'frontExtra'; // Twin silver triangle hairclips
      return null;
    },
    hairOpts: { crownY: 455, diffDe: 4.8, lowerDiffDe: 18, lowerOpenRadius: 2, skinDe: 4.5, closeRadius: 4, minCompArea: 2000, boostL: 8 },
  },

  sigrika: {
    hairMode: 'diff-crown',
    hairIncludePredicate: ({ x, y, r, g, b }) => {
      // Exclude gold triangle earring, white rim, & ear cuffs strictly outside orange hanging locks
      const isOutsideLock = x < 208 || x > 742;
      if (y >= 540 && y <= 735 && isOutsideLock && (r - g) < 58 && (r - b) < 88) return 0;
      return 1;
    },
    forceHairSolidPredicate: ({ x, y, r, g, b, L }) => {
      // Keep full left hanging orange lock continuous across y=598..700 over matching orange back bob
      if (y < 598 || y > 700) return false;
      const isOrangeOrLockOutline = (r - g > 25 && r - b > 45) || (L < 65 && r > g + 10);
      return x >= 210 && x <= 298 && isOrangeOrLockOutline;
    },
    extraOpts: {
      hasBackExtra: true,
      diffDe: 13,
      chamferRadius: 2,
      minCompArea: 300,
      roi: { x: 50, y: 55, w: 924, h: 720 },
    },
    extraSplit: ({ x, y, r, g, b, flatL, flatA, flatB, chroma }) => {
      // Strip stray vivid orange hair shards clinging to star ornaments (muted beige-gold gems have r-b <= 55, r-g <= 28)
      const isOrangeHair = r - b > 75 && r - g > 45;
      if (isOrangeHair) return null;
      // Drop small muted gray-purple speck below left star
      if (x >= 150 && x <= 185 && y >= 355 && y <= 390) return null;
      // Route lower-tip lilac/purple ribbon edge pixels away from frontExtra
      if (y > 372 && (flatA > 8 || flatB < -12) && (x < 250 || x > 745)) return 'backExtra';
      // Keep white headdress & 4-point star outlines strictly on frontExtra (before purple ribbon test!)
      const isStarWhiteOrOutline = y < 380 && flatL > 38 && chroma < 16 && (Math.abs(flatA) < 5 || flatL > 65);
      if (isStarWhiteOrOutline && y < 350) return 'frontExtra';
      if (y < 395 && flatL > 62 && chroma < 14) return 'frontExtra';
      // Route saturated purple ribbons & tiny teal edge tucked under left star strictly to backExtra
      const isPurple = (flatL < 74 && chroma >= 12 && b > g + 8 && (flatB < -8 || flatA > 4)) && y >= 330;
      const isTealRibbonEdge = g > r + 12 && b > r + 12 && y > 320 && y < 370 && x < 230;
      if ((isPurple || isTealRibbonEdge) && (x < 280 || x > 730)) return 'backExtra';
      const isOuterRibbonArea = y > 365 && (x < 250 || x > 750);
      if (isOuterRibbonArea && (isPurple || y > 410)) return 'backExtra';
      if (y <= 415) return 'frontExtra';
      return null;
    },
    hairOpts: { crownY: 480, diffDe: 14, lowerDiffDe: 8, skinDe: 6, closeRadius: 3, minCompArea: 450, boostL: 10 },
  },

  hutao: {
    hairMode: 'diff-crown',
    hairIncludePredicate: null, // Pure artist-drawn diff silhouette separates cheek wings from crimson twintails
    extraOpts: {
      diffDe: 12,
      chamferRadius: 2,
      minCompArea: 120,
      roi: { x: 80, y: 60, w: 864, h: 660 },
      allowDirectDiffRoi: { x: 95, y: 70, w: 834, h: 420 },
      directDiffDe: 12,
    },
    extraSplit: ({ y }) => (y <= 700 ? 'frontExtra' : null),
    hairOpts: { crownY: 495, diffDe: 14, lowerDiffDe: 7, skinDe: 6, closeRadius: 4, minCompArea: 450, boostL: 8 },
  },

  si: {
    hairMode: 'diff-crown',
    hairIncludePredicate: ({ x, y, r, g, b, L }) => {
      // Exclude yellow-gold talisman body (x<222 or x>738) and outer black talisman edge (x<204 or x>756)
      // while preserving crisp outer dark outlines on both mint-white front locks.
      if (y < 520) return 1;
      const isGoldTalisman = (x < 222 || x > 738) && (r > b + 35 && g > b + 30);
      const isBlackTalisman = (x < 204 || x > 756) && L < 55;
      return (isGoldTalisman || isBlackTalisman) ? 0 : 1;
    },
    extraOpts: {
      diffDe: 12,
      chamferRadius: 1,
      minCompArea: 60,
      roi: { x: 160, y: 16, w: 704, h: 410 },
      allowDirectDiffRoi: { x: 170, y: 20, w: 684, h: 360 },
      directDiffDe: 13,
    },
    extraSplit: ({ y }) => (y < 410 ? 'frontExtra' : null),
    hairOpts: { crownY: 470, diffDe: 4.8, lowerDiffDe: 5.0, skinDe: 3.5, closeRadius: 4, minCompArea: 450, boostL: 4, sheenBack: false },
  },

  sakiko: {
    hairMode: 'diff-crown',
    hairIncludePredicate: null, // Pure artist-drawn diff silhouette isolates inner wavy cheek locks from ears & twintails
    extraOpts: {
      diffDe: 13,
      chamferRadius: 2,
      minCompArea: 100,
      roi: { x: 50, y: 360, w: 924, h: 340 },
      allowDirectDiffRoi: { x: 60, y: 375, w: 860, h: 310 },
      directDiffDe: 13,
    },
    extraSplit: ({ x, y }) => {
      if (y >= 365 && y <= 695 && (x < 260 || x > 700)) return 'frontExtra';
      return null;
    },
    hairOpts: { crownY: 455, crownArch: 0, lowerOpenRadius: 2, diffDe: 14, lowerDiffDe: 8, skinDe: 6, closeRadius: 4, minCompArea: 450, boostL: 10 },
  },

  mutsumi: {
    hairMode: 'diff-crown',
    hairIncludePredicate: null, // Pure artist-drawn diff silhouette isolates slender cheek locks from ears & outer back hair
    extraOpts: {
      diffDe: 11,
      chamferRadius: 1,
      minCompArea: 30,
      roi: { x: 650, y: 420, w: 140, h: 150 },
      allowDirectDiffRoi: { x: 655, y: 425, w: 130, h: 140 },
      directDiffDe: 12,
    },
    extraSplit: ({ x, y }) => (x >= 650 && x <= 790 && y >= 420 && y <= 570 ? 'frontExtra' : null),
    hairOpts: { crownY: 470, crownArch: 0, lowerOpenRadius: 2, diffDe: 4.8, lowerDiffDe: 6.5, skinDe: 3.5, closeRadius: 4, minCompArea: 450, boostL: 8 },
  },
};

export const BATCH1A_IDS = Object.keys(BATCH1A_SPECS);

export async function renderBatchComparison(outPath = join(QA_DIR, 'batch1a-comparison.png')) {
  const compareIds = ['shorekeeper', 'aemeath', ...BATCH1A_IDS];
  const entries = compareIds.map((id) => {
    const spec = getCharacter(id);
    const packPath = resolvePackPath(REPO_ROOT, id);
    if (!existsSync(packPath)) {
      throw new Error(`Missing pack for comparison sheet: ${packPath}`);
    }
    return {
      id: spec.id,
      nameZh: spec.nameZh,
      gameId: spec.gameId,
      isBaseline: id === 'shorekeeper' || id === 'aemeath',
      httpUrl: '/' + spec.packRelPath.replace(/\\/g, '/'),
    };
  });

  let pngBuf = null;
  await withHeadlessPage(async ({ navigate, evaluate, screenshot, setViewport }) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    await setViewport(1600, 960, 1);

    const ok = await evaluate(`(async () => {
      const entries = ${JSON.stringify(entries)};
      document.body.innerHTML = '';
      document.body.style.cssText = 'margin:0;padding:24px;width:1600px;background:#0f1218;color:#eef2f8;font:13px/1.4 system-ui,-apple-system,sans-serif;';
      const title = document.createElement('h1');
      title.textContent = 'Batch 1A Mode A Lineless-Mochi Comparison (Baselines: Shorekeeper & Aemeath + 8 Rebuilt Characters)';
      title.style.cssText = 'margin:0 0 18px;font-size:18px;font-weight:700;letter-spacing:0.01em;';
      document.body.appendChild(title);

      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(5, 1fr);gap:16px;';
      document.body.appendChild(grid);

      const els = [];
      for (const item of entries) {
        const pack = await fetch(item.httpUrl).then((r) => r.json());
        const rigId = 'cmp-' + item.id;
        window.BotAvatar.define(rigId, pack);

        const card = document.createElement('div');
        card.style.cssText = 'position:relative;height:310px;border-radius:14px;border:1px solid ' +
          (item.isBaseline ? '#4a7ec7' : '#283040') +
          ';background:linear-gradient(135deg,#181c26 0%,#181c26 48%,#252a36 48%,#252a36 100%);display:flex;align-items:center;justify-content:center;overflow:hidden;';

        const av = document.createElement('bot-avatar');
        av.setAttribute('rig', rigId);
        av.setAttribute('pose', '0 0');
        av.setAttribute('blink', 'off');
        av.style.width = '210px';

        const lbl = document.createElement('div');
        lbl.style.cssText = 'position:absolute;left:10px;right:10px;bottom:10px;padding:4px 9px;border-radius:7px;background:rgba(12,15,22,0.82);font:12px/1.3 ui-monospace,Consolas,monospace;color:#e4ecfa;display:flex;justify-content:space-between;';
        const leftSpan = document.createElement('span');
        leftSpan.textContent = item.nameZh + ' (' + item.id + ')';
        const rightSpan = document.createElement('span');
        rightSpan.style.color = item.isBaseline ? '#7cc4ff' : '#8fd8b8';
        rightSpan.textContent = item.isBaseline ? 'BASELINE' : item.gameId;
        lbl.append(leftSpan, rightSpan);

        card.append(av, lbl);
        grid.appendChild(card);
        els.push(av);
      }

      const readyAll = await Promise.all(els.map((el) => new Promise((res) => {
        if (el.tex) return res(true);
        const t = setTimeout(() => res(Boolean(el.tex)), 8000);
        el.addEventListener('load', () => { clearTimeout(t); res(Boolean(el.tex)); }, { once: true });
      })));

      for (const el of els) {
        el.resize?.();
        el.applyPose?.();
      }
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return readyAll.every(Boolean);
    })()`);

    if (!ok) {
      throw new Error('One or more avatars failed to initialize while rendering batch1a-comparison.png');
    }

    const [docW, docH] = await evaluate('[document.documentElement.scrollWidth, document.documentElement.scrollHeight]');
    await setViewport(Math.max(1600, docW), Math.max(760, docH), 1);
    await evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    pngBuf = await screenshot({ captureBeyondViewport: true });
  }, { width: 1600, height: 960, deviceScaleFactor: 1 });

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, pngBuf);
  return { outPath, bytes: pngBuf.byteLength };
}

export async function runBatch1a(targetIds = BATCH1A_IDS) {
  const results = [];
  for (const id of targetIds) {
    const spec = BATCH1A_SPECS[id];
    if (!spec) throw new Error(`Unknown batch1a charId: "${id}"`);
    const roster = getCharacter(id);
    console.log(`\n=== [${id}] (${roster.gameId}) ===`);

    const ex = await extractTripletLayers({ charId: id, ...spec });
    console.log('  extract:', JSON.stringify(ex.diagnostics));
    console.log('  refine :', JSON.stringify(ex.refine?.metrics));

    const pack = await compileCharacterPack({ charId: id });
    const layers = Object.entries(pack.layers).filter(([, v]) => Boolean(v)).map(([k]) => k);
    console.log(`  pack   : v${pack.version} eyes=${pack.rig?.eyes?.style} zoom=${pack.rig?.zoom} [${layers.join(', ')}]`);

    const qa = await runPackQa({
      charId: id,
      compareBaselineIds: ['shorekeeper', 'aemeath'],
    });
    console.log(`  qa     : passed=${qa.passed} checks=${JSON.stringify(qa.checks)}`);
    results.push({ id, extract: ex, qa });
  }

  // Always update combined comparison sheet when all 8 packs exist
  const allReady = BATCH1A_IDS.every((id) => existsSync(resolvePackPath(REPO_ROOT, id)));
  let comparison = null;
  if (allReady) {
    comparison = await renderBatchComparison();
    console.log(`\n=== comparison sheet: ${comparison.outPath} (${comparison.bytes} bytes) ===`);
  }
  return { results, comparison };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const cliIds = process.argv.slice(2).filter(Boolean);
  const { results } = await runBatch1a(cliIds.length ? cliIds : BATCH1A_IDS);
  const failed = results.filter((r) => !r.qa.passed);
  if (failed.length) {
    console.error(`QA failed for: ${failed.map((f) => f.id).join(', ')}`);
    process.exit(1);
  }
}
