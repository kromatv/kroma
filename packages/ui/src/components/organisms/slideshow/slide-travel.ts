const FAR = 0.35;
const BESIDE = 1;
const DRIFT = 0.04;

/** Where a slide is worked out between, in slides away from the one in view. */
export const AWAY = Array.from({ length: 17 }, (_, step) => step / 8 - 1);

/** How a slide comes over the one before it: `width` across, its edge fading over `soft`. */
export interface WipeRoom {
  width: number;
  soft: number;
}

/** How far a slide's window has gone, its soft edge past the page's own at rest. One on its way
 *  out stays, under the one that comes over it. */
export const windowTravel = ({ width, soft }: WipeRoom, away: number) =>
  Math.max(0, away) * (width + soft);

/** How far the picture inside has gone: a third as far, and hardly at all near the middle. */
export const pictureTravel = ({ width }: WipeRoom, away: number) => away ** 3 * width * FAR;

/** How far a picture that fades in place of sliding has gone. */
export const driftTravel = (width: number, away: number) => away * width * DRIFT;

/** How much of a slide that fades in is there: the one leaving stays whole under it. */
export const fadedIn = (away: number) => (away <= 0 ? 1 : Math.max(0, BESIDE - away));
