import type { Query, QueryClient, QueryKey } from '@tanstack/react-query';
import { readsKey } from './query';

const KEPT_DOMAINS = ['media', 'playback', 'discovery', 'trailers', 'notifications', 'ui'];

/** Which reads a device keeps for an account: what a viewer browses on the
 *  server at `baseUrl`, and the app's own keys under one of the `also`
 *  prefixes. */
export interface KeptScope {
  baseUrl: string;
  also?: readonly QueryKey[];
}

/** One answer a device keeps, and when it came. */
export interface KeptQuery {
  key: QueryKey;
  data: unknown;
  at: number;
}

function keptPrefixes({ baseUrl, also = [] }: KeptScope): QueryKey[] {
  return [...KEPT_DOMAINS.map((domain) => readsKey(baseUrl, domain)), ...also];
}

function startsWith(key: QueryKey, prefix: QueryKey): boolean {
  return prefix.every((part, at) => key[at] === part);
}

/** Tells the queries that hold an answer worth keeping in `scope`. */
export function keptIn(scope: KeptScope): (query: Query) => boolean {
  const prefixes = keptPrefixes(scope);
  return ({ queryKey, state }) =>
    state.status === 'success' &&
    state.data !== undefined &&
    prefixes.some((prefix) => startsWith(queryKey, prefix));
}

/** The answer `query` holds, as a device keeps it. */
export function keptQuery({ queryKey, state }: Query): KeptQuery {
  return { key: queryKey, data: state.data, at: state.dataUpdatedAt };
}

/** Puts kept answers back in `client`, each with the time it answered, so a
 *  screen draws it at once and asks the server again once it is stale. An
 *  answer the cache already holds newer is left out. */
export function restoreQueries(client: QueryClient, kept: readonly KeptQuery[]): void {
  for (const { key, data, at } of kept) {
    const held = client.getQueryState(key);
    if (!held || held.dataUpdatedAt < at) {
      client.setQueryData(key, data, { updatedAt: at });
    }
  }
}

/** Kept answers stay in memory for as long as the app runs, so each one can
 *  still be drawn once the server is out of reach. */
export function holdKeptQueries(client: QueryClient, scope: KeptScope): void {
  for (const prefix of keptPrefixes(scope)) {
    client.setQueryDefaults(prefix, { gcTime: Infinity });
  }
}
