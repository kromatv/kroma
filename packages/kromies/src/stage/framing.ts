import type { Box3 } from 'three';

/** From one Kromie to the next on a stage. */
export const SPACING = 1;

/** Degrees, narrow enough that the face stays round. */
export const FIELD_OF_VIEW = 14;

/** Room for an arm that waves. */
const MARGIN = 0.07;

/** Room for a hop in a tall hat. */
const HEADROOM = 0.14;

/** Where the camera stands, looking straight ahead. */
export type View = readonly [x: number, y: number, z: number];

/** Where the one at `index` of `count` stands, from left to right. */
export function placeOf(index: number, count: number): number {
  return (index - (count - 1) / 2) * SPACING;
}

/** Where to stand to see everything in `box`, in a picture this wide for its height. */
export function viewOf(box: Box3, aspect: number): View {
  const wide = box.max.x - box.min.x + 2 * MARGIN;
  const top = box.max.y + HEADROOM;
  const bottom = box.min.y - MARGIN;
  const away =
    Math.max(top - bottom, wide / aspect) / 2 / Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
  return [(box.max.x + box.min.x) / 2, (top + bottom) / 2, box.max.z + away];
}
