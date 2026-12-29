import { cellWidth, columnsFor } from '@kromatv/ui/kit';

export const TILE_GAP = 18;

export const TILE_ROW_GAP = 24;

const CARD_MIN = 132;
const CARD_MAX = 208;

const POSTER_RATIO = 3 / 2;

function tileMin(room: number): number {
  return Math.min(CARD_MAX, Math.max(CARD_MIN, Math.round(room / 3)));
}

function columnsUnderCap(room: number): number {
  return Math.ceil((room + TILE_GAP) / (CARD_MAX + TILE_GAP));
}

/** How many tiles a `room`-wide grid fits, with no cell wider than the
 * catalogue card. Zero before the row is measured, which is the caller's cue
 * to draw nothing rather than one full-width tile. */
export function tileColumns(room: number): number {
  return room > 0 ? Math.max(columnsFor(room, tileMin(room), TILE_GAP), columnsUnderCap(room)) : 0;
}

export function tileCell(room: number, columns: number): number {
  return cellWidth(room, columns, TILE_GAP);
}

export interface GridShape {
  columns: number;
  cell: number;
  pitch: number;
  rows: number;
  height: number;
}

const NO_SHAPE: GridShape = { columns: 0, cell: 0, pitch: 0, rows: 0, height: 0 };

/** Everything a grid of `items` lays out from, derived from one measured width,
 * each poster with `under` px below it for its caption. One function, because a fresh column count beside a stale pitch reserves a
 * height the rows do not add up to and the page jumps by the difference. */
export function gridShape(room: number, items: number, under = 0): GridShape {
  const columns = tileColumns(room);
  if (columns <= 0 || items <= 0) {
    return NO_SHAPE;
  }
  const cell = tileCell(room, columns);
  const pitch = Math.round(cell * POSTER_RATIO) + under + TILE_ROW_GAP;
  const rows = Math.ceil(items / columns);
  return { columns, cell, pitch, rows, height: rows * pitch - TILE_ROW_GAP };
}

/** Something laid across a grid between two of its rows: how many rows sit
 * above it, and the height it takes with the gap under it. */
export interface GridBreak {
  at: number;
  height: number;
}

/** `shape` with `breaks` laid across it, in the order they come down the grid. */
export function withBreaks(shape: GridShape, breaks: readonly GridBreak[]): GridShape {
  const added = breaks.reduce((sum, { height }) => sum + height, 0);
  return { ...shape, height: shape.height + added };
}

/** How far below the grid's top `row` starts once `breaks` are laid across it. */
export function rowTop(row: number, pitch: number, breaks: readonly GridBreak[]): number {
  const above = breaks.filter(({ at }) => at <= row).reduce((sum, { height }) => sum + height, 0);
  return row * pitch + above;
}

/** How far below the grid's top a break after `rows` rows starts, under those that come `before` it. */
export function breakTop(rows: number, pitch: number, before: readonly GridBreak[]): number {
  return rows * pitch + before.reduce((sum, { height }) => sum + height, 0);
}

interface Spot {
  shift: number;
  within?: number;
}

function spotAt(y: number, pitch: number, breaks: readonly GridBreak[]): Spot {
  let shift = 0;
  for (const { at, height } of breaks) {
    const top = at * pitch + shift;
    if (y < top) {
      break;
    }
    if (y < top + height) {
      return { shift, within: at };
    }
    shift += height;
  }
  return { shift };
}

function firstRowFrom(y: number, pitch: number, breaks: readonly GridBreak[]): number {
  const { shift, within } = spotAt(y, pitch, breaks);
  return within ?? Math.floor((y - shift) / pitch);
}

function lastRowBefore(y: number, pitch: number, breaks: readonly GridBreak[]): number {
  const { shift, within } = spotAt(y, pitch, breaks);
  return within === undefined ? Math.ceil((y - shift) / pitch) - 1 : within - 1;
}

export interface RowWindow {
  first: number;
  count: number;
}

export interface RowWindowInput {
  rows: number;
  pitch: number;
  top: number;
  viewport: number;
  overscan: number;
  breaks?: readonly GridBreak[];
}

export function rowWindow({
  rows,
  pitch,
  top,
  viewport,
  overscan,
  breaks = [],
}: RowWindowInput): RowWindow {
  if (rows <= 0) {
    return { first: 0, count: 0 };
  }
  if (pitch <= 0) {
    return { first: 0, count: 1 };
  }
  const firstSeen = firstRowFrom(-top, pitch, breaks);
  const lastSeen = lastRowBefore(viewport - top, pitch, breaks);
  const first = Math.min(Math.max(firstSeen - overscan, 0), rows - 1);
  const last = Math.min(lastSeen + overscan, rows - 1);
  return { first, count: Math.max(last - first + 1, 0) };
}

/** How many rows down a break may stand and still be worth drawing: one the
 * viewport shows, or that follows within `overscan` rows. */
export function reachOf({
  pitch,
  top,
  viewport,
  overscan,
  breaks = [],
}: Omit<RowWindowInput, 'rows'>): number {
  if (pitch <= 0) {
    return overscan;
  }
  const end = viewport - top;
  return (spotAt(end, pitch, breaks).within ?? lastRowBefore(end, pitch, breaks)) + overscan;
}

export interface GridGeometry {
  top: number;
  bottom: number;
  columns: number;
  pitch: number;
  breaks: readonly GridBreak[];
}

export interface RowBounds {
  top: number;
  bottom: number;
}

export function rowBounds(geometry: GridGeometry, itemIndex: number): RowBounds {
  const row = Math.floor(itemIndex / geometry.columns);
  const top = geometry.top + rowTop(row, geometry.pitch, geometry.breaks);
  return { top, bottom: top + geometry.pitch - TILE_ROW_GAP };
}
