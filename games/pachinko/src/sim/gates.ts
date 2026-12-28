import { applyTrap, armorSpeed, bossStage, isTrap, tickTrap } from './traps';
import {
  FLOOR_HEIGHT,
  MARBLE_SPECS,
  MIN_EXIT_GAP,
  NEAR_MISS_RADIUS,
  RIM_DWELL_DURATION,
  RIM_DWELL_RADIUS,
  SHAFT_WIDTH,
} from './constants';
import {
  resolveCirclePin,
  resolveCircleSeesaw,
  resolveCircleSegment,
  resolveCircleSlottedArc,
} from './geometry';
import type {
  FloorDef,
  FloorHackState,
  FloorRuntime,
  Marble,
  Pin,
  RootProtocol,
  Segment,
  SimEvent,
  SlottedArc,
  SlotSymbol,
  VaultBrick,
} from './types';

export interface GateContext {
  feverActive: boolean;
  slowMoActive: boolean;
  demolitionActive: boolean;
  rootProtocol: RootProtocol;
  rootBoost: boolean;
  riggedSlots: boolean;
  supersonicBreakDecoys: boolean;
  dirNoHacks: boolean;
  dirMicroStorm: boolean;
  bossDmgGlobalMult: number;
  prismCascade: boolean;
}

export interface MarbleFloorStepResult {
  outcome: 'none' | 'breach' | 'gutter';
  creditUnits: number;
  skillCharge: number;
  tiltGain: number;
  bossDmg: number;
  triggerEmp?: boolean;
  spawnSlotBonus?: number;
  hitBumper?: boolean;
  hitPeg?: boolean;
}

const VORTEX_XS: [number, number, number] = [96, 240, 384];

function buildVaultBricks(baseY: number): VaultBrick[] {
  const bricks: VaultBrick[] = [];
  const cols = 6;
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      bricks.push({
        x: 78 + c * 64.8,
        y: baseY + 150 + r * 72,
        r: 17,
        hp: 3,
        maxHp: 3,
        alive: true,
      });
    }
  }
  return bricks;
}

export function createFloorRuntime(def: FloorDef): FloorRuntime {
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
  const overcharge = def.mutators.includes('overcharge') ? 4 : 0;
  const slidePhase = (def.seed % 628) / 100;
  return {
    floorIndex: def.floorIndex,
    phaseTime: (def.seed % 1000) / 100,
    slidePhase,
    spinnerPhase: slidePhase,
    trapPhase:0,
    switchMask:0,
    switchTimer:0,
    empStunTimer: 0,
    gateCenterX: SHAFT_WIDTH * 0.5 + Math.sin(slidePhase) * 122,
    gateVelX: 0,
    guardAngle: 0,
    trueHoleIndex: 1,
    vortexTimer: 1.65,
    vortexWarn: false,
    lockCharge: 0,
    lockNeeded: 11 + overcharge,
    lockOpenTimer: 0,
    lockJustClosedTimer: 0,
    updraftCycleTimer: 0.9,
    updraftActive: true,
    updraftWarn: false,
    outerRingAngle: 0,
    innerRingAngle: Math.PI,
    seesawAngle: 0.08,
    seesawAngularVel: 0,
    flipperAngle: 0,
    flipperSwingTimer: 0,
    flipperCooldown: 0,
    stargateOpen: [true, false, true],
    bossHp: def.bossMaxHp,
    bossMaxHp: def.bossMaxHp,
    bossDefeated: def.kind !== 'boss',
    bossOuterAngle: 0,
    bossInnerAngle: Math.PI,
    bossShockwaveTimer: 7.0,
    bossShockwaveRadius: 0,
    vaultTimer: def.kind === 'vault' ? 18.0 : 0,
    vaultOpen: def.kind !== 'vault',
    vaultBricks: def.kind === 'vault' ? buildVaultBricks(baseY) : [],
    zeroGPulsePhase: 0,
    slotReels: [null, null, null],
    revealedReels: [null, null, null],
    revealTimer: 0,
    slotSensorCooldown: [0, 0, 0],
    slotShutdownTimer: 0,
    slotElectrifiedTimer: 0,
    slotTrollTimer: 0,
    forcedSlotSymbol: null,
    nearMissFlashTimer: 0,
    pwnedFlashTimer: 0,
    pegFlash: {},
  };
}

function getEffectiveHacks(hacks: FloorHackState, ctx: GateContext): [number, number, number] {
  if (ctx.dirNoHacks) return [0, 0, 0];
  return [hacks.h0, hacks.h1, hacks.h2];
}

function getMotionSpeedFactor(def: FloorDef, rt: FloorRuntime, ctx: GateContext, hackSlowLv: number): number {
  if (rt.empStunTimer > 0 || rt.slotShutdownTimer > 0) return 0;
  let mult = 1.0 + (def.floorIndex > 5 ? Math.min(0.65, (def.floorIndex - 5) * 0.03) : 0);
  if (def.mutators.includes('fast_cycle')) mult *= 1.3;
  mult *= Math.max(0.32, 1 - hackSlowLv * 0.13);
  if (ctx.rootProtocol === 'express') mult *= ctx.rootBoost ? 0.32 : 0.44;
  else if (ctx.rootProtocol === 'fission') mult *= 1.32;
  if (ctx.slowMoActive) mult *= 0.4;
  return mult;
}

function getEffectiveGapWidth(def: FloorDef, rt: FloorRuntime, ctx: GateContext, widenLv: number, perLv: number): number {
  let gap = def.baseGapWidth + widenLv * perLv;
  if (ctx.rootProtocol === 'express') gap += ctx.rootBoost ? 22 : 16;
  else if (ctx.rootProtocol === 'miner') gap *= 0.78;
  if (rt.slotShutdownTimer > 0) gap += 26;
  if (ctx.feverActive) gap += 12;
  return Math.max(MIN_EXIT_GAP, Math.min(130, gap));
}

export function getFloorTrueExitCenter(
  def: FloorDef,
  rt: FloorRuntime,
  hacks?: FloorHackState,
  ctx?: GateContext,
): { x: number; y: number; open: boolean; gapWidth: number } {
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
  const h1 = hacks && !ctx?.dirNoHacks ? hacks.h1 : 0;

  if (def.kind === 'boss') {
    return { x: 240, y: baseY + 618, open: rt.bossDefeated, gapWidth: 96 };
  }
  if (def.kind === 'vault') {
    return { x: 240, y: baseY + 618, open: rt.vaultOpen, gapWidth: 112 };
  }
  if (def.kind === 'zero_g') {
    return { x: 240, y: baseY + 618, open: true, gapWidth: 88 };
  }

  const fakeCtx: GateContext = ctx ?? {
    feverActive: false,
    slowMoActive: false,
    demolitionActive: false,
    rootProtocol: hacks?.root ?? 'none',
    rootBoost: false,
    riggedSlots: false,
    supersonicBreakDecoys: false,
    dirNoHacks: false,
    dirMicroStorm: false,
    bossDmgGlobalMult: 1,
    prismCascade: false,
  };

  switch (def.gateType) {
    case 'slide_gate':
      return {
        x: rt.gateCenterX,
        y: baseY + 602,
        open: true,
        gapWidth: getEffectiveGapWidth(def, rt, fakeCtx, h1, 6),
      };
    case 'vortex_holes':
      return {
        x: VORTEX_XS[rt.trueHoleIndex],
        y: baseY + 604,
        open: true,
        gapWidth: getEffectiveGapWidth(def, rt, fakeCtx, 0, 0),
      };
    case 'charge_lock':
      return {
        x: 240,
        y: baseY + 606,
        open: rt.lockOpenTimer > 0 || rt.slotShutdownTimer > 0,
        gapWidth: getEffectiveGapWidth(def, rt, fakeCtx, 0, 0) + 18,
      };
    case 'updraft_funnel':
      return {
        x: 240,
        y: baseY + 606,
        open: !rt.updraftActive || rt.slotShutdownTimer > 0 || fakeCtx.feverActive,
        gapWidth: getEffectiveGapWidth(def, rt, fakeCtx, hacks?.h2 ?? 0, 4.5),
      };
    case 'rotating_rings':
      return {
        x: 240,
        y: baseY + 528,
        open: true,
        gapWidth: 48,
      };
    case 'cyber_seesaw':
      return {
        x: 368,
        y: baseY + 612,
        open: rt.seesawAngle < -0.19 || rt.slotShutdownTimer > 0 || fakeCtx.feverActive,
        gapWidth: getEffectiveGapWidth(def, rt, fakeCtx, h1, 5),
      };
    case 'rogue_flippers':
      return {
        x: 240,
        y: baseY + 608,
        open: rt.flipperSwingTimer <= 0,
        gapWidth: getEffectiveGapWidth(def, rt, fakeCtx, 0, 0) + 8,
      };
    case 'rhythm_stargate':
      return {
        x: 240,
        y: baseY + 610,
        open: rt.stargateOpen[2] || rt.slotShutdownTimer > 0 || fakeCtx.feverActive,
        gapWidth: getEffectiveGapWidth(def, rt, fakeCtx, hacks?.h2 ?? 0, 5),
      };
  }
}

