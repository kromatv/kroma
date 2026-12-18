import { useMemo } from 'react';
import type { AuthSession } from '#mobile/lib/session/auth-session';
import type { OfflineOwner } from './account-folder';

/** Whether the screens behind the sign-in may draw (`in`), wait for the
 *  session or the kept reads (`wait`), or send the person to sign in. */
export type AppEntry = 'wait' | 'signedOut' | 'in';

/** The entry a session's `status` gives, once the kept reads are back. */
export function appEntry({
  status,
  keptReadsReady,
}: Readonly<{ status: AuthSession['status']; keptReadsReady: boolean }>): AppEntry {
  if (status === 'signedIn') {
    return keptReadsReady ? 'in' : 'wait';
  }
  return status === 'booting' ? 'wait' : 'signedOut';
}

/** The account the phone keeps reads for: the signed-in user on the server
 *  `client` asks, none while nobody is signed in. Stable while both hold. */
export function useOfflineOwner(
  client: Pick<NonNullable<AuthSession['client']>, 'baseUrl'> | null,
  user: Pick<NonNullable<AuthSession['user']>, 'id'> | null,
): OfflineOwner | null {
  const serverUrl = client?.baseUrl ?? null;
  const userId = user?.id ?? null;
  return useMemo(() => (serverUrl && userId ? { serverUrl, userId } : null), [serverUrl, userId]);
}
