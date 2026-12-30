import {
  CHIP_DEFS,
  ECONOMY,
  DIRECTIVE_DEFS,
  MARBLE_SPECS,
  NEURAL_NODES,
  OFFLINE_FACTOR,
  OFFLINE_MAX_SEC,
  OFFLINE_MIN_SEC,
} from './constants';
import { isBossFloor } from './floorGen';
import type {
  ChipId,
  DirectiveId,
  FloorHackState,
  MarbleType,
  MetaState,
  NeuralNodeId,
  RootProtocol,
  RunState,
  RunUpgrades,
} from './types';

export type RunUpgradeId = keyof RunUpgrades;

export function hasNode(meta: MetaState, id: NeuralNodeId): boolean {
  return meta.neuralNodes.includes(id);
}

export function hasChip(meta: MetaState, id: ChipId): boolean {
  return meta.equippedChips.includes(id);
}

export function createInitialMetaState(worldSeed?: number): MetaState {
  const seed = typeof worldSeed === 'number' && Number.isFinite(worldSeed)
    ? (worldSeed >>> 0) || 1337
    : 20771337;
  return {
    worldSeed: seed,
    coreKeys: 0,
    deepestEverFloor: 2,
    overclockCount: 0,
    claimedFirstEverFloors: [],
    neuralNodes: [],
    unlockedChips: [],
    equippedChips: [],
    completedDirectives: [],
    autoHackerEnabled: true,
    f50Cleared: false,
    f100Cleared: false,
  };
}

export function getMaxMagazineSlots(run: RunState, meta: MetaState): number {
  let slots = 4 + Math.min(2, run.upgrades.magSlots);
  if (hasNode(meta, 'mag_slot_7')) slots += 1;
  if (hasNode(meta, 'mag_slot_8')) slots += 1;
  return Math.min(8, slots);
}

export function createInitialRunState(
  meta: MetaState,
  directiveId: DirectiveId | null = null,
): RunState {
  let startCredits = 0;
  let startDropRate = 0;
  if (hasNode(meta, 'start_credits_2')) {
    startCredits = 15000;
    startDropRate = 2;
  } else if (hasNode(meta, 'start_credits_1')) {
    startCredits = 500;
  }

  const slotCount = 4 + (hasNode(meta, 'mag_slot_7') ? 1 : 0) + (hasNode(meta, 'mag_slot_8') ? 1 : 0);
  const magazine: MarbleType[] = Array.from({ length: slotCount }, () => 'standard');

  return {
    credits: startCredits,
    maxUnlockedFloor: 2,
    upgrades: {
      dropRate: startDropRate,
      multiDrop: 0,
      creditMult: 0,
      exitFission: 0,
      bumperSplit: 0,
      magSlots: 0,
    },
    unlockedMarbles: ['standard'],
    magazine,
    magazineCursor: 0,
    floorHacks: {},
    bossDefeatedFloors: [],
    clearedFloors: [],
    claimedRunMilestones: [],
    enabledWarpBlocks: [],
    activeSkill: 'slowmo',
    activeDirective: directiveId,
  };
}

export const openingWeight=(floor:number)=>Math.max(0,Math.min(1,(6-floor)/5));
export function getFloorBaseReward(floorIndex: number): number {
  const k = Math.max(1, Math.min(600, Math.floor(floorIndex)));
  const base=ECONOMY.floorBase+(ECONOMY.starterBase-ECONOMY.floorBase)*openingWeight(k);
  const val = base * Math.pow(ECONOMY.floorRatio, k - 1);
  return Number.isFinite(val) ? val : 1e300;
}

export function getOverclockMultiplier(count: number): number {
  return 1 + count * ECONOMY.overclock;
}

export function canOverclock(run: RunState): boolean {
  return run.maxUnlockedFloor >= 5;
}

export function getGlobalCreditMultiplier(run: RunState, meta: MetaState): number {
  let mult = Math.pow(ECONOMY.amplifier, run.upgrades.creditMult);
  if (hasNode(meta, 'global_mult_1')) mult *= ECONOMY.coreI;
  if (hasNode(meta, 'global_mult_2')) mult *= ECONOMY.coreII;
  if (meta.completedDirectives.includes('micro_storm')) mult *= 2;
  mult *= getOverclockMultiplier(meta.overclockCount);
  return Number.isFinite(mult) ? mult : 1e300;
}

export function getAutoDropRatePerSec(run: RunState): number {
  const base = 0.45 + run.upgrades.dropRate * 0.25 + Math.pow(run.upgrades.dropRate, 1.25) * 0.06;
  return run.activeDirective === 'micro_storm' ? base * 2 : base;
}

