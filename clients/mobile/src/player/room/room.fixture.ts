import { heldRoom, roomServer, roomSocket } from '@kromatv/core/test';
import type { Room } from '@kromatv/client/together';
import { RoomSession } from '@kromatv/core';
import { vi } from 'vitest';
import { EngineRoomPlayer } from '#mobile/player/room/engine-room-player';
import type { PlayerRoom } from '#mobile/player/room/player-room';
import type { RoomEngineControls } from '#mobile/player/room/use-room-engine.hook';

/** A paused engine whose every command is a spy, 30 s into a 100 s title,
 *  its native player 40 s in. */
export function stillEngine(over: Partial<RoomEngineControls> = {}): RoomEngineControls {
  return {
    cur: 30,
    dur: 100,
    ready: true,
    waiting: false,
    playing: false,
    rate: 1,
    togglePlay: vi.fn(),
    seekTo: vi.fn(),
    skip: vi.fn(),
    setRate: vi.fn(),
    positionSec: () => 40,
    player: { playing: false, pause: vi.fn(), playbackRate: 1, preservesPitch: false, volume: 1 },
    ...over,
  };
}

/** A started {@link RoomSession} on `held`, over a server that records every
 *  command, inside the room of a phone player. The test stops it. */
export function playerRoom(held: Room = heldRoom()) {
  const api = roomServer(held);
  const wire = roomSocket();
  const player = new EngineRoomPlayer();
  const session = new RoomSession({
    client: api,
    room: held,
    viewer: null,
    player,
    listen: wire.listen,
  });
  session.start();
  const room: PlayerRoom = { player, session, call: null, see: vi.fn() };
  return { room, session, ...api, ...wire };
}
