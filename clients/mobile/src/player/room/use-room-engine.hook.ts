import { type RoomTransport, roomTransport, useLiveSession } from '@kromatv/core/react';
import type { RoomSession } from '@kromatv/core';
import { useEffect } from 'react';
import type { RoomEngine } from '#mobile/player/room/engine-room-player';
import { usePlayerRoom } from '#mobile/player/room/player-room';

/** An engine a room can take over. */
export type RoomEngineControls = RoomEngine &
  RoomTransport & { rate: number; setRate: (rate: number) => void };

function inRoom<E extends RoomEngineControls>(engine: E, session: RoomSession): E {
  return {
    ...roomTransport(engine, session, engine.positionSec),
    rate: 1,
    setRate: () => undefined,
  };
}

/** `engine` as the player's controls drive it: in a room, the person's play,
 *  pause, seek and skip are asked of the room and the speed stays normal, and
 *  the room is handed the engine each time the player draws. `engine` itself
 *  outside a room, once it is over, and once the person left it. */
export function useRoomEngine<E extends RoomEngineControls>(engine: E): E {
  const room = usePlayerRoom();
  useEffect(() => {
    room?.player.drive(engine);
  });
  useEffect(() => () => room?.player.drive(null), [room]);
  const live = useLiveSession(room?.session ?? null);
  return live ? inRoom(engine, live) : engine;
}

/** Where the player starting at `startSec` says it resumed: nowhere in a room,
 *  which starts where the others are. */
export function useResumedAt(startSec: number): number | undefined {
  return usePlayerRoom() ? undefined : startSec;
}
