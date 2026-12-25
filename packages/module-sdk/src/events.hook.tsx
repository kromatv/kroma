// One socket per mount, and always the latest render's handler.

import { KromaEvents, type ServerEvent } from '@kromatv/client/events';
import { useEffect, useRef } from 'react';
import { useAdminHost } from './admin/context';

/** Subscribe to the server's event socket. A module widens the frame union
 *  with its own event types, declared in its package, not in core:
 *
 *  ```ts
 *  useServerEvents<DownloadProgressEvent | VpnStatusEvent>((e) => { ... });
 *  ```
 */
export function useServerEvents<M extends { type: string } = never>(
  onEvent: (e: ServerEvent | M) => void,
): void {
  const { apiBase, client } = useAdminHost();
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });
  useEffect(() => {
    const ev = new KromaEvents<ServerEvent | M>(apiBase, {
      token: () => client.sessionToken,
      refresh: () => client.refreshSession(),
      onEvent: (e) => handler.current(e),
    });
    ev.connect();
    return () => ev.close();
  }, [apiBase, client]);
}
