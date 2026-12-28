import type { User } from '@kromatv/client/accounts';
import type { QueryClient } from '@kromatv/client/query';
import { FlagsProvider } from '@kromatv/core/react';
import { createContext, type ReactNode, useContext } from 'react';
import type { AuthSession } from './auth-session';
import { useBootRestore } from './boot.hook';
import { useEnterSession } from './enter-session.hook';
import { useLeaveSession } from './leave-session.hook';
import { type OpenSession, useOpenSession } from './open-session.hook';
import { useRequestClient } from './request-client.hook';
import { useServerChoice } from './server-choice.hook';
import {
  type AccountStore,
  sameAccount,
  useAccountStore,
  useRemovedStore,
  useServerStore,
} from './stores';

const Ctx = createContext<AuthSession | null>(null);

export function useSession(): AuthSession {
  const value = useContext(Ctx);
  if (!value) {
    throw new Error('useSession outside SessionProvider');
  }
  return value;
}

/** The signed-in client; screens behind the auth gate can rely on it. */
export function useClient(): QueryClient {
  const { client } = useSession();
  if (!client) {
    throw new Error('useClient before sign-in');
  }
  return client;
}

function updateUser(accounts: AccountStore, { state, refreshUser }: OpenSession, user: User): void {
  const { serverUrl } = state;
  refreshUser(user);
  if (serverUrl) {
    accounts.persist(
      accounts.ref.current.map((a) =>
        sameAccount(a, serverUrl, user.id) ? { ...a, user: { ...a.user, ...user } } : a,
      ),
    );
  }
}

function useAuthSession(): AuthSession {
  const accounts = useAccountStore();
  const removed = useRemovedStore();
  const remembered = { accounts, servers: useServerStore(), removed };
  const { requestClient, ...language } = useRequestClient();
  const open = useOpenSession(remembered, requestClient);
  const waysIn = useEnterSession(open, requestClient);
  const waysOut = useLeaveSession({ remembered, open, requestClient });
  const serverChoice = useServerChoice(remembered, open, requestClient);
  useBootRestore({ ...remembered, ...open, ...waysIn, makeClient: requestClient });
  return {
    ...open.state,
    ...language,
    ...serverChoice,
    ...waysIn,
    ...waysOut,
    accounts: accounts.accounts,
    removed: removed.removed,
    setUser: (user) => updateUser(accounts, open, user),
  };
}

export function SessionProvider({ children }: Readonly<{ children: ReactNode }>) {
  const session = useAuthSession();
  return (
    <Ctx.Provider value={session}>
      <FlagsProvider value={session.user?.flags}>{children}</FlagsProvider>
    </Ctx.Provider>
  );
}
