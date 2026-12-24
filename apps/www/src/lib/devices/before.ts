import { Vector4 } from 'three';
import { type Stands, TV_HIGH } from '#site/lib/devices/plan';

const KROMIE = { high: 0.32, large: 0.3 } as const;

/** How large what holds a screen is, as a ball. */
const LARGE = { laptop: 0.4, tablet: 0.26, phone: 0.16 } as const;

interface Sitting {
  /** Metres to the right of the middle of the screen, and before it. */
  right: number;
  near: number;
  /** How large the television is, in shares of the one in a living room. Defaults to 1. */
  size?: number;
}

/** A Kromie that sits on the floor before a television, as a ball that keeps its light from the
 *  floor: where it is from the middle of the screen, and how large, in the metres of the
 *  television. */
export function kromieBefore({ right, near, size = 1 }: Sitting): Vector4 {
  return new Vector4(right / size, KROMIE.high / size - TV_HIGH, near / size, KROMIE.large / size);
}

/** The devices that stand before a television, in the same way. */
export function devicesBefore(stands: Stands): Vector4[] {
  return (['laptop', 'tablet', 'phone'] as const).flatMap((device) => {
    const stand = stands[device];
    if (!stand) {
      return [];
    }
    const { at, larger = 1 } = stand;
    return [new Vector4(at[0], at[1] - TV_HIGH, at[2], larger * LARGE[device])];
  });
}
