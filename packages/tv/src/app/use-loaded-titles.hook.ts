import type { KromaClient } from '@kromatv/client';
import { startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { useWhenChanged } from '#tv/app/use-when-changed.hook';
import type { Connection } from '#tv/shared/providers/connection';

type Loaded = Pick<Connection, 'status' | 'error' | 'movies' | 'shows'>;

interface LoadedTitles {
  loaded: Loaded;
  /** Reads the titles again behind what is on screen: it never says that it is
   * connecting, and a server that cannot answer changes nothing. */
  refresh: (client: KromaClient) => Promise<void>;
}

const NOTHING_YET = { error: '', movies: [], shows: [] };

const connecting = (last: Loaded): Loaded =>
  last.status === 'connecting' ? last : { ...last, status: 'connecting' };

async function readTitles({ media }: KromaClient) {
  const [movies, shows] = await Promise.all([media.movieCards(), media.showCards()]);
  return { movies, shows };
}

const refusal = (error: unknown): Partial<Loaded> => ({
  status: 'error',
  error: error instanceof Error ? error.message : String(error),
});

const NEWS = ['status', 'error', 'movies', 'shows'] as const;

function withNews(last: Loaded, news: Partial<Loaded>): Loaded {
  const next = { ...last, ...news };
  return NEWS.some((key) => next[key] !== last[key]) ? next : last;
}

/** What the server of `client` has said so far. News of a server the television
 * has left since is dropped. */
function useNews(client: KromaClient | null) {
  const current = useRef(client);
  useEffect(() => {
    current.current = client;
  }, [client]);
  const [loaded, setLoaded] = useState<Loaded>({
    ...NOTHING_YET,
    status: client ? 'connecting' : 'discovering',
  });
  const tell = useCallback((from: KromaClient, news: Partial<Loaded>) => {
    if (current.current === from) {
      setLoaded((last) => withNews(last, news));
    }
  }, []);
  return { loaded, setLoaded, tell };
}

/** The titles of the server the television is on, read once somebody is signed
 * in, and how far that is. */
export function useLoadedTitles(
  client: KromaClient | null,
  { signedIn, hasServers }: { signedIn: boolean; hasServers: boolean },
): LoadedTitles {
  const { loaded, setLoaded, tell } = useNews(client);
  const reading = signedIn ? client : null;
  useWhenChanged(hasServers, () =>
    setLoaded((last) => (hasServers && last.status === 'discovering' ? connecting(last) : last)),
  );
  useWhenChanged(reading, () => setLoaded(reading ? connecting : (last) => last));

  useEffect(() => {
    if (reading) {
      void readTitles(reading).then(
        (titles) => tell(reading, { ...titles, status: 'ready' }),
        (error: unknown) => tell(reading, refusal(error)),
      );
    }
  }, [reading, tell]);

  const refresh = useCallback(
    (from: KromaClient) =>
      readTitles(from).then(
        (titles) => startTransition(() => tell(from, titles)),
        () => undefined,
      ),
    [tell],
  );
  return { loaded, refresh };
}
