import type { Marble, SimEvent } from '../sim/types';

function quickFmt(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n < 1) return n.toFixed(n < .1 ? 2 : 1);
  if (n < 10) return n.toFixed(1);
  if (n < 1000) return Math.round(n).toString();
  const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  const exp = Math.floor(Math.log10(n) / 3);
  if (exp - 1 < units.length) {
    return `${(n / Math.pow(1000, exp)).toFixed(1)}${units[exp - 1]}`;
  }
  return n.toExponential(1);
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface ShockRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

interface TrailPoint {
  x: number;
  y: number;
}

export class VfxManager {
  public particles: Particle[] = [];
  public floats: FloatText[] = [];
  public rings: ShockRing[] = [];
  public trails: Map<number, TrailPoint[]> = new Map();

  public trauma = 0;
  public shakeTime = 0;
  public shakeCooldown = 0;
  public hitStopTimer = 0;
  public flashAlpha = 0;
  public flashColor = '#00f0ff';

  private maxParticles = 380;
  private maxFloats = 55;

  public addTrauma(amount: number, bypassCooldown = false): void {
    if (!bypassCooldown && this.shakeCooldown > 0) return;
    this.trauma = Math.min(0.85, Math.max(this.trauma, amount));
    if (!bypassCooldown) {
      this.shakeCooldown = 0.75;
    }
  }

  public triggerHitStop(durationSec: number): void {
    // Only extend, never shorten an active freeze; capped <= 0.11s per game-feel guidelines
    this.hitStopTimer = Math.max(this.hitStopTimer, Math.min(0.11, durationSec));
  }

