import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { useRoomController } from '@kromatv/core/react';
import { useEffect } from 'react';
import { usePlayerRoom } from '#tv/features/playback/room/player-room';
import { type TvController, useTvController } from '#tv/features/playback/use-tv-controller.hook';
import type { TvPip } from '#tv/features/playback/use-tv-pip.hook';

/** The television's controller of `item`, as `useTvController` makes it: in a
 *  room, play, pause and every jump are asked of the room, and the room hears
 *  whether the picture is in the system's window. */
export function useControllerInRoom(
  client: KromaClient,
  item: MediaItem,
  pip: TvPip,
): TvController {
  const room = usePlayerRoom();
  const alone = useTvController(client, item, pip);
  const controller = useRoomController(
    alone.controller,
    room?.session ?? null,
    alone.pb.getPosition,
  );
  const see = room?.see;
  useEffect(() => {
    see?.(pip.active);
  }, [see, pip.active]);
  return { ...alone, controller };
}
