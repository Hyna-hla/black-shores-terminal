import { BASE_SUBSTEPS, MAX_SPEED, MAX_SUBSTEPS } from './constants';
import type { Marble, Pin, Segment, SlottedArc, Vec2 } from './types';

export interface ContactResult {
  hit: boolean;
  nx: number;
  ny: number;
  penetration: number;
  impactSpeed: number;
  cx: number;
  cy: number;
}

const NO_HIT: ContactResult = {
  hit: false,
  nx: 0,
  ny: 0,
  penetration: 0,
  impactSpeed: 0,
  cx: 0,
  cy: 0,
};

export function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function computeRequiredSubsteps(maxBallSpeed: number): number {
  if (maxBallSpeed <= MAX_SPEED) return BASE_SUBSTEPS;
  const scaled = Math.ceil((maxBallSpeed / MAX_SPEED) * BASE_SUBSTEPS);
  return Math.max(BASE_SUBSTEPS, Math.min(MAX_SUBSTEPS, scaled));
}

export function resolveCirclePin(
  marble: Marble,
  pin: Pin,
  restitutionScale = 1.0,
): ContactResult {
  const dx = marble.x - pin.x;
  const dy = marble.y - pin.y;
  const minDist = marble.r + pin.r;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return NO_HIT;

  let dist = Math.sqrt(distSq);
  let nx = 0;
  let ny = -1;
  if (dist > 1e-6) {
    nx = dx / dist;
    ny = dy / dist;
  } else {
    dist = 0;
  }

  // Anti-vertical deadlock jitter so a ball dropped straight onto pin apex slides cleanly
  if (Math.abs(nx) < 0.012 && ny < -0.95) {
    const sign = (marble.id % 2 === 0 ? 1 : -1);
    nx = sign * 0.045;
    const len = Math.hypot(nx, ny);
    nx /= len;
    ny /= len;
  }

  const penetration = minDist - dist;
  marble.x += nx * penetration;
  marble.y += ny * penetration;

  const vn = marble.vx * nx + marble.vy * ny;
  const impactSpeed = Math.max(0, -vn);
  if (vn < 0) {
    const e = Math.max(0.05, Math.min(1.15, pin.restitution * restitutionScale));
    let impulse = -(1 + e) * vn;
    if (pin.kind === 'bumper') {
      impulse += 135 / Math.sqrt(Math.max(0.5, marble.mass));
    }
    marble.vx += impulse * nx;
    marble.vy += impulse * ny;
  } else if (pin.kind === 'bumper') {
    marble.vx += nx * 80;
    marble.vy += ny * 80;
  }

  return {
    hit: true,
    nx,
    ny,
    penetration,
    impactSpeed,
    cx: pin.x + nx * pin.r,
    cy: pin.y + ny * pin.r,
  };
}

export function resolveCircleSegment(
  marble: Marble,
  seg: Segment,
  surfaceVelAtPoint?: Vec2,
  restitutionScale = 1.0,
): ContactResult {
  const abx = seg.x2 - seg.x1;
  const aby = seg.y2 - seg.y1;
  const lenSq = abx * abx + aby * aby;
  let t = 0;
  if (lenSq > 1e-8) {
    t = ((marble.x - seg.x1) * abx + (marble.y - seg.y1) * aby) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }

  const cx = seg.x1 + abx * t;
  const cy = seg.y1 + aby * t;
  const dx = marble.x - cx;
  const dy = marble.y - cy;
  const minDist = marble.r + seg.thickness;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return NO_HIT;

  const dist = Math.sqrt(distSq);
  let nx = 0;
  let ny = -1;
  if (dist > 1e-6) {
    nx = dx / dist;
    ny = dy / dist;
  } else if (lenSq > 1e-8) {
    const len = Math.sqrt(lenSq);
    nx = -aby / len;
    ny = abx / len;
  }

  const penetration = minDist - dist;
  marble.x += nx * penetration;
  marble.y += ny * penetration;

  const svx = surfaceVelAtPoint ? surfaceVelAtPoint.x : 0;
  const svy = surfaceVelAtPoint ? surfaceVelAtPoint.y : 0;
  const rvx = marble.vx - svx;
  const rvy = marble.vy - svy;
  const rvn = rvx * nx + rvy * ny;
  const impactSpeed = Math.max(0, -rvn);

  if (rvn < 0) {
    const e = Math.max(0.05, Math.min(1.15, seg.restitution * restitutionScale));
    const j = -(1 + e) * rvn;
    marble.vx += j * nx;
    marble.vy += j * ny;

    // Slight tangential friction to keep rolling realistic on slopes/seesaws
    const tx = -ny;
    const ty = nx;
    const rvt = rvx * tx + rvy * ty;
    const friction = seg.kind === 'chute' ? 0.025 : 0.06;
    marble.vx -= rvt * friction * tx;
    marble.vy -= rvt * friction * ty;
  }

  return { hit: true, nx, ny, penetration, impactSpeed, cx, cy };
}

