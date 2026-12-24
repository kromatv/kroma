import { arms, type Move } from './pose';
import { bounce, sway } from './time';

const BOUNCE = 0.6;

/** Both arms up, bouncing on its toes. They never leave the ground. */
export const cheer: Move = {
  seconds: 2 * BOUNCE,
  pose: (time) => {
    const height = bounce(time, BOUNCE);
    const flap = 0.2 * sway(time - 0.05, BOUNCE / 2);
    const foot = { lift: 0, toes: -26 * height * height };
    return {
      aims: arms([0.78, 0.5 + 0.2 * height, 0.1], [0.55, 0.8 + flap, 0.14]),
      tilt: 3.5 * sway(time, 2 * BOUNCE),
      rise: -0.026 + 0.066 * height,
      stretch: 0.93 + 0.1 * height,
      feet: { footL: foot, footR: foot },
    };
  },
};
