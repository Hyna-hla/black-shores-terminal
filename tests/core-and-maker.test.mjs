import test from 'node:test';
import assert from 'node:assert/strict';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const WUWA_IDS = [
  'shorekeeper',
  'aemeath',
  'qingxiao',
  'lily',
  'denia',
  'rover-female',
  'rover-male',
];

test('all 7 migrated WuWa packs render non-zero RGBA pixels via <bot-avatar> with zero console/page errors', async () => {
  await withHeadlessPage(async (ctx) => {
    const errors = [];
    await ctx.navigate('/tools/poses.html?y=0&p=0&s=120');

    const results = await ctx.evaluate(`(async () => {
      const ids = ${JSON.stringify(WUWA_IDS)};
      const pageErrors = [];
      const onError = (e) => pageErrors.push(String(e.message || e));
      const onRejection = (e) => pageErrors.push(String(e.reason || e));
      window.addEventListener('error', onError);
      window.addEventListener('unhandledrejection', onRejection);

      const host = document.createElement('div');
      host.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;padding:8px;';
      document.body.appendChild(host);

      const out = [];
      for (const id of ids) {
        const res = await fetch('/avatars/wuwa/' + id + '.json');
        if (!res.ok) throw new Error('Failed to fetch pack ' + id + ': HTTP ' + res.status);
        const pack = await res.json();
        const el = document.createElement('bot-avatar');
        el.style.width = '120px';
        el.setAttribute('pose', '0 0');
        el.setAttribute('rig', id);
        BotAvatar.define(id, pack);

        const loaded = new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Timed out waiting for load event: ' + id)), 10000);
          el.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
        });
        host.appendChild(el);
        await loaded;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

        const canvas = el.querySelector('canvas');
        if (!canvas || !canvas.width || !canvas.height) {
          out.push({ id, ok: false, reason: 'missing canvas', format: pack.format, version: pack.version });
          continue;
        }
        const scratch = document.createElement('canvas');
        scratch.width = canvas.width;
        scratch.height = canvas.height;
        const cx = scratch.getContext('2d', { willReadFrequently: true });
        cx.drawImage(canvas, 0, 0);
        const data = cx.getImageData(0, 0, canvas.width, canvas.height).data;
        let nonZeroAlpha = 0;
        let nonZeroRgb = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] > 0) nonZeroAlpha++;
          if (data[i] > 0 || data[i + 1] > 0 || data[i + 2] > 0) nonZeroRgb++;
        }
        out.push({
          id,
          ok: nonZeroAlpha > 0 && nonZeroRgb > 0,
          width: canvas.width,
          height: canvas.height,
          nonZeroAlpha,
          nonZeroRgb,
          format: pack.format,
          version: pack.version,
        });
      }

      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      const errDiv = (document.getElementById('err')?.textContent || '').trim();
      return { out, pageErrors, errDiv };
    })()`);

    for (const log of ctx.logs) {
      if (log.startsWith('[exception]') || log.startsWith('[console.error]')) {
        errors.push(log);
      }
    }
    assert.deepEqual(results.pageErrors, [], `unexpected page errors: ${results.pageErrors.join('; ')}`);
    assert.equal(results.errDiv, '', `poses.html #err should be empty, got: ${results.errDiv}`);
    assert.deepEqual(errors, [], `unexpected console/exception logs: ${errors.join('; ')}`);
    assert.equal(results.out.length, 7);

    for (const row of results.out) {
      assert.equal(row.format, 'bot-avatar-pack', `${row.id} format mismatch`);
      assert.equal(row.version, 2, `${row.id} should be v2`);
      assert.equal(row.ok, true, `${row.id} failed to render non-zero RGBA pixels: ${JSON.stringify(row)}`);
      assert.ok(row.nonZeroAlpha > 500, `${row.id} expected >500 non-zero alpha px, got ${row.nonZeroAlpha}`);
      assert.ok(row.nonZeroRgb > 500, `${row.id} expected >500 non-zero RGB px, got ${row.nonZeroRgb}`);
    }
  });
});

