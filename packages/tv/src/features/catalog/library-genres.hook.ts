import { collectGenres, genreShowcases } from '@kromatv/core';
import { useMemo } from 'react';
import { useConnection } from '#tv/shared/providers/connection';

/** What {@link useLibraryGenres} reads. */
export type LibraryGenres = ReturnType<typeof useLibraryGenres>;

/** Every genre of the catalogue already loaded, the most common first, and a title to picture each. */
export function useLibraryGenres() {
  const { movies, shows } = useConnection();
  return useMemo(() => {
    const titles = [...movies, ...shows];
    return { genres: collectGenres(titles), showcases: genreShowcases(titles) };
  }, [movies, shows]);
}
