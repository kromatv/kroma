import type { AnchorRect } from '#ui/lib/popup/anchor';
import type { Flight } from './flight';

/** What shows a picture through a box of another shape with nothing but moves: the top and start of
 *  the box are the edges of `near`, its bottom and end those of `far`, inside it, and `picture`,
 *  inside both, covers it. Only the picture changes size. */
export interface Doors {
  near: Flight;
  far: Flight;
  picture: Flight;
}

export interface Size {
  width: number;
  height: number;
}

/** A box whose corners are rounded, in px. */
export interface RoundBox extends AnchorRect {
  radius: number;
}

/** Which corner of a box, from its middle. */
export interface Corner {
  across: -1 | 1;
  down: -1 | 1;
}

const ROUNDEST = 64;

/** How far a corner is drawn past the box, so that no line of the picture shows between them. */
export const CORNER_LIP = 2;

/** The doors that leave `place` open over a picture laid out at `size`. */
export function doorsOver(place: AnchorRect, size: Size): Doors {
  const over = { x: size.width - place.width, y: size.height - place.height };
  return {
    near: { x: place.left, y: place.top, scale: 1 },
    far: { x: -over.x, y: -over.y, scale: 1 },
    picture: {
      x: over.x / 2,
      y: over.y / 2,
      scale: Math.max(place.width / size.width, place.height / size.height),
    },
  };
}

/** How round the corners of `box` are once it has grown to `size`, in px. */
export const roundnessAt = ({ radius, height }: RoundBox, size: Size): number =>
  Math.min((radius * size.height) / height, ROUNDEST);

/** Where a square `side` wide, laid out in the middle of `size`, stands on a corner of `place` when
 *  it is drawn `scale` times as large. */
export function cornerOf(
  { across, down }: Corner,
  { left, top, width, height }: AnchorRect,
  { size, side, scale }: { size: Size; side: number; scale: number },
): Flight {
  const inside = (side / 2 - CORNER_LIP) * scale;
  return {
    x: left + width / 2 + across * (width / 2 - inside) - size.width / 2,
    y: top + height / 2 + down * (height / 2 - inside) - size.height / 2,
    scale,
  };
}

/** The box measured at `rect` in the window, in the px of a view measured at `home` and laid out
 *  `width` wide. */
export function boxWithin(rect: AnchorRect, home: AnchorRect, width: number): AnchorRect {
  const drawn = home.width / width;
  return {
    left: (rect.left - home.left) / drawn,
    top: (rect.top - home.top) / drawn,
    width: rect.width / drawn,
    height: rect.height / drawn,
  };
}
