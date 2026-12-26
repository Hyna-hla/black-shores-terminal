import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const rootDir = fileURLToPath(new URL('../apps/android/assets/', import.meta.url));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test('Mobile commits only the last drawn selection to storage and the floating companion', async () => {
  await withHeadlessPage(async ({ navigate, send, evaluate, logs, setViewport }) => {
    await send('Page.addScriptToEvaluateOnNewDocument', {source: `
      const read = window.fetch;
      window.fetch = (url, ...args) => {
        if (String(url).endsWith('/anna.json')) return Promise.reject(Error('unreadable pack'));
        if (String(url).endsWith('/aya.json')) {
          return new Promise(resolve => { window.releaseAya = () => resolve(read(url, ...args)); });
        }
        return read(url, ...args);
      };
      window.changes = [];
      window.AndroidPet = {
        isFloatingRunning: () => true,
        startFloatingPet: (id, size, focus) => changes.push([id, size, focus]),
      };
    `});
    const until = async expression => {
      for (let i = 0; i < 160; i++) {
        if (await evaluate(expression)) return;
        await wait(50);
      }
      assert.fail('No frame for ' + expression);
    };
    await navigate('/index.html');
    await until('document.documentElement.dataset.pet && changes.length');
    const count = await evaluate(`(() => {
      document.querySelector('.petName').click();
      document.querySelector('#gameFilters').children[1].click();
      return document.querySelectorAll('#charList [data-character]').length;
    })()`);
    assert.equal(count, 17);
    const hit = await evaluate(`(() => {
      const input = document.querySelector('#findPet');
      input.value = 'FURina';
      input.dispatchEvent(new Event('input'));
      return [...document.querySelectorAll('#charList [data-character]')].map(el => el.textContent);
    })()`);
    assert.deepEqual(hit, ['芙宁娜']);
    await evaluate(`document.querySelector('#findCurrent').click(); changes.length = 0;
      document.querySelector('[data-character=aya]').click();
      document.querySelector('[data-character=furina]').click();`);
    await until('document.documentElement.dataset.pet === "furina"');
    await evaluate('window.releaseAya();document.querySelector("[data-character=anna]").click()');
    await wait(280);
    const state = await evaluate(`({
      saved: localStorage.getItem('omni_mobile_char'),
      drawn: document.querySelector('#pet').rigName,
      active: document.querySelector('#charList .active').dataset.character,
      changes
    })`);
    assert.deepEqual(state, {
      saved: 'furina', drawn: 'furina', active: 'furina', changes: [['furina', 150, false]],
    });
    for (const [w, h] of [[360, 740], [740, 360], [320, 600]]) {
      await setViewport(w, h, 1);
      await wait(160);
      const visible = await evaluate(`(() => {
        document.querySelector('#findCurrent').click();
        const chip = document.querySelector('#charList .chip.active').getBoundingClientRect();
        const pane = document.querySelector('#pane-roster').getBoundingClientRect();
        return {
          top: document.querySelector('main').scrollTop,
          inList: chip.top >= pane.top && chip.bottom <= pane.bottom + 1,
          preview: document.querySelector('#hero').getBoundingClientRect().top >= 0,
        };
      })()`);
      assert.deepEqual(visible, { top: 0, inList: true, preview: true }, w + 'x' + h);
    }
    assert.deepEqual(logs, []);
  }, { rootDir, width: 360, height: 740, deviceScaleFactor: 2 });
});
