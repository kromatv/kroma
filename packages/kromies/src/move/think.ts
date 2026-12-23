import { AT_REST, type Move } from './pose';
import { blink, sway } from './time';

/** A hand at its chin. */
export const think: Move = {
  seconds: 6,
  pose: (time) => ({
    aims: {
      ...AT_REST,
      armR: [-0.62, -0.1, 0.72],
      foreR: [0.52, 0.26 + 0.08 * sway(time, 1), 0.8],
    },
    tilt: 5 + sway(time, 6),
    turn: 5,
    stretch: 1 + 0.012 * sway(time, 3),
    eyes: blink(time, 6),
  }),
};
