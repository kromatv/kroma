type WindowMove = 'scroll' | 'resize';

const ON_SCROLL: readonly WindowMove[] = ['scroll'];

/** Runs `measure` now, then at most once a frame while the window goes through
 * any of `moves`, until the function handed back is called. */
export function measureOnScroll(
  measure: () => void,
  moves: readonly WindowMove[] = ON_SCROLL,
): () => void {
  let frame = 0;
  const schedule = () => {
    if (frame === 0) {
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    }
  };
  moves.forEach((move) => window.addEventListener(move, schedule, { passive: true }));
  measure();
  return () => {
    moves.forEach((move) => window.removeEventListener(move, schedule));
    cancelAnimationFrame(frame);
  };
}
