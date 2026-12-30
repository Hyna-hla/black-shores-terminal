import { Trial } from './trial';
import { TRAILS,canWear } from './trails';
import {
  CHOSEN_CODENAMES,
  CURSOR_EXIT_EXCLUSION,
  CURSOR_FIELD_RADIUS,
  CURSOR_MAX_HEAT,
  DROPPER_MAX_X,
  DROPPER_MIN_X,
  DROPPER_Y,
  ECONOMY,
  FEVER_BASE_DURATION,
  FEVER_EXTENDED_DURATION,
  FIXED_DT,
  FLOOR_HEIGHT,
  GRAVITY,
  MARBLE_SPECS,
  MAX_SPEED,
  NUDGE_COOLDOWN,
  NUDGE_DOUBLE_WINDOW,
  NUDGE_TILT_LOCK,
  SHAFT_WIDTH,
  SKILL_CHARGE_NEEDED,
  SUPERSONIC_MAX_SPEED,
} from './constants';
import {
  awardFloorKeys,
  buyFloorHack,
  openingWeight,
  buyMarbleUnlock,
  buyNeuralNode,
  buyRunUpgrade,
  canOverclock,
  completeDirective,
  createInitialRunState,
  computeOfflineEarnings,
  computeWarpBlockSettlement,
  getAutoDropRatePerSec,
  getBumperSplitChance,
  getExitFissionRate,
  getFloorBaseReward,
  getFloorHackCost,
  getGlobalCreditMultiplier,
  getMultiDropCount,
  getOrInitFloorHack,
  hasChip,
  hasNode,
  isWarpBlockEligible,
  setFloorRootProtocol,
  setMagazineSlot,
  startDirective,
  toggleEquippedChip,
  triggerSoftOverclock,
  unlockChip,
  type RunUpgradeId,
} from './economy';
import { generateFloorDef, isBossFloor } from './floorGen';
import {
  collideMarbleWithFloor,
  createFloorRuntime,
  getFloorTrueExitCenter,
  updateFloorKinematics,
  type GateContext,
} from './gates';
import { computeRequiredSubsteps, resolveMarblePair } from './geometry';
import { createDefaultSaveData } from './save';
import type {
  ChipId,
  DirectiveId,
  FloorDef,
  FloorRuntime,
  Marble,
  MarbleType,
  MetaState,
  NeuralNodeId,
  RootProtocol,
  RunState,
  SaveData,
  SettingsState,
  SimEvent,
  SkillBranch,
  TelemetryState,
  WarpBeam,
} from './types';

export class GameEngine {
  public trial:Trial|null=null;
  public static forTrial(floor:number) {
    const e=new GameEngine();
    e.trial=new Trial(floor);
    e.run.maxUnlockedFloor=floor;
    e.ensureFloorsUpTo(floor);
    e.skillCharge=e.getSkillChargeNeeded();
    e.settings.cameraMode='focus';
    e.settings.autoSweep=false;
    if(floor===7) {
      // A polarity switch and a true socket swap produce two legible timing windows.
      const level=e.floors.get(7)!;
      Object.assign(level,{gateType:'vortex_holes',title:'真假涡流',code:'VORTEX_HOLES',baseGapWidth:40});
    }
    if (floor===10) {
      const boss=e.floorRuntimes.get(floor)!;
      boss.bossHp=boss.bossMaxHp=e.trial.targets[2];
    }
    return e;
  }
  public run: RunState;
  public meta: MetaState;
  public telemetry: TelemetryState;
  public settings: SettingsState;

  public floors: Map<number, FloorDef> = new Map();
  public floorRuntimes: Map<number, FloorRuntime> = new Map();
  public marbles: Marble[] = [];
  public warpBeams: WarpBeam[] = [];

  public dropperX = SHAFT_WIDTH * 0.5;
  public dropperTargetX = SHAFT_WIDTH * 0.5;
  public dropperSweepPhase = 0;

  public tiltMeter = 0; // 0..100
  public feverTimer = 0;

  public skillCharge = 0;
  public combo = 0;
  public comboTimer = 0;
  public bestCombo = 0;
  public skillTimer = 0;
  public skillFloor = 1;

  public cursorX = 0;
  public cursorY = 0;
  public cursorActive = false;
  public cursorHeat = 0;
  public cursorOverheated = false;

  public nudgeCooldown = 0;
  public nudgeDoubleTimer = 0;
  public nudgeTiltLock = 0;
  private lastNudgeDir: -1 | 1 = 1;
  private readonly nudgedBalls=new Set<number>();

  public smoothedCps = 0;
  public activeChosenMarbleId: number | null = null;
  public lastActiveAt: number;

  private accumulator = 0;
  private autoDropAccum = 0;
  private autoHackerAccum = 0;
  private nextMarbleId = 1;
  private nextBeamId = 1;
  private pendingEvents: SimEvent[] = [];

  private cpsBucketAccum = 0;
  private cpsSecondTimer = 0;
  private cpsBuckets: number[] = [];
  private rngState = 0x12345678;

  constructor(initialSave?: SaveData) {
    const save = initialSave ?? createDefaultSaveData();
    this.run = save.run;
    this.meta = save.meta;
    this.telemetry = save.telemetry;
    this.settings = save.settings;
    this.smoothedCps = save.smoothedCps;
    this.lastActiveAt = save.lastActiveAt;
    this.rngState = (this.meta.worldSeed ^ 0x5bf03635) >>> 0;

    this.ensureFloorsUpTo(Math.max(2, this.run.maxUnlockedFloor));
    // Restore defeated boss floor runtimes
    for (const bf of this.run.bossDefeatedFloors) {
      const rt = this.floorRuntimes.get(bf);
      if (rt) {
        rt.bossDefeated = true;
        rt.bossHp = 0;
      }
    }
  }

  private nextRand(): number {
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState / 4294967296;
  }

  public ensureFloorsUpTo(maxFloor: number): void {
    if (this.floors.has(maxFloor)) return;
    let prevGate = undefined;
    for (let k = 1; k <= maxFloor; k++) {
      let def = this.floors.get(k);
      if (!def) {
        def = generateFloorDef(this.meta.worldSeed, k, prevGate, this.run.activeDirective);
        this.floors.set(k, def);
        this.floorRuntimes.set(k, createFloorRuntime(def));
      }
      if (def.kind === 'normal') {
        prevGate = def.gateType;
      }
    }
  }

  private rebuildTower(): void {
    this.floors.clear();
    this.floorRuntimes.clear();
    this.marbles = [];
    this.warpBeams = [];
    this.activeChosenMarbleId = null;
    this.tiltMeter = 0;
    this.feverTimer = 0;
    this.skillCharge = this.skillTimer = 0;
    this.combo = this.comboTimer = this.bestCombo = 0;
    this.nudgedBalls.clear();
    this.cursorHeat = this.nudgeCooldown = this.nudgeDoubleTimer = this.nudgeTiltLock = 0;
    this.cursorOverheated = this.cursorActive = false;
    this.cpsBuckets.length = this.pendingEvents.length = 0;
    this.cpsSecondTimer = this.cpsBucketAccum = this.smoothedCps = 0;
    this.accumulator = this.autoDropAccum = this.autoHackerAccum = 0;
    this.rngState = (this.meta.worldSeed ^ 0x5bf03635) >>> 0;
    this.ensureFloorsUpTo(Math.max(2, this.run.maxUnlockedFloor));
  }

