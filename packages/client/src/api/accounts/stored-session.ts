import { z } from 'zod';
import {
  readStored,
  readStoredList,
  type SessionStorage,
  writeRaw,
  writeStored,
} from '../../core/session';
import type { UserId } from './ids';
import { User } from './schemas';
import { normalizeServerUrl } from './server-url';
import { SESSION_KEY } from './session-key';

const ACCOUNTS_KEY = 'kroma.accounts';

const StoredUser = User.extend({
  email: z.string().catch(''),
  username: z.string().catch(''),
  createdAt: z.string().catch(''),
  hasPin: z.boolean().catch(false),
  permissions: z.array(z.string()).catch([]),
});

const StoredSession = z.object({
  accessToken: z.string().nonempty(),
  user: StoredUser,
  serverUrl: z.string().optional(),
});
export type StoredSession = z.infer<typeof StoredSession>;

/** Where this device keeps what it remembers: the browser's own store when left out. */
export type Backend = SessionStorage | null | undefined;

/** The server a session belongs to, or null for a client that knows only one. */
export function serverOf({ serverUrl }: StoredSession): string | null {
  return serverUrl ? normalizeServerUrl(serverUrl) : null;
}

/** The active session, or null when signed out. */
export function readSession(backend: Backend): StoredSession | null {
  return readStored(SESSION_KEY, StoredSession, backend);
}

/** Sets the active session, or clears it with null. The remembered accounts stay as
 * they are, so switching back to one is still password-free. */
export function writeSession(session: StoredSession | null, backend: Backend): void {
  if (session) {
    writeStored(SESSION_KEY, session, backend);
  } else {
    writeRaw(SESSION_KEY, null, backend);
  }
}

/** Accounts that have signed in on this device, most recent first. */
export function readAccounts(backend: Backend): StoredSession[] {
  return readStoredList(ACCOUNTS_KEY, StoredSession, backend);
}

export function writeAccounts(accounts: StoredSession[], backend: Backend): void {
  writeStored(ACCOUNTS_KEY, accounts, backend);
}

/** Whether an account is `userId`'s: on the server named, or on any with none named. */
export function isAccountOf(userId: UserId, serverUrl?: string | null) {
  const server = serverUrl == null ? null : normalizeServerUrl(serverUrl);
  return (account: StoredSession) =>
    account.user.id === userId && (server === null || serverOf(account) === server);
}

/** Sets the active session AND remembers the account, first on the list. The same
 * user id on two servers is two distinct accounts. The same credential under another
 * id is the same account: a restored backup gave it that id. */
export function rememberSession(session: StoredSession, backend: Backend): void {
  const server = serverOf(session);
  const others = readAccounts(backend).filter(
    (account) =>
      serverOf(account) !== server ||
      (account.user.id !== session.user.id && account.accessToken !== session.accessToken),
  );
  writeSession(session, backend);
  writeAccounts([session, ...others], backend);
}

/** Takes every account `gone` names off the device, the active session included. */
export function forgetAccounts(gone: (account: StoredSession) => boolean, backend: Backend): void {
  writeAccounts(
    readAccounts(backend).filter((account) => !gone(account)),
    backend,
  );
  const active = readSession(backend);
  if (active && gone(active)) {
    writeSession(null, backend);
  }
}
