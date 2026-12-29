import type { KromaClient } from '@kromatv/client';
import type { User } from '@kromatv/client/accounts';
import { isRefusal } from './refusal';

type Refreshable = Pick<KromaClient, 'session' | 'setAuthToken' | 'setRefreshHandler'> & {
  accounts: Pick<KromaClient['accounts'], 'exchangeToken'>;
};

/** What a session spends to get a bearer: the stored access token, and the PIN
 *  checked on the phone when the profile was opened on what the phone kept. It
 *  is not spent before `after` settles. */
export interface Credential {
  accessToken: string;
  pin?: string;
  after?: Promise<unknown>;
}

interface RefreshHooks {
  onUser(user: User): void;
  onRefused(refusal: unknown): void;
}

async function spend({ accounts }: Refreshable, { accessToken, pin, after }: Credential) {
  await after;
  return accounts.exchangeToken(accessToken, pin);
}

/** Exchanges the stored access token whenever the client has no bearer or its
 * bearer is refused, once for all that wait on it. When the server refuses the
 * access token itself (the profile wants its PIN again, or the token was
 * revoked), `onRefused` ends the session; an unreachable server leaves it open. */
export function armRefresh(client: Refreshable, credential: Credential, hooks: RefreshHooks): void {
  client.setRefreshHandler(async () => {
    try {
      const exchange = () => spend(client, credential);
      const { token, user } = await client.session.sharedTokenExchange(
        credential.accessToken,
        exchange,
      );
      client.setAuthToken(token);
      hooks.onUser(user);
      return token;
    } catch (error) {
      if (isRefusal(error)) {
        hooks.onRefused(error);
      }
      return undefined;
    }
  });
}
