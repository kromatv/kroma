import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import type { Room, RoomId } from '@kromatv/client/together';
import { enterRoom } from '@kromatv/core';
import type { Playing } from '#tv/shared/playback/playing';

/** A room, and the title it is on. */
export interface RoomPlaying extends Playing {
  room: Room;
}

/** What the player screen plays to watch in `room`: the title the room is on. */
export async function playingIn(
  client: Pick<KromaClient, 'media'>,
  room: Room,
): Promise<RoomPlaying> {
  return { item: await client.media.item(room.itemId), room };
}

/** Lets `viewer` into the room an invitation names, joining it first when they
 *  were only invited, and answers what its player plays: null once the room is
 *  over, or when the server will not let them in. */
export async function playingOnceIn(
  client: Pick<KromaClient, 'media' | 'together'>,
  roomId: RoomId,
  viewer: UserId | null,
): Promise<Playing | null> {
  const room = await enterRoom(client.together, roomId, viewer);
  return room && playingIn(client, room);
}
