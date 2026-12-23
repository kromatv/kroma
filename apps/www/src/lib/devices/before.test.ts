import { describe, expect, it } from 'vitest';
import { devicesBefore, kromieBefore } from './before';
import { TALL, TV_HIGH, WIDE } from './plan';

describe('what stands before a television', () => {
  it('is a Kromie on the floor, in the metres of the television', () => {
    const [real, half] = [
      kromieBefore({ right: 0.5, near: 1 }),
      kromieBefore({ right: 0.5, near: 1, size: 0.5 }),
    ];

    expect(real.toArray()).toEqual([0.5, 0.32 - TV_HIGH, 1, 0.3]);
    expect(half.toArray()).toEqual([1, 0.64 - TV_HIGH, 2, 0.6]);
  });

  it('is each device that has a stand, as large as it is there', () => {
    const [phone] = devicesBefore(TALL);

    expect(devicesBefore(WIDE)).toHaveLength(3);
    expect(phone?.x).toBe(0.98);
    expect(phone?.w).toBeCloseTo(1.72 * 0.16);
  });
});
