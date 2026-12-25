import type { ItemId } from '@kromatv/client/media';
import { useRouter } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { prepareShaka } from '#web/features/playback/engine/shaka-engine';

/** Fetches the code of the player, and what its page reads of `id`, once there is
 * one. Tells when they are in, for whatever would hold them up on the line. */
export function usePlayerAhead(id: ItemId | null): boolean {
  const router = useRouter();
  const [isReady, setIsReady] = useState(false);
  useEffect(() => {
    if (id) {
      prepareShaka();
      void router.preloadRoute({ to: '/watch/$id', params: { id } }).then(() => setIsReady(true));
    }
  }, [router, id]);
  return isReady;
}
