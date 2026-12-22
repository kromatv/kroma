import { readRaw, writeRaw } from '../../core/session';
import { normalizeServerUrl } from './server-url';
import { hasSavedServers, writeServer } from './saved-servers';
import {
  type Backend,
  readAccounts,
  readSession,
  type StoredSession,
  writeAccounts,
  writeSession,
} from './stored-session';

const LEGACY_SERVER_KEY = 'kroma.serverUrl';

function isUnscoped({ serverUrl }: StoredSession): boolean {
  return !serverUrl;
}

function scopedTo(serverUrl: string): (session: StoredSession) => StoredSession {
  return (session) => (isUnscoped(session) ? { ...session, serverUrl } : session);
}

/** One-time upgrade from the pre-multi-server storage: seed the saved servers from
 * the old single `kroma.serverUrl`, stamp legacy accounts/session with it, then
 * drop the legacy key. A no-op once migrated or on a fresh (web) install. */
export function upgradeStorage(backend: Backend): void {
  const legacy = readRaw(LEGACY_SERVER_KEY, backend);
  if (!legacy) {
    return;
  }
  const url = normalizeServerUrl(legacy);
  if (!hasSavedServers(backend)) {
    writeServer({ url }, backend);
  }
  const accounts = readAccounts(backend);
  if (accounts.some(isUnscoped)) {
    writeAccounts(accounts.map(scopedTo(url)), backend);
  }
  const active = readSession(backend);
  if (active && isUnscoped(active)) {
    writeSession(scopedTo(url)(active), backend);
  }
  writeRaw(LEGACY_SERVER_KEY, null, backend);
}
