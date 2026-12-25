import type { ItemId } from '@kromatv/client/media';
import { useRouter } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { prepareShaka } from '#web/features/playback/engine/shaka-engine';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** Fetches the code of the player, and what its page reads of `id`, once there is
 * one. Tells when they are in. Whatever reads them sooner holds them up on the
 * line, and by leaving takes them from the page that opens. */
export function usePlayerAhead(id: ItemId | null): boolean {
  const router = useRouter();
  const { queries, queryClient } = useWebRuntime();
  const [readyId, setReadyId] = useState<ItemId | null>(null);
  useEffect(() => {
    if (!id) {
      return undefined;
    }
    const asked = new AbortController();
    const item = queryClient.query({ ...queries.catalogQueries.item(id), staleTime: 'static' });
    const page = router.preloadRoute({ to: '/watch/$id', params: { id } });
    prepareShaka();
    void Promise.allSettled([item, page]).then(() => asked.signal.aborted || setReadyId(id));
    return () => asked.abort();
  }, [router, queries, queryClient, id]);
  return id !== null && readyId === id;
}
