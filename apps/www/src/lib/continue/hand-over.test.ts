import { describe, expect, it } from 'vitest';
import { doneAt, handOverAt } from './hand-over';

describe('handOverAt', () => {
  it('takes the film from the television to the phone, and back', () => {
    const places = [0, 5.15, 8, 11.95, 12.9].map(handOverAt);

    expect(places).toEqual([0, 0.5, 1, 0.5, 0].map((place) => expect.closeTo(place, 5)));
  });

  it('starts again after a round', () => {
    expect(handOverAt(13 + 5)).toBeCloseTo(handOverAt(5), 5);
  });
});

describe('doneAt', () => {
  it('goes on where the film was, over several hand-overs', () => {
    expect(doneAt(0)).toBe(0.34);
    expect(doneAt(26)).toBeCloseTo(0.49, 5);
    expect(doneAt(20)).toBeGreaterThan(doneAt(13));
  });
});
