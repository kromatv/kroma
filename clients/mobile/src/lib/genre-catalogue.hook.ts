import type { MediaCard, ShowCard } from '@kromatv/client/media';
import { useQueries, type UseQueryResult } from '@tanstack/react-query';
import { type TitleFilter, titlesOf } from '#mobile/lib/home-filter';
import type { Lookup } from '#mobile/lib/offline/answer';
import { useClient } from '#mobile/lib/session';

/** Every movie and show of the library in one list, and where its read stands. */
export interface GenreCatalogue extends Lookup {
  data: (MediaCard | ShowCard)[] | undefined;
}

type Lists = [UseQueryResult<MediaCard[]>, UseQueryResult<ShowCard[]>];

function inOneList([movies, shows]: Lists): GenreCatalogue {
  const missing = movies.data === undefined ? movies : shows;
  return {
    data: movies.data && shows.data && [...movies.data, ...shows.data],
    isError: movies.isError || shows.isError,
    error: movies.error ?? shows.error,
    fetchStatus: missing.fetchStatus,
    refetch: () => Promise.all([movies.refetch(), shows.refetch()]),
  };
}

interface Asked {
  enabled?: boolean;
  kind?: TitleFilter;
}

/** The set genres are counted over, made of the two lists the Films and Series
 *  tabs draw: a list the app holds already is not read again. Asks for them
 *  while `enabled`, and keeps the films or the series alone for a `kind`. */
export function useGenreCatalogue({ enabled = true, kind = null }: Asked = {}): GenreCatalogue {
  const { media } = useClient().query;
  const catalogue = useQueries({
    queries: [
      { ...media.movieCards(), enabled },
      { ...media.showCards(), enabled },
    ],
    combine: inOneList,
  });
  return { ...catalogue, data: catalogue.data && titlesOf(catalogue.data, kind) };
}
