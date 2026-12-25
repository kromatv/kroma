import { useSuspenseQuery } from '@tanstack/react-query';
import { isAuthed } from '#web/shared/lib/connection/api';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** Reads every film and every show of the library before a page that draws
 * from both opens. */
export async function loadLibrary({ queries, queryClient }: WebRuntime): Promise<void> {
  if (!isAuthed()) {
    return;
  }
  await Promise.all([
    queryClient.query({ ...queries.catalogQueries.moviesView(), staleTime: 'static' }),
    queryClient.query({ ...queries.catalogQueries.showsView(), staleTime: 'static' }),
  ]);
}

/** Every film and every show of the library. Suspends until both are read. */
export function useLibrary() {
  const { catalogQueries } = useWebRuntime().queries;
  const { data: movies } = useSuspenseQuery(catalogQueries.moviesView());
  const { data: shows } = useSuspenseQuery(catalogQueries.showsView());
  return { movies, shows };
}
