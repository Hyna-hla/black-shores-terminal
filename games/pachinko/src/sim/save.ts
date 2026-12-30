import { storage } from '../../../pier';
import { canWear, TRAILS } from './trails';
import { generateFloorDef } from './floorGen';
import { CHIP_DEFS, DIRECTIVE_DEFS, MARBLE_SPECS, NEURAL_NODES } from './constants';
import {
  createInitialMetaState,
  createInitialRunState,
  getChipSlotLimit,
  getFloorHackCap,
  getMaxMagazineSlots,
  getRootUnlockThreshold,
  hasNode,
} from './economy';
import type {
  CameraMode,
  ChipId,
  ChosenOrbRecord,
  DirectiveId,
  FloorHackState,
  MarbleType,
  MetaState,
  NeuralNodeId,
  RootProtocol,
  RunState,
  SaveData,
  SettingsState,
  SkillBranch,
  TelemetryState,
} from './types';

export const SAVE_STORAGE_KEY = 'cyber_pachinko_save_v2';

const VALID_MARBLES = new Set<string>(Object.keys(MARBLE_SPECS));
const VALID_NODES = new Set<string>(NEURAL_NODES.map((n) => n.id));
const VALID_CHIPS = new Set<string>(CHIP_DEFS.map((c) => c.id));
const VALID_DIRECTIVES = new Set<string>(DIRECTIVE_DEFS.map((d) => d.id));
const VALID_ROOTS = new Set<string>(['none', 'express', 'miner', 'fission']);
const VALID_CAMERAS = new Set<string>(['focus', 'panorama', 'deepest', 'chosen']);
const VALID_SKILLS = new Set<string>(['slowmo', 'singularity', 'demolition']);

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  return Math.floor(clampNum(v, min, max, fallback));
}

export function createDefaultTelemetry(): TelemetryState {
  return {
    comboRecord:0,breaches:0,casts:0,nudgeShots:0,trail:0,
    nearMisses: 0,
    friendlyFires: 0,
    decoySwallows: 0,
    updraftBlows: 0,
    gateSlams: 0,
    totalMarblesDropped: 0,
    hallOfFame: [],
  };
}

export function createDefaultSettings(): SettingsState {
  return {
    maxActiveMarbles: 160,
    muted: false,
    volume: 0.65,
    cameraMode: 'focus',
    autoFever: false,
    autoSweep: true,
    illustrated:true,
    reduceShake: false,
    reduceFlash: false,
  };
}

export function createDefaultSaveData(nowMs = Date.now()): SaveData {
  const meta = createInitialMetaState();
  const run = createInitialRunState(meta, null);
  return {
    version: 2,
    lastActiveAt: nowMs,
    smoothedCps: 0,
    run,
    meta,
    telemetry: createDefaultTelemetry(),
    settings: createDefaultSettings(),
  };
}

export function serializeSave(data: SaveData): string {
  return JSON.stringify(data);
}

export function tryParseImportSave(raw: string): SaveData | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const obj = JSON.parse(raw);
    if (obj?.version !== 2 || !obj.run || !obj.meta ||
        !Number.isFinite(obj.run.credits) || !Number.isInteger(obj.run.maxUnlockedFloor) ||
        !Array.isArray(obj.run.magazine) || !Number.isInteger(obj.meta.worldSeed) ||
        !Number.isInteger(obj.meta.deepestEverFloor)) return null;
  } catch {
    return null;
  }
  return deserializeSave(raw);
}

