import type { SessionStorage } from '@kromatv/client';
import { createAccountStorage, type SavedServer } from '@kromatv/client/accounts';

const ENV_DEFAULT = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
  ?.VITE_KROMA_SERVER;

/** The saved servers on first launch. Runs the one-time storage migration, then
 * seeds the build-time default when nothing is saved (single-server appliance). */
export function initialServers(storage?: SessionStorage | null): SavedServer[] {
  const { migrateStorage, loadServers, saveServer } = createAccountStorage(storage);
  migrateStorage();
  let servers = loadServers();
  if (servers.length === 0 && ENV_DEFAULT) {
    servers = saveServer({ url: ENV_DEFAULT });
  }
  return servers;
}
