/** The gap between genre tiles. */
export const GENRE_GAP = 12;

const SHARE = 0.22;
const NARROWEST = 160;
const WIDEST = 304;

/** The narrowest a genre tile draws on a screen `width` wide: a little over a
 *  fifth of it, never under a phone's pair of columns, never over a desktop's cap. */
export function genreCellMin(width: number): number {
  return Math.round(Math.min(Math.max(width * SHARE, NARROWEST), WIDEST));
}
