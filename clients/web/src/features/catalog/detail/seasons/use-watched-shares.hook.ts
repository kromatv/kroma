import type { ItemId } from '@kromatv/client/media';
import { useQuery } from '@tanstack/react-query';
import { watchedShares } from '#web/features/catalog/detail/seasons/watched-shares';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** How much of an episode the viewer has watched, out of 100, or null. Asked of
 * the server only for a show on disk (`enabled`) and a viewer signed in. */
export function useWatchedShares({ enabled }: { enabled: boolean }): (id: ItemId) => number | null {
  const { queries } = useWebRuntime();
  const { user } = useAuth();
  const { data } = useQuery({
    ...queries.userQueries.progress(),
    enabled: enabled && user !== null,
    select: watchedShares,
  });
  return (id) => data?.get(id) ?? null;
}
