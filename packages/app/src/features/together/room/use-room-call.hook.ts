import type { UserId } from '@kromatv/client/accounts';
import type { RoomCall, RoomPresence } from '@kromatv/core';
import { type CallOpening, useRoomCall as useCallOn } from '@kromatv/core/react';
import { useAppPlatform, useSignedInClient } from '#app/shared/platform/app-platform';

/** The call of the room `session` watches in, for `viewer`, with the shell's
 *  own sound, marking only who talks on a shell that plays no voices. Null
 *  without a room. `beside` is the screen the person watches on, for a device
 *  they hold beside it. */
export function useRoomCall(
  session: RoomPresence | null,
  viewer: UserId | null,
  { beside }: Pick<CallOpening, 'beside'> = {},
): RoomCall | null {
  const { callMedia = null } = useAppPlatform();
  return useCallOn({ client: useSignedInClient(), session, viewer, media: callMedia, beside });
}
