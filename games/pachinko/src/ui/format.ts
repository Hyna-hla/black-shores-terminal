import type { SimEvent } from '../sim/types';

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

export function formatNumber(n: number): string {
  if (Number.isNaN(n)) return '0';
  if (!Number.isFinite(n)) return n > 0 ? 'MAX' : '0';
  if (n < 0) return `-${formatNumber(-n)}`;
  if (n < 1000) return Math.floor(n).toString();

  const tier = Math.floor(Math.log10(n) / 3);
  if (tier < SUFFIXES.length) {
    const scaled = n / Math.pow(1000, tier);
    const decimals = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
    return `${scaled.toFixed(decimals)}${SUFFIXES[tier]}`;
  }
  return n.toExponential(2).replace('+', '');
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  if (s < 60) return `${s}秒`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const remS = s % 60;
  if (h > 0) return `${h}小时${m}分`;
  return remS > 0 ? `${m}分${remS}秒` : `${m}分`;
}

export function formatEventTicker(ev: SimEvent): string | null {
  switch (ev.type) {
    case 'nudge_breach':
      return '拍台穿洞 · 回响进度 +1';
    case 'trap':
      return `[F${ev.floor}] ${{key:'已点亮一侧开关，6 秒内点亮另一侧',unlocked:'双钥接通，底闸停机 3 秒',return:'弹珠回到钉阵',skip:'蓝环传送成功'}[ev.action]}`;
    case 'rim_miss':
      return `[F${String(ev.floor).padStart(2, '0')}] 距真洞仅 ${ev.distPx}px 擦边弹飞!`;
    case 'friendly_fire':
      return `[F${String(ev.floor).padStart(2, '0')}] 内鬼背刺! 友军球撞飞洞口盘旋球!`;
    case 'decoy_eject':
      return `[F${String(ev.floor).padStart(2, '0')}] 弹珠被赤红假洞无情吞噬`;
    case 'updraft_blow':
      return `[F${String(ev.floor).padStart(2, '0')}] 弹珠被逆风吹回`;
    case 'gate_slam':
      return `[F${String(ev.floor).padStart(2, '0')}] 激光闸门最后0.2秒关门夹飞!`;
    case 'slot_jackpot':
      return `[F${String(ev.floor).padStart(2, '0')}] 7-7-7 JACKPOT! 机关短路大开门 5s!`;
    case 'slot_bolt':
      return `[F${String(ev.floor).padStart(2, '0')}] ⚡⚡⚡ 钉柱10倍高压通电!`;
    case 'slot_troll':
      return `[F${String(ev.floor).padStart(2, '0')}] ☠☠☠ 系统整蛊生效! 血压暴涨!`;
    case 'first_breach':
      return `首次抵达 F${String(ev.floor).padStart(2, '0')}! +${formatNumber(ev.credits)} ₵${ev.keys > 0 ? ` +${ev.keys}◆` : ''}`;
    case 'pwned':
      return `[F${String(ev.floor).padStart(2, '0')}] 100% PWNED! 机关已彻底接管`;
    case 'boss_kill':
      return `☠ 防火墙 Boss F${String(ev.floor).padStart(2, '0')} 击碎! +${ev.keys}◆`;
    case 'fever_start':
      return `⚡ CYBER FEVER 过载狂热启动 (${ev.duration}s)! 假洞反转!`;
    case 'chosen_crowned':
      return `♛ 天选之球诞生: ${ev.codename} (连穿×${ev.streak})`;
    case 'chosen_fallen':
      return `✝ ${ev.codename} 止步 F${String(ev.floor).padStart(2, '0')}，载入荣耀殿堂`;
    case 'directive_complete':
      return `🏆 变异挑战协议完成! 永久质变奖励已生效`;
    default:
      return null;
  }
}
