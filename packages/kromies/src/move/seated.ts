import { arms, type Direction, type Move, type Pose, type Step } from './pose';
import { reach } from './reach';

/** How far the ring comes down from its feet onto the cushion. */
const DOWN = 0.055;

const AHEAD = 0.2;
const BELOW = -0.04;
const LEANS_BACK = -6;

/** On the arm of the seat, which is 0.15 above the cushion. */
const ON_THE_ARM = [0.366, 0.255, 0.085] as const;

/** Its left arm, with the hand as high as this over the arm of the seat. */
function resting(high = 0): { arm: Direction; fore: Direction } {
  const [x, y, z] = ON_THE_ARM;
  return reach([x, y + high, z]);
}

const RESTING = resting();

/** Both hands on the arms of the seat. */
export const AT_REST = arms(RESTING.arm, RESTING.fore);

/** The hands beat time on the arms of the seat: each goes up by so much, the left one first. */
export function tapping(left: number, right: number): Pose['aims'] {
  const [one, other] = [resting(left), resting(right)];
  return { ...arms(other.arm, other.fore), armL: one.arm, foreL: one.fore };
}

/** A foot over the edge. `kick` goes from -1, back under the seat, to 1. */
function hung(kick: number): Step {
  return { lift: BELOW + 0.02 * kick, toes: 26 + 16 * kick, ahead: AHEAD + 0.02 * kick };
}

/** How far each foot kicks: the left one, then the right one. */
type Kicks = readonly [number, number];

type InSeat = Partial<Omit<Pose, 'feet'>> & { nod: number; kicks: Kicks };

/** A move of someone who sits back in a seat with arms. What `pose` leaves out is at rest there,
 *  and its `nod` starts from the back of the seat. */
export function seated(seconds: number, pose: (time: number) => InSeat): Move {
  return {
    seconds,
    pose: (time) => {
      const { kicks, nod, ...rest } = pose(time);
      return {
        aims: AT_REST,
        ...rest,
        nod: LEANS_BACK + nod,
        rise: -DOWN,
        feet: { footL: hung(kicks[0]), footR: hung(kicks[1]) },
      };
    },
  };
}
