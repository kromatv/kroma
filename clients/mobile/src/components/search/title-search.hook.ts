import { useQuery } from '@tanstack/react-query';
import { movieCard, showCard } from '#mobile/components/cards';
import { discoverCard } from '#mobile/lib/discover';
import { usePosterPage } from '#mobile/lib/poster-page.hook';
import { useClient } from '#mobile/lib/session';
import { useBeyondLibrary } from '#mobile/lib/use-beyond-library.hook';

export const SHORTEST_SEARCH = 2;

/** What a title search found for `query`: the library's films and shows, the
 *  people it names, and what the provider holds beyond the library. The last
 *  answer stays while the next one is on its way. */
export function useTitleSearch(query: string) {
  const client = useClient();
  const { cardW } = usePosterPage();
  const { data, isPending, isSuccess } = useQuery({
    ...client.query.media.search(query, { limit: 60 }),
    enabled: query.length >= SHORTEST_SEARCH,
    placeholderData: (previous) => previous,
  });
  const beyond = useBeyondLibrary(query).data?.results ?? [];
  return {
    isPending,
    isSuccess,
    people: data?.people ?? [],
    library: (data?.results ?? []).map((hit) =>
      hit.type === 'show' ? showCard(hit.show, client, cardW) : movieCard(hit.item, client, cardW),
    ),
    elsewhere: beyond
      .filter((entry) => !entry.inLibrary)
      .map((entry) => discoverCard(entry, client, cardW)),
  };
}
