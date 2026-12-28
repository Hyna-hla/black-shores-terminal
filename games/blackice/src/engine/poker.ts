import type { DeckCard, HandEval, HandTier, Rank, Suit } from '../types';
import { rankLabel } from './format';

export const ALL_SUITS: readonly Suit[] = ['S', 'H', 'C', 'D'] as const;
export const ALL_RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const;

export const TIER_POWER: Record<HandTier, number> = {
  high: 0,
  pair: 1,
  straight: 2,
  flush: 3,
  straight_flush: 4,
  leopard: 5,
};

export function createStandardDeck(startUid = 1): { deck: DeckCard[]; nextUid: number } {
  const deck: DeckCard[] = [];
  let uid = startUid;
  for (const suit of ALL_SUITS) {
    for (const rank of ALL_RANKS) {
      deck.push({
        uid: `c${uid++}`,
        rank,
        suit,
        mod: 'none',
      });
    }
  }
  return { deck, nextUid: uid };
}

interface ConcreteCard {
  rank: Rank;
  suit: Suit;
}

/**
 * Evaluates 3 concrete (non-wild) Zhajinhua cards.
 * Straight order: A-K-Q (14) > K-Q-J (13) > ... > 4-3-2 (4) > 3-2-A (3).
 * Special 2-3-5 offsuit is flagged as `is235 = true` (beats Leopard only).
 */
function evalConcreteThree(
  cards: readonly [ConcreteCard, ConcreteCard, ConcreteCard],
  goldCount: number,
  quantumCount: number,
): HandEval {
  const ranks = [cards[0].rank, cards[1].rank, cards[2].rank].sort((a, b) => b - a);
  const [r0, r1, r2] = ranks;
  const allSameSuit = cards[0].suit === cards[1].suit && cards[1].suit === cards[2].suit;
  const allDiffSuit =
    cards[0].suit !== cards[1].suit &&
    cards[1].suit !== cards[2].suit &&
    cards[0].suit !== cards[2].suit;

  // Check Straight: normal consecutive OR A-3-2 wheel (lowest straight = 3)
  let isStraight = false;
  let straightHigh = 0;
  if (r0 === r1 + 1 && r1 === r2 + 1) {
    isStraight = true;
    straightHigh = r0;
  } else if (r0 === 14 && r1 === 3 && r2 === 2) {
    isStraight = true;
    straightHigh = 3; // A-2-3 is the smallest straight in standard Zhajinhua
  }

  // 1. Leopard (Three of a kind)
  if (r0 === r1 && r1 === r2) {
    const rl = rankLabel(r0 as Rank);
    return {
      tier: 'leopard',
      tierPower: 5,
      tiebreakers: [r0],
      is235: false,
      isSuitedLeopard: allSameSuit,
      goldCount,
      quantumCount,
      label: allSameSuit ? `同花豹子 ${rl}${rl}${rl}` : `豹子 ${rl}${rl}${rl}`,
      shortLabel: allSameSuit ? `同花豹${rl}` : `豹子${rl}`,
    };
  }

  // 2. Straight Flush
  if (allSameSuit && isStraight) {
    const highLbl = straightHigh === 3 ? '3-2-A' : `${rankLabel(r0 as Rank)}高`;
    return {
      tier: 'straight_flush',
      tierPower: 4,
      tiebreakers: [straightHigh],
      is235: false,
      isSuitedLeopard: false,
      goldCount,
      quantumCount,
      label: `顺金 (${highLbl})`,
      shortLabel: `顺金`,
    };
  }

  // 3. Flush (Jin Hua)
  if (allSameSuit) {
    return {
      tier: 'flush',
      tierPower: 3,
      tiebreakers: [r0, r1, r2],
      is235: false,
      isSuitedLeopard: false,
      goldCount,
      quantumCount,
      label: `金花 (${rankLabel(r0 as Rank)}高)`,
      shortLabel: `金花`,
    };
  }

  // 4. Straight
  if (isStraight) {
    const highLbl = straightHigh === 3 ? '3-2-A' : `${rankLabel(r0 as Rank)}高`;
    return {
      tier: 'straight',
      tierPower: 2,
      tiebreakers: [straightHigh],
      is235: false,
      isSuitedLeopard: false,
      goldCount,
      quantumCount,
      label: `顺子 (${highLbl})`,
      shortLabel: `顺子`,
    };
  }

  // 5. Pair
  if (r0 === r1 || r1 === r2) {
    const pairRank = r1;
    const kicker = r0 === r1 ? r2 : r0;
    return {
      tier: 'pair',
      tierPower: 1,
      tiebreakers: [pairRank, kicker],
      is235: false,
      isSuitedLeopard: false,
      goldCount,
      quantumCount,
      label: `对${rankLabel(pairRank as Rank)} (带${rankLabel(kicker as Rank)})`,
      shortLabel: `对${rankLabel(pairRank as Rank)}`,
    };
  }

  // 6. High Card (and check 2-3-5 offsuit!)
  const is235 = r0 === 5 && r1 === 3 && r2 === 2 && allDiffSuit;
  return {
    tier: 'high',
    tierPower: 0,
    tiebreakers: [r0, r1, r2],
    is235,
    isSuitedLeopard: false,
    goldCount,
    quantumCount,
    label: is235 ? '235 反杀协议 (散牌)' : `散牌 ${rankLabel(r0 as Rank)}高`,
    shortLabel: is235 ? '235杀手' : `散牌${rankLabel(r0 as Rank)}`,
  };
}

