import type { UserId } from '@kromatv/client/accounts';
import type { RoomCallState } from '@kromatv/core';
import { useEffect } from 'react';
import type { HeardCall } from '#app/features/together/room/room-call-context.component';

/** The gain the film plays at while someone else in the room's call talks. */
export const DUCKED = 0.4;

function gainFor(state: RoomCallState, viewer: UserId | null): number {
  return [...state.speaking].some((userId) => userId !== viewer) ? DUCKED : 1;
}

/** Tells `onGain` the gain the film plays at: {@link DUCKED} while anyone but
 * `viewer` is heard in `call`, and 1 when they stop or the call goes, so the
 * volume the person set never moves (PLAY-146). */
export function useFilmDuck(
  call: HeardCall | null,
  viewer: UserId | null,
  onGain: (gain: number) => void,
): void {
  useEffect(() => {
    if (!call) {
      return undefined;
    }
    const heard = () => onGain(gainFor(call.snapshot(), viewer));
    heard();
    const stop = call.subscribe(heard);
    return () => {
      stop();
      onGain(1);
    };
  }, [call, viewer, onGain]);
}
