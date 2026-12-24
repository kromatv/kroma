import type { Query, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { isKept, keptPrefixes } from './kept-queries';
import type { QueryVault } from './query-vault';

const SAVE_AFTER_MS = 3000;

const ignore = () => undefined;

interface Waiting {
  add(query: Query): void;
  save(): void;
}

function waitingFor(vault: QueryVault): Waiting {
  const queries = new Set<Query>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    for (const { queryKey, state } of queries) {
      vault.keep({ key: queryKey, data: state.data, at: state.dataUpdatedAt }).catch(ignore);
    }
    queries.clear();
  };
  const add = (query: Query) => {
    queries.add(query);
    timer ??= setTimeout(save, SAVE_AFTER_MS);
  };
  return { add, save };
}

/** Saves the reads `client` keeps for the server at `baseUrl` into `vault`, each
 *  one as it answers: a moment after, at once when the app leaves the screen,
 *  and on stop. Returns the stop. */
export function keepQueries(client: QueryClient, baseUrl: string, vault: QueryVault): () => void {
  const prefixes = keptPrefixes(baseUrl);
  const waiting = waitingFor(vault);
  const answered = (query: Query) => {
    if (isKept(query, prefixes)) {
      waiting.add(query);
    }
  };
  const cache = client.getQueryCache();
  cache.getAll().forEach(answered);
  const unsubscribe = cache.subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'success') {
      answered(event.query);
    }
  });
  const leaving = AppState.addEventListener('change', (state) => {
    if (state !== 'active') {
      waiting.save();
      vault.trim().catch(ignore);
    }
  });
  return () => {
    unsubscribe();
    leaving.remove();
    waiting.save();
  };
}
