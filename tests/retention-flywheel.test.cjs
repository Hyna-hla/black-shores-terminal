'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const RETENTION_PATH = path.resolve(
  __dirname,
  '../apps/desktop/src/retention.js',
);

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('retention flywheel tracks 3 daily contracts, awards +200 full-clear bonus, crowns character, and unlocks halos', () => {
  const { createRetentionCore } = require(RETENTION_PATH);
  const storage = makeMemoryStorage();
  const core = createRetentionCore({ storage, nowFn: () => Date.parse('2026-12-24T10:00:00') });

  const m1 = core.getTodayMutator('2026-12-24');
  const m2 = core.getTodayMutator('2026-12-24');
  assert.equal(m1.id, m2.id, 'daily mutator must be deterministic for a given date');
  assert.equal(m1.mult, 2.0);

  const initialCrystals = core.getState().crystals;
  core.recordInteraction('sakiko');
  assert.equal(core.getState().contracts.interact, true);
  assert.equal(core.getState().crystals, initialCrystals + 60);

  core.recordFocusComplete(25, 'sakiko');
  assert.equal(core.getState().contracts.focus, true);
  assert.equal(core.getState().focusMinutes, 25);
  assert.equal(core.getState().crystals, initialCrystals + 60 + 90);

  const arcRes = core.recordArcadeResult({ characterId: 'qingxiao', score: 1800, mutator: true });
  assert.equal(core.getState().contracts.arcade, true);
  assert.equal(core.hasCrown('qingxiao'), true);
  assert.equal(core.getState().contracts.bonusClaimed, true);
  assert.ok(arcRes.earnedCrystals >= 40, 'expected x2.0 mutator crystal payout');
  assert.equal(
    core.getState().crystals,
    initialCrystals + 60 + 90 + 160 + 200 + arcRes.earnedCrystals,
    'expected all 3 contract rewards + 200 full-clear bonus + arcade payout',
  );

  // Unlocking a halo deducts crystals and persists across reloads
  const beforeUnlock = core.getState().crystals;
  const unlockRes = core.selectOrUnlockHalo('qinglan');
  assert.equal(unlockRes.ok, true);
  assert.equal(core.getState().activeHalo, 'qinglan');
  assert.equal(core.getState().crystals, beforeUnlock - 180);

  const reloaded = createRetentionCore({ storage, nowFn: () => Date.parse('2026-12-24T15:00:00') });
  assert.equal(reloaded.hasCrown('qingxiao'), true);
  assert.equal(reloaded.getState().activeHalo, 'qinglan');
});

test('encodeQrMatrix encodes full ~168-byte production MiYouShe QR URLs (V7-V9) and unlockCodexItem unlocks blessings', () => {
  const { encodeQrMatrix, createRetentionCore } = require(RETENTION_PATH);
  const realMiyoQrUrl =
    'https://user.mihoyo.com/qr_code_in_game.html?app_id=4&app_name=%E5%8E%9F%E7%A5%9E&bbs=true&biz_key=hk4e_cn&expire=1735689600&ticket=6772a9b1c2d3e4f5a6b7c8d9';
  assert.ok(Buffer.byteLength(realMiyoQrUrl, 'utf8') > 150, 'URL should exceed V6 134-byte capacity');

  const qr = encodeQrMatrix(realMiyoQrUrl);
  assert.ok(qr && qr.size === 49, 'Expected V8 (49x49) QR matrix for 156..192 byte URL');
  // Verify V8 Golay(18,6) version info 0x085BC at top-right (a=0..5, N-11+b) and bottom-left (N-11+b, a)
  const v8Bits = 0x085bc;
  for (let k = 0; k < 18; k++) {
    const expected = ((v8Bits >>> k) & 1) ? 1 : -1;
    const a = Math.floor(k / 3);
    const b = k % 3;
    assert.equal(qr.matrix[a][qr.size - 11 + b], expected, `top-right version bit ${k}`);
    assert.equal(qr.matrix[qr.size - 11 + b][a], expected, `bottom-left version bit ${k}`);
  }

  const storage = makeMemoryStorage();
  const core = createRetentionCore({ storage });
  // Give enough crystals via contracts + arcade
  core.recordInteraction('shorekeeper');
  core.recordFocusComplete(25, 'shorekeeper');
  core.recordArcadeResult({ characterId: 'shorekeeper', score: 2400, mutator: true });

  const b1 = core.selectOrUnlockBlessing('b_aegis');
  assert.equal(b1.ok, true);
  assert.ok(core.getState().unlockedBlessings.includes('b_aegis'));

  const b2 = core.unlockCodexItem('blessing', 'b_magnet');
  assert.equal(b2.ok, true);
  assert.ok(core.getState().unlockedBlessings.includes('b_magnet'));
});
