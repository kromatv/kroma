/** A width and a height, in pixels. */
export interface PixelBox {
  width: number;
  height: number;
}

/** A place on the picture, from its top left corner. */
export interface PixelPoint {
  x: number;
  y: number;
}

/** What the faces keep clear of on each side of the picture, such as the
 *  player's bars. */
export interface FaceClearance {
  top: number;
  bottom: number;
  side: number;
}

/** The corner of the picture the faces stand in. */
export type FaceCorner = 'topLeft' | 'topRight' | 'bottomRight' | 'bottomLeft';

/** Every corner, clockwise. */
export const FACE_CORNERS: readonly FaceCorner[] = [
  'topLeft',
  'topRight',
  'bottomRight',
  'bottomLeft',
];

/** The space between two faces. */
export const FACE_GAP = 10;

const EDGE = 24;
const LEAST_EDGE = 12;
const EDGE_SHARE = 0.035;
const SIDE_TO_EDGE = 4 / 3;
const LEAST = 56;
const MOST = 104;
const SHARE = 0.15;

const shorterSide = ({ width, height }: PixelBox): number => Math.min(width, height);

/** What the faces leave free on a picture of `stage` whose player's controls
 *  cover `top` and `bottom`: those, and a little at every edge, less on a
 *  phone. */
export function clearOf(
  { top, bottom }: { top: number; bottom: number },
  stage: PixelBox,
): FaceClearance {
  const share = shorterSide(stage) * EDGE_SHARE;
  const edge = Math.round(Math.min(EDGE, Math.max(LEAST_EDGE, share)));
  return {
    top: Math.max(edge, top),
    bottom: Math.max(edge, bottom),
    side: Math.round(edge * SIDE_TO_EDGE),
  };
}

/** How wide each face is on a picture of `stage`: a small part of its shorter
 *  side, on a phone as on a large screen. */
export function faceSize(stage: PixelBox): number {
  return Math.round(Math.min(MOST, Math.max(LEAST, shorterSide(stage) * SHARE)));
}

/** The box of `count` faces side by side, each `size` wide. */
export function faceRow(count: number, size: number): PixelBox {
  return { width: count * size + Math.max(0, count - 1) * FACE_GAP, height: size };
}

/** Where `row` stands in `corner` of `stage`. */
export function cornerSpot(
  corner: FaceCorner,
  { stage, row, clear }: { stage: PixelBox; row: PixelBox; clear: FaceClearance },
): PixelPoint {
  const left = corner === 'topLeft' || corner === 'bottomLeft';
  const top = corner === 'topLeft' || corner === 'topRight';
  return {
    x: left ? clear.side : stage.width - row.width - clear.side,
    y: top ? clear.top : stage.height - row.height - clear.bottom,
  };
}

/** The corner of `stage` nearest to `row` dropped at `at`. */
export function nearestCorner(at: PixelPoint, stage: PixelBox, row: PixelBox): FaceCorner {
  const left = at.x + row.width / 2 < stage.width / 2;
  if (at.y + row.height / 2 < stage.height / 2) {
    return left ? 'topLeft' : 'topRight';
  }
  return left ? 'bottomLeft' : 'bottomRight';
}

/** The corner after `corner`, clockwise. */
export function nextCorner(corner: FaceCorner): FaceCorner {
  const next = (FACE_CORNERS.indexOf(corner) + 1) % FACE_CORNERS.length;
  return FACE_CORNERS[next] ?? corner;
}
