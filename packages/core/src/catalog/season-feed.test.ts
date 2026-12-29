import { describe, expect, it } from 'vitest';
import { seasonsDrawn } from './season-feed';

const SERIES = [
  { number: 1, lines: 10 },
  { number: 2, lines: 3 },
  { number: 3, lines: 4 },
  { number: 4, lines: 9 },
  { number: 5, lines: 20 },
];

const drawn = (opensOn: number | null, turns: number) =>
  seasonsDrawn(SERIES, { opensOn, turns, linesOf: ({ lines }) => lines }).map(
    ({ number }) => number,
  );

describe('a list of episodes that goes on from season to season', () => {
  it('begins with one season, then takes one more each turn', () => {
    expect(drawn(4, 1)).toEqual([4]);
    expect(drawn(4, 2)).toEqual([4, 5]);
  });

  it('takes short seasons together, so there is always something to scroll', () => {
    expect(drawn(1, 1)).toEqual([1]);
    expect(drawn(1, 2)).toEqual([1, 2, 3, 4]);
    expect(drawn(1, 3)).toEqual([1, 2, 3, 4, 5]);
  });

  it('begins with the first season for one nobody named, or that is gone', () => {
    expect(drawn(null, 1)).toEqual([1]);
    expect(drawn(12, 1)).toEqual([1]);
  });

  it('ends with the last season, however far the reader goes', () => {
    expect(drawn(5, 9)).toEqual([5]);
  });
});
