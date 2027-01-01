import type { StoryboardManifest } from '@kromatv/client/media';

/**
 * One preview tile, scaled to a requested display width, expressed as geometry
 * rather than CSS `background-position`: React Native's `experimental_backgroundImage`
 * takes gradients, not `url()`, so that spelling renders nothing on Apple TV.
 */
export interface StoryboardTile {
  width: number;
  height: number;
  sheet: string;
  /** The sheet's own pixel size - draw at this size and scale by `scale`; asking
   *  the decoder for `sheetWidth * scale` pixels can exceed the GPU's texture
   *  limit and the thumbnail comes out empty. */
  sheetWidth: number;
  sheetHeight: number;
  /** Offset to bring this tile into the window (<= 0). */
  offsetX: number;
  offsetY: number;
  /** Display size over source size: `width / tileW`. */
  scale: number;
}

/** A sheet whose picture is on this device, and where that picture is. */
export interface StoryboardSheet {
  manifest: StoryboardManifest;
  url: string;
}

/** Where the tile of `seconds` starts in the sheet, in the sheet's own pixels.
 *  A position before the start or past the end gives the first or the last tile. */
export function tileOrigin(
  manifest: StoryboardManifest,
  seconds: number,
): { x: number; y: number } {
  const { interval, tileW, tileH, cols, count } = manifest;
  const index = Math.max(0, Math.min(count - 1, Math.floor(seconds / interval)));
  return { x: (index % cols) * tileW, y: Math.floor(index / cols) * tileH };
}

/** The tile of `seconds`, drawn `width` wide. */
export function storyboardTile(
  { manifest, url }: StoryboardSheet,
  seconds: number,
  width: number,
): StoryboardTile {
  const { tileW, tileH, cols, rows } = manifest;
  const { x, y } = tileOrigin(manifest, seconds);
  const scale = width / tileW;
  return {
    width,
    height: Math.round(tileH * scale),
    sheet: url,
    sheetWidth: cols * tileW,
    sheetHeight: rows * tileH,
    offsetX: -Math.round(x * scale),
    offsetY: -Math.round(y * scale),
    scale,
  };
}

/** `tile` drawn `width` wide instead. Null for none, or one of no width. */
export function tileAcross(tile: StoryboardTile | null, width: number): StoryboardTile | null {
  if (!tile || tile.width <= 0) {
    return null;
  }
  const k = width / tile.width;
  return {
    ...tile,
    width,
    height: Math.round(tile.height * k),
    offsetX: tile.offsetX * k,
    offsetY: tile.offsetY * k,
    scale: tile.scale * k,
  };
}
