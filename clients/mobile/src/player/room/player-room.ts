import type { UserId } from '@kromatv/client/accounts';
import type { RoomCall, RoomSession } from '@kromatv/core';
import { useLiveSession } from '@kromatv/core/react';
import { createContext, useContext } from 'react';
import { useSession } from '#mobile/lib/session';
import type { EngineRoomPlayer } from '#mobile/player/room/engine-room-player';

/** The room a phone player plays in: the engine's {@link EngineRoomPlayer},
 *  the session running it, the room's call, and `see`, told whether the
 *  picture shows anywhere but this screen. */
export interface PlayerRoom {
  player: EngineRoomPlayer;
  session: RoomSession | null;
  call: RoomCall | null;
  see: (elsewhere: boolean) => void;
}

/** The room of the player drawn inside it. */
export const PlayerRoomContext = createContext<PlayerRoom | null>(null);

/** The room the player around the caller plays in, or null outside one. */
export function usePlayerRoom(): PlayerRoom | null {
  return useContext(PlayerRoomContext);
}

/** Who watches in the room of the player around the caller: its session, null
 *  outside one, the signed-in viewer, and whether they are a Kids profile. */
export function useRoomViewer(): {
  session: RoomSession | null;
  viewer: UserId | null;
  kids: boolean;
} {
  const room = usePlayerRoom();
  const { user } = useSession();
  return { session: room?.session ?? null, viewer: user?.id ?? null, kids: user?.kids === true };
}

/** Whether the player around the caller plays in a room. */
export function useInRoom(): boolean {
  return useLiveSession(usePlayerRoom()?.session ?? null) !== null;
}
