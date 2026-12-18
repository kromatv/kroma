import { deviceLocale } from '@kromatv/core';
import { useDeviceStore } from '@kromatv/ui/device-store';
// Auth + server session: multiple saved servers, multiple remembered accounts
// (device credentials in SecureStore), one active session. The long-lived
// accessToken is stored and exchanged on demand for a short-lived bearer kept
// in memory; a 401 mid-flight silently re-exchanges.

import type { AuthResult, User } from '@kromatv/client/accounts';
import type { QueryClient } from '@kromatv/client/query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import { makeClient } from '#mobile/lib/device';
import { offlineProfile } from '#mobile/lib/offline/kept-user';
import { forgetOfflinePin } from '#mobile/lib/offline/offline-pin';
import {
  deletePinBehindBiometrics,
  type MobileAccount,
  saveActive,
  setBiometricLockEnabled,
} from '#mobile/lib/storage';
import { useBootRestore } from './boot.hook';
import { findServer } from './find-server';
import { armRefresh } from './refresh';
import type { AuthSession } from './auth-session';
import { entryOf, type SessionEntry } from './session-entry';
import { sameAccount, useAccountStore, useServerStore } from './stores';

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

export function SessionProvider({ children }: Readonly<{ children: ReactNode }>) {
  const storage = useDeviceStore();
  const locale = useRef<string>(deviceLocale(storage));
  const requestLocale = useCallback(() => locale.current, []);
  const setRequestLocale = useCallback((next: string) => {
    locale.current = next;
  }, []);
  const requestClient = useCallback((url: string) => makeClient(url, locale.current), []);
  const [status, setStatus] = useState<AuthSession['status']>('booting');
  const [serverUrl, setServerUrl] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [client, setClient] = useState<QueryClient | null>(null);
  const accounts = useAccountStore();
  const servers = useServerStore();
  const live = useRef<QueryClient | null>(null);

  const returnToGate = useCallback((from: QueryClient) => {
    if (live.current !== from) {
      return;
    }
    live.current = null;
    from.setAuthToken(undefined);
    setClient(null);
    setUser(null);
    setStatus('signedOut');
    void saveActive(null);
  }, []);

  const enterSession = useCallback(
    (entry: SessionEntry) => {
      const { url, user: freshUser } = entry;
      const next = requestClient(url);
      next.setAuthToken(entry.token);
      next.session.setSessionMediaTicket(entry.mediaTicket);
      armRefresh(next, entry, { onUser: setUser, onRefused: () => returnToGate(next) });
      live.current = next;
      setClient(next);
      setServerUrl(url);
      setUser(freshUser);
      setStatus('signedIn');
      const account: MobileAccount = {
        serverUrl: url,
        accessToken: entry.accessToken,
        user: freshUser,
      };
      accounts.persist([
        account,
        ...accounts.ref.current.filter((a) => !sameAccount(a, url, freshUser.id)),
      ]);
      void saveActive({ serverUrl: url, userId: freshUser.id });
      servers.touch(url);
    },
    [accounts, servers, requestClient, returnToGate],
  );

  const enterOffline = useCallback(
    async (account: MobileAccount, pin?: string) => {
      const { serverUrl: url, accessToken } = account;
      enterSession({ url, accessToken, pin, user: await offlineProfile(account) });
    },
    [enterSession],
  );

  const setSignedOut = useCallback(() => setStatus('signedOut'), []);
  useBootRestore({
    accounts,
    servers,
    makeClient: requestClient,
    enterSession,
    enterOffline,
    setServerUrl,
    setSignedOut,
  });

  const connect = useCallback(
    async (url: string) => {
      const found = await findServer(url, requestClient);
      setServerUrl(found.url);
      // `name` is LAN-only: a server reached over the internet answers
      // without one, and `touch` then keeps whatever label we already had.
      servers.touch(found.url, found.name);
    },
    [servers, requestClient],
  );

  const selectServer = useCallback((url: string) => setServerUrl(url), []);

  const adopt = useCallback(
    (url: string, result: AuthResult) => enterSession(entryOf(url, result)),
    [enterSession],
  );
  const login = useCallback(
    async (identifier: string, password: string) => {
      if (!serverUrl) {
        throw new Error('no server');
      }
      adopt(serverUrl, await requestClient(serverUrl).accounts.login(identifier, password));
    },
    [serverUrl, adopt, requestClient],
  );

  const switchAccount = useCallback(
    async (account: MobileAccount, pin?: string) => {
      const probe = requestClient(account.serverUrl);
      const {
        token,
        user: fresh,
        mediaTicket,
      } = await probe.accounts.exchangeToken(account.accessToken, pin);
      const { serverUrl: url, accessToken } = account;
      enterSession({ url, accessToken, token, user: fresh, mediaTicket });
    },
    [enterSession, requestClient],
  );

  const relockAccount = useCallback(
    async (account: MobileAccount) => {
      await requestClient(account.serverUrl).accounts.relock(account.accessToken);
    },
    [requestClient],
  );

  const forgetSecrets = useCallback((url: string, userId: string) => {
    void deletePinBehindBiometrics(url, userId);
    void setBiometricLockEnabled(url, userId, false);
    void forgetOfflinePin({ serverUrl: url, userId });
  }, []);

  const leave = useCallback(
    (forgetActive: boolean) => {
      const current = client;
      const activeUser = user;
      live.current = null;
      const active =
        activeUser && serverUrl
          ? accounts.ref.current.find((a) => sameAccount(a, serverUrl, activeUser.id))
          : undefined;
      setClient(null);
      setUser(null);
      setStatus('signedOut');
      // The events socket must not keep authenticating as the account we left.
      current?.setAuthToken(undefined);
      void saveActive(null);
      if (forgetActive && activeUser && serverUrl) {
        accounts.forget(serverUrl, activeUser.id);
        forgetSecrets(serverUrl, activeUser.id);
        if (current && active) {
          void current.accounts.logout(active.accessToken).catch(() => undefined);
        }
      } else if (current && active) {
        // Back to the profile picker: re-arm the PIN gate on this credential.
        void current.accounts.relock(active.accessToken).catch(() => undefined);
      }
    },
    [client, user, serverUrl, accounts, forgetSecrets],
  );

  const switchProfile = useCallback(() => leave(false), [leave]);
  const signOut = useCallback(() => leave(true), [leave]);

  const forgetAccount = useCallback(
    (account: MobileAccount) => {
      accounts.forget(account.serverUrl, account.user.id);
      forgetSecrets(account.serverUrl, account.user.id);
    },
    [accounts, forgetSecrets],
  );

  const forgetServer = useCallback(
    (url: string) => {
      servers.remove(url);
      accounts.persist(accounts.ref.current.filter((a) => a.serverUrl !== url));
      setServerUrl((current) => (current === url ? null : current));
    },
    [accounts, servers],
  );

  const updateUser = useCallback(
    (u: User) => {
      setUser(u);
      if (!serverUrl) {
        return;
      }
      accounts.persist(
        accounts.ref.current.map((a) => (sameAccount(a, serverUrl, u.id) ? { ...a, user: u } : a)),
      );
    },
    [serverUrl, accounts],
  );

  const renameServer = servers.rename;
  const value = useMemo<AuthSession>(
    () => ({
      setRequestLocale,
      requestLocale,
      status,
      serverUrl,
      client,
      user,
      servers: servers.servers,
      accounts: accounts.accounts,
      connect,
      selectServer,
      renameServer,
      login,
      adopt,
      switchAccount,
      enterOffline,
      relockAccount,
      switchProfile,
      signOut,
      forgetAccount,
      forgetServer,
      setUser: updateUser,
    }),
    [
      status,
      serverUrl,
      client,
      user,
      servers.servers,
      accounts.accounts,
      connect,
      selectServer,
      renameServer,
      login,
      adopt,
      switchAccount,
      enterOffline,
      relockAccount,
      switchProfile,
      signOut,
      forgetAccount,
      forgetServer,
      updateUser,
      setRequestLocale,
      requestLocale,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
