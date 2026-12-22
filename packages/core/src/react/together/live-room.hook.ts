import type { Room } from '@kromatv/client/together';
import type { RoomPresence, RoomSessionState } from '../../together';
import { useSyncExternalStore } from 'react';

const unchanging = () => () => undefined;

const alone = (): RoomSessionState | null => null;

/** The room `session` watches in, as it last heard it, for as long as the
 * person is in it: null without a session, once the room is over, and once
 * the person left it. */
export function useLiveRoom(session: RoomPresence | null): Room | null {
  const subscribe = session ? session.subscribe : unchanging;
  const snapshot = session ? session.snapshot : alone;
  const state = useSyncExternalStore(subscribe, snapshot, snapshot);
  return state && state.room.phase !== 'ended' ? state.room : null;
}

/** `session` for as long as the person is in its room: null without one, once
 *  the room is over, and once the person left it. */
export function useLiveSession<S extends RoomPresence>(session: S | null): S | null {
  return useLiveRoom(session) ? session : null;
}
