import { AT_REST, type Move } from './pose';
import { blink, sway } from './time';

/** Alive, and doing nothing. */
export const breathe: Move = {
  seconds: 12,
  pose: (time) => ({
    aims: AT_REST,
    tilt: 1.2 * sway(time, 6),
    stretch: 1 + 0.012 * sway(time, 3),
    eyes: blink(time, 4),
  }),
};
