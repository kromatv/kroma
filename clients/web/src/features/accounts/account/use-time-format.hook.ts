import { type TimeFormatPref, timeFormatPref } from '@kromatv/core/react';
import { useAuth } from '#web/shared/lib/providers/auth';

/** The clock the signed-in account reads, and the way to pick another. */
export function useTimeFormatPref(): TimeFormatPref {
  const { user, updateUser, client } = useAuth();
  return timeFormatPref({
    user,
    updateUser,
    updateAccount: (patch) => client.accounts.update(patch),
  });
}
