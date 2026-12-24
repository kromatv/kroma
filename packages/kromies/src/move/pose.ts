import type { ArmName, FootName } from '../anatomy/anatomy';

/** Right, up, and towards the reader. Its length does not matter. */
export type Direction = readonly [number, number, number];

/** One number for its left side, then one for its right. */
export type Both = readonly [number, number];

/** The hand something is in. */
export type Hand = 'left' | 'right' | 'both';

/** Where a foot is, from where it stands. A foot left out is flat on the ground. */
export interface Step {
  /** Metres off the ground. */
  lift: number;
  /** Degrees: above 0 the toes are up and the heel stays down, below 0 the other way round. */
  toes: number;
  /** Metres in front of where it stands, on a body that sits. */
  ahead?: number;
}

/** One instant of a move. */
export interface Pose {
  /** Where each part of an arm points in the room, however the body leans. */
  aims: Record<ArmName, Direction>;
  /** How much longer each upper arm is, 1 at rest: its left, then its right. */
  long?: Both;
  /** How far each arm has come round to the front of the ring, from 0 to 1: its left, then its
   *  right. */
  round?: Both;
  /** Degrees: above 0 looks down. */
  nod?: number;
  /** Degrees: above 0 turns to its left. */
  turn?: number;
  /** Degrees: above 0 leans to its right, over that foot. */
  tilt?: number;
  /** Metres: how far its weight goes to its left. */
  shift?: number;
  /** Metres: above 0 the legs stretch, below 0 the knees bend. */
  rise?: number;
  /** 1 at rest. Above, the body is taller and thinner; below, squashed onto its feet. */
  stretch?: number;
  /** How open the eyes are: 1, but for a blink. */
  eyes?: number;
  /** Where the eyes go besides the pointer, from -1 to 1: right, then up. */
  look?: readonly [number, number];
  feet?: Partial<Record<FootName, Step>>;
}

/** A pose with nothing left out. */
export interface Stance extends Required<Omit<Pose, 'feet'>> {
  feet: Record<FootName, Step>;
}

export interface Move {
  /** How long it takes before it starts again. */
  seconds: number;
  /** The hand that it keeps where something it holds belongs. */
  holds?: Hand;
  pose: (time: number) => Pose;
}

const RELAXED = { arm: [0.7, -0.7, 0.12], fore: [0.4, -0.88, 0.24] } as const;

const FLAT: Step = { lift: 0, toes: 0 };

const REST = {
  long: [1, 1],
  round: [0, 0],
  nod: 0,
  turn: 0,
  tilt: 0,
  shift: 0,
  rise: 0,
  stretch: 1,
  eyes: 1,
  look: [0, 0],
} as const;

/** A pose where what it leaves out is at rest. */
export function stanceOf(pose: Pose): Stance {
  return { ...REST, ...pose, feet: { footL: FLAT, footR: FLAT, ...pose.feet } };
}

/** The same direction on the other side of the body. */
export function mirrored([x, y, z]: Direction): Direction {
  return [-x, y, z];
}

/** Both arms the same way, given the left one. */
export function arms(arm: Direction, fore: Direction): Pose['aims'] {
  return { armL: arm, foreL: fore, armR: mirrored(arm), foreR: mirrored(fore) };
}

/** Arms that hang, and swing as much as `swing` to its left. */
export function hanging(swing = 0): Pose['aims'] {
  const [out, down, ahead] = RELAXED.arm;
  const [foreOut, foreDown, foreAhead] = RELAXED.fore;
  return {
    armL: [out + swing, down, ahead],
    foreL: [foreOut + 1.4 * swing, foreDown, foreAhead],
    armR: [-out + swing, down, ahead],
    foreR: [-foreOut + 1.4 * swing, foreDown, foreAhead],
  };
}

/** The left arm round something it carries. */
export const CARRYING = {
  armL: [0.9, -0.02, 0.42],
  foreL: [0.55, 0.22, 0.8],
} as const satisfies Partial<Pose['aims']>;
