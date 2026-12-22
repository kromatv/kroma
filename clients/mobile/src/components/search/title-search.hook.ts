import type { SearchHit, SearchResponse } from '@kromatv/client/media';
import type { QueryClient } from '@kromatv/client/query';
import { useQuery } from '@tanstack/react-query';
import { movieCard, showCard } from '#mobile/components/cards';
import { discoverCard } from '#mobile/lib/discover';
import { usePosterPage } from '#mobile/lib/poster-page.hook';
import { useClient } from '#mobile/lib/session';
import { useBeyondLibrary } from '#mobile/lib/use-beyond-library.hook';

export const SHORTEST_SEARCH = 2;

const NOTHING: Pick<SearchResponse, 'results' | 'people'> = { results: [], people: [] };

const cardOf = (client: QueryClient, cardW: number) => (hit: SearchHit) =>
  hit.type === 'show' ? showCard(hit.show, client, cardW) : movieCard(hit.item, client, cardW);

/** What a title search found for `query`: the library's films and shows, the
 *  people it names, and what the provider holds beyond the library, with why
 *  either could not answer. The last answer stays while the next one is on its
 *  way. */
export function useTitleSearch(query: string) {
  const client = useClient();
  const { cardW } = usePosterPage();
  const { data, isFetching, error } = useQuery({
    ...client.query.media.search(query, { limit: 60 }),
    enabled: query.length >= SHORTEST_SEARCH,
    placeholderData: (previous) => previous,
  });
  const { results, people } = data ?? NOTHING;
  const beyond = useBeyondLibrary(query);
  return {
    isFetching: isFetching || beyond.isFetching,
    error: error ?? beyond.error,
    people,
    library: results.map(cardOf(client, cardW)),
    elsewhere: (beyond.data?.results ?? [])
      .filter((entry) => !entry.inLibrary)
      .map((entry) => discoverCard(entry, client, cardW)),
  };
}
