import { cellWidth, columnsFor } from '#ui/components/atoms/grid';

export interface GridGeometry {
  /** Tiles in a row. */
  count: number;
  /** A tile's width, 0 until there is a width to divide. */
  cell: number;
  /** A row's height plus the gap after it. */
  pitch: number;
}

export interface TileSpec {
  /** The width of the box the rows sit in, their inset included. */
  width: number;
  px: number;
  columns: number | undefined;
  min: number | undefined;
  itemHeight: number | undefined;
  ratio: number;
  gap: number;
  rowGap: number;
}

export function gridGeometry(tile: TileSpec): GridGeometry {
  const { columns, min, gap } = tile;
  const room = Math.max(0, tile.width - tile.px * 2);
  const count = Math.max(1, columns ?? (min ? columnsFor(room, min, gap) : 1));
  const cell = cellWidth(room, count, gap);
  const height = tile.itemHeight ?? Math.round(cell * tile.ratio);
  return { count, cell, pitch: height + tile.rowGap };
}
