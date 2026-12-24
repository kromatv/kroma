import { queryOptions } from '@tanstack/react-query';
import { domains } from '../api/discover';
import type { Domains } from '../core/client';
import { createRequestContext, type KromaClientOptions } from '../core/http';
import { assembleClient, type KromaClient, kromaClientParts } from '../kroma-client';
import { isNamespace, readAt } from './read-at';

type Read = (...args: never[]) => Promise<unknown>;

/** The reads of one namespace, and its sub-namespaces, as query factories. A
 * URL builder answers a string rather than a promise and is left out here; the
 * walk below cannot tell one apart without calling it, so the runtime tree is a
 * superset of this type and the extra members are unreachable. */
export type Queries<T> = {
  [K in keyof T as T[K] extends Read ? K : T[K] extends object ? K : never]: T[K] extends (
    ...args: infer A
  ) => Promise<infer R>
    ? (...args: A) => QueryFor<R>
    : Queries<T[K]>;
};

// `queryOptions` types `queryFn` as optional so `skipToken` can stand in for it,
// which is what `useSuspenseQuery` refuses. Every option here has one, so say so
// and both hooks take it; the key keeps the tag that types `getQueryData`.
type QueryFor<R> = ReturnType<typeof queryOptions<R, Error, R, readonly unknown[]>> & {
  queryFn: (context: { signal: AbortSignal }) => Promise<R>;
};

/** A client that also carries its reads as query options. */
export type QueryClient = KromaClient & { query: Queries<Domains> };

const keyOf = (baseUrl: string, path: readonly string[], args: readonly unknown[]) =>
  ['kroma', baseUrl, ...path, ...args] as const;

/** The key that prefixes every query `client.query` builds for the reads at
 *  `path` on the server at `baseUrl`, for code holding a plain client that
 *  must invalidate them: `readsKey(base, 'ui', 'actions')`. */
export function readsKey(baseUrl: string, ...path: string[]): readonly unknown[] {
  return keyOf(baseUrl, path, []);
}

type Ask = (path: readonly string[], args: readonly unknown[]) => object;

function walk(node: object, path: readonly string[], ask: Ask): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, member] of Object.entries(node)) {
    const here = [...path, name];
    if (typeof member === 'function') {
      out[name] = (...args: unknown[]) => ask(here, args);
    } else if (isNamespace(member)) {
      out[name] = walk(member, here, ask);
    }
  }
  return out;
}

/**
 * A client that also carries every read as TanStack Query options.
 *
 * ```ts
 * const client = createQueryClient({ baseUrl });
 * const { data } = useSuspenseQuery(client.query.media.item(id)); // MediaItem
 * ```
 *
 * The queries fetch through the same transport as the client, so they share its
 * bearer, locale and 401 refresh. Each query gets a context of its own carrying
 * the runner's `AbortSignal`, so a cancelled query cancels its request.
 */
export function createQueryClient(options: KromaClientOptions): QueryClient {
  const { config, controls } = kromaClientParts(options);
  const client = assembleClient(config, controls);
  const baseUrl = config.route.canonical;
  const run = (path: readonly string[], args: readonly unknown[], signal: AbortSignal) => {
    const [domain = ''] = path;
    const factory = domains[domain];
    if (!factory) {
      throw new Error(`no domain named ${domain}`);
    }
    const tree = { [domain]: factory(createRequestContext({ ...config, signal })) };
    return readAt(tree, path)(...args);
  };
  const ask: Ask = (path, args) =>
    queryOptions({
      queryKey: keyOf(baseUrl, path, args),
      queryFn: ({ signal }: { signal: AbortSignal }) => run(path, args, signal),
    });
  const namespaces = Object.keys(domains).map((name) => [name, client[name as keyof Domains]]);
  const query = walk(Object.fromEntries(namespaces), [], ask) as Queries<Domains>;

  return Object.defineProperty(client, 'query', { value: query, enumerable: true }) as QueryClient;
}
