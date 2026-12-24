import { describe, expect, it } from 'vitest';
import {
  CONFETTI,
  confetti,
  HEARTS,
  hearts,
  NOTES,
  notes,
  type Path,
  PUFFS,
  puffs,
  QUESTIONS,
  question,
  SPARKLES,
  sparkles,
  STARS,
  stars,
  ZEDS,
  zeds,
} from './paths';

const ALL: [string, number, Path][] = [
  ['confetti', CONFETTI, confetti],
  ['hearts', HEARTS, hearts],
  ['notes', NOTES, notes],
  ['puffs', PUFFS, puffs],
  ['question', QUESTIONS, question],
  ['sparkles', SPARKLES, sparkles],
  ['stars', STARS, stars],
  ['zeds', ZEDS, zeds],
];

const FACE = { middle: 0.34, radius: 0.16 };

const MOMENTS = Array.from({ length: 120 }, (_, index) => index / 12);

describe('what floats around a Kromie', () => {
  it.each(ALL)('%s are always as many, over the ground and never inside out', (_, count, path) => {
    const seen = MOMENTS.map(path);

    const all = seen.flat();
    expect(seen.every((things) => things.length === count)).toBe(true);
    expect(Math.min(...all.map(({ at }) => at[1]))).toBeGreaterThan(0);
    expect(Math.min(...all.map(({ size }) => size))).toBeGreaterThanOrEqual(0);
  });

  it.each(ALL.slice(1))('%s stay off its face', (_, __, path) => {
    const all = MOMENTS.flatMap(path);

    const nearest = Math.min(...all.map(({ at }) => Math.hypot(at[0], at[1] - FACE.middle)));

    expect(nearest).toBeGreaterThan(FACE.radius);
  });

  it('is too small to see when it comes and when it goes', () => {
    const jumps = MOMENTS.flatMap((now) => {
      const [before, after] = [hearts(now), hearts(now + 0.01)];
      return before.flatMap(({ at, size }, index) =>
        Math.abs(at[1] - (after[index]?.at[1] ?? 0)) > 0.2 ? [size] : [],
      );
    });

    expect(Math.max(0, ...jumps)).toBeLessThan(0.1);
  });

  it('drops its paper to the ground', () => {
    const [before, after] = [confetti(1), confetti(1.05)];

    const falling = before.filter(({ at }, index) => (after[index]?.at[1] ?? 9) < at[1]);

    expect(falling.length).toBeGreaterThan(0.9 * CONFETTI);
  });
});
