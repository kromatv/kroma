import { createKromaClient } from '@kromatv/client';
import {
  loadAccounts,
  loadServers,
  loadSession,
  migrateStorage,
  type StoredSession,
  saveSession,
} from '@kromatv/client/accounts';

export const DEMO_SERVER = 'https://demo.kroma.tv';

const VISITOR = 'KROMA Demo';

const PATIENCE_MS = 5000;

function knowsNoOtherServer(): boolean {
  return loadAccounts().length === 0 && loadServers().every(({ url }) => url === DEMO_SERVER);
}

async function signInVisitor(): Promise<StoredSession | null> {
  const { accounts } = createKromaClient({ baseUrl: DEMO_SERVER });
  const { accessToken, user } = await accounts.login(VISITOR, VISITOR);
  return { accessToken, user, serverUrl: DEMO_SERVER };
}

function giveUp(): Promise<null> {
  return new Promise((resolve) => setTimeout(resolve, PATIENCE_MS, null));
}

/** Signs a browser that knows no server of its own in to the public demo, and
 * tells whether this browser is on the demo. One that has a server keeps it, and
 * one the demo does not answer in time is left as it was. */
export async function enterDemo(): Promise<boolean> {
  migrateStorage();
  if (knowsNoOtherServer()) {
    const session = await Promise.race([signInVisitor(), giveUp()]).catch(() => null);
    if (session) {
      saveSession(session);
    }
  }
  return loadSession()?.serverUrl === DEMO_SERVER;
}
