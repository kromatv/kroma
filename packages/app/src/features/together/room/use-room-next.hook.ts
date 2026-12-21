import type { ItemId } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { useEffect, useEffectEvent } from 'react';
import { useLiveRoom } from '#app/features/together/room/use-live-room.hook';

/** A player of `itemId` that may go on to `next`: `alone` plays a title away
 *  from any room, and `follow` opens the player of the title a room moved on
 *  to, in that room. */
export interface RoomNextOptions {
  itemId: ItemId;
  next?: { id: ItemId } | null;
  alone: (itemId: ItemId) => void;
  follow: (room: Room) => void;
}

/** How a player goes on to another title: `playNext` to `next`, undefined
 *  without one, and `playItem` to any; `notNow` turns down the countdown to
 *  `next`; `calledOff` changes with every play, pause, seek, wait or move of the
 *  room, which calls off a countdown under way. */
export interface RoomNext {
  playNext: (() => void) | undefined;
  playItem: (itemId: ItemId) => void;
  notNow: () => void;
  calledOff: string | null;
}

const phaseOf = (room: Room | null) =>
  room && `${room.phase}:${room.anchor.positionMs}:${room.anchor.atServerMs}`;

function useFollow(room: Room | null, { itemId, follow }: RoomNextOptions): void {
  const movedTo = room && room.itemId !== itemId ? room.itemId : null;
  const followRoom = useEffectEvent(() => {
    if (room) {
      follow(room);
    }
  });
  useEffect(() => {
    if (movedTo) {
      followRoom();
    }
  }, [movedTo]);
}

/** How a player of `options.itemId` goes on to another title while `session`
 *  runs it. In the room, a title is played for everyone, through the room, and
 *  every player follows the room to the title it moved on to, whoever moved
 *  it; turning down the countdown pauses the room where it is, which calls
 *  off everyone's. Away from a room, a title is played `alone` and the
 *  countdown is this player's own. */
export function useRoomNext(session: RoomSession | null, options: RoomNextOptions): RoomNext {
  const room = useLiveRoom(session);
  useFollow(room, options);
  const live = room ? session : null;
  const playItem = (itemId: ItemId) => (live ? live.watch(itemId) : options.alone(itemId));
  const { next } = options;
  return {
    playNext: next ? () => playItem(next.id) : undefined,
    playItem,
    notNow: () => live?.pause(),
    calledOff: phaseOf(room),
  };
}
