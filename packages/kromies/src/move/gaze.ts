import type { Shown } from './actor';

/** From -1 to 1 across the stage: right, then up. */
export type Point = readonly [number, number];

const PER_SECOND = 7;
const EYES = [0.01, 0.008] as const;
const TURN = 7;
const NOD = 4;

/** The camera stands above a Kromie, and it looks up at the reader. */
const UP_AT_THE_READER = 5;

/** The gaze a moment later, on its way to the pointer. */
export function drift(from: Point, to: Point, seconds: number): Point {
  const share = 1 - Math.exp(-PER_SECOND * seconds);
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
}

/** The same instant with the eyes and the head turned towards a point. */
export function lookAt({ pose, feeling }: Shown, [right, up]: Point): Shown {
  const [x, y] = feeling.look;
  return {
    pose: {
      ...pose,
      turn: (pose.turn ?? 0) + TURN * right,
      nod: (pose.nod ?? 0) - UP_AT_THE_READER - NOD * up,
    },
    feeling: { ...feeling, look: [x + EYES[0] * right, y + EYES[1] * up] },
  };
}
