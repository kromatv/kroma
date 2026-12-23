import { type RoomStage, useRoomCall } from '@kromatv/app';
import type { ItemId, MediaItem } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { useFilmDuck, useRoomController, useRoomNext } from '@kromatv/core/react';
import { type ComponentProps, useMemo, useState } from 'react';
import {
  heldStartIn,
  useWebRoomSession,
} from '#web/features/playback/room/use-web-room-session.hook';
import {
  useWebController,
  type WebController,
} from '#web/features/playback/controller/use-web-controller.hook';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useViewerId } from '#web/shared/lib/providers/auth';

export interface ViewingOptions {
  item: MovieView;
  next?: MediaItem | null;
  room: Room | null;
  onPlayItem: (id: ItemId) => void;
  onFollowRoom: (room: Room) => void;
}

type Stage = ComponentProps<typeof RoomStage>;

export interface Viewing extends WebController, Pick<Stage, 'call' | 'viewer'> {
  session: RoomSession | null;
  goOn: ReturnType<typeof useRoomNext>;
  /** What a room started from here opens with. */
  offer: Stage['offer'];
}

/** A title watched here, alone or in `room`: the web engine under the room's
 * transport, the voices of the others over the film, and what plays after. */
export function useViewing(options: ViewingOptions): Viewing {
  const { item, next, room, onPlayItem, onFollowRoom } = options;
  const viewer = useViewerId();
  const [held] = useState(() => heldStartIn(room));
  const [filmGain, setFilmGain] = useState(1);
  const web = useWebController(item, held, filmGain);
  const { getPosition } = web.pb;
  const session = useWebRoomSession({
    room,
    viewer,
    pb: web.pb,
    pip: web.controller.pipActive,
  });
  const call = useRoomCall(session, viewer);
  useFilmDuck(call, viewer, setFilmGain);
  const goOn = useRoomNext(session, {
    itemId: item.id,
    next,
    alone: onPlayItem,
    follow: onFollowRoom,
  });
  const controller = useRoomController(web.controller, session, getPosition);
  const offer = useMemo(
    () => ({ item, at: () => getPosition() * 1000, onStarted: onFollowRoom }),
    [item, getPosition, onFollowRoom],
  );
  return { ...web, controller, session, call, viewer, goOn, offer };
}
