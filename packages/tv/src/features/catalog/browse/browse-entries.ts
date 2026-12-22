import type { MediaCard, ShowCard, SubjectId } from '@kromatv/client/media';
import {
  compareTitles,
  hasGenre,
  type LanguageFilter,
  matchesLanguages,
  type SortMode,
} from '@kromatv/core';

export type BrowseKind = 'films' | 'series' | 'mylist';

export interface Library {
  movies: readonly MediaCard[];
  shows: readonly ShowCard[];
}

/** One title of the loaded catalogue. */
export type LibraryEntry = { kind: 'movie'; item: MediaCard } | { kind: 'show'; item: ShowCard };

interface Narrowing {
  genre: string | undefined;
  languages: LanguageFilter;
  sort: SortMode;
}

/** Films, then series, as entries of a browse grid. */
export function libraryEntries({ movies, shows }: Library): LibraryEntry[] {
  return [
    ...movies.map((item): LibraryEntry => ({ kind: 'movie', item })),
    ...shows.map((item): LibraryEntry => ({ kind: 'show', item })),
  ];
}

/** What a browse section holds: every film, every series, or the titles of the
 * viewer's list. */
export function sectionEntries(
  kind: BrowseKind,
  library: Library,
  isListed: (id: SubjectId) => boolean,
): LibraryEntry[] {
  if (kind === 'films') {
    return libraryEntries({ ...library, shows: [] });
  }
  if (kind === 'series') {
    return libraryEntries({ ...library, movies: [] });
  }
  return libraryEntries(library).filter(({ item }) => isListed(item.id));
}

/** `entries` in the order `sort` puts their titles in. */
export function sortEntries(entries: readonly LibraryEntry[], sort: SortMode): LibraryEntry[] {
  const compare = compareTitles(sort);
  return [...entries].sort((a, b) => compare(a.item, b.item));
}

/** The entries a section's filters keep, in the order picked, its films still
 * ahead of its series. */
export function narrowEntries(
  entries: readonly LibraryEntry[],
  { genre, languages, sort }: Narrowing,
): LibraryEntry[] {
  const kept = entries.filter(
    ({ item }) => (!genre || hasGenre(item, genre)) && matchesLanguages(item, languages),
  );
  const sorted = sortEntries(kept, sort);
  return [
    ...sorted.filter(({ kind }) => kind === 'movie'),
    ...sorted.filter(({ kind }) => kind === 'show'),
  ];
}
