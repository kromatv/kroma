import { describe, expect, it } from 'vitest';
import { along, between, chance, eased } from './numbers';

const KEYS = [
  [0, 1],
  [1, 3],
  [2, 4],
  [4, 2],
] as const;

describe('a line through keys', () => {
  it('meets each of them, and stands still before the first and after the last', () => {
    expect([-1, 0, 1, 2, 4, 9].map((t) => along(KEYS, t))).toEqual([1, 1, 3, 4, 2, 2]);
  });

  it('never swings past a key', () => {
    const seen = Array.from({ length: 41 }, (_, i) => along(KEYS, i / 10));

    expect(Math.max(...seen)).toBe(4);
    expect(Math.min(...seen)).toBe(1);
  });

  it('runs on through a key without a stop, when it goes on the same way', () => {
    const before = along(KEYS, 1) - along(KEYS, 0.99);
    const after = along(KEYS, 1.01) - along(KEYS, 1);

    expect(before).toBeGreaterThan(0.01);
    expect(after).toBeCloseTo(before, 3);
  });
});

describe('a part of a time', () => {
  it('stays within its two ends', () => {
    expect([1, 2, 3, 4, 5].map((t) => between(t, 2, 4))).toEqual([0, 0, 0.5, 1, 1]);
  });

  it('is slow at both ends when it is eased', () => {
    expect([2, 2.5, 3, 3.5, 4].map((t) => eased(t, 2, 4))).toEqual([0, 0.15625, 0.5, 0.84375, 1]);
  });
});

describe('chance', () => {
  it('is the same again for the same seed, and even over many', () => {
    const drawn = Array.from({ length: 2000 }, (_, i) => chance(i));

    expect(chance(7)).toBe(drawn[7]);
    expect(drawn.reduce((sum, one) => sum + one, 0) / drawn.length).toBeCloseTo(0.5, 1);
  });
});
