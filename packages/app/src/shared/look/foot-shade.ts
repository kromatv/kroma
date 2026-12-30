import { groundShade } from './theme-ramp';

/** What the words at the foot of a picture stand on: the ground of the page, thick
 *  enough up to `reach` for small text to read on any picture, then gone little by
 *  little. In points, so a short screen has as much of it as a tall one. */
export const footShade = (reach: number) =>
  groundShade(0, [
    ['bg', 0],
    ['bg/84', reach - 170],
    ['bg/70', reach - 70],
    ['bg/54', reach],
    ['bg/29', reach + 38],
    ['bg/10', reach + 76],
    ['bg/0', reach + 112],
  ]);
