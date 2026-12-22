import { KromaEvents, type ServerEvent } from '@kromatv/client/events';
import type { DownloadProgressEvent } from '@kromatv/client/requests';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { apiBase } from '#web/shared/lib/connection/api';
import { useKromaClient } from '#web/shared/lib/providers/web-runtime';

type RequestFrame = ServerEvent | DownloadProgressEvent;

const RELOAD_WINDOW_MS = 1200;

/** How far the download of each request is, by request id, as the server announces
 * it. `reload` runs when a request changes, at most once per window. */
export function useRequestEvents(reload: () => void): Readonly<Record<string, number>> {
  const client = useKromaClient();
  const [progress, setProgress] = useState<Readonly<Record<string, number>>>({});
  const reloadedAt = useRef(0);

  const onEvent = useEffectEvent((event: RequestFrame) => {
    if (event.type === 'download.progress' && event.requestId) {
      const { requestId, progress: share } = event;
      setProgress((held) => ({ ...held, [requestId]: share }));
    }
    if (event.type === 'request.updated' && Date.now() - reloadedAt.current > RELOAD_WINDOW_MS) {
      reloadedAt.current = Date.now();
      reload();
    }
  });

  useEffect(() => {
    const events = new KromaEvents<RequestFrame>(apiBase(), {
      token: () => client.sessionToken,
      refresh: () => client.refreshSession(),
      onEvent,
    });
    events.connect();
    return () => events.close();
  }, [client]);

  return progress;
}
