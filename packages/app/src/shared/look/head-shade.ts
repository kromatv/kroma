import { themeRamp } from './theme-ramp';

/** What darkens the top of a picture that a page's bar stands on, whole down to
 *  `reach`, so the clock and the bar read on any picture, then gone little by little. */
export const headShade = (reach: number) =>
  themeRamp((bg) => [
    `linear-gradient(180deg, ${bg('bg/78')} 0, ${bg('bg/70')} ${reach}px, ${bg('bg/46')} ${reach + 52}px, ${bg('bg/16')} ${reach + 108}px, ${bg('bg/0')} ${reach + 160}px)`,
  ]);
