import type { KromaClient } from '@kromatv/client';
import { KromaEvents } from '@kromatv/client/events';
import type { PlaybackSession } from './playback-session';

interface EventStream {
  baseUrl: string;
  /** Read at each handshake. Defaults to the client's own session token. */
  token?: () => string | undefined;
}

/** Listens for an administrator stopping `session`, until the returned function is called. */
export function watchTermination(
  client: KromaClient,
  session: Pick<PlaybackSession, 'id' | 'terminate'>,
  { baseUrl, token = () => client.sessionToken }: EventStream,
): () => void {
  const events = new KromaEvents(baseUrl, {
    token,
    refresh: () => client.refreshSession(),
    onEvent: (event) => {
      if (event.type === 'playback.terminate' && event.sessionId === session.id) {
        session.terminate(event.message);
      }
    },
  });
  events.connect();
  return () => events.close();
}
