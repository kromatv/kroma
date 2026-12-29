import { useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { prepareShaka } from '#web/features/playback/engine/shaka-engine';

const SETTLED_MS = 3000;

const READER_PAGES = '/_app/';

/** Fetches the code of the reader's pages and of the player once the page the app
 * opened on has settled, so that the first opening of each waits for none of it. */
export function usePagesAtHand(): void {
  const router = useRouter();
  useEffect(() => {
    const timer = setTimeout(() => {
      prepareShaka();
      const pages = Object.values(router.routesById).filter(({ id }) =>
        id.startsWith(READER_PAGES),
      );
      for (const page of pages) {
        void router.loadRouteChunk(page)?.catch(() => undefined);
      }
    }, SETTLED_MS);
    return () => clearTimeout(timer);
  }, [router]);
}
