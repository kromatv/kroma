import type { MediaCard, Show } from '@kromatv/client/media';
import { genreLabels, type TitleGenres } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { LibraryHit } from '#tv/features/catalog/use-search-answers.hook';

interface LoadedLibrary {
  movies: readonly MediaCard[];
  shows: readonly Show[];
}

/** The titles already on the television that `query` names by title or by genre,
 * the genre as the viewer reads it: the films, then the series. */
export function libraryMatches(
  query: string,
  { movies, shows }: LoadedLibrary,
  t: Translate,
): LibraryHit[] {
  const needle = query.toLowerCase();
  const named = (text: string) => text.toLowerCase().includes(needle);
  const matches = (title: { title: string; metadata?: TitleGenres | null }) =>
    named(title.title) || genreLabels(t, title.metadata).some(named);
  return [
    ...movies.filter(matches).map((item): LibraryHit => ({ type: 'movie', item })),
    ...shows.filter(matches).map((show): LibraryHit => ({ type: 'show', show })),
  ];
}
