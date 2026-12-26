import type { ItemId } from '@kromatv/client/media';
import { useEffect, useState } from 'react';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { whenAnswered } from '@kromatv/core/react';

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
    const start = fetch(media.streamUrl(itemId), { headers: { Range: 'bytes=0-1' } });
    return whenAnswered(start, ({ headers }) => {
      const total = totalBytes(headers);
      if (total > 0) {
        setBytes(total);
      }
    });
  }, [itemId, media]);
  return bytes;
}