export function updateFloorKinematics(
  def: FloorDef,
  rt: FloorRuntime,
  hacks: FloorHackState,
  dt: number,
  ctx: GateContext,
  events: SimEvent[],
): void {
  const [h0, h1, h2] = getEffectiveHacks(hacks, ctx);
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;

  if (rt.revealTimer > 0) rt.revealTimer = Math.max(0, rt.revealTimer - dt);
  if (rt.empStunTimer > 0) rt.empStunTimer = Math.max(0, rt.empStunTimer - dt);
  if (rt.slotShutdownTimer > 0) rt.slotShutdownTimer = Math.max(0, rt.slotShutdownTimer - dt);
  if (rt.slotElectrifiedTimer > 0) rt.slotElectrifiedTimer = Math.max(0, rt.slotElectrifiedTimer - dt);
  if (rt.slotTrollTimer > 0) rt.slotTrollTimer = Math.max(0, rt.slotTrollTimer - dt);
  if (rt.nearMissFlashTimer > 0) rt.nearMissFlashTimer = Math.max(0, rt.nearMissFlashTimer - dt);
  if (rt.pwnedFlashTimer > 0) rt.pwnedFlashTimer = Math.max(0, rt.pwnedFlashTimer - dt);
  if (rt.lockJustClosedTimer > 0) rt.lockJustClosedTimer = Math.max(0, rt.lockJustClosedTimer - dt);

  for (let i = 0; i < 3; i++) {
    if (rt.slotSensorCooldown[i] > 0) {
      rt.slotSensorCooldown[i] = Math.max(0, rt.slotSensorCooldown[i] - dt);
    }
  }
  for (const key of Object.keys(rt.pegFlash)) {
    const idx = Number(key);
    rt.pegFlash[idx] -= dt;
    if (rt.pegFlash[idx] <= 0) delete rt.pegFlash[idx];
  }

  const speedMult = getMotionSpeedFactor(def, rt, ctx, h0);
  rt.phaseTime += dt * (ctx.slowMoActive ? 0.45 : 1.0);
  rt.spinnerPhase += dt * (rt.empStunTimer > 0 ? 0 : ctx.slowMoActive ? 0.45 : 1.0);
  rt.guardAngle += dt * 2.4 * (rt.empStunTimer > 0 ? 0 : ctx.slowMoActive ? 0.4 : 1.0);

  if (def.kind === 'boss') {
    if (!rt.bossDefeated) {
      const spinScale = rt.empStunTimer > 0 ? 0 : ctx.slowMoActive ? 0.45 : 1.0;
      const speed=armorSpeed(rt,ctx);
      rt.bossOuterAngle += dt*speed.outer;
      rt.bossInnerAngle += dt*speed.inner;
      rt.bossShockwaveTimer -= dt * spinScale;
      if (rt.bossShockwaveTimer <= 0) {
        rt.bossShockwaveTimer = [0,7,5.5,4.25][bossStage(rt)];
        rt.bossShockwaveRadius = 10;
        events.push({ type: 'boss_shockwave', floor: def.floorIndex, x: 240, y: baseY + 340 });
      }
      if (rt.bossShockwaveRadius > 0) {
        rt.bossShockwaveRadius += dt * 420;
        if (rt.bossShockwaveRadius > 230) rt.bossShockwaveRadius = 0;
      }
    }
    return;
  }

  if (def.kind === 'vault') {
    if (!rt.vaultOpen) {
      rt.vaultTimer = Math.max(0, rt.vaultTimer - dt);
      if (rt.vaultTimer <= 0) {
        rt.vaultOpen = true;
        events.push({ type: 'lock_open', floor: def.floorIndex, x: 240, y: baseY + 605 });
      }
    }
    return;
  }

  if (def.kind === 'zero_g') {
    rt.zeroGPulsePhase += dt * 2.2;
    return;
  }

  if(isTrap(def.upperTemplate)) tickTrap(def,rt,ctx,dt);
  // Normal 8 gate kinematics
  switch (def.gateType) {
    case 'slide_gate': {
      const freq = 2.55 * speedMult;
      const amp = 122;
      const prevX = rt.gateCenterX;
      if (freq > 0) {
        rt.slidePhase += dt * freq;
        rt.gateCenterX = 240 + Math.sin(rt.slidePhase) * amp;
        rt.gateVelX = dt > 1e-6 ? (rt.gateCenterX - prevX) / dt : 0;
      } else {
        rt.gateVelX = 0;
      }
      break;
    }

    case 'vortex_holes': {
      const cycleSec = (1.65 + h0 * 0.7) / (def.mutators.includes('fast_cycle') ? 1.28 : 1.0);
      const rate = rt.empStunTimer > 0 || rt.slotShutdownTimer > 0 ? 0 : ctx.slowMoActive ? 0.4 : 1.0;
      rt.vortexTimer -= dt * rate;
      rt.vortexWarn = rt.vortexTimer <= 0.45 && rt.vortexTimer > 0;
      if (rt.vortexTimer <= 0) {
        rt.vortexTimer = cycleSec;
        rt.trueHoleIndex = ((rt.trueHoleIndex + 1 + ((def.seed + Math.floor(rt.phaseTime)) % 2)) % 3) as 0 | 1 | 2;
        rt.vortexWarn = false;
      }
      break;
    }

    case 'charge_lock': {
      const overcharge = def.mutators.includes('overcharge') ? 4 : 0;
      const baseNeed = Math.max(3, 11 + overcharge - h0 * 2);
      rt.lockNeeded = ctx.feverActive ? 1 : baseNeed;
      if (rt.lockOpenTimer > 0) {
        rt.lockOpenTimer = Math.max(0, rt.lockOpenTimer - dt);
        if (rt.lockOpenTimer === 0) {
          rt.lockJustClosedTimer = 0.32;
        }
      } else if (rt.lockCharge >= rt.lockNeeded) {
        rt.lockCharge = 0;
        const openDur = 1.15 + h1 * 0.72 + (ctx.rootProtocol === 'express' ? 1.6 : 0);
        rt.lockOpenTimer = openDur;
        events.push({ type: 'lock_open', floor: def.floorIndex, x: 240, y: baseY + 595 });
      }
      break;
    }

    case 'updraft_funnel': {
      const period = (2.1 + h0 * 0.72) / (def.mutators.includes('fast_cycle') ? 1.25 : 1.0);
      const activeDur = Math.max(0.55, 1.38 - h0 * 0.14);
      const rate = rt.empStunTimer > 0 || rt.slotShutdownTimer > 0 ? 0 : ctx.slowMoActive ? 0.4 : 1.0;
      rt.updraftCycleTimer = (rt.updraftCycleTimer + dt * rate) % period;
      rt.updraftActive = rt.updraftCycleTimer >= period - activeDur;
      rt.updraftWarn = !rt.updraftActive && rt.updraftCycleTimer >= period - activeDur - 0.35;
      break;
    }

    case 'rotating_rings': {
      const turbo = def.mutators.includes('overcharge') ? 1.35 : 1.0;
      const outerSpd = 1.75 * speedMult * turbo;
      const innerSpd = -2.55 * speedMult * turbo;
      rt.outerRingAngle += dt * outerSpd;
      rt.innerRingAngle += dt * innerSpd;
      break;
    }

    case 'cyber_seesaw': {
      // Strong spring back toward +0.14 rad (right closed) with damping tuned by h0
      const target = 0.14;
      const springK = 6.8;
      const damping = 3.0 + h0 * 1.15;
      rt.seesawAngularVel += ((target - rt.seesawAngle) * springK - rt.seesawAngularVel * damping) * dt;
      rt.seesawAngle += rt.seesawAngularVel * dt;
      const minAngle = -0.44 + h2 * 0.04;
      const maxAngle = 0.36;
      if (rt.seesawAngle < minAngle) {
        rt.seesawAngle = minAngle;
        rt.seesawAngularVel *= -0.25;
      } else if (rt.seesawAngle > maxAngle) {
        rt.seesawAngle = maxAngle;
        rt.seesawAngularVel *= -0.25;
      }
      break;
    }

    case 'rogue_flippers': {
      if (rt.flipperCooldown > 0) rt.flipperCooldown = Math.max(0, rt.flipperCooldown - dt);
      if (rt.flipperSwingTimer > 0) {
        rt.flipperSwingTimer = Math.max(0, rt.flipperSwingTimer - dt);
        const progress = 1 - rt.flipperSwingTimer / 0.14;
        rt.flipperAngle = Math.sin(progress * Math.PI) * 0.78;
      } else {
        rt.flipperAngle = Math.max(0, rt.flipperAngle - dt * 5.5);
      }
      break;
    }

    case 'rhythm_stargate': {
      const freq = (3.1 / (1 + h1 * 0.16)) * (def.mutators.includes('fast_cycle') ? 1.25 : 1.0) * (ctx.slowMoActive ? 0.45 : 1.0);
      const openThreshold = 0.48 - h0 * 0.16 - (ctx.rootProtocol === 'express' ? 0.45 : 0);
      if (rt.slotShutdownTimer > 0 || ctx.feverActive) {
        rt.stargateOpen = [true, true, true];
      } else if (rt.empStunTimer <= 0) {
        for (let i = 0; i < 3; i++) {
          const wave = Math.sin(rt.phaseTime * freq - i * 1.15);
          rt.stargateOpen[i] = wave > openThreshold;
        }
      }
      break;
    }
  }
}

