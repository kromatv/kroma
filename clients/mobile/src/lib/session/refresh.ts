import { apiErrorBody, KromaApiError } from '@kromatv/client';

interface Refreshable<U> {
  accounts: { exchangeToken(accessToken: string): Promise<{ token: string; user: U }> };
  setAuthToken(token?: string): void;
  setRefreshHandler(fn: () => Promise<string | undefined>): void;
}

interface RefreshHooks<U> {
  onUser(user: U): void;
  onRefused(): void;
}

function refusesToken(err: unknown): boolean {
  return (
    err instanceof KromaApiError && (err.status === 401 || apiErrorBody(err).tokenInvalid === true)
  );
}

/** Re-exchanges the stored access token whenever the bearer is refused. When the
 * server refuses the access token itself (the profile wants its PIN again, or
 * the token was revoked), `onRefused` ends the session; an unreachable server
 * leaves it open. */
export function armRefresh<U>(
  client: Refreshable<U>,
  accessToken: string,
  hooks: RefreshHooks<U>,
): void {
  client.setRefreshHandler(async () => {
    try {
      const { token, user } = await client.accounts.exchangeToken(accessToken);
      client.setAuthToken(token);
      hooks.onUser(user);
      return token;
    } catch (err) {
      if (refusesToken(err)) {
        hooks.onRefused();
      }
      return undefined;
    }
  });
}