export function getMultiDropCount(run: RunState): number {
  return 1 + Math.min(4, run.upgrades.multiDrop);
}

export function getExitFissionRate(run: RunState, meta: MetaState): number {
  let rate = 1.0 + Math.min(8, run.upgrades.exitFission) * 0.15;
  if (meta.completedDirectives.includes('no_hacks')) rate += 0.25;
  if (run.activeDirective === 'no_hacks') rate *= 2.2;
  return rate;
}

export function getBumperSplitChance(run: RunState): number {
  return Math.min(0.48, run.upgrades.bumperSplit * 0.06);
}

export function getUpgradeMaxLevel(id: RunUpgradeId): number {
  switch (id) {
    case 'dropRate': return 40;
    case 'multiDrop': return 4;
    case 'creditMult': return 120;
    case 'exitFission': return 8;
    case 'bumperSplit': return 8;
    case 'magSlots': return 2;
  }
}

export function getUpgradeCost(id: RunUpgradeId, level: number): number {
  const lv = Math.max(0, level);
  switch (id) {
    // Delay compounding upgrades, then rejoin the existing late-game curve.
    case 'dropRate': return [20,56,98,166,258,392][lv] ?? Math.round(22 * Math.pow(1.75, lv));
    case 'multiDrop': return [460,2900][lv] ?? Math.round(320 * Math.pow(7.5, lv));
    case 'creditMult': return [60,135,290,620,1280][lv] ?? Math.round(45 * Math.pow(2.25, lv));
    case 'exitFission': return [240,690][lv] ?? Math.round(180 * Math.pow(3.1, lv));
    case 'bumperSplit': return [280,740][lv] ?? Math.round(210 * Math.pow(2.85, lv));
    case 'magSlots': return Math.round(650 * Math.pow(7.0, lv));
  }
}

export function buyRunUpgrade(run: RunState, meta: MetaState, id: RunUpgradeId): boolean {
  const cur = run.upgrades[id];
  if (cur >= getUpgradeMaxLevel(id)) return false;
  const cost = getUpgradeCost(id, cur);
  if (run.credits < cost) return false;
  run.credits -= cost;
  run.upgrades[id] = cur + 1;
  if (id === 'magSlots') {
    const targetLen = getMaxMagazineSlots(run, meta);
    while (run.magazine.length < targetLen) run.magazine.push('standard');
  }
  return true;
}

export function buyMarbleUnlock(run: RunState, meta: MetaState, type: MarbleType): boolean {
  if (run.unlockedMarbles.includes(type)) return false;
  const spec = MARBLE_SPECS[type];
  const reached = Math.max(run.maxUnlockedFloor, meta.deepestEverFloor);
  if (reached < spec.unlockFloor) return false;
  if (run.credits < spec.unlockCost) return false;
  run.credits -= spec.unlockCost;
  run.unlockedMarbles.push(type);
  // Auto-place newly unlocked marble into the last standard slot for instant gratification
  const stdIdx = run.magazine.lastIndexOf('standard');
  if (stdIdx >= 0) {
    run.magazine[stdIdx] = type;
  }
  return true;
}

export function setMagazineSlot(run: RunState, slotIndex: number, marbleType: MarbleType): boolean {
  if (slotIndex < 0 || slotIndex >= run.magazine.length) return false;
  if (!run.unlockedMarbles.includes(marbleType)) return false;
  run.magazine[slotIndex] = marbleType;
  return true;
}

export function getOrInitFloorHack(run: RunState, floorIndex: number): FloorHackState {
  let state = run.floorHacks[floorIndex];
  if (!state) {
    state = { h0: 0, h1: 0, h2: 0, root: 'none', pwned: false };
    run.floorHacks[floorIndex] = state;
  }
  return state;
}

export function getFloorHackCap(meta: MetaState): number {
  return hasNode(meta, 'hack_cap_5') ? 5 : 4;
}

export function getRootUnlockThreshold(meta: MetaState): number {
  return hasNode(meta, 'pwned_discount') ? 6 : 8;
}

export function getFloorHackCost(floorIndex: number, currentLevel: number, meta?: MetaState): number {
  let discount = 1.0;
  if (meta) {
    if (hasNode(meta, 'hack_discount_1')) discount *= 0.8;
    if (hasNode(meta, 'hack_discount_2')) discount *= 0.75;
  }
  const k=Math.max(1,Math.min(600,Math.floor(floorIndex)));
  const val = (24+6*openingWeight(k))*Math.pow(ECONOMY.floorRatio,k-1)*Math.pow(2.55,currentLevel)*discount;
  return Number.isFinite(val) ? Math.round(val) : 1e300;
}

