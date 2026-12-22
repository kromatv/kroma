/** Runs `work` on each item in turn, never two at once, and stops at the first that throws. */
export async function oneByOne<T, R>(
  list: readonly T[],
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  await list.reduce(
    (before, item) =>
      before.then(async () => {
        results.push(await work(item));
      }),
    Promise.resolve(),
  );
  return results;
}
