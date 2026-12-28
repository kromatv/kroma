import { describe, expect, it } from 'vitest';
import { FILM } from './film.fixture';
import { readMoment, secondAt } from './moment';

const NEVER = Number.POSITIVE_INFINITY;
const REST = { from: 2, to: 3, swing: 2 };
const TWICE_A_SECOND = { ...FILM, rate: 2 };

const numbersAt = (seconds: number) => {
  const now = new Float32Array(FILM.stride);
  readMoment(TWICE_A_SECOND, seconds, now);
  return [...now];
};

describe('the second of a film to show', () => {
  it('is the one it has played to until it rests', () => {
    expect(secondAt(REST, 1.5, NEVER)).toBe(1.5);
  });

  it('swings between the two ends of its rest while it may not end', () => {
    const seconds = [2, 2.5, 3, 4, 11].map((played) => secondAt(REST, played, NEVER));

    expect(seconds).toEqual([
      2,
      expect.closeTo(2.5),
      expect.closeTo(3),
      expect.closeTo(2),
      expect.closeTo(3),
    ]);
  });

  it('goes on from where it swung to once it may end', () => {
    expect(secondAt(REST, 3, 3)).toBeCloseTo(3);
    expect(secondAt(REST, 3.7, 3)).toBeCloseTo(3.7);
  });

  it('never stops for one that may end before its rest', () => {
    expect(secondAt(REST, 3.5, 1)).toBe(3.5);
  });
});

describe('the numbers of a moment', () => {
  it('are in between those of the moments around it', () => {
    expect(numbersAt(1.25)).toEqual([1, 25, 2]);
  });

  it('are those of the first and of the last one outside of the film', () => {
    expect(numbersAt(-1)).toEqual([1, 0, 0]);
    expect(numbersAt(9)).toEqual([0, 40, 8]);
  });

  it('are all zero in a film that has no moment', () => {
    const now = Float32Array.of(7, 7, 7);

    readMoment({ ...FILM, moments: new Float32Array() }, 1, now);

    expect([...now]).toEqual([0, 0, 0]);
  });
});
