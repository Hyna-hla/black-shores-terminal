import type { FeedbackEvent } from '../types';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'spark' | 'chip' | 'glitch';
  rot: number;
  vrot: number;
}

interface Ring {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

/**
 * Game-feel FX layer implementing trauma-based camera shake (summed sines, real-time decay),
 * WCAG-safe flash limiting (<= 3 Hz + reduceFlash tint fallback), particles, rings, and floating numbers.
 */
export class FxCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private shakeTarget: HTMLElement | null;

  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private texts: FloatingText[] = [];

  trauma = 0;
  shakeStrength = 0.85;
  reduceFlash = false;
  feverActive = false;

  private dirty = true;
  private shakeTime = 0;
  private flashAlpha = 0;
  private flashColor = '#61dbde';
  private lastFlashAt = 0;

  constructor(canvas: HTMLCanvasElement, shakeTarget: HTMLElement | null) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to obtain 2D canvas context for FX layer');
    this.ctx = ctx;
    this.shakeTarget = shakeTarget;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.canvas.style.width = `${window.innerWidth}px`;
    this.canvas.style.height = `${window.innerHeight}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  private triggerFlash(color: string, alpha: number): void {
    const now = performance.now();
    // WCAG 2.3.1 safety: cap flashes to <= 3 per second
    if (now - this.lastFlashAt < 350) return;
    this.lastFlashAt = now;
    this.flashColor = color;
    this.flashAlpha = this.reduceFlash ? 0 : alpha*.48;
  }

  trigger(ev: FeedbackEvent): void {
    const cx = ev.originX ?? window.innerWidth * 0.48;
    const cy = ev.originY ?? window.innerHeight * 0.45;

    if (ev.type.startsWith('win_') || ev.type==='loss' || ev.type==='deal') this.texts.length=0;
    switch (ev.type) {
      case 'overclock':
        this.spawnBurst(cx, cy, 4, '#61dbde', 'spark', 120);
        if (ev.amountText) this.spawnText(cx, cy - 12, ev.amountText, '#61dbde', 0.85);
        break;
      case 'overclock_crit':
        this.addTrauma(0.18);
        this.spawnBurst(cx, cy, 12, '#6ef5c9', 'spark', 210);
        this.spawnRing(cx, cy, 70, '#6ef5c9');
        if (ev.amountText) this.spawnText(cx, cy - 16, ev.amountText, '#6ef5c9', 1.05);
        break;
      case 'bet':
        this.spawnBurst(cx, cy, 5, ev.color ?? '#ffb800', 'chip', 150);
        if (ev.amountText) this.spawnText(cx, cy - 10, ev.amountText, ev.color ?? '#ffb800', 0.9);
        break;
      case 'hack':
        this.addTrauma(0.24);
        this.spawnBurst(cx, cy, 14, '#61dbde', 'glitch', 240);
        this.spawnRing(cx, cy, 110, '#61dbde');
        if (ev.label) this.spawnText(cx, cy - 22, `[${ev.label}] 注入成功`, '#61dbde', 1.05);
        break;
      case 'win_small':
        this.addTrauma(0.14);
        this.spawnBurst(cx, cy, 8, '#6ef5c9', 'chip', 180);
        if (ev.amountText) this.spawnText(cx, cy - 20, ev.amountText, '#6ef5c9', 1.05);
        break;
      case 'win_medium':
        this.addTrauma(0.32);
        this.spawnBurst(cx, cy, 16, '#ffb800', 'chip', 260);
        this.spawnRing(cx, cy, 115, '#ffb800');
        if (ev.amountText) this.spawnText(cx, cy - 24, ev.amountText, '#ffb800', 1.25);
        break;
      case 'win_big':
        this.addTrauma(0.55);
        this.triggerFlash('#f0ab46', 0.22);
        this.spawnBurst(cx, cy, 28, '#f0ab46', 'chip', 340);
        this.spawnBurst(cx, cy, 16, '#61dbde', 'spark', 360);
        this.spawnRing(cx, cy, 180, '#f0ab46');
        if (ev.amountText) this.spawnText(cx, cy - 28, ev.amountText, '#ffea70', 1.5, ev.label);
        break;
      case 'win_epic':
        this.addTrauma(0.85);
        this.triggerFlash('#ffb800', 0.3);
        this.spawnBurst(cx, cy, 42, '#ffb800', 'chip', 440);
        this.spawnBurst(cx, cy, 26, '#ff4d6d', 'spark', 460);
        this.spawnRing(cx, cy, 260, '#ffb800');
        this.spawnRing(cx, cy, 170, '#ff4d6d');
        if (ev.amountText) this.spawnText(cx, cy - 34, ev.amountText, '#ffea70', 1.8, ev.label);
        break;
      case 'win_235':
        this.addTrauma(1.0);
        this.triggerFlash('#6ef5c9', 0.34);
        this.spawnBurst(cx, cy, 55, '#6ef5c9', 'glitch', 520);
        this.spawnBurst(cx, cy, 35, '#f0ab46', 'chip', 460);
        this.spawnRing(cx, cy, 320, '#6ef5c9');
        this.spawnRing(cx, cy, 220, '#61dbde');
        if (ev.amountText) this.spawnText(cx, cy - 40, ev.amountText, '#6ef5c9', 1.95, ev.label);
        break;
      case 'boss_bust':
      case 'fever_start':
      case 'ascend':
        this.addTrauma(0.95);
        this.triggerFlash(ev.type === 'ascend' ? '#a855f7' : '#f0ab46', 0.32);
        this.spawnBurst(cx, cy, 50, '#f0ab46', 'spark', 500);
        this.spawnBurst(cx, cy, 30, '#61dbde', 'glitch', 460);
        this.spawnRing(cx, cy, 340, '#f0ab46');
        this.spawnRing(cx, cy, 230, '#61dbde');
        if (ev.label) this.spawnText(cx, cy - 50, ev.label, '#ffffff', 1.85, ev.amountText);
        break;
      case 'loss':
        this.addTrauma(0.3);
        this.triggerFlash('#ff3355', 0.16);
        if (ev.amountText) this.spawnText(cx, cy - 16, ev.amountText, '#ff4d6d', 1.05);
        break;
      case 'buy':
        if (ev.amountText) this.spawnText(cx, cy+80, ev.amountText, '#6ef5c9', 0.9);
        break;
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    kind: Particle['kind'],
    speed: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = speed * (0.4 + Math.random() * 0.85);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (kind === 'chip' ? 95 : 30),
        size: kind === 'chip' ? 5 + Math.random() * 3.5 : 2.5 + Math.random() * 3.5,
        color,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.45,
        kind,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
      });
    }
    if (this.particles.length > 260) {
      this.particles.splice(0, this.particles.length - 260);
    }
  }

  private spawnRing(x: number, y: number, maxRadius: number, color: string): void {
    this.rings.push({ x, y, radius: 14, maxRadius, color, life: 0, maxLife: 0.42 });
  }

  private spawnText(x: number, y: number, text: string, color: string, scale: number, subtext?: string): void {
    this.texts = this.texts.filter(t=>Math.abs(t.x-x)>95 || t.life>.42);
    this.texts.push({
      x: x + (Math.random() - 0.5) * 32,
      y,
      vy: -68 - scale * 18,
      text,
      subtext,
      color,
      scale,
      life: 0,
      maxLife: .62 + scale * .18,
    });
    if (this.texts.length > 24) this.texts.shift();
  }

  updateAndDraw(realDt: number): void {
    const active=this.trauma>0 || this.flashAlpha>.002 || (this.feverActive && !this.reduceFlash) || this.rings.length || this.particles.length || this.texts.length;
    if(!active && !this.dirty)return;
    this.dirty=!!active;
    const dt = Math.min(0.08, Math.max(0.001, realDt));

    // 1. Update trauma shake (summed sines, decays in real time, snaps to rest at 0)
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 2.1);
      this.shakeTime += dt * 36;
      const shake = this.trauma * this.trauma * this.shakeStrength;
      if (this.shakeTarget) {
        if (this.trauma <= 0.001 || this.shakeStrength <= 0.001) {
          this.shakeTarget.style.transform = '';
        } else {
          const ox = 11 * shake * Math.sin(this.shakeTime * 1.7);
          const oy = 8 * shake * Math.sin(this.shakeTime * 2.3);
          const rot = 0.75 * shake * Math.sin(this.shakeTime * 1.1);
          this.shakeTarget.style.transform = `translate3d(${ox.toFixed(2)}px, ${oy.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`;
        }
      }
    }

    const ctx = this.ctx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    // 2. Fever Mode ambient edge plasma glow
    if (this.feverActive && !this.reduceFlash) {
      const pulse = 0.08 + 0.05 * Math.sin(performance.now() * 0.009);
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.65);
      grad.addColorStop(0, 'rgba(255, 43, 214, 0)');
      grad.addColorStop(1, `rgba(255, 43, 214, ${pulse.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // 3. Screen flash overlay
    if (this.flashAlpha > 0.002) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);
    }

    // 4. Expanding shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.rings.splice(i, 1);
        continue;
      }
      const p = r.life / r.maxLife;
      const easeOut = 1 - Math.pow(1 - p, 3);
      r.radius = 14 + (r.maxRadius - 14) * easeOut;
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = (1 - p) * 0.78;
      ctx.lineWidth = Math.max(1, 5 * (1 - p));
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += (pt.kind === 'chip' ? 480 : 120) * dt;
      pt.vx *= 1 - dt * 1.4;
      pt.rot += pt.vrot * dt;

      const alpha = 1 - pt.life / pt.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;

      if (pt.kind === 'chip') {
        ctx.beginPath();
        ctx.ellipse(0, 0, pt.size, pt.size * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (pt.kind === 'glitch') {
        ctx.fillRect(-pt.size * 1.8, -pt.size * 0.45, pt.size * 3.6, pt.size * 0.9);
      } else {
        ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size);
      }
      ctx.restore();
    }

    // 6. Floating payout numbers with spring pop overshoot
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life += dt;
      if (t.life >= t.maxLife) {
        this.texts.splice(i, 1);
        continue;
      }
      const p = t.life / t.maxLife;
      t.y += t.vy * dt * (1 - p * 0.6);

      // Overshoot ease-back on entry
      const pop = p < 0.16 ? 0.5 + 0.72 * Math.sin((p / 0.16) * (Math.PI * 0.65)) : 1.0;
      const alpha = p > 0.7 ? Math.max(0, 1 - (p - 0.7) / 0.3) : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(t.x, t.y);
      ctx.scale(t.scale * pop, t.scale * pop);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 20px "JetBrains Mono", "Microsoft YaHei", monospace';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(5, 7, 13, 0.92)';
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);

      if (t.subtext) {
        ctx.font = '700 12px "JetBrains Mono", "Microsoft YaHei", sans-serif';
        ctx.strokeText(t.subtext, 0, -21);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(t.subtext, 0, -21);
      }
      ctx.restore();
    }
  }
}
