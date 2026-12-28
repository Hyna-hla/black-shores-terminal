import { describe, expect, it } from 'vitest';
import type { DeckCard, Rank, Suit } from '../../types';
import { compareHands, computeDeckOdds, createStandardDeck, evaluateHand } from '../poker';

function card(rank: Rank, suit: Suit, mod: DeckCard['mod'] = 'none', uid = `${rank}${suit}`): DeckCard {
  return { uid, rank, suit, mod };
}

describe('Zhajinhua poker evaluator', () => {
  it('ranks all 6 core tiers strictly in order', () => {
    const leopard = evaluateHand([card(2, 'S'), card(2, 'H'), card(2, 'D')]);
    const sf = evaluateHand([card(14, 'S'), card(13, 'S'), card(12, 'S')]);
    const flush = evaluateHand([card(14, 'H'), card(10, 'H'), card(3, 'H')]);
    const straight = evaluateHand([card(14, 'S'), card(13, 'H'), card(12, 'D')]);
    const pair = evaluateHand([card(14, 'S'), card(14, 'H'), card(2, 'C')]);
    const high = evaluateHand([card(14, 'S'), card(13, 'H'), card(9, 'C')]);

    expect(leopard.tier).toBe('leopard');
    expect(sf.tier).toBe('straight_flush');
    expect(flush.tier).toBe('flush');
    expect(straight.tier).toBe('straight');
    expect(pair.tier).toBe('pair');
    expect(high.tier).toBe('high');

    expect(compareHands(leopard, sf).result).toBe(1);
    expect(compareHands(sf, flush).result).toBe(1);
    expect(compareHands(flush, straight).result).toBe(1);
    expect(compareHands(straight, pair).result).toBe(1);
    expect(compareHands(pair, high).result).toBe(1);
  });

  it('orders A-K-Q > 4-3-2 > 3-2-A for straights and straight flushes', () => {
    const akq = evaluateHand([card(14, 'S'), card(13, 'H'), card(12, 'D')]);
    const s432 = evaluateHand([card(4, 'S'), card(3, 'H'), card(2, 'D')]);
    const s32a = evaluateHand([card(3, 'S'), card(2, 'H'), card(14, 'D')]);

    expect(akq.tier).toBe('straight');
    expect(s432.tier).toBe('straight');
    expect(s32a.tier).toBe('straight');
    expect(compareHands(akq, s432).result).toBe(1);
    expect(compareHands(s432, s32a).result).toBe(1);
  });

  it('enforces classic 2-3-5 offsuit beats Leopard ONLY', () => {
    const k235 = evaluateHand([card(2, 'S'), card(3, 'H'), card(5, 'D')]);
    const aaa = evaluateHand([card(14, 'S'), card(14, 'H'), card(14, 'C')]);
    const pair2 = evaluateHand([card(2, 'S'), card(2, 'H'), card(4, 'C')]);
    const suited235 = evaluateHand([card(2, 'S'), card(3, 'S'), card(5, 'S')]);

    expect(k235.is235).toBe(true);
    expect(suited235.is235).toBe(false);
    expect(suited235.tier).toBe('flush');

    const vsLeopard = compareHands(k235, aaa);
    expect(vsLeopard.result).toBe(1);
    expect(vsLeopard.killer235Triggered).toBe(true);

    const vsPair = compareHands(k235, pair2);
    expect(vsPair.result).toBe(-1);
    expect(vsPair.killer235Triggered).toBe(false);
  });

  it('optimizes Quantum Wild cards to highest possible Zhajinhua hand', () => {
    const pairPlusWild = evaluateHand([card(14, 'S'), card(14, 'H'), card(3, 'C', 'quantum')]);
    expect(pairPlusWild.tier).toBe('leopard');
    expect(pairPlusWild.tiebreakers[0]).toBe(14);

    const sfDrawPlusWild = evaluateHand([card(13, 'S'), card(12, 'S'), card(4, 'D', 'quantum')]);
    expect(sfDrawPlusWild.tier).toBe('straight_flush');
    expect(sfDrawPlusWild.tiebreakers[0]).toBe(14); // becomes A-K-Q straight flush

    const twoWilds = evaluateHand([card(9, 'H'), card(2, 'C', 'quantum'), card(5, 'D', 'quantum')]);
    expect(twoWilds.tier).toBe('leopard');
    expect(twoWilds.isSuitedLeopard).toBe(true);
    expect(twoWilds.tiebreakers[0]).toBe(9);
  });

  it('computes sensible deck probabilities and shows odds rising after purging', () => {
    const { deck } = createStandardDeck(1);
    const stdOdds = computeDeckOdds(deck);
    expect(stdOdds.flush).toBeGreaterThan(0.03);
    expect(stdOdds.pair).toBeGreaterThan(0.12);

    // Slim deck of only Aces and Kings -> dramatically higher leopard/pair odds!
    const slim = deck.filter((c) => c.rank >= 12);
    const slimOdds = computeDeckOdds(slim);
    expect(slimOdds.leopard).toBeGreaterThan(stdOdds.leopard * 4);
  });
});
