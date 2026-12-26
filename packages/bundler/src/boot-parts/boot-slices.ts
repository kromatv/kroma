import { type ImportsOf, runOrder } from './run-order.ts';

const INSTALLED = '/node_modules/';

export interface BootGraph {
  importsOf: ImportsOf;
  /** What a module costs to run, in the unit `size` is given in. */
  costOf: (id: string) => number;
  /** What a part costs before the next one is begun. */
  size: number;
}

function installedFirst(order: readonly string[], importsOf: ImportsOf): string[] {
  const own = new Set<string>();
  for (const id of order) {
    if (!id.includes(INSTALLED) || importsOf(id)?.some((to) => own.has(to))) {
      own.add(id);
    }
  }
  return [...order.filter((id) => !own.has(id)), ...own];
}

/** Cuts the modules `entries` load before they run into parts of about `size`.
 *  A part imports from itself and the parts before it alone, so they can run one
 *  at a time. The installed packages come first: an update of the client leaves
 *  theirs as they were. What is left after the last whole part is the entry's
 *  own, and is not listed. */
export function bootSlices(
  entries: readonly string[],
  { importsOf, costOf, size }: BootGraph,
): string[][] {
  const ahead = new Set(installedFirst(runOrder(entries, importsOf), importsOf));
  const awaited = new Set<string>();
  const parts: string[][] = [];
  let part: string[] = [];
  let cost = 0;
  for (const id of ahead) {
    part.push(id);
    cost += costOf(id);
    ahead.delete(id);
    awaited.delete(id);
    importsOf(id)
      ?.filter((to) => ahead.has(to))
      .forEach((to) => awaited.add(to));
    if (cost >= size && awaited.size === 0) {
      parts.push(part);
      part = [];
      cost = 0;
    }
  }
  return parts;
}
