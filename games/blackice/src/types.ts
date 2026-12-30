export type Suit = 'S' | 'H' | 'C' | 'D';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
export type CardMod = 'none' | 'gold' | 'quantum';

export interface DeckCard {
  uid: string;
  rank: Rank;
  suit: Suit;
  mod: CardMod;
}

export type HandTier =
  | 'high'
  | 'pair'
  | 'straight'
  | 'flush'
  | 'straight_flush'
  | 'leopard';

export interface HandEval {
  tier: HandTier;
  tierPower: number; // 0..5
  tiebreakers: number[];
  is235: boolean;
  isSuitedLeopard: boolean;
  goldCount: number;
  quantumCount: number;
  label: string;
  shortLabel: string;
}

export type AIPersonality = 'street' | 'bluffer' | 'shark' | 'auditor' | 'tycoon' | 'singularity';

export interface VenueDef {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  bossName: string;
  bossTitle: string;
  personality: AIPersonality;
  ante: number;
  maxBetMult: number; // max pot cap factor
  bossBankroll: number; // total credits you must drain to clear the venue
  rewardShards: number;
  trophyName: string;
  trophyDesc: string;
  modifierLabel: string;
  modifierDesc: string;
  accentColor: string;
  /** Venue multiplier applied to payouts */
  payoutMult: number;
  /** Blind courage extra multiplier */
  blindBonusExtra: number;
  /** Shard drop chance per win */
  shardDropBase: number;
}

export type UpgradeCategory = 'core' | 'hand' | 'hack' | 'auto';

export interface CyberUpgradeDef {
  id: string;
  name: string;
  category: UpgradeCategory;
  desc: string;
  baseCost: number;
  costGrowth: number;
  maxLevel: number;
  unlockVenue?: number; // venue index required
  effectText: (level: number) => string;
}

export interface GhostTableDef {
  id: string;
  index: number;
  name: string;
  codename: string;
  baseCost: number;
  upgradeCostBase: number;
  upgradeCostGrowth: number;
  baseHandsPerSec: number;
  baseWinRate: number;
  payoutFactor: number;
  unlockVenue: number;
}

export interface HackDef {
  id: 'xray' | 'tell' | 'swap' | 'jammer' | 'inject235';
  name: string;
  code: string;
  desc: string;
  baseBwCost: number;
  unlockUpgrade?: string;
  unlockVenue?: number;
}

export interface AscensionUpgradeDef {
  id: string;
  name: string;
  desc: string;
  baseCost: number;
  costGrowth: number;
  maxLevel: number;
  effectText: (level: number) => string;
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  bonusText: string;
  /** Permanent additive global payout % bonus (e.g. 0.1 = +10%) */
  globalBonus: number;
}

export type RoundPhase = 'idle' | 'betting' | 'settled';

export interface BiometricTell {
  bpm: number; // 62..155
  stress: number; // 0..100
  pupilDelta: number; // -20..+40
  signalText: string;
  intentHint: 'calm' | 'spike' | 'bluff_tell' | 'predator';
}

export interface PayoutBreakdownItem {
  label: string;
  valueText: string;
  accent: 'cyan' | 'gold' | 'magenta' | 'green' | 'crimson';
}

export interface RoundState {
  phase: RoundPhase;
  roundNum: number; // betting turn inside this hand (1..6)
  pot: number;
  currentStake: number;
  playerInvested: number;
  aiInvested: number;
  playerCards: DeckCard[];
  aiCards: DeckCard[];
  playerPeeked: boolean;
  aiPeeked: boolean;
  /** Indices of AI cards revealed by X-Ray hack */
  revealedAiIndices: number[];
  /** Whether AI hand tier was decoded via Tell hack */
  tellDecoded: boolean;
  /** Whether bluff jammer is active this hand */
  jammerActive: boolean;
  /** Whether swap was used this hand */
  swapUsedCount: number;
  /** Whether inject235 was used this hand */
  injectUsed: boolean;
  precision: boolean;
  manual: boolean;
  discarded: string[];
  hacks: number;
  raised: boolean;
  countered: boolean;
  aiLastAction: string;
  aiEmotion: 'smug' | 'calm' | 'sweat' | 'tilted' | 'busted';
  tell: BiometricTell;
  outcome: null | {
    winner: 'player' | 'ai' | 'fold_player' | 'fold_ai';
    playerEval: HandEval;
    aiEval: HandEval;
    killer235: boolean;
    netDelta: number;
    grossPayout: number;
    shardsEarned: number;
    bossDamage: number;
    bossCleared: boolean;
    bounty?: string;
    discoveries?: string[];
    training?: {xp:number; skill:boolean; shortcut:boolean};
    breakdown: PayoutBreakdownItem[];
    headline: string;
  };
}

