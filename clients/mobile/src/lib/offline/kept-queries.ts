import type { Query, QueryClient, QueryKey } from '@tanstack/react-query';
import type { KeptQuery } from './query-lines';

const KEPT_DOMAINS = ['media', 'playback', 'discovery', 'trailers', 'notifications', 'ui'];
const KEPT_APP_KEYS = ['genreCatalogue', 'myListItems'];

/** The key prefixes whose answers are kept for an account on `baseUrl`. */
export function keptPrefixes(baseUrl: string): QueryKey[] {
  return [
    ...KEPT_DOMAINS.map((domain) => ['kroma', baseUrl, domain]),
    ...KEPT_APP_KEYS.map((key) => [key]),
  ];
}

function startsWith(key: QueryKey, prefix: QueryKey): boolean {
  return prefix.every((part, at) => key[at] === part);
}

/** Whether `query` holds an answer worth keeping: one of `prefixes` names it. */
export function isKept(query: Query, prefixes: readonly QueryKey[]): boolean {
  const answered = query.state.status === 'success' && query.state.data !== undefined;
  return answered && prefixes.some((prefix) => startsWith(query.queryKey, prefix));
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
export function holdKeptQueries(client: QueryClient, baseUrl: string): void {
  for (const prefix of keptPrefixes(baseUrl)) {
    client.setQueryDefaults(prefix, { gcTime: Infinity });
  }
}
