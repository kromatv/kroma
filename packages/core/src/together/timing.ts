/** Runs `run` once after `ms`, and returns what cancels it. */
export type Schedule = (run: () => void, ms: number) => () => void;

export const scheduleTimeout: Schedule = (run, ms) => {
  const handle = globalThis.setTimeout(run, ms);
  return () => globalThis.clearTimeout(handle);
};

export const monotonicNow = (): number => performance.now();

/** Runs `run` every `ms`, the first time `ms` from now, until the returned
 * function is called. */
export function repeat(schedule: Schedule, ms: number, run: () => void): () => void {
  let cancel = schedule(function again() {
    cancel = schedule(again, ms);
    run();
  }, ms);
  return () => cancel();
}
