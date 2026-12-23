import { describe, expect, it } from 'vitest';
import { joinedRanges } from './text-reading';

describe('joinedRanges', () => {
  it('puts the ranges in the order of the text', () => {
    expect(
      joinedRanges([
        [6, 8],
        [0, 2],
      ]),
    ).toEqual([
      [0, 2],
      [6, 8],
    ]);
  });

  it('makes one range of two that touch, overlap or hold each other', () => {
    expect(
      joinedRanges([
        [0, 2],
        [2, 5],
        [4, 7],
        [4, 6],
      ]),
    ).toEqual([[0, 7]]);
  });

  it('leaves the ranges it is given as they were', () => {
    const given = [
      [0, 2],
      [1, 5],
    ] as const;

    joinedRanges(given);

    expect(given).toEqual([
      [0, 2],
      [1, 5],
    ]);
  });
});
