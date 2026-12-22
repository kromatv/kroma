import { describe, expect, it } from 'vitest';
import { lettersInSight } from '#web/features/catalog/browse/letters-in-sight';
import { TILE_ROW_GAP } from '#web/shared/lib/layout/tile-layout';

const PITCH = 300;
const ROWS = 4;

const MARKS = [
  { letter: 'A', index: 0 },
  { letter: 'B', index: 5 },
  { letter: 'C', index: 12 },
];

const gridAt = (top: number) => ({
  top,
  bottom: top + ROWS * PITCH,
  columns: 4,
  pitch: PITCH,
  breaks: [],
});

const seenUpTo = (bottom: number) => lettersInSight(MARKS, gridAt(0), { top: 0, bottom });

const seenFrom = (top: number) => lettersInSight(MARKS, gridAt(0), { top, bottom: 5000 });

describe('lettersInSight', () => {
  it('spans every letter with a row on screen', () => {
    expect(lettersInSight(MARKS, gridAt(0), { top: 0, bottom: 900 })).toEqual({
      first: 'A',
      last: 'B',
    });
  });

  it('counts a letter from the first pixel of its first row', () => {
    expect([seenUpTo(3 * PITCH)?.last, seenUpTo(3 * PITCH + 1)?.last]).toEqual(['B', 'C']);
  });

  it('keeps a letter to the bottom of the row it shares with the next one', () => {
    const endOfRow = 2 * PITCH - TILE_ROW_GAP;
    expect([seenFrom(endOfRow - 1)?.first, seenFrom(endOfRow)?.first]).toEqual(['A', 'B']);
  });

  it('keeps the last letter to the bottom of the grid', () => {
    expect([seenFrom(ROWS * PITCH - 1), seenFrom(ROWS * PITCH)]).toEqual([
      { first: 'C', last: 'C' },
      undefined,
    ]);
  });

  it('has none while the grid is still under the window', () => {
    expect(lettersInSight(MARKS, gridAt(1000), { top: 0, bottom: 900 })).toBeUndefined();
  });
});
