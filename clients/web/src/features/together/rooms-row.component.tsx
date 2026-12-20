import { LandscapeRail, type LandscapeTile, landscapeWidth, usePageWidth } from '@kromatv/app';
import type { MediaItem } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';
import { useT } from '@kromatv/ui';
import { useQueries } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { type RoomTileParts, roomTile } from '#web/features/together/room-tile';
import { useRoomsHeld } from '#web/features/together/use-rooms-held.hook';
import { useRoomsNow } from '#web/features/together/use-rooms-now.hook';
import { imageUrl } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { SectionHeading } from '#web/shared/ui/page/section-heading.component';

function useTileParts(): RoomTileParts {
  const t = useT();
  const navigate = useNavigate();
  const { artwork } = useWebRuntime().client.media;
  const width = landscapeWidth(usePageWidth());
  return {
    t,
    artOf: (item) => imageUrl(artwork.backdropFor(item, width)),
    open: (roomId) => {
      void navigate({ to: '/together/$roomId', params: { roomId } });
    },
  };
}

function useRoomTiles(rooms: readonly Room[]): LandscapeTile[] {
  const { catalogQueries } = useWebRuntime().queries;
  const parts = useTileParts();
  return useQueries({
    queries: rooms.map((room) => ({
      ...catalogQueries.item(room.itemId),
      select: (item: MediaItem) => roomTile(room, item, parts),
    })),
    combine: (results) => results.flatMap(({ data }) => (data ? [data] : [])),
  });
}

function RoomsNow() {
  const t = useT();
  const tiles = useRoomTiles(useRoomsNow());
  if (tiles.length === 0) {
    return null;
  }
  return (
    <section>
      <SectionHeading title={t('together.now')} />
      <LandscapeRail tiles={tiles} />
    </section>
  );
}

function HeldRooms() {
  return useRoomsHeld() ? <RoomsNow /> : null;
}

/** The *Watching together now* row: one card for each room the viewer is in
 *  or invited to, which opens the room. Nothing for somebody signed out, on a
 *  server that holds no rooms, or while there is no room to show. */
export function RoomsRow() {
  const { user } = useAuth();
  return user ? <HeldRooms /> : null;
}
