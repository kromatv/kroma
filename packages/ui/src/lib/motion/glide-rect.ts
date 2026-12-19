import type { GlideRect } from './glide-box-types';

/** Whether two rects stand in the same place, so a host that rebuilds an equal
 *  rect on every render never restarts a travel. */
export function sameRect(a: GlideRect | null, b: GlideRect | null): boolean {
  if (a === b) {
    return true;
  }
  if (a === null || b === null) {
    return false;
  }
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}
