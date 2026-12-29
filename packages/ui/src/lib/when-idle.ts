/** Runs `run` once the app has nothing to draw, `withinMs` at the latest. Returns what cancels it. */
export function whenIdle(run: () => void, withinMs: number): () => void {
  const { requestIdleCallback, cancelIdleCallback } = globalThis;
  if (requestIdleCallback) {
    const idle = requestIdleCallback(run, { timeout: withinMs });
    return () => cancelIdleCallback(idle);
  }
  const soon = setTimeout(run, 0);
  return () => clearTimeout(soon);
}
