import type { Room } from '@kromatv/client/together';
import type { ReactNode } from 'react';
import { PlayerRoomContext } from '#mobile/player/room/player-room';
import { useRoomPlayer } from '#mobile/player/room/use-room-player.hook';

/** The player drawn in `children` plays in `room`, for as long as it is mounted. */
export function PlayerInRoom({ room, children }: Readonly<{ room: Room; children: ReactNode }>) {
  const playing = useRoomPlayer(room);
  return <PlayerRoomContext value={playing}>{children}</PlayerRoomContext>;
}
