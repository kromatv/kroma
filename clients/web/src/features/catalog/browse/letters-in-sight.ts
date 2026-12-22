import type { LetterMark } from '@kromatv/core';
import type { LetterRange } from '@kromatv/ui/kit';
import { type GridGeometry, rowBounds } from '#web/shared/lib/layout/tile-layout';

interface Sight {
  top: number;
  bottom: number;
}

function endOf(next: LetterMark | undefined, geometry: GridGeometry): number {
  return next ? rowBounds(geometry, next.index - 1).bottom : geometry.bottom;
}

/** The first and the last letter with a row in sight, or none when the grid is
 * out of it. A letter that shares its last row with the next one owns that row
 * too. */
export function lettersInSight(
  marks: readonly LetterMark[],
  geometry: GridGeometry,
  sight: Sight,
): LetterRange | undefined {
  const seen = marks.filter(
    ({ index }, at) =>
      rowBounds(geometry, index).top < sight.bottom && endOf(marks[at + 1], geometry) > sight.top,
  );
  const [first] = seen;
  const last = seen.at(-1);
  return first && last ? { first: first.letter, last: last.letter } : undefined;
}
