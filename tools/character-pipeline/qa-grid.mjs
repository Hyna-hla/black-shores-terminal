import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolvePackPath } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../lib/chrome-cdp.mjs';

const PIPELINE_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(PIPELINE_DIR, '../..');

function loadPackPayload(filePath) {
  const abs = resolve(filePath);
  if (!existsSync(abs)) {
    throw new Error(`Pack file not found: "${abs}"`);
  }
  const httpUrl = abs.startsWith(REPO_ROOT + sep)
    ? '/' + relative(REPO_ROOT, abs).split(sep).join('/')
    : null;
  const pack = httpUrl ? null : JSON.parse(readFileSync(abs, 'utf8'));
  return { abs, httpUrl, pack };
}

/**
 * Render an AvatarPack across the 9-angle extreme grid (yaw {-18,0,+18} × pitch {-10,0,+10}),
 * 3 expression frames (wink, starry, dizzy), and optional side-by-side baseline strip.
 * Checks all 4 outer 2px border strips of every rendered primary avatar canvas for alpha > 8.
 */
export async function runPackQa({
  charId,
  packPath,
  outPath,
  compareBaselineIds = [],
}) {
  const targetPath = packPath
    ? resolve(packPath)
    : charId
      ? resolvePackPath(REPO_ROOT, charId)
      : null;
  if (!targetPath) {
    throw new Error('runPackQa requires `packPath` or `charId`.');
  }

  const resolvedOutPath = resolve(outPath || join(PIPELINE_DIR, 'qa', `${charId || 'pack'}-qa.png`));
  const target = loadPackPayload(targetPath);

  const baselineSpecs = (compareBaselineIds || []).slice(0, 4).map((id) => {
    const bp = resolvePackPath(REPO_ROOT, id);
    return { id, ...loadPackPayload(bp) };
  });

  let qaResult = null;
  let pngBuffer = null;

  await withHeadlessPage(
    async ({ navigate, evaluate, screenshot, setViewport }) => {
      await navigate('/tools/character-pipeline/qa-stage.html');

      const loadTargetExpr = target.httpUrl
        ? `fetch(${JSON.stringify(target.httpUrl)}).then((r) => r.json())`
        : `Promise.resolve(${JSON.stringify(target.pack)})`;

      const loadBaselinesExpr = `Promise.all([${baselineSpecs
        .map((b) =>
          b.httpUrl
            ? `fetch(${JSON.stringify(b.httpUrl)}).then((r) => r.json()).then((pack) => ({ id: ${JSON.stringify(b.id)}, pack }))`
            : `Promise.resolve({ id: ${JSON.stringify(b.id)}, pack: ${JSON.stringify(b.pack)} })`
        )
        .join(',')}])`;

      await evaluate(`(async () => {
        const [pack, baselines] = await Promise.all([${loadTargetExpr}, ${loadBaselinesExpr}]);
        await window.renderQaSheet(pack, baselines, { charId: ${JSON.stringify(charId || '')} });
      })()`);

      const [docW, docH] = await evaluate(
        '[document.documentElement.scrollWidth, document.documentElement.scrollHeight]'
      );
      await setViewport(Math.max(1440, docW), Math.max(960, docH), 1);

      await evaluate(`new Promise((resolve) => {
        window.__qaReapply?.();
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      })`);

      qaResult = await evaluate(`(() => {
        const allAvatars = [...document.querySelectorAll('bot-avatar')];
        const primaryAvatars = [
          ...document.querySelectorAll('#qa-gaze-grid bot-avatar'),
          ...document.querySelectorAll('#qa-expr-grid bot-avatar'),
        ];

        let renderedPanels = 0;
        let emptyPanels = 0;
        let borderClippedPixels = 0;
        const primarySet = new Set(primaryAvatars);
        const scratch = document.createElement('canvas');
        for (const el of allAvatars) {
          const c = el.querySelector('canvas');
          if (!el.tex || !c || !c.width || !c.height) {
            emptyPanels++;
            continue;
          }
          scratch.width = c.width;
          scratch.height = c.height;
          const cx = scratch.getContext('2d', { willReadFrequently: true });
          cx.clearRect(0, 0, c.width, c.height);
          cx.drawImage(c, 0, 0);
          const { width: w, height: h } = c;
          const d = cx.getImageData(0, 0, w, h).data;
          let interiorAlpha = 0;
          const isPrimary = primarySet.has(el);
          for (let y = 0; y < h; y++) {
            const rowOff = y * w * 4;
            if (y < 2 || y >= h - 2) {
              if (isPrimary) {
                for (let x = 0; x < w; x++) {
                  if (d[rowOff + x * 4 + 3] > 8) borderClippedPixels++;
                }
              }
            } else {
              if (isPrimary) {
                for (const x of [0, 1, w - 2, w - 1]) {
                  if (x >= 0 && x < w && d[rowOff + x * 4 + 3] > 8) borderClippedPixels++;
                }
              }
              for (let x = 2; x < w - 2; x++) {
                if (d[rowOff + x * 4 + 3] > 8) interiorAlpha++;
              }
            }
          }
          if (interiorAlpha > 0) renderedPanels++;
          else emptyPanels++;
        }

        const errText = (document.getElementById('qa-error')?.textContent || '').trim();
        return { borderClippedPixels, renderedPanels, emptyPanels, errText };
      })()`);

      pngBuffer = await screenshot({ captureBeyondViewport: true });
    },
    { width: 1440, height: 1200, deviceScaleFactor: 1 }
  );

  mkdirSync(dirname(resolvedOutPath), { recursive: true });
  writeFileSync(resolvedOutPath, pngBuffer);

  const expectedMinPanels = 12 + baselineSpecs.length;
  const passed =
    qaResult.borderClippedPixels === 0 &&
    qaResult.emptyPanels === 0 &&
    qaResult.renderedPanels >= expectedMinPanels &&
    !qaResult.errText &&
    pngBuffer.byteLength > 0;

  return {
    qaPngPath: resolvedOutPath,
    passed,
    checks: {
      borderClippedPixels: qaResult.borderClippedPixels,
      renderedPanels: qaResult.renderedPanels,
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [charId, packPath, outPath, baselinesCsv] = process.argv.slice(2);
  if (!charId && !packPath) {
    console.error('usage: node tools/character-pipeline/qa-grid.mjs <charId> [packPath] [outPath] [compareBaselineIdsCsv]');
    process.exit(1);
  }
  const compareBaselineIds = baselinesCsv ? baselinesCsv.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const report = await runPackQa({ charId, packPath, outPath, compareBaselineIds });
  console.log(JSON.stringify(report, null, 2));
  if (!report.passed) process.exit(1);
}
