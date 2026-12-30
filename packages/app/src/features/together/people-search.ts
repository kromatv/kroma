import type { Watcher } from '@kromatv/client/together';
import { matchText } from '@kromatv/ui/kit';

const SEEN_AT_ONCE = 16;

/** Whether there are too many `people` to find someone at a glance, so their
 *  list is searched. */
export function isSearched(people: readonly Watcher[] | undefined): boolean {
  return people !== undefined && people.length > SEEN_AT_ONCE;
}

/** Those of `people` whose name answers `query`, in their order: all of them
 *  for an empty one. */
export function peopleNamed(people: readonly Watcher[], query: string): readonly Watcher[] {
  return people.filter(({ name }) => matchText(name, query, { strict: true }) !== null);
}