export function buyFloorHack(
  run: RunState,
  meta: MetaState,
  floorIndex: number,
  slot: 0 | 1 | 2,
): { bought: boolean; newlyPwned: boolean; unlockedRoot: boolean } {
  if (run.activeDirective === 'no_hacks') {
    return { bought: false, newlyPwned: false, unlockedRoot: false };
  }
  if (floorIndex < 1 || floorIndex > run.maxUnlockedFloor) {
    return { bought: false, newlyPwned: false, unlockedRoot: false };
  }
  if (isBossFloor(floorIndex, run.activeDirective)) {
    return { bought: false, newlyPwned: false, unlockedRoot: false };
  }

  const state = getOrInitFloorHack(run, floorIndex);
  const key = slot === 0 ? 'h0' : slot === 1 ? 'h1' : 'h2';
  const cap = getFloorHackCap(meta);
  if (state[key] >= cap) {
    return { bought: false, newlyPwned: false, unlockedRoot: false };
  }

  const cost = getFloorHackCost(floorIndex, state[key], meta);
  if (run.credits < cost) {
    return { bought: false, newlyPwned: false, unlockedRoot: false };
  }

  const prevSum = state.h0 + state.h1 + state.h2;
  const threshold = getRootUnlockThreshold(meta);
  run.credits -= cost;
  state[key] += 1;

  const newSum = state.h0 + state.h1 + state.h2;
  const unlockedRoot = prevSum < threshold && newSum >= threshold;
  let newlyPwned = false;
  if (!state.pwned && state.h0 >= 4 && state.h1 >= 4 && state.h2 >= 4) {
    state.pwned = true;
    newlyPwned = true;
  }

  return { bought: true, newlyPwned, unlockedRoot };
}

export function setFloorRootProtocol(
  run: RunState,
  floorIndex: number,
  protocol: RootProtocol,
  meta?: MetaState,
): boolean {
  const state = getOrInitFloorHack(run, floorIndex);
  const sum = state.h0 + state.h1 + state.h2;
  const threshold = meta ? getRootUnlockThreshold(meta) : 8;
  if (protocol !== 'none' && sum < threshold) return false;
  state.root = protocol;
  return true;
}

export function isFloorPwned(run: RunState, floorIndex: number): boolean {
  if (isBossFloor(floorIndex, run.activeDirective)) {
    return run.bossDefeatedFloors.includes(floorIndex);
  }
  const h = run.floorHacks[floorIndex];
  return Boolean(h && h.pwned);
}

export function isWarpBlockEligible(run: RunState, meta: MetaState, blockIndex: number): boolean {
  if (blockIndex < 0) return false;
  if (!hasNode(meta, 'warp_conduit')) return false;
  const startFloor = blockIndex * 5 + 1;
  const endFloor = startFloor + 4;
  if (run.maxUnlockedFloor <= endFloor) return false;
  for (let f = startFloor; f <= endFloor; f++) {
    if (!isFloorPwned(run, f)) return false;
  }
  return true;
}

export function computeWarpBlockSettlement(
  run: RunState,
  meta: MetaState,
  blockIndex: number,
  entryWeight: number,
): { credits: number; exitCount: number; perBallWeight: number } {
  const startFloor = blockIndex * 5 + 1;
  const endFloor = startFloor + 4;
  const globalMult = getGlobalCreditMultiplier(run, meta);
  const baseFission = getExitFissionRate(run, meta);
  const rootBoost = hasNode(meta, 'root_boost') ? 1.3 : 1.0;
  const turboMult = hasNode(meta, 'warp_turbo') ? 1.25 : 1.0;

  let totalCredits = 0;
  let runningThroughput = Math.max(1, entryWeight);

  for (let f = startFloor; f <= endFloor; f++) {
    const base = getFloorBaseReward(f);
    const root: RootProtocol = run.floorHacks[f]?.root ?? 'none';

    let creditFactor: number = ECONOMY.warpYield; // expected pegs + exit payout
    let passRate = 0.88;
    let floorFission = baseFission;

    if (root === 'express') {
      creditFactor *= 0.1;
      passRate = 0.97;
    } else if (root === 'miner') {
      creditFactor *= 3.8 * rootBoost;
      passRate = 0.78;
    } else if (root === 'fission') {
      creditFactor *= 0.91;
      passRate = 0.86;
      floorFission = baseFission + 0.65 * rootBoost;
    }

    totalCredits += base * creditFactor * runningThroughput * globalMult * turboMult;
    runningThroughput = Math.min(1e100, Math.max(1, runningThroughput * passRate * floorFission * (turboMult > 1 ? 1.08 : 1.0)));
  }

  const exitCount = Math.max(1, Math.min(4, Math.round(runningThroughput)));
  const perBallWeight = Math.min(1e100, Math.max(1, Math.round(runningThroughput / exitCount)));

  return {
    credits: Number.isFinite(totalCredits) ? totalCredits : 1e300,
    exitCount,
    perBallWeight,
  };
}

