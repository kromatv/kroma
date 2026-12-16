import { AdminHostProvider, type AdminHostValue } from '@kromatv/module-sdk';
import { type ReactNode, useMemo } from 'react';
import { apiBase } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';

/** What a module page in the main shell reads the session through: the
 *  signed-in client and account, with the module's routes at the mount any
 *  account reaches, so the page works for an account that is no admin. */
export function AccountModuleHost({ children }: Readonly<{ children: ReactNode }>) {
  const { client, user } = useAuth();
  const host = useMemo<AdminHostValue>(
    () => ({ client, user, apiBase: apiBase(), moduleMount: 'account' }),
    [client, user],
  );
  return <AdminHostProvider value={host}>{children}</AdminHostProvider>;
}
