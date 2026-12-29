import { createAdminApi } from '@kromatv/admin';
import type { AppIdentity } from '@kromatv/client';
import { loadSession } from '@kromatv/client/accounts';
import { createQueryClient, type QueryClient } from '@kromatv/client/query';
import { deviceLocale, exchangeOnce } from '@kromatv/core';
import { withLocalAddressSpace } from '@kromatv/ui';
import { withAnswersAhead } from '../connection/answers-ahead';
import { apiBase } from '../connection/api';
import { createPageAsks, type PageAsks } from '../connection/page-asks';
import { createQueries } from '../catalog/queries';
import { createPageCover } from '../navigation/page-cover';
import { keepReads } from './kept-reads';
import { makeQueryClient } from './query';

const PAGE_READS = [['movies'], ['shows'], ['featured'], ['modules']];

async function exchangeStoredSession(client: QueryClient): Promise<string | undefined> {
  const active = loadSession();
  if (!active) {
    return undefined;
  }
  try {
    const result = await exchangeOnce(client, active.accessToken);
    client.setAuthToken(result.token);
    return result.token;
  } catch {
    client.setAuthToken(undefined);
    return undefined;
  }
}

const sessionOf = (client: QueryClient) => async (): Promise<void> => {
  if (!client.sessionToken) {
    await exchangeStoredSession(client);
  }
};

const createAsks = () =>
  createPageAsks(withAnswersAhead(withLocalAddressSpace(globalThis.fetch.bind(globalThis))));

function createServerClient(fetchFn: typeof globalThis.fetch, app?: AppIdentity): QueryClient {
  return createQueryClient({ baseUrl: apiBase(), locale: deviceLocale(), fetch: fetchFn, app });
}

interface WebRuntimeOptions {
  asks?: PageAsks;
  client?: QueryClient;
  app?: AppIdentity;
  build?: string;
}

/** Request state and query factories belong to one router, including SSR.
 * `app` is this build as `X-Kroma-Client` names it, and what the compat gate
 * compares with the server's oldest served version. `build` names the exact
 * build: the reads this browser keeps are for that one alone. */
export function createWebRuntime({
  app,
  asks = createAsks(),
  client = createServerClient(asks.fetch, app),
  build = 'dev',
}: WebRuntimeOptions = {}) {
  client.setRefreshHandler(() => exchangeStoredSession(client));
  const queryClient = makeQueryClient();
  const scope = { baseUrl: client.baseUrl, also: PAGE_READS };
  const kept = keepReads(queryClient, scope, build);
  const ensureSession = sessionOf(client);
  return {
    client,
    app,
    asks,
    queryClient,
    kept,
    queries: createQueries(client),
    moduleApi: createAdminApi(client),
    pageCover: createPageCover(),
    ensureSession,
    /** Settles once the pages have something to draw: what this browser kept
     * for the account, or else its session. Either way the session is asked for. */
    async ensureDrawable(): Promise<void> {
      const session = ensureSession();
      if (!(await kept.restored)) {
        await session;
      }
    },
  };
}
export type WebRuntime = ReturnType<typeof createWebRuntime>;
