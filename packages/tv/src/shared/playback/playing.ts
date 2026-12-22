import type { MediaItem } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';

/** What the player screen plays: a title, and the room it plays in when people
 *  watch it together. */
export interface Playing {
  item: MediaItem;
  room?: Room;
}

/** Names the player of `playing`: one key is one player, so another title, or
 *  the same one in a room, or in it once more later on, takes its place. */
export function playingKey({ item, room }: Playing): string {
  return room ? `player:${item.id}:${room.id}:${room.seq}` : `player:${item.id}`;
}
