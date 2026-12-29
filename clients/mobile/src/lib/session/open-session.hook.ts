import type { User } from '@kromatv/client/accounts';
import type { QueryClient } from '@kromatv/client/query';
import { useRef, useState } from 'react';
import { saveActive } from '#mobile/lib/storage';
import type { AuthSession } from './auth-session';
import { armRefresh } from './refresh';
import { asksForPin, lockBehindPin } from './refusal';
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

function keepUser({ accounts }: Remembered, serverUrl: string, user: User): void {
  accounts.persist(
    accounts.ref.current.map((a) =>
      sameAccount(a, serverUrl, user.id) ? { ...a, user: { ...a.user, ...user } } : a,
    ),
  );
}

function dropRefused({ accounts }: Remembered, entry: SessionEntry, refusal: unknown): User | null {
  if (asksForPin(refusal, entry.pin)) {
    lockBehindPin(accounts, entry);
    return null;
  }
  accounts.forget(entry.url, entry.user.id);
  return entry.user;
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
  const [expired, setExpired] = useState<User | null>(null);
  return {
    state: { status, serverUrl, client, user, expired },
    setServerUrl,
    setExpired,
    refreshUser: (fresh: User) =>
      setUser((shown) => (shown?.id === fresh.id ? { ...shown, ...fresh } : shown)),
    setSignedOut: () => setStatus('signedOut'),
    show: (nextClient: QueryClient | null, nextUser: User | null) => {
      setClient(nextClient);
      setUser(nextUser);
      setStatus(nextClient ? 'signedIn' : 'signedOut');
      setExpired(null);
    },
  };
}

function useLiveSession(remembered: Remembered) {
  const { show, refreshUser, ...session } = useSessionState();
  const live = useRef<QueryClient | null>(null);

  const open = (client: QueryClient, { user, url }: SessionEntry): void => {
    live.current = client;
    show(client, user);
    session.setServerUrl(url);
  };

  const close = (): QueryClient | null => {
    const left = live.current;
    live.current = null;
    left?.setAuthToken(undefined);
    show(null, null);
    void saveActive(null);
    return left;
  };

  const updateUser = (user: User): void => {
    refreshUser(user);
    if (live.current) {
      keepUser(remembered, live.current.baseUrl, user);
    }
  };

  const isOpen = (client: QueryClient) => live.current === client;

  return { ...session, open, close, updateUser, isOpen };
}

/** The one session open on the phone: who is in, on which server. */
export function useOpenSession(remembered: Remembered, requestClient: RequestClient) {
  const { open, isOpen, setExpired, ...session } = useLiveSession(remembered);

  const keepSignedIn = (client: QueryClient, entry: SessionEntry): void => {
    armRefresh(client, entry, {
      onUser: (user) => {
        if (isOpen(client)) {
          session.updateUser(user);
        }
      },
      onRefused: (refusal) => {
        const expired = dropRefused(remembered, entry, refusal);
        if (isOpen(client)) {
          session.close();
          setExpired(expired);
        }
      },
    });
    if (!entry.token) {
      void client.refreshSession();
    }
  };

  const enterSession = (entry: SessionEntry): void => {
    const next = requestClient(entry.url);
    signIn(next, entry);
    open(next, entry);
    remember(remembered, entry);
    keepSignedIn(next, entry);
  };

  return { ...session, enterSession };
}
