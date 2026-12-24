/** What `work` gives for each item of `list`, each started once the one before
 *  has ended. */
export function oneByOne<Item, Result>(
  list: readonly Item[],
  work: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  return list.reduce(
    (before: Promise<Result[]>, item) =>
      before.then(async (results) => [...results, await work(item)]),
    Promise.resolve([]),
  );
}
