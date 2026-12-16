// The browse screens' shared text metrics are RESOLVED values, not tokens: the
// stage every TV shell renders into is always 1080 tall.

import { tracking } from '@kromatv/ui/kit';
import { describe, expect, it } from 'vitest';
import { TITLE } from './screen-style';

describe('the hero title', () => {
  it('is the clamp resolved for the 1080 stage', () => {
    // clamp(34px, 5.5vh, 60px) at 1080 tall.
    expect(TITLE.fontSize).toBe(59);
  });

  it('derives its tracking from the size, through the design token', () => {
    expect(TITLE.letterSpacing).toBe(59 * tracking.display);
    expect(TITLE.letterSpacing).toBeCloseTo(-1.18, 5);
  });

  it('sets a line height tighter than the size, as a display face wants', () => {
    expect(TITLE.lineHeight).toBeLessThan(TITLE.fontSize as number);
  });

  it('is bold enough to read at three metres', () => {
    expect(TITLE.fontWeight).toBe('700');
  });
});

describe('what a screen can spread', () => {
  it('carries no colour, so a screen keeps its own ink', () => {
    expect(TITLE).not.toHaveProperty('color');
  });
});
