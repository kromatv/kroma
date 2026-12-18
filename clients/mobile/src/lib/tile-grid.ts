import { columnsFor } from '@kromatv/ui/kit';
import { spacing } from '#mobile/lib/theme';

const CELL = 120;

/** The space between two profile tiles, across and down. */
export const TILE_GAP = spacing.lg;

/** How a row of profile tiles is cut into columns, and the width they take. */
export interface TileGrid {
  columns: number;
  width: number;
}

/** The grid `count` profile tiles take in `room`: as many fixed-width columns
 *  as fit, never more than there are tiles, so every avatar sits in a column
 *  and the grid can be centred as one block. */
export function tileGrid(room: number, count: number): TileGrid {
  const columns = Math.max(1, Math.min(count, columnsFor(room, CELL, TILE_GAP)));
  return { columns, width: columns * CELL + (columns - 1) * TILE_GAP };
}
