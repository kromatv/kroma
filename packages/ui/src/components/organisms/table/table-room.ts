import { space } from '#ui/core/tokens';
import { nestedRadius, type Radius } from '#ui/core/tokens/layout';
import { MEMBER_INSET } from '#ui/lib/focus-ring/ring-scope';

/** The px a framed cell keeps on either side of what it holds. */
export const CELL_ROOM = space[3];

/** What a row standing in a corner adds to its cells' own room, so that its
 *  first word starts where the curve ends. */
export function rowRoom(corner: Radius): Radius {
  return nestedRadius(corner, CELL_ROOM);
}

/** The width a framed table stops shrinking at, given its columns'. */
export function framedWidth(columns: number, corner: Radius): Radius {
  const room = rowRoom(corner);
  const inside = columns + MEMBER_INSET * 2;
  return typeof room === 'number' ? inside + room * 2 : `calc(${inside}px + 2 * ${room})`;
}
