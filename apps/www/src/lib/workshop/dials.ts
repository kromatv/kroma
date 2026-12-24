import { type Groomed, MOST_HAIRS } from '#site/lib/workshop/fur-ball';

/** Where the dials of the ball of fur stand, each from 0 to 1. */
export type Dials = Record<keyof Groomed, number>;

const FEWEST = 60;

export const START: Dials = { hairs: 0.95, long: 0.42, tufts: 0.4, comb: 0.3 };

/** What the dials ask for. Hairs come by the factor, or the first half of the dial would do
 *  nothing that anyone sees. */
export function groomedBy({ hairs, long, tufts, comb }: Dials): Groomed {
  return {
    hairs: Math.round(FEWEST * (MOST_HAIRS / FEWEST) ** hairs),
    long: 0.03 + 0.42 * long,
    tufts: 1.6 * tufts,
    comb: 1.5 * comb,
  };
}
