import { describe, expect, it } from 'vitest';
import { knotsOf, pairsOf, type Point } from './chart-knots';

const at = (x: number, y: number) => ({ x, y });

const slopesOf = (points: readonly Point[]) => knotsOf(points).map(({ slope }) => slope);

describe('pairsOf', () => {
  it('gives each item with the one after it', () => {
    expect(pairsOf([1, 2, 3])).toEqual([
      [1, 2],
      [2, 3],
    ]);
  });

  it('pairs nothing with fewer than two items', () => {
    expect(pairsOf([])).toEqual([]);
    expect(pairsOf([0])).toEqual([]);
  });
});

describe('knotsOf', () => {
  it('keeps the samples where they are', () => {
    expect(knotsOf([at(0, 4), at(10, 2)])).toEqual([
      { x: 0, y: 4, slope: -0.2 },
      { x: 10, y: 2, slope: -0.2 },
    ]);
  });

  it('is flat everywhere along a flat run', () => {
    expect(slopesOf([at(0, 10), at(10, 10), at(20, 10)])).toEqual([0, 0, 0]);
  });

  it('is flat at a peak, so the curve does not round over the top of it', () => {
    expect(slopesOf([at(0, 0), at(10, 10), at(20, 0)])).toEqual([1, 0, -1]);
  });

  it('holds the secant along a straight run', () => {
    expect(slopesOf([at(0, 0), at(10, 10), at(20, 20)])).toEqual([1, 1, 1]);
  });

  it('leaves a bend at the mean of the two slopes around it', () => {
    expect(slopesOf([at(0, 0), at(10, 10), at(20, 30)])).toEqual([1, 1.5, 2]);
  });

  it('eases a bend too steep for the run beside it down to the limit', () => {
    const [first = 0, bend = 0] = slopesOf([at(0, 0), at(10, 10), at(20, 110)]);

    expect(first).toBeCloseTo(3 / Math.hypot(1, 5.5), 10);
    expect(bend).toBeCloseTo((3 * 5.5) / Math.hypot(1, 5.5), 10);
    expect(Math.hypot(first, bend)).toBeCloseTo(3, 10);
  });

  it('eases a bend only just past the limit', () => {
    const [first = 0, bend = 0] = slopesOf([at(0, 0), at(10, 10), at(20, 60)]);

    expect(Math.hypot(first, bend)).toBeCloseTo(3, 10);
  });

  it('eases both ends of a run by the same share', () => {
    const [, start = 0, end = 0] = slopesOf([at(0, 0), at(10, 10), at(20, 30), at(30, 330)]);

    expect(start).toBeCloseTo((3 * 1.5) / Math.hypot(0.75, 8), 10);
    expect(end).toBeCloseTo((3 * 16) / Math.hypot(0.75, 8), 10);
  });

  it('keeps every slope inside the Fritsch-Carlson limit', () => {
    const steps = pairsOf(knotsOf([at(0, 0), at(1, 1), at(2, 10), at(3, 10.5), at(4, 0)]));

    const reaches = steps.map(([from, to]) => {
      const secant = (to.y - from.y) / (to.x - from.x);
      return Math.hypot(from.slope / secant, to.slope / secant);
    });

    expect(Math.max(...reaches)).toBeLessThanOrEqual(3 + 1e-9);
  });

  it('has no slope to give a lone sample, and nothing at all without one', () => {
    expect(slopesOf([])).toEqual([]);
    expect(slopesOf([at(0, 1)])).toEqual([0]);
  });

  it('reads two samples at the same x as flat rather than dividing by their gap', () => {
    expect(slopesOf([at(0, 10), at(10, 20), at(10, 40), at(20, 50)])).toEqual([1, 0, 0, 1]);
  });
});
