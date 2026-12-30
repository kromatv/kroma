// Every index here is a row of the list, which counts a header as row 0.

/** A windowed grid's rows, as its one outside caller sees them. */
export interface GridRows {
  /** Put the focus on a row, mounting it first where the window does not hold
   *  it yet. */
  focus: (row: number) => void;
  /** The row the focus is on. */
  focusedRow: number;
}

export interface RowSpec {
  /** Rows of tiles, not counting a header. */
  rows: number;
  /** A row's height plus the gap after it. */
  pitch: number;
  /** The gap inside `pitch`. The bottom row on screen has none after it, so a
   *  viewport holds one row more than its height divides into. */
  gap: number;
  header: boolean;
  /** The header's own height, which need not be a row's. */
  headerSize: number;
  /** The height of the box that clips the strip. */
  viewport: number;
  /** The room the strip keeps above its first row. */
  lead?: number;
}

export interface RowMetrics {
  /** Rows in the list, header included. */
  count: number;
  headerRows: number;
  pitch: number;
  headerSize: number;
  /** Whole rows the viewport shows, at least one. Also the page the strip
   *  moves by, so a row that is on screen is a row a press can reach without
   *  the list moving. */
  visible: number;
  /** The room above the first row. */
  lead: number;
  /** What the rows on screen have to fit in: the viewport, and the gap the
   *  bottom one goes without. */
  room: number;
  /** Everything the strip holds, in px. */
  height: number;
}

export interface RowWindow {
  start: number;
  end: number;
}

// A view is laid on whole pixels of a screen of another size.
const ROUNDING_PX = 1;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function rowMetrics({
  rows,
  pitch,
  gap,
  header,
  headerSize,
  viewport,
  lead = 0,
}: RowSpec): RowMetrics {
  const size = Math.max(1, pitch);
  const head = header ? headerSize : 0;
  return {
    count: rows + (header ? 1 : 0),
    headerRows: header ? 1 : 0,
    pitch: size,
    headerSize: head,
    visible: Math.max(1, Math.floor((viewport + gap) / size)),
    lead,
    room: viewport + gap,
    height: head + rows * size,
  };
}

/** The top of a row, in px from the strip's origin. */
export function rowTop(row: number, metrics: RowMetrics): number {
  return row <= 0 ? 0 : metrics.headerSize + (row - metrics.headerRows) * metrics.pitch;
}

/** The row parked at the top of the viewport while `focused` holds the focus.
 *  Whole pages, so a press that stays on the page moves the ring and leaves the
 *  tiles where they are. */
export function pageRow(focused: number, metrics: RowMetrics): number {
  const page = focused - (focused % metrics.visible);
  return Math.min(page, Math.max(metrics.count - metrics.visible, 0));
}

/** How far the strip has travelled while `focused` holds the focus. */
export function stripOffset(focused: number, metrics: RowMetrics): number {
  return rowTop(pageRow(focused, metrics), metrics);
}

/** The furthest the strip travels: the last page of rows on screen. */
export function stripReach(metrics: RowMetrics): number {
  return stripOffset(Math.max(metrics.count - 1, 0), metrics);
}

/** The rows wholly on screen with the strip at `offset`, which is any place a
 *  hand left it at. One at least. */
export function rowsInView(offset: number, metrics: RowMetrics): RowWindow {
  const { count, headerRows, headerSize, pitch, lead, room } = metrics;
  const gone = offset - lead - ROUNDING_PX;
  const past = Math.max(0, Math.ceil((gone - headerSize) / pitch));
  const first = gone <= 0 ? 0 : past + headerRows;
  const below = offset - lead + ROUNDING_PX + room - headerSize;
  const last = Math.floor(below / pitch) + headerRows - 1;
  const start = clamp(first, 0, Math.max(count - 1, 0));
  return { start, end: clamp(last, start, Math.max(count - 1, 0)) };
}

/** The rows to mount with the strip at `offset`: those on screen, whole or
 *  not, and `overscan - 1` more on either side. */
export function freeWindow(offset: number, metrics: RowMetrics, overscan: number): RowWindow {
  const { start, end } = rowsInView(offset, metrics);
  return {
    start: Math.max(0, start - overscan),
    end: Math.min(metrics.count - 1, end + overscan),
  };
}

/** The rows to mount around `focused`, sliding one row per press so a held D-pad mounts a row at a time. */
export function rowWindow(focused: number, metrics: RowMetrics, overscan: number): RowWindow {
  const top = pageRow(focused, metrics);
  const extra = Math.max(0, overscan - 1);
  return {
    start: Math.max(0, Math.min(top, focused - metrics.visible + 1) - extra),
    end: Math.min(
      metrics.count - 1,
      Math.max(top + metrics.visible - 1, focused + metrics.visible) + extra,
    ),
  };
}

/** The rows to mount while the window trails the focus: the window around
 *  `settled`, stretched over the page `focused` is on and the row either side
 *  of it, so the row a press moves to exists before the trailing window has
 *  caught up. */
export function catchUpWindow(
  focused: number,
  settled: number,
  metrics: RowMetrics,
  overscan: number,
): RowWindow {
  const trailing = rowWindow(settled, metrics, overscan);
  const top = pageRow(focused, metrics);
  return {
    start: Math.max(0, Math.min(trailing.start, top - 1)),
    end: Math.min(metrics.count - 1, Math.max(trailing.end, top + metrics.visible)),
  };
}

/** The rows of a window that hold tiles, which the header's own row does not. */
export function tileRows({ start, end }: RowWindow, { headerRows }: RowMetrics): number[] {
  const first = Math.max(start, headerRows);
  return Array.from({ length: Math.max(0, end - first + 1) }, (_, at) => first + at);
}
