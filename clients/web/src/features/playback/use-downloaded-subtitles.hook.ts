import type { ItemId } from '@kromatv/client/media';
import { type DownloadedSub, SubtitleId } from '@kromatv/client/subtitles';
import { useCallback, useEffect, useState } from 'react';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

export interface DownloadedSubtitles {
  downloaded: DownloadedSub[];
  /** Reads the list again, and hands it to `onList` once it is in place. */
  reload: (onList?: (list: DownloadedSub[]) => void) => void;
  /** Takes the track off the list at once, whatever the server then answers. */
  remove: (subId: string) => void;
}

function useDownloadedList(itemId: ItemId) {
  const { client } = useWebRuntime();
  const [downloaded, setDownloaded] = useState<DownloadedSub[]>([]);

  useEffect(() => {
    let cancelled = false;
    client.subtitles
      .downloaded(itemId)
      .then((list) => !cancelled && setDownloaded(list))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client, itemId]);
  return [downloaded, setDownloaded] as const;
}

/** The subtitles found online or generated for an item. A list that cannot be
 * read leaves the last one in place. */
export function useDownloadedSubtitles(itemId: ItemId): DownloadedSubtitles {
  const { client } = useWebRuntime();
  const [downloaded, setDownloaded] = useDownloadedList(itemId);

  const reload = useCallback(
    (onList?: (list: DownloadedSub[]) => void) => {
      client.subtitles
        .downloaded(itemId)
        .then((list) => {
          setDownloaded(list);
          onList?.(list);
        })
        .catch(() => undefined);
    },
    [client, itemId, setDownloaded],
  );

  const remove = useCallback(
    (subId: string) => {
      setDownloaded((list) => list.filter((sub) => sub.id !== subId));
      void client.subtitles.delete(itemId, SubtitleId.parse(subId)).catch(() => undefined);
    },
    [client, itemId, setDownloaded],
  );

  return { downloaded, reload, remove };
}
