import { hanging, type Move } from './pose';
import { blink, sway } from './time';

/** Alive, and doing nothing: it breathes, and its weight goes from one foot to the other. */
export const breathe: Move = {
  seconds: 12,
  pose: (time) => {
    const weight = sway(time, 6);
    const breath = sway(time, 3);
    return {
      aims: hanging(0.05 * sway(time - 0.3, 6)),
      shift: 0.008 * weight,
      tilt: -1.6 * weight,
      rise: 0.003 * breath - 0.003,
      stretch: 1 + 0.012 * breath,
      eyes: blink(time, 4),
    };
  },
};
