import { describe, expect, it } from 'vitest';
import { blend, contrast } from './testing-contrast';

describe('the contrast of two colours', () => {
  it('is 21 for black on white, whichever comes first', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21);
    expect(contrast('#FFFFFF', '#000000')).toBeCloseTo(21);
  });

  it('refuses a colour it would read wrong', () => {
    expect(() => contrast('rgba(0, 0, 0, 0.5)', '#FFFFFF')).toThrow(
      'not a hex colour: rgba(0, 0, 0, 0.5)',
    );
  });
});

describe('a colour over a ground', () => {
  it.each([
    ['rgba(255, 255, 255, 0.5)', '#808080'],
    ['rgb(255, 0, 0)', '#FF0000'],
  ])('%s over black is %s', (colour, seen) => {
    expect(blend(colour, '#000000')).toBe(seen.toLowerCase());
  });
});
