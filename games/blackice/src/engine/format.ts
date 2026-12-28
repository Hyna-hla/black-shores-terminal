import type { HandTier, Rank, Suit } from '../types';

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

export function formatNum(n: number, decimals = 2): string {
  if (!Number.isFinite(n)) return '∞';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs < 1000) {
    if (Math.abs(abs - Math.round(abs)) < 0.001) {
      return sign + Math.round(abs).toString();
    }
    return sign + String(Number(abs.toFixed(decimals)));
  }
  const tier = Math.floor(Math.log10(abs) / 3);
  if (tier < SUFFIXES.length) {
    const scaled = abs / Math.pow(1000, tier);
    const fixed = scaled >= 100 ? scaled.toFixed(1) : scaled.toFixed(decimals);
    return `${sign}${Number(fixed)}${SUFFIXES[tier]}`;
  }
  return sign + abs.toExponential(2);
}

export function formatInt(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  if (Math.abs(n) < 10000) return Math.round(n).toLocaleString('en-US');
  return formatNum(n, 2);
}

export function formatPercent(ratio: number): string {
  const pct = ratio * 100;
  if (pct < 0.01 && pct > 0) return '<0.01%';
  if (pct < 10) return `${pct.toFixed(2)}%`;
  return `${pct.toFixed(1)}%`;
}

export function rankLabel(rank: Rank): string {
  switch (rank) {
    case 14:
      return 'A';
    case 13:
      return 'K';
    case 12:
      return 'Q';
    case 11:
      return 'J';
    default:
      return String(rank);
  }
}

export function suitSymbol(suit: Suit): string {
  switch (suit) {
    case 'S':
      return '♠';
    case 'H':
      return '♥';
    case 'C':
      return '♣';
    case 'D':
      return '♦';
  }
}

export function isRedSuit(suit: Suit): boolean {
  return suit === 'H' || suit === 'D';
}

export function handTierName(tier: HandTier): string {
  switch (tier) {
    case 'leopard':
      return '豹子';
    case 'straight_flush':
      return '顺金';
    case 'flush':
      return '金花';
    case 'straight':
      return '顺子';
    case 'pair':
      return '对子';
    case 'high':
      return '散牌';
  }
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}小时${m}分`;
  if (m > 0) return `${m}分${rem}秒`;
  return `${rem}秒`;
}
