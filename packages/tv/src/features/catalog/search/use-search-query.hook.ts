import { useCallback, useEffect, useState } from 'react';
import { useSearchRequests } from '#tv/shared/search/search-request';

export interface SearchQuery {
  query: string;
  setQuery: (query: string) => void;
  listening: boolean;
  listen: () => void;
  stopListening: () => void;
}

/** What is being searched for, and whether the screen is listening for it. Both
 * open on what the shell was asked from outside the app, and follow it again
 * when it is asked while the screen is up. */
export function useSearchQuery(): SearchQuery {
  const { onSearchRequest, takePendingSearch, onListenRequest, takePendingListen } =
    useSearchRequests();
  const [query, setQuery] = useState(() => takePendingSearch() ?? '');
  const [listening, setListening] = useState(takePendingListen);
  const listen = useCallback(() => setListening(true), []);
  const stopListening = useCallback(() => setListening(false), []);

  useEffect(() => onSearchRequest(setQuery), [onSearchRequest]);

  useEffect(
    () =>
      onListenRequest(() => {
        takePendingListen();
        listen();
      }),
    [onListenRequest, takePendingListen, listen],
  );

  return { query, setQuery, listening, listen, stopListening };
}
