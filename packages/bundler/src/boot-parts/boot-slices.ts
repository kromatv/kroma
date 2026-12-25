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
    if (!id.includes(INSTALLED) || importsOf(id).some((to) => own.has(to))) {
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
  const ranked = installedFirst(runOrder(entries, importsOf), importsOf);
  const placeOf = new Map(ranked.map((id, place) => [id, place]));
  const parts: string[][] = [];
  let part: string[] = [];
  let cost = 0;
  let furthest = 0;
  ranked.forEach((id, place) => {
    part.push(id);
    cost += costOf(id);
    furthest = Math.max(furthest, ...importsOf(id).map((to) => placeOf.get(to) ?? 0));
    if (cost >= size && furthest <= place) {
      parts.push(part);
      part = [];
      cost = 0;
    }
  });
  return parts;
}
