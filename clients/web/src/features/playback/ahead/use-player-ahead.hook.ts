import type { ItemId } from '@kromatv/client/media';
import { useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { prepareShaka } from '#web/features/playback/engine/shaka-engine';

/** Fetches the code of the player, and what its page reads of `id`, once there is
 * one. */
export function usePlayerAhead(id: ItemId | null): void {
  const router = useRouter();
  useEffect(() => {
    if (id) {
      void router.preloadRoute({ to: '/watch/$id', params: { id } });
      prepareShaka();
    }
  }, [router, id]);
}
