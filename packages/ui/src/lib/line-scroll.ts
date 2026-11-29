import type { TextDirection } from '@kromatv/i18n';

/** A horizontal scroller's own `x`, as `contentOffset` reports it and `scrollTo`
 *  takes it, turned into the distance travelled from the start of the line, or
 *  that distance back into the scroller's `x`: the same number here. */
export function lineScrollX(x: number, _dir: TextDirection): number {
  return x;
}
