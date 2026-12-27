import { type Room, RoomId, RoomKey } from '@kromatv/client/together';
import { routeParam } from '#mobile/lib/nav';

/** The player of `room`'s title, in that room. */
export function playerInRoom(room: Pick<Room, 'id' | 'itemId'>) {
  return { pathname: '/player/[id]', params: { id: room.itemId, room: room.id } } as const;
}

/** The screen an invitation to `roomId` opens. */
export function roomEntry(roomId: RoomId) {
  return { pathname: '/together/[roomId]', params: { roomId } } as const;
}

/** The room a route param names, or null when it names none. */
export function roomParam(value: string | string[] | undefined): RoomId | null {
  return RoomId.safeParse(routeParam(value)).data ?? null;
}

/** The key a room's link carries in a route param, when it carries one. */
export function keyParam(value: string | string[] | undefined): RoomKey | undefined {
  return RoomKey.safeParse(routeParam(value)).data;
}
