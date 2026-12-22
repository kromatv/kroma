import { isTokenRevoked } from '@kromatv/core';
import { makeClient } from '#tv/shared/device/api-client';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnectionMaybe } from '#tv/shared/providers/connection';
import { type TvRoutes, useNav } from '#tv/shared/navigation/router';

/** Signs in to a remembered profile with its PIN, against the account's own
 * server, and goes on to `next` or home. A profile revoked meanwhile is
 * forgotten and paired again; any other refusal is thrown. */
export function usePinUnlock({ account, next }: TvRoutes['pin']) {
  const nav = useNav();
  const { activate, forget } = useAuth();
  const shell = useConnectionMaybe()?.platform;
  const { serverUrl, accessToken, user } = account;

  const pairAgain = (cause: unknown) => {
    if (!isTokenRevoked(cause)) {
      throw cause;
    }
    forget(user.id, serverUrl);
    nav.replace('addProfile');
    return null;
  };

  return async (pin: string): Promise<undefined> => {
    if (!serverUrl) {
      return;
    }
    const client = makeClient(serverUrl, { shell });
    const session = await client.accounts.exchangeToken(accessToken, pin).catch(pairAgain);
    if (!session) {
      return;
    }
    client.setAuthToken(session.token);
    await client.accounts.verifyPin(pin);
    activate(account);
    nav.replace(next ?? 'home');
  };
}
