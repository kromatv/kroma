import type { MediaCard, Show } from '@kromatv/client/media';
import type { HomeEntry } from '@kromatv/core';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { searchKept } from '#mobile/lib/offline/kept-search';
import { useClient } from '#mobile/lib/session';

const NO_MOVIES: MediaCard[] = [];
const NO_SHOWS: Show[] = [];

/** The films and shows the phone holds that `query` names, without a request. */
export function useKeptMatches(query: string): HomeEntry[] {
  const { media } = useClient().query;
  const { data: movies = NO_MOVIES } = useQuery({ ...media.movieCards(), enabled: false });
  const { data: shows = NO_SHOWS } = useQuery({ ...media.showCards(), enabled: false });
  return useMemo(() => searchKept({ movies, shows }, query), [movies, shows, query]);
}
