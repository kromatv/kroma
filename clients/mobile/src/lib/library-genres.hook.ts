import type { MediaCard, Show } from '@kromatv/client/media';
import { collectGenres, type GenreCount, genreShowcases } from '@kromatv/core';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { genreCatalogueQuery } from '#mobile/lib/genre-catalogue';
import { useClient } from '#mobile/lib/session';

/** The library's genres, most common first, and the title whose artwork
 *  stands for each. */
export interface LibraryGenres {
  pending: boolean;
  genres: GenreCount[];
  showcases: Map<string, MediaCard | Show>;
}

const NONE: (MediaCard | Show)[] = [];

/** The library's genres and their showcases, counted over every movie and show. */
export function useLibraryGenres(): LibraryGenres {
  const catalogue = useQuery(genreCatalogueQuery(useClient()));
  const items = catalogue.data ?? NONE;
  return useMemo(
    () => ({
      pending: catalogue.isPending,
      genres: collectGenres(items),
      showcases: genreShowcases(items),
    }),
    [catalogue.isPending, items],
  );
}
