import type { UserId } from '@kromatv/client/accounts';
import { type RoomPresence, roomJoined } from '@kromatv/core';
import { RoomCallContext, useRoomPresence } from '@kromatv/core/react';
import { useCast } from '@kromatv/ui';
import { useQuery } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext } from 'react';
import { useRoomCall } from '#app/features/together/room/use-room-call.hook';
import { useSignedInClient } from '#app/shared/platform/app-platform';

const RemoteRoomContext = createContext<RoomPresence | null>(null);

function useSteeredRoom(viewer: UserId | null): RoomPresence | null {
  const client = useSignedInClient();
  const roomId = useCast().active?.nowPlaying?.roomId ?? null;
  const { data: room = null } = useQuery({
    queryKey: ['together', 'joined', roomId, viewer],
    queryFn: () => (roomId ? roomJoined(client.together, roomId, viewer) : null),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
  return useRoomPresence({ client, room, viewer });
}

/** Keeps `viewer` in the room the television this device steers plays in, for
 *  every remote drawn in `children`: what is said there is heard for as long as
 *  the television plays, whichever screen of the app is open (PLAY-138). They
 *  talk there too. The voices play here only while they do (PLAY-166), or all
 *  along beside a television that cannot play them (PLAY-167). */
export function RemoteRoomProvider({
  viewer,
  children,
}: Readonly<{ viewer: UserId | null; children: ReactNode }>) {
  const room = useSteeredRoom(viewer);
  const voiced = useCast().active?.nowPlaying?.voices === true;
  const call = useRoomCall(room, viewer, { beside: voiced ? 'voiced' : 'mute' });
  return (
    <RemoteRoomContext value={room}>
      <RoomCallContext value={call}>{children}</RoomCallContext>
    </RemoteRoomContext>
  );
}

/** The room the television this device steers plays in, or null when it plays
 *  alone and when this device steers none. */
export function useRemoteRoom(): RoomPresence | null {
  return useContext(RemoteRoomContext);
}
