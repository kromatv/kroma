import { createPageCover } from '../navigation/page-cover';
import { createQueryClient } from '@kromatv/client/query';
import { QueryClient } from '@tanstack/react-query';
import { createAdminApi } from '@kromatv/admin';
import type { WebRuntime } from './create-web-runtime';
import { createQueries } from '../catalog/queries';

/** Complete the narrow domain stubs with real, independently owned client controls. */
export function createWebTestClient<T extends object>(supplied: T) {
  const baseUrl =
    'baseUrl' in supplied && typeof supplied.baseUrl === 'string'
      ? supplied.baseUrl
      : 'http://kroma.test';
  const client = createQueryClient({ baseUrl, fetch: (...args) => globalThis.fetch(...args) });
  return Object.defineProperties({} as typeof client & T, {
    ...Object.getOwnPropertyDescriptors(client),
    ...Object.getOwnPropertyDescriptors(supplied),
  });
}
/** A unit-test root owns its API stubs and query factories together. */
export function createWebTestRuntime(client: object, queryCache?: () => QueryClient): WebRuntime {
  const owned = createWebTestClient(client);
  const cache = queryCache
    ? null
    : new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    client: owned,
    app: undefined,
    asks: { fetch: globalThis.fetch, askFor: () => {} },
    get queryClient() {
      const value = queryCache?.() ?? cache;
      if (!value) {
        throw new Error('test query root missing');
      }
      return value;
    },
    queries: createQueries(owned),
    pageCover: createPageCover(),
    moduleApi: createAdminApi(owned),
    kept: { restored: Promise.resolve(false), sweep: async () => {} },
    ensureSession: async () => {},
    ensureDrawable: async () => {},
  };
}

/** The `web-runtime` module as a test mocks it: its hooks hand out one runtime
 * over the stubs of `client`. */
export function runtimeModule(original: object, client: object) {
  const runtime = createWebTestRuntime(client);
  return { ...original, useWebRuntime: () => runtime, useKromaClient: () => runtime.client };
}
