import { describe, expect, it } from 'vitest';
import { linearOf, luminance, srgbByte } from './color';

describe('linearOf and srgbByte', () => {
  it('round-trips every 8-bit channel', () => {
    const bytes = Array.from({ length: 256 }, (_, byte) => byte);

    const back = bytes.map((byte) => srgbByte(linearOf(byte)));

    expect(back).toEqual(bytes);
  });

  it('reads mid-grey as about a fifth of the light', () => {
    expect(linearOf(128)).toBeCloseTo(0.2158, 3);
  });

  it('clamps light outside what a screen shows', () => {
    expect([srgbByte(-0.5), srgbByte(3)]).toEqual([0, 255]);
  });

  it('reads a channel that is no colour as black', () => {
    expect([linearOf(256), srgbByte(Number.NaN)]).toEqual([0, 0]);
  });
});

describe('luminance', () => {
  it('weighs green the most, the way the eye does', () => {
    expect(luminance([0, 1, 0])).toBeGreaterThan(luminance([1, 0, 1]));
  });
});
