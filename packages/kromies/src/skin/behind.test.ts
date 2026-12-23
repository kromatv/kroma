import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { lampsBehind, lampsOnThings, ownColor } from './behind';

describe('lampsBehind', () => {
  it('puts a cooler lamp on the left and a warmer one on the right', () => {
    const { uFromLeft, uFromRight } = lampsBehind('kiwi', 1);

    expect(uFromLeft.value.b).toBeGreaterThan(uFromRight.value.b);
    expect(uFromRight.value.r).toBeGreaterThan(uFromLeft.value.b * 0.5);
  });

  it('is as strong as asked', () => {
    const [full, half] = [lampsBehind('azu', 1), lampsBehind('azu', 0.5)];

    expect(half.uFromLeft.value.r).toBeCloseTo(0.5 * full.uFromLeft.value.r);
  });

  it('leaves no light with the lamps off', () => {
    expect(lampsOnThings(0).uFromLeft.value).toEqual(new Color(0, 0, 0));
  });
});

describe('ownColor', () => {
  it('is another one for each Kromie', () => {
    expect(ownColor('coco').equals(ownColor('vio'))).toBe(false);
  });
});
