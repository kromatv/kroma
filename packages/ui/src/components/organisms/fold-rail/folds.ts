/** A row of `count` items as wide as `open`, all but one folded down to `slice`. */
export interface Folds {
  count: number;
  open: number;
  slice: number;
  gap: number;
  /** The room the row has. A longer row slides along as it is turned. */
  room: number;
}

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

const lastOf = ({ count }: Folds) => Math.max(0, count - 1);

function slidOff(folds: Folds, page: number): number {
  const { open, slice, gap, room } = folds;
  const last = lastOf(folds);
  const long = open + last * (slice + gap);
  return last > 0 ? (Math.max(0, long - room) * page) / last : 0;
}

/** How many items past the open one are drawn: those in view, the one a finger brings in as it turns
 *  the row, and one more. */
export const drawnAhead = ({ open, slice, gap, room }: Folds) =>
  Math.ceil(Math.max(0, room - open) / (slice + gap)) + 2;

/** The places an item's fold and offset turn a corner, for a row that stands on `page`. */
export function cornersOf(folds: Folds, index: number): number[] {
  const last = lastOf(folds);
  return [-1, 0, index - 1, index, index + 1, last, last + 1].filter(
    (page) => page >= -1 && page <= last + 1,
  );
}

function foldedAt(folds: Folds, index: number, page: number): number {
  const on = between(page, 0, lastOf(folds));
  return (folds.open - folds.slice) * Math.min(1, Math.abs(index - on));
}

function startsAt(folds: Folds, index: number, page: number): number {
  const { open, slice, gap } = folds;
  const on = between(page, 0, lastOf(folds));
  const past = (on - page) * (slice + gap);
  return (
    index * (slice + gap) + (open - slice) * between(index - on, 0, 1) - slidOff(folds, on) + past
  );
}

/** Where an item and what it holds stand, in px, while the row stands on `page`. `cut` is what is folded away of it, at its start. `cover` is how much larger its folded face is drawn, to fill what is seen of it. */
export function placesAt(folds: Folds, index: number, page: number) {
  const cut = foldedAt(folds, index, page);
  return {
    item: startsAt(folds, index, page) - cut,
    cut,
    picture: -cut / 2,
    folded: (folds.open - folds.slice - cut) / 2,
    cover: (folds.open - cut) / folds.slice,
  };
}
