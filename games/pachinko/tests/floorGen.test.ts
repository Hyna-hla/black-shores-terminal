import { describe, it, expect } from 'vitest';
import { generateFloorDef, isBossFloor } from '../src/sim/floorGen';
import { MIN_EXIT_GAP } from '../src/sim/constants';
import type { GateType } from '../src/sim/types';

describe('deterministic procedural floor generator', () => {
  it('generates exact F1-F5 tutorial gauntlet in fixed order', () => {
    const expected: GateType[] = ['slide_gate', 'vortex_holes', 'charge_lock', 'updraft_funnel', 'rotating_rings'];
    expected.forEach((gate, i) => {
      const f = generateFloorDef(42, i + 1);
      expect(f.kind).toBe('normal');
      expect(f.gateType).toBe(gate);
      expect(f.slotSensors).toHaveLength(3);
    });
  });

  it('enforces determinism, Boss every 10th, no consecutive gate repeat, Anomaly never overwrites Boss, and minGap >= 36 across F1..F120', () => {
    let prevGate: GateType | undefined;
    let vaultCount = 0;
    let zeroGCount = 0;
    const seenLateGates = new Set<GateType>();

    for (let k = 1; k <= 120; k++) {
      const a = generateFloorDef(9001, k, prevGate, null);
      const b = generateFloorDef(9001, k, prevGate, null);
      expect(a).toEqual(b);

      if (k % 10 === 0) {
        expect(a.kind).toBe('boss');
        expect(a.bossMaxHp).toBeGreaterThan(0);
      } else if (a.kind === 'vault') {
        vaultCount++;
        expect(k).toBeGreaterThanOrEqual(12);
      } else if (a.kind === 'zero_g') {
        zeroGCount++;
        expect(k).toBeGreaterThanOrEqual(12);
      } else {
        expect(a.kind).toBe('normal');
        if (prevGate) expect(a.gateType).not.toBe(prevGate);
        expect(a.baseGapWidth).toBeGreaterThanOrEqual(MIN_EXIT_GAP);
        prevGate = a.gateType;
        if (k >= 21) seenLateGates.add(a.gateType);
      }
    }

    expect(vaultCount).toBeGreaterThan(0);
    expect(zeroGCount).toBeGreaterThan(0);
    expect(seenLateGates.has('cyber_seesaw')).toBe(true);
    expect(seenLateGates.has('rogue_flippers')).toBe(true);
    expect(seenLateGates.has('rhythm_stargate')).toBe(true);
  });

  it('spawns Boss floors every 5th floor with 1.4x HP under DIR-03 (boss_gauntlet)', () => {
    expect(isBossFloor(5, 'boss_gauntlet')).toBe(true);
    expect(isBossFloor(10, 'boss_gauntlet')).toBe(true);
    const normalF10 = generateFloorDef(42, 10, undefined, null);
    const dirF10 = generateFloorDef(42, 10, undefined, 'boss_gauntlet');
    expect(dirF10.bossMaxHp).toBeCloseTo(normalF10.bossMaxHp * 1.4, 0);
  });
});
