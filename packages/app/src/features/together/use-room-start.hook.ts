import type { UserId } from '@kromatv/client/accounts';
import type { MediaItem } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';
import { useT } from '@kromatv/ui';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { startRoom } from '#app/features/together/room-start';
import { useAppPlatform, useSignedInClient } from '#app/shared/platform/app-platform';

/** A room started over what a player plays: `at` is the player's moment in
 *  milliseconds, and `onStarted` takes the player into the new room. */
export interface RoomStartFrom {
  at: () => number;
  onStarted: (room: Room) => void;
}

/** The people picked to watch `item` with the viewer, and Start: it opens the
 *  player in the new room, or with `from` starts at the player's moment and
 *  takes that player in, or says it failed and leaves the picks alone. */
export function useRoomStart(item: MediaItem, from?: RoomStartFrom) {
  const t = useT();
  const client = useSignedInClient();
  const { watchInRoom } = useAppPlatform();
  const [invite, setInvite] = useState<readonly UserId[]>([]);
  const started = useMutation({
    mutationFn: () => startRoom(client, item, { invite, at: from?.at }),
    onSuccess: from?.onStarted ?? watchInRoom,
  });
  return {
    invite,
    setInvite,
    start: () => started.mutate(),
    busy: started.isPending,
    failure: started.isError ? t('together.startFailed') : null,
  };
}
