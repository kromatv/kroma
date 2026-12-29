const POSTER = 2 / 3;
const CINEMA = 2.3;
const PEEK = 34;
const NARROW = { gap: 12, height: 400, perWidth: 1.32 } as const;
const WIDE = { gap: 18, height: 460 } as const;
const ONE_BESIDE = { under: 1100, perWidth: 0.45 } as const;
const PER_WIDTH = 0.27;

/** The sizes of the viewer's list across a row: a title wide `open`, the posters beside it `slice` wide. */
export interface ShelfRoom {
  open: number;
  slice: number;
  gap: number;
  height: number;
}

function narrowRoom(width: number): ShelfRoom {
  const { gap, height, perWidth } = NARROW;
  const open = width - PEEK - gap;
  const tall = Math.round(Math.min(height, open * perWidth));
  return { open, slice: Math.round(tall * POSTER), gap, height: tall };
}

function wideRoom(width: number): ShelfRoom {
  const { gap } = WIDE;
  const one = width < ONE_BESIDE.under;
  const height = Math.round(Math.min(WIDE.height, width * (one ? ONE_BESIDE.perWidth : PER_WIDTH)));
  const slice = Math.round(height * POSTER);
  const spare = Math.round((width - height * CINEMA) / (slice + gap));
  const beside = one ? 1 : Math.max(2, spare);
  return { open: width - beside * (slice + gap), slice, gap, height };
}

/** Whole posters beside the open title, which has all the rest of the row. On a phone the next one only shows its edge. */
export const shelfRoom = ({
  width,
  wide,
}: Readonly<{ width: number; wide: boolean }>): ShelfRoom =>
  wide ? wideRoom(width) : narrowRoom(width);
