import { describe, it, expect } from 'vitest';
import {
  createInitialMetaState,
  createInitialRunState,
  getFloorBaseReward,
  buyFloorHack,
  setFloorRootProtocol,
  isWarpBlockEligible,
  computeWarpBlockSettlement,
  triggerSoftOverclock,
  computeOfflineEarnings,
  buyNeuralNode,
  toggleEquippedChip,
  startDirective,
  completeDirective,
} from '../src/sim/economy';

describe('economy, hacks, warp settlement, overclock, directives, and offline', () => {
  it('stays finite through F150 without NaN or Infinity', () => {
    const f50 = getFloorBaseReward(50);
    const f100 = getFloorBaseReward(100);
    const f150 = getFloorBaseReward(150);
    expect(Number.isFinite(f50)).toBe(true);
    expect(Number.isFinite(f100)).toBe(true);
    expect(Number.isFinite(f150)).toBe(true);
    expect(f100).toBeGreaterThan(1e30);
  });

  it('unlocks [ROOT] at sum >= 8, triggers PWNED once at 4/4/4, and respects ROOT in Warp settlement', () => {
    const meta = createInitialMetaState(42);
    meta.coreKeys = 500;
    meta.deepestEverFloor = 20;
    expect(buyNeuralNode(meta, 'start_credits_1')).toBe(true);
    expect(buyNeuralNode(meta, 'warp_conduit')).toBe(true);

    const run = createInitialRunState(meta, null);
    run.credits = 1e20;
    run.maxUnlockedFloor = 6;

    let pwnEvents = 0;
    for (let f = 1; f <= 5; f++) {
      for (let s = 0 as 0 | 1 | 2; s < 3; s = (s + 1) as 0 | 1 | 2) {
        for (let lv = 0; lv < 4; lv++) {
          const r = buyFloorHack(run, meta, f, s);
          expect(r.bought).toBe(true);
          if (r.newlyPwned) pwnEvents++;
        }
      }
      expect(buyFloorHack(run, meta, f, 0).bought).toBe(false);
    }
    expect(pwnEvents).toBe(5);
    expect(isWarpBlockEligible(run, meta, 0)).toBe(true);

    expect(setFloorRootProtocol(run, 2, 'express', meta)).toBe(true);
    expect(setFloorRootProtocol(run, 3, 'miner', meta)).toBe(true);
    expect(setFloorRootProtocol(run, 4, 'fission', meta)).toBe(true);

    const withMiner = computeWarpBlockSettlement(run, meta, 0, 2);
    setFloorRootProtocol(run, 3, 'express', meta);
    const allExpress = computeWarpBlockSettlement(run, meta, 0, 2);
    expect(withMiner.credits).toBeGreaterThan(allExpress.credits);
    expect(withMiner.exitCount).toBeGreaterThanOrEqual(2);
  });

  it('resets runState to F1+F2 on Soft Overclock while preserving metaState and chip slots', () => {
    const meta = createInitialMetaState(100);
    meta.coreKeys = 50;
    meta.deepestEverFloor = 22;
    meta.unlockedChips.push('overdrive_velocity', 'reincarnate_drop');
    expect(toggleEquippedChip(meta, 'overdrive_velocity')).toBe(true);
    expect(toggleEquippedChip(meta, 'reincarnate_drop')).toBe(false); // only 1 slot initially

    const run = createInitialRunState(meta, null);
    run.credits = 999999;
    run.maxUnlockedFloor = 12;
    const nextRun = triggerSoftOverclock(run, meta, false);
    expect(nextRun.maxUnlockedFloor).toBe(2);
    expect(nextRun.credits).toBeLessThan(999999);
    expect(meta.overclockCount).toBe(1);
    expect(meta.coreKeys).toBe(50);
    expect(meta.deepestEverFloor).toBe(22);

    // Directive lifecycle
    const dirRun = startDirective(nextRun, meta, 'no_hacks');
    expect(dirRun.activeDirective).toBe('no_hacks');
    expect(completeDirective(meta, 'no_hacks')).toBe(true);
    expect(meta.unlockedChips.includes('arc_synergy')).toBe(true);
  });

  it('clamps offline earnings to 8h max, requires > 10s, and handles negative clock skew safely', () => {
    expect(computeOfflineEarnings(10000, 15000, 100).credits).toBe(0);
    expect(computeOfflineEarnings(50000, 10000, 100).credits).toBe(0);
    const eightHours = computeOfflineEarnings(0, 100_000_000, 100);
    expect(eightHours.elapsedSec).toBe(28800);
    expect(eightHours.credits).toBe(28800 * 100 * 0.5);
  });
});
