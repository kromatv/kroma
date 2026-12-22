import type { MediaItem } from '@kromatv/client/media';
import { useLiveRoom } from '@kromatv/core/react';
import type { PlayerController } from '@kromatv/ui';
import { usePlayerRoom } from '#tv/features/playback/room/player-room';
import type { PlayerNext } from '#tv/features/playback/use-player-next.hook';
import { useCastTarget } from '#tv/shared/cast/cast-bridge';

/** The player a phone may drive: its title, its controls, and how it goes on
 *  to the next title. */
export interface DrivenPlayer {
  item: MediaItem;
  controller: PlayerController;
  goOn: Pick<PlayerNext, 'playNext'>;
}

/** Publishes this player to the phones that drive the television, as
 *  `useCastTarget` does, with the room it plays in for as long as the person
 *  is in it. */
export function useCastInRoom({ item, controller, goOn }: DrivenPlayer): void {
  const room = useLiveRoom(usePlayerRoom()?.session ?? null);
  useCastTarget({ item, controller, room: room && { id: room.id, playNext: goOn.playNext } });
}
