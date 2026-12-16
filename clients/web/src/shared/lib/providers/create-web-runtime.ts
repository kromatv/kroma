import { createAdminApi } from '@kromatv/admin';
import type { AppIdentity } from '@kromatv/client';
import { loadSession } from '@kromatv/client/accounts';
import { createQueryClient, type QueryClient } from '@kromatv/client/query';
import { deviceLocale } from '@kromatv/core';
import { withLocalAddressSpace } from '@kromatv/ui';
import { apiBase } from '../connection/api';
import { createQueries } from '../catalog/queries';
import { makeQueryClient } from './query';

async function exchangeStoredSession(client: QueryClient): Promise<string | undefined> {
  const active = loadSession();
  if (!active) {
    return undefined;
  }
  try {
    const result = await client.session.sharedTokenExchange(() =>
      client.accounts.exchangeToken(active.accessToken),
    );
    client.setAuthToken(result.token);
    return result.token;
  } catch {
    client.setAuthToken(undefined);
    return undefined;
  }
}

/** Request state and query factories belong to one router, including SSR.
 * `app` is this build as `X-Kroma-Client` names it, and what the compat gate
 * compares with the server's oldest served version. */
export function createWebRuntime(options: { client?: QueryClient; app?: AppIdentity } = {}) {
  const client =
    options.client ??
    createQueryClient({
      baseUrl: apiBase(),
      locale: deviceLocale(),
      fetch: withLocalAddressSpace(globalThis.fetch.bind(globalThis)),
      app: options.app,
    });
  client.setRefreshHandler(() => exchangeStoredSession(client));
  return {
    client,
    app: options.app,
    queryClient: makeQueryClient(),
    queries: createQueries(client),
    moduleApi: createAdminApi(client),
    async ensureSession(): Promise<void> {
      if (!client.sessionToken) {
        await exchangeStoredSession(client);
      }
    },
  };
}
export type WebRuntime = ReturnType<typeof createWebRuntime>;
