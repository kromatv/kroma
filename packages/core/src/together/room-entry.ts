import { type KromaClient, KromaApiError } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import type { ItemId } from '@kromatv/client/media';
import type { Room, RoomId, RoomKey } from '@kromatv/client/together';

type RoomCalls = Pick<KromaClient['together'], 'room' | 'join'>;

const GONE = 404;

/** Whether `viewer` is one of the people watching in `room`. */
export function isWatching(room: Room, viewer: UserId | null): boolean {
  return room.members.some(({ userId }) => userId === viewer);
}

async function roomOrGone(read: Promise<Room>): Promise<Room | null> {
  try {
    const room = await read;
    return room.phase === 'ended' ? null : room;
  } catch (error: unknown) {
    if (error instanceof KromaApiError && error.status === GONE) {
      return null;
    }
    throw error;
  }
}

/** The room an invitation's link opens for `viewer`: as it is when they
 * already watch in it, joined first when they were only invited, and null
 * when it is over or the server will not let them in. */
export async function enterRoom(
  together: RoomCalls,
  roomId: RoomId,
  viewer: UserId | null,
): Promise<Room | null> {
  const room = await roomOrGone(together.room(roomId));
  if (room === null || isWatching(room, viewer)) {
    return room;
  }
  return roomOrGone(together.join(roomId));
}

/** The room a link names, and the key it carries when someone watching in the
 * room shared it. */
export interface RoomLinkRead {
  roomId: RoomId;
  key?: RoomKey;
}

/** {@link enterRoom} from a link: its key lets in a `viewer` nobody invited. */
export async function enterByLink(
  together: RoomCalls,
  { roomId, key }: RoomLinkRead,
  viewer: UserId | null,
): Promise<Room | null> {
  const room = await enterRoom(together, roomId, viewer);
  return room === null && key ? roomOrGone(together.join(roomId, key)) : room;
}

/** The path of the link that lets whoever holds it into the room, on its server. */
export function roomLinkPath(roomId: RoomId, key: RoomKey): string {
  return `/together/${roomId}?key=${key}`;
}

/** The room `viewer` watches in, on any of their screens, or null when they do
 * not watch in it now. */
export async function roomJoined(
  together: Pick<RoomCalls, 'room'>,
  roomId: RoomId,
  viewer: UserId | null,
): Promise<Room | null> {
  const room = await roomOrGone(together.room(roomId));
  return room && isWatching(room, viewer) ? room : null;
}

/** Who opens `/watch/$itemId?room=` and on what title. */
export interface RoomWatcher {
  itemId: ItemId;
  viewer: UserId | null;
}

/** The room `viewer` watches `itemId` in, or null when they do not watch that
 * title in it now: the invitation's link decides what happens then. */
export async function roomWatched(
  together: Pick<RoomCalls, 'room'>,
  roomId: RoomId,
  { itemId, viewer }: RoomWatcher,
): Promise<Room | null> {
  const room = await roomJoined(together, roomId, viewer);
  return room?.itemId === itemId ? room : null;
}
