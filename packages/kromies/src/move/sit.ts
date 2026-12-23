import { hanging, type Move } from './pose';
import { blink, sway } from './time';

/** How far the ring comes down from its feet onto what it sits on. */
const DOWN = 0.058;

const AHEAD = 0.085;

/** Sitting, with its legs in front of it and its toes up. It swings one foot, then the other. */
export const sit: Move = {
  seconds: 12,
  pose: (time) => {
    const breath = sway(time, 3);
    const swing = sway(time, 4);
    return {
      aims: hanging(0.04 * sway(time, 6)),
      tilt: -1.4 * sway(time, 6),
      nod: 1.5 * sway(time, 12),
      rise: -DOWN,
      stretch: 1 + 0.012 * breath,
      eyes: blink(time, 4),
      feet: {
        footL: { lift: 0, toes: 62 + 9 * swing, ahead: AHEAD },
        footR: { lift: 0, toes: 62 - 9 * swing, ahead: AHEAD },
      },
    };
  },
};
