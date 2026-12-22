import { normalizeServerUrl, type SavedServer } from '@kromatv/client/accounts';
import { hostOf } from '#tv/shared/ui/util';

/** What a server is called on screen: the name it was saved under, else its
 * host, else whatever was typed. */
export function serverLabel(servers: readonly SavedServer[], url: string | null): string | null {
  if (!url) {
    return null;
  }
  const saved = servers.find((server) => server.url === normalizeServerUrl(url));
  return saved?.name ? saved.name : (hostOf(url) ?? url);
}
