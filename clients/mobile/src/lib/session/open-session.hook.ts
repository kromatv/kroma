import type { User } from '@kromatv/client/accounts';
import type { QueryClient } from '@kromatv/client/query';
import { useRef, useState } from 'react';
import { saveActive } from '#mobile/lib/storage';
import type { AuthSession } from './auth-session';
import { armRefresh } from './refresh';
import type { RequestClient } from './request-client.hook';
import type { SessionEntry } from './session-entry';
import { type AccountStore, type RemovedStore, type ServerStore, sameAccount } from './stores';

/** What the phone remembers between sessions. */
export interface Remembered {
  accounts: AccountStore;
  servers: ServerStore;
  removed: RemovedStore;
}

export type OpenSession = ReturnType<typeof useOpenSession>;

function remember({ accounts, servers }: Remembered, entry: SessionEntry): void {
  const { url: serverUrl, accessToken, user } = entry;
  const others = accounts.ref.current.filter((a) => !sameAccount(a, serverUrl, user.id));
  accounts.persist([{ serverUrl, accessToken, user }, ...others]);
  void saveActive({ serverUrl, userId: user.id });
  servers.touch(serverUrl);
}

function signIn(client: QueryClient, { token, mediaTicket }: SessionEntry): void {
  client.setAuthToken(token);
  client.session.setSessionMediaTicket(mediaTicket);
}

function useSessionState() {
  const [status, setStatus] = useState<AuthSession['status']>('booting');
  const [serverUrl, setServerUrl] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [client, setClient] = useState<QueryClient | null>(null);
  return {
    state: { status, serverUrl, client, user },
    setServerUrl,
    refreshUser: (fresh: User) =>
      setUser((shown) => (shown?.id === fresh.id ? { ...shown, ...fresh } : shown)),
    setSignedOut: () => setStatus('signedOut'),
    show: (nextClient: QueryClient | null, nextUser: User | null) => {
      setClient(nextClient);
      setUser(nextUser);
      setStatus(nextClient ? 'signedIn' : 'signedOut');
    },
  };
}

/** The one session open on the phone: who is in, on which server. */
export function useOpenSession(remembered: Remembered, requestClient: RequestClient) {
  const { show, ...session } = useSessionState();
  const live = useRef<QueryClient | null>(null);

  const close = (): QueryClient | null => {
    const left = live.current;
    live.current = null;
    left?.setAuthToken(undefined);
    show(null, null);
    void saveActive(null);
    return left;
  };

  const enterSession = (entry: SessionEntry): void => {
    const next = requestClient(entry.url);
    signIn(next, entry);
    armRefresh(next, entry, {
      onUser: session.refreshUser,
      onRefused: () => {
        if (live.current === next) {
          close();
        }
      },
    });
    live.current = next;
    show(next, entry.user);
    session.setServerUrl(entry.url);
    remember(remembered, entry);
  };

  return { ...session, enterSession, close };
}
