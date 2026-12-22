import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listCharacters, listGames } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST_DIR = path.join(REPO_ROOT, 'apps', 'workbench', 'dist');

const REPRESENTATIVE_IDS = [
  'shorekeeper',
  'aya',
  'lucielle',
  'anna',
  'hutao',
  'silver-wolf',
  'shu',
  'si',
  'cinderella',
  'elyms',
  'sakiko',
];

test('workbench dist renders 9 filter pills, all 26 unified characters, and live WebGL pixels across all 8 categories', async () => {
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'index.html')), 'missing apps/workbench/dist/index.html');

  const expectedGames = listGames();
  const expectedChars = listCharacters();
  assert.equal(expectedGames.length, 8);
  assert.equal(expectedChars.length, 26);

  await withHeadlessPage(
    async ({ navigate, evaluate, logs }) => {
      await navigate('/');

      // Wait for #playground and filter pills + picker buttons to mount.
      await evaluate(`new Promise((resolve, reject) => {
        const deadline = Date.now() + 15000;
        const poll = () => {
          const pills = document.querySelectorAll('#playground [data-game-filter]');
          const chars = document.querySelectorAll('#playground [data-char-id]');
          if (pills.length >= 9 && chars.length >= 26) return resolve(true);
          if (Date.now() > deadline) return reject(new Error('Timed out waiting for #playground: pills=' + pills.length + ' chars=' + chars.length));
          setTimeout(poll, 100);
        };
        poll();
      })`);

      const counts = await evaluate(`(() => {
        const pills = [...document.querySelectorAll('#playground [data-game-filter]')].map(el => el.getAttribute('data-game-filter'));
        const charIds = [...document.querySelectorAll('#playground [data-char-id]')].map(el => el.getAttribute('data-char-id'));
        return { pills, charIds };
      })()`);

      assert.equal(counts.pills.length, 9, `expected 9 filter pills, got ${counts.pills.join(', ')}`);
      assert.ok(counts.pills.includes('all'), 'missing "all" filter pill');
      for (const g of expectedGames) {
        assert.ok(counts.pills.includes(g.id), `missing game filter pill: ${g.id}`);
      }
      for (const c of expectedChars) {
        assert.ok(counts.charIds.includes(c.id), `missing character button: ${c.id}`);
      }

      // Switch across one representative from every game + anime and verify non-zero WebGL pixels.
      for (const id of REPRESENTATIVE_IDS) {
        const result = await evaluate(`(async () => {
          const btn = document.querySelector('#playground [data-char-id="${id}"]');
          if (!btn) return { ok: false, reason: 'button missing' };
          btn.click();

          const deadline = Date.now() + 12000;
          while (Date.now() < deadline) {
            const stageEl = document.querySelector('#playground .stage-wrap bot-avatar');
            const canvas = stageEl?.querySelector('canvas');
            if (stageEl && canvas && canvas.width > 0 && canvas.height > 0 && stageEl.getAttribute('data-loaded') !== 'loading') {
              // Wait two animation frames so WebGL draws the latest rig.
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
              if (stageEl.tex) {
                const probe = document.createElement('canvas');
                probe.width = 48;
                probe.height = 48;
                const ctx = probe.getContext('2d');
                ctx.drawImage(canvas, 0, 0, 48, 48);
                const data = ctx.getImageData(0, 0, 48, 48).data;
                let nonZero = 0;
                for (let i = 3; i < data.length; i += 4) {
                  if (data[i] > 16) nonZero++;
                }
                if (nonZero > 40) return { ok: true, nonZero, width: canvas.width, height: canvas.height };
              }
            }
            await new Promise(r => setTimeout(r, 80));
          }
          return { ok: false, reason: 'timed out waiting for non-zero WebGL pixels' };
        })()`);
        assert.equal(result.ok, true, `character "${id}" failed WebGL check: ${JSON.stringify(result)}`);
      }

      const errors = logs.filter((line) => line.startsWith('[exception]') || line.startsWith('[console.error]'));
      assert.deepEqual(errors, [], `unexpected browser errors:\n${errors.join('\n')}`);
    },
    { rootDir: DIST_DIR, width: 1280, height: 900 },
  );
});
