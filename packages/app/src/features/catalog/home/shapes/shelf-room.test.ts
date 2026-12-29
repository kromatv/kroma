import { describe, expect, it } from 'vitest';
import { shelfRoom } from './shelf-room';

const besideOf = (width: number) => {
  const { open, slice, gap } = shelfRoom({ width, wide: true });
  return (width - open) / (slice + gap);
};

describe('the room of the open title of a list', () => {
  it('fills a phone, the edge of the next poster in view', () => {
    const { open, gap, height } = shelfRoom({ width: 358, wide: false });

    expect(358 - open - gap).toBe(34);
    expect(height).toBe(400);
  });

  it('is lower on a small phone than on a large one', () => {
    expect(shelfRoom({ width: 288, wide: false }).height).toBe(319);
  });

  it('has one whole poster beside it on a tablet, and two on a computer', () => {
    expect(besideOf(756)).toBe(1);
    expect(besideOf(1120)).toBe(2);
    expect(besideOf(1360)).toBe(2);
  });

  it('keeps the shape of a film on a very wide page, with more posters beside it', () => {
    const { open, height } = shelfRoom({ width: 2400, wide: true });

    expect(height).toBe(460);
    expect(besideOf(2400)).toBeGreaterThan(2);
    expect(open / height).toBeCloseTo(2.3, 0);
  });

  it('draws the posters whole, two by three', () => {
    const { slice, height } = shelfRoom({ width: 1360, wide: true });

    expect(slice / height).toBeCloseTo(2 / 3, 2);
  });
});