export function deserializeSave(raw: string): SaveData {
  const fallback = createDefaultSaveData();
  if (typeof raw !== 'string' || !raw.trim()) return fallback;

  let parsed: Record<string, unknown>;
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return fallback;
    parsed = obj as Record<string, unknown>;
  } catch {
    return fallback;
  }

  const rawMeta = (parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {}) as Record<string, unknown>;
  const meta: MetaState = {
    worldSeed: clampInt(rawMeta.worldSeed, 1, 0xffffffff, fallback.meta.worldSeed),
    coreKeys: clampInt(rawMeta.coreKeys, 0, 1e12, 0),
    deepestEverFloor: clampInt(rawMeta.deepestEverFloor, 2, 600, 2),
    overclockCount: clampInt(rawMeta.overclockCount, 0, 100000, 0),
    claimedFirstEverFloors: Array.isArray(rawMeta.claimedFirstEverFloors)
      ? rawMeta.claimedFirstEverFloors.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1)
      : [],
    neuralNodes: Array.isArray(rawMeta.neuralNodes)
      ? Array.from(new Set(rawMeta.neuralNodes.filter((x): x is NeuralNodeId => typeof x === 'string' && VALID_NODES.has(x))))
      : [],
    unlockedChips: Array.isArray(rawMeta.unlockedChips)
      ? Array.from(new Set(rawMeta.unlockedChips.filter((x): x is ChipId => typeof x === 'string' && VALID_CHIPS.has(x))))
      : [],
    equippedChips: Array.isArray(rawMeta.equippedChips)
      ? Array.from(new Set(rawMeta.equippedChips.filter((x): x is ChipId => typeof x === 'string' && VALID_CHIPS.has(x))))
      : [],
    completedDirectives: Array.isArray(rawMeta.completedDirectives)
      ? Array.from(new Set(rawMeta.completedDirectives.filter((x): x is DirectiveId => typeof x === 'string' && VALID_DIRECTIVES.has(x))))
      : [],
    autoHackerEnabled: typeof rawMeta.autoHackerEnabled === 'boolean' ? rawMeta.autoHackerEnabled : true,
    f50Cleared: Boolean(rawMeta.f50Cleared),
    f100Cleared: Boolean(rawMeta.f100Cleared),
  };
  // Ensure equipped chips are a subset of unlocked chips and bounded by chip slot limit
  meta.equippedChips = meta.equippedChips
    .filter((c) => meta.unlockedChips.includes(c))
    .slice(0, getChipSlotLimit(meta));

  const rawRun = (parsed.run && typeof parsed.run === 'object' ? parsed.run : {}) as Record<string, unknown>;
  const rawUpg = (rawRun.upgrades && typeof rawRun.upgrades === 'object' ? rawRun.upgrades : {}) as Record<string, unknown>;
  const unlockedMarbles: MarbleType[] = Array.isArray(rawRun.unlockedMarbles)
    ? Array.from(new Set(['standard', ...rawRun.unlockedMarbles.filter((m): m is MarbleType => typeof m === 'string' && VALID_MARBLES.has(m))])) as MarbleType[]
    : ['standard'];

  const hackCap = getFloorHackCap(meta);
  const rootThresh = getRootUnlockThreshold(meta);
  const floorHacks: Record<number, FloorHackState> = {};
  if (rawRun.floorHacks && typeof rawRun.floorHacks === 'object') {
    for (const [k, v] of Object.entries(rawRun.floorHacks as Record<string, unknown>)) {
      const idx = Number(k);
      if (!Number.isInteger(idx) || idx < 1 || idx > 600 || !v || typeof v !== 'object') continue;
      const hv = v as Record<string, unknown>;
      const h0 = clampInt(hv.h0, 0, hackCap, 0);
      const h1 = clampInt(hv.h1, 0, hackCap, 0);
      const h2 = clampInt(hv.h2, 0, hackCap, 0);
      const sum = h0 + h1 + h2;
      const rootStr = sum >= rootThresh && typeof hv.root === 'string' && VALID_ROOTS.has(hv.root)
        ? (hv.root as RootProtocol)
        : 'none';
      floorHacks[idx] = {
        h0,
        h1,
        h2,
        root: rootStr,
        pwned: Boolean(hv.pwned) && (h0 >= 4 && h1 >= 4 && h2 >= 4 || (Array.isArray(rawRun.bossDefeatedFloors) && rawRun.bossDefeatedFloors.includes(idx))),
      };
    }
  }

  let parsedSkill: SkillBranch = typeof rawRun.activeSkill === 'string' && VALID_SKILLS.has(rawRun.activeSkill)
    ? (rawRun.activeSkill as SkillBranch)
    : 'slowmo';
  if (parsedSkill === 'singularity' && !hasNode(meta, 'skill_singularity')) parsedSkill = 'slowmo';
  if (parsedSkill === 'demolition' && !hasNode(meta, 'skill_demolition')) parsedSkill = 'slowmo';

  const run: RunState = {
    credits: clampNum(rawRun.credits, 0, 1e300, 0),
    maxUnlockedFloor: clampInt(rawRun.maxUnlockedFloor, 2, 600, 2),
    upgrades: {
      dropRate: clampInt(rawUpg.dropRate, 0, 40, 0),
      multiDrop: clampInt(rawUpg.multiDrop, 0, 4, 0),
      creditMult: clampInt(rawUpg.creditMult, 0, 120, 0),
      exitFission: clampInt(rawUpg.exitFission, 0, 8, 0),
      bumperSplit: clampInt(rawUpg.bumperSplit, 0, 8, 0),
      magSlots: clampInt(rawUpg.magSlots, 0, 2, 0),
    },
    unlockedMarbles,
    magazine: [],
    magazineCursor: clampInt(rawRun.magazineCursor, 0, 16, 0),
    floorHacks,
    bossDefeatedFloors: Array.isArray(rawRun.bossDefeatedFloors)
      ? rawRun.bossDefeatedFloors.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 600)
      : [],
    clearedFloors: Array.isArray(rawRun.clearedFloors)
      ? rawRun.clearedFloors.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 600)
      : [],
    claimedRunMilestones: Array.isArray(rawRun.claimedRunMilestones)
      ? rawRun.claimedRunMilestones.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 600)
      : [],
    enabledWarpBlocks: Array.isArray(rawRun.enabledWarpBlocks)
      ? rawRun.enabledWarpBlocks.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 120)
      : [],
    activeSkill: parsedSkill,
    activeDirective: typeof rawRun.activeDirective === 'string' && VALID_DIRECTIVES.has(rawRun.activeDirective)
      ? (rawRun.activeDirective as DirectiveId)
      : null,
  };

  // Older runs had no manual hacks on anomalies, making their warp blocks unreachable.
  for (const floor of run.clearedFloors) {
    if (floor < 12 || floor % 7 !== 5) continue;
    const { kind } = generateFloorDef(meta.worldSeed, floor, undefined, run.activeDirective);
    if (kind === 'vault' || kind === 'zero_g') {
      run.floorHacks[floor] = { h0: 0, h1: 0, h2: 0, root: 'none', pwned: true };
    }
  }
  const targetSlots = getMaxMagazineSlots(run, meta);
  const rawMag = Array.isArray(rawRun.magazine) ? rawRun.magazine : [];
  for (let i = 0; i < targetSlots; i++) {
    const entry = rawMag[i];
    if (typeof entry === 'string' && VALID_MARBLES.has(entry) && unlockedMarbles.includes(entry as MarbleType)) {
      run.magazine.push(entry as MarbleType);
    } else {
      run.magazine.push('standard');
    }
  }
  run.magazineCursor %= run.magazine.length;

  const rawTel = (parsed.telemetry && typeof parsed.telemetry === 'object' ? parsed.telemetry : {}) as Record<string, unknown>;
  const hallOfFame: ChosenOrbRecord[] = Array.isArray(rawTel.hallOfFame)
    ? rawTel.hallOfFame
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
        .slice(0, 20)
        .map((r) => ({
          codename: typeof r.codename === 'string' ? r.codename.slice(0, 32) : 'ORB #0000',
          maxFloor: clampInt(r.maxFloor, 1, 10000, 1),
          pierceStreak: clampInt(r.pierceStreak, 1, 1000, 8),
          marbleType: typeof r.marbleType === 'string' && VALID_MARBLES.has(r.marbleType)
            ? (r.marbleType as MarbleType)
            : 'standard',
          timestamp: clampNum(r.timestamp, 0, 1e15, Date.now()),
        }))
    : [];

  const telemetry: TelemetryState = {
    comboRecord:clampInt(rawTel.comboRecord,0,1e12,0),
    breaches:clampInt(rawTel.breaches,0,1e12,0),
    casts:clampInt(rawTel.casts,0,1e12,0),
    nudgeShots:clampInt(rawTel.nudgeShots,0,1e12,0),
    trail:clampInt(rawTel.trail,0,TRAILS.length-1,0),
    nearMisses: clampInt(rawTel.nearMisses, 0, 1e12, 0),
    friendlyFires: clampInt(rawTel.friendlyFires, 0, 1e12, 0),
    decoySwallows: clampInt(rawTel.decoySwallows, 0, 1e12, 0),
    updraftBlows: clampInt(rawTel.updraftBlows, 0, 1e12, 0),
    gateSlams: clampInt(rawTel.gateSlams, 0, 1e12, 0),
    totalMarblesDropped: clampInt(rawTel.totalMarblesDropped, 0, 1e12, 0),
    hallOfFame,
  };
  if(!canWear(telemetry,telemetry.trail))telemetry.trail=0;

  const rawSet = (parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}) as Record<string, unknown>;
  const settings: SettingsState = {
    maxActiveMarbles: clampInt(rawSet.maxActiveMarbles, 80, 240, 160),
    muted: Boolean(rawSet.muted),
    volume: clampNum(rawSet.volume, 0, 1, 0.65),
    cameraMode: typeof rawSet.cameraMode === 'string' && VALID_CAMERAS.has(rawSet.cameraMode)
      ? (rawSet.cameraMode as CameraMode)
      : 'focus',
    autoFever: Boolean(rawSet.autoFever),
    autoSweep: typeof rawSet.autoSweep === 'boolean' ? rawSet.autoSweep : true,
    illustrated:rawSet.illustrated!==false,
    reduceShake: Boolean(rawSet.reduceShake),
    reduceFlash: Boolean(rawSet.reduceFlash),
  };

  return {
    version: 2,
    lastActiveAt: clampNum(parsed.lastActiveAt, 0, 1e15, Date.now()),
    smoothedCps: clampNum(parsed.smoothedCps, 0, 1e300, 0),
    run,
    meta,
    telemetry,
    settings,
  };
}

export function saveToStorage(data: SaveData): boolean {
  try {
    if (typeof storage() !== 'undefined') {
      storage().setItem(SAVE_STORAGE_KEY, serializeSave(data));
      return true;
    }
  } catch {
    // The UI can offer manual export when local storage is unavailable.
  }
  return false;
}

export function loadFromStorage(): SaveData | null {
  try {
    if (typeof storage() === 'undefined') return null;
    const raw = storage().getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    return deserializeSave(raw);
  } catch {
    return null;
  }
}

export function clearStorage(): void {
  try {
    if (typeof storage() !== 'undefined') {
      storage().removeItem(SAVE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage removal errors
  }
}
