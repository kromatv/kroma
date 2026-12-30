import { KROMA } from '@kromatv/ui/kit';
import { describe, expect, it } from 'vitest';
import { headShade } from './head-shade';

describe('the shade behind the bar of a page', () => {
  it('holds down to the foot of the bar, then goes in steps too small to see', () => {
    const stops = headShade(103)(KROMA).matchAll(/bg-(\d+)\) (\d+)(?:px)?/g);

    expect(Array.from(stops, ([, alpha, at]) => [Number(at), Number(alpha)])).toEqual([
      [0, 78],
      [103, 70],
      [147, 45],
      [195, 16],
      [237, 0],
    ]);
  });
});
