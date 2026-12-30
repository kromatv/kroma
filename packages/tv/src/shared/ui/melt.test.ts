import { describe, expect, it } from 'vitest';
import { melt } from './melt';

const placesOf = (layer: string) => [...layer.matchAll(/([\d.]+)%/g)].map(([, at]) => Number(at));

describe('melt', () => {
  it('turns the way it is told', () => {
    expect(melt(270, { to: 40 })).toMatch(/^linear-gradient\(270deg, /);
  });

  it('goes from the edge to where the picture stands alone, in even steps', () => {
    expect(placesOf(melt(0, { to: 40 }))).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40]);
  });

  it('starts where it is told, so the page shows whole before it', () => {
    const places = placesOf(melt(0, { from: 20, to: 60 }));

    expect(places.at(0)).toBe(20);
    expect(places.at(-1)).toBe(60);
  });
});