export function resolveCircleSlottedArc(
  marble: Marble,
  arc: SlottedArc,
  angularVel: number,
  restitutionScale = 1.0,
): ContactResult {
  const dx = marble.x - arc.cx;
  const dy = marble.y - arc.cy;
  const dist = Math.hypot(dx, dy);
  const contactRange = marble.r + arc.thickness;

  // Quick radial broadphase check
  if (Math.abs(dist - arc.radius) > contactRange + 2) {
    return NO_HIT;
  }

  const halfGap = arc.gapRadians * 0.5;
  const ballAngle = Math.atan2(dy, dx);
  const relAngle = Math.abs(normalizeAngle(ballAngle - arc.angle));

  // If strictly inside the solid arc span (outside the open gap), resolve against radial arc wall
  if (relAngle >= halfGap && dist > 1e-5) {
    const radialDiff = dist - arc.radius;
    const absRadial = Math.abs(radialDiff);
    if (absRadial < contactRange) {
      const sign = radialDiff >= 0 ? 1 : -1;
      const nx = (dx / dist) * sign;
      const ny = (dy / dist) * sign;
      const penetration = contactRange - absRadial;
      marble.x += nx * penetration;
      marble.y += ny * penetration;

      // Tangential surface speed of the rotating ring at contact point
      const tx = -dy / dist;
      const ty = dx / dist;
      const svx = tx * (angularVel * arc.radius);
      const svy = ty * (angularVel * arc.radius);

      const rvx = marble.vx - svx;
      const rvy = marble.vy - svy;
      const rvn = rvx * nx + rvy * ny;
      const impactSpeed = Math.max(0, -rvn);
      if (rvn < 0) {
        const e = Math.max(0.05, Math.min(1.05, arc.restitution * restitutionScale));
        const j = -(1 + e) * rvn;
        marble.vx += j * nx;
        marble.vy += j * ny;
        // Ring rotation drags marble gently around track
        const rvt = rvx * tx + rvy * ty;
        marble.vx -= rvt * 0.08 * tx;
        marble.vy -= rvt * 0.08 * ty;
      }
      return {
        hit: true,
        nx,
        ny,
        penetration,
        impactSpeed,
        cx: arc.cx + (dx / dist) * arc.radius,
        cy: arc.cy + (dy / dist) * arc.radius,
      };
    }
  }

  // Exact circular end-cap pins at both gap edges for authentic rim-lip bounces
  const capAngles = [arc.angle - halfGap, arc.angle + halfGap];
  for (const capAng of capAngles) {
    const capX = arc.cx + Math.cos(capAng) * arc.radius;
    const capY = arc.cy + Math.sin(capAng) * arc.radius;
    const cdx = marble.x - capX;
    const cdy = marble.y - capY;
    const minD = marble.r + arc.thickness;
    const dSq = cdx * cdx + cdy * cdy;
    if (dSq < minD * minD) {
      const d = Math.sqrt(dSq);
      const nx = d > 1e-6 ? cdx / d : Math.cos(capAng);
      const ny = d > 1e-6 ? cdy / d : Math.sin(capAng);
      const pen = minD - d;
      marble.x += nx * pen;
      marble.y += ny * pen;

      const svx = -Math.sin(capAng) * angularVel * arc.radius;
      const svy = Math.cos(capAng) * angularVel * arc.radius;
      const rvx = marble.vx - svx;
      const rvy = marble.vy - svy;
      const rvn = rvx * nx + rvy * ny;
      const impactSpeed = Math.max(0, -rvn);
      if (rvn < 0) {
        const e = Math.max(0.1, Math.min(1.05, arc.restitution * restitutionScale));
        const j = -(1 + e) * rvn;
        marble.vx += j * nx;
        marble.vy += j * ny;
      }
      return { hit: true, nx, ny, penetration: pen, impactSpeed, cx: capX, cy: capY };
    }
  }

  return NO_HIT;
}

