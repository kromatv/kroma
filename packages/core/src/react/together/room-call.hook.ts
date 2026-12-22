import type { UserId } from '@kromatv/client/accounts';
import { useEffect, useMemo } from 'react';
import { type CallMedia, RoomCall, type RoomCallClient, type RoomSession } from '../../together';
import { useLiveSession } from './live-room.hook';

/** A call opening in the room `session` watches in, for `viewer`, on the
 *  server `client` is signed in to, with the shell's sound in `media`. */
export interface CallOpening {
  client: RoomCallClient;
  session: RoomSession | null;
  viewer: UserId | null;
  media: CallMedia | null;
}

/** The call of a room, on a shell that can talk or listen there. It hears the
 * same event socket as the session, starts once the person is in the room, and
 * stops when the player closes, the room ends or the person leaves it, which
 * turns their microphone off (PLAY-161). Null without a room or without the
 * shell's sound. */
export function useRoomCall({ client, session, viewer, media }: CallOpening): RoomCall | null {
  const live = useLiveSession(session);
  const call = useMemo(() => {
    if (!live || !media) {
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
