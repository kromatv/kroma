import { describe, expect, it } from 'vitest';
import { arcPath } from './arc-path';

describe('the filled part of a ring as a path', () => {
  const RING = { centre: 10, radius: 8 };
  const endOf = (share: number) => {
    const [x, y] = arcPath(RING, share).split(' ').slice(-2).map(Number);
    return { x, y };
  };

  it('runs clockwise from the right side to where the share ends', () => {
    expect(arcPath(RING, 0.25)).toMatch(/^M18 10A8 8 0 0 1 /);
    expect(endOf(0.25).x).toBeCloseTo(10);
    expect(endOf(0.25).y).toBeCloseTo(18);
  });

  it('goes the long way round past the half', () => {
    expect(arcPath(RING, 0.75)).toMatch(/^M18 10A8 8 0 1 1 /);
    expect(endOf(0.75).y).toBeCloseTo(2);
  });

  it('is empty with nothing filled, and stops just short of its start when full', () => {
    expect(arcPath(RING, 0)).toBe('');
    expect(endOf(1).x).toBeCloseTo(18, 3);
    expect(endOf(1).y).toBeLessThan(10);
  });
});
