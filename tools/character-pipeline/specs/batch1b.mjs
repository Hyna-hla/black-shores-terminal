import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GAMES, getCharacter, listCharacters, resolvePackPath } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../../lib/chrome-cdp.mjs';
import { extractTripletLayers } from '../extract-triplet.mjs';
import { compileCharacterPack } from '../build-pack.mjs';
import { runPackQa } from '../qa-grid.mjs';

const SPECS_DIR = dirname(fileURLToPath(import.meta.url));
const PIPELINE_DIR = resolve(SPECS_DIR, '..');
const REPO_ROOT = resolve(PIPELINE_DIR, '../..');
const QA_DIR = join(PIPELINE_DIR, 'qa');

export const BATCH1B_SPECS = {
  'silver-wolf': {
    hairMode: 'diff-crown',
    hairIncludePredicate: ({ y, nxBgAlpha }) => {
      if (y < 260 && nxBgAlpha < 0.25) return 1;
      return 1;
    },
    extraForcePredicate: ({ x, y, r, g, b }) => {
      // Preserve purple polka-dot bow interior only (strictly exclude silver-blue hair where b - r <= 16)
      if (x >= 165 && x <= 465 && y >= 55 && y <= 255 && b - r > 18 && b > g + 20) return true;
      return false;
    },
    extraOpts: {
      diffDe: 10,
      chamferRadius: 2,
      minCompArea: 80,
      roi: { x: 140, y: 30, w: 620, h: 440 },
      allowDirectDiffRoi: { x: 150, y: 40, w: 600, h: 420 },
      directDiffDe: 6,
      fillHoles: true,
    },
    extraSplit: ({ y }) => (y >= 30 && y <= 470 ? 'frontExtra' : null),
    backOpts: { punchBgPockets: true, pocketBgTol: 22, pocketMaxChroma: 15, pocketMinArea: 80 },
    hairOpts: { crownY: 495, crownArch: 0, diffDe: 10, lowerDiffDe: 8, skinDe: 6, closeRadius: 4, minCompArea: 400, boostL: 6, sheenBack: false },
  },

  feiying: {
    hairMode: 'diff-crown',
    hairIncludePredicate: null,
    extraOpts: {
      diffDe: 10,
      chamferRadius: 2,
      minCompArea: 80,
      roi: { x: 140, y: 120, w: 744, h: 360 },
      allowDirectDiffRoi: { x: 150, y: 130, w: 724, h: 340 },
      directDiffDe: 5,
      fillHoles: true,
    },
    extraSplit: ({ y }) => (y >= 120 && y <= 480 ? 'frontExtra' : null),
    // Smooth natural crownY fade across matching outer pink bob (no hard shelf, zero hollow wing cutouts, zero stray tips)
    hairOpts: { crownY: 460, crownArch: 0, lowerOpenRadius: 4, diffDe: 10, lowerDiffDe: 24, skinDe: 6, closeRadius: 4, minCompArea: 2500, boostL: 8 },
  },

  shu: {
    hairMode: 'diff-crown',
    hairIncludePredicate: null,
    forceHairSolidPredicate: ({ x, y, r, g, b, L }) => {
      // Keep cyan/gold/silver side locks 100% solid (including warm cream highlights) while excluding pink elf ears outside locks
      if (y < 455 || y > 625) return false;
      const isPinkEar = (x < 215 || x > 805) && L > 72 && r - g > 14 && g - b < 18 && r > b + 16;
      if (isPinkEar) return false;
      return (x >= 165 && x <= 345) || (x >= 675 && x <= 840);
    },
    extraForcePredicate: ({ x, y, r, g, b }) => {
      // Right dragon horn base over matching warm-ivory rear bun: keep horn cool/mint/bright-cream + horn outline solid
      if (x >= 655 && x <= 795 && y >= 75 && y <= 315) {
        if (b > r + 10) return true;
        if (b >= r - 4 && g >= r - 2 && r > 130) return true;
        if (x >= 668 && x <= 740 && y >= 215 && y <= 285 && ((r >= 242 && g >= 235 && b >= 225) || (r < 175 && r - g > 6))) return true;
      }
      return false;
    },
    extraOpts: {
      hasBackExtra: true,
      diffDe: 10,
      chamferRadius: 2,
      minCompArea: 60,
      roi: { x: 180, y: 40, w: 780, h: 465 },
      allowDirectDiffRoi: { x: 190, y: 50, w: 760, h: 445 },
      directDiffDe: 6,
      fillHoles: true,
    },
    extraSplit: ({ x, y, r, b }) => {
      // Gold traditional hairpin protruding on viewer's right rear bun -> backExtra (openwork diamond preserved!)
      if (x >= 750 && y >= 250 && y <= 505 && r >= b + 15) return 'backExtra';
      if (x >= 760 && y >= 250 && y <= 505 && b <= r + 4) return 'backExtra';
      if (y >= 40 && y <= 345 && x >= 190 && x <= 800) return 'frontExtra';
      return null;
    },
    hairOpts: { crownY: 470, crownArch: 0, diffDe: 7, lowerDiffDe: 6, skinDe: 4.5, closeRadius: 4, minCompArea: 400, boostL: 6, sheenBack: false },
  },

  surtr: {
    hairMode: 'diff-crown',
    hairIncludePredicate: null,
    forceHairSolidPredicate: ({ x, y, r, g, b }) => {
      // Smoothly protect both continuous crimson curly cheek locks from inside solid dome (y=485)
      // down to curl tips (y=750), hugging the natural lock curve with zero rectangular box walls or notch.
      if (y < 485 || y > 750) return false;
      const isCrimsonOrOutline = r > g + 10 && r > b + 10;
      if (!isCrimsonOrOutline) return false;
      const t = Math.min(1, Math.max(0, (y - 485) / (750 - 485)));
      const inLeft = x >= (238 + 34 * t) && x <= (342 - 16 * t);
      const inRight = x >= (680 + 16 * t) && x <= (784 - 34 * t);
      return inLeft || inRight;
    },
    extraOpts: {
      diffDe: 12,
      chamferRadius: 2,
      minCompArea: 80,
      roi: { x: 90, y: 70, w: 844, h: 420 },
      allowDirectDiffRoi: { x: 100, y: 80, w: 824, h: 400 },
      directDiffDe: 12,
    },
    extraSplit: ({ y }) => (y >= 70 && y <= 490 ? 'frontExtra' : null),
    backOpts: { punchBgPockets: true, pocketBgTol: 22, pocketMaxChroma: 15, pocketMinArea: 80 },
    hairOpts: { crownY: 495, crownArch: 0, diffDe: 12, lowerDiffDe: 6, skinDe: 6, closeRadius: 4, minCompArea: 400, boostL: 10 },
  },

  morpheus: {
    hairMode: 'diff-crown',
    extraOpts: {
      diffDe: 10,
      chamferRadius: 2,
      minCompArea: 80,
      roi: { x: 140, y: 50, w: 720, h: 450 },
      allowDirectDiffRoi: { x: 150, y: 150, w: 724, h: 350 },
      directDiffDe: 5.5,
      bgMatchTol: 14,
      fillHoles: true,
    },
    extraSplit: ({ y }) => (y >= 50 && y <= 500 ? 'frontExtra' : null),
    backOpts: { punchBgPockets: true, pocketBgTol: 26, pocketMaxChroma: 18, pocketMinArea: 30 },
    hairOpts: { crownY: 480, crownArch: 0, diffDe: 8, lowerDiffDe: 6, skinDe: 4.5, closeRadius: 4, minCompArea: 400, boostL: 6, sheenBack: false },
  },

  cinderella: {
    hairMode: 'diff-crown',
    hairIncludePredicate: null,
    extraOpts: {
      diffDe: 10,
      chamferRadius: 1,
      minCompArea: 300,
      roi: { x: 630, y: 300, w: 210, h: 230 },
      allowDirectDiffRoi: { x: 635, y: 305, w: 200, h: 220 },
      directDiffDe: 10,
    },
    extraSplit: ({ x, y }) => (x >= 630 && x <= 840 && y >= 300 && y <= 530 ? 'frontExtra' : null),
    // Smooth natural crownY fade across outer dusty-blue bob (zero hard shelf, zero hollow side cutouts, zero stray flecks)
    hairOpts: { crownY: 470, crownArch: 0, lowerOpenRadius: 4, diffDe: 7, lowerDiffDe: 20, skinDe: 4.5, closeRadius: 4, minCompArea: 1200, boostL: 6, sheenBack: false },
  },

  elyms: {
    hairMode: 'diff-crown',
    hairExcludePredicate: ({ x, y, r, g, b }) => {
      // Drop detached right floating curl shard
      if (x >= 800 && y >= 590 && y <= 685) return true;
      // Cleanly strip full lower blue ribbon bow (both light & dark blue shades) on both outer cheek locks
      if (y >= 655 && y <= 760 && (x < 285 || x > 746)) {
        if (b - r >= 26 && g - r >= 6 && r < 196) return true;
      }
      if (y >= 615 && y <= 760 && (x < 305 || x > 725)) {
        if (b - r >= 38 && g - r >= 10 && r < 190) return true;
      }
      return false;
    },
    extraOpts: {
      diffDe: 10,
      chamferRadius: 1,
      minCompArea: 40,
      roi: { x: 620, y: 290, w: 200, h: 250 },
      allowDirectDiffRoi: { x: 625, y: 295, w: 190, h: 240 },
      directDiffDe: 10,
    },
    extraSplit: ({ x, y }) => (x >= 620 && x <= 820 && y >= 290 && y <= 540 ? 'frontExtra' : null),
    backOpts: { punchBgPockets: true, pocketBgTol: 22, pocketMaxChroma: 15, pocketMinArea: 80 },
    hairOpts: { crownY: 485, crownArch: 0, lowerOpenRadius: 1, diffDe: 6.5, lowerDiffDe: 5.5, skinDe: 4.0, closeRadius: 3, minCompArea: 800, boostL: 4, sheenBack: false },
  },

  lacrimosa: {
    hairMode: 'diff-crown',
    hairIncludePredicate: null,
    extraOpts: {
      diffDe: 10,
      chamferRadius: 2,
      minCompArea: 60,
      roi: { x: 75, y: 190, w: 874, h: 370 },
      allowDirectDiffRoi: { x: 80, y: 200, w: 864, h: 350 },
      directDiffDe: 6,
      bgMatchTol: 14,
      fillHoles: true,
    },
    extraSplit: ({ x, y, r, b }) => {
      // Drop tiny pale-blue twintail sliver peeking below right black-white bow
      if (x > 840 && y > 480 && b > r + 15) return null;
      if (y >= 190 && y <= 555 && (x < 350 || x > 680)) return 'frontExtra';
      if (x >= 600 && x <= 785 && y >= 350 && y <= 555) return 'frontExtra';
      return null;
    },
    backOpts: { punchBgPockets: true, pocketBgTol: 20, pocketMaxChroma: 14, pocketMinArea: 120 },
    // Low boostL + sheenBack=false keeps jet-black left half deeply black (L* << 35) and ice-white right half crisp (L* >> 75)
    hairOpts: { crownY: 485, crownArch: 0, diffDe: 9, lowerDiffDe: 7, skinDe: 5, closeRadius: 4, minCompArea: 400, boostL: 2, sheenBack: false },
  },
};

