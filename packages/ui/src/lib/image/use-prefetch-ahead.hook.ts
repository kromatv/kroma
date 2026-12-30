import { useEffect, useState } from 'react';
import { whenIdle } from '#ui/lib/when-idle';
import { useImageBackend } from './image-backend.hook';
import { prefetchImage } from './prefetch-image';
import { createPrefetchQueue } from './prefetch-queue';
import { safeImageUrl } from './safe-image-url';

const CONCURRENCY = 3;
const IDLE_MS = 250;

/** Fetch and decode `uris` in order, a few at a time when the device is idle, so
 *  artwork drawn next is ready before it is shown. A new list replaces the old. */
export function usePrefetchAhead(uris: readonly (string | null)[]): void {
  const backend = useImageBackend();
  const [queue] = useState(() =>
    createPrefetchQueue({
      prefetch: backend.prefetch ?? prefetchImage,
      concurrency: CONCURRENCY,
      schedule: (run) => {
        whenIdle(run, IDLE_MS);
      },
    }),
  );

  useEffect(() => {
    queue.want(uris.flatMap((uri) => safeImageUrl(uri) ?? []));
    return () => queue.want([]);
  }, [queue, uris]);
}
