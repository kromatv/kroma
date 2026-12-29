import { offlineProfile } from '#mobile/lib/offline/kept-user';
import type { AuthSession } from './auth-session';
import type { OpenSession } from './open-session.hook';
import type { Relocks } from './relocks.hook';
import type { RequestClient } from './request-client.hook';
import { entryOf } from './session-entry';

type WaysIn = Pick<AuthSession, 'adopt' | 'switchAccount' | 'openKept' | 'relockAccount'>;

interface Entering {
  open: OpenSession;
  relocks: Relocks;
  requestClient: RequestClient;
}

/** Every way a person comes in: by a sign-in the screen made, or as a profile
 *  the phone remembers. */
export function useEnterSession({ open, relocks, requestClient }: Entering): WaysIn {
  const adopt: WaysIn['adopt'] = (url, result) => open.enterSession(entryOf(url, result));

  return {
    adopt,
    switchAccount: async ({ serverUrl: url, accessToken }, pin) => {
      await relocks.settled(accessToken);
      const session = await requestClient(url).accounts.exchangeToken(accessToken, pin);
      adopt(url, { ...session, accessToken });
    },
    openKept: async (account, pin) => {
      const { serverUrl: url, accessToken } = account;
      const user = await offlineProfile(account);
      open.enterSession({ url, accessToken, pin, user, after: relocks.settled(accessToken) });
    },
    relockAccount: relocks.relock,
  };
}
