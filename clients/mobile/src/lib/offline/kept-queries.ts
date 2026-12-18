import type { Query, QueryClient, QueryKey } from '@tanstack/react-query';
import { z } from 'zod';

const KEPT_DOMAINS = ['media', 'playback', 'discovery', 'trailers', 'notifications', 'ui'];
const KEPT_APP_KEYS = ['genreCatalogue', 'myListItems'];

const MAX_KEPT = 2000;
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

const KeptQuery = z.object({
  key: z.array(z.unknown()),
  data: z.unknown(),
  at: z.number(),
});

/** What one account's file holds: every kept read with the time it answered. */
export const KeptQueries = z.object({
  v: z.literal(1),
  queries: z.array(KeptQuery),
});
export type KeptQueries = z.infer<typeof KeptQueries>;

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

function isKept(query: Query, prefixes: readonly QueryKey[]): boolean {
  const answered = query.state.status === 'success' && query.state.data !== undefined;
  return answered && prefixes.some((prefix) => startsWith(query.queryKey, prefix));
}

/** The answers worth keeping, newest first, at most `MAX_KEPT` of them. */
export function keptQueries(client: QueryClient, baseUrl: string): KeptQueries {
  const prefixes = keptPrefixes(baseUrl);
  const queries = client
    .getQueryCache()
    .getAll()
    .filter((query) => isKept(query, prefixes))
    .map((query) => ({
      key: [...query.queryKey],
      data: query.state.data,
      at: query.state.dataUpdatedAt,
    }))
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_KEPT);
  return { v: 1, queries };
}

/** Puts kept answers back in `client`, each with the time it answered, so a
 *  screen draws it at once and asks the server again once it is stale. An
 *  answer older than `MAX_AGE_MS`, or one the cache already holds newer, is
 *  left out. */
export function restoreQueries(client: QueryClient, kept: KeptQueries, now: number): void {
  for (const { key, data, at } of kept.queries) {
    const held = client.getQueryState(key);
    if (now - at > MAX_AGE_MS || (held && held.dataUpdatedAt >= at)) {
      continue;
    }
    client.setQueryData(key, data, { updatedAt: at });
  }
}

/** Kept answers outlive every screen: an answer dropped from memory would be
 *  dropped from the phone at the next save. */
export function holdKeptQueries(client: QueryClient, baseUrl: string): void {
  for (const prefix of keptPrefixes(baseUrl)) {
    client.setQueryDefaults(prefix, { gcTime: Infinity });
  }
}
