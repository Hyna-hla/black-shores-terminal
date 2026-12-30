export interface Vec2 {
  x: number;
  y: number;
}

export type MarbleType = 'standard' | 'heavy' | 'emp' | 'seeker' | 'cluster' | 'phase';

export type GateType =
  | 'slide_gate'
  | 'vortex_holes'
  | 'charge_lock'
  | 'updraft_funnel'
  | 'rotating_rings'
  | 'cyber_seesaw'
  | 'rogue_flippers'
  | 'rhythm_stargate';

export type FloorKind = 'normal' | 'boss' | 'vault' | 'zero_g';

export type UpperTemplateId =
  | 'plinko_grid'
  | 'dual_spinners'
  | 'bumper_corridor'
  | 'zigzag_prisms'
  | 'splitter_diamond'
  | 'asymmetric_funnel'
  | 'switches'
  | 'polarity'
  | 'shutters'
  | 'fold';

export type RootProtocol = 'none' | 'express' | 'miner' | 'fission';

export type MutatorId =
  | 'fast_cycle'
  | 'narrow_gap'
  | 'hyper_lips'
  | 'cross_wind'
  | 'guard_paddle'
  | 'overcharge';

export type SkillBranch = 'slowmo' | 'singularity' | 'demolition';

export type ChipId =
  | 'overdrive_velocity'
  | 'reincarnate_drop'
  | 'titan_chassis'
  | 'arc_synergy'
  | 'rigged_slots'
  | 'prism_cascade';

export type DirectiveId = 'no_hacks' | 'micro_storm' | 'boss_gauntlet';

export type NeuralNodeId =
  // Throughput branch (6)
  | 'start_credits_1'
  | 'start_credits_2'
  | 'mag_slot_7'
  | 'mag_slot_8'
  | 'warp_conduit'
  | 'warp_turbo'
  // Hacker branch (6)
  | 'hack_discount_1'
  | 'hack_discount_2'
  | 'pwned_discount'
  | 'hack_cap_5'
  | 'auto_hacker'
  | 'root_boost'
  // Fever & Skill branch (6)
  | 'tilt_charge_1'
  | 'fever_extend'
  | 'fever_frenzy'
  | 'skill_singularity'
  | 'skill_demolition'
  | 'skill_recharge'
  // Core & Meta branch (6)
  | 'global_mult_1'
  | 'global_mult_2'
  | 'key_bonus'
  | 'chip_slot_2'
  | 'chip_slot_3'
  | 'directives_unlock';

export type SlotSymbol = '7' | 'bolt' | 'skull';

export type CameraMode = 'focus' | 'panorama' | 'deepest' | 'chosen';

export interface BiomePalette {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  danger: string;
  bgTint: string;
}

export interface Pin {
  x: number;
  y: number;
  r: number;
  restitution: number;
  kind: 'peg' | 'bumper' | 'charge_node' | 'lip' | 'vault_brick';
  /** Index for charge nodes or vault bricks */
  index?: number;
}

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
  restitution: number;
  kind: 'wall' | 'chute' | 'gate' | 'spinner' | 'lip' | 'flipper' | 'seesaw';
}

export interface SlottedArc {
  cx: number;
  cy: number;
  radius: number;
  thickness: number;
  /** Center angle of the open gap in radians */
  angle: number;
  /** Total angular width of the open gap in radians */
  gapRadians: number;
  restitution: number;
}

export interface SpinnerDef {
  cx: number;
  cy: number;
  radius: number;
  blades: number;
  speed: number;
}

export interface SlotSensorDef {
  x: number;
  y: number;
  r: number;
  reelIndex: 0 | 1 | 2;
}

export interface VaultBrick {
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  alive: boolean;
}

export interface FloorDef {
  floorIndex: number;
  seed: number;
  kind: FloorKind;
  gateType: GateType;
  upperTemplate: UpperTemplateId;
  mutators: MutatorId[];
  biome: BiomePalette;
  title: string;
  code: string;
  pins: Pin[];
  segments: Segment[];
  spinners: SpinnerDef[];
  slotSensors: SlotSensorDef[];
  baseGapWidth: number;
  bossMaxHp: number;
}

