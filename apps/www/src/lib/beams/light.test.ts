import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { describe, expect, it } from 'vitest';
import { lightOf, wheelLedBy } from './light.ts';

describe('lightOf', () => {
  it('reads black as no light and white as all of it', () => {
    expect(lightOf('#000000')).toEqual([0, 0, 0]);
    expect(lightOf('#ffffff')).toEqual([1, 1, 1]);
  });

  it('takes the screen curve out of each channel on its own', () => {
    const [red, green, blue] = lightOf('#80ff08');

    expect(red).toBeCloseTo(0.2159, 4);
    expect(green).toBe(1);
    expect(blue).toBeCloseTo(0.0024, 4);
  });
});

describe('wheelLedBy', () => {
  it('is the whole ring when no colour leads', () => {
    expect(wheelLedBy()).toEqual([...WHEEL_COLORS]);
  });

  it('is mostly the colour that leads, with a beam of each neighbour', () => {
    const [coral, amber, , , , violet] = WHEEL_COLORS;

    expect(wheelLedBy(0)).toEqual([coral, coral, amber, coral, violet, coral]);
  });
});