test('AvatarMaker.applyPreset supports 3 new presets and preserves 5 legacy presets + applyWuwaPreset alias', async () => {
  await withHeadlessPage(async (ctx) => {
    await ctx.navigate('/tools/poses.html?y=0&p=0&s=80');
    await ctx.evaluate(`import('/packages/maker/src/index.js').then(() => true)`);

    const res = await ctx.evaluate(`(() => {
      const hasApplyPreset = typeof AvatarMaker.applyPreset === 'function';
      const hasApplyWuwaPreset = typeof AvatarMaker.applyWuwaPreset === 'function';
      const sameAlias = hasApplyPreset && AvatarMaker.applyPreset === AvatarMaker.applyWuwaPreset;
      const libAlias = hasApplyPreset && AvatarMaker._lib?.applyPreset === AvatarMaker.applyPreset;
      const fn = hasApplyPreset ? AvatarMaker.applyPreset : AvatarMaker.applyWuwaPreset;

      const makeRig = (overrides = {}) => ({
        head: { x: 0.5, y: 0.5, rx: 0.3, ry: 0.28 },
        backShell: { depth: 0.279, taper: [0.53, 0.75], uv: 0.92 },
        locks: { root: 0.4, full: 0.6, rootBlur: 0.06, swing: 0.35, maxSwing: 0.14, width: [0.8, 0.56, 0.66] },
        eyes: { style: 'solid' },
        overflow: 0.1,
        ...overrides,
      });

      return {
        hasApplyPreset,
        hasApplyWuwaPreset,
        sameAlias,
        libAlias,
        // New preset: hat-crown
        hatDefault: fn(makeRig(), 'hat-crown'),
        hatFallbackRx: fn({ overflow: 0.1 }, 'hat-crown'),
        hatCustom: fn(makeRig({ frontExtraDepth: 0.2, overflow: 0.35, hairSide: [0.22, 0.44] }), 'hat-crown', { frontExtraOpacity: 0.92 }),
        hatLiftLowDepth: fn(makeRig({ frontExtraDepth: 0.03 }), 'hat-crown'),
        // New preset: twin-tails
        twinDefault: fn(makeRig(), 'twin-tails'),
        twinCustomSideWithExtra: fn(makeRig({ hairSide: [0.2, 0.4], frontExtra: { opacity: 0.77 } }), 'twin-tails'),
        twinRequestedExtra: fn(makeRig(), 'twin-tails', { frontExtraMode: 'veil' }),
        // New preset: beast-ears
        beastDefault: fn(makeRig(), 'beast-ears'),
        beastFallbackRx: fn({}, 'beast-ears'),
        beastCustom: fn(makeRig({ frontExtra: { tag: 'fox' }, frontExtraDepth: 0.12, overflow: 0.31, hairSide: [0.21, 0.39] }), 'beast-ears', { frontExtraOpacity: 0.85 }),
        // Legacy 5 presets
        legacyVeil: AvatarMaker.applyWuwaPreset(makeRig(), 'veil-drape'),
        legacyShort: AvatarMaker.applyWuwaPreset(makeRig(), 'short-no-locks'),
        legacySpiral: AvatarMaker.applyWuwaPreset(makeRig(), 'spiral-locks'),
        legacyPonytail: AvatarMaker.applyWuwaPreset(makeRig(), 'tall-ponytail'),
        legacyBun: AvatarMaker.applyWuwaPreset(makeRig(), 'tall-bun'),
      };
    })()`);

    assert.equal(res.hasApplyPreset, true, 'AvatarMaker.applyPreset must be exported');
    assert.equal(res.hasApplyWuwaPreset, true, 'AvatarMaker.applyWuwaPreset alias must remain exported');
    assert.equal(res.sameAlias, true, 'applyPreset and applyWuwaPreset must reference the same function');
    assert.equal(res.libAlias, true, 'AvatarMaker._lib.applyPreset must match AvatarMaker.applyPreset');

    // hat-crown assertions
    assert.equal(res.hatDefault.frontExtra.mode, 'crown');
    assert.equal(res.hatDefault.frontExtra.opacity, 1);
    assert.equal(res.hatDefault.frontExtraDepth, +(0.28 * 0.3).toFixed(4));
    assert.equal(res.hatDefault.overflow, 0.26);
    assert.deepEqual(res.hatDefault.hairSide, [0.26, 0.38]);
    assert.equal(res.hatFallbackRx.frontExtraDepth, +(0.28 * 0.34).toFixed(4));
    assert.equal(res.hatCustom.frontExtra.mode, 'crown');
    assert.equal(res.hatCustom.frontExtra.opacity, 0.92);
    assert.equal(res.hatCustom.frontExtraDepth, 0.2);
    assert.equal(res.hatCustom.overflow, 0.35);
    assert.deepEqual(res.hatCustom.hairSide, [0.22, 0.44]);
    assert.equal(res.hatLiftLowDepth.frontExtraDepth, +(0.28 * 0.3).toFixed(4));

    // twin-tails assertions
    assert.equal(res.twinDefault.locks.swing, 0.32);
    assert.equal(res.twinDefault.locks.maxSwing, 0.13);
    assert.equal(res.twinDefault.locks.rootBlur, 0.06);
    assert.deepEqual(res.twinDefault.hairSide, [0.26, 0.38]);
    assert.equal(res.twinDefault.frontExtra, undefined);
    assert.deepEqual(res.twinCustomSideWithExtra.hairSide, [0.2, 0.4]);
    assert.equal(res.twinCustomSideWithExtra.frontExtra.mode, 'crown');
    assert.equal(res.twinCustomSideWithExtra.frontExtra.opacity, 0.77);
    assert.equal(res.twinRequestedExtra.frontExtra.mode, 'veil');

    // beast-ears assertions
    assert.equal(res.beastDefault.frontExtra.mode, 'crown');
    assert.equal(res.beastDefault.frontExtra.opacity, 1);
    assert.equal(res.beastDefault.frontExtraDepth, +(0.24 * 0.3).toFixed(4));
    assert.equal(res.beastDefault.overflow, 0.22);
    assert.deepEqual(res.beastDefault.hairSide, [0.26, 0.38]);
    assert.equal(res.beastDefault.backShellExcludeExtra, true);
    assert.equal(res.beastFallbackRx.frontExtraDepth, +(0.24 * 0.34).toFixed(4));
    assert.equal(res.beastCustom.frontExtra.tag, 'fox');
    assert.equal(res.beastCustom.frontExtra.mode, 'crown');
    assert.equal(res.beastCustom.frontExtra.opacity, 0.85);
    assert.equal(res.beastCustom.frontExtraDepth, 0.12);
    assert.equal(res.beastCustom.overflow, 0.31);
    assert.deepEqual(res.beastCustom.hairSide, [0.21, 0.39]);
    assert.equal(res.beastCustom.backShellExcludeExtra, true);

    // Legacy 5 presets assertions
    assert.equal(res.legacyVeil.frontExtra.mode, 'veil');
    assert.equal(res.legacyVeil.frontExtra.opacity, 0.86);
    assert.equal(res.legacyVeil.frontExtra.swingScale, 0.65);
    assert.equal(res.legacyVeil.frontExtraDepth, +(0.23 * 0.3).toFixed(4));
    assert.equal(res.legacyShort.locks.swing, 0);
    assert.equal(res.legacyShort.locks.maxSwing, 0);
    assert.equal(res.legacyShort.locks.width[0], 1);
    assert.equal(res.legacySpiral.locks.swing, 0.38);
    assert.equal(res.legacySpiral.locks.maxSwing, 0.15);
    assert.equal(res.legacySpiral.frontExtraDepth, +(0.178 * 0.3).toFixed(4));
    assert.equal(res.legacyPonytail.backExtra.lag, 0.14);
    assert.equal(res.legacyPonytail.backExtra.unlit, true);
    assert.equal(res.legacyPonytail.backExtraDepth, +(-0.41 * 0.3).toFixed(4));
    assert.equal(res.legacyBun.backExtra.lag, 0.08);
    assert.equal(res.legacyBun.backExtra.unlit, true);
    assert.equal(res.legacyBun.locks.swing, 0.25);

    const errors = ctx.logs.filter((l) => l.startsWith('[exception]') || l.startsWith('[console.error]'));
    assert.deepEqual(errors, [], `unexpected console/exception logs: ${errors.join('; ')}`);
  });
});
