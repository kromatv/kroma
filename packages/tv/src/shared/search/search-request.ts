import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext } from 'react';

type Listener = (query: string) => void;

/** Created by the shell before its native listeners start; owned by that root. */
export function createSearchRequests() {
  let pending: string | null = null;
  const listeners = new Set<Listener>();

  function requestSearch(query: string): void {
    const q = query.trim();
    if (!q) {
      return;
    }
    // Kept when delivered too: the screen it opens reads it one turn later.
    pending = q;
    for (const listener of listeners) {
      listener(q);
    }
  }

  /** A request that came before anyone listened is replayed. */
  function onSearchRequest(listener: Listener): () => void {
    listeners.add(listener);
    if (pending) {
      listener(pending);
    }
    return () => {
      listeners.delete(listener);
    };
  }

  /** Reading it clears it, so it cannot come back on the next visit. */
  function takePendingSearch(): string | null {
    const q = pending;
    pending = null;
    return q;
  }

  let listening = false;
  const listenListeners = new Set<() => void>();

  function requestListening(): void {
    listening = true;
    for (const listener of listenListeners) {
      listener();
    }
  }

  /** A request that came before anyone listened is replayed. */
  function onListenRequest(listener: () => void): () => void {
    listenListeners.add(listener);
    if (listening) {
      listener();
    }
    return () => {
      listenListeners.delete(listener);
    };
  }

  function takePendingListen(): boolean {
    const was = listening;
    listening = false;
    return was;
  }

  return {
    requestSearch,
    onSearchRequest,
    takePendingSearch,
    requestListening,
    onListenRequest,
    takePendingListen,
  };
}
export type SearchRequests = ReturnType<typeof createSearchRequests>;
const Context = createContext<SearchRequests | null>(null);
export const SearchRequestsProvider = Context.Provider;
export function useSearchRequests(): SearchRequests {
  return useRequiredContext(Context, 'Search requires SearchRequestsProvider');
}
