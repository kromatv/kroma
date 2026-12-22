import type { StoredSession, User } from '@kromatv/client/accounts';
import { useCallback } from 'react';
import type { DeviceSession } from './use-remembered-session.hook';

/** Merges a patch into the user it names by `id`, else the one of `session`, and
 * writes it to the device. An answer that comes back once somebody else signed in
 * changes nothing. */
export function useUserPatch(
  { storage, remember }: DeviceSession,
  session: StoredSession | null,
): (patch: Partial<User>) => void {
  const userId = session?.user.id;
  return useCallback(
    (patch) => {
      const active = storage.loadSession();
      const { id = userId } = patch;
      if (active && active.user.id === id) {
        remember({ ...active, user: { ...active.user, ...patch } });
      }
    },
    [storage, remember, userId],
  );
}
