import type { UserId } from '@kromatv/client/accounts';
import { type Room, RoomId } from '@kromatv/client/together';
import { redirect } from '@tanstack/react-router';
import { enterRoom, type RoomWatcher, roomWatched } from '#web/features/together/room-entry';

/** The player's search params. */
export interface RoomSearch {
  room?: RoomId;
}

/** Validate the player's search params: `room` names the room it plays in,
 * and drops out when it is not a room id. */
export function validateRoomSearch(s: Record<string, unknown>): RoomSearch {
  const room = RoomId.safeParse(s.room);
  return room.success ? { room: room.data } : {};
}

/** The key the player of `itemId` is drawn under: another title or another
 * room draws a new player. */
export function playerKey(itemId: string, room: Room | null): string {
  return room ? `${itemId}:${room.id}` : itemId;
}

/** Send an invitation's link to the player of its room, joined first when
 * `viewer` was only invited. Returns when the room cannot be joined. */
export async function openInvitation(
  together: Parameters<typeof enterRoom>[0],
  roomId: RoomId,
  viewer: UserId | null,
): Promise<void> {
  const room = await enterRoom(together, roomId, viewer);
  if (room) {
    throw redirect({
      to: '/watch/$id',
      params: { id: room.itemId },
      search: { room: room.id },
      replace: true,
    });
  }
}

/** The room the player opens in: none without `roomId`, and the invitation's
 * link instead when the viewer does not watch this title in it. */
export async function roomToWatch(
  together: Parameters<typeof roomWatched>[0],
  roomId: RoomId | undefined,
  watcher: RoomWatcher,
): Promise<Room | null> {
  if (roomId === undefined) {
    return null;
  }
  const room = await roomWatched(together, roomId, watcher);
  if (room === null) {
    throw redirect({ to: '/together/$roomId', params: { roomId }, replace: true });
  }
  return room;
}
