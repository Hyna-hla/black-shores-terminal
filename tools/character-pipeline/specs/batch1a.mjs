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
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y, r, g, b, smoothstep }) => {
      // Exclude blue teardrop earrings hanging below elf ears
      if (b > r + 18 && y >= 555 && y <= 710) return 0;
      // Full golden crown & parted bangs tapering smoothly above elf ears
      const crownW = 1 - smoothstep(495, 565, y);
      // Smoothly follow outer boundary of front cheek-framing golden locks (no bottom chop!)
      const leftLockW = smoothstep(205, 245, x) * (1 - smoothstep(325, 365, x));
      const rightLockW = smoothstep(758, 718, x) * (1 - smoothstep(638, 598, x));
      const lockBandW = smoothstep(475, 535, y) * Math.max(leftLockW, rightLockW);
      return Math.max(crownW, lockBandW);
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
    hairOpts: { diffDe: 14, skinDe: 6, minCompArea: 420, boostL: 10 },
  },

  iuno: {
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y, nxBgAlpha, smoothstep }) => {
      // Full ahoge floating cleanly over background (zero rectangular box crop!)
      if (y < 330 && nxBgAlpha < 0.25) return 1;
      // Smooth elliptical cobalt skull crown + bangs + cyan streak
      const dx = (x - 481) / 288;
      const dy = (y - 425) / 252;
      const dist = Math.hypot(dx, dy);
      const domeW = 1 - smoothstep(0.86, 1.06, dist);
      // Inner cheek-framing cobalt side locks blended organically from crown (tips end over background!)
      const leftLockW = smoothstep(192, 232, x) * (1 - smoothstep(335, 375, x));
      const rightLockW = smoothstep(772, 732, x) * (1 - smoothstep(625, 585, x));
      const lockFadeY = 1 - smoothstep(755, 815, y);
      const lockW = smoothstep(430, 500, y) * lockFadeY * Math.max(leftLockW, rightLockW);
      return Math.max(domeW, lockW);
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
    hairOpts: { diffDe: 14, skinDe: 6, minCompArea: 120, boostL: 12 },
  },

  mornye: {
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y, r, g, b, L, smoothstep }) => {
      // Fade gold triangle earrings & lilac-pink ribbons smoothly into back.png
      const isGoldOrLilac = y > 620 && (x < 345 || x > 615) && ((r > b + 16 && r > g + 6) || (r > g + 12 && b > g + 12 && L < 88));
      if (isGoldOrLilac) return 0;
      // Smooth curved fade across outer lower rear bob tails (inner curls stay crisp over background)
      const outerSide = Math.max(1 - smoothstep(260, 325, x), smoothstep(635, 700, x));
      const tailFade = 1 - outerSide * smoothstep(635, 725, y);
      const bottomFade = 1 - smoothstep(705, 760, y);
      return Math.min(tailFade, bottomFade);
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
      if (y >= 210 && y < 465 && x >= 195 && x <= 390) return 'frontExtra'; // Twin silver triangle hairclips
      return null;
    },
    hairOpts: { diffDe: 4.8, skinDe: 3.5, minCompArea: 110, boostL: 8 },
  },

  sigrika: {
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y, r, g, b, L, smoothstep }) => {
      // Exclude gold triangle earring, white earring rim, & ear cuffs hanging on/below elf ears
      const isWarmOrWhiteEarring =
        y >= 565 && y <= 735 && (x < 236 || x > 720) &&
        ((r - b > 35 && g > 140 && r - g < 35) || (r > 185 && g > 175 && b > 165 && Math.abs(r - b) < 35) || (L < 68 && (r - g) < 28));
      if (isWarmOrWhiteEarring) return 0;
      // Exclude outer elf ear tips/skin rims extending past crown hair (y 540..635; orange hair has r-g > 65, r-b > 110)
      if (y >= 540 && y <= 635 && (x < 208 || x > 742) && (r - g) < 58 && (r - b) < 88) return 0;
      // Full orange crown + ahoge + bangs curving smoothly past ears (real NB ear mask removes ear interiors!)
      const crownW = 1 - smoothstep(520, 600, y);
      // Natural full left orange lock + right orange side braid (tips finish cleanly over background!)
      const leftLockW = smoothstep(195, 232, x) * (1 - smoothstep(325, 360, x));
      const rightBraidW = smoothstep(605, 635, x) * (1 - smoothstep(725, 760, x));
      const sideSoft = (1 - smoothstep(590, 665, y)) * smoothstep(130, 175, x) * (1 - smoothstep(785, 830, x));
      return Math.max(crownW, sideSoft, leftLockW, rightBraidW);
    },
    extraOpts: {
      hasBackExtra: true,
      diffDe: 13,
      chamferRadius: 2,
      minCompArea: 60,
      roi: { x: 50, y: 55, w: 924, h: 720 },
    },
    extraSplit: ({ x, y, r, g, b, flatL, flatA, flatB, chroma }) => {
      // Strip stray vivid orange hair shards clinging to star ornaments (muted beige-gold gems have r-b <= 55, r-g <= 28)
      const isOrangeHair = r - b > 75 && r - g > 45;
      if (isOrangeHair) return null;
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
    hairOpts: { diffDe: 14, skinDe: 6, minCompArea: 420, boostL: 10 },
  },

  hutao: {
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y, smoothstep }) => {
      // Smooth curved fade into lower crimson twintails (deeper at inner cheek curls, zero flat horizontal cut!)
      const dxNorm = Math.min(1, Math.abs(x - 480) / 330);
      const yFadeStart = 640 - 38 * dxNorm * dxNorm;
      const yFadeEnd = 716 - 38 * dxNorm * dxNorm;
      return 1 - smoothstep(yFadeStart, yFadeEnd, y);
    },
    extraOpts: {
      diffDe: 12,
      chamferRadius: 2,
      minCompArea: 120,
      roi: { x: 80, y: 60, w: 864, h: 660 },
      allowDirectDiffRoi: { x: 95, y: 70, w: 834, h: 420 },
      directDiffDe: 12,
    },
    extraSplit: ({ y }) => (y <= 700 ? 'frontExtra' : null),
    hairOpts: { diffDe: 14, skinDe: 6, minCompArea: 120, boostL: 8 },
  },

  si: {
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y, r, g, b, L, smoothstep }) => {
      // Exclude black-gold talismans hanging below elf ears
      const isTalisman = y >= 520 && (x < 222 || x > 738) && (L < 55 || (r > b + 35 && g > b + 30));
      if (isTalisman) return 0;
      // Full pale mint-white crown + bangs (with black bang streak!) fading smoothly above low twin side buns
      const crownW = 1 - smoothstep(485, 565, y);
      // Long pointed pale mint-white cheek-framing locks extending naturally all the way to tips over background
      const leftLockW = smoothstep(182, 224, x) * (1 - smoothstep(340, 380, x));
      const rightLockW = smoothstep(778, 736, x) * (1 - smoothstep(620, 580, x));
      const lockBandW = smoothstep(455, 520, y) * Math.max(leftLockW, rightLockW);
      return Math.max(crownW, lockBandW);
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
    hairOpts: { diffDe: 4.8, skinDe: 3.5, minCompArea: 420, boostL: 4, sheenBack: false },
  },

  sakiko: {
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y, smoothstep }) => {
      // Full ice-blue crown + bangs above twintail tie points
      const crownW = 1 - smoothstep(435, 505, y);
      // Smooth diagonal-curved outer envelope hugging inner wavy cheek locks (zero vertical notches, no bottom chop!)
      const t = Math.min(1, Math.max(0, (y - 470) / 300));
      const outerEdgeL = 205 - 75 * t;
      const outerEdgeR = 755 + 75 * t;
      const lockW = smoothstep(outerEdgeL - 22, outerEdgeL + 22, x) * (1 - smoothstep(outerEdgeR - 22, outerEdgeR + 22, x));
      return Math.max(crownW, lockW);
    },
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
    hairOpts: { diffDe: 14, skinDe: 6, minCompArea: 120, boostL: 10 },
  },

  mutsumi: {
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y, smoothstep }) => {
      // Full pale mint-green crown + airy bangs tapering smoothly into cheek-framing locks (zero stairsteps, no bottom chop!)
      const crownW = 1 - smoothstep(490, 565, y);
      const t = Math.min(1, Math.max(0, (y - 520) / 280));
      const outerEdgeL = 192 + 24 * t;
      const outerEdgeR = 748 - 18 * t;
      const innerLockW = smoothstep(outerEdgeL - 24, outerEdgeL + 24, x) * (1 - smoothstep(outerEdgeR - 24, outerEdgeR + 24, x));
      return Math.max(crownW, innerLockW);
    },
    extraOpts: {
      diffDe: 11,
      chamferRadius: 1,
      minCompArea: 30,
      roi: { x: 650, y: 420, w: 140, h: 150 },
      allowDirectDiffRoi: { x: 655, y: 425, w: 130, h: 140 },
      directDiffDe: 12,
    },
    extraSplit: ({ x, y }) => (x >= 650 && x <= 790 && y >= 420 && y <= 570 ? 'frontExtra' : null),
    hairOpts: { diffDe: 4.8, skinDe: 3.5, minCompArea: 120, boostL: 8 },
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
