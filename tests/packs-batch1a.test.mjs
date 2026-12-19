import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCharacter, resolvePackPath } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const QA_DIR = path.join(REPO_ROOT, 'tools', 'character-pipeline', 'qa');

const BATCH1A_IDS = [
  'cartethyia',
  'iuno',
  'mornye',
  'sigrika',
  'hutao',
  'si',
  'sakiko',
  'mutsumi',
];

const MUST_HAVE_BACK_EXTRA = new Set(['iuno', 'mornye', 'sigrika']);
const REQUIRED_LAYERS = ['back', 'face', 'hair', 'eyes', 'flat', 'frontExtra'];
const EXTREME_POSES = [
  [0, 0],
  [-18, 0],
  [18, 0],
  [0, -10],
  [0, 10],
];

function isValidDataUrl(val) {
  return typeof val === 'string' && /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(val);
}

test('batch1a packs exist with valid v2 schema, wuwa eyes, required data URL layers, and non-empty QA PNGs', () => {
  for (const id of BATCH1A_IDS) {
    const spec = getCharacter(id);
    const packPath = resolvePackPath(REPO_ROOT, id);
    assert.ok(fs.existsSync(packPath), `Missing compiled pack for ${id}: ${packPath}`);

    const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
    assert.equal(pack.format, 'bot-avatar-pack', `${id}: invalid format`);
    assert.equal(pack.version, 2, `${id}: expected version === 2`);
    assert.equal(pack.rig?.eyes?.style, 'wuwa', `${id}: expected rig.eyes.style === 'wuwa'`);

    for (const role of REQUIRED_LAYERS) {
      assert.ok(isValidDataUrl(pack.layers?.[role]), `${id}: missing or invalid data:image/ URL for layer "${role}"`);
    }
    if (MUST_HAVE_BACK_EXTRA.has(id)) {
      assert.ok(
        isValidDataUrl(pack.layers?.backExtra),
        `${id}: missing or invalid data:image/ URL for layer "backExtra"`
      );
    }

    const qaPngPath = path.join(QA_DIR, `${spec.id}-qa.png`);
    assert.ok(fs.existsSync(qaPngPath), `Missing QA sheet PNG for ${id}: ${qaPngPath}`);
    assert.ok(fs.statSync(qaPngPath).size > 10_000, `QA sheet PNG for ${id} is unexpectedly small`);
  }
});

