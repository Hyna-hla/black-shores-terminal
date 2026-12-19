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
    hairIncludePredicate: ({ x, y, r, g, b }) => {
      // Full golden crown + parted bangs down to top of elf ears
      if (y <= 525) return true;
      if (y <= 548 && x >= 190 && x <= 775) return true;
      // Exclude pinkish elf ears & blue teardrop earrings outside cheek locks
      const isBlueEarring = b > r + 18 && y >= 555 && y <= 705;
      if (isBlueEarring) return false;
      // Front cheek-framing golden locks (cleanly separated from outer splayed rear tails & ears)
      const inLeftLock = x >= 218 && x <= 345 && y <= 845;
      const inRightLock = x >= 618 && x <= 745 && y <= 845;
      return inLeftLock || inRightLock;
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
    hairOpts: { diffDe: 14, minCompArea: 120, boostL: 10 },
  },

  iuno: {
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y, r, g, b }) => {
      // Ahoge at top center
      if (y < 235) return x >= 390 && x <= 560;
      // Full cobalt skull crown + bangs + cyan streak (excluding outer twintail loops)
      const dx = (x - 481) / 292;
      const dy = (y - 420) / 260;
      if (y <= 535 && dx * dx + dy * dy <= 1.0) return true;
      // Exclude rounded ear skin & outer twintails
      const isEarSkin = r > g + 16 && r > b + 14 && y >= 530 && y <= 670 && (x < 260 || x > 700);
      if (isEarSkin) return false;
      // Inner cheek-framing cobalt side strands
      const inLeftLock = x >= 200 && x <= 355 && y <= 785;
      const inRightLock = x >= 610 && x <= 765 && y <= 785;
      return inLeftLock || inRightLock;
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
    hairOpts: { diffDe: 14, minCompArea: 120, boostL: 12 },
  },

  mornye: {
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y, r, g, b, L }) => {
      // Exclude gold triangle earrings & lilac-pink ribbons below ear level
      if (y > 708) return false;
      const isGoldOrLilac = y > 625 && (x < 340 || x > 620) && ((r > b + 16 && r > g + 6) || (r > g + 12 && b > g + 12 && L < 88));
      if (isGoldOrLilac) return false;
      // Exclude rounded peach ears peeking beside cheeks
      const isEarSkin = y >= 560 && y <= 685 && (x < 295 || x > 665) && r > g + 8 && r > b + 4;
      if (isEarSkin) return false;
      // Full pale lavender-silver bob dome (minus thin outer flyaway loops already keyed)
      return true;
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
    hairIncludePredicate: ({ x, y, r, g, b, L }) => {
      // Exclude pointed elf ears (peach-pink, distinct from saturated orange hair)
      const isElfEar = y >= 515 && y <= 645 && (x < 250 || x > 710) && L > 76 && (r - g) < 38 && Math.abs(g - b) < 24 && r > g + 4;
      if (isElfEar) return false;
      // Exclude gold triangle earring & cuff below elf ears
      const isEarring = y >= 590 && y <= 730 && (x < 228 || x > 725) && (r - b > 35 && g > 140 && r - g < 35);
      if (isEarring) return false;
      // Full orange crown + ahoge + bangs above ear tips
      if (y <= 560) return true;
      // Left hanging orange lock + right orange side braid + cheek-framing locks (excluding curled outer rear bob tips)
      const inLeftLock = x >= 210 && x <= 345 && y <= 925;
      const inRightBraid = x >= 618 && x <= 748 && y <= 950;
      const inMidSide = y <= 635 && x >= 145 && x <= 815;
      return inLeftLock || inRightBraid || inMidSide;
    },
    extraOpts: {
      hasBackExtra: true,
      diffDe: 13,
      chamferRadius: 2,
      minCompArea: 60,
      roi: { x: 50, y: 55, w: 924, h: 720 },
    },
    extraSplit: ({ x, y, r, g, b, flatL, flatB, chroma }) => {
      // Keep white headdress & white-gold star outlines strictly on frontExtra
      if (y < 395 && flatL > 55 && chroma < 14) return 'frontExtra';
      // Outer dangling purple ribbons & bottom violet/gold tassels
      const isPurple = b > g + 6 && (r > g - 8 || flatB < -6) && flatL < 80;
      const isOuterRibbonArea = y > 355 && (x < 250 || x > 750);
      if (isOuterRibbonArea && (isPurple || y > 410)) return 'backExtra';
      if (isPurple && y > 345 && (x < 275 || x > 735)) return 'backExtra';
      if (y <= 430) return 'frontExtra';
      return null;
    },
    hairOpts: { diffDe: 14, minCompArea: 120, boostL: 10 },
  },

  hutao: {
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y }) => {
      // Full dark-brown crown + bangs + cheek wings; lower crimson twintails stay cleanly on back.png
      if (y <= 672) return true;
      return y <= 696 && x >= 230 && x <= 730;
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
    hairOpts: { diffDe: 14, minCompArea: 120, boostL: 8 },
  },

  si: {
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y, r, g, b, L }) => {
      // Full pale mint-white crown + bangs (with black bang streak!) above elf ears
      if (y <= 512) return true;
      // Exclude pinkish elf ears & low twin side buns outside cheek locks
      const isElfEar = y >= 512 && y <= 650 && (x < 255 || x > 705) && r > g + 8 && r > b + 6;
      if (isElfEar) return false;
      // Exclude yellow-gold / dark black talisman ornaments hanging off ears
      const isTalisman = y >= 520 && (x < 218 || x > 742) && (L < 55 || (r > b + 35 && g > b + 30));
      if (isTalisman) return false;
      // Long pointed pale mint-white cheek-framing front locks
      const inLeftLock = x >= 198 && x <= 355 && y <= 940;
      const inRightLock = x >= 605 && x <= 765 && y <= 940;
      const inUpperTemple = y <= 558 && x >= 148 && x <= 812;
      return inLeftLock || inRightLock || inUpperTemple;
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
    hairOpts: { diffDe: 4.8, skinDe: 3.5, minCompArea: 120, boostL: 4, sheenBack: false },
  },

  sakiko: {
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y, r, g, b }) => {
      // Ice-blue crown + bangs above twintail tie points
      if (y <= 465) return true;
      // Exclude outer braided twintails beyond cheek-framing wavy locks
      const isEarSkin = y >= 520 && y <= 670 && (x < 270 || x > 695) && r > g + 10 && r > b + 8;
      if (isEarSkin) return false;
      // Taper cleanly past the temple braids (465..600) down to the full wavy cheek locks (600..960)
      if (y <= 600) return x >= 196 && x <= 764;
      if (y <= 690) return x >= 180 && x <= 780;
      return x >= 150 && x <= 810 && y <= 965;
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
    hairOpts: { diffDe: 14, minCompArea: 120, boostL: 10 },
  },

  mutsumi: {
    hairMode: 'solid-front',
    hairIncludePredicate: ({ x, y, r, g, b }) => {
      // Pale mint-green crown + airy bangs above ear tops
      if (y <= 525) return true;
      // Exclude rounded peach ears peeking beside cheeks
      const isEarSkin = y >= 525 && y <= 675 && (x < 275 || x > 685) && r > g + 8 && r > b + 6;
      if (isEarSkin) return false;
      // Taper inside outer back hair tails to keep clean cheek-framing front strands
      if (y <= 610) return x >= 190 && x <= 740;
      return x >= 210 && x <= 730 && y <= 925;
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
