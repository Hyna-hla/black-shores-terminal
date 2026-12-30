import { pier,storage } from '../../../pier';
import {
  ACHIEVEMENTS,
  ASCENSION_UPGRADES,
  BASE_TIER_MULTS,
  CYBER_UPGRADES,
  GHOST_TABLES,
  HACKS,
  VENUES,
} from '../data/content';
import type {
  AIPersonality,
  BiometricTell,
  DeckCard,
  FeedbackEvent,
  GameState,
  HandEval,
  PayoutBreakdownItem,
  Rank,
  RoundState,
  Suit,
  VenueDef,
} from '../types';
import { formatNum, handTierName, rankLabel, suitSymbol } from './format';
import {
  ALL_RANKS,
  ALL_SUITS,
  compareHands,
  createStandardDeck,
  evaluateHand,
  handStrengthScore,
} from './poker';
import { SeededRng } from './rng';

import { finishTrialHand, has, impact, newTrial, TACTICS, TRIAL_HP } from './trial';
import { hydrate } from './save';
import { addPages, BACKS } from './album';
import { armorLimit, damageAfterArmor, practice } from './mastery';

export const SAVE_VERSION = 2;
export const TRIAL_KEY = 'cyber_zjh_trial_v2';
export const SAVE_KEY = 'cyber_zhajinhua_save_v1';

export type FeedbackListener = (ev: FeedbackEvent) => void;

function createEmptyRound(): RoundState {
  return {
    phase: 'idle',
    roundNum: 0,
    pot: 0,
    currentStake: 10,
    playerInvested: 0,
    aiInvested: 0,
    playerCards: [],
    aiCards: [],
    playerPeeked: false,
    aiPeeked: false,
    revealedAiIndices: [],
    tellDecoded: false,
    jammerActive: false,
    swapUsedCount: 0,
    injectUsed: false,
    precision: false, manual: true, discarded: [], hacks: 0, raised: false, countered: false,
    aiLastAction: '等你入座',
    aiEmotion: 'calm',
    tell: {
      bpm: 72,
      stress: 12,
      pupilDelta: 0,
      signalText: '生物体征平稳 · 待机',
      intentHint: 'calm',
    },
    outcome: null,
  };
}

export function createInitialState(seed?: number): GameState {
  const actualSeed = seed ?? ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
  const rng = new SeededRng(actualSeed);
  const { deck, nextUid } = createStandardDeck(1);

  return {
    version: SAVE_VERSION,
    seed: actualSeed,
    rngState: rng.state,
    lastSavedAt: Date.now(),
    credits: 240,
    mastery: 0, technique: [0,0],
    album: [], cardBack: 0, lastManualLoss: false,
    trial: null, history: [], lockpick:null, stamps: 0, boostHands: 0, contractChoice: 0, workshopOpen: false, winsByVenue: VENUES.map(() => 0),
    bandwidth: 20,
    maxBandwidth: 60,
    dataShards: 0,
    blackIce: 0,
    totalBlackIceEarned: 0,
    debtRemainingWins: 0,
    currentVenue: 0,
    highestUnlockedVenue: 0,
    bossRemaining: VENUES.map((v) => v.bossBankroll),
    venuesCleared: VENUES.map(() => false),
    streak: 0,
    feverGauge: 0,
    feverTimeLeft: 0,
    feverLevel: 0,
    reactorPhase: 0.25,
    reactorHeat: 0,
    reactorCombo: 0,
    upgrades: {},
    ascensionUpgrades: {},
    achievements: [],
    deck,
    nextCardUid: nextUid,
    round: createEmptyRound(),
    ghostTables: GHOST_TABLES.map(() => ({
      unlocked: false,
      level: 0,
      accumulator: 0,
      lastHandLabel: '离线',
      lastCards: '--',
      lastWon: false,
      lastPayout: 0,
      handsPlayed: 0,
      recentCps: 0,
    })),
    activeTab: 'cyberware',
    settings: {
      muted: false,
      volume: 0.55,
      reduceMotion: false,
      shakeStrength: 0.38,
      reduceFlash: false,
      autoDeal: false,
      autoPlayMode: 'off',
    },
    stats: {
      totalHands: 0,
      totalWins: 0,
      totalLosses: 0,
      totalFolds: 0,
      blindWins: 0,
      maxStreak: 0,
      bestSingleWin: 0,
      lifetimeCredits: 0,
      runCreditsEarned: 0,
      leopardsHit: 0,
      straightFlushesHit: 0,
      flushesHit: 0,
      killer235Wins: 0,
      hacksUsed: 0,
      overclockClicks: 0,
      overclockCrits: 0,
      ascensions: 0,
      bossesClearedCount: 0,
      ghostHandsTotal: 0,
    },
    logs: [
      {
        id: 1,
        time: formatClock(),
        text: '铁锈巷开桌。闷牌跟注半价，看牌后可挑一张换掉。',
        kind: 'system',
      },
    ],
    nextLogId: 2,
  };
}

