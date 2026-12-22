const SLOW_MS = 24;
const FRAMES = 24;
const LEAST = 0.5;
const STEP = 0.75;

/** Lowers the resolution of a picture while the device draws it too slowly.
 *  Each call takes the time since the last frame and gives the scale to use. */
export function createPace(start: number): (elapsed: number) => number {
  let scale = start;
  let spent = 0;
  let frames = 0;
  return (elapsed) => {
    spent += elapsed;
    frames += 1;
    if (frames === FRAMES) {
      if (spent / frames > SLOW_MS) {
        scale = Math.max(LEAST, scale * STEP);
      }
      spent = 0;
      frames = 0;
    }
    return scale;
  };
}
