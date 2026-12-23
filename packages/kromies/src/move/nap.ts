import { seated } from './seated';
import { smooth, sway } from './time';

const BREATH = 4;

/** Its head sinks little by little, then comes up with a start. */
function sinking(time: number): number {
  return smooth(time / 10) * (1 - smooth((time - 11) / 0.5));
}

/** Asleep in a seat, with its head to one side and its feet still. */
export const nap = seated(12, (time) => {
  const sunk = sinking(time);
  return {
    tilt: 6 + 4 * sunk,
    nod: 7 + 5 * sunk,
    stretch: 1 + 0.022 * sway(time, BREATH),
    kicks: [-0.5, -0.5],
  };
});
