import { ARMS, FOOT_NAMES } from '../anatomy/anatomy';
import { type Direction, FLAT, type Pose, type Step } from './pose';

const STANDING = { nod: 0, turn: 0, tilt: 0, shift: 0, rise: 0, stretch: 1, eyes: 1 };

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
  const aims: Pose['aims'] = {};
  for (const arm of ARMS) {
    const [start, end] = [from.aims[arm], to.aims[arm]];
    aims[arm] = start && end ? turnToward(start, end, share) : (start ?? end);
  }
  return aims;
}

function stepToward(from: Step, to: Step, share: number): Step {
  return { lift: toward(from.lift, to.lift, share), toes: toward(from.toes, to.toes, share) };
}

function feetToward(from: Pose, to: Pose, share: number): Pose['feet'] {
  const feet: NonNullable<Pose['feet']> = {};
  for (const foot of FOOT_NAMES) {
    feet[foot] = stepToward(from.feet?.[foot] ?? FLAT, to.feet?.[foot] ?? FLAT, share);
  }
  return feet;
}

/** The body `share` of the way from one pose to another. */
export function blendPoses(from: Pose, to: Pose, share: number): Pose {
  const start = { ...STANDING, ...from };
  const end = { ...STANDING, ...to };
  return {
    aims: aimsToward(from, to, share),
    nod: toward(start.nod, end.nod, share),
    turn: toward(start.turn, end.turn, share),
    tilt: toward(start.tilt, end.tilt, share),
    shift: toward(start.shift, end.shift, share),
    rise: toward(start.rise, end.rise, share),
    stretch: toward(start.stretch, end.stretch, share),
    eyes: toward(start.eyes, end.eyes, share),
    feet: feetToward(from, to, share),
  };
}
