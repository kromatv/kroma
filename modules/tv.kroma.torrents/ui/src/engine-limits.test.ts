import { describe, expect, it } from 'vitest';
import { CEILINGS, limitIn, NO_LIMITS } from './engine-limits';

describe('the limits of the engine', () => {
  it.each([
    ['1200', 1200],
    ['1 200 kb', 1200],
    ['-5', 5],
    ['', 0],
    ['fast', 0],
  ])('reads %j as %i', (text, limit) => {
    expect(limitIn(text)).toBe(limit);
  });

  it('offers a field for each one, all of them open by default', () => {
    expect(CEILINGS.map(({ field }) => field)).toEqual(Object.keys(NO_LIMITS));
    expect(Object.values(NO_LIMITS)).toEqual([0, 0, 0]);
  });
});
