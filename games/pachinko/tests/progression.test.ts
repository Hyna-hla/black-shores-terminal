import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '../src/sim/constants';
import { GameEngine } from '../src/sim/engine';
import { getGlobalCreditMultiplier } from '../src/sim/economy';
import { createDefaultSaveData, serializeSave, tryParseImportSave } from '../src/sim/save';

describe('credit progression and run boundaries', () => {
  it('requires a fresh descent for each overclock, including in an old high-floor save', () => {
    const g = new GameEngine();
    g.meta.deepestEverFloor = 80;
    g.run.credits = 300;
    const seed = g.meta.worldSeed;
    expect(g.overclock(true)).toBe(false);
    expect(g.run.credits).toBe(300);
    expect(g.meta.worldSeed).toBe(seed);
    g.run.maxUnlockedFloor = 5;
    expect(g.overclock(false)).toBe(true);
    expect(g.overclock(false)).toBe(false);
    expect(g.meta.overclockCount).toBe(1);
    expect(getGlobalCreditMultiplier(g.run, g.meta)).toBeCloseTo(1.2);
  });

  it('does not convert the first-clear lump sum or offline settlement into passive income', () => {
    const g = new GameEngine();
    g.manualDrop();
    const m = g.marbles[0];
    m.x = g.getTrueExitPosition(1).x;
    m.y = 617;
    const events = g.stepFrame(FIXED_DT);
    const hit = events.find(e => e.type === 'breach')!;
    const bonus = events.find(e => e.type === 'first_breach')!;
    expect(g.run.credits).toBeCloseTo(hit.credits + bonus.credits);
    g.marbles = [];
    for (let i = 0; i < 60; i++) g.stepFrame(FIXED_DT);
    expect(g.smoothedCps * 10).toBeCloseTo(hit.credits);
    const now = g.lastActiveAt + 60000;
    expect(g.applyOfflineReturn(now).credits).toBeCloseTo(30 * g.smoothedCps);
    expect(g.applyOfflineReturn(now).credits).toBe(0);
    for (let i = 0; i < 60; i++) g.stepFrame(FIXED_DT);
    expect(g.smoothedCps * 10).toBeCloseTo(hit.credits);
  });

  it('keeps a starter upgrade affordable while limiting idle income and rapid fire', () => {
    const idle = new GameEngine();
    const burst = new GameEngine();
    let next = 0;
    for (let tick = 0; tick < 3600; tick++) {
      idle.stepFrame(FIXED_DT);
      if (tick < 1800) {
        if (tick >= next) {
          burst.manualDrop();
          next += 0.14 / FIXED_DT;
        }
        burst.stepFrame(FIXED_DT);
      }
    }
    expect(idle.run.credits).toBeLessThan(32);
    expect(idle.buyUpgrade('dropRate')).toBe(true);
    expect(burst.run.credits).toBeLessThan(350);
    expect(burst.run.credits).toBeGreaterThan(90);
  });

  it('keeps the balance, equipment and levels of a v2 save and rejects partial imports', () => {
    const save = createDefaultSaveData();
    delete save.settings.illustrated;
    save.run.credits = 1234567.25;
    save.run.upgrades.creditMult = 10;
    const restored = tryParseImportSave(serializeSave(save))!;
    expect(restored.run.credits).toBe(save.run.credits);
    expect(restored.run.upgrades.creditMult).toBe(10);
    expect(restored.settings.illustrated).toBe(true);
    expect(getGlobalCreditMultiplier(restored.run, restored.meta)).toBeCloseTo(3.7072, 3);
    expect(tryParseImportSave('{}')).toBeNull();
    expect(tryParseImportSave('{"version":2,"run":{},"meta":{}}')).toBeNull();
  });
});
