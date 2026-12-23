import { seated } from './seated';
import { blink, smooth, sway } from './time';

/** In a seat beside a window, on its left: it leans to see more, then sits back. */
export const marvel = seated(9, (time) => {
  const near = smooth((time - 0.5) / 1.2) * (1 - smooth((time - 6.5) / 1.2));
  return {
    turn: 14 + 16 * near,
    tilt: -3 - 6 * near,
    nod: 2 - 4 * near,
    look: [0.9, 0.2 + 0.3 * sway(time, 3)],
    stretch: 1 + 0.02 * near,
    eyes: blink(time, 4.5),
    kicks: [0.8 * near, 0.8 * near],
  };
});
