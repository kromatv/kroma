import type { StoryboardManifest } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { storyboardTile, tileOrigin } from './storyboard-tile';

const manifest: StoryboardManifest = {
  url: '/art/sheet.jpg',
  interval: 10,
  tileW: 160,
  tileH: 90,
  cols: 5,
  rows: 2,
  count: 8,
  duration: 80,
};

describe('tileOrigin', () => {
  it.each([
    [0, { x: 0, y: 0 }],
    [9.9, { x: 0, y: 0 }],
    [10, { x: 160, y: 0 }],
    [49, { x: 640, y: 0 }],
    [50, { x: 0, y: 90 }],
    [75, { x: 320, y: 90 }],
  ])('finds the tile that shows second %s', (seconds, origin) => {
    expect(tileOrigin(manifest, seconds)).toEqual(origin);
  });

  it('stays on the first tile before the start and on the last one past the end', () => {
    expect(tileOrigin(manifest, -40)).toEqual({ x: 0, y: 0 });
    expect(tileOrigin(manifest, 9999)).toEqual({ x: 320, y: 90 });
  });
});

describe('storyboardTile', () => {
  it('brings the tile into a window of the asked width', () => {
    const tile = storyboardTile({ manifest, url: 'https://server/sheet.jpg' }, 65, 80);

    expect(tile).toEqual({
      width: 80,
      height: 45,
      sheet: 'https://server/sheet.jpg',
      sheetWidth: 800,
      sheetHeight: 180,
      offsetX: -80,
      offsetY: -45,
      scale: 0.5,
    });
  });
});
