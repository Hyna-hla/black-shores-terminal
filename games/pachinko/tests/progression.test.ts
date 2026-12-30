import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '../src/sim/constants';
import { GameEngine } from '../src/sim/engine';
import { getGlobalCreditMultiplier,getFloorBaseReward,getFloorHackCost,getUpgradeCost,getUpgradeMaxLevel } from '../src/sim/economy';
import { createDefaultSaveData, serializeSave, tryParseImportSave } from '../src/sim/save';

describe('credit progression and run boundaries', () => {
  it('keeps early costs increasing and rejoins the original deep-floor curve',()=>{
    for(const key of ['dropRate','creditMult','multiDrop','bumperSplit','exitFission'] as const){
      for(let i=1;i<getUpgradeMaxLevel(key);i++)expect(getUpgradeCost(key,i)).toBeGreaterThan(getUpgradeCost(key,i-1));
    }
    expect(getFloorHackCost(1,0)).toBe(30);
    expect(getFloorHackCost(6,0)).toBe(Math.round(24*2.02**5));
    expect(getFloorBaseReward(6)).toBeCloseTo(1.32*2.02**5);
    expect(getUpgradeCost('dropRate',6)).toBe(Math.round(22*1.75**6));
  });
  it('persists an earned trail without duplicate unlocks, free currency or trial carryover',()=>{
    const g=new GameEngine();
    expect(g.chooseTrail(1)).toBe(false);
    let count=0;
    for(let i=0;i<1800;i++){
      if(i%12===0)g.manualDrop();
      count+=g.stepFrame(FIXED_DT).filter(e=>e.type==='trail_unlocked'&&e.index===1).length;
    }
    expect(count).toBe(1);
    const balance=g.run.credits;
    expect(g.chooseTrail(1)).toBe(true);
    expect(g.run.credits).toBe(balance);
    const restored=tryParseImportSave(serializeSave(g.exportSaveData(Date.now(),false)))!;
    expect(restored.telemetry.trail).toBe(1);
    expect(restored.telemetry.comboRecord).toBe(g.bestCombo);
    const old=JSON.parse(serializeSave(restored));
    delete old.telemetry.comboRecord;
    expect(tryParseImportSave(JSON.stringify(old))!.telemetry.trail).toBe(0);
    const trial=GameEngine.forTrial(6);
    expect(trial.chooseTrail(1)).toBe(false);
    trial.triggerSkill(1);
    expect(trial.telemetry.casts).toBe(0);
  });
  it('credits at most one assisted breach per nudge, and only for balls it affected',()=>{
    const g=new GameEngine();
    g.manualDrop();g.manualDrop();
    expect(g.triggerNudge(1,1)).toBe(true);
    for(const m of g.marbles){m.x=g.getTrueExitPosition(1).x;m.y=617;m.vx=0;m.vy=80}
    g.stepFrame(FIXED_DT);
    expect(g.telemetry.breaches).toBe(2);
    expect(g.telemetry.nudgeShots).toBe(1);
    const next=new GameEngine();
    next.triggerNudge(1,1);next.manualDrop();
    next.marbles[0].x=next.getTrueExitPosition(1).x;next.marbles[0].y=617;
    next.stepFrame(FIXED_DT);
    expect(next.telemetry.nudgeShots).toBe(0);
  });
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
