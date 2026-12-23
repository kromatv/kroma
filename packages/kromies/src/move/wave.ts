import { AT_REST, type Direction, type Move } from './pose';
import { blink, sway } from './time';

function raised(angle: number): Direction {
  return [-Math.cos(angle), Math.sin(angle), 0.22];
}

export const wave: Move = {
  seconds: 3,
  pose: (time) => {
    const hand = sway(time, 0.75);
    return {
      aims: { ...AT_REST, armR: raised(0.74 + 0.44 * hand), foreR: raised(0.98 + 0.6 * hand) },
      tilt: -7 - 4.5 * sway(time, 1.5),
      turn: 4,
      stretch: 1 + 0.022 * sway(time, 0.75),
      eyes: blink(time, 3),
    };
  },
};
