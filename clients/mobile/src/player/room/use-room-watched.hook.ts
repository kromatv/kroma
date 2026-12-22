import { roomWatched } from '@kromatv/core';
import type { ItemId } from '@kromatv/client/media';
import type { Room, RoomId } from '@kromatv/client/together';
import { type UseQueryResult, useQuery } from '@tanstack/react-query';
import { useClient, useSession } from '#mobile/lib/session';

/** The room `roomId` a player of `itemId` opens in, read once per player: null
 *  when the viewer does not watch that title in it now. */
export function useRoomWatched(roomId: RoomId, itemId: ItemId): UseQueryResult<Room | null> {
  const client = useClient();
  const viewer = useSession().user?.id ?? null;
  return useQuery({
    queryKey: ['together', 'watched', roomId, itemId, viewer],
    queryFn: () => roomWatched(client.together, roomId, { itemId, viewer }),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
  });
}
