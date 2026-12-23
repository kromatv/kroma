import type { ItemId } from '@kromatv/client/media';
import { useEffect, useState } from 'react';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

function totalBytes(headers: Pick<Headers, 'get'>): number {
  const range = headers.get('Content-Range');
  const total = Number(range ? range.split('/')[1] : headers.get('Content-Length'));
  return Number.isFinite(total) ? total : 0;
}

/** The weight of a title's file in bytes, asked for once with a two-byte range.
 * 0 while the server has not said. */
export function useFileSize(itemId: ItemId): number {
  const { media } = useWebRuntime().client;
  const [bytes, setBytes] = useState(0);
  useEffect(() => {
    let cancelled = false;
    fetch(media.streamUrl(itemId), { headers: { Range: 'bytes=0-1' } })
      .then((response) => {
        const total = totalBytes(response.headers);
        if (!cancelled && total > 0) {
          setBytes(total);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [itemId, media]);
  return bytes;
}
