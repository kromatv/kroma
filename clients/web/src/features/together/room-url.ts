import { enterByLink, type RoomLinkRead, type RoomWatcher, roomWatched } from '@kromatv/core';
import type { UserId } from '@kromatv/client/accounts';
import { type Room, RoomId, RoomKey } from '@kromatv/client/together';
import { redirect } from '@tanstack/react-router';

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

/** Validate the search params of a room's link: `key` lets in someone nobody
 * invited, and drops out when it is not one. */
export function validateLinkSearch(s: Record<string, unknown>): { key?: RoomKey } {
  return { key: RoomKey.safeParse(s.key).data };
}

/** The key the player of `itemId` is drawn under: another title or another
 * room draws a new player. */
export function playerKey(itemId: string, room: Room | null): string {
  return room ? `${itemId}:${room.id}` : itemId;
}

/** Send a room's link to its player, joined first when `viewer` was only invited
 * or the link carries its key. Returns when the room cannot be joined. */
export async function openInvitation(
  together: Parameters<typeof enterByLink>[0],
  link: RoomLinkRead,
  viewer: UserId | null,
): Promise<void> {
  const room = await enterByLink(together, link, viewer);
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
