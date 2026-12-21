import { KromaEvents, type ServerEvent } from '@kromatv/client/events';
import { apiBase } from '#web/shared/lib/connection/api';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';

/** What to listen for on the signed-in event socket: `wants` picks the frames,
 *  and `refresh` runs once per `windowMs` however many of them arrive in it. */
export interface Watch {
  client: WebRuntime['client'];
  wants: (event: ServerEvent) => boolean;
  refresh: () => void;
  windowMs: number;
}

/** Opens the event socket for {@link Watch}, until the returned function closes it. */
export function watchEvents({ client, wants, refresh, windowMs }: Watch): () => void {
  let pending: ReturnType<typeof setTimeout> | null = null;
  const events = new KromaEvents(apiBase(), {
    token: () => client.sessionToken,
    refresh: () => client.refreshSession(),
    onEvent: (event) => {
      if (pending || !wants(event)) {
        return;
      }
      pending = setTimeout(() => {
        pending = null;
        refresh();
      }, windowMs);
    },
  });
  events.connect();
  return () => {
    if (pending) {
      clearTimeout(pending);
    }
    events.close();
  };
}
