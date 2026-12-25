import { useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { prepareShaka } from '#web/features/playback/engine/shaka-engine';

const SETTLED_MS = 3000;

const PAGES = ['/movies/$id', '/shows/$id', '/watch/$id'] as const;

/** Fetches the code of the pages of a title and of the player once the page the
 * app opened on has settled, so that the first title opened waits for none of it. */
export function usePagesAtHand(): void {
  const router = useRouter();
  useEffect(() => {
    const timer = setTimeout(() => {
      prepareShaka();
      for (const page of PAGES) {
        void router.loadRouteChunk(router.routesByPath[page])?.catch(() => undefined);
      }
    }, SETTLED_MS);
    return () => clearTimeout(timer);
  }, [router]);
}
