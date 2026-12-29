import { type TimeFormatChoice, timeFormatPref } from '@kromatv/core/react';
import { useAuth } from '#tv/shared/providers/auth';
import { useClient } from '#tv/shared/navigation/router';

/** The clock the account reads, and the way to pick another. */
export function useTimeFormatPref(): readonly [
  TimeFormatChoice,
  (choice: TimeFormatChoice) => void,
] {
  const { user, updateUser } = useAuth();
  const client = useClient();
  const { value, choose } = timeFormatPref({
    user,
    updateUser,
    updateAccount: (patch) => client.accounts.update(patch),
  });
  return [value, (choice) => void choose(choice).catch(() => undefined)];
}
