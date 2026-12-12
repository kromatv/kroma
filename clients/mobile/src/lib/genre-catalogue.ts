import type { KromaClient } from '@kromatv/client';
import type { MediaCard, Show } from '@kromatv/client/media';
import { queryOptions } from '@tanstack/react-query';

/** Every movie and show of the library in one list, the set genres are counted
 *  over, cached under one key for every screen that counts them. */
export function genreCatalogueQuery(client: KromaClient) {
  return queryOptions({
    queryKey: ['genreCatalogue'],
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<(MediaCard | Show)[]> => {
      const [movies, shows] = await Promise.all([client.media.movieCards(), client.media.shows()]);
      return [...movies, ...shows];
    },
  });
}