function compareStandardEvals(a: HandEval, b: HandEval): number {
  if (a.tierPower !== b.tierPower) {
    return a.tierPower > b.tierPower ? 1 : -1;
  }
  const len = Math.max(a.tiebreakers.length, b.tiebreakers.length);
  for (let i = 0; i < len; i++) {
    const av = a.tiebreakers[i] ?? 0;
    const bv = b.tiebreakers[i] ?? 0;
    if (av !== bv) return av > bv ? 1 : -1;
  }
  // Suited cyber-leopard beats normal leopard of same rank
  if (a.isSuitedLeopard !== b.isSuitedLeopard) {
    return a.isSuitedLeopard ? 1 : -1;
  }
  return 0;
}

/**
 * Evaluates a 3-card hand, automatically optimizing any `quantum` wild cards.
 */
export function evaluateHand(cards: readonly DeckCard[]): HandEval {
  if (cards.length !== 3) {
    throw new Error(`Zhajinhua requires exactly 3 cards, received ${cards.length}`);
  }
  const goldCount = cards.filter((c) => c.mod === 'gold').length;
  const wilds = cards.filter((c) => c.mod === 'quantum');
  const normals = cards.filter((c) => c.mod !== 'quantum');
  const quantumCount = wilds.length;

  if (quantumCount === 0) {
    return evalConcreteThree(
      [
        { rank: cards[0].rank, suit: cards[0].suit },
        { rank: cards[1].rank, suit: cards[1].suit },
        { rank: cards[2].rank, suit: cards[2].suit },
      ],
      goldCount,
      0,
    );
  }

  if (quantumCount === 3) {
    return evalConcreteThree(
      [
        { rank: 14, suit: 'S' },
        { rank: 14, suit: 'S' },
        { rank: 14, suit: 'S' },
      ],
      goldCount,
      3,
    );
  }

  if (quantumCount === 2) {
    // 2 wilds + 1 fixed card -> Suited Leopard of that card's rank!
    const base = normals[0];
    return evalConcreteThree(
      [
        { rank: base.rank, suit: base.suit },
        { rank: base.rank, suit: base.suit },
        { rank: base.rank, suit: base.suit },
      ],
      goldCount,
      2,
    );
  }

  // Exactly 1 quantum wild + 2 concrete cards: brute-force 52 substitutions (super fast)
  const c0: ConcreteCard = { rank: normals[0].rank, suit: normals[0].suit };
  const c1: ConcreteCard = { rank: normals[1].rank, suit: normals[1].suit };
  let best: HandEval | null = null;
  for (const suit of ALL_SUITS) {
    for (const rank of ALL_RANKS) {
      const candidate = evalConcreteThree([c0, c1, { rank, suit }], goldCount, 1);
      if (!best || compareStandardEvals(candidate, best) > 0) {
        best = candidate;
      }
    }
  }
  return best!;
}

