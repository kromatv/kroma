import { describe, expect, it } from 'vitest';
import { storyboardTile } from './storyboard-tile';

const MANIFEST = {
  url: '/sheet.jpg',
  count: 8,
  interval: 10,
  duration: 80,
  cols: 5,
  rows: 2,
  tileW: 160,
  tileH: 90,
};

describe('the picture of a moment', () => {
  it.each([
    [-5, 0, 0],
    [9.9, 0, 0],
    [10, 160, 0],
    [50, 0, 90],
    [500, 320, 90],
  ])('at %s s is at %s, %s in the sheet', (sec, x, y) => {
    expect(storyboardTile(MANIFEST, 'sheet.jpg', sec)).toEqual({
      sheet: 'sheet.jpg',
      x,
      y,
      tileW: 160,
      tileH: 90,
      sheetW: 800,
      sheetH: 180,
    });
  });

  it.each([
    ['no picture', { count: 0 }],
    ['no interval', { interval: 0 }],
  ])('is none in a storyboard with %s', (_what, lacking) => {
    expect(storyboardTile({ ...MANIFEST, ...lacking }, 'sheet.jpg', 10)).toBeNull();
  });
});
