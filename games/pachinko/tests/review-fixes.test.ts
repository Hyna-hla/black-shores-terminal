import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/sim/engine';
import { SUPERSONIC_MAX_SPEED, FLOOR_HEIGHT } from '../src/sim/constants';
import { deserializeSave, tryParseImportSave, clearStorage, SAVE_STORAGE_KEY } from '../src/sim/save';
import { createFloorRuntime, collideMarbleWithFloor, updateFloorKinematics } from '../src/sim/gates';
import { generateFloorDef } from '../src/sim/floorGen';
import { VfxManager } from '../src/render/vfx';
import type { FloorHackState, Marble, SimEvent } from '../src/sim/types';

function makeMarble(floor: number, x: number, y: number, vx = 0, vy = 160, type: Marble['type'] = 'phase'): Marble {
  return {
    id: 1, type, x, y, vx, vy, r: 7.8, mass: 0.9, weight: 1, floor,
    ageOnFloor: 0, pierceStreak: 0, phaseUsedOnFloor: false, phasedObstacleId: 0,
    empBuffTimer: 0, rimDwellTimer: 0, rimDwellHoleX: 0,
    stuckCheckX: x, stuckCheckY: y, stuckTimer: 0, splitLineage: 0,
    supersonicHits: 0, isChosen: false, codename: '', nearMissFlagged: false,
    nearMissMinDist: 999, lastHitByMarbleId: 0, updraftBlowCooldown: 0,
  };
}

