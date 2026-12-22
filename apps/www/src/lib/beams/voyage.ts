const BURST = 11;
const SETTLE = 0.9;
const REACH_IN = 1.1;
const FAR = 4;

export interface Voyage {
  travel: number;
  reach: number;
  stretch: number;
}

/** Where the beams are, a number of seconds after they were switched on: they
 *  leave their source in a burst, as in the KROMA intro, then slow to a drift. */
export function voyageAt(seconds: number): Voyage {
  const rush = Math.exp(-seconds / SETTLE);
  return {
    travel: seconds + BURST * (1 - rush),
    reach: FAR * Math.min(1, seconds / REACH_IN) ** 2,
    stretch: 1 + rush,
  };
}

/** The same beams once the burst is over, for a reader who asked for no motion. */
export const ARRIVED: Voyage = { travel: 33, reach: FAR, stretch: 1 };
