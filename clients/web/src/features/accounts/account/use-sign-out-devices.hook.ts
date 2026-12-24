import type { SessionId } from '@kromatv/client/accounts';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

type SignedOut = SessionId | 'others';

/** Signs one device out, or every other one, then reads the list again.
 *  `busy` is which it is doing, and `failed` the one that did not work. */
export function useSignOutDevices() {
  const { client, queries } = useWebRuntime();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<SignedOut | null>(null);
  const [failed, setFailed] = useState<SignedOut | null>(null);

  const revoke = (which: SignedOut) =>
    which === 'others'
      ? client.accounts.revokeOtherSessions()
      : client.accounts.revokeSession(which);

  const signOut = async (which: SignedOut) => {
    setBusy(which);
    setFailed(null);
    try {
      await revoke(which);
      await queryClient.invalidateQueries({ queryKey: queries.userQueries.sessions().queryKey });
    } catch {
      setFailed(which);
    } finally {
      setBusy(null);
    }
  };

  return { busy, failed, signOut };
}
