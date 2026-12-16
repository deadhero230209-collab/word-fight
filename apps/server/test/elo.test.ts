import { describe, expect, it } from 'vitest';
import { calculateMatchElo, getLevel, levelProgress } from '@wordfight/shared';

describe('calculateMatchElo — spec examples', () => {
  const cases = [
    { name: '1200 vs 1200, 10:9', a: 1200, b: 1200, sa: 10, sb: 9, m: 0.86, d: 26 },
    { name: '1200 vs 1200, 10:6', a: 1200, b: 1200, sa: 10, sb: 6, m: 1.04, d: 31 },
    { name: '1200 vs 1200, 10:0', a: 1200, b: 1200, sa: 10, sb: 0, m: 1.4, d: 42 },
    { name: '1000 beats 1400, 10:5', a: 1000, b: 1400, sa: 10, sb: 5, m: 1.1, d: 60 },
    { name: '1400 beats 1000, 10:8', a: 1400, b: 1000, sa: 10, sb: 8, m: 0.92, d: 5 },
  ];
  for (const c of cases) {
    it(c.name, () => {
      const r = calculateMatchElo({ ratingA: c.a, ratingB: c.b, scoreA: c.sa, scoreB: c.sb, maxScore: 10 });
      expect(r.marginMultiplier).toBe(c.m);
      expect(r.deltaA).toBe(c.d);
      expect(r.deltaB).toBe(-c.d);
    });
  }

  it('uses K=90 during calibration', () => {
    const r = calculateMatchElo({ ratingA: 1000, ratingB: 1000, scoreA: 10, scoreB: 0, maxScore: 10, isCalibrationA: true });
    expect(r.deltaA).toBe(63);
    expect(r.deltaB).toBe(-42);
  });

  it('never drops below 100', () => {
    const r = calculateMatchElo({ ratingA: 120, ratingB: 120, scoreA: 0, scoreB: 10, maxScore: 10 });
    expect(r.newRatingA).toBe(100);
    expect(r.deltaA).toBe(-20);
  });

  it('breaks the delta into base and margin parts', () => {
    const r = calculateMatchElo({ ratingA: 1200, ratingB: 1200, scoreA: 10, scoreB: 0, maxScore: 10 });
    expect(r.breakdownA).toEqual({ base: 30, margin: 12 });
  });

  it('respects explicit winner and margin ratio (HP finish)', () => {
    const r = calculateMatchElo({ ratingA: 1000, ratingB: 1000, scoreA: 3, scoreB: 5, maxScore: 10, winner: 'A', marginRatio: 2 / 3 });
    expect(r.deltaA).toBe(36);
    expect(r.marginMultiplier).toBe(1.2);
  });
});

describe('levels', () => {
  it('maps Elo to Faceit-style levels', () => {
    expect(getLevel(100)).toBe(1);
    expect(getLevel(800)).toBe(1);
    expect(getLevel(801)).toBe(2);
    expect(getLevel(1000)).toBe(3);
    expect(getLevel(1101)).toBe(4);
    expect(getLevel(1850)).toBe(8);
    expect(getLevel(2000)).toBe(9);
    expect(getLevel(2001)).toBe(10);
    expect(getLevel(3500)).toBe(10);
  });
  it('computes progress inside band', () => {
    expect(levelProgress(1100)).toBeCloseTo(1);
    expect(levelProgress(951)).toBeCloseTo(1 / 150);
  });
});
