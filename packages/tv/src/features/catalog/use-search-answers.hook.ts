import type { KromaClient } from '@kromatv/client';
import type { DiscoverEntry } from '@kromatv/client/discovery';
import type { MediaCard, PersonHit, SearchHit } from '@kromatv/client/media';
import { useEffect, useRef, useState } from 'react';
import { useAuthMaybe } from '#tv/shared/providers/auth';
import { useClient } from '#tv/shared/navigation/router';

const DEBOUNCE_MS = 250;

/** A library answer: the server's ranked hit, or a catalogue card the offline
 * fallback matched. */
export type LibraryHit = SearchHit | { type: 'movie'; item: MediaCard };

export interface SearchAnswers {
  query: string;
  library: LibraryHit[];
  people: PersonHit[];
  discover: DiscoverEntry[];
}

const NOTHING: SearchAnswers = { query: '', library: [], people: [], discover: [] };

/** The latest query wins, so a slow answer to an abandoned prefix is dropped.
 * `offline` answers the library half where the server would not, and must keep
 * its identity between renders. */
export function useSearchAnswers(
  typed: string,
  offline: (query: string) => LibraryHit[],
): SearchAnswers {
  const client = useClient();
  const kids = useAuthMaybe()?.user?.kids === true;
  const [answers, setAnswers] = useState<SearchAnswers>(NOTHING);
  const seq = useRef(0);
  const empty = !typed.trim();
  const [wasEmpty, setWasEmpty] = useState(empty);
  if (wasEmpty !== empty) {
    setWasEmpty(empty);
    if (empty) {
      setAnswers(NOTHING);
    }
  }

  useEffect(() => {
    const query = typed.trim();
    if (!query) {
      seq.current += 1;
      return undefined;
    }
    const mine = ++seq.current;
    const timer = setTimeout(() => {
      void Promise.all([
        client.media.search(query).then(
          (answer): Pick<SearchAnswers, 'library' | 'people'> => ({
            library: answer.results,
            people: answer.people,
          }),
          () => ({ library: offline(query), people: [] }),
        ),
        askProvider(client, { query, kids }),
      ]).then(([found, discover]) => {
        if (mine === seq.current) {
          setAnswers({ query, ...found, discover });
        }
      });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [typed, client, offline, kids]);

  return answers;
}

const NO_ENTRIES: DiscoverEntry[] = [];

function askProvider(
  client: KromaClient,
  { query, kids }: Readonly<{ query: string; kids: boolean }>,
): Promise<DiscoverEntry[]> {
  if (kids) {
    return Promise.resolve(NO_ENTRIES);
  }
  return client.discovery.search(query).then(
    (answer) => answer.results,
    () => NO_ENTRIES,
  );
}
