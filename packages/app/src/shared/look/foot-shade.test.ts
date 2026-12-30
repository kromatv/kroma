import { KROMA } from '@kromatv/ui/kit';
import { describe, expect, it } from 'vitest';
import { footShade } from './foot-shade';

describe('the shade behind the words at the foot of a picture', () => {
  it('holds up to the top of the words, then goes in steps too small to see', () => {
    const stops = footShade(330)(KROMA).matchAll(/bg-(\d+)\) (\d+)(?:px)?/g);

    expect(Array.from(stops, ([, alpha, at]) => [Number(at), Number(alpha)])).toEqual([
      [160, 84],
      [260, 70],
      [330, 54],
      [368, 29],
      [406, 10],
      [442, 0],
    ]);
  });
});
