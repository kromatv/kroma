import type { CornerValue } from '#ui/core';

interface AvatarShape {
  size: number;
  roundness?: number;
  circle: boolean;
}

/** The design's rounded square, as a FRACTION of the side. Exported because a
 *  tile that sits in a row of avatars has to match their corner exactly, and a
 *  copied `0.16` in the other component is how the two drift apart. */
const AVATAR_ROUNDNESS = 0.16;

const CIRCLE = 0.5;

// The inset at which a badge stays inside the arc of its corner, as a share of
// the radius: 1 - 1/√2.
const ARC_INSET = 0.2929;

function ratioOf({ roundness = AVATAR_ROUNDNESS, circle }: AvatarShape): number {
  if (circle) {
    return CIRCLE;
  }
  // A corner of NaN renders a square on the web and throws on Android.
  const asked = Number.isFinite(roundness) ? roundness : AVATAR_ROUNDNESS;
  return Math.min(Math.max(asked, 0), CIRCLE);
}

/** The corner an avatar is drawn with, on a whole pixel, and how far in from it a
 *  badge sits. */
function shapeOf(shape: AvatarShape): { corner: CornerValue; badgeInset: number } {
  const ratio = ratioOf(shape);
  const radius = Math.round(shape.size * ratio);
  return {
    // A full disc is GEOMETRY: said in those terms, no theme can square it.
    corner: ratio === CIRCLE ? 'circle' : radius,
    badgeInset: Math.round(Math.max(shape.size * 0.08, radius * ARC_INSET)),
  };
}

export { AVATAR_ROUNDNESS, shapeOf };
