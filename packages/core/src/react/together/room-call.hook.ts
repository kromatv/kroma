import type { UserId } from '@kromatv/client/accounts';
import { useEffect, useMemo } from 'react';
import { type CallMedia, RoomCall, type RoomCallClient, type RoomPresence } from '../../together';
import { useLiveSession } from './live-room.hook';

/** A call opening in the room `session` watches in, for `viewer`, on the
 *  server `client` is signed in to, with the shell's sound in `media`, or null
 *  on a shell that has none for a call. */
export interface CallOpening {
  client: RoomCallClient;
  session: RoomPresence | null;
  viewer: UserId | null;
  media: CallMedia | null;
}

/** The call of a room. It hears the same event socket as the session, starts
 * once the person is in the room, and stops when the player closes, the room
 * ends or the person leaves it, which turns their microphone off (PLAY-161).
 * On a shell with no sound for a call it never opens, and marks who talks
 * (PLAY-154). Null without a room. */
export function useRoomCall({ client, session, viewer, media }: CallOpening): RoomCall | null {
  const live = useLiveSession(session);
  const call = useMemo(() => {
    if (!live) {
      return null;
    }
    return new RoomCall({ client, session: live, viewer, media, listen: live.listen });
  }, [live, media, client, viewer]);
  useEffect(() => {
    call?.start();
    return () => call?.stop();
  }, [call]);
  return call;
}
