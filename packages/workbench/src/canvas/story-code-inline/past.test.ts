import { describe, expect, it } from 'vitest';
import { past } from './past';

describe('past', () => {
  it('steps over one character of code', () => {
    expect(past('a{b}', 1)).toBe(2);
  });

  it('steps over a whole string, whichever quote opened it', () => {
    expect(past(`"it's" b`, 0)).toBe(6);
    expect(past(`'a' b`, 0)).toBe(3);
    expect(past('x=`{a}` b', 2)).toBe(7);
  });

  it('does not end a string on an escaped quote', () => {
    expect(past(String.raw`"a\"b" c`, 0)).toBe(6);
    expect(past(String.raw`"a\\" c`, 0)).toBe(5);
  });

  it('runs off the end of a string that never closes', () => {
    expect(past('"abc', 0)).toBeGreaterThanOrEqual(4);
  });
});
