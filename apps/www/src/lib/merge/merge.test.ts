import { describe, expect, it } from 'vitest';
import { APPS, goingAt, lightAt, OPENS_AT, oneAt, PLACES } from './merge';

const EVERY_APP = Array.from({ length: APPS }, (_, app) => app);
const EVERY_MOMENT = Array.from({ length: 268 }, (_, step) => step * 0.05);

describe('PLACES', () => {
  it('has a place for every program, on every wall', () => {
    expect(PLACES.wide).toHaveLength(APPS);
    expect(PLACES.tall).toHaveLength(APPS);
  });

  it('hangs a row in the middle of its wall', () => {
    const middle = PLACES.wide.reduce((sum, [x]) => sum + x, 0);
    const upper = PLACES.tall.slice(0, 4).reduce((sum, [x]) => sum + x, 0);
    const lower = PLACES.tall.slice(4).reduce((sum, [x]) => sum + x, 0);

    expect(middle).toBeCloseTo(0);
    expect(upper).toBeCloseTo(0);
    expect(lower).toBeCloseTo(0);
  });
});

describe('goingAt', () => {
  it('leaves every program in its place at first, at its full size', () => {
    expect(EVERY_APP.map((app) => goingAt(app, 1.6))).toEqual(
      EVERY_APP.map(() => ({ way: 0, size: 1 })),
    );
  });

  it('brings them all to the middle, much smaller', () => {
    for (const app of EVERY_APP) {
      const { way, size } = goingAt(app, 6);
      expect(way).toBe(1);
      expect(size).toBeCloseTo(0.08);
    }
  });

  it('sends those at the ends first', () => {
    const ways = [0, 1, 2, 3].map((app) => goingAt(app, 3).way);

    expect(ways).toEqual([...ways].sort((one, other) => other - one));
    expect(goingAt(0, 3)).toEqual(goingAt(6, 3));
  });

  it('never jumps, not even where the scene begins again', () => {
    for (const app of EVERY_APP) {
      for (const now of EVERY_MOMENT) {
        const step = Math.abs(goingAt(app, now + 0.05).way - goingAt(app, now).way);
        expect(step).toBeLessThan(0.12);
      }
    }
  });
});

describe('oneAt', () => {
  it('is whole when the scene opens, and in the dark with the seven', () => {
    expect(oneAt(OPENS_AT)).toBe(1);
    expect(lightAt(OPENS_AT)).toBe(1);
    expect(oneAt(1)).toBe(0);
    expect(lightAt(1)).toBe(0);
  });

  it('grows a little too far on its way', () => {
    const sizes = EVERY_MOMENT.map(oneAt);

    expect(Math.max(...sizes)).toBeGreaterThan(1.02);
    expect(Math.max(...sizes)).toBeLessThan(1.2);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(0);
  });
});
