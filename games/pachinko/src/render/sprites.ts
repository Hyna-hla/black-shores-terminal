import { MARBLE_SPECS } from '../sim/constants';
import type { MarbleType } from '../sim/types';

export class SpriteCache {
  private cache = new Map<string, HTMLCanvasElement>();

  private makeOffscreen(size: number): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  }

  public getMarbleSprite(type: MarbleType, condensed: boolean, isChosen: boolean): HTMLCanvasElement | null {
    const key = `m_${type}_${condensed ? 1 : 0}_${isChosen ? 1 : 0}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const size = 48;
    const canvas = this.makeOffscreen(size);
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const cx = size * 0.5;
    const cy = size * 0.5;
    const r = 11;
    const spec = MARBLE_SPECS[type];

    // Outer radial neon glow
    const glowGrad = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 2.1);
    glowGrad.addColorStop(0, isChosen ? 'rgba(255, 224, 96, 0.9)' : condensed ? 'rgba(255, 210, 80, 0.8)' : `${spec.glow}cc`);
    glowGrad.addColorStop(0.55, `${spec.glow}44`);
    glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Condensed halo ring
    if (condensed || isChosen) {
      ctx.strokeStyle = isChosen ? '#ffe066' : '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Core sphere
    const coreGrad = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.35, 1.5, cx, cy, r);
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.28, '#f2ffff');
    coreGrad.addColorStop(0.5, spec.color);
    coreGrad.addColorStop(0.85, type === 'standard' ? '#1789f5' : spec.glow);
    coreGrad.addColorStop(1, type === 'phase' ? 'rgba(110, 210, 255, 0.35)' : spec.glow);

    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle='#f5ffff';
    ctx.lineWidth=1.4;
    ctx.stroke();

    // Distinct silhouette rings for special marble readability
    if (type === 'heavy') {
      ctx.strokeStyle = '#fff0b3';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (type === 'phase') {
      ctx.strokeStyle = '#c8f4ff';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (type === 'emp') {
      ctx.strokeStyle = '#f3d1ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }

    this.cache.set(key, canvas);
    return canvas;
  }

  public getPegSprite(color: string, isBumper: boolean, flashed: boolean): HTMLCanvasElement | null {
    const key = `p_${color}_${isBumper ? 1 : 0}_${flashed ? 1 : 0}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const size = 80;
    const canvas = this.makeOffscreen(size);
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.translate(40,40);
    const tint = flashed ? '#ffffff' : color;
    const disk = (r:number, fill: string | CanvasGradient) => {
      ctx.fillStyle=fill;
      ctx.beginPath();
      ctx.arc(0,0,r,0,Math.PI*2);
      ctx.fill();
    };
    const halo=ctx.createRadialGradient(0,0,8,0,0,40);
    halo.addColorStop(0,tint+'ad');
    halo.addColorStop(0.48,tint+'50');
    halo.addColorStop(1,tint+'00');
    ctx.globalAlpha=isBumper || flashed ? 1 : 0.45;
    disk(40,halo);
    ctx.globalAlpha=1;
    disk(17,'#050923');
    disk(15.8,tint);
    if (isBumper) {
      disk(13,'#1b1038');
      disk(10,tint+'70');
      ctx.fillStyle='#ffffff';
      ctx.beginPath();
      for(let i=0;i<8;i++) {
        const r=i%2===0?10:3.2;
        ctx.lineTo(r*Math.sin(i*Math.PI/4),r*Math.cos(i*Math.PI/4));
      }
      ctx.fill();
      for(let j=0;j<4;j++) {
        ctx.rotate(Math.PI/2);
        ctx.fillStyle=tint;
        ctx.fillRect(-2,-21,4,3);
      }
    } else {
      const inset=ctx.createLinearGradient(0,-12,0,12);
      inset.addColorStop(0,'#9dc5ff');
      inset.addColorStop(0.26,'#4671ae');
      inset.addColorStop(0.72,'#182958');
      inset.addColorStop(1,'#050d30');
      disk(13,flashed?color:inset);
      disk(7,flashed?'#15305c':'#0d1635');
    }
    this.cache.set(key, canvas);
    return canvas;
  }
}
