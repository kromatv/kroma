import { space } from '#ui/core/tokens';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';

/**
 * The points a seam takes out of the group. A handle is laid out whole rather
 * than hanging over its neighbours: macOS paints a scrolling panel's scrollbar
 * on top, right at that edge, and the cursor would flicker between the two.
 */
export const HANDLE_THICKNESS = space[4];

const COLUMN_GRAB = space[3];
const GRIP = { long: space[6], short: space[1] };

export type SeamVariant = 'panel' | 'column';

/** The box a pointer can grab: a gutter of its own between two panels, or the
 *  end of a column's header. */
export function grabBox(variant: SeamVariant, orientation: GroupOrientation) {
  if (variant === 'column') {
    return { absolute: true, top: 0, bottom: 0, end: 0, w: COLUMN_GRAB } as const;
  }
  return orientation === 'horizontal' ? { w: HANDLE_THICKNESS } : { h: HANDLE_THICKNESS };
}

/** A strip as long as the seam and `thickness` across it. */
export function stripBox(orientation: GroupOrientation, thickness: number) {
  return orientation === 'horizontal'
    ? ({ absolute: true, top: 0, bottom: 0, w: thickness } as const)
    : ({ absolute: true, start: 0, end: 0, h: thickness } as const);
}

/** The short bar in the middle of the seam. */
export function gripBox(orientation: GroupOrientation) {
  return orientation === 'horizontal'
    ? { w: GRIP.short, h: GRIP.long }
    : { w: GRIP.long, h: GRIP.short };
}
