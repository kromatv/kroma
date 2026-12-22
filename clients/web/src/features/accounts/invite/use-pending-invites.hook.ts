import type { Invite } from '@kromatv/client/accounts';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';

/** The invitations nobody has redeemed yet, `null` until the server has listed
 * them once. A later read that fails keeps the last list. */
export function usePendingInvites() {
  const { client } = useAuth();
  const [pending, setPending] = useState<Invite[] | null>(null);
  const refresh = useCallback(() => {
    client.accounts.invites().then(setPending, () => undefined);
  }, [client]);
  useEffect(refresh, [refresh]);
  return { pending, refresh };
}
