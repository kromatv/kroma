import type { DeviceId, KromaClient } from '@kromatv/client';
import type { CastCommand } from '@kromatv/client/cast';
import type { WakeReach } from '@kromatv/core';
import { useCallback } from 'react';
import { castFailureOf } from './cast-failure';
import { type CastHeld, lettingGo } from './use-cast-held.hook';
import type { CastRemote } from './cast-remote.hook';
import { useCastWake } from './cast-wake.hook';

type Play = Extract<CastCommand, { type: 'play' }>;

interface BringBackOptions {
  client: KromaClient | null;
  held: CastHeld;
  reach: WakeReach;
  remote: CastRemote;
}

function useGivingUp({ set }: CastHeld) {
  return useCallback(
    (receiverId: DeviceId) => {
      set.activeId(lettingGo(receiverId));
      set.error('cast.failed');
    },
    [set],
  );
}

/** Bring a television that is off back, take the remote once it is on, and give
 * the selection up if it never comes. `bringBack` answers the failure, or null. */
export function useBringBack({ client, held, reach, remote }: BringBackOptions) {
  const { receivers, set } = held;
  const onGaveUp = useGivingUp(held);
  const { waking, needsPower, wake } = useCastWake({
    client,
    receivers,
    reach,
    onArrived: remote.take,
    onGaveUp,
  });

  const bringBack = useCallback(
    async (receiverId: DeviceId, play?: Play) => {
      try {
        await wake(receiverId, play);
        set.activeId(receiverId);
        set.error(null);
        return null;
      } catch (error) {
        const failure = castFailureOf(error);
        set.error(failure);
        return failure;
      }
    },
    [wake, set],
  );

  return { waking, needsPower, bringBack };
}
