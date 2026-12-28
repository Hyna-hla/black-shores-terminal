import { describe, it, expect } from 'vitest';
import {
  resolveCirclePin,
  resolveCircleSegment,
  resolveCircleSlottedArc,
  resolveCircleSeesaw,
  resolveMarblePair,
  computeRequiredSubsteps,
} from '../src/sim/geometry';
import { FIXED_DT, SUPERSONIC_MAX_SPEED } from '../src/sim/constants';
import type { Marble, Pin, Segment, SlottedArc } from '../src/sim/types';

function makeMarble(x: number, y: number, vx = 0, vy = 0, r = 8): Marble {
  return {
    id: 1, type: 'standard', x, y, vx, vy, r, mass: 1, weight: 1,
    floor: 1, ageOnFloor: 0, pierceStreak: 0, phaseUsedOnFloor: false,
    empBuffTimer: 0, rimDwellTimer: 0, rimDwellHoleX: 0,
    stuckCheckX: x, stuckCheckY: y, stuckTimer: 0, splitLineage: 0,
    supersonicHits: 0, isChosen: false, codename: '', nearMissFlagged: false,
    nearMissMinDist: 999, lastHitByMarbleId: 0,
  };
}

describe('analytic 2D circle geometry', () => {
  it('prevents tunneling at supersonic speed (1150 px/s) through a thin closed laser barrier', () => {
    const m = makeMarble(240, 100, 0, SUPERSONIC_MAX_SPEED, 8);
    const barrier: Segment = { x1: 180, y1: 120, x2: 300, y2: 120, thickness: 3, restitution: 0.7, kind: 'gate' };
    const substeps = computeRequiredSubsteps(SUPERSONIC_MAX_SPEED);
    expect(substeps).toBeGreaterThanOrEqual(10);
    const dt = FIXED_DT / substeps;
    let bounced = false;
    for (let step = 0; step < substeps * 3; step++) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      const res = resolveCircleSegment(m, barrier);
      if (res.hit) bounced = true;
    }
    expect(bounced).toBe(true);
    expect(m.y).toBeLessThan(120);
  });

  it('bounces off circular pins and bumpers with extra bounce boost', () => {
    const m = makeMarble(240, 90, 0, 140, 8);
    const bumper: Pin = { x: 240, y: 104, r: 10, restitution: 0.9, kind: 'bumper' };
    const res = resolveCirclePin(m, bumper);
    expect(res.hit).toBe(true);
    expect(m.vy).toBeLessThan(-100);
    expect(Math.abs(m.vx)).toBeGreaterThan(0); // anti-vertical deadlock jitter
  });

  it('transfers moving paddle velocity to marble on contact', () => {
    const m = makeMarble(240, 200, 0, 50, 8);
    const paddle: Segment = { x1: 200, y1: 209, x2: 280, y2: 209, thickness: 4, restitution: 0.85, kind: 'flipper' };
    const res = resolveCircleSegment(m, paddle, { x: 0, y: -400 });
    expect(res.hit).toBe(true);
    expect(m.vy).toBeLessThan(-250);
  });

  it('allows marble through slotted arc gap and bounces off solid arc wall and gap end-caps', () => {
    const arc: SlottedArc = { cx: 240, cy: 520, radius: 56, thickness: 4, angle: Math.PI / 2, gapRadians: 0.65, restitution: 0.65 };
    const throughBall = makeMarble(240, 576, 0, 120, 8);
    expect(resolveCircleSlottedArc(throughBall, arc, 0).hit).toBe(false);

    const wallBall = makeMarble(240, 464, 0, 120, 8);
    const wallRes = resolveCircleSlottedArc(wallBall, arc, 0);
    expect(wallRes.hit).toBe(true);
    expect(wallBall.vy).toBeLessThan(0);

    const capAngle = arc.angle + arc.gapRadians / 2;
    const capX = arc.cx + Math.cos(capAngle) * arc.radius;
    const capY = arc.cy + Math.sin(capAngle) * arc.radius;
    const lipBall = makeMarble(capX + 2, capY - 6, 0, 100, 8);
    expect(resolveCircleSlottedArc(lipBall, arc, 0).hit).toBe(true);
  });

  it('computes opposite torque signs for left vs right hits on a seesaw', () => {
    const leftBall = makeMarble(200, 510, 0, 180, 8);
    const rightBall = makeMarble(280, 510, 0, 180, 8);
    const leftRes = resolveCircleSeesaw(leftBall, 240, 520, 90, 0, 0, 4);
    const rightRes = resolveCircleSeesaw(rightBall, 240, 520, 90, 0, 0, 4);
    expect(leftRes.hit).toBe(true);
    expect(rightRes.hit).toBe(true);
    expect(leftRes.torqueImpulse).toBeLessThan(0);
    expect(rightRes.torqueImpulse).toBeGreaterThan(0);
  });

  it('separates overlapping marbles and conserves momentum direction', () => {
    const a = makeMarble(100, 100, 80, 0, 8);
    const b = makeMarble(112, 100, -40, 0, 8);
    b.id = 2;
    const res = resolveMarblePair(a, b);
    expect(res.hit).toBe(true);
    expect(b.x - a.x).toBeGreaterThanOrEqual(15.9);
    expect(a.vx).toBeLessThan(b.vx);
  });
});