export interface FloorRuntime {
  floorIndex: number;
  phaseTime: number;
  slidePhase: number;
  spinnerPhase: number;
  trapPhase:number;
  switchTimer:number;
  switchMask:number;
  empStunTimer: number;
  // Slide gate / Guard paddle
  gateCenterX: number;
  gateVelX: number;
  guardAngle: number;
  // Vortex holes
  trueHoleIndex: 0 | 1 | 2;
  vortexTimer: number;
  vortexWarn: boolean;
  // Charge lock
  lockCharge: number;
  lockNeeded: number;
  lockOpenTimer: number;
  lockJustClosedTimer: number;
  // Updraft funnel
  updraftCycleTimer: number;
  updraftActive: boolean;
  updraftWarn: boolean;
  // Rotating rings
  outerRingAngle: number;
  innerRingAngle: number;
  // Cyber seesaw
  seesawAngle: number;
  seesawAngularVel: number;
  // Rogue flippers
  flipperAngle: number;
  flipperSwingTimer: number;
  flipperCooldown: number;
  // Rhythm stargate (3 stacked bars)
  stargateOpen: [boolean, boolean, boolean];
  // Boss core
  bossHp: number;
  bossMaxHp: number;
  bossDefeated: boolean;
  bossOuterAngle: number;
  bossInnerAngle: number;
  bossShockwaveTimer: number;
  bossShockwaveRadius: number;
  // Anomaly vault
  vaultTimer: number;
  vaultOpen: boolean;
  vaultBricks: VaultBrick[];
  // Anomaly zero-g
  zeroGPulsePhase: number;
  // Upper 7-7-7 slot machine
  slotReels: [SlotSymbol | null, SlotSymbol | null, SlotSymbol | null];
  revealedReels: [SlotSymbol | null, SlotSymbol | null, SlotSymbol | null];
  revealTimer: number;
  slotSensorCooldown: [number, number, number];
  slotShutdownTimer: number;
  slotElectrifiedTimer: number;
  slotTrollTimer: number;
  forcedSlotSymbol?: SlotSymbol | null;
  // Visual flash tracking
  nearMissFlashTimer: number;
  pwnedFlashTimer: number;
  pegFlash: Record<number, number>;
}

export interface FloorHackState {
  h0: number;
  h1: number;
  h2: number;
  root: RootProtocol;
  pwned: boolean;
}

export interface Marble {
  id: number;
  type: MarbleType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  mass: number;
  /** Condensation weight N (scales credits, lock charge, Boss dmg, skill gain, deep unpack) */
  weight: number;
  floor: number;
  ageOnFloor: number;
  pierceStreak: number;
  phaseUsedOnFloor: boolean;
  portalFloor?:number;
  bossHitDelay?:number;
  phasedObstacleId?: number;
  updraftBlowCooldown?: number;
  empBuffTimer: number;
  rimDwellTimer: number;
  rimDwellHoleX: number;
  stuckCheckX: number;
  stuckCheckY: number;
  stuckTimer: number;
  splitLineage: number;
  supersonicHits: number;
  isChosen: boolean;
  codename: string;
  nearMissFlagged: boolean;
  nearMissMinDist: number;
  lastHitByMarbleId: number;
}

export interface WarpBeam {
  id: number;
  blockIndex: number;
  fromFloor: number;
  toFloor: number;
  side: 'left' | 'right';
  progress: number; // 0..1 over 0.2s
  duration: number;
  marbleType: MarbleType;
  weight: number;
  pierceStreak: number;
  isChosen: boolean;
  codename: string;
}

export interface ChosenOrbRecord {
  codename: string;
  maxFloor: number;
  pierceStreak: number;
  marbleType: MarbleType;
  timestamp: number;
}

export interface RunUpgrades {
  dropRate: number;
  multiDrop: number;
  creditMult: number;
  exitFission: number;
  bumperSplit: number;
  magSlots: number;
}

export interface RunState {
  credits: number;
  maxUnlockedFloor: number;
  upgrades: RunUpgrades;
  unlockedMarbles: MarbleType[];
  magazine: MarbleType[];
  magazineCursor: number;
  floorHacks: Record<number, FloorHackState>;
  bossDefeatedFloors: number[];
  clearedFloors: number[];
  claimedRunMilestones: number[];
  enabledWarpBlocks: number[];
  activeSkill: SkillBranch;
  activeDirective: DirectiveId | null;
}

