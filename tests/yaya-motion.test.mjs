import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

function scene() {
  const ctx = vm.createContext({});
  ctx.window = ctx;
  for (const file of ['cat', 'yarn', 'yaya-tracks', 'yaya-cloth', 'yaya', 'scene']) {
    const url = new URL('../apps/desktop/src/cursor-cat/' + file + '.js', import.meta.url);
    vm.runInContext(readFileSync(url, 'utf8'), ctx, { filename: file });
  }
  const actor = new ctx.CursorCatScene(1400, 500, 'yaya', 1, true);
  actor.loop = true;
  return actor;
}

test('Yaya changes direction without crossing ankles, losing contact or snapping back to dance', () => {
  for (const hz of [30, 60, 120, 144, 240]) {
    const s = scene();
    let prev, peakL = 0, peakR = 0, freeHem = 0;
    let nearest = Infinity, farthest = -Infinity, handMin = Infinity, handMax = -Infinity;
    for (let frame = 0; frame < hz * 6; frame++) {
      const t = frame / hz;
      const x = t < 1 ? 640 : t < 3 ? 640 + (t-1)*48 : t < 4 ? 736 - (t-3)*320 : 416;
      s.input({ x, y: 400 }, t*1000);
      s.step(t*1000);
      const p = s.pose.pose;
      const { legL, legR } = p;
      assert.ok(24 + legR.x - legL.x >= 15.49, 'foot spacing');
      assert.equal(Math.min(legL.lift, legR.lift), 0, 'one sole stays on the ground');
      assert.ok(p.surface.every(Number.isFinite), 'cloth remains finite');
      for (const {shoulder, elbow, hand} of [p.left, p.right]) {
        for (const [a,b] of [[shoulder,elbow],[elbow,hand]]) {
          assert.ok(Math.abs(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)-23) < 1e-7, 'fixed arm length');
        }
        if (t > 2 && t < 3.9) {
          const lateral = Math.abs(hand.x - shoulder.x);
          handMin = Math.min(handMin, lateral);
          handMax = Math.max(handMax, lateral);
          nearest = Math.min(nearest, hand.z);
          farthest = Math.max(farthest, hand.z);
        }
      }
      if (t > 1.6 && t < 3) {
        assert.equal(s.state, 'walk');
        assert.ok(p.dancing < .01);
        peakL = Math.max(peakL, legL.lift);
        peakR = Math.max(peakR, legR.lift);
        const cloth = s.cat.fabric;
        freeHem = Math.max(freeHem, Math.abs(cloth.cur[345] - cloth.dest[345]));
      }
      if (t > 3.45 && t < 3.9) assert.equal(s.state, 'run');
      if (prev && t >= 1 && t < 4.6) {
        assert.ok(Math.abs(p.rootX - prev.rootX) * hz < 180, 'upper body follows the transfer');
        assert.ok(Math.abs(legL.x - prev.legL.x) * hz < 360, 'continuous foot path');
      }
      prev = p;
    }
    assert.ok(peakL > 6 && peakR > 6 && freeHem > .5, 'both steps and a trailing hem');
    assert.ok(handMax - handMin < .2, 'no sideways arm sweep when reversing direction');
    assert.ok(farthest - nearest > 24, 'the swing moves the hands forward and back');
    assert.ok(prev.dancing > .99 && prev.legL.lift + prev.legR.lift < .01, 'resumes after braking');
  }
});

test('A requested cheek pose interrupts the second dance gently and releases on the next beat', () => {
  const s = scene();
  s.input({x: 700, y: 400}, 0);
  const step = i => s.step(i*1000/120);
  for(let i = 0; i <= 1200; i++) step(i);
  const origin = s.cat.danceStart;
  assert.equal(s.cat.frameAt(origin+10000), 100);
  assert.equal(s.cat.frameAt(origin+16800), 0);
  assert.equal(s.state, 'cuddle');
  s.cat.play('cuddle', 10000);
  let last = s.cat.frameAt(10000);
  for (let j = 1; j <= 220; j++) {
    step(1200+j);
    const frame = s.cat.frameAt(10000+j*1000/120);
    assert.ok(frame >= last && frame-last < .085, 'monotone clip clock');
    const pose = s.pose.pose;
    if (j === 75) {
      assert.ok(pose.blush > .9);
      assert.ok(pose.left.hand.y < 103 && pose.right.hand.y < 103, 'both hands near cheeks');
    }
    assert.ok(pose.dance[10]-pose.dance[8] > 17, 'keep both feet visible');
    last = frame;
  }
  assert.ok(s.pose.pose.blush < .1);
});
