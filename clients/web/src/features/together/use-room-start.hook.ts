import type { UserId } from '@kromatv/client/accounts';
import type { MediaItem } from '@kromatv/client/media';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { startRoom } from '#web/features/together/room-start';
import { useKromaClient } from '#web/shared/lib/providers/web-runtime';

/** The people picked to watch `item` with the viewer, and Start: it opens the
 *  player in the new room, or says it failed and leaves the picks alone. */
export function useRoomStart(item: MediaItem) {
  const client = useKromaClient();
  const navigate = useNavigate();
  const [invite, setInvite] = useState<readonly UserId[]>([]);
  const started = useMutation({
    mutationFn: () => startRoom(client, item, invite),
    onSuccess: (room) =>
      navigate({ to: '/watch/$id', params: { id: room.itemId }, search: { room: room.id } }),
  });
  return {
    invite,
    setInvite,
    start: () => started.mutate(),
    busy: started.isPending,
    failed: started.isError,
  };
}
