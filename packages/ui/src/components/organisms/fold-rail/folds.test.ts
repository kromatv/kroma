import { describe, expect, it } from 'vitest';
import { cornersOf, drawnAhead, type Folds, placesAt } from './folds';

const ROW: Folds = { count: 4, open: 200, slice: 40, gap: 10, room: 350 };
const LONG: Folds = { ...ROW, count: 11, room: 400 };

const seen = (folds: Folds, page: number) =>
  Array.from({ length: folds.count }, (_, index) => {
    const { item, cut } = placesAt(folds, index, page);
    return { start: Math.round(item + cut), width: Math.round(folds.open - cut) };
  });

describe('the folds of a row', () => {
  it('opens the item the row stands on and folds the others beside it', () => {
    expect(seen(ROW, 1)).toEqual([
      { start: 0, width: 40 },
      { start: 50, width: 200 },
      { start: 260, width: 40 },
      { start: 310, width: 40 },
    ]);
  });

  it('gives one item the width the other loses, half way between them', () => {
    const [first, second, third] = seen(ROW, 0.5);

    expect(first).toEqual({ start: 0, width: 120 });
    expect(second).toEqual({ start: 130, width: 120 });
    expect(third?.start).toBe(260);
  });

  it('slides a row longer than its room, its end in view on the last item', () => {
    const last = seen(LONG, 10).at(-1);

    expect(seen(LONG, 0)[0]?.start).toBe(0);
    expect((last?.start ?? 0) + (last?.width ?? 0)).toBe(LONG.room);
  });

  it('follows a finger past either end without folding the item there', () => {
    expect(seen(ROW, -0.2)[0]).toEqual({ start: 10, width: 200 });
    expect(seen(ROW, 3.2)[3]).toEqual({ start: 140, width: 200 });
  });

  it('keeps a lone item open, at the start', () => {
    expect(seen({ ...ROW, count: 1 }, 0)).toEqual([{ start: 0, width: 200 }]);
  });

  it('keeps the picture and the folded face centred in what is seen of an item', () => {
    expect(placesAt(ROW, 0, 0.5)).toMatchObject({ cut: 80, picture: -40, folded: 40 });
    expect(placesAt(ROW, 0, 1)).toMatchObject({ cut: 160, picture: -80, folded: 0 });
  });

  it('draws the folded face as wide as what is seen of an item', () => {
    expect(placesAt(ROW, 0, 0.5).cover * ROW.slice).toBe(120);
    expect(placesAt(ROW, 0, 1).cover).toBe(1);
  });

  it('turns only where the item beside it opens or the row ends', () => {
    expect(cornersOf(ROW, 0)).toEqual([-1, 0, -1, 0, 1, 3, 4]);
    expect(cornersOf(LONG, 5)).toEqual([-1, 0, 4, 5, 6, 10, 11]);
  });

  it.each([
    [350, 5],
    [340, 5],
    [200, 2],
    [120, 2],
  ])('draws the folds that %i px hold beside the open item, and two more', (room, ahead) => {
    expect(drawnAhead({ ...ROW, room })).toBe(ahead);
  });
});
