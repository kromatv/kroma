import { normalizeServerUrl, type SavedServer } from '@kromatv/client/accounts';
import { hostOf } from '#tv/shared/ui';

/** One server the add-profile wizard offers. `savedName` is the name kept from
 * an earlier visit, `fallbackName` what to show until the server names itself. */
export interface ServerEntry {
  url: string;
  savedName: string | null;
  fallbackName: string;
  address: string;
  isNew: boolean;
}

type NamedServer = Pick<SavedServer, 'url' | 'name'>;

function addressOf(url: string): string {
  try {
    const { hostname, port } = new URL(url);
    return port ? `${hostname} · port ${port}` : hostname;
  } catch {
    return url;
  }
}

function entryOf(url: string, saved: NamedServer | undefined): ServerEntry {
  const savedName = saved?.name ?? null;
  return {
    url,
    savedName,
    fallbackName: savedName || (hostOf(url) ?? url),
    address: addressOf(url),
    isNew: !saved,
  };
}

/** The servers found on the network, then the saved ones that were not. */
export function serverEntries(
  discovered: readonly string[],
  saved: readonly NamedServer[],
): ServerEntry[] {
  const nearby = discovered.map((url) => normalizeServerUrl(url));
  const away = saved.filter((server) => !nearby.includes(server.url)).map((server) => server.url);
  return [...nearby, ...away].map((url) =>
    entryOf(
      url,
      saved.find((server) => server.url === url),
    ),
  );
}
