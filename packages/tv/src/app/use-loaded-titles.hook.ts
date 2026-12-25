import type { KromaClient } from '@kromatv/client';
import { startTransition, useCallback, useEffect, useRef, useState } from 'react';
import type { Connection } from '#tv/shared/providers/connection';

/** The titles a server gave, `from` its client. */
export interface Loaded extends Pick<Connection, 'movies' | 'shows'> {
  from: KromaClient | null;
}

interface LoadedTitles {
  loaded: Loaded;
  /** Reads the titles again behind what is on screen. A server that cannot
   * answer changes nothing. */
  refresh: (client: KromaClient) => Promise<void>;
}

const FIELDS = ['from', 'movies', 'shows'] as const;

async function readTitles(from: KromaClient): Promise<Loaded> {
  const [movies, shows] = await Promise.all([from.media.movieCards(), from.media.showCards()]);
  return { from, movies, shows };
}

/** The titles of the server somebody is signed in to. Those of a server left
 * before it answered are dropped. */
export function useLoadedTitles(client: KromaClient | null): LoadedTitles {
  const current = useRef(client);
  useEffect(() => {
    current.current = client;
  }, [client]);
  const [loaded, setLoaded] = useState<Loaded>({ from: null, movies: [], shows: [] });
  const keep = useCallback((next: Loaded) => {
    if (current.current === next.from) {
      setLoaded((last) => (FIELDS.some((key) => next[key] !== last[key]) ? next : last));
    }
  }, []);

  useEffect(() => {
    if (client) {
      void readTitles(client).then(keep, () => undefined);
    }
  }, [client, keep]);

  const refresh = useCallback(
    (from: KromaClient) =>
      readTitles(from).then(
        (next) => startTransition(() => keep(next)),
        () => undefined,
      ),
    [keep],
  );
  return { loaded, refresh };
}
