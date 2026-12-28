import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/sim/engine';

describe('GameEngine end-to-end headless simulation', () => {
  it('clamps massive dt frame spikes (dt=300s) to <= 0.1s without NaN or escaping shaft', () => {
    const engine = new GameEngine();
    engine.manualDrop(240);
    const events = engine.stepFrame(300);
    expect(Array.isArray(events)).toBe(true);
    for (const m of engine.marbles) {
      expect(Number.isFinite(m.x)).toBe(true);
      expect(Number.isFinite(m.y)).toBe(true);
      expect(m.x).toBeGreaterThanOrEqual(0);
      expect(m.x).toBeLessThanOrEqual(480);
    }
  });

  it('respects 35px true-exit exclusion zone for Cursor Micro-Gravity Field', () => {
    const engine = new GameEngine();
    engine.manualDrop(240);
    const m = engine.marbles[0];
    const f1Exit = engine.getTrueExitPosition(1);
    // Place marble 30px above exit center (inside 35px exclusion zone, completely clear of guard lips)
    m.x = f1Exit.x + 2;
    m.y = f1Exit.y - 30;
    m.vx = 0;
    m.vy = 0;
    // Cursor placed right on top of the true exit (inside 35px exclusion zone)
    engine.setCursorField(f1Exit.x - 10, f1Exit.y, true);
    engine.stepFixed(1 / 60);
    expect(Math.abs(m.vx)).toBeLessThan(1);

    // Contrast: far from exit (outside exclusion zone), cursor field DOES pull marble horizontally
    m.x = 260;
    m.y = 420;
    m.vx = 0;
    m.vy = 0;
    engine.setCursorField(220, 420, true);
    engine.stepFixed(1 / 60);
    expect(m.vx).toBeLessThan(-3);
  });

  it('locks Cyber Nudge for 5s on rapid double-tap (TILT penalty)', () => {
    const engine = new GameEngine();
    expect(engine.triggerNudge(1, 1)).toBe(true);
    engine.nudgeCooldown = 0;
    expect(engine.triggerNudge(1, -1)).toBe(false);
    expect(engine.nudgeTiltLock).toBeGreaterThanOrEqual(4.9);
  });

  it('condenses excess marbles at F1 while preserving total mechanical weight across 80 vs 240 cap', () => {
    const engine = new GameEngine();
    engine.settings.maxActiveMarbles = 80;
    for (let i = 0; i < 120; i++) {
      engine.manualDrop(100 + (i % 280));
    }
    expect(engine.marbles.length).toBeLessThanOrEqual(82);
    const totalWeight = engine.marbles.reduce((s, m) => s + m.weight, 0);
    expect(totalWeight).toBeGreaterThanOrEqual(115);
  });

  it('does not delete mid-flight marbles when toggling a 5-floor Warp Conduit ON', () => {
    const engine = new GameEngine();
    engine.meta.coreKeys = 500;
    engine.meta.deepestEverFloor = 15;
    engine.buyNode('start_credits_1');
    engine.buyNode('warp_conduit');
    engine.run.credits = 1e20;
    engine.run.maxUnlockedFloor = 6;
    engine.ensureFloorsUpTo(6);
    for (let f = 1; f <= 5; f++) {
      for (let s = 0 as 0 | 1 | 2; s < 3; s = (s + 1) as 0 | 1 | 2) {
        for (let lv = 0; lv < 4; lv++) engine.buyHack(f, s);
      }
    }
    engine.manualDrop(240);
    engine.marbles[0].floor = 3;
    engine.marbles[0].y = 2 * 640 + 250;
    const countBefore = engine.marbles.length;
    expect(engine.toggleWarpBlock(0)).toBe(true);
    engine.stepFixed(1 / 60);
    expect(engine.marbles.length).toBe(countBefore);
  });

  it('triggers CYBER FEVER at 100% tilt and runs a 10-second multi-ball smoke simulation cleanly', () => {
    const engine = new GameEngine();
    engine.tiltMeter = 100;
    expect(engine.triggerFever()).toBe(true);
    expect(engine.feverTimer).toBeGreaterThanOrEqual(7.9);

    for (let f = 0; f < 600; f++) {
      if (f % 15 === 0) engine.manualDrop();
      engine.stepFixed(1 / 60);
    }
    expect(engine.telemetry.totalMarblesDropped).toBeGreaterThan(35);
    expect(engine.run.credits).toBeGreaterThan(0);
    for (const m of engine.marbles) {
      expect(Number.isFinite(m.x) && Number.isFinite(m.y)).toBe(true);
    }
  });
});
