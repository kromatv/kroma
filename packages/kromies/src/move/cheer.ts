import { arms, type Move } from './pose';
import { sway } from './time';

const HOP = 0.09;

/** Both arms up, and hops. */
export const cheer: Move = {
  seconds: 1.2,
  pose: (time) => {
    const air = Math.abs(sway(time, 1.2));
    const flap = 0.2 * sway(time, 0.3);
    return {
      aims: arms([0.8, 0.6 + flap, 0.1], [0.62, 0.78 + flap, 0.12]),
      tilt: 4 * sway(time, 1.2),
      hop: HOP * air,
      stretch: 0.92 + 0.12 * air,
    };
  },
};