function formatClock(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function drawTriple(deck: DeckCard[], rng: SeededRng) {
  const i = rng.int(0,deck.length-1);
  let j = rng.int(0,deck.length-2);
  if (j >= i) j++;
  let k = rng.int(0,deck.length-3);
  if (k >= Math.min(i,j)) k++;
  if (k >= Math.max(i,j)) k++;
  return [deck[i],deck[j],deck[k]];
}

export class GameEngine {
  state: GameState;
  rng: SeededRng;
  private listeners: Set<FeedbackListener> = new Set();
  autoPaused = false;
  storageIssue = '';
  sandbox = false;
  private autoTimer = 0;
  private saveCooldown = 0;

  constructor(initialState?: GameState) {
    this.state = initialState ?? createInitialState();
    this.rng = new SeededRng(this.state.rngState || this.state.seed);
    this.recomputeCaps();
  }

  onFeedback(fn: FeedbackListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(ev: FeedbackEvent): void {
    for (const fn of this.listeners) {
      fn(ev);
    }
  }

  private syncRng(): void {
    this.state.rngState = this.rng.state;
  }

  private pushLog(text: string, kind: GameState['logs'][number]['kind'] = 'system'): void {
    this.state.logs.push({
      id: this.state.nextLogId++,
      time: formatClock(),
      text,
      kind,
    });
    if (this.state.logs.length > 90) {
      this.state.logs.splice(0, this.state.logs.length - 90);
    }
  }

  // ===== GETTERS & FORMULAS =====

  chooseTactic(choice: number): boolean {
    if (this.state.round.phase === 'betting' || !TACTICS[choice]) return false;
    this.state.contractChoice = choice;
    this.markDirty();
    return true;
  }

  getBossMax(index = this.state.currentVenue): number {
    return this.state.trial ? TRIAL_HP[index] : Math.round(VENUES[index].bossBankroll * (1 + this.state.winsByVenue[index] * 0.35));
  }

  pickRelic(id: string) {
    const s = this.state, t = s.trial;
    if (!t || t.status !== 'draft' || !t.choices.includes(id)) return false;
    t.relics.push(id);
    if (id === 'ace') s.deck = s.deck.filter(c => ![4,6,7,8,9].includes(c.rank));
    if (id === 'prism') s.deck.filter(c => c.rank === 2).forEach(c => {c.mod = 'quantum'});
    s.currentVenue++;
    s.highestUnlockedVenue = s.currentVenue;
    s.credits = this.getVenue().ante * 30;
    s.bandwidth = Math.min(s.maxBandwidth,s.bandwidth + 18);
    t.stageHands = 0;
    t.status = 'playing';
    t.choices = [];
    s.round = createEmptyRound();
    this.emit({type:'buy'});
    this.saveToStorage();
    return true;
  }

  static challenge(seed: number, daily = false) {
    return new GameEngine(newTrial(createInitialState(seed),daily));
  }

  getVenue(index = this.state.currentVenue): VenueDef {
    return VENUES[Math.max(0, Math.min(VENUES.length - 1, index))];
  }

  getUpgradeLevel(id: string): number {
    return this.state.upgrades[id] ?? 0;
  }

  getAscensionLevel(id: string): number {
    return this.state.ascensionUpgrades[id] ?? 0;
  }

  getUpgradeCost(id: string): number {
    const def = CYBER_UPGRADES.find((u) => u.id === id);
    if (!def) return Infinity;
    const lvl = this.getUpgradeLevel(id);
    if (lvl >= def.maxLevel) return Infinity;
    return Math.floor(def.baseCost * Math.pow(def.costGrowth, lvl));
  }

  getAscensionCost(id: string): number {
    const def = ASCENSION_UPGRADES.find((u) => u.id === id);
    if (!def) return Infinity;
    const lvl = this.getAscensionLevel(id);
    if (lvl >= def.maxLevel) return Infinity;
    return Math.max(1, Math.floor(def.baseCost * Math.pow(def.costGrowth, lvl)));
  }

  getGhostUnlockCost(idx: number): number {
    return GHOST_TABLES[idx]?.baseCost ?? Infinity;
  }

  getGhostUpgradeCost(idx: number): number {
    const def = GHOST_TABLES[idx];
    const gt = this.state.ghostTables[idx];
    if (!def || !gt) return Infinity;
    return Math.floor(def.upgradeCostBase * Math.pow(def.upgradeCostGrowth, Math.max(0, gt.level - 1)));
  }

  getBwRegenPerSec(): number {
    const lvl = this.getUpgradeLevel('bw_capacitor');
    return this.state.trial ? 0 : 1.2 + lvl * 0.2;
  }

  recomputeCaps(): void {
    const lvl = this.getUpgradeLevel('bw_capacitor');
    this.state.maxBandwidth = 60 + lvl * 8;
    if (this.state.bandwidth > this.state.maxBandwidth) {
      this.state.bandwidth = this.state.maxBandwidth;
    }
  }

  getAchievementBonus(): number {
    let sum = 0;
    for (const id of this.state.achievements) {
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) sum += def.globalBonus;
    }
    return 1 + sum;
  }

  getTrophyMultiplier(): number {
    const trophyFactors = [0.08, 0.10, 0.12, 0.14, 0.16, 0.18];
    let mult = 1;
    for (let i = 0; i < this.state.venuesCleared.length; i++) {
      if (this.state.venuesCleared[i]) {
        mult += trophyFactors[i] ?? 0;
      }
    }
    return mult;
  }

  getGlobalCreditMultiplier(): number {
    const furnaceLvl = this.getUpgradeLevel('chip_furnace');
    const furnaceMilestone = Math.pow(1.06, Math.floor(furnaceLvl / 5));
    const furnaceMult = (1 + furnaceLvl * 0.06) * furnaceMilestone;

    const ascGlobal = 1 + 0.12 * this.getAscensionLevel('asc_global');
    const unspentBicMult = 1 + Math.log2(1 + this.state.blackIce) * 0.08;
    const achMult = this.getAchievementBonus();
    const trophyMult = this.getTrophyMultiplier();

    if (this.state.trial) return 1;
    return furnaceMult * ascGlobal * unspentBicMult * achMult * trophyMult;
  }

  getShardMultiplier(): number {
    const venue = this.getVenue();
    const harvester = 1 + this.getUpgradeLevel('shard_harvester') * 0.15;
    const ascShard = 1 + this.getAscensionLevel('asc_shards') * 0.2;
    const venueBonus = venue.id === 'blackice_bank' ? 2.2 : 1.0;
    return harvester * ascShard * venueBonus;
  }

  getHandTierMultiplier(ev: HandEval, killer235: boolean): number {
    const venue = this.getVenue();
    const sfLeoBoost = 1 + this.getUpgradeLevel('mult_sf_leopard') * 0.09;
    const singularityBoost = venue.id === 'singularity_core' ? 2.0 : 1.0;

    let mult = 1;
    if (killer235) {
      mult = BASE_TIER_MULTS.killer_235 * sfLeoBoost;
    } else {
      switch (ev.tier) {
        case 'high':
          mult = BASE_TIER_MULTS.high;
          break;
        case 'pair':
          mult = BASE_TIER_MULTS.pair + this.getUpgradeLevel('mult_pair') * 0.15;
          break;
        case 'straight':
          mult = BASE_TIER_MULTS.straight + this.getUpgradeLevel('mult_straight') * 0.28;
          break;
        case 'flush': {
          const base = BASE_TIER_MULTS.flush + this.getUpgradeLevel('mult_flush') * 0.45;
          mult = venue.id === 'neon_market' ? base * 1.5 : base;
          break;
        }
        case 'straight_flush': {
          const base = BASE_TIER_MULTS.straight_flush * sfLeoBoost;
          mult = venue.id === 'neon_market' ? base * 1.5 : base;
          break;
        }
        case 'leopard':
          mult = BASE_TIER_MULTS.leopard * sfLeoBoost * (ev.isSuitedLeopard ? 1.6 : 1.0);
          break;
      }
    }
    return mult * singularityBoost;
  }

  getBlindMultiplier(): number {
    const venue = this.getVenue();
    const nerveLvl = this.getUpgradeLevel('blind_nerve');
    const ascBlind = 1 + this.getAscensionLevel('asc_blind') * 0.1;
    return (1.45 + nerveLvl * 0.07 + venue.blindBonusExtra) * ascBlind;
  }

  getStreakMultiplier(): number {
    const shieldLvl = this.getUpgradeLevel('streak_shield');
    const perWin = 0.05 + shieldLvl * 0.01;
    const cap = this.getVenue().id === 'singularity_core' ? 999 : 8 + shieldLvl * 2;
    const effective = Math.min(this.state.streak, cap);
    return 1 + effective * perWin;
  }

  getFeverMultiplier(): number {
    if (this.state.feverTimeLeft <= 0 || this.state.feverLevel <= 0) return 1;
    const coreLvl = this.getUpgradeLevel('fever_core');
    const base = 1.5 + coreLvl * 0.08;
    const levelScale = 1 + (this.state.feverLevel - 1) * 0.5;
    return base * levelScale;
  }

  getFeverMaxLevel(): number {
    const asc = this.getAscensionLevel('asc_fever');
    const trophyBonus = this.state.venuesCleared[4] ? 1 : 0;
    return 1 + asc + trophyBonus;
  }

  getHackCost(hackId: (typeof HACKS)[number]['id']): number {
    const def = HACKS.find((h) => h.id === hackId);
    if (!def) return 999;
    const suiteLvl = this.getUpgradeLevel('hack_suite');
    const discount = Math.min(0.6, Math.max(0, (suiteLvl - 3) * 0.09));
    const audit = this.getVenue().personality === 'auditor';
    const traced = audit && this.state.round.hacks > 0;
    const base = hackId === 'swap' && has(this.state,'swap') ? 12 : def.baseBwCost;
    return Math.max(6, Math.round(base * (1 - discount) * (audit && !traced ? 0.75 : 1))) + (traced ? 12 : 0);
  }

  isHackUnlocked(hackId: (typeof HACKS)[number]['id']): boolean {
    const suiteLvl = this.getUpgradeLevel('hack_suite');
    if (hackId === 'xray' || hackId === 'tell') return true;
    if (hackId === 'swap') return suiteLvl >= 1;
    if (hackId === 'jammer') return suiteLvl >= 2;
    if (hackId === 'inject235') return suiteLvl >= 3;
    return false;
  }

  getDeckSurgeryDiscount(): number {
    return Math.max(0.3, 1 - this.getAscensionLevel('asc_shards') * 0.08);
  }

  getSurgeryCost(kind: 'purge' | 'gold' | 'suit' | 'clone' | 'quantum', suit: Suit = 'S'): number {
    const disc = this.getDeckSurgeryDiscount();
    const deckCount = this.state.deck.length;
    const goldCount = this.state.deck.filter((c) => c.mod === 'gold').length;
    const quantumCount = this.state.deck.filter((c) => c.mod === 'quantum').length;
    const removed = Math.max(0, 52 - deckCount);

    let raw = 10;
    switch (kind) {
      case 'purge':
        raw = Math.round(5 * Math.pow(1.14, removed));
        break;
      case 'suit':
        raw = 12 + Math.floor(this.state.deck.filter((c) => c.suit === suit).length - 13) * 2;
        raw = Math.max(10, raw);
        break;
      case 'gold':
        raw = Math.round(16 * Math.pow(1.22, goldCount));
        break;
      case 'clone':
        raw = Math.round(28 * Math.pow(1.18, Math.max(0, deckCount - 44)));
        break;
      case 'quantum':
        raw = Math.round(90 * Math.pow(1.75, quantumCount));
        break;
    }
    return Math.max(2, Math.round(raw * disc));
  }

  getPendingBlackIce(): number {
    if (this.state.stats.runCreditsEarned < 30000) return 0;
    const clearedCount = this.state.venuesCleared.filter(Boolean).length;
    const base = Math.pow(this.state.stats.runCreditsEarned / 30000, 1 / 3);
    const venueMult = 1 + clearedCount * 0.45;
    const bicUpgrade = 1 + this.getAscensionLevel('asc_bic') * 0.15;
    const blackIceTrophy = this.state.venuesCleared[3] ? 1.25 : 1.0;
    return Math.floor(base * venueMult * bicUpgrade * blackIceTrophy);
  }

  getTotalGhostCps(): number {
    return this.state.ghostTables.reduce((acc, g) => acc + (g.unlocked ? g.recentCps : 0), 0);
  }

  // ===== MANUAL OVERCLOCK REACTOR =====

  clickOverclock(originX?: number, originY?: number): { crit: boolean; bwGain: number; crGain: number } {
    if (this.state.trial || this.state.reactorHeat >= 85) return {crit:false,bwGain:0,crGain:0};
    // Sweet spot sits at [0.40, 0.60], wider with knuckles upgrade
    const knuckles = this.getUpgradeLevel('knuckles');
    const halfWindow = Math.min(0.22, 0.1 + knuckles * 0.005);
    const dist = Math.abs(this.getReactorNeedle() - 0.5);
    const crit = dist <= halfWindow;

    const venue = this.getVenue();
    const scale = 1 + knuckles * 0.16;

    if (crit) {
      this.state.reactorCombo = Math.min(12, this.state.reactorCombo + 1);
      this.state.stats.overclockCrits++;
    } else {
      this.state.reactorCombo = Math.max(0, this.state.reactorCombo - 2);
    }
    this.state.stats.overclockClicks++;

    const comboMult = 1 + this.state.reactorCombo * 0.2;
    const bwGain = Math.min(Math.ceil(this.state.maxBandwidth-this.state.bandwidth), Math.round((crit ? 9 : 3) * (1 + knuckles * 0.06)));
    // Recover up to the next hand's stake without a loan.
    const crGain = Math.max(
      1,
      Math.round(venue.ante * (crit ? 0.40 : 0.1) * scale * comboMult * Math.pow(this.getGlobalCreditMultiplier(), 0.35)),
    );

    this.state.bandwidth = Math.min(this.state.maxBandwidth, this.state.bandwidth + bwGain);
    this.addCredits(crGain, false);
    this.state.reactorHeat = Math.min(100, this.state.reactorHeat + (crit ? 12 : 20));

    this.emit({
      type: crit ? 'overclock_crit' : 'overclock',
      amountText: crit ? `暴击! +${bwGain}BW +${formatNum(crGain)}CR` : `+${bwGain}BW +${formatNum(crGain)}CR`,
      originX,
      originY,
      color: crit ? '#3dff8c' : '#00f0ff',
    });

    this.checkAchievements();
    this.markDirty();
    return { crit, bwGain, crGain };
  }

  takeCyberDebt(): boolean {
    const venue = this.getVenue();
    if (this.state.trial || this.state.round.phase === 'betting' || this.state.credits >= venue.ante) return false;
    const grant = venue.ante * 10;
    this.state.credits += grant;
    this.state.debtRemainingWins += 3;
    this.pushLog(`向暗网高利贷借取 ${formatNum(grant)} CR 救急（接下来 3 次胜利需偿还 20% 血税）。`, 'loss');
    this.emit({ type: 'bet', amountText: `+${formatNum(grant)} CR 血债`, color: '#ff4d6d' });
    this.markDirty();
    return true;
  }

  // ===== ZHAJINHUA HAND ENGINE =====

  private drawSixCards(): { player: DeckCard[]; ai: DeckCard[] } {
    // Player draws 3 unique instances from their modified Cyber Deck!
    const pool = this.rng.shuffle(this.state.deck);
    const player = pool.slice(0, 3).map(c => ({...c}));

    // Opponent draws from a clean standard 52-card house deck (with slight bias at high venues)
    const house = this.rng.shuffle(createStandardDeck(90000).deck);
    const ai = house.slice(0, 3);
    this.syncRng();
    return { player, ai };
  }

  private generateTell(aiEval: HandEval, personality: AIPersonality, roundNum: number, bluffing: boolean): BiometricTell {
    const str = handStrengthScore(aiEval);
    const foxClarity = this.state.venuesCleared[1] ? 1.25 : 1.0;

    let bpm = 72 + Math.round(str * 42) + roundNum * 4;
    let stress = Math.round((1 - str) * 55 + roundNum * 6);
    let pupilDelta = Math.round((str - 0.35) * 45);
    let signalText = '体征平稳';
    let intentHint: BiometricTell['intentHint'] = 'calm';

    if (bluffing) {
      bpm += Math.round(24 * foxClarity);
      stress = Math.min(99, stress + Math.round(28 * foxClarity));
      pupilDelta -= 8;
      signalText = '肾上腺素异常飙升 · 疑似虚张声势';
      intentHint = 'bluff_tell';
    } else if (str >= 0.72) {
      // Strong hand (Flush / SF / Leopard)
      if (personality === 'auditor' || personality === 'singularity') {
        bpm = 64 + this.rng.int(0, 8);
        stress = 8 + this.rng.int(0, 10);
        pupilDelta = Math.round(28 * foxClarity);
        signalText = '瞳孔锁定极度扩张 · 极度危险！';
      } else {
        bpm += Math.round(16 * foxClarity);
        stress = Math.max(8, 24 - Math.round(str * 18));
        pupilDelta = Math.round(32 * foxClarity);
        signalText = '微表情极度自信 · 疑似大牌！';
      }
      intentHint = 'predator';
    } else if (str >= 0.38) {
      signalText = '呼吸频率收紧 · 中等牌力试探';
      intentHint = 'spike';
    } else {
      stress = Math.min(95, stress + 12);
      signalText = '指尖微颤 · 牌面偏弱';
      intentHint = 'calm';
    }

    // Add tiny realistic jitter
    bpm = Math.max(58, Math.min(165, bpm + this.rng.int(-4, 4)));
    stress = Math.max(5, Math.min(99, stress + this.rng.int(-5, 5)));
    this.syncRng();

    if (personality === 'bluffer' && roundNum === 1 && this.rng.next()<.4) {
      this.syncRng();
      return {bpm:105,stress:38,pupilDelta:12,signalText:'铃轻敲桌沿 · 真假难辨',intentHint:'spike'};
    }
    if (personality === 'singularity' && roundNum === 1) {
      return {bpm:72,stress:0,pupilDelta:0,signalText:'信号加密 · 第二轮恢复',intentHint:'calm'};
    }
    return { bpm, stress, pupilDelta, signalText, intentHint };
  }

  startLockpick() {
    const s = this.state;
    if (s.trial || s.lockpick || s.stamps < 5 || s.round.phase === 'betting') return false;
    s.lockpick = {taps:0,hits:0,phase:0,center:.5};
    this.saveToStorage();
    return true;
  }

  tapLockpick() {
    const lock = this.state.lockpick;
    if (!lock || lock.taps >= 3) return false;
    const hit = Math.abs(1 - Math.abs(1-lock.phase) - lock.center) <= .145 - .025*lock.taps;
    lock.taps++;
    if (hit) lock.hits++;
    lock.center = [.5,.76,.29,.5][lock.taps];
    this.emit({type:hit?'overclock_crit':'click'});
    this.saveToStorage();
    return true;
  }

  getStampRewards() {
    const hits=this.state.lockpick?.hits ?? 0;
    return {credits: this.getVenue().ante * (9+3*hits), shards: 5 + this.state.currentVenue*3 + hits*2, boost:3+hits};
  }

  claimStamps(choice: number) {
    const s = this.state;
    if (s.trial || s.stamps < 5 || s.round.phase === 'betting' || ![0,1,2].includes(choice)) return false;
    const reward = this.getStampRewards();
    s.stamps -= 5;
    s.lockpick = null;
    if (choice === 0) this.addCredits(reward.credits, false);
    if (choice === 1) {
      s.dataShards += reward.shards;
      s.workshopOpen = true;
    }
    if (choice === 2) s.boostHands += reward.boost;
    const label = ['+' + formatNum(reward.credits) + ' CR', '+' + reward.shards + ' DS', '接下来 '+reward.boost+' 手伤害翻倍'][choice];
    this.pushLog('连庄赏金 · ' + label,'big');
    this.emit({type:'buy',amountText:label});
    this.saveToStorage();
    return true;
  }

  mainAction() {
    const r = this.state.round;
    if (r.phase !== 'betting') return this.startHand();
    if (r.roundNum === 1) return this.playerCall();
    return this.playerShowdown();
  }

  startHand(manual = true): boolean {
    if (this.state.trial && this.state.trial.status !== 'playing') return false;
    if (this.state.round.phase === 'betting') return false;
    const venue = this.getVenue();
    const ante = venue.ante;

    if (this.state.credits < ante) {
      this.pushLog(`信用点不足底注 (${formatNum(ante)} CR)！请狂点左侧【手动超频】或借取黑市血债。`, 'loss');
      return false;
    }

    const { player, ai } = this.drawSixCards();
    const aiEval = evaluateHand(ai);
    const isBluffing = handStrengthScore(aiEval) < 0.32 && this.rng.next() < (venue.personality === 'bluffer' ? 0.45 : 0.2);

    this.state.credits -= ante;
    const round: RoundState = {
      phase: 'betting',
      roundNum: 1,
      pot: ante * 2,
      currentStake: ante,
      playerInvested: ante,
      aiInvested: ante,
      playerCards: player,
      aiCards: ai,
      playerPeeked: false,
      aiPeeked: false,
      revealedAiIndices: [],
      tellDecoded: false,
      jammerActive: false,
      swapUsedCount: 0,
      injectUsed: false,
      precision: false, manual: true, discarded: [], hacks: 0, raised: false, countered: false,
      aiLastAction: `跟底注  ${formatNum(ante)} CR`,
      aiEmotion: 'calm',
      tell: this.generateTell(aiEval, venue.personality, 1, isBluffing),
      outcome: null,
    };

    round.manual = manual;
    if (!this.state.trial && manual && this.state.reactorHeat < 85 &&
        Math.abs(this.getReactorNeedle() - 0.5) <= Math.min(.22,.1+this.getUpgradeLevel('knuckles')*.005)) {
      round.precision = true;
      this.state.bandwidth = Math.min(this.state.maxBandwidth,this.state.bandwidth+8);
    }
    if (has(this.state,'mirror')) round.revealedAiIndices.push(this.rng.int(0,2));
    this.syncRng();
    this.state.round = round;
    this.emit({ type: 'deal' });
    this.markDirty();
    return true;
  }

  /** Cost to call right now (half price when blind, full price when peeked!) */
  getCallCost(): number {
    const r = this.state.round;
    return r.playerPeeked ? r.currentStake * 2 : r.currentStake;
  }

  getRaiseCost(mult: 2 | 5): number {
    const r = this.state.round;
    const venue = this.getVenue();
    const cappedStake = Math.min(r.currentStake * mult, venue.ante * venue.maxBetMult);
    return r.playerPeeked ? cappedStake * 2 : cappedStake;
  }

  getShowdownCost(): number {
    const r = this.state.round;
    if (r.roundNum >= 3) return this.getCallCost();
    return this.getCallCost() * 2;
  }

  peekCards(): boolean {
    const r = this.state.round;
    if (r.phase !== 'betting' || r.playerPeeked) return false;
    r.playerPeeked = true;
    this.emit({ type: 'peek' });
    this.markDirty();
    return true;
  }

  getAllInCost(): number {
    return Math.min(this.state.credits, this.getVenue().ante * this.getVenue().maxBetMult * (this.state.round.playerPeeked ? 2 : 1));
  }

  canRaise(mult: 2 | 5) {
    return this.state.round.phase === 'betting' && this.getRaiseCost(mult) > this.getCallCost() && this.state.credits >= this.getRaiseCost(mult);
  }

  private interest() {
    if (this.getVenue().personality === 'shark') this.state.round.pot += Math.round(this.state.round.pot * .2);
  }

  private respond(action: 'call' | 'raise' | 'allin', paid: number, pressure: number) {
    const r = this.state.round;
    const v = this.getVenue(), p = v.personality;
    const terminal = action === 'allin' || this.state.credits === 0 || r.roundNum >= 5;
    if (!r.aiPeeked) r.aiPeeked = action !== 'call' || r.roundNum > 1 || (p !== 'street' && this.rng.next() < 0.55);
    const ev = evaluateHand(r.aiCards);
    const strength = r.aiPeeked ? handStrengthScore(ev) : .3;
    const bluffs = this.rng.next() < (p === 'bluffer' ? .46 : p === 'shark' ? .06 : .13);
    const aggressive = action !== 'call' && paid > 0;
    const threshold = [0.18,0.12,0.15,0.19,0.10,0.16][v.index] + pressure * .085 +
      (aggressive && r.jammerActive ? .23 : 0) + (!r.playerPeeked ? .035 : 0) -
      (p === 'singularity' ? r.hacks * .065 : 0);
    const defends = p === 'shark' && aggressive && r.roundNum === 1;
    const foldChance = Math.min(.88, .16 + (threshold - strength)*3.3);
    if (r.aiPeeked && !defends && !bluffs && this.rng.next() < foldChance) {
      r.aiEmotion = 'sweat';
      r.aiLastAction = '弃牌';
      this.settleAiFold();
      return;
    }
    const cap = v.ante*v.maxBetMult;
    const raises = !terminal && r.currentStake < cap && (
      (r.aiPeeked && strength >= .38 && this.rng.next() < .58) ||
      (bluffs && this.rng.next() < .76) || (p === 'bluffer' && r.roundNum === 1 && this.rng.next() < .28)
    );
    if (raises) {
      r.countered = true;
      r.currentStake = Math.min(cap,Math.ceil(r.currentStake * (p === 'bluffer' ? 2 : 1.5)));
    }
    const match = action === 'allin' || this.state.credits === 0 ? paid : r.currentStake*(r.aiPeeked ? 2 : 1);
    r.aiInvested += match;
    r.pot += match;
    if (raises) this.interest();
    r.aiLastAction = `${raises ? '反加' : r.aiPeeked ? '明跟' : '闷跟'}  ${formatNum(match)} CR`;
    r.aiEmotion = raises ? 'smug' : 'calm';
    this.syncRng();
    if (terminal) {
      this.resolveShowdown();
      return;
    }
    r.roundNum++;
    if (p === 'tycoon' && r.roundNum === 3) {
      r.currentStake = Math.min(cap, r.currentStake * 2);
      r.aiLastAction += ' · 单注翻倍';
    }
    r.tell = this.generateTell(ev,p,r.roundNum,raises && strength < .35);
  }

  private commit(action: 'call' | 'raise' | 'allin', amount: number, pressure: number) {
    const r = this.state.round;
    if (r.phase !== 'betting' || amount > this.state.credits || amount < 0) return false;
    if (!amount) return this.resolveShowdown();
    this.state.credits -= amount;
    r.pot += amount;
    r.playerInvested += amount;
    if (action !== 'call' && amount > this.getCallCost()) {
      r.raised = true;
      r.currentStake = Math.round(amount / (r.playerPeeked ? 2 : 1));
      this.interest();
    }
    this.emit({type:'bet', amountText:`−${formatNum(amount)}`});
    this.respond(action, amount, pressure);
    this.syncRng();
    this.markDirty();
    return true;
  }

  playerCall() {
    return this.commit('call', Math.min(this.state.credits, this.getCallCost()), 0);
  }

  playerRaise(mult: 2 | 5) {
    if (!this.canRaise(mult)) return false;
    const amount = this.getRaiseCost(mult);
    return this.commit('raise',amount, Math.log2(amount / this.getCallCost()));
  }

  playerAllIn() {
    const amount = this.getAllInCost();
    if (amount === 0) return this.resolveShowdown();
    if (amount <= this.getCallCost() && amount === this.state.credits) return this.playerCall();
    if (amount <= this.getCallCost()) return false;
    return this.commit('allin',amount, Math.min(3, Math.log2(amount / this.getCallCost())));
  }

  playerShowdown(): boolean {
    const r = this.state.round;
    if (r.phase !== 'betting') return false;
    const cost = Math.min(this.state.credits, this.getShowdownCost());
    if (cost > 0) {
      this.state.credits -= cost;
      r.pot += cost;
      r.playerInvested += cost;
    }
    return this.resolveShowdown();
  }

  playerFold(): boolean {
    const r = this.state.round;
    if (r.phase !== 'betting') return false;

    const playerEval = evaluateHand(r.playerCards);
    const aiEval = evaluateHand(r.aiCards);
    const shieldLvl = this.getUpgradeLevel('streak_shield');

    this.state.stats.totalHands++;
    this.state.stats.totalFolds++;
    if (shieldLvl >= 3) {
      this.state.streak = Math.floor(this.state.streak * 0.5);
    } else {
      this.state.streak = 0;
    }

    r.phase = 'settled';
    r.aiEmotion = 'smug';
    r.outcome = {
      winner: 'fold_player',
      playerEval,
      aiEval,
      killer235: false,
      netDelta: -r.playerInvested,
      grossPayout: 0,
      shardsEarned: 0,
      bossDamage: 0,
      bossCleared: false,
      breakdown: [{ label: '弃牌止损', valueText: `-${formatNum(r.playerInvested)} CR`, accent: 'crimson' }],
      headline: '战术弃牌 · 保留筹码',
    };

    this.pushLog(`战术弃牌（对手牌面：${aiEval.label}），损失 ${formatNum(r.playerInvested)} CR。`, 'loss');
    this.recordHand();
    this.emit({ type: 'fold', amountText: '弃牌' });
    this.markDirty();
    return true;
  }

  // ===== ACTIVE HACKING SKILLS =====

  maxSwaps() { return this.getUpgradeLevel('hack_suite') >= 6 || has(this.state,'swap') ? 2 : 1 }
  useHack(hackId: (typeof HACKS)[number]['id'], selected = -1): boolean {
    const r = this.state.round;
    if (r.phase !== 'betting') return false;
    if (!this.isHackUnlocked(hackId)) return false;

    const cost = this.getHackCost(hackId);
    if (this.state.bandwidth < cost) return false;

    switch (hackId) {
      case 'xray': {
        const hidden = [0, 1, 2].filter((idx) => !r.revealedAiIndices.includes(idx));
        if (hidden.length === 0) return false;
        const pick = this.rng.pick(hidden);
        r.revealedAiIndices.push(pick);
        const card = r.aiCards[pick];
        this.pushLog(`【视网膜扫描】透视对手底牌：${rankLabel(card.rank)}${suitSymbol(card.suit)}！`, 'hack');
        break;
      }
      case 'tell': {
        if (r.tellDecoded) return false;
        r.tellDecoded = true;
        const aiEv = evaluateHand(r.aiCards);
        this.pushLog(`【微表情破译】对手底牌层级确认：${handTierName(aiEv.tier)} (${aiEv.shortLabel})！`, 'hack');
        break;
      }
      case 'swap': {
        if (r.swapUsedCount >= this.maxSwaps() || !r.playerPeeked) return false;
        const replaceIdx = r.playerCards[selected] ? selected : this.pickWeakestCardIndex(r.playerCards);
        const existingUids = new Set([...r.discarded,...r.playerCards.map(c => c.uid)]);
        const candidates = this.state.deck.filter(c => !existingUids.has(c.uid));
        if (candidates.length === 0) return false;
        const fresh = this.rng.pick(candidates);
        const old = r.playerCards[replaceIdx];
        r.discarded.push(old.uid);
        r.playerCards[replaceIdx] = {...fresh};
        r.swapUsedCount++;
        this.pushLog(
          `【量子换牌】${rankLabel(old.rank)}${suitSymbol(old.suit)} → ${rankLabel(fresh.rank)}${suitSymbol(fresh.suit)}！`,
          'hack',
        );
        break;
      }
      case 'jammer': {
        if (r.jammerActive) return false;
        r.jammerActive = true;
        r.aiEmotion = 'sweat';
        this.pushLog('【全频干扰】已向对手义眼注入高压诈唬信号！现在加注极易逼退对手。', 'hack');
        break;
      }
      case 'inject235': {
        if (r.injectUsed) return false;
        if (!r.playerPeeked) r.playerPeeked = true;
        r.injectUsed = true;
        const aiEv = evaluateHand(r.aiCards);
        if (aiEv.tier === 'leopard') {
          // Counter-hack straight into 2-3-5 offsuit!
          r.playerCards = [
            { uid: `hack_${this.state.stats.totalHands}_1`, rank: 2, suit: 'S', mod: 'gold' },
            { uid: `hack_${this.state.stats.totalHands}_2`, rank: 3, suit: 'H', mod: 'gold' },
            { uid: `hack_${this.state.stats.totalHands}_3`, rank: 5, suit: 'D', mod: 'gold' },
          ];
          this.pushLog('【黑墙覆写】检测到对手豹子！强制覆写手牌为【镀金 2-3-5 反杀协议】！', 'big');
        } else {
          // Turn weakest card into a temporary Quantum Wild!
          const idx = this.pickWeakestCardIndex(r.playerCards);
          r.playerCards[idx] = { ...r.playerCards[idx], mod: 'quantum' };
          this.pushLog('【黑墙覆写】手牌第 ' + (idx + 1) + ' 张牌已量子坍缩为【临时万能赖子】！', 'big');
        }
        break;
      }
    }

    r.hacks++;
    this.state.bandwidth -= cost;
    this.state.stats.hacksUsed++;
    this.syncRng();
    this.emit({ type: 'hack', label: HACKS.find((h) => h.id === hackId)?.code ?? 'HACK' });
    this.checkAchievements();
    this.markDirty();
    return true;
  }

  private pickWeakestCardIndex(cards: readonly DeckCard[]): number {
    // Keep pairs, flush pairs, or quantum cards; replace odd-man-out lowest rank
    const counts = new Map<number, number>();
    for (const c of cards) counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
    let worstIdx = 0;
    let worstScore = Infinity;
    cards.forEach((c, idx) => {
      let score = c.rank;
      if (c.mod === 'quantum') score += 100;
      if (c.mod === 'gold') score += 8;
      if ((counts.get(c.rank) ?? 0) >= 2) score += 30;
      if (score < worstScore) {
        worstScore = score;
        worstIdx = idx;
      }
    });
    return worstIdx;
  }

  // ===== SETTLEMENT & PAYOUT EXPLOSION =====

  private settleAiFold(): void {
    const r = this.state.round;
    const playerEval = evaluateHand(r.playerCards);
    const aiEval = evaluateHand(r.aiCards);
    this.applyPlayerWin(playerEval, aiEval, false, 'fold_ai');
  }

  private resolveShowdown(): boolean {
    const r = this.state.round;
    if (r.phase !== 'betting') return false;

    const playerEval = evaluateHand(r.playerCards);
    const aiEval = evaluateHand(r.aiCards);
    const { result, killer235Triggered } = compareHands(playerEval, aiEval);

    const playerWinsTie = this.getUpgradeLevel('tie_arbiter') >= 1 || has(this.state,'trap');
    const playerWon = result === 1 || (result === 0 && playerWinsTie);

    if (playerWon) {
      this.applyPlayerWin(playerEval, aiEval, killer235Triggered, 'player');
    } else {
      this.applyPlayerLoss(playerEval, aiEval, killer235Triggered, result === 0);
    }
    this.markDirty();
    return true;
  }

  chooseCardBack(index:number) {
    const s=this.state;
    if(s.trial||!Number.isInteger(index)||!BACKS[index]||BACKS[index].need>s.album.length||s.cardBack===index)return false;
    s.cardBack=index;
    this.saveToStorage();
    return true;
  }

  private recordHand() {
    const s = this.state, r = s.round, o = r.outcome!;
    if(r.manual&&o.winner!=='fold_player'&&!this.sandbox)pier?.progress('hand');
    const cards = (hand: DeckCard[]) => hand.map(c => c.mod === 'quantum' ? 'Ω' : rankLabel(c.rank) + suitSymbol(c.suit)).join(' ');
    if (!s.trial) {
      if (r.manual && o.winner !== 'fold_player') {
        s.stamps++;
        o.breakdown.push({label:'连庄印记',valueText:'+1',accent:'gold'});
        addPages(s,cards(r.playerCards));
      }
      if (s.boostHands > 0 && (o.bossDamage>0 || s.bossRemaining[s.currentVenue]>armorLimit(s))) s.boostHands--;
      if (o.training) {
        const {xp,skill,shortcut}=o.training;
        o.breakdown.push({label:shortcut?'技巧突破':skill?'技巧达成 · 破甲熟练度':'破甲熟练度',valueText:'+'+xp,accent:'cyan'});
      }
      if (s.bossRemaining[s.currentVenue]<=armorLimit(s)) this.stopAuto();
    }
    s.history.unshift({venue:s.currentVenue,own:cards(r.playerCards),opponent:cards(r.aiCards),
      reason:o.headline,delta:o.netDelta,rounds:r.roundNum,blind:!r.playerPeeked});
    s.history.length = Math.min(30,s.history.length);
    finishTrialHand(s,this.rng);
    this.syncRng();
  }

  private applyPlayerWin(
    playerEval: HandEval,
    aiEval: HandEval,
    killer235: boolean,
    winType: 'player' | 'fold_ai',
  ): void {
    const r = this.state.round;
    const venue = this.getVenue();
    const wasBlind = !r.playerPeeked;

    this.state.stats.totalHands++;
    this.state.stats.totalWins++;
    this.state.streak++;
    if (this.state.streak > this.state.stats.maxStreak) {
      this.state.stats.maxStreak = this.state.streak;
    }
    if (wasBlind) this.state.stats.blindWins++;

    // Track rare hands on showdown wins
    if (winType === 'player') {
      if (playerEval.tier === 'leopard') this.state.stats.leopardsHit++;
      if (playerEval.tier === 'straight_flush') this.state.stats.straightFlushesHit++;
      if (playerEval.tier === 'flush') this.state.stats.flushesHit++;
      if (killer235) this.state.stats.killer235Wins++;
    }

    // Charge Fever Gauge!
    const feverCore = this.getUpgradeLevel('fever_core');
    const trophyCharge = this.state.venuesCleared[4] ? 1.4 : 1.0;
    let feverGain = (wasBlind ? 26 : 18) * (1 + feverCore * 0.2) * trophyCharge;
    if (playerEval.tier === 'leopard' || playerEval.tier === 'straight_flush' || killer235) {
      feverGain = venue.id === 'orbital_vip' ? 100 : Math.max(feverGain, 55);
    }
    if (!this.state.trial) this.addFeverCharge(feverGain);

    // Return the stake once. Only chips won from the house and table bonuses earn multipliers.
    const breakdown: PayoutBreakdownItem[] = [];
    const basePot = r.pot - r.playerInvested;
    breakdown.push({ label: '对方筹码与红利', valueText: formatNum(basePot), accent: 'cyan' });

    let totalMult = 1;

    // A fold never pays a showdown hand bonus.
    const rawHandMult = this.getHandTierMultiplier(playerEval, killer235);
    const effectiveHandMult = winType === 'fold_ai' ? 1 : rawHandMult;
    totalMult *= effectiveHandMult;
    if (effectiveHandMult > 1.01) {
      breakdown.push({
        label: killer235 ? '235反杀协议' : handTierName(playerEval.tier),
        valueText: `×${formatNum(effectiveHandMult, 2)}`,
        accent: killer235 || playerEval.tier === 'leopard' ? 'crimson' : 'gold',
      });
    }

    // 2. Blind Courage Multiplier (闷牌暴击!)
    if (!wasBlind && winType === 'player') {
      totalMult *= 1.2;
      breakdown.push({label:'明牌对决',valueText:'×1.2',accent:'cyan'});
    }
    if (wasBlind) {
      const blindMult = this.getBlindMultiplier();
      totalMult *= blindMult;
      breakdown.push({
        label: '闷牌胆识',
        valueText: `×${formatNum(blindMult, 2)}`,
        accent: 'magenta',
      });
    }

    // 3. Card bonuses stack additively.
    const cardModMult =
      1 + .4*playerEval.goldCount + .6*playerEval.quantumCount;
    if (cardModMult > 1.01) {
      totalMult *= cardModMult;
      breakdown.push({
        label: '改造卡牌',
        valueText: `×${formatNum(cardModMult, 2)}`,
        accent: 'gold',
      });
    }

    // 4. Streak Multiplier
    const streakMult = this.getStreakMultiplier();
    if (streakMult > 1.01) {
      totalMult *= streakMult;
      breakdown.push({
        label: `${this.state.streak}连胜`,
        valueText: `×${formatNum(streakMult, 2)}`,
        accent: 'green',
      });
    }

    // 5. Cyber Fever Multiplier
    const feverMult = this.getFeverMultiplier();
    if (feverMult > 1.01) {
      totalMult *= feverMult;
      breakdown.push({
        label: `狂热Lv.${this.state.feverLevel}`,
        valueText: `×${formatNum(feverMult, 2)}`,
        accent: 'magenta',
      });
    }

    // 6. Global Cyberware + Venue + Ascension Multiplier
    const sysMult = this.getGlobalCreditMultiplier() * venue.payoutMult;
    if (sysMult > 1.01) {
      totalMult *= sysMult;
      breakdown.push({
        label: '义体与场馆',
        valueText: `×${formatNum(sysMult, 2)}`,
        accent: 'cyan',
      });
    }

    let profit = Math.round(basePot * totalMult);

    // Debt rake if player took cyber-loan
    if (this.state.debtRemainingWins > 0) {
      const rake = Math.round(profit * 0.2);
      profit -= rake;
      this.state.debtRemainingWins--;
      breakdown.push({ label: '偿还血税', valueText: `-${formatNum(rake)}`, accent: 'crimson' });
    }

    const grossPayout = r.playerInvested + profit;
    this.state.credits += r.playerInvested;
    this.addCredits(profit, true);
    this.state.stats.bestSingleWin = Math.max(profit,this.state.stats.bestSingleWin);
    const {damage,hit,extra} = impact(this.state,playerEval,winType === 'fold_ai',killer235);
    const training=practice(this.state,hit,winType==='player'?playerEval:undefined);
    const bossDamage = damageAfterArmor(this.state, damage);
    const bossCleared = this.damageVenueBoss(venue.index, bossDamage);
    const tierShardBonus = 1 + playerEval.tierPower * 0.35 + (killer235 ? 4 : 0);
    const shardsEarned = this.state.trial ? 0 : Math.round(venue.shardDropBase * tierShardBonus * this.getShardMultiplier()) +
      (hit ? 1 : 0) + (bossCleared ? venue.rewardShards : 0);
    this.state.dataShards += shardsEarned;
    if (this.state.dataShards >= 5) this.state.workshopOpen = true;
    const netDelta = profit;
    const headline = killer235 ? '三色 235 反杀' : winType === 'fold_ai' ? '逼退对手' :
      compareHands(playerEval,aiEval).result === 0 ? '平局仲裁胜' :
      wasBlind ? '闷牌胜出' : '比牌胜出';

    r.phase = 'settled';
    r.aiEmotion = bossCleared ? 'busted' : 'tilted';
    r.outcome = {
      winner: winType,
      playerEval,
      aiEval,
      killer235,
      netDelta,
      grossPayout,
      shardsEarned,
      bossDamage,
      bossCleared,
      training,
      bounty: hit ? TACTICS[this.state.contractChoice].name + ' +' + extra : undefined,
      breakdown,
      headline,
    };

    this.recordHand();
    // Log & Juice Tier!
    const isEpic = killer235 || playerEval.tier === 'leopard' || playerEval.tier === 'straight_flush';
    this.pushLog(
      `${headline} · +${formatNum(netDelta)} CR · 伤害 ${bossDamage}`,
      isEpic ? 'big' : 'win',
    );

    if (killer235) {
      this.emit({ type: 'win_235', amountText: `+${formatNum(netDelta)} CR`, label: '235 协议反杀!!' });
    } else if (playerEval.tier === 'leopard' || playerEval.tier === 'straight_flush') {
      this.emit({ type: 'win_epic', amountText: `+${formatNum(netDelta)} CR`, label: playerEval.label });
    } else if (playerEval.tier === 'flush' || wasBlind || this.state.feverTimeLeft > 0) {
      this.emit({ type: 'win_big', amountText: `+${formatNum(netDelta)} CR`, label: wasBlind ? '闷牌暴击!' : playerEval.shortLabel });
    } else if (playerEval.tier === 'straight' || playerEval.tier === 'pair') {
      this.emit({ type: 'win_medium', amountText: `+${formatNum(netDelta)} CR` });
    } else {
      this.emit({ type: 'win_small', amountText: `+${formatNum(netDelta)} CR` });
    }

    if (bossCleared) {
      this.emit({ type: 'boss_bust', label: `击穿 ${venue.bossName}!!` });
    }

    this.checkAchievements();
  }

  private applyPlayerLoss(
    playerEval: HandEval,
    aiEval: HandEval,
    killer235: boolean,
    wasTie: boolean,
  ): void {
    const r = this.state.round;
    this.state.stats.totalHands++;
    this.state.stats.totalLosses++;
    this.state.streak = 0;

    // Still grant tiny consolation BW so player can fight back
    if (!this.state.trial) this.state.bandwidth = Math.min(this.state.maxBandwidth, this.state.bandwidth + 6);

    r.phase = 'settled';
    r.aiEmotion = 'smug';
    const headline = killer235
      ? '惨遭对手 235 反杀豹子！'
      : wasTie
        ? '同牌比牌落败（解锁【量子仲裁器】可平局反胜）'
        : `惜败于 ${aiEval.label}`;

    r.outcome = {
      winner: 'ai',
      playerEval,
      aiEval,
      killer235,
      netDelta: -r.playerInvested,
      grossPayout: 0,
      shardsEarned: 0,
      bossDamage: 0,
      bossCleared: false,
      training:practice(this.state,false),
      breakdown: [{ label: '底池失守', valueText: `-${formatNum(r.playerInvested)} CR`, accent: 'crimson' }],
      headline,
    };

    this.pushLog(`${headline}（我方 ${playerEval.shortLabel} vs 对手 ${aiEval.shortLabel}），损失 ${formatNum(r.playerInvested)} CR。`, 'loss');
    this.recordHand();
    this.emit({ type: 'loss', amountText: `-${formatNum(r.playerInvested)} CR` });
  }

  private addFeverCharge(amount: number): void {
    const coreLvl = this.getUpgradeLevel('fever_core');
    const duration = 16 + coreLvl * 1.5;
    const maxLv = this.getFeverMaxLevel();

    this.state.feverGauge += amount;
    if (this.state.feverGauge >= 100) {
      if (this.state.feverTimeLeft <= 0) {
        this.state.feverLevel = 1;
        this.state.feverTimeLeft = duration;
        this.state.feverGauge = 0;
        this.pushLog(`⚡ 赛博狂热 Lv.1 爆发！全倍率 ×${formatNum(this.getFeverMultiplier(), 1)}，持续 ${duration.toFixed(0)}s！`, 'big');
        this.emit({ type: 'fever_start', label: 'CYBER FEVER!!' });
      } else if (this.state.feverLevel < maxLv) {
        this.state.feverLevel++;
        this.state.feverTimeLeft = Math.min(duration * 1.35, this.state.feverTimeLeft + duration * 0.7);
        this.state.feverGauge = 0;
        this.pushLog(`🔥 狂热升阶至 Lv.${this.state.feverLevel}！！全倍率 ×${formatNum(this.getFeverMultiplier(), 1)}！`, 'big');
        this.emit({ type: 'fever_start', label: `OVERDRIVE LV.${this.state.feverLevel}!!` });
      } else {
        this.state.feverGauge = 100;
        this.state.feverTimeLeft = Math.min(duration * 1.25, this.state.feverTimeLeft + 3);
      }
    }
  }

  private damageVenueBoss(venueIndex: number, damage: number): boolean {
    const venue = VENUES[venueIndex];
    if (!venue || damage <= 0) return false;

    const prev = this.state.bossRemaining[venueIndex];
    const next = Math.max(0, prev - damage);
    this.state.bossRemaining[venueIndex] = next;

    if (prev > 0 && next <= 0) {
      this.state.winsByVenue[venueIndex]++;
      this.state.venuesCleared[venueIndex] = true;
      this.state.stats.bossesClearedCount++;

      if (!this.state.trial) {
        this.state.highestUnlockedVenue = Math.min(VENUES.length - 1,Math.max(this.state.highestUnlockedVenue,venueIndex+1));
        this.state.bossRemaining[venueIndex] = this.getBossMax(venueIndex);
        this.pushLog(`击败${venue.bossName} · 获得 ${venue.rewardShards} 枚碎片`,'boss');
      }
      return true;
    }
    return false;
  }

  private addCredits(amount: number, countRun: boolean): void {
    if (amount <= 0) return;
    this.state.credits += amount;
    this.state.stats.lifetimeCredits += amount;
    if (countRun) {
      this.state.stats.runCreditsEarned += amount;
    }
  }

  // ===== PURCHASES & DECK SURGERY =====

  buyUpgrade(id: string): boolean {
    if (this.state.trial) return false;
    const def = CYBER_UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    const lvl = this.getUpgradeLevel(id);
    if (lvl >= def.maxLevel) return false;
    const cost = this.getUpgradeCost(id);
    if (this.state.credits < cost) return false;

    this.state.credits -= cost;
    this.state.upgrades[id] = lvl + 1;
    this.recomputeCaps();
    this.emit({ type: 'buy', amountText: `${def.name} Lv.${lvl + 1}` });
    this.pushLog(`安装义体【${def.name}】至 Lv.${lvl + 1}。`, 'system');
    this.checkAchievements();
    this.markDirty();
    return true;
  }

  buyOrUpgradeGhost(idx: number): boolean {
    if (this.state.trial) return false;
    const def = GHOST_TABLES[idx];
    const gt = this.state.ghostTables[idx];
    if (!def || !gt) return false;
    if (this.state.highestUnlockedVenue < def.unlockVenue) return false;

    if (!gt.unlocked) {
      const cost = this.getGhostUnlockCost(idx);
      if (this.state.credits < cost) return false;
      this.state.credits -= cost;
      gt.unlocked = true;
      gt.level = 1;
      gt.lastHandLabel = '接入中...';
      this.pushLog(`上线并行分桌【${def.name} (${def.codename})】，开始后台自动洗牌刷金！`, 'win');
      this.emit({ type: 'buy', amountText: `${def.codename} 上线` });
      this.markDirty();
      return true;
    } else {
      const cost = this.getGhostUpgradeCost(idx);
      if (this.state.credits < cost) return false;
      this.state.credits -= cost;
      gt.level++;
      this.emit({ type: 'buy', amountText: `${def.codename} Lv.${gt.level}` });
      this.markDirty();
      return true;
    }
  }

  selectVenue(index: number): boolean {
    if (this.state.trial || this.state.round.phase === 'betting') return false;
    if (index < 0 || index >= VENUES.length) return false;
    if (index > this.state.highestUnlockedVenue) return false;
    if (this.state.currentVenue === index) return false;

    if (!Number.isInteger(index)) return false;
    this.stopAuto();
    this.state.currentVenue = index;
    this.state.round = createEmptyRound();
    const v = this.getVenue();
    this.pushLog(`切换至【${v.name}】（底注 ${formatNum(v.ante)} CR，驻场 Boss：${v.bossName}）。`, 'system');
    this.emit({ type: 'click' });
    this.markDirty();
    return true;
  }

  isDeckSurgeryUnlocked(): boolean {
    return this.state.workshopOpen || this.state.venuesCleared[0] || this.state.dataShards >= 5 || this.state.stats.ascensions > 0;
  }

  surgeryPurgeCard(uid: string): boolean {
    if (this.state.trial || this.state.round.phase === 'betting' || !this.isDeckSurgeryUnlocked()) return false;
    if (this.state.deck.length <= 12) return false;
    const idx = this.state.deck.findIndex((c) => c.uid === uid);
    if (idx === -1) return false;
    const cost = this.getSurgeryCost('purge');
    if (this.state.dataShards < cost) return false;

    const card = this.state.deck[idx];
    this.state.workshopOpen = true;
    this.state.dataShards -= cost;
    this.state.deck.splice(idx, 1);
    this.pushLog(`【牌库削减】永久删除 ${rankLabel(card.rank)}${suitSymbol(card.suit)}（剩余 ${this.state.deck.length} 张）。`, 'hack');
    this.emit({ type: 'buy', amountText: `削牌 -${cost}DS` });
    this.checkAchievements();
    this.markDirty();
    return true;
  }

  surgeryGoldCard(uid: string): boolean {
    if (this.state.trial || this.state.round.phase === 'betting' || !this.isDeckSurgeryUnlocked()) return false;
    const card = this.state.deck.find((c) => c.uid === uid);
    if (!card || card.mod !== 'none') return false;
    const cost = this.getSurgeryCost('gold');
    if (this.state.dataShards < cost) return false;

    this.state.workshopOpen = true;
    this.state.dataShards -= cost;
    card.mod = 'gold';
    this.pushLog(`【单卡镀金】${rankLabel(card.rank)}${suitSymbol(card.suit)} 升级为镀金超频卡（赢取奖金 +40%）！`, 'big');
    this.emit({ type: 'buy', amountText: `镀金 -${cost}DS` });
    this.markDirty();
    return true;
  }

  surgerySuitShift(uid: string, targetSuit: Suit = 'S'): boolean {
    if (this.state.trial || this.state.round.phase === 'betting' || !this.isDeckSurgeryUnlocked()) return false;
    const card = this.state.deck.find((c) => c.uid === uid);
    if (!card || card.suit === targetSuit) return false;
    const cost = this.getSurgeryCost('suit',targetSuit);
    if (this.state.dataShards < cost) return false;

    this.state.workshopOpen = true;
    this.state.dataShards -= cost;
    const oldSuit = card.suit;
    card.suit = targetSuit;
    this.pushLog(
      `【光谱改色】${rankLabel(card.rank)}${suitSymbol(oldSuit)} → ${rankLabel(card.rank)}${suitSymbol(targetSuit)}！`,
      'hack',
    );
    this.emit({ type: 'buy', amountText: `改色 -${cost}DS` });
    this.markDirty();
    return true;
  }

  surgeryCloneCard(uid: string): boolean {
    if (this.state.trial || this.state.round.phase === 'betting' || !this.isDeckSurgeryUnlocked()) return false;
    if (this.state.deck.length >= 72) return false;
    const card = this.state.deck.find((c) => c.uid === uid);
    if (!card) return false;
    const cost = this.getSurgeryCost('clone');
    if (this.state.dataShards < cost) return false;

    this.state.workshopOpen = true;
    this.state.dataShards -= cost;
    this.state.deck.push({
      uid: `c${this.state.nextCardUid++}`,
      rank: card.rank,
      suit: card.suit,
      mod: card.mod === 'quantum' ? 'gold' : card.mod, // Prevent free infinite quantum clones
    });
    this.pushLog(`【牌库克隆】复制了一张 ${rankLabel(card.rank)}${suitSymbol(card.suit)}（当前 ${this.state.deck.length} 张）。`, 'win');
    this.emit({ type: 'buy', amountText: `克隆 -${cost}DS` });
    this.markDirty();
    return true;
  }

  surgeryQuantumCard(uid: string): boolean {
    if (this.state.trial || this.state.round.phase === 'betting' || !this.isDeckSurgeryUnlocked()) return false;
    if (!this.state.venuesCleared[2] && this.state.stats.ascensions === 0) return false;
    const card = this.state.deck.find((c) => c.uid === uid);
    if (!card || card.mod === 'quantum') return false;
    const cost = this.getSurgeryCost('quantum');
    if (this.state.dataShards < cost) return false;

    this.state.workshopOpen = true;
    this.state.dataShards -= cost;
    card.mod = 'quantum';
    this.pushLog(`⚡【量子锻造】${rankLabel(card.rank)}${suitSymbol(card.suit)} 坍缩为永久【量子赖子】！`, 'big');
    this.emit({ type: 'win_epic', amountText: '量子赖子诞生!' });
    this.checkAchievements();
    this.markDirty();
    return true;
  }

  surgeryQuickPurgeLow(): boolean {
    if (this.state.trial || this.state.round.phase === 'betting' || !this.isDeckSurgeryUnlocked()) return false;
    // Convenience batch: purge lowest non-2/3/5 normal card (4, 6, 7, 8)
    const preferredRanks: Rank[] = [4, 6, 7, 8, 9, 2, 3, 5];
    for (const r of preferredRanks) {
      const card = this.state.deck.find((c) => c.rank === r && c.mod === 'none');
      if (card) return this.surgeryPurgeCard(card.uid);
    }
    return false;
  }

  resetDeckToStandard(): boolean {
    if (this.state.trial || this.state.round.phase === 'betting' || !this.isDeckSurgeryUnlocked()) return false;
    const { deck, nextUid } = createStandardDeck(this.state.nextCardUid);
    this.state.deck = deck;
    this.state.nextCardUid = nextUid;
    this.pushLog('已将牌库重置为标准 52 张初始构筑。', 'system');
    this.markDirty();
    return true;
  }

  // ===== ASCENSION (PRESTIGE) =====

  buyAscensionUpgrade(id: string): boolean {
    if (this.state.trial) return false;
    const def = ASCENSION_UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    const lvl = this.getAscensionLevel(id);
    if (lvl >= def.maxLevel) return false;
    const cost = this.getAscensionCost(id);
    if (this.state.blackIce < cost) return false;

    this.state.blackIce -= cost;
    this.state.ascensionUpgrades[id] = lvl + 1;
    this.pushLog(`⚡ 烙印黑冰协议【${def.name}】至 Lv.${lvl + 1}！`, 'boss');
    this.emit({ type: 'buy', amountText: `${def.name} Lv.${lvl + 1}` });
    this.markDirty();
    return true;
  }

  ascend(): boolean {
    if (this.state.trial || this.state.round.phase === 'betting') return false;
    const gain = this.getPendingBlackIce();
    if (gain < 1) return false;

    this.state.blackIce += gain;
    this.state.totalBlackIceEarned += gain;
    this.state.stats.ascensions++;
    this.state.reactorCombo=this.state.reactorHeat=0;

    // Keep permanent meta state, reset run state
    const keepAuto = this.getAscensionLevel('asc_keep_auto') > 0;
    const preservedAutoDealer = keepAuto ? this.getUpgradeLevel('auto_dealer') : 0;
    const preservedHackSuite = keepAuto ? this.getUpgradeLevel('hack_suite') : 0;

    const startupLvl = this.getAscensionLevel('asc_startup');
    this.state.stamps = this.state.boostHands = 0;
    this.state.lastManualLoss=false;
    this.state.lockpick = null;
    this.state.winsByVenue = VENUES.map(() => 0);
    this.stopAuto();
    this.state.credits = startupLvl === 0 ? 240 : Math.round(600 * Math.pow(3.5, startupLvl - 1));
    this.state.dataShards = startupLvl * 15;
    this.state.bandwidth = 40;
    this.state.debtRemainingWins = 0;

    this.state.currentVenue = 0;
    this.state.highestUnlockedVenue = 0;
    this.state.bossRemaining = VENUES.map((v) => v.bossBankroll);
    // Reset the current route and its trophies, keeping career achievements.
    this.state.venuesCleared = VENUES.map(() => false);
    this.state.streak = 0;
    this.state.feverGauge = 0;
    this.state.feverTimeLeft = 0;
    this.state.feverLevel = 0;
    this.state.stats.runCreditsEarned = 0;

    this.state.upgrades = {};
    if (preservedAutoDealer > 0) this.state.upgrades['auto_dealer'] = preservedAutoDealer;
    if (preservedHackSuite > 0) this.state.upgrades['hack_suite'] = preservedHackSuite;

    // Reset ghost tables
    this.state.ghostTables.forEach((g) => {
      g.unlocked = false;
      g.level = 0;
      g.handsPlayed = g.lastPayout = 0;
      g.lastWon = false;
      g.accumulator = 0;
      g.lastHandLabel = '离线';
      g.lastCards = '--';
      g.recentCps = 0;
    });

    // Rebuild deck + apply asc_purge!
    const { deck, nextUid } = createStandardDeck(this.state.nextCardUid);
    this.state.nextCardUid = nextUid;
    const purgeCount = this.getAscensionLevel('asc_purge') * 4;
    const purgeOrder: Rank[] = [4, 6, 7, 8, 9, 10];
    let removed = 0;
    for (const rank of purgeOrder) {
      for (const suit of ALL_SUITS) {
        if (removed >= purgeCount) break;
        const idx = deck.findIndex((c) => c.rank === rank && c.suit === suit);
        if (idx !== -1) {
          deck.splice(idx, 1);
          removed++;
        }
      }
    }
    this.state.deck = deck;
    this.state.round = createEmptyRound();
    this.recomputeCaps();

    this.pushLog(`🌌 意识上传完成！获得 +${formatNum(gain)} 黑冰核心 (BIC)，开启新一轮指数收割！`, 'boss');
    this.emit({ type: 'ascend', amountText: `+${formatNum(gain)} BIC`, label: 'NEURAL ASCENSION' });
    this.checkAchievements();
    this.saveToStorage();
    return true;
  }

  // ===== REAL-TIME TICK (WALL-CLOCK DT) =====

  stopAuto() {
    this.autoTimer = 0;
    this.state.settings.autoDeal = false;
    this.state.settings.autoPlayMode = 'off';
  }

  tick(dtSeconds: number): void {
    if (this.state.trial) return;
    const dt = Math.max(0, Math.min(dtSeconds, 5)); // live frame clamped; long offline handled separately

    // 1. Oscillate Overclock Reactor sweet-spot needle smoothly
    const needleSpeed = 0.72 + Math.min(0.45, this.state.reactorCombo * 0.035);
    this.state.reactorPhase = (this.state.reactorPhase + dt * needleSpeed) % 2;
    this.state.reactorHeat = Math.max(0, this.state.reactorHeat - dt * 14);

    // 2. Bandwidth passive regen
    const regen = this.getBwRegenPerSec();
    if (this.state.bandwidth < this.state.maxBandwidth) {
      this.state.bandwidth = Math.min(this.state.maxBandwidth, this.state.bandwidth + regen * dt);
    }

    // 3. Fever timer decay
    if (this.state.feverTimeLeft > 0) {
      this.state.feverTimeLeft = Math.max(0, this.state.feverTimeLeft - dt);
      if (this.state.feverTimeLeft === 0) {
        this.state.feverLevel = 0;
      }
    }

    // 4. Ghost Multi-Tables parallel Zhajinhua simulation!
    this.tickGhostTables(dt);

    // 5. Auto-Dealer / Smart Auto-Play on Main Table
    if (!this.autoPaused) this.tickAutoPlay(dt);

    // 6. Periodic Autosave (every 6 seconds)
    this.saveCooldown -= dt;
    if (this.saveCooldown <= 0) {
      this.saveCooldown = 6;
      this.saveToStorage();
    }
  }

  private tickGhostTables(dt: number): void {
    if (!this.state.ghostTables.some(g => g.unlocked)) return;
    const venue = this.getVenue();
    const ascGhostLvl = this.getAscensionLevel('asc_ghost');
    const speedMult = 1 + ascGhostLvl * 0.12;
    const globalMult = this.getGlobalCreditMultiplier() * venue.payoutMult * this.getFeverMultiplier();
    const shardMult = this.getShardMultiplier();

    for (let i = 0; i < GHOST_TABLES.length; i++) {
      const def = GHOST_TABLES[i];
      const gt = this.state.ghostTables[i];
      if (!gt.unlocked || gt.level <= 0) continue;

      const handsPerSec = def.baseHandsPerSec * (1 + (gt.level - 1) * 0.28) * speedMult;
      gt.accumulator += dt * handsPerSec;

      const steps = Math.min(8, Math.floor(gt.accumulator));
      if (steps <= 0) continue;
      gt.accumulator -= steps;

      let totalBatchPayout = 0;
      let totalBatchShards = 0;

      for (let s = 0; s < steps; s++) {
        // Sample 3 real cards from player's Cyber Deck!
        const [c0,c1,c2] = drawTriple(this.state.deck,this.rng);
        const ev = evaluateHand([c0, c1, c2]);

        const winChance = Math.min(0.92, def.baseWinRate + ascGhostLvl * .01 + handStrengthScore(ev) * 0.28 + Math.min(0.1, gt.level * 0.008));
        const won = this.rng.next() < winChance;

        gt.handsPlayed++;
        this.state.stats.ghostHandsTotal++;

        if (won) {
          const tierMult = this.getHandTierMultiplier(ev, false);
          const modMult = 1 + .4*ev.goldCount + .6*ev.quantumCount;
          const payout = Math.max(
            1,
            Math.round(venue.ante * 2.2 * def.payoutFactor * (1 + (gt.level - 1) * 0.55) * tierMult * modMult * globalMult * 0.45),
          );
          totalBatchPayout += payout;
          if (this.rng.next() < 0.25) {
            totalBatchShards += Math.max(1, Math.round(venue.shardDropBase * 0.35 * shardMult));
          }
          gt.lastWon = true;
          gt.lastPayout = payout;
        } else {
          gt.lastWon = false;
          gt.lastPayout = 0;
        }

        if (s === steps - 1) {
          gt.lastHandLabel = ev.shortLabel;
          gt.lastCards = `${rankLabel(c0.rank)}${suitSymbol(c0.suit)} ${rankLabel(c1.rank)}${suitSymbol(c1.suit)} ${rankLabel(c2.rank)}${suitSymbol(c2.suit)}`;
        }
      }

      if (totalBatchPayout > 0) {
        this.addCredits(totalBatchPayout, true);
        this.checkAchievements();
      }
      if (totalBatchShards > 0) {
        this.state.dataShards += totalBatchShards;
      }

      // Smooth CPS estimate
      const instCps = totalBatchPayout / Math.max(0.05, steps / handsPerSec);
      gt.recentCps = gt.recentCps === 0 ? instCps : gt.recentCps * 0.72 + instCps * 0.28;
    }
    this.syncRng();
  }

  private tickAutoPlay(dt: number): void {
    const autoLvl = this.getUpgradeLevel('auto_dealer');
    if (autoLvl <= 0) return;

    const { autoDeal, autoPlayMode } = this.state.settings;
    if (!autoDeal && autoPlayMode === 'off') return;

    const cadence = Math.max(0.24, 1.5 - autoLvl * 0.13);
    this.autoTimer += dt;
    if (this.autoTimer < cadence) return;
    this.autoTimer = 0;

    const r = this.state.round;
    if (r.phase === 'idle' || r.phase === 'settled') {
      if (autoDeal || autoPlayMode !== 'off') {
        if (this.state.credits < this.getVenue().ante) this.stopAuto();
        else this.startHand(false);
      }
      return;
    }

    if (r.phase !== 'betting' || autoPlayMode === 'off') return;
    r.manual = false;

    if (autoPlayMode === 'blind_rush' && autoLvl >= 2) {
      // Pure blind adrenaline rush!
      if (r.roundNum === 1 && this.state.credits >= this.getRaiseCost(2)) {
        this.playerRaise(2);
      } else {
        this.playerShowdown();
      }
      return;
    }

    if (autoPlayMode === 'safe' && autoLvl >= 2) {
      if (!r.playerPeeked) {
        this.peekCards();
        return;
      }
      const ev = evaluateHand(r.playerCards);
      const str = handStrengthScore(ev);
      if (str < 0.26 && r.roundNum === 1) {
        this.playerFold();
      } else if (str >= 0.65 && this.canRaise(2)) {
        this.playerRaise(2);
      } else {
        this.playerShowdown();
      }
      return;
    }

    if (autoPlayMode === 'shark' && autoLvl >= 3) {
      // Smart bot: stays blind if fever or high blind bonus, or peeks & uses X-Ray/Raise optimally!
      const ev = evaluateHand(r.playerCards);
      const str = handStrengthScore(ev);
      if (this.state.feverTimeLeft > 0 && !r.playerPeeked) {
        if (r.roundNum === 1 && this.canRaise(2)) this.playerRaise(2);
        else this.playerShowdown();
        return;
      }
      if (!r.playerPeeked) {
        this.peekCards();
        return;
      }
      if (str >= 0.72) {
        if (!this.playerAllIn()) this.playerShowdown();
      } else if (str >= 0.42) {
        if (r.roundNum === 1 && this.canRaise(2)) this.playerRaise(2);
        else this.playerShowdown();
      } else if (this.state.bandwidth >= this.getHackCost('swap') && this.isHackUnlocked('swap') && r.swapUsedCount === 0) {
        this.useHack('swap');
      } else if (str < 0.22) {
        this.playerFold();
      } else {
        this.playerShowdown();
      }
    }
  }

  /** Normalized reactor needle position [0..1] triangle wave */
  getReactorNeedle(): number {
    return this.state.reactorPhase <= 1 ? this.state.reactorPhase : 2 - this.state.reactorPhase;
  }

  // ===== ACHIEVEMENTS =====

  checkAchievements(): void {
    if (this.state.trial) return;
    const s = this.state.stats;
    const checks: Record<string, boolean> = {
      first_win: s.totalWins >= 1,
      blind_blood: s.blindWins >= 10,
      blind_god: s.blindWins >= 60,
      streak_5: s.maxStreak >= 5,
      streak_15: s.maxStreak >= 15,
      hit_flush: s.flushesHit >= 1,
      hit_sf: s.straightFlushesHit >= 1,
      hit_leopard: s.leopardsHit >= 1,
      killer_235: s.killer235Wins >= 1,
      hack_10: s.hacksUsed >= 10,
      overclock_20: s.overclockCrits >= 20,
      deck_slim: this.state.deck.length <= 36,
      deck_quantum: this.state.deck.some((c) => c.mod === 'quantum'),
      boss_1: this.state.venuesCleared[0],
      boss_2: this.state.venuesCleared[1],
      boss_3: this.state.venuesCleared[2],
      boss_4: this.state.venuesCleared[3],
      boss_5: this.state.venuesCleared[4],
      boss_6: this.state.venuesCleared[5],
      millionaire: s.bestSingleWin >= 1_000_000,
      billionaire: s.lifetimeCredits >= 1_000_000_000,
      first_ascend: s.ascensions >= 1,
    };

    for (const def of ACHIEVEMENTS) {
      if (!this.state.achievements.includes(def.id) && checks[def.id]) {
        this.state.achievements.push(def.id);
        this.pushLog(`🏅 解锁成就【${def.name}】（永久 ${def.bonusText}）！`, 'boss');
      }
    }
  }

  // ===== SAVE / LOAD / OFFLINE =====

  private markDirty(): void {
    if (this.state.trial) this.saveToStorage();
    else this.saveCooldown = Math.min(this.saveCooldown, 0.8);
  }

  saveToStorage() {
    this.syncRng();
    this.state.lastSavedAt = Date.now();
    if (this.sandbox) return;
    try {
      if (typeof storage() === 'undefined') return;
      const key = this.state.trial ? TRIAL_KEY : SAVE_KEY;
      storage().setItem(key,JSON.stringify(this.state));
      this.storageIssue = '';
    } catch {
      this.storageIssue = '无法写入本地存档，请在设置里导出进度。';
    }
  }

  static loadFromStorage(seedOverride?: number, forceNew = false, trial = false) {
    const blank = () => {
      const engine = new GameEngine(createInitialState(seedOverride));
      engine.sandbox = forceNew || seedOverride !== undefined;
      return {engine, offlineReport:null};
    };
    if (forceNew) return blank();
    try {
      const key = trial ? TRIAL_KEY : SAVE_KEY;
      const raw = typeof storage() === 'undefined' ? null : storage().getItem(key);
      if (!raw) return blank();
      const data = JSON.parse(raw);
      const legacy = data?.version === 1;
      const parsed = hydrate(data,createInitialState(1));
      if (trial !== !!parsed.trial) throw Error('模式不符');
      if (legacy && !storage().getItem(key+'_legacy')) storage().setItem(key+'_legacy',raw);
      if (seedOverride !== undefined) parsed.seed = parsed.rngState = seedOverride;
      const engine = new GameEngine(parsed);
      engine.sandbox = seedOverride !== undefined;
      const offlineReport = engine.applyOfflineProgress(Date.now());
      if (offlineReport || legacy) engine.saveToStorage();
      return {engine,offlineReport};
    } catch {
      const result = blank();
      result.engine.sandbox = true;
      result.engine.storageIssue = '存档不可读，本次暂停自动保存，原数据保留。';
      return result;
    }
  }

  applyOfflineProgress(nowMs: number): null | { seconds: number; credits: number; shards: number } {
    const elapsedSec = Math.floor((nowMs - (this.state.lastSavedAt || nowMs)) / 1000);
    if (this.state.trial || elapsedSec < 1) return null;
    this.state.lastSavedAt = nowMs;
    this.state.reactorHeat = Math.max(0,this.state.reactorHeat-14*elapsedSec);
    this.state.feverTimeLeft = Math.max(0,this.state.feverTimeLeft-elapsedSec);
    if (!this.state.feverTimeLeft) this.state.feverLevel = 0;

    const offlineLvl = this.getAscensionLevel('asc_offline');
    const maxSec = (2 + offlineLvl * 2) * 3600;
    const eff = Math.min(1.0, 0.6 + offlineLvl * 0.08);
    const effectiveSec = Math.min(elapsedSec, maxSec);

    // Compute offline bandwidth + ghost table earnings
    this.state.bandwidth = Math.min(
      this.state.maxBandwidth,
      this.state.bandwidth + this.getBwRegenPerSec() * effectiveSec,
    );

    const venue = this.getVenue();
    const ascGhostLvl = this.getAscensionLevel('asc_ghost');
    const speedMult = 1 + ascGhostLvl * 0.12;
    const globalMult = this.getGlobalCreditMultiplier() * venue.payoutMult;
    const shardMult = this.getShardMultiplier();

    let credits = 0;
    let shards = 0;
    for (let i = 0; i < GHOST_TABLES.length; i++) {
      const def = GHOST_TABLES[i];
      const gt = this.state.ghostTables[i];
      if (!gt.unlocked || gt.level <= 0) continue;
      const hps = def.baseHandsPerSec * (1 + (gt.level - 1) * 0.28) * speedMult;
      const total = hps * effectiveSec * eff + gt.accumulator;
      const expectedHands = Math.floor(total);
      gt.accumulator = total - expectedHands;
      gt.handsPlayed += expectedHands;
      this.state.stats.ghostHandsTotal += expectedHands;
      const avgWin = Math.min(.92, def.baseWinRate + .07 + ascGhostLvl*.01 + Math.min(.1,gt.level*.008));
      const avgPayout =
        venue.ante * 2.2 * def.payoutFactor * (1 + (gt.level - 1) * 0.55) * 1.52 * globalMult * 0.45;
      credits += Math.round(expectedHands * avgWin * avgPayout);
      shards += Math.round(expectedHands * avgWin * 0.25 * Math.max(1,Math.round(venue.shardDropBase * 0.35 * shardMult)));
    }

    if (credits <= 0 && shards <= 0) return null;

    this.addCredits(credits, true);
    this.state.dataShards += shards;
    this.checkAchievements();
    this.pushLog(
      `离线幽灵挂机结算（${Math.floor(effectiveSec / 60)}分）：+${formatNum(credits)} CR，+${formatNum(shards)} DS！`,
      'win',
    );
    return { seconds: effectiveSec, credits, shards };
  }

  exportSaveString(): string {
    this.saveToStorage();
    const json = JSON.stringify(this.state);
    return btoa(Array.from(new TextEncoder().encode(json), b => String.fromCharCode(b)).join(''));
  }

  importSaveString(str: string): boolean {
    try {
      if (str.length > 1000000) return false;
      const json = new TextDecoder().decode(Uint8Array.from(atob(str.trim()),c => c.charCodeAt(0)));
      const parsed = hydrate(JSON.parse(json),createInitialState(1));
      if (!!this.state.trial !== !!parsed.trial) return false;
      this.state = parsed;
      this.autoTimer = 0;
      this.rng = new SeededRng(this.state.rngState || this.state.seed);
      this.recomputeCaps();
      this.saveToStorage();
      return true;
    } catch {
      return false;
    }
  }
}

// Helper for UI to inspect valid ranks
export const DECK_RANKS: readonly Rank[] = ALL_RANKS;
export const DECK_SUITS: readonly Suit[] = ALL_SUITS;