function rollSlotSymbol(rt: FloorRuntime, seed: number, riggedSlots: boolean): SlotSymbol {
  if (rt.forcedSlotSymbol) {
    const sym = rt.forcedSlotSymbol;
    rt.forcedSlotSymbol = null;
    return sym;
  }
  const r = Math.abs(Math.sin(seed * 12.9898 + rt.phaseTime * 78.233)) % 1;
  // Normal: 28% '7', 34% 'bolt', 38% 'skull' -> ~2.2% 7-7-7 jackpot rate so it feels earned, not constant
  const prev = rt.slotReels.find((s) => s !== null);
  if (riggedSlots && prev && prev !== 'skull' && r < 0.54) return prev;
  if (r < 0.28) return '7';
  if (r < 0.62) return 'bolt';
  return 'skull';
}

export function collideMarbleWithFloor(
  marble: Marble,
  def: FloorDef,
  rt: FloorRuntime,
  hacks: FloorHackState,
  dt: number,
  ctx: GateContext,
  events: SimEvent[],
): MarbleFloorStepResult {
  const [h0, h1, h2] = getEffectiveHacks(hacks, ctx);
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
  const result: MarbleFloorStepResult = {
    outcome: 'none',
    creditUnits: 0,
    skillCharge: 0,
    tiltGain: 0,
    bossDmg: 0,
  };

  const pegCreditFactor = rt.slotElectrifiedTimer > 0 ? 10.0 : 1.0;
  if(marble.bossHitDelay)marble.bossHitDelay=Math.max(0,marble.bossHitDelay-dt);
  if ((marble.updraftBlowCooldown ?? 0) > 0) {
    marble.updraftBlowCooldown = Math.max(0, (marble.updraftBlowCooldown ?? 0) - dt);
  }

  // 1. Shaft left/right boundary walls
  if (marble.x - marble.r < 0) {
    marble.x = marble.r;
    if (marble.vx < 0) marble.vx = -marble.vx * 0.7;
  } else if (marble.x + marble.r > SHAFT_WIDTH) {
    marble.x = SHAFT_WIDTH - marble.r;
    if (marble.vx > 0) marble.vx = -marble.vx * 0.7;
  }
  // Prevent shooting above F1 ceiling
  if (def.floorIndex === 1 && marble.y - marble.r < 8) {
    marble.y = 8 + marble.r;
    if (marble.vy < 0) marble.vy = -marble.vy * 0.5;
  }

  // 2. Cross-wind mutator or DIR-02 micro_storm
  if (def.mutators.includes('cross_wind') || ctx.dirMicroStorm) {
    const windStrength = ctx.dirMicroStorm ? 210 : 130;
    const wind = Math.sin(rt.phaseTime * 1.4) * windStrength;
    marble.vx += (wind / Math.max(0.5, marble.mass)) * dt;
  }

  // 3. Static upper segments
  for (const seg of def.segments) {
    const res = resolveCircleSegment(marble, seg);
    if (res.hit && res.impactSpeed > 40) {
      if (marble.type !== 'phase') {
        result.creditUnits += 0.04 * pegCreditFactor;
      }
      result.skillCharge += 0.35;
    }
  }

  // 4. Upper spinners
  for (const sp of def.spinners) {
    if (Math.abs(marble.y - sp.cy) > sp.radius + marble.r + 4) continue;
    const spinSpeed = rt.empStunTimer > 0 ? 0 : sp.speed * (ctx.slowMoActive ? 0.45 : 1.0);
    const baseAngle = rt.spinnerPhase * sp.speed;
    for (let b = 0; b < sp.blades; b++) {
      const ang = baseAngle + (b * Math.PI * 2) / sp.blades;
      const seg: Segment = {
        x1: sp.cx,
        y1: sp.cy,
        x2: sp.cx + Math.cos(ang) * sp.radius,
        y2: sp.cy + Math.sin(ang) * sp.radius,
        thickness: 4,
        restitution: 0.75,
        kind: 'spinner',
      };
      const distFromHub = Math.min(sp.radius, Math.hypot(marble.x - sp.cx, marble.y - sp.cy));
      const sv = {
        x: -Math.sin(ang) * spinSpeed * distFromHub,
        y: Math.cos(ang) * spinSpeed * distFromHub,
      };
      const res = resolveCircleSegment(marble, seg, sv);
      if (res.hit && res.impactSpeed > 35) {
        if (marble.type !== 'phase') result.creditUnits += 0.08 * pegCreditFactor;
        result.skillCharge += 0.6;
        result.hitPeg = true;
      }
    }
  }

  // 5. Static pins, bumpers, charge nodes
  for (let i = 0; i < def.pins.length; i++) {
    const pin = def.pins[i];
    if (Math.abs(marble.y - pin.y) > marble.r + pin.r + (pin.kind === 'charge_node' ? h2 * 1.5 : 0)) continue;
    const effectivePin: Pin =
      pin.kind === 'charge_node'
        ? { ...pin, r: pin.r + h2 * 1.5 }
        : pin;
    const res = resolveCirclePin(marble, effectivePin);
    // Resolve resting contacts, but only a fresh impact can grant rewards.
    if (res.hit && res.impactSpeed > 15) {
      rt.pegFlash[i] = 0.22;
      if (marble.type === 'emp') {
        result.triggerEmp = true;
      }
      if (pin.kind === 'charge_node' && marble.type !== 'phase') {
        const gain = marble.weight * (marble.type === 'emp' ? 2 : 1);
        rt.lockCharge += gain;
        events.push({
          type: 'lock_charge',
          floor: def.floorIndex,
          x: pin.x,
          y: pin.y,
          charge: Math.min(rt.lockCharge, rt.lockNeeded),
          needed: rt.lockNeeded,
        });
      }
      if (marble.type !== 'phase') {
        const unit = pin.kind === 'bumper' ? 0.08 : 0.045;
        result.creditUnits += unit * pegCreditFactor;
      }
      result.skillCharge += pin.kind === 'bumper' ? 1.5 : 1.0;
      if (pin.kind === 'bumper') result.hitBumper = true;
      result.hitPeg = true;
    }
  }

  if(isTrap(def.upperTemplate)) applyTrap(marble,def,rt,ctx,dt,result,events);
  // 6. Upper 7-7-7 cyber slot sensors (non-colliding trigger rings)
  for (const sensor of def.slotSensors) {
    if (rt.slotSensorCooldown[sensor.reelIndex] > 0) continue;
    const dSq = (marble.x - sensor.x) ** 2 + (marble.y - sensor.y) ** 2;
    if (dSq < (sensor.r + marble.r) ** 2) {
      rt.slotSensorCooldown[sensor.reelIndex] = 1.2;
      const sym = rollSlotSymbol(rt, def.seed + marble.id, ctx.riggedSlots);
      rt.slotReels[sensor.reelIndex] = sym;
      events.push({
        type: 'slot_spin',
        floor: def.floorIndex,
        x: sensor.x,
        y: sensor.y,
        reel: sensor.reelIndex,
        symbol: sym,
      });
      if (rt.slotReels[0] && rt.slotReels[1] && rt.slotReels[2]) {
        const [a, b, c] = rt.slotReels;
        if (a === b && b === c) {
          if (a === '7') {
            rt.slotShutdownTimer = 5.0;
            result.spawnSlotBonus = 10;
            events.push({ type: 'slot_jackpot', floor: def.floorIndex, x: 240, y: baseY + 170 });
          } else if (a === 'bolt') {
            rt.slotElectrifiedTimer = 6.0;
            result.skillCharge += 18;
            events.push({ type: 'slot_bolt', floor: def.floorIndex, x: 240, y: baseY + 170 });
          } else if (a === 'skull') {
            rt.slotTrollTimer = ctx.riggedSlots ? 5.0 : 3.0;
            result.tiltGain += ctx.riggedSlots ? 36 : 18;
            events.push({ type: 'slot_troll', floor: def.floorIndex, x: 240, y: baseY + 170 });
          }
        }
        // Preserve the completed result on screen without blocking the next spin.
        rt.revealedReels = rt.slotReels;
        rt.revealTimer = a === b && b === c ? 1.2 : 0.62;
        rt.slotReels = [null, null, null];
      }
    }
  }

  // 7. Special floor modes: BOSS, VAULT, ZERO_G
  if (def.kind === 'boss') {
    return collideBossFloor(marble, def, rt, ctx, events, result);
  }
  if (def.kind === 'vault') {
    return collideVaultFloor(marble, def, rt, events, result);
  }
  if (def.kind === 'zero_g') {
    return collideZeroGFloor(marble, def, rt, dt, result);
  }

  // 8. Guard Paddle mutator (optional rotating paddle above true exit throat)
  if (def.mutators.includes('guard_paddle') && rt.slotShutdownTimer <= 0 && !ctx.feverActive) {
    const gx = 240;
    const gy = baseY + 492;
    const half = 26;
    const seg: Segment = {
      x1: gx - Math.cos(rt.guardAngle) * half,
      y1: gy - Math.sin(rt.guardAngle) * half,
      x2: gx + Math.cos(rt.guardAngle) * half,
      y2: gy + Math.sin(rt.guardAngle) * half,
      thickness: 4,
      restitution: 0.85,
      kind: 'spinner',
    };
    resolveCircleSegment(marble, seg);
  }

  // 9. Friendly Fire Rim Dwell check (if marble was dwelling on lip and knocked away by another marble)
  const exitInfo = getFloorTrueExitCenter(def, rt, hacks, ctx);
  const distToExit = Math.hypot(marble.x - exitInfo.x, marble.y - exitInfo.y);
  if (distToExit < marble.nearMissMinDist) {
    marble.nearMissMinDist = distToExit;
  }

  if (marble.rimDwellTimer > 0) {
    const movedFromRim = Math.hypot(marble.x - marble.rimDwellHoleX, marble.y - exitInfo.y);
    if (movedFromRim > RIM_DWELL_RADIUS + 18 && marble.lastHitByMarbleId > 0) {
      marble.rimDwellTimer = 0;
      marble.lastHitByMarbleId = 0;
      result.tiltGain += 16;
      rt.nearMissFlashTimer = 0.65;
      events.push({ type: 'friendly_fire', floor: def.floorIndex, x: marble.x, y: marble.y });
    } else if (movedFromRim <= RIM_DWELL_RADIUS + 8 && exitInfo.open) {
      marble.rimDwellTimer -= dt;
      // Gentle swirling pull inward while dwelling on rim
      marble.vx += (exitInfo.x - marble.x) * 3.5 * dt;
      if (marble.rimDwellTimer <= 0) {
        result.outcome = 'breach';
        return result;
      }
    } else {
      marble.rimDwellTimer = 0;
    }
  } else if (
    exitInfo.open &&
    Math.abs(marble.y - (exitInfo.y - 6)) < 16 &&
    Math.abs(Math.abs(marble.x - exitInfo.x) - exitInfo.gapWidth * 0.5) < RIM_DWELL_RADIUS &&
    Math.hypot(marble.vx, marble.vy) < 165
  ) {
    marble.rimDwellTimer = RIM_DWELL_DURATION;
    marble.rimDwellHoleX = exitInfo.x;
    marble.lastHitByMarbleId = 0;
  }

  // 10. Seeker marble homing toward currently open True Exit (radius 110px)
  if (marble.type === 'seeker' && exitInfo.open && distToExit < 110 && distToExit > 4) {
    const strength = 440;
    marble.vx += ((exitInfo.x - marble.x) / distToExit) * strength * dt;
    marble.vy += ((exitInfo.y - marble.y) / distToExit) * strength * 0.4 * dt;
  }

  // 11. Bottom gate-specific geometry & exit evaluation
  const hyperLipScale = def.mutators.includes('hyper_lips') ? 1.25 : 1.0;

  switch (def.gateType) {
    case 'slide_gate':
      return collideSlideGate(marble, def, rt, h1, h2, ctx, hyperLipScale, events, result);
    case 'vortex_holes':
      return collideVortexHoles(marble, def, rt, h1, h2, dt, ctx, events, result);
    case 'charge_lock':
      return collideChargeLock(marble, def, rt, ctx, events, result);
    case 'updraft_funnel':
      return collideUpdraftFunnel(marble, def, rt, h1, h2, dt, ctx, events, result);
    case 'rotating_rings':
      return collideRotatingRings(marble, def, rt, h0, h1, h2, ctx, events, result);
    case 'cyber_seesaw':
      return collideCyberSeesaw(marble, def, rt, h1, dt, ctx, events, result);
    case 'rogue_flippers':
      return collideRogueFlippers(marble, def, rt, h0, h1, h2, ctx, events, result);
    case 'rhythm_stargate':
      return collideRhythmStargate(marble, def, rt, h2, ctx, events, result);
  }
}

