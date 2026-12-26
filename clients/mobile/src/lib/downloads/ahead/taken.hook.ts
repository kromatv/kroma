import { useDeviceStore } from '@kromatv/ui/device-store';
import { useCallback } from 'react';
import { useSession } from '#mobile/lib/session';
import { everyTaken, takenFor } from './taken';

/** Tells whether the phone took a title by itself for the signed-in account. */
export function useIsTaken(): (itemId: string) => boolean {
  const store = useDeviceStore();
  const { serverUrl, user } = useSession();
  const userId = user?.id;
  return useCallback(
    (itemId: string) => {
      const owner = serverUrl && userId ? { serverUrl, userId } : null;
      return takenFor(everyTaken(store), owner).includes(itemId);
    },
    [serverUrl, store, userId],
  );
}
