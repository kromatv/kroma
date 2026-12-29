import type { LibraryId, MediaCard, ShowCard, SubjectId } from '@kromatv/client/media';
import {
  compareTitles,
  hasGenre,
  type LanguageFilter,
  matchesLanguages,
  type SortMode,
  sortTitles,
} from '@kromatv/core';

export type BrowseKind = 'films' | 'series' | 'mylist';

export interface Library {
  movies: readonly MediaCard[];
  shows: readonly ShowCard[];
}

/** One title of the loaded catalogue. */
export type LibraryEntry = { kind: 'movie'; item: MediaCard } | { kind: 'show'; item: ShowCard };

interface Narrowing {
  library?: LibraryId;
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
export function sectionLibrary(
  kind: BrowseKind,
  { movies, shows }: Library,
  isListed: (id: SubjectId) => boolean,
): Library {
  if (kind === 'films') {
    return { movies, shows: [] };
  }
  if (kind === 'series') {
    return { movies: [], shows };
  }
  const listed = ({ id }: MediaCard | ShowCard) => isListed(id);
  return { movies: movies.filter(listed), shows: shows.filter(listed) };
}

/** `entries` in the order `sort` puts their titles in. */
export function sortEntries(entries: readonly LibraryEntry[], sort: SortMode): LibraryEntry[] {
  const compare = compareTitles(sort);
  return [...entries].sort((a, b) => compare(a.item, b.item));
}

/** The titles of a section its filters keep, in the order picked, its films
 * ahead of its series. */
export function narrowEntries(
  { movies, shows }: Library,
  { library, genre, languages, sort }: Narrowing,
): LibraryEntry[] {
  const keeps = (item: MediaCard | ShowCard) =>
    (!library || item.library === library) &&
    (!genre || hasGenre(item, genre)) &&
    matchesLanguages(item, languages);
  return libraryEntries({
    movies: sortTitles(movies.filter(keeps), sort),
    shows: sortTitles(shows.filter(keeps), sort),
  });
}
