import { offlineProfile } from '#mobile/lib/offline/kept-user';
import type { AuthSession } from './auth-session';
import type { OpenSession } from './open-session.hook';
import type { RequestClient } from './request-client.hook';
import { entryOf } from './session-entry';

type WaysIn = Pick<
  AuthSession,
  'login' | 'adopt' | 'switchAccount' | 'enterOffline' | 'relockAccount'
>;

/** Every way a person comes in: by password, by a sign-in made elsewhere, or
 *  as a profile the phone remembers. */
export function useEnterSession(
  { state: { serverUrl }, enterSession }: OpenSession,
  requestClient: RequestClient,
): WaysIn {
  const adopt: WaysIn['adopt'] = (url, result) => enterSession(entryOf(url, result));

  return {
    adopt,
    login: async (identifier, password) => {
      if (!serverUrl) {
        throw new Error('no server');
      }
      adopt(serverUrl, await requestClient(serverUrl).accounts.login(identifier, password));
    },
    switchAccount: async ({ serverUrl: url, accessToken }, pin) => {
      const session = await requestClient(url).accounts.exchangeToken(accessToken, pin);
      adopt(url, { ...session, accessToken });
    },
    enterOffline: async (account, pin) => {
      const { serverUrl: url, accessToken } = account;
      enterSession({ url, accessToken, pin, user: await offlineProfile(account) });
    },
    relockAccount: ({ serverUrl: url, accessToken }) =>
      requestClient(url).accounts.relock(accessToken),
  };
}
