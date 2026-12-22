import { KromaEvents, type ServerEvent } from '@kromatv/client/events';
import type { DownloadProgressEvent } from '@kromatv/client/requests';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { apiBase } from '#web/shared/lib/connection/api';
import { useKromaClient } from '#web/shared/lib/providers/web-runtime';
import { useLater } from '#web/shared/lib/use-later.hook';

type Pace = 'ready' | 'pausing' | 'owing';
type RequestFrame = ServerEvent | DownloadProgressEvent;

const RELOAD_WINDOW_MS = 1200;

function usePacedReload(reload: () => void): () => void {
  const later = useLater();
  const pace = useRef<Pace>('ready');
  const ask = () => {
    if (pace.current !== 'ready') {
      pace.current = 'owing';
      return;
    }
    pace.current = 'pausing';
    reload();
    later(resume, RELOAD_WINDOW_MS);
  };
  const resume = () => {
    const owing = pace.current === 'owing';
    pace.current = 'ready';
    if (owing) {
      ask();
    }
  };
  return ask;
}

/** How far the download of each request is, by request id, as the server announces
 * it. `reload` runs when a request changes, at most once per window, and once
 * more after a window in which another one came. */
export function useRequestEvents(reload: () => void): Readonly<Record<string, number>> {
  const client = useKromaClient();
  const [progress, setProgress] = useState<Readonly<Record<string, number>>>({});
  const pacedReload = usePacedReload(reload);

  const onEvent = useEffectEvent((event: RequestFrame) => {
    if (event.type === 'download.progress' && event.requestId) {
      const { requestId, progress: share } = event;
      setProgress((held) => ({ ...held, [requestId]: share }));
    }
    if (event.type === 'request.updated') {
      pacedReload();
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
