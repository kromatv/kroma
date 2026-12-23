import type { LimbName } from '../anatomy/anatomy';

/** Right, up, and towards the reader. Its length does not matter. */
export type Direction = readonly [number, number, number];

/** One instant of a move. */
export interface Pose {
  /** Where each limb points in the room, however the body leans. A limb left out rests. */
  aims: Partial<Record<LimbName, Direction>>;
  /** Degrees: above 0 looks down. */
  nod?: number;
  /** Degrees: above 0 turns to its left. */
  turn?: number;
  /** Degrees: above 0 leans to its right. */
  tilt?: number;
  /** 1 at rest. Above, the body is taller and thinner; below, squashed. */
  stretch?: number;
  /** Metres off the ground. */
  hop?: number;
  /** How open the eyes are: 1, but for a blink. */
  eyes?: number;
}

export interface Move {
  /** How long it takes before it starts again. */
  seconds: number;
  pose: (time: number) => Pose;
}

const RELAXED = { arm: [0.84, -0.52, 0.12], fore: [0.58, -0.78, 0.22] } as const;

/** The same direction on the other side of the body. */
export function mirrored([x, y, z]: Direction): Direction {
  return [-x, y, z];
}

/** Both arms the same way, given the left one. */
export function arms(arm: Direction, fore: Direction): Pose['aims'] {
  return { armL: arm, foreL: fore, armR: mirrored(arm), foreR: mirrored(fore) };
}

export const AT_REST = arms(RELAXED.arm, RELAXED.fore);

/** The left arm round something it carries. */
export const CARRYING = {
  armL: [0.9, -0.02, 0.42],
  foreL: [0.55, 0.22, 0.8],
} as const satisfies Pose['aims'];