export function resolveCircleSeesaw(
  marble: Marble,
  cx: number,
  cy: number,
  halfLen: number,
  angle: number,
  angularVel: number,
  thickness: number,
): { hit: boolean; torqueImpulse: number; impactSpeed: number } {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const seg: Segment = {
    x1: cx - cos * halfLen,
    y1: cy - sin * halfLen,
    x2: cx + cos * halfLen,
    y2: cy + sin * halfLen,
    thickness,
    restitution: 0.42,
    kind: 'seesaw',
  };

  // Compute lever arm along the seesaw from center to closest point
  const abx = seg.x2 - seg.x1;
  const aby = seg.y2 - seg.y1;
  const lenSq = abx * abx + aby * aby;
  const t = Math.max(0, Math.min(1, ((marble.x - seg.x1) * abx + (marble.y - seg.y1) * aby) / lenSq));
  const px = seg.x1 + abx * t;
  const py = seg.y1 + aby * t;
  const rx = px - cx;
  const ry = py - cy;

  // Instantaneous surface velocity at contact point (r × ω in 2D)
  const svx = -angularVel * ry;
  const svy = angularVel * rx;

  const prevVx = marble.vx;
  const prevVy = marble.vy;
  const res = resolveCircleSegment(marble, seg, { x: svx, y: svy });
  if (!res.hit) {
    return { hit: false, torqueImpulse: 0, impactSpeed: 0 };
  }

  // Impulse delivered BY marble ONTO seesaw = -m * deltaV_marble
  const impX = -(marble.vx - prevVx) * marble.mass;
  const impY = -(marble.vy - prevVy) * marble.mass;
  // 2D cross product r × F gives clockwise torque (positive tilts right end down, negative tilts left end down)
  const torqueImpulse = rx * impY - ry * impX;
  return { hit: true, torqueImpulse, impactSpeed: res.impactSpeed };
}

export function resolveMarblePair(a: Marble, b: Marble): { hit: boolean; impactSpeed: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = a.r + b.r;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist || distSq < 1e-9) {
    return { hit: false, impactSpeed: 0 };
  }

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  const invMa = 1 / Math.max(0.2, a.mass);
  const invMb = 1 / Math.max(0.2, b.mass);
  const invSum = invMa + invMb;

  // Positional separation weighted by inverse mass (heavy marbles bully light ones)
  const sep = overlap / invSum;
  a.x -= nx * sep * invMa;
  a.y -= ny * sep * invMa;
  b.x += nx * sep * invMb;
  b.y += ny * sep * invMb;

  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const rvn = rvx * nx + rvy * ny;
  if (rvn >= 0) {
    return { hit: true, impactSpeed: 0 };
  }

  const restitution = 0.55;
  const j = (-(1 + restitution) * rvn) / invSum;
  a.vx -= j * invMa * nx;
  a.vy -= j * invMa * ny;
  b.vx += j * invMb * nx;
  b.vy += j * invMb * ny;

  a.lastHitByMarbleId = b.id;
  b.lastHitByMarbleId = a.id;

  return { hit: true, impactSpeed: -rvn };
}
