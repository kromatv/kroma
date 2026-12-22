import { type RoomNext, useRoomNext } from '@kromatv/core/react';
import type { ItemId, MediaItem } from '@kromatv/client/media';
import { useRouter } from 'expo-router';
import { playerInRoom } from '#mobile/lib/room-routes';
import { usePlayerRoom } from '#mobile/player/room/player-room';

/** The phone's player of `item`, that may go on to `next`, and `alone`, which
 *  opens the player of a title away from any room. */
export interface PlayerNextOptions {
  item: Pick<MediaItem, 'id'>;
  next?: Pick<MediaItem, 'id'> | null;
  alone: (itemId: ItemId) => void;
}

/** How the phone's player goes on to another title, as `useRoomNext` says: in
 *  the room it plays in, through the room, the player of the title the room
 *  moved on to then taking this one's place. */
export function usePlayerNext({ item, next, alone }: PlayerNextOptions): RoomNext {
  const router = useRouter();
  const room = usePlayerRoom();
  return useRoomNext(room?.session ?? null, {
    itemId: item.id,
    next,
    alone,
    follow: (moved) => router.replace(playerInRoom(moved)),
  });
}
