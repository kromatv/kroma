import { useEffect, useMemo } from 'react';
import { RoomPresence, type RoomPresenceOptions } from '../../together';
import { type EventsClient, roomEvents } from './room-events';

/** `room`, which `viewer` watches in on another of their screens, on the
 *  server `client` is signed in to. */
export interface PresenceOpening extends Pick<RoomPresenceOptions, 'viewer'> {
  client: RoomPresenceOptions['client'] & EventsClient;
  room: RoomPresenceOptions['room'] | null;
}

/** Runs the {@link RoomPresence} of `room` for as long as the caller is
 * mounted, and leaves the person in the room when it goes. Null without a room. */
export function useRoomPresence({ client, room, viewer }: PresenceOpening): RoomPresence | null {
  const presence = useMemo(
    () => room && new RoomPresence({ client, room, viewer, listen: roomEvents(client) }),
    [client, room, viewer],
  );
  useEffect(() => {
    presence?.start();
    return () => presence?.stop();
  }, [presence]);
  return presence;
}
