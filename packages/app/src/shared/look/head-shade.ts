import { groundShade } from './theme-ramp';

/** What darkens the top of a picture that a page's bar stands on, whole down to
 *  `reach`, so the clock and the bar read on any picture, then gone little by little. */
export const headShade = (reach: number) =>
  groundShade(180, [
    ['bg/78', 0],
    ['bg/70', reach],
    ['bg/45', reach + 44],
    ['bg/16', reach + 92],
    ['bg/0', reach + 134],
  ]);
