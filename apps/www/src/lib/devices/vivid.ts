import type { Color } from 'three';

/** A film looks dull in its mean colour. */
const VIVID = 1.45;

/** How much an eye closes before something bright. */
const CLOSES = 1.6;

/** The light that a picture of this mean colour seems to give. */
export function vivid(mean: Color, into: Color): Color {
  const grey = 0.2126 * mean.r + 0.7152 * mean.g + 0.0722 * mean.b;
  into.setScalar(grey).lerp(mean, VIVID);
  into.setRGB(Math.max(0, into.r), Math.max(0, into.g), Math.max(0, into.b));
  return into.multiplyScalar(1 / (1 + CLOSES * grey));
}
