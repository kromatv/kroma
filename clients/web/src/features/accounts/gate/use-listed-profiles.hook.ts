import type { AuthConfig, PublicUser } from '@kromatv/client/accounts';
import { useEffect, useState } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';

/** The accounts the server shows to anyone. None on a server that keeps them to
 * itself, or that cannot be asked. */
export function useListedProfiles({
  publicUserList,
}: Pick<AuthConfig, 'publicUserList'>): PublicUser[] {
  const { client } = useAuth();
  const [profiles, setProfiles] = useState<PublicUser[]>([]);
  useEffect(() => {
    if (!publicUserList) {
      return undefined;
    }
    let cancelled = false;
    client.accounts.users().then(
      (users) => {
        if (!cancelled) {
          setProfiles(users);
        }
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [client, publicUserList]);
  return profiles;
}
