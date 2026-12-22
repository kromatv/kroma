import type { RoomSession } from '@kromatv/core';
import { createContext, use } from 'react';

/** The room a television's player plays in: the session that keeps it in step,
 *  where the title opens, in seconds, and `see`, told whether the picture shows
 *  in the system's picture-in-picture window. */
export interface PlayerRoom {
  session: RoomSession | null;
  startSec: number;
  see: (elsewhere: boolean) => void;
}

/** The room of the player drawn inside it. */
export const PlayerRoomContext = createContext<PlayerRoom | null>(null);

/** The room the player around the caller plays in, or null outside one. */
export function usePlayerRoom(): PlayerRoom | null {
  return use(PlayerRoomContext);
}