export function getChipSlotLimit(meta: MetaState): number {
  let slots = 1;
  if (hasNode(meta, 'chip_slot_2')) slots += 1;
  if (hasNode(meta, 'chip_slot_3')) slots += 1;
  if (meta.completedDirectives.includes('micro_storm')) slots += 1;
  return Math.min(4, slots);
}

export function buyNeuralNode(meta: MetaState, nodeId: NeuralNodeId): boolean {
  if (meta.neuralNodes.includes(nodeId)) return false;
  const def = NEURAL_NODES.find((n) => n.id === nodeId);
  if (!def) return false;
  if (def.minDeepestFloor && meta.deepestEverFloor < def.minDeepestFloor) return false;
  if (def.requires) {
    for (const req of def.requires) {
      if (!meta.neuralNodes.includes(req)) return false;
    }
  }
  if (meta.coreKeys < def.cost) return false;
  meta.coreKeys -= def.cost;
  meta.neuralNodes.push(nodeId);
  return true;
}

export function unlockChip(meta: MetaState, chipId: ChipId): boolean {
  if (meta.unlockedChips.includes(chipId)) return false;
  if (!CHIP_DEFS.some((c) => c.id === chipId)) return false;
  meta.unlockedChips.push(chipId);
  return true;
}

export function toggleEquippedChip(meta: MetaState, chipId: ChipId): boolean {
  if (!meta.unlockedChips.includes(chipId)) return false;
  const idx = meta.equippedChips.indexOf(chipId);
  if (idx >= 0) {
    meta.equippedChips.splice(idx, 1);
    return true;
  }
  if (meta.equippedChips.length >= getChipSlotLimit(meta)) return false;
  meta.equippedChips.push(chipId);
  return true;
}

export function awardFloorKeys(run: RunState, meta: MetaState, floorIndex: number): number {
  if (floorIndex < 5) return 0;
  let keys = 0;

  if (!meta.claimedFirstEverFloors.includes(floorIndex)) {
    meta.claimedFirstEverFloors.push(floorIndex);
    keys += 1;
    if (floorIndex % 5 === 0) keys += 2;
    if (floorIndex % 10 === 0) keys += 5;
  } else if (floorIndex % 5 === 0 && !run.claimedRunMilestones.includes(floorIndex)) {
    run.claimedRunMilestones.push(floorIndex);
    keys += floorIndex % 10 === 0 ? 3 : 1;
  }

  if (keys > 0 && hasNode(meta, 'key_bonus')) {
    keys = Math.ceil(keys * 1.5);
  }
  meta.coreKeys += keys;
  return keys;
}

export function triggerSoftOverclock(
  run: RunState,
  meta: MetaState,
  rerollSeed: boolean,
): RunState {
  if (!canOverclock(run)) return run;
  meta.overclockCount += 1;
  if (rerollSeed) {
    meta.worldSeed = ((Math.imul(meta.worldSeed, 1664525) + 1013904223) >>> 0) || 2077;
  }
  return createInitialRunState(meta, null);
}

export function startDirective(
  _run: RunState,
  meta: MetaState,
  directiveId: DirectiveId,
): RunState {
  return createInitialRunState(meta, directiveId);
}

export function completeDirective(meta: MetaState, directiveId: DirectiveId): boolean {
  if (!DIRECTIVE_DEFS.some((d) => d.id === directiveId)) return false;
  if (meta.completedDirectives.includes(directiveId)) return false;
  meta.completedDirectives.push(directiveId);
  if (directiveId === 'no_hacks') {
    unlockChip(meta, 'arc_synergy');
  }
  meta.coreKeys += 12;
  return true;
}

export function computeOfflineEarnings(
  lastActiveAt: number,
  nowMs: number,
  smoothedCps: number,
): { elapsedSec: number; credits: number } {
  if (!Number.isFinite(lastActiveAt) || !Number.isFinite(nowMs) || !Number.isFinite(smoothedCps)) {
    return { elapsedSec: 0, credits: 0 };
  }
  const rawSec = (nowMs - lastActiveAt) / 1000;
  if (rawSec <= OFFLINE_MIN_SEC || smoothedCps <= 0) {
    return { elapsedSec: 0, credits: 0 };
  }
  const elapsedSec = Math.min(OFFLINE_MAX_SEC, rawSec);
  const credits = elapsedSec * smoothedCps * OFFLINE_FACTOR;
  return {
    elapsedSec,
    credits: Number.isFinite(credits) ? credits : 0,
  };
}
