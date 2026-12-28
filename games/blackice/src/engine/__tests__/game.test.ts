import { describe, expect, it } from 'vitest';
import { GameEngine, createInitialState } from '../game';

describe('Cyber Zhajinhua game engine', () => {
  it('scores overclock crits on both forward and reverse sweeps of the reactor needle', () => {
    const engine = new GameEngine(createInitialState(42));
    engine.state.reactorPhase = 0.5;
    const hit1 = engine.clickOverclock();
    expect(hit1.crit).toBe(true);

    // Reverse sweep 1.5 also maps to needle = 0.5!
    engine.state.reactorPhase = 1.5;
    const hit2 = engine.clickOverclock();
    expect(hit2.crit).toBe(true);

    engine.state.reactorPhase = 0.05;
    const miss = engine.clickOverclock();
    expect(miss.crit).toBe(false);
  });

  it('runs a full blind hand with half-cost call, hacks, and payout calculation', () => {
    const engine = new GameEngine(createInitialState(1337));
    expect(engine.startHand()).toBe(true);
    expect(engine.state.round.phase).toBe('betting');
    expect(engine.state.round.playerPeeked).toBe(false);

    // Blind call costs 1x stake; after peek costs 2x stake
    const blindCall = engine.getCallCost();
    expect(blindCall).toBe(10);

    // Use X-Ray hack with starting 20 BW
    expect(engine.useHack('xray')).toBe(true);
    expect(engine.state.round.revealedAiIndices.length).toBe(1);

    // Peek doubles call cost
    expect(engine.peekCards()).toBe(true);
    expect(engine.getCallCost()).toBe(20);

    // Force showdown settles the round cleanly
    expect(engine.playerShowdown()).toBe(true);
    expect(engine.state.round.phase).toBe('settled');
    expect(engine.state.round.outcome).not.toBeNull();
    expect(engine.state.stats.totalHands).toBe(1);
  });

  it('unlocks ghost tables, earns passive credits over dt, and computes offline earnings', () => {
    const engine = new GameEngine(createInitialState(99));
    engine.state.credits = 1000;
    expect(engine.buyOrUpgradeGhost(0)).toBe(true);
    expect(engine.state.ghostTables[0].unlocked).toBe(true);

    const beforeHands = engine.state.ghostTables[0].handsPlayed;
    for (let i = 0; i < 10; i++) {
      engine.tick(1.0);
    }
    expect(engine.state.ghostTables[0].handsPlayed).toBeGreaterThan(beforeHands);

    // Simulate 10 minutes offline
    const beforeOffline = engine.state.credits;
    const now = engine.state.lastSavedAt + 600_000;
    const rep = engine.applyOfflineProgress(now);
    expect(rep).not.toBeNull();
    expect(rep!.credits).toBeGreaterThan(0);
    expect(engine.state.credits).toBeGreaterThan(beforeOffline);
  });

  it('performs deck surgery and ascension reset while keeping permanent meta-upgrades', () => {
    const engine = new GameEngine(createInitialState(2026));
    engine.state.dataShards = 500;
    const initLen = engine.state.deck.length;
    const firstUid = engine.state.deck[0].uid;

    expect(engine.surgeryPurgeCard(firstUid)).toBe(true);
    expect(engine.state.deck.length).toBe(initLen - 1);

    const secondUid = engine.state.deck[0].uid;
    expect(engine.surgeryGoldCard(secondUid)).toBe(true);
    expect(engine.state.deck[0].mod).toBe('gold');

    // Simulate enough run credits to Ascend
    engine.state.stats.runCreditsEarned = 250_000;
    const pending = engine.getPendingBlackIce();
    expect(pending).toBeGreaterThanOrEqual(2);

    expect(engine.ascend()).toBe(true);
    expect(engine.state.blackIce).toBe(pending);
    expect(engine.state.stats.ascensions).toBe(1);
    expect(engine.buyAscensionUpgrade('asc_global')).toBe(true);
    expect(engine.getAscensionLevel('asc_global')).toBe(1);
  });
});