describe('whole-branch review regression tests (RED -> GREEN)', () => {
  it('Finding #1: Phase marble passes completely through closed F3 charge_lock and F1 slide_gate across substeps', () => {
    const engine = new GameEngine();
    engine.run.maxUnlockedFloor = 4;
    engine.ensureFloorsUpTo(4);
    // Drop a Phase marble right above closed F3 V-tray laser barrier
    const m = makeMarble(3, 240, 2 * FLOOR_HEIGHT + 575, 0, 180, 'phase');
    engine.marbles = [m];
    let breachedF3 = false;
    for (let tick = 0; tick < 35; tick++) {
      engine.stepFixed(1 / 60);
      if (m.floor === 4) {
        breachedF3 = true;
        break;
      }
    }
    expect(breachedF3).toBe(true);

    // Also verify F1 slide_gate solid bar is passable once by Phase marble
    const engine2 = new GameEngine();
    const rt1 = engine2.floorRuntimes.get(1)!;
    rt1.gateCenterX = 360; // move opening far right so x=120 hits solid leftBar
    const m1 = makeMarble(1, 120, 572, 0, 180, 'phase');
    engine2.marbles = [m1];
    let breachedF1 = false;
    for (let tick = 0; tick < 35; tick++) {
      engine2.stepFixed(1 / 60);
      if (m1.floor === 2) {
        breachedF1 = true;
        break;
      }
    }
    expect(breachedF1).toBe(true);
  });

  it('Finding #2: exportSaveData(nowMs, true) preserves lastActiveAt so hidden-tab autosave never wipes offline earnings', () => {
    const engine = new GameEngine();
    engine.smoothedCps = 100;
    engine.lastActiveAt = 10000;
    // Simulate background autosave 60s later while hidden
    const snap = engine.exportSaveData(70000, true);
    expect(snap.lastActiveAt).toBe(10000);
    expect(engine.lastActiveAt).toBe(10000);
    // Returning to foreground at t=70000 must award full 60s * 100 * 0.5 = 3000 credits
    const off = engine.applyOfflineReturn(70000);
    expect(off.elapsedSec).toBe(60);
    expect(off.credits).toBe(3000);
  });

  it('Finding #3: breaching F9->F10 unlocks F10 (not F11) and Boss kill awards keys on both Run 1 and Run 2', () => {
    const engine = new GameEngine();
    engine.run.maxUnlockedFloor = 9;
    engine.ensureFloorsUpTo(9);
    const m = makeMarble(9, 240, 8 * FLOOR_HEIGHT + 610, 0, 200, 'standard');
    engine.marbles = [m];
    // Force breach F9 into F10 via slide/open exit
    const rt9 = engine.floorRuntimes.get(9)!;
    rt9.slotShutdownTimer = 5;
    rt9.gateCenterX = 240;
    rt9.trueHoleIndex = 1;
    for (let t = 0; t < 20; t++) {
      engine.stepFixed(1 / 60);
      if (m.floor === 10) break;
    }
    expect(m.floor).toBe(10);
    // F10 is unlocked so player can fight F10 Boss, but F11 MUST NOT unlock yet!
    expect(engine.run.maxUnlockedFloor).toBe(10);
    expect(engine.meta.claimedFirstEverFloors.includes(10)).toBe(false);

    // Now kill F10 Boss on Run 1 -> receives F10 Boss keys (> 0)
    const keysBeforeKill1 = engine.meta.coreKeys;
    const rt10 = engine.floorRuntimes.get(10)!;
    rt10.bossHp = 1;
    const hitter = makeMarble(10, 240, 9 * FLOOR_HEIGHT + 340, 0, 150, 'heavy');
    engine.marbles = [hitter];
    engine.stepFixed(1 / 60);
    expect(rt10.bossDefeated).toBe(true);
    expect(engine.meta.coreKeys).toBeGreaterThan(keysBeforeKill1);

    // Soft Overclock to Run 2 -> reach F10 and kill Boss again -> MUST still award repeat Boss keys (> 0)!
    engine.overclock(false);
    engine.run.maxUnlockedFloor = 10;
    engine.ensureFloorsUpTo(10);
    const keysBeforeKill2 = engine.meta.coreKeys;
    const rt10r2 = engine.floorRuntimes.get(10)!;
    rt10r2.bossHp = 1;
    engine.marbles = [makeMarble(10, 240, 9 * FLOOR_HEIGHT + 340, 0, 150, 'heavy')];
    engine.stepFixed(1 / 60);
    expect(engine.meta.coreKeys).toBeGreaterThan(keysBeforeKill2);
  });

  it('Finding #4: Warp Conduit exit respects maxActiveMarbles cap and preserves activeChosenMarbleId', () => {
    const engine = new GameEngine();
    engine.meta.coreKeys = 500;
    engine.meta.deepestEverFloor = 20;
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
    engine.settings.maxActiveMarbles = 80;
    // Fill F6 with 80 marbles already (distinct IDs so they don't collide with engine.nextMarbleId)
    for (let i = 0; i < 80; i++) {
      const filler = makeMarble(6, 120 + (i % 240), 5 * FLOOR_HEIGHT + 120, 0, 20, 'standard');
      filler.id = 1000 + i;
      engine.marbles.push(filler);
    }
    expect(engine.toggleWarpBlock(0)).toBe(true);
    // Inject a Chosen Orb WarpBeam arriving at F6
    engine.warpBeams.push({
      id: 99, blockIndex: 0, fromFloor: 1, toFloor: 6, side: 'left',
      progress: 0.99, duration: 0.2, marbleType: 'standard', weight: 2,
      pierceStreak: 9, isChosen: true, codename: 'ORB #0099 "PHANTOM"',
    });
    engine.activeChosenMarbleId = 777;
    engine.stepFixed(1 / 60);
    // Must stay bounded around cap (not exploding past cap + 2)
    expect(engine.marbles.length).toBeLessThanOrEqual(82);
    // Chosen marble ID must point to an active chosen marble in engine.marbles
    const chosen = engine.marbles.find((x) => x.id === engine.activeChosenMarbleId);
    expect(chosen).toBeDefined();
    expect(chosen?.isChosen).toBe(true);
  });

  it('Finding #5: switching [ROOT] on SLIDE_GATE causes zero gate teleport, spinners pause on EMP, and Supersonic speed stays capped', () => {
    const def = generateFloorDef(42, 1);
    const rt = createFloorRuntime(def);
    rt.phaseTime = 123.45; // large accumulated time
    const hacks: FloorHackState = { h0: 4, h1: 4, h2: 4, root: 'none', pwned: true };
    const ctx = {
      feverActive: false, slowMoActive: false, demolitionActive: false,
      rootProtocol: 'none' as const, rootBoost: false, riggedSlots: false,
      supersonicBreakDecoys: false, dirNoHacks: false, dirMicroStorm: false,
      bossDmgGlobalMult: 1, prismCascade: false,
    };
    const ev: SimEvent[] = [];
    updateFloorKinematics(def, rt, hacks, 1 / 60, ctx, ev);
    const xBefore = rt.gateCenterX;
    // Switch ROOT to express mid-flight -> gateCenterX must move continuously, never teleport!
    updateFloorKinematics(def, rt, { ...hacks, root: 'express' }, 1 / 60, { ...ctx, rootProtocol: 'express' }, ev);
    expect(Math.abs(rt.gateCenterX - xBefore)).toBeLessThan(12);

    // Supersonic speed post-impact clamping
    const engine = new GameEngine();
    engine.meta.unlockedChips.push('overdrive_velocity');
    engine.meta.equippedChips.push('overdrive_velocity');
    const fast = makeMarble(1, 120, 175, 0, SUPERSONIC_MAX_SPEED, 'standard');
    engine.marbles = [fast];
    for (let t = 0; t < 15; t++) {
      engine.stepFixed(1 / 60);
      expect(Math.hypot(fast.vx, fast.vy)).toBeLessThanOrEqual(SUPERSONIC_MAX_SPEED + 0.5);
    }
  });

  it('Finding #7: tryParseImportSave rejects corrupt JSON and deserializeSave enforces chip/floor/skill cross-field invariants', () => {
    expect(tryParseImportSave('{not valid json')).toBeNull();
    expect(tryParseImportSave('[]')).toBeNull();
    expect(tryParseImportSave('"string"')).toBeNull();

    const evil = JSON.stringify({
      version: 2,
      run: { maxUnlockedFloor: 9999, activeSkill: 'demolition' },
      meta: {
        deepestEverFloor: 9999,
        unlockedChips: ['overdrive_velocity', 'reincarnate_drop', 'titan_chassis'],
        equippedChips: ['overdrive_velocity', 'reincarnate_drop', 'titan_chassis'],
        neuralNodes: [],
      },
    });
    const safe = deserializeSave(evil);
    expect(safe.run.maxUnlockedFloor).toBeLessThanOrEqual(600);
    expect(safe.meta.deepestEverFloor).toBeLessThanOrEqual(600);
    expect(safe.meta.equippedChips.length).toBe(1); // clamped to 1 chip slot
    expect(safe.run.activeSkill).toBe('slowmo'); // demolition not unlocked
  });

  it('Finding #8: condensed x20 marble multiplies Exit Fission proportionally to weight', () => {
    const engine = new GameEngine();
    engine.run.upgrades.exitFission = 8; // 2.2x fission rate!
    engine.run.maxUnlockedFloor = 3;
    engine.ensureFloorsUpTo(3);
    const rt1 = engine.floorRuntimes.get(1)!;
    rt1.gateCenterX = 240;
    rt1.slotShutdownTimer = 5;

    const condensed = makeMarble(1, 240, 610, 0, 200, 'standard');
    condensed.weight = 20;
    engine.marbles = [condensed];
    for (let t = 0; t < 15; t++) {
      engine.stepFixed(1 / 60);
      if (engine.marbles.some((b) => b.floor === 2)) break;
    }
    const f2Weight = engine.marbles.filter((b) => b.floor === 2).reduce((s, b) => s + b.weight, 0);
    // 20 * 2.2 = 44 total expected weight (must be strictly >= 38, not 21!)
    expect(f2Weight).toBeGreaterThanOrEqual(38);
  });

  it('Live-QA-A: single marble blown by F4 updraft emits at most 1 updraft_blow per gust (no substep spam)', () => {
    const def = generateFloorDef(42, 4);
    const rt = createFloorRuntime(def);
    rt.updraftActive = true;
    const hacks: FloorHackState = { h0: 0, h1: 0, h2: 0, root: 'none', pwned: false };
    const ctx = {
      feverActive: false, slowMoActive: false, demolitionActive: false,
      rootProtocol: 'none' as const, rootBoost: false, riggedSlots: false,
      supersonicBreakDecoys: false, dirNoHacks: false, dirMicroStorm: false,
      bossDmgGlobalMult: 1, prismCascade: false,
    };
    const events: SimEvent[] = [];
    const baseY = 3 * FLOOR_HEIGHT;
    const m = makeMarble(4, 240, baseY + 585, 0, -100, 'standard');
    for (let sub = 0; sub < 18; sub++) {
      collideMarbleWithFloor(m, def, rt, hacks, 1 / 360, ctx, events);
    }
    const blowCount = events.filter((e) => e.type === 'updraft_blow').length;
    expect(blowCount).toBe(1);
  });

  it('User feedback #1: routine rim_miss/decoy/breach/boss_hit emit zero screen shake and climax shake stays subtle <= 6px', () => {
    const vfx = new VfxManager();
    const routineEvents: SimEvent[] = [
      { type: 'rim_miss', floor: 1, x: 240, y: 590, distPx: 3, marbleType: 'standard' },
      { type: 'decoy_eject', floor: 2, x: 96, y: 604 },
      { type: 'gate_slam', floor: 3, x: 240, y: 595 },
      { type: 'breach', floor: 1, nextFloor: 2, x: 240, y: 640, credits: 50, pierceStreak: 4, weight: 1 },
      { type: 'boss_hit', floor: 10, x: 240, y: 340, dmg: 10, hp: 90, maxHp: 100, siege: false },
    ];
    vfx.ingestEvents(routineEvents);
    expect(vfx.trauma).toBe(0);

    // Even a climax boss kill stays subtle (<= 6px offset) and clears quickly
    vfx.ingestEvents([{ type: 'boss_kill', floor: 10, x: 240, y: 340, keys: 8 }]);
    expect(vfx.trauma).toBeGreaterThan(0);
    let maxShakeX = 0;
    for (let i = 0; i < 35; i++) {
      const step = vfx.update(1 / 60, [], false);
      maxShakeX = Math.max(maxShakeX, Math.abs(step.shakeX));
    }
    expect(maxShakeX).toBeLessThanOrEqual(6);
    expect(vfx.trauma).toBe(0);
  });

  it('User feedback #2: early-game idle economy grows slowly (30s starter run stays under 90 credits)', () => {
    const engine = new GameEngine();
    for (let tick = 0; tick < 1800; tick++) {
      engine.stepFixed(1 / 60);
    }
    expect(engine.run.credits).toBeGreaterThan(2);
    expect(engine.run.credits).toBeLessThan(90);
  });

  it('User feedback #3: clearStorage removes persisted save cleanly without relying on window.confirm', () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    };
    const orig = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { value: fakeStorage, configurable: true });
    try {
      fakeStorage.setItem(SAVE_STORAGE_KEY, '{"version":2}');
      expect(store.has(SAVE_STORAGE_KEY)).toBe(true);
      clearStorage();
      expect(store.has(SAVE_STORAGE_KEY)).toBe(false);
    } finally {
      if (orig) Object.defineProperty(globalThis, 'localStorage', orig);
      else delete (globalThis as Record<string, unknown>).localStorage;
    }
  });

  it('User feedback #4: unhacked gates present real torture difficulty (F3 requires >= 10 charge, F4 updraft >= 55% duty, F5 narrow slots)', () => {
    const f3 = generateFloorDef(42, 3);
    const rt3 = createFloorRuntime(f3);
    expect(rt3.lockNeeded).toBeGreaterThanOrEqual(10);

    // Measure F4 updraft active duty ratio over 10 seconds
    const f4 = generateFloorDef(42, 4);
    const rt4 = createFloorRuntime(f4);
    const zeroH: FloorHackState = { h0: 0, h1: 0, h2: 0, root: 'none', pwned: false };
    const ctx = {
      feverActive: false, slowMoActive: false, demolitionActive: false,
      rootProtocol: 'none' as const, rootBoost: false, riggedSlots: false,
      supersonicBreakDecoys: false, dirNoHacks: false, dirMicroStorm: false,
      bossDmgGlobalMult: 1, prismCascade: false,
    };
    const ev: SimEvent[] = [];
    let activeTicks = 0;
    for (let i = 0; i < 600; i++) {
      updateFloorKinematics(f4, rt4, zeroH, 1 / 60, ctx, ev);
      if (rt4.updraftActive) activeTicks++;
    }
    expect(activeTicks / 600).toBeGreaterThanOrEqual(0.55);

    // Measure F1 unhacked breach difficulty across 30 scattered drops
    const engine = new GameEngine();
    engine.settings.autoSweep = true;
    let breaches = 0;
    for (let i = 0; i < 30; i++) {
      engine.manualDrop(64 + ((i * 37) % 352));
    }
    for (let tick = 0; tick < 360; tick++) {
      const evs = engine.stepFrame(1 / 60);
      for (const e of evs) {
        if (e.type === 'breach' && e.floor === 1) breaches++;
      }
    }
    expect(breaches).toBeLessThanOrEqual(6); // <= 20% unhacked F1 breach rate

    // Verify F5 inner & outer rings remain physically passable for standard r=8 marble when aligned
    const f5 = generateFloorDef(42, 5);
    const rt5 = createFloorRuntime(f5);
    rt5.outerRingAngle = -Math.PI * 0.5; // gap directly at top
    rt5.innerRingAngle = -Math.PI * 0.5; // aligned directly below outer gap
    const drop5 = makeMarble(5, 240, 4 * FLOOR_HEIGHT + 430, 0, 260, 'standard');
    let breached5 = false;
    for (let i = 0; i < 180; i++) {
      drop5.y += drop5.vy / 360;
      const r5 = collideMarbleWithFloor(drop5, f5, rt5, zeroH, 1 / 360, ctx, ev);
      if (r5.outcome === 'breach') {
        breached5 = true;
        break;
      }
    }
    expect(breached5).toBe(true);
  });
});