export interface CompareResult {
  /** 1 if player wins, -1 if AI wins, 0 if exact tie */
  result: 1 | -1 | 0;
  killer235Triggered: boolean;
}

/**
 * Compares Player hand vs AI hand including classic 2-3-5 beats Leopard rule.
 */
export function compareHands(player: HandEval, ai: HandEval): CompareResult {
  if (player.is235 && ai.tier === 'leopard') {
    return { result: 1, killer235Triggered: true };
  }
  if (ai.is235 && player.tier === 'leopard') {
    return { result: -1, killer235Triggered: true };
  }
  const cmp = compareStandardEvals(player, ai);
  return {
    result: cmp > 0 ? 1 : cmp < 0 ? -1 : 0,
    killer235Triggered: false,
  };
}

/**
 * Normalized strength score [0..1] used by AI decision making & tell generation.
 */
export function handStrengthScore(ev: HandEval): number {
  switch (ev.tier) {
    case 'leopard':
      return 0.96 + (ev.tiebreakers[0] / 14) * 0.04;
    case 'straight_flush':
      return 0.89 + (ev.tiebreakers[0] / 14) * 0.06;
    case 'flush':
      return 0.74 + (ev.tiebreakers[0] / 14) * 0.14;
    case 'straight':
      return 0.62 + (ev.tiebreakers[0] / 14) * 0.11;
    case 'pair':
      return 0.34 + ((ev.tiebreakers[0] - 2) / 12) * 0.25;
    case 'high':
      if (ev.is235) return 0.18;
      return 0.05 + ((ev.tiebreakers[0] - 5) / 9) * 0.24;
  }
}

export interface DeckOdds {
  leopard: number;
  straightFlush: number;
  flush: number;
  straight: number;
  pair: number;
  high: number;
  killer235: number;
}

// Count physical triples exactly. A single wild can always pair the higher card,
// complete any two-card straight draw or make a flush. Two wilds guarantee trips.
export function computeDeckOdds(deck: readonly DeckCard[]): DeckOdds {
  const odds = { leopard:0, straightFlush:0, flush:0, straight:0, pair:0, high:0, killer235:0 };
  const plain = deck.filter(c=>c.mod!=='quantum');
  const n = plain.length, w = deck.length-n;
  const total = deck.length*(deck.length-1)*(deck.length-2)/6;
  if (!total) return odds;
  odds.leopard = w*(w-1)/2*n + w*(w-1)*(w-2)/6;
  for (let i=0;i<n;i++) {
    const a = plain[i];
    for (let j=i+1;j<n;j++) {
      const b = plain[j];
      const same = a.suit===b.suit;
      const gap = Math.abs(a.rank-b.rank);
      if (!gap) odds.leopard+=w;
      else if (gap<=2 || gap>=11 && Math.max(a.rank,b.rank)===14) odds[same?'straightFlush':'straight']+=w;
      else odds[same?'flush':'pair']+=w;
      for (let k=j+1;k<n;k++) {
        const c=plain[k];
        const hi = Math.max(a.rank,b.rank,c.rank), lo = Math.min(a.rank,b.rank,c.rank);
        const mid = a.rank+b.rank+c.rank-hi-lo;
        const flush = same && b.suit===c.suit;
        const pair = mid===lo || mid===hi;
        const straight = !pair && (hi-lo===2 || hi===14 && mid===3 && lo===2);
        if (hi===lo) odds.leopard++;
        else if (straight) odds[flush?'straightFlush':'straight']++;
        else if (flush) odds.flush++;
        else if (pair) odds.pair++;
        else {
          odds.high++;
          if (hi===5 && mid===3 && lo===2 && !same && a.suit!==c.suit && b.suit!==c.suit) odds.killer235++;
        }
      }
    }
  }
  for (const key of Object.keys(odds) as (keyof DeckOdds)[]) odds[key]/=total;
  return odds;
}
