import type { Query, QueryClient } from '@tanstack/react-query';
import { type KeptQuery, type KeptScope, keptIn, keptQuery } from './kept-queries';

const SAVE_AFTER_MS = 3000;

/** Where a device keeps what an account read. */
export interface KeptStore {
  /** Keeps the reads that answered since the last time. */
  save(answered: readonly KeptQuery[]): void;
  /** Calls `listener` when the app leaves the screen. Returns what ends that. */
  onLeaving(listener: () => void): () => void;
}

interface Waiting {
  add: (query: Query) => void;
  save: () => void;
}

function waitingFor(store: KeptStore): Waiting {
  const queries = new Set<Query>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    if (queries.size > 0) {
      store.save([...queries].map(keptQuery));
      queries.clear();
    }
  };
  const add = (query: Query) => {
    queries.add(query);
    timer ??= setTimeout(save, SAVE_AFTER_MS);
  };
  return { add, save };
}

/** Saves the reads `client` holds in `scope` into `store`, as they answer: a
 *  moment after, at once when the app leaves the screen, and on stop. Returns
 *  the stop. */
export function keepQueries(client: QueryClient, scope: KeptScope, store: KeptStore): () => void {
  const isKept = keptIn(scope);
  const waiting = waitingFor(store);
  const answered = (query: Query) => {
    if (isKept(query)) {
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
  const stopListening = store.onLeaving(waiting.save);
  return () => {
    unsubscribe();
    stopListening();
    waiting.save();
  };
}
