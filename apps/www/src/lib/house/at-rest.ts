import type { HouseName } from '#site/lib/house/plan';
import type { Shape } from '#site/lib/house/view';

/** Shares of the picture, from its left and from its top. */
export interface Place {
  x: number;
  y: number;
}

/** Where each name is in the pictures of a house that nobody has turned, in percent from the left
 *  and from the top. `placeOf` says it for a live one, and a test holds the two together: the page
 *  needs these before it has three.js. */
export const AT_REST = {
  server: { wide: [52.1, 77.3], tall: [66.2, 56.7] },
  television: { wide: [36.3, 76.7], tall: [42.5, 56.1] },
  tablet: { wide: [30.2, 48.6], tall: [33.8, 35.2] },
  laptop: { wide: [49.5, 49.3], tall: [62.6, 35.8] },
  phone: { wide: [90.1, 84.7], tall: [72.8, 95.2] },
} as const satisfies Record<HouseName, Record<Shape, readonly [number, number]>>;
