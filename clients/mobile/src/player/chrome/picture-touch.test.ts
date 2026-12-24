import { describe, expect, it } from 'vitest';
import { fillAsked, skipAt } from './picture-touch';

describe('a double tap on the picture', () => {
  it.each([
    [0, -10],
    [99, -10],
    [100, 0],
    [200, 0],
    [201, 10],
  ])('at %s of 300 points skips %s s', (x, seconds) => {
    expect(skipAt(x, 300)).toBe(seconds);
  });
});

describe('a pinch on the picture', () => {
  it.each([
    [1.5, true],
    [0.5, false],
    [1.1, null],
    [0.9, null],
  ])('to %s asks to fill the screen: %s', (scale, asked) => {
    expect(fillAsked(scale)).toBe(asked);
  });

  it('counts from the smallest one a hand means', () => {
    expect(fillAsked(1 + 0.15)).toBeNull();
    expect(fillAsked(1 - 0.15)).toBe(false);
  });
});
