import { rhythm } from '@kromatv/ui/kit';
import { describe, expect, it } from 'vitest';
import { posterWidth } from './poster-width';

const columns = (width: number) => {
  if (width >= 900) {
    return 6;
  }
  if (width >= 600) {
    return 4;
  }
  return 3;
};

describe('posterWidth', () => {
  it('fits three columns on a phone', () => {
    expect(posterWidth(390)).toBe(Math.floor((390 - 32 - 24) / 3));
  });

  it('steps up to four columns on a small tablet', () => {
    expect(posterWidth(600)).toBe(Math.floor((600 - 32 - 12 * 3) / 4));
    expect(posterWidth(599)).toBe(Math.floor((599 - 32 - 24) / 3));
  });

  it('steps up to six on a large tablet', () => {
    expect(posterWidth(900)).toBe(Math.floor((900 - 32 - 12 * 5) / 6));
    expect(posterWidth(899)).toBe(Math.floor((899 - 32 - 12 * 3) / 4));
  });

  it('always leaves room for the padding and the gutters', () => {
    for (const width of [320, 390, 430, 600, 768, 900, 1024, 1366]) {
      const cols = columns(width);
      const used = posterWidth(width) * cols + 12 * (cols - 1) + 32;
      expect(used).toBeLessThanOrEqual(width);
    }
  });

  it('returns whole pixels', () => {
    for (const width of [320, 375, 390, 414, 600, 900]) {
      expect(Number.isInteger(posterWidth(width))).toBe(true);
    }
  });

  it('grows with the screen', () => {
    expect(posterWidth(430)).toBeGreaterThan(posterWidth(390));
  });

  it('stops at the kit card width on a desktop page', () => {
    expect(posterWidth(1664)).toBe(rhythm.cardWidth);
  });
});
