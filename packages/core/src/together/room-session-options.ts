import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import type { Room } from '@kromatv/client/together';
import type { Schedule } from './timing';
import type { TogetherPlayer } from './together-player';

/** What hears the event socket for a `RoomSession`: `onOpen` on every
 * connect and reconnect, `onEvent` with every frame as it came. */
export interface RoomFrameListener {
  onOpen: () => void;
  onEvent: (frame: unknown) => void;
}

/** The calls a `RoomSession` makes. */
export interface RoomSessionClient {
  together: Pick<
    KromaClient['together'],
    'room' | 'command' | 'watch' | 'report' | 'leave' | 'react' | 'message'
  >;
  server: Pick<KromaClient['server'], 'time'>;
}

/** `room` is the room as joined or started, and `viewer` the person watching in
 * it. `listen` hears the event socket until the function it returns is called.
 * `now` is a local monotonic clock in ms, by default `performance.now()`. */
export interface RoomSessionOptions {
  client: RoomSessionClient;
  room: Room;
  viewer: UserId | null;
  player: TogetherPlayer;
  listen: (listener: RoomFrameListener) => () => void;
  now?: () => number;
  schedule?: Schedule;
}
