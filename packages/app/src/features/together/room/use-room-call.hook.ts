import type { UserId } from '@kromatv/client/accounts';
import { RoomCall, type RoomSession } from '@kromatv/core';
import { useEffect, useMemo } from 'react';
import { useLiveSession } from '#app/features/together/room/use-room-session.hook';
import { useAppPlatform, useSignedInClient } from '#app/shared/platform/app-platform';

/** The call of the room `session` watches in, for `viewer`, on a shell that can
 * talk and listen there. It hears the same event socket as the session, starts
 * once the person is in the room, and stops when the player closes, the room
 * ends or the person leaves it, which turns their microphone off (PLAY-161).
 * Null without a room or without the shell's sound. */
export function useRoomCall(session: RoomSession | null, viewer: UserId | null): RoomCall | null {
  const { callMedia } = useAppPlatform();
  const client = useSignedInClient();
  const live = useLiveSession(session);
  const call = useMemo(() => {
    if (!live || !callMedia) {
      return null;
    }
    return new RoomCall({ client, session: live, viewer, media: callMedia, listen: live.listen });
  }, [live, callMedia, client, viewer]);
  useEffect(() => {
    call?.start();
    return () => call?.stop();
  }, [call]);
  return call;
}
