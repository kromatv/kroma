import type { CardSection, Show } from '@kromatv/client/media';
import type { QueryClient } from '@tanstack/react-query';

export interface ListKeys {
  shows: readonly unknown[];
  home: readonly unknown[];
}

const showsOf = ({ items }: CardSection): Show[] =>
  items.flatMap((entry) => (entry.type === 'show' ? entry.show : []));

/** The shows of the lists `cache` already holds: those of Series, then of the home. */
export function listedShows(cache: QueryClient, keys: ListKeys): Show[] {
  const listed = cache.getQueryData<Show[]>(keys.shows) ?? [];
  const onHome = cache.getQueriesData<CardSection[]>({ queryKey: keys.home });
  return [...listed, ...onHome.flatMap(([, sections]) => sections ?? []).flatMap(showsOf)];
}
