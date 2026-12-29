import { describe, expect, it } from 'vitest';
import { openingFrame } from './opening-frame';

describe("the box of the home's opening", () => {
  it('leaves the first row in view under it', () => {
    expect(openingFrame({ pageWidth: 390, windowHeight: 844 })).toEqual({
      wide: false,
      height: 692,
    });
    expect(openingFrame({ pageWidth: 1360, windowHeight: 900 })).toEqual({
      wide: true,
      height: 774,
    });
  });

  it('sets its controls on one line from an upright tablet up', () => {
    expect(openingFrame({ pageWidth: 719, windowHeight: 900 }).wide).toBe(false);
    expect(openingFrame({ pageWidth: 720, windowHeight: 900 }).wide).toBe(true);
  });

  it('keeps room for its words in a low window, and is not endless in a tall one', () => {
    expect(openingFrame({ pageWidth: 844, windowHeight: 390 }).height).toBe(560);
    expect(openingFrame({ pageWidth: 390, windowHeight: 390 }).height).toBe(520);
    expect(openingFrame({ pageWidth: 1360, windowHeight: 2000 }).height).toBe(860);
    expect(openingFrame({ pageWidth: 390, windowHeight: 1200 }).height).toBe(760);
  });
});
