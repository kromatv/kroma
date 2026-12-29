import { describe, expect, it } from 'vitest';
import {
  type MosaicLook,
  mosaicHeight,
  mosaicPlaces,
  mosaicSize,
  type MosaicPlace,
} from './mosaic';

const LOOKS: readonly MosaicLook[] = ['tall', 'spread'];

const area = ({ width, height }: MosaicPlace) => width * height;

const covers = (places: readonly MosaicPlace[]) =>
  places.reduce((sum, place) => sum + area(place), 0);

const overlap = (one: MosaicPlace, other: MosaicPlace) => {
  const across =
    Math.min(one.start + one.width, other.start + other.width) - Math.max(one.start, other.start);
  const down =
    Math.min(one.top + one.height, other.top + other.height) - Math.max(one.top, other.top);
  return across > 0.001 && down > 0.001;
};

describe('a mosaic of pictures', () => {
  it.each(LOOKS)('fills the whole %s block, however few titles it has', (look) => {
    for (let count = 1; count <= mosaicSize(look); count += 1) {
      expect(covers(mosaicPlaces(look, count))).toBeCloseTo(1);
    }
  });

  it.each(LOOKS)('lays no picture of a %s block over another', (look) => {
    for (let count = 1; count <= mosaicSize(look); count += 1) {
      const places = mosaicPlaces(look, count);
      const crossed = places.some((one, at) =>
        places.slice(at + 1).some((other) => overlap(one, other)),
      );
      expect(crossed).toBe(false);
    }
  });

  it('is taller than wide on a phone, and low on a wide page', () => {
    expect(mosaicHeight('tall', 300)).toBe(354);
    expect(mosaicHeight('spread', 1000)).toBe(400);
  });
});
