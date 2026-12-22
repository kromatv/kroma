import { apiErrorBody, KromaApiError, type KromaClient } from '@kromatv/client';
import type { SessionResult } from '@kromatv/client/accounts';

/** Whether the server answered and opened no session for an access token: it is
 * dead, or its account wants a PIN. A restart, a proxy's 502 or an offline
 * device says nothing about the token, and is not a refusal. */
export function isTokenRefused(error: unknown): boolean {
  return error instanceof KromaApiError && [401, 403].includes(error.status);
}

/** Whether a request was refused because the device's access token is gone: revoked from
 * another device or expired. No PIN can rescue it; the profile has to be paired again. */
export function isTokenRevoked(error: unknown): boolean {
  return (
    error instanceof KromaApiError &&
    error.status === 401 &&
    apiErrorBody(error).tokenInvalid === true
  );
}

/** Buys a session with `accessToken`. Asked again for the same one before the server
 * answered, it waits for that same answer: a page full of 401s must not trip the
 * server's brute-force guard with an exchange each. */
export function exchangeOnce(client: KromaClient, accessToken: string): Promise<SessionResult> {
  return client.session.sharedTokenExchange(accessToken, () =>
    client.accounts.exchangeToken(accessToken),
  );
}

/** Signs what `client` asks from now on, its media URLs included. */
export function adoptBearer(client: KromaClient | null, opened: SessionResult): void {
  client?.setAuthToken(opened.token);
  client?.session.setSessionMediaTicket(opened.mediaTicket);
}

/** Closes the session on the server and revokes `accessToken`, as far as the
 * server can be reached: the device signs out either way. */
export async function revokeToken(
  client: KromaClient | null,
  accessToken: string | undefined,
): Promise<void> {
  try {
    await client?.accounts.logout(accessToken);
  } catch {}
}

/** Makes the next switch into the account ask for its PIN again, as far as the
 * server can be reached. */
export async function relockToken(client: KromaClient | null, accessToken: string): Promise<void> {
  try {
    await client?.accounts.relock(accessToken);
  } catch {}
}
