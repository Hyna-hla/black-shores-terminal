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
      // Finish the first-run intro before sending gestures to the home surface underneath it.
      await evaluate("document.querySelector('#starStudio:not([hidden]) .capeEnd')?.click()");

      // 1. Dark Home + safe areas + 43-name voice roster + tap gesture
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
      assert.equal(await evaluate('window.landscapes.defaultFocus()'), 49, 'focus styling must preserve the scene crop');
      assert.equal(boot.safeTop, '34px');
      assert.equal(boot.voiceRosterLen, 43);
      assert.equal(boot.motes, 6);
      assert.equal(boot.voiceBars, 5);

      const checkSceneTools = async () => {
        const bounds = await evaluate(`(() => {
          const row = document.getElementById('sceneTools');
          const buttons = [...row.querySelectorAll('button')].map(b => b.getBoundingClientRect());
          return { count: buttons.length, overflow: row.scrollWidth - row.clientWidth,
            usable: buttons.every((b, i) => b.width >= 40 && b.height >= 40 && (!i || b.left >= buttons[i-1].right)) };
        })()`);
        assert.deepEqual(bounds, { count: 3, overflow: 0, usable: true });
      };
      await checkSceneTools();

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
      assert.equal(await evaluate("document.getElementById('mask').hidden"), true, 'framing must release the drawer');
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

      await evaluate(`document.querySelector('#pane-gacha button.hit-art').focus(); document.activeElement.click()`);
      const art = await evaluate(`[...document.querySelectorAll('#sheet .art-grid button')].map(b =>
        b.offsetHeight >= 40 && b.offsetWidth >= 40 && b.getAttribute('aria-label'))`);
      assert.equal(art.length, 20);
      assert.ok(art.every(Boolean));
      await evaluate("document.querySelector('#sheet .art-grid button').click()");
      await sleep(300);
      assert.ok(await evaluate("document.activeElement.matches('#pane-gacha button.hit-art')"),
        'return to the same record after rebuilding the portrait list');

      // 6. Community tab light mode uses a warm porcelain surface
      await evaluate(`document.querySelector('#drawerTabs [data-tab=community]').click()`);
      await sleep(180);
      await evaluate(`(() => {
        document.getElementById('calibVal').value = '186';
        document.getElementById('btnCalib').click();
      })()`);
      await sleep(120);
      const commBg = await evaluate(`getComputedStyle(document.querySelector('#noteList .comm-card')).backgroundColor`);
      assert.equal(commBg, 'rgb(252, 251, 248)');
      await evaluate(`document.getElementById('calibVal').value = ''; document.getElementById('btnCalib').click()`);
      assert.equal(await evaluate("document.querySelector('#noteList .note-value').textContent"), '186/240',
        'empty calibration must not replace a saved note with zero');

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
      await checkSceneTools();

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

