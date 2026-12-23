/** The timer pair the controller schedules with, so a test can drive it. */
export interface Timers {
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** Runs `run` once after `ms`, on `timers` or the platform's own, and answers
 *  how to call it off. */
export function later(run: () => void, ms: number, timers?: Timers): () => void {
  if (timers) {
    const given = timers.setTimeout(run, ms);
    return () => timers.clearTimeout(given);
  }
  const own = setTimeout(run, ms);
  return () => clearTimeout(own);
}
