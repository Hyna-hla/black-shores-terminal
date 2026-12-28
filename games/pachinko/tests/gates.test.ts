import { describe, it, expect } from 'vitest';
import { generateFloorDef } from '../src/sim/floorGen';
import {
  createFloorRuntime,
  updateFloorKinematics,
  collideMarbleWithFloor,
  getFloorTrueExitCenter,
} from '../src/sim/gates';
import type { FloorHackState, Marble, SimEvent } from '../src/sim/types';

const zeroHacks: FloorHackState = { h0: 0, h1: 0, h2: 0, root: 'none', pwned: false };
const baseCtx = {
  feverActive: false,
  slowMoActive: false,
  demolitionActive: false,
  rootProtocol: 'none' as const,
  rootBoost: false,
  riggedSlots: false,
  supersonicBreakDecoys: false,
  dirNoHacks: false,
  dirMicroStorm: false,
  bossDmgGlobalMult: 1,
  prismCascade: false,
};

function makeBall(floor: number, x: number, y: number, vx = 0, vy = 100, type: Marble['type'] = 'standard'): Marble {
  return {
    id: 1, type, x, y, vx, vy, r: 8, mass: 1, weight: 1, floor,
    ageOnFloor: 0, pierceStreak: 0, phaseUsedOnFloor: false, empBuffTimer: 0,
    rimDwellTimer: 0, rimDwellHoleX: 0, stuckCheckX: x, stuckCheckY: y,
    stuckTimer: 0, splitLineage: 0, supersonicHits: 0, isChosen: false,
    codename: '', nearMissFlagged: false, nearMissMinDist: 999, lastHitByMarbleId: 0,
  };
}

describe('gate kinematics and floor collision behaviors', () => {
  it('F3 Charge Lock holds marbles in shallow V-tray while locked (even at 5 charge) and flushes once fully charged', () => {
    const def = generateFloorDef(42, 3);
    const rt = createFloorRuntime(def);
    const events: SimEvent[] = [];
    const baseY = 2 * 640;
    const m = makeBall(3, 240, baseY + 575, 0, 140);
    for (let i = 0; i < 60; i++) {
      m.vy += 780 / 360;
      m.y += m.vy / 360;
      const res = collideMarbleWithFloor(m, def, rt, zeroHacks, 1 / 360, baseCtx, events);
      expect(res.outcome).toBe('none');
    }
    expect(m.y).toBeLessThan(baseY + 610);

    // Partial charge (5 < 11) stays firmly locked
    rt.lockCharge = 5;
    updateFloorKinematics(def, rt, zeroHacks, 1 / 60, baseCtx, events);
    expect(rt.lockOpenTimer).toBe(0);

    // Full charge (11) opens the V-tray briefly for flush
    rt.lockCharge = rt.lockNeeded;
    updateFloorKinematics(def, rt, zeroHacks, 1 / 60, baseCtx, events);
    expect(rt.lockOpenTimer).toBeGreaterThan(0);
    const drop = makeBall(3, 240, baseY + 590, 0, 220);
    let breached = false;
    for (let i = 0; i < 90; i++) {
      drop.vy += 780 / 360;
      drop.y += drop.vy / 360;
      const res = collideMarbleWithFloor(drop, def, rt, zeroHacks, 1 / 360, baseCtx, events);
      if (res.outcome === 'breach') {
        breached = true;
        break;
      }
    }
    expect(breached).toBe(true);
  });

  it('CYBER FEVER flips F2 crimson decoys into upward bounce pads instead of gutter ejectors', () => {
    const def = generateFloorDef(42, 2);
    const rt = createFloorRuntime(def);
    const events: SimEvent[] = [];
    const trueExit = getFloorTrueExitCenter(def, rt);
    const decoyX = trueExit.x > 240 ? 96 : 384;
    const baseY = 1 * 640;
    const m = makeBall(2, decoyX, baseY + 598, 0, 120);
    const res = collideMarbleWithFloor(m, def, rt, zeroHacks, 1 / 60, { ...baseCtx, feverActive: true }, events);
    expect(res.outcome).toBe('none');
    expect(m.vy).toBeLessThan(-200);
  });

  it('Rogue Flippers whack approaching ball upward and stop swinging while EMP-stunned', () => {
    const def = generateFloorDef(42, 16);
    expect(def.gateType).toBe('rogue_flippers');
    const rt = createFloorRuntime(def);
    const events: SimEvent[] = [];
    const baseY = 15 * 640;
    const m = makeBall(16, 240, baseY + 545, 0, 150);
    collideMarbleWithFloor(m, def, rt, zeroHacks, 1 / 60, baseCtx, events);
    updateFloorKinematics(def, rt, zeroHacks, 1 / 60, baseCtx, events);
    expect(rt.flipperSwingTimer).toBeGreaterThan(0);

    rt.flipperSwingTimer = 0;
    rt.flipperCooldown = 0;
    rt.empStunTimer = 0.25;
    collideMarbleWithFloor(m, def, rt, zeroHacks, 1 / 60, baseCtx, events);
    expect(rt.flipperSwingTimer).toBe(0);
  });

  it('triggers 7-7-7 slot jackpot shutdown for 5s and detects Friendly Fire during Rim Dwell', () => {
    const def = generateFloorDef(42, 1);
    const rt = createFloorRuntime(def);
    rt.slotReels = ['7', '7', null];
    rt.forcedSlotSymbol = '7';
    const events: SimEvent[] = [];
    const sensor2 = def.slotSensors[2];
    const m = makeBall(1, sensor2.x, sensor2.y, 0, 80);
    collideMarbleWithFloor(m, def, rt, zeroHacks, 1 / 60, baseCtx, events);
    expect(rt.slotShutdownTimer).toBeGreaterThanOrEqual(4.9);
    expect(events.some((e) => e.type === 'slot_jackpot')).toBe(true);

    const dweller = makeBall(1, 240, 610, 120, -40);
    dweller.rimDwellTimer = 0.25;
    dweller.rimDwellHoleX = 200;
    dweller.lastHitByMarbleId = 99;
    const res = collideMarbleWithFloor(dweller, def, rt, zeroHacks, 1 / 60, baseCtx, events);
    expect(events.some((e) => e.type === 'friendly_fire')).toBe(true);
    expect(res.tiltGain).toBeGreaterThan(0);
  });

  it('allows damaging and shattering a F10 Boss Core to open the bottom exit', () => {
    const def = generateFloorDef(42, 10);
    expect(def.kind).toBe('boss');
    const rt = createFloorRuntime(def);
    rt.bossHp = 20;
    const events: SimEvent[] = [];
    const baseY = 9 * 640;
    const heavy = makeBall(10, 240, baseY + 345, 0, 180, 'heavy');
    heavy.weight = 10;
    heavy.pierceStreak = 3; // Siege Ram!
    const res = collideMarbleWithFloor(heavy, def, rt, zeroHacks, 1 / 60, baseCtx, events);
    expect(res.bossDmg).toBeGreaterThanOrEqual(20);
    expect(rt.bossDefeated).toBe(true);
    expect(events.some((e) => e.type === 'boss_kill')).toBe(true);
  });
});
