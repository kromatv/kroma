import type { KromieName } from '@kromatv/kromies';

/** Metres: to the right, up, and towards the reader, from the middle of the ground floor. */
export type Spot = readonly [number, number, number];

export type ScreenName = 'television' | 'tablet' | 'laptop' | 'phone';

/** Where the bench stands, beside the house in a wide picture and in front of it in a tall one. */
export const BENCH = { wide: [7.25, 0, 0.9], tall: [1.55, -2.95, 5.4] } as const satisfies Record<
  string,
  Spot
>;

export interface Seat {
  who: KromieName;
  at: Spot;
  /** Degrees, to the left. */
  turn: number;
  size: number;
}

/** Who sits where in the house. */
export const SEATS = {
  sofaLeft: { who: 'coco', at: [-2.935, 0.55, 0.812], turn: 24, size: 1.42 },
  sofa: { who: 'pop', at: [-2.259, 0.55, 0.511], turn: 24, size: 1.42 },
  sofaRight: { who: 'azu', at: [-1.583, 0.55, 0.21], turn: 24, size: 1.42 },
  childsBed: { who: 'indi', at: [-2.1, 3.12, -1.005], turn: 6, size: 1.62 },
  bed: { who: 'vio', at: [0.74, 3.12, -0.7], turn: 6, size: 1.62 },
} as const satisfies Record<string, Seat>;

/** The one outside, from the middle of the ground under its bench. */
export const OUTSIDE: Seat = { who: 'kiwi', at: [-0.32, 0.26, -0.12], turn: 0, size: 1.75 };

/** The bulb of the street lamp, from the same place. */
export const LANTERN: Spot = [0.5, 2.42, -0.41];

/** The colour of the ring each screen has, counted from the top. */
export const COLOR_OF: Record<ScreenName, number> = {
  television: 1,
  tablet: 3,
  laptop: 5,
  phone: 2,
};

/** Where the name of the server and of each screen is written. The one of the phone goes from the
 *  middle of the ground under its bench. */
export const NAMES = {
  server: [2.2, 0.36, -1.05],
  television: [-0.2, 0.44, -1.2],
  tablet: [-1.12, 3.06, -0.5],
  laptop: [1.72, 2.98, -0.35],
  phone: [0.05, 0.08, 0.75],
} as const satisfies Record<'server' | ScreenName, Spot>;

export type HouseName = keyof typeof NAMES;
