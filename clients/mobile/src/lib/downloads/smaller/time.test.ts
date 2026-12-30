import { describe, expect, it } from 'vitest';
import { originalSeconds, smallerSeconds } from './time';

const GB = 1_000_000_000;

describe('how long a size takes', () => {
  it.each([
    ['the server is slower than the line', 10_000_000, 1200],
    ['the line is slower than the server', 1_000_000, 2000],
    ['nobody knows the line', null, 1200],
  ])('is the longer of the two for one made while it is sent: %s', (_which, speed, seconds) => {
    const offer = { offered: true, now: true, minutes: 20, bytes: 2 * GB };

    expect(smallerSeconds(offer, speed)).toBe(seconds);
  });

  it('is what the making takes for one made beforehand', () => {
    const offer = { offered: true, minutes: 200, bytes: GB };

    expect(smallerSeconds(offer, 1000)).toBe(12_000);
  });

  it('is not told of a server that never measured itself', () => {
    expect(smallerSeconds({ offered: true, now: true, bytes: GB }, 1000)).toBeNull();
  });

  it('is the weight of the original over the speed of the line, when both are known', () => {
    expect(originalSeconds(3 * GB, 10_000_000)).toBe(300);
    expect(originalSeconds(null, 10_000_000)).toBeNull();
    expect(originalSeconds(3 * GB, null)).toBeNull();
  });
});
