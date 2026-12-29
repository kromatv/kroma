import type { CrewMember, SearchHit } from '@kromatv/client/media';
import { entryId, type HomeEntry } from '../catalog/home-entry';

const entryOf = (hit: SearchHit): HomeEntry | null => {
  if (hit.type === 'show') {
    return { type: 'show', show: hit.show };
  }
  return hit.type === 'movie' ? { type: 'movie', item: hit.item } : null;
};

const isBy = (entry: HomeEntry, name: string): boolean => {
  const { metadata } = entry.type === 'show' ? entry.show : entry.item;
  return (
    !metadata?.crew || metadata.crew.some((one) => one.name === name && one.job === 'Director')
  );
};

/** What else `director` directed, of the titles the server names for them, without the title
 *  `except`. A title that says nothing of its crew stays. */
export function alsoDirected(
  results: readonly SearchHit[],
  { name }: Pick<CrewMember, 'name'>,
  except: string,
): HomeEntry[] {
  return results
    .map(entryOf)
    .filter((entry) => entry !== null)
    .filter((entry) => entryId(entry) !== except && isBy(entry, name));
}
