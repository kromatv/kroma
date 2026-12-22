import type { KromaClient } from '@kromatv/client';
import type {
  AuthResult,
  SessionResult,
  StoredSession,
  User,
  UserId,
} from '@kromatv/client/accounts';
import { adoptBearer, relockToken, revokeToken } from '@kromatv/core';
import { useCallback, useMemo } from 'react';
import { type ActivateResult, activationFailure, UNREACHABLE } from './activation';
import { type DeviceSession, useRememberedSession } from './use-remembered-session.hook';
import { leaveSession, useResumedSession } from './use-resumed-session.hook';

export interface AuthSession {
  /** The active account (access token + user), or null when signed out. */
  session: StoredSession | null;
  /** The signed-in user (null when signed out). */
  user: User | null;
  /** Accounts remembered on this device switchable via {@link activate}. */
  accounts: StoredSession[];
  /** True once storage hydration + the boot token exchange have run. */
  ready: boolean;
  /** Persist a login/register result (access token + first session) and sign in. */
  apply: (res: AuthResult) => void;
  /** Switch into a remembered account by exchanging its access token for a
   * session. Pass `pin` for a PIN-locked profile (required on switch-in). */
  activate: (s: StoredSession, pin?: string) => Promise<ActivateResult>;
  /** Back to the picker WITHOUT forgetting the account: drop the in-memory
   * session and re-lock the access token so the next switch-in re-prompts. */
  switchProfile: () => void;
  /** Forget a remembered account on this device (revokes it when it's active). */
  forget: (userId: UserId) => void;
  /** Fully sign out of the current account (revoke tokens + forget this device). */
  logout: () => Promise<void>;
  /** Merge a patch into the active user, persisting it to the stored session. */
  updateUser: (patch: Partial<User>) => void;
}

type SignIn = Pick<AuthSession, 'apply' | 'activate'>;
type SignOut = Pick<AuthSession, 'switchProfile' | 'forget' | 'logout'>;

function useSignIn(
  client: KromaClient | null,
  adopt: (account: StoredSession, opened: SessionResult) => void,
): SignIn {
  return useMemo(
    () => ({
      apply: (res) => adopt({ accessToken: res.accessToken, user: res.user }, res),
      async activate(account, pin) {
        if (!client) {
          return UNREACHABLE;
        }
        try {
          adopt(account, await client.accounts.exchangeToken(account.accessToken, pin));
          return { ok: true };
        } catch (error) {
          return activationFailure(error, account);
        }
      },
    }),
    [client, adopt],
  );
}

function useSignOut(client: KromaClient | null, device: DeviceSession): SignOut {
  const { loadSession } = device.storage;
  return useMemo(
    () => ({
      switchProfile() {
        const active = loadSession();
        if (active) {
          void relockToken(client, active.accessToken);
        }
        leaveSession(client, device);
      },
      forget(userId) {
        const active = loadSession();
        if (active?.user.id === userId) {
          void revokeToken(client, active.accessToken);
        }
        device.forget(userId);
        device.signOutOf(client, ({ user }) => user.id === userId);
      },
      async logout() {
        const active = loadSession();
        await revokeToken(client, active?.accessToken);
        if (active) {
          device.forget(active.user.id);
        }
        leaveSession(client, device);
      },
    }),
    [client, device, loadSession],
  );
}

/** The per-user session behind a client's `<AuthProvider>`, on one server. The device
 * holds only a long-lived access token per remembered account, never a bearer: the
 * session token it buys stays in memory. */
export function useAuthSession(client: KromaClient | null): AuthSession {
  const { session, accounts, device } = useRememberedSession();

  const adopt = useCallback(
    (account: StoredSession, opened: SessionResult) => {
      adoptBearer(client, opened);
      device.remember({ ...account, user: opened.user });
    },
    [client, device],
  );
  const ready = useResumedSession({ client, device, adopt });
  const signIn = useSignIn(client, adopt);
  const signOut = useSignOut(client, device);

  const updateUser = useCallback(
    (patch: Partial<User>) =>
      device.setSession((current) => {
        if (!current) {
          return current;
        }
        const next = { ...current, user: { ...current.user, ...patch } };
        device.storage.saveSession(next);
        return next;
      }),
    [device],
  );

  return useMemo<AuthSession>(
    () => ({
      session,
      user: session?.user ?? null,
      accounts,
      ready,
      ...signIn,
      ...signOut,
      updateUser,
    }),
    [session, accounts, ready, signIn, signOut, updateUser],
  );
}
