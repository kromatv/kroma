import type { KromaClient } from '@kromatv/client';
import { KromaEvents, type ServerEvent } from '@kromatv/client/events';
import type { TogetherEvent } from '@kromatv/client/together';
import type { RoomFrameListener } from '../../together';

/** What the event socket of a server is opened with. */
export type EventsClient = Pick<KromaClient, 'baseUrl' | 'sessionToken' | 'refreshSession'>;

function open(client: EventsClient, listeners: ReadonlySet<RoomFrameListener>) {
  const events = new KromaEvents<ServerEvent | TogetherEvent>(client.baseUrl, {
    token: () => client.sessionToken,
    refresh: () => client.refreshSession(),
    onOpen: () => listeners.forEach((listener) => listener.onOpen()),
    onEvent: (frame) => listeners.forEach((listener) => listener.onEvent(frame)),
  });
  events.connect();
  return events;
}

/** The signed-in event socket of the server `client` talks to, as the parts of
 * a room hear it: one socket for every listener of the function it gives, open
 * from the first listener until the last one stops. */
export function roomEvents(client: EventsClient): (listener: RoomFrameListener) => () => void {
  const listeners = new Set<RoomFrameListener>();
  let events: ReturnType<typeof open> | null = null;
  return (listener) => {
    listeners.add(listener);
    events ??= open(client, listeners);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        events?.close();
        events = null;
      }
    };
  };
}