function tryPhaseObstacle(marble: Marble, obstacleId: number): boolean {
  if (marble.type !== 'phase') return false;
  if ((marble.phasedObstacleId ?? 0) === obstacleId) return true;
  if (!marble.phaseUsedOnFloor && (marble.phasedObstacleId ?? 0) === 0) {
    marble.phaseUsedOnFloor = true;
    marble.phasedObstacleId = obstacleId;
    return true;
  }
  return false;
}

function finalizeGutter(
  marble: Marble,
  def: FloorDef,
  rt: FloorRuntime,
  exitX: number,
  exitY: number,
  events: SimEvent[],
  result: MarbleFloorStepResult,
): MarbleFloorStepResult {
  result.outcome = 'gutter';
  const nearDist = Math.min(marble.nearMissMinDist, Math.hypot(marble.x - exitX, marble.y - exitY));
  if (nearDist <= NEAR_MISS_RADIUS && !marble.nearMissFlagged) {
    marble.nearMissFlagged = true;
    result.tiltGain += 8;
    rt.nearMissFlashTimer = 0.55;
    events.push({
      type: 'rim_miss',
      floor: def.floorIndex,
      x: marble.x,
      y: marble.y,
      distPx: Math.max(1, Math.round(nearDist - marble.r)),
      marbleType: marble.type,
    });
  }
  return result;
}

