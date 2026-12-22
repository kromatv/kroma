import { enterRoom } from '@kromatv/core';
import type { Room, RoomId } from '@kromatv/client/together';
import { type UseQueryResult, useQuery } from '@tanstack/react-query';
import { useClient, useSession } from '#mobile/lib/session';

/** The room an invitation's link to `roomId` opens, joined first when the
 *  viewer was only invited: null once it is over, when the server will not let
 *  them in, and when the link names no room. */
export function useEnteredRoom(roomId: RoomId | null): UseQueryResult<Room | null> {
  const client = useClient();
  const viewer = useSession().user?.id ?? null;
  return useQuery({
    queryKey: ['together', 'entered', roomId, viewer],
    queryFn: () => (roomId ? enterRoom(client.together, roomId, viewer) : null),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
  });
}
