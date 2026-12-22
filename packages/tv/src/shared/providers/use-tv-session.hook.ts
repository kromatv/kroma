import type { KromaClient } from '@kromatv/client';
import {
  type AuthResult,
  normalizeServerUrl as norm,
  type StoredSession,
  type User,
  type UserId,
} from '@kromatv/client/accounts';
import { adoptBearer, relockToken, revokeToken } from '@kromatv/core';
import { type DeviceSession, heldOnDevice, useRememberedSession } from '@kromatv/ui';
import { useCallback, useEffect, useMemo } from 'react';
import { signOutClient, useBearer } from '#tv/shared/providers/use-bearer.hook';
import {
  type ProfileOnServer,
  useUnlockedProfiles,
} from '#tv/shared/providers/use-unlocked-profiles.hook';

/** The profile signed in on this television, and what changes it. Unlike a browser,
 * which knows one server, it remembers profiles from several at once. */
export interface TvSession {
  session: StoredSession | null;
  user: User | null;
  accounts: StoredSession[];
  ready: boolean;
  login: (res: AuthResult, serverUrl: string) => void;
  activate: (account: StoredSession) => void;
  switchProfile: () => void;
  forget: (userId: UserId, serverUrl: string | undefined) => void;
  logout: () => Promise<void>;
  updateUser: (patch: Partial<User>) => void;
  isUnlocked: (account: ProfileOnServer) => boolean;
}

export interface TvServer {
  client: KromaClient | null;
  activeServerUrl: string | null;
  setActiveServer: (url: string) => void;
}

interface Held {
  client: KromaClient | null;
  session: StoredSession | null;
  device: DeviceSession;
  drop: () => void;
}

interface SignInTo {
  device: DeviceSession;
  add: (profile: ProfileOnServer) => void;
  heldFor: (accessToken: string | null) => void;
}

function useSignOut({ client, session, device, drop }: Held) {
  return useMemo(
    () => ({
      switchProfile() {
        if (session) {
          void relockToken(client, session.accessToken);
        }
        drop();
      },
      forget(userId: UserId, serverUrl: string | undefined) {
        device.forget(userId, serverUrl);
        device.signOutOf(
          client,
          (current) => current.user.id === userId && norm(current.serverUrl) === norm(serverUrl),
        );
      },
      async logout() {
        await revokeToken(client, session?.accessToken);
        if (session?.serverUrl) {
          device.storage.forgetAccount(session.user.id, session.serverUrl);
        }
        drop();
        device.readAccounts();
      },
    }),
    [client, session, device, drop],
  );
}

function useSignIn(
  { client, setActiveServer }: TvServer,
  { device, add, heldFor }: SignInTo,
): Pick<TvSession, 'login' | 'activate'> {
  return useMemo(() => {
    const enter = (account: StoredSession, serverUrl: string) => {
      const profile = { ...account, serverUrl };
      device.remember(profile);
      add(profile);
      setActiveServer(serverUrl);
    };
    return {
      login(res, serverUrl) {
        const here = client !== null && norm(client.baseUrl) === norm(serverUrl);
        if (here) {
          adoptBearer(client, res);
        }
        heldFor(here ? res.accessToken : null);
        enter({ accessToken: res.accessToken, user: res.user }, norm(serverUrl));
      },
      activate: (account) => enter(account, norm(account.serverUrl)),
    };
  }, [client, setActiveServer, device, add, heldFor]);
}

function useSessionHere({ client, activeServerUrl }: TvServer) {
  const { session: held, accounts, device } = useRememberedSession(heldOnDevice);
  const { add, has, clear } = useUnlockedProfiles(held);
  const foreign =
    client !== null && held !== null && norm(held.serverUrl) !== norm(activeServerUrl);

  const drop = useCallback(() => {
    signOutClient(client);
    clear();
    device.leave();
  }, [client, clear, device]);

  useEffect(() => {
    if (foreign) {
      drop();
    }
  }, [foreign, drop]);

  return { session: foreign ? null : held, accounts, device, drop, add, has };
}

/** The session behind the television's `<AuthProvider>`. A session of another server
 * than `activeServerUrl` is dropped before any screen sees it: a token for server A
 * must never ride a request to server B. */
export function useTvSession(server: TvServer): TvSession {
  const { client } = server;
  const { session, accounts, device, drop, add, has } = useSessionHere(server);
  const { ready, heldFor } = useBearer({ client, session, device, drop });
  const signIn = useSignIn(server, { device, add, heldFor });
  const signOut = useSignOut({ client, session, device, drop });

  const updateUser = useCallback(
    (patch: Partial<User>) => {
      if (session) {
        device.remember({ ...session, user: { ...session.user, ...patch } });
      }
    },
    [session, device],
  );

  const user = session?.user ?? null;
  return useMemo(
    () => ({ session, user, accounts, ready, ...signIn, ...signOut, updateUser, isUnlocked: has }),
    [session, user, accounts, ready, signIn, signOut, updateUser, has],
  );
}
