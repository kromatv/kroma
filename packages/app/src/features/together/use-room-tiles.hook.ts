import type { MediaItem } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';
import { useT } from '@kromatv/ui';
import { useQueries } from '@tanstack/react-query';
import { type RoomTileParts, roomTile } from '#app/features/together/room-tile';
import { type LandscapeTile, landscapeWidth } from '#app/shared/layout/landscape-tile';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import { useAppPlatform, useSignedInClient } from '#app/shared/platform/app-platform';

function useTileParts(): RoomTileParts {
  const t = useT();
  const { imageUrl, openRoom } = useAppPlatform();
  const { artwork } = useSignedInClient().media;
  const width = landscapeWidth(usePageWidth());
  return {
    t,
    artOf: (item) => {
      const backdrop = artwork.backdropFor(item, width);
      return backdrop ? imageUrl(backdrop) : null;
    },
    open: openRoom,
  };
}

/** The landscape tile of each of `rooms` whose title could be read, in their
 *  order, which opens its room. */
export function useRoomTiles(rooms: readonly Room[]): LandscapeTile[] {
  const client = useSignedInClient();
  const parts = useTileParts();
  return useQueries({
    queries: rooms.map((room) => ({
      ...client.query.media.item(room.itemId),
      select: (item: MediaItem) => roomTile(room, item, parts),
    })),
    combine: (results) => results.flatMap(({ data }) => (data ? [data] : [])),
  });
}
