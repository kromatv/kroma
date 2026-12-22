import type { CastNowPlaying } from '@kromatv/client/cast';
import type { MediaItem } from '@kromatv/client/media';

interface PlayedThere extends Pick<CastNowPlaying, 'roomId'> {
  item: Pick<MediaItem, 'id'>;
}

/** The phone's player that goes on with what a television plays: with the
 *  others when it plays in a room, and from `positionMs` when it plays alone. */
export function playerHere({ item, roomId }: PlayedThere, positionMs: number): string {
  return roomId
    ? `/player/${item.id}?room=${roomId}`
    : `/player/${item.id}?start=${Math.round(positionMs / 1000)}`;
}
