/** Runs `step` on each item, each once the one before it has settled. The first failure stops it. */
export function inTurn<T>(
  items: readonly T[],
  step: (item: T, at: number) => Promise<unknown>,
): Promise<void> {
  return items.reduce(
    (before, item, at) => before.then(() => step(item, at)).then(() => undefined),
    Promise.resolve(),
  );
}
