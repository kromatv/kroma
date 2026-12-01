/** A frame read back small: RGBA bytes, row after row, the top row first. */
export interface AmbientFrame {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
}

/** A rectangle in fractions of what holds it: `x, y` its top-left corner, `w, h` its size. */
export interface AmbientRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The whole of a frame: a picture with no bars burned into it. */
export const WHOLE_FRAME: AmbientRect = { x: 0, y: 0, w: 1, h: 1 };

const SAME_WITHIN = 0.005;

/** Two rectangles that differ by less than a sampled line. */
export function sameRect(a: AmbientRect, b: AmbientRect): boolean {
  return (
    Math.abs(a.x - b.x) < SAME_WITHIN &&
    Math.abs(a.y - b.y) < SAME_WITHIN &&
    Math.abs(a.w - b.w) < SAME_WITHIN &&
    Math.abs(a.h - b.h) < SAME_WITHIN
  );
}
