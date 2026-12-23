import { type Direction, hanging, type Move } from './pose';
import { blink, sway } from './time';

const HAND = 0.75;

function raised(angle: number): Direction {
  return [-Math.cos(angle), Math.sin(angle), 0.34];
}

/** Its weight on the left foot, the right hand up, and the knees going with the hand. */
export const wave: Move = {
  seconds: 3,
  pose: (time) => {
    const arm = sway(time, HAND);
    const hand = sway(time - 0.07, HAND);
    return {
      aims: { ...hanging(), armR: raised(0.32 + 0.3 * arm), foreR: raised(0.86 + 0.6 * hand) },
      shift: 0.014,
      tilt: -4 - 2.5 * sway(time, 2 * HAND),
      turn: 4,
      rise: -0.006 + 0.007 * sway(time + 0.1, HAND),
      stretch: 1 + 0.016 * sway(time, HAND),
      eyes: blink(time, 3),
    };
  },
};
