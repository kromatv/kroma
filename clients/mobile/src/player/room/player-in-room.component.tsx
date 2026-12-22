import { RoomPanelProvider } from '@kromatv/app';
import { RoomCallContext } from '@kromatv/core/react';
import type { Room } from '@kromatv/client/together';
import type { ReactNode } from 'react';
import { useSession } from '#mobile/lib/session';
import { PlayerRoomContext } from '#mobile/player/room/player-room';
import { useRoomPlayer } from '#mobile/player/room/use-room-player.hook';

/** The player drawn in `children` plays in `room`, for as long as it is
 *  mounted, with the room's call and the room's panel, shut until its pill
 *  opens it. */
export function PlayerInRoom({ room, children }: Readonly<{ room: Room; children: ReactNode }>) {
  const playing = useRoomPlayer(room, useSession().user?.id ?? null);
  return (
    <PlayerRoomContext value={playing}>
      <RoomCallContext value={playing.call}>
        <RoomPanelProvider session={playing.session}>{children}</RoomPanelProvider>
      </RoomCallContext>
    </PlayerRoomContext>
  );
}
