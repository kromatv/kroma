import type { SessionStorage } from '@kromatv/client';
import { AuthResult, createAccountStorage } from '@kromatv/client/accounts';
import type { SignIn } from './flags';

function memoryStorage(data: Map<string, string>): SessionStorage {
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

/** Signs in to a server, and returns the session file the TV app starts from
 * (`src/lib/storage.ts`). */
export async function storedSession({ server, account, password }: SignIn): Promise<string> {
  const answer = await fetch(new URL('/api/auth/login', server), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: account, password }),
  });
  if (!answer.ok) {
    throw new Error(`${server} did not sign ${account} in: HTTP ${answer.status}`);
  }
  const { accessToken, user } = AuthResult.parse(await answer.json());
  const data = new Map<string, string>();
  createAccountStorage(memoryStorage(data)).saveSession({ accessToken, user, serverUrl: server });
  return JSON.stringify(Object.fromEntries(data));
}
