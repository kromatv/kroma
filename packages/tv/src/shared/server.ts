import type { SessionStorage } from '@kromatv/client';
import { createAccountStorage, type SavedServer } from '@kromatv/client/accounts';

const ENV_DEFAULT = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
  ?.VITE_KROMA_SERVER;

/** The saved servers on first launch. Runs the one-time storage migration, then
 * seeds `named`, the build's own server unless given, when nothing is saved. */
export function initialServers(
  storage?: SessionStorage | null,
  named = ENV_DEFAULT,
): SavedServer[] {
  const { migrateStorage, loadServers, saveServer } = createAccountStorage(storage);
  migrateStorage();
  let servers = loadServers();
  if (servers.length === 0 && named) {
    servers = saveServer({ url: named });
  }
  return servers;
}
