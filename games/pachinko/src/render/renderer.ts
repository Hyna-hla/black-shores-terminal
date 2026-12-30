import { drawGuardian } from './guardian';
import { paintTrap } from './traps';
import { bossStage } from '../sim/traps';
import {
  CURSOR_EXIT_EXCLUSION,
  CURSOR_FIELD_RADIUS,
  CURSOR_MAX_HEAT,
  DROPPER_Y,
  FLOOR_HEIGHT,
  MARBLE_SPECS,
  RIM_DWELL_RADIUS,
  SHAFT_WIDTH,
} from '../sim/constants';
import { getOrInitFloorHack } from '../sim/economy';
import { TRAILS } from '../sim/trails';
import { Cabinet, beam, drawReels } from './cabinet';
import { formatNumber } from '../ui/format';
import type { GameEngine } from '../sim/engine';
import type { FloorDef, FloorRuntime, Marble } from '../sim/types';
import type { TowerCamera } from './camera';
import { SpriteCache } from './sprites';
import type { VfxManager } from './vfx';

const VORTEX_XS = [96, 240, 384];

export class TowerRenderer {
  private cabinet = new Cabinet();
  private ctx: CanvasRenderingContext2D;
  private sprites = new SpriteCache();
  private width = 700;
  private height = 800;
  private dpr = 1;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
  }

  public resize(cssWidth: number, cssHeight: number, dpr: number): void {
    this.width = Math.max(1, Math.floor(cssWidth));
    this.height = Math.max(1, Math.floor(cssHeight));
    this.dpr = Math.min(2, Math.max(1, dpr));
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
  }

  public render(engine: GameEngine, camera: TowerCamera, vfx: VfxManager, selectedFloor: number): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const fever = engine.feverTimer > 0;
    ctx.clearRect(0,0,this.width,this.height);
    const shaftLeft = camera.getShaftLeftScreenX();
    const scale = camera.scale;
    const { startFloor, endFloor } = camera.getVisibleFloorRange(engine.run.maxUnlockedFloor);

    // World space transform
    ctx.save();
    ctx.translate(shaftLeft, this.height * 0.5 + camera.shakeOffsetY - camera.worldY * scale);
    ctx.scale(scale, scale);

    // Draw visible floors
    for (let f = startFloor; f <= endFloor; f++) {
      if(engine.trial && engine.trial.floor!==f)continue;
      const def = engine.floors.get(f);
      const rt = engine.floorRuntimes.get(f);
      if (!def || !rt) continue;
      this.drawFloor(ctx, engine, def, rt, f === selectedFloor, fever);
    }

    // Draw active 5-floor Warp Conduit fiber-optic side rails
    this.drawWarpRailsAndBeams(ctx, engine);

    // Draw F1 Dropper Rail & Magazine Preview
    if (startFloor <= 1 || engine.trial) {
      ctx.save();
      ctx.translate(0,((engine.trial?.floor??1)-1)*FLOOR_HEIGHT);
      this.drawDropper(ctx, engine, fever);
      ctx.restore();
    }

    // Draw Marble Trails
    this.drawTrails(ctx, engine, vfx, startFloor, endFloor);

    // Draw Marbles (using pre-baked glow sprites!)
    for (const m of engine.marbles) {
      if (m.floor < startFloor - 1 || m.floor > endFloor + 1) continue;
      this.drawMarble(ctx, m);
    }

    // Draw VFX shock rings, particles, and floating credits/callouts
    this.drawVfxWorld(ctx, vfx);

    // Draw Cursor Micro-Gravity Field reticle + 35px exit exclusion warning
    if (engine.cursorActive) {
      this.drawCursorField(ctx, engine);
    }

    // Draw [E2] Quantum Singularity vortex if active
    if (engine.skillTimer > 0 && engine.run.activeSkill === 'singularity') {
      const exitPos = engine.getTrueExitPosition(engine.skillFloor);
      this.drawSingularityVortex(ctx, exitPos.x, exitPos.y - 70, engine.skillTimer);
    }

    ctx.restore();

    // Screen-space Cyber Fever border pulse & scanlines
    if (fever && !engine.settings.reduceFlash) {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.018);
      ctx.strokeStyle = `rgba(255, 210, 70, ${0.35 + pulse * 0.45})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, this.width - 6, this.height - 6);

      ctx.fillStyle = 'rgba(255, 79, 216, 0.035)';
      for (let sy = 0; sy < this.height; sy += 6) {
        ctx.fillRect(0, sy, this.width, 2);
      }
    }

    // Screen flash
    if (!engine.settings.reduceFlash && vfx.flashAlpha > 0.005) {
      ctx.fillStyle = vfx.flashColor;
      ctx.globalAlpha = vfx.flashAlpha;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.globalAlpha = 1;
    }
  }

  private drawFloor(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    def: FloorDef,
    rt: FloorRuntime,
    isSelected: boolean,
    fever: boolean,
  ): void {
    const baseY = (def.floorIndex - 1) * FLOOR_HEIGHT;
    const hacks = getOrInitFloorHack(engine.run, def.floorIndex);
    const biome = def.biome;

    this.cabinet.illustrated=engine.settings.illustrated!==false;
    this.cabinet.paint(ctx,def,baseY,fever,isSelected);
    const headerY = baseY + 72;
    ctx.save();
    ctx.fillStyle = '#dfebff';
    ctx.font = 'italic 900 19px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('F' + String(def.floorIndex).padStart(2,'0'),94,headerY+7);
    ctx.fillStyle = biome.primary;
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.fillText(def.title,385,headerY+6,105);
    if (hacks.root !== 'none') {
      ctx.fillStyle='#ffe58a';
      ctx.font='bold 11px Consolas, monospace';
      ctx.fillText(hacks.root.toUpperCase(),94,headerY+22);
    }
    ctx.restore();

    // Near-miss crimson border flash
    if (!engine.settings.reduceFlash && rt.nearMissFlashTimer > 0) {
      ctx.strokeStyle = `rgba(255, 42, 85, ${Math.min(1, rt.nearMissFlashTimer * 1.4)})`;
      ctx.lineWidth = 5;
      ctx.strokeRect(2, baseY + 2, SHAFT_WIDTH - 4, FLOOR_HEIGHT - 4);
    }

    // 100% PWNED diagonal cyber seal watermark
    if (hacks.pwned) {
      ctx.save();
      ctx.translate(SHAFT_WIDTH * 0.5, baseY + 340);
      ctx.rotate(-0.18);
      ctx.strokeStyle = 'rgba(41, 255, 163, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-118, -20, 236, 40);
      ctx.font = '800 18px "JetBrains Mono", Consolas, monospace';
      ctx.fillStyle = 'rgba(41, 255, 163, 0.25)';
      ctx.textAlign = 'center';
      ctx.fillText('[PWNED // 已接管]', 0, 7);
      ctx.restore();
    }

    // Upper 7-7-7 cyber slot machine hologram + 3 trigger rings
    if (def.slotSensors.length > 0) {
      drawReels(ctx, def, rt, baseY);
    }

    // Static segments (chutes, wedges, prisms)
    for (const seg of def.segments) {
      beam(ctx,seg.x1,seg.y1,seg.x2,seg.y2,seg.kind === 'chute' ? biome.secondary : '#608fff',seg.thickness*2);
    }

    // Spinners (synced to rt.spinnerPhase so EMP stun freezes blades visually as well)
    for (const sp of def.spinners) {
      const baseAng = rt.spinnerPhase * sp.speed;
      for (let b = 0; b < sp.blades; b++) {
        const ang = baseAng + (b * Math.PI * 2) / sp.blades;
        const x=sp.cx + Math.cos(ang)*sp.radius;
        const y=sp.cy + Math.sin(ang)*sp.radius;
        const col=rt.empStunTimer>0?'#c855ff':biome.secondary;
        beam(ctx,sp.cx,sp.cy,x,y,col,8);
        ctx.beginPath();ctx.arc(x,y,3.6,0,2*Math.PI);ctx.fillStyle='#ffddf5';ctx.fill();
      }
      ctx.fillStyle = '#0e1628';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sp.cx, sp.cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Pins, bumpers, charge nodes
    const electrified = rt.slotElectrifiedTimer > 0;
    for (let i = 0; i < def.pins.length; i++) {
      const p = def.pins[i];
      const flashed = !engine.settings.reduceFlash && (rt.pegFlash[i] ?? 0) > 0;
      const drawR = p.kind === 'charge_node' ? p.r + hacks.h2 * 1.5 : p.r;
      const color =
        electrified
          ? '#ffe066'
          : p.kind === 'bumper'
            ? biome.secondary
            : p.kind === 'charge_node'
              ? '#29ffa3'
              : biome.primary;

      const sprite = this.sprites.getPegSprite(color, p.kind !== 'peg', flashed);
      if (sprite) {
        const drawSize = drawR * 5 * (flashed && !engine.settings.reduceFlash ? 1 + rt.pegFlash[i] : 1);
        ctx.drawImage(sprite, p.x - drawSize * 0.5, p.y - drawSize * 0.5, drawSize, drawSize);
      } else {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, drawR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    paintTrap(ctx,def,rt,baseY,fever,engine.skillTimer>0 && engine.run.activeSkill==='demolition');
    // Guard paddle mutator
    if (def.mutators.includes('guard_paddle') && rt.slotShutdownTimer <= 0 && !fever) {
      const gx = 240;
      const gy = baseY + 492;
      ctx.strokeStyle = '#ff3355';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx - Math.cos(rt.guardAngle) * 26, gy - Math.sin(rt.guardAngle) * 26);
      ctx.lineTo(gx + Math.cos(rt.guardAngle) * 26, gy + Math.sin(rt.guardAngle) * 26);
      ctx.stroke();
    }

    // Cross-wind indicator arrows
    if (def.mutators.includes('cross_wind') || engine.run.activeDirective === 'micro_storm') {
      const dir = Math.sin(rt.phaseTime * 1.4) >= 0 ? 1 : -1;
      ctx.strokeStyle = 'rgba(100, 210, 255, 0.25)';
      ctx.lineWidth = 2;
      for (let row = 0; row < 3; row++) {
        const wy = baseY + 380 + row * 48;
        const offset = ((rt.phaseTime * 120 * dir) % 480 + 480) % 480;
        ctx.beginPath();
        ctx.moveTo(offset - 18 * dir, wy);
        ctx.lineTo(offset + 18 * dir, wy);
        ctx.stroke();
      }
    }

    // Special floor visuals or Bottom Gate visuals
    if (def.kind === 'boss') {
      this.drawBossArena(ctx, def, rt, baseY);
    } else if (def.kind === 'vault') {
      this.drawVaultFloor(ctx, rt, baseY);
    } else if (def.kind === 'zero_g') {
      this.drawZeroGFloor(ctx, rt, baseY);
    } else {
      this.drawBottomGate(ctx, engine, def, rt, hacks, baseY, fever);
    }
  }

  private drawExitChevrons(ctx: CanvasRenderingContext2D, x: number, y: number, gapW: number, open: boolean, phase: number): void {
    const color = open ? '#29ffa3' : '#ff3355';
    ctx.save();
    ctx.fillStyle = open ? 'rgba(41, 255, 163, 0.15)' : 'rgba(255, 51, 85, 0.12)';
    ctx.fillRect(x - gapW * 0.5, y - 6, gapW, 28);

    // Animated downward chevron arrows signaling True Exit unmistakably
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    const bounce = open ? Math.sin(phase * 5) * 3 : 0;
    for (let i = 0; i < 2; i++) {
      const cy = y + 3 + i * 9 + bounce;
      ctx.beginPath();
      ctx.moveTo(x - 10, cy - 4);
      ctx.lineTo(x, cy + 3);
      ctx.lineTo(x + 10, cy - 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBottomGate(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    def: FloorDef,
    rt: FloorRuntime,
    hacks: { h0: number; h1: number; h2: number; root: 'none' | 'express' | 'miner' | 'fission'; pwned: boolean },
    baseY: number,
    fever: boolean,
  ): void {
    const exitInfo = engine.getTrueExitPosition(def.floorIndex);
    const stunned = rt.empStunTimer > 0;
    const shutdown = rt.slotShutdownTimer > 0;

    // Gutter danger zones at left/right bottom corners
    ctx.fillStyle = 'rgba(255, 42, 85, 0.12)';
    ctx.fillRect(0, baseY + 616, 44, 24);
    ctx.fillRect(SHAFT_WIDTH - 44, baseY + 616, 44, 24);
    for (let i=0;i<5;i++) {
      for (const x of [5,441]) {
        ctx.strokeStyle='#ff467a87';ctx.lineWidth=3;
        ctx.beginPath();ctx.moveTo(x+i*7,baseY+626);ctx.lineTo(x+5+i*7,baseY+618);ctx.stroke();
      }
    }

    switch (def.gateType) {
      case 'slide_gate': {
        const yGate = baseY + 590;
        const gapL = Math.max(44, rt.gateCenterX - exitInfo.gapWidth * 0.5);
        const gapR = Math.min(SHAFT_WIDTH - 44, rt.gateCenterX + exitInfo.gapWidth * 0.5);
        this.drawExitChevrons(ctx, rt.gateCenterX, yGate + 6, exitInfo.gapWidth, true, rt.phaseTime);

        const tint = stunned ? '#c855ff' : shutdown ? '#ffe066' : '#ff3776';
        beam(ctx,42,yGate+14,gapL,yGate,tint,10);
        beam(ctx,gapR,yGate,SHAFT_WIDTH-42,yGate+14,tint,10);
        for (const x of [42,SHAFT_WIDTH-42]) {
          ctx.fillStyle='#15102a';
          ctx.beginPath();ctx.arc(x,yGate+14,6,0,Math.PI*2);ctx.fill();
          ctx.strokeStyle=tint;ctx.lineWidth=2;ctx.stroke();
        }
        const path = ctx.createLinearGradient(0,yGate-46,0,yGate+12);
        path.addColorStop(0,'#43ffb600');
        path.addColorStop(1,'#43ffb635');
        ctx.fillStyle=path;
        ctx.fillRect(gapL,yGate-46,gapR-gapL,58);

        // Aggressive Guard Lip Bumpers (visual matches exact physics radius/offset)
        if (!fever && !shutdown && !(engine.skillTimer > 0 && engine.run.activeSkill === 'demolition')) {
          const lipR = Math.max(4.0, 6.5 - hacks.h2 * 0.6);
          ctx.fillStyle = '#ffb020';
          ctx.beginPath();
          ctx.arc(gapL, yGate - 6, lipR, 0, Math.PI * 2);
          ctx.arc(gapR, yGate - 6, lipR, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'vortex_holes': {
        const socketY = baseY + 604;
        for (const dx of [168,312]) {
          for (const offset of [-22,22]) beam(ctx,dx,baseY+540,dx+offset,baseY+612,def.biome.secondary,10);
        }
        for (let i = 0; i < 3; i++) {
          const sx = VORTEX_XS[i];
          const isTrue = i === rt.trueHoleIndex;
          const isGreenBounce = !isTrue && fever;
          const col = isTrue ? (rt.vortexWarn ? '#ffe066' : '#29ffa3') : isGreenBounce ? '#29ffa3' : '#ff2a55';

          ctx.strokeStyle = col;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(sx, socketY, 26, 0, Math.PI * 2);
          const field=ctx.createRadialGradient(sx,socketY,4,sx,socketY,26);
          field.addColorStop(0,'#090d20');
          field.addColorStop(0.7,col+'27');
          field.addColorStop(1,col+'88');
          ctx.fillStyle=field;
          ctx.fill();
          ctx.stroke();

          // Countdown arc on True Hole
          if (isTrue) {
            const frac = Math.max(0, Math.min(1, rt.vortexTimer * (def.mutators.includes('fast_cycle') ? 1.28 : 1) / (1.65 + hacks.h0 * 0.7)));
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(sx, socketY, 32, -Math.PI * 0.5, -Math.PI * 0.5 + frac * Math.PI * 2);
            ctx.stroke();
            this.drawExitChevrons(ctx, sx, socketY - 4, 40, true, rt.phaseTime);
            if (!fever && !shutdown && hacks.h2 < 3) {
              const rimR = Math.max(4, 6.5 - hacks.h2 * 0.8);
              ctx.fillStyle = '#ffb020';
              ctx.beginPath();
              ctx.arc(sx - 20, socketY - 8, rimR, 0, Math.PI * 2);
              ctx.arc(sx + 20, socketY - 8, rimR, 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            ctx.font = '800 11px "JetBrains Mono", Consolas, monospace';
            ctx.fillStyle = col;
            ctx.textAlign = 'center';
            ctx.fillText(isGreenBounce ? '反弹' : '假洞', sx, socketY + 4);
            ctx.textAlign = 'left';
          }
        }
        break;
      }

      case 'charge_lock': {
        const open = rt.lockOpenTimer > 0 || shutdown;
        // Funnel chutes
        ctx.strokeStyle = def.biome.primary;
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(42, baseY + 528);
        ctx.lineTo(185, baseY + 588);
        ctx.moveTo(SHAFT_WIDTH - 42, baseY + 528);
        ctx.lineTo(295, baseY + 588);
        ctx.stroke();

        this.drawExitChevrons(ctx, 240, baseY + 598, 96, open, rt.phaseTime);

        if (!open) {
          // Shallow V-basin laser tray holding queued marbles!
          ctx.strokeStyle = '#ff2a55';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(182, baseY + 588);
          ctx.lineTo(240, baseY + 602);
          ctx.lineTo(298, baseY + 588);
          ctx.stroke();

          // Charge progress bar right below V-tray
          const pct = Math.min(1, rt.lockCharge / Math.max(1, rt.lockNeeded));
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(190, baseY + 610, 100, 8);
          ctx.fillStyle = '#29ffa3';
          ctx.fillRect(190, baseY + 610, 100 * pct, 8);
        } else {
          // Countdown bar while lock is open
          const maxDur = 1.15 + hacks.h1 * 0.72 + (hacks.root === 'express' ? 1.6 : 0);
          const pct = Math.min(1, rt.lockOpenTimer / maxDur);
          ctx.fillStyle = '#29ffa3';
          ctx.fillRect(190, baseY + 610, 100 * pct, 6);
        }
        break;
      }

      case 'updraft_funnel': {
        const gapL = 240 - exitInfo.gapWidth * 0.5;
        const gapR = 240 + exitInfo.gapWidth * 0.5;
        this.drawExitChevrons(ctx, 240, baseY + 600, exitInfo.gapWidth, !rt.updraftActive || fever || shutdown, rt.phaseTime);

        ctx.strokeStyle = def.biome.primary;
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(64, baseY + 522);
        ctx.lineTo(gapL, baseY + 602);
        ctx.moveTo(SHAFT_WIDTH - 64, baseY + 522);
        ctx.lineTo(gapR, baseY + 602);
        ctx.stroke();

        // Updraft wind particles or warning coils
        if (!fever && !shutdown) {
          if (rt.updraftActive) {
            ctx.fillStyle = 'rgba(0, 240, 255, 0.2)';
            ctx.fillRect(240 - exitInfo.gapWidth * 0.8, baseY + 465, exitInfo.gapWidth * 1.6, 145);
            ctx.strokeStyle = '#00f0ff';
            ctx.lineWidth = 2.5;
            for (let i = 0; i < 4; i++) {
              const wy = baseY + 600 - (((rt.phaseTime * 260 + i * 36) % 130));
              ctx.beginPath();
              ctx.moveTo(226, wy + 7);
              ctx.lineTo(240, wy - 5);
              ctx.lineTo(254, wy + 7);
              ctx.stroke();
            }
          } else if (rt.updraftWarn) {
            ctx.strokeStyle = '#ffe066';
            ctx.lineWidth = 3;
            ctx.strokeRect(240 - exitInfo.gapWidth * 0.6, baseY + 592, exitInfo.gapWidth * 1.2, 12);
          }
        }
        break;
      }

      case 'rotating_rings': {
        const cx = 240;
        const cy = baseY + 528;
        const extraGap = hacks.h1 * 0.13 + (hacks.root === 'express' ? 0.35 : 0) + (shutdown ? 0.65 : 0) + (fever ? 0.28 : 0);
        const outerGap = Math.min(2.1, 0.4 + extraGap);
        const innerGap = Math.min(2.0, 0.64 + extraGap);

        // Central Quantum Core target
        const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 26);
        coreGrad.addColorStop(0, '#ffffff');
        coreGrad.addColorStop(0.5, '#29ffa3');
        coreGrad.addColorStop(1, 'rgba(41, 255, 163, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, Math.PI * 2);
        ctx.fill();

        this.drawSlottedRing(ctx, cx, cy, 84, rt.outerRingAngle, outerGap, stunned ? '#c855ff' : '#ff4878');
        this.drawSlottedRing(ctx, cx, cy, 48, rt.innerRingAngle, innerGap, stunned ? '#c855ff' : '#ffb020');
        break;
      }

      case 'cyber_seesaw': {
        const cx = 240;
        const cy = baseY + 548;
        const half = 108;
        const dx = Math.cos(rt.seesawAngle) * half;
        const dy = Math.sin(rt.seesawAngle) * half;
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - dx, cy - dy);
        ctx.lineTo(cx + dx, cy + dy);
        ctx.stroke();

        ctx.fillStyle = '#0c1324';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Right-side shutter exit
        const open = exitInfo.open;
        this.drawExitChevrons(ctx, 368, baseY + 602, exitInfo.gapWidth, open, rt.phaseTime);
        if (!open) {
          ctx.strokeStyle = '#ff2a55';
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.moveTo(368 - exitInfo.gapWidth * 0.6, baseY + 602);
          ctx.lineTo(368 + exitInfo.gapWidth * 0.6, baseY + 602);
          ctx.stroke();
        }
        break;
      }

      case 'rogue_flippers': {
        const gapL = 240 - exitInfo.gapWidth * 0.5;
        const gapR = 240 + exitInfo.gapWidth * 0.5;
        this.drawExitChevrons(ctx, 240, baseY + 600, exitInfo.gapWidth, true, rt.phaseTime);

        ctx.strokeStyle = def.biome.primary;
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(42, baseY + 516);
        ctx.lineTo(gapL, baseY + 604);
        ctx.moveTo(SHAFT_WIDTH - 42, baseY + 516);
        ctx.lineTo(gapR, baseY + 604);
        ctx.stroke();

        // AI Flippers
        const py = baseY + 568;
        const flen = 52;
        const ang = rt.flipperAngle;
        ctx.strokeStyle = stunned ? '#c855ff' : rt.flipperSwingTimer > 0 ? '#ffe066' : '#ff2a55';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(176, py);
        ctx.lineTo(176 + Math.cos(-ang) * flen, py + Math.sin(-ang) * flen);
        ctx.moveTo(304, py);
        ctx.lineTo(304 - Math.cos(-ang) * flen, py + Math.sin(-ang) * flen);
        ctx.stroke();

        // AI sensor eye indicator
        ctx.fillStyle = stunned ? '#c855ff' : '#ff2a55';
        ctx.beginPath();
        ctx.arc(240, baseY + 510, 6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'rhythm_stargate': {
        const leftX = 240 - exitInfo.gapWidth * 0.5;
        const rightX = 240 + exitInfo.gapWidth * 0.5;
        ctx.strokeStyle = def.biome.primary;
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(58, baseY + 462);
        ctx.lineTo(leftX, baseY + 495);
        ctx.moveTo(SHAFT_WIDTH - 58, baseY + 462);
        ctx.lineTo(rightX, baseY + 495);
        ctx.stroke();

        const barYs = [baseY + 496, baseY + 544, baseY + 592];
        for (let i = 0; i < 3; i++) {
          const open = rt.stargateOpen[i];
          ctx.strokeStyle = open ? 'rgba(41, 255, 163, 0.35)' : '#ff2a55';
          ctx.lineWidth = open ? 3 : 8;
          ctx.setLineDash(open ? [6, 6] : []);
          ctx.beginPath();
          ctx.moveTo(leftX - 4, barYs[i]);
          ctx.lineTo(rightX + 4, barYs[i]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        this.drawExitChevrons(ctx, 240, baseY + 602, exitInfo.gapWidth, rt.stargateOpen[2], rt.phaseTime);
        break;
      }
    }

    // Highlight Rim Dwell reticle for any marble teetering on this floor
    for (const m of engine.marbles) {
      if (m.floor === def.floorIndex && m.rimDwellTimer > 0) {
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m.x, m.y, RIM_DWELL_RADIUS + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = '700 10px "JetBrains Mono", Consolas, monospace';
        ctx.fillStyle = '#ffe066';
        ctx.textAlign = 'center';
        ctx.fillText('ALMOST...', m.x, m.y - 18);
        ctx.textAlign = 'left';
      }
    }
  }

  private drawSlottedRing(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    gapCenterAngle: number,
    gapRadians: number,
    color: string,
  ): void {
    const start = gapCenterAngle + gapRadians * 0.5;
    const end = gapCenterAngle - gapRadians * 0.5 + Math.PI * 2;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, start, end);
    ctx.strokeStyle=color+'36';ctx.lineWidth=16;ctx.stroke();
    ctx.strokeStyle='#111028';ctx.lineWidth=13;ctx.stroke();
    ctx.strokeStyle=color;ctx.lineWidth=10;ctx.stroke();
    ctx.strokeStyle='#fff2cf99';ctx.lineWidth=2;ctx.stroke();
    ctx.lineCap='butt';
    ctx.strokeStyle='#170d36ad';
    ctx.lineWidth=10;
    const panels=radius>90?16:10;
    for(let j=1;j<panels;j++){
      const angle=start+(end-start)*j/panels;
      ctx.beginPath();ctx.arc(cx,cy,radius,angle-.012,angle+.012);ctx.stroke();
    }
    ctx.restore();

    // Glowing gap end-cap pins
    ctx.fillStyle = '#ffffff';
    for (const ang of [gapCenterAngle - gapRadians * 0.5, gapCenterAngle + gapRadians * 0.5]) {
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * radius, cy + Math.sin(ang) * radius, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawBossArena(ctx: CanvasRenderingContext2D, _def: FloorDef, rt: FloorRuntime, baseY: number): void {
    const cx = 240;
    const cy = baseY + 340;
    this.drawExitChevrons(ctx, 240, baseY + 602, 100, rt.bossDefeated, rt.phaseTime);

    if (rt.bossDefeated) return;

    const stage=bossStage(rt);
    const warning=rt.bossShockwaveTimer<1.25;
    ctx.save();
    ctx.fillStyle=warning?'#ffdb5d':'#ff8298';
    ctx.textAlign='center';
    ctx.font='bold 14px "Microsoft YaHei"';
    ctx.fillText(warning?'冲击波即将释放':`阶段 ${stage}  ·  冲击波 ${rt.bossShockwaveTimer.toFixed(1)}s`,240,baseY+154);
    for(let i=0;i<36;i++) {
      const angle=i*Math.PI/18;
      ctx.strokeStyle=warning?'#ffca60bb':'#ff5a8177';
      ctx.lineWidth=i%3===0?3:1.2;
      ctx.beginPath();ctx.moveTo(cx+145*Math.cos(angle),cy+145*Math.sin(angle));
      const r=i%3===0?155:148;
      ctx.lineTo(cx+r*Math.cos(angle),cy+r*Math.sin(angle));ctx.stroke();
    }
    ctx.restore();

    // Expanding shockwave
    if (rt.bossShockwaveRadius > 0) {
      ctx.strokeStyle = `rgba(255, 72, 120, ${Math.max(0, 1 - rt.bossShockwaveRadius / 230)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, rt.bossShockwaveRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotating armor shields
    this.drawSlottedRing(ctx, cx, cy, 130, rt.bossOuterAngle, 1.15, '#ff2a55');
    this.drawSlottedRing(ctx, cx, cy, 92, rt.bossInnerAngle, 1.05, '#c855ff');

    drawGuardian(ctx,rt,stage,cx,cy,warning);

    // Bottom energy seal
    ctx.strokeStyle = '#ff2a55';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(180, baseY + 602);
    ctx.lineTo(300, baseY + 602);
    ctx.stroke();
  }

  private drawVaultFloor(ctx: CanvasRenderingContext2D, rt: FloorRuntime, baseY: number): void {
    for (const b of rt.vaultBricks) {
      if (!b.alive) continue;
      ctx.fillStyle = b.hp === 3 ? '#ffd166' : b.hp === 2 ? '#ffb020' : '#ff6b35';
      ctx.strokeStyle = '#fff5cc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    this.drawExitChevrons(ctx, 240, baseY + 602, 112, rt.vaultOpen, rt.phaseTime);
    if (!rt.vaultOpen) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(0, baseY + 610);
      ctx.lineTo(SHAFT_WIDTH, baseY + 610);
      ctx.stroke();
      ctx.font = '800 13px "JetBrains Mono", Consolas, monospace';
      ctx.fillStyle = '#ffd166';
      ctx.textAlign = 'center';
      ctx.fillText(`金库洗钱倒计时 ${rt.vaultTimer.toFixed(1)}s`, 240, baseY + 596);
      ctx.textAlign = 'left';
    }
  }

  private drawZeroGFloor(ctx: CanvasRenderingContext2D, rt: FloorRuntime, baseY: number): void {
    const cx = 240;
    const cy = baseY + 310;
    const pulse = 28 + Math.sin(rt.zeroGPulsePhase) * 6;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 130);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, '#64d2ff');
    g.addColorStop(1, 'rgba(100, 210, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 130, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(100, 210, 255, 0.35)';
    ctx.lineWidth = 1.5;
    for (const r of [68, 112, 156]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#e8f9ff';
    ctx.beginPath();
    ctx.arc(cx, cy, pulse * 0.7, 0, Math.PI * 2);
    ctx.fill();

    this.drawExitChevrons(ctx, 240, baseY + 602, 88, true, rt.phaseTime);
  }

  private drawWarpRailsAndBeams(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const blockIdx of engine.run.enabledWarpBlocks) {
      const y1 = blockIdx * 5 * FLOOR_HEIGHT + 16;
      const y2 = (blockIdx + 1) * 5 * FLOOR_HEIGHT - 16;
      const rx = blockIdx % 2 === 0 ? -12 : SHAFT_WIDTH + 12;
      ctx.strokeStyle = 'rgba(0, 255, 213, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(rx, y1);
      ctx.lineTo(rx, y2);
      ctx.stroke();
    }

    for (const b of engine.warpBeams) {
      const yStart = (b.fromFloor - 1) * FLOOR_HEIGHT + 24;
      const yEnd = (b.toFloor - 1) * FLOOR_HEIGHT + 24;
      const curY = yStart + (yEnd - yStart) * b.progress;
      const tailY = Math.max(yStart, curY - 220);
      const rx = b.side === 'left' ? -12 : SHAFT_WIDTH + 12;

      const grad = ctx.createLinearGradient(rx, tailY, rx, curY);
      grad.addColorStop(0, 'rgba(0, 240, 255, 0)');
      grad.addColorStop(1, '#ffffff');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx, tailY);
      ctx.lineTo(rx, curY);
      ctx.stroke();
    }
  }

  private drawDropper(ctx: CanvasRenderingContext2D, engine: GameEngine, fever: boolean): void {
    ctx.save();
    const mag=engine.run.magazine;
    const next=engine.trial?.round??mag[engine.run.magazineCursor % mag.length];
    const col=fever?'#ffd56c':MARBLE_SPECS[next].color;
    beam(ctx,43,24,437,24,'#5973b4',4);
    for(let n=0;n<=32;n++) {
      ctx.fillStyle=n%4===0?'#95bdf1':'#5270af';
      ctx.fillRect(48+n*12,31,1.3,n%4===0?6:3);
    }
    const x=engine.dropperX;
    if (!engine.settings.autoSweep) {
      ctx.strokeStyle = col+'b5';
      ctx.setLineDash([4,5]);ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(x,DROPPER_Y+15);ctx.lineTo(x,110);ctx.stroke();ctx.setLineDash([]);
    }
    ctx.translate(x,24);
    ctx.fillStyle='#141e3e';
    ctx.strokeStyle=col;ctx.lineWidth=2;
    ctx.beginPath();
    ctx.moveTo(-24,-9);ctx.lineTo(24,-9);ctx.lineTo(24,6);
    ctx.lineTo(12,16);ctx.lineTo(-12,16);ctx.lineTo(-24,6);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle=col;
    ctx.fillRect(-20,-5,5,10);ctx.fillRect(15,-5,5,10);
    const sprite=this.sprites.getMarbleSprite(next,false,false);
    if (sprite) ctx.drawImage(sprite,-16,-12,32,32);
    ctx.restore();
  }

  private drawTrails(ctx: CanvasRenderingContext2D, engine: GameEngine, vfx: VfxManager, start:number, end:number): void {
    const skin=engine.telemetry.trail,colors=TRAILS[skin]?.colors;
    const hue=performance.now()*.25;
    ctx.lineCap='round';
    for (const m of engine.marbles) {
      if (m.floor < start || m.floor > end) continue;
      const pts = vfx.trails.get(m.id);
      if (!pts || pts.length < 2) continue;
      const spec = MARBLE_SPECS[m.type];
      const custom=skin>0&&!m.isChosen&&m.pierceStreak<3;
      for (let i = 1; i < pts.length; i++) {
        const alpha = (i / pts.length) * (m.pierceStreak >= 3 ? 0.85 : 0.45);
        ctx.strokeStyle = m.isChosen
          ? `rgba(255, 224, 102, ${alpha})`
          : m.pierceStreak >= 5
            ? `hsla(${(i * 32 + hue) % 360}, 100%, 65%, ${alpha})`
            : m.pierceStreak >= 3
              ? `rgba(255, 210, 80, ${alpha})`
              : custom?colors[Math.min(2,Math.floor(3*(i-1)/(pts.length-1)))]:spec.color;
        ctx.globalAlpha = custom?Math.min(.85,alpha*1.9):alpha;
        ctx.lineWidth = Math.max(1.5, (i / pts.length) * m.r * 1.15);
        ctx.beginPath();
        const a=pts[i-1],b=pts[i];
        ctx.moveTo(a.x,a.y);
        if(custom&&skin===3)ctx.lineTo((a.x+b.x)*.5+(i%2?2:-2),(a.y+b.y)*.5);
        if(custom&&skin===4)ctx.lineTo(a.x+(b.x-a.x)*.45,a.y+(b.y-a.y)*.45);
        else ctx.lineTo(b.x,b.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawMarble(ctx: CanvasRenderingContext2D, m: Marble): void {
    const sprite = this.sprites.getMarbleSprite(m.type, m.weight > 1, m.isChosen);
    if (sprite) {
      const drawSize = (m.r / 11) * 48;
      ctx.drawImage(sprite, m.x - drawSize * 0.5, m.y - drawSize * 0.5, drawSize, drawSize);
    } else {
      ctx.fillStyle = MARBLE_SPECS[m.type].color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (m.weight > 1) {
      ctx.font = '800 9px "JetBrains Mono", Consolas, monospace';
      ctx.fillStyle = '#fff5cc';
      ctx.textAlign = 'center';
      ctx.fillText(`×${formatNumber(m.weight)}`, m.x, m.y - m.r - 4);
      ctx.textAlign = 'left';
    }

    if (m.isChosen) {
      ctx.font = '700 11px sans-serif';
      ctx.fillStyle = '#ffe066';
      ctx.textAlign = 'center';
      ctx.fillText('♛', m.x, m.y - m.r - (m.weight > 1 ? 13 : 4));
      ctx.textAlign = 'left';
    }
  }

  private drawVfxWorld(ctx: CanvasRenderingContext2D, vfx: VfxManager): void {
    for (const r of vfx.rings) {
      const a = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = a;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const p of vfx.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    for (const f of vfx.floats) {
      const a = Math.max(0, Math.min(1, (f.life / f.maxLife) * 1.4));
      ctx.globalAlpha = a;
      ctx.font = `800 ${Math.round(15 * f.scale)}px "JetBrains Mono", Consolas, monospace`;
      ctx.fillStyle = '#050812';
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  private drawCursorField(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const heatFrac = engine.cursorHeat / CURSOR_MAX_HEAT;
    const col = engine.cursorOverheated ? '#ff2a55' : heatFrac > 0.7 ? '#ffb020' : '#00f0ff';

    ctx.strokeStyle = col;
    ctx.globalAlpha = engine.cursorOverheated ? 0.3 : 0.6;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(engine.cursorX, engine.cursorY, CURSOR_FIELD_RADIUS, 0, Math.PI * 2);
    ctx.stroke();

    // Heat arc around cursor
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(engine.cursorX, engine.cursorY, 18, -Math.PI * 0.5, -Math.PI * 0.5 + heatFrac * Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Show 35px no-cheat exclusion circle when hovering near a floor's true exit
    const floorIdx = Math.max(1, Math.min(engine.run.maxUnlockedFloor, Math.floor(engine.cursorY / FLOOR_HEIGHT) + 1));
    const exitInfo = engine.getTrueExitPosition(floorIdx);
    if (Math.hypot(engine.cursorX - exitInfo.x, engine.cursorY - exitInfo.y) < CURSOR_FIELD_RADIUS + 40) {
      ctx.strokeStyle = 'rgba(255, 51, 85, 0.45)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(exitInfo.x, exitInfo.y, CURSOR_EXIT_EXCLUSION, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawSingularityVortex(ctx: CanvasRenderingContext2D, x: number, y: number, timer: number): void {
    ctx.save();
    ctx.strokeStyle = '#c855ff';
    ctx.lineWidth = 3;
    const r = 42 + Math.sin(timer * 14) * 8;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#00f0ff';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.55, timer * 8, timer * 8 + Math.PI * 1.4);
    ctx.stroke();
    ctx.restore();
  }
}
