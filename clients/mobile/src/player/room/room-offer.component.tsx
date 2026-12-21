import { RoomPanelProvider, type RoomStartOffer } from '@kromatv/app';
import type { MediaItem } from '@kromatv/client/media';
import { useRouter } from 'expo-router';
import { type ReactNode, useMemo } from 'react';
import { playerInRoom } from '#mobile/lib/room-routes';
import type { Engine } from '#mobile/player/engine';
import { usePlayerRoom } from '#mobile/player/room/player-room';

/** The player of `item` in `children`, while it plays alone, offers to watch
 *  it together from where its `engine` is, and the room's player takes its
 *  place once the room starts. `children` as they are in a room. */
export function OfferRoom({
  item,
  engine,
  children,
}: Readonly<{ item: MediaItem; engine: Pick<Engine, 'positionSec'>; children: ReactNode }>) {
  const room = usePlayerRoom();
  const router = useRouter();
  const offer = useMemo<RoomStartOffer>(
    () => ({
      item,
      at: () => engine.positionSec() * 1000,
      onStarted: (started) => router.replace(playerInRoom(started)),
    }),
    [item, engine, router],
  );
  if (room) {
    return children;
  }
  return (
    <RoomPanelProvider session={null} offer={offer}>
      {children}
    </RoomPanelProvider>
  );
}
