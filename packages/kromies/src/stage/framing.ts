import { type Box3, MathUtils, Vector3 } from 'three';

/** From one Kromie to the next on a stage. */
export const SPACING = 1;

/** Degrees, narrow enough that the face stays round. */
export const FIELD_OF_VIEW = 14;

/** Degrees above the ground that the camera looks from, so that the ground can be seen. */
const ABOVE = MathUtils.degToRad(8);

/** Room for a step to the side, with an arm out. */
const BESIDE = 0.12;

/** Room for the shadow on the ground. */
const BELOW = 0.05;

/** Room for a tall hat when it stands on its toes. */
const HEADROOM = 0.09;

/** Where the camera stands, and what it looks at. */
export interface View {
  from: Vector3;
  at: Vector3;
}

/** Where the one at `index` of `count` stands, from left to right. */
export function placeOf(index: number, count: number): number {
  return (index - (count - 1) / 2) * SPACING;
}

/** Where to stand to see everything in `box`, in a picture this wide for its height. */
export function viewOf(box: Box3, aspect: number): View {
  const top = box.max.y + HEADROOM;
  const bottom = box.min.y - BELOW;
  const wide = box.max.x - box.min.x + 2 * BESIDE;
  const tall = (top - bottom) * Math.cos(ABOVE) + (box.max.z - box.min.z) * Math.sin(ABOVE);
  const away = Math.max(tall, wide / aspect) / 2 / Math.tan(MathUtils.degToRad(FIELD_OF_VIEW) / 2);
  const at = new Vector3((box.max.x + box.min.x) / 2, (top + bottom) / 2, box.max.z);
  const from = new Vector3(0, Math.sin(ABOVE), Math.cos(ABOVE)).multiplyScalar(away).add(at);
  return { from, at };
}
