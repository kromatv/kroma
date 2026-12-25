import type { ItemId } from '@kromatv/client/media';
import type { NotifiedTitle } from '@kromatv/core';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** Plays the title a notification announces: a film, or the episode the reader
 *  is at in a show. A show with nothing left to play opens its page. */
export function usePlayNotified(): (title: NotifiedTitle) => Promise<void> {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { catalogQueries } = useWebRuntime().queries;
  const watch = (id: ItemId) => router.navigate({ to: '/watch/$id', params: { id } });
  return async (title) => {
    if (title.kind === 'movie') {
      return watch(title.id);
    }
    const next = await queryClient.query(catalogQueries.upNext(title.id)).catch(() => null);
    return next
      ? watch(next.item.id)
      : router.navigate({ to: '/shows/$id', params: { id: title.id } });
  };
}
