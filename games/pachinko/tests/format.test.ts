import { describe, it, expect } from 'vitest';
import { formatNumber, formatDuration } from '../src/ui/format';

describe('number and duration formatting up to F100+ magnitudes', () => {
  it('formats small, suffix, scientific, and non-finite edge numbers safely', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(950)).toBe('950');
    expect(formatNumber(1420)).toBe('1.42K');
    expect(formatNumber(8_500_000)).toBe('8.50M');
    expect(formatNumber(8.2e22)).toBe('82.0Sx');
    expect(formatNumber(1.92e45)).toBe('1.92e45');
    expect(formatNumber(NaN)).toBe('0');
    expect(formatNumber(Infinity)).toBe('MAX');
  });

  it('formats Chinese elapsed durations cleanly', () => {
    expect(formatDuration(45)).toBe('45秒');
    expect(formatDuration(862)).toBe('14分22秒');
    expect(formatDuration(7325)).toBe('2小时2分');
  });
});
