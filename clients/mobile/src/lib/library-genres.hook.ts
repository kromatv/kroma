import type { MediaCard, ShowCard } from '@kromatv/client/media';
import { collectGenres, type GenreCount, genreShowcases } from '@kromatv/core';
import { useMemo } from 'react';
import { useGenreCatalogue } from '#mobile/lib/genre-catalogue.hook';
import type { Lookup } from '#mobile/lib/offline/answer';

/** The library's genres, most common first, the title whose artwork stands
 *  for each, and the read they are counted from. */
export interface LibraryGenres {
  lookup: Lookup;
  genres: GenreCount[];
  showcases: Map<string, MediaCard | ShowCard>;
}

const NONE: (MediaCard | ShowCard)[] = [];

/** The library's genres and their showcases, counted over every movie and show. */
export function useLibraryGenres(): LibraryGenres {
  const catalogue = useGenreCatalogue();
  const items = catalogue.data ?? NONE;
  const genres = useMemo(() => collectGenres(items), [items]);
  const showcases = useMemo(() => genreShowcases(items), [items]);
  return { lookup: catalogue, genres, showcases };
}
