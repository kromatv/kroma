import { enterByLink } from '@kromatv/core';
import type { Room, RoomId, RoomKey } from '@kromatv/client/together';
import { type UseQueryResult, useQuery } from '@tanstack/react-query';
import { useClient, useSession } from '#mobile/lib/session';

/** The room a link to `roomId` opens, joined first when the viewer was only
 *  invited or the link carries its `key`: null once it is over, when the server will not let
 *  them in, and when the link names no room. */
export function useEnteredRoom(roomId: RoomId | null, key?: RoomKey): UseQueryResult<Room | null> {
  const client = useClient();
  const viewer = useSession().user?.id ?? null;
  return useQuery({
    queryKey: ['together', 'entered', roomId, key, viewer],
    queryFn: () => (roomId ? enterByLink(client.together, { roomId, key }, viewer) : null),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
  });
}
