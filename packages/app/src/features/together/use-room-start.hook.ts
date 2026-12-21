import type { UserId } from '@kromatv/client/accounts';
import type { MediaItem } from '@kromatv/client/media';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { startRoom } from '#app/features/together/room-start';
import { useAppPlatform, useSignedInClient } from '#app/shared/platform/app-platform';

/** The people picked to watch `item` with the viewer, and Start: it opens the
 *  player in the new room, or says it failed and leaves the picks alone. */
export function useRoomStart(item: MediaItem) {
  const client = useSignedInClient();
  const { watchInRoom } = useAppPlatform();
  const [invite, setInvite] = useState<readonly UserId[]>([]);
  const started = useMutation({
    mutationFn: () => startRoom(client, item, invite),
    onSuccess: watchInRoom,
  });
  return {
    invite,
    setInvite,
    start: () => started.mutate(),
    busy: started.isPending,
    failed: started.isError,
  };
}