  private spawnParticles(x: number, y: number, count: number, color: string, speed = 150, size = 2.6): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) this.particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 30,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        color,
        size: size * (0.7 + Math.random() * 0.6),
      });
    }
  }

  private spawnFloat(x: number, y: number, text: string, color: string, scale = 1.0, life = 0.95): void {
    if (this.floats.length >= this.maxFloats) this.floats.shift();
    this.floats.push({
      x,
      y,
      vy: -42,
      text,
      color,
      life,
      maxLife: life,
      scale,
    });
  }

  private spawnRing(x: number, y: number, maxR: number, color: string, life = 0.4): void {
    if (this.rings.length > 24) this.rings.shift();
    this.rings.push({ x, y, r: 8, maxR, color, life, maxLife: life });
  }

  public ingestEvents(events: SimEvent[], reduceFlash = false, trial = false): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'peg_hit':
          this.spawnParticles(ev.x, ev.y, ev.electrified ? 5 : 2, ev.electrified ? '#ffe066' : '#38f6ff', 100, 2);
          if (!trial && (ev.electrified || Math.random() < 0.25)) {
            this.spawnFloat(ev.x, ev.y - 8, `+${quickFmt(ev.credits)}`, ev.electrified ? '#ffe066' : '#7ef9ff', 0.82, 0.55);
          }
          break;
        case 'rim_miss':
          this.spawnParticles(ev.x, ev.y, 10, '#ff3355', 170, 2.8);
          this.spawnFloat(ev.x, ev.y - 16, `差${ev.distPx}px!`, '#ff4d6d', 1.0, 1.05);
          break;
        case 'friendly_fire':
          this.spawnParticles(ev.x, ev.y, 18, '#ff2a55', 220, 3.2);
          this.spawnRing(ev.x, ev.y, 56, '#ff2a55', 0.45);
          this.spawnFloat(ev.x, ev.y - 18, 'FRIENDLY FIRE! 内鬼背刺', '#ff2a55', 1.15, 1.35);
          this.addTrauma(0.2);
          break;
        case 'decoy_eject':
          this.spawnParticles(ev.x, ev.y, 12, '#ff1f44', 190, 3);
          this.spawnRing(ev.x, ev.y, 44, '#ff1f44', 0.35);
          this.spawnFloat(ev.x, ev.y - 14, '假洞吞噬!', '#ff3b5c', 0.95, 0.9);
          break;
        case 'updraft_blow':
          this.spawnParticles(ev.x, ev.y, 8, '#00f0ff', 160, 2.4);
          this.spawnFloat(ev.x, ev.y - 12, '逆风吹飞!', '#64d2ff', 0.9, 0.8);
          break;
        case 'gate_slam':
          this.spawnParticles(ev.x, ev.y, 12, '#ff3355', 170, 2.8);
          this.spawnFloat(ev.x, ev.y - 12, '关门夹飞!', '#ff3355', 1.0, 0.95);
          break;
        case 'emp_pulse':
          this.spawnRing(ev.x, ev.y, ev.r, '#c855ff', 0.32);
          this.spawnParticles(ev.x, ev.y, 10, '#d88cff', 140, 2.4);
          break;
        case 'lock_open':
          this.spawnRing(ev.x, ev.y, 85, '#29ffa3', 0.45);
          this.spawnParticles(ev.x, ev.y, 20, '#29ffa3', 210, 3);
          this.spawnFloat(ev.x, ev.y - 16, '闸门泄洪!', '#29ffa3', 1.15, 1.0);
          this.addTrauma(0.22);
          break;
        case 'trap': {
          const labels={key:'点亮 1 / 2',unlocked:'双钥开启 · 3s',return:'回环',skip:'跃下'};
          const color=ev.action==='return'?'#ff5985':ev.action==='key'?'#ffca61':'#6bffe7';
          this.spawnRing(ev.x,ev.y,60,color);
          this.spawnFloat(ev.x,ev.y-24,labels[ev.action],color);
          break;
        }
        case 'slot_spin':
          this.spawnRing(ev.x,ev.y,34,ev.symbol === '7' ? '#ffcf65' : '#bfa4ff',0.3);
          break;
        case 'slot_jackpot':
          this.spawnRing(ev.x, ev.y, 120, '#ffe066', 0.55);
          this.spawnParticles(ev.x, ev.y, 32, '#ffe066', 250, 3.4);
          this.spawnFloat(ev.x, ev.y, '7-7-7 JACKPOT! 瘫痪5s', '#ffe066', 1.25, 1.5);
          this.addTrauma(0.32);
          if (!reduceFlash) {
            this.flashColor = '#ffe066';
            this.flashAlpha = 0.16;
          }
          break;
        case 'slot_bolt':
          this.spawnRing(ev.x, ev.y, 90, '#00f0ff', 0.45);
          this.spawnFloat(ev.x, ev.y, trial?'轮盘充能 +18':'钉柱通电 · 10 倍收益', '#00f0ff', 1.15, 1.3);
          break;
        case 'slot_troll':
          this.spawnRing(ev.x, ev.y, 90, '#ff2a55', 0.45);
          this.spawnFloat(ev.x, ev.y, '机关强化 · 怒气增加', '#ff2a55', 1.1, 1.3);
          break;
        case 'breach':
          this.spawnParticles(ev.x, ev.y, 10, '#29ffa3', 160, 2.8);
          if (ev.pierceStreak >= 2) {
            const label = ev.pierceStreak >= 5 ? `GODLIKE ×${ev.pierceStreak}!` : `PIERCE ×${ev.pierceStreak}!`;
            const col = ev.pierceStreak >= 5 ? '#ff4fd8' : '#ffe066';
            this.spawnFloat(ev.x, ev.y - 10, label, col, 1.12, 1.1);
          } else {
            this.spawnFloat(ev.x, ev.y - 6, ev.credits>0?`+${quickFmt(ev.credits)}`:'+1 穿层', '#29ffa3', 0.95, 0.85);
          }
          break;
        case 'first_breach':
          this.addTrauma(0.38, true);
          if (!reduceFlash) {
            this.flashColor = '#29ffa3';
            this.flashAlpha = 0.18;
          }
          break;
        case 'pwned':
          this.triggerHitStop(0.04);
          this.addTrauma(0.4, true);
          this.spawnRing(ev.x, ev.y, 140, '#29ffa3', 0.55);
          this.spawnParticles(ev.x, ev.y, 34, '#29ffa3', 250, 3.2);
          this.spawnFloat(ev.x, ev.y, '[100% PWNED // 已接管]', '#29ffa3', 1.3, 1.5);
          break;
        case 'boss_hit':
          this.spawnParticles(ev.x, ev.y, ev.siege ? 18 : 7, ev.siege ? '#ffe066' : '#ff4878', ev.siege ? 230 : 140, 2.8);
          this.spawnFloat(ev.x, ev.y - 10, ev.siege ? `破城 -${ev.dmg}!` : `-${ev.dmg}`, ev.siege ? '#ffe066' : '#ff6b9d', ev.siege ? 1.2 : 0.9, 0.75);
          if (ev.siege) {
            this.addTrauma(0.24);
            this.spawnRing(ev.x, ev.y, 70, '#ffe066', 0.35);
          }
          break;
        case 'boss_kill':
          this.triggerHitStop(0.09);
          this.addTrauma(0.75, true);
          this.spawnRing(ev.x, ev.y, 220, '#ffe066', 0.75);
          this.spawnParticles(ev.x, ev.y, 60, '#ffe066', 320, 4);
          this.spawnParticles(ev.x, ev.y, 40, '#ff4878', 260, 3.5);
          this.spawnFloat(ev.x, ev.y, 'CORE SHATTERED!', '#ffe066', 1.45, 1.8);
          if (!reduceFlash) {
            this.flashColor = '#ffe066';
            this.flashAlpha = 0.24;
          }
          break;
        case 'vault_brick_break':
          this.spawnParticles(ev.x, ev.y, 12, '#ffd166', 190, 3);
          break;
        case 'fever_start':
          this.addTrauma(0.45, true);
          if (!reduceFlash) {
            this.flashColor = '#ff4fd8';
            this.flashAlpha = 0.2;
          }
          break;
        case 'skill_cast':
          this.spawnRing(ev.x, ev.y, 140, '#00f0ff', 0.5);
          this.addTrauma(0.24, true);
          break;
        case 'nudge':
          this.addTrauma(0.32, true);
          break;
        case 'chosen_crowned':
          this.spawnRing(ev.x, ev.y, 90, '#ffe066', 0.55);
          this.spawnFloat(ev.x, ev.y - 16, `♛ ${ev.codename}`, '#ffe066', 1.2, 1.7);
          break;
        case 'reincarnate':
          this.spawnRing(ev.x, ev.y, 55, '#00ffd5', 0.35);
          this.spawnFloat(ev.x, ev.y - 12, '⚡ 秽土空投!', '#00ffd5', 0.95, 0.9);
          break;
      }
    }
  }

  public update(dt: number, marbles: Marble[], reduceShake = false): { shakeX: number; shakeY: number; pausedByHitStop: boolean } {
    // Hit-stop decays in real time so it never locks permanently
    let pausedByHitStop = false;
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      pausedByHitStop = true;
    }

    // Trauma-squared shake decays briskly in real time with subtle bounded amplitude (<= 5.5px)
    if (this.shakeCooldown > 0) {
      this.shakeCooldown = Math.max(0, this.shakeCooldown - dt);
    }
    let shakeX = 0;
    let shakeY = 0;
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 2.8);
      this.shakeTime += dt * 34;
      if (!reduceShake) {
        const mag = this.trauma * this.trauma;
        shakeX = 5.5 * mag * Math.sin(this.shakeTime * 1.7);
        shakeY = 4.0 * mag * Math.sin(this.shakeTime * 2.3);
      }
    }

    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.1);
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += 280 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    // Update floating texts
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.floats.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= Math.pow(0.95, dt * 60);
    }

    // Update shock rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      r.r = 8 + (r.maxR - 8) * (1 - Math.pow(1 - progress, 3));
    }

    // Update marble trails
    const activeIds = new Set<number>();
    for (const m of marbles) {
      activeIds.add(m.id);
      const maxLen = m.isChosen ? 16 : m.pierceStreak >= 3 ? 12 : m.weight > 1 ? 8 : 5;
      let pts = this.trails.get(m.id);
      if (!pts) {
        pts = [];
        this.trails.set(m.id, pts);
      }
      const prev = pts.at(-1);
      if (prev && Math.abs(prev.y - m.y) > 120) pts.length = 0;
      if (!prev || m.x !== prev.x || m.y !== prev.y) pts.push({ x: m.x, y: m.y });
      while (pts.length > maxLen) pts.shift();
    }
    for (const id of this.trails.keys()) {
      if (!activeIds.has(id)) this.trails.delete(id);
    }

    return { shakeX, shakeY, pausedByHitStop };
  }
}
