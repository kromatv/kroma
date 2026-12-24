const STEPS = [0, 1, 2, 3, 4, 5, 6];
const LAST = STEPS.length - 1;

/** One stop of a fade: how far down it is, in px, and how much is left there. */
export interface EasedStop {
  y: number;
  left: number;
}

/** A fade from whole at `whole` to nothing at `height`, leaving and landing so
 *  slowly that neither end shows as a line. */
export function easedStops(whole: number, height: number): EasedStop[] {
  return STEPS.map((step) => {
    const at = step / LAST;
    return { y: whole + (height - whole) * at, left: 1 - at * at * (3 - 2 * at) };
  });
}
