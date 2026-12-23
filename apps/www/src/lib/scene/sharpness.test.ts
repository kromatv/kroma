import { afterEach, describe, expect, it, vi } from 'vitest';
import { sharpnessOf } from './sharpness';

const PHONE = { width: 390, height: 430 };
const PAGE_WIDE = { width: 1700, height: 1000 };

const onScreenOf = (pixels: number) => vi.stubGlobal('devicePixelRatio', pixels);

afterEach(() => vi.unstubAllGlobals());

describe('sharpnessOf', () => {
  it('is that of the screen, up to two pixels for one', () => {
    onScreenOf(1.5);
    expect(sharpnessOf(PHONE, 1)).toBe(1.5);

    onScreenOf(3);
    expect(sharpnessOf(PHONE, 1)).toBe(2);
  });

  it('is a little less for a very large picture', () => {
    onScreenOf(2);

    expect(sharpnessOf(PAGE_WIDE, 1)).toBeCloseTo(Math.SQRT2);
  });

  it('is never less than the page itself because of the size', () => {
    onScreenOf(1);

    expect(sharpnessOf({ width: 3800, height: 2000 }, 1)).toBe(1);
  });

  it('goes down with a device that cannot follow, to three quarters', () => {
    onScreenOf(2);
    expect(sharpnessOf(PHONE, 0.75)).toBe(1.5);

    onScreenOf(1);
    expect(sharpnessOf(PHONE, 0.5)).toBe(0.75);
  });
});
