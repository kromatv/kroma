import { seated } from './seated';
import { blink, sway } from './time';

/** Sitting back in a seat with arms. It swings its feet in turn. */
export const lounge = seated(12, (time) => {
  const swing = sway(time, 2.4);
  return {
    nod: 1.5 * sway(time, 12),
    stretch: 1 + 0.01 * sway(time, 3),
    eyes: blink(time, 4),
    kicks: [swing, -swing],
  };
});
