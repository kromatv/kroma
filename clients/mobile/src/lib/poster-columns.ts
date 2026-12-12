import { breakpoint } from '@kromatv/ui/kit';
import { spacing } from '#mobile/lib/theme';

/** The space between two posters of a grid, across and down. */
export const POSTER_GAP = 12;

const POSTER_AIM = 150;
const COMPACT_FOUR_AT = 500;

const compactColumns = (width: number) => (width >= COMPACT_FOUR_AT ? 4 : 3);

function evenColumns(room: number): number {
  const exact = (room + POSTER_GAP) / (POSTER_AIM + POSTER_GAP);
  const fewer = Math.max(2, 2 * Math.floor(exact / 2));
  return exact - fewer <= 1 ? fewer : fewer + 2;
}

/** How many posters a grid `width` wide sets on a row, and how wide each is.
 *  A phone keeps three or four; a regular width takes the even count whose
 *  posters come nearest 150pt, so a foldable's hinge falls between two. */
export function gridMetrics(
  width: number,
  gutterSum: number = spacing.md * 2,
): { cols: number; cardW: number } {
  const room = width - gutterSum;
  const cols = width < breakpoint.md ? compactColumns(width) : evenColumns(room);
  const cardW = Math.floor((room - POSTER_GAP * (cols - 1)) / cols);
  return { cols, cardW };
}