test('Compact Android drawer, studio and floating menu preserve touch targets and safe edges', async () => {
  await withHeadlessPage(async ({ send, navigate, evaluate, setViewport, logs }) => {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await navigate('/index.html');
    const compact = await evaluate(`(async () => {
      const $ = id => document.getElementById(id);
      window.__applySafeInsets(24, 18, 0, 0);
      $('toolbox').click();
      const fits = b => b.offsetHeight >= 40 && b.offsetWidth >= 40;
      const tabs = [...$('drawerTabs').querySelectorAll('button')].every(fits);
      const panes = [];
      for (const tab of $('drawerTabs').querySelectorAll('[role=tab]')) {
        tab.click();
        await new Promise(requestAnimationFrame);
        const pane = $(tab.getAttribute('aria-controls'));
        panes.push(pane.childElementCount > 0 && pane.clientWidth > 0 && pane.scrollWidth <= pane.clientWidth &&
          pane.getBoundingClientRect().bottom <= innerHeight - 18);
      }
      window.dismissPanel();
      const closed = !document.body.classList.contains('toolsOpen');
      $('studioLaunch').click();
      const scroll = document.querySelector('.studioScroll');
      const area = scroll.getBoundingClientRect();
      return { tabs, panes, closed, studio: area.top >= 24 && area.bottom <= innerHeight - 18 &&
        scroll.scrollWidth <= scroll.clientWidth,
        switches: [...scroll.querySelectorAll('.friendSwitch button')].every(fits) };
    })()`);
    assert.deepEqual(compact, { tabs: true, panes: [true, true, true, true], closed: true, studio: true, switches: true });
    await setViewport(272, 261);
    await navigate('/overlay.html');
    for (const above of [false, true]) {
      const fits = await evaluate(`(() => {
        window.__menu(${above}, 115);
        const menu = document.getElementById('miniMenu');
        const rect = menu.getBoundingClientRect();
        return (${above} ? rect.bottom <= 72 : rect.top >= innerHeight - 72) &&
          rect.left >= 0 && rect.right <= innerWidth && menu.children.length === 4 &&
          [...menu.children].every(b => b.offsetHeight >= 44 && b.offsetWidth >= 40);
      })()`);
      assert.ok(fits, 'floating menu must fit the native 72dp extension');
    }
    await evaluate('window.__closeMenu()');
    await setViewport(139, 139);
    const labels = await evaluate(`(async () => {
      const $ = id => document.getElementById(id);
      $('smallClock').textContent = '暂停 24:36';
      window.__voiceResponse('专注计时还剩二十四分钟，计时结束后我会提醒你休息。', false);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const [caption, avatar, timer] = ['bubble', 'pet', 'smallClock'].map(id => $(id).getBoundingClientRect());
      return caption.top >= 0 && caption.bottom <= avatar.top && avatar.bottom <= timer.top &&
        timer.bottom <= innerHeight && [caption, timer].every(r => r.left >= 0 && r.right <= innerWidth) &&
        $('bubble').scrollHeight <= $('bubble').clientHeight && getComputedStyle($('smallClock')).fontVariantNumeric === 'tabular-nums';
    })()`);
    assert.ok(labels, 'a long reply must leave room for both the companion and a paused timer');
    assert.deepEqual(logs, []);
  }, { rootDir: ASSETS_ROOT, width: 320, height: 568, deviceScaleFactor: 1 });
});