  public getTrueExitPosition(floorIndex: number): { x: number; y: number; open: boolean; gapWidth: number } {
    this.ensureFloorsUpTo(floorIndex);
    const def = this.floors.get(floorIndex)!;
    const rt = this.floorRuntimes.get(floorIndex)!;
    const hacks = getOrInitFloorHack(this.run, floorIndex);
    return getFloorTrueExitCenter(def, rt, hacks, this.buildGateContext(floorIndex));
  }

  public getSkillChargeNeeded(): number {
    return hasNode(this.meta, 'skill_recharge') ? 65 : SKILL_CHARGE_NEEDED;
  }

  public getFeverDuration(): number {
    return hasNode(this.meta, 'fever_extend') ? FEVER_EXTENDED_DURATION : FEVER_BASE_DURATION;
  }

  public setDropperTargetX(x: number): void {
    this.dropperTargetX = Math.max(DROPPER_MIN_X, Math.min(DROPPER_MAX_X, x));
  }

  public setCursorField(worldX: number, worldY: number, active: boolean): void {
    this.cursorX = worldX;
    this.cursorY = worldY;
    this.cursorActive = active;
  }

  public triggerNudge(viewFloorIndex: number, dir?: -1 | 1): boolean {
    if (this.nudgeTiltLock > 0) return false;

    if (this.nudgeDoubleTimer > 0) {
      this.nudgeTiltLock = NUDGE_TILT_LOCK;
      this.nudgeDoubleTimer = 0;
      this.pendingEvents.push({ type: 'tilt_lock' });
      return false;
    }

    if (this.nudgeCooldown > 0) return false;
    const nudgeDir: -1 | 1 = dir ?? (this.lastNudgeDir === 1 ? -1 : 1);
    this.lastNudgeDir = nudgeDir;
    this.nudgeCooldown = NUDGE_COOLDOWN;
    this.nudgeDoubleTimer = NUDGE_DOUBLE_WINDOW;
    this.nudgedBalls.clear();

    for (const m of this.marbles) {
      if (Math.abs(m.floor - viewFloorIndex) <= 1) {
        if(!this.trial)this.nudgedBalls.add(m.id);
        m.vx += nudgeDir * (145 / Math.sqrt(Math.max(0.5, m.mass)));
        m.vy -= 75 / Math.sqrt(Math.max(0.5, m.mass));
      }
    }
    this.pendingEvents.push({ type: 'nudge', floor: viewFloorIndex, dir: nudgeDir });
    return true;
  }

  public setActiveSkillBranch(branch: SkillBranch): boolean {
    if (this.skillTimer > 0) return false;
    if (branch === 'singularity' && !hasNode(this.meta, 'skill_singularity')) return false;
    if (branch === 'demolition' && !hasNode(this.meta, 'skill_demolition')) return false;
    this.run.activeSkill = branch;
    return true;
  }

  public triggerSkill(viewFloorIndex: number): boolean {
    const needed = this.getSkillChargeNeeded();
    if (this.skillCharge < needed || this.skillTimer > 0) return false;
    this.skillCharge = 0;
    if(!this.trial)this.recordTrail('casts',this.telemetry.casts+1);
    this.skillFloor = Math.max(1, Math.min(this.run.maxUnlockedFloor, viewFloorIndex));
    const branch = this.run.activeSkill;
    this.skillTimer = branch === 'singularity' ? 2.2 : branch === 'demolition' ? 4.0 : 3.5;
    const exitPos = this.getTrueExitPosition(this.skillFloor);
    this.pendingEvents.push({
      type: 'skill_cast',
      branch,
      floor: this.skillFloor,
      x: exitPos.x,
      y: exitPos.y - 45,
    });
    return true;
  }

  public triggerFever(): boolean {
    if (this.tiltMeter < 100 || this.feverTimer > 0) return false;
    this.tiltMeter = 0;
    this.feverTimer = this.getFeverDuration();
    this.pendingEvents.push({ type: 'fever_start', duration: this.feverTimer });
    return true;
  }

  private recordTrail(key:typeof TRAILS[number]['key'],value:number){
    const previous=this.telemetry[key];
    if(value<=previous)return;
    this.telemetry[key]=value;
    for(let i=1;i<TRAILS.length;i++){
      const t=TRAILS[i];
      if(t.key===key&&previous<t.need&&value>=t.need)this.pendingEvents.push({type:'trail_unlocked',index:i});
    }
  }

  public chooseTrail(index:number){
    if(this.trial||index===this.telemetry.trail||!canWear(this.telemetry,index))return false;
    this.telemetry.trail=index;
    return true;
  }

  private pullNextMagazineType(): MarbleType {
    const mag = this.run.magazine;
    if (mag.length === 0) return 'standard';
    const type = mag[this.run.magazineCursor % mag.length];
    this.run.magazineCursor = (this.run.magazineCursor + 1) % mag.length;
    return type;
  }

  private createMarbleEntity(
    type: MarbleType,
    floor: number,
    x: number,
    y: number,
    vx: number,
    vy: number,
    weight = 1,
    radiusOverride?: number,
    pierceStreak = 0,
    isChosen = false,
    codename = '',
  ): Marble {
    const spec = MARBLE_SPECS[type];
    const titan = hasChip(this.meta, 'titan_chassis');
    const micro = this.run.activeDirective === 'micro_storm';

    let r = radiusOverride ?? spec.radius;
    if (micro) r = 5.5;
    else if (titan && !radiusOverride) r *= 1.3;

    const mass = spec.mass * (titan ? 2.0 : 1.0) * (micro ? 0.65 : 1.0);
    return {
      id: this.nextMarbleId++,
      type,
      x: Math.max(r + 2, Math.min(SHAFT_WIDTH - r - 2, x)),
      y,
      vx,
      vy,
      r,
      mass,
      weight: Math.min(1e100, Math.max(1, Math.round(weight))),
      floor,
      ageOnFloor: 0,
      pierceStreak,
      phaseUsedOnFloor: false,
      phasedObstacleId: 0,
      updraftBlowCooldown: 0,
      empBuffTimer: 0,
      rimDwellTimer: 0,
      rimDwellHoleX: 0,
      stuckCheckX: x,
      stuckCheckY: y,
      stuckTimer: 0,
      splitLineage: 0,
      supersonicHits: 0,
      isChosen,
      codename,
      nearMissFlagged: false,
      nearMissMinDist: 999,
      lastHitByMarbleId: 0,
    };
  }

  public manualDrop(overrideX?: number): void {
    if (this.trial) {
      const type=this.trial.takeShot();
      if(!type)return;
      const floor=this.trial.floor;
      const x=Math.max(DROPPER_MIN_X,Math.min(DROPPER_MAX_X,overrideX??this.dropperX));
      this.marbles.push(this.createMarbleEntity(type,floor,x,(floor-1)*FLOOR_HEIGHT+DROPPER_Y,
        22*(this.nextRand()-0.5),55));
      this.telemetry.totalMarblesDropped++;
      return;
    }
    const count = getMultiDropCount(this.run);
    const baseX = overrideX !== undefined
      ? Math.max(DROPPER_MIN_X, Math.min(DROPPER_MAX_X, overrideX))
      : this.dropperX;
    for (let i = 0; i < count; i++) {
      const spread = count > 1 ? (i - (count - 1) * 0.5) * 14 : 0;
      const jitter = (this.nextRand() - 0.5) * 10;
      this.spawnAtF1(baseX + spread + jitter);
    }
  }

