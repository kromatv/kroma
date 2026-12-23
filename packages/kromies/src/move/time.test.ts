import { describe, expect, it } from 'vitest';
import { blink } from './time';

describe('blink', () => {
  it('closes the eyes in the middle, and only there', () => {
    const open = [0, 1.89, 1.945, 2, 2.055, 2.11, 4].map((time) => blink(time, 4));

    expect(open.map((share) => Number(share.toFixed(3)))).toEqual([1, 1, 0.5, 0, 0.5, 1, 1]);
  });
});
