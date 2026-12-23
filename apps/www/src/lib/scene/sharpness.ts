const MOST_PIXELS = 3_400_000;
const SHARPEST = 2;
const LEAST = 0.75;

/** Pixels of the canvas for one of the page, for a scene this large. `scale` is what the device
 *  can take, up to 1. A very large picture is a little less sharp than the screen: the memory it
 *  takes and the time grow with its pixels, and the eye cannot tell. */
export function sharpnessOf(
  { width, height }: Readonly<{ width: number; height: number }>,
  scale: number,
): number {
  const affordable = Math.max(1, Math.sqrt(MOST_PIXELS / (width * height)));
  return Math.max(LEAST, scale * Math.min(SHARPEST, devicePixelRatio, affordable));
}