export interface MetaState {
  worldSeed: number;
  coreKeys: number;
  deepestEverFloor: number;
  overclockCount: number;
  claimedFirstEverFloors: number[];
  neuralNodes: NeuralNodeId[];
  unlockedChips: ChipId[];
  equippedChips: ChipId[];
  completedDirectives: DirectiveId[];
  autoHackerEnabled: boolean;
  f50Cleared: boolean;
  f100Cleared: boolean;
}

export interface TelemetryState {
  comboRecord: number;
  breaches: number;
  casts: number;
  nudgeShots: number;
  trail: number;
  nearMisses: number;
  friendlyFires: number;
  decoySwallows: number;
  updraftBlows: number;
  gateSlams: number;
  totalMarblesDropped: number;
  hallOfFame: ChosenOrbRecord[];
}

export interface SettingsState {
  maxActiveMarbles: number;
  muted: boolean;
  volume: number;
  cameraMode: CameraMode;
  autoFever: boolean;
  autoSweep: boolean;
  reduceShake?: boolean;
  reduceFlash?: boolean;
  illustrated?:boolean;
}

export interface SaveData {
  version: number;
  lastActiveAt: number;
  smoothedCps: number;
  run: RunState;
  meta: MetaState;
  telemetry: TelemetryState;
  settings: SettingsState;
}

export type SimEvent =
  | { type: 'trail_unlocked'; index:number }
  | { type: 'nudge_breach' }
  | { type:'trap'; floor:number; x:number; y:number; action:'key'|'unlocked'|'skip'|'return' }
  | { type: 'peg_hit'; floor: number; x: number; y: number; credits: number; pierceStreak: number; electrified?: boolean }
  | { type: 'rim_miss'; floor: number; x: number; y: number; distPx: number; marbleType: MarbleType }
  | { type: 'friendly_fire'; floor: number; x: number; y: number }
  | { type: 'decoy_eject'; floor: number; x: number; y: number }
  | { type: 'updraft_blow'; floor: number; x: number; y: number }
  | { type: 'gate_slam'; floor: number; x: number; y: number }
  | { type: 'lock_charge'; floor: number; x: number; y: number; charge: number; needed: number }
  | { type: 'lock_open'; floor: number; x: number; y: number }
  | { type: 'emp_pulse'; floor: number; x: number; y: number; r: number }
  | { type: 'slot_spin'; floor: number; x: number; y: number; reel: 0 | 1 | 2; symbol: SlotSymbol }
  | { type: 'slot_jackpot'; floor: number; x: number; y: number }
  | { type: 'slot_bolt'; floor: number; x: number; y: number }
  | { type: 'slot_troll'; floor: number; x: number; y: number }
  | { type: 'breach'; floor: number; nextFloor: number; x: number; y: number; credits: number; pierceStreak: number; weight: number }
  | { type: 'first_breach'; floor: number; credits: number; keys: number }
  | { type: 'pwned'; floor: number; x: number; y: number }
  | { type: 'boss_hit'; floor: number; x: number; y: number; dmg: number; hp: number; maxHp: number; siege: boolean }
  | { type: 'boss_shockwave'; floor: number; x: number; y: number }
  | { type: 'boss_kill'; floor: number; x: number; y: number; keys: number; unlockedChip?: ChipId }
  | { type: 'vault_brick_break'; floor: number; x: number; y: number; credits: number }
  | { type: 'fever_start'; duration: number }
  | { type: 'fever_end' }
  | { type: 'skill_cast'; branch: SkillBranch; floor: number; x: number; y: number }
  | { type: 'nudge'; floor: number; dir: -1 | 1 }
  | { type: 'tilt_lock' }
  | { type: 'warp_beam'; blockIndex: number; fromFloor: number; toFloor: number; credits: number }
  | { type: 'chosen_crowned'; floor: number; x: number; y: number; codename: string; streak: number }
  | { type: 'chosen_fallen'; floor: number; codename: string; streak: number }
  | { type: 'reincarnate'; fromFloor: number; toFloor: number; x: number; y: number }
  | { type: 'directive_complete'; directiveId: DirectiveId }
  | { type: 'gutter'; floor: number; x: number; y: number; credits: number };
