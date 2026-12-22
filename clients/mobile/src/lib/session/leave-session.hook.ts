import { forgetOfflinePin } from '#mobile/lib/offline/offline-pin';
import {
  deletePinBehindBiometrics,
  type MobileAccount,
  setBiometricLockEnabled,
} from '#mobile/lib/storage';
import type { AuthSession } from './auth-session';
import type { OpenSession, Remembered } from './open-session.hook';
import { type AccountStore, sameAccount } from './stores';

type WaysOut = Pick<AuthSession, 'switchProfile' | 'signOut' | 'forgetAccount'>;

const ignoreFailure = () => undefined;

function forgetAccount(accounts: AccountStore, { serverUrl, user }: MobileAccount): void {
  accounts.forget(serverUrl, user.id);
  void deletePinBehindBiometrics(serverUrl, user.id);
  void setBiometricLockEnabled(serverUrl, user.id, false);
  void forgetOfflinePin({ serverUrl, userId: user.id });
}

/** Leaving the open session, for the profile picker or for good, and taking a
 *  profile off the phone. */
export function useLeaveSession(
  { accounts }: Remembered,
  { state: { serverUrl, user }, close }: OpenSession,
): WaysOut {
  const signedIn = () =>
    accounts.ref.current.find((a) => serverUrl && user && sameAccount(a, serverUrl, user.id));

  return {
    switchProfile: () => {
      const account = signedIn();
      const client = close();
      if (client && account) {
        client.accounts.relock(account.accessToken).catch(ignoreFailure);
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
  };
}
