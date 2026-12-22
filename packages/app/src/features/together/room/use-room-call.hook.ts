import type { UserId } from '@kromatv/client/accounts';
import type { RoomCall, RoomSession } from '@kromatv/core';
import { useRoomCall as useCallOn } from '@kromatv/core/react';
import { useAppPlatform, useSignedInClient } from '#app/shared/platform/app-platform';

/** The call of the room `session` watches in, for `viewer`, with the shell's
 *  own sound, marking only who talks on a shell that plays no voices. Null
 *  without a room. */
export function useRoomCall(session: RoomSession | null, viewer: UserId | null): RoomCall | null {
  const { callMedia = null } = useAppPlatform();
  return useCallOn({ client: useSignedInClient(), session, viewer, media: callMedia });
}
