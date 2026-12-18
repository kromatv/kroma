import { describe, expect, it } from 'vitest';
import { growth, typeSpec } from './tokens/typography';
import { growthCap, lineBox, textScale } from './type-scale';

describe('growthCap', () => {
  it('is the role’s own growth for a string set at the role’s size', () => {
    expect(growthCap(typeSpec.body)).toBe(growth.body);
    expect(growthCap(typeSpec.title, typeSpec.title.size)).toBe(growth.largeTitle);
    expect(growthCap(typeSpec.overline)).toBe(growth.standard);
  });

  it('holds a string set larger than its role to the role’s largest size', () => {
    const cap = growthCap(typeSpec.body, 34);

    expect(cap * 34).toBeCloseTo(typeSpec.body.size * growth.body, 6);
  });

  it('lets a string set smaller than its role grow to the role’s largest size', () => {
    expect(growthCap(typeSpec.body, 8)).toBeCloseTo((16 * growth.body) / 8, 6);
  });

  it('never shrinks a string set past its role’s largest size', () => {
    expect(growthCap(typeSpec.body, 80)).toBe(1);
  });

  it('grows a role that states no growth as body text does', () => {
    expect(growthCap({ family: 'ui', weight: '400', size: 14, ratio: 1.4 })).toBe(growth.body);
  });
});

describe('textScale', () => {
  it.each([
    [1, growth.body, 1],
    [1.5, growth.body, 1.5],
    [3.571, growth.body, 3.1],
    [2, growth.standard, 1.35],
    [3.571, growth.none, 1],
    [0.823, growth.standard, 0.823],
  ])('draws a string at %s with a cap of %s at %s', (fontScale, cap, scale) => {
    expect(textScale(fontScale, cap)).toBe(scale);
  });
});

describe('lineBox', () => {
  it('is the lines’ own height at the default text size', () => {
    expect(lineBox(18, 2, 1)).toBe(36);
  });

  it('rounds a scaled box up so the last line is never cut', () => {
    expect(lineBox(18, 2, 1.35)).toBe(49);
  });
});
