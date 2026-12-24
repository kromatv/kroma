import { describe, expect, it } from 'vitest';
import { clampTo, readNumber, snapTo } from './number-entry';

describe('the number an entry holds', () => {
  it('reads a number with room around it', () => {
    expect(readNumber(' 12.5 ')).toBe(12.5);
    expect(readNumber('0')).toBe(0);
  });

  it('reads none in an empty or an unfinished entry', () => {
    expect(readNumber('  ')).toBeUndefined();
    expect(readNumber('-')).toBeUndefined();
  });

  it('keeps to the bounds that were given', () => {
    expect(clampTo(5, { min: 10 })).toBe(10);
    expect(clampTo(50, { max: 20 })).toBe(20);
    expect(clampTo(15, { min: 10, max: 20 })).toBe(15);
    expect(clampTo(-1000, {})).toBe(-1000);
  });

  it('rounds to the decimal places of the step', () => {
    expect(snapTo(0.7 + 0.1, 0.1)).toBe(0.8);
    expect(snapTo(4.6, 1)).toBe(5);
  });
});