export interface GhostTableState {
  unlocked: boolean;
  level: number;
  accumulator: number;
  lastHandLabel: string;
  lastCards: string;
  lastWon: boolean;
  lastPayout: number;
  handsPlayed: number;
  recentCps: number;
}

export interface SettingsState {
  muted: boolean;
  shakeStrength: number; // 0..1
  reduceFlash: boolean;
  reduceMotion: boolean;
  volume: number;
  autoDeal: boolean;
  autoPlayMode: 'off' | 'safe' | 'blind_rush' | 'shark';
}

export interface StatsState {
  totalHands: number;
  totalWins: number;
  totalLosses: number;
  totalFolds: number;
  blindWins: number;
  maxStreak: number;
  bestSingleWin: number;
  lifetimeCredits: number;
  runCreditsEarned: number;
  leopardsHit: number;
  straightFlushesHit: number;
  flushesHit: number;
  killer235Wins: number;
  hacksUsed: number;
  overclockClicks: number;
  overclockCrits: number;
  ascensions: number;
  bossesClearedCount: number;
  ghostHandsTotal: number;
}

export interface LogEntry {
  id: number;
  time: string;
  text: string;
  kind: 'win' | 'big' | 'loss' | 'hack' | 'boss' | 'system';
}

export interface GameState {
  version: number;
  seed: number;
  rngState: number;
  lastSavedAt: number;
  // Currencies
  credits: number;
  bandwidth: number;
  maxBandwidth: number;
  dataShards: number;
  blackIce: number;
  totalBlackIceEarned: number;
  // Debt bailout
  debtRemainingWins: number;
  // Progression
  trial: Trial | null;
  history: HandRecord[];
  lockpick: { taps:number; hits:number; phase:number; center:number } | null;
  stamps: number;
  album: {id:string; cards:string; venue:number}[];
  cardBack: number;
  lastManualLoss: boolean;
  boostHands: number;
  contractChoice: number;
  winsByVenue: number[];
  mastery: number;
  technique: [number, number];
  workshopOpen: boolean;
  currentVenue: number;
  highestUnlockedVenue: number;
  bossRemaining: number[]; // per venue remaining boss bankroll
  venuesCleared: boolean[];
  // Streak & Fever
  streak: number;
  feverGauge: number; // 0..100
  feverTimeLeft: number; // seconds
  feverLevel: number; // 0 when off, 1..3 when active
  // Overclock Reactor (manual grind rhythm)
  reactorPhase: number; // 0..1 oscillating needle
  reactorHeat: number; // 0..100
  reactorCombo: number;
  // Upgrades
  upgrades: Record<string, number>;
  ascensionUpgrades: Record<string, number>;
  achievements: string[];
  // Deck
  deck: DeckCard[];
  nextCardUid: number;
  // Active Hand
  round: RoundState;
  // Ghost Auto-Tables
  ghostTables: GhostTableState[];
  // UI & Settings
  activeTab: 'cyberware' | 'ghosts' | 'deck' | 'venues' | 'ascension' | 'archives';
  settings: SettingsState;
  stats: StatsState;
  logs: LogEntry[];
  nextLogId: number;
}

export interface FeedbackEvent {
  type:
    | 'click'
    | 'overclock'
    | 'overclock_crit'
    | 'deal'
    | 'peek'
    | 'bet'
    | 'fold'
    | 'hack'
    | 'win_small'
    | 'win_medium'
    | 'win_big'
    | 'win_epic'
    | 'win_235'
    | 'loss'
    | 'boss_bust'
    | 'fever_start'
    | 'ascend'
    | 'buy';
  amountText?: string;
  label?: string;
  originX?: number;
  originY?: number;
  color?: string;
}

export interface HandRecord {
  venue: number;
  own: string;
  opponent: string;
  reason: string;
  delta: number;
  rounds: number;
  blind: boolean;
}

export interface Trial {
  status: 'playing' | 'draft' | 'lost' | 'won';
  stageHands: number;
  score: number;
  relics: string[];
  choices: string[];
  daily: boolean;
}