test('Android portrait controls, keyboard focus, local archives and both motion preferences stay usable in Edge', async () => {
  await withHeadlessPage(async ({ send, navigate, evaluate, setViewport, logs }) => {
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
      localStorage.setItem('black-shores.companion.seen', '1');
      const records = Array.from({length: 15}, (_, i) => ({
        pool: '角色活动', star: 5, time: '2026-05-01 14:' + String(10+i) + ':24',
        name: i === 14 ? '很长的自定义物品名称用于验证换行' : '爱弥斯'
      }));
      window.saved = JSON.stringify({schema: 1, active: 0, books: [
        { name: '测试档案名称很长也要能够完整显示', channel: '国际服', uid: '123456789', records }
      ]});
      localStorage.setItem('omni-wuwa-gacha/1', window.saved);
      window.failures = [];
      addEventListener('error', e => failures.push(e.message || e.target?.src || e.target?.href), true);
      addEventListener('securitypolicyviolation', e => failures.push(e.blockedURI));
    ` });
    const frame = () => evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
    const press = async key => {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key });
      await frame();
    };
    const check = async label => {
      await frame();
      const problems = await evaluate(`(() => {
        const issues = [];
        const name = e => e.id || e.className || e.tagName;
        const boxes = 'html,body,.tab-pane.active,.studioScroll,.studioBanner,.friendDock,.gameGrid,#sceneTools,' +
          '#quickGrid,#drawerTabs,.game-filters,.gacha-bar,.gacha-report,.hit,.hit-info,.metrics,.comm-card,#sheet';
        for (const e of document.querySelectorAll(boxes)) {
          if (e.clientWidth && e.scrollWidth > e.clientWidth + 1) issues.push(name(e) + ' overflow');
        }
        for (const e of document.querySelectorAll('button,input,select,.auto-toggle,[role=button]')) {
          if (!e.offsetWidth || e.closest('[hidden],[inert]') || getComputedStyle(e).visibility === 'hidden') continue;
          if (e.matches('input[type=checkbox]') && e.closest('.auto-toggle')) continue;
          const b = e.getBoundingClientRect();
          if (b.width < 40 || b.height < 40 || b.left < 0 || b.right > innerWidth + .5) issues.push(name(e) + ' bounds');
        }
        for (const e of document.querySelectorAll('.number strong,.metrics b,.meter-scale span,.hit time,.hit-total,.note-value,#sizeVal')) {
          if (getComputedStyle(e).fontVariantNumeric !== 'tabular-nums') issues.push(name(e) + ' numerals');
        }
        for (const a of document.querySelector('.shell').getAnimations({subtree:true})) {
          if (a.playState === 'running') issues.push('motion ' + (a.animationName || name(a.effect.target)));
        }
        return issues;
      })()`);
      assert.deepEqual(problems, [], label);
    };
    await navigate('/index.html');
    await evaluate('window.__applySafeInsets(34,24,0,0)');
    for (const theme of ['dark', 'light']) {
      if (theme === 'dark') {
        await evaluate("document.documentElement.dataset.motion = 'off'");
        for (const value of ['reduce', 'no-preference']) {
          await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
          await frame();
        }
        assert.equal(await evaluate('document.documentElement.dataset.motion'), 'off');
        assert.equal(await evaluate("window.__onNativeTilt(.5,.5); document.body.classList.contains('tilt-active')"), false);
      } else {
        await evaluate("document.getElementById('theme').click(); delete document.documentElement.dataset.motion");
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      }
      for (const [w, h] of [[360,780], [390,844], [430,932]]) {
        await setViewport(w, h);
        const tag = theme + ' ' + w;
        await check(tag + ' home');
        assert.equal(await evaluate('document.documentElement.dataset.theme'), theme);
        await evaluate("document.getElementById('toolbox').focus(); document.getElementById('toolbox').click()");
        await check(tag + ' roster');
        await press('ArrowRight');
        assert.equal(await evaluate(`document.activeElement.dataset.tab`), 'gacha');
        assert.equal(await evaluate('getComputedStyle(document.activeElement).outlineStyle'), 'solid');
        await check(tag + ' archive');
        await evaluate("document.querySelector('.history-sort').click()");
        assert.ok(await evaluate("document.activeElement.matches('.history-sort')"));
        await press('Escape');
        assert.equal(await evaluate('document.activeElement.id'), 'toolbox');
        await evaluate("document.getElementById('studioLaunch').click()");
        await check(tag + ' studio');
        if (w === 360) {
          await evaluate("document.querySelector('.friendSwitch [aria-selected=true]').focus()");
          await press('End');
          assert.equal(await evaluate('document.activeElement.dataset.friend'), 'lucille');
          await check(tag + ' 3D controls');
        }
        await evaluate('window.dismissPanel()');
      }
    }
    const archive = await evaluate(`(async () => {
      document.getElementById('toolbox').click();
      document.querySelector('[data-tab=gacha]').click();
      document.querySelector('.history .wide').click();
      document.querySelector('.gacha-quick .accent').click();
      window.archiveResult('read-error');
      const err = document.getElementById('err');
      return [document.querySelectorAll('.hit').length, err.getAttribute('role'), err.textContent,
        localStorage.getItem('omni-wuwa-gacha/1') === window.saved];
    })()`);
    assert.deepEqual(archive, [15, 'alert', '文件读取失败，请选择 12 MB 以内的 JSON', true]);
    assert.deepEqual(await evaluate('window.failures'), []);
    assert.deepEqual(logs, []);
  }, { rootDir: ASSETS_ROOT, width: 390, height: 844, deviceScaleFactor: 1 });
});
