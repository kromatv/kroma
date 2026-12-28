import { createKromaClient } from '@kromatv/client';
import {
  loadSession,
  migrateStorage,
  type StoredSession,
  saveSession,
} from '@kromatv/client/accounts';

const VISITOR = 'KROMA Demo';

const PATIENCE_MS = 5000;

async function signInVisitor(): Promise<StoredSession> {
  const { accounts } = createKromaClient({ baseUrl: location.origin });
  const { accessToken, user } = await accounts.login(VISITOR, VISITOR);
  return { accessToken, user, serverUrl: location.origin };
}

function giveUp(): Promise<null> {
  return new Promise((resolve) => setTimeout(resolve, PATIENCE_MS, null));
}

/** Signs the visitor in to the demo this page came from, unless this browser is
 * on it already. A demo that does not answer in time leaves the browser as it was. */
export async function enterDemo(): Promise<void> {
  migrateStorage();
  if (loadSession()?.serverUrl === location.origin) {
    return;
  }
  const session = await Promise.race([signInVisitor(), giveUp()]).catch(() => null);
  if (session) {
    saveSession(session);
  }
}
