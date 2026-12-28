import { describe, it, expect } from 'vitest';
import { createRng, hashFloorSeed } from '../src/sim/prng';
import { NEURAL_NODES, CHIP_DEFS, DIRECTIVE_DEFS, SHAFT_WIDTH, FLOOR_HEIGHT, MIN_EXIT_GAP } from '../src/sim/constants';

describe('prng and constants', () => {
  it('produces identical sequences for the same seed and distinct floor hashes', () => {
    const a = createRng(hashFloorSeed(1337, 7));
    const b = createRng(hashFloorSeed(1337, 7));
    const c = createRng(hashFloorSeed(1337, 8));
    const seqA = [a(), a(), a(), a()];
    const seqB = [b(), b(), b(), b()];
    const seqC = [c(), c(), c(), c()];
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('pins spec constants and meta catalogs', () => {
    expect(SHAFT_WIDTH).toBe(480);
    expect(FLOOR_HEIGHT).toBe(640);
    expect(MIN_EXIT_GAP).toBe(36);
    expect(NEURAL_NODES).toHaveLength(24);
    expect(CHIP_DEFS).toHaveLength(6);
    expect(DIRECTIVE_DEFS).toHaveLength(3);
    const ids = new Set(NEURAL_NODES.map((n) => n.id));
    expect(ids.size).toBe(24);
  });
});
