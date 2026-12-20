import type { KromaClient } from '@kromatv/client';
import { KromaEvents, type ServerEvent } from '@kromatv/client/events';
import type { TogetherEvent } from '@kromatv/client/together';
import type { RoomFrameListener } from '@kromatv/core';
import { apiBase } from '#web/shared/lib/connection/api';

/** The signed-in event socket as a room session hears it: one socket per
 * listener, open until the returned function is called. */
export function roomEvents(
  client: Pick<KromaClient, 'sessionToken' | 'refreshSession'>,
): (listener: RoomFrameListener) => () => void {
  return ({ onOpen, onEvent }) => {
    const events = new KromaEvents<ServerEvent | TogetherEvent>(apiBase(), {
      token: () => client.sessionToken,
      refresh: () => client.refreshSession(),
      onOpen,
      onEvent,
    });
    events.connect();
    return () => events.close();
  };
}
