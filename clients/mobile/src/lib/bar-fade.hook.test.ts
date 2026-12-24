import { describe, expect, it } from 'vitest';
import { type BarFade, faded } from './bar-fade.hook';

const scrolled = (value: number): BarFade => {
  const scrollY = { value, get: () => value, set: () => undefined };
  return { scrollY: Object.assign(scrollY, HELD), after: 100 };
};

const HELD = {
  addListener: () => undefined,
  removeListener: () => undefined,
  modify: () => undefined,
};

describe('what the bar takes over from the page', () => {
  it.each([
    [0, 0],
    [76, 0],
    [88, 0.5],
    [100, 1],
    [400, 1],
  ])('scrolled %i points, it shows %f of it', (value, shown) => {
    expect(faded(scrolled(value))).toBe(shown);
  });
});
