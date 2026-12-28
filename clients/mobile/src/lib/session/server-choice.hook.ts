import type { AuthSession } from './auth-session';
import { findServer } from './find-server';
import type { OpenSession, Remembered } from './open-session.hook';
import type { RequestClient } from './request-client.hook';

type ServerChoice = Pick<
  AuthSession,
  'servers' | 'connect' | 'selectServer' | 'renameServer' | 'restoreProfiles'
>;

/** The servers the phone knows, and the one it signs in to. */
export function useServerChoice(
  { servers, removed }: Remembered,
  { setServerUrl }: OpenSession,
  requestClient: RequestClient,
): ServerChoice {
  return {
    servers: servers.servers,
    selectServer: setServerUrl,
    renameServer: servers.rename,
    restoreProfiles: removed.restore,
    connect: async (url) => {
      const found = await findServer(url, requestClient);
      setServerUrl(found.url);
      servers.touch(found.url, found.name);
      removed.restore(found.url);
    },
  };
}
