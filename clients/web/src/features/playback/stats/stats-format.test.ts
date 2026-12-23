import type { Translate } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { bitRate, dimensions, weight } from '#web/features/playback/stats/stats-format';

const t: Translate = (key: string, _vars?: Record<string, unknown>) => key;
const english = { t, locale: 'en' } as const;

describe('bitRate', () => {
  it.each([
    [5, '5 kb/s'],
    [999, '999 kb/s'],
    [999.4, '999 kb/s'],
    [1000, '1.00 Mb/s'],
    [12_345, '12.35 Mb/s'],
  ])('writes %s kb/s as %s', (kbps, written) => {
    expect(bitRate(kbps, english)).toBe(written);
  });

  it.each([undefined, 0, -5])('leaves out %s', (kbps) => {
    expect(bitRate(kbps, english)).toBeUndefined();
  });
});

describe('weight', () => {
  it('writes a weight and leaves out an empty one', () => {
    expect(weight(2_000_000, english)).toBe('format.size.megabytes');
    expect(weight(0, english)).toBeUndefined();
    expect(weight(undefined, english)).toBeUndefined();
  });
});

describe('dimensions', () => {
  it('needs both sides', () => {
    expect(dimensions(1920, 1080)).toBe('1920×1080');
    expect(dimensions(0, 1080)).toBeUndefined();
    expect(dimensions(1920, 0)).toBeUndefined();
  });
});
