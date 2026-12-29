import type { SearchCard, SearchCards } from '@kromatv/client/media';
import type { QueryClient } from '@kromatv/client/query';
import { useDebouncedValue } from '@kromatv/core/react';
import { useQuery } from '@tanstack/react-query';
import { movieCard, showCard } from '#mobile/components/cards';
import { discoverCard } from '#mobile/lib/discover';
import { usePosterPage } from '#mobile/lib/poster-page.hook';
import { useClient } from '#mobile/lib/session';
import { useBeyondLibrary } from '#mobile/lib/use-beyond-library.hook';
import { useKeptMatches } from './kept-matches.hook';
import { mergedHits } from './merged-hits';

export const SHORTEST_SEARCH = 2;

const ASK_AFTER_MS = 200;

const NOTHING: SearchCards = { query: '', results: [], people: [] };

const cardOf = (client: QueryClient, cardW: number) => (hit: SearchCard) =>
  hit.type === 'show' ? showCard(hit.show, client, cardW) : movieCard(hit.item, client, cardW);

const goesOn = (one: string, other: string) => one.startsWith(other) || other.startsWith(one);

interface Typing {
  typed: string;
  asked: string;
  isHeld: boolean;
}

function useServerMatches({ typed, asked, isHeld }: Typing) {
  const {
    data = NOTHING,
    isPlaceholderData,
    isFetching,
    error,
  } = useQuery({
    ...useClient().query.media.searchCards(asked, { limit: 60 }),
    enabled: asked.length >= SHORTEST_SEARCH,
    placeholderData: (previous) => previous,
  });
  const { query, ...matches } = data;
  const isLate = isPlaceholderData || asked !== typed;
  const isLeft = isHeld && isLate && !goesOn(query, typed);
  return { ...(isLeft ? NOTHING : matches), isFetching, error };
}

/** What a title search found for `typed`: the library's films and shows, the
 *  people it names, and what the provider holds beyond the library, with why
 *  either could not answer. The titles the phone holds are there at each letter.
 *  The server is asked once the typing rests, and its last answer stays while
 *  the next one is on its way, unless the phone holds titles for another word. */
export function useTitleSearch(typed: string) {
  const client = useClient();
  const { cardW } = usePosterPage();
  const asked = useDebouncedValue(typed, ASK_AFTER_MS);
  const kept = useKeptMatches(typed);
  const isNamedByTitle = kept.length > 0;
  const found = useServerMatches({ typed, asked, isHeld: isNamedByTitle });
  const beyond = useBeyondLibrary(asked);
  return {
    isFetching: found.isFetching || beyond.isFetching || asked !== typed,
    error: found.error ?? beyond.error,
    people: found.people,
    isNamedByTitle,
    library: mergedHits(kept, found.results).map(cardOf(client, cardW)),
    elsewhere: (beyond.data?.results ?? [])
      .filter((entry) => !entry.inLibrary)
      .map((entry) => discoverCard(entry, client, cardW)),
  };
}
