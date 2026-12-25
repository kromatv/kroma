import type { AuthConfig, PublicUser } from '@kromatv/client/accounts';
import { useEffect, useState } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';
import { whenAnswered } from '@kromatv/core/react';

/** The accounts the server shows to anyone. None on a server that keeps them to
 * itself, or that cannot be asked. */
export function useListedProfiles({
  publicUserList,
}: Pick<AuthConfig, 'publicUserList'>): PublicUser[] {
  const { client } = useAuth();
  const [profiles, setProfiles] = useState<PublicUser[]>([]);
  useEffect(
    () => (publicUserList ? whenAnswered(client.accounts.users(), setProfiles) : undefined),
    [client, publicUserList],
  );
  return profiles;
}
