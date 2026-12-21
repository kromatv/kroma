import type { KromaClient } from '@kromatv/client';
import { KromaEvents, type ServerEvent } from '@kromatv/client/events';

/** What to listen for on the signed-in event socket: `wants` picks the frames,
 *  and `refresh` runs once per `windowMs` however many of them arrive in it. */
export interface Watch {
  client: Pick<KromaClient, 'baseUrl' | 'sessionToken' | 'refreshSession'>;
  wants: (event: ServerEvent) => boolean;
  refresh: () => void;
  windowMs: number;
}

/** Opens the event socket of the server `client` talks to for {@link Watch},
 *  until the returned function closes it. */
export function watchEvents({ client, wants, refresh, windowMs }: Watch): () => void {
  let pending: ReturnType<typeof setTimeout> | null = null;
  const events = new KromaEvents(client.baseUrl, {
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
