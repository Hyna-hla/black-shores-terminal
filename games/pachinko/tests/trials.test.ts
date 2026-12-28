import { describe, it, expect } from 'vitest';
import { FIXED_DT, FLOOR_HEIGHT } from '../src/sim/constants';
import { GameEngine } from '../src/sim/engine';
import { getOrInitFloorHack } from '../src/sim/economy';
import { collideMarbleWithFloor, type GateContext, updateFloorKinematics } from '../src/sim/gates';
import { armorSpeed, bossStage } from '../src/sim/traps';
import { Trial, TRIAL_SHOTS } from '../src/sim/trial';
import type { SimEvent } from '../src/sim/types';

const ctx: GateContext = {
  feverActive: false, slowMoActive: false, demolitionActive: false, rootProtocol: 'none',
  rootBoost: false, riggedSlots: false, supersonicBreakDecoys: false, dirNoHacks: false,
  dirMicroStorm: false, bossDmgGlobalMult: 1, prismCascade: false,
};

function fixture(floor: number) {
  const game = GameEngine.forTrial(floor);
  const def = game.floors.get(floor)!;
  const rt = game.floorRuntimes.get(floor)!;
  const hacks = getOrInitFloorHack(game.run, floor);
  game.manualDrop(240);
  const ball = game.marbles[0];
  const base = (floor - 1) * FLOOR_HEIGHT;
  const events: SimEvent[] = [];
  const collide = (x: number, y: number, vy = 100) => {
    Object.assign(ball, { x, y: base + y, vx: 0, vy });
    return collideMarbleWithFloor(ball, def, rt, hacks, FIXED_DT, ctx, events);
  };
  const advance = (dt: number) => updateFloorKinematics(def, rt, hacks, dt, ctx, events);
  return { game, rt, ball, base, events, collide, advance };
}

describe('limited-shot challenges', () => {
  it('starts on the first shot, limits the special stock and stops after 40 seconds', () => {
    const g = GameEngine.forTrial(7);
    const trial = g.trial!;
    for (let i = 0; i < 300; i++) g.stepFrame(FIXED_DT);
    expect(trial.time).toBe(40);
    expect(g.marbles.length).toBe(0);
    trial.round = 'heavy';
    for (let i = 0; i < 8; i++) {
      g.manualDrop(130);
      g.manualDrop(130);
      for (let j = 0; j < 10; j++) g.stepFrame(FIXED_DT);
    }
    expect(trial.remaining).toBe(22);
    expect(trial.round).toBe('standard');
    expect(trial.ammo.heavy).toBe(0);
    for (let i = 80; i < 2400; i++) g.stepFrame(FIXED_DT);
    expect(trial.done).toBe(true);
    g.manualDrop();
    expect(trial.remaining).toBe(22);
    expect(g.telemetry.totalMarblesDropped).toBe(8);
  });

  it('lets the last shot resolve and refuses an extra shot', () => {
    const trial = new Trial(9);
    for (let i = 0; i < TRIAL_SHOTS; i++) {
      trial.takeShot();
      trial.tick(0.18, 1);
    }
    expect(trial.takeShot()).toBeNull();
    expect(trial.done).toBe(false);
    trial.tick(FIXED_DT, 0);
    expect(trial.done).toBe(true);
  });

  it('clears a stale key, accepts both sides in time and releases a trapped ball', () => {
    const { rt, ball, base, collide, advance } = fixture(6);
    collide(120, 246);
    expect(rt.switchMask).toBe(1);
    for (let i = 0; i < 361; i++) advance(FIXED_DT);
    expect(rt.switchMask).toBe(0);
    collide(360, 246);
    collide(120, 246);
    expect(rt.slotShutdownTimer).toBe(3);
    rt.slotShutdownTimer = 0;
    rt.trapPhase = 0;
    collide(240, 342);
    expect(ball.vy).toBeLessThan(0);
    rt.trapPhase = 1.9;
    collide(240, 342);
    expect(ball.y).toBe(base + 342);
    expect(ball.vy).toBeGreaterThan(0);
  });

  it('reverses the magnetic field and suppresses it during an EMP', () => {
    const { rt, collide, ball, advance } = fixture(7);
    // Compare with the same ball out of reach of both fields. Wind acts on both.
    collide(157, 270);
    expect(ball.vx).toBeLessThan(0);
    rt.trapPhase = 1;
    collide(157, 270);
    expect(ball.vx).toBeGreaterThan(0);
    rt.empStunTimer = 0.25;
    advance(FIXED_DT);
    collide(157, 270);
    const stunnedVelocity = ball.vx;
    collide(240, 270);
    expect(stunnedVelocity).toBeCloseTo(ball.vx, 8);
    expect(rt.trapPhase).toBe(1);
  });

  it('alternates the passable lane and blocks the other one', () => {
    const { rt, collide, ball } = fixture(8);
    collide(120, 260);
    expect(ball.vy).toBeLessThan(0);
    rt.trapPhase = 1;
    collide(120, 260);
    expect(ball.vy).toBeGreaterThan(0);
    collide(360, 260);
    expect(ball.vy).toBeLessThan(0);
  });

  it('uses each portal at most once per ball and per floor', () => {
    const { ball, base, collide, events } = fixture(9);
    collide(120, 270);
    expect(ball.y).toBe(base + 98);
    collide(360, 270);
    expect(ball.y).toBe(base + 270);
    expect(events.filter(e => e.type === 'trap')).toHaveLength(1);
    ball.portalFloor = 7;
    collide(360, 270);
    expect(ball.y).toBe(base + 398);
  });

  it('changes armor direction by stage and avoids continuously charging damage for a single contact', () => {
    const { rt, collide } = fixture(10);
    expect(armorSpeed(rt, ctx).outer).toBeGreaterThan(0);
    expect(collide(240, 280).bossDmg).toBe(1);
    expect(collide(240, 280).bossDmg).toBe(0);
    rt.bossHp = 6;
    expect(armorSpeed(rt, ctx).outer).toBeLessThan(0);
    rt.bossHp = 3;
    expect(bossStage(rt)).toBe(3);
    expect(armorSpeed(rt, ctx).outer).toBeGreaterThan(0);
  });
});
