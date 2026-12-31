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

test('workbench dist renders 9 filter pills, all 43 unified characters, and live WebGL pixels across all 8 categories', async () => {
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'index.html')), 'missing apps/workbench/dist/index.html');

  const expectedGames = listGames();
  const expectedChars = listCharacters();
  assert.equal(expectedGames.length, 8);
  assert.equal(expectedChars.length, 43);

  await withHeadlessPage(
    async ({ navigate, evaluate, logs }) => {
      await navigate('/');

      // Wait for #playground and filter pills + picker buttons to mount.
      await evaluate(`new Promise((resolve, reject) => {
        const deadline = Date.now() + 15000;
        const poll = () => {
          const pills = document.querySelectorAll('#playground [data-game-filter]');
          const chars = document.querySelectorAll('#playground [data-char-id]');
          if (pills.length >= 9 && chars.length >= 43) return resolve(true);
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

async function waitFor(evaluate, condition) {
  const ready = await evaluate(`(async () => {
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      if (${condition}) return true;
      await new Promise(resolve => setTimeout(resolve, 60));
    }
    return false;
  })()`);
  assert.ok(ready, 'Timed out waiting for ' + condition);
}

test('workbench keyboard search opens a bundled guide and keeps its heading below the mobile navigation', async () => {
  await withHeadlessPage(async ({ navigate, evaluate, send, logs }) => {
    await send('Page.addScriptToEvaluateOnNewDocument', { source: "localStorage.setItem('bot-avatar:lang', 'zh')" });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await navigate('/#/maker');
    await waitFor(evaluate, "document.querySelector('#svgInput')");
    const key = async (key, code, modifiers = 0) => {
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, modifiers });
    };
    await evaluate("document.querySelector('.header .search').focus()");
    await key('k', 'KeyK', 2);
    await waitFor(evaluate, "document.activeElement.matches('dialog[open] [role=combobox]')");
    await key('ArrowDown', 'ArrowDown');
    assert.equal(await evaluate("document.activeElement.getAttribute('aria-activedescendant')"), 'doc-hit-1');
    await key('Escape', 'Escape');
    await waitFor(evaluate, "!document.querySelector('dialog[open]') && document.activeElement.matches('.header .search')");
    await key('k', 'KeyK', 2);
    await send('Input.insertText', { text: '核对六层归属' });
    await waitFor(evaluate, "document.querySelectorAll('#doc-hits [role=option]').length === 1");
    await key('Enter', 'Enter');
    await waitFor(evaluate, "location.hash.startsWith('#/docs/maker#') && document.querySelector('.prose h3') && scrollY > 0");
    assert.equal(await evaluate(`(() => {
      const top = document.querySelector('.prose h3').getBoundingClientRect().top;
      return top >= document.querySelector('.mobilebar').getBoundingClientRect().bottom && top < innerHeight;
    })()`), true);
    await evaluate("document.querySelector('.header .lang').click()");
    await waitFor(evaluate, "document.querySelector('article h1')?.textContent === 'Six-layer avatar guide'");
    assert.equal(await evaluate("document.querySelector('.prose a')?.getAttribute('href')"), '#/maker');
    assert.equal(await evaluate("document.querySelector('.prose [data-copy]')?.getAttribute('aria-label')"), 'Copy');
    assert.equal(await evaluate('document.documentElement.scrollWidth'), 768);
    assert.deepEqual(logs.filter(line => /^\[(exception|console\.error)\]/.test(line)), []);
  }, { rootDir: DIST_DIR, width: 768, height: 900 });
});

test('workbench saves and reopens a six-layer SVG with custom colors, name and rig settings', async () => {
  const source = listCharacters().find(c => c.id === 'shorekeeper');
  const { layers } = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, source.packRelPath), 'utf8'));
  const roles = ['backExtra', 'back', 'face', 'eyes', 'hair', 'frontExtra'];
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 768 768">' +
    roles.map(id => `<image id="${id}" width="768" height="768" href="${layers[id]}"/>`).join('') + '</svg>';
  await withHeadlessPage(async ({ navigate, evaluate, logs }) => {
    await navigate('/#/maker');
    await waitFor(evaluate, "document.querySelector('#svgInput')");
    await evaluate(`(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([${JSON.stringify(svg)}], 'sample.svg', { type: 'image/svg+xml' }));
      document.querySelector('.svg-drop').dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, cancelable: true }));
    })()`);
    await waitFor(evaluate, "document.querySelectorAll('[data-layer-key]').length === 6 && document.querySelector('#eyeColor')");
    assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-layer-key]')].map(el => el.dataset.layerKey)"), roles);
    await evaluate(`(() => {
      for (const [selector, value] of Object.entries({ '#name': 'Sea Study', '#tw-depth': 1.2, '#eyeColor': '#2a669c', '#faceColor': '#f5dabe' })) {
        const el = document.querySelector(selector);
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      document.querySelector('#save').click();
    })()`);
    await waitFor(evaluate, "document.querySelector('#savedList .nm') && document.querySelector('#saveStatus:not(.error)')");
    await evaluate("location.hash = '#/docs/maker'");
    await waitFor(evaluate, "document.querySelector('.prose')");
    await evaluate("document.querySelector('.prose a[href=\"#/maker\"]').click()");
    await waitFor(evaluate, "document.querySelector('#savedList button')");
    await evaluate("document.querySelector('#savedList button').click()");
    await waitFor(evaluate, "document.querySelectorAll('[data-layer-id]').length === 6 && document.querySelector('#tune')");
    const values = await evaluate("['name', 'tw-depth', 'eyeColor', 'faceColor'].map(id => document.getElementById(id).value)");
    assert.deepEqual(values, ['Sea Study', '1.2', '#2a669c', '#f5dabe']);
    assert.ok(await evaluate("document.querySelector('#embedCode code').textContent.includes('Sea-Study.json')"));
    assert.deepEqual(logs.filter(line => /^\[(exception|console\.error)\]/.test(line)), []);
  }, { rootDir: DIST_DIR, width: 1280, height: 800 });
});