  private spawnAtF1(x: number): void {
    const type = this.pullNextMagazineType();
    this.telemetry.totalMarblesDropped += 1;

    // If Warp Block 0 (F1..F5) is active & eligible, intercept cleanly into side-rail laser beam!
    if (this.run.enabledWarpBlocks.includes(0) && isWarpBlockEligible(this.run, this.meta, 0)) {
      this.launchWarpBeam(0, type, 1, 0, false, '');
      return;
    }

    const cap = this.settings.maxActiveMarbles;
    if (this.marbles.length >= cap) {
      // Depth-prioritized entity budget: condense onto an F1 marble (or shallowest marble)
      let target: Marble | undefined;
      for (const m of this.marbles) {
        if (m.floor === 1 && m.y < 220) {
          target = m;
          break;
        }
      }
      if (!target) {
        let minFloor = Infinity;
        for (const m of this.marbles) {
          if (m.floor < minFloor) {
            minFloor = m.floor;
            target = m;
          }
        }
      }
      if (target) {
        target.weight += 1;
        // Preserve magazine build identity on condensed F1 orb
        if (target.floor === 1 && target.y < 140) {
          target.type = type;
        }
        return;
      }
    }

    const vx = (this.nextRand() - 0.5) * 38;
    const vy = 45 + this.nextRand() * 25;
    this.marbles.push(this.createMarbleEntity(type, 1, x, DROPPER_Y, vx, vy, 1));
  }

  private launchWarpBeam(
    blockIndex: number,
    marbleType: MarbleType,
    weight: number,
    pierceStreak: number,
    isChosen: boolean,
    codename: string,
  ): void {
    const fromFloor = blockIndex * 5 + 1;
    const toFloor = fromFloor + 5;
    this.ensureFloorsUpTo(toFloor);
    this.warpBeams.push({
      id: this.nextBeamId++,
      blockIndex,
      fromFloor,
      toFloor,
      side: blockIndex % 2 === 0 ? 'left' : 'right',
      progress: 0,
      duration: 0.2,
      marbleType,
      weight,
      pierceStreak,
      isChosen,
      codename,
    });
  }

