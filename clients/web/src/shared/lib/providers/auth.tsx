import type { AccountAvatar, AuthResult, User } from '@kromatv/client/accounts';
import { FlagsProvider } from '@kromatv/core/react';
import { type AuthSession, useAuthSession } from '@kromatv/ui';
import { useRouter } from '@tanstack/react-router';
import { type ReactNode, useMemo } from 'react';
import { getPasskey } from '#web/shared/lib/accounts/webauthn';
import { forgetLooks } from '#web/shared/lib/look/kept-looks';
import { AuthContext, type AuthValue } from '#web/shared/lib/providers/auth-context';
import { useKromaClient, useWebRuntime } from '#web/shared/lib/providers/web-runtime';

export type { AuthValue } from '#web/shared/lib/providers/auth-context';
export { useAuth, useViewerId } from '#web/shared/lib/providers/auth-context';

type Client = AuthValue['client'];
type SignIn = Pick<AuthValue, 'enter' | 'login' | 'loginPasskey' | 'register' | 'activate'>;
type SignOut = Pick<AuthValue, 'logout' | 'switchProfile' | 'forget'>;

async function dressed(
  { accounts }: Client,
  picture: File | AccountAvatar,
): Promise<Partial<User>> {
  try {
    const { avatarUrl } =
      picture instanceof File
        ? await accounts.uploadAvatar(picture)
        : (await accounts.update({ avatar: picture.id })).user;
    return { avatarUrl };
  } catch {
    return {};
  }
}

async function passkeySession({ accounts }: Client): Promise<AuthResult> {
  const { ceremonyId, options } = await accounts.passkeys.authStart();
  const credential = await getPasskey(options);
  return accounts.passkeys.authFinish({ ceremonyId, credential });
}

function useAskAgain(): () => void {
  const { queryClient } = useWebRuntime();
  const router = useRouter();
  return () => {
    void router.invalidate();
    void queryClient.resetQueries();
  };
}

function useSignIn(client: Client, auth: AuthSession): SignIn {
  const askAgain = useAskAgain();
  return useMemo(() => {
    const enter = (result: AuthResult) => {
      auth.apply(result);
      askAgain();
    };
    return {
      enter,
      login: async (email, password) => enter(await client.accounts.login(email, password)),
      loginPasskey: async () => enter(await passkeySession(client)),
      async register(email, username, password, picture, inviteToken) {
        const result = await client.accounts.register(email, username, password, inviteToken);
        auth.apply(result);
        if (picture) {
          auth.updateUser({ id: result.user.id, ...(await dressed(client, picture)) });
        }
        askAgain();
      },
      async activate(account, pin) {
        const outcome = await auth.activate(account, pin);
        if (outcome.ok) {
          askAgain();
        }
        return outcome;
      },
    };
  }, [client, auth, askAgain]);
}

function useSignOut(auth: AuthSession): SignOut {
  const { queryClient, kept } = useWebRuntime();
  // Every cached per-user entry must go, or it leaks into the next session.
  return {
    async logout() {
      await auth.logout();
      queryClient.clear();
      void kept.sweep();
      void forgetLooks();
    },
    switchProfile() {
      auth.switchProfile();
      queryClient.clear();
    },
    forget(userId) {
      auth.forget(userId);
      void kept.sweep();
      void forgetLooks();
    },
  };
}

/** The browser's session: the one KromaClient of the page, and the ways in and out
 * of an account. */
export function AuthProvider({ children }: Readonly<{ children: ReactNode }>) {
  const client = useKromaClient();
  const { kept } = useWebRuntime();
  const auth = useAuthSession(client, kept.restored);
  const signIn = useSignIn(client, auth);
  const signOut = useSignOut(auth);

  const value = useMemo<AuthValue>(
    () => ({
      client,
      user: auth.user,
      ready: auth.ready,
      accounts: auth.accounts,
      updateUser: auth.updateUser,
      ...signIn,
      ...signOut,
    }),
    [client, auth, signIn, signOut],
  );

  return (
    <AuthContext.Provider value={value}>
      <FlagsProvider value={auth.user?.flags}>{children}</FlagsProvider>
    </AuthContext.Provider>
  );
}
