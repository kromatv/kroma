import { describe, expect, it } from 'vitest';
import { apart, inMillis, middleCosts } from './result';

const run = (mount: number, update: number) => ({
  yardstick: 1,
  scenes: [{ id: 'card', mount, update }],
  failed: {},
});

describe('inMillis', () => {
  it('counts each cost with what a yardstick took', () => {
    expect(inMillis(run(4, 2), 0.5).scenes).toEqual([{ id: 'card', mount: 2, update: 1 }]);
  });
});

describe('middleCosts', () => {
  it('keeps the middle value of each cost', () => {
    const middle = middleCosts([run(30, 1), run(10, 3), run(20, 2)]);

    expect(middle).toEqual([{ id: 'card', mount: 20, update: 2 }]);
  });

  it('is empty when nothing ran', () => {
    expect(middleCosts([])).toEqual([]);
  });
});

describe('apart', () => {
  it.each([
    [[1, 2], [3, 4], true],
    [[3, 4], [1, 2], true],
    [[1, 3], [2, 4], false],
    [[2, 2], [2, 2], false],
  ])('%j and %j: %s', (before, after, expected) => {
    expect(apart(before, after)).toBe(expected);
  });
});
