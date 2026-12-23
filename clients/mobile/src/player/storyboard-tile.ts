import type { StoryboardManifest } from '@kromatv/client/media';

/** One preview picture: `sheet` holds them all, and the picture sits at
 * `x`, `y` in it. */
export interface StoryboardTile {
  sheet: string;
  x: number;
  y: number;
  tileW: number;
  tileH: number;
  sheetW: number;
  sheetH: number;
}

/** The preview of the moment `absSec`, the first or last one past either end.
 * None in a storyboard with no picture or no interval between two. */
export function storyboardTile(
  { count, interval, cols, rows, tileW, tileH }: StoryboardManifest,
  sheet: string,
  absSec: number,
): StoryboardTile | null {
  if (count === 0 || interval <= 0) {
    return null;
  }
  const index = Math.min(count - 1, Math.max(0, Math.floor(absSec / interval)));
  return {
    sheet,
    x: (index % cols) * tileW,
    y: Math.floor(index / cols) * tileH,
    tileW,
    tileH,
    sheetW: cols * tileW,
    sheetH: rows * tileH,
  };
}
