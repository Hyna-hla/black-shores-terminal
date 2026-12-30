import { describe, it, expect } from 'vitest';
import { deserializeSave, serializeSave,createDefaultTelemetry } from '../src/sim/save';
import { createInitialMetaState, createInitialRunState } from '../src/sim/economy';

describe('save serialization and corruption resilience', () => {
  it('roundtrips valid save data intact', () => {
    const meta = createInitialMetaState(777);
    meta.coreKeys = 42;
    const run = createInitialRunState(meta, null);
    run.credits = 12345.5;
    const raw = serializeSave({
      version: 2,
      lastActiveAt: 1700000000000,
      smoothedCps: 88.5,
      run,
      meta,
      telemetry: {
        ...createDefaultTelemetry(),
        nearMisses: 10,
        friendlyFires: 2,
        decoySwallows: 3,
        updraftBlows: 4,
        gateSlams: 5,
        totalMarblesDropped: 50,
        hallOfFame: [],
      },
      settings: {
        maxActiveMarbles: 160,
        muted: false,
        volume: 0.7,
        cameraMode: 'focus',
        autoFever: false,
        autoSweep: true,
      },
    });
    const parsed = deserializeSave(raw);
    expect(parsed.meta.coreKeys).toBe(42);
    expect(parsed.run.credits).toBe(12345.5);
    expect(parsed.telemetry.friendlyFires).toBe(2);
  });

  it('recovers safely from corrupt JSON, NaN, Infinity, and out-of-range settings', () => {
    expect(() => deserializeSave('{broken json')).not.toThrow();
    const adversarial = JSON.stringify({
      version: 2,
      smoothedCps: 'NaN',
      run: { credits: -999, maxUnlockedFloor: -5, magazine: ['bogus'] },
      meta: { coreKeys: Infinity, worldSeed: null },
      settings: { maxActiveMarbles: 99999, volume: -2, cameraMode: 'invalid' },
    });
    const safe = deserializeSave(adversarial);
    expect(Number.isFinite(safe.run.credits)).toBe(true);
    expect(safe.run.credits).toBeGreaterThanOrEqual(0);
    expect(safe.run.maxUnlockedFloor).toBeGreaterThanOrEqual(2);
    expect(safe.meta.coreKeys).toBe(0);
    expect(safe.settings.maxActiveMarbles).toBe(240);
    expect(safe.settings.volume).toBe(0);
    expect(safe.settings.cameraMode).toBe('focus');
  });
});
