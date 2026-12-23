import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { amountsOf } from './shelf';

describe('the prices given for a plan', () => {
  it.each([
    ['29,3', { year: 2900, month: 300 }],
    ['29', { year: 2900 }],
  ])('%s are read in cents', (costs, amounts) => {
    expect(amountsOf(costs)).toEqual(amounts);
  });

  it.each(['', '29,', '29,0', '29.5', '-29', '29,3,1', 'free'])('%j is refused', (costs) => {
    expect(() => amountsOf(costs)).toThrow(z.ZodError);
  });
});