function collideSlideGate(
  marble: Marble,
  def: FloorDef,
  rt: FloorRuntime,
  h1: number,
  h2: number,
  ctx: GateContext,
  hyperLipScale: number,
  events: SimEvent[],
  result: MarbleFloorStepResult,
): MarbleFloorStepResult {
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
  const gap = getEffectiveGapWidth(def, rt, ctx, h1, 6);
  const gapL = Math.max(44, rt.gateCenterX - gap * 0.5);
  const gapR = Math.min(SHAFT_WIDTH - 44, rt.gateCenterX + gap * 0.5);
  const yGate = baseY + 590;

  // Slightly sloped sliding bars so balls roll cleanly toward either the gap or side gutters (x<44, x>436)
  const leftBar: Segment = { x1: 42, y1: yGate + 14, x2: gapL, y2: yGate, thickness: 5, restitution: 0.52, kind: 'gate' };
  const rightBar: Segment = { x1: gapR, y1: yGate, x2: SHAFT_WIDTH - 42, y2: yGate + 14, thickness: 5, restitution: 0.52, kind: 'gate' };

  const nearBars = marble.y + marble.r >= yGate - 8 && marble.y - marble.r <= yGate + 22 && (marble.x < gapL || marble.x > gapR);
  const phasedBars = nearBars && tryPhaseObstacle(marble, 1);
  if (!phasedBars) {
    const rL = resolveCircleSegment(marble, leftBar, { x: rt.gateVelX * 0.35, y: 0 });
    const rR = resolveCircleSegment(marble, rightBar, { x: rt.gateVelX * 0.35, y: 0 });
    if ((rL.hit || rR.hit) && marble.type === 'emp') result.triggerEmp = true;
  }

  // Aggressive upturned Guard Lip Bumpers flanking the moving throat (23px clear throat unhacked; shrunk/softened by h2!)
  if (!ctx.feverActive && !ctx.demolitionActive && rt.slotShutdownTimer <= 0) {
    const lipRest = Math.max(0.35, (1.12 - h2 * 0.16) * hyperLipScale);
    const lipRVal = Math.max(4.0, 6.5 - h2 * 0.6);
    const lipKick = Math.max(30, 145 - h2 * 26);
    const lipL: Pin = { x: gapL, y: yGate - 6, r: lipRVal, restitution: lipRest, kind: 'lip' };
    const lipR: Pin = { x: gapR, y: yGate - 6, r: lipRVal, restitution: lipRest, kind: 'lip' };
    const hL = resolveCirclePin(marble, lipL);
    const hR = resolveCirclePin(marble, lipR);
    if (hL.hit) {
      marble.vx -= lipKick / Math.sqrt(marble.mass);
      marble.vy -= 40 / Math.sqrt(marble.mass);
      result.tiltGain += 3;
    }
    if (hR.hit) {
      marble.vx += lipKick / Math.sqrt(marble.mass);
      marble.vy -= 40 / Math.sqrt(marble.mass);
      result.tiltGain += 3;
    }
  }

  if (marble.y >= baseY + 616) {
    if ((marble.x >= gapL - 2 && marble.x <= gapR + 2) || (marble.phasedObstacleId ?? 0) === 1) {
      result.outcome = 'breach';
      return result;
    }
    return finalizeGutter(marble, def, rt, rt.gateCenterX, yGate, events, result);
  }
  return result;
}

function collideVortexHoles(
  marble: Marble,
  def: FloorDef,
  rt: FloorRuntime,
  h1: number,
  h2: number,
  dt: number,
  ctx: GateContext,
  events: SimEvent[],
  result: MarbleFloorStepResult,
): MarbleFloorStepResult {
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
  const socketY = baseY + 604;

  // Triangular dividers between the 3 sockets so marbles never perch between holes
  const dividers: Segment[] = [
    { x1: 168, y1: baseY + 540, x2: 146, y2: baseY + 612, thickness: 5, restitution: 0.65, kind: 'chute' },
    { x1: 168, y1: baseY + 540, x2: 190, y2: baseY + 612, thickness: 5, restitution: 0.65, kind: 'chute' },
    { x1: 312, y1: baseY + 540, x2: 290, y2: baseY + 612, thickness: 5, restitution: 0.65, kind: 'chute' },
    { x1: 312, y1: baseY + 540, x2: 334, y2: baseY + 612, thickness: 5, restitution: 0.65, kind: 'chute' },
  ];
  for (const d of dividers) resolveCircleSegment(marble, d);

  const trueX = VORTEX_XS[rt.trueHoleIndex];
  const speed = Math.hypot(marble.vx, marble.vy);
  const trollMult = rt.slotTrollTimer > 0 ? 1.85 : 1.0;

  for (let i = 0; i < 3; i++) {
    const sx = VORTEX_XS[i];
    const dx = sx - marble.x;
    const dy = socketY - marble.y;
    const dist = Math.hypot(dx, dy);

    if (i === rt.trueHoleIndex) {
      // Narrow rim deflector pins guard the true socket until hacked with h2
      if (!ctx.feverActive && rt.slotShutdownTimer <= 0 && h2 < 3) {
        const rimR = Math.max(4, 6.5 - h2 * 0.8);
        resolveCirclePin(marble, { x: sx - 20, y: socketY - 8, r: rimR, restitution: 0.98, kind: 'lip' });
        resolveCirclePin(marble, { x: sx + 20, y: socketY - 8, r: rimR, restitution: 0.98, kind: 'lip' });
      }
      // Optional true-hole gentle guide pull from h2
      if (h2 > 0 && dist < 85 && dist > 4) {
        const pull = (65 + h2 * 48) * (ctx.rootProtocol === 'express' ? 1.5 : 1.0);
        marble.vx += (dx / dist) * pull * dt;
        marble.vy += (dy / dist) * pull * dt;
      }
      if (dist < 19 || (marble.y >= baseY + 615 && Math.abs(marble.x - sx) < 24)) {
        result.outcome = 'breach';
        return result;
      }
    } else {
      // Hungry Crimson Decoy Vortex!
      const isFlipped = ctx.feverActive || (ctx.supersonicBreakDecoys && speed > 760);
      if (!isFlipped && dist < 115 && dist > 6) {
        const seekerGreed = marble.type === 'seeker' ? 1.5 : 1.0;
        const decoyPull = Math.max(70, (420 - h1 * 68) * trollMult * seekerGreed);
        marble.vx += (dx / dist) * decoyPull * dt;
        marble.vy += (dy / dist) * decoyPull * dt;
      }
      if (dist < 28 || (marble.y >= baseY + 614 && Math.abs(marble.x - sx) < 44)) {
        if (isFlipped) {
          // CYBER FEVER / SUPERSONIC SMASH: decoy flips into green bounce pad toward true hole!
          marble.y = socketY - 26;
          marble.vy = -370;
          marble.vx = (trueX - sx) * 1.15;
          return result;
        }
        result.tiltGain += 10;
        rt.nearMissFlashTimer = 0.55;
        events.push({ type: 'decoy_eject', floor: def.floorIndex, x: sx, y: socketY });
        result.outcome = 'gutter';
        return result;
      }
    }
  }

  if (marble.y >= baseY + 618) {
    return finalizeGutter(marble, def, rt, trueX, socketY, events, result);
  }
  return result;
}

