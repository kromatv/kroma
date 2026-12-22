import { normalizeServerUrl, type StoredSession } from '@kromatv/client/accounts';
import { useServersHealth } from '#tv/shared/health/use-servers-health.hook';
import { useConnection } from '#tv/shared/providers/connection';
import { hostOf } from '#tv/shared/ui';

/** What the picker says of a profile's server. `online` is `undefined` until
 *  the server has been asked. */
export interface PickerServer {
  online: boolean | undefined;
  serverName: string;
}

/** Asks the servers of `accounts` whether they answer, and tells what is known
 *  of the one at an address. */
export function usePickerServers(
  accounts: readonly StoredSession[],
): (serverUrl: string | undefined) => PickerServer {
  const { servers, activeServerName } = useConnection();
  const urls = accounts.map((account) => normalizeServerUrl(account.serverUrl)).filter(Boolean);
  const health = useServersHealth([...new Set(urls)]);
  return (serverUrl) => {
    const url = normalizeServerUrl(serverUrl);
    const saved = servers.find((server) => server.url === url);
    return {
      online: health[url]?.online,
      serverName: saved?.name || hostOf(url) || (activeServerName ?? 'KROMA'),
    };
  };
}
