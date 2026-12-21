import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const ASSETS_ROOT = path.join(REPO_ROOT, 'apps', 'android', 'assets');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('Android unified UI: Direction A+, 4-tab drawer, gacha, custom pack delete, framing pan & landscape safe areas pass with 0 console errors', async () => {
  await withHeadlessPage(
    async ({ evaluate, navigate, logs, send, setViewport }) => {
      await setViewport(390, 844, 2);

      await send('Page.addScriptToEvaluateOnNewDocument', {
        source: `
          window.__bridgeLog = { haptic: [], cry: [], skyBright: [], gyro: [], deleted: [] };
          let mockSoundOn = true;
          let mockCustomAudio = '';
          let mockCustomPacks = [{ id: 'custom-testpack', name: '★ 测试包' }];
          window.AndroidAppearance = {
            getSafeInsets: () => '34,24,0,0',
            setStageVisible: () => {},
            setSkyBright: (b) => window.__bridgeLog.skyBright.push(Boolean(b)),
            useLightTheme: () => {},
          };
          window.AndroidPet = {
            haptic: (k) => window.__bridgeLog.haptic.push(k),
            playPetCry: (c) => window.__bridgeLog.cry.push(c),
            previewPetCry: () => { window.__bridgeLog.cry.push('preview'); return 'ok'; },
            isPetSoundOn: () => mockSoundOn,
            setPetSoundOn: (v) => { mockSoundOn = Boolean(v); },
            getCustomAudioName: () => mockCustomAudio,
            openAudioPicker: () => { mockCustomAudio = 'demo_riling.wav'; window.__onCustomAudioImported?.('demo_riling.wav'); },
            clearCustomAudio: () => { mockCustomAudio = ''; },
            listCustomPacks: () => JSON.stringify(mockCustomPacks),
            deleteCustomPack: (id) => {
              window.__bridgeLog.deleted.push(id);
              mockCustomPacks = mockCustomPacks.filter((p) => p.id !== id);
              return true;
            },
            setGyro: (v) => window.__bridgeLog.gyro.push(Boolean(v)),
            isFloatingRunning: () => false,
            canDrawOverlays: () => true,
            voiceOn: () => false,
            voiceStatus: () => '',
            voiceName: () => '',
            effectiveName: () => '小灵',
            characterChanged: () => {},
            notifyOverlay: () => {},
          };
        `,
      });

      await navigate('/index.html');
      await sleep(700);

      // 1. Dark Home + safe areas + 23-char voice roster + tap gesture
      const boot = await evaluate(`({
        theme: document.documentElement.dataset.theme,
        sky: document.documentElement.dataset.sky,
        safeTop: getComputedStyle(document.documentElement).getPropertyValue('--safe-top').trim(),
        voiceRosterLen: (window.__voiceRoster || []).length,
        motes: document.querySelectorAll('.sky-motes i').length,
        voiceBars: document.querySelectorAll('#quickVoice svg line').length,
      })`);
      assert.equal(boot.theme, 'dark');
      assert.equal(boot.sky, 'shores');
      assert.equal(boot.safeTop, '34px');
      assert.equal(boot.voiceRosterLen, 23);
      assert.equal(boot.motes, 6);
      assert.equal(boot.voiceBars, 5);

      const tapStage = () => evaluate(`(() => {
        const stage = document.getElementById('stage');
        const r = stage.getBoundingClientRect();
        for (const type of ['pointerdown','pointerup']) stage.dispatchEvent(new PointerEvent(type, {
          bubbles: true, isPrimary: true, pointerId: 8, pointerType: 'touch',
          clientX: r.x + r.width/2, clientY: r.y + r.height/2,
        }));
      })()`);
      await tapStage();
      await sleep(85);
      await tapStage();
      await sleep(325);
      assert.deepEqual(await evaluate('window.__bridgeLog.cry.slice()'), ['double'], 'double tap must not start a separate single cry');
      await tapStage();
      await sleep(325);
      assert.deepEqual(await evaluate('window.__bridgeLog.cry.slice()'), ['double', 'tap']);

      // 2. Scene framing: leaf-only :root guard, Reset overrides committed :root, pan clears cleanly on pointerup
      await evaluate(`document.getElementById('stageScene').click()`);
      await sleep(220);
      await evaluate(`(() => {
        const m = document.getElementById('mask');
        m.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, pointerId: 7, button: 0, clientX: 200, clientY: 200 }));
        m.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, isPrimary: true, pointerId: 7, button: 0, clientX: 140, clientY: 200 }));
        m.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, isPrimary: true, pointerId: 7, button: 0, clientX: 140, clientY: 200 }));
      })()`);
      const afterPan = await evaluate(`(() => {
        const before = document.getElementById('frameX').value;
        const m = document.getElementById('mask');
        m.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, isPrimary: true, pointerId: 7, button: 0, clientX: 40, clientY: 200 }));
        return {
          before,
          afterHover: document.getElementById('frameX').value,
          rootPos: document.documentElement.style.getPropertyValue('--position'),
        };
      })()`);
      assert.equal(afterPan.rootPos, '', 'live framing must not pollute :root --position');
      assert.equal(afterPan.afterHover, afterPan.before, 'pan state must clear on pointerup without leaking onto subsequent hover');
      await evaluate(`document.querySelector('[data-action=applyScene]').click()`);
      await sleep(220);

      // Reopen framing and verify Reset writes var(--focus)
      await evaluate(`document.getElementById('stageScene').click()`);
      await sleep(200);
      await evaluate(`document.getElementById('btnResetFrame').click()`);
      const resetBackdrop = await evaluate(`document.querySelector('.backdrop').style.getPropertyValue('--position')`);
      assert.equal(resetBackdrop, 'var(--focus)');
      await evaluate(`window.dismissPanel()`);
      await sleep(220);

      // 3. Light mode + 4-tab drawer + mini-mode pointerup outside #hero releases pet-touching
      await evaluate(`document.getElementById('theme').click()`);
      await sleep(200);
      await evaluate(`document.getElementById('toolbox').click()`);
      await sleep(250);
      const miniRelease = await evaluate(`(() => {
        const stage = document.getElementById('stage');
        const r = stage.getBoundingClientRect();
        stage.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, pointerId: 9, pointerType: 'touch', clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, isPrimary: true, pointerId: 9, pointerType: 'touch', clientX: 200, clientY: 700 }));
        return {
          touchingStuck: document.body.classList.contains('pet-touching'),
          waveHidden: getComputedStyle(document.getElementById('waveCard')).display === 'none',
        };
      })()`);
      assert.equal(miniRelease.touchingStuck, false, 'pointerup outside #hero in mini mode must release pet-touching');
      assert.equal(miniRelease.waveHidden, true, '#waveCard must be hidden while drawer is open');

      // 4. Custom pack delete via contextmenu + confirmation modal
      await evaluate(`(() => {
        const chips = [...document.querySelectorAll('#charList .chip')];
        const customBtn = chips.find((b) => b.textContent.includes('测试包'));
        customBtn?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      })()`);
      await sleep(220);
      await evaluate(`document.querySelector('#sheet .tools button.primary')?.click()`);
      await sleep(220);
      const deleted = await evaluate(`window.__bridgeLog.deleted.slice()`);
      assert.deepEqual(deleted, ['custom-testpack'], 'custom pack confirmation dialog must call AndroidPet.deleteCustomPack');

      // 5. Gacha example mode + 80-pull ruler + 20-choice Aemeath art sheet
      await evaluate(`document.querySelector('#drawerTabs [data-tab=gacha]').click()`);
      await sleep(180);
      await evaluate(`document.querySelector('#pane-gacha .link').click()`);
      await sleep(180);
      const gacha = await evaluate(`({
        pool: document.querySelector('#pane-gacha .pool-name .name')?.textContent,
        pityLeft: document.querySelector('#pane-gacha .number strong')?.textContent,
        ticks: [...document.querySelectorAll('#pane-gacha .meter-scale span')].map((s) => s.textContent),
      })`);
      assert.equal(gacha.pool, '角色活动');
      assert.equal(gacha.pityLeft, '31');
      assert.deepEqual(gacha.ticks, ['0', '20', '40', '60', '80']);

      // 6. Community tab light mode uses Direction A+ warm porcelain surface
      await evaluate(`document.querySelector('#drawerTabs [data-tab=community]').click()`);
      await sleep(180);
      await evaluate(`(() => {
        document.getElementById('calibVal').value = '186';
        document.getElementById('btnCalib').click();
      })()`);
      await sleep(120);
      const commBg = await evaluate(`getComputedStyle(document.querySelector('#noteList .comm-card')).backgroundColor`);
      assert.equal(commBg, 'rgb(252, 251, 248)');

      // 7. Landscape drawer pet height shrinks cleanly (no 36vh specificity leak) + home safe-area non-overlap
      await setViewport(844, 390, 2);
      await evaluate(`window.__applySafeInsets(0, 21, 44, 44)`);
      await sleep(200);
      const landDrawerHero = await evaluate(`Math.round(document.getElementById('stage').getBoundingClientRect().height)`);
      assert.ok(landDrawerHero <= 80, `landscape drawer pet portrait should stay compact (<=80px), got ${landDrawerHero}px`);

      await evaluate(`window.dismissPanel()`);
      await sleep(200);
      const landGap = await evaluate(`(() => {
        const sum = document.querySelector('.stage-summary').getBoundingClientRect();
        const dock = document.querySelector('.dock').getBoundingClientRect();
        // The wide stage can put the controls underneath the summary.
        return Math.round(Math.max(dock.left-sum.right, sum.left-dock.right,
                                   dock.top-sum.bottom, sum.top-dock.bottom));
      })()`);
      assert.ok(landGap >= 8, `landscape stage-summary and dock must not overlap, gap=${landGap}`);

      // A real touch starts on a nested cover and transfers capture to the shelf on move.
      await setViewport(390, 844, 2);
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await evaluate(`document.querySelector('[data-atlas=shelf]').click()`);
      await sleep(460);
      const shelf = code => evaluate(`(() => {
        const root = document.getElementById('omni-atlas').shadowRoot;
        const seek = root.getElementById('bookSeek');
        ${code}
      })()`);
      const { x, y, before, max } = await shelf(`
        const rect = root.querySelector('.volume[aria-pressed=true] .caseFace').getBoundingClientRect();
        return { x: rect.x + rect.width/2, y: rect.y + rect.height/2, before: +seek.value, max: +seek.max };
      `);
      for (const dx of [0, 21, 48, 72, 105]) {
        await send('Input.dispatchTouchEvent', {
          type: dx ? 'touchMove' : 'touchStart', touchPoints: [{ x: x - dx, y }],
        });
      }
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(80);
      assert.equal(await shelf('return +seek.value'), before % max + 1, 'a cover swipe advances once');
      assert.equal(await shelf("return root.querySelector('.main').dataset.page"), 'shelf');

      assert.deepEqual(logs, [], `expected zero browser errors, got: ${JSON.stringify(logs)}`);
    },
    { rootDir: ASSETS_ROOT, width: 390, height: 844, deviceScaleFactor: 2 },
  );
});