function collideChargeLock(
  marble: Marble,
  def: FloorDef,
  rt: FloorRuntime,
  ctx: GateContext,
  events: SimEvent[],
  result: MarbleFloorStepResult,
): MarbleFloorStepResult {
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
  const open = rt.lockOpenTimer > 0 || rt.slotShutdownTimer > 0;

  // Funnel walls guiding into the central V-basin, with side overflow gaps (x<38, x>442)
  const chutes: Segment[] = [
    { x1: 42, y1: baseY + 528, x2: 185, y2: baseY + 588, thickness: 5, restitution: 0.45, kind: 'chute' },
    { x1: SHAFT_WIDTH - 42, y1: baseY + 528, x2: 295, y2: baseY + 588, thickness: 5, restitution: 0.45, kind: 'chute' },
  ];
  for (const c of chutes) resolveCircleSegment(marble, c);

  if (!open) {
    // Shallow V-tray laser barrier holds 15-25 marbles trembling in a pile until the lock opens!
    const vLeft: Segment = { x1: 182, y1: baseY + 588, x2: 240, y2: baseY + 602, thickness: 5, restitution: 0.22, kind: 'gate' };
    const vRight: Segment = { x1: 298, y1: baseY + 588, x2: 240, y2: baseY + 602, thickness: 5, restitution: 0.22, kind: 'gate' };

    const nearTray = marble.y + marble.r >= baseY + 580 && Math.abs(marble.x - 240) < 62;
    const phased = nearTray && tryPhaseObstacle(marble, 1);
    const hitLeft = !phased && resolveCircleSegment(marble, vLeft).hit;
    const hitRight = !phased && resolveCircleSegment(marble, vRight).hit;
    if (hitLeft || hitRight) {
      if (marble.pierceStreak >= 3 || ctx.demolitionActive) {
        // Siege Ram or Demolition Fireball blasts the lock straight open!
        rt.lockCharge = rt.lockNeeded;
      } else if (marble.type === 'emp') {
        result.triggerEmp = true;
      }
      if (rt.lockJustClosedTimer > 0) {
        result.tiltGain += 12;
        events.push({ type: 'gate_slam', floor: def.floorIndex, x: marble.x, y: marble.y });
      }
    }
  }

  if (marble.y >= baseY + 616) {
    if (Math.abs(marble.x - 240) <= 58 && (open || (marble.phasedObstacleId ?? 0) === 1)) {
      result.outcome = 'breach';
      return result;
    }
    return finalizeGutter(marble, def, rt, 240, baseY + 600, events, result);
  }
  return result;
}

function collideUpdraftFunnel(
  marble: Marble,
  def: FloorDef,
  rt: FloorRuntime,
  h1: number,
  h2: number,
  dt: number,
  ctx: GateContext,
  events: SimEvent[],
  result: MarbleFloorStepResult,
): MarbleFloorStepResult {
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
  const gap = getEffectiveGapWidth(def, rt, ctx, h2, 4.5);
  const gapL = 240 - gap * 0.5;
  const gapR = 240 + gap * 0.5;

  // Funnel with side gutter escape zones at x < 64 and x > 416
  const funnelL: Segment = { x1: 64, y1: baseY + 522, x2: gapL, y2: baseY + 602, thickness: 5, restitution: 0.6, kind: 'chute' };
  const funnelR: Segment = { x1: SHAFT_WIDTH - 64, y1: baseY + 522, x2: gapR, y2: baseY + 602, thickness: 5, restitution: 0.6, kind: 'chute' };
  resolveCircleSegment(marble, funnelL);
  resolveCircleSegment(marble, funnelR);

  // Updraft anti-gravity pulse jet right over the funnel throat (stronger & wider!)
  if (rt.updraftActive && rt.slotShutdownTimer <= 0 && !ctx.feverActive) {
    if (Math.abs(marble.x - 240) < gap * 1.4 && marble.y > baseY + 455 && marble.y < baseY + 615) {
      const trollMult = rt.slotTrollTimer > 0 ? 1.6 : 1.0;
      const force = Math.max(520, (3400 - h1 * 520) * trollMult) / Math.max(0.5, marble.mass);
      marble.vy -= force * dt;
      marble.vx += ((marble.x >= 240 ? 1 : -1) * 240) / Math.max(0.5, marble.mass) * dt;
      if (marble.y > baseY + 565 && marble.vy < -60 && (marble.updraftBlowCooldown ?? 0) <= 0) {
        marble.updraftBlowCooldown = 0.85;
        result.tiltGain += 5;
        events.push({ type: 'updraft_blow', floor: def.floorIndex, x: marble.x, y: marble.y });
      }
    }
  }
  // Funnel throat guard lips when unhacked
  if (!ctx.feverActive && rt.slotShutdownTimer <= 0 && h2 < 3) {
    resolveCirclePin(marble, { x: gapL + 1, y: baseY + 598, r: 5.5, restitution: 1.0, kind: 'lip' });
    resolveCirclePin(marble, { x: gapR - 1, y: baseY + 598, r: 5.5, restitution: 1.0, kind: 'lip' });
  }

  if (marble.y >= baseY + 616) {
    if (marble.x >= gapL - 3 && marble.x <= gapR + 3) {
      result.outcome = 'breach';
      return result;
    }
    return finalizeGutter(marble, def, rt, 240, baseY + 602, events, result);
  }
  return result;
}

