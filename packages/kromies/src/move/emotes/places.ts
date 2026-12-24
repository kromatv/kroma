import { type Direction, mirrored } from '../pose';

/** A place of the left hand moved by so many metres: to its left, up, and forward. */
export function moved([x, y, z]: Direction, by: Direction): Direction {
  return [x + by[0], y + by[1], z + by[2]];
}

/** The place `share` of the way from one to the other. */
export function between(from: Direction, to: Direction, share: number): Direction {
  const [x, y, z] = to;
  return [
    from[0] + (x - from[0]) * share,
    from[1] + (y - from[1]) * share,
    from[2] + (z - from[2]) * share,
  ];
}

/** Both hands at the same place, each on its side. */
export function both(place: Direction): [Direction, Direction] {
  return [place, mirrored(place)];
}

/** Where a hand hangs when it has nothing to do. */
export const ASIDE = [0.338, 0.182, 0.036] as const;

/** On the hip. */
export const HIP = [0.262, 0.17, 0.104] as const;

/** Before the eye of its side. */
export const EYE = [0.082, 0.318, 0.168] as const;

/** Against the cheek of its side. */
export const CHEEK = [0.142, 0.262, 0.15] as const;

/** Before the body, under the face, next to the other hand. */
export const TOGETHER = [0.046, 0.178, 0.172] as const;

/** High, and out. */
export const HIGH = [0.345, 0.452, 0.05] as const;
