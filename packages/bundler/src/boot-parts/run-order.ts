/** What a module imports, or nothing for one the graph does not hold. */
export type ImportsOf = (id: string) => readonly string[] | undefined;

/** Everything `entries` load before they run, each after all it imports. */
export function runOrder(entries: readonly string[], importsOf: ImportsOf): string[] {
  const order = new Set<string>();
  const met = new Set<string>();
  const waiting = [...entries].reverse().map((id) => ({ id, ready: false }));
  for (let next = waiting.pop(); next; next = waiting.pop()) {
    const { id, ready } = next;
    if (ready) {
      order.add(id);
    } else if (!met.has(id)) {
      met.add(id);
      const imported = [...(importsOf(id) ?? [])].reverse().map((to) => ({ id: to, ready: false }));
      waiting.push({ id, ready: true }, ...imported);
    }
  }
  return [...order];
}