function collideRotatingRings(
  marble: Marble,
  def: FloorDef,
  rt: FloorRuntime,
  h0: number,
  h1: number,
  h2: number,
  ctx: GateContext,
  events: SimEvent[],
  result: MarbleFloorStepResult,
): MarbleFloorStepResult {
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
  const cx = 240;
  const cy = baseY + 528;
  const speedMult = getMotionSpeedFactor(def, rt, ctx, h0);
  const turbo = def.mutators.includes('overcharge') ? 1.35 : 1.0;

  const extraGap = h1 * 0.13 + (ctx.rootProtocol === 'express' ? 0.35 : 0) + (rt.slotShutdownTimer > 0 ? 0.65 : 0) + (ctx.feverActive ? 0.28 : 0);
  const restScale = Math.max(0.35, 1 - h2 * 0.14);

  const outerArc: SlottedArc = {
    cx,
    cy,
    radius: 84,
    thickness: 4,
    angle: rt.outerRingAngle,
    gapRadians: Math.min(2.1, 0.4 + extraGap),
    restitution: 0.78,
  };
  const innerArc: SlottedArc = {
    cx,
    cy,
    radius: 48,
    thickness: 4,
    angle: rt.innerRingAngle,
    gapRadians: Math.min(2.0, 0.64 + extraGap),
    restitution: 0.75,
  };

  // Phase marble passes completely through the outer ring wall across substeps
  const distToCenter = Math.hypot(marble.x - cx, marble.y - cy);
  const nearOuter = Math.abs(distToCenter - outerArc.radius) < marble.r + outerArc.thickness + 2;
  if (!(nearOuter && tryPhaseObstacle(marble, 1))) {
    const hitO = resolveCircleSlottedArc(marble, outerArc, 1.75 * speedMult * turbo, restScale);
    if (hitO.hit && marble.type === 'emp') result.triggerEmp = true;
  }

  const hitI = resolveCircleSlottedArc(marble, innerArc, -2.55 * speedMult * turbo, restScale);
  if (hitI.hit && marble.type === 'emp') result.triggerEmp = true;

  // Reaching the Quantum Core in the center breaches into the next floor!
  if (distToCenter < 19) {
    result.outcome = 'breach';
    return result;
  }

  if (marble.y >= baseY + 622) {
    return finalizeGutter(marble, def, rt, cx, cy, events, result);
  }
  return result;
}

function collideCyberSeesaw(
  marble: Marble,
  def: FloorDef,
  rt: FloorRuntime,
  h1: number,
  _dt: number,
  ctx: GateContext,
  events: SimEvent[],
  result: MarbleFloorStepResult,
): MarbleFloorStepResult {
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
  const cx = 240;
  const cy = baseY + 548;
  const halfLen = 108;
  const sRes = resolveCircleSeesaw(marble, cx, cy, halfLen, rt.seesawAngle, rt.seesawAngularVel, 5);
  if (sRes.hit) {
    // Convert linear torque impulse into seesaw angular acceleration
    rt.seesawAngularVel += sRes.torqueImpulse * 0.00018;
    if (marble.type === 'emp') result.triggerEmp = true;
  }

  const gap = getEffectiveGapWidth(def, rt, ctx, h1, 5);
  const exitX = 368;
  const open = rt.seesawAngle < -0.19 || rt.slotShutdownTimer > 0 || ctx.feverActive;
  // Right-side shutter gate controlled by seesaw tilt
  if (!open) {
    const shutter: Segment = {
      x1: exitX - gap * 0.6,
      y1: baseY + 602,
      x2: exitX + gap * 0.6,
      y2: baseY + 602,
      thickness: 5,
      restitution: 0.65,
      kind: 'gate',
    };
    const nearShutter = marble.y + marble.r >= baseY + 594 && Math.abs(marble.x - exitX) < gap * 0.6;
    if (!(nearShutter && tryPhaseObstacle(marble, 1))) {
      resolveCircleSegment(marble, shutter);
    }
  }

  if (marble.y >= baseY + 618) {
    if (Math.abs(marble.x - exitX) <= gap * 0.55 && (open || (marble.phasedObstacleId ?? 0) === 1)) {
      result.outcome = 'breach';
      return result;
    }
    return finalizeGutter(marble, def, rt, exitX, baseY + 604, events, result);
  }
  return result;
}

function collideRogueFlippers(
  marble: Marble,
  def: FloorDef,
  rt: FloorRuntime,
  h0: number,
  h1: number,
  h2: number,
  ctx: GateContext,
  events: SimEvent[],
  result: MarbleFloorStepResult,
): MarbleFloorStepResult {
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
  const gap = getEffectiveGapWidth(def, rt, ctx, 0, 0) + 8;
  const gapL = 240 - gap * 0.5;
  const gapR = 240 + gap * 0.5;

  const funnelL: Segment = { x1: 42, y1: baseY + 516, x2: gapL, y2: baseY + 604, thickness: 5, restitution: 0.58, kind: 'chute' };
  const funnelR: Segment = { x1: SHAFT_WIDTH - 42, y1: baseY + 516, x2: gapR, y2: baseY + 604, thickness: 5, restitution: 0.58, kind: 'chute' };
  resolveCircleSegment(marble, funnelL);
  resolveCircleSegment(marble, funnelR);

  // Trigger AI flipper swing if marble enters throat sensor (menacing 0.26s base CD!)
  const inSensor = Math.abs(marble.x - 240) < 78 && marble.y > baseY + 505 && marble.y < baseY + 590;
  if (
    inSensor &&
    rt.flipperCooldown <= 0 &&
    rt.flipperSwingTimer <= 0 &&
    rt.empStunTimer <= 0 &&
    rt.slotShutdownTimer <= 0 &&
    !ctx.feverActive
  ) {
    rt.flipperSwingTimer = 0.14;
    rt.flipperCooldown = 0.26 + h0 * 0.14 + (ctx.rootProtocol === 'express' ? 0.45 : 0);
  }

  // Twin hinged flippers mounted at (176, baseY+568) and (304, baseY+568)
  const pivotY = baseY + 568;
  const flen = 54;
  const ang = rt.flipperAngle;
  const whackVy = rt.flipperSwingTimer > 0 ? -(560 - h1 * 72) : 0;

  const leftFlipper: Segment = {
    x1: 176,
    y1: pivotY,
    x2: 176 + Math.cos(-ang) * flen,
    y2: pivotY + Math.sin(-ang) * flen,
    thickness: 5,
    restitution: 0.85,
    kind: 'flipper',
  };
  const rightFlipper: Segment = {
    x1: 304,
    y1: pivotY,
    x2: 304 - Math.cos(-ang) * flen,
    y2: pivotY + Math.sin(-ang) * flen,
    thickness: 5,
    restitution: 0.85,
    kind: 'flipper',
  };

  if (rt.slotShutdownTimer <= 0) {
    const hL = resolveCircleSegment(marble, leftFlipper, { x: 40, y: whackVy });
    const hR = resolveCircleSegment(marble, rightFlipper, { x: -40, y: whackVy });
    if (hL.hit || hR.hit) {
      if (marble.type === 'emp') {
        rt.empStunTimer = Math.max(rt.empStunTimer, 0.35 + h2 * 0.15);
        result.triggerEmp = true;
      } else if (rt.flipperSwingTimer > 0) {
        result.tiltGain += 4;
      }
    }
  }

  if (marble.y >= baseY + 616) {
    if (marble.x >= gapL - 3 && marble.x <= gapR + 3) {
      result.outcome = 'breach';
      return result;
    }
    return finalizeGutter(marble, def, rt, 240, baseY + 604, events, result);
  }
  return result;
}

function collideRhythmStargate(
  marble: Marble,
  def: FloorDef,
  rt: FloorRuntime,
  h2: number,
  ctx: GateContext,
  events: SimEvent[],
  result: MarbleFloorStepResult,
): MarbleFloorStepResult {
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
  const gap = getEffectiveGapWidth(def, rt, ctx, h2, 5) + 12;
  const leftX = 240 - gap * 0.5;
  const rightX = 240 + gap * 0.5;

  // Funnel top into central vertical gate channel; balls bouncing out wide drop into side gutters
  const chutes: Segment[] = [
    { x1: 58, y1: baseY + 462, x2: leftX, y2: baseY + 495, thickness: 5, restitution: 0.65, kind: 'chute' },
    { x1: SHAFT_WIDTH - 58, y1: baseY + 462, x2: rightX, y2: baseY + 495, thickness: 5, restitution: 0.65, kind: 'chute' },
  ];
  for (const c of chutes) resolveCircleSegment(marble, c);

  const barYs = [baseY + 496, baseY + 544, baseY + 592];
  for (let i = 0; i < 3; i++) {
    if (!rt.stargateOpen[i]) {
      const bar: Segment = {
        x1: leftX - 4,
        y1: barYs[i],
        x2: rightX + 4,
        y2: barYs[i],
        thickness: 4,
        restitution: 0.78,
        kind: 'gate',
      };
      const nearBar = Math.abs(marble.y - barYs[i]) < marble.r + 6 && marble.x > leftX - 4 && marble.x < rightX + 4;
      if (!(nearBar && tryPhaseObstacle(marble, 10 + i))) {
        const hit = resolveCircleSegment(marble, bar);
        if (hit.hit && marble.type === 'emp') result.triggerEmp = true;
      }
    }
  }

  if (marble.y >= baseY + 616) {
    if (marble.x >= leftX - 3 && marble.x <= rightX + 3) {
      result.outcome = 'breach';
      return result;
    }
    return finalizeGutter(marble, def, rt, 240, baseY + 596, events, result);
  }
  return result;
}

