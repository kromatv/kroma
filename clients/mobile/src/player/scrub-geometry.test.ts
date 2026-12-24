import { describe, expect, it } from 'vitest';
import { previewPicture, previewStart, shareOf, timeAt } from './scrub-geometry';

describe('the share of a film a moment covers', () => {
  it.each([
    [25, 100, 0.25],
    [130, 100, 1],
    [25, 0, 0],
  ])('%s s of %s is %s', (at, dur, share) => {
    expect(shareOf(at, dur)).toBe(share);
  });
});

describe('the moment under a finger', () => {
  it.each([
    [200, 50],
    [-10, 0],
    [500, 100],
  ])('%s points along is %s s', (x, seconds) => {
    expect(timeAt(x, { width: 400, dur: 100 })).toBe(seconds);
  });
});

describe('where the preview starts', () => {
  it.each([
    [0, 0],
    [0.5, 126],
    [1, 252],
  ])('at %s of the bar, %s points along', (share, start) => {
    expect(previewStart(share, 400)).toBe(start);
  });
});

describe('the picture of a preview', () => {
  it('is as wide as the preview, whatever the size of the tile', () => {
    const tile = { sheet: 'a', x: 74, y: 40, tileW: 74, tileH: 40, sheetW: 148, sheetH: 80 };

    const picture = previewPicture(tile);

    expect(picture).toEqual({
      height: 80,
      sheet: { start: -148, top: -80, width: 296, height: 160 },
    });
  });
});
