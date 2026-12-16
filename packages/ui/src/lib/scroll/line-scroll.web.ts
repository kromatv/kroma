import type { TextDirection } from '@kromatv/i18n';

/** A horizontal scroller's own `x`, as `contentOffset` reports it and `scrollTo`
 *  takes it, turned into the distance travelled from the start of the line, or
 *  that distance back into the scroller's `x`. A browser counts a right to left
 *  scroller from its right edge, in negative numbers. */
export function lineScrollX(x: number, dir: TextDirection): number {
  return dir === 'rtl' && x !== 0 ? -x : x;
}