function collideBossFloor(
  marble: Marble,
  def: FloorDef,
  rt: FloorRuntime,
  ctx: GateContext,
  events: SimEvent[],
  result: MarbleFloorStepResult,
): MarbleFloorStepResult {
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
  const cx = 240;
  const cy = baseY + 340;

  if (!rt.bossDefeated) {
    // Rotating armor shields around central Boss Core
    const outerArmor: SlottedArc = { cx, cy, radius: 130, thickness: 6, angle: rt.bossOuterAngle, gapRadians: 1.15, restitution: 0.8 };
    const innerArmor: SlottedArc = { cx, cy, radius: 92, thickness: 6, angle: rt.bossInnerAngle, gapRadians: 1.05, restitution: 0.8 };

    const speed=armorSpeed(rt,ctx);
    const dCenter = Math.hypot(marble.x - cx, marble.y - cy);
    const nearOuterArmor = Math.abs(dCenter - outerArmor.radius) < marble.r + outerArmor.thickness + 2;
    if (!(nearOuterArmor && tryPhaseObstacle(marble, 1))) {
      resolveCircleSlottedArc(marble, outerArmor, speed.outer);
    }
    resolveCircleSlottedArc(marble, innerArmor, speed.inner);

    // Boss Shockwave radial push
    if (rt.bossShockwaveRadius > 0 && Math.abs(dCenter - rt.bossShockwaveRadius) < 18 && dCenter > 5) {
      const push = 260 / Math.max(0.6, marble.mass);
      marble.vx += ((marble.x - cx) / dCenter) * push * 0.25;
      marble.vy += ((marble.y - cy) / dCenter) * push * 0.25;
    }

    // Central Boss Core (R = 55px)
    const corePin: Pin = { x: cx, y: cy, r: 55, restitution: 1.0, kind: 'bumper' };
    const coreHit = resolveCirclePin(marble, corePin);
    if (coreHit.hit && (marble.bossHitDelay??0)<=0) {
      marble.bossHitDelay=0.36;
      const spec = MARBLE_SPECS[marble.type];
      const siege = marble.pierceStreak >= 3;
      const siegeMult = siege ? 5.0 : 1.0;
      const prismMult = ctx.prismCascade && marble.pierceStreak >= 2 ? 2.0 : 1.0;
      const demoMult = ctx.demolitionActive ? 2.5 : 1.0;
      const dmg = Math.max(1, Math.round(marble.weight * spec.bossDmgMult * siegeMult * prismMult * demoMult * ctx.bossDmgGlobalMult));
      rt.bossHp = Math.max(0, rt.bossHp - dmg);
      result.bossDmg += dmg;
      result.creditUnits += 0.8;
      result.skillCharge += 3;
      events.push({
        type: 'boss_hit',
        floor: def.floorIndex,
        x: coreHit.cx,
        y: coreHit.cy,
        dmg,
        hp: rt.bossHp,
        maxHp: rt.bossMaxHp,
        siege,
      });
      if (rt.bossHp <= 0) {
        rt.bossDefeated = true;
        events.push({ type: 'boss_kill', floor: def.floorIndex, x: cx, y: cy, keys: 0 });
      }
    }

    // While Boss lives, bottom center shield bounces marbles back up into combat!
    const bottomShield: Segment = { x1: 180, y1: baseY + 602, x2: 300, y2: baseY + 602, thickness: 6, restitution: 1.08, kind: 'gate' };
    const shieldHit = resolveCircleSegment(marble, bottomShield);
    if (shieldHit.hit) {
      marble.vy = Math.min(marble.vy, -360);
    }
  }

  if (marble.y >= baseY + 618) {
    if (rt.bossDefeated && Math.abs(marble.x - 240) <= 64) {
      result.outcome = 'breach';
      return result;
    }
    result.outcome = 'gutter';
    return result;
  }
  return result;
}

function collideVaultFloor(
  marble: Marble,
  def: FloorDef,
  rt: FloorRuntime,
  events: SimEvent[],
  result: MarbleFloorStepResult,
): MarbleFloorStepResult {
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;

  for (const brick of rt.vaultBricks) {
    if (!brick.alive) continue;
    const res = resolveCirclePin(marble, { x: brick.x, y: brick.y, r: brick.r, restitution: 0.96, kind: 'vault_brick' });
    if (res.hit) {
      brick.hp -= Math.max(1, Math.min(brick.hp, marble.weight));
      result.creditUnits += 1.2;
      result.skillCharge += 1.5;
      if (brick.hp <= 0) {
        brick.alive = false;
        result.creditUnits += 5.0;
        events.push({ type: 'vault_brick_break', floor: def.floorIndex, x: brick.x, y: brick.y, credits: 0 });
      }
    }
  }

  if (!rt.vaultOpen) {
    // Closed bouncing floor — zero gutter deaths during the 18s breakout vault!
    const floorWall: Segment = { x1: 0, y1: baseY + 610, x2: SHAFT_WIDTH, y2: baseY + 610, thickness: 6, restitution: 1.05, kind: 'gate' };
    const hit = resolveCircleSegment(marble, floorWall);
    if (hit.hit) {
      marble.vy = Math.min(marble.vy, -380);
    }
    return result;
  }

  if (marble.y >= baseY + 618) {
    result.outcome = 'breach';
    return result;
  }
  return result;
}

function collideZeroGFloor(
  marble: Marble,
  def: FloorDef,
  rt: FloorRuntime,
  dt: number,
  result: MarbleFloorStepResult,
): MarbleFloorStepResult {
  const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
  const cx = 240;
  const cy = baseY + 310;
  const dx = cx - marble.x;
  const dy = cy - marble.y;
  const dist = Math.hypot(dx, dy);

  // Central pulsar star pulls marbles into lively swirling orbits
  if (dist > 34 && dist < 240) {
    const nx = dx / dist;
    const ny = dy / dist;
    const pull = 360 + Math.sin(rt.zeroGPulsePhase) * 140;
    const swirl = 210;
    marble.vx += (nx * pull - ny * swirl) * dt;
    marble.vy += (ny * pull + nx * swirl) * dt;
  }
  // Gently guide older zero-g marbles downward so they don't orbit forever
  if (marble.ageOnFloor > 3.5) {
    marble.vy += 320 * dt;
  }

  const starPin: Pin = { x: cx, y: cy, r: 28, restitution: 1.02, kind: 'bumper' };
  const hit = resolveCirclePin(marble, starPin);
  if (hit.hit) {
    result.creditUnits += 0.65;
    result.skillCharge += 2.0;
  }

  if (marble.y >= baseY + 618) {
    result.outcome = Math.abs(marble.x - 240) <= 66 ? 'breach' : 'gutter';
    return result;
  }
  return result;
}
