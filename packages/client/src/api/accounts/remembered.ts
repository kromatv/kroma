import type { SessionStorage } from '../../core/session';
import type { UserId } from './ids';
import { upgradeStorage } from './legacy-storage';
import { dropServer, readServers, type ServerToSave, writeServer } from './saved-servers';
import {
  forgetAccounts,
  isAccountOf,
  readAccounts,
  readSession,
  rememberSession,
  type StoredSession,
  writeSession,
} from './stored-session';

/** Stateless session operations bound to the storage backend owned by this root. A
 * `serverUrl` narrows an operation to the accounts of one server; a client that
 * knows a single server leaves it out. */
export function createAccountStorage(backend?: SessionStorage | null) {
  const saveServer = (server: ServerToSave) => writeServer(server, backend);
  const touchServer = (url: string) => {
    saveServer({ url, lastUsedAt: Date.now() });
  };
  return {
    loadSession: () => readSession(backend),
    saveSession: (session: StoredSession): void => {
      rememberSession(session, backend);
      if (session.serverUrl) {
        touchServer(session.serverUrl);
      }
    },
    clearSession: () => writeSession(null, backend),
    loadAccounts: () => readAccounts(backend),
    forgetAccount: (userId: UserId, serverUrl?: string) =>
      forgetAccounts(isAccountOf(userId, serverUrl), backend),
    loadServers: () => readServers(backend),
    saveServer,
    touchServer,
    forgetServer: (url: string) => dropServer(url, backend),
    migrateStorage: () => upgradeStorage(backend),
  };
}

// Browser convenience functions resolve the platform store on each call; they own no state.
export const {
  loadSession,
  saveSession,
  clearSession,
  loadAccounts,
  forgetAccount,
  loadServers,
  saveServer,
  touchServer,
  forgetServer,
  migrateStorage,
} = createAccountStorage();

export type AccountStorage = ReturnType<typeof createAccountStorage>;
