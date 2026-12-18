import type { MediaCard, Show } from '@kromatv/client/media';
import { collectGenres, type GenreCount, genreShowcases } from '@kromatv/core';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { genreCatalogueQuery } from '#mobile/lib/genre-catalogue';
import type { Lookup } from '#mobile/lib/offline/answer';
import { useClient } from '#mobile/lib/session';

/** The library's genres, most common first, the title whose artwork stands
 *  for each, and the read they are counted from. */
export interface LibraryGenres {
  lookup: Lookup;
  genres: GenreCount[];
  showcases: Map<string, MediaCard | Show>;
}

const NONE: (MediaCard | Show)[] = [];

/** The library's genres and their showcases, counted over every movie and show. */
export function useLibraryGenres(): LibraryGenres {
  const catalogue = useQuery(genreCatalogueQuery(useClient()));
  const items = catalogue.data ?? NONE;
  const genres = useMemo(() => collectGenres(items), [items]);
  const showcases = useMemo(() => genreShowcases(items), [items]);
  return { lookup: catalogue, genres, showcases };
}
