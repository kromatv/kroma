import { describe, expect, it } from 'vitest';
import { groomedBy, START } from './dials';

describe('groomedBy', () => {
  it('goes from a few hairs to every one of them', () => {
    expect(groomedBy({ ...START, hairs: 0 }).hairs).toBe(60);
    expect(groomedBy({ ...START, hairs: 1 }).hairs).toBe(60_000);
  });

  it('brings hairs by the factor, so that every part of the dial is seen', () => {
    const [few, some, many] = [0.2, 0.4, 0.6].map((hairs) => groomedBy({ ...START, hairs }).hairs);

    expect(Number(some) / Number(few)).toBeCloseTo(Number(many) / Number(some), 1);
  });

  it('lets them grow to almost half of the ball', () => {
    expect(groomedBy({ ...START, long: 1 }).long).toBeCloseTo(0.45);
  });

  it('leaves the hairs short, loose and straight with every dial down', () => {
    expect(groomedBy({ hairs: 0, long: 0, tufts: 0, comb: 0 })).toEqual({
      hairs: 60,
      long: 0.03,
      tufts: 0,
      comb: 0,
    });
  });
});
