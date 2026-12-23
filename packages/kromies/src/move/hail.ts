import type { Direction } from './pose';
import { AT_REST, seated } from './seated';
import { blink, smooth, sway } from './time';

/** From the arm of its seat up over its head, as `up` goes from 0 to 1. */
function between(rest: Direction, high: Direction, up: number): Direction {
  const at = (axis: 0 | 1 | 2) => rest[axis] + (high[axis] - rest[axis]) * up;
  return [at(0), at(1), at(2)];
}

function raised(angle: number): Direction {
  return [-Math.cos(angle), Math.sin(angle), 0.34];
}

/** In a seat, it waves with its right hand, then rests it for a while. */
export const hail = seated(6, (time) => {
  const up = smooth(time / 0.4) * (1 - smooth((time - 3) / 0.5));
  const hand = sway(time, 0.75);
  return {
    aims: {
      ...AT_REST,
      armR: between(AT_REST.armR, raised(0.5 + 0.2 * hand), up),
      foreR: between(AT_REST.foreR, raised(0.95 + 0.55 * hand), up),
    },
    tilt: -4 * up,
    nod: -2 * up,
    stretch: 1 + 0.014 * sway(time, 1.5),
    eyes: blink(time, 3),
    kicks: [0.4 * sway(time, 1.5), -0.4 * sway(time, 1.5)],
  };
});
