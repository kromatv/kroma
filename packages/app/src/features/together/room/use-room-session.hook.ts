import type { RoomSession } from '@kromatv/core';
import { type RoomOpening, useRoomSession as useSessionOn } from '@kromatv/core/react';
import { useSignedInClient } from '#app/shared/platform/app-platform';

/** Runs the {@link RoomSession} of a player opening in a room, on the server
 *  the app is signed in to. Null without a room. */
export function useRoomSession(opening: Omit<RoomOpening, 'client'>): RoomSession | null {
  return useSessionOn({ ...opening, client: useSignedInClient() });
}
