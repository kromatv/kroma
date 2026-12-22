import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import type { Room, RoomChange } from '@kromatv/client/together';
import type { Schedule } from './timing';
import type { TogetherPlayer } from './together-player';

/** What hears the event socket for a `RoomSession`: `onOpen` on every
 * connect and reconnect, `onEvent` with every frame as it came. */
export interface RoomFrameListener {
  onOpen: () => void;
  onEvent: (frame: unknown) => void;
}

/** Why a room went on without this person here: `nextTitle` once it moved on to
 * a title they may not watch, `elsewhere` once they went on watching on another
 * device. */
export type RoomLeftOut = 'nextTitle' | 'elsewhere';

/** The room as the session last heard it, and the change its frame came with:
 * null when it came from a fetch or from this person's own command. `room`
 * reads `ended` once the server no longer knows it, once this person left, and
 * once the room went on without them here, which `leftOut` says why. */
export interface RoomSessionState {
  room: Room;
  change: RoomChange | null;
  leftOut: RoomLeftOut | null;
}

/** The calls a `RoomSession` makes. */
export interface RoomSessionClient {
  together: Pick<
    KromaClient['together'],
    'room' | 'sit' | 'command' | 'watch' | 'report' | 'leave' | 'react' | 'message'
  >;
  server: Pick<KromaClient['server'], 'time'>;
}

/** `room` is the room as joined or started, and `viewer` the person watching in
 * it. `listen` hears the event socket until the function it returns is called. */
export interface RoomPresenceOptions {
  client: { together: Pick<KromaClient['together'], 'room' | 'leave' | 'react' | 'message'> };
  room: Room;
  viewer: UserId | null;
  listen: (listener: RoomFrameListener) => () => void;
}

/** `now` is a local monotonic clock in ms, by default `performance.now()`. */
export interface RoomSessionOptions extends RoomPresenceOptions {
  client: RoomSessionClient;
  player: TogetherPlayer;
  now?: () => number;
  schedule?: Schedule;
}
