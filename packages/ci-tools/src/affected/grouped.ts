/** Every value given for a key, once each. */
export function grouped(pairs: Iterable<readonly [string, string]>): Map<string, Set<string>> {
  const byKey = Map.groupBy(pairs, ([key]) => key);
  return new Map(
    [...byKey].map(([key, held]) => [key, new Set(held.map(([, value]) => value))] as const),
  );
}