  private addCredits(amount: number, recurring = true): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.run.credits = Math.min(1e300, this.run.credits + amount);
    if (recurring) this.cpsBucketAccum += amount;
  }

  private addTilt(amount: number): void {
    if (this.feverTimer > 0 || amount <= 0) return;
    let mult = hasNode(this.meta, 'tilt_charge_1') ? 1.4 : 1.0;
    if (this.run.activeDirective === 'no_hacks') mult *= 2.0;
    this.tiltMeter = Math.min(100, this.tiltMeter + amount * mult);
    if (this.tiltMeter >= 100 && this.settings.autoFever) {
      this.triggerFever();
    }
  }
  private buildGateContext(floorIndex: number): GateContext {
    const hacks = getOrInitFloorHack(this.run, floorIndex);
    const bossDmgMult = this.meta.completedDirectives.includes('boss_gauntlet') ? 2.5 : 1.0;
    return {
      feverActive: this.feverTimer > 0,
      slowMoActive: this.skillTimer > 0 && this.run.activeSkill === 'slowmo',
      demolitionActive: this.skillTimer > 0 && this.run.activeSkill === 'demolition',
      rootProtocol: hacks.root,
      rootBoost: hasNode(this.meta, 'root_boost'),
      riggedSlots: hasChip(this.meta, 'rigged_slots'),
      supersonicBreakDecoys: hasChip(this.meta, 'overdrive_velocity'),
      dirNoHacks: this.run.activeDirective === 'no_hacks',
      dirMicroStorm: this.run.activeDirective === 'micro_storm',
      bossDmgGlobalMult: bossDmgMult,
      prismCascade: hasChip(this.meta, 'prism_cascade'),
    };
  }

  public stepFrame(dtSec: number): SimEvent[] {
    if (!Number.isFinite(dtSec) || dtSec <= 0) return [];
    // Review Focus #1: clamp frame delta to <= 0.1s so tab-resume never freezes or teleports physics
    const clamped = Math.min(0.1, dtSec);
    this.accumulator += clamped;
    let ticks = 0;
    while (this.accumulator >= FIXED_DT && ticks < 6) {
      this.stepFixed(FIXED_DT);
      this.accumulator -= FIXED_DT;
      ticks++;
    }
    const out = this.pendingEvents;
    this.pendingEvents = [];
    return out;
  }

  public stepFixed(dt: number): void {
    this.trial?.tick(dt,this.marbles.length);
    if(this.trial?.done)return;
    const firstEvent = this.pendingEvents.length;
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (!this.comboTimer) this.combo = 0;
    }
    // 1. Update global timers (Fever, Skill, Cursor Heat, Nudge, Auto-Dropper, Auto-Hacker, CPS)
    if (this.feverTimer > 0) {
      this.feverTimer = Math.max(0, this.feverTimer - dt);
      if (this.feverTimer === 0) {
        this.pendingEvents.push({ type: 'fever_end' });
      }
    }
    if (this.skillTimer > 0) {
      this.skillTimer = Math.max(0, this.skillTimer - dt);
    }
    if (this.nudgeCooldown > 0) this.nudgeCooldown = Math.max(0, this.nudgeCooldown - dt);
    if (this.nudgeDoubleTimer > 0) this.nudgeDoubleTimer = Math.max(0, this.nudgeDoubleTimer - dt);
    if (this.nudgeTiltLock > 0) this.nudgeTiltLock = Math.max(0, this.nudgeTiltLock - dt);

    if (this.cursorActive && !this.cursorOverheated) {
      this.cursorHeat = Math.min(CURSOR_MAX_HEAT, this.cursorHeat + dt);
      if (this.cursorHeat >= CURSOR_MAX_HEAT) {
        this.cursorOverheated = true;
      }
    } else {
      this.cursorHeat = Math.max(0, this.cursorHeat - dt * 1.15);
      if (this.cursorOverheated && this.cursorHeat <= 0.4) {
        this.cursorOverheated = false;
      }
    }

    // F1 Dropper rail movement
    if (this.settings.autoSweep) {
      this.dropperSweepPhase += dt * 1.35;
      this.dropperX = 240 + Math.sin(this.dropperSweepPhase) * 165;
    } else {
      this.dropperX += (this.dropperTargetX - this.dropperX) * Math.min(1, dt * 14);
    }

    // Auto-dropper fire loop
    const feverDropMult = this.feverTimer > 0 ? (hasNode(this.meta, 'fever_frenzy') ? 4.5 : 3.0) : 1.0;
    const rate = getAutoDropRatePerSec(this.run) * feverDropMult;
    if(!this.trial) this.autoDropAccum += rate * dt;
    while (this.autoDropAccum >= 1) {
      this.autoDropAccum -= 1;
      this.manualDrop(this.dropperX);
    }

    // Rolling 30s smoothed CPS update
    this.cpsSecondTimer += dt;
    if (this.cpsSecondTimer >= 1.0) {
      this.cpsSecondTimer -= 1.0;
      this.cpsBuckets.push(this.cpsBucketAccum);
      this.cpsBucketAccum = 0;
      if (this.cpsBuckets.length > 30) this.cpsBuckets.shift();
      const sum = this.cpsBuckets.reduce((a, b) => a + b, 0);
      this.smoothedCps = sum / Math.max(10, this.cpsBuckets.length);
    }

    // Auto-Hacker daemon tick (every 0.6s)
    if (hasNode(this.meta, 'auto_hacker') && this.meta.autoHackerEnabled && this.run.activeDirective !== 'no_hacks') {
      this.autoHackerAccum += dt;
      if (this.autoHackerAccum >= 0.6) {
        this.autoHackerAccum = 0;
        this.runAutoHackerTick();
      }
    }

    // 2. Advance active Warp Beams (0.2s laser travel)
    this.stepWarpBeams(dt);

    // 3. Bucket active marbles by floor (per-floor sleep: empty floors cost O(0) physics!)

    let maxSpeedSeen = MAX_SPEED;
    for (const m of this.marbles) {
      const spd = Math.hypot(m.vx, m.vy);
      if (spd > maxSpeedSeen) maxSpeedSeen = spd;
    }

    // All marbles on a floor share this tick's modifiers. Auto-fever can
    // start inside a substep, so refresh the one dynamic flag on use.
    const contexts = new Map<number, GateContext>();
    this.ensureFloorsUpTo(this.run.maxUnlockedFloor);
    for (let k = this.trial?.floor ?? 1; k <= this.run.maxUnlockedFloor; k++) {
      const def = this.floors.get(k)!;
      const rt = this.floorRuntimes.get(k)!;
      const hacks = getOrInitFloorHack(this.run, k);
      const context = this.buildGateContext(k);
      updateFloorKinematics(def, rt, hacks, dt, context, this.pendingEvents);
      contexts.set(k, context);
    }

    if (this.marbles.length === 0) return;

    // 4. Sub-stepped CCD physics on active floors
    const supersonic = hasChip(this.meta, 'overdrive_velocity');
    const substeps = computeRequiredSubsteps(supersonic ? SUPERSONIC_MAX_SPEED : maxSpeedSeen);
    const subDt = dt / substeps;
    const speedCap = supersonic ? SUPERSONIC_MAX_SPEED : MAX_SPEED;
    const globalMult = getGlobalCreditMultiplier(this.run, this.meta);
    const feverCreditMult = this.feverTimer > 0 && hasNode(this.meta, 'fever_frenzy') ? 2.0 : 1.0;
    const titan = hasChip(this.meta, 'titan_chassis');
    const arcSynergy = hasChip(this.meta, 'arc_synergy');
    const prism = hasChip(this.meta, 'prism_cascade');

    const toRemove = new Set<number>();
    const toSpawn: Marble[] = [];

    for (let s = 0; s < substeps; s++) {
      // Group surviving marbles per floor for spatial-hash marble-marble checks
      const byFloor = new Map<number, Marble[]>();
      for (const m of this.marbles) {
        if (toRemove.has(m.id)) continue;
        let list = byFloor.get(m.floor);
        if (!list) {
          list = [];
          byFloor.set(m.floor, list);
        }
        list.push(m);
      }

      // Spatial hash marble-marble collisions (28px cells cover two Titan cluster marbles)
      for (const list of byFloor.values()) {
        if (list.length < 2) continue;
        const grid = new Map<number, Marble[]>();
        for (const m of list) {
          const cx = Math.floor(m.x / 28);
          const cy = Math.floor(m.y / 28);
          for (let ox = -1; ox <= 1; ox++) {
            for (let oy = -1; oy <= 1; oy++) {
              const key = ((cx + ox) << 16) ^ (cy + oy);
              const cell = grid.get(key);
              if (cell) {
                for (const other of cell) {
                  resolveMarblePair(m, other);
                }
              }
            }
          }
          const myKey = (cx << 16) ^ cy;
          let bucket = grid.get(myKey);
          if (!bucket) {
            bucket = [];
            grid.set(myKey, bucket);
          }
          bucket.push(m);
        }
      }

      // Integrate each marble + collide with its floor
      for (const m of this.marbles) {
        if (toRemove.has(m.id)) continue;
        const def = this.floors.get(m.floor);
        const rt = this.floorRuntimes.get(m.floor);
        if (!def || !rt) {
          toRemove.add(m.id);
          continue;
        }

        const hacks = getOrInitFloorHack(this.run, m.floor);
        let ctx = contexts.get(m.floor);
        if (!ctx) {
          ctx = this.buildGateContext(m.floor);
          contexts.set(m.floor, ctx);
        }
        ctx.feverActive = this.feverTimer > 0;

        // Gravity (0 on ZERO_G anomaly floor)
        if (def.kind !== 'zero_g') {
          m.vy += GRAVITY * subDt;
        }

        // Cursor Micro-Gravity Field (with 35px true-exit exclusion zone!)
        if (this.cursorActive && !this.cursorOverheated) {
          const exitInfo = getFloorTrueExitCenter(def, rt, hacks, ctx);
          const cursorDistToExit = Math.hypot(this.cursorX - exitInfo.x, this.cursorY - exitInfo.y);
          const ballDistToExit = Math.hypot(m.x - exitInfo.x, m.y - exitInfo.y);
          if (cursorDistToExit > CURSOR_EXIT_EXCLUSION && ballDistToExit > CURSOR_EXIT_EXCLUSION) {
            const dx = this.cursorX - m.x;
            const dy = this.cursorY - m.y;
            const d = Math.hypot(dx, dy);
            if (d < CURSOR_FIELD_RADIUS && d > 4) {
              const pull = (520 * (1 - d / CURSOR_FIELD_RADIUS)) / Math.max(0.5, m.mass);
              m.vx += (dx / d) * pull * subDt;
              m.vy += (dy / d) * pull * subDt;
            }
          }
        }

        // [E1] Slow-mo gentle exit assist & [E2] Quantum Singularity vortex
        if (this.skillTimer > 0) {
          const exitInfo = getFloorTrueExitCenter(def, rt, hacks, ctx);
          if (this.run.activeSkill === 'slowmo' && exitInfo.open) {
            const dx = exitInfo.x - m.x;
            const dy = exitInfo.y - m.y;
            const d = Math.hypot(dx, dy);
            if (d < 130 && d > 4) {
              m.vx += (dx / d) * 320 * subDt;
            }
          } else if (this.run.activeSkill === 'singularity' && m.floor === this.skillFloor) {
            const vxTarget = exitInfo.x;
            const vyTarget = exitInfo.y - 70;
            const dx = vxTarget - m.x;
            const dy = vyTarget - m.y;
            const d = Math.hypot(dx, dy);
            if (d > 6) {
              m.vx += (dx / d) * 680 * subDt;
              m.vy += (dy / d) * 520 * subDt;
            }
          }
        }

        // Integrate & clamp speed
        m.x += m.vx * subDt;
        m.y += m.vy * subDt;
        const sp = Math.hypot(m.vx, m.vy);
        if (sp > speedCap) {
          const sc = speedCap / sp;
          m.vx *= sc;
          m.vy *= sc;
        }

        m.ageOnFloor += subDt;
        if (m.empBuffTimer > 0) m.empBuffTimer = Math.max(0, m.empBuffTimer - subDt);

        const stepRes = collideMarbleWithFloor(m, def, rt, hacks, subDt, ctx, this.pendingEvents);

        // Each physical impact advances the chain once, independent of condensed weight.
        if (stepRes.hitPeg) {
          this.comboTimer = 1.5;
          this.bestCombo = Math.max(this.bestCombo, ++this.combo);
          if(!this.trial&&this.combo>this.telemetry.comboRecord)this.recordTrail('comboRecord',this.combo);
          if (this.combo % 10 === 0 && this.skillTimer <= 0) stepRes.skillCharge += 5 / m.weight;
        }

        // Credit payout calculation for peg/bumper/boss/vault hits
        const baseFloorVal = getFloorBaseReward(m.floor);
        const spec = MARBLE_SPECS[m.type];
        const rootCreditMult = this.getRootCreditMult(hacks.root);
        const empBoost = m.empBuffTimer > 0 ? 1.6 : 1.0;
        const titanMult = titan ? 3.0 : 1.0;
        const supersonicMult = supersonic ? 1 + m.supersonicHits * 0.08 : 1.0;
        const prismMult = prism
          ? m.pierceStreak >= 2
            ? 2.0
            : m.ageOnFloor > 3.2
              ? 0.85
              : 1.0
          : 1.0;
        const totalMult =
          spec.creditMult *
          rootCreditMult *
          empBoost *
          titanMult *
          supersonicMult *
          prismMult *
          globalMult *
          feverCreditMult *
          m.weight;

        if (stepRes.creditUnits > 0) {
          const earned = baseFloorVal * stepRes.creditUnits * totalMult;
          this.addCredits(earned);
          if (stepRes.hitPeg) {
            this.pendingEvents.push({
              type: 'peg_hit',
              floor: m.floor,
              x: m.x,
              y: m.y,
              credits: earned,
              pierceStreak: m.pierceStreak,
              electrified: rt.slotElectrifiedTimer > 0,
            });
          }
        }

        if (stepRes.hitPeg && supersonic) {
          m.supersonicHits = Math.min(20, m.supersonicHits + 1);
          m.vx *= 1.08;
          m.vy *= 1.08;
        }
        // Re-clamp velocity AFTER collision & Supersonic boost so next substep never exceeds speedCap
        const postSp = Math.hypot(m.vx, m.vy);
        if (postSp > speedCap) {
          const sc = speedCap / postSp;
          m.vx *= sc;
          m.vy *= sc;
        }

        // EMP arc stun & friendly buff
        if (stepRes.triggerEmp) {
          const stunExtra = def.gateType === 'rogue_flippers' ? hacks.h2 * 0.12 : 0;
          rt.empStunTimer = Math.max(rt.empStunTimer, 0.25 + stunExtra);
          this.pendingEvents.push({ type: 'emp_pulse', floor: m.floor, x: m.x, y: m.y, r: 50 });
          const floorList = byFloor.get(m.floor);
          if (floorList) {
            for (const ally of floorList) {
              if (ally.id !== m.id && Math.hypot(ally.x - m.x, ally.y - m.y) <= 56) {
                ally.empBuffTimer = 3.0;
              }
            }
          }
        }

        // Arc Synergy chip: 15% chance to chain spark to up to 2 nearby marbles
        if (arcSynergy && stepRes.hitPeg && this.nextRand() < 0.15) {
          const floorList = byFloor.get(m.floor);
          if (floorList) {
            let chained = 0;
            for (const ally of floorList) {
              if (ally.id !== m.id && Math.hypot(ally.x - m.x, ally.y - m.y) <= 75) {
                this.addCredits(baseFloorVal * 0.15 * totalMult);
                this.skillCharge = Math.min(this.getSkillChargeNeeded(), this.skillCharge + m.weight);
                chained++;
                if (chained >= 2) break;
              }
            }
          }
        }

        // Bumper split upgrade or Cluster mother split on bumper hit
        if (stepRes.hitBumper && m.splitLineage === 0) {
          if (m.type === 'cluster') {
            this.spawnClusterMinis(m, toSpawn);
            m.splitLineage = 1;
          } else if (this.nextRand() < getBumperSplitChance(this.run) && this.marbles.length + toSpawn.length < this.settings.maxActiveMarbles + 16) {
            m.splitLineage = 1;
            const child = this.createMarbleEntity(
              m.type,
              m.floor,
              m.x + 6,
              m.y,
              -m.vx * 0.8 + (this.nextRand() - 0.5) * 80,
              m.vy - 40,
              1,
              Math.max(5.5, m.r * 0.8),
              m.pierceStreak,
            );
            child.splitLineage = 1;
            toSpawn.push(child);
          }
        }

        // 7-7-7 Slot Jackpot bonus shower!
        if (!this.trial && stepRes.spawnSlotBonus && stepRes.spawnSlotBonus > 0) {
          const baseY = (m.floor - 1) * FLOOR_HEIGHT;
          for (let b = 0; b < stepRes.spawnSlotBonus; b++) {
            if (this.marbles.length + toSpawn.length >= this.settings.maxActiveMarbles + 20) break;
            toSpawn.push(
              this.createMarbleEntity(
                'standard',
                m.floor,
                80 + (b / stepRes.spawnSlotBonus) * 320,
                baseY + 50,
                (this.nextRand() - 0.5) * 90,
                90,
                1,
              ),
            );
          }
        }

        if(this.trial && stepRes.bossDmg>0){
          this.trial.score=rt.bossMaxHp-rt.bossHp;
          if(rt.bossDefeated) this.trial.done=true;
        }

        // Boss kill reward handling (runs once right when bossHp hits 0)
        if (!this.trial && def.kind === 'boss' && rt.bossDefeated && !this.run.bossDefeatedFloors.includes(def.floorIndex)) {
          this.handleBossDefeat(def.floorIndex);
        }

        // Skill charge & tilt gain
        if (stepRes.skillCharge > 0 && this.skillTimer <= 0) {
          this.skillCharge = Math.min(this.getSkillChargeNeeded(), this.skillCharge + stepRes.skillCharge * m.weight);
        }
        if (stepRes.tiltGain > 0) {
          this.addTilt(stepRes.tiltGain);
        }

        // Handle breach or gutter outcome
        if (stepRes.outcome === 'breach') {
          if(this.trial) {
            if(def.kind!=='boss') this.trial.score++;
            toRemove.add(m.id);
            this.pendingEvents.push({type:'breach',floor:m.floor,nextFloor:m.floor+1,x:m.x,y:m.y,credits:0,pierceStreak:1,weight:1});
            continue;
          }
          this.recordTrail('breaches',this.telemetry.breaches+1);
          if(this.nudgeCooldown>=NUDGE_COOLDOWN-2&&this.nudgedBalls.has(m.id)){
            // A single nudge can contribute at most one mark, even in multi-shot.
            this.nudgedBalls.clear();
            this.recordTrail('nudgeShots',this.telemetry.nudgeShots+1);
            this.pendingEvents.push({type:'nudge_breach'});
          }
          this.handleMarbleBreach(m, toRemove, toSpawn, totalMult);
          continue;
        }
        if (stepRes.outcome === 'gutter') {
          this.handleMarbleGutter(m, def, hacks, toRemove, toSpawn, totalMult);
          continue;
        }

        // Anti-stuck safeguard (only run on last substep of tick)
        if (s === substeps - 1) {
          const restingInLockDam =
            def.kind === 'normal' &&
            def.gateType === 'charge_lock' &&
            rt.lockOpenTimer <= 0 &&
            m.y > (m.floor - 1) * FLOOR_HEIGHT + 530;
          if (!restingInLockDam) {
            m.stuckTimer += dt;
            if (m.stuckTimer >= 1.2) {
              const moved = Math.hypot(m.x - m.stuckCheckX, m.y - m.stuckCheckY);
              if (moved < 6) {
                const sign = this.nextRand() < 0.5 ? -1 : 1;
                m.vx += sign * 95;
                m.vy -= 125;
              }
              m.stuckCheckX = m.x;
              m.stuckCheckY = m.y;
              m.stuckTimer = 0;
            }
          }
        }
      }
    }

    if (toRemove.size > 0) {
      this.marbles = this.marbles.filter((m) => !toRemove.has(m.id));
    }
    if (toSpawn.length > 0) {
      this.marbles.push(...toSpawn);
    }

    // Track telemetry from emitted events
    for (let i = firstEvent; i < this.pendingEvents.length; i++) {
      const ev = this.pendingEvents[i];
      if (ev.type === 'rim_miss') this.telemetry.nearMisses += 1;
      else if (ev.type === 'friendly_fire') this.telemetry.friendlyFires += 1;
      else if (ev.type === 'decoy_eject') this.telemetry.decoySwallows += 1;
      else if (ev.type === 'updraft_blow') this.telemetry.updraftBlows += 1;
      else if (ev.type === 'gate_slam') this.telemetry.gateSlams += 1;
    }
  }

  private getRootCreditMult(root: RootProtocol): number {
    const boost = hasNode(this.meta, 'root_boost') ? 1.3 : 1.0;
    if (root === 'express') return 0.1;
    if (root === 'miner') return 4.5 * boost;
    return 1.0;
  }

  private spawnClusterMinis(parent: Marble, toSpawn: Marble[]): void {
    const cap = this.settings.maxActiveMarbles + 24;
    for (let i = 0; i < 3; i++) {
      if (this.marbles.length + toSpawn.length >= cap) break;
      const ang = -Math.PI * 0.25 - i * (Math.PI * 0.25);
      const mini = this.createMarbleEntity(
        'standard',
        parent.floor,
        parent.x + Math.cos(ang) * 8,
        parent.y - 6,
        Math.cos(ang) * 165,
        Math.sin(ang) * 165,
        1,
        5,
        parent.pierceStreak,
      );
      mini.splitLineage = 1;
      toSpawn.push(mini);
    }
  }

  private handleBossDefeat(floorIndex: number): void {
    this.run.bossDefeatedFloors.push(floorIndex);
    const hacks = getOrInitFloorHack(this.run, floorIndex);
    hacks.pwned = true;

    const keys = awardFloorKeys(this.run, this.meta, floorIndex);
    let unlockedChip: ChipId | undefined;
    if (floorIndex === 10 && unlockChip(this.meta, 'overdrive_velocity')) unlockedChip = 'overdrive_velocity';
    else if (floorIndex === 20 && unlockChip(this.meta, 'reincarnate_drop')) unlockedChip = 'reincarnate_drop';
    else if (floorIndex === 30 && unlockChip(this.meta, 'titan_chassis')) unlockedChip = 'titan_chassis';
    else if (floorIndex === 40 && unlockChip(this.meta, 'rigged_slots')) unlockedChip = 'rigged_slots';
    else if (floorIndex === 50) {
      this.meta.f50Cleared = true;
      if (unlockChip(this.meta, 'prism_cascade')) unlockedChip = 'prism_cascade';
    } else if (floorIndex === 100) {
      this.meta.f100Cleared = true;
    }

    // Update boss_kill event payload with awarded keys & chip
    for (let i = this.pendingEvents.length - 1; i >= 0; i--) {
      const ev = this.pendingEvents[i];
      if (ev.type === 'boss_kill' && ev.floor === floorIndex) {
        ev.keys = keys;
        ev.unlockedChip = unlockedChip;
        break;
      }
    }

    // Check Directive boss completion targets (DIR-02 F20 Boss, DIR-03 F30 Boss)
    if (this.run.activeDirective === 'micro_storm' && floorIndex >= 20) {
      if (completeDirective(this.meta, 'micro_storm')) {
        this.pendingEvents.push({ type: 'directive_complete', directiveId: 'micro_storm' });
      }
    } else if (this.run.activeDirective === 'boss_gauntlet' && floorIndex >= 30) {
      if (completeDirective(this.meta, 'boss_gauntlet')) {
        this.pendingEvents.push({ type: 'directive_complete', directiveId: 'boss_gauntlet' });
      }
    }
  }

  private handleMarbleBreach(
    m: Marble,
    toRemove: Set<number>,
    toSpawn: Marble[],
    totalMult: number,
  ): void {
    const prevFloor = m.floor;
    const nextFloor = prevFloor + 1;
    const hacks = getOrInitFloorHack(this.run, prevFloor);
    const baseReward = getFloorBaseReward(prevFloor);
    const breachCredits = baseReward * ECONOMY.breach * totalMult;
    this.addCredits(breachCredits);

    // Pierce streak tracking
    if (m.ageOnFloor < 3.2) {
      m.pierceStreak += 1;
    } else {
      m.pierceStreak = 1;
    }

    // Chosen Orb crowning at streak >= 8!
    if (m.pierceStreak >= 8 && !m.isChosen) {
      m.isChosen = true;
      const word = CHOSEN_CODENAMES[m.id % CHOSEN_CODENAMES.length];
      m.codename = `ORB #${String(m.id % 10000).padStart(4, '0')} "${word}"`;
      this.activeChosenMarbleId = m.id;
      this.pendingEvents.push({
        type: 'chosen_crowned',
        floor: nextFloor,
        x: m.x,
        y: (nextFloor - 1) * FLOOR_HEIGHT + 24,
        codename: m.codename,
        streak: m.pierceStreak,
      });
    }

    this.pendingEvents.push({
      type: 'breach',
      floor: prevFloor,
      nextFloor,
      x: m.x,
      y: prevFloor * FLOOR_HEIGHT,
      credits: breachCredits,
      pierceStreak: m.pierceStreak,
      weight: m.weight,
    });

    // Unlock next floor dynamically (never skip ahead past an undefeated Boss floor!)
    if (nextFloor > this.run.maxUnlockedFloor) {
      this.run.maxUnlockedFloor = nextFloor;
      this.ensureFloorsUpTo(this.run.maxUnlockedFloor);
    }
    if (nextFloor > this.meta.deepestEverFloor) {
      this.meta.deepestEverFloor = nextFloor;
    }

    // Award first-clear rewards per cleared floor (Boss floors claim ◆ keys solely in handleBossDefeat)
    if (!this.run.clearedFloors.includes(prevFloor)) {
      this.run.clearedFloors.push(prevFloor);
      const kind = this.floors.get(prevFloor)?.kind;
      if (kind === 'vault' || kind === 'zero_g') hacks.pwned = true;
      const firstCredits = getFloorBaseReward(nextFloor) * ECONOMY.firstClear * getGlobalCreditMultiplier(this.run, this.meta);
      // First clears cannot recur while offline. Exclude their one-time bonus from CPS.
      this.addCredits(firstCredits, false);
      const keys = !isBossFloor(prevFloor, this.run.activeDirective)
        ? awardFloorKeys(this.run, this.meta, prevFloor)
        : 0;

      if (prevFloor === 15) unlockChip(this.meta, 'arc_synergy');
      if (prevFloor === 25) unlockChip(this.meta, 'rigged_slots');

      this.pendingEvents.push({
        type: 'first_breach',
        floor: nextFloor,
        credits: firstCredits,
        keys,
      });

      if (this.run.activeDirective === 'no_hacks' && prevFloor >= 15) {
        if (completeDirective(this.meta, 'no_hacks')) {
          this.pendingEvents.push({ type: 'directive_complete', directiveId: 'no_hacks' });
        }
      }
    }

    // Check if entering an enabled 5-floor Warp Conduit block!
    if ((nextFloor - 1) % 5 === 0) {
      const blockIdx = Math.floor((nextFloor - 1) / 5);
      if (this.run.enabledWarpBlocks.includes(blockIdx) && isWarpBlockEligible(this.run, this.meta, blockIdx)) {
        this.launchWarpBeam(blockIdx, m.type, m.weight, m.pierceStreak, m.isChosen, m.codename);
        toRemove.add(m.id);
        return;
      }
    }

    // Move marble seamlessly into nextFloor top intake
    m.floor = nextFloor;
    m.y = (nextFloor - 1) * FLOOR_HEIGHT + 24;
    m.ageOnFloor = 0;
    m.phaseUsedOnFloor = false;
    m.phasedObstacleId = 0;
    m.updraftBlowCooldown = 0;
    m.rimDwellTimer = 0;
    m.nearMissFlagged = false;
    m.nearMissMinDist = 999;
    m.stuckCheckX = m.x;
    m.stuckCheckY = m.y;
    m.stuckTimer = 0;
    m.vy = Math.max(90, Math.min(260, m.vy + (hacks.root === 'express' ? 75 : 0)));
    m.vx *= 0.65;
    // Weight-proportional Exit Fission + deep-floor unpacking (preserves throughput across 80..240 cap!)
    const rootBoost = hasNode(this.meta, 'root_boost') ? 1.3 : 1.0;
    const fissionExpected = getExitFissionRate(this.run, this.meta) + (hacks.root === 'fission' ? 0.65 * rootBoost : 0);
    const entryWeight = Math.min(1e100, Math.max(1, m.weight));
    const rawTarget = entryWeight * fissionExpected;
    const wholeTarget = Math.floor(rawTarget);
    const fracTarget = rawTarget - wholeTarget;
    const totalTargetWeight = Math.min(1e100, Math.max(1, wholeTarget + (this.nextRand() < fracTarget ? 1 : 0)));

    const deepHeadroom = Math.max(0, this.settings.maxActiveMarbles + 24 - (this.marbles.length + toSpawn.length));
    const desiredPhysical = Math.min(4, totalTargetWeight, deepHeadroom + 1);
    const baseW = Math.floor(totalTargetWeight / desiredPhysical);
    const remW = totalTargetWeight - baseW * desiredPhysical;
    m.weight = Math.min(1e100, Math.max(1, baseW + remW));

    for (let u = 1; u < desiredPhysical; u++) {
      const spreadDir = u % 2 === 1 ? -1 : 1;
      toSpawn.push(
        this.createMarbleEntity(
          m.type,
          nextFloor,
          m.x + spreadDir * (10 + u * 4),
          m.y,
          spreadDir * (45 + u * 18) + (this.nextRand() - 0.5) * 30,
          m.vy,
          Math.max(1, baseW),
          undefined,
          m.pierceStreak,
        ),
      );
    }
  }

  private handleMarbleGutter(
    m: Marble,
    def: FloorDef,
    hacks: { root: RootProtocol },
    toRemove: Set<number>,
    toSpawn: Marble[],
    totalMult: number,
  ): void {
    // Cluster mother bursts into 3 mini-sparks on gutter death!
    if (m.type === 'cluster' && m.splitLineage === 0) {
      m.splitLineage = 1;
      this.spawnClusterMinis(m, toSpawn);
    }

    // [PROTOCOL_MINER]: 35% chance to recycle back to top of THIS floor for another payday!
    if (hacks.root === 'miner' && this.nextRand() < 0.35) {
      m.y = (def.floorIndex - 1) * FLOOR_HEIGHT + 34;
      m.x = 70 + this.nextRand() * (SHAFT_WIDTH - 140);
      m.vx = (this.nextRand() - 0.5) * 60;
      m.vy = 60;
      m.ageOnFloor = 0;
      m.nearMissFlagged = false;
      m.nearMissMinDist = 999;
      return;
    }

      // Reincarnate Drop chip: 25% chance to zap marble straight to top of deepest frontier floor!
    if (hasChip(this.meta, 'reincarnate_drop') && this.nextRand() < 0.25) {
      const frontier = Math.max(1, this.run.maxUnlockedFloor);
      this.ensureFloorsUpTo(frontier);
      const oldFloor = m.floor;
      m.floor = frontier;
      m.y = (frontier - 1) * FLOOR_HEIGHT + 30;
      m.x = 120 + this.nextRand() * 240;
      m.vx = (this.nextRand() - 0.5) * 70;
      m.vy = 85;
      m.ageOnFloor = 0;
      m.phaseUsedOnFloor = false;
      m.phasedObstacleId = 0;
      m.updraftBlowCooldown = 0;
      m.nearMissFlagged = false;
      m.nearMissMinDist = 999;
      this.pendingEvents.push({ type: 'reincarnate', fromFloor: oldFloor, toFloor: frontier, x: m.x, y: m.y });
      return;
    }

    // Standard gutter consolation payout
    const gutter = ECONOMY.gutter+(ECONOMY.starterGutter-ECONOMY.gutter)*openingWeight(m.floor);
    const consolation = getFloorBaseReward(m.floor) * gutter * totalMult;
    this.addCredits(consolation);
    this.pendingEvents.push({ type: 'gutter', floor: m.floor, x: m.x, y: m.y, credits: consolation });

    // Record fallen Chosen Orb in Hall of Fame
    if (m.isChosen) {
      this.telemetry.hallOfFame.unshift({
        codename: m.codename,
        maxFloor: m.floor,
        pierceStreak: m.pierceStreak,
        marbleType: m.type,
        timestamp: Date.now(),
      });
      this.telemetry.hallOfFame.sort((a, b) => b.maxFloor - a.maxFloor || b.pierceStreak - a.pierceStreak);
      this.telemetry.hallOfFame = this.telemetry.hallOfFame.slice(0, 20);
      if (this.activeChosenMarbleId === m.id) this.activeChosenMarbleId = null;
      this.pendingEvents.push({ type: 'chosen_fallen', floor: m.floor, codename: m.codename, streak: m.pierceStreak });
    }

    toRemove.add(m.id);
  }

  private stepWarpBeams(dt: number): void {
    if (this.warpBeams.length === 0) return;
    const remaining: WarpBeam[] = [];
    for (const beam of this.warpBeams) {
      beam.progress += dt / beam.duration;
      if (beam.progress < 1) {
        remaining.push(beam);
        continue;
      }

      // Arrive at destination floor with mathematically settled credits + fission
      const settled = computeWarpBlockSettlement(this.run, this.meta, beam.blockIndex, beam.weight);
      this.addCredits(settled.credits);
      this.pendingEvents.push({
        type: 'warp_beam',
        blockIndex: beam.blockIndex,
        fromFloor: beam.fromFloor,
        toFloor: beam.toFloor,
        credits: settled.credits,
      });

      // Chain into next warp block if also active!
      const nextBlock = beam.blockIndex + 1;
      if (this.run.enabledWarpBlocks.includes(nextBlock) && isWarpBlockEligible(this.run, this.meta, nextBlock)) {
        this.launchWarpBeam(
          nextBlock,
          beam.marbleType,
          settled.exitCount * settled.perBallWeight,
          beam.pierceStreak + 5,
          beam.isChosen,
          beam.codename,
        );
        continue;
      }

      // Spawn unpacked marbles directly at toFloor top intake respecting maxActiveMarbles cap!
      this.ensureFloorsUpTo(beam.toFloor);
      const topY = (beam.toFloor - 1) * FLOOR_HEIGHT + 28;
      const totalExitWeight = Math.min(1e100, settled.exitCount * settled.perBallWeight);
      const cap = this.settings.maxActiveMarbles;

      if (this.marbles.length >= cap && !beam.isChosen) {
        const existingOnFloor = this.marbles.find((x) => x.floor === beam.toFloor);
        if (existingOnFloor) {
          existingOnFloor.weight = Math.min(1e100, existingOnFloor.weight + totalExitWeight);
          continue;
        }
      }

      const spawnCount = this.marbles.length >= cap
        ? 1
        : Math.max(1, Math.min(settled.exitCount, cap - this.marbles.length));
      const baseW = Math.floor(totalExitWeight / spawnCount);
      const remW = totalExitWeight - baseW * spawnCount;

      for (let i = 0; i < spawnCount; i++) {
        const sx = spawnCount === 1 ? 240 : 180 + (i / (spawnCount - 1)) * 120;
        const spawned = this.createMarbleEntity(
          beam.marbleType,
          beam.toFloor,
          sx,
          topY,
          (this.nextRand() - 0.5) * 90,
          150,
          Math.max(1, i === 0 ? baseW + remW : baseW),
          undefined,
          beam.pierceStreak + 3,
          i === 0 && beam.isChosen,
          i === 0 ? beam.codename : '',
        );
        this.marbles.push(spawned);
        if (spawned.isChosen) {
          this.activeChosenMarbleId = spawned.id;
        }
      }
    }
    this.warpBeams = remaining;
  }

  private runAutoHackerTick(): void {
    const budget = this.run.credits * 0.2;
    if (budget <= 0) return;
    let bestFloor = -1;
    let bestSlot: 0 | 1 | 2 = 0;
    let bestCost = Infinity;

    const scanMax = Math.max(1, this.run.maxUnlockedFloor - 1);
    for (let f = 1; f <= scanMax; f++) {
      if (this.floors.get(f)?.kind !== 'normal') continue;
      const h = getOrInitFloorHack(this.run, f);
      const levels: [number, number, number] = [h.h0, h.h1, h.h2];
      for (let s = 0 as 0 | 1 | 2; s < 3; s = (s + 1) as 0 | 1 | 2) {
        if (levels[s] >= 4) continue;
        const cost = getFloorHackCost(f, levels[s], this.meta);
        if (cost <= budget && cost < bestCost) {
          bestCost = cost;
          bestFloor = f;
          bestSlot = s;
        }
      }
    }
    if (bestFloor > 0) {
      this.buyHack(bestFloor, bestSlot);
    }
  }

  // Public player action wrappers
  public buyUpgrade(id: RunUpgradeId): boolean {
    return buyRunUpgrade(this.run, this.meta, id);
  }

  public unlockMarble(type: MarbleType): boolean {
    return buyMarbleUnlock(this.run, this.meta, type);
  }

  public setMagazine(slot: number, type: MarbleType): boolean {
    return setMagazineSlot(this.run, slot, type);
  }

  public buyHack(floorIndex: number, slot: 0 | 1 | 2): boolean {
    if (this.floors.get(floorIndex)?.kind !== 'normal') return false;
    const res = buyFloorHack(this.run, this.meta, floorIndex, slot);
    if (res.newlyPwned) {
      const rt = this.floorRuntimes.get(floorIndex);
      if (rt) rt.pwnedFlashTimer = 1.4;
      this.pendingEvents.push({
        type: 'pwned',
        floor: floorIndex,
        x: 240,
        y: (floorIndex - 1) * FLOOR_HEIGHT + 520,
      });
    }
    return res.bought;
  }

  public setFloorRoot(floorIndex: number, protocol: RootProtocol): boolean {
    return setFloorRootProtocol(this.run, floorIndex, protocol, this.meta);
  }

  public toggleWarpBlock(blockIndex: number): boolean {
    const idx = this.run.enabledWarpBlocks.indexOf(blockIndex);
    if (idx >= 0) {
      this.run.enabledWarpBlocks.splice(idx, 1);
      return true;
    }
    if (!isWarpBlockEligible(this.run, this.meta, blockIndex)) return false;
    this.run.enabledWarpBlocks.push(blockIndex);
    return true;
  }

  public buyNode(id: NeuralNodeId): boolean {
    const ok = buyNeuralNode(this.meta, id);
    if (ok && (id === 'mag_slot_7' || id === 'mag_slot_8')) {
      this.run.magazine.push('standard');
    }
    return ok;
  }

  public toggleChip(id: ChipId): boolean {
    return toggleEquippedChip(this.meta, id);
  }

  public overclock(rerollSeed: boolean): boolean {
    if (!canOverclock(this.run) || this.trial) return false;
    this.run = triggerSoftOverclock(this.run, this.meta, rerollSeed);
    this.rebuildTower();
    return true;
  }

  public beginDirective(id: DirectiveId): void {
    if (!hasNode(this.meta, 'directives_unlock')) return;
    this.run = startDirective(this.run, this.meta, id);
    this.rebuildTower();
  }

  public abandonDirective(): void {
    if (!this.run.activeDirective) return;
    this.run = createInitialRunState(this.meta);
    this.rebuildTower();
  }

  public applyOfflineReturn(nowMs: number): { elapsedSec: number; credits: number } {
    const res = computeOfflineEarnings(this.lastActiveAt, nowMs, this.smoothedCps);
    this.lastActiveAt = nowMs;
    if (res.credits > 0) {
      // Offline income isn't live production. Feeding it back into CPS
      // would multiply the next reward every time the player reopens the tab.
      this.run.credits = Math.min(1e300, this.run.credits + res.credits);
    }
    return res;
  }

  public exportSaveData(nowMs = Date.now(), preserveLastActiveAt = false): SaveData {
    if (!preserveLastActiveAt) {
      this.lastActiveAt = nowMs;
    }
    return {
      version: 2,
      lastActiveAt: this.lastActiveAt,
      smoothedCps: this.smoothedCps,
      run: this.run,
      meta: this.meta,
      telemetry: this.telemetry,
      settings: this.settings,
    };
  }
}
