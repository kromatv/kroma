import { hanging, type Move } from './pose';
import { blink, smooth, sway } from './time';

const LOOK = 6;

/** Its toes go up and down three times, then wait. */
function tapAt(time: number): number {
  const tapping = smooth(time - 1) * (1 - smooth(time - 4.2));
  return tapping * Math.max(0, sway(time, 0.7));
}

/** A hand at its chin, and a foot that taps the ground. */
export const think: Move = {
  seconds: LOOK,
  pose: (time) => ({
    aims: {
      ...hanging(),
      armR: [0.1, 0.05, 0.95],
      foreR: [0.72, 0.2 + 0.05 * sway(time, 1.5), 0.55],
    },
    shift: -0.012,
    tilt: 4 + sway(time, LOOK),
    turn: 5,
    rise: 0.003 * sway(time, 3) - 0.003,
    stretch: 1 + 0.012 * sway(time, 3),
    eyes: blink(time, LOOK),
    feet: { footL: { lift: 0, toes: 20 * tapAt(time) } },
  }),
};