export const BATCH1B_IDS = Object.keys(BATCH1B_SPECS);

export async function renderAll23Showcase(outPath = join(QA_DIR, 'all-23-showcase.png')) {
  const allChars = listCharacters();
  const entries = allChars.map((spec) => {
    const packPath = resolvePackPath(REPO_ROOT, spec.id);
    if (!existsSync(packPath)) {
      throw new Error(`Missing pack for all-23 showcase: ${packPath}`);
    }
    const game = GAMES[spec.gameId];
    return {
      id: spec.id,
      nameZh: spec.nameZh,
      gameId: spec.gameId,
      gameColor: game?.accentColor || '#88C0D0',
      batch: spec.batch,
      httpUrl: '/' + spec.packRelPath.replace(/\\/g, '/'),
    };
  });

  let pngBuf = null;
  await withHeadlessPage(
    async ({ navigate, evaluate, screenshot, setViewport }) => {
      await navigate('/tools/character-pipeline/qa-stage.html');
      await setViewport(1740, 1280, 1);

      const ok = await evaluate(`(async () => {
        const entries = ${JSON.stringify(entries)};
        document.body.innerHTML = '';
        document.body.style.cssText = 'margin:0;padding:24px;width:1740px;box-sizing:border-box;background:#0f1218;color:#eef2f8;font:13px/1.4 system-ui,-apple-system,sans-serif;';

        const header = document.createElement('div');
        header.style.cssText = 'display:flex;align-items:baseline;justify-content:space-between;margin:0 0 18px;';
        const title = document.createElement('h1');
        title.textContent = 'Omni-Bot-Pet Unified 23-Character Roster (7 Migrated + 8 Mode A + 8 Mode B)';
        title.style.cssText = 'margin:0;font-size:19px;font-weight:700;letter-spacing:0.01em;';
        const legend = document.createElement('div');
        legend.style.cssText = 'font:12px/1 ui-monospace,Consolas,monospace;color:#9fb0c8;display:flex;gap:16px;';
        legend.innerHTML = '<span><b style="color:#7cc4ff">■</b> migrated (7)</span><span><b style="color:#8fd8b8">■</b> mode-A (8)</span><span><b style="color:#f49ac1">■</b> mode-B (8)</span>';
        header.append(title, legend);
        document.body.appendChild(header);

        const grid = document.createElement('div');
        grid.style.cssText = 'display:grid;grid-template-columns:repeat(6, 1fr);gap:14px;';
        document.body.appendChild(grid);

        const batchColor = { migrated: '#4a7ec7', 'desktop-reset': '#3d8f72', 'new-cross-game': '#b05d88' };
        const batchLabel = { migrated: 'MIG', 'desktop-reset': 'A', 'new-cross-game': 'B' };

        const els = [];
        for (const item of entries) {
          const pack = await fetch(item.httpUrl).then((r) => r.json());
          const rigId = 'show-' + item.id;
          window.BotAvatar.define(rigId, pack);

          const card = document.createElement('div');
          card.style.cssText =
            'position:relative;height:262px;border-radius:12px;border:1px solid ' +
            (batchColor[item.batch] || '#2b3446') +
            ';background:linear-gradient(135deg,#181c26 0%,#181c26 48%,#252a36 48%,#252a36 100%);display:flex;align-items:center;justify-content:center;overflow:hidden;';

          const tag = document.createElement('div');
          tag.style.cssText =
            'position:absolute;top:8px;right:8px;padding:2px 6px;border-radius:5px;background:rgba(12,15,22,0.82);font:10px/1.2 ui-monospace,Consolas,monospace;color:' +
            (item.batch === 'migrated' ? '#7cc4ff' : item.batch === 'desktop-reset' ? '#8fd8b8' : '#f49ac1') +
            ';';
          tag.textContent = batchLabel[item.batch] || item.batch;

          const av = document.createElement('bot-avatar');
          av.setAttribute('rig', rigId);
          av.setAttribute('pose', '0 0');
          av.setAttribute('blink', 'off');
          av.style.width = '186px';

          const lbl = document.createElement('div');
          lbl.style.cssText =
            'position:absolute;left:8px;right:8px;bottom:8px;padding:4px 8px;border-radius:6px;background:rgba(12,15,22,0.84);font:11px/1.3 ui-monospace,Consolas,monospace;color:#e4ecfa;display:flex;justify-content:space-between;gap:6px;align-items:center;';
          const leftSpan = document.createElement('span');
          leftSpan.style.cssText = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
          leftSpan.textContent = item.nameZh + ' · ' + item.id;
          const rightSpan = document.createElement('span');
          rightSpan.style.cssText = 'flex-shrink:0;color:' + item.gameColor + ';';
          rightSpan.textContent = item.gameId;
          lbl.append(leftSpan, rightSpan);

          card.append(av, tag, lbl);
          grid.appendChild(card);
          els.push(av);
        }

        const readyAll = await Promise.all(
          els.map(
            (el) =>
              new Promise((res) => {
                if (el.tex) return res(true);
                const t = setTimeout(() => res(Boolean(el.tex)), 8000);
                el.addEventListener('load', () => { clearTimeout(t); res(Boolean(el.tex)); }, { once: true });
              })
          )
        );
        for (const el of els) {
          el.resize?.();
          el.applyPose?.();
        }
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return readyAll.every(Boolean);
      })()`);

      if (!ok) {
        throw new Error('One or more avatars failed to initialize while rendering all-23-showcase.png');
      }

      const [docW, docH] = await evaluate('[document.documentElement.scrollWidth, document.documentElement.scrollHeight]');
      await setViewport(Math.max(1740, docW), Math.max(1160, docH), 1);
      await evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
      pngBuf = await screenshot({ captureBeyondViewport: true });
    },
    { width: 1740, height: 1280, deviceScaleFactor: 1 }
  );

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, pngBuf);
  return { outPath, bytes: pngBuf.byteLength };
}

export async function runBatch1b(targetIds = BATCH1B_IDS) {
  const results = [];
  for (const id of targetIds) {
    const spec = BATCH1B_SPECS[id];
    if (!spec) throw new Error(`Unknown batch1b charId: "${id}"`);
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

  const allReady = listCharacters().every((c) => existsSync(resolvePackPath(REPO_ROOT, c.id)));
  let showcase = null;
  if (allReady) {
    showcase = await renderAll23Showcase();
    console.log(`\n=== all-23 showcase: ${showcase.outPath} (${showcase.bytes} bytes) ===`);
  }
  return { results, showcase };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const cliIds = process.argv.slice(2).filter(Boolean);
  const { results } = await runBatch1b(cliIds.length ? cliIds : BATCH1B_IDS);
  const failed = results.filter((r) => !r.qa.passed);
  if (failed.length) {
    console.error(`QA failed for: ${failed.map((f) => f.id).join(', ')}`);
    process.exit(1);
  }
}
