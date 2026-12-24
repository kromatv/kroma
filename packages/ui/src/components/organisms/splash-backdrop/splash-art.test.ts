import { describe, expect, it } from 'vitest';
import { travelShare } from './splash-art.component';

describe('how far a cover drifts', () => {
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
