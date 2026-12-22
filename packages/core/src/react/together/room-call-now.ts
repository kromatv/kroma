import type { UserId } from '@kromatv/client/accounts';
import type { RoomCall, RoomCallState } from '../../together';
import { createContext, useContext, useSyncExternalStore } from 'react';

/** A room's call as the parts of a player see it: where it stands, and the
 *  person's microphone. */
export type HeardCall = Pick<RoomCall, 'subscribe' | 'snapshot' | 'talk' | 'mute'>;

/** The call of the room a player watches in, for the parts drawn inside it. */
export const RoomCallContext = createContext<HeardCall | null>(null);

const QUIET: RoomCallState = { open: false, mic: 'off', speaking: new Set() };

const unchanging = () => () => undefined;

const quiet = () => QUIET;

/** The call of the room the player around it watches in, and where it stands
 *  now: closed and quiet outside a call. */
export function useCallNow(): { call: HeardCall | null; state: RoomCallState } {
  const call = useContext(RoomCallContext);
  const snapshot = call ? call.snapshot : quiet;
  const state = useSyncExternalStore(call ? call.subscribe : unchanging, snapshot, snapshot);
  return { call, state };
}

/** Whether `userId` is heard in the room's call right now. */
export function useSpeaking(userId: UserId): boolean {
  return useCallNow().state.speaking.has(userId);
}
