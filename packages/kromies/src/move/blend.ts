import type { LimbName } from '../anatomy/anatomy';
import { LIMBS } from '../anatomy/anatomy';
import type { Direction, Pose } from './pose';

const DOWN: Direction = [0, -1, 0];

function toward(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

function turnToward(from: Direction, to: Direction, share: number): Direction {
  return [
    toward(from[0], to[0], share),
    toward(from[1], to[1], share),
    toward(from[2], to[2], share),
  ];
}

function aimsToward(from: Pose, to: Pose, share: number): Pose['aims'] {
  const aims: Partial<Record<LimbName, Direction>> = {};
  for (const limb of LIMBS) {
    const [start, end] = [from.aims[limb], to.aims[limb]];
    if (start || end) {
      aims[limb] = turnToward(start ?? end ?? DOWN, end ?? start ?? DOWN, share);
    }
  }
  return aims;
}

const STANDING = { nod: 0, turn: 0, tilt: 0, stretch: 1, hop: 0, eyes: 1 };

/** The body `share` of the way from one pose to another. */
export function blendPoses(from: Pose, to: Pose, share: number): Pose {
  const start = { ...STANDING, ...from };
  const end = { ...STANDING, ...to };
  return {
    aims: aimsToward(from, to, share),
    nod: toward(start.nod, end.nod, share),
    turn: toward(start.turn, end.turn, share),
    tilt: toward(start.tilt, end.tilt, share),
    stretch: toward(start.stretch, end.stretch, share),
    hop: toward(start.hop, end.hop, share),
    eyes: toward(start.eyes, end.eyes, share),
  };
}
