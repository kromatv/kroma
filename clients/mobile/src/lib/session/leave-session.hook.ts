import { forgetOfflinePin } from '#mobile/lib/offline/offline-pin';
import {
  deletePinBehindBiometrics,
  type MobileAccount,
  type ProfilePointer,
  setBiometricLockEnabled,
} from '#mobile/lib/storage';
import type { AuthSession } from './auth-session';
import type { OpenSession, Remembered } from './open-session.hook';
import type { Relocks } from './relocks.hook';
import type { RequestClient } from './request-client.hook';
import { type AccountStore, sameAccount } from './stores';

type WaysOut = Pick<
  AuthSession,
  'switchProfile' | 'signOut' | 'forgetAccount' | 'removeProfile' | 'forgetServer'
>;

const ignoreFailure = () => undefined;

function forgetAccount(accounts: AccountStore, { serverUrl, user }: MobileAccount): void {
  accounts.forget(serverUrl, user.id);
  void deletePinBehindBiometrics(serverUrl, user.id);
  void setBiometricLockEnabled(serverUrl, user.id, false);
  void forgetOfflinePin({ serverUrl, userId: user.id });
}

interface Leaving {
  remembered: Remembered;
  open: OpenSession;
  relocks: Relocks;
  requestClient: RequestClient;
}

function signOutOf({ remembered, requestClient }: Leaving, account: MobileAccount): void {
  forgetAccount(remembered.accounts, account);
  requestClient(account.serverUrl).accounts.logout(account.accessToken).catch(ignoreFailure);
}

function removeProfile(leaving: Leaving, profile: ProfilePointer): void {
  const { accounts, removed } = leaving.remembered;
  const { serverUrl, userId } = profile;
  const account = accounts.ref.current.find((a) => sameAccount(a, serverUrl, userId));
  if (account) {
    signOutOf(leaving, account);
  }
  removed.add(profile);
}

function forgetServer(leaving: Leaving, url: string): void {
  const { open } = leaving;
  const { accounts, servers } = leaving.remembered;
  for (const account of accounts.ref.current.filter((a) => a.serverUrl === url)) {
    signOutOf(leaving, account);
  }
  servers.forget(url);
  if (open.state.serverUrl === url) {
    open.close();
    open.setServerUrl(servers.ref.current[0]?.url ?? null);
  }
}

/** Leaving the open session, for the profile picker or for good, and taking a
 *  profile or a whole server off the phone. */
export function useLeaveSession(leaving: Leaving): WaysOut {
  const { accounts } = leaving.remembered;
  const { state, close } = leaving.open;
  const { serverUrl, user } = state;
  const signedIn = () =>
    accounts.ref.current.find((a) => serverUrl && user && sameAccount(a, serverUrl, user.id));

  return {
    switchProfile: () => {
      const account = signedIn();
      close();
      if (account) {
        leaving.relocks.relock(account).catch(ignoreFailure);
      }
    },
    signOut: () => {
      const account = signedIn();
      const client = close();
      if (client && account) {
        forgetAccount(accounts, account);
        client.accounts.logout(account.accessToken).catch(ignoreFailure);
      }
    },
    forgetAccount: (account) => forgetAccount(accounts, account),
    removeProfile: (profile) => removeProfile(leaving, profile),
    forgetServer: (url) => forgetServer(leaving, url),
  };
}
