/** A screen that shows more than a hundred pictures a second gets every second one. */
const SHORTEST_MS = 10;

/** Calls back with the milliseconds since the last time, as often as the screen shows a new
 *  picture, up to a hundred times a second. What it gives back stops it. */
export function everyFrame(onFrame: (elapsed: number) => void): () => void {
  let last = performance.now();
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (now - last >= SHORTEST_MS) {
      const elapsed = now - last;
      last = now;
      onFrame(elapsed);
    }
  };
  let frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
