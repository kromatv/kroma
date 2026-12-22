import { usePoll, useServerEvents } from '@kromatv/module-sdk';
import type { VpnStatusEvent } from '@kromatv/module-vpn/schemas';
import { useCallback, useRef, useState } from 'react';
import { useTorrentsApi } from './api.hook';
import type { LiveDl } from './download-state';
import type {
  DownloadCompletedEvent,
  DownloadProgressEvent,
  DownloadQuery,
  DownloadsView,
} from './schemas';

const POLL_MS = 10000;
const RELOAD_THROTTLE_MS = 1500;

const QUEUE_CHANGES: ReadonlySet<string> = new Set([
  'download.completed',
  'request.updated',
  'vpn.status',
]);

function useThrottled(run: () => Promise<void>): () => void {
  const lastRunAt = useRef(0);
  return useCallback(() => {
    const now = Date.now();
    if (now - lastRunAt.current >= RELOAD_THROTTLE_MS) {
      lastRunAt.current = now;
      void run();
    }
  }, [run]);
}

function useLastAnswer<T>(answer: T | null): T | null {
  const [last, setLast] = useState(answer);
  if (answer && answer !== last) {
    setLast(answer);
  }
  return answer ?? last;
}

function liveFrame({
  progress,
  downBps,
  upBps,
  peers,
  peersSeen,
  state,
}: DownloadProgressEvent): LiveDl {
  return { progress, downBps, upBps, peers, peersSeen, state };
}

interface DownloadsFeed {
  shown: DownloadsView | null;
  failed: boolean;
  reload: () => Promise<void>;
  live: Readonly<Record<string, LiveDl>>;
}

/** The page of the queue `query` asks for, polled, and read again when the
 *  server says the queue changed. `shown` stays on the last answer while the
 *  next one loads; `live` holds the latest frame of each download by id. */
export function useDownloadsFeed(query: DownloadQuery): DownloadsFeed {
  const torrents = useTorrentsApi();
  const [live, setLive] = useState<Record<string, LiveDl>>({});
  const { data, failed, reload } = usePoll(
    ['admin', 'downloads', query],
    () => torrents.downloads(query),
    POLL_MS,
  );
  const reloadSoon = useThrottled(reload);

  useServerEvents<DownloadProgressEvent | DownloadCompletedEvent | VpnStatusEvent>((event) => {
    if (event.type === 'download.progress') {
      setLive((frames) => ({ ...frames, [event.id]: liveFrame(event) }));
    } else if (QUEUE_CHANGES.has(event.type)) {
      reloadSoon();
    }
  });

  return { shown: useLastAnswer(data), failed, reload, live };
}