test('batch1a packs render cleanly across 5 extreme poses with 0 border clips and mutate eye region on wink/starry/dizzy', async () => {
  const missing = BATCH1A_IDS.filter((id) => !fs.existsSync(resolvePackPath(REPO_ROOT, id)));
  assert.equal(missing.length, 0, `Cannot run WebGL checks; missing packs: ${missing.join(', ')}`);

  await withHeadlessPage(async ({ navigate, evaluate, logs }) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    await evaluate(`(() => {
      window.__batch1aErrors = [];
      window.addEventListener('error', (e) => window.__batch1aErrors.push(e.message || String(e)));
      const origErr = console.error.bind(console);
      console.error = (...args) => {
        window.__batch1aErrors.push(args.map(String).join(' '));
        origErr(...args);
      };
    })()`);

    for (const id of BATCH1A_IDS) {
      const spec = getCharacter(id);
      const packHttpUrl = '/' + spec.packRelPath.replace(/\\/g, '/');
      const report = await evaluate(`(async () => {
        const pack = await fetch(${JSON.stringify(packHttpUrl)}).then((r) => {
          if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + ${JSON.stringify(packHttpUrl)});
          return r.json();
        });
        const rigId = 'test-' + ${JSON.stringify(id)};
        window.BotAvatar.define(rigId, pack);

        const host = document.createElement('div');
        host.style.cssText = 'position:fixed;left:40px;top:40px;width:240px;height:240px;background:transparent;';
        const el = document.createElement('bot-avatar');
        el.setAttribute('rig', rigId);
        el.setAttribute('pose', '0 0');
        el.setAttribute('blink', 'off');
        el.style.width = '240px';
        host.appendChild(el);
        document.body.appendChild(host);

        const ready = await new Promise((resolve) => {
          if (el.tex) return resolve(true);
          const t = setTimeout(() => resolve(Boolean(el.tex)), 6000);
          el.addEventListener('load', () => { clearTimeout(t); resolve(Boolean(el.tex)); }, { once: true });
        });
        if (!ready) {
          host.remove();
          return { id: ${JSON.stringify(id)}, ready: false };
        }

        const scratch = document.createElement('canvas');
        const readFrame = () => {
          const c = el.querySelector('canvas');
          if (!c || !c.width || !c.height) throw new Error('Missing canvas for ' + rigId);
          scratch.width = c.width;
          scratch.height = c.height;
          const cx = scratch.getContext('2d', { willReadFrequently: true });
          cx.clearRect(0, 0, c.width, c.height);
          cx.drawImage(c, 0, 0);
          return { w: c.width, h: c.height, data: cx.getImageData(0, 0, c.width, c.height).data };
        };

        const waitFrames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

        const poseResults = [];
        let neutralFrame = null;
        for (const [yaw, pitch] of ${JSON.stringify(EXTREME_POSES)}) {
          el.setAttribute('pose', yaw + ' ' + pitch);
          el.resize?.();
          el.applyPose?.();
          await waitFrames();
          const { w, h, data } = readFrame();
          let interiorAlpha = 0;
          let borderClippedPixels = 0;
          for (let y = 0; y < h; y++) {
            const row = y * w * 4;
            if (y < 2 || y >= h - 2) {
              for (let x = 0; x < w; x++) {
                if (data[row + x * 4 + 3] > 8) borderClippedPixels++;
              }
            } else {
              for (const x of [0, 1, w - 2, w - 1]) {
                if (data[row + x * 4 + 3] > 8) borderClippedPixels++;
              }
              for (let x = 2; x < w - 2; x++) {
                if (data[row + x * 4 + 3] > 8) interiorAlpha++;
              }
            }
          }
          poseResults.push({ yaw, pitch, interiorAlpha, borderClippedPixels });
          if (yaw === 0 && pitch === 0) neutralFrame = { w, h, data };
        }

        // Compute eye ROI in canvas coordinates from rig.eyes.at, zoom, and bleed
        const at = pack.rig?.eyes?.at || [0.38, 0.62, 0.56];
        const eyeMinU = Math.min(at[0], at[1]);
        const eyeMaxU = Math.max(at[0], at[1]);
        const eyeV = at[2];
        const zoom = pack.rig?.zoom ?? 1;
        const bleedStr = el.style.getPropertyValue('--bot-avatar-bleed') || '0%';
        const bleed = (parseFloat(bleedStr) || 0) / 100;
        const mapCoord = (u) => 0.5 + (u - 0.5) * zoom / (1 + 2 * bleed);
        const rx0 = Math.max(0, Math.floor((mapCoord(eyeMinU) - 0.08) * neutralFrame.w));
        const rx1 = Math.min(neutralFrame.w - 1, Math.ceil((mapCoord(eyeMaxU) + 0.08) * neutralFrame.w));
        const ry0 = Math.max(0, Math.floor((mapCoord(eyeV) - 0.09) * neutralFrame.h));
        const ry1 = Math.min(neutralFrame.h - 1, Math.ceil((mapCoord(eyeV) + 0.09) * neutralFrame.h));

        const diffEyeRegion = (frame) => {
          let changed = 0;
          let sumAbs = 0;
          for (let y = ry0; y <= ry1; y++) {
            for (let x = rx0; x <= rx1; x++) {
              const k = (y * frame.w + x) * 4;
              const d =
                Math.abs(frame.data[k] - neutralFrame.data[k]) +
                Math.abs(frame.data[k + 1] - neutralFrame.data[k + 1]) +
                Math.abs(frame.data[k + 2] - neutralFrame.data[k + 2]) +
                Math.abs(frame.data[k + 3] - neutralFrame.data[k + 3]);
              sumAbs += d;
              if (d > 24) changed++;
            }
          }
          return { changed, sumAbs };
        };

        const clipResults = {};
        for (const [clipName, peakT] of [['wink', 0.55], ['starry', 0.55], ['dizzy', 0.60]]) {
          el.setAttribute('pose', '0 0');
          el.applyPose?.();
          // Verify play(clipName) starts cleanly without throwing
          const p = el.play(clipName);
          const isPromise = Boolean(p && typeof p.then === 'function');
          // Seek deterministically to peak frame and read eye ROI
          el._seek(clipName, peakT);
          await waitFrames();
          const frame = readFrame();
          clipResults[clipName] = { isPromise, ...diffEyeRegion(frame) };
        }

        const pageErrText = (document.getElementById('qa-error')?.textContent || '').trim();
        host.remove();
        window.BotAvatar.undefine?.(rigId);
        return {
          id: ${JSON.stringify(id)},
          ready: true,
          poseResults,
          clipResults,
          roi: { rx0, rx1, ry0, ry1, w: neutralFrame.w, h: neutralFrame.h },
          pageErrText,
        };
      })()`);

      assert.equal(report.ready, true, `${id}: avatar failed to initialize WebGL texture`);
      assert.equal(report.pageErrText, '', `${id}: qa-error reported: ${report.pageErrText}`);

      for (const pr of report.poseResults) {
        assert.ok(
          pr.interiorAlpha > 5000,
          `${id} pose (${pr.yaw},${pr.pitch}): expected >5000 opaque interior pixels, got ${pr.interiorAlpha}`
        );
        assert.equal(
          pr.borderClippedPixels,
          0,
          `${id} pose (${pr.yaw},${pr.pitch}): expected 0 borderClippedPixels, got ${pr.borderClippedPixels}`
        );
      }

      for (const clipName of ['wink', 'starry', 'dizzy']) {
        const cr = report.clipResults[clipName];
        assert.equal(cr.isPromise, true, `${id} clip "${clipName}": play() should return a Promise`);
        assert.ok(
          cr.changed > 80,
          `${id} clip "${clipName}": expected >80 changed eye-ROI pixels vs neutral, got ${cr.changed} (roi=${JSON.stringify(report.roi)})`
        );
      }
    }

    const runtimeErrors = await evaluate('window.__batch1aErrors');
    assert.deepEqual(runtimeErrors, [], `Runtime browser errors detected: ${runtimeErrors.join('; ')}`);

    const errorLogs = (logs || []).filter((l) => l.level === 'error' || l.type === 'error' || l.type === 'exception');
    assert.deepEqual(errorLogs, [], `Console/page error logs detected: ${JSON.stringify(errorLogs)}`);
  }, { width: 1280, height: 900, deviceScaleFactor: 1 });
});
