import type { KromaClient, SessionStorage } from '@kromatv/client';
import {
  createAccountStorage,
  normalizeServerUrl,
  type SessionResult,
} from '@kromatv/client/accounts';
import { exchangeOnce } from '@kromatv/core';
import { makeClient } from '#tv/shared/device/api-client';

/** The session a television kept, asked for before the app is drawn. */
export interface SessionAhead {
  /** The session of `accessToken` on the server of `client`: the one asked for ahead, which is
   *  given once, or a new one. */
  open: (client: KromaClient, accessToken: string) => Promise<SessionResult>;
}

export const NO_SESSION_AHEAD: SessionAhead = { open: exchangeOnce };

/** Opens the session this television kept before anything is drawn: the server answers while the
 *  first screen is made. `shell` names the app to the server, as `platform` does on `<TvApp>`,
 *  which takes the answer as `sessionAhead`. */
export function openKeptSession(shell: string, storage?: SessionStorage | null): SessionAhead {
  const kept = createAccountStorage(storage).loadSession();
  if (!kept?.serverUrl) {
    return NO_SESSION_AHEAD;
  }
  const { serverUrl, accessToken } = kept;
  const opened = exchangeOnce(makeClient(serverUrl, { shell, storage }), accessToken);
  opened.catch(() => undefined);
  const isKept = (client: KromaClient, asked: string) =>
    asked === accessToken && normalizeServerUrl(client.baseUrl) === normalizeServerUrl(serverUrl);
  let isGiven = false;
  return {
    open: (client, asked) => {
      const isMine = !isGiven && isKept(client, asked);
      isGiven = true;
      return isMine ? opened : exchangeOnce(client, asked);
    },
  };
}
