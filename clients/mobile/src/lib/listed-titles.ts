import type { HomeEntry } from '@kromatv/core';
import type { KeptCatalogue } from '#mobile/lib/offline/kept-search';

/** The films and shows `ids` names, in that order. An id the catalogue does not
 *  hold is left out. */
export function listedTitles(
  ids: readonly string[],
  { movies, shows }: KeptCatalogue,
): HomeEntry[] {
  const titles = new Map<string, HomeEntry>([
    ...shows.map((show): [string, HomeEntry] => [show.id, { type: 'show', show }]),
    ...movies.map((item): [string, HomeEntry] => [item.id, { type: 'movie', item }]),
  ]);
  return ids.flatMap((id) => titles.get(id) ?? []);
}
