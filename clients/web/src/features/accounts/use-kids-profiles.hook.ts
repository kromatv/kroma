import type { KidsProfile, StoredSession } from '@kromatv/client/accounts';
import { kidsOnDevice } from '@kromatv/core';
import { useEffect, useState } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';
import { whenAnswered } from '@kromatv/core/react';

interface MemberKids {
  access: string | null;
  profiles: KidsProfile[];
}

const NONE: MemberKids = { access: null, profiles: [] };

/** The Kids profiles this device may open, listed with the access token of a
 * member remembered here (ACCT-126), and that token to open one with. A
 * device that remembers no member lists none. */
export function useKidsProfiles(accounts: readonly StoredSession[]): MemberKids {
  const { client } = useAuth();
  const [found, setFound] = useState<MemberKids>(NONE);
  useEffect(() => {
    const listed = listedByAMember(accounts, (access) => client.accounts.kids.list(access));
    return whenAnswered(listed, setFound);
  }, [client, accounts]);
  return found;
}

async function listedByAMember(
  accounts: readonly StoredSession[],
  list: (access: string) => Promise<KidsProfile[]>,
): Promise<MemberKids> {
  const [server] = await kidsOnDevice(accounts, (_, access) => list(access));
  return server ? { access: server.access, profiles: server.profiles } : NONE;
}
