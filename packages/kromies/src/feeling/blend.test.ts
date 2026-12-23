import { describe, expect, it } from 'vitest';
import { blend, blinking } from './blend';
import { MOODS } from './moods';

describe('blend', () => {
  it('starts at one feeling and ends at the other', () => {
    expect(blend(MOODS.calm, MOODS.sad, 0)).toEqual(MOODS.calm);
    expect(blend(MOODS.star, MOODS.calm, 1)).toEqual(MOODS.calm);
  });

  it('opens and turns the eyes on the way', () => {
    const shut = { ...MOODS.calm, open: [0, 1], look: [0, 0.02] } as const;
    const wide = { ...MOODS.calm, open: [1, 0.5], look: [0.01, 0] } as const;

    const { open, look } = blend(shut, wide, 0.5);

    expect(open).toEqual([0.5, 0.75]);
    expect(look).toEqual([0.005, 0.01]);
  });
});

describe('blinking', () => {
  it('closes each eye from where it is', () => {
    const wink = { ...MOODS.calm, open: [1, 0.2] } as const;

    const { open } = blinking(wink, 0.5);

    expect(open).toEqual([0.5, 0.1]);
  });
});
