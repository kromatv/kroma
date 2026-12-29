import { useCallback, useEffect, useRef } from 'react';
import { useImageBackend } from './image-backend.hook';
import { isImageReady, markImageReady } from './image-ready';
import { prefetchImage } from './prefetch-image';
import { safeImageUrl } from './safe-image-url';

/** Fetches and decodes the last image asked for once nothing else has been for `ms`, so that a
 *  focus passing over a row fetches nothing. */
export function usePrefetchAtRest(ms: number): (url: string | null) => void {
  const { prefetch = prefetchImage } = useImageBackend();
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(waiting.current), []);

  return useCallback(
    (url) => {
      clearTimeout(waiting.current);
      const uri = safeImageUrl(url);
      if (!uri || isImageReady(uri)) {
        return;
      }
      const fetchNow = async () => {
        if (await prefetch(uri)) {
          markImageReady(uri);
        }
      };
      waiting.current = setTimeout(() => void fetchNow(), ms);
    },
    [prefetch, ms],
  );
}
