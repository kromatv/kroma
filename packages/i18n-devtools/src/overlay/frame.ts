/** Run `work` at most once a frame, however often it is asked for. Returns the
 *  ask, with `stop` to drop one that has not run yet. */
export function perFrame(work: () => void): { fire: () => void; stop: () => void } {
  let frame = 0;
  return {
    // Trailing: a page is rebuilt over many frames, and the last one is enough.
    fire: () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        work();
      });
    },
    stop: () => {
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
