/** A box in window pixels, the shape `getBoundingClientRect` returns. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A rectangle as fractions of the window, as the shell and mpv both take it. */
export interface HoleRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The picture's box and the chrome painted over it, ready for the window shape. */
export interface HoleShape {
  rect: HoleRect;
  covers: HoleRect[];
}

const MIN_SIDE_PX = 16;

function area(box: Box): number {
  return Math.max(0, box.right - box.left) * Math.max(0, box.bottom - box.top);
}

function clip(box: Box, to: Box): Box {
  return {
    left: Math.max(box.left, to.left),
    top: Math.max(box.top, to.top),
    right: Math.min(box.right, to.right),
    bottom: Math.min(box.bottom, to.bottom),
  };
}

const around = (a: Box, b: Box): Box => ({
  left: Math.min(a.left, b.left),
  top: Math.min(a.top, b.top),
  right: Math.max(a.right, b.right),
  bottom: Math.max(a.bottom, b.bottom),
});

/** The smallest box holding every box given, or `null` for none. */
export function union(boxes: readonly Box[]): Box | null {
  return boxes
    .filter((box) => area(box) > 0)
    .reduce<Box | null>((out, box) => (out ? around(out, box) : box), null);
}

function fraction(box: Box, { width, height }: WindowSize): HoleRect {
  return {
    x: box.left / width,
    y: box.top / height,
    w: (box.right - box.left) / width,
    h: (box.bottom - box.top) / height,
  };
}

export interface WindowSize {
  width: number;
  height: number;
}

/**
 * The window shape for a picture at `stage` with `covers` painted over it, as
 * fractions of the window. `null` when the window is unmeasured or the picture
 * is too small to be worth cutting.
 */
export function holeShape(stage: Box, covers: readonly Box[], size: WindowSize): HoleShape | null {
  if (!(size.width > 0 && size.height > 0)) {
    return null;
  }
  const box = clip(stage, { left: 0, top: 0, right: size.width, bottom: size.height });
  if (box.right - box.left < MIN_SIDE_PX || box.bottom - box.top < MIN_SIDE_PX) {
    return null;
  }
  const inside = covers.map((cover) => clip(cover, box)).filter((cover) => area(cover) > 0);
  return { rect: fraction(box, size), covers: inside.map((cover) => fraction(cover, size)) };
}

const STEP = 1 / 4096;

const apart = (a: HoleRect, b: HoleRect | undefined): boolean =>
  b === undefined ||
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.w - b.w), Math.abs(a.h - b.h)) >
    STEP;

/** Whether two shapes differ by more than a pixel's worth of the window. */
export function moved(a: HoleShape | null, b: HoleShape | null): boolean {
  if (a === null || b === null) {
    return a !== b;
  }
  return (
    a.covers.length !== b.covers.length ||
    apart(a.rect, b.rect) ||
    a.covers.some((cover, i) => apart(cover, b.covers[i]))
  );
}
