import { describe, expect, it } from 'vitest';
import { isCut } from './cut';

const RED = [1, 0, 0] as const;
const BLUE = [0, 0, 1] as const;
const DARK_RED = [0.8, 0, 0] as const;

describe('isCut', () => {
  it('sees no cut before the first frame read', () => {
    expect(isCut(null, [RED])).toBe(false);
  });

  it('sees no cut in the small changes of a moving shot', () => {
    expect(isCut([RED, RED], [DARK_RED, RED])).toBe(false);
  });

  it('sees a cut when the edges change all at once', () => {
    expect(isCut([RED, RED], [BLUE, BLUE])).toBe(true);
  });

  it('sees no cut when the zones themselves change', () => {
    expect(isCut([RED], [BLUE, BLUE])).toBe(false);
  });

  it('adds up what every channel moved', () => {
    expect(isCut([[0, 0, 0]], [[1, 1, 0]])).toBe(true);
    expect(isCut([[0, 0, 0]], [[0, 1, 1]])).toBe(true);
  });
});
