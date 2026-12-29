import { type TimeFormatPatch, type TimeFormatPref, timeFormatPref } from '@kromatv/core/react';
import { useQueryClient } from '@tanstack/react-query';
import { useClient, useSession } from '#mobile/lib/session';
import { sendPreferences } from '#mobile/lib/unsent-preferences';

/** The clock the account reads and the way to pick another, which stays as
 *  picked on this phone while the server cannot be told. `null` for a server
 *  too old to keep it. */
export function useTimeFormatPref(): TimeFormatPref | null {
  const { user, setUser } = useSession();
  const client = useClient();
  const queryClient = useQueryClient();
  if (user?.timeFormat === undefined) {
    return null;
  }
  return timeFormatPref({
    user,
    updateUser: (patch: TimeFormatPatch) => setUser({ ...user, ...patch }),
    updateAccount: (patch) => sendPreferences(client, queryClient, patch),
  });
}
