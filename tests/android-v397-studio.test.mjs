import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const ASSETS_ROOT = path.join(REPO_ROOT, 'apps', 'android', 'assets');
const SHOTS_DIR = process.env.ANDROID_V397_SHOTS_DIR || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function saveShot(send, name) {
  if (!SHOTS_DIR) return;
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOTS_DIR, name), Buffer.from(shot.data, 'base64'));
}

test('Android v3.9.7 Star Sea Playground: 3D Lucille, BlackIce & Pachinko boot, render, save and exit cleanly on 390x844 mobile viewport', async () => {
  await withHeadlessPage(
    async ({ evaluate, navigate, logs, send, setViewport }) => {
      await setViewport(390, 844, 2);

      await send('Page.addScriptToEvaluateOnNewDocument', {
        source: `
          localStorage.setItem('black-shores.companion.seen', '1');
          window.__overlayCalls = [];
          window.AndroidAppearance = {
            getSafeInsets: () => '34,24,0,0',
            setStageVisible: () => {},
            setSkyBright: () => {},
            useLightTheme: () => {},
          };
          window.AndroidPet = {
            haptic: () => {},
            playPetCry: () => {},
            previewPetCry: () => 'ok',
            isPetSoundOn: () => false,
            setPetSoundOn: () => {},
            getCustomAudioName: () => '',
            listCustomPacks: () => '[]',
            setGyro: () => {},
            isFloatingRunning: () => window.__overlayCalls.length > 0,
            canDrawOverlays: () => true,
            startFloatingPet: (id, dp, focus) => window.__overlayCalls.push({ id, dp, focus }),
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

      // 1. Open Star Sea Playground and verify all 8 game cards exist
      await evaluate(`document.getElementById('studioLaunch').click()`);
      await sleep(600);
      const games = await evaluate(`[...document.querySelectorAll('#starStudio .gameGrid button')].map(b => b.dataset.game)`);
      assert.deepEqual(games, ['cabin', 'blackice', 'pachinko', 'road', 'catomino', 'catomino-pet', 'wall60', 'atlas']);

      // 2. Switch 3D companion to Lucille, trigger hiss & laugh, verify non-blank rendered pixels
      await evaluate(`document.querySelector('#starStudio [data-friend="lucille"]').click()`);
      await sleep(1100);
      await evaluate(`document.querySelector('#starStudio [data-motion="laugh"]').click()`);
      await sleep(350);
      const lucState = await evaluate(`(() => {
        const c = document.getElementById('studioFriend');
        const ctx = c.getContext('2d');
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let nonZero = 0;
        for (let i = 3; i < d.length; i += 16) if (d[i] > 20) nonZero++;
        return {
          title: document.querySelector('#starStudio .friendDock b')?.textContent,
          overlayBtn: document.querySelector('#starStudio [data-flag="overlay"]')?.textContent,
          state: c.dataset.state,
          nonZero,
        };
      })()`);
      assert.equal(lucState.title, '3D 露希尔');
      assert.equal(lucState.overlayBtn, '悬浮露希尔');
      assert.ok(lucState.nonZero > 400, `Lucille canvas should render visible pixels, got ${lucState.nonZero}`);
      await saveShot(send, 'android_v397_lucille.png');

      // Verify hiss & nap buttons respond without error
      await evaluate(`document.querySelector('#starStudio [data-motion="hiss"]').click()`);
      await sleep(250);
      assert.equal(await evaluate(`document.getElementById('studioFriend').dataset.state`), 'hiss');

      // 3. Launch BlackIce inside openPier, verify ready handshake + clean save/exit (seq echoed!)
      await evaluate(`document.querySelector('#starStudio [data-game="blackice"]').click()`);
      let status = '';
      for (let i = 0; i < 40; i++) {
        await sleep(150);
        status = await evaluate(`document.querySelector('#starStudio .pierStatus')?.textContent || ''`);
        if (status && status !== '载入中') break;
      }
      assert.notEqual(status, '载入中', 'BlackIce failed to complete ready handshake');
      assert.notEqual(status, '载入失败', 'BlackIce reported load failure');
      await sleep(500);
      await saveShot(send, 'android_v397_blackice.png');
      await evaluate(`document.querySelector('#starStudio [data-pier-exit]').click()`);
      let backHome = false;
      for (let i = 0; i < 30; i++) {
        await sleep(120);
        if (await evaluate(`document.getElementById('starStudio')?.dataset.view === 'home'`)) { backHome = true; break; }
      }
      assert.ok(backHome, 'BlackIce did not exit cleanly back to Playground home (check saved seq echo!)');

      // 4. Launch Pachinko inside openPier, verify ready handshake + clean save/exit
      await evaluate(`document.querySelector('#starStudio [data-game="pachinko"]').click()`);
      status = '';
      for (let i = 0; i < 40; i++) {
        await sleep(150);
        status = await evaluate(`document.querySelector('#starStudio .pierStatus')?.textContent || ''`);
        if (status && status !== '载入中') break;
      }
      assert.notEqual(status, '载入中', 'Pachinko failed to complete ready handshake');
      assert.notEqual(status, '载入失败', 'Pachinko reported load failure');
      await sleep(500);
      await saveShot(send, 'android_v397_pachinko.png');
      await evaluate(`document.querySelector('#starStudio [data-pier-exit]').click()`);
      backHome = false;
      for (let i = 0; i < 30; i++) {
        await sleep(120);
        if (await evaluate(`document.getElementById('starStudio')?.dataset.view === 'home'`)) { backHome = true; break; }
      }
      assert.ok(backHome, 'Pachinko did not exit cleanly back to Playground home (check saved seq echo!)');

      const errs = logs.filter((l) => l.level === 'error' || l.type === 'pageerror');
      assert.deepEqual(errs, [], `Unexpected console/page errors: ${JSON.stringify(errs)}`);
    },
    { rootDir: ASSETS_ROOT },
  );
});
