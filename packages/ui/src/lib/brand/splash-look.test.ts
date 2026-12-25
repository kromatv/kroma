import { describe, expect, it } from 'vitest';
import { driftStart, travelShare } from './splash-look';

describe('travelShare', () => {
  it('goes twice as far in twice the time', () => {
    const box = { width: 1920, height: 1080 };

    expect(travelShare(box, 4000)).toBeCloseTo(travelShare(box, 2000) * 2);
  });

  it('covers the same distance on a small screen as on a large one', () => {
    const wide = travelShare({ width: 2000, height: 0 }, 3000) * 2000;
    const narrow = travelShare({ width: 1000, height: 0 }, 3000) * 1000;

    expect(wide).toBeCloseTo(narrow);
  });

  it('moves six points a second', () => {
    expect(travelShare({ width: 1000, height: 0 }, 10_000)).toBeCloseTo(60 / 120);
    expect(travelShare({ width: 0, height: 1000 }, 10_000)).toBeCloseTo(60 / 80);
  });

  it('stops at the full pan', () => {
    expect(travelShare({ width: 100, height: 100 }, 60_000)).toBe(1);
  });

  it('stays still before the screen has a size', () => {
    expect(travelShare({ width: 0, height: 0 }, 60_000)).toBe(0);
  });
});

describe('driftStart', () => {
  it('starts a small screen at the full pan and a large one short of it', () => {
    expect(driftStart({ width: 400, height: 800 }, 20_000)).toEqual({ x: 0.06, y: 0.04 });

    const { x, y } = driftStart({ width: 1920, height: 1080 }, 20_000);

    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(0.06);
    expect(y / x).toBeCloseTo(0.04 / 0.06);
  });
});
