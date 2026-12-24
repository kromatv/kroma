const SKIP_SEC = 10;
const SMALLEST_PINCH = 0.15;

/** The seconds a double tap `x` points across the picture skips: back on its
 * left third, ahead on its right one, none between them. */
export function skipAt(x: number, width: number): number {
  if (x < width / 3) {
    return -SKIP_SEC;
  }
  return x > (width * 2) / 3 ? SKIP_SEC : 0;
}

/** Whether a pinch to `scale` asks for a picture that fills the screen, null
 * when it is too small to ask for anything. */
export function fillAsked(scale: number): boolean | null {
  return Math.abs(scale - 1) < SMALLEST_PINCH ? null : scale > 1;
}
